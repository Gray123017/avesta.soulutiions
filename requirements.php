<?php
/* What you need to apply — one section per way of applying.
 *
 * Deliberately PUBLIC, for the same reason the legal pages are. Somebody
 * deciding whether they can apply at all should not have to create an
 * account to find out what papers to bring. A requirement you can only read
 * after signing up is a requirement discovered too late, usually at a
 * counter in Ndola with the wrong documents in hand.
 *
 * Every list on this page is read out of assets/avesta/categories.json at
 * request time — the same file categories-lib.php enforces server-side when
 * an application is submitted. Nothing here is typed by hand. A second copy
 * of these lists would drift the first time a requirement changed, and the
 * cost of that drift falls on somebody who made a journey for nothing.
 *
 * Nothing on this page claims a licence or promises an outcome. The same
 * rule as everywhere else: advertising a licence not yet held is what the
 * Money-Lenders Act's advertising rules prohibit, and a list of documents
 * is not a decision on an application.
 */

require_once __DIR__ . '/asset-version.php';
require_once __DIR__ . '/asset-bundles.php';
require_once __DIR__ . '/share-tags.php';
require_once __DIR__ . '/categories-lib.php';

const TRADING_NAME = 'Avesta Enterprises';

$cfg    = av_categories_load();
$labels = is_array($cfg['documentLabels'] ?? null) ? $cfg['documentLabels'] : [];
$keys   = av_category_keys($cfg);

/** The published name for a document, or the raw key if the file lacks one. */
function av_req_label(string $field, array $labels): string {
    return (string) ($labels[$field] ?? $field);
}

header('Content-Type: text/html; charset=utf-8');
header('X-Content-Type-Options: nosniff');
?><!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<?= av_bundle_css('legal-head') ?>
<?= av_bundle_js('legal-head') ?>
<?php av_share_head('requirements', false, [
  'title' => 'What you need to apply — ' . TRADING_NAME,
  'desc'  => 'The documents each way of applying asks for, so you know before you travel.',
]); ?>
<title>What you need to apply &mdash; <?= TRADING_NAME ?></title>
<style>
<?php require __DIR__ . '/public-shell-css.php'; ?>
  .req-intro{max-width:62ch}
  .req-card{border:1px solid rgba(20,56,45,.16);border-radius:12px;padding:18px 20px;margin:0 0 16px}
  .req-card h3{margin:0 0 4px;font-size:1.05rem}
  .req-card .req-who{margin:0 0 12px;color:#55615b;font-size:.95rem}
  .req-list{margin:0;padding-left:1.1rem}
  .req-list li{margin-bottom:6px}
  .req-sec{margin:12px 0 0;padding:10px 12px;background:rgba(217,142,59,.09);
           border-left:3px solid #d98e3b;border-radius:4px;font-size:.95rem}
  .req-everyone{background:rgba(20,56,45,.05);border-left:3px solid #14382d}
  .req-print{margin:22px 0 0}
  @media print{
    /* Somebody collects documents with this in their hand or on a phone at
       the counter, so the furniture goes and the lists stay. */
    header,nav,.req-print,.back{display:none!important}
    .req-card{break-inside:avoid;border-color:#999}
    a[href]:after{content:""}
  }
</style>
<?= av_bundle_css('legal-tail') ?>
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
  <a href="requirements.php" class="on">What you need</a>
  <a href="legal.php?p=rates">Rates &amp; Fees</a>
  <a href="legal.php?p=terms">Terms &amp; Conditions</a>
  <a href="legal.php?p=privacy">Privacy Policy</a>
</div></nav>

<main>
<h2>What you need to apply</h2>

<p class="req-intro">There are three ways to apply, and they ask for different
papers. Find the one that describes you and bring what it lists. You can read
this before creating an account, and print it to take with you.</p>

<div class="req-card req-everyone">
  <h3>Everyone needs these</h3>
  <ul class="req-list">
    <li><?= htmlspecialchars(av_req_label('doc_nrc_front', $labels)) ?></li>
    <li><?= htmlspecialchars(av_req_label('doc_nrc_back', $labels)) ?></li>
    <li>A phone number that reaches you</li>
  </ul>
</div>

<?php foreach ($keys as $key):
    $cat = av_category($key, $cfg);
    if (!$cat) continue;
    /* The NRC is on every list; it is stated once above rather than three
       times below, so what is left is the difference between the routes. */
    $common = ['doc_nrc_front', 'doc_nrc_back'];
    $extra  = array_values(array_diff((array) ($cat['documents'] ?? []), $common));
?>
  <div class="req-card">
    <h3><?= htmlspecialchars((string) ($cat['label'] ?? $key)) ?></h3>
    <?php if (!empty($cat['summary'])): ?>
      <p class="req-who"><?= htmlspecialchars((string) $cat['summary']) ?></p>
    <?php endif; ?>

    <?php if ($extra): ?>
      <ul class="req-list">
        <?php foreach ($extra as $field): ?>
          <li><?= htmlspecialchars(av_req_label($field, $labels)) ?></li>
        <?php endforeach; ?>
      </ul>
    <?php else: ?>
      <p class="req-who">Nothing beyond the NRC and your phone number.</p>
    <?php endif; ?>

    <?php if (!empty($cat['collateralRequired'])): ?>
      <p class="req-sec"><strong>Security is required on this route.</strong>
        <?= htmlspecialchars((string) ($cfg['collateralLabel']
            ?? 'At least one security item, with a description or a photograph')) ?>.</p>
    <?php endif; ?>
  </div>
<?php endforeach; ?>

<p class="req-intro">We tell you what a loan costs before you commit &mdash;
the <a href="index.php?page=calculator">calculator</a> needs no account, and the
full <a href="legal.php?p=rates">rate card</a> is published. Sending an
application is not the same as it being granted, and nothing is owed until an
agreement is signed.</p>

<p class="req-print"><button type="button" onclick="window.print()">Print this list</button></p>
</main>

</body>
</html>
