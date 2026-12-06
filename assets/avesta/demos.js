/* The cards on the home page, and the panel that opens when one is tapped.
 *
 * Nothing here runs on arrival beyond one click listener. The drawings, the
 * captions and the scene builders are fetched the first time somebody asks
 * for one — the landing page is 435ms to readable content and most visitors
 * are paying for their data by the megabyte, so a visitor who never taps a
 * card pays nothing for the fact that these exist.
 *
 * The panel is a <dialog>, built fresh each time and taken apart on close,
 * and the player inside it is the same explainer.js the lending walkthrough
 * on the page uses. Every demo is readable as text — the captions ARE the
 * transcript — so somebody who would rather not watch an animation, or who
 * has asked for less movement, loses nothing.
 */
(() => {
  'use strict';

  const D = document;
  let cache = null;          // demos.json, once
  let scenesReady = false;   // demo-scenes.js, once
  let open = null;           // { dialog, film }

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const s = D.createElement('script');
      s.src = src;
      s.onload = resolve;
      s.onerror = () => reject(new Error('could not load ' + src));
      D.head.appendChild(s);
    });
  }

  async function ready() {
    if (!cache) {
      const res = await fetch('/assets/avesta/demos.json', { credentials: 'same-origin' });
      if (!res.ok) throw new Error('demos unavailable');
      cache = await res.json();
    }
    if (!scenesReady) {
      if (!window.avDemoScenes) await loadScript('/assets/avesta/demo-scenes.js');
      scenesReady = !!window.avDemoScenes;
    }
    return cache;
  }

  function esc(s) {
    return String(s === undefined || s === null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function markup(demo) {
    const S = window.avDemoScenes;
    const scenes = demo.scenes.map((s, i) =>
      `<g class="av-scene av-scene-${i + 1}">${S.draw(s.scene)}</g>`).join('');

    return `<div class="av-demo-head">
        <h2 id="av-demo-title">${esc(demo.title)}</h2>
        <button type="button" class="av-demo-close" data-av-demo-close
                aria-label="Close this walkthrough">&times;</button>
      </div>
      <div data-av-explainer class="av-demo-body">
        <div class="av-stage">
          <svg viewBox="0 0 640 360" role="img"
               aria-label="A drawing of the steps described below">
            ${S.defs()}${S.backdrop()}${scenes}
          </svg>
          <button class="av-poster" type="button" data-av-play>
            <span class="av-poster-ring"><svg viewBox="0 0 24 24" width="28" height="28"
              fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg></span>
            <span class="av-poster-label">Play the walkthrough</span>
          </button>
        </div>
        <div class="av-progress">${demo.scenes.map(() =>
          '<span data-av-bar data-av-done="false"></span>').join('')}</div>
        <div class="av-captions">
          <p data-av-caption>Tap play, or read the steps below.</p>
          <button type="button" data-av-step aria-label="Next step">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor"
              stroke-width="2" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>
          </button>
        </div>
        <div class="av-explainer-foot">
          <button type="button" data-av-read aria-expanded="false">Read the steps instead</button>
        </div>
        <ol data-av-transcript class="av-transcript">${
          demo.scenes.map((s) => `<li>${esc(s.caption)}</li>`).join('')}</ol>
      </div>`;
  }

  function close() {
    if (!open) return;
    /* destroy() first: the dialog is about to be removed and an interval
       still ticking against detached nodes is a leak nobody sees. */
    if (open.film && open.film.destroy) open.film.destroy();
    const d = open.dialog;
    open = null;
    if (d.close) { try { d.close(); } catch (e) { /* already closed */ } }
    d.remove();
  }

  async function show(id, trigger) {
    let data;
    try {
      data = await ready();
    } catch (e) {
      /* A card that does nothing is worse than a card that says why. The
         service pages carry the same information in words. */
      if (trigger) {
        trigger.setAttribute('data-av-demo-failed', 'true');
        const note = trigger.querySelector('[data-av-demo-note]');
        if (note) note.textContent = 'Could not load the walkthrough. The service page describes it in words.';
      }
      return;
    }

    const demo = (data.demos || []).find((d) => d.id === id);
    if (!demo) return;
    close();

    const dialog = D.createElement('dialog');
    dialog.className = 'av-demo-dialog';
    dialog.setAttribute('aria-labelledby', 'av-demo-title');
    dialog.innerHTML = markup(demo);
    D.body.appendChild(dialog);

    const film = window.avExplainer ? window.avExplainer.attach(dialog.querySelector('[data-av-explainer]')) : null;
    open = { dialog, film };

    dialog.addEventListener('click', (ev) => {
      if (ev.target.closest('[data-av-demo-close]')) close();
      else if (ev.target === dialog) close();      // the backdrop
    });
    dialog.addEventListener('cancel', (ev) => { ev.preventDefault(); close(); });
    dialog.addEventListener('close', close);

    if (dialog.showModal) dialog.showModal();
    else dialog.setAttribute('open', '');

    const play = dialog.querySelector('[data-av-play]');
    if (play) play.focus();
  }

  /* One listener, delegated, so adding a card costs nothing. */
  D.addEventListener('click', (ev) => {
    const card = ev.target.closest('[data-av-demo]');
    if (!card) return;
    ev.preventDefault();
    show(card.getAttribute('data-av-demo'), card);
  });

  window.avDemos = { show: show, close: close };
})();
