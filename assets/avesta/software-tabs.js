/* Avesta — the software hub.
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
