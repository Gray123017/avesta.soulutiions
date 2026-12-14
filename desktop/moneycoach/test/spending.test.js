// test/spending.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Spending = require('../src/engine/spending.js');

test('parses kwacha amounts with symbols and thousands separators', () => {
  assert.equal(Spending.parseAmount('K1,250.50'), 1250.5);
  assert.equal(Spending.parseAmount('ZMW 300'), 300);
  assert.equal(Spending.parseAmount('-85.00'), 85);
});

test('parses a CSV with a header and turns debits into positive spend', () => {
  const csv = 'Date,Description,Amount\n2026-11-02,Netflix.com,-199.00\n2026-11-03,"Shoprite Ndola",-450.25\n2026-11-04,Salary,12000';
  const items = Spending.parseExpenses(csv);
  assert.equal(items.length, 2, 'income lines (positive in a signed CSV) are skipped');
  assert.equal(items[0].description, 'Netflix.com');
  assert.equal(items[0].amount, 199);
  assert.equal(items[1].date, '2026-11-03');
});

test('parses loose pasted lines like "Netflix 199"', () => {
  const items = Spending.parseExpenses('Netflix 199\nZESCO units K400\nBolt Food 120.50');
  assert.equal(items.length, 3);
  assert.equal(items[2].amount, 120.5);
  assert.equal(items[1].description, 'ZESCO units');
});

test('categorizes common Zambian merchants and charges', () => {
  assert.equal(Spending.categorize('Netflix.com'), 'subscriptions');
  assert.equal(Spending.categorize('Bolt Food order'), 'food_delivery');
  assert.equal(Spending.categorize('Hungry Lion Kansenshi'), 'eating_out');
  assert.equal(Spending.categorize('Airtel Money withdrawal charge'), 'fees');
  assert.equal(Spending.categorize('MTN airtime'), 'airtime_data');
  assert.equal(Spending.categorize('ZESCO units'), 'utilities');
  assert.equal(Spending.categorize('Shoprite Ndola'), 'groceries');
});

function month(dateDay, desc, amt) { return { date: `2026-11-${String(dateDay).padStart(2, '0')}`, description: desc, amount: amt }; }

test('detects duplicate subscriptions, small repeats, airtime top-ups and fees', () => {
  const items = [
    month(1, 'Netflix.com', 199), month(15, 'Netflix.com', 199),
    ...Array.from({ length: 8 }, (_, i) => month(i + 2, 'Coffee Kiosk', 25)),
    ...Array.from({ length: 10 }, (_, i) => month(i + 3, 'Airtel airtime', 10)),
    month(5, 'ATM withdrawal fee', 15), month(20, 'MTN MoMo transfer charge', 12)
  ];
  const r = Spending.analyze(items, { income: 10000, household: 2 });
  const types = r.leaks.map((l) => l.type);
  assert.ok(types.includes('duplicate_subscription'));
  assert.ok(types.includes('small_repeat'));
  assert.ok(types.includes('airtime_topups'));
  assert.ok(types.includes('fees'));
  const coffee = r.leaks.find((l) => l.type === 'small_repeat');
  assert.equal(coffee.monthlyCost, 200);
  const fees = r.leaks.find((l) => l.type === 'fees');
  assert.equal(fees.monthlyCost, 27);
});

test('leaks are ranked by saving relative to effort', () => {
  const items = [
    month(1, 'Netflix.com', 199), month(15, 'Netflix.com', 199),
    month(5, 'ATM withdrawal fee', 15),
    ...Array.from({ length: 6 }, (_, i) => month(i + 2, 'Bolt Food', 150))
  ];
  const r = Spending.analyze(items, { income: 10000, household: 1 });
  for (let i = 1; i < r.leaks.length; i++) {
    assert.ok(r.leaks[i - 1].score >= r.leaks[i].score);
  }
});

test('monthly figures divide by the number of months the dates span', () => {
  const items = [
    { date: '2026-10-05', description: 'Shoprite', amount: 1000 },
    { date: '2026-11-05', description: 'Shoprite', amount: 1000 }
  ];
  const r = Spending.analyze(items, { income: 10000, household: 1 });
  assert.equal(r.months, 2);
  assert.equal(r.monthlyTotal, 1000);
  const groceries = r.byCategory.find((c) => c.category === 'groceries');
  assert.equal(groceries.pctIncome, 10);
});

test('builds a 4-week plan and yearly saving total', () => {
  const items = [month(1, 'Netflix.com', 199), month(15, 'Netflix.com', 199)];
  const r = Spending.analyze(items, { income: 10000, household: 1 });
  assert.equal(r.plan.length, 4);
  assert.equal(Math.round(r.totalSavingYearly), Math.round(r.totalSavingMonthly * 12));
});
