/* Link labels that contradict where the link goes.
 *
 * Standard Chartered Zambia's own site is the worked example: its Motor
 * Insurance link carries title="Foreign Exchange" and its Houseowners link
 * carries title="International Banking". A sighted visitor never sees a title
 * attribute, so nobody notices; a screen reader prefers it over the link text
 * and reads the wrong destination aloud. Several of their country links point
 * at the wrong country's site for the same reason — nothing checks.
 *
 * So this checks. It is cheap, it is the kind of mistake that is invisible
 * until somebody who depends on it hits it, and the four defects it looks for
 * are all defects of inattention rather than of design.
 */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {execFileSync, spawnSync} from 'node:child_process';
import {Window} from 'happy-dom';
import {join} from 'node:path';

const php = process.env.AVESTA_TEST_PHP || 'php';
const hasPhp = spawnSync(php, ['-v']).status === 0;

/** The public pages, rendered. The portal pages need a session to say anything. */
const PAGES = [
  ['home', "ob_start(); include 'index.php'; echo ob_get_clean();"],
  ['rates', "$_GET['p']='rates'; ob_start(); include 'legal.php'; echo ob_get_clean();"],
  ['privacy', "$_GET['p']='privacy'; ob_start(); include 'legal.php'; echo ob_get_clean();"],
  ['terms', "$_GET['p']='terms'; ob_start(); include 'legal.php'; echo ob_get_clean();"],
  ['complaints', "$_GET['p']='complaints'; ob_start(); include 'legal.php'; echo ob_get_clean();"],
  ['downloads', "ob_start(); include 'downloads.php'; echo ob_get_clean();"],
  ['login', "ob_start(); include 'login.php'; echo ob_get_clean();"],
];

const dom = (html) => {
  const w = new Window({url: 'https://avesta.solutions/', settings: {
    enableJavaScriptEvaluation: false, disableCSSFileLoading: true,
    disableJavaScriptFileLoading: true, suppressInsecureJavaScriptEnvironmentWarning: true}});
  w.document.write(html);
  return w;
};

/* What a screen reader will actually announce, in the order the spec resolves
 * it: aria-label wins over the text, and title is the last resort. */
const accName = (a) =>
  (a.getAttribute('aria-label') || a.textContent || a.getAttribute('title') || '')
    .replace(/\s+/g, ' ').trim();

test('no link is labelled as somewhere other than where it goes', {skip: !hasPhp && 'php missing'}, () => {
  const wrong = [];
  for (const [name, code] of PAGES) {
    const html = execFileSync(php, ['-r', code], {encoding: 'utf8'});
    const w = dom(html);

    for (const a of w.document.querySelectorAll('a[href]')) {
      const href = a.getAttribute('href');
      const title = (a.getAttribute('title') || '').trim();
      const text = (a.textContent || '').replace(/\s+/g, ' ').trim();

      /* A title that says something other than the link's own words is the SC
       * failure exactly: invisible to most people, authoritative to a reader. */
      if (title && text && title.toLowerCase() !== text.toLowerCase()
          && !text.toLowerCase().includes(title.toLowerCase())) {
        wrong.push(`${name}: «${text}» carries title="${title}"`);
      }

      // A link that names a channel has to use it.
      const label = accName(a).toLowerCase();
      if (/\bwhatsapp\b/.test(label) && !/^https?:\/\/(wa\.me|api\.whatsapp\.com)/.test(href)) {
        wrong.push(`${name}: «${text}» says WhatsApp but goes to ${href}`);
      }
      if (/\b(email|e-mail)\b/.test(label) && !href.startsWith('mailto:')) {
        wrong.push(`${name}: «${text}» says email but goes to ${href}`);
      }
      if (/^call\b/.test(label) && !href.startsWith('tel:')) {
        wrong.push(`${name}: «${text}» says call but goes to ${href}`);
      }
    }
    w.happyDOM.close();
  }
  assert.deepEqual(wrong, []);
});

test('every phone and email link points at a number or address the site publishes', {skip: !hasPhp && 'php missing'}, () => {
  /* The two numbers and the one address, taken from the page that states them
   * rather than typed here, so this test cannot be the thing that is wrong.
   * A typo in a tel: link sends a borrower who is worried about a charge to
   * whoever happens to own that number. */
  const rates = execFileSync(php, ['-r', PAGES[1][1]], {encoding: 'utf8'});
  const known = new Set(
    [...rates.matchAll(/href="(tel:[^"]+|mailto:[^"?]+)/g)]
      .map((m) => m[1].replace(/\s|%20/g, '')));
  assert.ok(known.size >= 3, `expected the published contacts, found ${[...known]}`);

  const strays = [];
  for (const [name, code] of PAGES) {
    const html = execFileSync(php, ['-r', code], {encoding: 'utf8'});
    for (const m of html.matchAll(/href="(tel:[^"]*|mailto:[^"?]*)/g)) {
      const target = m[1].replace(/\s|%20/g, '');
      if (!known.has(target)) strays.push(`${name}: ${target}`);
    }
  }
  assert.deepEqual(strays, [], 'these are not among the published contacts');
});

test('no decorative image is announced, and no informative one is silent', {skip: !hasPhp && 'php missing'}, () => {
  const bad = [];
  for (const [name, code] of PAGES) {
    const html = execFileSync(php, ['-r', code], {encoding: 'utf8'});
    const w = dom(html);
    for (const img of w.document.querySelectorAll('img')) {
      const alt = img.getAttribute('alt');
      if (alt === null) { bad.push(`${name}: <img> with no alt at all (${img.getAttribute('src')})`); continue; }
      /* SC ships alt text like "Markets view on the go x y" — a filename that
       * reached production. A reader announces it verbatim. */
      if (/\.(png|jpe?g|webp|svg|gif)\b/i.test(alt) || /^[\w-]+(_[\w-]+)+$/.test(alt)) {
        bad.push(`${name}: alt looks like a filename: "${alt}"`);
      }
    }
    w.happyDOM.close();
  }
  assert.deepEqual(bad, []);
});

test('no two links on a page say the same thing and go to different places', {skip: !hasPhp && 'php missing'}, () => {
  /* "Learn more" five times, each to somewhere different, is the other half
   * of the same problem: a reader listing the links on the page hears five
   * identical entries and cannot choose between them. */
  const clashes = [];
  for (const [name, code] of PAGES) {
    const html = execFileSync(php, ['-r', code], {encoding: 'utf8'});
    const w = dom(html);
    const byName = new Map();
    for (const a of w.document.querySelectorAll('a[href]')) {
      const label = accName(a).toLowerCase();
      if (label.length < 3) continue;
      const href = (a.getAttribute('href') || '').replace(/[?#].*$/, '');
      if (!byName.has(label)) byName.set(label, new Set());
      byName.get(label).add(href);
    }
    for (const [label, hrefs] of byName) {
      if (hrefs.size > 1) clashes.push(`${name}: «${label}» → ${[...hrefs].join(' , ')}`);
    }
    w.happyDOM.close();
  }
  assert.deepEqual(clashes, []);
});
