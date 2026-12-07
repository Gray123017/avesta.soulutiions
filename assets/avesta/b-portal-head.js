/* Built by scripts/build-bundles.mjs from the files named below.
   Do not edit: edit the parts, then rerun the builder. */
/* device-layout.js */
;// Keep wide data tables readable on a phone, and reachable by keyboard.
//
// Two jobs, and they are for different widths.
//
// On a phone a data table is STACKED: one block per row, each cell carrying
// its column name, so every cell and every word is on screen with nothing to
// swipe for. stack-table.css does the layout; this script supplies what the
// layout needs — a .av-stack marker, a data-label per cell, and explicit ARIA
// roles, because changing `display` on table parts drops a table's implicit
// semantics in every current engine.
//
// On anything wider the table stays a grid, and a grid that is wider than its
// box needs a scroll container that can be FOCUSED: a box that scrolls but
// cannot take focus has no keyboard route to the columns past its edge. This
// used to wrap bare tables correctly and then skip anything already inside a
// .table-container, leaving the admin portal's own wrappers scrollable and
// unfocusable — the employers register, the accounts list and the company book
// among them. So the skip became an adopt.
//
// A table with no header row is never stacked. A stacked row whose cells are
// unlabelled is harder to read than a grid you scroll, not easier.
(() => {
  const LABEL = 'Data table — scroll horizontally for more columns';

  /** The heading this table sits under, if it has one. */
  function nameFor(box) {
    const card = box.closest('.card, section, article') || box.parentElement;
    const head = card && card.querySelector('h1, h2, h3, h4, .card-title, .page-title');
    const text = head && (head.textContent || '').replace(/\s+/g, ' ').trim();
    return text ? text.slice(0, 60) + ' — table' : '';
  }

  /* Make a scroll container reachable, without trampling what is there.
   *
   * tabindex is the part that matters: a box that scrolls and cannot be
   * focused has no keyboard route to the columns past its edge.
   *
   * role="region" is only added when the box can be given a name of its
   * own. Several regions sharing one label is its own failure — a screen
   * reader lists four identical "Data table" landmarks and the person has
   * no way to tell which is which — so an unnameable box gets the tabindex
   * and no landmark, which is the honest description of what it is. */
  function adopt(box) {
    if (!box.hasAttribute('tabindex')) box.tabIndex = 0;
    if (box.getAttribute('role') || box.getAttribute('aria-label')
        || box.getAttribute('aria-labelledby')) return;
    const name = nameFor(box);
    if (!name) return;
    box.setAttribute('role', 'region');
    box.setAttribute('aria-label', name);
  }

  /* Rows and cells are read with explicit child selectors rather than the
   * .rows / .cells collections. Two reasons: a nested table inside a cell
   * cannot have its rows swept into the outer table's labelling, and the
   * collections are not implemented everywhere the tests run. */
  const kids = (el, sel) => (el ? [...el.querySelectorAll(':scope > ' + sel)] : []);
  const cellsOf = (row) => kids(row, 'th, td');
  const span = (cell) => {
    const n = parseInt(cell.getAttribute('colspan') || '1', 10);
    return Number.isFinite(n) && n > 0 ? n : 1;
  };

  /** The column names, taken from the last header row of the <thead>. */
  function headings(table) {
    const rows = kids(table, 'thead').flatMap((head) => kids(head, 'tr'));
    if (!rows.length) return [];
    const out = [];
    for (const cell of cellsOf(rows[rows.length - 1])) {
      const text = (cell.textContent || '').replace(/\s+/g, ' ').trim();
      // A header spanning several columns names all of them; repeat it so the
      // index of a body cell still lines up with a name.
      for (let i = 0; i < span(cell); i += 1) out.push(text);
    }
    return out;
  }

  /* Table semantics survive a display change only if they are spelled out.
   * Setting display:block on a <tr> makes it a generic block to the
   * accessibility tree, so the roles are written explicitly — at every width,
   * since they describe what the element already is. */
  function keepSemantics(table) {
    if (table.getAttribute('role') !== 'table') table.setAttribute('role', 'table');
    const groups = kids(table, 'thead, tbody, tfoot');
    for (const group of groups) {
      if (!group.getAttribute('role')) group.setAttribute('role', 'rowgroup');
    }
    // Rows sit in a row group, or directly under the table when the markup
    // leaves the tbody out and the parser does not add one.
    const rows = groups.flatMap((g) => kids(g, 'tr')).concat(kids(table, 'tr'));
    for (const row of rows) {
      if (!row.getAttribute('role')) row.setAttribute('role', 'row');
      for (const cell of cellsOf(row)) {
        if (cell.getAttribute('role')) continue;
        cell.setAttribute('role', cell.tagName === 'TH'
          ? (cell.getAttribute('scope') === 'row' ? 'rowheader' : 'columnheader')
          : 'cell');
      }
    }
  }

  /** Label each body cell with its column, so a stacked row still reads. */
  function label(table) {
    const names = headings(table);
    if (!names.length) return false;

    const bodies = kids(table, 'tbody, tfoot');
    const rows = bodies.flatMap((b) => kids(b, 'tr')).concat(kids(table, 'tr'));
    for (const row of rows) {
      let col = 0;
      for (const cell of cellsOf(row)) {
        const width = span(cell);
        // A cell spanning the row belongs to no single column; stack-table.css
        // runs those full width with no label rather than naming them wrongly.
        if (width === 1 && names[col] && !cell.hasAttribute('data-label')) {
          cell.setAttribute('data-label', names[col]);
        }
        col += width;
      }
    }
    return true;
  }

  function stack(table, host) {
    if (!label(table)) return false;
    table.classList.add('av-stack');
    if (host) host.classList.add('av-stack-host');
    return true;
  }

  /* A container built for sideways scrolling describes itself that way. Once
   * the table inside it stacks, that description is false at phone widths, and
   * a label promising a scroll that does not exist is worse than none — so the
   * original is parked and restored rather than overwritten. */
  const narrow = window.matchMedia('(max-width: 640px)');

  function syncLabels() {
    for (const host of document.querySelectorAll('.av-stack-host')) {
      const said = host.getAttribute('aria-label');
      if (narrow.matches) {
        if (said && /scroll/i.test(said)) {
          host.setAttribute('data-scroll-label', said);
          host.setAttribute('aria-label', said.replace(/,?\s*scrollable\b/i, '').trim()
            || 'Data table');
        }
        // Nothing scrolls, so nothing needs to be focused to scroll it.
        if (host.tabIndex === 0 && !host.hasAttribute('data-keep-tabindex')) {
          host.removeAttribute('tabindex');
        }
      } else {
        const parked = host.getAttribute('data-scroll-label');
        if (parked) {
          host.setAttribute('aria-label', parked);
          host.removeAttribute('data-scroll-label');
        }
        if (!host.hasAttribute('tabindex')) host.tabIndex = 0;
      }
    }
  }

  function wrapTables() {
    document.querySelectorAll('table').forEach((table) => {
      const existing = table.closest('.device-table-scroll,.table-container,.table-wrap');
      keepSemantics(table);

      if (existing) {
        adopt(existing);
        stack(table, existing);
        return;
      }

      const wrapper = document.createElement('div');
      wrapper.className = 'device-table-scroll';
      wrapper.tabIndex = 0;
      table.before(wrapper);
      wrapper.append(table);
      const name = nameFor(wrapper);
      if (name || !document.querySelector('.device-table-scroll[role="region"]')) {
        wrapper.setAttribute('role', 'region');
        wrapper.setAttribute('aria-label', name || LABEL);
      }
      stack(table, wrapper);
    });
    syncLabels();
  }

  wrapTables();
  if (narrow.addEventListener) narrow.addEventListener('change', syncLabels);
  else if (narrow.addListener) narrow.addListener(syncLabels);
  new MutationObserver(wrapTables).observe(document.body, {childList: true, subtree: true});
})();

/* schedule.js */
;/* What a repayment schedule says before there is a date to say it with.
 *
 * At application time nobody knows when the money goes out — Avesta decides
 * that on approval — so a date here would be a guess printed on a document
 * somebody signs. The weeks are not a guess: a four-week loan repaid weekly
 * genuinely means the first payment falls a week after disbursement and the
 * last four weeks after, whenever that turns out to be.
 *
 * One file, loaded by both portals, because the applicant's own view of
 * their application and the staff view of the same record must not word the
 * same fact differently. Dates and weeks only; no rates, no amounts.
 */
(() => {
  'use strict';

  function avScheduleText(date, weeks) {
    if (date) return date;
    const n = parseInt(weeks, 10);
    if (!n || n < 1) return '';
    return n === 1 ? '1 week after disbursement' : n + ' weeks after disbursement';
  }

  window.avScheduleText = avScheduleText;
})();

/* tour.js */
;/* Avesta — a guided walkthrough of the loan application.
 *
 * This runs on top of a form that may already hold somebody's half-finished
 * application, saved to their device. That sets the rules:
 *
 *   It reads the form and points at it. It never writes to it — no field
 *   value, no checkbox, no submit, no clearing of saved progress.
 *
 *   Walking the tour moves the wizard through all five panels, so it
 *   remembers which step the applicant was on and puts them back there when
 *   it ends, however it ends.
 *
 *   It does not open by itself. An overlay thrown across a lending form is
 *   exactly the pop-up we declined to build on the home page; this one waits
 *   to be asked.
 *
 *   If it breaks, the form does not. Every entry point is wrapped, a stop
 *   whose target has been renamed is skipped rather than thrown, and a
 *   browser with localStorage switched off simply loses the "seen" flag.
 */
(() => {
  'use strict';

  const D = document;
  const SEEN = 'avesta.tour.seen';

  const steps = [
    {
      target: '.loan-start-card',
      title: 'Have these ready',
      body: 'Your NRC, a phone number that works, and your income or employer details. '
          + 'Your progress saves on this device, so you can stop and come back.',
    },
    {
      step: 1,
      target: '#applicant-category-section',
      title: 'Start with how you are applying',
      body: 'Employer check-off, formally employed, or self-employed against security. '
          + 'Your answer decides what the rest of the form asks you for.',
    },
    /* These two stops had their steps and their targets crossed: the cost
       panel is in step three, not step two, so goToStep(2) left #cc-total in
       a hidden panel and the spotlight measured a zero-size box and landed
       off screen. Step two is the amount; step three is what it costs and
       when it is due. */
    {
      step: 2,
      target: '#loan_amt',
      title: 'Say how much, and what for',
      body: 'The amount and the purpose. Put in what you actually need — the cost '
          + 'is worked out from this, and you will see it in full on the next step '
          + 'before you commit to anything.',
    },
    {
      step: 3,
      target: '#cc-total',
      title: 'See the full cost, and the dates',
      body: 'Interest is flat: 15% over one week, rising to 55% over eight. This panel '
          + 'shows what you borrow, what it costs and what you repay in total, and the '
          + 'schedule under it gives the dates. Look at those properly — they are the '
          + 'days the money has to be there.',
    },
    {
      step: 4,
      target: '#wiz-4',
      title: 'Upload your documents',
      body: 'Clear photographs are fine — both sides of your NRC, and anything your '
          + 'category asked for. A blurred page is the commonest reason for a delay.',
    },
    {
      step: 5,
      /* The whole panel is close to three screens tall, so a ring round it
         spotlights nothing. This is the part the stop is about. */
      target: '#review-content',
      title: 'Review, then sign',
      body: 'Every figure is shown again here. Submitting sends it to Avesta for '
          + 'assessment — an application is not an approval, and nothing is owed until '
          + 'you sign an agreement.',
    },
  ];

  let still = false;
  try { still = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (_) { still = true; }

  let at = 0, ui = null, returnTo = 1, opener = null, onKey = null, onMove = null;
  /* Since 29 November the application lives in a <dialog> that is closed
     until a way of applying is chosen, and four of the six stops below point
     at things inside it. A closed dialog has no layout, so without this the
     spotlight would land on nothing and the card would dim the whole page.
     The tour opens the panel to show them and puts it back exactly as it
     found it, which is the same promise it already makes about which wizard
     step the applicant was on. It never chooses a path on their behalf. */
  let dialogWasOpen = false;

  const store = (key, value) => {
    try { if (value === undefined) return window.localStorage.getItem(key); window.localStorage.setItem(key, value); }
    catch (_) { return null; }
  };

  /* Which step the applicant is on, read from the form itself.
   *
   * Not from window.currentStep: the page declares it with `let` at the top
   * level of a classic script, and `let` creates a script-scoped binding
   * rather than a property of window. Reading it from here always gave
   * undefined, so the tour quietly returned everybody to step one no matter
   * where they had got to. The active panel is the form's own state and
   * cannot drift from what the applicant is looking at. */
  function here() {
    try {
      const panel = D.querySelector('.wiz-panel.active');
      const fromPanel = panel && Number(String(panel.id).replace('wiz-', ''));
      if (fromPanel) return fromPanel;
      const marker = D.querySelector('.wp-step.active[data-step]');
      return (marker && Number(marker.getAttribute('data-step'))) || 1;
    } catch (_) { return 1; }
  }

  function land(step) {
    if (!step) return;
    try { if (typeof window.goToStep === 'function') window.goToStep(step); } catch (_) {}
  }

  /** The application panel, or null on a page that has none. */
  function panel() {
    try { return D.getElementById('apply-dialog'); } catch (_) { return null; }
  }

  /* Show it without touching the chooser. showModal() would trap focus
     inside the form and the tour's own Next button sits outside it, so the
     panel is opened non-modally — visible and measurable, with the tour
     still in charge of where focus goes. */
  function revealPanel(want) {
    const d = panel();
    if (!d) return;
    if (want && !d.open) d.setAttribute('open', '');
    if (!want && d.open && !dialogWasOpen) d.removeAttribute('open');
  }

  /** Does this stop point at something inside the panel? */
  function insidePanel(target) {
    const d = panel();
    if (!d || !target) return false;
    try {
      const el = D.querySelector(target);
      return !!el && d.contains(el);
    } catch (_) { return false; }
  }

  function place(target) {
    const ring = ui.ring, card = ui.card;
    const el = target ? D.querySelector(target) : null;
    if (!el) { ring.style.display = 'none'; card.setAttribute('data-av-loose', 'true'); return; }
    ring.style.display = '';
    card.removeAttribute('data-av-loose');
    /* Instant, never smooth. A smooth scroll finishes after this function
     * returns, so the rectangle measured below would be the one from before
     * the scroll — the spotlight lands off screen and the dimming covers the
     * whole page, including the thing it is meant to be pointing at. */
    /* Centre a normal element; a tall one is scrolled to its top instead,
       because centring something three screens high puts its start above the
       window and its end below it. */
    let overlong = false;
    try {
      const h = el.getBoundingClientRect().height;
      overlong = h > (window.innerHeight || 800) * 0.8;
      el.scrollIntoView({block: overlong ? 'start' : 'center', behavior: 'auto'});
    } catch (_) {}
    let box = {top: 0, left: 0, width: 0, height: 0};
    try { box = el.getBoundingClientRect(); } catch (_) {}
    const pad = 8;
    /* Keep the ring on screen. A ring drawn 2,500px high reads as no ring at
       all: the dimming covers the page and nothing is picked out. */
    if (overlong) {
      const vh = window.innerHeight || 800;
      const top = Math.max(box.top, 0);
      box = {top: top, left: box.left, width: box.width,
             height: Math.min(box.height - (top - box.top), vh - top - 24)};
    }
    ring.style.top = (box.top - pad) + 'px';
    ring.style.left = (box.left - pad) + 'px';
    ring.style.width = (box.width + pad * 2) + 'px';
    ring.style.height = (box.height + pad * 2) + 'px';
    /* Clear of the ring, not merely clear of the element: the ring is drawn
     * `pad` larger on every side, and a card laid over the thing it is
     * pointing at is worse than no spotlight at all. */
    const gap = 18;
    const tall = card.offsetHeight || 230;
    const below = box.top + box.height + pad + gap;
    const roomBelow = (window.innerHeight || 800) - below;
    card.style.top = (roomBelow >= tall
      ? below
      : Math.max(12, box.top - pad - gap - tall)) + 'px';
    card.style.left = Math.max(12, Math.min(box.left, (window.innerWidth || 1000) - 380)) + 'px';
  }

  function draw() {
    const stop = steps[at];
    ui.title.textContent = stop.title;
    ui.body.textContent = stop.body;
    ui.count.textContent = (at + 1) + ' of ' + steps.length;
    ui.back.disabled = at === 0;
    ui.next.textContent = at === steps.length - 1 ? 'Finish' : 'Next';
    /* Open the panel before moving the wizard and before measuring: a closed
       dialog has no layout, so goToStep and getBoundingClientRect would both
       be working on nothing. */
    revealPanel(insidePanel(stop.target));
    land(stop.step);
    place(stop.target);
  }

  function build() {
    const wrap = D.createElement('div');
    wrap.className = 'av-tour';
    wrap.setAttribute('data-av-tour', '');
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-modal', 'true');
    wrap.setAttribute('aria-labelledby', 'av-tour-title');
    if (still) wrap.setAttribute('data-av-still', 'true');
    wrap.innerHTML =
      '<div class="av-tour-ring" data-av-tour-ring></div>'
    + '<div class="av-tour-card">'
    + '  <p class="av-tour-count" data-av-tour-count></p>'
    + '  <h2 class="av-tour-title" id="av-tour-title"></h2>'
    + '  <p class="av-tour-body"></p>'
    + '  <div class="av-tour-actions">'
    + '    <button type="button" class="av-tour-skip" data-av-tour-skip>Close</button>'
    + '    <button type="button" class="av-tour-back" data-av-tour-back>Back</button>'
    + '    <button type="button" class="av-tour-next" data-av-tour-next>Next</button>'
    + '  </div>'
    + '</div>';
    D.body.append(wrap);

    ui = {
      wrap,
      ring: wrap.querySelector('[data-av-tour-ring]'),
      card: wrap.querySelector('.av-tour-card'),
      title: wrap.querySelector('.av-tour-title'),
      body: wrap.querySelector('.av-tour-body'),
      count: wrap.querySelector('[data-av-tour-count]'),
      back: wrap.querySelector('[data-av-tour-back]'),
      next: wrap.querySelector('[data-av-tour-next]'),
      skip: wrap.querySelector('[data-av-tour-skip]'),
    };
    ui.next.addEventListener('click', () => api.next());
    ui.back.addEventListener('click', () => api.back());
    ui.skip.addEventListener('click', () => api.close());

    onKey = event => {
      if (event.key === 'Escape') { event.stopPropagation(); api.close(); return; }
      if (event.key !== 'Tab') return;
      const able = [ui.skip, ui.back, ui.next].filter(b => !b.disabled);
      const first = able[0], last = able[able.length - 1];
      if (event.shiftKey && D.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && D.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    D.addEventListener('keydown', onKey, true);

    // If the applicant scrolls or turns the phone, the spotlight follows.
    onMove = () => { try { if (ui) place(steps[at].target); } catch (_) {} };
    window.addEventListener('scroll', onMove, {passive: true});
    window.addEventListener('resize', onMove, {passive: true});
  }

  const api = {
    steps,
    open() {
      try {
        if (ui) return;
        opener = D.activeElement;
        returnTo = here();
        const d = panel();
        dialogWasOpen = !!(d && d.open);
        at = 0;
        build();
        draw();
        ui.next.focus();
        store(SEEN, '1');
      } catch (_) { api.close(); }
    },
    next() {
      try {
        if (!ui) return;
        if (at >= steps.length - 1) { api.close(); return; }
        at += 1; draw();
      } catch (_) { api.close(); }
    },
    back() {
      try { if (ui && at > 0) { at -= 1; draw(); } } catch (_) { api.close(); }
    },
    close() {
      try {
        if (onKey) { D.removeEventListener('keydown', onKey, true); onKey = null; }
        if (onMove) {
          window.removeEventListener('scroll', onMove);
          window.removeEventListener('resize', onMove);
          onMove = null;
        }
        if (ui && ui.wrap && ui.wrap.parentNode) ui.wrap.parentNode.removeChild(ui.wrap);
        ui = null;
        revealPanel(false);          // back to however it was found
        land(returnTo);
        if (opener && typeof opener.focus === 'function') opener.focus();
        opener = null;
      } catch (_) { ui = null; }
    },
  };

  function addTrigger() {
    try {
      const card = D.querySelector('.loan-start-card');
      if (!card || card.querySelector('[data-av-tour-start]')) return;
      const button = D.createElement('button');
      button.type = 'button';
      button.className = 'av-tour-start';
      button.setAttribute('data-av-tour-start', '');
      button.innerHTML = '<span class="av-tour-start-ring" aria-hidden="true">'
        + '<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>'
        + '</span><span></span>';
      button.lastChild.textContent = store(SEEN) ? 'Show me how again' : 'First time? Show me how';
      button.addEventListener('click', () => api.open());
      card.append(button);
    } catch (_) { /* no trigger is better than a broken form */ }
  }

  window.AvestaTour = api;
  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', addTrigger);
  else addTrigger();
})();

/* motion.js */
;/* Motion for every page: a lazily loaded 3D scene, counting numbers and
 * pointer depth on cards.
 *
 * Three rules hold throughout.
 *
 * Nothing here runs when the visitor has asked for less. prefers-reduced-motion
 * is a stated preference, not a hint, and Save Data means someone is paying by
 * the megabyte, which on a Zambian mobile bundle is the normal case rather than
 * the edge case. Both switch the heavy parts off and leave the page working.
 *
 * Nothing here is required to read the page. The 3D canvas has a drawn fallback
 * behind it, the counting numbers are already in the HTML at their final value,
 * and the tilt is decoration. If this file never loads, nothing is missing.
 *
 * The 3D library is 134KB gzipped even after tree-shaking, so it is fetched
 * only once its canvas is actually approaching the viewport, never on page
 * load, and never at all on the two conditions above.
 */
(function () {
  'use strict';

  var reduce = false;
  try { reduce = matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}

  function saveData() {
    try {
      var c = navigator.connection;
      if (!c) return false;
      // 2g covers both 'slow-2g' and '2g'.
      return !!c.saveData || /(^|\W)2g$/.test(String(c.effectiveType || ''));
    } catch (e) { return false; }
  }

  function canWebGL() {
    try {
      var c = document.createElement('canvas');
      return !!(window.WebGLRenderingContext &&
        (c.getContext('webgl') || c.getContext('experimental-webgl')));
    } catch (e) { return false; }
  }

  function onceVisible(el, fn, margin) {
    if (!('IntersectionObserver' in window)) { fn(); return; }
    var io = new IntersectionObserver(function (entries) {
      for (var i = 0; i < entries.length; i++) {
        if (entries[i].isIntersecting) { io.disconnect(); fn(); return; }
      }
    }, { rootMargin: margin || '200px' });
    io.observe(el);
  }

  /* ── Numbers that count up ─────────────────────────────────────────────
     The element already contains its final text, so a visitor who never
     triggers this - or who has JavaScript off - reads the right figure. We
     only replay it. Grouping and any prefix or suffix are preserved. */
  function countUp(el) {
    var final = el.textContent.trim();
    var m = final.match(/^(\D*?)([\d][\d\s,]*(?:\.\d+)?)(\D*)$/);
    if (!m) return;
    var pre = m[1], body = m[2], post = m[3];
    var grouped = /[,\s]/.test(body);
    var target = parseFloat(body.replace(/[\s,]/g, ''));
    if (!isFinite(target)) return;
    var dp = (body.split('.')[1] || '').length;

    var dur = 900, t0 = 0;
    function frame(now) {
      if (!t0) t0 = now;
      var p = Math.min(1, (now - t0) / dur);
      var eased = 1 - Math.pow(1 - p, 3);
      var v = (target * eased).toFixed(dp);
      if (grouped) v = Number(v).toLocaleString('en-ZM', {
        minimumFractionDigits: dp, maximumFractionDigits: dp });
      el.textContent = pre + v + post;
      if (p < 1) requestAnimationFrame(frame);
      else el.textContent = final;          // land exactly on the real text
    }
    requestAnimationFrame(frame);
  }

  /* ── Pointer depth on cards ────────────────────────────────────────────
     A few degrees only. Transform is set on the element rather than animated
     through a class so it tracks the pointer, and it is cleared on leave.

     The -3px lift is carried here on purpose. sitewide-motion.css already
     lifts .card and friends on hover, and an inline transform beats a
     stylesheet one — so tilting a card that also has that rule would have
     silently removed its lift. Doing both in the one transform keeps the two
     effects from cancelling each other. */
  function tilt(el) {
    var max = 7;
    function move(ev) {
      var r = el.getBoundingClientRect();
      var px = (ev.clientX - r.left) / r.width - 0.5;
      var py = (ev.clientY - r.top) / r.height - 0.5;
      el.style.transform =
        'perspective(700px) translateY(-3px) rotateY(' + (px * max).toFixed(2) +
        'deg) rotateX(' + (-py * max).toFixed(2) + 'deg) translateZ(0)';
    }
    function leave() { el.style.transform = ''; }
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerleave', leave);
    el.addEventListener('pointercancel', leave);
    el.addEventListener('blur', leave, true);
  }

  /* ── The 3D scene ──────────────────────────────────────────────────────
     Held back until its canvas is near the viewport. The <noscript>-style
     fallback inside the host element stays visible until the scene reports
     it is running, so a failed fetch leaves a drawn picture rather than a
     blank rectangle. */
  function mount3d(host) {
    var canvas = host.querySelector('canvas');
    if (!canvas) return;
    onceVisible(host, function () {
      import('/assets/avesta/av3d.js').then(function (mod) {
        var film = mod.mount(canvas, { reduce: reduce });
        host.setAttribute('data-av-3d-state', 'live');
        // Stop drawing while the tab is in the background; a spinning canvas
        // nobody is looking at is pure battery.
        document.addEventListener('visibilitychange', function () {
          if (document.hidden) film.pause(); else film.resume();
        });
      }).catch(function () {
        host.setAttribute('data-av-3d-state', 'failed');
      });
    }, '300px');
  }

  function start(root) {
    root = root || document;

    /* data-av-countup, not data-av-count: showcase.js already owns the latter
       for the quote total and reads it as the target value, while this reads
       the element's own text. Both files are in the home bundle, so sharing
       the attribute would have run two animations on the same number. */
    var counters = root.querySelectorAll('[data-av-countup]');
    for (var i = 0; i < counters.length; i++) {
      (function (el) {
        if (el.getAttribute('data-av-countup-done')) return;
        el.setAttribute('data-av-countup-done', '1');
        if (reduce) return;                    // the final text is already there
        onceVisible(el, function () { countUp(el); }, '0px');
      })(counters[i]);
    }

    if (!reduce && matchMedia('(hover: hover) and (pointer: fine)').matches) {
      /* .choice-card is named here rather than carrying a data-av-tilt
         attribute: two tests match that element's markup literally, and
         adding an attribute to it broke both. Selecting from this side
         leaves the markup exactly as those tests describe it. */
      var tilts = root.querySelectorAll('[data-av-tilt], .choice-card');
      for (var j = 0; j < tilts.length; j++) {
        if (!tilts[j].getAttribute('data-av-tilted')) {
          tilts[j].setAttribute('data-av-tilted', '1');
          tilt(tilts[j]);
        }
      }
    }

    var hosts = root.querySelectorAll('[data-av-3d]');
    for (var k = 0; k < hosts.length; k++) {
      var h = hosts[k];
      if (h.getAttribute('data-av-3d-state')) continue;
      if (reduce || saveData() || !canWebGL()) {
        // The drawn fallback is already in the markup; say why it stayed.
        h.setAttribute('data-av-3d-state', reduce ? 'reduced' : (canWebGL() ? 'saved-data' : 'no-webgl'));
        continue;
      }
      h.setAttribute('data-av-3d-state', 'pending');
      mount3d(h);
    }
  }

  window.avMotion = { start: start };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { start(); });
  } else {
    start();
  }
})();
