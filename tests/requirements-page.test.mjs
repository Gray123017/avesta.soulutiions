/* What to bring, per way of applying, taken from the file that enforces it.
 *
 * Gray asked for the requirements each kind of applicant needs. They already
 * existed, twice over and in neither a useful place: as a list inside
 * categories.json that only the application form reads, and as a four-line
 * card on the Apply tab that says the same generic thing to everybody —
 * "NRC front & back, active phone number, income / employer details,
 * security documents if applicable". Somebody deciding whether they can
 * apply at all, before signing up, could not find out.
 *
 * So this is a page: one section per category, listing exactly the documents
 * that category's validation will ask for, by the names categories.json
 * already gives them.
 *
 * The whole point is that it comes from that file. A hand-written list on a
 * page is a second source of truth for a question with real consequences —
 * somebody travels to Ndola with the wrong papers — and the two would drift
 * the first time a requirement changed. categories-lib.php enforces the same
 * file server-side, so what is promised here is what is required.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const cats = JSON.parse(readFileSync('assets/avesta/categories.json', 'utf8'));
const page = readFileSync('requirements.php', 'utf8');

test('the page exists and is reachable without an account', () => {
  /* Anyone weighing up whether to apply needs this before they sign up. */
  assert.doesNotMatch(page, /requireRole|requireLogin|av_require/,
    'this page must not be behind a login — it is what somebody reads to '
    + 'decide whether applying is worth their trip');
});

test('THE ONE THAT MATTERS: the list is read from the file that enforces it', () => {
  assert.match(page, /categories\.json|av_categories|categories-lib/,
    'the requirements must be read from categories.json, not written out '
    + 'again here — a second copy drifts, and somebody travels to Ndola with '
    + 'the wrong papers');

  // No hand-typed document names.
  for (const label of Object.values(cats.documentLabels)) {
    assert.ok(!page.includes(label),
      `"${label}" is typed into the page; it should come from documentLabels`);
  }
  for (const c of Object.values(cats.categories)) {
    assert.ok(!page.includes(c.label),
      `"${c.label}" is typed into the page; it should come from the category`);
  }
});

test('every category is covered, and none is invented', () => {
  /* Looping the file means a category added later appears by itself, and one
   * that does not exist cannot be advertised. */
  assert.match(page, /foreach|array_map/,
    'the page should loop the categories rather than name them one by one');

  const ids = Object.keys(cats.categories);
  assert.equal(ids.length, 3, 'expected the three ways of applying');
  for (const id of ids) {
    assert.ok(cats.categories[id].documents?.length >= 2,
      `${id} should list what it needs`);
  }
});

test('security is stated where it is actually required', () => {
  /* The difference that decides whether somebody can apply at all: working
   * for yourself means putting something up as security. Saying so on this
   * page is the difference between a wasted journey and an informed one. */
  const needsSecurity = Object.entries(cats.categories)
    .filter(([, c]) => c.collateralRequired).map(([id]) => id);
  assert.deepEqual(needsSecurity, ['self_employed'],
    'this test assumes self-employed is the secured route');

  assert.match(page, /collateralRequired/,
    'the page should say which route needs security, from the same file');
  assert.match(page, /collateralLabel/,
    'and describe it in the published words');
});

test('it claims no licence and promises no approval', () => {
  /* The Money Lenders Licence number does not exist yet, and a requirements
   * page is exactly where "approved" creeps in. */
  assert.doesNotMatch(page, /\blicen[sc]ed\b/i, 'no licence claim');
  assert.doesNotMatch(page, /\bguarantee|\bpre-?approved|\binstant\b/i, 'no promise');
});

test('it can be printed, because people bring paper to an office', () => {
  assert.match(page, /@media print|window\.print/,
    'somebody collecting documents wants this on paper or on a phone screen '
    + 'they can show at the counter');
});
