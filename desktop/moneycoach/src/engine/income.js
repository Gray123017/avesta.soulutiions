// src/engine/income.js
// Income stream map: pick 7 streams that fit capital, hours and skills; rank; 12-month rollout.
// Figures are rough planning estimates in Kwacha. The user should adjust them to their market.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./util.js'));
  else root.IncomeEngine = factory(root.MCUtil);
})(typeof self !== 'undefined' ? self : this, function (U) {
  'use strict';

  const SKILLS = {
    it: 'IT support', networking: 'Networking', cctv: 'CCTV / security systems', software: 'Software / coding', design: 'Graphic design',
    writing: 'Writing', teaching: 'Teaching / training', marketing: 'Marketing / social media', sales: 'Sales', finance: 'Finance / lending',
    accounting: 'Accounting / bookkeeping', video: 'Video / YouTube', photography: 'Photography', driving: 'Driving', cooking: 'Cooking / baking',
    farming: 'Farming', languages: 'Local languages / translation', trades: 'Electrical / plumbing / building', beauty: 'Hair & beauty', tailoring: 'Tailoring / fashion'
  };

  const KILL_ACTIVE = 'Stop or change the offer if you have no paying client after 8 weeks and 50+ real conversations.';
  const KILL_SEMI = 'Stop if it earns nothing after 6 months of consistent publishing, or move the time to a stream that is paying.';
  const KILL_CAPITAL = 'Exit if returns fall below inflation, or if you need the money back sooner than the investment allows.';

  // c: [id, name, kind, skills, keywords, costMin, costMax, hoursMin, risk(1-3), weeksToFirst, m6, m12, demand, competition(5=low), margin, firstStep, extra]
  const RAW = [
    ['it_support', 'Freelance IT support for small businesses', 'active', ['it', 'networking'], ['it', 'support', 'helpdesk', 'computer', 'troubleshooting'], 0, 500, 4, 1, 2, [1500, 4000], [3000, 8000], 4, 3, 5, 'Offer a fixed monthly support package to 3 shops or offices near you.'],
    ['network_cctv', 'Network and CCTV installation jobs', 'active', ['networking', 'cctv', 'it'], ['cctv', 'camera', 'network', 'installation', 'installs', 'wifi', 'cabling'], 500, 3000, 6, 2, 3, [2000, 6000], [4000, 12000], 4, 3, 4, 'Quote one CCTV or Wi-Fi job for a business you already know.'],
    ['laptop_repair', 'Laptop and PC repair and upgrades', 'active', ['it'], ['laptop', 'pc', 'computer', 'repair', 'upgrade', 'ssd'], 500, 2500, 5, 2, 2, [1500, 5000], [3000, 8000], 4, 2, 4, 'Buy a basic toolkit and offer SSD and RAM upgrades to friends and colleagues.'],
    ['web_design', 'Websites for local businesses', 'active', ['software', 'design', 'it'], ['website', 'web', 'design', 'wordpress', 'site'], 0, 1000, 6, 1, 4, [2000, 6000], [4000, 12000], 4, 2, 5, 'Build one sample site for a real local business and use it as your showcase.'],
    ['m365_retainer', 'Microsoft 365 and email setup retainers', 'active', ['it'], ['microsoft', '365', 'office', 'email', 'm365', 'domain'], 0, 300, 3, 1, 3, [1500, 4000], [3000, 9000], 4, 4, 5, 'Offer business email migration plus a monthly admin retainer to small firms.'],
    ['tutoring', 'Tutoring (school subjects or IT basics)', 'active', ['teaching'], ['tutor', 'tutoring', 'lessons', 'teaching', 'class'], 0, 300, 3, 1, 1, [800, 2500], [1500, 4000], 4, 2, 5, 'Post your subjects and rates in school parent WhatsApp groups.'],
    ['cert_training', 'Certification bootcamps (CCNA, Security+, M365) in small groups', 'active', ['teaching', 'it', 'networking'], ['ccna', 'certification', 'bootcamp', 'training', 'exam', 'cert'], 0, 1500, 5, 2, 4, [2000, 6000], [4000, 10000], 3, 4, 5, 'Run one free evening session to fill a paid 6-week cohort of 5 to 8 people.'],
    ['writing', 'Freelance writing and CV writing', 'active', ['writing'], ['writing', 'cv', 'resume', 'copywriting', 'content', 'articles'], 0, 0, 3, 1, 2, [600, 2000], [1200, 4000], 3, 2, 5, 'Rewrite 3 CVs at a launch price and ask each person for a referral.'],
    ['graphic_design', 'Graphic design (logos, flyers, social posts)', 'active', ['design'], ['graphic', 'logo', 'flyer', 'poster', 'design', 'branding'], 0, 500, 4, 1, 2, [800, 3000], [1500, 5000], 4, 2, 5, 'Make a 6-piece portfolio and offer a flyer-plus-social-post bundle.'],
    ['social_media', 'Social media management for small businesses', 'active', ['marketing', 'writing', 'design'], ['social', 'media', 'facebook', 'instagram', 'tiktok', 'marketing'], 0, 0, 5, 1, 3, [1500, 4000], [3000, 8000], 4, 3, 5, 'Offer one business a month of posts at half price in exchange for a testimonial.'],
    ['bookkeeping', 'Bookkeeping and tax filing help for small firms', 'active', ['accounting', 'finance'], ['bookkeeping', 'accounts', 'tax', 'zra', 'payroll'], 0, 500, 4, 2, 3, [1500, 4000], [3000, 7000], 4, 3, 5, 'Offer monthly bookkeeping to 2 small shops.', { licence: 'Some accounting services need professional registration. Check what applies to the services you plan to offer.' }],
    ['remote_freelance', 'Remote freelancing (Upwork, Fiverr) in your skill', 'active', ['it', 'software', 'networking', 'design', 'writing'], ['upwork', 'fiverr', 'freelance', 'remote', 'online'], 0, 0, 5, 2, 6, [1000, 5000], [3000, 12000], 4, 1, 4, 'Set up one profile with 3 tightly defined gigs and bid on 5 jobs a day.'],
    ['translation', 'Translation and interpretation (local languages and English)', 'active', ['languages', 'writing'], ['translation', 'interpreting', 'bemba', 'nyanja', 'tonga', 'language'], 0, 0, 3, 1, 3, [500, 2000], [1000, 4000], 3, 4, 5, 'Contact NGOs, research projects and churches that work in your languages.'],
    ['photography', 'Event photography', 'active', ['photography'], ['photo', 'photography', 'events', 'weddings', 'camera'], 0, 3000, 6, 2, 4, [1000, 4000], [2000, 7000], 3, 2, 4, 'Shoot one event for free to build a portfolio, then quote the next.'],
    ['delivery_driving', 'Delivery or ride-hailing driving', 'active', ['driving'], ['driving', 'delivery', 'ride', 'taxi', 'bolt', 'yango'], 0, 0, 10, 2, 1, [1000, 3000], [1500, 4000], 4, 2, 2, 'Register with one delivery or ride platform and drive during peak hours only.', { licence: 'Needs a valid driving licence, and passenger work has its own operator and vehicle requirements.' }],
    ['home_baking', 'Home baking or meal-prep orders', 'active', ['cooking'], ['baking', 'cakes', 'food', 'meal', 'catering', 'snacks'], 500, 2000, 6, 2, 2, [800, 3000], [1500, 5000], 4, 2, 3, 'Take pre-orders from colleagues for one product, delivered on Fridays.', { licence: 'Selling food can need a health permit from your local council. Check before you scale up.' }],
    ['hair_beauty', 'Mobile hair and beauty services', 'active', ['beauty'], ['hair', 'beauty', 'nails', 'braiding', 'salon', 'makeup'], 1000, 4000, 6, 2, 2, [1000, 4000], [2000, 6000], 4, 2, 4, 'Offer home visits on weekends, booked through WhatsApp.'],
    ['trades', 'Small electrical, plumbing or repair jobs', 'active', ['trades'], ['electrical', 'plumbing', 'repairs', 'handyman', 'building'], 500, 3000, 6, 2, 2, [1500, 5000], [3000, 8000], 4, 3, 4, 'Tell landlords and estate agents you take small repair jobs.', { licence: 'Electrical and some building work needs a certified tradesperson. Check local requirements.' }],
    ['tailoring', 'Tailoring and alterations', 'active', ['tailoring'], ['tailoring', 'sewing', 'alterations', 'chitenge', 'fashion'], 1000, 5000, 6, 2, 3, [800, 3000], [1500, 5000], 3, 3, 4, 'Offer alterations at a market stall or salon one day a week.'],
    ['youtube', 'YouTube channel teaching a skill you have', 'semi', ['video', 'teaching', 'it'], ['youtube', 'channel', 'videos', 'content'], 0, 2000, 5, 2, 26, [0, 500], [300, 3000], 3, 2, 5, 'Publish one useful video a week for 12 weeks before judging it.'],
    ['templates', 'Digital templates and tools (Excel trackers, scripts)', 'semi', ['it', 'software', 'finance', 'design', 'accounting'], ['template', 'excel', 'tracker', 'spreadsheet', 'notion', 'digital'], 0, 500, 4, 1, 6, [300, 1500], [800, 4000], 3, 3, 5, 'Package one tool you already use and sell it through WhatsApp and a simple page.'],
    ['software_sales', 'Sell your own apps (licences or subscriptions)', 'semi', ['software'], ['app', 'software', 'saas', 'licence', 'subscription'], 500, 3000, 6, 2, 8, [500, 3000], [2000, 10000], 3, 3, 5, 'Pick one app small businesses already ask you for and sell it with a 14-day trial.'],
    ['online_course', 'Online course on a skill you know', 'semi', ['teaching', 'video', 'it'], ['course', 'online', 'udemy', 'class', 'lessons'], 0, 1500, 5, 2, 10, [300, 2000], [1000, 5000], 3, 2, 5, 'Pre-sell the course to 10 people before recording it.'],
    ['ebooks', 'E-books and study guides', 'semi', ['writing', 'teaching'], ['ebook', 'book', 'guide', 'study'], 0, 300, 3, 1, 6, [100, 800], [300, 2000], 2, 3, 5, 'Turn your best notes into one paid study guide.'],
    ['affiliate', 'Affiliate reviews (tech gear, software)', 'semi', ['writing', 'it', 'marketing', 'video'], ['affiliate', 'reviews', 'blog'], 0, 500, 4, 2, 12, [0, 500], [300, 2500], 3, 1, 4, 'Review 10 products you actually use, with affiliate links.'],
    ['managed_hosting', 'Managed hosting and backup service for small businesses', 'semi', ['it', 'networking', 'software'], ['hosting', 'backup', 'cloud', 'server'], 1000, 5000, 4, 2, 6, [1000, 4000], [3000, 10000], 3, 3, 4, 'Move one client\'s website and backups to a plan you manage for a monthly fee.'],
    ['tech_resale', 'Resell tech accessories (chargers, routers, cables)', 'capital', ['sales', 'it'], ['resell', 'accessories', 'chargers', 'routers', 'phones', 'trading'], 2000, 8000, 4, 2, 2, [600, 2500], [1200, 4000], 4, 2, 3, 'Buy a small mixed stock of fast sellers and sell through WhatsApp status.'],
    ['equipment_rental', 'Rent out equipment (projectors, generators, gazebos)', 'capital', [], ['rental', 'rent', 'hire', 'equipment', 'projector', 'gazebo'], 5000, 20000, 2, 2, 3, [800, 3000], [1500, 5000], 3, 3, 4, 'Buy one item that churches and events in your area rent often.'],
    ['momo_agent', 'Mobile money and airtime agent booth', 'capital', ['sales'], ['agent', 'mobile money', 'momo', 'airtime', 'booth'], 3000, 10000, 10, 2, 2, [800, 3000], [1500, 4000], 4, 2, 2, 'Talk to the network operators about agent requirements in your area.', { licence: 'Agents must register with the mobile network operator. Check their current requirements.' }],
    ['poultry', 'Broiler poultry batches', 'capital', ['farming'], ['poultry', 'chickens', 'broilers', 'farming'], 5000, 15000, 6, 3, 6, [1000, 4000], [2000, 6000], 4, 2, 3, 'Start with one batch of 100 birds and pre-sell half before they mature.'],
    ['gardening', 'Vegetable gardening for local markets', 'capital', ['farming'], ['garden', 'vegetables', 'farming', 'market'], 1000, 4000, 6, 2, 8, [500, 2000], [1000, 3500], 4, 2, 3, 'Grow one quick crop and agree a buyer before planting.'],
    ['treasury', 'Government treasury bills and bonds', 'capital', [], ['treasury', 'bills', 'bonds', 't-bills', 'investing'], 1000, 1000, 0, 1, 13, null, null, 3, 5, 3, 'Check the current Bank of Zambia auction rates and minimum amounts.', { returnNote: 'Return = amount invested × current yield. Rates change at every auction, so check them before investing.' }],
    ['fixed_deposit', 'Fixed deposit account', 'capital', [], ['fixed deposit', 'deposit', 'savings'], 1000, 1000, 0, 1, 4, null, null, 3, 5, 2, 'Compare fixed-deposit rates at three banks for your term.', { returnNote: 'Return = amount × the bank\'s current fixed-deposit rate. Compare banks first.' }],
    ['unit_trusts', 'Unit trusts / collective investment funds', 'capital', [], ['unit trust', 'fund', 'investing', 'shares'], 500, 500, 0, 2, 4, null, null, 3, 5, 3, 'Ask two fund managers for their fact sheets, fees and past returns.', { returnNote: 'Returns go up and down. Check the fund\'s fees and track record.' }],
    ['micro_lending', 'Micro-lending', 'capital', ['finance'], ['lending', 'loans', 'micro', 'money lending'], 10000, 50000, 5, 3, 2, [1000, 6000], [2000, 10000], 4, 2, 4, 'Write clear loan terms, ID checks and collateral rules before lending anything.', { licence: 'Lending money to the public is regulated. Confirm what licence you need with the Bank of Zambia before you start.' }]
  ];

  const catalog = RAW.map((r) => {
    const extra = r[16] || {};
    const kill = r[2] === 'active' ? KILL_ACTIVE : r[2] === 'semi' ? KILL_SEMI : KILL_CAPITAL;
    return {
      id: r[0], name: r[1], kind: r[2], skills: r[3], keywords: r[4], startupCostMin: r[5], startupCostMax: r[6], hoursMin: r[7],
      risk: r[8], riskLabel: ['', 'Low', 'Medium', 'High'][r[8]], weeksToFirst: r[9], monthly6: r[10], monthly12: r[11],
      demand: r[12], competition: r[13], margin: r[14], firstStep: r[15], killCriteria: kill,
      milestone: r[2] === 'capital' ? 'First return received as expected' : 'First 2 paying customers and a repeat order',
      licence: extra.licence || null, returnNote: extra.returnNote || null
    };
  });

  function skillMatch(stream, skills) {
    if (!stream.skills.length) return 0.5;
    const have = stream.skills.filter((s) => skills.indexOf(s) >= 0).length;
    return have / stream.skills.length;
  }

  function rankBy(list, key, field) {
    const sorted = list.slice().sort((a, b) => a[field] - b[field]);
    list.forEach((s) => { s[key] = sorted.findIndex((x) => x[field] === s[field]) + 1; });
  }

  function mapStreams(input) {
    const i = input || {};
    const capital = Math.max(0, U.num(i.capital));
    const hours = Math.max(0, U.num(i.hoursPerWeek));
    const skills = (i.skills || []).map((s) => String(s).toLowerCase());
    const count = i.count || 7;

    const eligible = catalog
      .filter((c) => c.startupCostMin <= capital && c.hoursMin <= hours)
      .map((c) => ({ ...c, match: skillMatch(c, skills) }))
      .filter((c) => c.match > 0 || !c.skills.length);
    // Prefer skill matches, then lower risk, then faster first income
    eligible.sort((a, b) => b.match - a.match || a.risk - b.risk || a.weeksToFirst - b.weeksToFirst);

    const picked = [];
    const take = (pred, n) => { eligible.filter((c) => pred(c) && picked.indexOf(c) < 0).slice(0, n).forEach((c) => picked.push(c)); };
    take((c) => c.kind === 'active', 2);
    take((c) => c.kind === 'semi', 2);
    take((c) => c.kind === 'capital', 1);
    take(() => true, count - picked.length);
    const streams = picked.slice(0, count);

    rankBy(streams, 'costRank', 'startupCostMin');
    rankBy(streams, 'riskRank', 'risk');
    rankBy(streams, 'timeRank', 'weeksToFirst');
    streams.forEach((s) => { s.combinedRank = U.round2((s.costRank + s.riskRank + s.timeRank) / 3); });
    streams.sort((a, b) => a.combinedRank - b.combinedRank || b.match - a.match || a.name.localeCompare(b.name));
    streams.forEach((s, k) => { s.position = k + 1; });

    const notes = [];
    if (streams.length < count) notes.push(`Only ${streams.length} streams fit your money, hours and skills. Add skills or free up time to see more.`);
    notes.push('Income figures are rough planning estimates in Kwacha. Adjust them to what people in your market really pay.');
    notes.push(`Ties in the combined rank are broken by how well the stream matches your skills.`);

    return { streams, rollout: rollout(streams, hours), notes };
  }

  function rollout(streams, hours) {
    const months = [];
    if (!streams.length) return months;
    const active = [streams[0]];
    if (streams[1] && streams[0].hoursMin + streams[1].hoursMin <= hours) active.push(streams[1]);
    let next = active.length;
    const usedHours = () => active.reduce((s, x) => s + x.hoursMin, 0);
    for (let m = 1; m <= 12; m++) {
      let added = null;
      if (m > 1 && (m - 1) % 3 === 0) {
        // add the best-ranked stream not yet running that still fits the free hours
        const cand = streams.slice(next).find((c) => active.indexOf(c) < 0 && usedHours() + c.hoursMin <= hours);
        if (cand) { active.push(cand); added = cand; }
        while (streams[next] && active.indexOf(streams[next]) >= 0) next++;
      }
      const lead = added || active[active.length - 1];
      months.push({
        month: m,
        active: active.map((s) => s.name),
        added: added ? added.name : null,
        focus: m === 1 ? `Start: ${active.map((s) => s.firstStep).join(' ')}` : added ? `Add ${added.name} only if the earlier stream hit its milestone: ${active[active.length - 2] ? active[active.length - 2].milestone.toLowerCase() : 'first paying customers'}. ${added.firstStep}` : `Grow what is working. Check ${lead.name} against its kill rule.`,
        check: m % 3 === 0 ? 'Quarter review: keep, change or drop each stream using its kill rule.' : null
      });
    }
    return months;
  }

  return { catalog, SKILLS, mapStreams };
});
