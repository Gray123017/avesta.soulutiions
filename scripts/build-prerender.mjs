/* Render each public route once, at build time, so the HTML carries its own
 * content.
 *
 * Measured on the live site, home page, phone width:
 *
 *                    HTML arrived   content visible
 *   typical mobile       843ms          2041ms
 *   poor connection      663ms          2678ms
 *
 * The page is there in under a second and the visitor reads nothing for
 * another one to two seconds, because every word is produced by app.js:
 * home(), lending(), calculator() and the rest are template literals, and
 * render() assigns the result to main.innerHTML. Until that file has been
 * fetched, parsed and run, <main> holds a one-line fallback. Without
 * JavaScript at all the home page serves 164 words; with it, 515.
 *
 * Writing those pages a second time in PHP would mean two copies of every
 * sentence on the site, drifting apart from the first edit. So this runs the
 * real app.js in a real browser and keeps what it produced. One source of
 * truth, a generated artifact, and a staleness guard — the same shape as the
 * asset bundles.
 *
 * The output is committed, because Hostinger deploys by pulling the
 * repository and runs no build.
 *
 * Run: node scripts/build-prerender.mjs
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:net';

const OUT = 'prerendered';

/* Loaded inside renderAll(), not at the top of the file.
 *
 * check-prerender.mjs imports ROUTES, SOURCES and sourceHashes() from here to
 * compare hashes, which needs no browser — and CI has no browser. A top-level
 * import of Playwright made the guard unrunnable there, which is how this
 * first reached CI: every check passed locally and the pipeline could not
 * even load the file. */
async function playwright() {
  for (const spec of ['playwright', '/opt/npm-tools/node_modules/playwright/index.js']) {
    try { return (await import(spec)).default ?? (await import(spec)); } catch { /* try the next */ }
  }
  throw new Error('Playwright is needed to prerender: npm i -D playwright, then rerun.');
}

/* The routes app.js knows about, from its own `views` map. A route added
 * there and not here simply keeps the old behaviour — slower, never wrong. */
export const ROUTES = {
  'home': '/index.php',
  'lending': '/index.php?page=lending',
  'how-it-works': '/index.php?page=how-it-works',
  'calculator': '/index.php?page=calculator',
  'about': '/index.php?page=about',
  'contact': '/index.php?page=contact',
  'it': '/index.php?page=it',
  'currency': '/index.php?page=currency',
};

/* Everything the rendered output depends on. If any of it changes, the
 * committed HTML is stale and check-prerender.mjs says so. */
export const SOURCES = [
  // The markup
  'assets/avesta/app.js',
  'assets/avesta/domain.js',
  'assets/avesta/rates.json',
  'assets/avesta/categories.json',
  'assets/avesta/services.json',
  /* And the stylesheets the critical CSS is cut from. Without these the
   * guard would watch only half of what it produces: edit styles.css, and
   * the inlined rules keep the old values while the full sheet that arrives
   * a moment later has the new ones — a page that visibly changes under the
   * reader, with every check green. */
  'assets/avesta/b-home.css',
  'assets/avesta/b-downloads.css',
];

export function sourceHashes() {
  const out = {};
  for (const f of SOURCES) {
    out[f] = createHash('sha256').update(readFileSync(f)).digest('hex').slice(0, 16);
  }
  return out;
}

async function freePort() {
  const s = createServer();
  await new Promise(r => s.listen(0, '127.0.0.1', r));
  const p = s.address().port;
  await new Promise(r => s.close(r));
  return p;
}

export async function renderAll() {
  const php = process.env.AVESTA_TEST_PHP || 'php';
  if (spawnSync(php, ['-v']).status !== 0) throw new Error('php is needed to prerender');
  const { chromium } = await playwright();

  const port = await freePort();
  const server = spawn(php, ['-S', '127.0.0.1:' + port, '-t', '.'], { stdio: 'ignore' });
  const browser = await chromium.launch();
  const pages = {};
  const critical = {};
  try {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await ctx.newPage();
    for (let i = 0; i < 60; i++) {
      try { const r = await page.goto(`http://127.0.0.1:${port}/index.php`); if (r) break; }
      catch { await new Promise(r => setTimeout(r, 100)); }
    }

    for (const [name, path] of Object.entries(ROUTES)) {
      await page.goto(`http://127.0.0.1:${port}${path}`, { waitUntil: 'networkidle' });
      // render() has run once app.js has replaced the fallback.
      await page.waitForFunction(
        () => { const m = document.querySelector('main'); return m && !m.querySelector('.loading'); },
        { timeout: 20000 });

      const html = await page.evaluate(() => {
        const main = document.querySelector('main').cloneNode(true);

        /* Content that depends on when you look at it is not safe to bake.
           The only block like that is the updates strip, which filters by
           Date.now(); render() puts the live one back on hydration. */
        main.querySelectorAll('[data-av-fresh]').forEach(el => el.remove());

        /* A prerendered page has had no interaction, so anything the visitor
           has not done yet must not be frozen as though they had. The quote
           panel shows a worked example once its inputs are read; leaving it
           in would state a loan figure nobody asked for. */
        main.querySelectorAll('[id$="-result"], [id$="-error"], #schedule')
          .forEach(el => { el.innerHTML = ''; });

        return main.innerHTML;
      });

      pages[name] = html.trim();
      critical[name] = await page.evaluate(() => {
        /* The rules needed to paint the first screen, and nothing else.
         *
         * A stylesheet is render-blocking: the browser will not paint until
         * it has arrived. Prerendering put the words in the HTML, and on a
         * poor connection they then sat there unseen — the HTML landed at
         * 662ms and nothing appeared until 2504ms, waiting on 76KB of CSS.
         *
         * So the handful of rules that the first screen needs are inlined
         * in the <head>, where they cost no round trip, and the full sheet
         * loads without blocking.
         *
         * A rule is kept when something it matches is inside the first
         * viewport. Rules that cannot be matched that way are kept whole,
         * because getting those wrong is what makes a page flash: custom
         * properties nothing would "match", @font-face, and the
         * element-level baseline. */
        const FOLD = window.innerHeight;
        const keep = [];
        const inView = (sel) => {
          // A pseudo-class describes a state the first paint does not have;
          // the element it hangs off still has to be found.
          const base = sel.replace(/::?(hover|focus|focus-visible|focus-within|active|visited|target|checked|disabled|before|after|placeholder|selection|marker|backdrop|first-line|first-letter)(\([^)]*\))?/g, '').trim();
          if (!base) return false;
          let els;
          try { els = document.querySelectorAll(base); } catch { return true; }
          for (const el of els) {
            const r = el.getBoundingClientRect();
            if (r.top < FOLD && r.bottom > -1 && (r.width > 0 || r.height > 0)) return true;
          }
          return false;
        };

        const walk = (rules, sink) => {
          for (const rule of rules) {
            // 1 = style, 4 = media, 5 = font-face, 7 = keyframes, 12 = supports
            if (rule.type === 1) {
              const sels = rule.selectorText.split(',').map(s => s.trim());
              // :root and html/body carry the custom properties everything
              // else reads; dropping one leaves every colour undefined.
              const always = sels.some(s => /^(:root|html|body|\*)\b/.test(s));
              const hit = always || sels.some(inView);
              if (hit) sink.push(rule.cssText);
            } else if (rule.type === 4) {
              if (!window.matchMedia(rule.conditionText || rule.media.mediaText).matches) continue;
              const inner = [];
              walk(rule.cssRules, inner);
              if (inner.length) sink.push(`@media ${rule.conditionText || rule.media.mediaText}{${inner.join('')}}`);
            } else if (rule.type === 12) {
              const inner = [];
              walk(rule.cssRules, inner);
              if (inner.length) sink.push(`@supports ${rule.conditionText}{${inner.join('')}}`);
            } else if (rule.type === 5 || rule.type === 7) {
              sink.push(rule.cssText);
            }
          }
        };

        for (const sheet of document.styleSheets) {
          /* Skip the critical CSS this script produced last time.
           *
           * Once index.php inlines it, the builder's own output is a
           * stylesheet in the page it reads, so each run folds the previous
           * run back in and the file grows every build — 11KB to 34KB in a
           * single pass before the size assertion caught it. The full
           * bundle already contains every one of those rules. */
          if (sheet.ownerNode && sheet.ownerNode.id === 'av-critical') continue;

          let rules;
          try { rules = sheet.cssRules; } catch { continue; }   // cross-origin
          if (!rules) continue;
          walk(rules, keep);
        }
        // Order is preserved, but a rule reached through two sheets would
        // otherwise be written twice.
        return [...new Set(keep)].join('\n');
      });
    }
  } finally {
    await browser.close();
    server.kill();
  }
  return { pages, critical };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  if (!existsSync(OUT)) mkdirSync(OUT);
  const { pages, critical } = await renderAll();
  const hashes = sourceHashes();
  for (const [name, html] of Object.entries(pages)) {
    writeFileSync(`${OUT}/${name}.html`, html + '\n');
    const words = html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().split(' ').length;
    console.log(`${(OUT + '/' + name + '.html').padEnd(34)} ${String(html.length).padStart(7)} bytes  ${String(words).padStart(4)} words`);
  }
  for (const [name, css] of Object.entries(critical)) {
    writeFileSync(`${OUT}/${name}.critical.css`, css + '\n');
    console.log(`${(OUT + '/' + name + '.critical.css').padEnd(34)} ${String(css.length).padStart(7)} bytes`);
  }
  writeFileSync(`${OUT}/manifest.json`,
    JSON.stringify({ builtFrom: hashes, routes: Object.keys(pages) }, null, 2) + '\n');
  console.log(`\n${Object.keys(pages).length} routes prerendered.`);
}
