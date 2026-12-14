// src/engine/savings.js
// Autopilot savings planner: rate, allocation by goal, dates reached, accounts, rules, escalation.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./util.js'));
  else root.SavingsEngine = factory(root.MCUtil);
})(typeof self !== 'undefined' ? self : this, function (U) {
  'use strict';

  const GOAL_TYPES = {
    emergency: 'Emergency fund', trip: 'Trip', home: 'Home / land / building', investing: 'Long-term investing',
    education: 'Education', car: 'Car', business: 'Business capital', other: 'Other goal'
  };

  function accountFor(type, months, currency) {
    const zm = currency === 'ZMW';
    if (type === 'emergency') return 'Instant-access savings account at a different bank from your spending account, with no debit card attached' + (zm ? ' (a mobile-money savings wallet also works if you keep it separate from your spending wallet).' : '.');
    if (type === 'investing') return 'Long-term: ' + (zm ? 'Government of Zambia treasury bills or bonds (Bank of Zambia auctions), unit trusts, or Lusaka Securities Exchange shares.' : 'government bonds, low-cost index funds or unit trusts.') + ' Check current rates, minimums and fees before choosing.';
    if (months !== null && months <= 24) return 'Savings account or fixed deposit that matures before your target date. Compare current rates at two or three banks.';
    return (zm ? 'Fixed deposit or treasury bills/bonds' : 'Fixed deposit or bonds') + ' matched to your target date, so the money is free when you need it. Check current rates first.';
  }

  function plan(input) {
    const i = input || {};
    const income = U.num(i.income);
    const fixed = U.num(i.fixed);
    const variable = U.num(i.variable);
    const expenses = U.round2(fixed + variable);
    const surplus = U.round2(income - expenses);
    const startMonth = i.startMonth || U.nextMonth();
    const currency = i.currency || 'ZMW';
    const suggestedRatePct = income > 0 ? Math.max(0, Math.min(20, Math.floor((surplus / income) * 100))) : 0;
    const ratePct = i.savingsRatePct === undefined || i.savingsRatePct === null || i.savingsRatePct === '' ? suggestedRatePct : U.num(i.savingsRatePct);
    const baseIncome = i.irregular && U.num(i.leanMonthIncome) > 0 ? U.num(i.leanMonthIncome) : income;
    const monthlyContribution = U.round2(baseIncome * ratePct / 100);
    const emergencyMonths = U.num(i.emergencyMonths) > 0 ? U.num(i.emergencyMonths) : (i.irregular ? 6 : 3);
    const emergencyTarget = U.round2(expenses * emergencyMonths);
    const starterTarget = U.round2(expenses);

    const warnings = [];
    if (surplus <= 0) warnings.push({ type: 'negative_surplus', text: 'Your expenses use up all your income. Use the spending leak detector to free up money before setting a savings rate.' });
    else if (monthlyContribution > surplus) warnings.push({ type: 'over_surplus', text: `Saving ${U.fmtMoney(monthlyContribution, currency)} a month is more than your surplus of ${U.fmtMoney(surplus, currency)}. Lower the rate or cut expenses first, or the transfers will bounce back out.` });
    if (i.highInterestDebt) warnings.push({ type: 'high_interest_debt', text: 'You have high-interest debt. After the starter emergency fund (1 month of expenses), extra money usually does more paying that debt down than sitting in savings. Use the Debt Destroyer to plan it.' });

    // Goals: emergency fund always first
    const userGoals = (i.goals || []).filter((g) => g && (U.num(g.target) > 0 || g.type === 'emergency'));
    const others = userGoals.filter((g) => g.type !== 'emergency');
    const efIn = userGoals.find((g) => g.type === 'emergency');
    const ef = {
      id: (efIn && efIn.id) || 'emergency', name: (efIn && efIn.name) || 'Emergency fund', type: 'emergency',
      target: efIn && U.num(efIn.target) > 0 ? U.num(efIn.target) : emergencyTarget,
      weight: efIn && efIn.weight !== undefined ? U.num(efIn.weight) : (i.emergencyWeight !== undefined ? U.num(i.emergencyWeight) : (others.length ? 50 : 100)),
      ratePct: efIn ? U.num(efIn.ratePct) : 0
    };
    const goals = [ef].concat(others.map((g, k) => ({
      id: g.id || 'g' + k, name: g.name || GOAL_TYPES[g.type] || 'Goal', type: g.type || 'other',
      target: U.num(g.target), weight: g.weight !== undefined ? U.num(g.weight) : 50, ratePct: U.num(g.ratePct), targetDate: g.targetDate || null
    })));

    // Existing savings fill goals in order, emergency first
    let pot = Math.max(0, U.num(i.currentSavings));
    goals.forEach((g) => {
      const use = Math.min(pot, g.target);
      g.saved = U.round2(use);
      pot = U.round2(pot - use);
      g.remaining = U.round2(g.target - g.saved);
    });

    // Month-by-month allocation with redistribution when a goal fills
    const bal = {};
    goals.forEach((g) => { bal[g.id] = g.saved; g.monthsToReach = g.remaining <= 0 ? 0 : null; g.firstMonthAmount = 0; });
    if (monthlyContribution > 0) {
      for (let m = 1; m <= 600 && goals.some((g) => g.monthsToReach === null); m++) {
        goals.forEach((g) => { if (g.monthsToReach === null && g.ratePct > 0) bal[g.id] = U.round2(bal[g.id] * (1 + g.ratePct / 1200)); });
        let money = monthlyContribution;
        for (let pass = 0; pass < goals.length && money > 0.004; pass++) {
          const active = goals.filter((g) => g.monthsToReach === null && bal[g.id] < g.target - 0.004);
          if (!active.length) break;
          const W = active.reduce((s, g) => s + Math.max(0, g.weight), 0);
          let spill = 0;
          active.forEach((g) => {
            const share = W > 0 ? money * Math.max(0, g.weight) / W : money / active.length;
            const need = U.round2(g.target - bal[g.id]);
            const put = Math.min(share, need);
            bal[g.id] = U.round2(bal[g.id] + put);
            if (m === 1) g.firstMonthAmount = U.round2(g.firstMonthAmount + put);
            spill += share - put;
          });
          money = U.round2(spill);
        }
        goals.forEach((g) => { if (g.monthsToReach === null && bal[g.id] >= g.target - 0.004) g.monthsToReach = m; });
      }
    }
    goals.forEach((g) => {
      g.dateReached = g.monthsToReach === 0 ? 'Reached' : (g.monthsToReach ? U.addMonths(startMonth, g.monthsToReach - 1) : null);
      g.account = accountFor(g.type, g.monthsToReach, currency);
      g.label = GOAL_TYPES[g.type] || 'Goal';
      g.pctOfContribution = monthlyContribution > 0 ? U.round1(g.firstMonthAmount / monthlyContribution * 100) : 0;
      if (g.targetDate && g.dateReached && g.dateReached !== 'Reached' && g.dateReached > g.targetDate) {
        warnings.push({ type: 'late_goal', text: `${g.name} is reached in ${g.dateReached}, after your target of ${g.targetDate}. Raise its weight or the savings rate.` });
      }
    });

    const paydayDay = Math.min(31, Math.max(1, Math.round(U.num(i.paydayDay, 25))));
    const transferDay = paydayDay >= 31 ? 1 : paydayDay + 1;

    // Escalation
    const step = U.num(i.escalateStepPct, 1);
    const every = Math.max(1, Math.round(U.num(i.escalateEveryMonths, 3)));
    const surplusPct = income > 0 ? Math.floor((surplus / income) * 100) : ratePct;
    const cap = i.escalateCapPct !== undefined ? U.num(i.escalateCapPct) : Math.max(ratePct, Math.min(ratePct + 10, surplusPct));
    const escalation = [];
    for (let r = ratePct, k = 0; r <= cap + 1e-9 && k < 60; r = U.round1(r + step), k++) {
      escalation.push({ month: k * every, date: U.addMonths(startMonth, k * every), ratePct: U.round1(r), contribution: U.round2(baseIncome * r / 100) });
      if (step <= 0) break;
    }

    const money = (x) => U.fmtMoney(x, currency);
    const rules = [
      'The savings account has no debit card and is not linked to your banking app\'s quick-transfer list.',
      'Any withdrawal waits 48 hours. If you still need it after two days, take it.',
      'An emergency is a job loss, a medical bill, an urgent repair or a family crisis. Sales, trips and gadgets are not.',
      'After using the emergency fund, refill it first before any other goal gets money.',
      'Money you save from cutting a cost goes into savings on the same day.',
      'Bonuses, gifts and side income: half goes to savings, half is yours to spend.'
    ];
    const checklist = [
      `Open or pick the accounts below. Keep the emergency fund at a different institution from your spending money.`,
      `Set a standing order for ${money(monthlyContribution)} on day ${transferDay} of each month (the day after payday; if it falls on a weekend, the next working day).`,
      ...goals.filter((g) => g.firstMonthAmount > 0).map((g) => `Split it: ${money(g.firstMonthAmount)} to ${g.name}.`),
      'Remove the savings account from any card or app you use for daily spending.',
      `Put a reminder in your calendar every ${every} months to raise the rate by ${step} point${step === 1 ? '' : 's'}.`
    ];
    const irregularPlan = i.irregular ? {
      baseline: baseIncome,
      text: `Your income is irregular, so the fixed transfer is based on a lean month (${money(baseIncome)}). At month end, move anything left above a ${money(expenses)} buffer into savings too.`
    } : null;

    return {
      income, fixed, variable, expenses, surplus, ratePct, suggestedRatePct, monthlyContribution, emergencyTarget, starterTarget, emergencyMonths,
      goals, warnings, transferDay, escalation, rules, checklist, irregularPlan, currency, startMonth
    };
  }

  return { plan, GOAL_TYPES, accountFor };
});
