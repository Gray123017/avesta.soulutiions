/* The public pages carry their own words.
 *
 * Measured on the live site before this, home page, phone width:
 *
 *                    HTML arrived   content visible
 *   typical mobile       843ms          2041ms
 *   poor connection      663ms          2678ms
 *
 * The page was there in under a second and said nothing for another one to
 * two seconds. Every sentence on the public site is a template literal in
 * app.js — home(), lending(), it() — assigned to main.innerHTML by render(),
 * so until that file had been fetched, parsed and run, <main> held a
 * one-line fallback. Served without JavaScript the home page was 164 words.
 *
 * Rewriting those pages in PHP would have meant two copies of every sentence
 * on the site, drifting apart from the first edit, so instead the real
 * app.js is run in a real browser at build time and its output committed.
 * These tests hold the parts of that which can go wrong quietly.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';

const php = process.env.AVESTA_TEST_PHP || 'php';
const hasPhp = spawnSync(php, ['-v']).status === 0;
const opts = { skip: !hasPhp && 'php missing' };

const ROUTES = ['home', 'lending', 'how-it-works', 'calculator', 'about',
                'contact', 'it', 'currency'];

const textOf = (html) => html.replace(/<script[\s\S]*?<\/script>/g, ' ')
  .replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

test('every route app.js can render has a prerendered page', () => {
  for (const r of ROUTES) {
    assert.ok(existsSync(`prerendered/${r}.html`), `prerendered/${r}.html is missing`);
  }
});

test('THE ONE THAT MATTERS: the home page says something without JavaScript', opts, () => {
  const html = execFileSync(php, ['index.php'], { encoding: 'utf8' });
  const words = textOf(html).split(' ').length;

  // 164 before this change: a greeting and five links.
  assert.ok(words > 400,
    `the home page serves ${words} words without JavaScript; it used to serve 164 and `
    + 'the whole point of prerendering is that this number is large');

  // Specific, so that "lots of words" cannot pass on boilerplate alone.
  const text = textOf(html);
  assert.match(text, /Avesta/, 'the brand should be in the served HTML');
  assert.match(text, /Lending|loan/i, 'what the company does should be in the served HTML');
});

test('the prerendered page is what app.js produces, not a second copy written by hand', () => {
  /* The failure this guards against is two renderers drifting. There is only
   * one renderer: scripts/build-prerender.mjs runs app.js and keeps the
   * output, and nothing else may write these files. */
  const builder = readFileSync('scripts/build-prerender.mjs', 'utf8');
  assert.match(builder, /chromium/, 'the pages must come from running the real app.js');
  assert.match(builder, /main\.innerHTML|querySelector\('main'\)/,
    'and from the same <main> the browser renders');

  for (const r of ROUTES) {
    const html = readFileSync(`prerendered/${r}.html`, 'utf8');
    assert.ok(textOf(html).length > 200, `prerendered/${r}.html rendered almost nothing`);
  }
});

test('nothing time-dependent is baked into a page that is served for weeks', () => {
  /* freshUpdates() filters by Date.now() against the file's _staleAfterDays,
   * so the updates strip is correct on the day it is built and wrong later.
   * A prerender is made once and served until the next deploy. */
  const app = readFileSync('assets/avesta/app.js', 'utf8');
  assert.match(app, /data-av-fresh/,
    'the time-dependent section must be marked so the builder can drop it');

  const builder = readFileSync('scripts/build-prerender.mjs', 'utf8');
  assert.match(builder, /\[data-av-fresh\][\s\S]{0,80}remove\(\)/,
    'and the builder must actually drop it');

  for (const r of ROUTES) {
    assert.doesNotMatch(readFileSync(`prerendered/${r}.html`, 'utf8'), /data-av-fresh/,
      `prerendered/${r}.html still contains the time-dependent block`);
  }
});

test('no worked example is frozen into a page nobody has interacted with', () => {
  /* The quote panels fill #quick-result and #calc-result once their inputs
   * are read. Baking that would put a loan figure in front of somebody who
   * had not asked for one, and it would be the build machine's figure. */
  for (const r of ROUTES) {
    const html = readFileSync(`prerendered/${r}.html`, 'utf8');
    for (const id of ['quick-result', 'calc-result', 'schedule']) {
      const m = html.match(new RegExp(`id="${id}"[^>]*>([\\s\\S]{0,400}?)</`, 'i'));
      if (m) {
        assert.equal(textOf(m[1]), '',
          `prerendered/${r}.html has content frozen into #${id}: ${textOf(m[1]).slice(0, 80)}`);
      }
    }
  }
});

test('the route is matched against a list, never used as a file path', () => {
  const page = readFileSync('index.php', 'utf8');
  assert.match(page, /\$av_routes\s*=\s*\[/, 'the allowed routes should be a fixed list');
  assert.match(page, /\$av_route\s*=\s*\$av_routes\[\$av_page\]\s*\?\?\s*''/,
    'the page parameter must be looked up in that list, not concatenated into a path');

  /* The whole point: whatever arrives in ?page= is a key, never a path
   * fragment. Both the markup and the inlined CSS are addressed by the
   * looked-up name. */
  assert.doesNotMatch(page, /prerendered\/'\s*\.\s*\$av_page/,
    'the raw query parameter must never be concatenated into the path');
  assert.match(page, /'\/prerendered\/'\s*\.\s*\$av_route\s*\.\s*'\.html'/,
    'the page file must be addressed by the looked-up route');
  assert.match(page, /av_critical_css\(\$av_route\)/,
    'and so must the inlined stylesheet');
});

test('an unknown route still renders, just without the head start', opts, () => {
  const html = execFileSync(php, ['index.php'],
    { encoding: 'utf8', env: { ...process.env, QUERY_STRING: 'page=nonsense' } });
  // The fallback is still correct, only slower to say anything.
  assert.ok(textOf(html).length > 50, 'an unknown route should still serve the fallback');
});

test('the first screen can be painted from the document alone', () => {
  /* A stylesheet is render-blocking, so prerendering alone put the words in
   * the HTML and left them unseen: on a poor connection the HTML landed at
   * 662ms and nothing appeared until 2504ms, the browser holding the paint
   * for 76KB of CSS.
   *
   * The rules the first screen needs are inlined instead. The number that
   * matters is the ratio: if the "critical" file ever approaches the size of
   * the bundle, it is not critical CSS, it is the whole sheet in the HTML of
   * every page, uncached. */
  for (const r of ROUTES) {
    const path = `prerendered/${r}.critical.css`;
    assert.ok(existsSync(path), `${path} is missing`);
    const css = readFileSync(path, 'utf8');
    assert.ok(css.length > 1500, `${path} is too small to paint anything`);

    // The custom properties everything else reads. Without them the page
    // paints with every colour undefined, which is worse than unstyled.
    assert.match(css, /:root/, `${path} has no :root, so the colour tokens are missing`);
  }

  const bundle = readFileSync('assets/avesta/b-home.css', 'utf8').length;
  const critical = readFileSync('prerendered/home.critical.css', 'utf8').length;
  assert.ok(critical < bundle * 0.35,
    `the inlined CSS is ${Math.round(100 * critical / bundle)}% of the whole bundle `
    + '(' + critical + ' of ' + bundle + ' bytes); at that size it belongs in the '
    + 'cached file, not in every page');
});

test('the full stylesheet still arrives for someone with JavaScript off', () => {
  /* The non-blocking load works by asking for the sheet as media="print" and
   * handing it back to every medium on load. With JavaScript off that onload
   * never runs, so without the <noscript> copy the visitor keeps a print
   * stylesheet for ever and the site is unstyled. */
  const php = readFileSync('asset-bundles.php', 'utf8');
  assert.match(php, /media="print"/, 'the async load should not block the first paint');
  assert.match(php, /<noscript><link rel="stylesheet"/,
    'and must still deliver the stylesheet when onload will never fire');

  // Never async without the inlined rules: a page with neither would paint
  // unstyled, which is the one outcome worse than waiting.
  const page = readFileSync('index.php', 'utf8');
  assert.match(page, /\$av_crit === ''\s*\?\s*av_bundle_css\(/,
    'with no critical file the stylesheet must stay render-blocking');
});
