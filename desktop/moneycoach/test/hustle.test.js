// test/hustle.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Hustle = require('../src/engine/hustle.js');

const S = (ease, speed, demand, competition, margin, risk) => ({ ease, speed, demand, competition, margin, risk });

test('fills the idea list up to 5 and labels added ideas', () => {
  const ideas = Hustle.fillIdeas([{ name: 'Laptop repair' }, { name: 'CCTV installs' }], { skills: ['it'], budget: 3000, hoursPerWeek: 10 });
  assert.equal(ideas.length, 5);
  assert.equal(ideas.filter((i) => i.added).length, 3);
  assert.equal(ideas[0].added, false);
});

test('suggests scores from the catalog when an idea matches, else neutral 3s', () => {
  const s = Hustle.suggestScores('Laptop and PC repair');
  assert.ok(Object.values(s).every((v) => v >= 1 && v <= 5));
  assert.deepEqual(Hustle.suggestScores('zzz unknown idea'), S(3, 3, 3, 3, 3, 3));
});

test('picks the highest total as winner and explains the runner-up gap', () => {
  const ideas = [
    { name: 'A', scores: S(5, 5, 4, 3, 3, 4) },
    { name: 'B', scores: S(3, 2, 4, 3, 4, 4) },
    { name: 'C', scores: S(2, 2, 2, 2, 2, 2) }
  ];
  const r = Hustle.evaluate(ideas, 'balanced');
  assert.equal(r.winner.name, 'A');
  assert.equal(r.ranked[1].name, 'B');
  assert.match(r.runnerUpReason, /speed/i);
});

test('priority weighting can change the winner', () => {
  const ideas = [
    { name: 'Fast', scores: S(3, 5, 3, 3, 2, 3) },
    { name: 'Rich', scores: S(3, 2, 3, 3, 5, 3) }
  ];
  assert.equal(Hustle.evaluate(ideas, 'speed').winner.name, 'Fast');
  assert.equal(Hustle.evaluate(ideas, 'margin').winner.name, 'Rich');
});

test('30-day plan has four weeks and a go/no-go test', () => {
  const p = Hustle.plan30({ name: 'Laptop repair' }, { hoursPerWeek: 10, budget: 2000 });
  assert.equal(p.weeks.length, 4);
  assert.ok(p.goNoGo && p.goNoGo.length > 10);
  assert.ok(p.weeks[1].dailyTarget > 0);
});

test('a tie on total is explained as a tie-break, not "0 points behind"', () => {
  const ideas = [
    { name: 'Alpha', scores: S(5, 5, 4, 2, 5, 5) },
    { name: 'Beta', scores: S(5, 4, 4, 3, 5, 5) }
  ];
  const r = Hustle.evaluate(ideas, 'balanced');
  assert.equal(r.winner.name, 'Alpha');
  assert.match(r.runnerUpReason, /tied/i);
  assert.doesNotMatch(r.runnerUpReason, /0 points behind/);
});
