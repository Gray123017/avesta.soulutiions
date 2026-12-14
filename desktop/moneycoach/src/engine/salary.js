// src/engine/salary.js
// Salary negotiation: target check, three scripts (meeting + email), objections, backup asks, walk-away.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./util.js'));
  else root.SalaryEngine = factory(root.MCUtil);
})(typeof self !== 'undefined' ? self : this, function (U) {
  'use strict';

  function assess(input) {
    const i = input || {};
    const current = U.num(i.current);
    const target = U.num(i.target);
    const low = U.num(i.marketLow, NaN);
    const high = U.num(i.marketHigh, NaN);
    const hasMarket = Number.isFinite(low) && Number.isFinite(high) && low > 0 && high >= low;
    const increasePct = current > 0 ? U.round1((target - current) / current * 100) : null;
    const warnings = [];
    let position = 'unknown';
    let anchor = target;
    if (!hasMarket) {
      warnings.push('Add a market range for this role and location (job adverts, salary surveys, recruiters, people in the role). Without it, your number is a guess the other side can easily push back on.');
    } else if (target > high) {
      position = 'above';
      anchor = high;
      warnings.push(`Your target is above the top of the market range. Anchor at the top of the range (${high}) and use the backup asks to close the gap, or show why you are above market (rare skills, extra responsibilities).`);
    } else if (target < low) {
      position = 'below';
      anchor = low;
      warnings.push(`Your target is below the market range. You are underselling yourself; ask for at least the low end (${low}).`);
    } else {
      position = 'within';
    }
    if (increasePct !== null && increasePct > 30) warnings.push(`That is a ${increasePct}% jump. Inside one company, increases that large usually need a promotion or a change in role. Build the case on market data and new responsibilities.`);
    if (increasePct !== null && increasePct < 0) warnings.push('The target is below current pay. Check the numbers.');
    return { increasePct, position, anchor, warnings, hasMarket };
  }

  function evidence(points) {
    const p = (points || []).map((x) => String(x).trim()).filter(Boolean);
    if (!p.length) return { sentence: '[add one result you delivered, with a number]', list: ['[add one result you delivered, with a number]'], has: false };
    if (p.length === 1) return { sentence: p[0], list: p, has: true };
    return { sentence: p.slice(0, -1).join('; ') + '; and ' + p[p.length - 1], list: p, has: true };
  }

  function scripts(input) {
    const i = input || {};
    const cur = i.currency || 'ZMW';
    const f = (x) => U.fmtMoney(x, cur);
    const a = assess(i);
    const ask = a.position === 'above' ? Math.max(a.anchor, U.num(i.target) * 0.9) : U.num(i.target);
    const askTxt = f(U.round2(ask));
    const role = i.role || 'my role';
    const where = i.location ? ` in ${i.location}` : '';
    const yrs = U.num(i.years) > 0 ? `${U.num(i.years)} years of experience` : 'my experience';
    const ind = i.industry ? ` in ${i.industry}` : '';
    const mgr = i.manager || '[Manager\'s name]';
    const me = i.name || '[Your name]';
    const ev = evidence(i.points);
    const market = a.hasMarket ? `the market range for ${role} roles${where} (${f(i.marketLow)} to ${f(i.marketHigh)})` : `what ${role} roles${where} are paying`;
    const bullets = ev.list.map((p) => `- ${p}`).join('\n');

    const raise = {
      title: 'Asking for a raise',
      meeting: [
        `Thank you for making time. I'd like to talk about my pay.`,
        `Here is what I've delivered over the past year: ${ev.sentence}.`,
        `With ${yrs}${ind}, and looking at ${market}, I'm asking for a salary of ${askTxt} a month.`,
        `[Stop talking. Let them answer first.]`,
        `What would it take to get there, and can we agree on a date?`
      ].join('\n\n'),
      email: `Subject: Request for a salary review\n\nDear ${mgr},\n\nI'd like to request a review of my salary as ${role}. Over the past year I have:\n${bullets}\n\nBased on these results and ${market}, I am requesting an increase to ${askTxt} per month.\n\nCould we meet this week or next to discuss it?\n\nKind regards,\n${me}`,
      objections: [
        { q: 'We don\'t do raises outside the review cycle.', a: `I understand. Can we agree on the number now so it's ready at the review, and put the review date in writing?` },
        { q: 'Your pay is already within the band.', a: `Could you share the band with me? Results like this one put me at the top of it, not the middle: ${ev.list[0]}.` },
        { q: 'You need to show more before we consider it.', a: 'What exactly would you need to see, and by when? Let\'s write those targets down and review them in 90 days.' },
        { q: 'If we do this for you, everyone will want it.', a: 'I\'m asking based on my own results and the market rate for this role, not on what anyone else earns.' },
        { q: 'That figure is too high.', a: `What figure can you support today, and what would get us to ${askTxt} within six months?` }
      ]
    };

    const counter = {
      title: 'Countering an offer',
      meeting: [
        `Thank you for the offer. I'm keen on this role and the team.`,
        `With ${yrs}${ind}, and results such as ${ev.sentence}, I was expecting ${askTxt} a month.`,
        `[Pause. Let them respond.]`,
        `Can we get closer to that figure? If base pay is fixed, I'm open to looking at the full package.`
      ].join('\n\n'),
      email: `Subject: ${role} offer\n\nDear ${mgr},\n\nThank you for offering me the ${role} position. I'm excited about joining.\n\nHaving reviewed the offer, and given ${yrs} and results such as:\n${bullets}\n\nI'd like to ask for a base salary of ${askTxt} per month, in line with ${market}.\n\nI'm confident we can agree on a package that works for both of us. When would suit you to discuss it?\n\nKind regards,\n${me}`,
      objections: [
        { q: 'This is our standard offer for the role.', a: 'I understand there is a standard. Given my experience, is there room at the upper end of the range for this role?' },
        { q: 'The offer is already above what you earn now.', a: `I'm basing my number on the value of this role and the market rate, not on my current pay.` },
        { q: 'We can\'t go above the budget for the role.', a: 'If base pay is capped, can we look at a signing bonus, a 90-day review with a set increase, or allowances?' },
        { q: 'We need your answer today.', a: 'I want to say yes. Can you confirm the final figure in writing today, and I\'ll reply by tomorrow morning?' },
        { q: 'Others in the team earn less.', a: 'I\'m only asking to be paid fairly for what I bring to this role.' }
      ]
    };

    const noBudget = {
      title: 'Replying to "there\'s no budget"',
      meeting: [
        `I understand budgets are tight right now.`,
        `My results show the value I bring (${ev.sentence}), and ${askTxt} is in line with ${market}.`,
        `Can we agree now on ${askTxt}, starting from a set date such as next quarter, and put that in writing?`,
        `If base pay can't move yet, could we look at a one-off bonus, a training budget, or extra leave in the meantime?`
      ].join('\n\n'),
      email: `Subject: Following up on my salary review\n\nDear ${mgr},\n\nThank you for explaining the budget position. I understand.\n\nTo keep things moving, could we agree in writing on an increase to ${askTxt} effective from [date], with the targets I need to meet before then?\n\nAs a reminder, here is what I've delivered:\n${bullets}\n\nIn the meantime, I'd also welcome discussing a one-off bonus, a certification budget, or additional leave.\n\nKind regards,\n${me}`,
      objections: [
        { q: 'There is no budget this year.', a: 'Can we fix the date and amount now for when the next budget opens, and put that in writing?' },
        { q: 'Maybe next year.', a: 'Which month exactly, and what targets do I need to hit by then? I\'d like that written down.' },
        { q: 'We can\'t make exceptions.', a: 'I\'m not asking for an exception, just a plan with dates for getting my pay in line with the role.' },
        { q: 'Let\'s revisit this later.', a: 'Of course. Can we book the follow-up meeting now, for a date within the next 90 days?' }
      ]
    };

    return { raise, counter, noBudget, assessment: a, ask };
  }


  function backupAsks() {
    return [
      { rank: 1, ask: 'Signing or performance bonus', why: 'Easiest for employers to approve because it does not raise the salary base.' },
      { rank: 2, ask: '90-day review with a set increase and written criteria', why: 'Gets you the raise later without a new negotiation.' },
      { rank: 3, ask: 'Remote or hybrid days', why: 'Saves you transport money and time each week.' },
      { rank: 4, ask: 'Training or certification budget', why: 'Raises your market value for the next negotiation.' },
      { rank: 5, ask: 'Allowances (housing, transport, airtime/data)', why: 'Common in Zambian packages and often easier to approve than base pay.' },
      { rank: 6, ask: 'Better job title', why: 'Free for the employer, and it helps your next move.' },
      { rank: 7, ask: 'Extra leave days', why: 'Low cost to the employer, real value to you.' },
      { rank: 8, ask: 'Earlier first review date', why: 'Shortens the wait for the next raise.' },
      { rank: 9, ask: 'Better medical cover or pension contribution', why: 'Adds value to the package without changing the base.' }
    ];
  }

  function walkAway(input) {
    const i = input || {};
    const current = U.num(i.current);
    const low = U.num(i.marketLow, NaN);
    if (Number.isFinite(low) && low > 0) return Math.max(low, current);
    return U.round2(current * 1.05);
  }

  const IN_WRITING = [
    'The new salary figure and the date it starts',
    'Any bonus: the amount, what triggers it, and when it is paid',
    'Review dates and the targets you will be measured against',
    'Allowances, leave days, remote days and the training budget',
    'Your job title'
  ];

  return { assess, scripts, backupAsks, walkAway, IN_WRITING };
});
