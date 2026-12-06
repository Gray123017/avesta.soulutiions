/* When the wizard refuses, it has to say so — and nothing may contradict it.
 *
 * Found by filling the application in and pressing Next. Step three refused
 * to advance, and the screen said:
 *
 *     ✓ All set for this step
 *
 * The banner existed. The right words were written into it — "Choose one
 * repayment schedule". Then the class that reveals it was taken straight
 * back off, and the applicant was left reading a tick beside a Next button
 * that would not move.
 *
 * Two separate faults, both in the same two lines:
 *
 *   wizNav calls updateFieldCounter() when validation fails, and
 *   updateFieldCounter calls hideStepBanner() whenever it counts nothing
 *   outstanding. A counter is a convenience; it cannot be allowed to
 *   dismiss a refusal it knows nothing about.
 *
 *   And it did not know. validateStep(3) requires a repayment plan —
 *   repaymentPlan() needs one of the .check-pills chosen — while the
 *   counter only looked at the duration tile and the repayment method. So
 *   it genuinely believed the step was complete while validation did not.
 *
 * Silence would have been better than this. A form that says everything is
 * fine and then refuses is a form people decide is broken.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const app = readFileSync('app/index.php', 'utf8');

function fn(name) {
  const i = app.indexOf('function ' + name);
  assert.notEqual(i, -1, `could not find ${name}()`);
  return app.slice(i, app.indexOf('\n}', i));
}

/* Comments explaining why a call was removed name that call, so strip them
   before looking for one. */
function code(name) {
  return fn(name).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
}

test('THE ONE THAT MATTERS: the field counter cannot dismiss a refusal', () => {
  const counter = code('updateFieldCounter');
  assert.doesNotMatch(counter, /hideStepBanner\s*\(/,
    'updateFieldCounter hides the banner when it counts nothing outstanding, '
    + 'and wizNav calls it on every failed Next — so the explanation of why '
    + 'the step was refused is removed a moment after it is written. '
    + 'Clearing the banner belongs to validation, which already does it in '
    + 'clearStepErrors at the start of the next attempt.');
});

test('the counter knows every rule that can refuse the step it is counting', () => {
  /* The counter saying "all set" while validateStep disagrees is the state
   * that produced a tick beside a dead button. For step three the rule it
   * was missing was the repayment plan. */
  const counter = code('updateFieldCounter');
  const validate = code('validateStep');

  assert.match(validate, /if \(!repaymentPlan\(\)\)/,
    'validateStep(3) should still require a repayment plan');
  assert.match(counter, /repaymentPlan\(\)/,
    'and the counter has to count it, or it will claim the step is complete '
    + 'while validation refuses it');
});

test('the counter uses the same rules on the documents step too', () => {
  /* Same fault, one step further on: two NRC scans uploaded and the counter
     said "All set for this step" while validation refused for a bank
     statement and a collateral photo. The rules exist in one place already
     — avCategoryMissing() for the category's documents — so the counter
     should ask it rather than keep a shorter list of its own. */
  const counter = code('updateFieldCounter');
  const validate = code('validateStep');

  assert.match(validate, /avCategoryMissing\(\)/,
    'validateStep(4) should still ask which of the category documents are missing');
  assert.match(counter, /avCategoryMissing\(\)/,
    'and the counter has to ask the same question, or it reports a step '
    + 'complete that cannot be left');
  assert.match(counter, /collateral1|security_type/,
    'the collateral photo can refuse the step too, so it has to be counted');
});

test('a refusal is visible on every step, including the ones with no banner', () => {
  /* showStepBanner returns silently when a step has no banner element, and
   * steps one and five have none. Step one is covered because its messages
   * sit on the fields themselves. Step five is the last thing between an
   * applicant and a submitted application, so it must not be able to refuse
   * without saying anything. */
  for (const step of [2, 3, 4]) {
    assert.ok(app.includes(`id="step${step}-err-banner"`),
      `step ${step} pushes messages to a banner that does not exist`);
  }

  const validate = fn('validateStep');
  const stepFive = validate.slice(validate.indexOf('step === 5'));
  for (const [what, marker] of [['the terms checkbox', 'agree_terms'],
                                ['the signature', 'sigSigned']]) {
    const i = stepFive.indexOf(marker);
    assert.notEqual(i, -1, `step 5 should check ${what}`);
    const near = stepFive.slice(i, i + 420);
    assert.match(near, /classList\.add\('error'\)|\.textContent\s*=|showStepBanner|style\.display/,
      `step 5 refuses over ${what} without marking anything on screen`);
  }
});

test('the banner is revealed by a class, so nothing can pin it shut', () => {
  assert.match(app, /\.step-error-banner\{[^}]*display:\s*none/,
    'hidden by default');
  assert.match(app, /\.step-error-banner\.visible\{[^}]*display:\s*(flex|block)/,
    'and revealed by the class showStepBanner adds');

  const show = fn('showStepBanner');
  assert.doesNotMatch(show, /style\.display\s*=/,
    'an inline display on the banner would outrank the stylesheet, which is '
    + 'exactly how the per-field messages were lost');
});
