/* The front door, for people who are not us.
 *
 * Two complaints: they cannot log in, and they cannot get a password
 * accepted. Both are about what the page tells them, not about the rules.
 *
 *   The box said "Username", and the account's email is what they remember,
 *   because that is where every message we send them goes.
 *
 *   The password box said "At least 10 characters" and then, on submit,
 *   the server might answer "that password is just a short word repeated"
 *   or "must not contain your username" — rules the page never mentioned.
 *   Being refused for a reason you were not told is the thing that makes
 *   people give up, and they cannot see what they typed to work it out.
 *
 * The rules themselves do not move: ten characters, no forced mixture of
 * letters and digits. NIST SP 800-63B asks for a blocklist and a length
 * floor and advises against composition rules, which is what this already
 * does — the fix is saying so before somebody guesses.
 *
 * The one thing to be careful about: the page now checks as you type, and
 * a second copy of the rules would drift from the server's. There is one
 * list, av_password_rules(), and the page is built from it.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const php = process.env.AVESTA_TEST_PHP || 'php';
const hasPhp = spawnSync(php, ['-v']).status === 0;
const src = readFileSync('login.php', 'utf8');

/* Slice between two markers, with the end looked for *after* the start.
 * A plain indexOf for the end finds the CSS comments near the top of this
 * file, which sit before the forms and silently give back nothing. */
function between(start, end) {
  const a = src.indexOf(start);
  assert.notEqual(a, -1, `could not find ${start}`);
  const b = src.indexOf(end, a + start.length);
  assert.ok(b > a, `could not find ${end} after ${start}`);
  return src.slice(a, b);
}
const auth = readFileSync('auth.php', 'utf8');

test('the sign-in box asks for either thing you might remember', () => {
  const form = between('value="in"', 'Forgotten your password?');
  assert.match(form, /Email or username/i,
    'the label should say an email address works, now that it does');
  assert.doesNotMatch(form, /<label for="in_username">Username<\/label>/,
    'the bare "Username" label is what sent people away');
});

test('you can see the password you are typing', () => {
  /* Typing a ten-character phrase blind, twice, on a phone keyboard is its
   * own reason to give up. */
  for (const id of ['in_password', 'up_password']) {
    assert.match(src, new RegExp(`data-av-reveal-for="${id}"`),
      `${id} should have a show/hide control`);
  }
});

test('the password rules are stated before anyone has to guess them', () => {
  const signup = between('value="up"', 'Already have one?');
  assert.match(signup, /id="up_password_help"/,
    'the password field should carry live guidance, not just a static hint');
  assert.match(signup, /aria-describedby="[^"]*up_password_help/,
    'and a screen reader should be given it too');
  assert.match(signup, /aria-live/,
    'the guidance changes as they type, so it has to be announced');
});

test('there is one list of rules, and the page is built from it', () => {
  assert.match(auth, /function av_password_rules\(/,
    'the rules should be data the validator and the page share');

  /* The real risk: the page saying a password is fine when the server will
   * refuse it. That can only happen if somebody writes the list out twice. */
  const common = src.match(/av_password_rules\(\)/g) || [];
  assert.ok(common.length >= 1, 'login.php should read the rules rather than restate them');
  assert.doesNotMatch(src, /'passw0rd'|"passw0rd"/,
    'the blocked-words list must not be copied into the page');
});

test('THE ONE THAT MATTERS: the page never approves what the server refuses',
  { skip: !hasPhp }, () => {
  /* A green tick followed by a refusal is worse than no tick at all, and
     that is exactly what a second copy of the rules drifting would produce.
     So this runs the page's own checker against the server's, over the
     cases that actually differ between them. */
  const rules = JSON.parse(execFileSync(php, ['-r',
    "require 'auth.php'; echo json_encode(av_password_rules());"], { encoding: 'utf8' }));
  assert.ok(rules.min >= 10, 'the floor stays at ten characters');
  assert.ok(Array.isArray(rules.common) && rules.common.length > 0, 'the blocklist should travel');

  // The page's checker, lifted out of the page and run here.
  const body = between('function size(p) {', 'var pw   = document.getElementById');
  const check = new Function('RULES', body + '\n return problem;')(rules);

  const corpus = [
    'short', 'nineteenc', 'exactlyten', 'River-kalulushi-7',
    'graymphrase1', 'GRAYMphrase1', 'graym12345678',
    'abababababab', 'abcabcabcabc', 'aaaaaaaaaaaa',
    'avesta1234567', 'my-password-99', 'qwertyuiop12',
    'Ndaumfwa-pâté-77', 'é'.repeat(120), 'x'.repeat(201), 'x'.repeat(150),
    'Chipata-mushroom-rain', 'zambia123456',
  ];

  const verdicts = JSON.parse(execFileSync(php, ['-r',
    "require 'auth.php'; $out=[];"
    + " foreach (json_decode($argv[1], true) as $p) $out[] = av_password_problem($p, 'graym');"
    + " echo json_encode($out);", '--', JSON.stringify(corpus)], { encoding: 'utf8' }));

  corpus.forEach((p, i) => {
    const serverAccepts = verdicts[i] === null;
    const seen = check(p, 'graym');
    const pageAccepts = seen !== null && seen[0] === true;

    assert.equal(pageAccepts, serverAccepts,
      `"${p.length > 30 ? p.slice(0, 27) + '…' : p}": the page says `
      + `${pageAccepts ? 'fine' : 'no'} and the server says `
      + `${serverAccepts ? 'fine' : 'no (' + verdicts[i] + ')'}`);
  });
});
