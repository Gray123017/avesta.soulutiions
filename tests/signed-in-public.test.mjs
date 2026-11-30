/* Signing in has to take you somewhere, and the site has to admit you did.
 *
 * Gray: "when user tried in sign into there user profile, its not taking on
 * profile account."
 *
 * Reproduced with a real borrower account over real HTTP: the sign-in
 * succeeds and the session is created, and then
 *
 *   1. login.php sends a borrower to index.php — the marketing home page —
 *      rather than to account.php, which is their profile and which
 *      av_require_login(['borrower']) already protects and renders.
 *   2. index.php fetches the session into $me on line 24 and never uses it
 *      again. The header still reads "Sign in / Portal", there is no link to
 *      account.php anywhere on the public site, and nothing says who you are.
 *
 * So a borrower signs in, lands on a page identical to the one they were
 * just looking at, and concludes it did not work. They are right that
 * nothing happened to the page; they are wrong that they are not signed in,
 * and there is no way for them to tell the difference.
 *
 * The second half is the one that matters. Fix only the redirect and the
 * next visit to the home page loses them again.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, copyFileSync, cpSync, writeFileSync, rmSync } from 'node:fs';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:net';

const php = process.env.AVESTA_TEST_PHP || 'php';
const hasPhp = spawnSync(php, ['-v']).status === 0;

test('signing in takes each role to its own page, and the page shows them signed in',
  { skip: !hasPhp, timeout: 40000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'avesta-signin-'));
  let server;
  try {
    for (const f of ['api.php', 'auth.php', 'asset-version.php', 'asset-bundles.php',
                     'portal.php', 'apply.php', 'account.php', 'employer.php', 'login.php',
                     'logout.php', 'index.php', 'share-tags.php', 'rates-lib.php',
                     'categories-lib.php', 'backup-lib.php', 'employers-lib.php']) {
      try { copyFileSync(f, join(dir, f)); } catch { /* optional */ }
    }
    mkdirSync(join(dir, 'assets', 'avesta'), { recursive: true });
    for (const f of ['rates.json', 'categories.json', 'services.json']) {
      try { copyFileSync(join('assets', 'avesta', f), join(dir, 'assets', 'avesta', f)); } catch {}
    }
    cpSync('app', join(dir, 'app'), { recursive: true });
    try { cpSync('prerendered', join(dir, 'prerendered'), { recursive: true }); } catch {}
    mkdirSync(join(dir, 'sessions'));

    writeFileSync(join(dir, 'fixture.php'), `<?php
      require __DIR__.'/auth.php';
      foreach ([['bee','borrower','Bee Borrower'], ['stan','staff','Stan Staff']] as [$n,$role,$full]) {
        $r = av_create_user($n, 'Kalulushi!7River', $full, $role, '');
        if (empty($r['ok'])) { fwrite(STDERR, $n.': '.$r['error']."\\n"); exit(1); }
      }
      echo "ok";
    `);
    const config = ['-d', 'session.save_path=' + join(dir, 'sessions')];
    const fx = spawnSync(php, [...config, join(dir, 'fixture.php')], { encoding: 'utf8', cwd: dir });
    assert.equal(fx.status, 0, fx.stderr);

    const socket = createServer();
    await new Promise(r => socket.listen(0, '127.0.0.1', r));
    const port = socket.address().port;
    await new Promise(r => socket.close(r));
    server = spawn(php, [...config, '-S', '127.0.0.1:' + port, '-t', dir], { stdio: 'ignore' });
    const base = `http://127.0.0.1:${port}`;
    for (let i = 0; i < 40; i++) {
      try { await fetch(base + '/login.php'); break; } catch { await new Promise(r => setTimeout(r, 50)); }
    }

    const signIn = async (username) => {
      const res = await fetch(base + '/login.php', {
        method: 'POST', redirect: 'manual',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ username, password: 'Kalulushi!7River' }).toString(),
      });
      const cookie = (res.headers.getSetCookie?.() || []).map(c => c.split(';')[0]).join('; ');
      return { to: res.headers.get('location'), cookie, status: res.status };
    };

    /* ── where you land ───────────────────────────────────────────────── */

    // THE ONE THAT MATTERS: a borrower's profile is account.php, and that is
    // where signing in belongs. index.php is the marketing page.
    const bee = await signIn('bee');
    assert.equal(bee.to, 'account.php',
      `a borrower was sent to "${bee.to}" after signing in; their profile is account.php`);

    const stan = await signIn('stan');
    assert.equal(stan.to, 'portal.php', `staff were sent to "${stan.to}"`);

    /* ── and the page admits it ───────────────────────────────────────── */

    /* The half that matters more. Fixing only the redirect leaves a borrower
     * lost the moment they visit the home page: the header reads "Sign in /
     * Portal" whether or not they are, and nothing links to their account. */
    const home = await (await fetch(base + '/index.php', { headers: { Cookie: bee.cookie } })).text();

    assert.match(home, /account\.php/,
      'a signed-in borrower must be able to reach their account from the home page');
    assert.match(home, /logout\.php/,
      'and be able to sign out');
    assert.match(home, /Bee/,
      'and be told who they are signed in as');
    assert.doesNotMatch(home.replace(/<nav[\s\S]*?<\/nav>/g, ''), /Sign in \/ Portal/,
      'the header still invites a signed-in person to sign in');

    // Staff get their own destination, not the borrower's.
    const staffHome = await (await fetch(base + '/index.php', { headers: { Cookie: stan.cookie } })).text();
    assert.match(staffHome, /portal\.php/, 'staff should be pointed at the portal');

    // And a stranger is still asked to sign in.
    const out = await (await fetch(base + '/index.php')).text();
    assert.match(out, /login\.php/, 'a signed-out visitor must still be offered sign-in');
    assert.doesNotMatch(out, /logout\.php/, 'and not offered sign-out');
  } finally {
    if (server) server.kill();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('one definition of where each role belongs', () => {
  /* login.php chose the destination with an inline ternary, and the header
   * needs the same answer. Two copies of a mapping like this drift the first
   * time a role is added, and the symptom is somebody landing on a page that
   * immediately bounces them back to sign in. */
  const auth = readFileSync('auth.php', 'utf8');
  assert.match(auth, /function av_home_for/,
    'the role-to-landing-page mapping should live in one place');

  for (const file of ['login.php', 'index.php']) {
    assert.match(readFileSync(file, 'utf8'), /av_home_for\(/,
      `${file} should use the shared mapping rather than its own copy`);
  }
  assert.doesNotMatch(readFileSync('login.php', 'utf8'),
    /\$role === 'employer' \? 'employer\.php'/,
    'login.php still carries its own copy of the mapping');
});
