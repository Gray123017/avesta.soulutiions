// src/ai.js — prompt builders for the optional Claude tailoring (same method as the MoneyCoach skills)
(function (root) {
  'use strict';

  function system(currency, name) {
    return [
      `You are MoneyCoach, a personal finance and income strategist inside a desktop app made by Avesta.`,
      `The user${name ? ' is ' + name + ' and' : ''} works in ${currency === 'ZMW' ? 'Zambia (currency: Zambian Kwacha, symbol K)' : 'currency ' + currency}. Use that currency for every figure.`,
      `Lead with the answer or the table, then the reasoning. Keep paragraphs short. Use Markdown headings, tables and lists.`,
      `Use only the user's numbers and facts. Never invent achievements, offers or data for the user to claim.`,
      `You cannot browse. Where a figure depends on current rates, prices, fees or laws, say "check the current figure" instead of stating one as fact.`,
      `Flag anything that needs a licence or registration. Refuse get-rich-quick, MLM and guaranteed-return schemes.`,
      `End with one short line saying this is analysis, not licensed financial advice.`
    ].join('\n');
  }

  function income(s, result, currency) {
    return [
      `Act as my personal finance strategist. I want more ways to earn and less dependence on a single paycheck.`,
      `My current income: ${s.sources || 'not given'}.`,
      `Money I can invest: ${s.capital} ${currency}. Free hours per week: ${s.hoursPerWeek}. Skills: ${(s.skills || []).join(', ') || 'not given'}.`,
      ``,
      `The app's offline engine suggested these streams (rough estimates):`,
      ...result.streams.map((x) => `- ${x.name} (${x.kind}; startup ${x.startupCostMin}-${x.startupCostMax}; risk ${x.riskLabel}; ~${x.weeksToFirst} weeks to first income)`),
      ``,
      `Design 7 income streams that fit my situation (keep, replace or sharpen the ones above). For each give startup cost, risk and its main risk, weeks to first income, hours per week, and a realistic monthly range at 6 and 12 months.`,
      `Rank them in one table by startup cost, risk and time to first income, then build a month-by-month 12-month rollout plan that starts with one or two streams and adds more only after milestones. Give each stream a rule for dropping it.`
    ].join('\n');
  }

  function hustle(s, evaluation, currency) {
    return [
      `Act as a side income expert. My skills: ${(s.skills || []).join(', ') || 'not given'}. Hours per week: ${s.hoursPerWeek}. Starting budget: ${s.budget} ${currency}.`,
      `Ideas I'm considering, with the app's 1-5 scores (ease, speed to first sale, demand, competition where 5 = little, margin, risk where 5 = low):`,
      ...evaluation.ranked.map((x) => `- ${x.name}${x.added ? ' (added by the app)' : ''}: ${JSON.stringify(x.scores)}, total ${x.total}`),
      `My priority: ${s.priority}.`,
      ``,
      `Check and adjust these scores with a one-line reason each. Mark which are judgment calls. Pick the winner, explain why the runner-up lost, then give me a 30-day plan to land my first paying customer, with daily actions that fit my hours and a go/no-go test at day 30.`
    ].join('\n');
  }

  function salary(s, scripts, currency) {
    const a = scripts.assessment;
    return [
      `Act as a salary negotiation coach. My role: ${s.role || 'not given'}. Industry: ${s.industry || 'not given'}. Experience: ${s.years || '?'} years. Location: ${s.location || 'not given'}.`,
      `Current pay or offer: ${s.current} ${currency}. Target: ${s.target} ${currency}. Market range I found: ${s.marketLow || '?'} to ${s.marketHigh || '?'} ${currency}.`,
      `My results and bargaining points:\n${(s.points || '').split('\n').filter(Boolean).map((p) => '- ' + p).join('\n') || '- none given'}`,
      `The app's check: target is ${a.position} the market range, suggested anchor ${a.anchor}.`,
      ``,
      `Write 3 scripts: asking for a raise, countering an offer, and replying to "there's no budget". For each, give a version to say in a meeting and an email version, in plain short sentences in my voice. Include at least 4 likely objections per script with my answers, then rank backup asks (bonus, remote work, a 90-day review, training budget, allowances and so on). Finish with my walk-away point and what to get in writing.`,
      `Do not invent competing offers or achievements I did not give you.`
    ].join('\n');
  }

  root.AIPrompts = { system, income, hustle, salary };
})(typeof self !== 'undefined' ? self : this);
