// src/engine/hustle.js
// Side hustle validator: fill ideas to 5, suggest scores, weight by priority, pick a winner, 30-day plan.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./util.js'), require('./income.js'));
  else root.HustleEngine = factory(root.MCUtil, root.IncomeEngine);
})(typeof self !== 'undefined' ? self : this, function (U, Income) {
  'use strict';

  const CRITERIA = ['ease', 'speed', 'demand', 'competition', 'margin', 'risk'];
  const LABELS = {
    ease: 'ease of starting', speed: 'speed to first sale', demand: 'demand',
    competition: 'competition (5 = little)', margin: 'margin', risk: 'risk (5 = low)'
  };
  const PRIORITIES = {
    balanced: 'Balanced', speed: 'Fast first sale', margin: 'Best margin', low_risk: 'Lowest risk', demand: 'Strongest demand', ease: 'Easiest start'
  };
  const STOP = new Set(['and', 'the', 'for', 'of', 'a', 'an', 'to', 'in', 'on', 'my', 'services', 'service', 'business', 'small', 'local', 'with', 'from', 'jobs', 'job']);

  function tokens(s) {
    return String(s || '').toLowerCase().replace(/[^a-z0-9+\s]/g, ' ').split(/\s+/).filter((w) => w && !STOP.has(w));
  }

  function scoresFromCatalog(c) {
    const speed = c.weeksToFirst <= 1 ? 5 : c.weeksToFirst <= 2 ? 4 : c.weeksToFirst <= 4 ? 3 : c.weeksToFirst <= 8 ? 2 : 1;
    const costScore = c.startupCostMin === 0 ? 5 : c.startupCostMin <= 1000 ? 4 : c.startupCostMin <= 3000 ? 3 : c.startupCostMin <= 10000 ? 2 : 1;
    const hourScore = c.hoursMin <= 3 ? 5 : c.hoursMin <= 5 ? 4 : c.hoursMin <= 7 ? 3 : 2;
    return {
      ease: Math.round((costScore + hourScore) / 2), speed, demand: c.demand, competition: c.competition,
      margin: c.margin, risk: c.risk === 1 ? 5 : c.risk === 2 ? 3 : 1
    };
  }

  function matchCatalog(name) {
    const t = tokens(name);
    if (!t.length) return null;
    let best = null, bestScore = 0;
    Income.catalog.forEach((c) => {
      const words = new Set(c.keywords.flatMap(tokens).concat(tokens(c.name)));
      const hits = t.filter((w) => words.has(w) || (w.length > 3 && [...words].some((k) => k.length > 3 && (k.startsWith(w) || w.startsWith(k))))).length;
      if (hits > bestScore) { best = c; bestScore = hits; }
    });
    return bestScore > 0 ? best : null;
  }

  function suggestScores(name) {
    const c = matchCatalog(name);
    if (!c) return { ease: 3, speed: 3, demand: 3, competition: 3, margin: 3, risk: 3 };
    return scoresFromCatalog(c);
  }

  function fillIdeas(ideasIn, ctx) {
    const c = ctx || {};
    const ideas = (ideasIn || []).filter((x) => x && String(x.name || '').trim()).map((x) => {
      const m = matchCatalog(x.name);
      return { ...x, name: String(x.name).trim(), added: false, catalogId: m ? m.id : null, scores: x.scores || suggestScores(x.name) };
    });
    if (ideas.length >= 5) return ideas;
    const taken = new Set(ideas.map((x) => x.catalogId).filter(Boolean));
    const r = Income.mapStreams({ capital: U.num(c.budget), hoursPerWeek: U.num(c.hoursPerWeek, 10), skills: c.skills || [], count: 20 });
    const pool = r.streams.filter((s) => s.kind !== 'capital' || (c.skills || []).some((k) => s.skills.indexOf(k) >= 0))
      .sort((a, b) => b.match - a.match || a.risk - b.risk);
    for (const s of pool) {
      if (ideas.length >= 5) break;
      if (taken.has(s.id)) continue;
      taken.add(s.id);
      ideas.push({ name: s.name, added: true, catalogId: s.id, scores: scoresFromCatalog(s) });
    }
    return ideas;
  }

  function weightsFor(priority) {
    const w = { ease: 1, speed: 1, demand: 1, competition: 1, margin: 1, risk: 1 };
    const map = { speed: 'speed', margin: 'margin', low_risk: 'risk', demand: 'demand', ease: 'ease' };
    if (map[priority]) w[map[priority]] = 2;
    return w;
  }

  function evaluate(ideasIn, priority) {
    const w = weightsFor(priority);
    const max = CRITERIA.reduce((s, k) => s + w[k] * 5, 0);
    const ranked = (ideasIn || []).map((x) => {
      const sc = {};
      CRITERIA.forEach((k) => { sc[k] = Math.min(5, Math.max(1, Math.round(U.num(x.scores && x.scores[k], 3)))); });
      const total = CRITERIA.reduce((s, k) => s + w[k] * sc[k], 0);
      return { ...x, scores: sc, total, pct: Math.round(total / max * 100) };
    }).sort((a, b) => b.total - a.total || b.scores.speed - a.scores.speed || a.name.localeCompare(b.name));
    const winner = ranked[0] || null;
    let runnerUpReason = '';
    if (ranked.length > 1) {
      const ru = ranked[1];
      let bestK = null, bestGap = -Infinity;
      CRITERIA.forEach((k) => {
        const gap = w[k] * (winner.scores[k] - ru.scores[k]);
        if (gap > bestGap) { bestGap = gap; bestK = k; }
      });
      const gapTotal = winner.total - ru.total;
      if (gapTotal === 0) {
        runnerUpReason = winner.scores.speed !== ru.scores.speed
          ? `${ru.name} tied on total (${ru.total}) and lost on the tie-break: speed to first sale (${ru.scores.speed} vs ${winner.scores.speed}). Treat these two as equal and pick the one you'd enjoy more.`
          : `${ru.name} tied on total (${ru.total}) and on speed, so the order is alphabetical. Treat these two as equal and pick the one you'd enjoy more.`;
      } else {
        runnerUpReason = `${ru.name} lost mainly on ${LABELS[bestK]} (${ru.scores[bestK]} vs ${winner.scores[bestK]}), finishing ${gapTotal} point${gapTotal === 1 ? '' : 's'} behind.`;
      }
    }
    return { ranked, winner, runnerUpReason, weights: w, max };
  }

  function plan30(winner, ctx) {
    const c = ctx || {};
    const hours = Math.max(1, U.num(c.hoursPerWeek, 7));
    const budget = Math.max(0, U.num(c.budget));
    const cat = winner && (winner.catalogId ? Income.catalog.find((x) => x.id === winner.catalogId) : matchCatalog(winner.name));
    const daily = Math.max(2, Math.round(hours / 7 * 3));
    const name = winner ? winner.name : 'your idea';
    const setupCap = budget > 0 ? U.round2(budget * 0.3) : 0;
    return {
      idea: name,
      weeks: [
        { week: 1, title: 'Offer, price and minimum setup', dailyTarget: 0, actions: [
          `Write the offer in one sentence: who it is for, what they get, and the price.`,
          `Set three prices (basic, standard, premium). Check what 3 competitors charge first.`,
          budget > 0 ? `Spend no more than ${setupCap} (30% of your budget) on setup. Keep the rest for stock, transport and data.` : 'Start with what you already own. Spend nothing until someone pays.',
          'Set up a WhatsApp Business profile with a catalogue, plus one Facebook or TikTok page.',
          `List 30 people or businesses who could buy this.${cat ? ' ' + cat.firstStep : ''}`
        ] },
        { week: 2, title: 'Outreach every day', dailyTarget: daily, actions: [
          `Contact ${daily} people a day from your list, one by one. Avoid mass messages.`,
          'Post one proof-of-work item a day on WhatsApp status and your page.',
          'Visit 3 businesses in person if the idea serves local shops or offices.',
          'Offer a launch price or a free first session for the first 3 customers in exchange for a review.'
        ] },
        { week: 3, title: 'Deliver and collect feedback', dailyTarget: Math.max(1, Math.round(daily / 2)), actions: [
          'Deliver the first jobs better than promised and on time.',
          'Ask every customer two questions: what almost stopped you buying, and what would you pay for next?',
          'Keep contacting new prospects at half the week-2 pace.',
          'Write down every cost so you know your real margin.'
        ] },
        { week: 4, title: 'Refine and ask for referrals', dailyTarget: daily, actions: [
          'Raise the price or tighten the offer based on the feedback.',
          'Ask each happy customer for 2 names and a short testimonial you can post.',
          'Turn the best result into a before/after post.',
          'Decide on go or no-go using the test below.'
        ] }
      ],
      goNoGo: `By day 30: at least 1 paying customer and 20+ real conversations. If you have no paying customer after 50+ contacts, change the offer or the price, or switch to the runner-up idea.`
    };
  }

  return { CRITERIA, LABELS, PRIORITIES, suggestScores, fillIdeas, evaluate, plan30, matchCatalog };
});
