/* The staff portal's list of everyone signed under a company.
 *
 * From the call: "a company applying" means a company that has an agreement
 * with Avesta for its listed employees to borrow, repaid over a stipulated
 * period of about a month — and there should be a separate list in the staff
 * portal for the people signed under one.
 *
 * The number that matters is what each company owes this month. Avesta asks
 * the payroll office for it, the payroll office sees it in their own portal,
 * and if the two disagree somebody has to work out which is right while a
 * deduction is already late. So this view is built from the SAME function the
 * employer's own portal is built from — av_employer_staff_view — and the
 * first test here is the one that proves it, employer by employer.
 */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync, spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';

const php = process.env.AVESTA_TEST_PHP || 'php';
const hasPhp = spawnSync(php, ['-v']).status === 0;
const opts = {skip: !hasPhp && 'php missing'};

/** Run PHP against a throwaway register and loan book, and return the JSON. */
function withFixture(code) {
  const boot = `
    $tmp = sys_get_temp_dir() . '/avbook' . getmypid() . bin2hex(random_bytes(4));
    @mkdir($tmp, 0700, true);
    putenv('AVESTA_EMPLOYERS_FILE=' . $tmp . '/employers.json');
    $_SESSION = ['uid' => 'u-staff', 'role' => 'admin', 'username' => 'tester'];
    require_once __DIR__ . '/employers-lib.php';
    if (function_exists('av_employers_path')) av_employers_path($tmp . '/employers.json');
    av_employers_reset_cache();
  `;
  const out = execFileSync(php, ['-r', boot + code], {encoding: 'utf8', cwd: process.cwd()});
  const brace = out.indexOf('{');
  assert.notEqual(brace, -1, 'expected JSON from the fixture, got:\n' + out.slice(0, 400));
  return JSON.parse(out.slice(brace));
}

test('THE ONE THAT MATTERS: the staff list and the employer portal quote the same figures', opts, () => {
  /* Built from one register with two employers, each with staff carrying
   * live loans, so the comparison is not against an empty book. */
  const result = withFixture(`
    $a = av_employer_create(['name' => 'Kabwe Mining', 'contact_name' => 'A', 'contact_phone' => '0971000001']);
    $b = av_employer_create(['name' => 'Ndola Clinic', 'contact_name' => 'B', 'contact_phone' => '0971000002']);
    $ida = $a['employer']['id']; $idb = $b['employer']['id'];
    $ba = av_employer_add_branch($ida, 'Head office', 'Kabwe');
    $bb = av_employer_add_branch($idb, 'Main', 'Ndola');
    av_employer_enrol($ida, ['user_id' => 'u1', 'name' => 'Mwansa P', 'payroll_no' => 'KM-01', 'branch_id' => $ba['branch']['id']]);
    av_employer_enrol($ida, ['user_id' => 'u2', 'name' => 'Banda C',  'payroll_no' => 'KM-02', 'branch_id' => $ba['branch']['id']]);
    av_employer_enrol($idb, ['user_id' => 'u3', 'name' => 'Phiri L',  'payroll_no' => 'NC-01', 'branch_id' => $bb['branch']['id']]);

    $period = date('Y-m');
    $start  = date('Y-m-01');
    $records = [
      ['_key' => 'L1', '_owner' => 'u1', 'status' => 'Disbursed', 'disburse_date' => $start,
       'loan_amt' => '4000', 'total_repay' => '5200', 'sel_dur' => '4 Weeks'],
      ['_key' => 'L2', '_owner' => 'u2', 'status' => 'Disbursed', 'disburse_date' => $start,
       'loan_amt' => '2000', 'total_repay' => '2600', 'sel_dur' => '4 Weeks'],
      ['_key' => 'L3', '_owner' => 'u3', 'status' => 'Disbursed', 'disburse_date' => $start,
       'loan_amt' => '1500', 'total_repay' => '1950', 'sel_dur' => '4 Weeks'],
    ];

    // What the staff list will show, and what each employer's own portal shows.
    $book = av_company_book($period, $records);
    $mine = [];
    foreach ([$ida, $idb] as $id) $mine[$id] = av_employer_staff_view($id, $period, $records);
    echo json_encode(['book' => $book, 'mine' => $mine]);
  `);

  const {book, mine} = result;
  assert.equal(book.employers.length, 2, 'both companies should be listed');

  /* Two empty sets are equal, so without this the comparison below passes
     whatever the code does. The first version of this fixture left out
     total_repay, every loan computed as nothing outstanding, and the test
     was green while measuring nothing at all. */
  assert.ok(book.totals.outstanding_ngwee > 0,
    'the fixture must produce real money, or this test proves nothing');
  assert.ok(book.totals.with_loans >= 3, 'all three borrowers should carry a live loan');

  for (const entry of book.employers) {
    const own = mine[entry.employer.id];
    assert.ok(own, 'every listed company must have an employer view to compare with');
    assert.deepEqual(entry.totals, own.totals,
      `${entry.employer.name}: the staff list and the employer's own portal disagree. `
      + 'Avesta would be asking a payroll office for a figure it cannot see.');
    assert.deepEqual(entry.staff.map(s => s.payroll_no), own.staff.map(s => s.payroll_no));
  }

  /* And the book's own total is the sum of the parts, not a separately
   * computed number that can drift from them. */
  const sum = (k) => book.employers.reduce((t, e) => t + e.totals[k], 0);
  assert.equal(book.totals.outstanding_ngwee, sum('outstanding_ngwee'));
  assert.equal(book.totals.due_this_month_ngwee, sum('due_this_month_ngwee'));
  assert.equal(book.totals.employers, 2);
  assert.equal(book.totals.staff, sum('staff'));
});

test('an employer with nobody enrolled is still listed, with zeros', opts, () => {
  const book = withFixture(`
    $a = av_employer_create(['name' => 'Empty Co', 'contact_name' => 'A', 'contact_phone' => '0971000003']);
    echo json_encode(av_company_book(date('Y-m'), []));
  `);
  assert.equal(book.employers.length, 1,
    'a company that has signed up but enrolled nobody is exactly the one staff need to chase');
  assert.equal(book.employers[0].totals.staff, 0);
  assert.equal(book.totals.outstanding_ngwee, 0);
});

test('somebody who has left is kept and marked, never dropped', opts, () => {
  const book = withFixture(`
    $a = av_employer_create(['name' => 'Kabwe Mining', 'contact_name' => 'A', 'contact_phone' => '0971000001']);
    $id = $a['employer']['id'];
    $br = av_employer_add_branch($id, 'Head office', 'Kabwe');
    $e = av_employer_enrol($id, ['user_id' => 'u1', 'name' => 'Mwansa P', 'payroll_no' => 'KM-01', 'branch_id' => $br['branch']['id']]);
    av_employer_mark_left($id, $e['enrolment']['id']);
    echo json_encode(av_company_book(date('Y-m'), [
      ['_key' => 'L1', '_owner' => 'u1', 'status' => 'Disbursed', 'disburse_date' => date('Y-m-01'),
       'loan_amt' => '4000', 'total_repay' => '5200', 'sel_dur' => '4 Weeks'],
    ]));
  `);
  const staff = book.employers[0].staff;
  assert.equal(staff.length, 1, 'leaving the job does not settle the loan, so the row stays');
  assert.equal(staff[0].left, true, 'and it has to say so, or payroll will be asked for a deduction it cannot make');
  assert.ok(staff[0].loans.length > 0, 'the money is still owed');
});

test('the book is sorted so the companies owing most this month come first', opts, () => {
  const book = withFixture(`
    $small = av_employer_create(['name' => 'Small Co', 'contact_name' => 'A', 'contact_phone' => '0971000004']);
    $big   = av_employer_create(['name' => 'Big Co',   'contact_name' => 'B', 'contact_phone' => '0971000005']);
    $sb = av_employer_add_branch($small['employer']['id'], 'Main', 'Ndola');
    $bb = av_employer_add_branch($big['employer']['id'],   'Main', 'Ndola');
    av_employer_enrol($small['employer']['id'], ['user_id' => 'u1', 'name' => 'A One', 'payroll_no' => 'S-1', 'branch_id' => $sb['branch']['id']]);
    av_employer_enrol($big['employer']['id'],   ['user_id' => 'u2', 'name' => 'B One', 'payroll_no' => 'B-1', 'branch_id' => $bb['branch']['id']]);
    echo json_encode(av_company_book(date('Y-m'), [
      ['_key' => 'S1', '_owner' => 'u1', 'status' => 'Disbursed', 'disburse_date' => date('Y-m-01'),
       'loan_amt' => '1000', 'total_repay' => '1300', 'sel_dur' => '4 Weeks'],
      ['_key' => 'B1', '_owner' => 'u2', 'status' => 'Disbursed', 'disburse_date' => date('Y-m-01'),
       'loan_amt' => '9000', 'total_repay' => '11700', 'sel_dur' => '4 Weeks'],
    ]));
  `);
  const names = book.employers.map(e => e.employer.name);
  assert.deepEqual(names, ['Big Co', 'Small Co'],
    'the point of the list is knowing who to ring first');
});

test('the staff list is behind the staff role, like every other register', opts, () => {
  const api = readFileSync('api.php', 'utf8');
  const at = api.indexOf("$action === 'companyBook'");
  assert.notEqual(at, -1, 'the action should exist');
  const block = api.slice(at, at + 700);
  assert.match(block, /requireRole\(\['admin',\s*'staff'\]\)/,
    'who owes what, by name and payroll number, is not public');
  assert.match(block, /av_audit\(/, 'reading the whole book should leave a trace');
});

/* A loan the deduction engine cannot price.
 *
 * The schedule already refuses to invent a figure for a loan with no
 * repayment dates on it, and says exactly why. The first version of this
 * page threw that away and showed the company owing K 0.00 — which reads as
 * "nothing to collect" rather than "we cannot tell you what to collect".
 * Somebody would ring a payroll office and ask for nothing, or close the
 * month believing the company was square.
 *
 * So whatever the schedule says is wrong with a loan travels with it, into
 * the employer's own portal as well as the staff list. The two are built
 * from one function on purpose and this is part of what it carries.
 */
test('THE ONE THAT MATTERS: a loan the schedule cannot price says so, rather than reading as nothing owed', opts, () => {
  const book = withFixture(`
    $a = av_employer_create(['name' => 'Kabwe Mining', 'contact_name' => 'A', 'contact_phone' => '0971000001']);
    $id = $a['employer']['id'];
    $br = av_employer_add_branch($id, 'Head office', 'Kabwe');
    av_employer_enrol($id, ['user_id' => 'u1', 'name' => 'Mwansa P', 'payroll_no' => 'KM-01', 'branch_id' => $br['branch']['id']]);
    echo json_encode(av_company_book(date('Y-m'), [
      // Real money owed, but nothing saying when any of it falls due.
      ['_key' => 'L1', '_owner' => 'u1', 'status' => 'Disbursed', 'disburse_date' => date('Y-m-01'),
       'loan_amt' => '4000', 'total_repay' => '5200', 'sel_dur' => '4 Weeks'],
    ]));
  `);

  const loan = book.employers[0].staff[0].loans[0];
  assert.ok(loan, 'the loan is still owed, so it is still listed');
  assert.equal(loan.due_this_month_ngwee, 0, 'the engine will not invent a figure');
  assert.ok(loan.outstanding_ngwee > 0, 'but the money is real');

  assert.equal(loan.needs_attention, true,
    'K 0.00 with no explanation reads as "nothing to collect"');
  assert.match(loan.problem, /does not record when it is due/,
    'and the reason has to be the engine’s own words, not a guess made here');

  /* Countable at the top, so the page can say so before anybody scrolls. */
  assert.equal(book.employers[0].needs_attention, 1);
  assert.equal(book.totals.needs_attention, 1);
});

test('a loan with proper dates is priced and carries no complaint', opts, () => {
  const book = withFixture(`
    $a = av_employer_create(['name' => 'Kabwe Mining', 'contact_name' => 'A', 'contact_phone' => '0971000001']);
    $id = $a['employer']['id'];
    $br = av_employer_add_branch($id, 'Head office', 'Kabwe');
    av_employer_enrol($id, ['user_id' => 'u1', 'name' => 'Mwansa P', 'payroll_no' => 'KM-01', 'branch_id' => $br['branch']['id']]);
    echo json_encode(av_company_book(date('Y-m'), [
      ['_key' => 'L1', '_owner' => 'u1', 'status' => 'Disbursed', 'disburse_date' => date('Y-m-01'),
       'loan_amt' => '4000', 'total_repay' => '5200', 'sel_dur' => '4 Weeks',
       // The engine needs all three: how many instalments, when the first
       // falls, and how far apart they are. Any one missing and it refuses
       // to price the loan rather than guessing a deduction date.
       'installments' => 1, 'first_payment' => date('Y-m-15'),
       'repay_plan' => 'Lump Sum at End'],
    ]));
  `);
  const loan = book.employers[0].staff[0].loans[0];
  assert.equal(loan.needs_attention, false);
  assert.equal(loan.problem, '');
  assert.ok(loan.due_this_month_ngwee > 0,
    'a lump sum falling inside the month is what the payroll office is asked for');
  assert.equal(book.totals.needs_attention, 0);
});
