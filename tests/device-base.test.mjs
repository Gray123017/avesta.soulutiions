/* The device baseline, and the guard that keeps it everywhere.
 *
 * These rules lived in responsive.css, which four pages never linked —
 * account, downloads, employer and setup — because they are self-contained
 * and do not use the shared .wrap/.header layout that file is otherwise
 * about. Nobody noticed, because none of what was missing shows at a desktop
 * width: Safari inflating text on rotation, iOS zooming in on a form field
 * under 16px and never zooming back out, and long unbreakable strings pushing
 * a column wider than the screen.
 *
 * So the first test here is not about CSS at all. It walks every page that
 * serves HTML and fails if one of them does not link the baseline. A page
 * added next year is covered by that without anyone remembering this.
 */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {join} from 'node:path';
import {assetsFor} from './helpers/assets.mjs';

const BASE = 'assets/avesta/device-base.css';

/** Every PHP file that serves a whole HTML document. */
function htmlPages() {
  const found = [];
  for (const dir of ['.', 'app']) {
    for (const name of readdirSync(dir)) {
      if (!name.endsWith('.php')) continue;
      const path = dir === '.' ? name : join(dir, name);
      const src = readFileSync(path, 'utf8');
      // A document, not a library, a router or an API endpoint.
      if (/<html[\s>]/i.test(src) && /<head[\s>]/i.test(src)) found.push(path);
    }
  }
  return found;
}

test('every page that serves HTML links the device baseline, before its own styles', () => {
  const pages = htmlPages();
  assert.ok(pages.length >= 10, `expected the site's HTML pages, found ${pages.length}`);

  const missing = [];
  const outOfOrder = [];
  for (const path of pages) {
    const src = readFileSync(path, 'utf8');

    /* Pages no longer name each stylesheet: they ask for a bundle, and
     * asset-bundles.php says what it is built from. The question is the same
     * one it always was — does the browser get the baseline, and does it get
     * it first — so it is asked of the resolved list. */
    const order = assetsFor(src);
    const at = order.findIndex((p) => p.endsWith('/device-base.css'));
    if (at === -1) { missing.push(path); continue; }

    /* It sets floors, so the page's own rules have to win on order. A
     * baseline loaded last would quietly beat them at equal specificity. */
    if (order.slice(0, at).some((p) => p.endsWith('.css'))) { outOfOrder.push(path); continue; }

    // And it must still come before the page's own inline <style>, which a
    // bundle split across the head and the tail makes possible to get wrong.
    const firstStyle = src.search(/<style[\s>]/);
    const bundleTag = src.search(/av_bundle_css\(|av_asset\('\/assets\/avesta\/device-base\.css'\)/);
    if (firstStyle !== -1 && bundleTag !== -1 && bundleTag > firstStyle) outOfOrder.push(path);
  }

  assert.deepEqual(missing, [],
    'these pages serve HTML without the device baseline, so on a phone their '
    + 'text will be resized by Safari, their forms will zoom in on focus and '
    + 'long strings will scroll the page sideways');
  assert.deepEqual(outOfOrder, [],
    'the baseline must be the first stylesheet on the page');
});

test('the baseline keeps pinch-zoom, breaks long strings, and clears the iOS focus-zoom threshold', () => {
  const css = readFileSync(BASE, 'utf8');

  /* text-size-adjust:none would also disable the visitor's own zoom, which is
   * a WCAG 1.4.4 failure. 100% stops only Safari's automatic inflation. */
  assert.match(css, /-webkit-text-size-adjust:\s*100%/);
  assert.doesNotMatch(css, /text-size-adjust:\s*none/);

  /* `anywhere` rather than `break-word`: only `anywhere` also lowers the
   * element's min-content width, which is what lets a grid track shrink
   * instead of overflowing. break-word alone leaves the page scrolling
   * sideways on info@avesta.solutions at 320px. */
  assert.match(css, /body\s*\{[^}]*overflow-wrap:\s*anywhere/);

  // Anything under 16px makes iOS zoom the page in on focus and stay there.
  const mobile = css.slice(css.indexOf('@media screen and (max-width: 600px)'));
  assert.match(mobile, /font-size:\s*16px/);
  for (const kind of ['checkbox', 'radio', 'range']) {
    assert.match(mobile, new RegExp(`:not\\(\\[type="${kind}"\\]\\)`),
      `${kind} inputs have no text to size, and setting it changes the control`);
  }

  // Embedded media must never be wider than its column.
  assert.match(css, /img,\s*video,\s*canvas,\s*svg[^{]*\{[^}]*max-width:\s*100%/);
});

test('responsive.css no longer carries the element rules, so there is one source of truth', () => {
  const css = readFileSync('assets/avesta/responsive.css', 'utf8');
  const body = css.replace(/\/\*[\s\S]*?\*\//g, '');   // comments explain the move
  for (const rule of ['text-size-adjust', 'prefers-reduced-motion']) {
    assert.doesNotMatch(body, new RegExp(rule),
      `${rule} belongs in device-base.css, which every page links`);
  }

  /* .software-tab is the class on the software hub's product buttons. These
   * generic rules were left from a software section that used to live in the
   * SPA, and would have fought the hub's own styling at equal specificity the
   * day this file was linked there. */
  assert.doesNotMatch(body, /\.software-tabs?\s*[,{\[]/,
    'the generic .software-tab rules collide with the software hub');
});
