import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

/* The home page serves both arms, 13 December 2026.
 *
 * #113 made the home page route-first: three cards asking which kind of
 * borrower you are. It answered the question a borrower arrives with, and
 * it was the right call for a lending page. It was the wrong call for the
 * front door of a company with two arms, because it made the IT side a
 * thin green band underneath — and Avesta Consulting is not a footnote to
 * Avesta Lending, it is the other half of the business.
 *
 * So the routes have moved to /lending, where somebody has already chosen
 * to borrow and the question "which one are you?" is the next thing they
 * need. The home page offers the two arms, neither subordinate to the
 * other. The loan walkthrough moved with them: an animation of a loan
 * application is lending's, not the front page's.
 *
 * These tests hold the shape of that decision, because it is the kind that
 * quietly erodes — one more lending card on the home page at a time.
 */

const app = readFileSync('assets/avesta/app.js', 'utf8');
const indexPhp = readFileSync('index.php', 'utf8');

function page(name) {
  const start = app.indexOf(`function ${name}(){`);
  assert.ok(start !== -1, `the ${name}() page function has been renamed or removed`);
  const end = app.indexOf('\nfunction ', start + 1);
  return app.slice(start, end === -1 ? app.length : end);
}

const renderedHome = () => readFileSync('prerendered/home.html', 'utf8');

test('the top bar carries no phone number and no email address', () => {
  /* Gray asked for these off the top of the page on 13 December: two
     numbers and the mailbox, sitting above every page on the site. They are
     still in the footer and on /contact, which is where somebody looks for
     them deliberately rather than having them follow the page around. */
  const start = indexPhp.indexOf('<div class="utility-bar">');
  assert.ok(start !== -1, 'the utility bar has been renamed or removed');
  const bar = indexPhp.slice(start, indexPhp.indexOf('</div>', indexPhp.indexOf('</span>', start)))
    .replace(/<\?php[\s\S]*?\?>/g, '');

  /* Checked against what a visitor reads, not the raw markup. The WhatsApp
     link's href is wa.me/260971013108 and always will be — that is how
     WhatsApp links work — but nothing on screen shows a number, which is
     what was asked for. The number is public on this site anyway: the
     footer has a tel: link and so does /contact. */
  const visible = bar.replace(/<[^>]*>/g, ' ');
  assert.doesNotMatch(visible, /\d{3}/,
    `the top bar displays a number again: "${visible.trim()}"`);
  assert.doesNotMatch(visible, /@/,
    'the top bar displays an email address again');
  assert.doesNotMatch(bar, /tel:/,
    'a tel: link is back in the top bar — one tap and the number is on '
    + 'screen in the dialler');
  assert.doesNotMatch(bar, /mailto:/,
    'a mailto: link is back in the top bar');
});

test('the site is still contactable without the top bar', () => {
  /* Removing a contact route is only safe while another one is obvious.
     If this ever fails, the numbers came off the footer too and the site
     has no phone number on it at all. */
  const footer = indexPhp.slice(indexPhp.indexOf('footer-grid'));
  assert.match(footer, /tel:\+260\d+/, 'the footer has no phone number');
  assert.match(footer, /mailto:[^"]+@avesta\.solutions/,
    'the footer has no email address');
  assert.match(page('contact'), /contact|enquiry/i,
    'the contact page has lost its contact details');
});

test('the home page offers both arms, neither one subordinate', () => {
  const home = page('home');
  assert.match(home, /armCards\(\)/,
    'the home hero no longer renders the two service cards');
  /* Both must be in the hero itself, not one in the hero and the other in
     a band below it. That arrangement is what this change undid. */
  const html = renderedHome();
  const hero = html.slice(html.indexOf('class="hero"'),
    html.indexOf('</section>', html.indexOf('class="hero"')));
  for (const arm of ['lending', 'it']) {
    assert.ok(hero.includes(`data-arm="${arm}"`),
      `the ${arm} arm is not in the home hero`);
  }
  assert.doesNotMatch(html, /class="arm-band"/,
    'the thin IT band is back. It was the symptom: one arm in the hero and '
    + 'the other in a strip underneath.');
});

test('neither arm is given more room than the other', () => {
  /* Equal weight is the whole point, and a grid is the only way to promise
     it. A hand-set width on one card is how "equal" quietly stops being
     true. */
  const css = readFileSync('assets/avesta/styles.css', 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '');
  const grid = css.match(/\.arm-grid\s*\{([^}]*)\}/);
  assert.ok(grid, '.arm-grid has no styles');
  assert.match(grid[1], /grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/,
    'the two arms must sit in two equal columns');
  assert.doesNotMatch(css, /\.arm-card\.(lending|it)\s*\{[^}]*(width|flex|grid-column)/,
    'one arm card has been given its own width, so the two are no longer equal');
});

test('the lending routes are on lending, not on the front page', () => {
  assert.doesNotMatch(renderedHome(), /class="route-card/,
    'the three borrower routes are back on the home page. They belong on '
    + '/lending: the front door serves both arms, and "which kind of '
    + 'borrower are you?" assumes the visitor came to borrow.');
  assert.match(readFileSync('prerendered/lending.html', 'utf8'), /class="route-card/,
    'the routes have gone missing from the lending page');
});

test('the loan walkthrough plays on the lending page', () => {
  assert.doesNotMatch(page('home'), /explainer\(\)/,
    'the loan walkthrough is back on the home page. It animates a loan '
    + 'application, which is one arm\'s business, not the front page\'s.');
  assert.match(page('lending'), /explainer\(\)/,
    'the lending page has lost the walkthrough');
  assert.match(readFileSync('prerendered/lending.html', 'utf8'), /data-av-explainer/,
    'the walkthrough does not render on the lending page');
});

test('the home page still promises nothing', () => {
  const html = renderedHome();
  assert.doesNotMatch(html, /\blicensed\b(?!\s+software)/i,
    'the home page claims a licence');
  assert.doesNotMatch(html,
    /(approval|loan)\s+is\s+guaranteed|guaranteed\s+(approval|loan)|pre-?approved/i,
    'the home page promises approval');
});
