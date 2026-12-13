<?php
// Use the existing account gate, then open the existing loan application.
require_once __DIR__ . '/auth.php';
av_require_login([], '/login.php');
header('Cache-Control: no-store, private');

// The route-first home page sends the category the applicant picked, so the
// form can open with their own document list already showing. It arrives in a
// query string, which anyone can type, and it is handed to the form to
// preselect a radio — so it is checked against the real category list and
// dropped if it is not one of them. av_require_login preserves the whole
// REQUEST_URI as ?next=, so the parameter survives signing in.
require_once __DIR__ . '/categories-lib.php';
$cat = isset($_GET['cat']) && is_string($_GET['cat']) ? $_GET['cat'] : '';
$allowed = av_category_keys();
$query = ($cat !== '' && in_array($cat, $allowed, true)) ? '?cat=' . rawurlencode($cat) : '';

header('Location: /loans.php' . $query . '#apply');
exit;
