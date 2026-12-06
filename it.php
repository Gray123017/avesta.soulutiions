<?php
/** Keep existing IT bookmarks on the current public IT page. */
header('Cache-Control: no-store, private');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: same-origin');
/* The WhatsApp store links here as avesta.solutions/it.php?s=cctv, because
 * that is short enough to read inside a message. This redirect used to drop
 * the query, so every one of those adverts would have arrived at the plain
 * list of twelve services — the exact thing the link exists to avoid.
 *
 * Only the service is carried, and only when it is one we publish: this
 * value ends up in a URL, so it is checked against services.json rather
 * than passed along because it arrived. */
$av_to = '/index.php?page=it';
$av_s  = (string) ($_GET['s'] ?? '');
if ($av_s !== '' && preg_match('/^[a-z][a-z0-9-]{2,40}$/', $av_s)) {
    $av_known = json_decode((string) @file_get_contents(__DIR__ . '/assets/avesta/services.json'), true);
    foreach (is_array($av_known) ? $av_known : [] as $av_svc) {
        if (($av_svc['slug'] ?? '') === $av_s) { $av_to .= '&s=' . rawurlencode($av_s); break; }
    }
}
header('Location: ' . $av_to, true, 302);
exit;
