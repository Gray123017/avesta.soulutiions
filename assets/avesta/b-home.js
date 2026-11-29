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

/* motion-safe.js */
;/* Optional Avesta motion enhancements: never blocks primary rendering. */
(() => {
  'use strict';
  try {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const fine = window.matchMedia('(hover: hover) and (pointer: fine)');
    if (motion.matches || !fine.matches) return;
    // Purely decorative CSS handles supported card hover effects.
    // Intentionally no fetch, DOM replacement, timers, or event interception.
  } catch (_) {
    // Motion must never affect the application.
  }
})();

/* showcase.js */
;/* Avesta presentation layer: reveal on scroll, a rotating advert, a drawn
 * explainer and a total that counts up.
 *
 * Three rules this file keeps, because it runs on a lending site:
 *
 *   It never hides anything. The class that lets the stylesheet hide content
 *   is added here, after the motion check, so a page whose script never runs
 *   is a page you can still read.
 *
 *   It never touches the network. Everything is drawn from markup already on
 *   the page. Borrowers pay for their data by the megabyte.
 *
 *   It never animates a figure somebody is editing. The total counts up once,
 *   on arrival, and after that it changes instantly — a number sliding about
 *   under your fingers is how a borrower misreads what a loan costs.
 */
(() => {
  'use strict';

  const D = document;
  const main = D.getElementById('main');
  if (!main) return;

  let reduce = false;
  try { reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (_) { reduce = true; }

  /* The one switch. Everything the stylesheet hides is nested under it. */
  if (!reduce) D.documentElement.classList.add('av-motion');

  /* ── reveal ───────────────────────────────────────────────────────────── */

  const REVEAL = '.card, .choice-card, .rate-card, .steps-grid > div, .trust-row > div,'
               + ' .quote-card, .section-head, [data-av-rotator], [data-av-explainer]';
  let watcher = null;

  function show(el) { el.setAttribute('data-av-shown', 'true'); }

  function setupReveal() {
    if (reduce) return;                       // nothing is tagged, so nothing can hide
    const items = [...main.querySelectorAll(REVEAL)].filter(el => !el.hasAttribute('data-av-reveal'));
    if (!items.length) return;
    items.forEach((el, i) => {
      el.setAttribute('data-av-reveal', '');
      el.style.setProperty('--av-i', String(i % 4));   // a short stagger, not a queue
    });
    if (typeof IntersectionObserver !== 'function') { items.forEach(show); return; }
    if (!watcher) {
      watcher = new IntersectionObserver((entries, self) => {
        for (const entry of entries) if (entry.isIntersecting) { show(entry.target); self.unobserve(entry.target); }
      }, {rootMargin: '0px 0px -8% 0px', threshold: 0.08});
    }
    items.forEach(el => watcher.observe(el));
  }

  /* ── the headline, a word at a time ───────────────────────────────────── */

  function textNodes(node, out) {
    for (const child of [...node.childNodes]) {
      if (child.nodeType === 3) { if (child.nodeValue.trim()) out.push(child); }
      else if (child.nodeType === 1) textNodes(child, out);
    }
    return out;
  }

  function splitHeadline() {
    if (reduce) return;
    const h1 = main.querySelector('.hero h1');
    if (!h1 || h1.hasAttribute('data-av-split')) return;
    h1.setAttribute('data-av-split', '');
    let i = 0;
    for (const node of textNodes(h1, [])) {
      const frag = D.createDocumentFragment();
      // The separators are kept, so textContent comes out byte for byte the
      // same and a screen reader reads the sentence it always read.
      for (const part of node.nodeValue.split(/(\s+)/)) {
        if (part === '') continue;
        if (/^\s+$/.test(part)) { frag.append(D.createTextNode(part)); continue; }
        const span = D.createElement('span');
        span.className = 'av-word';
        span.style.setProperty('--av-i', String(i++));
        span.textContent = part;
        frag.append(span);
      }
      node.replaceWith(frag);
    }
    const words = [...h1.querySelectorAll('.av-word')];
    const reveal = () => { show(h1); words.forEach(show); };
    if (typeof IntersectionObserver !== 'function') { reveal(); return; }
    new IntersectionObserver((entries, self) => {
      if (entries.some(e => e.isIntersecting)) { reveal(); self.disconnect(); }
    }, {threshold: 0.2}).observe(h1);
  }

  /* ── the rotating advert ──────────────────────────────────────────────── */

  let rot = null;

  function paint() {
    if (!rot) return;
    rot.slides.forEach((s, i) => s.setAttribute('data-av-current', String(i === rot.index)));
    rot.dots.forEach((d, i) => {
      d.setAttribute('aria-current', String(i === rot.index));
      d.setAttribute('aria-label', 'Show advert ' + (i + 1) + ' of ' + rot.slides.length);
    });
  }

  function go(step) { if (rot) { rot.index = (rot.index + step + rot.slides.length) % rot.slides.length; paint(); } }

  function tick() { if (rot && !rot.paused) go(1); }
  window.__avTick = tick;                     // a seam for the tests; harmless in a browser

  function teardownRotator() {
    if (rot && rot.timer) clearInterval(rot.timer);
    rot = null;
  }

  function setupRotator() {
    const el = main.querySelector('[data-av-rotator]');
    if (rot && rot.el === el) return;
    teardownRotator();
    if (!el) return;

    const slides = [...el.querySelectorAll('[data-av-slide]')];
    if (slides.length < 2) return;
    rot = {el, slides, dots: [], index: 0, paused: reduce, timer: null};

    if (reduce) {
      // Paused and unstacked: all the adverts simply sit there as links.
      el.setAttribute('data-av-paused', 'true');
      slides.forEach(s => s.setAttribute('data-av-current', 'true'));
      const controls = el.querySelector('.av-rotator-controls');
      if (controls) controls.hidden = true;
      return;
    }

    el.setAttribute('data-av-ready', 'true');
    rot.dots = [...el.querySelectorAll('[data-av-dot]')];
    rot.dots.forEach((d, i) => d.addEventListener('click', () => { rot.index = i; paint(); }));
    const next = el.querySelector('[data-av-next]'), prev = el.querySelector('[data-av-prev]');
    if (next) next.addEventListener('click', () => go(1));
    if (prev) prev.addEventListener('click', () => go(-1));

    const hold = v => () => { if (rot) rot.paused = v; };
    el.addEventListener('pointerenter', hold(true));
    el.addEventListener('pointerleave', hold(false));
    el.addEventListener('focusin', hold(true));
    el.addEventListener('focusout', hold(false));
    D.addEventListener('visibilitychange', () => { if (rot) rot.paused = D.hidden; });

    paint();
    rot.timer = setInterval(tick, 6500);
  }

  /* ── the drawn explainer ──────────────────────────────────────────────── */

  let film = null;

  function teardownExplainer() {
    if (film && film.timer) clearInterval(film.timer);
    film = null;
  }

  function setupExplainer() {
    const el = main.querySelector('[data-av-explainer]');
    if (film && film.el === el) return;
    teardownExplainer();
    if (!el) return;

    const caption = el.querySelector('[data-av-caption]');
    const transcript = el.querySelector('[data-av-transcript]');
    const lines = transcript ? [...transcript.querySelectorAll('li')].map(li => li.textContent.trim()) : [];
    const bars = [...el.querySelectorAll('[data-av-bar]')];
    if (!caption || !lines.length) return;

    film = {el, scene: 0, timer: null};
    if (transcript) transcript.hidden = true;          // the script is driving now
    el.setAttribute('data-av-ready', 'true');

    const draw = () => {
      el.setAttribute('data-av-scene', String(film.scene));
      caption.textContent = lines[film.scene - 1] || '';
      bars.forEach((b, i) => b.setAttribute('data-av-done', String(i < film.scene)));
    };
    const stop = () => { if (film.timer) clearInterval(film.timer); film.timer = null; };
    const advance = () => {
      if (film.scene >= lines.length) { stop(); el.setAttribute('data-av-finished', 'true'); return; }
      film.scene += 1; draw();
    };
    const play = () => {
      el.setAttribute('data-av-playing', 'true');
      el.removeAttribute('data-av-finished');
      if (film.scene >= lines.length) film.scene = 0;
      advance();
      stop();
      if (!reduce) film.timer = setInterval(advance, 4200);
    };

    const button = el.querySelector('[data-av-play]');
    if (button) button.addEventListener('click', play);
    const step = el.querySelector('[data-av-step]');
    if (step) step.addEventListener('click', () => { stop(); advance(); });
    const read = el.querySelector('[data-av-read]');
    if (read && transcript) read.addEventListener('click', () => {
      transcript.hidden = !transcript.hidden;
      read.setAttribute('aria-expanded', String(!transcript.hidden));
    });
  }

  /* ── the counting total ───────────────────────────────────────────────── */

  let counted = false, countFrame = null, settle = null;

  function setupCount() {
    const el = main.querySelector('[data-av-count]');
    if (!el) return;
    const target = el.getAttribute('data-av-count');

    // Any change after the first is somebody editing the amount: no animation.
    if (reduce || counted) { el.textContent = target; return; }
    counted = true;

    const digits = target.replace(/[^\d.]/g, '');
    const value = Number(digits);
    if (!Number.isFinite(value) || value <= 0) { el.textContent = target; return; }

    const started = Date.now(), span = 900;
    settle = () => {
      if (countFrame) clearInterval(countFrame);
      countFrame = null; settle = null;
      el.textContent = target;                 // always comes to rest on the real figure
    };
    window.__avSettle = () => { if (settle) settle(); };

    countFrame = setInterval(() => {
      const t = Math.min(1, (Date.now() - started) / span);
      if (t >= 1) { settle(); return; }
      const eased = 1 - Math.pow(1 - t, 3);
      el.textContent = target.replace(digits, (value * eased).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ','));
    }, 40);
  }

  if (!window.__avSettle) window.__avSettle = () => { if (settle) settle(); };

  /* ── keeping up with the router ───────────────────────────────────────── */

  function scan() {
    try { splitHeadline(); setupRotator(); setupExplainer(); setupCount(); setupReveal(); }
    catch (_) { /* decoration must never take the page down with it */ }
  }

  D.addEventListener('avesta:route', () => { counted = false; });

  let pending = null;
  try {
    new MutationObserver(() => {
      clearTimeout(pending);
      pending = setTimeout(scan, 0);
    }).observe(main, {childList: true, subtree: false});
  } catch (_) { /* no observer: the first scan still runs */ }

  scan();
})();

/* artwork.js */
;/* Avesta — the pointer tilt on the artwork.
 *
 * The picture leans very slightly towards the pointer. Six degrees at the
 * corners; enough to feel responsive, not enough to read as a gimmick on a
 * page about borrowing money.
 *
 * Three things keep it from being a nuisance:
 *
 *   It only runs for a fine pointer. A thumb on a phone never triggers it,
 *   and neither does a tap, so the picture cannot be left stuck at an angle.
 *
 *   It does nothing when the visitor has asked for reduced motion, and it
 *   stops if they change that preference while the page is open.
 *
 *   It writes one transform on pointermove and nothing else — no layout is
 *   read, so there is no reflow, and the compositor does the work.
 *
 * The markup renders correctly with this file absent; the tilt is the only
 * thing that is lost.
 */
(function () {
  'use strict';

  var fine = window.matchMedia ? window.matchMedia('(hover: hover) and (pointer: fine)') : null;
  var still = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;

  function allowed() {
    return !!(fine && fine.matches) && !(still && still.matches);
  }

  function reset(el) {
    el.style.transform = 'perspective(900px) rotateX(0deg) rotateY(0deg)';
  }

  function bind(el) {
    el.addEventListener('pointermove', function (e) {
      if (!allowed() || e.pointerType !== 'mouse') return;
      var box = el.getBoundingClientRect();
      if (!box.width || !box.height) return;
      var x = (e.clientX - box.left) / box.width - 0.5;
      var y = (e.clientY - box.top) / box.height - 0.5;
      el.style.transform = 'perspective(900px) rotateY(' + (x * 6).toFixed(2)
                         + 'deg) rotateX(' + (-y * 6).toFixed(2) + 'deg)';
    });
    el.addEventListener('pointerleave', function () { reset(el); });
    el.addEventListener('pointercancel', function () { reset(el); });
  }

  function scan() {
    var nodes = document.querySelectorAll('.art-tilt');
    for (var i = 0; i < nodes.length; i++) {
      if (nodes[i].dataset.avTilt === 'on') continue;
      nodes[i].dataset.avTilt = 'on';
      bind(nodes[i]);
    }
  }

  function start() {
    scan();
    /* The marketing pages are rendered by app.js after navigation, so new
       figures appear without a page load. Watch for them rather than
       binding once and wondering why the second page is inert. */
    if (window.MutationObserver) {
      new MutationObserver(scan).observe(document.body, {childList: true, subtree: true});
    }
    // If they turn reduced motion on mid-visit, put everything straight.
    if (still && still.addEventListener) {
      still.addEventListener('change', function () {
        if (still.matches) {
          var nodes = document.querySelectorAll('.art-tilt');
          for (var i = 0; i < nodes.length; i++) reset(nodes[i]);
        }
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
