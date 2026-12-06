/* The prerendered pages must not carry values from the build.
 *
 * These files are committed and served to anyone whose JavaScript has not
 * arrived — including search engines and link previews, which never run it.
 * So whatever they contain is what those readers get, indefinitely, until
 * somebody rebuilds.
 *
 * Two values were reaching them from outside the markup:
 *
 *   #calc-start   app.js renders value="${today()}" — the visitor's clock,
 *                 which a build cannot know. Every rebuild wrote the build
 *                 day into the disbursement field.
 *   #fx-source    'updated ' + dateLabel(data.asOf), where asOf is the rate
 *                 feed's own timestamp, fetched through /api.php?action=rates
 *                 while the page was being captured. A crawler then reads a
 *                 freshness date that has nothing to do with the data it is
 *                 looking at, and a build on a machine with no internet bakes
 *                 the error message instead.
 *
 * Neither harmed a visitor with working JavaScript — render() replaces main
 * on boot, so today() runs client-side. Both produced a diff on every single
 * rebuild, which is how they went unnoticed: the noise was the symptom.
 *
 * build-prerender.mjs normalises time-varying content through a selector list
 * it maintains by hand. These two slipped past it. The list is now checked
 * from the outside, against the committed files, so the next one fails here.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const pages = readdirSync('prerendered')
  .filter(f => f.endsWith('.html'))
  .map(f => [f, readFileSync('prerendered/' + f, 'utf8')]);

test('the prerendered pages exist to be checked', () => {
  assert.ok(pages.length >= 8, `expected the public routes, found ${pages.length}`);
});

test('no prerendered page bakes a date into a date field', () => {
  for (const [name, html] of pages) {
    for (const tag of html.match(/<input\b[^>]*>/g) || []) {
      if (!/type="date"/.test(tag)) continue;
      const value = tag.match(/\bvalue="([^"]*)"/);
      assert.ok(!value || value[1] === '',
        `${name} ships a date field pre-filled with "${value && value[1]}". `
        + 'That is the build date, not the visitor\'s.');
    }
  }
});

test('the currency page does not bake the rate feed timestamp', () => {
  const html = pages.find(([n]) => n === 'currency.html')?.[1];
  assert.ok(html, 'currency.html should be prerendered');

  /* app.js ships this line as a placeholder and fills it in after it has
   * fetched rates. The prerendered copy should say what app.js says. */
  assert.match(html, /Loading indicative rates/,
    'the rate line should be the placeholder app.js ships');
  assert.doesNotMatch(html, /updated \d/,
    'a dated rate line in the committed HTML is a freshness claim about data '
    + 'that was fetched at build time and is not in the page at all');
});

test('the builder removes both, rather than relying on the page not to send them', () => {
  // The fix belongs in the builder: app.js is right to render today's date
  // for a visitor, and right to show the feed's date once it has the feed.
  const src = readFileSync('scripts/build-prerender.mjs', 'utf8');
  assert.match(src, /input\[type="date"\]/,
    'the builder should clear date values it cannot know');
  assert.match(src, /#fx-source/,
    'the builder should reset the rate line to its placeholder');
  assert.match(src, /route\(/,
    'the builder should stub the rates endpoint, so the capture does not '
    + 'depend on the network being up or the feed being unchanged');
  assert.match(src, /setFixedTime/,
    'the builder should pin the clock, so two builds of unchanged sources '
    + 'cannot differ');
});
