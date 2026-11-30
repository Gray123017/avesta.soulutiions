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
  assert.match(page, /\$av_prerender\s*=\s*\[/, 'the allowed routes should be a fixed list');
  assert.match(page, /isset\(\$av_prerender\[\$av_page\]\)/,
    'the page parameter must be looked up in that list, not concatenated into a path');
  assert.doesNotMatch(page, /prerendered\/'\s*\.\s*\$av_page/,
    'the raw query parameter must never be concatenated into the path');
});

test('an unknown route still renders, just without the head start', opts, () => {
  const html = execFileSync(php, ['index.php'],
    { encoding: 'utf8', env: { ...process.env, QUERY_STRING: 'page=nonsense' } });
  // The fallback is still correct, only slower to say anything.
  assert.ok(textOf(html).length > 50, 'an unknown route should still serve the fallback');
});
