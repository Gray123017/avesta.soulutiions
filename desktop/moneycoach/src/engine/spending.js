// src/engine/spending.js
// Spending leak detector: parse statements or pasted lines, categorise, find leaks, plan 30 days.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./util.js'));
  else root.SpendingEngine = factory(root.MCUtil);
})(typeof self !== 'undefined' ? self : this, function (U) {
  'use strict';

  const CATEGORY_LABELS = {
    education: 'Education', fees: 'Bank & mobile-money fees', food_delivery: 'Food delivery',
    subscriptions: 'Subscriptions', airtime_data: 'Airtime & data', utilities: 'Utilities',
    groceries: 'Groceries', eating_out: 'Eating out & takeaway', transport: 'Transport & fuel',
    housing: 'Rent & housing', health: 'Health', shopping: 'Shopping', entertainment: 'Entertainment & betting',
    transfers: 'Transfers sent', cash: 'Cash withdrawals', other: 'Other'
  };
  const CATEGORIES = Object.keys(CATEGORY_LABELS);

  // First match wins, so order matters (e.g. "school fees" is education, "Bolt Food" is delivery).
  const RULES = [
    ['education', /school|tuition|university|college|unza|\bcbu\b|exam fee|course fee/],
    ['fees', /\bfees?\b|charges?\b|commission|levy|ledger|sms alert|overdraft|penalty|stamp duty|cot\b/],
    ['food_delivery', /bolt food|uber ?eats|glovo|mr ?d\b|food delivery|yum delivery|eat ?in ?time/],
    ['subscriptions', /netflix|showmax|dstv|gotv|spotify|apple\.com|icloud|google (one|storage|play)|youtube|amazon prime|prime video|chatgpt|openai|claude|anthropic|canva|microsoft 365|office 365|adobe|disney|deezer|boomplay|audiomack|zoom\.us|dropbox|linkedin premium|subscription|membership/],
    ['airtime_data', /airtime|data bundle|bundles?\b|talk ?time|top-?up|recharge/],
    ['utilities', /zesco|electricity|\bunits\b|water|lwsc|nwsc|swsc|kwsc|council|\bgas\b|internet|fibre|fiber|wifi|wi-fi|liquid telecom/],
    ['groceries', /shoprite|pick ?n ?pay|\bspar\b|choppies|food lover|checkers|melisa|grocer|supermarket|butcher|market\b/],
    ['eating_out', /hungry lion|debonairs|pizza|chicken inn|creamy inn|kfc|steers|nando|restaurant|cafe|café|coffee|bistro|grill|take ?away|burger|lunch|\bbar\b|\bpub\b|lounge|bakery/],
    ['transport', /\bbolt\b|yango|uber|indrive|taxi|\bbus\b|minibus|fuel|petrol|diesel|puma|total ?energies|\btotal\b|engen|mount meru|toll|parking/],
    ['housing', /\brent\b|landlord|mortgage|lodging|boarding/],
    ['health', /pharmacy|chemist|clinic|hospital|medical|doctor|dental|laborator|\blab\b|optician/],
    ['shopping', /mr ?price|\bpep\b|\bjet\b|ackermans|truworths|edgars|woolworths|game stores|clothing|shoes|amazon|aliexpress|temu|shein|jumia|electronics|hardware|boutique/],
    ['entertainment', /cinema|movie|betting|\bbet\b|bet(way|pawa|ika)|lottery|casino|club|concert|playstation|steam|xbox|gaming/],
    ['transfers', /transfer|sent to|send money|momo|airtel money|mobile money|deposit to|paid to/],
    ['cash', /\batm\b|cash withdrawal|withdrawal|cash out|cashout/]
  ];

  const ESSENTIAL = { groceries: 1, utilities: 1, housing: 1, education: 1, health: 1, transport: 1 };

  function categorize(description) {
    const d = String(description || '').toLowerCase();
    // airtime from a network name, unless it is a money transfer
    for (const [cat, re] of RULES) {
      if (re.test(d)) return cat;
    }
    if (/\b(airtel|mtn|zamtel)\b/.test(d) && !/money|momo|transfer|withdraw/.test(d)) return 'airtime_data';
    return 'other';
  }

  function parseAmount(s) {
    if (typeof s === 'number') return Math.abs(s);
    const str = String(s || '').trim();
    if (!str) return NaN;
    const neg = /^\(.*\)$/.test(str);
    const cleaned = str.replace(/[^\d.\-]/g, '');
    if (!/\d/.test(cleaned)) return NaN;
    const n = parseFloat(cleaned);
    if (!Number.isFinite(n)) return NaN;
    return U.round2(Math.abs(neg ? -n : n));
  }

  function signedAmount(s) {
    const str = String(s || '').trim();
    const neg = /^-|^\(.*\)$|-\s*$/.test(str) || /\bDR\b/i.test(str);
    const a = parseAmount(str);
    return Number.isNaN(a) ? NaN : (neg ? -a : a);
  }

  const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };

  function parseDate(s) {
    const str = String(s || '').trim();
    let m = str.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[ T](\d{1,2}):(\d{2}))?/);
    if (m) return { date: `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`, time: m[4] ? `${m[4].padStart(2, '0')}:${m[5]}` : null };
    m = str.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})(?:[ T](\d{1,2}):(\d{2}))?/); // day first (Zambia)
    if (m) {
      const y = m[3].length === 2 ? '20' + m[3] : m[3];
      return { date: `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`, time: m[4] ? `${m[4].padStart(2, '0')}:${m[5]}` : null };
    }
    m = str.match(/^(\d{1,2})[ -]([A-Za-z]{3,9})[ -,]*(\d{4})/);
    if (m) {
      const mo = MONTHS[m[2].slice(0, 4).toLowerCase()] || MONTHS[m[2].slice(0, 3).toLowerCase()];
      if (mo) return { date: `${m[3]}-${String(mo).padStart(2, '0')}-${m[1].padStart(2, '0')}`, time: null };
    }
    return null;
  }

  function splitCsvLine(line, sep) {
    const out = [];
    let cur = '', q = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (q) {
        if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; }
        else if (c === '"') q = false;
        else cur += c;
      } else if (c === '"') q = true;
      else if (c === sep) { out.push(cur.trim()); cur = ''; }
      else cur += c;
    }
    out.push(cur.trim());
    return out;
  }

  function detectSep(line) {
    const counts = { ',': 0, ';': 0, '\t': 0 };
    let q = false;
    for (const c of line) { if (c === '"') q = !q; else if (!q && counts[c] !== undefined) counts[c]++; }
    const best = Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];
    return counts[best] > 0 ? best : null;
  }

  function findCol(headers, patterns) {
    for (const p of patterns) {
      const i = headers.findIndex((h) => p.test(h));
      if (i >= 0) return i;
    }
    return -1;
  }

  function parseExpenses(text) {
    const lines = String(text || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (!lines.length) return [];
    const sep = detectSep(lines[0]);
    const header = sep ? splitCsvLine(lines[0], sep).map((h) => h.toLowerCase()) : [];
    const isHeader = header.length >= 2 && header.some((h) => /date|desc|detail|narration|amount|debit|merchant|payee|particular/.test(h));

    if (sep && isHeader) {
      const iDate = findCol(header, [/date/, /posted/]);
      const iDesc = findCol(header, [/desc/, /detail/, /narration/, /merchant/, /payee/, /particular/, /memo/, /reference/, /name/]);
      const iDebit = findCol(header, [/debit/, /withdraw/, /money out/, /paid out/]);
      const iCredit = findCol(header, [/credit/, /money in/, /paid in/]);
      const iAmt = findCol(header, [/^amount/, /amount/, /value/, /total/]);
      const iTime = findCol(header, [/^time/]);
      const rows = lines.slice(1).map((l) => splitCsvLine(l, sep));
      const out = [];
      if (iDebit >= 0 && iDebit !== iCredit) {
        rows.forEach((r) => {
          const a = parseAmount(r[iDebit]);
          if (!Number.isNaN(a) && a > 0) out.push(makeItem(r[iDate], r[iDesc], a, iTime >= 0 ? r[iTime] : null));
        });
        return out;
      }
      if (iAmt < 0) return out;
      const signed = rows.map((r) => signedAmount(r[iAmt]));
      const hasNeg = signed.some((a) => a < 0);
      rows.forEach((r, k) => {
        const a = signed[k];
        if (Number.isNaN(a) || a === 0) return;
        if (hasNeg && a > 0) return; // positives are income in a signed statement
        out.push(makeItem(r[iDate], r[iDesc], Math.abs(a), iTime >= 0 ? r[iTime] : null));
      });
      return out;
    }

    const out = [];
    lines.forEach((line) => {
      let rest = line;
      let dt = null;
      const dm = rest.match(/^(\d{4}[-/.]\d{1,2}[-/.]\d{1,2}(?:[ T]\d{1,2}:\d{2})?|\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}(?:[ T]\d{1,2}:\d{2})?|\d{1,2} [A-Za-z]{3,9} \d{4})[\s,;:-]+/);
      if (dm) { dt = parseDate(dm[1]); rest = rest.slice(dm[0].length); }
      if (sep && rest.indexOf(sep) >= 0) {
        const parts = splitCsvLine(rest, sep).filter((p) => p !== '');
        const amtIdx = parts.map((p) => parseAmount(p)).map((a, i) => (Number.isNaN(a) || !/^[\s(\-]*(?:zmw|zk|k|\$|r|usd)?\s*-?[\d,]+(?:\.\d+)?\)?\s*$/i.test(parts[i]) ? -1 : i)).filter((i) => i >= 0).pop();
        if (amtIdx !== undefined && amtIdx >= 0) {
          const desc = parts.filter((_, i) => i !== amtIdx).join(' ').trim();
          out.push(makeItem(dt ? dt.date : null, desc, parseAmount(parts[amtIdx]), dt ? dt.time : null));
          return;
        }
      }
      const m = rest.match(/^(.*?)[\s,:;=-]+\(?((?:zmw|zk|k|\$|r|usd)?\s?-?[\d,]+(?:\.\d+)?)\)?\s*$/i);
      if (m && m[1].trim()) {
        out.push(makeItem(dt ? dt.date : null, m[1].trim(), parseAmount(m[2]), dt ? dt.time : null));
      }
    });
    return out.filter((i) => i.amount > 0);
  }

  function makeItem(dateStr, desc, amount, timeStr) {
    const d = dateStr ? parseDate(dateStr) : null;
    let time = d && d.time ? d.time : null;
    if (!time && timeStr) { const t = String(timeStr).match(/(\d{1,2}):(\d{2})/); if (t) time = `${t[1].padStart(2, '0')}:${t[2]}`; }
    return { date: d ? d.date : (dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? dateStr : null), time, description: String(desc || '').trim(), amount: U.round2(amount) };
  }

  function merchantKey(desc) {
    return String(desc || '').toLowerCase()
      .replace(/https?:\/\//, '').replace(/\.(com|co\.zm|net|org)\b/g, '')
      .replace(/[^a-z\s]/g, ' ').replace(/\s+/g, ' ').trim()
      .split(' ').filter((w) => w.length > 1 && !/^(ndola|lusaka|kitwe|kansenshi|zm|zmw|pos|purchase|payment|ref|order|the)$/.test(w))
      .slice(0, 2).join(' ') || 'unknown';
  }

  function spanMonths(items) {
    const months = items.map((i) => (i.date ? i.date.slice(0, 7) : null)).filter(Boolean).sort();
    if (!months.length) return 1;
    const [y1, m1] = months[0].split('-').map(Number);
    const [y2, m2] = months[months.length - 1].split('-').map(Number);
    return Math.max(1, (y2 * 12 + m2) - (y1 * 12 + m1) + 1);
  }

  const EFFORT_WEIGHT = { low: 1, medium: 2, high: 3 };

  function leak(type, title, monthlyCost, savingPct, effort, fix, items) {
    const mc = U.round2(monthlyCost);
    const saving = U.round2(mc * savingPct);
    return { type, title, monthlyCost: mc, yearlyCost: U.round2(mc * 12), saving, savingPct: Math.round(savingPct * 100), effort, fix, count: items.length, items, score: U.round2(saving / EFFORT_WEIGHT[effort]) };
  }

  function analyze(itemsIn, opts) {
    const o = opts || {};
    const income = U.num(o.income);
    const household = Math.max(1, Math.round(U.num(o.household, 1)));
    const items = (itemsIn || []).filter((i) => U.num(i.amount) > 0).map((i, k) => ({
      ...i, idx: k, amount: U.round2(i.amount), category: i.category || categorize(i.description), merchant: merchantKey(i.description)
    }));
    const months = o.months ? Math.max(1, U.num(o.months)) : spanMonths(items);
    const total = U.round2(items.reduce((s, i) => s + i.amount, 0));
    const monthlyTotal = U.round2(total / months);

    const catMap = {};
    items.forEach((i) => { catMap[i.category] = (catMap[i.category] || 0) + i.amount; });
    const byCategory = Object.keys(catMap).map((c) => {
      const monthly = U.round2(catMap[c] / months);
      return {
        category: c, label: CATEGORY_LABELS[c] || c, monthly,
        pctIncome: income > 0 ? U.round1((monthly / income) * 100) : null,
        pctSpending: monthlyTotal > 0 ? U.round1((monthly / monthlyTotal) * 100) : 0,
        perPerson: U.round2(monthly / household), essential: !!ESSENTIAL[c]
      };
    }).sort((a, b) => b.monthly - a.monthly);

    const leaks = [];
    const inCat = (c) => items.filter((i) => i.category === c);
    const flagged = new Set();

    // Duplicate subscriptions: same service charged more than once in the same month
    const subs = inCat('subscriptions');
    const subGroups = {};
    subs.forEach((i) => { const k = i.merchant + '|' + (i.date ? i.date.slice(0, 7) : 'x'); (subGroups[k] = subGroups[k] || []).push(i); });
    const dupItems = [];
    Object.values(subGroups).forEach((g) => { if (g.length > 1) dupItems.push(...g.slice(1)); });
    if (dupItems.length) {
      const cost = dupItems.reduce((s, i) => s + i.amount, 0) / months;
      leaks.push(leak('duplicate_subscription', 'Duplicate subscription charges', cost, 1, 'low',
        'Check each duplicate: two accounts, a family plan plus a personal one, or a billing error. Cancel the extra or ask the provider for a refund.', dupItems));
      dupItems.forEach((i) => flagged.add(i.idx));
    }
    const subRest = subs.filter((i) => !flagged.has(i.idx));
    if (subRest.length) {
      const cost = subRest.reduce((s, i) => s + i.amount, 0) / months;
      leaks.push(leak('subscriptions', 'Subscriptions to review', cost, 0.3, 'low',
        'List every subscription and when you last used it. Cancel anything unused in the last 30 days, and switch the rest to cheaper or shared plans where you can.', subRest));
    }

    // Fees
    const fees = inCat('fees');
    if (fees.length) {
      const cost = fees.reduce((s, i) => s + i.amount, 0) / months;
      leaks.push(leak('fees', 'Bank, ATM and mobile-money fees', cost, 0.6, 'low',
        'Withdraw cash less often in bigger amounts, pay merchants directly instead of cashing out, use free bank-to-wallet transfers, and ask your bank about a cheaper account plan.', fees));
    }

    // Airtime and data bought in small top-ups
    const air = inCat('airtime_data');
    if (air.length) {
      const perMonth = air.length / months;
      const avg = air.reduce((s, i) => s + i.amount, 0) / air.length;
      const small = income > 0 ? Math.max(50, income * 0.005) : 50;
      if (perMonth >= 6 && avg <= small) {
        const cost = air.reduce((s, i) => s + i.amount, 0) / months;
        leaks.push(leak('airtime_topups', 'Airtime and data in small top-ups', cost, 0.25, 'low',
          'Buy one monthly bundle sized to your real usage instead of daily or weekly top-ups. Compare the monthly bundles on your network.', air));
      }
    }

    // Food delivery
    const del = inCat('food_delivery');
    if (del.length) {
      const cost = del.reduce((s, i) => s + i.amount, 0) / months;
      leaks.push(leak('food_delivery', 'Food delivery', cost, 0.5, 'medium',
        'Keep delivery for one planned night a week. Cook in bulk on Sundays so there is food ready on busy days, and pick up instead of paying delivery fees.', del));
      del.forEach((i) => flagged.add(i.idx));
    }

    // Small repeat purchases (same merchant, small amount, 4+ times a month)
    const smallLimit = income > 0 ? Math.max(50, income * 0.01) : 100;
    const skip = { subscriptions: 1, airtime_data: 1, fees: 1, groceries: 1, utilities: 1, housing: 1, transfers: 1, cash: 1, education: 1, health: 1, food_delivery: 1 };
    const groups = {};
    items.filter((i) => !skip[i.category] && i.amount <= smallLimit).forEach((i) => { (groups[i.merchant] = groups[i.merchant] || []).push(i); });
    Object.keys(groups).forEach((k) => {
      const g = groups[k];
      if (g.length / months >= 4) {
        const cost = g.reduce((s, i) => s + i.amount, 0) / months;
        const name = g[0].description;
        leaks.push(leak('small_repeat', `Small repeat buys: ${name}`, cost, 0.4, 'medium',
          `Cut ${name} to about half as often, or buy in bulk. Small buys add up to ${U.fmtMoney(U.round2(cost * 12), o.currency || 'ZMW')} a year.`, g));
        g.forEach((i) => flagged.add(i.idx));
      }
    });

    // Eating out not already flagged as small repeats
    const eat = inCat('eating_out').filter((i) => !flagged.has(i.idx));
    if (eat.length / months >= 4) {
      const cost = eat.reduce((s, i) => s + i.amount, 0) / months;
      leaks.push(leak('eating_out', 'Eating out and takeaway', cost, 0.3, 'medium',
        'Pack lunch three days a week and keep takeaway as a planned treat rather than a default.', eat));
    }

    // Impulse buys: non-essential shopping and entertainment, plus anything bought late at night
    const late = (i) => { if (!i.time) return false; const h = Number(i.time.slice(0, 2)); return h >= 22 || h < 5; };
    const imp = items.filter((i) => !flagged.has(i.idx) && (i.category === 'shopping' || i.category === 'entertainment' || (late(i) && !ESSENTIAL[i.category])));
    if (imp.length) {
      const cost = imp.reduce((s, i) => s + i.amount, 0) / months;
      leaks.push(leak('impulse', 'Impulse buys (shopping, betting, late-night spending)', cost, 0.4, 'medium',
        'Use a 48-hour rule for anything non-essential over a set amount, remove saved cards from shopping and betting apps, and keep a fixed monthly fun budget.', imp));
    }

    leaks.sort((a, b) => b.score - a.score || b.saving - a.saving);
    const totalSavingMonthly = U.round2(leaks.reduce((s, l) => s + l.saving, 0));

    // Household sanity checks (no judgement, just flags)
    const notes = [];
    const cat = (c) => (byCategory.find((x) => x.category === c) || { monthly: 0 }).monthly;
    if (income > 0 && monthlyTotal > income) notes.push(`Spending (${U.fmtMoney(monthlyTotal, o.currency || 'ZMW')} a month) is higher than income (${U.fmtMoney(income, o.currency || 'ZMW')}). Check whether some lines are transfers between your own accounts.`);
    if (cat('eating_out') + cat('food_delivery') > cat('groceries') && cat('groceries') > 0) notes.push('Eating out and delivery cost more than groceries.');
    if (income > 0 && cat('fees') > income * 0.02) notes.push('Fees are above 2% of income. That is usually avoidable.');
    if (income > 0 && cat('airtime_data') > income * 0.05) notes.push('Airtime and data are above 5% of income.');
    if (household > 1 && cat('groceries') > 0) notes.push(`Groceries come to about ${U.fmtMoney(U.round2(cat('groceries') / household), o.currency || 'ZMW')} per person a month.`);

    const plan = buildPlan(leaks, totalSavingMonthly, income, o.currency || 'ZMW');
    return { months, total, monthlyTotal, household, income, byCategory, leaks, totalSavingMonthly, totalSavingYearly: U.round2(totalSavingMonthly * 12), notes, plan, items };
  }

  function buildPlan(leaks, totalSaving, income, currency) {
    const low = leaks.filter((l) => l.effort === 'low');
    const med = leaks.filter((l) => l.effort !== 'low');
    const funBudget = income > 0 ? U.round2(income * 0.05) : null;
    const w1 = low.length ? low.map((l) => `${l.title}: ${l.fix}`) : ['Write down every expense for 7 days, including small cash buys.'];
    const w2 = med.slice(0, 2).map((l) => `${l.title}: ${l.fix}`);
    const w3 = med.slice(2).map((l) => `${l.title}: ${l.fix}`);
    return [
      { week: 1, title: 'Quick wins that cost no effort', actions: w1, target: U.round2(low.reduce((s, l) => s + l.saving, 0)) },
      { week: 2, title: 'Swap, don\'t ban', actions: w2.length ? w2 : ['Pick the one habit you would miss least and halve it.'], target: null },
      { week: 3, title: 'Lock in the habits', actions: (w3.length ? w3 : []).concat([funBudget ? `Keep a guilt-free fun budget of about ${U.fmtMoney(funBudget, currency)} a month so the plan lasts.` : 'Keep a small guilt-free fun budget so the plan lasts.']), target: null },
      { week: 4, title: 'Check and adjust', actions: ['Day 15 checkpoint: you should be about halfway to the monthly saving target.', 'Day 30: compare this month\'s spending with last month, category by category.', 'Move the money you saved into savings on the same day, so it doesn\'t get spent.'], target: totalSaving }
    ];
  }

  return { categorize, parseAmount, parseExpenses, parseDate, analyze, CATEGORIES, CATEGORY_LABELS, merchantKey };
});
