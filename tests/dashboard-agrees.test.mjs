// The dashboard and the loan book must count the same records.
//
// They read from two different places. renderDashboard() counts what
// loadRecords() finds, and loadRecords() finds records by scanning
// localStorage for keys beginning with STORAGE_KEY. The loan book asks the
// server. So a record whose key is of another shape is counted by one panel
// and invisible to the other, and nothing anywhere reports an error.
//
// Observed, with five seeded records whose keys were AV-M1, AV-C1 and so on:
// the top of the dashboard read 0 TOTAL APPLICATIONS and ZMW 0.00 TOTAL
// REQUESTED, directly above a loan book reading "5 loans with figures,
// K15,200.00 lent" and "K19,760.00 out on loan". Two halves of one screen
// contradicting each other, with no way for the reader to tell which was
// right. A manager glancing at the top would conclude there was no business.
//
// Real applications are keyed by api.php and do carry the prefix, so this was
// not live breakage. It is pinned anyway, because the cost of the shape ever
// drifting is a lending dashboard that silently under-reports.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const admin = readFileSync(new URL('../app/admin.php', import.meta.url), 'utf8');
const api   = readFileSync(new URL('../api.php', import.meta.url), 'utf8');

test('an incoming record is re-keyed when its key is the wrong shape', () => {
  // Testing for the key's PREFIX, not merely for its presence: the original
  // guard was `if (!r._key)`, which accepted any existing key and is exactly
  // how records ended up invisible to loadRecords().
  assert.match(admin, /indexOf\(STORAGE_KEY\)\s*!==\s*0/,
    'the merge must check that the key starts with STORAGE_KEY, not just that '
    + 'the record has one');
  assert.ok(!/if \(!r\._key\) r\._key = STORAGE_KEY/.test(admin),
    'the old presence-only guard is back; a record arriving with a key of '
    + 'another shape would again be stored where loadRecords cannot see it');
});

test('the original server key is kept when a record is re-keyed', () => {
  assert.match(admin, /_server_key/,
    're-keying must not throw away the id the server knows the record by');
});

test('loadRecords and the re-key agree on the same prefix', () => {
  assert.match(admin, /k\.startsWith\(STORAGE_KEY\)/,
    'loadRecords selects by prefix; if that changes, the re-key must change too');
  const m = admin.match(/const STORAGE_KEY\s*=\s*['"]([^'"]+)['"]/)
         || admin.match(/STORAGE_KEY\s*=\s*['"]([^'"]+)['"]/);
  assert.ok(m, 'STORAGE_KEY is not declared as a literal any more');
  assert.match(api, new RegExp(m[1].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')),
    `api.php no longer writes the ${m[1]} prefix that the portal scans for; `
    + 'real applications would stop being counted');
});

test('the headline amount is written in the loan book\'s own money format', () => {
  // "ZMW 15,200.00" at 26pt needed ~260px in a card with ~160px of inner
  // width and broke onto three lines, beside a loan book already using K.
  assert.match(admin, /function fmtK\(/,
    'the headline figure needs a short form');
  assert.match(admin, /getElementById\('s-total-amt'\)\.textContent\s*=\s*fmtK\(/,
    'the total requested card should use the short form');
  assert.match(admin, /#s-total-amt\{[^}]*white-space:nowrap/,
    'and should be told not to wrap, so a regression shows as overflow rather '
    + 'than as a silently three-line number');
});
