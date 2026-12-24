import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

/* The route-first home page, adopted 13 December 2026.
 *
 * What it replaced: a hero with two "choice cards" — Lending and IT — that
 * asked a visitor to pick a door before they could do anything. That split
 * attention at the moment somebody should be doing one thing, and it buried
 * the three ways to borrow in a paragraph on the requirements page.
 *
 * The three routes are now the front door, and each carries its own document
 * list. That is the part worth protecting with tests, because the whole
 * promise of the layout is "pick yours and you will see your list before you
 * start". If the home page's list and the form's list ever disagree, somebody
 * travels to Kansenshi without a payslip. So these tests read
 * categories.json and require the home page to match it, rather than
 * re-typing the documents here where they would rot quietly.
 *
 * The other thing they hold is the honesty line. Starting a route must never
 * read as being approved.
 */

const app = readFileSync('assets/avesta/app.js', 'utf8');
const css = readFileSync('assets/avesta/styles.css', 'utf8');
const responsive = readFileSync('assets/avesta/responsive.css', 'utf8');
const applyPhp = readFileSync('apply.php', 'utf8');
const catFile = JSON.parse(readFileSync('assets/avesta/categories.json', 'utf8'));
const cats = catFile.categories;
const docLabels = catFile.documentLabels || {};

/** ROUTES and routeCards() lifted out of app.js and run for real, so these
 *  tests read the HTML the browser gets rather than the source that makes it. */
function renderRouteCards() {
  const rStart = app.indexOf('const ROUTES = [');
  assert.ok(rStart !== -1, 'the ROUTES table has been renamed or removed');
  const rEnd = app.indexOf('\n];', rStart) + 3;
  /* Matched without its parameter list: routeCards gained a heading-level
     argument on 13 December when the cards started appearing inside sections
     that have an h2 of their own, and pinning the old empty-parens signature
     here broke four tests that had nothing to do with the change. */
  const fStart = app.search(/function routeCards\s*\(/);
  assert.ok(fStart !== -1 && fStart > rStart, 'routeCards has been renamed or removed');
  const fEnd = app.indexOf('\n}', fStart) + 2;
  // eslint-disable-next-line no-new-func
  return new Function(app.slice(rStart, rEnd) + app.slice(fStart, fEnd)
    + '; return routeCards();')();
}

/** The hero block of home(), from the opening section to the IT band. */
function hero() {
  const start = app.indexOf('<section class="hero"');
  assert.ok(start !== -1, 'the home hero section has been renamed or removed');
  const end = app.indexOf('data-hometab="About"', start);
  assert.ok(end !== -1, 'the About section should still follow the hero');
  return app.slice(start, end);
}

/* ───────────────── the three routes ───────────────── */

test('THE ONE THAT MATTERS: every route on the home page asks for exactly the documents its category asks for', () => {
  /* The home page promises a document list. The form enforces one. A
   * difference between them is a wasted trip for a borrower, so the home
   * page's list is checked against categories.json and not against a copy. */
  const block = renderRouteCards();
  const keys = Object.keys(cats);
  assert.equal(keys.length, 3, 'categories.json no longer has three routes; this page must follow it');

  for (const key of keys) {
    const card = block.slice(block.indexOf(`data-route="${key}"`));
    assert.ok(card.length > 0, `the home page has no card for the ${key} route`);
    const end = card.indexOf('</article>');
    assert.ok(end !== -1, `the ${key} card is not closed`);
    const inner = card.slice(0, end);

    for (const field of cats[key].documents || []) {
      const label = docLabels[field];
      assert.ok(label, `categories.json has no documentLabels entry for ${field}`);
      assert.ok(inner.includes(label),
        `the ${key} route asks for "${label}" in categories.json but the home page does not say so`);
    }

    /* Security is the other thing an applicant needs to know before they
     * travel, and only one route takes it. */
    if (cats[key].collateralRequired) {
      assert.match(inner, /collateral|security/i,
        `the ${key} route requires security and the home page does not say so`);
    }
  }
});

test('the home page invents no route that the form cannot accept', () => {
  const block = renderRouteCards();
  const onPage = [...block.matchAll(/data-route="([^"]+)"/g)].map(m => m[1]);
  assert.equal(onPage.length, 3, `expected three route cards, found ${onPage.length}`);
  for (const key of onPage) {
    assert.ok(Object.prototype.hasOwnProperty.call(cats, key),
      `the home page offers a "${key}" route, which is not a category the application has`);
  }
  assert.equal(new Set(onPage).size, 3, 'two route cards carry the same category');
});

test('each route starts the application with its own category already chosen', () => {
  const block = renderRouteCards();
  for (const key of Object.keys(cats)) {
    assert.ok(block.includes(`href="/apply?cat=${key}"`),
      `the ${key} route does not carry its category into the application, so choosing it does nothing`);
  }
});

/* ───────────────── the server does not trust the link ───────────────── */

test('THE ONE THAT MATTERS: apply.php only accepts a category it can name', () => {
  /* cat arrives from a query string, which anybody can type. It is used to
   * preselect a radio, so a bad value must be dropped rather than passed on. */
  assert.match(applyPhp, /av_categories|categories\.json|AV_CATEGORY_KEYS|\$allowed/,
    'apply.php should check cat against the real category list');
  assert.doesNotMatch(applyPhp, /Location:[^\n]*\$_GET\[/,
    'apply.php must never put a query parameter straight into a redirect');
  assert.doesNotMatch(applyPhp, /echo[^\n;]*\$_GET/,
    'apply.php must never echo a query parameter');
});

/* ───────────────── what the old hero got wrong ───────────────── */

test('the two-door hero is gone', () => {
  const block = hero();
  assert.doesNotMatch(block, /class="choice-card/,
    'the Lending-or-IT choice cards are still in the hero');
  assert.doesNotMatch(block, /One company\. Two ways to help you get going\./,
    'the two-doors line is still in the hero');
});

test('a route card is not one enormous link', () => {
  /* The lesson from the old choice cards, which were a single <a> wrapping a
   * heading and a paragraph: a screen reader announces that as one link, and
   * it cannot legally contain the links inside it. */
  const block = renderRouteCards();
  /* The \s after <a is deliberate. Without it the pattern also matches the
   * "<a" at the start of "<article", so this assertion fired on correct
   * markup and sent me looking for a bug in the page instead of the test. */
  assert.doesNotMatch(block, /<a\s[^>]*class="route-card/,
    'the route card is an anchor again');
  assert.match(block, /<article class="route-card[^"]*" data-route=/,
    'each route should be an article carrying its category');
});

test('the IT arm is in the home hero, not in a strip below it', () => {
  /* This test used to check the opposite. When the hero went route-first it
     read: "It lost the hero, which was the point. It must not lose the
     page" - and it watched a thin green band underneath for the one link
     out to IT Consulting.
     Gray overruled that on 13 December, and he was right: Avesta Consulting
     is half the business, not a footnote to the lending half. The band is
     gone and both arms are in the hero as equals. The test now guards the
     arrangement that replaced it. */
  assert.doesNotMatch(app, /class="arm-band"/,
    'the thin IT band is back. Both arms belong in the hero.');
  const block = hero();
  assert.match(block, /armCards\(\)/,
    'the home hero does not render the two arm cards');
  const arms = app.slice(app.indexOf('const ARMS = ['), app.indexOf('\n];', app.indexOf('const ARMS = [')));
  assert.match(arms, /key:\s*'it'/, 'there is no IT arm in the ARMS table');
  assert.match(arms, /href:\s*'\/it'/, 'the IT arm does not link to the IT page');
});

/* ───────────────── honesty ───────────────── */

test('THE ONE THAT MATTERS: starting a route never reads as being approved', () => {
  const block = hero();
  assert.match(block, /not approval/i,
    'the hero must say in so many words that starting is not approval');
  assert.doesNotMatch(block, /\b(guaranteed|pre-?approved|instant approval|approved in minutes)\b/i,
    'the hero promises approval');
  assert.doesNotMatch(block, /\blicensed\b/i,
    'the word licensed must not appear until the Money Lenders Licence number exists');
});

test('the hero carries exactly one h1', () => {
  const block = hero();
  const h1s = [...block.matchAll(/<h1[\s>]/g)];
  assert.equal(h1s.length, 1, `the hero has ${h1s.length} h1 elements`);
});

/* ───────────────── the phone ───────────────── */

test('THE ONE THAT MATTERS: the route cards stack on a phone, set where it wins', () => {
  /* responsive.css loads after styles.css, so a one-column rule written in
   * styles.css is overruled and silently does nothing. This has caught us
   * twice. The rule has to live in the file that wins. */
  assert.match(responsive, /\.route-grid\s*\{[^}]*grid-template-columns:\s*(1fr|minmax\(0\s*,\s*1fr\))/,
    'responsive.css does not stack the route cards, so they stay in three columns on a phone');
});

test('every route button is a thumb target', () => {
  assert.match(css, /\.route-start\s*\{[^}]*min-height:\s*(4[4-9]|[5-9]\d)px/,
    'the Start button is under 44px tall, which is below the minimum touch target');
});

/* ───────────────── the link survives the URL mapping ───────────────── */

test('THE ONE THAT MATTERS: the chosen route survives hostedURL', () => {
  /* The clean path /apply is rewritten to /apply.php in the browser. That
   * mapping used to return the bare path and throw the query away, so every
   * route link arrived as a plain /apply.php with the applicant's choice
   * gone — the tests above all passed, because they read the source, and
   * only driving the real page showed it. This runs the mapper. */
  const start = app.indexOf('function hostedURL(path){');
  assert.ok(start !== -1, 'hostedURL has been renamed or removed');
  const end = app.indexOf('\n}', start) + 2;

  // eslint-disable-next-line no-new-func
  const hostedURL = new Function('location', 'pageTitles',
    app.slice(start, end) + '; return hostedURL;')(
      {origin: 'https://avesta.solutions'}, {'/': 'Home'});

  for (const key of Object.keys(cats)) {
    const out = hostedURL('/apply?cat=' + key);
    assert.match(out, /^\/apply\.php\?/, `'/apply?cat=${key}' mapped to ${out}`);
    assert.ok(out.includes('cat=' + key),
      `the category was dropped on the way to the form: ${out}`);
  }

  /* A legacy target that carries its own query keeps it, and cannot be
   * rewritten by one supplied in the link. */
  assert.equal(hostedURL('/rates'), '/legal.php?p=rates');
  assert.ok(hostedURL('/rates?p=privacy').includes('p=rates'),
    'a supplied query overwrote the legal page the path names');

  // The hash still survives too, which the old version did preserve.
  assert.ok(hostedURL('/apply?cat=employed#docs').endsWith('#docs'),
    'the fragment was dropped');
});
