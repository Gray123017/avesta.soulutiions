<?php
require_once __DIR__ . '/asset-version.php';
require_once __DIR__ . '/share-tags.php';
/**
 * AVESTA — legal.php
 * Privacy Policy, Terms & Conditions, Complaints Procedure.
 *
 * Deliberately PUBLIC, unlike the rest of the site.
 *
 * A privacy policy you must create an account to read is not a disclosure.
 * The Money-Lenders Act expects a borrower to see the terms before they are
 * bound by them, and the Data Protection Act expects a data subject to be
 * able to find out what is collected about them without first handing over
 * more. These pages contain no personal data and nothing confidential, so
 * there is nothing here to gate.
 *
 * Licence number: LICENCE_NO stays empty until the Ministry of Finance
 * issues one. While it is empty, nothing on this site claims to be licensed —
 * advertising a licence you do not yet hold is precisely what the Act's
 * advertising rules prohibit. Fill it in the day it arrives.
 */

const LICENCE_NO   = '';                 // Money Lenders Licence, once issued
const PACRA_NO     = '';                 // PACRA registration number
const TPIN         = '';                 // ZRA TPIN
const TRADING_NAME = 'Avesta Enterprises';
const ADDRESS      = 'House No. 3, Thom Avenue, Kansenshi, Ndola, Zambia';
const EMAIL        = 'info@avesta.solutions';
const PHONE_1      = '+260 971 013 108';
const PHONE_2      = '+260 769 974 200';
const UPDATED      = '19 September 2026';

$page = $_GET['p'] ?? 'privacy';
if (!in_array($page, ['privacy', 'terms', 'complaints', 'rates'], true)) $page = 'privacy';

$titles = ['privacy' => 'Privacy Policy',
           'terms' => 'Terms & Conditions',
           'complaints' => 'Complaints Procedure',
           'rates' => 'Rates & Fees'];

header('Content-Type: text/html; charset=utf-8');
header('X-Content-Type-Options: nosniff');
?><!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<link rel="stylesheet" href="<?= av_asset('/assets/avesta/device-base.css') ?>">
<link rel="stylesheet" href="<?= av_asset('/assets/avesta/stack-table.css') ?>">
<script src="<?= av_asset('/assets/avesta/device-layout.js') ?>" defer></script>
<?php av_share_head('legal', false, [
  'title' => $titles[$page] . ' — ' . TRADING_NAME,
  'og'    => $titles[$page] . ' — ' . TRADING_NAME,
  'desc'  => $titles[$page] . ' for ' . TRADING_NAME . ', a micro-lending and IT services '
           . 'business based in Kansenshi, Ndola, Zambia.',
  'url'   => AV_SHARE_BASE . 'legal.php?p=' . rawurlencode($page),
]); ?>
<link rel="manifest" href="manifest.json">
<meta name="theme-color" content="#163E33">
<link rel="apple-touch-icon" href="icons/apple-touch-icon.png">
<style>
:root{--navy:#163E33;--navy-2:#1F5344;--gold:#D98E3B;--gold-deep:#96591A;
  --cream:#F7F3EC;--paper:#fff;--line:#E3DED4;--ink:#12241E;--muted:#63726C}
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:var(--cream);
  color:var(--ink);line-height:1.7;padding-bottom:calc(40px + env(safe-area-inset-bottom))}
header{background:var(--navy);color:#fff;padding:26px 20px 22px}
.hw{max-width:780px;margin:0 auto;display:flex;align-items:center;gap:13px;flex-wrap:wrap}
.mark{width:44px;height:44px;border-radius:11px;background:linear-gradient(145deg,#E8AE6E,var(--gold-deep));
  display:grid;place-items:center;font-weight:800;color:var(--navy);font-size:15px}
.hw h1{font-size:17px;font-weight:800;letter-spacing:-.2px}
.hw p{font-size:11px;color:rgba(255,255,255,.62);letter-spacing:.5px;text-transform:uppercase}
.hw a.back{margin-left:auto;font-size:12px;display:inline-flex;align-items:center;min-height:24px;color:#e3aa6c;text-decoration:none;font-weight:700}
.rate-table{width:100%;border-collapse:collapse;margin:14px 0 20px;font-size:.95rem}
.rate-table th,.rate-table td{text-align:left;padding:10px 12px;border-bottom:1px solid #e3e9e5}
/* The generic th below paints navy with white text. This rule overrides the
   colour and not the background, so until 29 November the rate table's own
   headers were #5c7068 on #163e33 — a contrast of 2.24:1, which is to say
   unreadable, on the page whose whole job is being readable. The background
   has to be stated here too. */
.rate-table thead th{background:transparent;font-size:.78rem;letter-spacing:.06em;text-transform:uppercase;color:#5c7068;border-bottom:2px solid #d9c9a8}
.rate-table tbody tr:last-child td{border-bottom:none}
.rate-table td:nth-child(n+2),.rate-table th:nth-child(n+2){text-align:right;font-variant-numeric:tabular-nums}
@media (max-width:560px){.rate-table{font-size:.86rem}.rate-table th,.rate-table td{padding:8px 7px}}
nav.tabs{background:var(--paper);border-bottom:1px solid var(--line);position:sticky;top:0;z-index:10}
nav.tabs div{max-width:780px;margin:0 auto;display:flex;gap:2px;overflow-x:auto;padding:0 12px}
nav.tabs a{flex:0 0 auto;padding:14px 15px 12px;font-size:13px;font-weight:600;color:var(--muted);
  text-decoration:none;border-bottom:3px solid transparent;white-space:nowrap}
nav.tabs a.on{color:var(--navy);font-weight:800;border-bottom-color:var(--gold)}
/* On a phone this row was 399px wide inside 320px, so "Terms & Conditions"
   and "Complaints" were off the edge of a strip that gives no sign it
   scrolls — the two documents a borrower is most likely to be looking for.
   It wraps instead. Lives here rather than in stack-table.css because this
   <style> block loads after that file and would otherwise win the tie. */
@media screen and (max-width:640px){
  nav.tabs div{flex-wrap:wrap;overflow-x:visible;gap:0 4px;padding:0 10px}
  nav.tabs a{padding:10px 8px 8px}
}
main{max-width:780px;margin:0 auto;padding:28px 20px 10px}
.updated{font-size:12px;color:var(--muted);margin-bottom:22px}
h2{font-size:20px;font-weight:800;color:var(--navy);margin:0 0 6px;letter-spacing:-.3px}
h3{font-size:14px;font-weight:800;color:var(--navy);margin:26px 0 8px}
p,li{font-size:14px;color:#3B4A44}
p{margin-bottom:12px}
ul{margin:0 0 14px 20px}
li{margin-bottom:7px}
.box{background:var(--paper);border:1px solid var(--line);border-left:3px solid var(--gold);
  border-radius:9px;padding:15px 17px;margin:18px 0}
.box strong{color:var(--navy)}
/* The fraud warning. A heavier left rule and a warmer ground, so it reads as
   a caution rather than another note, without shouting in red at somebody who
   is simply reading the price list. */
.box.warn{border-left-width:5px;border-left-color:#B4541B;background:#FFF8F0}
.box.warn h3{margin-bottom:6px}
.box.warn a{color:#8A3F12;font-weight:700}
/* The cheapest week in the comparison, marked so the column is readable at a
   glance rather than requiring the reader to scan five numbers. */
.rate-table td.best{font-weight:800;color:var(--navy)}
.rate-table td.best::after{content:" \2713";color:var(--gold-deep)}
table{width:100%;border-collapse:collapse;margin:14px 0;font-size:13px;background:var(--paper)}
th,td{text-align:left;padding:10px 12px;border-bottom:1px solid var(--line)}
th{background:var(--navy);color:#fff;font-size:11px;letter-spacing:.6px;text-transform:uppercase}
footer a{display:inline-flex;align-items:center;min-height:24px}
footer{max-width:780px;margin:30px auto 0;padding:20px;border-top:1px solid var(--line);
  font-size:12px;color:var(--muted);line-height:1.8}
footer a{color:var(--gold-deep)}
.page-tools{max-width:780px;margin:26px auto 0;padding:0 20px;display:flex;gap:16px;
  align-items:baseline;flex-wrap:wrap;font-size:12px;color:var(--muted)}
.page-tools .to-top{display:inline-flex;align-items:center;min-height:24px;
  color:var(--gold-deep);font-weight:700;text-decoration:none}
.page-tools .to-top:hover{text-decoration:underline}
.page-tools .print-hint{flex:1 1 320px;min-width:0}

/* On paper. Standard Chartered hands out a PDF of its fees; this prints the
   live page instead, so a copy in somebody's file can still be checked
   against the version line it carries. Navigation, the sticky tab bar and
   the tools row are screen furniture and come out. Tables must not break
   across a page in the middle of a rate. */
@media print{
  nav.tabs,.hw a.back,.page-tools{display:none}
  body{background:#fff;color:#000;font-size:11pt;padding:0}
  header{background:#fff;color:#000;border-bottom:2px solid #000;padding:0 0 10pt}
  .hw h1,.hw p{color:#000}
  .mark{background:#fff;border:1.5pt solid #000;color:#000}
  main{max-width:none;padding:14pt 0 0}
  h2,h3{color:#000;break-after:avoid}
  .box{border:1pt solid #000;border-left-width:3pt;background:#fff;break-inside:avoid}
  .box.warn{background:#fff}
  .rate-table{break-inside:avoid;font-size:10pt}
  .rate-table thead{display:table-header-group}
  .rate-table th,.rate-table td{border-bottom:.5pt solid #666}
  .rate-table td.best::after{content:" (cheapest per week)";font-size:8pt}
  footer{border-top:1pt solid #000;margin-top:14pt}
  /* A printed page loses every href, so the ones that matter are spelled out.
     Internal links would print as useless fragments, so only real ones. */
  a[href^="http"]::after,a[href^="mailto:"]::after,a[href^="tel:"]::after{
    content:" (" attr(href) ")";font-size:8pt;word-break:break-all}
  a[href^="#"]::after{content:""}
}
@media(max-width:600px){h2{font-size:18px}main{padding:22px 16px 6px}}
</style>
<link rel="stylesheet" href="<?= av_asset('/assets/avesta/responsive.css') ?>">
</head>
<body>

<header id="top" tabindex="-1">
  <div class="hw">
    <div class="mark">AE</div>
    <div>
      <h1><?= TRADING_NAME ?></h1>
      <p>Kansenshi &middot; Ndola &middot; Zambia</p>
    </div>
    <a class="back" href="index.php">&larr; Back to site</a>
  </div>
</header>

<nav class="tabs"><div>
  <a href="legal.php?p=rates"      class="<?= $page==='rates'?'on':'' ?>">Rates &amp; Fees</a>
  <a href="legal.php?p=privacy"    class="<?= $page==='privacy'?'on':'' ?>">Privacy Policy</a>
  <a href="legal.php?p=terms"      class="<?= $page==='terms'?'on':'' ?>">Terms &amp; Conditions</a>
  <a href="legal.php?p=complaints" class="<?= $page==='complaints'?'on':'' ?>">Complaints</a>
</div></nav>

<main>
<h2><?= $titles[$page] ?></h2>
<?php
  /* The other three pages are prose, and UPDATED is when that prose was last
     written. The rates page is not prose: every figure on it is read out of
     rates.json at request time, so the honest date for it is the rate table's
     own version. It was showing "19 September 2026" above the 27 November
     table, which is the one claim on a rates page that has to be right. */
  $updatedLabel = UPDATED;
  if ($page === 'rates') {
      require_once __DIR__ . '/rates-lib.php';
      try {
          $v = (string) (av_rates_load()['version'] ?? '');
          $ts = $v !== '' ? strtotime($v) : false;
          if ($ts !== false) $updatedLabel = date('j F Y', $ts);
      } catch (Throwable $e) {
          // A missing rate table is the rates block's problem to report, not
          // a reason for the page's date line to be fatal.
          error_log('legal.php rates date: ' . $e->getMessage());
      }
  }
?>
<p class="updated">Last updated <?= htmlspecialchars($updatedLabel) ?></p>

<?php if ($page === 'rates'): ?>
  <?php
    /* Every figure on this page is read from assets/avesta/rates.json, the
       same file the calculator prices from and the server charges by. Nothing
       here is typed out, so the published page and the actual price cannot
       drift apart — which is the whole point of having one.

       Both of the Zambian banks whose sites we looked at carry a page like
       this ("Tariff Guide", "Rates + Pricing"). Avesta published its rates in
       the calculator and in the signed agreement, but there was nowhere to
       send somebody who simply wanted to read them, and nowhere to point a
       regulator. */
    require_once __DIR__ . '/rates-lib.php';
    $r = av_rates_load();
    $terms = [];
    foreach ($r['terms'] as $w => $pct) {
        if (ctype_digit((string) $w)) $terms[(int) $w] = (float) $pct;
    }
    ksort($terms);
    $o = $r['overdue'];
    $cap = (float) $o['capPercent'];
    $example = 1000;
  ?>
  <p>Every figure below is the one the calculator uses and the one your
     agreement will carry. They are read straight from the published rate
     table, so this page cannot fall behind what you are actually charged.</p>
  <p class="updated">Rate table version <?= htmlspecialchars((string) ($r['version'] ?? 'n/a')) ?>
     &middot; all amounts in <?= htmlspecialchars((string) ($r['currency'] ?? 'ZMW')) ?></p>

  <h3>What a loan costs</h3>
  <p>Interest is <strong>flat</strong>: worked out once on the amount you borrow and
     never compounded. Borrow <?= $r['currency'] ?? 'ZMW' ?>&nbsp;<?= number_format($example) ?>
     for the terms below and you repay:</p>
  <?php /* The last column is the one that answers the question people
       actually have, which is "which of these is the cheap one". A column of
       15, 20, 25, 30, 55 reads as though the short loan is cheapest, and per
       week it is the dearest of the five. The figure is arithmetic on the two
       columns beside it, not a new claim. */ ?>
  <table class="rate-table">
    <thead><tr><th>Term</th><th>Flat interest</th>
      <th>Interest on <?= number_format($example) ?></th><th>Total to repay</th>
      <th>Cost per week</th></tr></thead>
    <tbody>
    <?php
      $perWeek = [];
      foreach ($terms as $weeks => $pct) $perWeek[$weeks] = ($example * $pct / 100) / $weeks;
      $cheapest = $perWeek ? min($perWeek) : 0;
      foreach ($terms as $weeks => $pct):
            $interest = $example * $pct / 100; ?>
      <tr>
        <td><?= $weeks ?> week<?= $weeks === 1 ? '' : 's' ?></td>
        <td><?= rtrim(rtrim(number_format($pct, 2, '.', ''), '0'), '.') ?>%</td>
        <td><?= number_format($interest, 2) ?></td>
        <td><strong><?= number_format($example + $interest, 2) ?></strong></td>
        <td<?= $perWeek[$weeks] === $cheapest ? ' class="best"' : '' ?>><?= number_format($perWeek[$weeks], 2) ?></td>
      </tr>
    <?php endforeach ?>
    </tbody>
  </table>
  <p>The last column is the same interest divided by the weeks you hold the
     money. A short loan has the smaller total and the higher weekly cost; a
     longer one costs more in total and less per week. Which is the better
     deal depends on when you can actually repay, so borrow for the term you
     can meet rather than the one with the smallest percentage next to it.</p>
  <p>There is no arrangement fee, no application fee and no early-settlement
     charge. Settle sooner than agreed and you pay the interest already shown
     on your schedule &mdash; nothing is added for paying early.</p>

  <?php /* Advance-fee fraud works by inventing a charge that sounds plausible
       because the borrower has nothing to check it against. This page is what
       they check it against, so the warning belongs on it. Every claim here
       is already published: the fees above, and the numbers in the footer. */ ?>
  <div class="box warn">
    <h3 style="margin-top:0">If someone asks you to pay a fee first</h3>
    <p style="margin-bottom:8px">It is not us. The charges on this page are the
       only charges there are, and none of them is payable before your money
       reaches you.</p>
    <p style="margin-bottom:0">Avesta has two numbers,
       <a href="tel:+260971013108">+260&nbsp;971&nbsp;013&nbsp;108</a> and
       <a href="tel:+260769974200">+260&nbsp;769&nbsp;974&nbsp;200</a>, and one
       email address, <a href="mailto:info@avesta.solutions">info@avesta.solutions</a>.
       If a message asks you to send money to a personal mobile-money number to
       release a loan, stop and call us on one of those two numbers before you
       pay anything.</p>
  </div>

  <h3>If you pay late</h3>
  <p>A loan that passes its final due date is given
     <?= (int) $o['gracePeriodDays'] ?> days&rsquo; grace. After that a late charge
     applies, rising every <?= (int) $o['stepEveryDays'] ?> days:</p>
  <table class="rate-table">
    <thead><tr><th>Days past the due date</th><th>Charge on the amount borrowed</th></tr></thead>
    <tbody>
    <?php
      /* Walk the real engine day by day and record where the charge changes,
         rather than working the bands out here. The first version of this did
         the arithmetic by hand and was a day out on every boundary — it said
         35% on day 31, when av_overdue_state() charges 45%. On a page whose
         only job is to state the price correctly, that is the bug to design
         out rather than fix. Asking the engine cannot drift from it. */
      $probeDue = '2026-01-01';
      $bands = [];
      $previous = null;
      for ($d = 1; $d <= 400; $d++) {
          $state = av_overdue_state($probeDue, date('Y-m-d', strtotime($probeDue . ' +' . $d . ' days')));
          $now = empty($state['overdue']) ? null : (float) $state['bandPercent'];
          if ($now === null) continue;
          if ($now !== $previous) {
              $bands[] = ['from' => $d, 'to' => null, 'pct' => $now];
              if (count($bands) > 1) $bands[count($bands) - 2]['to'] = $d - 1;
              $previous = $now;
          }
          if ($now >= $cap) break;          // capped: nothing further to show
      }
      foreach ($bands as $band):
    ?>
      <tr>
        <td><?= $band['to'] === null
              ? 'Day ' . $band['from'] . ' onwards'
              : 'Day ' . $band['from'] . ' to ' . $band['to'] ?></td>
        <td><?= rtrim(rtrim(number_format($band['pct'], 2, '.', ''), '0'), '.') ?>%</td>
      </tr>
    <?php endforeach ?>
    </tbody>
  </table>
  <p>Two things about that charge, because they are the parts people are most
     often surprised by. It <strong>replaces</strong> the interest rate on your
     term rather than being added on top of it, and it can never bring what you
     owe below what you already owed &mdash; going overdue can cost you more or
     cost you the same, never less. It is capped at
     <?= rtrim(rtrim(number_format($cap, 2, '.', ''), '0'), '.') ?>%.</p>
  <p>If you are struggling, tell us before the due date. We would far rather
     agree a new schedule than apply any of this.</p>

  <h3>Your agreement is the one that counts</h3>
  <p>Rates change from time to time. A loan is priced by the table in force on
     the day you signed, for the whole life of that loan, and your agreement
     says what that was. A change published here never reaches back to a loan
     already running.</p>

  <h3>Questions about a charge</h3>
  <p>Ask us and we will show you the arithmetic on your own loan, line by line.
     Call <?= PHONE_1 ?>, message us on WhatsApp, or email
     <a href="mailto:<?= EMAIL ?>"><?= EMAIL ?></a>. If you think a charge is
     wrong, the <a href="legal.php?p=complaints">complaints procedure</a> sets
     out how to have it looked at.</p>

<?php elseif ($page === 'privacy'): ?>

  <p><?= TRADING_NAME ?> collects personal information in order to assess loan
     applications and provide IT services. This page explains what is collected,
     why, where it is kept and what rights you have over it.</p>

  <h3>What we collect</h3>
  <ul>
    <li><strong>Identity:</strong> your full name, NRC number, date of birth and a photograph of your NRC.</li>
    <li><strong>Contact:</strong> phone number, email address and physical address.</li>
    <li><strong>Financial:</strong> employer, occupation, income, payslips, bank statements and details of any collateral or guarantor.</li>
    <li><strong>Loan records:</strong> amounts, dates, repayments and balances.</li>
    <li><strong>Account:</strong> your username and a one-way encrypted form of your password. We never store your password itself and can never read it.</li>
    <li><strong>Activity:</strong> a record of sign-ins and of changes made to your application, including the date, time and IP address.</li>
  </ul>

  <h3>Why we collect it</h3>
  <p>To verify who you are, to decide whether a loan can responsibly be offered,
     to administer repayment, to meet our obligations under the Money-Lenders Act,
     and to keep the records a lender is required to keep. For IT work, to understand
     the problem and to contact you about it.</p>

  <h3>Where it is kept</h3>
  <p>Your information is stored on servers located in Zambia, as required by
     Section 70(1) of the Data Protection Act No. 3 of 2021. Documents you upload
     are held in a non-public folder on that server.</p>

  <h3>Who can see it</h3>
  <p>Only authorised <?= TRADING_NAME ?> staff, and only what their role requires.
     Every access and change is recorded. We do not sell your information, and we do
     not share it with anyone else except where the law requires it, or where you
     have asked us to (for example, an employer operating a salary-checkoff
     arrangement you have agreed to).</p>

  <h3>How long we keep it</h3>
  <p>For as long as your loan is running, and afterwards for the period the law
     requires records to be retained. Enquiries that do not lead to a loan are kept
     for two years and then removed.</p>

  <h3>Your rights</h3>
  <ul>
    <li>Ask what we hold about you, and receive a copy.</li>
    <li>Ask us to correct anything that is wrong.</li>
    <li>Ask us to delete information we no longer have a lawful reason to keep.</li>
    <li>Withdraw consent where we relied on it, though this may mean we cannot continue a loan.</li>
    <li>Complain to us, and to the Data Protection Commissioner if we do not resolve it.</li>
  </ul>
  <p>To exercise any of these, contact us on the details below. We will respond
     within 30 days.</p>

  <div class="box">
    <strong>If something goes wrong.</strong> If your information is ever exposed in
    a way that puts you at risk, we will tell you and report it to the Data Protection
    Commissioner within 24 hours of becoming aware, as the Act requires.
  </div>

<?php elseif ($page === 'terms'): ?>

  <p>These terms apply to loans provided by <?= TRADING_NAME ?> and to use of this
     website. Please read them before applying. The loan agreement you sign is the
     binding document; these terms explain it in plainer language.</p>

  <h3>Who we are</h3>
  <p><?= TRADING_NAME ?>, <?= ADDRESS ?>.
     <?php if (PACRA_NO !== ''): ?>Registered with PACRA under number <?= PACRA_NO ?>.<?php endif; ?>
     <?php if (LICENCE_NO !== ''): ?>Money Lenders Licence No. <?= LICENCE_NO ?>.<?php endif; ?></p>

  <h3>Our loans</h3>
  <table>
    <tr><th>Term</th><th>Flat interest</th><th>Repayment</th></tr>
    <tr><td>1 week</td><td>15%</td><td>Single lump sum</td></tr>
    <tr><td>2 weeks</td><td>20%</td><td>Single lump sum</td></tr>
    <tr><td>3 weeks</td><td>25%</td><td>Instalments or lump sum</td></tr>
    <tr><td>4 weeks</td><td>30%</td><td>Weekly instalments</td></tr>
  </table>
  <p>Interest is <strong>simple and flat</strong>, applied once to the principal.
     We do not charge compound interest. The total you will repay is stated in your
     agreement before you sign it. Any late charges are separate and must be
     confirmed in that agreement.</p>

  <h3>What you must do</h3>
  <ul>
    <li>Give true and complete information. A loan obtained on false information may be recalled.</li>
    <li>Repay the agreed amount on the agreed dates.</li>
    <li>Tell us promptly if your circumstances change and you cannot pay.</li>
  </ul>

  <h3>If you pay late</h3>
  <?php
  /* Written from assets/avesta/rates.json rather than typed here, because this
     page said the overdue rate "is not increased" while the engine applied a
     delay penalty, and promised three days' grace that the engine did not give.
     A terms page that disagrees with the thing doing the charging is worse than
     no terms page. scripts/check-rates.mjs fails the build if the two drift. */
  $lateTerms = null;
  try {
      require_once __DIR__ . '/rates-lib.php';
      $o = av_rates_load()['overdue'];
      $lateTerms = [
          'grace' => (int) ($o['gracePeriodDays'] ?? 0),
          'start' => (float) $o['startPercent'],
          'step'  => (float) ($o['stepPercent'] ?? 0),
          'every' => (int) ($o['stepEveryDays'] ?? 28),
          'cap'   => isset($o['capPercent']) ? (float) $o['capPercent'] : null,
      ];
  } catch (Throwable $e) {
      error_log('Avesta legal page: rate table unreadable: ' . $e->getMessage());
  }
  ?>
  <?php if ($lateTerms): ?>
  <p>
    <?php if ($lateTerms['grace'] > 0): ?>
      A grace period of <?= $lateTerms['grace'] ?> day<?= $lateTerms['grace'] === 1 ? '' : 's' ?>
      applies before any late charge. After that, the
    <?php else: ?>
      The
    <?php endif ?>
    charge on an overdue loan is <?= rtrim(rtrim(number_format($lateTerms['start'], 1), '0'), '.') ?>%
    of the amount you borrowed<?php if ($lateTerms['step'] > 0): ?>,
    rising by <?= rtrim(rtrim(number_format($lateTerms['step'], 1), '0'), '.') ?> percentage
    points for every further <?= $lateTerms['every'] ?> days the loan stays
    unpaid<?php endif ?>.
    It replaces the interest rate on your agreement rather than being added to
    it, and it can never make a loan cost less than the figure you signed.
  </p>
  <?php if ($lateTerms['step'] > 0 && $lateTerms['cap'] !== null): ?>
  <p>There is a ceiling. The interest on a loan can never exceed the amount you
     borrowed, so whatever happens you can never owe us more than
     <?= rtrim(rtrim(number_format(1 + $lateTerms['cap'] / 100, 1), '0'), '.') ?> times
     what you took out. On a loan of K4,000 that is K<?= number_format(4000 * (1 + $lateTerms['cap'] / 100)) ?>,
     and it stops there however long the loan runs.</p>
  <?php endif ?>
  <p>The application shows an illustration for a number of overdue weeks you
     enter. It does not account for part payments and is not a statement of your
     balance. Your signed agreement confirms the late charges and how they are
     worked out.</p>
  <?php else: ?>
  <p>The late charges that apply to your loan are set out in your signed
     agreement, which confirms how they are worked out.</p>
  <?php endif ?>
  <p>If you are struggling, tell us early. We would far rather agree a revised
     schedule than pursue a default.</p>

  <h3>Security and collateral</h3>
  <p>Where a loan is secured by salary checkoff, a guarantor or physical collateral,
     the arrangement is described in your agreement. Collateral is returned once the
     loan is settled in full.</p>

  <h3>Your agreement</h3>
  <p>Every loan is set out in a written agreement stating the amount, the interest,
     the total repayable, the dates and the security. You receive a signed copy within
     seven days. You may ask us for a statement of your loan at any time, and we will
     provide it.</p>

  <h3>Cancelling</h3>
  <p>You may repay early at any time. Because interest is flat and applied once, we
     will tell you the settlement figure on request.</p>

  <h3>Using this website</h3>
  <p>Your account is yours; do not share your password. Tell us at once if you
     think someone else has used it. We may suspend an account being used improperly.</p>

  <h3>Cookies</h3>
  <p>This site sets one cookie, to keep you signed in. It holds no personal
     information and is removed when you sign out. We do not use advertising or
     tracking cookies, and we run no third-party analytics.</p>

  <h3>Governing law</h3>
  <p>These terms and every loan agreement are governed by the laws of Zambia,
     including the Money-Lenders Act, CAP 398. Disputes are subject to the
     jurisdiction of the Zambian courts.</p>

<?php else: ?>

  <p>If something has gone wrong, we want to hear about it. Most problems are
     settled quickly once we know.</p>

  <h3>Step 1 — Tell us</h3>
  <p>Contact us by phone, WhatsApp, email or in person at the office. Give your
     name, your loan or enquiry reference if you have one, and what happened.
     You do not need to put it in writing, though it helps.</p>

  <h3>Step 2 — We acknowledge</h3>
  <p>We will confirm we have received your complaint within <strong>two working
     days</strong>, and tell you who is handling it.</p>

  <h3>Step 3 — We investigate</h3>
  <p>We will look into what happened, including the record of who did what and
     when, and give you a written answer within <strong>fourteen working days</strong>.
     If it is going to take longer, we will tell you why and when to expect an answer.</p>

  <h3>Step 4 — If you are not satisfied</h3>
  <p>Ask for the matter to be reviewed by management, stating why you disagree.
     A review is answered within a further fourteen working days.</p>

  <h3>Step 5 — Taking it further</h3>
  <p>If we still have not resolved it, you may take the matter to:</p>
  <ul>
    <li>The <strong>Ministry of Finance</strong>, which licenses money lenders under the Money-Lenders Act.</li>
    <li>The <strong>Data Protection Commissioner</strong>, for anything concerning your personal information.</li>
    <li>The <strong>Zambian courts</strong>, which may reopen a loan transaction they consider harsh or unconscionable.</li>
  </ul>

  <div class="box">
    <strong>Nothing in this procedure limits your legal rights.</strong> You are free
    to go to a court or a regulator at any time, whether or not you have complained
    to us first.
  </div>

<?php endif; ?>

<?php /* Standard Chartered offers its fees as a PDF to download. A PDF of a
     price list is a copy that starts going stale the moment it is made, and
     this page is generated from the live rate table — so the way to give
     somebody a copy to keep is to let them print this, with the print rules
     below making it come out as a document rather than as a screenshot of a
     website. The browser's own "save as PDF" does the rest.

     A plain link, not a button: window.print() needs script, and this page
     has none and should keep none. */ ?>
<p class="page-tools">
  <a class="to-top" href="#top">&uarr; Back to top</a>
  <?php if ($page === 'rates'): ?>
    <span class="print-hint">Want a copy to keep? Print this page &mdash; your
      browser can save it as a PDF. It will carry today&rsquo;s rate table
      version, so you can always tell how current it is.</span>
  <?php endif ?>
</p>
</main>

<footer>
  <strong><?= TRADING_NAME ?></strong><br>
  <?= ADDRESS ?><br>
  <?= PHONE_1 ?> &middot; <?= PHONE_2 ?><br>
  <a href="mailto:<?= EMAIL ?>"><?= EMAIL ?></a> &middot;
  <a href="index.php">avesta.solutions</a><br>
  Monday to Saturday, 08:00&ndash;17:00
  <?php if (LICENCE_NO !== ''): ?>
    <br>Money Lenders Licence No. <?= LICENCE_NO ?>
  <?php endif; ?>
  <?php if (TPIN !== ''): ?> &middot; TPIN <?= TPIN ?><?php endif; ?>
</footer>

</body>
</html>
