import {readFileSync, readdirSync, existsSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import vm from 'node:vm';

for(const name of readdirSync('assets/avesta')) {
 const path='assets/avesta/'+name;
 if(name.endsWith('.js'))execFileSync(process.execPath,['--check',path]);
 if(name.endsWith('.json'))JSON.parse(readFileSync(path,'utf8'));
}
for(const path of ['index.php','apply.php','auth.php','loans.php','it.php','login.php','legal.php','images/how-it-works.webp','icons/icon-192.png'])if(!existsSync(path))throw new Error('Missing '+path);
if(/\/api\//.test(readFileSync('assets/avesta/app.js','utf8')))throw new Error('Cloudflare API dependency in PHP frontend');

/* Inline <script> blocks in the PHP pages.
 *
 * Until 29 November this file checked assets/avesta/*.js and nothing else,
 * while 9,000 lines of JavaScript — the whole admin portal and most of the
 * applicant portal — sat inline in the PHP pages, unparsed by anything.
 *
 * It took a one-character mistake to show what that costs: a comment
 * containing a backtick was added inside a backtick template literal in
 * app/admin.php, which closed the string and left the entire portal script
 * unparseable. Every guard passed. The only thing that caught it was an
 * unrelated documents test that happened to compile a slice of that file.
 *
 * A broken inline script is not a degraded page, it is a dead one: nothing
 * after the syntax error runs, so the portal renders its shell and no data.
 */
function phpPages(dir, out = []) {
  for (const entry of readdirSync(dir, {withFileTypes: true})) {
    if (['node_modules', 'vendor', 'desktop', '.git'].includes(entry.name)) continue;
    const path = dir === '.' ? entry.name : dir + '/' + entry.name;
    if (entry.isDirectory()) { phpPages(path, out); continue; }
    if (entry.name.endsWith('.php')) out.push(path);
  }
  return out;
}

/* Blank out PHP blocks, keeping the line count so reported positions still
 * point at the right line.
 *
 * This has to happen before looking for <script>, because several pages echo
 * a script tag from inside PHP:
 *
 *     echo '<script>window.AV_USER=' . json_encode([...]) . ';</script>';
 *
 * The text between those quotes is a PHP expression, not JavaScript, and
 * parsing it as JavaScript reports a syntax error in correct code. A guard
 * that cries wolf on three good files is a guard people learn to ignore. */
const blankPhp = (src) => src.replace(/<\?php[\s\S]*?(?:\?>|$)/g,
  (block) => '\n'.repeat((block.match(/\n/g) || []).length));

const failures = [];
for (const path of phpPages('.')) {
  const src = blankPhp(readFileSync(path, 'utf8'));
  const re = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  for (let m = re.exec(src); m; m = re.exec(src)) {
    const [whole, attrs, body] = m;
    if (/\bsrc\s*=/i.test(attrs) || !body.trim()) continue;

    const type = (attrs.match(/type\s*=\s*["']([^"']+)["']/i) || [, ''])[1].toLowerCase();
    const line = src.slice(0, m.index).split('\n').length;
    const where = `${path}:${line}`;

    // Server-rendered values are not JavaScript. Substituting a literal keeps
    // the surrounding syntax intact without pretending to evaluate PHP.
    const code = body.replace(/<\?(?:php|=)?[\s\S]*?\?>/g, '0');

    if (type === 'application/json' || type === 'application/ld+json') {
      // A malformed JSON-LD block is invalid structured data, which is a
      // silent SEO failure rather than a loud one.
      try { JSON.parse(code); }
      catch (e) { failures.push(`${where}  [${type}] ${e.message}`); }
      continue;
    }
    if (type && !/^(text\/javascript|application\/javascript|module)$/.test(type)) continue;

    try {
      // Compile only. Nothing in these blocks is executed.
      new vm.Script(type === 'module' ? `(async()=>{${code}})()` : code,
        {filename: where});
    } catch (e) {
      failures.push(`${where}  ${e.message}`);
    }
  }
}
if (failures.length) {
  throw new Error('Inline <script> blocks failed to parse:\n  ' + failures.join('\n  '));
}

console.log('Hostinger assets validated; deploy repository files directly. No server build required.');
