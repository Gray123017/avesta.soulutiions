// test/income.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Income = require('../src/engine/income.js');

const input = { capital: 5000, hoursPerWeek: 10, skills: ['it', 'networking', 'teaching', 'writing'] };

test('returns 7 streams that fit the capital and hours', () => {
  const r = Income.mapStreams(input);
  assert.equal(r.streams.length, 7);
  r.streams.forEach((s) => {
    assert.ok(s.startupCostMin <= input.capital, `${s.name} costs ${s.startupCostMin}`);
    assert.ok(s.hoursMin <= input.hoursPerWeek, `${s.name} needs ${s.hoursMin}h`);
  });
});

test('with no capital, nothing needing money up front is suggested', () => {
  const r = Income.mapStreams({ ...input, capital: 0 });
  r.streams.forEach((s) => assert.equal(s.startupCostMin, 0));
});

test('streams are ordered by combined rank of cost, risk and time to first income', () => {
  const r = Income.mapStreams(input);
  for (let i = 1; i < r.streams.length; i++) {
    assert.ok(r.streams[i - 1].combinedRank <= r.streams[i].combinedRank);
  }
  r.streams.forEach((s) => {
    assert.ok(Number.isInteger(s.costRank) && Number.isInteger(s.riskRank) && Number.isInteger(s.timeRank));
  });
});

test('mix includes active and semi-passive streams', () => {
  const kinds = Income.mapStreams(input).streams.map((s) => s.kind);
  assert.ok(kinds.filter((k) => k === 'active').length >= 2);
  assert.ok(kinds.filter((k) => k === 'semi').length >= 1);
});

test('each stream carries kill criteria, and lending is flagged for licensing', () => {
  const r = Income.mapStreams({ capital: 50000, hoursPerWeek: 20, skills: ['finance'] });
  r.streams.forEach((s) => assert.ok(s.killCriteria && s.killCriteria.length > 0));
  const lend = Income.catalog.find((c) => c.id === 'micro_lending');
  assert.ok(lend.licence);
});

test('12-month rollout starts with at most two streams', () => {
  const r = Income.mapStreams(input);
  assert.equal(r.rollout.length, 12);
  assert.ok(r.rollout[0].active.length <= 2 && r.rollout[0].active.length >= 1);
});
