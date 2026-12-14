// test/debt.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Debt = require('../src/engine/debt.js');

test('single reducing-balance debt pays off in 11 months with ~58.98 interest', () => {
  const debts = [{ id: 'a', name: 'Card', balance: 1000, ratePct: 12, minPayment: 100, rateType: 'reducing' }];
  const r = Debt.simulate(debts, 0, 'avalanche', { startMonth: '2027-01' });
  assert.equal(r.months, 11);
  assert.ok(Math.abs(r.totalInterest - 58.98) <= 0.05, `interest was ${r.totalInterest}`);
  assert.equal(r.debtFreeDate, '2027-11');
  assert.equal(r.neverPaid, false);
});

test('snowball pays smallest balance first, avalanche pays highest rate first', () => {
  const debts = [
    { id: 'a', name: 'Small low-rate', balance: 500, ratePct: 5, minPayment: 25 },
    { id: 'b', name: 'Big high-rate', balance: 2000, ratePct: 30, minPayment: 60 }
  ];
  const snow = Debt.simulate(debts, 100, 'snowball', { startMonth: '2027-01' });
  const aval = Debt.simulate(debts, 100, 'avalanche', { startMonth: '2027-01' });
  assert.deepEqual(snow.order, ['Small low-rate', 'Big high-rate']);
  assert.deepEqual(aval.order, ['Big high-rate', 'Small low-rate']);
  assert.ok(aval.totalInterest < snow.totalInterest);
});

test('hybrid clears quick wins first, then switches to avalanche', () => {
  const debts = [
    { id: 'a', name: 'Quick', balance: 300, ratePct: 5, minPayment: 20 },
    { id: 'b', name: 'Highest', balance: 2000, ratePct: 30, minPayment: 60 },
    { id: 'c', name: 'Middle', balance: 1500, ratePct: 20, minPayment: 50 }
  ];
  const r = Debt.simulate(debts, 100, 'hybrid', { startMonth: '2027-01' });
  assert.deepEqual(r.order, ['Quick', 'Highest', 'Middle']);
});

test('total monthly payment stays at sum of minimums plus extra until the last month', () => {
  const debts = [
    { id: 'a', name: 'A', balance: 500, ratePct: 5, minPayment: 25 },
    { id: 'b', name: 'B', balance: 2000, ratePct: 30, minPayment: 60 }
  ];
  const r = Debt.simulate(debts, 100, 'snowball', { startMonth: '2027-01' });
  const budget = 25 + 60 + 100;
  r.schedule.slice(0, -1).forEach((m) => {
    const paid = m.rows.reduce((s, x) => s + x.payment, 0);
    assert.ok(Math.abs(paid - budget) < 0.011, `month ${m.month} paid ${paid}`);
  });
});

test('flags a debt whose minimum does not cover its interest, and never pays it off', () => {
  const debts = [{ id: 'x', name: 'Trap loan', balance: 10000, ratePct: 36, minPayment: 200 }];
  const cmp = Debt.compare(debts, 0, { startMonth: '2027-01' });
  assert.ok(cmp.warnings.some((w) => w.debtId === 'x' && w.type === 'negative_amortization'));
  assert.equal(cmp.results.avalanche.neverPaid, true);
});

test('flat-rate loan converts to its effective reducing-balance rate', () => {
  const eff = Debt.flatToEffectiveRate(10, 12);
  assert.ok(Math.abs(eff - 17.972) < 0.05, `effective was ${eff}`);
});

test('compare recommends avalanche when it saves meaningfully, reports the interest gap', () => {
  const debts = [
    { id: 'a', name: 'Small low-rate', balance: 500, ratePct: 5, minPayment: 25 },
    { id: 'b', name: 'Big high-rate', balance: 8000, ratePct: 40, minPayment: 300 }
  ];
  const cmp = Debt.compare(debts, 200, { startMonth: '2027-01' });
  assert.equal(cmp.recommended, 'avalanche');
  const gap = cmp.results.snowball.totalInterest - cmp.results.avalanche.totalInterest;
  assert.ok(Math.abs(cmp.interestGap - gap) < 0.01);
  assert.ok(cmp.interestGap > 0);
});
