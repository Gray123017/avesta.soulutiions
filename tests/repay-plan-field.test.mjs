/* The payroll deduction engine could not read any real application.
 *
 * av_loan_due_dates() looks for the repayment plan under 'repay_plan' or
 * 'repayment_plan'. The application form has never written either. It writes
 * 'repay_schedule', and it writes the LABEL of the chosen pill rather than
 * its value — so what is actually on a record is the string
 *
 *     "💰 Lump Sum at End"
 *
 * emoji included, not "Lump Sum". av_plan_step() did not recognise that, so
 * av_loan_due_dates() returned null for every application ever submitted,
 * and every line of every employer's deduction schedule read "This loan does
 * not record when it is due, so nothing has been asked for."
 *
 * Which is to say the payroll-deduction feature has never been able to tell
 * an employer what to deduct — not for one loan. It surfaced while building
 * the staff list of company borrowers, where every company showed K 0.00 due
 * against real outstanding balances.
 *
 * These tests use the exact strings the form produces, read out of the form
 * itself, so they fail again the day somebody edits a label.
 */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync, spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';

const php = process.env.AVESTA_TEST_PHP || 'php';
const hasPhp = spawnSync(php, ['-v']).status === 0;
const opts = {skip: !hasPhp && 'php missing'};

/** The repayment pills as the form actually renders them: value and label. */
function pillsFromForm() {
  const src = readFileSync('app/index.php', 'utf8');
  const out = [];
  const re = /<label class="check-pill"><input type="checkbox" value="([^"]*)" onchange="updateRepaymentSchedule\(this\)">\s*<span>([^<]*)<\/span>/g;
  for (const m of src.matchAll(re)) out.push({value: m[1], label: m[2].trim()});
  return out;
}

/** What getCheckboxes() puts on the record: the label text, joined. */
function whatTheFormStores(label) {
  return label;                       // one pill at a time; the form unchecks the others
}

const call = (code) => execFileSync(php, ['-r',
  "require_once __DIR__ . '/remittance-lib.php'; " + code], {encoding: 'utf8'}).trim();

test('the form really does store the label, not the value', opts, () => {
  const pills = pillsFromForm();
  assert.ok(pills.length >= 4, `expected the four repayment pills, found ${pills.length}`);

  const src = readFileSync('app/index.php', 'utf8');
  // getCheckboxes maps to the label's textContent, so the label is what lands
  // on the record. If this ever becomes c.value, these tests should be told.
  assert.match(src, /function getCheckboxes[\s\S]{0,260}closest\('label'\)\.textContent/,
    'this whole file assumes the label text is what is stored');
  assert.match(src, /repay_schedule:\s*getCheckboxes\('#wiz-3 \.check-pills'\)/,
    'and that it is stored under repay_schedule');
});

test('THE ONE THAT MATTERS: every repayment option the form offers can be priced', opts, () => {
  const unreadable = [];
  for (const pill of pillsFromForm()) {
    const stored = whatTheFormStores(pill.label);
    const json = call(
      "$r = ['total_repay' => '5200', 'installments' => 2, 'first_payment' => '2026-11-15', "
      + "'repay_schedule' => " + JSON.stringify(stored).replace(/'/g, "\\'") + "]; "
      + "echo json_encode(av_loan_due_dates($r));");
    if (json === 'null') unreadable.push(`${pill.label}  (value="${pill.value}")`);
  }
  assert.deepEqual(unreadable, [],
    'the deduction engine cannot price these, so an employer is told "this loan does '
    + 'not record when it is due" and nothing is ever collected by payroll:\n  '
    + unreadable.join('\n  '));
});

test('the emoji and the wording around it do not decide whether a loan can be collected', opts, () => {
  /* Same plan, written four ways somebody might reasonably write it. A
   * deduction schedule that works only for one exact spelling is a schedule
   * that silently stops working when a label is tidied up. */
  for (const written of ['Lump Sum', 'lump sum', '💰 Lump Sum at End', 'Lump Sum at End of Term']) {
    const out = call(
      "echo json_encode(av_plan_step(" + JSON.stringify(written) + "));");
    assert.notEqual(out, 'null', `"${written}" should be understood as a single payment`);
    assert.match(out, /"once"/, `"${written}" is one payment, not a series`);
  }
  for (const [written, unit, step] of [
    ['📅 Weekly', 'days', 7], ['Weekly', 'days', 7],
    ['📅 Bi-Weekly', 'days', 14], ['Fortnightly', 'days', 14],
    ['📅 Monthly', 'months', 1],
  ]) {
    const out = call("echo json_encode(av_plan_step(" + JSON.stringify(written) + "));");
    assert.equal(out, JSON.stringify([unit, step]), `"${written}"`);
  }
});

test('something genuinely unrecognised is still refused, not guessed at', opts, () => {
  /* The refusal is the safety property: inventing a cadence would take money
   * off a real person's wages on a date nobody agreed to. */
  for (const written of ['', 'whenever', 'quarterly-ish', '🙂']) {
    const out = call("echo json_encode(av_plan_step(" + JSON.stringify(written) + "));");
    assert.equal(out, 'null', `"${written}" must not be turned into a schedule`);
  }
});

test('a real application, stored the way the form stores it, prices correctly', opts, () => {
  const json = call(
    "$r = ['_key' => 'L1', 'total_repay' => '5200', 'installments' => 4, "
    + "'first_payment' => '2026-11-08', 'repay_schedule' => '\\u{1F4C5} Weekly']; "
    + "echo json_encode(av_loan_due_dates($r));");
  const dates = JSON.parse(json);
  assert.equal(dates.length, 4, 'four weekly instalments');
  assert.deepEqual(dates.map(d => d.date),
    ['2026-11-08', '2026-11-15', '2026-11-22', '2026-11-29']);
  assert.equal(dates.reduce((t, d) => t + d.ngwee, 0), 520000,
    'the instalments must add up to the total, to the ngwee');
});
