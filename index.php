<?php
require_once __DIR__ . '/asset-version.php';
require_once __DIR__ . '/asset-bundles.php';

/* Which prerendered page and critical stylesheet this request wants.
 *
 * Settled here, before anything is written, because the <head> needs the
 * critical CSS and the <body> needs the page, and they must agree: the
 * first screen's rules inlined for one route with another route's markup
 * under them is worse than no inlining at all.
 *
 * A fixed list. The query parameter never reaches the filesystem as a path. */
$av_routes = [
    '' => 'home', 'lending' => 'lending', 'how-it-works' => 'how-it-works',
    'calculator' => 'calculator', 'about' => 'about', 'contact' => 'contact',
    'it' => 'it', 'currency' => 'currency',
];
$av_page  = (string) ($_GET['page'] ?? '');
$av_route = $av_routes[$av_page] ?? '';
require_once __DIR__ . '/share-tags.php';
// Public presentation; existing PHP account and loan workflows remain authoritative.
require_once __DIR__ . '/auth.php';
// Public: this is the front door, and the page a search engine lands on.
$me = av_user();
// Embed only the same public data already available as static JSON. Rendering
// should not wait for another mobile-network round trip after the HTML loads.
$public_data = json_encode([
    'services' => json_decode(file_get_contents(__DIR__ . '/assets/avesta/services.json'), true),
    'help' => json_decode(file_get_contents(__DIR__ . '/assets/avesta/help.json'), true),
    // Same reason as 'updates' below: start() reads this block and returns,
    // so a file wired only into the fetch fallback never reaches the page.
    'serviceGroups' => json_decode(file_get_contents(__DIR__ . '/assets/avesta/service-groups.json'), true),
    // Inlined here rather than fetched: start() reads this block and returns
    // before it ever reaches the static-JSON fallback, so anything added only
    // to that fallback silently never appears.
    'updates' => json_decode(@file_get_contents(__DIR__ . '/assets/avesta/updates.json') ?: 'null', true)
], JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT);

header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: no-store, private');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: same-origin');
?><!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<?php /* Eight stylesheets and four scripts, served as one of each.
     Measured cold on a phone before this change: 22 requests, first paint at
     1284ms. The same page warm: 252ms. Six times faster on the same
     connection and the same markup, so the wait was the round trips and not
     the bytes — responsive.css alone took 1160ms to deliver 2KB.
     The parts and their order are in asset-bundles.php. */ ?>
<?php
/* The first screen's rules in the document, the rest fetched without
   blocking. Only safe because the route's own critical file exists; if it
   does not, av_bundle_css_async() goes back to a blocking link rather than
   let the page paint unstyled. */
$av_crit = $av_route === '' ? '' : av_critical_css($av_route);
echo $av_crit;
echo $av_crit === '' ? av_bundle_css('home') : av_bundle_css_async('home');
?>
<?= av_bundle_js('home') ?>
<?php /* Title, description, canonical, preview card and structured data, all
     server-side: WhatsApp and the other preview fetchers never run the scripts. */
   av_share_head(av_share_key_from_query(), true); ?>
<meta name="robots" content="index,follow">
<meta name="theme-color" content="#163E33">
<link rel="icon" href="/icons/icon-192.png"><link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">
<?php /* The two faces the first screen needs, fetched alongside the stylesheet
     rather than after the browser has parsed it. The italic is left out on
     purpose: it is one line of the heading, and swapping it in a moment late
     costs less than holding up the rest. crossorigin is required on a font
     preload even from our own server, or it is fetched twice. */ ?>
<link rel="preload" as="font" type="font/woff2" crossorigin href="/assets/avesta/fonts/manrope.woff2">
<link rel="preload" as="font" type="font/woff2" crossorigin href="/assets/avesta/fonts/fraunces-normal.woff2">
<?php /* ES modules, with their own imports: these cannot be concatenated into
     the classic bundle above and stay their own requests.

     app.js imports domain.js, so without this the browser cannot know
     domain.js exists until app.js has finished downloading — two round trips
     in sequence on the critical path. The href has to match the import
     specifier byte for byte, version string included, or the browser fetches
     the file twice; scripts/check-import-versions.mjs holds them equal. */ ?>
<link rel="modulepreload" href="<?= av_asset('/assets/avesta/domain.js') ?>">
<script type="module" src="<?= av_asset('/assets/avesta/app.js') ?>"></script>
<script type="module" src="<?= av_asset('/assets/avesta/assistant.js') ?>"></script>
<link rel="manifest" href="/manifest.json">
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header class="header">
 <?php /* Contact above the fold on every page, the way the Zambian banks do
      it. These details were previously only on the contact page, which is a
      click away from somebody standing in a queue with a question. Real
      numbers only — nothing here is a claim. */ ?>
 <div class="utility-bar">
  <div class="utility-inner">
   <span class="utility-hours">Mon–Sat, 08:00–17:00 · Kansenshi, Ndola</span>
   <?php /* The two numbers and the mailbox used to sit here, on every page.
      Gray asked for them off on 13 December: four contact items strung along
      the top of every page read as clutter, and one of those numbers is his
      own. They have not left the site — the footer carries all three and so
      does /contact, which is where somebody goes to look for them on purpose
      rather than having them follow the page around. WhatsApp stays: it is
      one tap, it shows no number, and it is how most people here would
      rather start. */ ?>
   <span class="utility-links">
    <a href="https://wa.me/260971013108" target="_blank" rel="noopener noreferrer"><span aria-hidden="true">💬</span> Message us on WhatsApp</a>
   </span>
  </div>
 </div>
 <div class="header-inner">
  <a class="brand" href="/" aria-label="Avesta Enterprises home"><span class="brand-mark">AE<span></span></span><span>AVESTA<small>ENTERPRISES</small></span></a>
  <nav class="desktop-nav" aria-label="Main navigation">
   <a href="/index.php?page=lending" data-nav="lending">Lending</a><a href="/index.php?page=it" data-nav="it">IT Consulting</a><a href="/index.php?page=about" data-nav="about">About Avesta</a><a href="/index.php?page=contact" data-nav="contact">Contact</a>
  </nav>
  <div class="header-actions"><?php
  /* Who is signed in, and the way back to their own page.
   *
   * $me was read on line 24 and then never used, so this header invited a
   * signed-in borrower to "Sign in / Portal" and offered no link to
   * account.php anywhere on the public site. Signing in changed nothing a
   * visitor could see, which is why it was reported as not working.
   *
   * av_home_for() is the same mapping login.php redirects with, so the
   * header can never point somewhere the sign-in would not have. */
  if ($me) {
      $av_first = trim(explode(' ', trim((string) ($me['name'] ?? '')))[0]);
      if ($av_first === '') $av_first = (string) ($me['username'] ?? 'your account');
      $av_home = av_home_for((string) ($me['role'] ?? ''));
      ?><a href="/<?= htmlspecialchars($av_home, ENT_QUOTES) ?>" class="portal-link account-link">My account<span class="account-who"><?= htmlspecialchars($av_first, ENT_QUOTES) ?></span></a><a href="/logout.php" class="portal-link signout-link">Sign out</a><?php
  } else {
      ?><a href="/login.php" class="portal-link">Sign in / Portal</a><?php
  }
  ?><a class="button small" href="/apply.php">Apply for a loan</a><button class="menu-toggle" type="button" aria-expanded="false" aria-controls="mobile-nav" aria-label="Open navigation"><span></span><span></span></button></div>
 </div>
 <nav id="mobile-nav" class="mobile-nav" aria-label="Mobile navigation" hidden><a href="/">Home</a><a href="/index.php?page=lending">Lending</a><a href="/index.php?page=how-it-works">How it works</a><a href="/index.php?page=calculator">Loan calculator</a><a href="/index.php?page=currency">Currency converter</a><a href="/apply.php">Loan application</a><a href="/index.php?page=it">IT Consulting</a><a href="/index.php?page=about">About Avesta</a><a href="/index.php?page=contact">Contact</a><?php
 /* The same choice in the phone menu. Leaving this one as "Sign in" was how
    a signed-in borrower on a phone — which is most of them — would still
    have had no route to their account. */
 if ($me) {
     ?><a href="/<?= htmlspecialchars(av_home_for((string) ($me['role'] ?? '')), ENT_QUOTES) ?>">My account</a><a href="/logout.php">Sign out</a><?php
 } else {
     ?><a href="/login.php">Sign in / Portal</a><?php
 }
 ?></nav>
</header>
<div id="subnav"></div>
<?php /* What is on screen until the router runs, and all there is if it
     never does. Two of these links used to be wrong in a way that only bit
     the people relying on them: "Lending" went to the applicant portal while
     the identically-labelled link in the nav went to the lending page, and
     "IT support" redirected to /index.php?page=it — a page that needs the
     very script that has not loaded, so it landed the visitor back here.
     Everything below is server-rendered and works with no script at all. */ ?>
<main id="main" tabindex="-1"><?php
/* The page's own words, written here rather than waiting for JavaScript.
 *
 * Measured on the live site at phone width: the HTML arrived at 843ms and
 * the visitor could read nothing until 2041ms, because every sentence came
 * from app.js building it into main.innerHTML. On a poor connection that
 * wait was 2015ms. Without JavaScript the page served 164 words.
 *
 * scripts/build-prerender.mjs runs the real app.js in a browser and keeps
 * what it produced, so there is still one copy of this content and not a
 * second one rewritten in PHP. render() replaces it with the identical
 * markup once app.js arrives.
 *
 * The route is matched against a fixed list; it never reaches the
 * filesystem as a path. */
$av_file = $av_route === '' ? '' : __DIR__ . '/prerendered/' . $av_route . '.html';

if ($av_file !== '' && is_file($av_file)) {
    readfile($av_file);
} else {
    // No prerender for this route: the old fallback, which is still correct,
    // just slower to say anything.
    ?><div class="loading">Welcome to Avesta Enterprises. <a href="/legal.php?p=rates">Rates &amp; fees</a> &middot; <a href="/loans.php">Lending portal</a> &middot; <a href="/downloads.php">Software downloads</a> &middot; <a href="/login.php">Sign in</a><br>Lending <a href="tel:+260971013108">0971 013 108</a> &middot; IT <a href="tel:+260769974200">0769 974 200</a></div><?php
}
?></main>
<footer class="footer">
 <div class="wrap footer-grid"><div><a class="brand" href="/"><span class="brand-mark">AE<span></span></span><span>AVESTA<small>ENTERPRISES</small></span></a><p>Finance when you need it.<br>Technology that keeps you moving.</p><span class="footer-note">Kansenshi, Ndola · Serving Zambia</span></div><div class="footer-group"><h2><button type="button" class="compact-toggle footer-toggle" data-compact-toggle aria-expanded="true" aria-controls="footer-section-0"><svg class="footer-section-icon" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9"/><path d="m16 8-2.5 5.5L8 16l2.5-5.5L16 8Z"/></svg><span>Explore</span><span class="compact-sign" aria-hidden="true">−</span></button></h2><div class="footer-details" id="footer-section-0"><a href="/index.php?page=lending">Avesta Lending</a><a href="/index.php?page=calculator">Loan calculator</a><a href="/index.php?page=it">Avesta Consulting</a><a href="/index.php?page=about">About Avesta</a></div></div><div class="footer-group"><h2><button type="button" class="compact-toggle footer-toggle" data-compact-toggle aria-expanded="true" aria-controls="footer-section-1"><svg class="footer-section-icon" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M5 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-8l-6 4v-4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z"/><path d="M7 9h10M7 13h6"/></svg><span>Let’s talk</span><span class="compact-sign" aria-hidden="true">−</span></button></h2><div class="footer-details" id="footer-section-1"><a href="tel:+260971013108">0971 013 108</a><a href="tel:+260769974200">0769 974 200</a><a href="mailto:info@avesta.solutions">info@avesta.solutions</a><span>Mon–Sat, 08:00–17:00</span></div></div><div class="footer-group"><h2><button type="button" class="compact-toggle footer-toggle" data-compact-toggle aria-expanded="true" aria-controls="footer-section-2"><svg class="footer-section-icon" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M20 10c0 6-8 11-8 11S4 16 4 10a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></svg><span>Visit us</span><span class="compact-sign" aria-hidden="true">−</span></button></h2><div class="footer-details" id="footer-section-2"><p>House No. 3, Thom Avenue<br>Kansenshi, Ndola<br>Zambia</p><a href="/index.php?page=contact">Contact & directions</a></div></div></div>
 <div class="wrap footer-bottom"><span>© <span id="year"></span> Avesta Enterprises</span><nav aria-label="Policies"><a href="/legal.php?p=rates">Rates &amp; Fees</a><a href="/legal.php?p=privacy">Privacy</a><a href="/legal.php?p=terms">Terms</a><a href="/legal.php?p=complaints">Complaints</a></nav><span class="private-label">Avesta Enterprises</span></div>
</footer>
<div id="toast" role="status" aria-live="polite"></div>
<dialog id="dialog"><div id="dialog-content"></div><button class="dialog-close" aria-label="Close dialog" type="button">×</button></dialog>
<noscript><p class="wrap">Please enable JavaScript to use the calculators, application and portal. Call <a href="tel:+260971013108">0971 013 108</a> or email <a href="mailto:info@avesta.solutions">info@avesta.solutions</a> for help.</p></noscript>
<script id="avesta-public-data" type="application/json"><?= $public_data ?></script>
</body>
</html>
