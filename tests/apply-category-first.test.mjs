/* The three ways of applying have to be the first thing on the Apply tab.
 *
 * They already existed, and the form already opened over them as a dialog.
 * What an applicant actually met first was a loan-agreement header and an
 * "Application checklist" card telling them what to have ready — so the
 * question that decides what the rest of the form asks for was the fourth
 * thing on the page, below two blocks of preamble. On a phone that is a
 * screen and a half of scrolling before the only control that does anything.
 *
 * Gray asked for it plainly: show the three categories, one gets clicked,
 * that takes you into the form for that category. The data behind it does
 * not change — same rates, same terms; the category decides which details
 * and documents are required, which is what categories.json already says.
 *
 * And having chosen, somebody must be able to change their mind. The warning
 * matters because documents are uploaded per category: a payslip gathered
 * under "formally employed" is not what "I work for myself" asks for, and
 * silently carrying it over would leave an application that looks complete
 * and is not.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync('app/index.php', 'utf8');

/* The Apply tab's markup, from the form card to the dialog that holds the
 * wizard. Reading the order out of the source keeps this test honest about
 * what an applicant meets first. */
const card = src.slice(src.indexOf('<div class="form-card">'), src.indexOf('<dialog id="apply-dialog"'));
const at = (needle) => {
  const i = card.indexOf(needle);
  assert.notEqual(i, -1, `expected to find ${needle} in the Apply tab`);
  return i;
};

test('the three categories come before any other content on the Apply tab', () => {
  const chooser = at('id="applicant-category-section"');
  const checklist = at('class="loan-start-card"');

  assert.ok(chooser < checklist,
    'the "Application checklist" card is above the three categories, so the '
    + 'choice that decides the whole form is not what an applicant meets first');
});

test('the resume prompt may still come first, because it replaces the choice', () => {
  /* The one thing that legitimately outranks the question: somebody with a
   * half-finished application has already answered it. It ships hidden and
   * is shown only when there is something to resume, so in the ordinary case
   * the categories are still first. */
  const banner = card.indexOf('id="resume-banner"');
  assert.notEqual(banner, -1, 'the resume banner should still be on the tab');
  assert.match(card.slice(banner, banner + 200), /display:\s*none/,
    'the resume banner must ship hidden, or it pushes the categories down '
    + 'for every applicant including first-time ones');
});

test('an applicant can go back and change the category they picked', () => {
  assert.match(src, /id="apply-dialog-change"/,
    'the application dialog should offer a way back to the three categories');
});

test('changing it warns about documents gathered under the old category', () => {
  const fn = src.slice(src.indexOf('function avCategoryChangeRequest'));
  assert.ok(fn.length > 0, 'there should be a handler for changing category');

  const body = fn.slice(0, 2000);
  assert.match(body, /confirm\(/,
    'changing category should ask before discarding the path already started');
  assert.match(body, /document/i,
    'and the question should say that uploaded documents are affected, '
    + 'because that is the part that silently invalidates an application');
});

test('the application form stays hidden until a category is chosen', () => {
  /* This is what actually buried the question. A <dialog> with no open
   * attribute is display:none by the browser's own stylesheet, and the
   * whole gate depends on that: avGateOpen() calls showModal(), nothing
   * else hides the form. An unconditional display rule on .apply-dialog
   * beats the browser's, so the entire wizard laid itself out on the page
   * — measured at 844px tall with open=false — and the three cards sat in
   * the middle of a form that was already asking for date of birth.
   *
   * Scoping the rule to [open] also keeps avGateOpen()'s old-browser path
   * working, since that sets the open attribute by hand. */
  for (const rule of src.match(/\.apply-dialog[^{}]*\{[^}]*\}/g) || []) {
    const body = rule.slice(rule.indexOf('{'));
    if (!/display\s*:\s*(flex|block|grid)/.test(body)) continue;

    for (const selector of rule.slice(0, rule.indexOf('{')).split(',')) {
      // Only the dialog itself. .apply-dialog-bar and .apply-dialog > .x are
      // inside it and never show while it is closed.
      const s = selector.trim();
      if (!/^\.apply-dialog(\[[^\]]*\]|::?[\w-]+(\([^)]*\))?)*$/.test(s)) continue;
      assert.match(s, /\[open\]/,
        `"${s}" gives a closed dialog a display, which overrides `
        + 'dialog:not([open]){display:none} and puts the whole form on the page '
        + 'before anyone has chosen how they are applying');
    }
  }
});

test('the categories still come from the published file, not from this page', () => {
  /* The whole point of categories.json is that what an applicant is shown
   * and what categories-lib.php enforces cannot drift. A hard-coded list
   * here would be a second source of truth for the same decision. */
  assert.doesNotMatch(card, /I am formally employed|I work for myself/,
    'category labels belong in assets/avesta/categories.json, which '
    + 'categories-lib.php enforces server-side, not in this markup');
});
