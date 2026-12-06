// What a phone shows per screen.
//
// The request behind these rules was to lay clickable options out horizontally so
// the pages stop being a long vertical trail. Measured at 360px, that works for
// some groups and backfires badly for others, because most cards on this site are
// themselves horizontal rows: an icon or play button beside a text column. Halve
// such a card's width and the text column does not halve, it collapses, and one
// sentence becomes seven lines. The card grows taller faster than halving the row
// count saves.
//
// The numbers, taken on the real pages rather than guessed:
//
//   .demo-grid  two columns  ->  section 2181px -> 2589px   408px WORSE
//   .card-grid  two columns  ->  IT services    +113px      WORSE
//   .dc-line    clamped      ->  section 2181px -> 1946px   235px better
//   .choice-links two cols   ->  4 rows -> 2 rows            better
//
// So these assertions pin the directions that measured positive and, just as
// importantly, pin the two that measured negative so nobody re-applies them as an
// obvious improvement. If you want to change one, re-measure first; the comment in
// each stylesheet says what to measure.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '');

const demos      = strip(read('assets/avesta/demos.css'));
const styles     = strip(read('assets/avesta/styles.css'));
const responsive = strip(read('assets/avesta/responsive.css'));

test('the demo cards stay one per row on a phone', () => {
  // Two columns squeezed the text column to 79px and cost 408px.
  // Counted rather than scanned per media block, so the assertion does not depend
  // on how the stylesheet happens to be line-wrapped: the column count for this
  // grid is declared in exactly one place, the base rule.
  const decls = demos.match(/\.demo-grid\s*\{[^}]*grid-template-columns/g) || [];
  assert.equal(decls.length, 1,
    `.demo-grid declares its columns ${decls.length} times; exactly one base rule is `
    + 'expected. A second, narrower rule measured 408px taller on the landing page.');
});

test('the demo card description is clamped on a phone', () => {
  // This is where the height actually was: 7 lines of secondary text per card.
  assert.match(demos, /@media[^{]*max-width[^{]*\{[^}]*\.dc-line[^}]*line-clamp/,
    '.dc-line must be clamped on phones; that is the 235px saving');
});

test('the two choice cards keep their links two across', () => {
  // One column put four links in four rows inside a card already 503px tall.
  assert.match(styles, /\.choice-links\{[^}]*grid-template-columns:repeat\(2,/,
    '.choice-links must be two columns');
  const narrow = styles.match(/@media\s*\(max-width:\s*4[0-2]\dpx\)\{[^}]*\.choice-links[^}]*\}/g) || [];
  for (const b of narrow) {
    assert.ok(!/\.choice-links\{[^}]*grid-template-columns:\s*1fr/.test(b),
      'a narrow media query forces .choice-links to one column again');
  }
});

test('a long word cannot push a card sideways', () => {
  // .card holds up to 70 characters with a 16-character longest word; in a narrow
  // column that overflowed the viewport before this.
  assert.match(styles, /\.card\{[^}]*overflow-wrap:break-word/,
    '.card needs overflow-wrap so no label can make the page scroll sideways');
});

test('the card grid is not multi-column on a phone', () => {
  // Measured +113px on IT services. Pinned so it is not re-applied.
  // auto-fit is the only reason this grid would wrap rather than take a fixed
  // column count, so its absence is the thing to assert, in either stylesheet,
  // independent of line wrapping.
  for (const [name, css] of [['responsive.css', responsive], ['styles.css', styles]]) {
    assert.ok(!/\.card-grid[^{}]*\{[^}]*repeat\(\s*auto-fit/.test(css),
      `${name} makes .card-grid wrap into columns; that measured 113px worse on IT services`);
  }
});

test('the upload boxes wrap, and no inline style can defeat it', () => {
  // These are small: an icon and a short label. Narrowing them does not add lines.
  const portal = read('app/index.php');
  assert.match(portal, /@media\(max-width:760px\)\{[^}]*\.upload-grid\{grid-template-columns:repeat\(auto-fit,minmax\(13\dpx/,
    'the phone rule for .upload-grid is missing');
  assert.ok(!/style="[^"]*grid-template-columns:repeat\(auto-fit,minmax\(200px/.test(portal),
    'an inline grid-template-columns would override the phone rule, as it did before');
});

test('the phone section padding is the rule that actually applies', () => {
  // styles.css sets 30px inside its 680px block, but responsive.css loads after it
  // and set 54px below 600px, so the styles.css value never reached a phone. Assert
  // the value in the file that wins, or the saving silently disappears again.
  const m = responsive.match(/\.section\s*\{\s*padding:\s*(\d+)px\s+0\s*;?\s*\}/);
  assert.ok(m, 'no .section padding rule in responsive.css');
  assert.ok(Number(m[1]) <= 34,
    `responsive.css sets .section padding to ${m[1]}px; it loads last, so this is the `
    + 'value a phone gets. Keep it at or under 34px.');
});

test('a phone is not given a 48px heading', () => {
  // 3rem spent a third of the first screen on two words.
  const m = styles.match(/@media\(max-width:680px\)\{[\s\S]*?\bh1\{font-size:([\d.]+)rem\}/);
  assert.ok(m, 'no phone h1 size found');
  assert.ok(parseFloat(m[1]) <= 2.4, `phone h1 is ${m[1]}rem; keep it at or under 2.4rem`);
});
