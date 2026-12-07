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

/* software-tabs.js */
;/* Avesta — the software hub.
 *
 * Until 29 November these were tabs whose panel opened *below* the row, so
 * choosing a product pushed the page down and you had to scroll to read it
 * and scroll back to try another. Gray asked for the details to come up over
 * the page instead, and for closing them to put you back exactly where you
 * were.
 *
 * So each product opens a modal dialog. It is a real <dialog> rather than a
 * div pretending to be one, which is what gives us, for free and correctly:
 * Escape to close, focus held inside while it is open, the rest of the page
 * made inert to a screen reader, and a backdrop that is part of the element
 * rather than another layer to manage.
 *
 * Three things the element does not do, which are added here:
 *
 *   The page behind it still scrolls on most browsers, so the body is pinned
 *   while a dialog is open and released after.
 *
 *   A phone's back button should close the panel, not leave the site. One
 *   history entry stands for "a product is open" — swapping products
 *   REPLACES it rather than pushing another, so Back is always one press
 *   back to the list and never walks backwards through the catalogue.
 *
 *   Focus has to go back to the product that was clicked, or a keyboard user
 *   is dropped at the top of the document every time they close one.
 *
 * All three hang off the element's own `close` event and nothing else, because
 * Escape and the close button do not go through any code of ours. One handler
 * owns the cleanup; callers that need it to behave differently — a swap, or a
 * close that the history itself asked for — say so through closeRequest, which
 * that handler consumes. An earlier version did the unwinding in both places
 * and pressing Back reopened the product you had just moved on from.
 *
 * Without this script the dialogs never open, the page is a plain list of
 * products, and every download link in them is still a real link — nothing
 * here is the only route to anything.
 */
(() => {
  const triggers = [...document.querySelectorAll('.software-tab')];
  if (!triggers.length) return;

  const panelFor = (trigger) => document.getElementById(trigger.getAttribute('aria-controls'));
  const openPanel = () => document.querySelector('.hub-product-panel[open]');
  const isPanelHash = () => triggers.some((t) => '#' + t.getAttribute('aria-controls') === location.hash);

  let lastTrigger = null;
  let closeRequest = null;   // options for the next `close` event, set by requestClose

  /* Exactly one history entry ever stands for "a product is open".
   *
   * pushedHistory: we created that entry ourselves, so closing unwinds it and
   * Back returns to the list. ownsEntry: the current entry means a product is
   * open — true as well when the visitor ARRIVED on a link to one, where the
   * entry is theirs and not ours. In that case there is nothing to unwind, so
   * opening another product replaces the fragment and closing strips it.
   * Pushing there instead meant closing walked Back onto the fragment they
   * landed on and reopened the first product. */
  let pushedHistory = false;
  let ownsEntry = isPanelHash();

  function lockScroll(on) {
    document.documentElement.classList.toggle('hub-dialog-open', on);
  }

  /* Close a panel, telling the one `close` handler how to behave. Escape and
   * the close button arrive at that handler with nothing set, which is the
   * ordinary case: unlock, hand focus back, unwind the history entry. */
  function requestClose(panel, opts) {
    if (!panel || !panel.open) return;
    closeRequest = opts || {};
    if (typeof panel.close === 'function') panel.close();
    else { panel.removeAttribute('open'); panel.dispatchEvent(new Event('close')); }
  }

  function open(trigger, {fromHistory = false} = {}) {
    const panel = panelFor(trigger);
    if (!panel || panel.open) return;

    // Swapping products: keep the single history entry, and do not bounce
    // focus to the product being left behind on the way out.
    requestClose(openPanel(), {restoreFocus: false, keepHistory: true});

    lastTrigger = trigger;
    if (typeof panel.showModal === 'function') panel.showModal();
    else panel.setAttribute('open', '');          // very old browsers: inline, still readable

    lockScroll(true);
    const prompt = document.getElementById('software-prompt');
    if (prompt) prompt.hidden = true;

    if (fromHistory) return;
    try {
      if (ownsEntry) {
        history.replaceState({avPanel: panel.id}, '', '#' + panel.id);
      } else {
        history.pushState({avPanel: panel.id}, '', '#' + panel.id);
        pushedHistory = true;
        ownsEntry = true;
      }
    } catch (_) { /* a blocked history API must not stop the panel opening */ }
  }

  triggers.forEach((trigger) => {
    trigger.addEventListener('click', () => open(trigger));
  });

  document.querySelectorAll('.hub-product-panel').forEach((panel) => {
    /* The single exit. Escape, the close button, a swap and the back button
     * all end here, because <dialog> fires `close` for every one of them. */
    panel.addEventListener('close', () => {
      const opts = closeRequest || {};
      closeRequest = null;

      lockScroll(false);
      if (opts.restoreFocus !== false && lastTrigger) lastTrigger.focus();

      if (opts.keepHistory) return;
      if (pushedHistory) {
        pushedHistory = false;
        ownsEntry = false;
        try { history.back(); } catch (_) { /* nothing to unwind */ }
        return;
      }
      /* Arrived straight on a link to one product, so there is no entry of
       * ours to unwind — but leaving the fragment in the address bar means a
       * refresh reopens what was just closed. */
      if (ownsEntry || isPanelHash()) {
        ownsEntry = false;
        try { history.replaceState(null, '', location.pathname + location.search); } catch (_) {}
      }
    });

    // Clicking the backdrop. The dialog's own box is the only child that can
    // be the target when the click lands outside the content.
    panel.addEventListener('click', (event) => {
      if (event.target !== panel) return;
      const box = panel.getBoundingClientRect();
      const outside = event.clientX < box.left || event.clientX > box.right
                   || event.clientY < box.top  || event.clientY > box.bottom;
      if (outside) requestClose(panel, {});
    });
  });

  // The phone's back button, and anyone arriving on a link to one product.
  addEventListener('popstate', () => {
    pushedHistory = false;
    ownsEntry = isPanelHash();
    requestClose(openPanel(), {keepHistory: true});
    fromHash({fromHistory: true});
  });

  function fromHash(opts) {
    const trigger = triggers.find((t) => '#' + t.getAttribute('aria-controls') === location.hash);
    if (trigger) open(trigger, opts || {fromHistory: true});
    return !!trigger;
  }

  fromHash();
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
