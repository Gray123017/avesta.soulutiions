/* Tables and words that fit on a phone.
 *
 * Gray's report: "some words would get distorted, some would not show, some
 * will misalign", and then "let all table and word fit on phone lays out had
 * they appear on pc without distortion and leaving or cutting out layers and
 * words."
 *
 * Measured at 320px before this landed:
 *
 *   - the calculator's repayment schedule was 440px wide in a 229px box, so
 *     "Estimated date" and "Amount" were off the right-hand edge. The amount
 *     is the number people open that page to read.
 *   - it was not the content. `table{min-width:440px}` in styles.css and
 *     `.table-container table{min-width:720px}` in responsive.css forced every
 *     table wider than every phone sold.
 *   - device-layout.js, which wraps and labels tables, was linked on the two
 *     portal pages ONLY — never on index.php or legal.php, the two public
 *     pages that actually have tables. That is why the calculator was never
 *     touched by any of it.
 *   - the admin applications table rendered each loan term through
 *     .slice(0, 10), so "2 Weeks (20% interest)" displayed as "2 Weeks (2".
 *
 * The last two are the ones worth a permanent guard: both were silent, and
 * both are the kind of thing that comes back the next time a page is added.
 */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {Window} from 'happy-dom';
import {assetsFor} from './helpers/assets.mjs';

const CSS = readFileSync('assets/avesta/stack-table.css', 'utf8');
const JS = readFileSync('assets/avesta/device-layout.js', 'utf8');

/** Every PHP file that emits a full HTML document. */
function pages() {
  const out = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir, {withFileTypes: true})) {
      if (entry.name === 'node_modules' || entry.name === 'vendor'
          || entry.name === 'desktop' || entry.name.startsWith('.')) continue;
      const path = dir + '/' + entry.name;
      if (entry.isDirectory()) { walk(path); continue; }
      if (!entry.name.endsWith('.php')) continue;
      const src = readFileSync(path, 'utf8');
      if (/<html[\s>]/i.test(src) && /<head[\s>]/i.test(src)) out.push({path, src});
    }
  };
  walk('.');
  return out;
}

const dom = (html) => {
  const w = new Window({settings: {
    enableJavaScriptEvaluation: true,
    suppressInsecureJavaScriptEnvironmentWarning: true,
  }});
  w.document.write(html);
  w.eval(JS);
  return w;
};

test('every page that can hold a table ships the stacking CSS and the script that feeds it', () => {
  const missing = [];
  for (const {path, src} of pages()) {
    /* Resolved through asset-bundles.php: since 29 November most pages ask
     * for a bundle rather than naming each file, so grepping the markup for
     * "stack-table.css" finds nothing even where the browser still gets it.
     * A comment mentioning a file was never the same as loading it, and the
     * resolver does not confuse the two either. */
    const reached = assetsFor(src);
    const hasCss = reached.some((p) => p.endsWith('/stack-table.css'));
    const hasJs = reached.some((p) => p.endsWith('/device-layout.js'));
    if (!hasCss || !hasJs) {
      missing.push(`${path}  ${hasCss ? '' : '[no stack-table.css]'} ${hasJs ? '' : '[no device-layout.js]'}`);
    }
  }
  assert.deepEqual(missing, [],
    'a page with a table but without these serves it as a sideways-scrolling '
    + 'grid on a phone, which is the bug that was reported:\n  ' + missing.join('\n  '));
});

test('the stylesheet is loaded through av_asset(), so a deploy is not served a week-old copy', () => {
  const bare = [];
  for (const {path, src} of pages()) {
    // A bare path on either the file or the bundle that carries it.
    if (/href="\/assets\/avesta\/(stack-table|b-[a-z-]+)\.css"/.test(src)) bare.push(path);
  }
  // Hostinger's CDN sets max-age=604800. A bare URL is cached for a week, so
  // a stylesheet fix would not reach anyone until the next Friday.
  assert.deepEqual(bare, [], 'these link the stylesheet without a cache-busting version');
});

test('the forced min-widths are overridden for a stacked table, not merely hoped away', () => {
  const styles = readFileSync('assets/avesta/styles.css', 'utf8');
  const responsive = readFileSync('assets/avesta/responsive.css', 'utf8');

  // If either floor is ever removed, this test should be simplified, not left
  // asserting against a rule that no longer exists.
  assert.match(styles, /table\{[^}]*min-width:\s*440px/,
    'styles.css no longer forces 440px — update this test');
  assert.match(responsive, /\.table-container table\s*\{[^}]*min-width:\s*720px/,
    'responsive.css no longer forces 720px — update this test');

  const strip = CSS.replace(/\/\*[\s\S]*?\*\//g, '');
  assert.match(strip, /@media screen and \(max-width:\s*640px\)/,
    'the stacked rules have to be scoped to narrow screens');
  assert.match(strip, /\.av-stack[^{]*\{[^}]*min-width:\s*0/,
    'a stacked table must clear the floor, or it still overflows the phone');

  // .table-container table is (0,1,1); the override must beat it on
  // specificity, because stack-table.css is loaded BEFORE responsive.css.
  assert.match(strip, /\.table-container \.av-stack/,
    'the override must be class-on-class to outrank ".table-container table"');
});

test('a cell carries its column name, so a stacked row still says what each value is', () => {
  const w = dom(`<main><div class="card"><h2>Repayment schedule</h2>
    <table><thead><tr><th>Payment</th><th>Estimated date</th><th>Amount</th></tr></thead>
    <tbody><tr><td>1</td><td>13 Dec 2026</td><td>K 1,200.00</td></tr></tbody></table>
  </div></main>`);

  const table = w.document.querySelector('table');
  assert.ok(table.classList.contains('av-stack'), 'a table with headers should stack');

  const cells = [...table.querySelectorAll('tbody > tr')[0].querySelectorAll('th, td')];
  assert.deepEqual(cells.map((c) => c.getAttribute('data-label')),
    ['Payment', 'Estimated date', 'Amount']);

  // This is the pairing that matters: the label has to belong to the value
  // beside it, or a stacked row is worse than the scrolling grid it replaced.
  assert.deepEqual(cells.map((c) => [c.getAttribute('data-label'), c.textContent]),
    [['Payment', '1'], ['Estimated date', '13 Dec 2026'], ['Amount', 'K 1,200.00']]);
});

test('a table with no header row is left as a scrolling grid rather than stacked blind', () => {
  const w = dom('<main><table><tbody><tr><td>a</td><td>b</td></tr></tbody></table></main>');
  const table = w.document.querySelector('table');
  assert.equal(table.classList.contains('av-stack'), false,
    'stacking a table whose columns cannot be named produces unlabelled blocks, '
    + 'which is harder to read than scrolling');
  assert.equal(table.parentElement.tabIndex, 0, 'so it still needs to be scrollable by keyboard');
});

test('a cell spanning the row is not labelled with one column it does not belong to', () => {
  const w = dom(`<main><div class="card"><h3>Applications</h3>
    <table><thead><tr><th>Name</th><th>Amount</th><th>Status</th></tr></thead>
    <tbody>
      <tr><td>Chanda</td><td>K 5,000</td><td>Approved</td></tr>
      <tr><td colspan="3">No applications yet</td></tr>
    </tbody></table></div></main>`);

  const rows = [...w.document.querySelectorAll('table tbody > tr')];
  assert.deepEqual([...rows[0].querySelectorAll('th, td')].map((c) => c.getAttribute('data-label')),
    ['Name', 'Amount', 'Status']);
  assert.equal(rows[1].querySelectorAll('th, td')[0].getAttribute('data-label'), null,
    '"No applications yet" is not a Name');

  const strip = CSS.replace(/\/\*[\s\S]*?\*\//g, '');
  assert.match(strip, /\[colspan\]:not\(\[colspan="1"\]\)/,
    'and the stylesheet has to run it full width rather than leave a gap');
});

test('a header spanning two columns names both of them', () => {
  const w = dom(`<main><div class="card"><h3>Totals</h3>
    <table><thead><tr><th colspan="2">Repayment</th><th>Status</th></tr></thead>
    <tbody><tr><td>K 100</td><td>K 200</td><td>Due</td></tr></tbody></table></div></main>`);
  assert.deepEqual([...w.document.querySelectorAll('table tbody > tr')[0]
    .querySelectorAll('th, td')].map((c) => c.getAttribute('data-label')),
    ['Repayment', 'Repayment', 'Status'],
    'without repeating it, every label after the span is off by one — which is '
    + 'worse than no label, because it is confidently wrong');
});

test('table semantics are written out, because changing display drops them', () => {
  const w = dom(`<main><div class="card"><h3>Rates</h3>
    <table><thead><tr><th>Term</th><th>Rate</th></tr></thead>
    <tbody><tr><td>1 week</td><td>15%</td></tr></tbody></table></div></main>`);

  const table = w.document.querySelector('table');
  const q = (sel) => table.querySelector(sel);
  assert.equal(table.getAttribute('role'), 'table');
  assert.equal(q('thead').getAttribute('role'), 'rowgroup');
  assert.equal(q('tbody').getAttribute('role'), 'rowgroup');
  assert.equal(q('thead > tr').getAttribute('role'), 'row');
  assert.equal(q('thead > tr > th').getAttribute('role'), 'columnheader');
  assert.equal(q('tbody > tr > td').getAttribute('role'), 'cell');
});

test('the stacked cell is free to wrap, or the nowrap rules clip it anyway', () => {
  const strip = CSS.replace(/\/\*[\s\S]*?\*\//g, '');
  // th carries white-space:nowrap in styles.css AND admin.php, and several
  // cells carry it inline. A stacked cell is narrow; nowrap there is the
  // "words get distorted" complaint.
  assert.match(strip, /white-space:\s*normal/, 'the stacked cell must override nowrap');
  assert.match(strip, /overflow-wrap:\s*anywhere/, 'and long values must be able to break');

  // Flex, not grid: the rates table marks its cheapest row with a ::after on
  // td.best, and in a grid that became a third cell on a line of its own,
  // detached from the number it marks.
  assert.match(strip, /\.av-stack > tbody > tr > td[\s\S]{0,400}?display:\s*flex/,
    'a grid cell separates a value from its ::after marker');
});

test('the loan term is printed in full, not cut to ten characters', () => {
  const admin = readFileSync('app/admin.php', 'utf8');
  const portal = readFileSync('app/index.php', 'utf8');

  // Written in the applicant portal, displayed in the admin table. Ten
  // characters of "2 Weeks (20% interest)" stops inside the rate: "2 Weeks (2".
  assert.match(portal, /sel_dur'\)\.value = weeks \+ ' Weeks \(' \+ rate/,
    'the field is no longer built this way — recheck what fits in the column');
  assert.doesNotMatch(admin, /loan_duration\s*\|\|\s*'—'\)\.slice\(/,
    'the loan term is being truncated again');
  assert.match(admin, /escHtml\(r\.loan_duration \|\| '—'\)/,
    'the cell should print the whole value');
});

test('no page replaces words with an ellipsis on a phone', () => {
  const admin = readFileSync('app/admin.php', 'utf8');
  const strip = admin.replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--[\s\S]*?-->/g, '');
  const hits = [...strip.matchAll(/([^{}]*)\{([^}]*text-overflow:\s*ellipsis[^}]*)\}/g)]
    .map((m) => m[1].trim().split('\n').pop().trim());
  assert.deepEqual(hits, [],
    'an ellipsis is a word the reader does not get: ' + hits.join(', '));
});
