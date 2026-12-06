<?php
require_once __DIR__ . '/asset-version.php';
require_once __DIR__ . '/asset-bundles.php';
require_once __DIR__ . '/auth.php';
av_session_start();

// Already signed in? Go where you were headed.
if (av_user() !== null && !isset($_GET['change']) && ($_POST['do'] ?? '') !== 'chpw') {
    $next = $_GET['next'] ?? 'index.php';
    if (!preg_match('#^/?[A-Za-z0-9._/-]*$#', $next)) $next = 'index.php';
    header('Location: ' . $next);
    exit;
}

$error = '';
$notice = '';
$mode = ($_GET['mode'] ?? 'in') === 'up' && ALLOW_SELF_SIGNUP ? 'up' : 'in';
if (isset($_GET['forgot'])) $mode = 'forgot';
if (isset($_GET['change']) || ($_POST['do'] ?? '') === 'chpw') $mode = 'chpw';
$next = $_GET['next'] ?? '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $do = $_POST['do'] ?? 'in';

    // ── I have forgotten my password ────────────────────────────────────────
    if ($do === 'forgot') {
        $mode = 'forgot';
        $u  = (string) ($_POST['username'] ?? '');
        $ph = (string) ($_POST['phone'] ?? '');
        if (trim($u) === '' || strlen(preg_replace('/[^0-9]/', '', $ph)) < 9) {
            $error = 'Enter your email or username, and the phone number on your account.';
        } else {
            av_request_reset($u, $ph);
            // The same answer either way: "no such user" would tell a stranger
            // which usernames are real.
            $notice = 'Thank you. If that account exists, the office has been told. Call '
                    . '0769 974 200 and we will confirm who you are and give you a temporary password.';
            $mode = 'in';
        }
    }

    // ── Setting a new password ──────────────────────────────────────────────
    elseif ($do === 'chpw') {
        $mode = 'chpw';
        $me = av_user();
        if ($me === null) {
            $error = 'Please sign in first.';
            $mode  = 'in';
        } else {
            $p1  = (string) ($_POST['password'] ?? '');
            $p2  = (string) ($_POST['password2'] ?? '');
            $row = av_find_user($me['username']);
            if (!$row || !password_verify((string) ($_POST['current'] ?? ''), $row['pass_hash'])) {
                $error = 'Your current password is not correct.';
            } elseif ($p1 !== $p2) {
                $error = 'The two new passwords do not match.';
            } else {
                $r = av_set_password($me['id'], $p1);
                if (!$r['ok']) {
                    $error = $r['error'];
                } else {
                    av_audit('user.password_changed', $me['id'], ['by' => 'self']);
                    av_clear_must_change($me['id']);
                    $_SESSION['account_notice'] = 'Password updated successfully. Use your new password the next time you sign in.';
                    header('Location: index.php');
                    exit;
                }
            }
        }
    }

    elseif ($do === 'up' && ALLOW_SELF_SIGNUP) {
        $mode = 'up';
        $p1 = (string) ($_POST['password'] ?? '');
        $p2 = (string) ($_POST['password2'] ?? '');
        if ($p1 !== $p2) {
            $error = 'The two passwords do not match.';
        } else {
            $r = av_create_user((string) ($_POST['username'] ?? ''), $p1,
                                (string) ($_POST['name'] ?? ''), 'borrower', (string) ($_POST['email'] ?? ''));
            if (!$r['ok']) {
                $error = $r['error'];
            } else {
                av_audit('user.self_registered', $r['user']['username']);
                $li = av_login((string) $_POST['username'], $p1);
                if ($li['ok']) { header('Location: ' . (trim((string) ($_POST['email'] ?? '')) !== '' ? 'recovery.php?setup=1' : 'index.php')); exit; }
                $notice = 'Account created successfully. You can now sign in with your new password.';
                $mode = 'in';
            }
        }
    } else {
        $r = av_login((string) ($_POST['username'] ?? ''), (string) ($_POST['password'] ?? ''));
        if ($r['ok']) {
            $to = (string) ($_POST['next'] ?? '');
            if ($to === '' || !preg_match('#^/?[A-Za-z0-9._/-]*$#', $to)) {
                /* av_home_for() in auth.php, so the header and this agree.
                 *
                 * A borrower used to be sent to index.php here — the public
                 * marketing page, which looks exactly the same signed in as
                 * out and links nowhere near their account. They would sign
                 * in, see no change at all, and reasonably conclude it had
                 * not worked. Their profile is account.php. */
                $to = av_home_for((string) $r['user']['role']);
            }
            header('Location: ' . $to);
            exit;
        }
        $error = $r['error'];
    }
}

$hasUsers = count(av_load_users()) > 0;
?><!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<?= av_bundle_css('account-head') ?>
<?= av_bundle_js('account-head') ?>
<meta name="robots" content="noindex,nofollow">
<title>Sign in — Avesta Enterprises</title>
<style>
:root{
  --navy:#163E33; --navy-2:#1F5344; --ink:#12241E;
  --gold:#D98E3B; --gold-deep:#96591A; --gold-light:#E9B06A;
  /* #B26F26 until 29 November, which is 4.04:1 on white — under the 4.5
     AA floor, and used for the "Forgotten your password?" link. #96591A is
     the shade legal.php already uses, so this also stops the two pages
     disagreeing about what the deep gold is. */
  --cream:#F7F3EC; --paper:#FFFFFF; --line:#E3DED4;
  --muted:#66766F; --danger:#C0392B; --danger-wash:#FBEAE8;
  --ok:#1E7A4C; --ok-wash:#E8F4EE;
}
*{box-sizing:border-box;margin:0;padding:0}
body{
  font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;
  background:var(--navy);
  background-image:
    radial-gradient(90% 55% at 50% 0%, var(--navy-2) 0%, var(--navy) 62%);
  color:var(--ink);min-height:100vh;display:flex;align-items:center;justify-content:center;
  padding:28px 18px calc(28px + env(safe-area-inset-bottom));line-height:1.5;
}
.wrap{width:100%;max-width:410px}
.brand{text-align:center;margin-bottom:22px}
.mark{
  width:58px;height:58px;border-radius:15px;margin:0 auto 14px;
  background:linear-gradient(145deg,var(--gold-light),var(--gold-deep));
  display:grid;place-items:center;font-weight:800;font-size:23px;color:var(--navy);
  box-shadow:0 8px 22px rgba(0,0,0,.28);letter-spacing:-.5px;
}
.brand h1{font-size:19px;font-weight:700;color:#fff;letter-spacing:-.2px}
.brand p{font-size:12px;color:rgba(255,255,255,.62);margin-top:4px}
.card{
  background:var(--paper);border-radius:16px;padding:26px 24px 22px;
  box-shadow:0 18px 44px rgba(0,0,0,.3);border-top:3px solid var(--gold);
}
h2{font-size:clamp(28px,8vw,42px);line-height:1.05;letter-spacing:-.04em;font-weight:800;color:var(--ink);margin:4px 0 12px}.account-kicker{font-size:10px;font-weight:800;letter-spacing:.28em;text-transform:uppercase;color:var(--gold-deep);margin-bottom:14px}
.sub{font-size:12.5px;color:var(--muted);margin-bottom:20px}
label{display:block;font-size:10px;font-weight:700;letter-spacing:.8px;
  text-transform:uppercase;color:var(--muted);margin-bottom:6px}
input{
  width:100%;padding:12px 13px;border:1.5px solid var(--line);border-radius:9px;
  font-size:15px;color:var(--ink);background:var(--paper);font-family:inherit;
  margin-bottom:15px;
}
input:focus{outline:none;border-color:var(--gold);box-shadow:0 0 0 3px rgba(217,142,59,.16)}
button.go{
  width:100%;padding:13px;border:none;border-radius:9px;cursor:pointer;
  background:var(--navy);color:var(--gold-light);font-size:14px;font-weight:700;
  letter-spacing:.3px;font-family:inherit;transition:background .15s;
}
button.go:hover{background:var(--navy-2)}
.msg{
  padding:11px 13px;border-radius:9px;font-size:12.5px;margin-bottom:16px;line-height:1.5;
}
.msg.bad{background:var(--danger-wash);color:var(--danger);border-left:3px solid var(--danger)}
.msg.good{background:var(--ok-wash);color:var(--ok);border-left:3px solid var(--ok)}
.msg.info{background:var(--cream);color:var(--navy);border-left:3px solid var(--gold)}
.alt{text-align:center;font-size:12.5px;color:var(--muted);margin-top:18px;
  padding-top:16px;border-top:1px solid var(--line)}
/* "Forgotten your password?" and "Create an account" are the two ways out of
   a sign-in that is not working, and they were 15px tall — under the 24px
   WCAG 2.5.8 floor, on the page where a frustrated person is tapping hardest.
   Padded rather than enlarged, so the card keeps its proportions. */
.alt a{display:inline-flex;align-items:center;min-height:24px;padding:3px 6px;margin:0 -6px;color:var(--gold-deep);font-weight:700;text-decoration:none}
.alt a:hover{text-decoration:underline}
.hint{font-size:11px;color:var(--muted);margin:-9px 0 15px}
.foot{text-align:center;font-size:11px;color:rgba(255,255,255,.45);margin-top:20px;line-height:1.6}
/* Privacy · Terms · Complaints sits as its own row, not inside a sentence, so
   the inline exemption does not apply to it. */
.foot a{display:inline-flex;align-items:center;min-height:24px;padding:3px 5px;margin:0 -2px;color:rgba(255,255,255,.72)}
@media(prefers-reduced-motion:reduce){*{transition:none!important}}
.pw-wrap{position:relative;display:block}
.pw-wrap input{width:100%;padding-right:72px}
.pw-reveal{
  position:absolute;top:0;right:6px;height:100%;
  padding:0 10px;min-width:58px;
  border:0;background:none;cursor:pointer;
  font:inherit;font-size:12px;font-weight:600;
  color:var(--muted);
}
.pw-reveal:hover{text-decoration:underline}
.pw-reveal:focus-visible{outline:2px solid currentColor;outline-offset:-2px;border-radius:4px}
.hint.pw-ok{color:#1d7a4c}
.hint.pw-no{color:#b4402e}
</style>
<link rel="manifest" href="manifest.json">
<meta name="theme-color" content="#163E33">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="Avesta">
<link rel="apple-touch-icon" href="icons/apple-touch-icon.png">
<link rel="icon" href="icons/icon-192.png" sizes="192x192">
<?= av_bundle_css('account-tail') ?>
</head>
<body>
<main class="wrap" id="main">

  <div class="brand">
    <div class="mark">AE</div>
    <h1>Avesta Enterprises</h1>
    <p>Lending &amp; IT Consulting &middot; Across Zambia</p>
  </div>

  <div class="card">
    <?php if (!$hasUsers): ?>
      <div class="msg info">
        <strong>No accounts yet.</strong><br>
        Open <code>setup.php</code> once to create the first administrator.
      </div>
    <?php endif; ?>

    <?php if ($error): ?><div class="msg bad"><?= htmlspecialchars($error) ?></div><?php endif; ?>
    <?php if ($notice): ?><div class="msg good"><?= htmlspecialchars($notice) ?></div><?php endif; ?>

    <?php if ($mode === 'up'): ?>
      <p class="account-kicker">Account</p><h2>Create account</h2>
      <p class="sub">You&rsquo;ll use this to apply and to follow your application.</p>
      <form method="post" autocomplete="on">
        <input type="hidden" name="do" value="up">
        <label for="up_name">Full name</label>
        <input type="text" id="up_name" name="name" required autocomplete="name"
               value="<?= htmlspecialchars($_POST['name'] ?? '') ?>">
        <label for="up_username">Username</label>
        <input type="text" id="up_username" name="username" required autocomplete="username"
               value="<?= htmlspecialchars($_POST['username'] ?? '') ?>">
        <p class="hint">3&ndash;32 characters. Letters, numbers, dot, dash or underscore.</p>
        <label for="up_email">Email address</label>
        <input type="email" id="up_email" name="email" autocomplete="email" value="<?= htmlspecialchars($_POST['email'] ?? '') ?>">
        <p class="hint">You can sign in with this instead of your username, and it is how you
           reset a forgotten password. One address per account. Leave it blank if you have none.</p>
        <label for="up_password">Password</label>
        <div class="pw-wrap">
          <input type="password" id="up_password" name="password" required
                 autocomplete="new-password" minlength="<?= (int) av_password_rules()['min'] ?>"
                 aria-describedby="up_password_help">
          <button type="button" class="pw-reveal" data-av-reveal-for="up_password"
                  aria-controls="up_password" aria-pressed="false">Show</button>
        </div>
        <p class="hint" id="up_password_help" aria-live="polite">At least
           <?= (int) av_password_rules()['min'] ?> characters. A short phrase works well.</p>
        <label for="up_password2">Repeat password</label>
        <div class="pw-wrap">
          <input type="password" id="up_password2" name="password2" required autocomplete="new-password"
                 aria-describedby="up_password2_help">
          <button type="button" class="pw-reveal" data-av-reveal-for="up_password2"
                  aria-controls="up_password2" aria-pressed="false">Show</button>
        </div>
        <p class="hint" id="up_password2_help" aria-live="polite"></p>
        <button class="go" type="submit">Create account</button>
      </form>
      <div class="alt">Already have one? <a href="login.php">Sign in</a></div>

    <?php elseif ($mode === 'forgot'): ?>
      <p class="account-kicker">Account</p><h2>Forgot password</h2>
      <p class="sub">Use a verified recovery email, or ask the office for help.</p>
      <p class="msg info"><a href="recovery.php">Reset with an email code</a><br>For accounts with a verified email address.</p>
      <h2>Ask an administrator for help</h2>
      <form method="post" autocomplete="on">
        <input type="hidden" name="do" value="forgot">
        <label for="fg_username">Email or username</label>
        <input type="text" id="fg_username" name="username" required autocapitalize="none"
               autocomplete="username" inputmode="email" autofocus>
        <label for="fg_phone">Phone number on your account</label>
        <input type="tel" id="fg_phone" name="phone" required inputmode="tel" autocomplete="tel">
        <button class="go" type="submit">Send request</button>
      </form>
      <div class="alt">
        If email recovery fails or you have no verified email, the office can confirm your identity
        and give you a temporary password to change at your next sign-in.
      </div>
      <div class="alt"><a href="login.php">Back to sign in</a></div>

    <?php elseif ($mode === 'chpw'): ?>
      <p class="account-kicker">Account</p><h2>Create new password</h2>
      <p class="sub">
        <?= !empty($_SESSION['must_change'])
            ? 'You signed in with a temporary password. Please set your own now.'
            : 'Change the password on your account.' ?>
      </p>
      <form method="post" autocomplete="on">
        <input type="hidden" name="do" value="chpw">
        <label for="cp_current">Current password</label>
        <input type="password" id="cp_current" name="current" required
               autocomplete="current-password" autofocus>
        <label for="cp_password">New password</label>
        <input type="password" id="cp_password" name="password" required autocomplete="new-password">
        <label for="cp_password2">New password again</label>
        <input type="password" id="cp_password2" name="password2" required autocomplete="new-password">
        <button class="go" type="submit">Save new password</button>
      </form>
      <?php if (empty($_SESSION['must_change'])): ?>
        <div class="alt"><a href="index.php">Back to the site</a></div>
      <?php else: ?>
        <div class="alt"><a href="logout.php">Sign out instead</a></div>
      <?php endif; ?>

    <?php else: ?>
      <p class="account-kicker">Account</p><h2>Sign in</h2>
      <p class="sub">This site is private. Please sign in to continue.</p>
      <form method="post" autocomplete="on">
        <input type="hidden" name="do" value="in">
        <input type="hidden" name="next" value="<?= htmlspecialchars($next) ?>">
        <label for="in_username">Email or username</label>
        <input type="text" id="in_username" name="username" required autocomplete="username"
               autocapitalize="none" autofocus inputmode="email"
               value="<?= htmlspecialchars($_POST['username'] ?? '') ?>">
        <p class="hint">Whichever you remember. The address we send your messages to works.</p>
        <label for="in_password">Password</label>
        <div class="pw-wrap">
          <input type="password" id="in_password" name="password" required autocomplete="current-password">
          <button type="button" class="pw-reveal" data-av-reveal-for="in_password"
                  aria-controls="in_password" aria-pressed="false">Show</button>
        </div>
        <button class="go" type="submit">Sign in</button>
      </form>
      <div class="alt"><a href="login.php?forgot=1">Forgotten your password?</a></div>
      <?php if (ALLOW_SELF_SIGNUP): ?>
        <div class="alt">New here? <a href="login.php?mode=up">Create an account</a></div>
      <?php endif; ?>
    <?php endif; ?>
  </div>

  <p class="foot">
    Here for <a href="it.php">IT services</a>? That office needs no account.<br>
    Your details are held under Zambia&rsquo;s Data Protection Act.<br><a href="legal.php?p=privacy">Privacy</a> &middot; <a href="legal.php?p=terms">Terms</a> &middot; <a href="legal.php?p=complaints">Complaints</a><br>
    Trouble signing in? <a href="https://wa.me/260769974200">Message us on WhatsApp</a>
  </p>
</main>
<script>
/* Install-to-home-screen.
 *
 * The service worker only caches icons and the manifest — never a page and
 * never api.php, because every page here is rendered for a signed-in person
 * (see sw.js). The app installs and opens instantly; the data always comes
 * fresh from the server.
 *
 * Needs HTTPS. On plain http the browser ignores all of this, which is the
 * correct behaviour and costs nothing.
 */
(function () {
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function () {});
    });
  }

  // Android fires this instead of showing its own prompt. Hold it, offer our
  // own button, and use it when they tap.
  var waiting = null;
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    waiting = e;
    document.documentElement.setAttribute('data-installable', 'yes');
    var b = document.getElementById('install-app');
    if (b) b.hidden = false;
  });

  window.addEventListener('DOMContentLoaded', function () {
    var b = document.getElementById('install-app');
    if (!b) return;

    // Already installed, or opened from the home screen: nothing to offer.
    var standalone = window.matchMedia && window.matchMedia('(display-mode: standalone)').matches;
    if (standalone || navigator.standalone) { b.remove(); return; }

    b.addEventListener('click', async function () {
      if (waiting) {
        waiting.prompt();
        var res = await waiting.userChoice;
        waiting = null;
        if (res && res.outcome === 'accepted') {
          b.hidden = true;
          if (window.avToast) avToast('Avesta added to your home screen.', 'ok');
        }
        return;
      }
      // iPhone has no install prompt — Safari requires the Share menu, so say so.
      var ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
      var how = ios
        ? 'Tap the Share button at the bottom of Safari, then "Add to Home Screen".'
        : 'Open your browser menu and choose "Install app" or "Add to Home screen".';
      if (window.avToast) avToast(how, 'info', { duration: 9000 });
      else alert(how);
    });
  });

  window.addEventListener('appinstalled', function () {
    var b = document.getElementById('install-app');
    if (b) b.hidden = true;
  });
})();
</script>
<script>
/* Say what is wrong while they type, not after they submit.
 *
 * The rules come from av_password_rules() in auth.php, the same list the
 * server validates against, so this cannot quietly approve something that
 * is about to be refused. Every check below has a counterpart there; the
 * server stays the authority and this is only here to stop people being
 * turned away by a rule nobody showed them. */
(function () {
  var RULES = <?= json_encode(av_password_rules(), JSON_UNESCAPED_SLASHES) ?>;

  document.querySelectorAll('.pw-reveal').forEach(function (btn) {
    var field = document.getElementById(btn.dataset.avRevealFor);
    if (!field) return;
    btn.addEventListener('click', function () {
      var shown = field.type === 'text';
      field.type = shown ? 'password' : 'text';
      btn.textContent = shown ? 'Show' : 'Hide';
      btn.setAttribute('aria-pressed', String(!shown));
      field.focus();
    });
  });

  /* PHP's strlen counts bytes and JavaScript's .length counts UTF-16 units,
     so "Ndaumfwa-pâté-77" is shorter here than it is there. Under the floor
     that only makes this stricter, which is harmless; against the ceiling it
     would approve a 200-character password the server then refuses for being
     400 bytes. Count bytes, as the server does. */
  function size(p) {
    try { return new TextEncoder().encode(p).length; } catch (e) { return p.length; }
  }

  function problem(p, username) {
    if (!p) return null;                                  // nothing typed yet
    var n = size(p);
    if (n < RULES.min) {
      var short = RULES.min - n;
      return [false, short + ' more character' + (short === 1 ? '' : 's') + ' to go.'];
    }
    if (n > RULES.max) return [false, 'That is too long.'];

    var low = p.toLowerCase();
    if (username) {
      var stem = username.toLowerCase().replace(/[0-9]+$/, '');
      var names = username.toLowerCase() === stem ? [stem] : [username.toLowerCase(), stem];
      for (var i = 0; i < names.length; i++) {
        if (names[i].length >= 3 && low.indexOf(names[i]) !== -1) {
          return [false, 'Leave your username out of it.'];
        }
      }
    }
    for (var len = 2; len <= 8; len++) {
      if (p.length >= len * 2 && p.length % len === 0) {
        if (p.slice(0, len).repeat(p.length / len) === p) {
          return [false, 'That is one short word repeated. A phrase is stronger.'];
        }
      }
    }
    for (var c = 0; c < RULES.common.length; c++) {
      if (low === RULES.common[c] || low.indexOf(RULES.common[c]) !== -1) {
        return [false, 'That one is too easy to guess.'];
      }
    }
    if (/^(.)\1+$/.test(p)) return [false, 'That one is too easy to guess.'];
    return [true, 'That will do nicely.'];
  }

  var pw   = document.getElementById('up_password');
  var pw2  = document.getElementById('up_password2');
  var help = document.getElementById('up_password_help');
  var help2 = document.getElementById('up_password2_help');
  var user = document.getElementById('up_username');
  if (!pw || !help) return;

  var resting = help.textContent;
  function review() {
    var verdict = problem(pw.value, user ? user.value.trim() : '');
    help.classList.remove('pw-ok', 'pw-no');
    if (!verdict) { help.textContent = resting; return; }
    help.textContent = verdict[1];
    help.classList.add(verdict[0] ? 'pw-ok' : 'pw-no');
  }
  function compare() {
    if (!pw2 || !help2) return;
    help2.classList.remove('pw-ok', 'pw-no');
    if (!pw2.value) { help2.textContent = ''; return; }
    var same = pw2.value === pw.value;
    help2.textContent = same ? 'Both match.' : 'These two do not match yet.';
    help2.classList.add(same ? 'pw-ok' : 'pw-no');
  }
  pw.addEventListener('input', function () { review(); compare(); });
  if (user) user.addEventListener('input', review);
  if (pw2) pw2.addEventListener('input', compare);
})();
</script>
</body>
</html>
