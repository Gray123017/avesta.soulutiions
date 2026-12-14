// src/engine/debt.js
// Debt payoff engine: snowball, avalanche and hybrid simulations, month by month.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./util.js'));
  else root.DebtEngine = factory(root.MCUtil);
})(typeof self !== 'undefined' ? self : this, function (U) {
  'use strict';

  const MAX_MONTHS = 600;
  const METHODS = ['snowball', 'avalanche', 'hybrid'];

  // A flat-rate loan charges interest on the original principal for the whole term.
  // Find the reducing-balance yearly rate that gives the same equal instalments.
  function flatToEffectiveRate(flatPct, termMonths) {
    const n = Math.max(1, Math.round(U.num(termMonths, 12)));
    const f = U.num(flatPct);
    if (f <= 0) return 0;
    const total = 1 + (f / 100) * (n / 12);
    const pay = total / n;
    let lo = 1e-9, hi = 1;
    for (let i = 0; i < 200; i++) {
      const m = (lo + hi) / 2;
      const pv = pay * (1 - Math.pow(1 + m, -n)) / m;
      if (pv > 1) lo = m; else hi = m;
    }
    return Math.round(((lo + hi) / 2) * 12 * 100 * 1000) / 1000;
  }

  function effectiveAnnualRate(d) {
    if (d.rateType === 'flat') return flatToEffectiveRate(d.ratePct, d.termMonths || 12);
    return U.num(d.ratePct);
  }

  function normalize(debts) {
    return (debts || [])
      .filter((d) => U.num(d.balance) > 0)
      .map((d, i) => ({
        id: d.id || 'd' + i,
        name: d.name || 'Debt ' + (i + 1),
        startBalance: U.round2(U.num(d.balance)),
        balance: U.round2(U.num(d.balance)),
        annualRate: effectiveAnnualRate(d),
        monthlyRate: effectiveAnnualRate(d) / 100 / 12,
        minPayment: U.round2(Math.max(0, U.num(d.minPayment))),
        rateType: d.rateType === 'flat' ? 'flat' : 'reducing',
        index: i
      }));
  }

  function priorityOrder(list, method, extra) {
    const byBalance = (a, b) => a.startBalance - b.startBalance || b.annualRate - a.annualRate || a.index - b.index;
    const byRate = (a, b) => b.annualRate - a.annualRate || a.startBalance - b.startBalance || a.index - b.index;
    if (method === 'snowball') return list.slice().sort(byBalance);
    if (method === 'avalanche') return list.slice().sort(byRate);
    // hybrid: quick wins (payable within ~3 months using min + extra) smallest first, then avalanche
    const quick = list.filter((d) => d.startBalance <= 3 * (d.minPayment + U.num(extra))).sort(byBalance);
    const rest = list.filter((d) => quick.indexOf(d) === -1).sort(byRate);
    return quick.concat(rest);
  }

  function simulate(debtsIn, extraIn, method, opts) {
    const o = opts || {};
    const extra = Math.max(0, U.round2(U.num(extraIn)));
    const startMonth = o.startMonth || U.nextMonth();
    const maxMonths = o.maxMonths || MAX_MONTHS;
    const debts = normalize(debtsIn);
    const m = METHODS.indexOf(method) >= 0 ? method : 'avalanche';
    const startTotal = debts.reduce((s, d) => s + d.balance, 0);
    const budget = U.round2(debts.reduce((s, d) => s + d.minPayment, 0) + extra);
    const order = priorityOrder(debts, m, extra);

    const schedule = [];
    const paidOrder = [];
    const payoffMonth = {};
    let totalInterest = 0;
    let totalPaid = 0;
    let neverPaid = false;
    let month = 0;

    if (!debts.length) {
      return { method: m, months: 0, debtFreeDate: null, totalInterest: 0, totalPaid: 0, order: [], payoffMonth: {}, schedule: [], neverPaid: false, budget, startBalance: 0 };
    }

    while (debts.some((d) => d.balance > 0.004)) {
      month += 1;
      const rows = {};
      // 1. interest
      debts.forEach((d) => {
        let interest = 0;
        if (d.balance > 0.004) {
          interest = U.round2(d.balance * d.monthlyRate);
          d.balance = U.round2(d.balance + interest);
          totalInterest = U.round2(totalInterest + interest);
        }
        rows[d.id] = { id: d.id, name: d.name, payment: 0, interest, balance: d.balance };
      });
      // 2. minimums
      let left = budget;
      debts.forEach((d) => {
        if (d.balance <= 0.004) return;
        const pay = U.round2(Math.min(d.minPayment, d.balance, left));
        d.balance = U.round2(d.balance - pay);
        rows[d.id].payment = U.round2(rows[d.id].payment + pay);
        left = U.round2(left - pay);
      });
      // 3. everything left goes to targets in priority order
      for (const d of order) {
        if (left <= 0.004) break;
        if (d.balance <= 0.004) continue;
        const pay = U.round2(Math.min(left, d.balance));
        d.balance = U.round2(d.balance - pay);
        rows[d.id].payment = U.round2(rows[d.id].payment + pay);
        left = U.round2(left - pay);
      }
      // 4. record
      // Walk in priority order so two debts cleared in the same month are listed target-first.
      let paidThisMonth = 0;
      order.forEach((d) => {
        rows[d.id].balance = d.balance;
        paidThisMonth += rows[d.id].payment;
        if (d.balance <= 0.004 && payoffMonth[d.id] === undefined) {
          d.balance = 0;
          rows[d.id].balance = 0;
          payoffMonth[d.id] = month;
          paidOrder.push(d.name);
        }
      });
      totalPaid = U.round2(totalPaid + paidThisMonth);
      const totalBalance = U.round2(debts.reduce((s, d) => s + d.balance, 0));
      schedule.push({
        month,
        date: U.addMonths(startMonth, month - 1),
        rows: debtsIn.length ? debts.map((d) => rows[d.id]) : [],
        totalBalance,
        interestToDate: totalInterest
      });
      if (month >= maxMonths || totalBalance > startTotal * 10) { neverPaid = true; break; }
    }

    return {
      method: m,
      months: neverPaid ? null : month,
      debtFreeDate: neverPaid ? null : U.addMonths(startMonth, month - 1),
      totalInterest,
      totalPaid,
      order: paidOrder,
      payoffMonth,
      schedule,
      neverPaid,
      budget,
      startBalance: U.round2(startTotal)
    };
  }

  function warnings(debtsIn, extra) {
    const out = [];
    normalize(debtsIn).forEach((d) => {
      const interest = U.round2(d.balance * d.monthlyRate);
      if (d.minPayment <= interest) {
        out.push({ type: 'negative_amortization', debtId: d.id, name: d.name, interest, minPayment: d.minPayment,
          text: `${d.name}: the minimum payment does not cover the monthly interest, so the balance grows unless extra money goes to it.` });
      }
      if (d.rateType === 'flat') {
        out.push({ type: 'flat_rate', debtId: d.id, name: d.name, effective: d.annualRate,
          text: `${d.name}: a flat rate works out to about ${d.annualRate.toFixed(1)}% a year on a reducing balance. That effective rate is used in the comparison.` });
      }
    });
    return out;
  }

  function compare(debtsIn, extra, opts) {
    const results = {};
    METHODS.forEach((m) => { results[m] = simulate(debtsIn, extra, m, opts); });
    const total = normalize(debtsIn).reduce((s, d) => s + d.balance, 0);
    const a = results.avalanche, s = results.snowball, h = results.hybrid;
    const interestGap = U.round2(s.totalInterest - a.totalInterest);
    const threshold = Math.max(1, total * 0.01);
    let recommended = 'avalanche';
    let reason;
    if (a.neverPaid && s.neverPaid && h.neverPaid) {
      recommended = null;
      reason = 'None of the methods clears these debts with the current payments. Increase the monthly extra amount or renegotiate the loan whose minimum does not cover its interest.';
    } else if (interestGap >= threshold) {
      recommended = 'avalanche';
      reason = `Avalanche saves the most interest: about ${interestGap.toFixed(2)} less than snowball.`;
    } else if (h.order.length && U.round2(h.totalInterest - a.totalInterest) <= threshold && h.order[0] !== a.order[0]) {
      recommended = 'hybrid';
      reason = `The interest difference is small (${interestGap.toFixed(2)}), so the hybrid gives you a quick win first for almost no extra cost.`;
    } else {
      recommended = 'snowball';
      reason = `The interest difference is small (${interestGap.toFixed(2)}), so snowball's quick wins are worth it if they keep you going.`;
    }
    return { results, recommended, reason, interestGap, warnings: warnings(debtsIn, extra), totalBalance: U.round2(total) };
  }

  return { simulate, compare, flatToEffectiveRate, warnings, METHODS };
});
