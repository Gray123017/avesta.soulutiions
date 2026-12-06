/* The drawn-walkthrough player, in one place.
 *
 * It used to live inside showcase.js and drive the single lending
 * walkthrough on the home page, found with main.querySelector — one per
 * page, and only inside main. The service demos put the same thing inside a
 * dialog, several per page, so the logic moved here and both callers use it:
 * showcase.js for the one on the page, demos.js for the one in the dialog.
 * A second copy would have been the easier change and the wrong one; two
 * players drift, and the one nobody is looking at drifts first.
 *
 * What it expects to find inside the element it is given:
 *
 *   [data-av-transcript] li   the steps, in order. These are the captions
 *                             AND the text somebody reads instead of
 *                             watching, so there is no version of this that
 *                             only works as an animation.
 *   [data-av-caption]         where the current step is written
 *   [data-av-bar]             one per step, for the progress strip
 *   [data-av-play]            starts it
 *   [data-av-step]            next step, for anyone who would rather tap
 *   [data-av-read]            shows the steps as a list
 *
 * It sets data-av-scene on the element, and the stylesheet decides what that
 * reveals. Nothing animates until play is pressed, and nothing moves at all
 * for somebody who has asked for less movement — they get the steps, and the
 * tap-to-advance button still works.
 */
(() => {
  'use strict';

  const reduce = window.matchMedia
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* Four and a bit seconds a scene: long enough to read a caption of the
     length these run to, on a phone, without feeling held up. */
  const DWELL = 4200;

  function attach(el) {
    if (!el || el.getAttribute('data-av-ready') === 'true') return null;

    const caption = el.querySelector('[data-av-caption]');
    const transcript = el.querySelector('[data-av-transcript]');
    const lines = transcript
      ? [...transcript.querySelectorAll('li')].map((li) => li.textContent.trim())
      : [];
    const bars = [...el.querySelectorAll('[data-av-bar]')];
    if (!caption || !lines.length) return null;

    const film = { el, scene: 0, timer: null };
    if (transcript) transcript.hidden = true;          // the player is driving now
    el.setAttribute('data-av-ready', 'true');

    const draw = () => {
      el.setAttribute('data-av-scene', String(film.scene));
      caption.textContent = lines[film.scene - 1] || '';
      bars.forEach((b, i) => b.setAttribute('data-av-done', String(i < film.scene)));
    };
    const stop = () => { if (film.timer) clearInterval(film.timer); film.timer = null; };
    const advance = () => {
      if (film.scene >= lines.length) {
        stop();
        el.setAttribute('data-av-finished', 'true');
        return;
      }
      film.scene += 1;
      draw();
    };
    const play = () => {
      el.setAttribute('data-av-playing', 'true');
      el.removeAttribute('data-av-finished');
      if (film.scene >= lines.length) film.scene = 0;
      advance();
      stop();
      if (!reduce) film.timer = setInterval(advance, DWELL);
    };

    const button = el.querySelector('[data-av-play]');
    if (button) button.addEventListener('click', play);
    const step = el.querySelector('[data-av-step]');
    if (step) step.addEventListener('click', () => { stop(); advance(); });
    const read = el.querySelector('[data-av-read]');
    if (read && transcript) {
      read.addEventListener('click', () => {
        transcript.hidden = !transcript.hidden;
        read.setAttribute('aria-expanded', String(!transcript.hidden));
      });
    }

    /* Handed back so a caller that throws the element away — the dialog
       does, every time it closes — can stop the timer first. A setInterval
       left running against detached nodes is a leak nobody sees. */
    film.destroy = () => {
      stop();
      el.removeAttribute('data-av-ready');
    };
    return film;
  }

  window.avExplainer = { attach: attach, reduce: reduce };
})();
