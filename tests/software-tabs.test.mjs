import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {Window} from 'happy-dom';

/* Until 29 November these were tabs with the detail rendered *below* the row,
 * so choosing a product pushed the page down. Gray asked for the detail to
 * come up over the page and for closing it to put you back where you were, so
 * each product is now a modal <dialog>. These assertions are written against
 * that contract — one dialog at a time, focus back on the product you clicked,
 * the page behind it pinned while it is open — rather than against
 * aria-selected and hidden, which no longer mean anything here. */
test('Software details open as one modal dialog at a time, close back to the trigger, and honour direct links', async () => {
  const downloadsHtml = execFileSync('php', ['downloads.php'], {encoding: 'utf8'});
  for (const hash of ['', '#asset-tracker', '#sentinel', '#device-health', '#moneytrack']) {
    const w = new Window({url: 'https://avesta.test/downloads.php' + hash, settings: {enableJavaScriptEvaluation:true,disableCSSFileLoading:true,disableJavaScriptFileLoading:true,suppressInsecureJavaScriptEnvironmentWarning:true}});
    w.document.write(downloadsHtml);
    w.eval(readFileSync('assets/avesta/software-tabs.js','utf8'));

    const panels = [...w.document.querySelectorAll('dialog.hub-product-panel')];
    assert.ok(panels.length >= 4, 'every product should have a dialog of its own');
    assert.equal(panels.filter(p => p.open).length, hash ? 1 : 0,
      'nothing opens by itself, and a direct link opens exactly one');
    if (hash) assert.equal(w.document.querySelector(hash).open, true);

    const triggers = [...w.document.querySelectorAll('.software-tab')];
    const idOf = el => el && el.getAttribute('aria-controls');

    /* A product is a button that opens a dialog, and says so. The old tab
     * semantics promised arrow-key movement between visible panels, which
     * would now be a lie to a screen reader. */
    assert.equal(w.document.querySelectorAll('[role="tab"], [role="tabpanel"]').length, 0,
      'nothing should still claim to be a tab');
    triggers.forEach((t) => {
      assert.equal(t.getAttribute('aria-haspopup'), 'dialog');
      assert.equal(t.getAttribute('aria-selected'), null);
    });

    const assetTrigger = triggers.find((t) => idOf(t) === 'asset-tracker');
    assert.ok(assetTrigger, 'the asset tracker should still be in the list');

    assetTrigger.click();
    const asset = w.document.querySelector('#asset-tracker');
    assert.equal(asset.open, true);
    assert.equal(panels.filter(p => p.open).length, 1, 'exactly one dialog open at a time');
    assert.ok(asset.querySelector('.hub-button.primary'), 'the dialog still offers an action');
    assert.ok(asset.querySelector('.hub-dialog-close button'), 'and a way out of it');
    assert.equal(w.document.documentElement.classList.contains('hub-dialog-open'), true,
      'the page behind the dialog should be pinned while it is open');

    /* Opening another product from inside the first must not leave two
     * dialogs stacked; and whichever is open, the close control ends it and
     * hands focus back to the product that was clicked, or a keyboard user is
     * dropped at the top of the document every time. */
    const other = triggers[(triggers.indexOf(assetTrigger) + 1) % triggers.length];
    other.click();
    assert.equal(panels.filter(p => p.open).length, 1, 'opening a second closes the first');
    assert.equal(w.document.querySelector('#' + idOf(other)).open, true);
    assert.equal(asset.open, false);

    w.document.querySelector('#' + idOf(other) + ' .hub-dialog-close button').click();
    assert.equal(panels.filter(p => p.open).length, 0);
    assert.equal(idOf(w.document.activeElement), idOf(other),
      'closing should put focus back on the product that was opened');
    assert.equal(w.document.documentElement.classList.contains('hub-dialog-open'), false,
      'and release the page behind it');

    /* Escape does not go through our close button — the element fires `close`
     * itself — so the unlock and the focus restore have to hang off that event
     * and not off the click. This is what Escape does. */
    assetTrigger.click();
    assert.equal(asset.open, true);
    asset.close();
    assert.equal(w.document.documentElement.classList.contains('hub-dialog-open'), false);
    assert.equal(idOf(w.document.activeElement), 'asset-tracker');

    // Sentinel's package is not in the repository, so its card asks for a
    // copy instead of offering a link that would 404.
    const sentinel = w.document.querySelector('#sentinel');
    assert.equal(sentinel.querySelector('a[download]'), null);
    assert.ok(sentinel.querySelector('a[href^="mailto:"]'));

    await w.happyDOM.close();
  }
});

/* A closed <dialog> is display:none by the browser's own stylesheet, and any
 * `display` on the bare class silently overrides that. When these stopped
 * being <article>s the base rule still said `display:grid`, so all nine
 * closed panels were laid out absolutely at the foot of the page, stacked on
 * top of one another — invisible in a screenshot taken with one open, caught
 * only by measuring the page. The geometry must stay on [open] alone. */
test('a closed product panel sets no display of its own, so the browser keeps it hidden', () => {
  const css = readFileSync('assets/avesta/software-hub.css', 'utf8');
  const strip = css.replace(/\/\*[\s\S]*?\*\//g, '');

  assert.match(strip, /\.hub-product-panel:not\(\[open\]\)\s*\{[^}]*display:\s*none/,
    'the closed state has to be asserted, not assumed');

  // Any rule whose selector is the bare class must not set display.
  for (const m of strip.matchAll(/(^|\})\s*([^{}]*\.hub-product-panel[^{}]*)\{([^}]*)\}/g)) {
    const [, , selector, body] = m;
    const bare = selector.split(',').some((sel) => /\.hub-product-panel\s*$/.test(sel.trim()));
    if (bare && /(^|;)\s*display\s*:/.test(body)) {
      assert.fail(`"${selector.trim()}" sets display on a closed dialog: ${body.trim()}`);
    }
  }

  // The old tab system hid panels with the hidden attribute; a dialog never
  // carries one, so a rule keyed on it does nothing at all.
  assert.doesNotMatch(strip, /\.hub-product-panel[^,{]*\[hidden\]/,
    'a dialog is never [hidden]; key the rule on [open]');
});

/* The phone back button. One history entry means "a product is open", so Back
 * is always one press back to the list — never a walk backwards through every
 * product that was looked at. The first version of this pushed an entry per
 * open, and arriving on a product link then closing a different product sent
 * Back onto the landing fragment and reopened the first product. */
test('One history entry stands for an open product, whichever way the page was entered', async () => {
  const downloadsHtml = execFileSync('php', ['downloads.php'], {encoding: 'utf8'});

  const load = (hash) => {
    const w = new Window({url: 'https://avesta.test/downloads.php' + hash, settings: {enableJavaScriptEvaluation:true,disableCSSFileLoading:true,disableJavaScriptFileLoading:true,suppressInsecureJavaScriptEnvironmentWarning:true}});
    w.document.write(downloadsHtml);
    w.eval(readFileSync('assets/avesta/software-tabs.js','utf8'));
    const triggers = [...w.document.querySelectorAll('.software-tab')];
    const click = (id) => triggers.find((t) => t.getAttribute('aria-controls') === id).click();
    const openIds = () => [...w.document.querySelectorAll('dialog.hub-product-panel')].filter(p => p.open).map(p => p.id);
    const closeOpen = () => w.document.querySelector('.hub-product-panel[open] .hub-dialog-close button').click();
    return {w, click, openIds, closeOpen};
  };

  // Entered on the list: opening takes one entry, swapping reuses it.
  {
    const {w, click, openIds, closeOpen} = load('');
    click('asset-tracker');
    assert.equal(w.location.hash, '#asset-tracker');
    click('moneytrack');
    assert.deepEqual(openIds(), ['moneytrack'], 'the swap leaves one dialog');
    assert.equal(w.location.hash, '#moneytrack');
    closeOpen();
    assert.deepEqual(openIds(), [], 'closing after a swap closes, and opens nothing else');
    assert.equal(w.location.hash, '', 'and leaves no fragment to reopen on refresh');
    await w.happyDOM.close();
  }

  // Entered on a link to one product: that entry is the visitor's, not ours,
  // so nothing is pushed and closing strips the fragment instead of unwinding.
  {
    const {w, click, openIds, closeOpen} = load('#asset-tracker');
    assert.deepEqual(openIds(), ['asset-tracker']);
    click('moneytrack');
    assert.deepEqual(openIds(), ['moneytrack']);
    closeOpen();
    assert.deepEqual(openIds(), [], 'closing must not walk Back onto the landing fragment');
    assert.equal(w.location.hash, '');
    await w.happyDOM.close();
  }
});

test('Portal tables gain one keyboard-scrollable container, including newly added tables', async () => {
  const w = new Window({settings:{enableJavaScriptEvaluation:true,suppressInsecureJavaScriptEnvironmentWarning:true}});
  w.document.write('<main><table id="first"><tr><td>Record</td></tr></table><div class="table-container"><table id="existing"></table></div></main>');
  w.eval(readFileSync('assets/avesta/device-layout.js','utf8'));

  /* Focusable is the part that matters: a box that scrolls and cannot be
   * focused has no keyboard route to the columns past its edge. Every
   * container gets that, including one the page supplied itself — the admin
   * portal's own .table-container wrappers were scrollable and unfocusable
   * for exactly as long as this script skipped them. */
  assert.equal(w.document.querySelector('#first').parentElement.tabIndex, 0);
  assert.equal(w.document.querySelector('#existing').parentElement.tabIndex, 0,
    'a wrapper the page supplied needs the same treatment as one made here');
  assert.equal(w.document.querySelectorAll('.device-table-scroll').length, 1,
    'and is adopted rather than wrapped again');

  const table = w.document.createElement('table');
  w.document.querySelector('main').append(table);
  await new Promise(resolve => setTimeout(resolve, 30));
  assert.equal(w.document.querySelectorAll('.device-table-scroll').length, 2);
  assert.equal(w.document.querySelectorAll('.device-table-scroll .device-table-scroll').length, 0);

  /* Landmarks are named or they are not landmarks. Four regions all called
   * "Data table" is its own failure — a screen reader lists four identical
   * entries and the person cannot tell which is which — so a container with
   * no heading to borrow a name from stays focusable and claims no role.
   * Whatever regions do exist must have distinct names. */
  const labels = [...w.document.querySelectorAll('[role="region"]')]
    .map((r) => r.getAttribute('aria-label'));
  assert.equal(new Set(labels).size, labels.length,
    'two landmarks sharing a label: ' + JSON.stringify(labels));
  await w.happyDOM.close();
});

test('a table under a heading borrows it, so its scroll region has a name of its own', async () => {
  const w = new Window({settings:{enableJavaScriptEvaluation:true,suppressInsecureJavaScriptEnvironmentWarning:true}});
  w.document.write(
    '<main>'
    + '<div class="card"><h2>Kabwe Mining</h2><div class="table-container"><table id="a"><tr><td>1</td></tr></table></div></div>'
    + '<div class="card"><h2>Ndola Clinic</h2><div class="table-container"><table id="b"><tr><td>2</td></tr></table></div></div>'
    + '</main>');
  w.eval(readFileSync('assets/avesta/device-layout.js','utf8'));

  const nameOf = (id) => w.document.querySelector('#' + id).parentElement.getAttribute('aria-label');
  assert.match(nameOf('a'), /Kabwe Mining/);
  assert.match(nameOf('b'), /Ndola Clinic/);
  assert.notEqual(nameOf('a'), nameOf('b'),
    'this is the point: two company tables on one page have to be tellable apart');
  await w.happyDOM.close();
});
