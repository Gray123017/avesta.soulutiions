/* What an applicant is told when the form will not let them past.
 *
 * Walking the application end to end as a borrower turned up a form that
 * validated correctly and then said nothing about it. On step one, pressing
 * Next with empty fields:
 *
 *   validateStep(1) returned false
 *   seven .f-group elements were given .error
 *   seven messages were written — "Full Name is required", and so on
 *   and not one of them was visible. Measured: visibleErrCount 0.
 *
 * The cause is one line. clearStepErrors sets el.style.display = 'none' as
 * an inline style, and validateStep calls it first thing. An inline style
 * beats a stylesheet rule, so .f-group.error .f-err{display:block} could
 * never win again once the form had been validated even once.
 *
 * From the applicant's side: tap Next, nothing happens, no reason given,
 * the button still looks live. Do that twice on a phone and you leave. The
 * step-3 message ("Please select a loan duration") is written by different
 * code and did show, which is why this was never obvious — the form seemed
 * to explain itself.
 *
 * Also here: the two other things that walk turned up. A signed-in borrower
 * pressing "Apply for a loan" was sent to the public homepage, and the form
 * asked them to type a name and email the account already holds.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const app = readFileSync('app/index.php', 'utf8');
const account = readFileSync('account.php', 'utf8');

function fn(name) {
  const i = app.indexOf('function ' + name);
  assert.notEqual(i, -1, `could not find ${name}()`);
  return app.slice(i, app.indexOf('\n}', i));
}

test('THE ONE THAT MATTERS: clearing errors must not hide them permanently', () => {
  const body = fn('clearStepErrors');

  assert.doesNotMatch(body, /\.style\.display\s*=\s*['"]none['"]/,
    'setting display inline on .f-err outlives the clear: the stylesheet rule '
    + 'that shows the message when its group has .error can never beat it, so '
    + 'every "… is required" is written into an element nobody can see');

  assert.match(body, /removeProperty\(['"]display['"]\)|style\.display\s*=\s*['"]{2}/,
    'clearing should hand control back to the stylesheet');
});

test('the stylesheet is what decides whether a message shows', () => {
  assert.match(app, /\.f-group\.error\s+\.f-err\s*\{[^}]*display:\s*block/,
    'the rule that reveals a message is the one the inline style was beating');
  assert.match(app, /\.f-err\s*\{[^}]*display:\s*none/,
    'and they stay hidden until their group is in error');
});

test('a failed step says which field needs attention, and goes to it', () => {
  const body = fn('validateStep');
  assert.match(body, /focus\(/,
    'the first field that needs filling should be focused, so somebody on a '
    + 'phone is taken to it rather than left looking at an unchanged screen');
});

test('"Apply for a loan" goes to the application', () => {
  const link = account.match(/<a href="([^"]*)"[^>]*>\s*Apply for a loan/);
  assert.ok(link, 'the account page should offer a way to apply');
  assert.notEqual(link[1], 'index.php',
    'index.php is the public marketing page — a borrower who presses '
    + '"Apply for a loan" lands on the homepage and has to find their way back');
  assert.match(link[1], /loans\.php#apply/,
    'loans.php#apply opens the applicant portal on the Apply tab; apply is '
    + 'already in AV_VALID_TABS and the hash is read on load');
});

test('the form does not ask for what the account already knows', () => {
  /* Retyping your own name and email on a phone keyboard, while signed in
     and being greeted by name on the page above, is how a half-finished
     application gets abandoned.

     But it goes through the same path as a returning applicant's details,
     not into the markup. The rule this codebase already settled on is that
     a prefilled form which is quietly wrong is worse than an empty one —
     these values end up on an agreement — so anything filled in is
     announced and asked to be checked. An applicant with no account data
     still gets a blank form and no greeting, exactly as before. */
  assert.match(app, /window\.AV_ACCOUNT=/,
    'the account details should be handed to the page the way AV_MY_LAST is');
  assert.match(app, /function avAccountDetails\(/, 'and read through one accessor');

  const fill = fn('avPrefillFromLast');
  assert.match(fill, /avLastApplication\(\)\s*\|\|\s*avAccountDetails\(\)/,
    'a previous application should still win over the account record');

  const note = fn('avWelcomeBack');
  assert.match(note, /avAccountDetails\(/,
    'filling from the account must be announced, like every other prefill');
  assert.match(note, /check they are right/i,
    'and ask them to check it, because this ends up on an agreement');

  // Only what the account is actually sure of.
  const handoff = app.slice(app.indexOf("window.AV_ACCOUNT="), app.indexOf("window.AV_ACCOUNT=") + 400);
  for (const over of ['dob', 'address', 'occupation', 'income', 'id']) {
    assert.ok(!new RegExp(`'${over}'\\s*=>`).test(handoff),
      `the account does not hold ${over}; guessing it would be the silent-and-wrong case`);
  }
});
