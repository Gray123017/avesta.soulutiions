// test/savings.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Savings = require('../src/engine/savings.js');

const base = {
  income: 10000, fixed: 5000, variable: 2000, currentSavings: 5000,
  irregular: false, paydayDay: 25, savingsRatePct: 20, startMonth: '2027-01'
};

test('surplus and contribution are computed from income, expenses and rate', () => {
  const p = Savings.plan({ ...base, goals: [] });
  assert.equal(p.surplus, 3000);
  assert.equal(p.monthlyContribution, 2000);
});

test('emergency fund target is 3 months of expenses, 6 when income is irregular', () => {
  assert.equal(Savings.plan({ ...base, goals: [] }).emergencyTarget, 21000);
  assert.equal(Savings.plan({ ...base, irregular: true, goals: [] }).emergencyTarget, 42000);
});

test('current savings count toward the emergency fund first', () => {
  const p = Savings.plan({ ...base, goals: [] });
  const ef = p.goals.find((g) => g.type === 'emergency');
  assert.equal(ef.remaining, 16000);
  assert.equal(ef.monthsToReach, 8);
  assert.equal(ef.dateReached, '2027-08');
});

test('weights split contributions and redistribute when a goal finishes', () => {
  const p = Savings.plan({
    ...base,
    goals: [{ id: 'trip', name: 'Trip', type: 'trip', target: 6000, weight: 50 }],
    emergencyWeight: 50
  });
  const trip = p.goals.find((g) => g.id === 'trip');
  const ef = p.goals.find((g) => g.type === 'emergency');
  assert.equal(trip.monthsToReach, 6);
  assert.equal(ef.monthsToReach, 11);
});

test('warns when the contribution is larger than the surplus', () => {
  const p = Savings.plan({ ...base, savingsRatePct: 40, goals: [] });
  assert.ok(p.warnings.some((w) => w.type === 'over_surplus'));
});

test('transfer day is the day after payday, wrapping at month end', () => {
  assert.equal(Savings.plan({ ...base, goals: [] }).transferDay, 26);
  assert.equal(Savings.plan({ ...base, paydayDay: 31, goals: [] }).transferDay, 1);
});

test('escalation raises the rate in steps up to a cap', () => {
  const p = Savings.plan({ ...base, goals: [], escalateStepPct: 1, escalateEveryMonths: 3, escalateCapPct: 23 });
  const rates = p.escalation.map((e) => e.ratePct);
  assert.deepEqual(rates, [20, 21, 22, 23]);
});

test('each goal gets an account suggestion and the plan has a setup checklist', () => {
  const p = Savings.plan({ ...base, goals: [{ id: 'inv', name: 'Investing', type: 'investing', target: 50000, weight: 50 }] });
  p.goals.forEach((g) => assert.ok(g.account && g.account.length > 0));
  assert.ok(p.checklist.length >= 4);
  assert.ok(p.rules.length >= 4);
});
