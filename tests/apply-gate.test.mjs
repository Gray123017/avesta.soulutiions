import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Window} from 'happy-dom';

/* The question before the form.
 *
 * Gray asked on 29 November for the three ways in to be asked on their own,
 * before anything is typed, and for the employer channel to stop asking how
 * somebody will repay when the answer is "your employer deducts it".
 *
 * The chooser already existed and was already the first thing in step one,
 * but it sat *above* the rest of the form rather than in front of it: you
 * could fill in half your details and only then discover the channel decides
 * what is needed. These tests cover the three behaviours that changed.
 *
 * They run the real markup and the real functions out of app/index.php, so a
 * rename in the page breaks them rather than quietly passing.
 */

const source = readFileSync('app/index.php', 'utf8');
const cfg = JSON.parse(readFileSync('assets/avesta/categories.json', 'utf8'));

function section(start, end) {
  const a = source.indexOf(start), b = source.indexOf(end, a + start.length);
  assert.ok(a !== -1 && b > a, 'could not find the markup between ' + start + ' and ' + end);
  return source.slice(a, b);
}

/** The chooser, the rest of step one, the progress bar, the nav and step three. */
function boot({enrolled = false} = {}) {
  const w = new Window({settings: {
    enableJavaScriptEvaluation: true, suppressInsecureJavaScriptEnvironmentWarning: true}});

  w.document.body.innerHTML =
    section('<!-- PROGRESS BAR -->', '<div class="form-body">')
    + section('<div class="wiz-panel active" id="wiz-1">', '<!-- ═══ STEP 2')
    + section('<!-- ═══ STEP 3', '<!-- ═══ STEP 4')
    + '<div class="wiz-nav"><button id="wiz-back">Back</button><button id="wiz-next">Next</button></div>';

  w.AV_CATEGORIES = cfg;
  w.AV_MY_EMPLOYER = enrolled
    ? {employer: {id: 'emp_1', name: 'Avanto Group Limited'}, enrolment: {payroll_no: 'AV-0012'}}
    : null;

  w.eval('function saveProgress(){} function updateFieldCounter(){} function showRepayDetail(){}'
    + section('function toggleSecuritySection(', 'let collateralCount = 1;'));
  w.avCategoryRender();
  w.avLockUnavailableChannels();
  w.avGateClose();
  return w;
}

const card = (w, key) =>
  w.document.querySelector('input[name="applicant_category"][value="' + key + '"]');
const shown = (w, id) => {
  const el = w.document.getElementById(id);
  return !!el && el.style.display !== 'none';
};

/* ───────────────── the question comes first ───────────────── */

test('THE ONE THAT MATTERS: nothing to fill in until a way of applying is chosen', () => {
  const w = boot();
  assert.ok(shown(w, 'applicant-category-section'), 'the question itself must be visible');
  assert.ok(!shown(w, 'wizard-progress'),
    'the progress bar implies the form has started; it has not');
  const step1 = w.document.getElementById('wiz-1');
  const others = [...step1.children].filter(el => el.id !== 'applicant-category-section');
  assert.ok(others.length > 0, 'expected step one to have more in it than the chooser');
  for (const el of others) {
    assert.equal(el.style.display, 'none',
      'this was on screen before a channel was chosen: ' + (el.id || el.className));
  }
  assert.equal(w.document.querySelector('.wiz-nav').style.display, 'none',
    'the Next button must not be there to press yet');
  w.happyDOM.close();
});

test('choosing one opens the form', () => {
  const w = boot();
  card(w, 'self_employed').click();
  assert.ok(shown(w, 'wizard-progress'), 'the progress bar should appear once they have chosen');
  const step1 = w.document.getElementById('wiz-1');
  for (const el of [...step1.children]) {
    assert.notEqual(el.style.display, 'none', 'still hidden after choosing: ' + (el.id || el.className));
  }
  assert.notEqual(w.document.querySelector('.wiz-nav').style.display, 'none');
  w.happyDOM.close();
});

/* ───────────────── the employer channel is not self-declared ───────────────── */

test('THE ONE THAT MATTERS: the employer channel cannot be picked by somebody not on a register', () => {
  const w = boot({enrolled: false});
  const employer = card(w, 'company_employee');
  assert.equal(employer.disabled, true,
    'that channel asks for no bank statement and takes no security; ticking it must not be '
    + 'enough on its own');
  assert.match(employer.closest('.method-card').textContent, /register|payroll/i,
    'and it has to say why, or it just looks broken');
  for (const key of ['employed', 'self_employed']) {
    assert.equal(card(w, key).disabled, false, key + ' must stay available to everyone');
  }
  w.happyDOM.close();
});

test('somebody their employer has enrolled can pick it', () => {
  const w = boot({enrolled: true});
  assert.equal(card(w, 'company_employee').disabled, false);
  assert.ok(!w.document.querySelector('.mc-locked'), 'nothing should be locked for them');
  w.happyDOM.close();
});

test('with the rule switched off, the card is available again', () => {
  const w = boot({enrolled: false});
  w.AV_CATEGORIES = {...cfg, enforceEnrolmentForChannels: false};
  // Re-render from scratch the way a reload would.
  w.avCategoryRender();
  w.avLockUnavailableChannels();
  assert.equal(card(w, 'company_employee').disabled, false,
    'turning the switch off must restore the old behaviour here too, not just on the server');
  w.happyDOM.close();
});

/* ───────────────── the question that does not apply ───────────────── */

test('THE ONE THAT MATTERS: an enrolled employee is not asked how they will repay', () => {
  const w = boot({enrolled: true});
  card(w, 'company_employee').click();
  assert.ok(!shown(w, 'repay-method-block'),
    'they were told repayments come off their salary and then asked to choose cash or a wallet');
  assert.ok(shown(w, 'repay-payroll-note'), 'and something should say why the question is gone');
  assert.match(w.document.getElementById('repay-payroll-note').textContent, /salary/i);
  w.happyDOM.close();
});

test('everybody else is still asked, and changing your mind brings it back', () => {
  const w = boot({enrolled: true});
  for (const key of ['employed', 'self_employed']) {
    card(w, key).click();
    assert.ok(shown(w, 'repay-method-block'), key + ' must still nominate a method');
    assert.ok(!shown(w, 'repay-payroll-note'));
  }
  card(w, 'company_employee').click();
  assert.ok(!shown(w, 'repay-method-block'));
  card(w, 'employed').click();
  assert.ok(shown(w, 'repay-method-block'), 'the question did not come back');
  w.happyDOM.close();
});

test('switching to the employer channel clears any method already picked', () => {
  /* Otherwise the record carries a nominated method the applicant can no
   * longer see, and the server is told something nobody chose. */
  const w = boot({enrolled: true});
  card(w, 'employed').click();
  const cash = w.document.querySelector('input[name="repay_method"][value="cash"]');
  assert.ok(cash, 'the repayment cards are missing from the harness');
  cash.checked = true;
  card(w, 'company_employee').click();
  assert.equal(w.document.querySelector('input[name="repay_method"]:checked'), null,
    'a method stayed selected under a hidden question');
  w.happyDOM.close();
});

/* ───────────────── it degrades ───────────────── */

test('the gate is presentation only: without the script the form is simply all there', () => {
  /* The gate hides at runtime and must not be baked into the markup, or a
   * script that fails to run leaves an applicant staring at a page with no
   * form on it. Plenty of other sections in step one do start hidden —
   * collateral, the check-off fields, the guarantor block — but those are the
   * existing per-channel reveals, which predate this and are the chooser's
   * job, not the gate's. What matters is that the gate's own three targets
   * are visible in the markup. */
  const step1 = section('<div class="wiz-panel active" id="wiz-1">', '<!-- ═══ STEP 2');
  const progress = section('<!-- PROGRESS BAR -->', '<div class="form-body">');

  const startsHidden = (html, id) => {
    const m = html.match(new RegExp('id="' + id + '"[^>]*', 'i'));
    return !!m && /display:\s*none/i.test(m[0]);
  };
  assert.ok(!startsHidden(progress, 'wizard-progress'), 'the progress bar is hidden in the markup');
  assert.ok(!startsHidden(step1, 'applicant-category-section'),
    'the question itself is hidden in the markup, so a broken script hides the whole form');
  assert.doesNotMatch(source.slice(source.indexOf('<div class="wiz-nav">'),
                                   source.indexOf('<div class="wiz-nav">') + 120),
    /display:\s*none/i, 'the navigation is hidden in the markup');

  // And the gate does its hiding in script, where it can be undone.
  assert.match(source, /function avGateClose\(\)/);
  assert.match(source, /function avGateOpen\(\)/);
});
