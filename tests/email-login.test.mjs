/* Signing in with the email address you signed up with.
 *
 * People were getting stuck at the front door, and this is a large part of
 * why: the account stores an email, the password reset is sent to that
 * email, every message we send goes to that email — and then the sign-in
 * box would only accept a username. Somebody who set up an account months
 * ago remembers the address they gave. They do not remember whether they
 * typed "gray", "gray.m" or "graymuyengu".
 *
 * Nothing about this needs a mail server. It is a matter of matching the
 * address instead of only the username.
 *
 * The things that must not break in the process:
 *
 *   - An account with no email must never be reachable by sending a blank
 *     or whitespace identifier. That is the obvious way to get this wrong
 *     and it hands over the first account in the file.
 *   - Five tries must stay five tries. If username and email were throttled
 *     separately, every account would quietly get ten.
 *   - An unknown email must look exactly like an unknown username, or the
 *     sign-in box becomes a way to ask which addresses hold accounts.
 *   - If two accounts somehow share an address, we refuse rather than pick
 *     one. Signing somebody into the wrong account on a lending platform is
 *     not a thing to guess at.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, copyFileSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';

const php = process.env.AVESTA_TEST_PHP || 'php';

test('Signing in by email address', { skip: spawnSync(php, ['-v']).status !== 0 }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'avesta-email-login-'));
  try {
    for (const f of ['auth.php', 'asset-version.php', 'asset-bundles.php',
                     'recovery-lib.php', 'mailer-lib.php']) copyFileSync(f, join(dir, f));

    writeFileSync(join(dir, 'test.php'), `<?php
      require __DIR__.'/auth.php';
      $checks = 0;
      function check($cond, $label) { global $checks; if (!$cond) throw new Exception($label); $checks++; }

      check(av_create_user('graym', 'Original-phrase-57', 'Gray M', 'borrower', 'Gray.M@Example.Test')['ok'],
            'create the borrower');
      check(av_create_user('noemail', 'Original-phrase-58', 'No Email', 'borrower', '')['ok'],
            'create an account with no email at all');

      // The username still works. This is the part nobody notices until it breaks.
      check(av_login('graym', 'Original-phrase-57')['ok'], 'username still signs in');
      check(av_login('GRAYM', 'Original-phrase-57')['ok'], 'username stays case-insensitive');

      // The address they actually remember.
      check(av_login('gray.m@example.test', 'Original-phrase-57')['ok'], 'email signs in');
      check(av_login('  Gray.M@EXAMPLE.test  ', 'Original-phrase-57')['ok'],
            'email is trimmed and case-folded, the way people type it');

      // THE ONE THAT MATTERS. 'noemail' has email ''. A lookup that compares
      // the submitted string to a stored empty string hands that account to
      // anyone who sends nothing at all.
      foreach (['', ' ', '   ', "\\t"] as $blank) {
        $r = av_login($blank, 'Original-phrase-58');
        check(empty($r['ok']), 'a blank identifier must not reach the account with no email');
      }

      // And the wrong password still fails, by either name.
      check(empty(av_login('gray.m@example.test', 'wrong-password')['ok']), 'wrong password fails by email');
      check(empty(av_login('graym', 'wrong-password')['ok']), 'wrong password fails by username');

      // An unknown address says what an unknown username says, word for word.
      @unlink(THROTTLE_FILE);
      $unknownUser  = av_login('nobody', 'whatever-phrase-1');
      @unlink(THROTTLE_FILE);
      $unknownEmail = av_login('nobody@example.test', 'whatever-phrase-1');
      check($unknownUser['error'] === $unknownEmail['error'],
            'unknown email and unknown username must read identically, or this is an address oracle');
      @unlink(THROTTLE_FILE);
      $realUserWrongPass = av_login('graym', 'whatever-phrase-1');
      check($realUserWrongPass['error'] === $unknownUser['error'],
            'a real account with a wrong password must read the same as no account');

      // Five tries total, not five per spelling.
      @unlink(THROTTLE_FILE);
      for ($i = 0; $i < 3; $i++) av_login('graym', 'wrong-password');
      for ($i = 0; $i < 2; $i++) av_login('gray.m@example.test', 'wrong-password');
      $after = av_login('gray.m@example.test', 'Original-phrase-57');
      check(empty($after['ok']),
            'five wrong tries split across username and email must still lock the account');
      check(!empty($after['locked']) || strpos((string)$after['error'], 'Too many') !== false,
            'and it should say so');
      // Locked by email, locked by username: one account, one count.
      check(empty(av_login('graym', 'Original-phrase-57')['ok']),
            'the lock must follow the account, not the spelling');

      // Two accounts must not share an address.
      @unlink(THROTTLE_FILE);
      $dup = av_create_user('graym2', 'Original-phrase-59', 'Gray Two', 'borrower', 'gray.m@example.test');
      check(empty($dup['ok']), 'a second account on the same email must be refused');
      check(stripos((string)$dup['error'], 'email') !== false, 'and say that is why');

      // Asking for help by email, for the person who has forgotten the username.
      @unlink(THROTTLE_FILE);
      $byEmail = av_request_reset('Gray.M@Example.Test', '0971013108');
      check(!empty($byEmail['ok']), 'a reset can be requested with the email address');
      $rows = av_resets_load();
      $last = end($rows);
      check(($last['username'] ?? '') === 'graym',
            'and it is filed under the real username, not the address typed');

      /* Requests are capped per account (three open at a time). The email
         spelling must count against that same account, or somebody could
         bury the queue by alternating the two spellings. */
      av_request_reset('graym', '0971013108');
      av_request_reset('Gray.M@Example.Test', '0971013108');
      av_request_reset('graym', '0971013108');
      $open = 0; $strays = 0;
      foreach (av_resets_load() as $r) {
        if (($r['status'] ?? '') !== 'open') continue;
        if (($r['username'] ?? '') === 'graym') $open++;
        else $strays++;
      }
      check($strays === 0, 'no request may be filed under the email address itself');
      check($open === 3, 'both spellings share one cap of three, got ' . $open);

      echo "checks=$checks\\n";
    `);

    const r = spawnSync(php, ['test.php'], { cwd: dir, encoding: 'utf8' });
    assert.equal(r.status, 0, (r.stderr || '') + (r.stdout || ''));
    assert.match(r.stdout, /checks=\d+/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
