/* Motion for every page: a lazily loaded 3D scene, counting numbers and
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
