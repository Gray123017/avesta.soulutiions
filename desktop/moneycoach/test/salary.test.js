// test/salary.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Salary = require('../src/engine/salary.js');
const U = require('../src/engine/util.js');

test('formats kwacha amounts', () => {
  assert.equal(U.fmtMoney(15000, 'ZMW'), 'K15,000');
  assert.equal(U.fmtMoney(1250.5, 'ZMW'), 'K1,250.50');
  assert.equal(U.fmtMoney(99, 'USD'), '$99');
});

test('assesses the target against current pay and the market range', () => {
  const a = Salary.assess({ current: 10000, target: 13000, marketLow: 11000, marketHigh: 14000 });
  assert.equal(a.increasePct, 30);
  assert.equal(a.position, 'within');
  assert.equal(a.anchor, 13000);
});

test('warns and re-anchors when the target is above market', () => {
  const a = Salary.assess({ current: 10000, target: 20000, marketLow: 11000, marketHigh: 14000 });
  assert.equal(a.position, 'above');
  assert.equal(a.anchor, 14000);
  assert.ok(a.warnings.length > 0);
});

test('reports unknown position when no market range is given', () => {
  const a = Salary.assess({ current: 10000, target: 12000 });
  assert.equal(a.position, 'unknown');
  assert.ok(a.warnings.some((w) => /market/i.test(w)));
});

test('builds three scripts with meeting and email versions and 4+ objections each', () => {
  const s = Salary.scripts({
    role: 'IT Administrator', industry: 'Aviation', years: 8, location: 'Lusaka',
    current: 10000, target: 15000, currency: 'ZMW', points: ['Cut downtime by 40%', 'CCNA and NSE4 certified']
  });
  ['raise', 'counter', 'noBudget'].forEach((k) => {
    assert.ok(s[k].meeting.includes('K15,000'), `${k} meeting missing target`);
    assert.ok(s[k].email.length > 50);
    assert.ok(s[k].objections.length >= 4);
  });
  assert.ok(s.raise.email.includes('IT Administrator'));
  assert.ok(s.raise.meeting.includes('Cut downtime by 40%'));
});

test('never invents a competing offer the user did not give', () => {
  const s = Salary.scripts({ role: 'Engineer', current: 10000, target: 12000, currency: 'ZMW', points: [] });
  const all = JSON.stringify(s).toLowerCase();
  assert.ok(!all.includes('another offer') && !all.includes('competing offer'));
});

test('backup asks come ranked and the walk-away point defaults sensibly', () => {
  const asks = Salary.backupAsks();
  assert.ok(asks.length >= 7);
  assert.equal(asks[0].rank, 1);
  assert.equal(Salary.walkAway({ current: 10000, marketLow: 11000 }), 11000);
  assert.equal(Salary.walkAway({ current: 10000 }), 10500);
});

test('market range reads as a phrase, not a broken sentence', () => {
  const s = Salary.scripts({ role: 'IT Administrator', location: 'Lusaka', current: 14000, target: 19000, marketLow: 15000, marketHigh: 20000, currency: 'ZMW', points: ['A'] });
  assert.ok(!/ is K15,000 to K20,000/.test(s.raise.meeting), s.raise.meeting);
  assert.ok(s.raise.meeting.includes('(K15,000 to K20,000)'));
});
