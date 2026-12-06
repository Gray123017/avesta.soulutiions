/* Choosing how long to borrow for, without a mouse.
 *
 * The five duration tiles were bare <div>s carrying an onclick. No role, no
 * tabindex, no selection state. Measured on the live form: nothing in the
 * group could take keyboard focus and a screen reader was told nothing
 * about what they were or which was chosen.
 *
 * This is the field that sets the interest rate and the total repayable,
 * and the step cannot be left without it. So somebody applying with a
 * keyboard, or with a screen reader, could not take out a loan — not
 * "found it awkward", could not complete the application at all.
 *
 * The rest of this form already does it properly. The category chooser, the
 * security type, the disbursement method and the repayment method are all
 * native radios behind labels. Only this one group was drawn rather than
 * built, presumably because the tiles wanted a layout a radio could not
 * easily carry.
 *
 * What it needs is the pattern for a group of exclusive choices: a
 * radiogroup with a name, radios that say whether they are checked, one
 * tab stop for the whole group rather than five, and the arrow keys moving
 * between them. The mouse path is untouched.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const app = readFileSync('app/index.php', 'utf8');
const tiles = [...app.matchAll(/<div class="dur-tile"[^>]*>|<div class="dur-tile" id="dur-tile-custom"[^>]*>/g)]
  .map((m) => m[0]);

test('THE ONE THAT MATTERS: every choice can be reached and named', () => {
  const all = [...app.matchAll(/<div[^>]*class="dur-tile"[^>]*>/g)].map((m) => m[0]);
  assert.equal(all.length, 5, `expected the five duration tiles, found ${all.length}`);

  for (const tile of all) {
    const what = tile.match(/selectDur\(this,(\d+)/)?.[1] || 'custom';
    assert.match(tile, /role="radio"/,
      `the ${what}-week tile is not announced as a choice`);
    assert.match(tile, /tabindex="(0|-1)"/,
      `the ${what}-week tile cannot take keyboard focus, so this term cannot be chosen `
      + 'without a mouse — and the step cannot be left without choosing one');
    assert.match(tile, /aria-checked="(true|false)"/,
      `the ${what}-week tile never says whether it is the one selected`);
  }
});

test('the five are one group with a name, and one tab stop', () => {
  const row = app.match(/<div class="dur-rate-row"[^>]*>/);
  assert.ok(row, 'the tiles should sit in a group');
  assert.match(row[0], /role="radiogroup"/,
    'without a group the five read as five unrelated controls');
  assert.match(row[0], /aria-(labelledby|label)=/,
    'and the group should say what is being chosen');

  /* Roving tabindex: tabbing through the form should pass the group once,
   * not stop at all five. */
  const all = [...app.matchAll(/<div[^>]*class="dur-tile"[^>]*>/g)].map((m) => m[0]);
  const stops = all.filter((t) => /tabindex="0"/.test(t));
  assert.equal(stops.length, 1,
    `${stops.length} of the tiles are tab stops; a radio group is one stop and `
    + 'the arrow keys move within it');
});

test('the arrow keys move between the terms', () => {
  assert.match(app, /function avDurKeys|dur-rate-row[\s\S]{0,200}keydown/,
    'a radiogroup that cannot be operated with the arrow keys is only '
    + 'half-built: focus lands on it and then nothing moves');
  const handler = app.slice(app.indexOf('function avDurKeys'));
  assert.match(handler.slice(0, 1400), /ArrowRight|ArrowDown/, 'forwards');
  assert.match(handler.slice(0, 1400), /ArrowLeft|ArrowUp/, 'and back');
});

test('choosing one says so, however it was chosen', () => {
  /* Both paths — the four fixed terms and the custom one — have to leave
   * the group in a state a screen reader can read back, or selection is
   * invisible to anyone not looking at the colours. */
  assert.match(app, /function avDurSelected/,
    'one place should set the selected state, so the two selection paths '
    + 'cannot drift');
  for (const caller of ['selectDur', 'selectLongTermDur']) {
    const i = app.indexOf('function ' + caller);
    assert.notEqual(i, -1, `${caller} should exist`);
    assert.match(app.slice(i, i + 1200), /avDurSelected\(/,
      `${caller} should mark the choice through the shared helper`);
  }
});

test('the published rates still come from one place', () => {
  /* Guard against the fix quietly becoming a second home for the rate card:
   * these tiles print percentages, and rates.json is where they live. */
  const json = JSON.parse(readFileSync('assets/avesta/rates.json', 'utf8'));
  // terms carries a _comment alongside the week numbers.
  const published = Object.entries(json.terms)
    .filter(([w]) => /^\d+$/.test(w))
    .map(([w, r]) => [Number(w), Number(r)]);
  assert.ok(published.length >= 4, 'expected the published terms');
  for (const [weeks, rate] of published) {
    if (weeks > 4) continue;              // the custom tile covers longer terms
    assert.ok(app.includes(`selectDur(this,${weeks},${rate})`),
      `the ${weeks}-week tile does not pass the published rate of ${rate}%`);
  }
});
