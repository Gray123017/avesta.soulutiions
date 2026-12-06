/* A repayment schedule that says something true before the money moves.
 *
 * Every application was arriving with no payment dates at all. Both derive
 * from the disbursement date, which was an optional field on the applicant's
 * own form — and the applicant cannot know it, because Avesta decides when
 * funds go out. Left blank, as any sensible person leaves a date they have
 * no way of knowing, the stored record showed "—" for the disbursement date,
 * the first payment and the last. Staff opened an agreement with no schedule
 * on it, and the site's whole promise is that the repayment dates are stated
 * before you commit.
 *
 * The fix is not to guess a date. A guessed date on a signed agreement is
 * worse than no date: it is a term somebody agreed to that will not hold,
 * and the applicant had no basis for choosing it. What is actually true at
 * application time is the shape of the schedule — first payment one week
 * after disbursement, last payment four weeks after — so that is what the
 * application now carries and what the agreement says.
 *
 * Real dates appear when there is something real to compute them from: the
 * disbursement date, set by staff when the money goes out, which they could
 * not previously set at all.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const app = readFileSync('app/index.php', 'utf8');
const admin = readFileSync('app/admin.php', 'utf8');
const shared = readFileSync('assets/avesta/schedule.js', 'utf8');
const bundles = readFileSync('asset-bundles.php', 'utf8');

function fn(name) {
  const i = app.indexOf('function ' + name);
  assert.notEqual(i, -1, `could not find ${name}()`);
  return app.slice(i, app.indexOf('\n}', i));
}
const code = (name) => fn(name).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');

test('THE ONE THAT MATTERS: the applicant is not asked for a date only Avesta knows', () => {
  const field = app.match(/<input id="disburse_date"[^>]*>/);
  assert.ok(field, 'the disbursement date field should still exist — staff set it');
  assert.match(field[0], /readonly/,
    'asking the applicant to type a disbursement date invites a date nobody '
    + 'has agreed to, and leaving it blank silently emptied the whole schedule');

  // The explanation sits in a span inside the label, so read the whole thing.
  const label = app.match(/<label for="disburse_date">[\s\S]*?<\/label>/);
  assert.ok(label, 'the field should be labelled');
  assert.match(label[0], /Avesta|set when|funds go out|approval/i,
    'and the label should say whose date it is');
});

test('the schedule means something before a date exists', () => {
  /* Weeks are what is true at application time, and they are what the
   * agreement commits to. Without them stored, an application with no
   * disbursement date carries no schedule at all. */
  const payload = app.slice(app.indexOf('disburse_date:    gv('), app.indexOf('disburse_date:    gv(') + 1400);
  assert.match(payload, /first_payment_weeks/,
    'the submission should carry how many weeks until the first payment');
  assert.match(payload, /last_payment_weeks/,
    'and until the last');
});

test('where a date is unknown, the agreement says what is true instead of nothing', () => {
  /* One file, loaded by both portals. The applicant's own view of their
     application and the staff view of the same record must not word the
     same fact differently, and two copies drift. */
  assert.match(shared, /function avScheduleText/,
    'the wording belongs in one shared place');
  assert.doesNotMatch(app, /function avScheduleText/, 'not a second copy here');
  assert.doesNotMatch(admin, /function avScheduleText/, 'nor here');
  /* Read each bundle's own block, not a fixed window — admin-tail declares
     no js at all and a loose slice runs on into the next bundle. */
  const bundle = (name) => {
    const i = bundles.indexOf(`'${name}' =>`);
    if (i === -1) return null;
    const end = bundles.indexOf('\n        ],', i);
    return end === -1 ? null : bundles.slice(i, end);
  };
  const portalsWithJs = ['portal-head', 'portal-tail', 'admin-head', 'admin-tail']
    .map((n) => [n, bundle(n)])
    .filter(([, b]) => b && /'js'/.test(b));
  assert.ok(portalsWithJs.length >= 2, 'both portals should load scripts');
  for (const [name, block] of portalsWithJs) {
    assert.match(block, /schedule\.js/, `${name} should load the shared wording`);
  }

  const words = shared;
  assert.match(words, /after disbursement/,
    'with no date, the honest phrasing is relative to disbursement');

  // And the three places that show it all go through that one function.
  assert.match(app, /rv\('First Payment', avScheduleText/, 'the review should use it');
  assert.match(app, /rv\('Last Payment', avScheduleText/);
  assert.match(admin, /avScheduleText\(r\.first_payment/,
    'and the staff record, which is where somebody decides on the loan');
});

test('staff can set the disbursement date, and the payment dates follow', () => {
  /* Without this the fix makes nothing better: the applicant correctly
   * supplies no date, and there is no way for a real one to ever appear.
   * disburse_date and last_payment were both missing from the admin editor. */
  const editor = app.slice(app.indexOf("{key:'full_name'"), app.indexOf("{key:'status'"));
  for (const key of ['disburse_date', 'first_payment', 'last_payment']) {
    assert.ok(editor.includes(`key:'${key}'`),
      `staff cannot set ${key}, so the schedule can never become real dates`);
  }
});

test('nothing here invents an interest figure', () => {
  /* The schedule words sit next to money on an agreement. Weeks and dates
   * only — the rates live in rates.json and are rendered elsewhere. */
  const words = shared;
  assert.doesNotMatch(words, /\d+\s*%/, 'no rate belongs in a date sentence');
  assert.doesNotMatch(words, /ZMW|K\s*\d/, 'and no amount');
});
