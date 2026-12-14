#!/usr/bin/env node
/* Check the deployed site, not the source.
 *
 * Every other guard in this directory reads the repository. None of them can
 * see the one thing that only exists on the server: .htaccess. The PHP built-in
 * server that check-php.mjs uses does not read .htaccess at all, so the rewrite
 * rules, the data-file denies and the documents/ rule are all invisible to CI.
 * On 13 December 2026 that gap had been hiding thirteen 404s — every pretty URL
 * on the site — for as long as the site has existed, with 611 tests passing.
 *
 * So this one runs against the live host, after a deploy, and asks the two
 * questions the source cannot answer: did the pages that should open, open,
 * and did anything that must stay shut, open too.
 *
 *   node scripts/check-live.mjs                      (avesta.solutions)
 *   node scripts/check-live.mjs https://staging...   (somewhere else)
 *
 * Exit 0 if everything holds, 1 if anything does not. Not wired into CI on
 * purpose: a pull request must not fail because production is having a
 * moment, and CI has no business depending on the live site being up.
 */

const HOST = (process.argv[2] || 'https://avesta.solutions').replace(/\/$/, '');
const TIMEOUT = 25000;

let failures = 0;
const line = (ok, label, detail) => {
  if (!ok) failures++;
  console.log(`  ${ok ? 'ok  ' : 'FAIL'}  ${label.padEnd(26)} ${detail}`);
};

async function hit(path, {redirect = 'manual'} = {}) {
  const ctl = AbortSignal.timeout(TIMEOUT);
  try {
    const res = await fetch(HOST + path, {redirect, signal: ctl});
    return {status: res.status, location: res.headers.get('location') || '', res};
  } catch (err) {
    return {status: 0, location: '', error: String(err)};
  }
}

const titleOf = html => (html.match(/<title>([^<]*)/i)?.[1] || '').trim();

/* The pretty paths, and a word that has to appear in the title of each. The
 * word matters: a rewrite that lands every path on the home page would give
 * thirteen clean 200s and be completely broken. */
const PAGES = [
  ['/lending', 'lending'], ['/it', 'consulting'], ['/calculator', 'calculator'],
  ['/how-it-works', 'works'], ['/currency', 'currency'], ['/about', 'about'],
  ['/contact', 'contact'], ['/rates', 'rates'], ['/privacy', 'privacy'],
  ['/terms', 'terms'], ['/complaints', 'complaints']
];

/* Anything here opening is the worst thing this site can do. documents/ holds
 * applicants' NRC scans and payslips; the stores hold everything else. */
const MUST_REFUSE = [
  '/documents/', '/records_data.php', '/records_deleted.php', '/users.php',
  '/employers.php', '/remittances.php', '/notify.php', '/watchdog.php',
  '/audit_log.jsonl', '/avesta-secrets.php', '/README.md',
  '/tests/', '/scripts/', '/prerendered/home.html', '/.git/config',
  '/package.json', '/.gitignore'
];

console.log(`\nChecking ${HOST}\n`);

console.log('Pretty URLs open, and open on the right page');
for (const [path, word] of PAGES) {
  const r = await hit(path, {redirect: 'follow'});
  if (r.status !== 200) { line(false, path, `${r.status || r.error}`); continue; }
  const title = titleOf(await r.res.text());
  line(title.toLowerCase().includes(word), path, title || '(no title)');
}

console.log('\nThe two that need an account');
{
  /* /apply is gated, so it bounces to the login page. /portal IS the login
     page — hostedURL sends it to login.php, not portal.php — so 200 is right
     for it and a redirect would be the bug. */
  const a = await hit('/apply');
  line(a.status === 302 && a.location.includes('login.php'), '/apply',
    `${a.status} ${a.location}`);
  const p = await hit('/portal', {redirect: 'follow'});
  const t = p.status === 200 ? titleOf(await p.res.text()) : '';
  line(p.status === 200 && /sign in/i.test(t), '/portal', `${p.status} ${t}`);
}

console.log('\nThe applicant keeps the route they picked');
{
  /* The whole point of the route-first home page. If the query is dropped
     anywhere along apply -> login -> back, they land on a blank form. */
  const r = await hit('/apply?cat=employed');
  line(r.location.includes('cat%3Demployed') || r.location.includes('cat=employed'),
    '/apply?cat=employed', r.location || String(r.status));
}

console.log('\nA crafted query cannot choose the legal page');
{
  /* The four legal pages are one file told apart by ?p=. If a rewrite ever
     gains QSA, this serves the privacy page at the rates URL. */
  const r = await hit('/rates?p=privacy', {redirect: 'follow'});
  const t = r.status === 200 ? titleOf(await r.res.text()) : '';
  line(/rates/i.test(t) && !/privacy/i.test(t), '/rates?p=privacy', t || String(r.status));
}

console.log('\nEvery Download button on the software page really downloads');
{
  /* Installers for server-hosted products are uploaded through hPanel, never
     through Git, so no test in this repository can see them. This is the one
     place they are checked: the page only lists files it finds on disk, and
     here each one has to come back as a real binary. A range request keeps
     this to a kilobyte per file instead of hundreds of megabytes. */
  const r = await hit('/downloads.php', {redirect: 'follow'});
  const html = r.status === 200 ? await r.res.text() : '';
  const links = [...html.matchAll(/<a[^>]*\bhref="(\/downloads\/[^"]+)"[^>]*\bdownload\b/g)].map(m => m[1]);
  line(links.length >= 1, '/downloads.php', `${links.length} download link(s)`);
  for (const href of links) {
    const ctl = AbortSignal.timeout(TIMEOUT);
    try {
      const res = await fetch(HOST + href, {headers: {Range: 'bytes=0-1023'}, signal: ctl});
      const type = res.headers.get('content-type') || '';
      const total = (res.headers.get('content-range') || '').split('/')[1] || res.headers.get('content-length') || '?';
      await res.body?.cancel().catch(() => {});
      line([200, 206].includes(res.status) && !/text\/html/i.test(type), decodeURIComponent(href).slice(0, 26),
        `${res.status} ${type || '(no type)'} ${total} bytes`);
    } catch (err) {
      line(false, href, String(err));
    }
  }
}

console.log('\nNothing that must stay shut has opened');
for (const path of MUST_REFUSE) {
  const r = await hit(path, {redirect: 'follow'});
  line(r.status === 403 || r.status === 404, path, String(r.status || r.error));
}

console.log('\nThe site itself is untouched');
for (const path of ['/', '/login.php', '/loans.php', '/assets/avesta/app.js',
                    '/assets/avesta/b-home.css', '/manifest.json', '/robots.txt']) {
  const r = await hit(path + (path.includes('.') ? '' : '?_cb=' + Date.now()),
    {redirect: 'follow'});
  line(r.status === 200, path, String(r.status || r.error));
}

console.log('\nHTTPS is forced and the certificate covers what resolves');
for (const origin of ['http://avesta.solutions', 'http://www.avesta.solutions']) {
  const ctl = AbortSignal.timeout(TIMEOUT);
  try {
    const res = await fetch(origin + '/', {redirect: 'manual', signal: ctl});
    line([301, 302, 308].includes(res.status), origin,
      `${res.status} ${res.headers.get('location') || ''}`);
  } catch (err) {
    line(false, origin, String(err));
  }
}

console.log(failures === 0
  ? '\nAll checks passed.\n'
  : `\n${failures} check${failures === 1 ? '' : 's'} failed. `
    + 'If this is straight after a deploy, revert it before anything else.\n');
process.exit(failures === 0 ? 0 : 1);
