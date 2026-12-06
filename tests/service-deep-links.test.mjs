/* A link that lands on the service it advertises.
 *
 * The WhatsApp store posts one service at a time — "CCTV, installed
 * properly", "A website your customers can actually open" — and every one of
 * those adverts had to point at /index.php?page=it#services, the whole list
 * of twelve inside four tabs. Somebody who tapped an advert about CCTV
 * arrived at a page showing "Repairs & setup" and had to find it again. That
 * is the weakest link in the chain from an advert to an enquiry, and it is
 * the one the visitor is least willing to work at.
 *
 * So each service has a slug, and ?s=<slug> opens its category, scrolls to
 * it and names it in the enquiry form.
 *
 * The slug is written down in services.json rather than derived from the
 * name. A slug computed from "CCTV Installation & Maintenance" changes the
 * day somebody tidies that wording, and every advert already posted to
 * WhatsApp — where they stay, and where they cannot be edited — would land
 * on the plain list again with nothing to say why.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:net';
import { Window } from 'happy-dom';
import * as domain from '../assets/avesta/domain.js';

const services = JSON.parse(readFileSync('assets/avesta/services.json', 'utf8'));
const php = process.env.AVESTA_TEST_PHP || 'php';
const hasPhp = spawnSync(php, ['-v']).status === 0;

test('every service has a slug of its own, and they are stable identifiers', () => {
  const slugs = services.map(s => s.slug);

  for (const [i, s] of services.entries()) {
    assert.ok(s.slug, `"${s.name}" has no slug; a deep link cannot name it`);
    assert.match(s.slug, /^[a-z][a-z0-9-]{2,40}$/,
      `"${s.slug}" is not a safe URL fragment`);
    assert.equal(slugs.indexOf(s.slug), i, `"${s.slug}" is used twice`);
  }

  /* A slug is a promise to every advert already sent. These are the twelve
   * the WhatsApp store links to; changing one silently breaks posts that
   * cannot be edited, so a rename has to be a deliberate act that fails
   * here first. */
  assert.deepEqual(slugs.slice().sort(), [
    'backup-recovery', 'computer-repair', 'cctv', 'cybersecurity',
    'data-analysis', 'database-management', 'device-health', 'it-training',
    'networking-wifi', 'printer-setup', 'website-design', 'windows-install',
  ].sort());
});

test('the short link keeps the service, and only a real one',
  { skip: !hasPhp, timeout: 30000 }, async () => {
  /* Adverts carry avesta.solutions/it.php?s=cctv, because that is short
   * enough to read inside a WhatsApp message. it.php is a redirect, and a
   * redirect that drops the query sends every one of those adverts to the
   * plain list — the exact failure this feature exists to remove.
   *
   * Over real HTTP, because the thing under test is a Location header and
   * the PHP CLI does not record those: headers_list() is empty there, so a
   * test that reads it passes or fails for the wrong reason. */
  const socket = createServer();
  await new Promise(r => socket.listen(0, '127.0.0.1', r));
  const port = socket.address().port;
  await new Promise(r => socket.close(r));
  const server = spawn(php, ['-S', '127.0.0.1:' + port, '-t', process.cwd()], { stdio: 'ignore' });
  try {
    const where = async (q) => {
      for (let i = 0; i < 40; i++) {
        try {
          const res = await fetch(`http://127.0.0.1:${port}/it.php${q}`, { redirect: 'manual' });
          await res.arrayBuffer();
          return res.headers.get('location');
        } catch { await new Promise(r => setTimeout(r, 50)); }
      }
      throw new Error('the test server never came up');
    };

    const cctv = await where('?s=cctv');
    assert.match(cctv, /page=it/, 'the redirect must still reach the IT page');
    assert.match(cctv, /s=cctv/, 'and must carry the service through');

    /* The value ends up in a URL, a querySelector and an index lookup, and it
     * comes from a link anybody can edit, so it is checked against the list
     * rather than passed along because it arrived. */
    for (const bad of ['?s=nonsense', '?s=../../etc/passwd', '?s=%3Cscript%3E', '']) {
      const got = await where(bad);
      assert.equal(got, '/index.php?page=it',
        `"${bad}" should redirect to the plain IT page, got ${got}`);
    }
  } finally {
    server.kill();
  }
});

/* The behaviour itself, in a DOM, against the real renderer. */
const appSource = readFileSync('assets/avesta/app.js', 'utf8')
  .replace(/^import .*$/m, 'const {money,quote,rates,schedule,today,escapeHTML:e}=window.__domain;');

async function boot(search) {
  const html = execFileSync(php, ['index.php'], { encoding: 'utf8' })
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
  const w = new Window({
    url: 'https://avesta.test/index.php' + search,
    settings: { enableJavaScriptEvaluation: true, disableCSSFileLoading: true,
      disableJavaScriptFileLoading: true, suppressInsecureJavaScriptEnvironmentWarning: true },
  });
  w.happyDOM.setWindowSize({ width: 1024, height: 800 });
  w.__domain = domain;
  w.document.write(html);
  w.fetch = async (url) => {
    if (url === '/assistant-api.php?action=status') {
      return new Response(JSON.stringify({ configured: false, webAvailable: false }));
    }
    if (url.startsWith('/assets/avesta/')) return new Response(readFileSync('.' + url, 'utf8'));
    return new Response(JSON.stringify({ ok: true, table: {}, as_of: '', feed: '' }));
  };
  w.eval(appSource);
  await new Promise(r => setTimeout(r, 40));
  return w;
}

test('THE ONE THAT MATTERS: a deep link opens the category the service is in',
  { skip: !hasPhp, timeout: 20000 }, async () => {
  // CCTV sits in "Networks & CCTV", which is not the tab that opens by
  // default. Before this, an advert about CCTV landed on "Repairs & setup".
  const cctv = services.find(s => s.slug === 'cctv');
  const groups = [...new Set(services.map(s => s.group))];
  const want = groups.indexOf(cctv.group);
  assert.notEqual(want, 0, 'this test is only meaningful if CCTV is not the first tab');

  const w = await boot('?page=it&s=cctv');
  const d = w.document;

  const selected = [...d.querySelectorAll('[role="tab"]')]
    .findIndex(t => t.getAttribute('aria-selected') === 'true');
  assert.equal(selected, want,
    `a link to CCTV opened tab ${selected} ("${groups[selected]}") instead of "${cctv.group}"`);

  const panel = d.querySelector(`#svc-panel-${want}`);
  assert.equal(panel.hidden, false, 'and that panel must be the visible one');

  // The card is findable and marked, so the eye lands on the right one of
  // the three in that category.
  const card = d.querySelector('[data-service-slug="cctv"]');
  assert.ok(card, 'the service card should be addressable by its slug');
  assert.equal(card.closest('[role="tabpanel"]').id, `svc-panel-${want}`);
  assert.ok(card.classList.contains('service-linked'),
    'the service the link named should be marked out from its neighbours');

  await w.happyDOM.close();
});

test('arriving from an advert names the service in the enquiry form',
  { skip: !hasPhp, timeout: 20000 }, async () => {
  /* The point of the advert is an enquiry. Making somebody re-pick the
     service they just tapped is the sort of small friction that loses one. */
  const w = await boot('?page=it&s=website-design');
  const want = services.find(s => s.slug === 'website-design').name;
  assert.equal(w.document.querySelector('#it-service').value, want);
  await w.happyDOM.close();
});

test('no slug, or one that does not exist, behaves exactly as before',
  { skip: !hasPhp, timeout: 20000 }, async () => {
  for (const search of ['?page=it', '?page=it&s=nonsense', '?page=it&s=../../etc/passwd']) {
    const w = await boot(search);
    const d = w.document;
    const selected = [...d.querySelectorAll('[role="tab"]')]
      .findIndex(t => t.getAttribute('aria-selected') === 'true');
    assert.equal(selected, 0, `"${search}" should leave the first tab open`);
    assert.equal(d.querySelectorAll('.service-linked').length, 0,
      `"${search}" should mark nothing`);
    await w.happyDOM.close();
  }
});
