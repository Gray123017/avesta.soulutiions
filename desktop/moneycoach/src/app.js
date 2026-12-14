// src/app.js — Avesta MoneyCoach UI
(function () {
  'use strict';
  const U = window.MCUtil, Debt = window.DebtEngine, Spend = window.SpendingEngine, Sav = window.SavingsEngine;
  const Inc = window.IncomeEngine, Hus = window.HustleEngine, Sal = window.SalaryEngine, Charts = window.Charts, MD = window.MiniMarkdown, P = window.AIPrompts;

  // ---------- Bridge (falls back to localStorage when opened in a plain browser) ----------
  const API = window.mc || {
    load: async () => { try { return JSON.parse(localStorage.getItem('mc-data')); } catch { return null; } },
    save: async (d) => { localStorage.setItem('mc-data', JSON.stringify(d)); return true; },
    setSecret: async (v) => { localStorage.setItem('mc-key', v || ''); return { ok: true, encrypted: false }; },
    hasSecret: async () => !!localStorage.getItem('mc-key'),
    ask: async () => ({ ok: false, error: 'AI is only available in the desktop app.' }),
    openText: async () => null,
    saveText: async ({ text }) => { const a = document.createElement('a'); a.href = 'data:text/plain;charset=utf-8,' + encodeURIComponent(text); a.download = 'export.csv'; a.click(); return 'download'; },
    copy: async (t) => navigator.clipboard.writeText(t),
    openUrl: async (u) => window.open(u, '_blank'),
    info: async () => ({ version: 'dev', platform: 'browser' })
  };

  // ---------- Icons ----------
  const I = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const ICONS = {
    home: I('<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>'),
    debt: I('<path d="M4 7h16v10H4z"/><path d="M4 11h16"/><path d="M8 15h3"/><path d="M18 3L6 21" opacity=".55"/>'),
    leak: I('<path d="M12 3s6 7 6 11a6 6 0 01-12 0c0-4 6-11 6-11z"/><path d="M9.5 14.5a2.5 2.5 0 002.5 2.5"/>'),
    piggy: I('<path d="M19 10c1 0 2 1 2 2s-1 2-2 2h-.5A7 7 0 0113 17v2h-3v-2a7 7 0 01-6-7 6 6 0 016-6h3a7 7 0 016 4z"/><circle cx="15" cy="9" r=".8" fill="currentColor"/><path d="M8 4l1 2"/>'),
    map: I('<path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2-6-2z"/><path d="M9 4v14M15 6v14"/>'),
    bulb: I('<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 00-4 10.5c.8.8 1 1.5 1 2.5h6c0-1 .2-1.7 1-2.5A6 6 0 0012 3z"/>'),
    chat: I('<path d="M21 12a8 8 0 01-11.6 7.1L4 21l1.9-5.4A8 8 0 1121 12z"/><path d="M8 11h8M8 14h5"/>'),
    gear: I('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.6 1.6 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.6 1.6 0 00-1.8-.3 1.6 1.6 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.6 1.6 0 00-1-1.5 1.6 1.6 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.6 1.6 0 00.3-1.8 1.6 1.6 0 00-1.5-1H3a2 2 0 110-4h.1a1.6 1.6 0 001.5-1 1.6 1.6 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.6 1.6 0 001.8.3H9a1.6 1.6 0 001-1.5V3a2 2 0 114 0v.1a1.6 1.6 0 001 1.5 1.6 1.6 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.6 1.6 0 00-.3 1.8V9a1.6 1.6 0 001.5 1H21a2 2 0 110 4h-.1a1.6 1.6 0 00-1.5 1z"/>'),
    plus: I('<path d="M12 5v14M5 12h14"/>'),
    x: I('<path d="M6 6l12 12M18 6L6 18"/>'),
    copy: I('<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 012-2h10"/>'),
    spark: I('<path d="M12 3l1.8 4.7L18.5 9.5 13.8 11.3 12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>'),
    download: I('<path d="M12 3v12M7 10l5 5 5-5"/><path d="M5 21h14"/>'),
    upload: I('<path d="M12 21V9M7 14l5-5 5 5"/><path d="M5 3h14"/>'),
    ext: I('<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v5a1 1 0 01-1 1H5a1 1 0 01-1-1V7a1 1 0 011-1h5"/>')
  };

  const SCREENS = [
    { id: 'dashboard', title: 'Dashboard', sub: 'Your money at a glance', icon: 'home' },
    { id: 'debt', title: 'Debt Destroyer', sub: 'Snowball, avalanche and hybrid payoff plans compared with real numbers', icon: 'debt', blurb: 'Compare three payoff plans: order, interest and debt-free date.' },
    { id: 'spending', title: 'Spending Leak Detector', sub: 'Find the money that slips away every month', icon: 'leak', blurb: 'Paste or import a statement and find subscriptions, fees and small repeat buys.' },
    { id: 'savings', title: 'Savings Autopilot', sub: 'Savings that don\'t depend on willpower', icon: 'piggy', blurb: 'How much to move, when, into which account, and how to raise it.' },
    { id: 'income', title: 'Income Stream Map', sub: 'More income streams, less riding on one job', icon: 'map', blurb: 'Seven streams that fit your money, hours and skills, plus a 12-month rollout.' },
    { id: 'hustle', title: 'Side Hustle Validator', sub: 'Test the idea before you put money into it', icon: 'bulb', blurb: 'Score five ideas on six criteria and get a 30-day plan to your first customer.' },
    { id: 'salary', title: 'Salary Negotiation Scripts', sub: 'The exact words to ask for what you\'re worth', icon: 'chat', blurb: 'Raise, counter-offer and "no budget" scripts with objections and backup asks.' },
    { id: 'settings', title: 'Settings', sub: 'Currency, Claude key and your data', icon: 'gear' }
  ];

  // ---------- State ----------
  function defaults() {
    return {
      version: 1,
      settings: { name: '', currency: 'ZMW', model: 'claude-sonnet-5-5', workspaceId: '' },
      debt: { debts: [], extra: 0, startMonth: U.nextMonth(), method: null, paid: {} },
      spending: { raw: '', income: 0, household: 1, months: '', items: null, overrides: {}, planDone: {} },
      savings: { income: 0, fixed: 0, variable: 0, currentSavings: 0, paydayDay: 25, irregular: false, leanMonthIncome: 0, highInterestDebt: false, savingsRatePct: '', emergencyMonths: '', emergencyWeight: 50, goals: [], checks: {} },
      income: { sources: '', capital: 0, hoursPerWeek: 10, skills: [], ai: null },
      hustle: { ideas: [{ name: '' }, { name: '' }], priority: 'balanced', hoursPerWeek: 10, budget: 0, skills: [], planDone: {}, ai: null },
      salary: { name: '', manager: '', role: '', industry: '', years: '', location: '', current: '', target: '', marketLow: '', marketHigh: '', points: '', tab: 'raise', view: 'meeting', asksDone: {}, ai: null },
      updated: {}
    };
  }
  let state = defaults();
  let current = 'dashboard';
  let hasKey = false;
  let busy = {};

  function merge(base, loaded) {
    if (!loaded || typeof loaded !== 'object') return base;
    Object.keys(base).forEach((k) => {
      if (loaded[k] === undefined) return;
      if (base[k] && typeof base[k] === 'object' && !Array.isArray(base[k]) && loaded[k] && typeof loaded[k] === 'object' && !Array.isArray(loaded[k])) base[k] = Object.assign(base[k], loaded[k]);
      else base[k] = loaded[k];
    });
    return base;
  }

  let saveTimer = null;
  function scheduleSave() {
    const el = document.getElementById('saveState');
    el.textContent = 'Saving…'; el.classList.add('saving');
    clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => {
      try { await API.save(state); el.textContent = 'Saved'; } catch (e) { el.textContent = 'Not saved: ' + e.message; }
      el.classList.remove('saving');
    }, 400);
  }
  function touch(mod) { state.updated[mod] = new Date().toISOString(); scheduleSave(); }

  // ---------- Helpers ----------
  const esc = (s) => String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const cur = () => state.settings.currency || 'ZMW';
  const money = (x) => U.fmtMoney(U.round2(x), cur());
  const n = (x) => U.num(x);
  const $ = (sel) => document.querySelector(sel);

  function getPath(obj, path) { return path.split('.').reduce((o, k) => (o === undefined || o === null ? undefined : o[k]), obj); }
  function setPath(obj, path, val) {
    const keys = path.split('.'); const last = keys.pop();
    const target = keys.reduce((o, k) => (o[k] === undefined ? (o[k] = {}) : o[k]), obj);
    target[last] = val;
  }

  function toast(msg) {
    const t = $('#toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 2600);
  }

  function confirmBox(title, text, okLabel) {
    return new Promise((resolve) => {
      const m = $('#modal');
      m.innerHTML = `<div class="box"><h3>${esc(title)}</h3><p class="muted" style="margin-top:8px">${esc(text)}</p><div class="row" style="justify-content:flex-end;margin-top:16px"><button class="btn btn-ghost" data-m="no">Cancel</button><button class="btn btn-primary" data-m="yes">${esc(okLabel || 'OK')}</button></div></div>`;
      m.classList.remove('hidden');
      m.onclick = (e) => { const b = e.target.closest('[data-m]'); if (!b && e.target !== m) return; m.classList.add('hidden'); resolve(b ? b.dataset.m === 'yes' : false); };
    });
  }

  function field(label, path, opts) {
    const o = opts || {};
    const v = getPath(state, path);
    const val = v === null || v === undefined ? '' : v;
    const type = o.type || 'number';
    const attrs = `data-bind="${path}" ${o.live !== undefined ? `data-live="${o.live}"` : ''} ${o.rerender ? 'data-rerender="1"' : ''} ${o.min !== undefined ? `min="${o.min}"` : ''} ${o.step ? `step="${o.step}"` : (type === 'number' ? 'step="any"' : '')} placeholder="${esc(o.ph || '')}"`;
    let input;
    if (type === 'select') input = `<select ${attrs}>${o.options.map(([k, l]) => `<option value="${esc(k)}" ${String(val) === String(k) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
    else if (type === 'textarea') input = `<textarea ${attrs} style="${o.style || ''}">${esc(val)}</textarea>`;
    else input = `<input type="${type}" value="${esc(val)}" ${attrs} />`;
    return `<label class="f"><span>${esc(label)}${o.hint ? ` <span class="tiny muted" style="font-weight:400">${esc(o.hint)}</span>` : ''}</span>${input}</label>`;
  }

  function checkbox(label, path, cls, rerender) {
    return `<label class="check ${cls || ''} ${getPath(state, path) ? 'done' : ''}"><input type="checkbox" data-bind="${path}" ${rerender ? 'data-rerender="1"' : ''} ${getPath(state, path) ? 'checked' : ''} /><span>${esc(label)}</span></label>`;
  }

  function emptyState(icon, title, text, actions) {
    return `<div class="card empty">${ICONS[icon]}<h3>${esc(title)}</h3><p>${esc(text)}</p>${actions ? `<div class="row" style="justify-content:center;margin-top:10px">${actions}</div>` : ''}</div>`;
  }

  function sinceLabel(iso) {
    if (!iso) return 'Not started';
    const d = (Date.now() - new Date(iso).getTime()) / 86400000;
    if (d < 1 / 24) return 'Updated just now';
    if (d < 1) return 'Updated today';
    if (d < 2) return 'Updated yesterday';
    return `Updated ${Math.floor(d)} days ago`;
  }

  function toCsv(rows) {
    return rows.map((r) => r.map((c) => { const s = String(c === null || c === undefined ? '' : c); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(',')).join('\n');
  }

  function aiPanel(mod) {
    const ai = state[mod].ai;
    const loading = busy[mod];
    return `<div class="card ai-panel">
      <div class="card-head"><h3>${ICONS.spark.replace('<svg', '<svg style="width:18px;height:18px;vertical-align:-3px;color:#B8722A"')} Tailor with Claude</h3>
        <div class="row">${ai ? `<button class="btn btn-ghost btn-sm" data-action="aiCopy" data-mod="${mod}">${ICONS.copy.replace('<svg', '<svg style="width:14px"')} Copy</button><button class="btn btn-ghost btn-sm" data-action="aiClear" data-mod="${mod}">Clear</button>` : ''}
        <button class="btn btn-copper btn-sm" data-action="aiRun" data-mod="${mod}" ${loading ? 'disabled' : ''}>${loading ? '<span class="spinner"></span> Working…' : (ai ? 'Run again' : 'Tailor it')}</button></div></div>
      ${ai ? `<div class="md">${MD.render(ai.text)}</div><p class="tiny muted">Generated ${new Date(ai.at).toLocaleString()} with ${esc(ai.model || '')}. Check any figure that depends on current rates or prices.</p>`
        : `<p class="muted small">${hasKey ? 'Sends the inputs on this page to Claude and returns advice tailored to your situation. Needs internet; your API account is billed for each run.' : 'Optional. Add a Claude API key in Settings to get advice written for your exact situation. Everything else on this page works offline.'}</p>`}
    </div>`;
  }

  // ---------- Navigation ----------
  function renderNav() {
    $('#nav').innerHTML = SCREENS.map((s) => `<button class="nav-item ${s.id === current ? 'active' : ''}" data-go="${s.id}">${ICONS[s.icon]}<span>${esc(s.title)}</span></button>`).join('');
    $('#sidePromo').innerHTML = `<b>More from Avesta</b><div style="margin-top:4px">MoneyTrack · Subscription Desk · NetWatch</div><button class="btn btn-copper btn-sm" data-url="https://avesta.solutions/downloads.php">Visit avesta.solutions</button>`;
  }

  function go(id) {
    current = id;
    const s = SCREENS.find((x) => x.id === id);
    $('#pageTitle').textContent = s.title;
    $('#pageSub').textContent = s.sub;
    renderNav();
    const v = $('#view');
    v.style.animation = 'none'; void v.offsetWidth; v.style.animation = '';
    v.innerHTML = VIEWS[id].layout();
    refresh();
    document.querySelector('.main').scrollTop = 0;
  }

  function refresh() {
    const r = document.getElementById('results');
    if (r && VIEWS[current].results) r.innerHTML = VIEWS[current].results();
  }
  function rerender() { const y = document.querySelector('.main').scrollTop; $('#view').innerHTML = VIEWS[current].layout(); refresh(); document.querySelector('.main').scrollTop = y; }

  // =====================================================================
  // DASHBOARD
  // =====================================================================
  const dashboard = {
    layout() {
      const hour = new Date().getHours();
      const greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
      const nm = state.settings.name ? ', ' + esc(state.settings.name) : '';
      const st = summary();
      const tiles = SCREENS.filter((s) => s.blurb).map((s) => `
        <div class="card tile" data-go="${s.id}">
          <div class="ico">${ICONS[s.icon]}</div>
          <h3 style="margin:0">${esc(s.title)}</h3>
          <p class="muted small" style="margin:0">${esc(s.blurb)}</p>
          <span class="status ${state.updated[s.id] ? '' : 'muted'}">${state.updated[s.id] ? `<span class="chip">${esc(sinceLabel(state.updated[s.id]))}</span>` : '<span class="chip grey">Not started</span>'}</span>
        </div>`).join('');
      return `
        <div class="stack">
          <h2>${greet}${nm}.</h2>
          <div class="grid g4">
            <div class="card stat accent"><div class="label">Total debt</div><div class="value">${st.debt.value}</div><div class="hint">${esc(st.debt.hint)}</div></div>
            <div class="card stat"><div class="label">Leaks found</div><div class="value">${st.leaks.value}</div><div class="hint">${esc(st.leaks.hint)}</div></div>
            <div class="card stat"><div class="label">Saving each month</div><div class="value">${st.savings.value}</div><div class="hint">${esc(st.savings.hint)}</div></div>
            <div class="card stat"><div class="label">Salary target</div><div class="value">${st.salary.value}</div><div class="hint">${esc(st.salary.hint)}</div></div>
          </div>
          <div class="grid g3">${tiles}</div>
          ${promoCard()}
        </div>`;
    }
  };

  function summary() {
    const out = {};
    const d = state.debt;
    if (d.debts.length) {
      const cmp = Debt.compare(d.debts, d.extra, { startMonth: d.startMonth });
      const m = d.method || cmp.recommended || 'avalanche';
      const r = cmp.results[m];
      out.debt = { value: money(cmp.totalBalance), hint: r.neverPaid ? 'Not paid off at current payments' : `Debt-free ${U.monthLabel(r.debtFreeDate)} (${m})` };
    } else out.debt = { value: '—', hint: 'Add your debts in Debt Destroyer' };
    if (state.spending.items && state.spending.items.length) {
      const a = analyzeSpending();
      out.leaks = { value: money(a.totalSavingMonthly), hint: `a month from ${a.leaks.length} leak${a.leaks.length === 1 ? '' : 's'} (${money(a.totalSavingYearly)} a year)` };
    } else out.leaks = { value: '—', hint: 'Run the Spending Leak Detector' };
    if (n(state.savings.income) > 0) {
      const p = savingsPlan();
      const ef = p.goals[0];
      out.savings = { value: money(p.monthlyContribution), hint: `${p.ratePct}% of pay · emergency fund ${ef.dateReached === 'Reached' ? 'already full' : ef.dateReached ? 'by ' + U.monthLabel(ef.dateReached) : 'not reached'}` };
    } else out.savings = { value: '—', hint: 'Set up Savings Autopilot' };
    if (n(state.salary.target) > 0) {
      const a = Sal.assess(salaryInput());
      out.salary = { value: money(state.salary.target), hint: a.increasePct !== null ? `${a.increasePct > 0 ? '+' : ''}${a.increasePct}% on current pay` : 'Add current pay' };
    } else out.salary = { value: '—', hint: 'Prepare your negotiation' };
    return out;
  }

  function promoCard() {
    return `<div class="card promo">
      <h3>More from Avesta</h3>
      <p style="margin:6px 0 0;max-width:640px">Software built in Ndola for how we actually work: offline-first, kwacha-ready, and made for Windows and Linux.</p>
      <div class="apps">
        <div class="app-pill"><b>Avesta MoneyTrack</b>Log daily income and spending in kwacha.</div>
        <div class="app-pill"><b>Subscription Desk</b>Finds every subscription in your inbox, with due dates.</div>
        <div class="app-pill"><b>NetWatch</b>Tracks your internet speed, ping and outages.</div>
        <div class="app-pill"><b>Avesta Solutions</b>IT support, networks, CCTV and custom software for businesses.</div>
      </div>
      <div class="row" style="margin-top:14px;position:relative;z-index:1"><button class="btn btn-copper" data-url="https://avesta.solutions/downloads.php">${ICONS.ext.replace('<svg', '<svg style="width:15px"')} See all Avesta software</button></div>
    </div>`;
  }

  // =====================================================================
  // DEBT DESTROYER
  // =====================================================================
  const METHOD_INFO = {
    snowball: { name: 'Snowball', color: '#D98E3B', desc: 'Smallest balance first for quick wins.' },
    avalanche: { name: 'Avalanche', color: '#1F5C4E', desc: 'Highest interest rate first to pay the least interest.' },
    hybrid: { name: 'Hybrid', color: '#6B8F86', desc: 'Clear quick wins (payable within ~3 months) first, then avalanche.' }
  };

  const debtView = {
    layout() {
      const d = state.debt;
      const rows = d.debts.map((x, i) => `
        <tr>
          <td><input type="text" value="${esc(x.name)}" data-bind="debt.debts.${i}.name" data-live="soft" placeholder="e.g. Salary loan" /></td>
          <td><input type="number" step="any" min="0" value="${esc(x.balance)}" data-bind="debt.debts.${i}.balance" /></td>
          <td><input type="number" step="any" min="0" value="${esc(x.ratePct)}" data-bind="debt.debts.${i}.ratePct" /></td>
          <td><select data-bind="debt.debts.${i}.rateType" data-rerender="1"><option value="reducing" ${x.rateType !== 'flat' ? 'selected' : ''}>Reducing</option><option value="flat" ${x.rateType === 'flat' ? 'selected' : ''}>Flat</option></select></td>
          <td>${x.rateType === 'flat' ? `<input type="number" min="1" step="1" value="${esc(x.termMonths || 12)}" data-bind="debt.debts.${i}.termMonths" />` : '<span class="muted small">—</span>'}</td>
          <td><input type="number" step="any" min="0" value="${esc(x.minPayment)}" data-bind="debt.debts.${i}.minPayment" /></td>
          <td><button class="btn-icon" title="Remove" data-action="removeDebt" data-i="${i}">${ICONS.x.replace('<svg', '<svg style="width:16px"')}</button></td>
        </tr>`).join('');
      return `
        <div class="stack">
          <div class="card">
            <div class="card-head"><h3>Your debts</h3><div class="row">${d.debts.length ? '' : '<button class="btn btn-ghost btn-sm" data-action="debtExample">Load an example</button>'}<button class="btn btn-primary btn-sm" data-action="addDebt">${ICONS.plus.replace('<svg', '<svg style="width:15px"')} Add debt</button></div></div>
            ${d.debts.length ? `<div class="table-wrap"><table class="edit-table"><thead><tr><th>Name</th><th>Balance</th><th>Rate % a year</th><th>Rate type</th><th>Term (months)</th><th>Minimum / month</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
            <p class="tiny muted" style="margin-top:8px">Many personal and salary-based loans charge a <b>flat</b> rate on the original amount. Pick "Flat rate" and enter the loan term so the app converts it to the real (effective) rate.</p>` : '<p class="muted">Add each loan, card, overdraft or money you owe. You need the balance, the interest rate and the minimum monthly payment.</p>'}
            <hr class="soft" />
            <div class="f-row3">
              ${field('Extra you can pay each month', 'debt.extra', { min: 0, hint: `(${cur()})` })}
              ${field('First payment month', 'debt.startMonth', { type: 'month' })}
              <div></div>
            </div>
          </div>
          <div id="results" class="stack"></div>
        </div>`;
    },
    results() {
      const d = state.debt;
      if (!d.debts.filter((x) => n(x.balance) > 0).length) return emptyState('debt', 'No debts yet', 'Add your debts above, or load an example to see how it works.');
      const cmp = Debt.compare(d.debts, d.extra, { startMonth: d.startMonth });
      const sel = d.method || cmp.recommended || 'avalanche';
      const warn = cmp.warnings.map((w) => `<div class="alert ${w.type === 'negative_amortization' ? 'danger' : 'info'}">${esc(w.text)}</div>`).join('');
      const cards = Debt.METHODS.map((m) => {
        const r = cmp.results[m];
        const mi = METHOD_INFO[m];
        return `<div class="method ${m === sel ? 'selected' : ''}" data-action="pickMethod" data-m="${m}">
          ${cmp.recommended === m ? '<span class="chip copper ribbon">Recommended</span>' : ''}
          <h3 style="color:${mi.color}">${mi.name}</h3>
          <p class="small muted">${mi.desc}</p>
          <div class="big">${r.neverPaid ? 'Never' : `${r.months} months`}</div>
          <div class="small muted" style="margin-bottom:8px">${r.neverPaid ? 'at these payments' : 'Debt-free ' + U.monthLabel(r.debtFreeDate)}</div>
          <div class="kv"><span>Total interest</span><b>${money(r.totalInterest)}</b></div>
          <div class="kv"><span>Total paid</span><b>${money(r.totalPaid)}</b></div>
          <div class="kv"><span>Payoff order</span><span class="small" style="text-align:right">${esc(r.order.join(' → ') || '—')}</span></div>
        </div>`;
      }).join('');
      const len = Math.max(...Debt.METHODS.map((m) => cmp.results[m].schedule.length));
      const startBal = cmp.totalBalance;
      const series = Debt.METHODS.map((m) => ({ name: METHOD_INFO[m].name, color: METHOD_INFO[m].color, values: [startBal].concat(cmp.results[m].schedule.map((s) => s.totalBalance)) }));
      const labels = [U.monthLabel(U.addMonths(d.startMonth, -1)).replace(/ \d{2}(\d{2})$/, " '$1")].concat(Array.from({ length: len }, (_, k) => U.monthLabel(U.addMonths(d.startMonth, k)).replace(/ \d{2}(\d{2})$/, " '$1")));
      const r = cmp.results[sel];
      const debts = r.schedule.length ? r.schedule[0].rows : [];
      const paid = (d.paid[sel] = d.paid[sel] || {});
      const head = `<tr><th>Month</th>${debts.map((x) => `<th class="num">${esc(x.name)}<br><span class="tiny">pay / left</span></th>`).join('')}<th class="num">Total left</th><th class="num">Interest so far</th><th>Paid?</th></tr>`;
      const body = r.schedule.map((s) => `<tr class="${paid[s.month] ? 'done' : ''}"><td>${U.monthLabel(s.date)}</td>${s.rows.map((x) => `<td class="num">${x.payment ? money(x.payment) : '<span class="muted">—</span>'}<br><span class="tiny muted">${money(x.balance)}</span></td>`).join('')}<td class="num"><b>${money(s.totalBalance)}</b></td><td class="num">${money(s.interestToDate)}</td><td><input type="checkbox" data-bind="debt.paid.${sel}.${s.month}" data-live="soft" ${paid[s.month] ? 'checked' : ''} /></td></tr>`).join('');
      const done = Object.values(paid).filter(Boolean).length;
      return `
        ${warn}
        ${cmp.reason ? `<div class="alert ok"><b>${cmp.recommended ? METHOD_INFO[cmp.recommended].name + ': ' : ''}</b>${esc(cmp.reason.replace(/(\d+\.\d{2})/g, (x) => money(Number(x))))}</div>` : ''}
        <div class="grid g3">${cards}</div>
        <div class="card"><div class="card-head"><h3>Total balance over time</h3><span class="small muted">Monthly budget: ${money(r.budget)} (minimums + extra)</span></div>${Charts.lineChart(series, labels, { label: 'Debt balance by method' })}</div>
        <div class="card">
          <div class="card-head"><h3>Monthly tracking: ${METHOD_INFO[sel].name}</h3>
            <div class="row"><span class="chip">${done} of ${r.schedule.length} months paid</span><button class="btn btn-ghost btn-sm" data-action="debtCsv">${ICONS.download.replace('<svg', '<svg style="width:14px"')} Export CSV</button></div></div>
          <p class="small muted">Tick each month once you've made the payments. Click a method card above to track a different plan.</p>
          <div class="table-wrap scroll-y"><table><thead>${head}</thead><tbody>${body}</tbody></table></div>
        </div>`;
    }
  };

  // =====================================================================
  // SPENDING LEAKS
  // =====================================================================
  const EXAMPLE_STATEMENT = `Date,Description,Amount
2026-11-01,Netflix.com,-199.00
2026-11-01,Shoprite Ndola,-1450.60
2026-11-02,Airtel airtime,-10
2026-11-02,Coffee Kiosk Kansenshi,-25
2026-11-03,Bolt Food order,-185
2026-11-03,MTN airtime,-15
2026-11-04,Coffee Kiosk Kansenshi,-25
2026-11-04,Airtel Money withdrawal charge,-12.5
2026-11-05,ZESCO units,-400
2026-11-06,Airtel airtime,-10
2026-11-07,Coffee Kiosk Kansenshi,-25
2026-11-08,Hungry Lion Kansenshi,-95
2026-11-08,Betway deposit,-200
2026-11-09,Airtel airtime,-10
2026-11-10,Bolt Food order,-160
2026-11-11,Coffee Kiosk Kansenshi,-25
2026-11-12,ATM withdrawal fee,-15
2026-11-12,Airtel airtime,-20
2026-11-14,Showmax,-149
2026-11-14,Coffee Kiosk Kansenshi,-25
2026-11-15,Netflix.com,-199.00
2026-11-15,Pick n Pay Ndola,-980.25
2026-11-16,MTN airtime,-10
2026-11-17,Bolt Food order,-210
2026-11-18,Coffee Kiosk Kansenshi,-25
2026-11-19,Puma fuel,-600
2026-11-20,Airtel airtime,-10
2026-11-21,Mr Price Ndola,-450
2026-11-22,Coffee Kiosk Kansenshi,-25
2026-11-23,MTN MoMo transfer charge,-9
2026-11-24,Airtel airtime,-10
2026-11-25,Salary,12000
2026-11-26,Coffee Kiosk Kansenshi,-25
2026-11-27,Bolt Food order,-175
2026-11-28,Airtel airtime,-10
2026-11-29,Hungry Lion Kansenshi,-110
2026-11-30,Airtel airtime,-15`;

  function analyzeSpending() {
    const s = state.spending;
    const items = (s.items || []).map((it, k) => ({ ...it, category: s.overrides[k] || undefined }));
    return Spend.analyze(items, { income: n(s.income), household: n(s.household) || 1, months: n(s.months) || undefined, currency: cur() });
  }

  const spendingView = {
    layout() {
      return `
        <div class="split">
          <div class="stack">
            <div class="card">
              <h3>Your month</h3>
              <div class="f-row">${field('Monthly income', 'spending.income', { min: 0, hint: `(${cur()})` })}${field('People in household', 'spending.household', { min: 1, step: 1 })}</div>
              ${field('Months covered', 'spending.months', { min: 1, step: 1, hint: '(blank = work it out from the dates)' })}
            </div>
            <div class="card">
              <div class="card-head"><h3>Expenses</h3><button class="btn btn-ghost btn-sm" data-action="spendExample">Load example</button></div>
              <p class="small muted">Paste a bank or mobile-money statement (CSV), or one expense per line like <code>Netflix 199</code> or <code>2026-11-02, Shoprite, K450</code>.</p>
              ${field('', 'spending.raw', { type: 'textarea', live: false, ph: 'Date,Description,Amount\n2026-11-01,Netflix.com,-199.00', style: 'min-height:220px' })}
              <div class="row"><button class="btn btn-ghost" data-action="spendImport">${ICONS.upload.replace('<svg', '<svg style="width:15px"')} Import CSV file</button><span class="spacer"></span><button class="btn btn-primary" data-action="spendAnalyze">Find leaks</button></div>
            </div>
          </div>
          <div id="results" class="stack"></div>
        </div>`;
    },
    results() {
      const s = state.spending;
      if (!s.items) return emptyState('leak', 'Nothing analysed yet', 'Paste or import your expenses, then press "Find leaks".', '<button class="btn btn-ghost" data-action="spendExample">Try the example</button>');
      if (!s.items.length) return emptyState('leak', 'No expenses found', 'The app could not read any amounts. Check that each line has a description and an amount.');
      const a = analyzeSpending();
      const maxCat = Math.max(...a.byCategory.map((c) => c.monthly), 1);
      const leaks = a.leaks.map((l, i) => `
        <div class="leak">
          <div class="rank">${i + 1}</div>
          <div><b>${esc(l.title)}</b> <span class="chip ${l.effort === 'low' ? '' : 'copper'}">${l.effort} effort</span>
            <p class="small" style="margin:4px 0 0">${esc(l.fix)}</p>
            <details><summary>${l.count} transaction${l.count === 1 ? '' : 's'}</summary><div class="small muted">${l.items.slice(0, 30).map((t) => `${esc(t.date || '')} ${esc(t.description)} ${money(t.amount)}`).join('<br>')}</div></details></div>
          <div class="money"><div>${money(l.monthlyCost)}<span class="tiny muted">/mo</span></div><div class="save">save ${money(l.saving)}</div><div class="tiny muted">${money(l.yearlyCost)} a year</div></div>
        </div>`).join('');
      const bars = a.byCategory.map((c) => `<div class="bar-row"><span>${esc(c.label)}</span><div class="bar-track"><div class="bar-fill ${c.essential ? '' : 'copper'}" style="width:${(c.monthly / maxCat * 100).toFixed(1)}%"></div></div><span class="num small">${money(c.monthly)}${c.pctIncome !== null ? ` · ${c.pctIncome}%` : ''}</span></div>`).join('');
      const plan = a.plan.map((w) => `<div class="week"><h4>Week ${w.week}: ${esc(w.title)}${w.target ? ` <span class="chip">target ${money(w.target)}/mo</span>` : ''}</h4>${w.actions.map((act, k) => checkbox(act, `spending.planDone.w${w.week}_${k}`)).join('')}</div>`).join('');
      const catOpts = Spend.CATEGORIES.map((c) => [c, Spend.CATEGORY_LABELS[c]]);
      const txRows = a.items.slice(0, 400).map((t) => `<tr><td>${esc(t.date || '')}</td><td>${esc(t.description)}</td><td class="num">${money(t.amount)}</td><td><select data-action-change="spendCat" data-i="${t.idx}">${catOpts.map(([k, l]) => `<option value="${k}" ${t.category === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></td></tr>`).join('');
      return `
        <div class="grid g3">
          <div class="card stat"><div class="label">Spending / month</div><div class="value">${money(a.monthlyTotal)}</div><div class="hint">${a.income ? `${U.round1(a.monthlyTotal / a.income * 100)}% of income` : 'Add income for percentages'} · ${a.months} month${a.months === 1 ? '' : 's'} of data</div></div>
          <div class="card stat accent"><div class="label">You could save</div><div class="value">${money(a.totalSavingMonthly)}</div><div class="hint">a month, from ${a.leaks.length} leak${a.leaks.length === 1 ? '' : 's'}</div></div>
          <div class="card stat"><div class="label">Per year</div><div class="value">${money(a.totalSavingYearly)}</div><div class="hint">if you keep it up</div></div>
        </div>
        ${a.notes.map((x) => `<div class="alert warn">${esc(x)}</div>`).join('')}
        <div class="card"><div class="card-head"><h3>Leaks, ranked by saving for the effort</h3></div>${leaks || '<p class="muted">No clear leaks found. Nice work.</p>'}</div>
        <div class="card"><h3>Where the money goes (monthly)</h3><div class="bars">${bars}</div><p class="tiny muted" style="margin-top:8px">Green = essentials, copper = everything else.</p></div>
        <div class="card"><h3>Your 30-day plan</h3><p class="small muted">Built to save money without making life miserable. Tick items as you go.</p>${plan}</div>
        <div class="card"><div class="card-head"><h3>Transactions</h3><button class="btn btn-ghost btn-sm" data-action="spendCsv">${ICONS.download.replace('<svg', '<svg style="width:14px"')} Export CSV</button></div><p class="small muted">Wrong category? Change it here and the leaks update.</p><div class="table-wrap scroll-y"><table class="edit-table"><thead><tr><th>Date</th><th>Description</th><th class="num">Amount</th><th>Category</th></tr></thead><tbody>${txRows}</tbody></table></div>${a.items.length > 400 ? `<p class="tiny muted">Showing 400 of ${a.items.length}. All are included in the analysis.</p>` : ''}</div>`;
    }
  };

  // =====================================================================
  // SAVINGS AUTOPILOT
  // =====================================================================
  function savingsPlan() {
    const s = state.savings;
    return Sav.plan({
      income: n(s.income), fixed: n(s.fixed), variable: n(s.variable), currentSavings: n(s.currentSavings), paydayDay: n(s.paydayDay) || 25,
      irregular: !!s.irregular, leanMonthIncome: n(s.leanMonthIncome), highInterestDebt: !!s.highInterestDebt,
      savingsRatePct: s.savingsRatePct === '' || s.savingsRatePct === null ? undefined : n(s.savingsRatePct),
      emergencyMonths: s.emergencyMonths === '' ? undefined : n(s.emergencyMonths), emergencyWeight: n(s.emergencyWeight),
      goals: s.goals.map((g) => ({ ...g, target: n(g.target), weight: n(g.weight), ratePct: n(g.ratePct) })), currency: cur(), startMonth: U.nextMonth()
    });
  }
  const GOAL_OPTS = Object.keys(Sav.GOAL_TYPES).filter((k) => k !== 'emergency').map((k) => [k, Sav.GOAL_TYPES[k]]);

  const savingsView = {
    layout() {
      const s = state.savings;
      const sug = n(s.income) > 0 ? savingsPlan().suggestedRatePct : 0;
      const goals = s.goals.map((g, i) => `
        <div class="card" style="padding:12px 14px;box-shadow:none;background:#FFFDF8">
          <div class="row" style="margin-bottom:6px"><b>${esc(g.name || 'Goal ' + (i + 1))}</b><span class="spacer"></span><button class="btn-icon" data-action="removeGoal" data-i="${i}">${ICONS.x.replace('<svg', '<svg style="width:15px"')}</button></div>
          <div class="f-row">${field('Name', `savings.goals.${i}.name`, { type: 'text', live: 'soft' })}${field('Type', `savings.goals.${i}.type`, { type: 'select', options: GOAL_OPTS })}</div>
          <div class="f-row3">${field('Target', `savings.goals.${i}.target`, { min: 0 })}${field('Weight', `savings.goals.${i}.weight`, { min: 0, hint: '(share)' })}${field('Target date', `savings.goals.${i}.targetDate`, { type: 'month' })}</div>
          ${field('Expected interest % a year', `savings.goals.${i}.ratePct`, { min: 0, hint: '(optional, check your bank)' })}
        </div>`).join('');
      return `
        <div class="split">
          <div class="stack">
            <div class="card">
              <h3>Money in and out</h3>
              ${field('Net monthly income (after tax)', 'savings.income', { min: 0, hint: `(${cur()})` })}
              <div class="f-row">${field('Fixed expenses', 'savings.fixed', { min: 0, hint: '(rent, school, loans)' })}${field('Variable spending', 'savings.variable', { min: 0, hint: '(food, transport)' })}</div>
              <div class="f-row">${field('Current savings', 'savings.currentSavings', { min: 0 })}${field('Payday (day of month)', 'savings.paydayDay', { min: 1, step: 1 })}</div>
              <label class="f"><span>Savings rate: <b>${s.savingsRatePct === '' ? `auto (${sug}%)` : esc(s.savingsRatePct) + '%'}</b> <span class="tiny muted" style="font-weight:400">(drag to change)</span></span><input type="range" min="0" max="60" step="1" value="${s.savingsRatePct === '' ? sug : esc(s.savingsRatePct)}" data-bind="savings.savingsRatePct" data-rerender="1" /></label>
              <div class="row" style="margin:-4px 0 10px"><button class="btn btn-ghost btn-sm" data-action="rateAuto">Use suggested rate</button></div>
              <div class="f-row">${field('Emergency fund months', 'savings.emergencyMonths', { min: 1, step: 1, hint: '(blank = 3, or 6 if irregular)' })}${field('Emergency fund weight', 'savings.emergencyWeight', { min: 0 })}</div>
              ${checkbox('My income is irregular (freelance, commission, business)', 'savings.irregular', '', true)}
              ${s.irregular ? field('Income in a lean month', 'savings.leanMonthIncome', { min: 0 }) : ''}
              ${checkbox('I have high-interest debt (loans, cards, overdraft)', 'savings.highInterestDebt')}
            </div>
            <div class="card">
              <div class="card-head"><h3>Goals</h3><button class="btn btn-primary btn-sm" data-action="addGoal">${ICONS.plus.replace('<svg', '<svg style="width:15px"')} Add goal</button></div>
              <p class="small muted">The emergency fund is always goal one. Weights decide how each month's savings are split; when a goal fills up, its share moves to the others.</p>
              <div class="stack">${goals || '<p class="muted small">No other goals yet. Add a trip, a plot of land, school fees or long-term investing.</p>'}</div>
            </div>
          </div>
          <div id="results" class="stack"></div>
        </div>`;
    },
    results() {
      const s = state.savings;
      if (!(n(s.income) > 0)) return emptyState('piggy', 'Start with your income', 'Enter your net monthly income and expenses on the left. The plan builds itself as you type.', '<button class="btn btn-ghost" data-action="savExample">Load an example</button>');
      const p = savingsPlan();
      const rows = p.goals.map((g) => `<tr><td><b>${esc(g.name)}</b><br><span class="tiny muted">${esc(g.label)} · target ${money(g.target)}${g.saved ? ` · ${money(g.saved)} already saved` : ''}</span></td><td class="small">${esc(g.account)}</td><td class="num">${money(g.firstMonthAmount)}<br><span class="tiny muted">${g.pctOfContribution}%</span></td><td>Day ${p.transferDay} monthly</td><td>${g.dateReached === 'Reached' ? '<span class="chip">Reached</span>' : g.dateReached ? `<b>${U.monthLabel(g.dateReached)}</b><br><span class="tiny muted">${g.monthsToReach} months</span>` : '<span class="chip red">Not reached</span>'}</td></tr>`).join('');
      const maxM = Math.max(1, ...p.goals.map((g) => g.monthsToReach || 0));
      const tl = p.goals.map((g) => `<div class="bar-row"><span>${esc(g.name)}</span><div class="bar-track"><div class="bar-fill ${g.type === 'emergency' ? '' : 'copper'}" style="width:${((g.monthsToReach || 0) / maxM * 100).toFixed(1)}%"></div></div><span class="small num">${g.monthsToReach === 0 ? 'done' : g.monthsToReach ? g.monthsToReach + ' mo' : '—'}</span></div>`).join('');
      const esc2 = p.escalation.slice(0, 8).map((e) => `<tr><td>${U.monthLabel(e.date)}</td><td class="num">${e.ratePct}%</td><td class="num">${money(e.contribution)}</td></tr>`).join('');
      return `
        <div class="grid g4">
          <div class="card stat"><div class="label">Surplus</div><div class="value">${money(p.surplus)}</div><div class="hint">income − expenses</div></div>
          <div class="card stat accent"><div class="label">Auto-save</div><div class="value">${money(p.monthlyContribution)}</div><div class="hint">${p.ratePct}% of pay${s.savingsRatePct === '' ? ' (suggested)' : ''}</div></div>
          <div class="card stat"><div class="label">Transfer day</div><div class="value">Day ${p.transferDay}</div><div class="hint">the day after payday</div></div>
          <div class="card stat"><div class="label">Emergency fund</div><div class="value">${money(p.emergencyTarget)}</div><div class="hint">${p.emergencyMonths} months of expenses</div></div>
        </div>
        ${p.warnings.map((w) => `<div class="alert ${w.type === 'negative_surplus' ? 'danger' : 'warn'}">${esc(w.text)}</div>`).join('')}
        ${p.irregularPlan ? `<div class="alert info">${esc(p.irregularPlan.text)}</div>` : ''}
        <div class="card"><h3>Your savings system</h3><div class="table-wrap"><table><thead><tr><th>Goal</th><th>Where to keep it</th><th class="num">Per month</th><th>When</th><th>Reached</th></tr></thead><tbody>${rows}</tbody></table></div></div>
        <div class="card"><h3>Time to each goal</h3><div class="bars">${tl}</div></div>
        <div class="grid g2">
          <div class="card"><h3>Set it up this week</h3>${p.checklist.map((c, k) => checkbox(c, `savings.checks.c${k}`)).join('')}</div>
          <div class="card"><h3>Hands-off rules</h3><ol class="small" style="padding-left:18px;margin:0">${p.rules.map((r) => `<li style="margin:5px 0">${esc(r)}</li>`).join('')}</ol></div>
        </div>
        <div class="card"><h3>Raise it over time</h3><p class="small muted">Increase the rate step by step, and save at least half of every pay rise.</p><div class="table-wrap"><table><thead><tr><th>From</th><th class="num">Rate</th><th class="num">Monthly</th></tr></thead><tbody>${esc2}</tbody></table></div></div>`;
    }
  };

  // =====================================================================
  // INCOME STREAM MAP
  // =====================================================================
  function skillChips(path) {
    const sel = getPath(state, path) || [];
    return `<div class="chips">${Object.keys(Inc.SKILLS).map((k) => `<button class="chip chip-toggle ${sel.indexOf(k) >= 0 ? 'on' : ''}" data-action="toggleSkill" data-path="${path}" data-k="${k}">${esc(Inc.SKILLS[k])}</button>`).join('')}</div>`;
  }
  function incomeResult() { const s = state.income; return Inc.mapStreams({ capital: n(s.capital), hoursPerWeek: n(s.hoursPerWeek), skills: s.skills }); }
  const rangeTxt = (r) => (r ? `${money(r[0])}–${money(r[1])}` : 'varies');

  const incomeView = {
    layout() {
      return `
        <div class="stack">
          <div class="card">
            <h3>Your situation</h3>
            <div class="grid g2" style="gap:24px">
              <div>
                ${field('Current income sources', 'income.sources', { type: 'textarea', live: false, ph: 'Salary 12000\nWeekend IT jobs 1500', style: 'min-height:80px;font-family:inherit' })}
                <div class="f-row">${field('Money you can invest', 'income.capital', { min: 0, hint: `(${cur()})` })}${field('Free hours per week', 'income.hoursPerWeek', { min: 0, step: 1 })}</div>
              </div>
              <div><label class="f"><span>Your skills</span></label>${skillChips('income.skills')}</div>
            </div>
          </div>
          <div id="results" class="stack"></div>
        </div>`;
    },
    results() {
      const s = state.income;
      if (!s.skills.length && !n(s.capital)) return emptyState('map', 'Pick your skills', 'Choose your skills and enter your money and hours. Seven income streams that fit will appear here.');
      const r = incomeResult();
      const rows = r.streams.map((x) => `<tr><td class="num"><b>${x.position}</b></td><td><b>${esc(x.name)}</b><br><span class="chip ${x.kind === 'active' ? '' : x.kind === 'semi' ? 'copper' : 'grey'}">${x.kind === 'semi' ? 'semi-passive' : x.kind === 'capital' ? 'capital-based' : 'active'}</span>${x.licence ? ' <span class="chip red">licence</span>' : ''}</td><td class="num">${money(x.startupCostMin)}${x.startupCostMax > x.startupCostMin ? '–' + money(x.startupCostMax) : ''}</td><td>${x.riskLabel}</td><td class="num">${x.weeksToFirst} wk</td><td class="num">${x.hoursMin} h</td><td class="num">${rangeTxt(x.monthly6)}</td><td class="num">${rangeTxt(x.monthly12)}</td><td class="num tiny muted">${x.costRank}/${x.riskRank}/${x.timeRank}</td></tr>`).join('');
      const details = r.streams.map((x) => `<div class="card" style="box-shadow:none"><h4>${x.position}. ${esc(x.name)}</h4>
        <p class="small" style="margin-top:6px"><b>First step:</b> ${esc(x.firstStep)}</p>
        <p class="small"><b>Milestone:</b> ${esc(x.milestone)}</p>
        <p class="small"><b>Drop it if:</b> ${esc(x.killCriteria)}</p>
        ${x.returnNote ? `<p class="small muted">${esc(x.returnNote)}</p>` : ''}
        ${x.licence ? `<div class="alert warn small">${esc(x.licence)}</div>` : ''}</div>`).join('');
      const tl = r.rollout.map((m) => `<div class="tl-month ${m.added ? 'add' : ''}"><b>Month ${m.month}</b>${m.added ? `<span class="chip copper" style="margin:3px 0">+ add</span><br>` : ''}<span class="muted">${esc(m.active.length)} stream${m.active.length === 1 ? '' : 's'}</span><div class="tiny" style="margin-top:4px">${esc(m.added || (m.month === 1 ? m.active.join(' + ') : (m.check ? 'Quarter review' : 'Grow what works')))}</div></div>`).join('');
      return `
        ${r.notes.map((x, k) => `<div class="alert ${k === 0 && r.streams.length < 7 ? 'warn' : 'info'} small">${esc(x)}</div>`).join('')}
        <div class="card"><h3>Seven streams, ranked</h3><p class="small muted">Ranked by startup cost, risk and time to first income (the three ranks are in the last column).</p>
          <div class="table-wrap"><table><thead><tr><th class="num">#</th><th>Stream</th><th class="num">Startup</th><th>Risk</th><th class="num">First income</th><th class="num">Hours/wk</th><th class="num">At 6 months</th><th class="num">At 12 months</th><th class="num">C/R/T</th></tr></thead><tbody>${rows}</tbody></table></div></div>
        <div class="card"><h3>12-month rollout</h3><p class="small muted">Start with one or two streams. Add the next only after the earlier one hits its milestone.</p><div class="timeline">${tl}</div>
          <details style="margin-top:10px"><summary>Month-by-month detail</summary><ol class="small" style="padding-left:18px">${r.rollout.map((m) => `<li style="margin:5px 0"><b>${esc(m.active.join(', '))}</b>: ${esc(m.focus)}${m.check ? ' ' + esc(m.check) : ''}</li>`).join('')}</ol></details></div>
        <div class="grid g2">${details}</div>
        ${aiPanel('income')}`;
    }
  };

  // =====================================================================
  // SIDE HUSTLE VALIDATOR
  // =====================================================================
  function hustleEval() {
    const s = state.hustle;
    const ideas = s.ideas.filter((x) => String(x.name || '').trim()).map((x) => ({ ...x, scores: x.scores || Hus.suggestScores(x.name) }));
    return Hus.evaluate(ideas, s.priority);
  }
  const hustleView = {
    layout() {
      const s = state.hustle;
      if (!s.skills.length && state.income.skills.length) s.skills = state.income.skills.slice();
      const ideas = s.ideas.map((x, i) => `<div class="row" style="margin-bottom:6px"><input type="text" value="${esc(x.name)}" data-bind="hustle.ideas.${i}.name" data-live="soft" placeholder="Idea ${i + 1}" style="flex:1" />${x.added ? '<span class="chip copper">added</span>' : ''}<button class="btn-icon" data-action="removeIdea" data-i="${i}">${ICONS.x.replace('<svg', '<svg style="width:15px"')}</button></div>`).join('');
      return `
        <div class="stack">
          <div class="card">
            <div class="grid g2" style="gap:24px">
              <div>
                <h3>Your ideas</h3>
                ${ideas}
                <div class="row"><button class="btn btn-ghost btn-sm" data-action="addIdea">${ICONS.plus.replace('<svg', '<svg style="width:14px"')} Add idea</button><span class="spacer"></span><button class="btn btn-primary btn-sm" data-action="fillIdeas">Fill to 5 and score</button></div>
              </div>
              <div>
                <div class="f-row3">${field('Hours per week', 'hustle.hoursPerWeek', { min: 0, step: 1 })}${field('Starting budget', 'hustle.budget', { min: 0, hint: `(${cur()})` })}${field('What matters most', 'hustle.priority', { type: 'select', options: Object.entries(Hus.PRIORITIES) })}</div>
                <label class="f"><span>Your skills <span class="tiny muted" style="font-weight:400">(used to suggest extra ideas)</span></span></label>${skillChips('hustle.skills')}
              </div>
            </div>
          </div>
          <div id="results" class="stack"></div>
        </div>`;
    },
    results() {
      const s = state.hustle;
      const ev = hustleEval();
      if (!ev.ranked.length) return emptyState('bulb', 'Add your ideas', 'Type the ideas you are considering. Press "Fill to 5 and score" and the app adds ideas that fit your skills.');
      const opts = (v) => [1, 2, 3, 4, 5].map((k) => `<option ${k === v ? 'selected' : ''}>${k}</option>`).join('');
      const rows = ev.ranked.map((x, r) => {
        const idx = s.ideas.findIndex((i) => i.name === x.name);
        return `<tr class="${r === 0 ? 'winner' : ''}"><td><b>${esc(x.name)}</b>${x.added ? ' <span class="chip copper">added</span>' : ''}</td>${Hus.CRITERIA.map((k) => `<td><select class="score-sel" data-action-change="setScore" data-i="${idx}" data-k="${k}">${opts(x.scores[k])}</select></td>`).join('')}<td class="num"><b>${x.total}</b><br><span class="tiny muted">${x.pct}%</span></td></tr>`;
      }).join('');
      const plan = Hus.plan30(ev.winner, { hoursPerWeek: n(s.hoursPerWeek), budget: n(s.budget) });
      const pl = plan.weeks.map((w) => `<div class="week"><h4>Week ${w.week}: ${esc(w.title)}${w.dailyTarget ? ` <span class="chip">${w.dailyTarget} contacts/day</span>` : ''}</h4>${w.actions.map((a, k) => checkbox(a, `hustle.planDone.w${w.week}_${k}`)).join('')}</div>`).join('');
      return `
        <div class="card winner"><div class="row"><span class="chip copper">Winner</span><h2 style="margin:0">${esc(ev.winner.name)}</h2><span class="spacer"></span><span class="big" style="font-family:Georgia;font-size:22px;color:#0F2E2A">${ev.winner.total}/${ev.max}</span></div>
          ${ev.runnerUpReason ? `<p class="small" style="margin-top:8px">${esc(ev.runnerUpReason)}</p>` : ''}</div>
        <div class="card"><h3>Scores (1–5)</h3><p class="small muted">Suggested from the app's catalogue where an idea matches one. Adjust any score you know better.${s.priority !== 'balanced' ? ` "${esc(Hus.PRIORITIES[s.priority])}" counts double.` : ''}</p>
          <div class="table-wrap"><table class="edit-table"><thead><tr><th>Idea</th><th>Ease</th><th>Speed</th><th>Demand</th><th title="5 = little competition">Compet.</th><th>Margin</th><th title="5 = low risk">Risk</th><th class="num">Total</th></tr></thead><tbody>${rows}</tbody></table></div>
          <p class="tiny muted" style="margin-top:6px">Competition: 5 means little competition. Risk: 5 means low risk.</p></div>
        <div class="card"><h3>30 days to your first customer</h3>${pl}<div class="alert info"><b>Go / no-go:</b> ${esc(plan.goNoGo)}</div></div>
        ${aiPanel('hustle')}`;
    }
  };

  // =====================================================================
  // SALARY SCRIPTS
  // =====================================================================
  function salaryInput() {
    const s = state.salary;
    return { ...s, current: n(s.current), target: n(s.target), marketLow: s.marketLow === '' ? undefined : n(s.marketLow), marketHigh: s.marketHigh === '' ? undefined : n(s.marketHigh), years: n(s.years), currency: cur(), points: String(s.points || '').split('\n').map((x) => x.trim()).filter(Boolean) };
  }
  const salaryView = {
    layout() {
      return `
        <div class="split">
          <div class="stack">
            <div class="card">
              <h3>You and the role</h3>
              <div class="f-row">${field('Your name', 'salary.name', { type: 'text', live: 'soft' })}${field('Manager or recruiter', 'salary.manager', { type: 'text', live: 'soft' })}</div>
              <div class="f-row">${field('Role', 'salary.role', { type: 'text', live: 'soft', ph: 'IT Administrator' })}${field('Industry', 'salary.industry', { type: 'text', live: 'soft', ph: 'Aviation' })}</div>
              <div class="f-row">${field('Years of experience', 'salary.years', { min: 0 })}${field('Location', 'salary.location', { type: 'text', live: 'soft', ph: 'Lusaka' })}</div>
              <div class="f-row">${field('Current pay or offer (monthly)', 'salary.current', { min: 0 })}${field('Your target (monthly)', 'salary.target', { min: 0 })}</div>
              <div class="f-row">${field('Market range: low', 'salary.marketLow', { min: 0 })}${field('Market range: high', 'salary.marketHigh', { min: 0 })}</div>
              <p class="tiny muted" style="margin-top:-6px">Find the range in job adverts, salary surveys, recruiters, or by asking people in the role.</p>
              ${field('Your results and bargaining points (one per line)', 'salary.points', { type: 'textarea', live: 'soft', ph: 'Cut network downtime by 40%\nCCNA and NSE4 certified\nRan four sites alone', style: 'min-height:110px;font-family:inherit' })}
              <button class="btn btn-primary" data-action="refresh">Update scripts</button>
            </div>
          </div>
          <div id="results" class="stack"></div>
        </div>`;
    },
    results() {
      const s = state.salary;
      if (!(n(s.target) > 0)) return emptyState('chat', 'Enter your numbers', 'Add your current pay or offer and your target. The scripts write themselves around your numbers and results.');
      const inp = salaryInput();
      const sc = Sal.scripts(inp);
      const a = sc.assessment;
      const walk = Sal.walkAway(inp);
      const tab = s.tab || 'raise';
      const view = s.view || 'meeting';
      const t = sc[tab];
      const posChip = { within: '<span class="chip">within market</span>', above: '<span class="chip red">above market</span>', below: '<span class="chip copper">below market</span>', unknown: '<span class="chip grey">no market data</span>' }[a.position];
      return `
        <div class="grid g4">
          <div class="card stat"><div class="label">Increase</div><div class="value">${a.increasePct === null ? '—' : (a.increasePct > 0 ? '+' : '') + a.increasePct + '%'}</div><div class="hint">on current pay</div></div>
          <div class="card stat accent"><div class="label">Ask for</div><div class="value">${money(sc.ask)}</div><div class="hint">${a.position === 'above' ? 'top of the market range' : a.position === 'below' ? 'bottom of the market range' : 'your target'}</div></div>
          <div class="card stat"><div class="label">Walk-away point</div><div class="value">${money(walk)}</div><div class="hint">don't accept less</div></div>
          <div class="card stat"><div class="label">Market</div><div class="value" style="font-size:19px">${inp.marketLow !== undefined && inp.marketHigh !== undefined ? money(inp.marketLow) + '–' + money(inp.marketHigh) : '—'}</div><div class="hint">${posChip}</div></div>
        </div>
        ${a.warnings.map((w) => `<div class="alert warn">${esc(w)}</div>`).join('')}
        <div class="card">
          <div class="tabs">${[['raise', 'Ask for a raise'], ['counter', 'Counter an offer'], ['noBudget', '"There\'s no budget"']].map(([k, l]) => `<button class="tab ${tab === k ? 'active' : ''}" data-action="salTab" data-k="${k}">${esc(l)}</button>`).join('')}</div>
          <div class="row" style="margin-bottom:10px"><button class="btn btn-sm ${view === 'meeting' ? 'btn-primary' : 'btn-ghost'}" data-action="salView" data-k="meeting">In a meeting</button><button class="btn btn-sm ${view === 'email' ? 'btn-primary' : 'btn-ghost'}" data-action="salView" data-k="email">By email</button><span class="spacer"></span><button class="btn btn-ghost btn-sm" data-action="copyScript">${ICONS.copy.replace('<svg', '<svg style="width:14px"')} Copy</button></div>
          <div class="script" id="scriptText">${esc(t[view])}</div>
          <h3 style="margin:18px 0 8px">Likely objections and your answers</h3>
          ${t.objections.map((o) => `<div class="obj"><div class="q">"${esc(o.q)}"</div><div class="a">${esc(o.a)}</div></div>`).join('')}
        </div>
        <div class="grid g2">
          <div class="card"><h3>Backup asks, ranked</h3><p class="small muted">If base pay won't move. Tick the ones you'll ask for.</p>${Sal.backupAsks().map((b) => `<label class="check ${s.asksDone['a' + b.rank] ? 'done' : ''}" style="margin:6px 0"><input type="checkbox" data-bind="salary.asksDone.a${b.rank}" ${s.asksDone['a' + b.rank] ? 'checked' : ''} /><span><b>${b.rank}. ${esc(b.ask)}</b><br><span class="small muted">${esc(b.why)}</span></span></label>`).join('')}</div>
          <div class="card"><h3>Get it in writing</h3><ul class="small" style="padding-left:18px">${Sal.IN_WRITING.map((x) => `<li style="margin:5px 0">${esc(x)}</li>`).join('')}</ul><hr class="soft" /><p class="small"><b>Walk-away point: ${money(walk)}.</b> ${inp.marketLow !== undefined ? 'That is the bottom of the market range (or your current pay, if higher).' : 'That is current pay + 5%. Add a market range for a better number.'}</p></div>
        </div>
        ${aiPanel('salary')}`;
    }
  };

  // =====================================================================
  // SETTINGS
  // =====================================================================
  const CURRENCIES = [['ZMW', 'Zambian Kwacha (K)'], ['USD', 'US Dollar ($)'], ['ZAR', 'South African Rand (R)'], ['BWP', 'Botswana Pula (P)'], ['MWK', 'Malawi Kwacha (MK)'], ['KES', 'Kenyan Shilling'], ['TZS', 'Tanzanian Shilling'], ['NGN', 'Naira (₦)'], ['GBP', 'Pound (£)'], ['EUR', 'Euro (€)'], ['AED', 'UAE Dirham'], ['CAD', 'Canadian Dollar'], ['AUD', 'Australian Dollar']];
  const settingsView = {
    layout() {
      return `
        <div class="grid g2" style="align-items:start">
          <div class="stack">
            <div class="card"><h3>You</h3>
              ${field('Your name', 'settings.name', { type: 'text', live: 'soft' })}
              ${field('Currency', 'settings.currency', { type: 'select', options: CURRENCIES, rerender: true })}
              ${cur() !== 'ZMW' ? '<div class="alert info small">Income-stream estimates are built from Zambian (Kwacha) prices. Treat them as rough and adjust to your market.</div>' : ''}
            </div>
            <div class="card"><h3>Your data</h3>
              <p class="small muted">Everything stays on this computer. Nothing is sent anywhere unless you press "Tailor it".</p>
              <div class="row"><button class="btn btn-ghost" data-action="backup">${ICONS.download.replace('<svg', '<svg style="width:15px"')} Export backup</button><button class="btn btn-ghost" data-action="restore">${ICONS.upload.replace('<svg', '<svg style="width:15px"')} Import backup</button><span class="spacer"></span><button class="btn btn-danger" data-action="resetAll">Reset all data</button></div>
              <p class="tiny muted" id="dataPath" style="margin-top:10px"></p>
            </div>
          </div>
          <div class="stack">
            <div class="card"><h3>Claude (optional)</h3>
              <p class="small muted">With a Claude API key, the Income Map, Side Hustle and Salary pages can write advice for your exact situation. Get a key from the Claude Console. Your API account is billed for each run.</p>
              <div class="row"><span class="chip ${hasKey ? '' : 'grey'}">${hasKey ? 'Key saved' : 'No key saved'}</span></div>
              <label class="f" style="margin-top:10px"><span>API key</span><input type="password" id="apiKey" placeholder="${hasKey ? '•••••••• (saved, enter a new one to replace)' : 'Paste your key'}" autocomplete="off" /></label>
              <div class="row"><button class="btn btn-primary" data-action="saveKey">Save key</button>${hasKey ? '<button class="btn btn-ghost" data-action="testKey">Test connection</button><button class="btn btn-danger" data-action="removeKey">Remove key</button>' : ''}</div>
              <hr class="soft" />
              ${field('Model', 'settings.model', { type: 'text', live: 'soft', hint: '(default claude-sonnet-5-5)' })}
              ${field('Workspace ID', 'settings.workspaceId', { type: 'text', live: 'soft', hint: '(only if your key is not tied to one workspace)' })}
              <p class="tiny muted">The key is stored encrypted with your operating system's keyring when available.</p>
            </div>
            <div class="card"><h3>About</h3><p class="small">Avesta MoneyCoach <span id="ver"></span>. Built by Avesta.</p><p class="small muted">MoneyCoach gives analysis and plans based on the numbers you enter. It is not licensed financial advice. Check current interest rates, fees and rules before you act.</p><button class="btn btn-copper btn-sm" data-url="https://avesta.solutions/downloads.php">Visit avesta.solutions</button></div>
          </div>
        </div>`;
    }
  };

  const VIEWS = { dashboard, debt: debtView, spending: spendingView, savings: savingsView, income: incomeView, hustle: hustleView, salary: salaryView, settings: settingsView };

  // ---------- Actions ----------
  const ACTIONS = {
    refresh() { refresh(); },
    addDebt() { state.debt.debts.push({ id: U.uid('d'), name: '', balance: '', ratePct: '', rateType: 'reducing', termMonths: 12, minPayment: '' }); touch('debt'); rerender(); },
    removeDebt(el) { state.debt.debts.splice(Number(el.dataset.i), 1); state.debt.paid = {}; touch('debt'); rerender(); },
    debtExample() {
      state.debt.debts = [
        { id: U.uid('d'), name: 'Salary loan', balance: 18000, ratePct: 28, rateType: 'reducing', termMonths: 24, minPayment: 950 },
        { id: U.uid('d'), name: 'Credit card', balance: 4200, ratePct: 36, rateType: 'reducing', termMonths: 12, minPayment: 250 },
        { id: U.uid('d'), name: 'Phone on credit', balance: 2600, ratePct: 20, rateType: 'flat', termMonths: 12, minPayment: 260 },
        { id: U.uid('d'), name: 'Family loan', balance: 1500, ratePct: 0, rateType: 'reducing', termMonths: 12, minPayment: 150 }
      ];
      state.debt.extra = 800; touch('debt'); rerender();
    },
    pickMethod(el) { state.debt.method = el.dataset.m; touch('debt'); refresh(); },
    async debtCsv() {
      const d = state.debt; const cmp = Debt.compare(d.debts, d.extra, { startMonth: d.startMonth });
      const sel = d.method || cmp.recommended || 'avalanche'; const r = cmp.results[sel];
      const names = r.schedule.length ? r.schedule[0].rows.map((x) => x.name) : [];
      const rows = [['Month'].concat(names.flatMap((nm) => [nm + ' payment', nm + ' balance'])).concat(['Total remaining', 'Interest to date', 'Paid'])];
      r.schedule.forEach((s) => rows.push([s.date].concat(s.rows.flatMap((x) => [x.payment, x.balance])).concat([s.totalBalance, s.interestToDate, (d.paid[sel] || {})[s.month] ? 'yes' : ''])));
      const p = await API.saveText({ defaultName: `debt-plan-${sel}.csv`, text: toCsv(rows) }); if (p) toast('Exported');
    },
    spendExample() { state.spending.raw = EXAMPLE_STATEMENT; const ta0 = document.querySelector('[data-bind="spending.raw"]'); if (ta0) ta0.value = EXAMPLE_STATEMENT; if (!n(state.spending.income)) state.spending.income = 12000; state.spending.household = state.spending.household || 2; ACTIONS.spendAnalyze(); },
    spendAnalyze() {
      const ta = document.querySelector('[data-bind="spending.raw"]'); if (ta) state.spending.raw = ta.value;
      state.spending.items = Spend.parseExpenses(state.spending.raw); state.spending.overrides = {}; state.spending.planDone = {};
      touch('spending'); rerender(); toast(`${state.spending.items.length} expenses read`);
    },
    async spendImport() {
      const f = await API.openText({ title: 'Import a statement (CSV or text)' });
      if (!f) return; if (f.error) { toast(f.error); return; }
      state.spending.raw = f.text; const ta1 = document.querySelector('[data-bind="spending.raw"]'); if (ta1) ta1.value = f.text; ACTIONS.spendAnalyze();
    },
    async spendCsv() {
      const a = analyzeSpending();
      const rows = [['Date', 'Description', 'Amount', 'Category']].concat(a.items.map((t) => [t.date || '', t.description, t.amount, Spend.CATEGORY_LABELS[t.category] || t.category]));
      const p = await API.saveText({ defaultName: 'spending-categorised.csv', text: toCsv(rows) }); if (p) toast('Exported');
    },
    savExample() {
      Object.assign(state.savings, { income: 12000, fixed: 6000, variable: 3000, currentSavings: 4000, paydayDay: 25, savingsRatePct: '', goals: [{ id: U.uid('g'), name: 'Plot in Ndola', type: 'home', target: 40000, weight: 30, targetDate: '', ratePct: '' }, { id: U.uid('g'), name: 'Christmas trip', type: 'trip', target: 6000, weight: 20, targetDate: '', ratePct: '' }] });
      touch('savings'); rerender();
    },
    rateAuto() { state.savings.savingsRatePct = ''; touch('savings'); rerender(); },
    addGoal() { state.savings.goals.push({ id: U.uid('g'), name: '', type: 'trip', target: '', weight: 50, targetDate: '', ratePct: '' }); touch('savings'); rerender(); },
    removeGoal(el) { state.savings.goals.splice(Number(el.dataset.i), 1); touch('savings'); rerender(); },
    toggleSkill(el) {
      const arr = getPath(state, el.dataset.path); const k = el.dataset.k; const i = arr.indexOf(k);
      if (i >= 0) arr.splice(i, 1); else arr.push(k);
      el.classList.toggle('on'); touch(el.dataset.path.split('.')[0]); refresh();
    },
    addIdea() { state.hustle.ideas.push({ name: '' }); touch('hustle'); rerender(); },
    removeIdea(el) { state.hustle.ideas.splice(Number(el.dataset.i), 1); touch('hustle'); rerender(); },
    fillIdeas() {
      const s = state.hustle;
      s.ideas = Hus.fillIdeas(s.ideas.filter((x) => String(x.name || '').trim()), { skills: s.skills, budget: n(s.budget), hoursPerWeek: n(s.hoursPerWeek) });
      touch('hustle'); rerender();
    },
    salTab(el) { state.salary.tab = el.dataset.k; touch('salary'); refresh(); },
    salView(el) { state.salary.view = el.dataset.k; touch('salary'); refresh(); },
    async copyScript() { const t = document.getElementById('scriptText'); if (t) { await API.copy(t.textContent); toast('Copied'); } },
    async aiCopy(el) { const ai = state[el.dataset.mod].ai; if (ai) { await API.copy(ai.text); toast('Copied'); } },
    aiClear(el) { state[el.dataset.mod].ai = null; touch(el.dataset.mod); refresh(); },
    async aiRun(el) {
      const mod = el.dataset.mod;
      if (!hasKey) { toast('Add a Claude API key in Settings first'); go('settings'); return; }
      let prompt;
      if (mod === 'income') prompt = P.income(state.income, incomeResult(), cur());
      else if (mod === 'hustle') prompt = P.hustle(state.hustle, hustleEval(), cur());
      else prompt = P.salary(state.salary, Sal.scripts(salaryInput()), cur());
      busy[mod] = true; refresh();
      const r = await API.ask({ system: P.system(cur(), state.settings.name), prompt, model: state.settings.model || 'claude-sonnet-5-5', workspaceId: state.settings.workspaceId || '', maxTokens: 4000 });
      busy[mod] = false;
      if (r.ok) { state[mod].ai = { text: r.text, at: new Date().toISOString(), model: r.model }; touch(mod); }
      else toast(r.error || 'Claude did not respond');
      if (current === mod) refresh();
    },
    async saveKey() {
      const v = document.getElementById('apiKey').value.trim();
      if (!v) { toast('Paste a key first'); return; }
      const r = await API.setSecret(v); hasKey = true; rerender();
      toast(r.encrypted ? 'Key saved (encrypted)' : 'Key saved. Your system has no keyring, so it is only obscured, not encrypted.');
    },
    async removeKey() { await API.setSecret(''); hasKey = false; rerender(); toast('Key removed'); },
    async testKey(el) {
      el.disabled = true; el.innerHTML = '<span class="spinner"></span> Testing…';
      const r = await API.ask({ system: 'Reply with the single word OK.', prompt: 'Connection test', model: state.settings.model || 'claude-sonnet-5-5', workspaceId: state.settings.workspaceId || '', maxTokens: 20 });
      el.disabled = false; el.textContent = 'Test connection';
      toast(r.ok ? 'Connected to Claude' : 'Failed: ' + r.error);
    },
    async backup() { const p = await API.saveText({ defaultName: `moneycoach-backup-${new Date().toISOString().slice(0, 10)}.json`, text: JSON.stringify(state, null, 2), filters: [{ name: 'Backup', extensions: ['json'] }] }); if (p) toast('Backup saved'); },
    async restore() {
      const f = await API.openText({ title: 'Import a MoneyCoach backup', filters: [{ name: 'Backup', extensions: ['json'] }] });
      if (!f || f.error) { if (f && f.error) toast(f.error); return; }
      try { const data = JSON.parse(f.text); if (!data || !data.settings) throw new Error('not a MoneyCoach backup'); if (!(await confirmBox('Replace your data?', 'Importing replaces everything in the app with the backup.', 'Import'))) return; state = merge(defaults(), data); scheduleSave(); go('dashboard'); toast('Backup imported'); } catch (e) { toast('Could not import: ' + e.message); }
    },
    async resetAll() {
      if (!(await confirmBox('Reset all data?', 'This deletes every debt, statement, goal and script in the app. Export a backup first if you might need it.', 'Delete everything'))) return;
      const keepSettings = state.settings; state = defaults(); state.settings = keepSettings; scheduleSave(); go('dashboard'); toast('All data cleared');
    }
  };

  const CHANGE_ACTIONS = {
    spendCat(el) { state.spending.overrides[el.dataset.i] = el.value; touch('spending'); refresh(); },
    setScore(el) { const idea = state.hustle.ideas[Number(el.dataset.i)]; if (!idea) return; idea.scores = Object.assign({}, idea.scores || Hus.suggestScores(idea.name)); idea.scores[el.dataset.k] = Number(el.value); idea.manual = true; touch('hustle'); refresh(); }
  };

  // ---------- Events ----------
  function coerce(el) {
    if (el.type === 'checkbox') return el.checked;
    if (el.type === 'number' || el.type === 'range') return el.value === '' ? '' : Number(el.value);
    return el.value;
  }

  function onInput(e) {
    const el = e.target;
    if (!el.dataset || !el.dataset.bind) return;
    const path = el.dataset.bind;
    setPath(state, path, coerce(el));
    // A renamed hustle idea gets fresh suggested scores unless the user set them by hand
    const m = path.match(/^hustle\.ideas\.(\d+)\.name$/);
    if (m) { const idea = state.hustle.ideas[Number(m[1])]; if (idea && !idea.manual) { idea.scores = null; idea.added = false; } }
    touch(path.split('.')[0]);
    if (el.type === 'checkbox') { const lab = el.closest('.check'); if (lab) lab.classList.toggle('done', el.checked); }
    const live = el.dataset.live;
    if (el.dataset.rerender && e.type === 'change') { rerender(); return; }
    if (live === 'false') return;
    if (live === 'soft' && e.type === 'input') return; // text fields refresh on change, not every keystroke
    if (path.startsWith('debt.paid')) { refresh(); return; }
    refresh();
  }

  document.addEventListener('input', onInput);
  document.addEventListener('change', (e) => {
    const el = e.target;
    if (el.dataset && el.dataset.actionChange) { CHANGE_ACTIONS[el.dataset.actionChange](el); return; }
    if (el.dataset && el.dataset.bind) {
      if (el.dataset.rerender || el.dataset.live === 'soft' || el.dataset.live === 'false' || el.tagName === 'SELECT') onInput(e);
      else if (el.type === 'checkbox' && el.dataset.bind.startsWith('debt.paid')) { /* handled on input */ }
    }
  });
  document.addEventListener('click', (e) => {
    const g = e.target.closest('[data-go]'); if (g) { go(g.dataset.go); return; }
    const u = e.target.closest('[data-url]'); if (u) { API.openUrl(u.dataset.url); return; }
    const a = e.target.closest('[data-action]');
    if (a && ACTIONS[a.dataset.action]) { e.preventDefault(); ACTIONS[a.dataset.action](a); }
  });

  // ---------- Boot ----------
  (async function boot() {
    try { state = merge(defaults(), await API.load()); } catch { state = defaults(); }
    try { hasKey = await API.hasSecret(); } catch { hasKey = false; }
    go('dashboard');
    try { const info = await API.info(); window.__mcInfo = info; } catch { /* ignore */ }
    const obs = new MutationObserver(() => {
      const v = document.getElementById('ver'); if (v && window.__mcInfo && !v.textContent) v.textContent = 'v' + window.__mcInfo.version;
      const dp = document.getElementById('dataPath'); if (dp && window.__mcInfo && window.__mcInfo.dataFile && !dp.textContent) dp.textContent = 'Saved at: ' + window.__mcInfo.dataFile;
    });
    obs.observe(document.getElementById('view'), { childList: true, subtree: false });
  })();
})();
