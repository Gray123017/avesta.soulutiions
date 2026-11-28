import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync, spawnSync} from 'node:child_process';

/* The three ways in, and the two rules that make them mean anything.
 *
 * categories.json has published three channels since 3 November, and
 * categories-lib.php has enforced their document lists since. Two things it
 * did not enforce, and both matter more than documents:
 *
 *   Anybody could apply as company_employee. That channel asks for no bank
 *   statement and takes no security, on the understanding that the employer
 *   deducts at payroll — so an applicant who simply ticked it got the
 *   lightest paperwork in the system with nobody vouching for the salary.
 *
 *   Nothing ever checked that an application carried a way to repay.
 *   repay_method appeared nowhere in api.php. The form asked, so in practice
 *   one arrived; an edited form, or a replayed request, did not have to
 *   supply one at all.
 *
 * Fixing the second is what makes the first safe to relax for one channel:
 * an employee on a register does not need to nominate a method because the
 * deduction is the method, and everybody else now must.
 */

const php = process.env.AVESTA_TEST_PHP || 'php';
const hasPhp = spawnSync(php, ['-v']).status === 0;
const cfg = JSON.parse(readFileSync('assets/avesta/categories.json', 'utf8'));

/** Runs a snippet with categories-lib and employers-lib on a throwaway store. */
function run(body) {
  const dir = mkdtempSync(join(tmpdir(), 'avesta-paths-'));
  try {
    const out = execFileSync(php, ['-d', 'error_reporting=E_ALL', '-r',
      `require "categories-lib.php"; require "employers-lib.php";
       av_employers_path(${JSON.stringify(join(dir, 'employers.json'))});
       ${body}`], {encoding: 'utf8'});
    try { return JSON.parse(out); }
    catch { throw new Error('did not return JSON:\n' + out.slice(0, 1500)); }
  } finally { rmSync(dir, {recursive: true, force: true}); }
}

/** Every document the given channel asks for, so a test can isolate one rule. */
function papers(key) {
  const docs = cfg.categories[key].documents || [];
  const payload = {applicant_category: key};
  for (const d of docs) payload[d] = 'data:image/png;base64,iVBORw0KGgo=';
  if (cfg.categories[key].collateralRequired) {
    payload.security_items = [{description: 'Toyota Corolla, ABC 1234'}];
  }
  return payload;
}

/* ───────────────── the channel that skips the paperwork ───────────────── */

test('THE ONE THAT MATTERS: nobody applies through the employer channel without being on a register',
  {skip: !hasPhp}, () => {
  const p = {...papers('company_employee'), checkoff_employer: 'Somewhere Plausible Ltd'};
  const r = run(`echo json_encode(av_category_missing(${JSON.stringify(JSON.stringify(p))}
    ? json_decode(${JSON.stringify(JSON.stringify(p))}, true) : [], null, false));`);
  assert.ok(Array.isArray(r));
  assert.ok(r.length > 0,
    'an applicant with no enrolment was accepted into the channel that asks for no bank '
    + 'statement and takes no security, with nobody vouching for the salary');
  assert.match(r.join(' '), /employer|enrol|register/i, 'and the refusal should say why');
});

test('THE ONE THAT MATTERS: an enrolled employee gets in, and is not asked how they will repay',
  {skip: !hasPhp}, () => {
  const p = papers('company_employee');          // deliberately no repay_method
  const r = run(`echo json_encode(av_category_missing(
    json_decode(${JSON.stringify(JSON.stringify(p))}, true), null, true));`);
  assert.deepEqual(r, [],
    'an enrolled employee was blocked, or was asked for a repayment method they do not need — '
    + 'the deduction is the method');
});

test('the other two channels must say how they will repay', {skip: !hasPhp}, () => {
  for (const key of ['employed', 'self_employed']) {
    const p = papers(key);                        // every document, no repay_method
    const r = run(`echo json_encode(av_category_missing(
      json_decode(${JSON.stringify(JSON.stringify(p))}, true), null, false));`);
    assert.ok(r.length > 0, `${key} was accepted with no way to collect from them`);
    assert.match(r.join(' '), /repay|pay (us )?back|repayment/i,
      `${key}: the refusal should name the missing repayment method, got ${JSON.stringify(r)}`);
  }
});

test('a repayment method that is not one we offer is refused', {skip: !hasPhp}, () => {
  const p = {...papers('employed'), repay_method: 'carrier pigeon'};
  const r = run(`echo json_encode(av_category_missing(
    json_decode(${JSON.stringify(JSON.stringify(p))}, true), null, false));`);
  assert.ok(r.length > 0, 'an invented repayment method was accepted');
});

test('a real repayment method satisfies it', {skip: !hasPhp}, () => {
  for (const method of cfg.repaymentMethods || []) {
    const p = {...papers('employed'), repay_method: method};
    const r = run(`echo json_encode(av_category_missing(
      json_decode(${JSON.stringify(JSON.stringify(p))}, true), null, false));`);
    assert.deepEqual(r, [], `${method} should be accepted for the employed channel`);
  }
});

/* ───────────────── the rollout handle ───────────────── */

test('the enrolment rule is published, and can be turned off without a deploy', () => {
  assert.equal(typeof cfg.enforceEnrolmentForChannels, 'boolean',
    'the switch must be in the published file, the same shape as requireCategory, '
    + 'so it can be turned off in seconds if the register turns out to be thin');
  assert.equal(cfg.categories.company_employee.requiresEnrolment, true,
    'the employer channel is the one that depends on a register entry');
  for (const key of ['employed', 'self_employed']) {
    assert.ok(!cfg.categories[key].requiresEnrolment, key + ' must not require an enrolment');
  }
});

test('with the switch off, an unenrolled applicant is let through again',
  {skip: !hasPhp}, () => {
  const p = {...papers('company_employee'), checkoff_employer: 'Somewhere Ltd'};
  const r = run(`$cfg = av_categories_load(); $cfg['enforceEnrolmentForChannels'] = false;
    echo json_encode(av_category_missing(
      json_decode(${JSON.stringify(JSON.stringify(p))}, true), $cfg, false));`);
  assert.deepEqual(r, [], 'turning the switch off must restore exactly the old behaviour');
});

test('a caller that does not know about enrolment is not broken by the new rule',
  {skip: !hasPhp}, () => {
  /* av_category_missing($payload) and ($payload, $cfg) are called from places
   * that have no user in hand. Passing no enrolment must mean "not my
   * business", never "refuse". */
  const p = papers('company_employee');
  const r = run(`echo json_encode(av_category_missing(
    json_decode(${JSON.stringify(JSON.stringify(p))}, true)));`);
  assert.deepEqual(r, [], 'the two-argument form changed behaviour');
});

/* ───────────────── which channels say what ───────────────── */

test('each channel publishes whether it needs a repayment method', () => {
  assert.equal(cfg.categories.company_employee.repaymentMethodRequired, false,
    'payroll deduction is the method; asking again is the bug this fixes');
  for (const key of ['employed', 'self_employed']) {
    assert.equal(cfg.categories[key].repaymentMethodRequired, true,
      key + ' repays directly, so it must nominate a method');
  }
  assert.ok(Array.isArray(cfg.repaymentMethods) && cfg.repaymentMethods.length >= 4,
    'the accepted methods must be published, so the form and the server cannot drift');
});

test('the published methods are the ones the form actually offers', () => {
  const form = readFileSync('app/index.php', 'utf8');
  const offered = [...form.matchAll(/name="repay_method" value="([a-z_]+)"/g)].map(m => m[1]);
  assert.ok(offered.length >= 4, 'could not find the repayment cards in the form');
  for (const m of offered) {
    assert.ok((cfg.repaymentMethods || []).includes(m),
      `the form offers "${m}" but the published list does not include it, so the server will refuse it`);
  }
});
