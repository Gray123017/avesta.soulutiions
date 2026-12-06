/* Setting the date the schedule hangs on, where staff can actually reach it.
 *
 * The schedule is carried as weeks — "1 week after disbursement" — until
 * there is a disbursement date to turn it into days. That was the right
 * half of the fix. The other half, which I claimed and did not deliver,
 * was giving staff a way to set that date.
 *
 * I added disburse_date and last_payment to an edit schema in
 * app/index.php. The staff portal is app/admin.php. portal.php requires
 * admin.php, loans.php requires index.php, and openEditModal is defined in
 * index.php with nothing in any staff-reachable screen calling it —
 * measured: zero elements with an openEditModal handler, and no record tab
 * on loans.php for a staff account. So the fields were added to an editor
 * nobody could open, and the weeks could never have become dates.
 *
 * It is the second time the same mistake was made on the same pair of
 * files, the first being a record view fixed only on the borrower's side.
 * Hence a test that names both portals rather than one.
 *
 * Where the date comes from: marking a loan Disbursed is the moment it is
 * known, so that is when it is recorded, and it stays editable because a
 * loan is sometimes marked up a day late.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const admin = readFileSync('app/admin.php', 'utf8');
const applicant = readFileSync('app/index.php', 'utf8');

test('THE ONE THAT MATTERS: staff can set the disbursement date in their own portal', () => {
  /* portal.php requires app/admin.php. A control in app/index.php is not a
   * control staff have. */
  assert.match(admin, /avSetDisburseDate|id="disburse-date-input"/,
    'the staff portal needs its own way to set the date the whole repayment '
    + 'schedule is counted from');

  const fn = admin.slice(admin.indexOf('function avSetDisburseDate'));
  assert.ok(fn.length > 0, 'and a handler for it');
  assert.match(fn.slice(0, 900), /saveRecord|pushStatusToRemote/,
    'which has to persist, not just redraw');
});

test('setting it fills the payment dates from the weeks already stored', () => {
  const fn = admin.slice(admin.indexOf('function avSetDisburseDate'),
                         admin.indexOf('function avSetDisburseDate') + 1200);
  assert.match(fn, /first_payment_weeks/,
    'the first payment is that many weeks after the date just set');
  assert.match(fn, /last_payment_weeks/, 'and the last');
  assert.match(fn, /first_payment\s*=|first_payment'\]\s*=/,
    'and the computed date has to be written back');
});

test('marking a loan disbursed records the day it happened', () => {
  const fn = admin.slice(admin.indexOf('function updateStatus'),
                         admin.indexOf('function updateStatus') + 1400);
  assert.match(fn, /Disbursed/, 'updateStatus should still know that status');
  assert.match(fn, /disburse_date/,
    'marking it Disbursed is the moment the date is known, so it should be '
    + 'recorded then rather than waiting for somebody to remember');
});

test('both portals word an unset schedule the same way', () => {
  /* The borrower reading their own application and the staff member
   * deciding on it must not see different things. Both dates, both files. */
  for (const [name, src] of [['app/admin.php', admin], ['app/index.php', applicant]]) {
    for (const field of ['first_payment', 'last_payment']) {
      const line = src.split('\n').find((l) =>
        /First Payment Date|Last Payment Date/.test(l) && l.includes(field));
      assert.ok(line, `${name} should show ${field}`);
      assert.match(line, /avScheduleText/,
        `${name} shows ${field} raw, so it reads "—" where the other portal `
        + 'says how many weeks after disbursement it falls');
    }
  }
});
