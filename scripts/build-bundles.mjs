/* Concatenate each page's stylesheets and classic scripts into one file each.
 *
 * Why, measured on the live site at phone width with a cold cache:
 * 22 requests, first paint 1284ms. The same page warm: 252ms. Six times
 * faster on the same connection and the same markup, so the cost was the
 * round trips, not the bytes — responsive.css took 1160ms to deliver 2KB.
 *
 * The output is committed. Hostinger deploys by pulling the repository and
 * runs no build, so a bundle that only exists on a developer's machine is a
 * bundle the site never sees. scripts/check-bundles.mjs fails the build when
 * a committed bundle no longer matches its parts.
 *
 * Run: node scripts/build-bundles.mjs
 */
import {readFileSync, writeFileSync, existsSync} from 'node:fs';
import {execFileSync} from 'node:child_process';

const DIR = 'assets/avesta/';

/** Read the manifest out of the PHP that the pages themselves use. */
export function bundles() {
  const json = execFileSync('php', ['-r',
    "require 'asset-bundles.php'; echo json_encode(av_bundles());"], {encoding: 'utf8'});
  return JSON.parse(json);
}

/* `@import` is only valid before any other rule. software-hub.css opens with
 * one for Google Fonts, so concatenating it after another stylesheet would
 * silently drop the fonts: the rule parses, the browser discards it, nothing
 * reports an error and the page renders in a fallback face. Hoisting keeps
 * the import working wherever its file sits in the order. */
function hoistImports(css) {
  const imports = [];
  const body = css.replace(/^[ \t]*@import[^;]+;[ \t]*$/gm, (line) => {
    imports.push(line.trim());
    return '';
  });
  return {imports, body};
}

export function buildCss(files) {
  const imports = [];
  const parts = [];
  for (const file of files) {
    const path = DIR + file;
    if (!existsSync(path)) throw new Error(`asset-bundles.php lists a missing file: ${path}`);
    const {imports: found, body} = hoistImports(readFileSync(path, 'utf8'));
    imports.push(...found);
    parts.push(`/* ${file} */\n${body.trim()}\n`);
  }
  // Relative url() inside these files resolves against the stylesheet's own
  // location, so the bundle has to stay in assets/avesta/ — url(fonts/x.woff2)
  // would 404 from anywhere else.
  const head = [...new Set(imports)].join('\n');
  return (head ? head + '\n' : '')
    + '/* Built by scripts/build-bundles.mjs from the files named below.\n'
    + '   Do not edit: edit the parts, then rerun the builder. */\n'
    + parts.join('\n');
}

export function buildJs(files) {
  const parts = [];
  for (const file of files) {
    const path = DIR + file;
    if (!existsSync(path)) throw new Error(`asset-bundles.php lists a missing file: ${path}`);
    const src = readFileSync(path, 'utf8');
    if (/^\s*(import|export)\s/m.test(src)) {
      throw new Error(`${file} is an ES module; it cannot go in a classic bundle. `
        + 'Keep it as its own <script type="module"> tag.');
    }
    /* Each part is wrapped and its own semicolon-termination made explicit.
     * These files are IIFEs, but one ending without a semicolon followed by a
     * line opening with ( is a function call across the join, which is how a
     * concatenated bundle usually breaks. */
    parts.push(`/* ${file} */\n;${src.trim()}\n`);
  }
  return '/* Built by scripts/build-bundles.mjs from the files named below.\n'
    + '   Do not edit: edit the parts, then rerun the builder. */\n'
    + parts.join('\n');
}

export function expected() {
  const out = {};
  for (const [name, spec] of Object.entries(bundles())) {
    if (spec.css?.length) out[`${DIR}b-${name}.css`] = buildCss(spec.css);
    if (spec.js?.length) out[`${DIR}b-${name}.js`] = buildJs(spec.js);
  }
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  let wrote = 0;
  for (const [path, content] of Object.entries(expected())) {
    const before = existsSync(path) ? readFileSync(path, 'utf8') : null;
    if (before !== content) { writeFileSync(path, content); wrote++; }
    const parts = content.split('\n').filter((l) => /^\/\* [a-z0-9-]+\.(css|js) \*\/$/.test(l)).length;
    console.log(`${path.padEnd(32)} ${String(content.length).padStart(7)} bytes  from ${parts} files`);
  }
  console.log(wrote ? `\n${wrote} bundle(s) written.` : '\nAll bundles already current.');
}
