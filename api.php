<?php
/**
 * AVESTA ENTERPRISES — Loan Records API
 * Stores loan application data in records_data.json.
 * Stores uploaded documents (NRC, payslips, etc) as real files in /documents/.
 * No database needed. Works with any PHP 7.4+ hosting (cPanel, webspacekit, etc).
 *
 * Upload this file to the SAME folder as index.html and admin.html.
 */

// ── CONFIG ─────────────────────────────────────────────────────────────────
define('DATA_FILE', __DIR__ . '/records_data.json');
/* The recycle bin. A deleted application waits here for 48 hours before it
 * and its documents are destroyed, so a delete made by mistake can be undone.
 * It holds whole applications, NRC scans included, so it is a personal-data
 * store like any other: it is in av_backup_allowlist(), in the .htaccess deny
 * list and in .gitignore. tests/backup.test.mjs fails the build if it is in
 * one and not the others. */
define('DELETED_FILE', __DIR__ . '/records_deleted.json');
define('AV_RECYCLE_HOURS', 48);
define('LOCK_FILE',  __DIR__ . '/records_data.lock');
define('DOCS_DIR',   __DIR__ . '/documents');
define('MAX_RECORDS', 5000); // safety cap

// Document fields that may contain base64 file uploads
$DOC_FIELDS = [
    'doc_nrc_front', 'doc_nrc_back', 'doc_passport',
    'doc_collateral1', 'doc_collateral2', 'doc_collateral3',
    'doc_salary1', 'doc_salary2', 'doc_payslip',
    'doc_bank_statement', 'doc_utility_bill', 'doc_employer_letter', 'doc_gtr_nrc'
];

// NOTE: post_max_size and upload_max_filesize CANNOT be changed via ini_set()
// at runtime — PHP ignores them outside php.ini/.htaccess/.user.ini. A
// .user.ini file is created below (auto-applies on most cPanel hosts after
// a few minutes, no restart needed). memory_limit and max_execution_time
// CAN be changed at runtime, so those ini_set calls below are effective.
@ini_set('memory_limit', '256M');
@ini_set('max_execution_time', '60');

// Auto-create a .user.ini next to this file so cPanel/Apache hosts raise
// the upload limit without needing manual php.ini access. Takes a few
// minutes to take effect after first being created.
$userIniPath = __DIR__ . '/.user.ini';
if (!defined('AVESTA_LIB') && !file_exists($userIniPath)) {
    @file_put_contents($userIniPath,
        "upload_max_filesize = 20M\n" .
        "post_max_size = 25M\n" .
        "memory_limit = 256M\n" .
        "max_execution_time = 60\n"
    );
}

require_once __DIR__ . '/auth.php';
require_once __DIR__ . '/rates-lib.php';
require_once __DIR__ . '/categories-lib.php';

/**
 * Endpoint guard. Replaces the old wide-open CORS policy: the browser now
 * sends the session cookie, so requests must come from this site and carry a
 * valid session. Anything reading or changing applicant data goes through here.
 */
function requireRole(array $roles) {
    $u = av_user();
    if ($u === null) {
        jsonOut(['ok' => false, 'error' => 'Not signed in', 'auth' => 'required'], 401);
    }
    // Signed in with a temporary password: the pages already send them to the
    // change screen, and the API must refuse too. Otherwise a password read out
    // over the phone still reaches every record through the interface.
    if (!empty($_SESSION['must_change'])) {
        jsonOut(['ok' => false, 'error' => 'Please set your own password first.',
                 'auth' => 'change_password'], 403);
    }
    if ($roles && $u['role'] !== 'super_admin' && !in_array($u['role'], $roles, true)) {
        av_audit('api.forbidden', $_GET['action'] ?? '', ['role' => $u['role']]);
        jsonOut(['ok' => false, 'error' => 'Your account cannot do that', 'auth' => 'forbidden'], 403);
    }
    return $u;
}

function av_require_manage_target(array $me, string $targetId): array {
    $target = null;
    foreach (av_load_users() as $row) {
        if (($row['id'] ?? '') === $targetId) { $target = $row; break; }
    }
    if ($target === null) jsonOut(['ok' => false, 'error' => 'User not found'], 404);
    if (($target['role'] ?? '') === 'super_admin' && ($me['role'] ?? '') !== 'super_admin') {
        av_audit('api.forbidden_privileged_account', $target['username'] ?? $targetId);
        jsonOut(['ok' => false, 'error' => 'Only a Super Admin can manage a Super Admin account.'], 403);
    }
    return $target;
}

// ── CORS HEADERS — same-origin only now that sessions are in use ────────────
// Skipped when another PHP page includes this file for fxConvert() — sending
// JSON headers into an HTML page would break it.
if (!defined('AVESTA_LIB')) {
    // A wildcard origin cannot carry cookies, and would hand applicant data to
    // any site that asked. Reflect this site's own origin instead.
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    $host   = $_SERVER['HTTP_HOST'] ?? '';
    if ($origin !== '' && $host !== '' && parse_url($origin, PHP_URL_HOST) === explode(':', $host)[0]) {
        header('Access-Control-Allow-Origin: ' . $origin);
        header('Access-Control-Allow-Credentials: true');
    }
    header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
    header('Access-Control-Allow-Headers: Content-Type');
    header('Vary: Origin');
    header('Content-Type: application/json; charset=utf-8');

    // Every answer from here, not just the two endpoints that said so for
    // themselves. These answers are the loan book, the account list and the
    // audit log, and nothing between this server and the person who asked has
    // any business keeping a copy: not a shared branch machine's disk cache
    // after somebody signs out, not the back button, not a proxy.
    //
    // They were already going out `no-store` — but only because PHP's session
    // cache limiter adds it when a session starts, which is a default of the
    // host's PHP configuration and not something this file asked for. Set
    // session.cache_limiter to '' on a host and every one of these answers
    // becomes cacheable with nothing here to say otherwise.
    //
    // These two lines belong together: the first stops the session module
    // sending a Cache-Control of its own (which would replace ours when the
    // session starts, later in the request), the second is the answer we want.
    // Removing only the second would leave these responses with no directives
    // at all. This is inside the !AVESTA_LIB block, so an HTML page that
    // includes this file for fxConvert() keeps the nocache limiter it needs.
    session_cache_limiter('');
    header('Cache-Control: private, no-store');
    header('Pragma: no-cache');

    if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
        http_response_code(200);
        exit;
    }
}

// ── DOCUMENTS FOLDER: NEVER SERVED DIRECTLY ─────────────────────────────────
// This folder holds NRCs, payslips and collateral photos. It used to get a
// rule that only switched off folder listings — every file inside was still
// downloadable by anyone who had, or guessed, the link. Now the web server
// refuses the whole folder, and staff see documents through ?action=doc,
// which checks who is asking.
//
// Checked on every request rather than only when the folder is created: a
// folder made by FTP, or a rule file deleted by accident, is put right on the
// next page load instead of staying open.
const DOCS_RULES = "# Identity documents and collateral photos. Never served directly:\n"
    . "# staff and the borrower view them through api.php?action=doc.\n"
    . "<IfModule mod_authz_core.c>\n  Require all denied\n</IfModule>\n"
    . "<IfModule !mod_authz_core.c>\n  Order allow,deny\n  Deny from all\n</IfModule>\n"
    . "Options -Indexes\n";
if (!defined('AVESTA_LIB')) {
    if (!is_dir(DOCS_DIR)) @mkdir(DOCS_DIR, 0755, true);
    $rules = DOCS_DIR . '/.htaccess';
    if (!is_file($rules) || @file_get_contents($rules) !== DOCS_RULES) {
        @file_put_contents($rules, DOCS_RULES, LOCK_EX);
    }
}

// ── HELPERS ───────────────────────────────────────────────────────────────────

function loadRecords() {
    // Guarded store: not fetchable over the web on any server. See auth.php.
    $data = avStoreRead(DATA_FILE);
    if ($data === null) { avStoreWrite(DATA_FILE, []); return []; }
    return is_array($data) ? $data : [];
}

/**
 * Take the loan book for this request, and hold it.
 *
 * Every write to the book is read-the-whole-thing, change one loan, write the
 * whole thing back. Locking only the write keeps the file from being torn but
 * does nothing about the real problem: two requests both read the same book,
 * each changes its own loan, and each writes back a book that does not contain
 * the other's change. The second one wins and the first change is gone.
 *
 * It is silent. The audit log has payment.recorded for both, the staff member
 * who took the money was told it was recorded, and the borrower still owes it.
 * Reproduced in tests/concurrent-writes.test.mjs: a K500 payment vanished
 * while a K1,000 payment on another loan went through.
 *
 * So the lock has to cover the read as well. Call this before loadRecords() in
 * anything that will save, and the whole read-change-write is one at a time.
 *
 * Idempotent, and the handle is kept for the life of the request: asking a
 * second time on a second handle would wait for a lock this same process
 * already holds, which never ends. There is no unlock, deliberately — the
 * operating system releases it when the request finishes, including when
 * jsonOut() exits in the middle of an error path.
 */
function av_lock_records(): bool {
    // The same primitive every other store uses, on the same lock file the
    // LOCK_FILE constant names: av_store_lock() derives records_data.lock from
    // records_data.json. One implementation, so a fix to one is a fix to all.
    return av_store_lock(DATA_FILE);
}

function loadDeleted(): array {
    $data = avStoreRead(DELETED_FILE);
    if ($data === null) { avStoreWrite(DELETED_FILE, []); return []; }
    return is_array($data) ? $data : [];
}

function saveDeleted(array $rows): bool {
    av_store_lock(DELETED_FILE);
    return avStoreWrite(DELETED_FILE, $rows);
}

/**
 * Destroy anything whose 48 hours are up, documents included.
 *
 * Called at the top of every action that reads or writes the bin rather than
 * from a cron, because this is shared hosting and there is no cron we control.
 * That means the clock only advances when somebody opens the portal, which is
 * the honest behaviour to describe: a record is destroyed on the first admin
 * request after its 48 hours, not at the exact minute.
 *
 * The documents are deleted here and nowhere else. deleteRecord used to remove
 * them at once, which is why there was nothing to restore.
 */
function av_purge_expired_deleted(): int {
    $rows = loadDeleted();
    if (!$rows) return 0;
    $cutoff = time() - (AV_RECYCLE_HOURS * 3600);
    $keep = [];
    $gone = 0;
    foreach ($rows as $r) {
        $at = (int) ($r['_deleted_at'] ?? 0);
        // A row with no timestamp is not left to sit in the bin forever: it is
        // stamped now, so it expires 48 hours from the first time it is seen.
        if ($at <= 0) { $r['_deleted_at'] = time(); $keep[] = $r; continue; }
        if ($at <= $cutoff) {
            deleteDocumentsFolder((string) ($r['_key'] ?? ''));
            av_audit('record.purged', (string) ($r['_key'] ?? ''),
                ['deleted_at' => date('c', $at)]);
            $gone++;
        } else {
            $keep[] = $r;
        }
    }
    if ($gone || count($keep) !== count($rows)) saveDeleted($keep);
    return $gone;
}

function saveRecords($records) {
    // Takes the lock if the caller has not already. A caller that has is the
    // normal case and is what makes the write safe; one that has not at least
    // gets an atomic write.
    av_lock_records();
    return avStoreWrite(DATA_FILE, $records);
}

function jsonOut($obj, $code = 200) {
    http_response_code($code);
    echo json_encode($obj, JSON_UNESCAPED_UNICODE);
    exit;
}

// Converts PHP ini size strings like "8M", "256K", "1G" into a raw byte count
function iniSizeToBytes($val) {
    $val = trim((string) $val);
    if ($val === '' || $val === '-1') return PHP_INT_MAX; // unlimited
    $last = strtolower(substr($val, -1));
    $num  = (int) $val;
    switch ($last) {
        case 'g': return $num * 1024 * 1024 * 1024;
        case 'm': return $num * 1024 * 1024;
        case 'k': return $num * 1024;
        default:  return (int) $val;
    }
}

function sanitize($v) {
    if (is_array($v)) return array_map('sanitize', $v);
    if (is_string($v)) return trim($v);
    return $v;
}

function safeExtFromMime($mime) {
    $map = [
        'image/jpeg' => 'jpg', 'image/jpg' => 'jpg', 'image/png' => 'png',
        'image/webp' => 'webp', 'image/gif' => 'gif',
        'application/pdf' => 'pdf',
    ];
    return $map[$mime] ?? 'bin';
}

/**
 * Extracts base64 document fields from a payload, saves each as a real file
 * in DOCS_DIR, and replaces the *_base64 field with a *_url field pointing
 * to the saved file. Returns the modified payload (without base64 blobs).
 */
function extractDocuments(array $payload, string $recordKey) {
    global $DOC_FIELDS;

    $folder = DOCS_DIR . '/' . preg_replace('/[^a-zA-Z0-9_\-]/', '_', $recordKey);

    foreach ($DOC_FIELDS as $field) {
        $b64Key = $field . '_base64';
        if (empty($payload[$b64Key])) {
            unset($payload[$b64Key]);
            continue;
        }

        $b64  = $payload[$b64Key];
        $mime = $payload[$field . '_mimetype'] ?? 'application/octet-stream';

        // Strip data URI prefix if present (e.g. "data:image/png;base64,....")
        if (strpos($b64, 'base64,') !== false) {
            $b64 = substr($b64, strpos($b64, 'base64,') + 7);
        }

        // Strip any whitespace/newlines that may have crept in (some browsers/
        // proxies wrap long base64 strings), then decode permissively.
        $b64 = preg_replace('/\s+/', '', $b64);
        $bytes = base64_decode($b64, true);
        if ($bytes === false || strlen($bytes) === 0) {
            throw new RuntimeException('A document could not be decoded. Please select the file again and retry.', 422);
        }
        if (safeExtFromMime($mime) === 'bin') {
            throw new RuntimeException('Unsupported document format. Please upload a PDF, JPEG, PNG, GIF or WebP file.', 422);
        }

        if (!is_dir($folder) && !@mkdir($folder, 0755, true) && !is_dir($folder)) {
            throw new RuntimeException('Documents could not be saved. Please contact Avesta to check server storage permissions.', 500);
        }

        $ext      = safeExtFromMime($mime);
        $filename = $field . '.' . $ext;
        $filepath = $folder . '/' . $filename;

        // Write beside the destination and rename only after every byte is saved.
        // A failed upload must not erase an existing document or report success.
        $tmp = @tempnam($folder, '.upload-');
        if (!$tmp || @file_put_contents($tmp, $bytes, LOCK_EX) !== strlen($bytes)
            || !@rename($tmp, $filepath)) {
            if ($tmp && is_file($tmp)) @unlink($tmp);
            throw new RuntimeException('Documents could not be saved. Please contact Avesta to check server storage permissions.', 500);
        }
        $payload[$field . '_url'] = 'documents/' .
            rawurlencode(basename($folder)) . '/' . rawurlencode($filename);

        // Remove the heavy base64 blob from the JSON record
        unset($payload[$b64Key]);
    }

    return $payload;
}

/**
 * Deletes a record's document folder (used when a record is deleted).
 */
function deleteDocumentsFolder(string $recordKey) {
    $folder = DOCS_DIR . '/' . preg_replace('/[^a-zA-Z0-9_\-]/', '_', $recordKey);
    if (is_dir($folder)) {
        $files = glob($folder . '/*');
        foreach ($files as $f) {
            if (is_file($f)) @unlink($f);
        }
        @rmdir($folder);
    }
}

// ── EXCHANGE RATE SUPPORT (currency converter) ───────────────────────────────
// Rates are fetched server-side once an hour and cached to rates_cache.json,
// so the browser makes one same-origin call instead of hitting a third-party
// feed. The full USD-based table is returned — every currency pair is just a
// cross-rate from it, so one request covers all conversions.
//
// OPTIONAL — official Bank of Zambia rate:
// Leave BOZ_JSON empty and the kwacha uses the market mid rate. To use the
// OFFICIAL BoZ figure instead (what ZRA and auditors expect), open
// https://www.boz.zm/markets-securities in Chrome, press F12 → Network → XHR,
// reload the page, find the request carrying the rate data, and paste its URL
// into BOZ_JSON below. boz.zm is a JavaScript app with no documented API, so
// this URL has to be read off the network tab — it cannot be guessed.

define('RATES_CACHE',  __DIR__ . '/rates_cache.json');
define('RATES_TTL',    3600);   // market rates: refresh hourly
define('BOZ_TTL',      10800);  // BoZ publishes once a day, ~16:00 weekdays
define('BOZ_JSON',     '');     // <── optional: a readable BoZ JSON endpoint, if one ever appears
define('BOZ_PUSH_TOKEN', '');   // <── set a long random string to enable ?action=setBoz
define('RATES_FEED',   'https://open.er-api.com/v6/latest/USD');
define('RATES_BACKUP', 'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json');

function fxHttpGet($url) {
    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_FOLLOWLOCATION => true,
            CURLOPT_TIMEOUT        => 12,
            CURLOPT_CONNECTTIMEOUT => 6,
            CURLOPT_USERAGENT      => 'avesta-fx/1.0',
        ]);
        $body = curl_exec($ch);
        $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        return ($body !== false && $code >= 200 && $code < 300) ? $body : null;
    }
    // Fallback for hosts without the curl extension
    $ctx  = stream_context_create(['http' => ['timeout' => 12, 'ignore_errors' => true]]);
    $body = @file_get_contents($url, false, $ctx);
    return $body === false ? null : $body;
}

function fxCleanTable($pairs) {
    $out = [];
    foreach ($pairs as $code => $val) {
        $up = strtoupper((string) $code);
        if (preg_match('/^[A-Z]{3}$/', $up) && is_numeric($val) && (float) $val > 0) {
            $out[$up] = (float) $val;
        }
    }
    return $out;
}

function fxFetchMarket() {
    $raw = fxHttpGet(RATES_FEED);
    if ($raw !== null) {
        $d = json_decode($raw, true);
        if (!empty($d['rates']['ZMW']) && !empty($d['rates']['USD'])) {
            return [
                'table'  => fxCleanTable($d['rates']),
                'as_of'  => isset($d['time_last_update_unix'])
                    ? date('Y-m-d H:i', (int) $d['time_last_update_unix'])
                    : date('Y-m-d H:i'),
                'source' => 'open.er-api.com',
            ];
        }
    }
    $raw = fxHttpGet(RATES_BACKUP);   // second feed if the first is down
    if ($raw !== null) {
        $d = json_decode($raw, true);
        if (!empty($d['usd'])) {
            $t = fxCleanTable($d['usd']);
            if (!empty($t['ZMW'])) {
                return ['table'  => $t,
                        'as_of'  => $d['date'] ?? date('Y-m-d'),
                        'source' => 'currency-api'];
            }
        }
    }
    return null;
}

// Walks an arbitrary JSON tree looking for the USD row, whatever shape BoZ uses
function fxHarvestUsd($node, &$out) {
    if (!is_array($node)) return;
    foreach ($node as $key => $val) {
        if (!is_array($val)) continue;

        $code = null;
        foreach (['currency', 'code', 'currencyCode', 'symbol'] as $k) {
            if (!empty($val[$k]) && is_string($val[$k])) {
                $code = strtoupper(trim($val[$k]));
                break;
            }
        }
        if ($code === null && is_string($key) && preg_match('/^[A-Z]{3}$/', strtoupper($key))) {
            $code = strtoupper($key);
        }

        if ($code === 'USD') {
            $buy = $sell = $mid = null;
            foreach ($val as $k2 => $v2) {
                if (!is_numeric($v2) || (float) $v2 <= 0) continue;
                $k2l = strtolower((string) $k2);
                if (strpos($k2l, 'buy') !== false || strpos($k2l, 'bid') !== false) {
                    $buy = (float) $v2;
                } elseif (strpos($k2l, 'sell') !== false || strpos($k2l, 'ask') !== false) {
                    $sell = (float) $v2;
                } elseif (strpos($k2l, 'mid') !== false || $k2l === 'rate' || $k2l === 'value') {
                    $mid = (float) $v2;
                }
            }
            if ($mid === null && $buy !== null && $sell !== null) $mid = ($buy + $sell) / 2;
            if ($mid !== null && $mid > 1) {   // kwacha per dollar is well above 1
                $out = ['mid' => $mid, 'buy' => $buy, 'sell' => $sell];
                return;
            }
        }

        fxHarvestUsd($val, $out);
        if ($out) return;
    }
}

function fxFetchBoz() {
    if (BOZ_JSON === '') return null;
    $raw = fxHttpGet(BOZ_JSON);
    if ($raw === null) return null;
    $data = json_decode($raw, true);
    if (!is_array($data)) return null;

    $usd = null;
    fxHarvestUsd($data, $usd);
    if (empty($usd['mid'])) return null;

    return [
        'zmw_per_usd' => $usd['mid'],
        'buy'         => $usd['buy'],
        'sell'        => $usd['sell'],
        'as_of'       => preg_match('/\b(20\d{2}-\d{2}-\d{2})\b/', $raw, $m) ? $m[1] : date('Y-m-d'),
        'source'      => 'Bank of Zambia',
    ];
}

/**
 * Reads the cached rate table. Never makes an outbound call, so it is safe to
 * call on every page render. Returns null if ?action=rates has never run.
 * The official BoZ kwacha rate overrides the market one when available.
 */
function fxTable() {
    if (!file_exists(RATES_CACHE)) return null;
    $d = json_decode(@file_get_contents(RATES_CACHE), true);
    if (empty($d['market']['table']['USD'])) return null;

    $t = $d['market']['table'];
    if (!empty($d['boz']['zmw_per_usd'])) {
        $t['ZMW'] = (float) $d['boz']['zmw_per_usd'];
    }
    return $t;
}

/**
 * Convert between any two currencies using the cached table.
 * Returns null if rates are unavailable or a currency is unknown.
 *
 * Use this for loan documents, statements — anything printed. Store the
 * ORIGINAL currency plus the rate used, and convert at display time. Never
 * write a converted figure into a record, or the next rate refresh silently
 * rewrites history.
 *
 *   define('AVESTA_LIB', true);
 *   require __DIR__ . '/api.php';
 *   $usd = fxConvert(50000, 'ZMW', 'USD');
 */
function fxConvert($amount, $from, $to) {
    $t    = fxTable();
    $from = strtoupper($from);
    $to   = strtoupper($to);
    if (!$t || empty($t[$from]) || empty($t[$to])) return null;
    return (float) $amount * ($t[$to] / $t[$from]);
}

// Let other PHP pages reuse fxConvert() without running the API router:
//   define('AVESTA_LIB', true); require __DIR__ . '/api.php';
if (defined('AVESTA_LIB')) return;


// ── LOAN MATHS ───────────────────────────────────────────────────────────────
/**
 * Works out where a loan stands: what is owed, what has been paid, what is
 * left, when it falls due and how late it is.
 *
 * Money is handled in ngwee (integer hundredths) wherever it is compared or
 * summed. Floats lose a ngwee here and there, and "balance == 0" then never
 * quite becomes true, leaving loans that look unpaid forever.
 */
/**
 * Everything about where one loan stands: what is owed, when it was due, how
 * late it is and what the delay penalty did to the figure signed at the start.
 *
 * $today exists so this can be asked about a date other than this minute. The
 * watchdog needs that — a rule about which loans are overdue has to agree with
 * what the borrower is shown on their own account page, and the only way to be
 * sure of that is for both to come through here. Left null it means today, so
 * every existing caller is unchanged.
 */
function loanSummary(array $r, ?string $today = null): array {
    $today = ($today !== null && preg_match('/^\d{4}-\d{2}-\d{2}$/', $today))
        ? $today : date('Y-m-d');

    $toNgwee = function ($v) {
        $n = (float) preg_replace('/[^0-9.\-]/', '', (string) $v);
        return (int) round($n * 100);
    };

    $principal = $toNgwee($r['loan_amt'] ?? 0);
    $total     = $toNgwee($r['total_repay'] ?? 0);
    $rate      = (float) preg_replace('/[^0-9.]/', '', (string) ($r['int_rate'] ?? 0));

    // Fall back to principal + interest if the form's total was never filled
    if ($total <= 0 && $principal > 0) {
        $total = (int) round($principal * (1 + $rate / 100));
    }

    $paid = 0;
    $payments = is_array($r['_payments'] ?? null) ? $r['_payments'] : [];
    foreach ($payments as $p) {
        $paid += $toNgwee($p['amount'] ?? 0);
    }

    // The balance is worked out after the delay penalty below, because past
    // the due date the total is no longer the figure written at signing.

    // Due date: disbursement plus the agreed number of weeks
    $weeks = av_weeks_from_duration($r['sel_dur'] ?? '');
    $due = null;
    $start = $r['disburse_date'] ?? '';
    if ($start !== '' && preg_match('/^\d{4}-\d{2}-\d{2}$/', $start) && $weeks > 0) {
        $ts = strtotime($start . ' +' . $weeks . ' weeks');
        if ($ts) $due = date('Y-m-d', $ts);
    }

    $daysLeft = null;
    if ($due !== null) {
        $daysLeft = (int) floor((strtotime($due) - strtotime($today)) / 86400);
    }

    // ── The delay penalty ────────────────────────────────────────────────
    //
    // Past the due date the published penalty replaces the term rate, so what
    // is owed is no longer the figure written at signing. Without this a loan
    // three months overdue showed staff the same balance it showed on day one.
    //
    // Two things decide whether it applies:
    //
    //  1. The record must have been signed under this engine. Anything with no
    //     terms_version was signed under the old additive rule (7.5% a week,
    //     in the record's own late_payment_rate) and that agreement binds as
    //     signed. Charging it today's penalty would be charging terms nobody
    //     agreed to, so those are flagged for a human instead.
    //  2. There must be a due date at all. No disbursement date, no ageing.
    //
    // Settled loans are left alone: a debt already paid cannot go overdue.
    $terms          = av_rates_terms_for_record($r);
    $penaltyApplied = false;
    $penaltyRate    = null;
    $signedTotal    = $total;
    $legacyOverdue  = false;

    $isOverdue = $due !== null && $daysLeft !== null && $daysLeft < 0;
    $settledAtSignedTerms = $total > 0 && $paid >= $total;

    if ($isOverdue && !$settledAtSignedTerms && $principal > 0 && $weeks > 0) {
        if ($terms['engine'] === 'ladder') {
            try {
                // The terms on the borrower's paper, not the terms in the file
                // today. Without this argument every loan already signed gets
                // whatever rates.json currently says, so changing the late
                // charge would reprice agreements nobody was asked about.
                $owing = av_amount_owing(
                    $principal, $weeks, $due, $today, $paid,
                    av_rates_cfg_for_version($terms['version'])
                );
                if ($owing['totalDue'] > $total) {
                    $total          = $owing['totalDue'];
                    $penaltyApplied = true;
                    $penaltyRate    = $owing['rateApplied'];
                }
            } catch (Throwable $e) {
                // An unpriceable record must not break the whole list. It
                // keeps its signed figures and is reported as such.
                error_log('loanSummary penalty skipped for '
                    . ($r['_key'] ?? 'unknown') . ': ' . $e->getMessage());
            }
        } else {
            $legacyOverdue = true;
        }
    }

    $balance = $total - $paid;
    if ($balance < 0) $balance = 0;

    $settled = $total > 0 && $balance === 0;
    $state = 'pending';
    if ($settled)                                   $state = 'settled';
    elseif ($due === null)                          $state = 'no_due_date';
    elseif ($daysLeft < 0)                          $state = 'overdue';
    elseif ($daysLeft <= 7)                         $state = 'due_soon';
    else                                            $state = 'on_track';

    return [
        'principal'    => round($principal / 100, 2),
        'total_due'    => round($total / 100, 2),
        'paid'         => round($paid / 100, 2),
        'balance'      => round($balance / 100, 2),
        'rate'         => $penaltyApplied ? $penaltyRate : $rate,
        'weeks'        => $weeks,
        'due_date'     => $due,
        'days_left'    => $daysLeft,
        'days_overdue' => ($daysLeft !== null && $daysLeft < 0) ? -$daysLeft : 0,
        'payments'     => count($payments),
        'settled'      => $settled,
        'state'        => $state,
        'percent_paid' => $total > 0 ? (int) round($paid * 100 / $total) : 0,

        // What the penalty did, so staff and the borrower see the same working
        // and nobody has to guess why a balance moved.
        'penalty_applied'  => $penaltyApplied,
        'penalty_rate'     => $penaltyRate,
        'signed_rate'      => $rate,
        'signed_total'     => round($signedTotal / 100, 2),
        'penalty_amount'   => $penaltyApplied ? round(($total - $signedTotal) / 100, 2) : 0,
        'terms_engine'     => $terms['engine'],
        'legacy_overdue'   => $legacyOverdue,
    ];
}

// ── ROUTER ────────────────────────────────────────────────────────────────────
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$action = $_GET['action'] ?? ($_POST['action'] ?? '');

// ── PING / HEALTH CHECK ──────────────────────────────────────────────────────
if ($action === 'ping') {
    // Public, because it is how anything checks the site is answering at all:
    // the tests wait on it and an uptime monitor has no session. So it says
    // that the server is up, and nothing a stranger has no business knowing.
    //
    // The diagnostics below used to be in this answer for anybody who asked.
    // A PHP version number tells someone looking for a way in which holes to
    // try, and how many applications a lender is holding is the lender's
    // business. They are kept for staff, who are who the "visit
    // api.php?action=ping" line on the settings page is written for.
    $out = [
        'ok'      => true,
        'message' => 'Avesta JSON API is running',
        'ts'      => date('c'),
    ];
    if (av_at_least('staff')) {
        // Needed for the mail check below; notify-lib.php is not loaded this
        // early, and ping must not depend on the order of anything else.
        require_once __DIR__ . '/mailer-lib.php';
        $out += [
            'records' => count(loadRecords()),
            'php'     => phpversion(),
            'docs_writable'    => is_writable(DOCS_DIR),
            'recovery_mail_available' => av_mail_available(),
            'post_max_size'    => ini_get('post_max_size'),
            'upload_max_filesize' => ini_get('upload_max_filesize'),
            'memory_limit'     => ini_get('memory_limit'),
            'user_ini_active'  => file_exists(__DIR__ . '/.user.ini'),
        ];
    }
    jsonOut($out);
}

// ── SUBMIT NEW APPLICATION (from index.html) ─────────────────────────────────
// A browser re-issues a POST as a GET when it follows a 301 or 302, which is
// what a www → apex redirect and an http → https upgrade both are. Such a
// request used to fall past the branch below to the friendly default and come
// back 200 ok:true, so the page told the applicant their application was in
// while nothing had been stored — not the application, not the NRC scans, not
// the payslip. An application this server did not store must never answer ok.
if ($action === 'submit' && $method !== 'POST') {
    jsonOut(['ok' => false, 'error' => 'POST required'], 405);
}

if ($method === 'POST' && ($action === 'submit' || $action === '')) {
    // Every page is behind the gate, so an application can only come from a
    // signed-in visitor. Leaving this open would let anyone fill the store
    // with junk records and documents.
    requireRole(['admin', 'staff', 'borrower']);
    $raw = file_get_contents('php://input');

    // Detect the classic "request was too big" failure mode: Content-Length
    // header shows the real size the browser sent, but PHP discarded the
    // body because it exceeded post_max_size. In that case $raw is empty
    // or much shorter than what was actually sent.
    $contentLength = isset($_SERVER['CONTENT_LENGTH']) ? (int) $_SERVER['CONTENT_LENGTH'] : 0;
    if ($contentLength > 0 && strlen($raw) === 0 && empty($_POST)) {
        $postMaxBytes = iniSizeToBytes(ini_get('post_max_size'));
        jsonOut([
            'ok' => false,
            'error' => 'Upload too large for server limit. Sent ' .
                round($contentLength / 1024 / 1024, 1) . 'MB but server allows ' .
                round($postMaxBytes / 1024 / 1024, 1) . 'MB (post_max_size). ' .
                'Try fewer/smaller documents, or ask your host to raise post_max_size.',
            'sent_mb' => round($contentLength / 1024 / 1024, 1),
            'limit_mb' => round($postMaxBytes / 1024 / 1024, 1),
        ], 413);
    }

    $payload = null;
    if (!empty($_POST['payload'])) {
        $payload = json_decode($_POST['payload'], true);
    } elseif ($raw) {
        $payload = json_decode($raw, true);
    }

    if (!is_array($payload)) {
        $jsonErr = json_last_error_msg();
        jsonOut(['ok' => false, 'error' => 'Invalid or missing JSON payload (' . $jsonErr . '). Received ' . strlen($raw) . ' bytes.'], 400);
    }

    // The lock covers the read as well as the write: two requests that both
    // read this book will each write back a copy without the other's change.
    av_lock_records();
    $records = loadRecords();

    if (count($records) >= MAX_RECORDS) {
        jsonOut(['ok' => false, 'error' => 'Record limit reached. Contact admin.'], 507);
    }

    $payload = sanitize($payload);

    // Server-authoritative loan maths. Never trust rate/total figures supplied
    // by browser JavaScript: a borrower can edit client-side fields.
    $loanAmount = (float) preg_replace('/[^0-9.\-]/', '', (string) ($payload['loan_amt'] ?? $payload['loan_amount'] ?? 0));
    $durationText = trim((string) ($payload['sel_dur'] ?? $payload['loan_duration'] ?? ''));
    if ($loanAmount <= 0 || $loanAmount > 10000000) {
        jsonOut(['ok' => false, 'error' => 'Enter a valid loan amount greater than zero.'], 422);
    }
    if (!preg_match('/^(\d+)\s+Weeks?/i', $durationText, $m)) {
        jsonOut(['ok' => false, 'error' => 'Select a valid loan duration before submitting.'], 422);
    }
    $weeks = (int) $m[1];
    if ($weeks < 1) {
        jsonOut(['ok' => false, 'error' => 'Loan duration is outside the supported range.'], 422);
    }
    // Priced from assets/avesta/rates.json via rates-lib.php, which is the one
    // published table. This block used to carry a hard-coded table of its own,
    // with a linear extrapolation past four weeks that priced the eight-week
    // term five points above what the published table charges for it.
    // scripts/check-rates.mjs and tests/rates.test.mjs now both fail if any
    // such copy reappears here.
    try {
        $quote = av_quote((int) round($loanAmount * 100), $weeks);
    } catch (InvalidArgumentException $e) {
        jsonOut(['ok' => false, 'error' => 'That loan term is not offered. Choose a published term.'], 422);
    } catch (RuntimeException $e) {
        // A missing or malformed table must stop the application, not price it
        // at zero and save a binding record.
        error_log('Avesta rate table unusable: ' . $e->getMessage());
        jsonOut(['ok' => false, 'error' => 'Pricing is unavailable right now. Please try again shortly.'], 503);
    }
    $canonicalRate     = $quote['rate'];
    $canonicalInterest = round($quote['interest'] / 100, 2);
    $canonicalTotal    = round($quote['total'] / 100, 2);
    $payload['terms_version'] = $quote['version'];

    // Which of the three ways in this is, and whether it carries what that
    // way asks for. The form shows the applicant their own list; this is the
    // check that actually holds, because a browser field can be edited.
    //
    // An application with no category is accepted as before — the form did
    // not always ask, and refusing those would reject anything started before
    // the chooser shipped. categories.json closes that with requireCategory.
    // Whether this applicant is actually on an employer's register. The
    // employer channel is the one that asks for no bank statement and takes
    // no security, so the answer has to come from the register rather than
    // from the form: a tab in a browser can be edited, an enrolment cannot.
    require_once __DIR__ . '/employers-lib.php';
    $applicantUid = (string) ($_SESSION['uid'] ?? '');
    $isEnrolled = false;
    if ($applicantUid !== '') {
        try {
            $isEnrolled = av_employer_active_enrolment($applicantUid) !== null;
        } catch (Throwable $e) {
            // An unreadable register must not silently promote somebody into
            // the lightest-paperwork channel.
            error_log('Avesta employer register unreadable during submit: ' . $e->getMessage());
            $isEnrolled = false;
        }
    }

    try {
        $missing = av_category_missing($payload, null, $isEnrolled);
        if ($missing !== []) {
            jsonOut([
                'ok'      => false,
                'error'   => 'Some things are still needed: ' . implode('; ', $missing) . '.',
                'missing' => $missing,
            ], 422);
        }
        $catKey = trim((string) ($payload['applicant_category'] ?? ''));
        if ($catKey !== '') {
            $payload['applicant_category']  = $catKey;
            $payload['categories_version']  = av_categories_load()['version'] ?? null;
        }
    } catch (RuntimeException $e) {
        // A missing or malformed category table must not quietly accept an
        // application with no documents at all.
        error_log('Avesta category table unusable: ' . $e->getMessage());
        jsonOut(['ok' => false, 'error' => 'Applications are unavailable right now. Please try again shortly.'], 503);
    }

    // Which employer this is actually against. For somebody already on the
    // register this overwrites whatever the browser sent: an edited form field
    // must not be able to point a deduction at another company's payroll.
    require_once __DIR__ . '/employers-lib.php';
    try {
        // av_user(), not a field from the request: the enrolment that binds
        // this application is the signed-in account's own.
        $who   = av_user();
        $bound = av_employer_bind($payload, (string) ($who['id'] ?? ''),
                                  av_employer_required_by_config());
        if (!$bound['ok']) jsonOut(['ok' => false, 'error' => $bound['error']], 422);
        $payload = $bound['payload'];
    } catch (Throwable $e) {
        // The register being unreadable must not take applications down with
        // it; the channel falls back to the free text it used before.
        error_log('Avesta employer register unusable: ' . $e->getMessage());
    }

    $payload['loan_amt'] = round($loanAmount, 2);
    $payload['loan_amount'] = round($loanAmount, 2);
    $payload['int_rate'] = $canonicalRate;
    $payload['interest_rate'] = $canonicalRate;
    $payload['total_int'] = $canonicalInterest;
    $payload['total_interest'] = $canonicalInterest;
    $payload['total_repay'] = $canonicalTotal;
    $payload['total_repayment'] = $canonicalTotal;

    // The duration text carries a rate, and it was the only priced thing on
    // the record the server did not rewrite — so a record could read
    // "8 Weeks (50% interest)" while int_rate beside it said 55. That number
    // is what the applicant read and signed, so the record contradicted its
    // own paperwork. It now says what is charged.
    //
    // What they were shown is kept rather than painted over: if the two ever
    // disagree it is evidence, and the watchdog reads it to find the records
    // where they do.
    $submitted = trim((string) ($payload['sel_dur'] ?? ''));
    $canonicalDuration = av_canonical_duration($weeks, (float) $canonicalRate);
    if ($submitted !== '' && $submitted !== $canonicalDuration) {
        $payload['sel_dur_submitted'] = $submitted;
    }
    $payload['sel_dur'] = $canonicalDuration;
    $payload['loan_duration'] = $canonicalDuration;

    $payload['_loan_math_source'] = 'server';

    if (empty($payload['_key'])) {
        $payload['_key'] = 'avesta_submission_' . str_replace(
            ['.', ' ', ':', '-', '/'], '_',
            $payload['submitted_at'] ?? (string) (microtime(true) * 1000)
        );
    }
    if (empty($payload['status'])) {
        $payload['status'] = 'New Application';
    }
    // Stamp the submitting account so a borrower can retrieve their own record
    $submitter = av_user();
    if ($submitter !== null && empty($payload['_owner'])) {
        $payload['_owner']    = $submitter['id'];
        $payload['_owner_by'] = $submitter['username'];
    }

    // Extract base64 documents to real files, replace with URLs
    try {
        $payload = extractDocuments($payload, $payload['_key']);
    } catch (RuntimeException $e) {
        jsonOut(['ok' => false, 'error' => $e->getMessage()], $e->getCode() === 422 ? 422 : 500);
    }

    $records[] = $payload;

    if (saveRecords($records)) {
        av_audit('application.submitted', $payload['_key']);

        // Tell somebody, from here rather than from a browser tab that may not
        // be open. It never throws and is never allowed to change the answer
        // below: the application is already stored and accepted, and losing it
        // because a mail server was down would be the worst trade here.
        require_once __DIR__ . '/notify-lib.php';
        $told = av_notify_new_application($payload);
        if ($told['sent']) {
            av_audit('application.notified', $payload['_key'],
                     ['sent' => count($told['sent']), 'failed' => count($told['failed'])]);
        }

        jsonOut(['ok' => true, 'message' => 'Saved', '_key' => $payload['_key']]);
    } else {
        jsonOut(['ok' => false, 'error' => 'Failed to write to disk — check folder permissions'], 500);
    }
}

// ── GET ALL RECORDS (admin portal + staff tab) ───────────────────────────────
if ($action === 'getRecords' || $action === 'list') {
    $me = requireRole(['admin', 'staff', 'borrower']);
    $records = loadRecords();

    // A borrower sees only their own application, never anyone else's
    if ($me['role'] === 'borrower') {
        $mine = array_values(array_filter(loadRecords(), function ($r) use ($me) {
            return ($r['_owner'] ?? '') === $me['id'];
        }));
        foreach ($mine as &$__m) { $__m['_summary'] = loanSummary($__m); }
        unset($__m);
        jsonOut(['records' => $mine, 'total' => count($mine)]);
    }
    av_audit('records.list');
    // Attach the loan position so the portal never recomputes it in JavaScript
    // and risk the two disagreeing about what a borrower owes.
    foreach ($records as &$__r) { $__r['_summary'] = loanSummary($__r); }
    unset($__r);
    jsonOut(['records' => $records, 'total' => count($records)]);
}

// ── UPDATE STATUS ─────────────────────────────────────────────────────────────
if ($action === 'updateStatus') {
    requireRole(['admin', 'staff']);
    if ($method !== 'POST') jsonOut(['ok' => false, 'error' => 'POST required'], 405);
    $key    = $_POST['key'] ?? '';
    $status = $_POST['status'] ?? '';

    if (!$key || !$status) {
        jsonOut(['ok' => false, 'msg' => 'Missing key or status'], 400);
    }

    av_lock_records();
    $records = loadRecords();
    $found = false;
    foreach ($records as &$r) {
        if (($r['_key'] ?? '') === $key) {
            av_audit('record.status_changed', $key,
                     ['from' => $r['status'] ?? null, 'to' => $status]);
            $r['status'] = $status;
            $found = true;
            break;
        }
    }
    unset($r);

    if (!$found) {
        jsonOut(['ok' => false, 'msg' => 'Record not found'], 404);
    }

    if (saveRecords($records)) {
        jsonOut(['ok' => true]);
    } else {
        jsonOut(['ok' => false, 'error' => 'Failed to save'], 500);
    }
}

// ── DELETE RECORD ──────────────────────────────────────────────────────────────
if ($action === 'deleteRecord') {
    requireRole(['admin']);   // deletion is irreversible — admins only
    if ($method !== 'POST') jsonOut(['ok' => false, 'error' => 'POST required'], 405);
    $key = $_POST['key'] ?? '';

    if (!$key) {
        jsonOut(['ok' => false, 'msg' => 'Missing key'], 400);
    }

    av_lock_records();
    av_purge_expired_deleted();
    $records    = loadRecords();
    $before_rows = $records;
    $before      = count($records);
    $records = array_values(array_filter($records, function($r) use ($key) {
        return ($r['_key'] ?? '') !== $key;
    }));

    if (count($records) === $before) {
        jsonOut(['ok' => false, 'msg' => 'Record not found'], 404);
    }

    /* Moved, not destroyed. The documents stay on disk until the bin purges
     * them, because a delete that takes the NRC scans with it immediately
     * cannot be undone, and the whole point of the 48 hours is that it can. */
    $removed = null;
    foreach ($before_rows as $r) {
        if (($r['_key'] ?? '') === $key) { $removed = $r; break; }
    }
    if ($removed !== null) {
        $removed['_deleted_at'] = time();
        $removed['_deleted_by'] = (string) (av_user()['username'] ?? '');
        $bin = loadDeleted();
        // A second delete of the same key must not leave two copies in the bin.
        $bin = array_values(array_filter($bin, function ($r) use ($key) {
            return ($r['_key'] ?? '') !== $key;
        }));
        $bin[] = $removed;
        saveDeleted($bin);
    }
    av_audit('record.deleted', $key, ['to' => 'recycle_bin', 'hours' => AV_RECYCLE_HOURS]);

    if (saveRecords($records)) {
        jsonOut(['ok' => true, 'recycled' => true, 'hours' => AV_RECYCLE_HOURS]);
    } else {
        jsonOut(['ok' => false, 'error' => 'Failed to save'], 500);
    }
}

if ($action === 'importRecords') {
    /* Reading a spreadsheet into the loan book.
     *
     * This writes applicant data, so it runs in two passes. mode=preview reads
     * the file, works out what each row would do and returns that; nothing is
     * saved. mode=apply does it for real. The portal never calls apply without
     * showing the preview first, so nobody discovers what an import did by
     * finding it already done.
     *
     * Two rules the import does not bend. It never overwrites: a row matching
     * an existing application is reported as a duplicate and skipped, because
     * silently replacing a live loan record with a spreadsheet row is how a
     * disbursed loan loses its status. And an imported row is marked as
     * imported, with who brought it in - it has no uploaded documents and no
     * applicant behind it, and staff need to see that before approving one.
     */
    $me = requireRole(['admin']);
    if ($method !== 'POST') jsonOut(['ok' => false, 'error' => 'POST required'], 405);
    require_once __DIR__ . '/import-lib.php';

    $mode = ($_POST['mode'] ?? 'preview') === 'apply' ? 'apply' : 'preview';

    if (!isset($_FILES['file']) || ($_FILES['file']['error'] ?? 1) !== UPLOAD_ERR_OK) {
        $why = [UPLOAD_ERR_INI_SIZE => 'That file is larger than the server accepts.',
                UPLOAD_ERR_FORM_SIZE => 'That file is too large.',
                UPLOAD_ERR_PARTIAL => 'The upload did not finish.',
                UPLOAD_ERR_NO_FILE => 'No file was chosen.'];
        jsonOut(['ok' => false, 'error' => $why[$_FILES['file']['error'] ?? 4] ?? 'The upload failed.'], 400);
    }
    if (($_FILES['file']['size'] ?? 0) > 12 * 1024 * 1024) {
        jsonOut(['ok' => false, 'error' => 'That file is larger than 12 MB.'], 400);
    }
    $bytes = (string) @file_get_contents($_FILES['file']['tmp_name']);
    if ($bytes === '') jsonOut(['ok' => false, 'error' => 'That file is empty.'], 400);

    /* Trust the bytes, not the name: an .xlsx is a ZIP and a CSV is text, and
     * a file called .xlsx that is really a CSV is far more often a mistake
     * than an attack. */
    try {
        $rows = str_starts_with($bytes, "PK\x03\x04")
            ? av_xlsx_rows($bytes)
            : av_csv_rows($bytes);
    } catch (Throwable $e) {
        jsonOut(['ok' => false, 'error' => $e->getMessage()], 400);
    }
    if (count($rows) < 2) {
        jsonOut(['ok' => false, 'error' => 'That file has a header but no rows under it.'], 400);
    }

    /* Match columns by their heading, so a file with the columns in a
     * different order still lands in the right fields. The headings are the
     * ones the export writes, which makes export-edit-import the obvious
     * round trip. */
    $known = [
        'submitted'      => 'submitted_at',   'submitted at'   => 'submitted_at',
        'full name'      => 'full_name',      'name'           => 'full_name',
        'nrc / passport' => 'national_id',    'nrc'            => 'national_id',
        'national id'    => 'national_id',    'id'             => 'national_id',
        'date of birth'  => 'date_of_birth',  'dob'            => 'date_of_birth',
        'phone'          => 'phone',          'mobile'         => 'phone',
        'email'          => 'email',
        'address'        => 'address',
        'occupation'     => 'occupation',     'job'            => 'occupation',
        'monthly income' => 'monthly_income', 'income'         => 'monthly_income',
        'loan amount'    => 'loan_amount',    'amount'         => 'loan_amount',
        'purpose'        => 'loan_purpose',
        'term'           => 'loan_duration',  'duration'       => 'loan_duration',
        'applying as'    => 'category',       'category'       => 'category',
        'status'         => 'status',
        'disbursed on'   => 'disburse_date',
    ];
    $header = array_shift($rows);
    $map = [];
    foreach ($header as $i => $h) {
        $k = strtolower(trim(preg_replace('/\s+/', ' ', (string) $h)));
        if (isset($known[$k])) $map[$i] = $known[$k];
    }
    if (!in_array('full_name', $map, true) || !in_array('loan_amount', $map, true)) {
        jsonOut(['ok' => false,
            'error' => 'The file needs at least a "Full name" and a "Loan amount" column. '
                     . 'Download the Excel export and use its headings.',
            'headings_found' => array_values(array_filter(array_map('strval', $header)))], 400);
    }

    $existing = loadRecords();
    $seenIds = $seenNames = [];
    foreach ($existing as $r) {
        $id = preg_replace('/\W+/', '', strtolower((string) ($r['national_id'] ?? '')));
        if ($id !== '') $seenIds[$id] = true;
        $n = strtolower(trim((string) ($r['full_name'] ?? '')));
        $a = (string) (float) ($r['loan_amount'] ?? ($r['loan_amt'] ?? 0));
        if ($n !== '') $seenNames[$n . '|' . $a] = true;
    }

    $toAdd = [];
    $issues = [];
    $dupes = 0;
    foreach ($rows as $n => $row) {
        $lineNo = $n + 2;                       // 1 header + 1-based
        $rec = [];
        foreach ($map as $i => $field) {
            $rec[$field] = trim((string) ($row[$i] ?? ''));
        }
        $name = $rec['full_name'] ?? '';
        $amtRaw = str_replace([',', ' ', 'K', 'ZMW'], '', (string) ($rec['loan_amount'] ?? ''));

        if ($name === '' && $amtRaw === '') continue;        // a trailing blank row
        if ($name === '') { $issues[] = ['line' => $lineNo, 'why' => 'no name']; continue; }
        if (!is_numeric($amtRaw) || (float) $amtRaw <= 0) {
            $issues[] = ['line' => $lineNo, 'why' => 'the loan amount "' . $rec['loan_amount'] . '" is not a number', 'name' => $name];
            continue;
        }
        $rec['loan_amount'] = (string) (float) $amtRaw;

        $idKey = preg_replace('/\W+/', '', strtolower((string) ($rec['national_id'] ?? '')));
        $nameKey = strtolower(trim($name)) . '|' . (string) (float) $amtRaw;
        if (($idKey !== '' && isset($seenIds[$idKey])) || isset($seenNames[$nameKey])) {
            $dupes++;
            $issues[] = ['line' => $lineNo, 'why' => 'already in the loan book', 'name' => $name];
            continue;
        }
        if ($idKey !== '') $seenIds[$idKey] = true;
        $seenNames[$nameKey] = true;

        $rec['submitted_at'] = ($rec['submitted_at'] ?? '') !== ''
            ? $rec['submitted_at'] : date('c');
        $rec['status'] = ($rec['status'] ?? '') !== '' ? $rec['status'] : 'New Application';
        $rec['_key'] = 'avesta_submission_' . bin2hex(random_bytes(8));
        /* Marked, always. An imported row has no uploaded NRC and nobody
         * signed anything; staff must see that before they approve it. */
        $rec['_imported'] = true;
        $rec['_imported_at'] = date('c');
        $rec['_imported_by'] = (string) ($me['username'] ?? '');
        $toAdd[] = $rec;
    }

    $summary = [
        'ok'        => true,
        'mode'      => $mode,
        'file'      => (string) ($_FILES['file']['name'] ?? ''),
        'rows_read' => count($rows),
        'to_add'    => count($toAdd),
        'duplicates'=> $dupes,
        'problems'  => max(0, count($issues) - $dupes),
        'issues'    => array_slice($issues, 0, 50),
        'columns'   => array_values($map),
        'sample'    => array_slice(array_map(static fn ($r) => [
            'full_name' => $r['full_name'] ?? '', 'loan_amount' => $r['loan_amount'] ?? '',
            'national_id' => $r['national_id'] ?? '', 'status' => $r['status'] ?? '',
        ], $toAdd), 0, 5),
    ];

    if ($mode === 'preview') {
        av_audit('records.import_previewed', (string) ($_FILES['file']['name'] ?? ''),
            ['would_add' => count($toAdd)]);
        jsonOut($summary);
    }

    if (!$toAdd) {
        jsonOut($summary + ['added' => 0,
            'msg' => 'Nothing was added: every row was already in the loan book or could not be read.']);
    }

    av_lock_records();
    $all = loadRecords();
    foreach ($toAdd as $r) $all[] = $r;
    if (!saveRecords($all)) {
        jsonOut(['ok' => false, 'error' => 'The rows could not be saved.'], 500);
    }
    av_audit('records.imported', (string) ($_FILES['file']['name'] ?? ''),
        ['added' => count($toAdd), 'duplicates' => $dupes, 'by' => $me['username'] ?? '']);
    jsonOut($summary + ['added' => count($toAdd)]);
}

if ($action === 'exportRecords') {
    /* A download of the whole loan book is every applicant's name, NRC, phone,
     * address, income and borrowing in one file. That is the single most
     * sensitive thing this system can emit, so it is admin only and it is
     * written to the audit log with the name of whoever took it and how many
     * rows went out. The Data Protection Act expects that to be answerable. */
    $me = requireRole(['admin']);
    require_once __DIR__ . '/export-lib.php';

    $format = strtolower((string) ($_GET['format'] ?? 'xlsx'));
    if (!in_array($format, ['xlsx', 'pdf', 'csv'], true)) {
        jsonOut(['ok' => false, 'error' => 'Unknown format. Use xlsx, pdf or csv.'], 400);
    }

    /* The columns, and the order a person reads them in: who, how to reach
     * them, what they asked for, where it got to. Documents are deliberately
     * not here - an export is a spreadsheet, not a way to carry NRC scans out
     * of the system in bulk. */
    $cols = [
        'submitted_at'    => 'Submitted',
        'full_name'       => 'Full name',
        'national_id'     => 'NRC / passport',
        'date_of_birth'   => 'Date of birth',
        'phone'           => 'Phone',
        'email'           => 'Email',
        'address'         => 'Address',
        'occupation'      => 'Occupation',
        'monthly_income'  => 'Monthly income',
        'loan_amount'     => 'Loan amount',
        'loan_purpose'    => 'Purpose',
        'loan_duration'   => 'Term',
        'category'        => 'Applying as',
        'status'          => 'Status',
        'disburse_date'   => 'Disbursed on',
    ];

    $records = loadRecords();
    $rows = [];
    foreach ($records as $r) {
        $line = [];
        foreach (array_keys($cols) as $k) {
            $v = $r[$k] ?? ($k === 'loan_amount' ? ($r['loan_amt'] ?? '') : '');
            if (is_array($v)) $v = implode(', ', $v);
            $line[] = (string) $v;
        }
        $rows[] = $line;
    }

    av_audit('records.exported', $format, ['rows' => count($rows), 'by' => $me['username'] ?? '']);

    $stamp = date('Y-m-d');
    $name  = 'Avesta_Applications_' . $stamp;
    $head  = array_values($cols);

    if ($format === 'csv') {
        header('Content-Type: text/csv; charset=UTF-8');
        header('Content-Disposition: attachment; filename="' . $name . '.csv"');
        // The BOM is what makes Excel open a UTF-8 CSV without mangling names.
        echo "\xEF\xBB\xBF";
        $out = fopen('php://output', 'w');
        fputcsv($out, $head);
        foreach ($rows as $line) fputcsv($out, $line);
        fclose($out);
        exit;
    }

    if ($format === 'xlsx') {
        $body = av_xlsx($head, $rows, 'Applications');
        header('Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        header('Content-Disposition: attachment; filename="' . $name . '.xlsx"');
    } else {
        $body = av_pdf_table('Avesta Enterprises  -  loan book', $head, $rows,
            count($rows) . ' application' . (count($rows) === 1 ? '' : 's') . '  -  exported ' . $stamp);
        header('Content-Type: application/pdf');
        header('Content-Disposition: attachment; filename="' . $name . '.pdf"');
    }
    header('Content-Length: ' . strlen($body));
    header('Cache-Control: no-store');
    echo $body;
    exit;
}

if ($action === 'listDeleted') {
    requireRole(['admin']);
    av_purge_expired_deleted();
    $out = [];
    foreach (loadDeleted() as $r) {
        $at = (int) ($r['_deleted_at'] ?? 0);
        $out[] = [
            '_key'         => (string) ($r['_key'] ?? ''),
            'full_name'    => (string) ($r['full_name'] ?? ''),
            'loan_amount'  => $r['loan_amount'] ?? ($r['loan_amt'] ?? ''),
            'status'       => (string) ($r['status'] ?? ''),
            'submitted_at' => (string) ($r['submitted_at'] ?? ''),
            'deleted_at'   => $at ? date('c', $at) : '',
            'deleted_by'   => (string) ($r['_deleted_by'] ?? ''),
            // What the portal shows as "time left"; never negative.
            'expires_in_minutes' => $at
                ? max(0, (int) round((($at + AV_RECYCLE_HOURS * 3600) - time()) / 60))
                : AV_RECYCLE_HOURS * 60,
        ];
    }
    usort($out, function ($a, $b) { return strcmp($b['deleted_at'], $a['deleted_at']); });
    jsonOut(['ok' => true, 'deleted' => $out, 'hours' => AV_RECYCLE_HOURS]);
}

if ($action === 'restoreRecord') {
    requireRole(['admin']);
    if ($method !== 'POST') jsonOut(['ok' => false, 'error' => 'POST required'], 405);
    $key = $_POST['key'] ?? '';
    if (!$key) jsonOut(['ok' => false, 'error' => 'Missing key'], 400);

    av_purge_expired_deleted();
    av_lock_records();
    $bin   = loadDeleted();
    $found = null;
    $rest  = [];
    foreach ($bin as $r) {
        if ($found === null && ($r['_key'] ?? '') === $key) { $found = $r; continue; }
        $rest[] = $r;
    }
    if ($found === null) {
        jsonOut(['ok' => false,
            'error' => 'That record is not in the recycle bin. If more than '
                     . AV_RECYCLE_HOURS . ' hours have passed it has been destroyed.'], 404);
    }
    unset($found['_deleted_at'], $found['_deleted_by']);

    $records = loadRecords();
    foreach ($records as $r) {
        if (($r['_key'] ?? '') === $key) {
            jsonOut(['ok' => false, 'error' => 'A record with that key is already in the loan book.'], 409);
        }
    }
    $records[] = $found;
    if (!saveRecords($records)) {
        jsonOut(['ok' => false, 'error' => 'Failed to restore'], 500);
    }
    saveDeleted($rest);
    av_audit('record.restored', $key);
    jsonOut(['ok' => true]);
}

// ── UPDATE FULL RECORD (used by Edit form in staff/admin) ────────────────────
if ($action === 'updateRecord') {
    requireRole(['admin', 'staff']);
    if ($method !== 'POST') jsonOut(['ok' => false, 'error' => 'POST required'], 405);
    $raw = file_get_contents('php://input');
    $payload = !empty($_POST['payload']) ? json_decode($_POST['payload'], true) : json_decode($raw, true);

    if (!is_array($payload) || empty($payload['_key'])) {
        jsonOut(['ok' => false, 'error' => 'Invalid payload or missing _key'], 400);
    }

    // If new documents were attached during edit, extract them too
    try {
        $payload = extractDocuments($payload, $payload['_key']);
    } catch (RuntimeException $e) {
        jsonOut(['ok' => false, 'error' => $e->getMessage()], $e->getCode() === 422 ? 422 : 500);
    }

    av_lock_records();
    $records = loadRecords();
    $found = false;
    foreach ($records as &$r) {
        if (($r['_key'] ?? '') === $payload['_key']) {
            av_audit('record.edited', $payload['_key'],
                     ['fields' => array_keys($payload)]);
            $r = array_merge($r, sanitize($payload));
            $found = true;
            break;
        }
    }
    unset($r);

    if (!$found) {
        jsonOut(['ok' => false, 'msg' => 'Record not found'], 404);
    }

    if (saveRecords($records)) {
        jsonOut(['ok' => true]);
    } else {
        jsonOut(['ok' => false, 'error' => 'Failed to save'], 500);
    }
}

// ── EXCHANGE RATES (currency converter on index.html + admin portal) ─────────
if ($action === 'rates') {
    $now   = time();
    $force = isset($_GET['refresh']);
    $cache = file_exists(RATES_CACHE)
        ? (json_decode(@file_get_contents(RATES_CACHE), true) ?: [])
        : [];

    $marketFresh = !empty($cache['market']['table'])
        && ($now - (int) ($cache['market']['at'] ?? 0)) < RATES_TTL;
    $bozFresh = !empty($cache['boz'])
        && ($now - (int) ($cache['boz']['at'] ?? 0)) < BOZ_TTL;

    if ($force || !$marketFresh) {
        $m = fxFetchMarket();
        if ($m !== null) { $m['at'] = $now; $cache['market'] = $m; }
    }
    if ($force || !$bozFresh) {
        $b = fxFetchBoz();
        if ($b !== null) { $b['at'] = $now; $cache['boz'] = $b; }
    }

    // If the market feed is unreachable but we hold an official BoZ rate,
    // serve a minimal kwacha/dollar table rather than nothing. ZMW<->USD is
    // the conversion that actually matters here, and it needs only that rate.
    if (empty($cache['market']['table']) && !empty($cache['boz']['zmw_per_usd'])) {
        $cache['market'] = [
            'table'  => ['USD' => 1.0, 'ZMW' => (float) $cache['boz']['zmw_per_usd']],
            'as_of'  => $cache['boz']['as_of'] ?? date('Y-m-d'),
            'source' => 'Bank of Zambia (kwacha only — market feed unreachable)',
            'at'     => (int) ($cache['boz']['at'] ?? $now),
        ];
    }

    // Nothing fresh and nothing cached — say so plainly rather than guessing
    if (empty($cache['market']['table'])) {
        jsonOut([
            'ok'    => false,
            'error' => 'Could not reach any rate source. Check that this server allows outbound HTTPS connections.',
        ], 502);
    }

    @file_put_contents(RATES_CACHE, json_encode($cache));

    $market = $cache['market'];
    $boz    = $cache['boz'] ?? null;
    $mAt    = (int) ($market['at'] ?? 0);

    jsonOut([
        'ok'         => true,
        'base'       => 'USD',
        'table'      => $market['table'],
        'as_of'      => $market['as_of'] ?? null,
        'feed'       => $market['source'] ?? null,
        'fetched_at' => $mAt,
        'stale'      => ($now - $mAt) > RATES_TTL,
        'boz'        => $boz ? [
            'official'    => true,
            'zmw_per_usd' => $boz['zmw_per_usd'],
            'buy'         => $boz['buy'],
            'sell'        => $boz['sell'],
            'as_of'       => $boz['as_of'],
            'source'      => $boz['source'],
            'stale'       => ($now - (int) ($boz['at'] ?? 0)) > BOZ_TTL,
        ] : [
            'official' => false,
            'note'     => 'BoZ endpoint not configured — set BOZ_JSON in api.php to use the official rate.',
        ],
    ]);
}

// ── SET OFFICIAL BANK OF ZAMBIA RATE ─────────────────────────────────────────
// boz.zm is a JavaScript app with no readable API and no static file (the
// DAILY_RATES.xlsx link returns the app shell, not a spreadsheet), so the
// official rate has to be pushed in rather than pulled. Three ways to do it:
//
//   1. By hand from the admin portal — Currency Rates page, takes 20 seconds.
//   2. From a scheduled browser-automation job (TinyFish, Playwright, etc.)
//      that reads boz.zm once a day and POSTs the result here.
//   3. curl, from your own cron:
//        curl -X POST "https://yourdomain/api.php?action=setBoz" \
//             -H "Content-Type: application/json" \
//             -d '{"token":"YOUR_TOKEN","buy":19.5746,"sell":19.6246,"as_of":"2026-09-16"}'
//
// Set BOZ_PUSH_TOKEN below to something long and random before using this.
// While it is empty the endpoint refuses every request.
if ($action === 'setBoz') {
    // Two ways in, and only one of them needs a token:
    //   a signed-in admin or staff member — the session is the proof, or
    //   an unattended job (cron, browser automation) holding BOZ_PUSH_TOKEN.
    // Requiring the token from a signed-in user would mean the admin panel
    // could never save a rate on a fresh install.
    $bodyPeek = json_decode((string) file_get_contents('php://input'), true);
    $hasToken = BOZ_PUSH_TOKEN !== '' && is_array($bodyPeek)
                && hash_equals(BOZ_PUSH_TOKEN, (string) ($bodyPeek['token'] ?? ''));
    if (!$hasToken) {
        requireRole(['admin', 'staff']);
    }

    $raw  = file_get_contents('php://input');
    $body = json_decode($raw, true);
    if (!is_array($body)) $body = $_POST;

    $token = (string) ($body['token'] ?? $_GET['token'] ?? '');
    // hash_equals compares in constant time so the token can't be guessed
    // one character at a time by timing the responses
    if (!hash_equals(BOZ_PUSH_TOKEN, $token)) {
        jsonOut(['ok' => false, 'error' => 'Not authorised'], 401);
    }

    $buy  = isset($body['buy'])  ? (float) $body['buy']  : 0;
    $sell = isset($body['sell']) ? (float) $body['sell'] : 0;
    $mid  = isset($body['mid'])  ? (float) $body['mid']  : 0;
    if ($mid <= 0 && $buy > 0 && $sell > 0) $mid = ($buy + $sell) / 2;
    if ($mid <= 0 && $buy > 0)  $mid = $buy;
    if ($mid <= 0 && $sell > 0) $mid = $sell;

    // Sanity band. A fat-fingered 1.96 or 196 would silently misprice every
    // quote on the site, so refuse anything outside plausible kwacha territory.
    if ($mid < 5 || $mid > 200) {
        jsonOut(['ok' => false,
                 'error' => 'Rate ' . $mid . ' is outside the plausible range (5-200 kwacha per dollar). Not saved.'], 422);
    }

    $asOf = (string) ($body['as_of'] ?? date('Y-m-d'));
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $asOf)) $asOf = date('Y-m-d');

    $cache = file_exists(RATES_CACHE)
        ? (json_decode(@file_get_contents(RATES_CACHE), true) ?: []) : [];

    // The converter needs the market table for non-kwacha pairs; fetch it if
    // this is the first thing to ever populate the cache.
    if (empty($cache['market']['table'])) {
        $m = fxFetchMarket();
        if ($m !== null) { $m['at'] = time(); $cache['market'] = $m; }
    }

    $cache['boz'] = [
        'zmw_per_usd' => $mid,
        'buy'         => $buy > 0 ? $buy : null,
        'sell'        => $sell > 0 ? $sell : null,
        'as_of'       => $asOf,
        'source'      => (string) ($body['source'] ?? 'Bank of Zambia'),
        'at'          => time(),
    ];

    if (@file_put_contents(RATES_CACHE, json_encode($cache)) === false) {
        jsonOut(['ok' => false, 'error' => 'Could not write rates_cache.json — check folder permissions'], 500);
    }

    jsonOut(['ok' => true, 'saved' => $cache['boz'],
             'message' => 'Official rate saved: K' . number_format($mid, 4) . ' per USD (' . $asOf . ')']);
}

// ── WHO AM I ─────────────────────────────────────────────────────────────────
if ($action === 'me') {
    $u = av_user();
    jsonOut($u ? ['ok' => true, 'user' => $u] : ['ok' => false, 'auth' => 'required'], $u ? 200 : 401);
}

// ── USER MANAGEMENT (admins only) ────────────────────────────────────────────
if ($action === 'users') {
    requireRole(['admin']);
    $out = [];
    foreach (av_load_users() as $u) {
        unset($u['pass_hash'], $u['auth_version']);          // never leaves the server
        $out[] = $u;
    }
    jsonOut(['ok' => true, 'users' => $out, 'total' => count($out)]);
}

if ($action === 'createUser') {
    $me = requireRole(['admin']);
    if ($method !== 'POST') jsonOut(['ok' => false, 'error' => 'POST required'], 405);
    $b = json_decode((string) file_get_contents('php://input'), true) ?: $_POST;
    $requestedRole = (string) ($b['role'] ?? 'staff');

    /* Handing out administrator rights is a super admin's decision.
     *
     * This used to guard 'super_admin' alone. requireRole(['admin']) above
     * reads as "admin or above", so any admin could create another admin —
     * and that new admin could create more. An account meant to work the
     * loan book could grant the same power to anybody, and the only trace
     * was a user.created line that looked like every other one.
     *
     * Staff and borrower accounts are still ordinary admin work; this takes
     * nothing away from the day job. */
    if (in_array($requestedRole, ['admin', 'super_admin'], true)
        && ($me['role'] ?? '') !== 'super_admin') {
        av_audit('api.forbidden_privileged_create', (string) ($b['username'] ?? ''),
            ['role' => $requestedRole, 'by' => $me['username'] ?? '']);
        jsonOut(['ok' => false,
            'error' => 'Only a Super Admin can create an administrator account.'], 403);
    }
    $r = av_create_user((string) ($b['username'] ?? ''), (string) ($b['password'] ?? ''),
                        (string) ($b['name'] ?? ''), $requestedRole, (string) ($b['email'] ?? ''));
    if ($r['ok']) av_audit('user.created', $r['user']['username'], ['role' => $r['user']['role']]);
    jsonOut($r, $r['ok'] ? 200 : 400);
}

if ($action === 'setUserRole') {
    /* Change an existing account's role — "give admin access to another
     * person", which until now could not be done from the portal at all.
     * The only way to make somebody an admin was to create a second account
     * for them, leaving the old one behind.
     *
     * Super admin only, and strictly: requireRole(['super_admin']) admits
     * nobody else, because its "or above" clause and its list are the same
     * role here. */
    $me = requireRole(['super_admin']);
    if ($method !== 'POST') jsonOut(['ok' => false, 'error' => 'POST required'], 405);
    $b    = json_decode((string) file_get_contents('php://input'), true) ?: $_POST;
    $id   = (string) ($b['id'] ?? '');
    $role = (string) ($b['role'] ?? '');

    /* Refused, not coerced. av_create_user() quietly rewrites an unknown
     * role to 'borrower', which is a reasonable default when someone is
     * signing up and a dangerous one here: a typo in a promotion would
     * silently demote the person instead of failing. */
    $allowed = ['super_admin', 'admin', 'staff', 'borrower', 'employer'];
    if (!in_array($role, $allowed, true)) {
        jsonOut(['ok' => false,
            'error' => 'Unknown role. Choose one of: ' . implode(', ', $allowed) . '.'], 400);
    }

    $target = av_require_manage_target($me, $id);

    // Demoting yourself is how an organisation locks itself out of its own
    // portal in one click, with the confirmation dialog already dismissed.
    if ($id === ($me['id'] ?? '')) {
        jsonOut(['ok' => false,
            'error' => 'You cannot change your own role. Ask another Super Admin.'], 400);
    }

    // An employer login sees one company's payroll and nothing else, so it is
    // meaningless without a company attached.
    if ($role === 'employer' && trim((string) ($target['employer_id'] ?? '')) === '') {
        jsonOut(['ok' => false,
            'error' => 'An employer login must be tied to an employer first.'], 400);
    }

    $was = (string) ($target['role'] ?? '');
    if ($was === $role) jsonOut(['ok' => true, 'user' => $target, 'unchanged' => true]);

    $users = av_load_users();
    foreach ($users as &$u) {
        if (($u['id'] ?? '') !== $id) continue;
        $u['role'] = $role;

        /* The session has to go with it.
         *
         * av_user() builds the caller's role from $_SESSION, not from this
         * file, so an account that is demoted here keeps administrator
         * rights until it happens to log out — backwards for the one action
         * somebody takes in a hurry. Rotating auth_version makes av_user()
         * wipe that session on its very next request, so the change applies
         * immediately and the person signs in again under the new role. */
        $u['auth_version'] = bin2hex(random_bytes(16));
        break;
    }
    unset($u);

    // Never leave the system with no way in.
    $liveAdmins = 0;
    foreach ($users as $u) {
        if (in_array(($u['role'] ?? ''), ['admin', 'super_admin'], true) && !empty($u['active'])) {
            $liveAdmins++;
        }
    }
    if ($liveAdmins === 0) {
        jsonOut(['ok' => false, 'error' => 'That would leave no active administrator.'], 400);
    }

    av_save_users($users);

    /* Granting administrator rights is the most consequential thing anybody
     * can do in this portal, so both roles are named. "role_changed" on its
     * own does not say what to, and a log you cannot read afterwards is not
     * a log. */
    av_audit('user.role_changed', $target['username'] ?? $id,
        ['from' => $was, 'to' => $role, 'by' => $me['username'] ?? '']);

    $fresh = null;
    foreach (av_load_users() as $u) {
        if (($u['id'] ?? '') === $id) { unset($u['pass_hash'], $u['auth_version']); $fresh = $u; break; }
    }
    jsonOut(['ok' => true, 'user' => $fresh]);
}

if ($action === 'setUserActive') {
    $me = requireRole(['admin']);
    if ($method !== 'POST') jsonOut(['ok' => false, 'error' => 'POST required'], 405);
    $b  = json_decode((string) file_get_contents('php://input'), true) ?: $_POST;
    $id = (string) ($b['id'] ?? '');
    $on = !empty($b['active']);

    av_require_manage_target($me, $id);

    if ($id === $me['id'] && !$on) {
        jsonOut(['ok' => false, 'error' => 'You cannot disable your own account.'], 400);
    }

    $users = av_load_users();
    $hit = false;
    foreach ($users as &$u) {
        if (($u['id'] ?? '') === $id) { $u['active'] = $on; $hit = true; break; }
    }
    unset($u);
    if (!$hit) jsonOut(['ok' => false, 'error' => 'User not found'], 404);

    // Never leave the system with no way in
    $liveAdmins = 0;
    foreach ($users as $u) {
        if (in_array(($u['role'] ?? ''), ['admin', 'super_admin'], true) && !empty($u['active'])) $liveAdmins++;
    }
    if ($liveAdmins === 0) {
        jsonOut(['ok' => false, 'error' => 'That would leave no active administrator.'], 400);
    }

    av_save_users($users);
    av_audit($on ? 'user.enabled' : 'user.disabled', $id);
    jsonOut(['ok' => true]);
}

if ($action === 'changePassword') {
    $me = requireRole(['admin', 'staff', 'borrower']);
    if ($method !== 'POST') jsonOut(['ok' => false, 'error' => 'POST required'], 405);
    $b  = json_decode((string) file_get_contents('php://input'), true) ?: $_POST;

    $target = (string) ($b['id'] ?? $me['id']);
    if ($target !== $me['id'] && !in_array($me['role'], ['admin', 'super_admin'], true)) {
        jsonOut(['ok' => false, 'error' => 'You can only change your own password.'], 403);
    }

    // Changing your own password requires proving you know the current one
    if ($target === $me['id']) {
        $row = av_find_user($me['username']);
        if (!$row || !password_verify((string) ($b['current'] ?? ''), $row['pass_hash'])) {
            jsonOut(['ok' => false, 'error' => 'Your current password is not correct.'], 400);
        }
    }

    $r = av_set_password($target, (string) ($b['password'] ?? ''));
    if ($r['ok']) {
        av_audit('user.password_changed', $target);
        // A temporary password has now been replaced by the person's own
        av_clear_must_change($target);
    }
    jsonOut($r, $r['ok'] ? 200 : 400);
}

// ── AUDIT LOG (admins only) ──────────────────────────────────────────────────
if ($action === 'auditLog') {
    requireRole(['admin']);
    $limit  = min(1000, max(1, (int) ($_GET['limit'] ?? 200)));
    $rows = av_audit_read($limit, (string) ($_GET['user'] ?? ''), (string) ($_GET['event'] ?? ''));
    jsonOut(['ok' => true, 'entries' => $rows, 'total' => count($rows)]);
}

// ── RECORD A REPAYMENT ───────────────────────────────────────────────────────
if ($action === 'addPayment') {
    $me = requireRole(['admin', 'staff']);
    if ($method !== 'POST') jsonOut(['ok' => false, 'error' => 'POST required'], 405);

    $b   = json_decode((string) file_get_contents('php://input'), true) ?: $_POST;
    $key = trim((string) ($b['key'] ?? ''));
    $amt = (float) preg_replace('/[^0-9.\-]/', '', (string) ($b['amount'] ?? 0));

    if ($key === '')  jsonOut(['ok' => false, 'error' => 'Which loan? No record key given.'], 400);
    if ($amt <= 0)    jsonOut(['ok' => false, 'error' => 'Enter an amount greater than zero.'], 400);
    if ($amt > 10000000) jsonOut(['ok' => false, 'error' => 'That amount looks wrong. Check it and try again.'], 422);

    // One attempt at recording a payment, identified by the caller.
    //
    // The portal gives up on this request after twelve seconds and tells the
    // staff member it failed. On shared hosting, behind a lock, past twelve
    // seconds happens — and the request it gave up on may have finished
    // perfectly well here. So the person who just took K500 in cash is told it
    // failed and does the sensible thing, which is to do it again. Nothing
    // stopped the second one, and the borrower was credited twice for money
    // they handed over once.
    //
    // Matching on amount and date instead would refuse real money: two
    // instalments of K500 in a day is an ordinary thing. Only the id can tell
    // a retry from a second payment.
    $requestId = substr(trim((string) ($b['request_id'] ?? '')), 0, 64);

    $date = (string) ($b['date'] ?? date('Y-m-d'));
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $date)) $date = date('Y-m-d');
    // A payment dated in the future is almost always a typing slip
    if (strtotime($date) > strtotime('+1 day')) {
        jsonOut(['ok' => false, 'error' => 'That date is in the future. Payments are recorded when received.'], 422);
    }

    av_lock_records();
    $records = loadRecords();
    $found = false;
    $summary = null;

    foreach ($records as &$r) {
        if (($r['_key'] ?? '') !== $key) continue;
        $found = true;

        if (!isset($r['_payments']) || !is_array($r['_payments'])) $r['_payments'] = [];

        // Already done. Answered with what happened the first time rather than
        // done again, and rather than an error — an error here sends the staff
        // member round the loop a third time.
        if ($requestId !== '') {
            foreach ($r['_payments'] as $existing) {
                if (($existing['request_id'] ?? '') !== $requestId) continue;
                jsonOut([
                    'ok'               => true,
                    'already_recorded' => true,
                    'payment'          => $existing,
                    'summary'          => loanSummary($r),
                    'message'          => 'Payment of ' . av_money((int) round(((float) $existing['amount']) * 100))
                                        . ' was already recorded.',
                ]);
            }
        }

        $before = loanSummary($r);
        // Warn rather than refuse: a small overpayment is a real thing that
        // happens, and refusing it would leave staff unable to record reality.
        $overpay = $amt > $before['balance'] + 0.005;

        $r['_payments'][] = [
            'id'         => 'p_' . bin2hex(random_bytes(6)),
            // Stored, or the protection lasts exactly one request.
            'request_id' => $requestId !== '' ? $requestId : null,
            'amount'    => round($amt, 2),
            'date'      => $date,
            'method'    => substr(trim((string) ($b['method'] ?? 'Cash')), 0, 40),
            'note'      => substr(trim((string) ($b['note'] ?? '')), 0, 200),
            'taken_by'  => $me['username'],
            'recorded'  => date('c'),
        ];

        $recorded = $r['_payments'][count($r['_payments']) - 1];
        $summary = loanSummary($r);

        // Settle the loan automatically once nothing is left to pay
        if ($summary['settled'] && ($r['status'] ?? '') !== 'Repaid') {
            av_audit('record.status_changed', $key,
                     ['from' => $r['status'] ?? null, 'to' => 'Repaid', 'reason' => 'balance cleared']);
            $r['status'] = 'Repaid';
        }

        av_audit('payment.recorded', $key, [
            'amount'  => round($amt, 2),
            'date'    => $date,
            'method'  => $r['_payments'][count($r['_payments']) - 1]['method'],
            'balance' => $summary['balance'],
        ]);
        break;
    }
    unset($r);

    if (!$found) jsonOut(['ok' => false, 'error' => 'That loan was not found.'], 404);
    if (!saveRecords($records)) {
        jsonOut(['ok' => false, 'error' => 'Could not save the payment — check folder permissions.'], 500);
    }

    // The same shape the already-recorded answer uses, so a caller does not
    // have to care which of the two it got.
    jsonOut(['ok' => true, 'already_recorded' => false,
             'payment' => $recorded ?? null, 'summary' => $summary,
             'overpaid' => $overpay ?? false,
             'message' => 'Payment of K' . number_format($amt, 2) . ' recorded. Balance K'
                        . number_format($summary['balance'], 2) . '.']);
}

// ── REMOVE A REPAYMENT (admins only — it rewrites the borrower's balance) ────
if ($action === 'deletePayment') {
    requireRole(['admin']);
    if ($method !== 'POST') jsonOut(['ok' => false, 'error' => 'POST required'], 405);

    $b   = json_decode((string) file_get_contents('php://input'), true) ?: $_POST;
    $key = trim((string) ($b['key'] ?? ''));
    $pid = trim((string) ($b['payment_id'] ?? ''));
    if ($key === '' || $pid === '') jsonOut(['ok' => false, 'error' => 'Missing loan or payment id.'], 400);

    av_lock_records();
    $records = loadRecords();
    $found = false; $removed = null; $summary = null;

    foreach ($records as &$r) {
        if (($r['_key'] ?? '') !== $key) continue;
        $found = true;
        $keep = [];
        foreach (($r['_payments'] ?? []) as $p) {
            if (($p['id'] ?? '') === $pid) { $removed = $p; continue; }
            $keep[] = $p;
        }
        $r['_payments'] = $keep;
        $summary = loanSummary($r);
        if (!$summary['settled'] && ($r['status'] ?? '') === 'Repaid') {
            $r['status'] = 'Approved';    // no longer settled, so put it back
        }
        break;
    }
    unset($r);

    if (!$found)   jsonOut(['ok' => false, 'error' => 'That loan was not found.'], 404);
    if (!$removed) jsonOut(['ok' => false, 'error' => 'That payment was not found.'], 404);

    av_audit('payment.deleted', $key, ['amount' => $removed['amount'] ?? null,
                                       'date' => $removed['date'] ?? null,
                                       'balance_now' => $summary['balance']]);
    if (!saveRecords($records)) jsonOut(['ok' => false, 'error' => 'Could not save the change.'], 500);
    jsonOut(['ok' => true, 'summary' => $summary, 'message' => 'Payment removed.']);
}

// ── PORTFOLIO AT A GLANCE ────────────────────────────────────────────────────
if ($action === 'loanBook') {
    requireRole(['admin', 'staff']);
    $out = ['lent' => 0.0, 'due' => 0.0, 'collected' => 0.0, 'outstanding' => 0.0,
            'overdue_amount' => 0.0, 'overdue_count' => 0, 'due_this_week' => 0.0,
            'due_this_week_count' => 0, 'settled' => 0, 'active' => 0, 'loans' => 0,
            'overpaid' => 0.0, 'overpaid_count' => 0];

    foreach (loadRecords() as $r) {
        $s = loanSummary($r);
        if ($s['total_due'] <= 0) continue;          // application with no figures yet
        $out['loans']++;
        $out['lent']      += $s['principal'];
        $out['due']       += $s['total_due'];
        $out['outstanding'] += $s['balance'];

        // Only money that settles a debt counts as collected. Counting the
        // full figure would let one mistyped payment push the collection
        // rate past 100% and turn outstanding negative — a number someone
        // would reasonably act on.
        $applied = min($s['paid'], $s['total_due']);
        $out['collected'] += $applied;
        if ($s['paid'] > $s['total_due']) {
            $out['overpaid'] += $s['paid'] - $s['total_due'];
            $out['overpaid_count']++;
        }
        if ($s['settled']) { $out['settled']++; continue; }
        $out['active']++;
        if ($s['state'] === 'overdue') {
            $out['overdue_count']++;
            $out['overdue_amount'] += $s['balance'];
        } elseif ($s['state'] === 'due_soon') {
            $out['due_this_week_count']++;
            $out['due_this_week'] += $s['balance'];
        }
    }
    foreach (['lent','due','collected','outstanding','overdue_amount','due_this_week','overpaid'] as $k) {
        $out[$k] = round($out[$k], 2);
    }
    $out['collection_rate'] = $out['due'] > 0 ? (int) round($out['collected'] * 100 / $out['due']) : 0;
    jsonOut(['ok' => true, 'book' => $out]);
}

// The mbstring extension is not on every shared host, and calling mb_strlen()
// without it is a fatal error, not a warning — the form would simply return a
// blank page. These fall back to the byte functions when it is missing.
function avLen($str) {
    return function_exists('mb_strlen') ? mb_strlen((string) $str, 'UTF-8') : strlen((string) $str);
}
function avCut($str, $len) {
    return function_exists('mb_substr')
        ? mb_substr((string) $str, 0, $len, 'UTF-8')
        : substr((string) $str, 0, $len);
}

// ── IT ENQUIRY (public — the consulting office has no login) ─────────────────
// Kept deliberately separate from loan applications: different office,
// different data, and nothing here is personal data under the meaning of the
// Act beyond a name and a phone number someone volunteered.
define('ENQUIRY_FILE', __DIR__ . '/enquiries.json');
define('ENQUIRY_THROTTLE', __DIR__ . '/enquiry_rate.json');
define('ITHELP_THROTTLE', __DIR__ . '/ithelp_rate.json');
define('ITHELP_LIMIT', 200);

if ($action === 'submitEnquiry') {
    if ($method !== 'POST') jsonOut(['ok' => false, 'error' => 'POST required'], 405);

    $b = json_decode((string) file_get_contents('php://input'), true) ?: $_POST;

    // Honeypot: a hidden field no person ever sees. Answer as though it worked,
    // so the bot has nothing to learn and does not come back to try again.
    if (trim((string) ($b['website'] ?? '')) !== '') {
        jsonOut(['ok' => true, 'message' => 'Enquiry received.']);
    }

    $name   = trim((string) ($b['name'] ?? ''));
    $phone  = trim((string) ($b['phone'] ?? ''));
    $detail = trim((string) ($b['detail'] ?? ''));

    if (avLen($name) < 2)    jsonOut(['ok' => false, 'error' => 'Please give us a name to reply to.'], 400);
    if (avLen($phone) < 6)   jsonOut(['ok' => false, 'error' => 'We need a phone number to reach you on.'], 400);
    if (avLen($detail) < 10) jsonOut(['ok' => false, 'error' => 'Tell us a little more about what you need.'], 400);

    // Rate limit by IP. Public forms get scraped and stuffed; without this the
    // file fills with junk and real enquiries get buried.
    $ip = av_client_ip();
    $now = time();
    $rate = is_file(ENQUIRY_THROTTLE)
        ? (json_decode((string) @file_get_contents(ENQUIRY_THROTTLE), true) ?: []) : [];
    foreach ($rate as $k => $v) {
        if ($now - (int) ($v['last'] ?? 0) > 3600) unset($rate[$k]);
    }
    $mine = $rate[$ip] ?? ['count' => 0, 'last' => 0];
    if ($mine['count'] >= 5 && $now - (int) $mine['last'] < 3600) {
        jsonOut(['ok' => false,
                 'error' => 'That is several enquiries in a short time. Please call +260 769 974 200.'], 429);
    }
    $rate[$ip] = ['count' => (int) $mine['count'] + 1, 'last' => $now];
    @file_put_contents(ENQUIRY_THROTTLE, json_encode($rate), LOCK_EX);

    $rows = avStoreRead(ENQUIRY_FILE);
    if (!is_array($rows)) $rows = [];
    if (count($rows) >= 5000) {
        jsonOut(['ok' => false, 'error' => 'Could not save the enquiry. Please call us instead.'], 507);
    }

    $rows[] = [
        'id'      => 'e_' . bin2hex(random_bytes(6)),
        'name'    => avCut($name, 80),
        'phone'   => avCut($phone, 30),
        'service' => avCut(trim((string) ($b['service'] ?? '')), 60),
        'detail'  => avCut($detail, 1200),
        'status'  => 'New',
        'at'      => date('c'),
        'ip'      => $ip,
    ];

    if (!avStoreWrite(ENQUIRY_FILE, $rows)) {
        jsonOut(['ok' => false, 'error' => 'Could not save the enquiry. Please call us instead.'], 500);
    }

    av_audit('enquiry.received', $rows[count($rows) - 1]['id'],
             ['service' => $rows[count($rows) - 1]['service']]);
    jsonOut(['ok' => true, 'message' => 'Enquiry received.']);
}

// ── READ / UPDATE IT ENQUIRIES (staff) ───────────────────────────────────────
if ($action === 'enquiries') {
    requireRole(['admin', 'staff']);
    $rows = avStoreRead(ENQUIRY_FILE);
    if (!is_array($rows)) $rows = [];
    $rows = array_reverse($rows);                 // newest first
    $new = 0;
    foreach ($rows as $r) if (($r['status'] ?? '') === 'New') $new++;
    jsonOut(['ok' => true, 'enquiries' => $rows, 'total' => count($rows), 'new' => $new]);
}

if ($action === 'updateEnquiry') {
    requireRole(['admin', 'staff']);
    if ($method !== 'POST') jsonOut(['ok' => false, 'error' => 'POST required'], 405);
    $b  = json_decode((string) file_get_contents('php://input'), true) ?: $_POST;
    $id = trim((string) ($b['id'] ?? ''));
    $st = trim((string) ($b['status'] ?? ''));
    if ($id === '' || $st === '') jsonOut(['ok' => false, 'error' => 'Missing id or status'], 400);

    $rows = avStoreRead(ENQUIRY_FILE);
    if (!is_array($rows)) $rows = [];
    $hit = false;
    foreach ($rows as &$r) {
        if (($r['id'] ?? '') === $id) {
            av_audit('enquiry.status_changed', $id, ['from' => $r['status'] ?? null, 'to' => $st]);
            $r['status'] = avCut($st, 40);
            $hit = true;
            break;
        }
    }
    unset($r);
    if (!$hit) jsonOut(['ok' => false, 'error' => 'Enquiry not found'], 404);
    avStoreWrite(ENQUIRY_FILE, $rows);
    jsonOut(['ok' => true]);
}

// ── IT TROUBLESHOOTING ASSISTANT ─────────────────────────────────────────────
// Answers come from it-help.php: written by hand, safe by construction, free
// to run and available with no outbound internet.
//
// OPTIONAL MODEL: set IT_HELP_MODEL to an endpoint that takes {question} and
// returns {answer} if you later want unmatched questions handled by a language
// model. The curated answers still go first — the model only sees what they
// could not match. Leave it empty and unmatched questions are handed to a
// person, which is the honest answer and costs nothing.
define('IT_HELP_MODEL', getenv('IT_HELP_AI_ENDPOINT') ?: '');
define('IT_HELP_MODEL_TOKEN', getenv('IT_HELP_AI_TOKEN') ?: '');
define('IT_HELP_LOG', __DIR__ . '/it_questions.json');


/** Build a conservative diagnostic envelope before any optional AI call. */
function itHelpDiagnostic(string $q, ?array $hit = null): array {
    $text = strtolower($q);
    $codes = [];
    if (preg_match_all('/\\b(?:0x[0-9a-f]{4,16}|[a-z]{1,5}[-_ ]?\\d{2,6}|\\d{3,5})\\b/i', $q, $m)) {
        $codes = array_values(array_unique(array_slice($m[0], 0, 5)));
    }
    $families = [
        'printer' => ['printer','print','scanner','toner','drum','paper jam'],
        'network' => ['wifi','wi-fi','internet','network','router','dns','dhcp','ping'],
        'windows' => ['windows','blue screen','bsod','bitlocker','update','registry'],
        'email'   => ['outlook','email','mail','smtp','imap','exchange'],
        'storage' => ['disk','drive','ssd','hard drive','files','backup','restore'],
        'security'=> ['virus','malware','ransomware','hacked','phishing','scam'],
        'power'   => ['power','boot','start','battery','charger','black screen'],
    ];
    $category = 'general';
    foreach ($families as $name => $words) {
        foreach ($words as $w) if (strpos($text, $w) !== false) { $category = $name; break 2; }
    }
    $high = ['ransomware','encrypted','burning','smoke','sparks','electric shock','data loss','diskpart','format','factory reset'];
    $medium = ['registry','bios','firmware','bitlocker','administrator','admin password','delete system','partition'];
    $risk = 'low';
    foreach ($high as $w) if (strpos($text, $w) !== false) { $risk = 'high'; break; }
    if ($risk === 'low') foreach ($medium as $w) if (strpos($text, $w) !== false) { $risk = 'medium'; break; }
    return [
        'category' => $category,
        'error_codes' => $codes,
        'risk' => $risk,
        'confidence' => $hit ? 'high' : 'low',
        'source_mode' => $hit ? 'curated' : (IT_HELP_MODEL !== '' ? 'ai_fallback_available' : 'human_escalation'),
    ];
}

/** Optional server-side AI/retrieval fallback. Secrets never reach the browser. */
function itHelpModelFallback(string $q, array $diag): ?array {
    if (IT_HELP_MODEL === '' || !function_exists('curl_init')) return null;
    $payload = json_encode([
        'question' => $q,
        'diagnostic' => $diag,
        'requirements' => [
            'Use official vendor documentation first when web retrieval is available.',
            'Cite source titles and URLs in a sources array.',
            'Do not recommend destructive actions without a clear warning and human escalation.',
            'Return JSON with answer, steps, stop, sources, confidence.'
        ]
    ], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    $ch = curl_init(IT_HELP_MODEL);
    $headers = ['Content-Type: application/json', 'Accept: application/json'];
    if (IT_HELP_MODEL_TOKEN !== '') $headers[] = 'Authorization: Bearer ' . IT_HELP_MODEL_TOKEN;
    curl_setopt_array($ch, [CURLOPT_POST=>true, CURLOPT_POSTFIELDS=>$payload, CURLOPT_HTTPHEADER=>$headers,
        CURLOPT_RETURNTRANSFER=>true, CURLOPT_CONNECTTIMEOUT=>4, CURLOPT_TIMEOUT=>12, CURLOPT_FOLLOWLOCATION=>false]);
    $raw = curl_exec($ch); $code = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE); curl_close($ch);
    if ($raw === false || $code < 200 || $code >= 300) return null;
    $d = json_decode($raw, true);
    if (!is_array($d) || trim((string)($d['answer'] ?? '')) === '') return null;
    $sources = [];
    foreach (($d['sources'] ?? []) as $src) {
        if (!is_array($src)) continue;
        $url = trim((string)($src['url'] ?? ''));
        if ($url !== '' && !preg_match('#^https://#i', $url)) continue;
        $sources[] = ['title'=>avCut(trim((string)($src['title'] ?? 'Source')), 120), 'url'=>avCut($url, 500)];
        if (count($sources) >= 5) break;
    }
    return [
        'answer'=>avCut(trim((string)$d['answer']), 4000),
        'steps'=>array_slice(array_values(array_filter(array_map('strval', $d['steps'] ?? []))), 0, 8),
        'stop'=>avCut(trim((string)($d['stop'] ?? '')), 1000),
        'sources'=>$sources,
        'confidence'=>in_array(($d['confidence'] ?? ''), ['low','medium','high'], true) ? $d['confidence'] : 'low'
    ];
}

if ($action === 'itHelp') {
    // Public: it answers IT questions and holds nothing personal. It is also
    // the best reason for a stranger to visit the site at all.
    if ($method !== 'POST') jsonOut(['ok' => false, 'error' => 'POST required'], 405);

    require_once __DIR__ . '/it-help.php';

    $b = json_decode((string) file_get_contents('php://input'), true) ?: $_POST;
    $q = trim((string) ($b['question'] ?? ''));

    if ($q === '') {
        jsonOut(['ok' => true, 'matched' => false, 'topics' => itHelpTopics(),
                 'answer' => 'Tell me what is happening and I will see what it usually is.']);
    }
    // avLen/avCut, not mb_* directly: mbstring is missing on plenty of
    // shared hosts, and an undefined function is a 500 with no body.
    if (avLen($q) > 500) $q = avCut($q, 500);

    // Rate limit by address. The assistant is open to the public now, which is
    // the point of it — but an open endpoint that writes every question to a
    // file is an invitation to fill that file with junk and bury the real
    // questions. Generous enough that nobody troubleshooting notices it.
    $ip   = av_client_ip();
    $now  = time();
    $rate = is_file(ITHELP_THROTTLE)
        ? (json_decode((string) @file_get_contents(ITHELP_THROTTLE), true) ?: []) : [];
    foreach ($rate as $k => $v) {
        if (!is_array($v) || ($v['at'] ?? 0) < $now - 900) unset($rate[$k]);
    }
    $key  = 'ip:' . substr(hash('sha256', $ip), 0, 16);
    $seen = $rate[$key] ?? ['n' => 0, 'at' => $now];
    // 200 in fifteen minutes. An office, a school or an internet cafe shares one
    // public address here, so a low limit would shut out a whole building; this
    // stops a script filling the file without ever troubling real people.
    if (($seen['at'] ?? 0) >= $now - 900 && ($seen['n'] ?? 0) >= ITHELP_LIMIT) {
        jsonOut(['ok' => true, 'matched' => false,
                 'answer' => 'That is a lot of questions in a short time. Give it a few minutes, '
                           . 'or call us on 0769 974 200 and a person will help you straight away.'], 429);
    }
    $rate[$key] = ['n' => (($seen['at'] ?? 0) >= $now - 900 ? ($seen['n'] ?? 0) : 0) + 1, 'at' => $now];
    @file_put_contents(ITHELP_THROTTLE, json_encode($rate), LOCK_EX);

    // A tapped suggestion names its topic exactly; answer that topic directly
    // rather than re-reading the title as though it were a question.
    $topic = trim((string) ($b['topic'] ?? ''));
    if ($topic !== '' && ($byTitle = itHelpByTitle($topic))) {
        $read = ['matched' => true, 'entry' => $byTitle, 'keywords' => [], 'also' => [],
                 'corrected' => [], 'lending' => false];
    } else {
        $read = itHelpAnswer($q);
    }
    $hit = $read['matched'] ? $read['entry'] : null;
    $diag = itHelpDiagnostic($q, $hit);

    // Keep what people ask. Unanswered questions are the list of what to write
    // next, and the common ones tell you what to stock and staff for.
    $log = [];
    if (is_file(IT_HELP_LOG)) {
        $d = json_decode((string) @file_get_contents(IT_HELP_LOG), true);
        if (is_array($d)) $log = $d;
    }
    if (count($log) < 20000) {
        $log[] = ['q' => $topic !== '' ? '[topic] ' . $topic : $q,
                  'matched' => $hit['title'] ?? null,
                  'corrected' => $read['corrected'] ?? [],
                  'at' => date('c'), 'by' => (av_user()['username'] ?? null)];
        @file_put_contents(IT_HELP_LOG, json_encode($log), LOCK_EX);
    }

    if ($hit) {
        jsonOut(['ok' => true, 'matched' => true,
                 'title' => $hit['title'], 'answer' => $hit['answer'],
                 'steps' => $hit['try'], 'stop' => $hit['stop'],
                 'service' => $hit['service'],
                 'keywords' => $read['keywords'], 'also' => $read['also'],
                 'corrected' => $read['corrected'], 'diagnostic' => $diag,
                 'confidence' => 'high', 'source_mode' => 'curated']);
    }

    if (!empty($read['choices'])) {
        jsonOut(['ok' => true, 'matched' => false, 'choices' => $read['choices'],
                 'answer' => 'That could be a few different things. Which is closest?']);
    }

    if (!empty($read['lending'])) {
        jsonOut(['ok' => true, 'matched' => false, 'lending' => true,
                 'answer' => 'This assistant is for IT problems. For loans, Avesta Lending '
                           . 'can help — see the loan terms and apply online there.']);
    }

    $model = itHelpModelFallback($q, $diag);
    if ($model) {
        jsonOut(['ok'=>true, 'matched'=>false, 'ai'=>true, 'answer'=>$model['answer'],
                 'steps'=>$model['steps'], 'stop'=>$model['stop'], 'sources'=>$model['sources'],
                 'confidence'=>$model['confidence'], 'source_mode'=>'ai_retrieval', 'diagnostic'=>$diag]);
    }

    jsonOut(['ok' => true, 'matched' => false,
             'answer' => 'I do not have a reliable answer for that one, and I would rather '
                       . 'say so than guess at something that could cost you data. '
                       . 'Send it through below and a person will come back to you.',
             'topics' => itHelpTopics(), 'diagnostic' => $diag, 'confidence'=>'low',
             'source_mode' => IT_HELP_MODEL !== '' ? 'ai_unavailable' : 'human_escalation']);
}

if ($action === 'itQuestions') {
    requireRole(['admin', 'staff']);
    $log = [];
    if (is_file(IT_HELP_LOG)) {
        $d = json_decode((string) @file_get_contents(IT_HELP_LOG), true);
        if (is_array($d)) $log = $d;
    }
    $unmatched = array_values(array_filter($log, fn($e) => empty($e['matched'])));
    $counts = [];
    foreach ($log as $e) {
        $k = $e['matched'] ?? '(no answer yet)';
        $counts[$k] = ($counts[$k] ?? 0) + 1;
    }
    arsort($counts);
    jsonOut(['ok' => true, 'total' => count($log),
             'unmatched' => array_slice(array_reverse($unmatched), 0, 100),
             'by_topic' => $counts]);
}

// ── VIEW A DOCUMENT ──────────────────────────────────────────────────────────
// The only way a document leaves the server. Staff may view any application's
// documents; a borrower only their own; anyone else nothing. Every view is
// written to the audit log — these are identity documents, and the Data
// Protection Act expects to know who looked at them.
if ($action === 'doc') {
    $me = requireRole(['admin', 'staff', 'borrower']);
    global $DOC_FIELDS;
    $key   = (string) ($_GET['key'] ?? '');
    $field = (string) ($_GET['field'] ?? '');

    if (!in_array($field, $DOC_FIELDS, true)) jsonOut(['ok' => false, 'error' => 'Unknown document'], 404);

    $record = null;
    foreach (loadRecords() as $r) {
        if (($r['_key'] ?? '') === $key) { $record = $r; break; }
    }
    if ($record === null) jsonOut(['ok' => false, 'error' => 'Application not found'], 404);

    if ($me['role'] === 'borrower' && ($record['_owner'] ?? '') !== $me['id']) {
        av_audit('document.denied', $key, ['field' => $field]);
        jsonOut(['ok' => false, 'error' => 'Not your application'], 403);
    }

    // Built from the record key and a known field name — never from anything
    // stored in the record — and then confirmed to sit inside the folder.
    $folder = DOCS_DIR . '/' . preg_replace('/[^a-zA-Z0-9_\-]/', '_', $key);
    $found  = glob($folder . '/' . $field . '.*') ?: [];
    $path   = $found ? realpath($found[0]) : false;
    $root   = realpath(DOCS_DIR);
    if (!$path || !$root || strpos($path, $root . DIRECTORY_SEPARATOR) !== 0 || !is_file($path)) {
        jsonOut(['ok' => false, 'error' => 'That document was not uploaded'], 404);
    }

    $types = ['jpg' => 'image/jpeg', 'jpeg' => 'image/jpeg', 'png' => 'image/png',
              'webp' => 'image/webp', 'gif' => 'image/gif', 'pdf' => 'application/pdf'];
    $ext = strtolower(pathinfo($path, PATHINFO_EXTENSION));
    if (!isset($types[$ext])) jsonOut(['ok' => false, 'error' => 'This file type cannot be shown'], 415);

    av_audit('document.viewed', $key, ['field' => $field]);

    header_remove('Content-Type');
    header('Content-Type: ' . $types[$ext]);
    header('Content-Length: ' . filesize($path));
    $disposition = ($_GET['download'] ?? '') === '1' ? 'attachment' : 'inline';
    $originalName = basename(str_replace('\\', '/', (string) ($record[$field . '_filename'] ?? '')));
    $originalName = preg_replace('/[\x00-\x1F\x7F]/', '', $originalName);
    if ($originalName === '') $originalName = $field . '.' . $ext;
    header('Content-Disposition: ' . $disposition . '; filename="' . $field . '.' . $ext
        . '"; filename*=UTF-8\'\'' . rawurlencode($originalName));
    header('Cache-Control: private, no-store');
    header('X-Content-Type-Options: nosniff');
    readfile($path);
    exit;
}

// ── FORGOT PASSWORD: THE REQUEST ─────────────────────────────────────────────
// Open to signed-out visitors, because someone who cannot sign in is exactly
// who needs it. It answers the same way whether or not the account exists.
if ($action === 'requestReset') {
    if ($method !== 'POST') jsonOut(['ok' => false, 'error' => 'POST required'], 405);
    $b = json_decode((string) file_get_contents('php://input'), true) ?: $_POST;
    $username = (string) ($b['username'] ?? '');
    $phone    = (string) ($b['phone'] ?? '');
    if (trim($username) === '' || strlen(preg_replace('/[^0-9]/', '', $phone)) < 9) {
        jsonOut(['ok' => false, 'error' => 'Enter your username and the phone number on your account.'], 400);
    }
    av_request_reset($username, $phone);
    jsonOut(['ok' => true, 'message' => 'If that account exists, the office has been told. '
           . 'Call 0769 974 200 to confirm who you are, and we will give you a temporary password.']);
}

// ── FORGOT PASSWORD: WHAT THE ADMIN SEES ─────────────────────────────────────
if ($action === 'resetRequests') {
    requireRole(['admin']);
    $rows = array_reverse(av_resets_load());
    $open = array_values(array_filter($rows, fn($r) => ($r['status'] ?? '') === 'open'));
    jsonOut(['ok' => true, 'requests' => array_slice($rows, 0, 200),
             'open' => count($open)]);
}

// ── FORGOT PASSWORD: THE ADMIN ACTS ──────────────────────────────────────────
if ($action === 'resetPassword') {
    $me = requireRole(['admin']);
    if ($method !== 'POST') jsonOut(['ok' => false, 'error' => 'POST required'], 405);
    $b  = json_decode((string) file_get_contents('php://input'), true) ?: $_POST;
    $id = (string) ($b['id'] ?? '');
    if ($id === '') jsonOut(['ok' => false, 'error' => 'Which account?'], 400);
    if ($id === $me['id']) {
        jsonOut(['ok' => false, 'error' => 'Use Change password for your own account.'], 400);
    }
    av_require_manage_target($me, $id);
    $r = av_admin_reset_password($id, $me['username']);
    jsonOut($r, $r['ok'] ? 200 : 400);
}

// ── WHO HAS AN ACCOUNT ───────────────────────────────────────────────────────
// Every account, with enough context to recognise a person and see whether
// they have actually applied for anything.
if ($action === 'accounts') {
    requireRole(['admin']);
    $apps = [];
    foreach (loadRecords() as $r) {
        $owner = $r['_owner'] ?? '';
        if ($owner === '') continue;
        if (!isset($apps[$owner])) $apps[$owner] = ['count' => 0, 'latest' => null, 'status' => null];
        $apps[$owner]['count']++;
        $at = $r['submitted_at'] ?? '';
        if ($at && (!$apps[$owner]['latest'] || $at > $apps[$owner]['latest'])) {
            $apps[$owner]['latest'] = $at;
            $apps[$owner]['status'] = $r['status'] ?? 'New';
        }
    }
    $openResets = [];
    foreach (av_resets_load() as $row) {
        if (($row['status'] ?? '') === 'open') $openResets[strtolower($row['username'])] = $row['requested_at'] ?? '';
    }

    $recoveryEvents = array_values(array_filter(av_audit_read(2000), function ($row) {
        return in_array($row['action'] ?? '', ['user.self_password_reset', 'user.password_reset', 'recovery.mail_failed', 'recovery.email_verified'], true);
    }));
    $out = [];
    foreach (av_load_users() as $u) {
        unset($u['pass_hash'], $u['auth_version']);
        $id = $u['id'] ?? '';
        $u['applications']   = $apps[$id]['count'] ?? 0;
        $u['latest_apply']   = $apps[$id]['latest'] ?? null;
        $u['latest_status']  = $apps[$id]['status'] ?? null;
        $u['reset_pending']  = $openResets[strtolower($u['username'] ?? '')] ?? null;
        $u['must_change']    = !empty($u['must_change']);
        $out[] = $u;
    }
    usort($out, fn($a, $b) => ($b['created_at'] ?? '') <=> ($a['created_at'] ?? ''));

    $counts = ['super_admin' => 0, 'admin' => 0, 'staff' => 0, 'borrower' => 0, 'inactive' => 0, 'never_signed_in' => 0];
    foreach ($out as $u) {
        $counts[$u['role']] = ($counts[$u['role']] ?? 0) + 1;
        if (empty($u['active'])) $counts['inactive']++;
        if (empty($u['last_login'])) $counts['never_signed_in']++;
    }
    av_audit('accounts.list');
    jsonOut(['ok' => true, 'accounts' => $out, 'total' => count($out),
             'counts' => $counts, 'open_resets' => count($openResets),
             'recovery_events' => array_slice($recoveryEvents, 0, 100)]);
}

// ── THE EMPLOYER REGISTER ────────────────────────────────────────────────────
// Who is signed up for salary check-off, their branches, and which member of
// staff sits on which payroll number. employers-lib.php holds the rules that
// matter — one payroll number per person, one active enrolment per person —
// because both of those, broken, take money off the wrong salary.
//
// The split of who may do what:
//   admin     registers an employer, suspends one, edits its branches
//   staff     enrols people and marks leavers, which is the daily work
//   anyone    the picker: active employers and their branches, nothing else
//   yourself  your own enrolment, so the application form fills itself in
/* Everyone signed under a company, grouped by the company. Its own action
   rather than one of the employer* family below, because it is about all of
   them at once; the block below is only entered for actions naming a single
   employer, which is why this sat unreachable until it was moved out.

   Built from the same function as each employer's own portal, so the figure
   Avesta quotes down the phone is the figure the payroll office is looking
   at — not a second sum that can drift from it. */
if ($action === 'companyBook') {
    require_once __DIR__ . '/employers-lib.php';
    require_once __DIR__ . '/remittance-lib.php';
    requireRole(['admin', 'staff']);
    $period = trim((string) ($_GET['period'] ?? ''));
    if ($period === '' || av_period_bounds($period) === null) $period = date('Y-m');
    av_audit('company_book.viewed', '', ['period' => $period]);
    jsonOut(['ok' => true] + av_company_book($period, loadRecords()));
}

if (strncmp($action, 'employer', 8) === 0 || $action === 'myEmployer') {
    require_once __DIR__ . '/employers-lib.php';

    // The list an applicant picks from. No staff, no payroll numbers, no
    // contacts — av_employers_choosable() is what decides that, and a test
    // reads this response back to confirm none of it leaks.
    if ($action === 'employersChoosable') {
        requireRole([]);
        jsonOut(['ok' => true, 'employers' => av_employers_choosable()]);
    }

    // Your own enrolment. Nobody else's: the id comes from the session.
    if ($action === 'myEmployer') {
        $me = requireRole([]);
        $mine = av_employer_for_user($me['id']);
        jsonOut(['ok' => true,
                 'employer'  => $mine['employer']  ?? null,
                 'branch'    => $mine['branch']    ?? null,
                 'enrolment' => $mine['enrolment'] ?? null]);
    }

    // A company's own view of its own payroll. The employer is read from the
    // signed-in account, never from the request, so no amount of editing a
    // field reaches another company's staff. The projection itself is narrow
    // by construction — see av_employer_staff_view().
    if ($action === 'employerPortal') {
        $me = requireRole(['employer']);
        $mine = av_employer_of($me);
        if ($mine === '') {
            jsonOut(['ok' => false,
                     'error' => 'This login is not linked to an employer. Ask Avesta to '
                              . 'set it up.'], 403);
        }
        require_once __DIR__ . '/remittance-lib.php';
        $period = trim((string) ($_GET['period'] ?? '')) ?: date('Y-m');
        if (av_period_bounds($period) === null) $period = date('Y-m');

        av_audit('employer.portal_viewed', $mine, ['period' => $period]);
        jsonOut(['ok' => true,
                 'view' => av_employer_staff_view($mine, $period, loadRecords())]);
    }

    if ($action === 'employers') {
        requireRole(['admin', 'staff']);
        av_audit('employers.list');
        jsonOut(['ok' => true, 'employers' => av_employers_all()]);
    }


    $b = json_decode((string) file_get_contents('php://input'), true) ?: $_POST;
    $employerId = trim((string) ($b['employer_id'] ?? ''));

    // A refusal from the library is the applicant-facing sentence; 409 rather
    // than 422 because these are clashes with something already recorded, not
    // malformed input, and the difference matters to whoever is reading logs.
    $send = function (array $r, string $event = '', string $target = '', array $detail = []) {
        if (!$r['ok']) jsonOut(['ok' => false, 'error' => $r['error'] ?? 'That did not work.'], 409);
        if ($event !== '') av_audit($event, $target, $detail);
        jsonOut(['ok' => true] + $r);
    };

    if ($action === 'employerCreate') {
        requireRole(['admin']);
        $r = av_employer_create($b);
        $send($r, 'employer.created', $r['employer']['name'] ?? '',
              ['id' => $r['employer']['id'] ?? null]);
    }

    if ($action === 'employerUpdate') {
        requireRole(['admin']);
        $send(av_employer_update($employerId, $b), 'employer.updated', $employerId);
    }

    if ($action === 'employerStatus') {
        requireRole(['admin']);
        $status = (string) ($b['status'] ?? '');
        $send(av_employer_set_status($employerId, $status),
              'employer.status_changed', $employerId, ['to' => $status]);
    }

    if ($action === 'employerBranchAdd') {
        requireRole(['admin']);
        $r = av_employer_add_branch($employerId, (string) ($b['name'] ?? ''), (string) ($b['town'] ?? ''));
        $send($r, 'employer.branch_added', $employerId, ['branch' => $b['name'] ?? '']);
    }

    if ($action === 'employerBranchRemove') {
        requireRole(['admin']);
        $send(av_employer_remove_branch($employerId, (string) ($b['branch_id'] ?? '')),
              'employer.branch_removed', $employerId, ['branch_id' => $b['branch_id'] ?? '']);
    }

    if ($action === 'employerEnrol') {
        requireRole(['admin', 'staff']);
        $r = av_employer_enrol($employerId, $b);
        // The payroll number is the thing a dispute turns on, so it is written
        // down here as well as in the register itself.
        $send($r, 'employer.enrolled', $employerId,
              ['name' => $b['name'] ?? '', 'payroll_no' => $b['payroll_no'] ?? '']);
    }

    // Give a company a login of its own. Admin work: it hands a third party a
    // standing view of their staff's borrowing, which is a decision about
    // somebody else's personal data, not a clerical task.
    if ($action === 'employerLogin') {
        requireRole(['admin']);
        $employer = av_employer_find($employerId);
        if ($employer === null) jsonOut(['ok' => false, 'error' => 'Employer not found.'], 404);

        $username = trim((string) ($b['username'] ?? ''));

        // Created with a throwaway, then put through the ordinary reset path:
        // that is what issues the temporary password and sets must_change, so
        // a company login goes through exactly the same door as every other
        // account rather than a second one written for this.
        $made = av_create_user($username, av_temp_password(),
            $employer['name'], 'employer', trim((string) ($b['email'] ?? '')), $employerId);
        if (!$made['ok']) jsonOut(['ok' => false, 'error' => $made['error']], 409);

        $reset = av_admin_reset_password($made['user']['id'], $me['username']);
        if (!$reset['ok']) {
            jsonOut(['ok' => false, 'error' => $reset['error'] ?? 'Could not set a password.'], 500);
        }

        // Shown once, here, and never stored in readable form.
        av_audit('employer.login_created', $employerId, ['username' => $username]);
        jsonOut(['ok' => true, 'username' => $username,
                 'temporary_password' => $reset['temporary_password'],
                 'note' => 'Give this to the company once, by a means other than email if you '
                         . 'can. They will be asked to set their own password when they sign in.']);
    }

    if ($action === 'employerLeft') {
        requireRole(['admin', 'staff']);
        $send(av_employer_mark_left($employerId, (string) ($b['enrolment_id'] ?? ''),
                                    (string) ($b['left_at'] ?? '')),
              'employer.left', $employerId, ['enrolment_id' => $b['enrolment_id'] ?? '']);
    }

    jsonOut(['ok' => false, 'error' => 'Unknown employer action'], 404);
}

// ── PAYROLL DEDUCTION AND REMITTANCE ─────────────────────────────────────────
// What an employer should deduct this month, what they actually sent, and who
// is short. remittance-lib.php holds the arithmetic and the two refusals that
// matter: a breakdown that does not add up is rejected, and a payment that
// does not match what was asked for is not allocated by guesswork.
// ── WHO GETS TOLD ────────────────────────────────────────────────────────────
// Where new-application alerts go. Admin only: it decides who receives a
// customer's name and loan amount, which is a decision about somebody else's
// personal data rather than a preference.
// ── THE WATCHDOG ─────────────────────────────────────────────────────────────
// A preview, and only a preview: it applies the rules and shows what it would
// say, without sending anything and without touching the ledger that keeps a
// standing problem from being reported every night. Sending is
// watchdog-cron.php's job, which runs from the command line on a schedule —
// so there is no way to make this server send a digest by asking it over the
// web, and no token in a URL to leak.
//
// Admins only, not staff. The digest names the account that opened identity
// documents at two in the morning, and showing that to the person it is about
// defeats the point of having it.
if ($action === 'watchdogDigest') {
    requireRole(['admin']);
    require_once __DIR__ . '/watchdog-lib.php';

    $state = av_watchdog_load();
    $since = (string) ($state['last_run'] ?? '');
    if ($since === '' || av_watchdog_time($since) === null) {
        $since = (new DateTimeImmutable('-1 day'))->format('c');
    }

    $scan = av_watchdog_scan([
        'now'         => date('c'),
        'since'       => $since,
        'audit'       => av_watchdog_audit_window($since),
        'records'     => loadRecords(),
        'remittances' => av_watchdog_remittance_rows(),
    ]);

    jsonOut(['ok' => true,
             'findings'   => $scan['findings'],
             'window'     => $scan['window'],
             'last_run'   => (string) ($state['last_run'] ?? ''),
             'thresholds' => av_watchdog_thresholds(),
             'message'    => av_watchdog_message($scan['findings'], $scan['window'])]);
}

if ($action === 'notifyWhatsApp') {
    /* Send a WhatsApp message using the server's key.
     *
     * The portal used to call api.textmebot.com straight from the browser
     * with the key read out of localStorage. That is why the key was in the
     * browser at all. With the key where it belongs, the send has to happen
     * here — which also means every message is audited, rather than leaving
     * from a tab with nothing recorded.
     *
     * An admin could always send these; the change is that the key no longer
     * has to sit on their device for them to do it. */
    requireRole(['admin']);
    require_once __DIR__ . '/notify-lib.php';

    $b = json_decode((string) file_get_contents('php://input'), true);
    if (!is_array($b)) $b = [];

    $to   = preg_replace('/[^0-9]/', '', (string) ($b['to'] ?? ''));
    $text = trim((string) ($b['text'] ?? ''));

    if (strlen($to) < 9 || strlen($to) > 15) {
        jsonOut(['ok' => false, 'error' => 'That phone number does not look right.'], 400);
    }
    if ($text === '' || mb_strlen($text) > 1200) {
        jsonOut(['ok' => false, 'error' => 'The message is empty or too long.'], 400);
    }
    if (av_notify_whatsapp_key() === '') {
        jsonOut(['ok' => false, 'error' => 'No TextMeBot key is saved on the server yet.',
                 'needs_key' => true], 409);
    }

    $sent = av_notify_deliver('whatsapp', $to, ['subject' => '', 'text' => $text]);
    av_audit('notify.whatsapp_' . ($sent ? 'sent' : 'failed'), $to);
    jsonOut(['ok' => $sent,
             'error' => $sent ? null : 'TextMeBot did not accept the message.'], $sent ? 200 : 502);
}

if ($action === 'notifyManageNumbers') {
    /* TextMeBot's "add phone" page wants the key in the query string. The
     * key is no longer in the browser, so the server builds that URL and
     * redirects. It still ends up in the address bar of the tab that opens —
     * that is TextMeBot's design and there is no way round it — but it is no
     * longer in our page source, our storage, or anybody's device. */
    requireRole(['super_admin']);
    require_once __DIR__ . '/notify-lib.php';
    $key = av_notify_whatsapp_key();
    header('Location: https://api.textmebot.com/addphone.php'
           . ($key === '' ? '' : '?apikey=' . rawurlencode($key)), true, 302);
    exit;
}

if ($action === 'notifyKeySave') {
    /* The TextMeBot key. super_admin only: requireRole lets super_admin
     * through any list, so naming it alone is what keeps an ordinary admin
     * out. A secret belongs to the account that owns the business.
     *
     * The key is never sent back — not here, not by notifySettings. The
     * portal only ever learns whether one is set. */
    requireRole(['super_admin']);
    require_once __DIR__ . '/notify-lib.php';

    $b = json_decode((string) file_get_contents('php://input'), true);
    if (!is_array($b)) $b = [];
    $clear = !empty($b['clear']);
    $key = $clear ? '' : trim((string) ($b['key'] ?? ''));

    // An empty field is not a request to switch WhatsApp off. Clearing has to
    // be asked for, or a UI that posts a blank input disables every alert
    // without anybody meaning it.
    if (!$clear && $key === '') {
        jsonOut(['ok' => false, 'error' => 'Enter a key, or use Clear to remove the one saved.'], 400);
    }

    $result = av_notify_whatsapp_key_set($key);
    if (empty($result['ok'])) {
        jsonOut(['ok' => false, 'error' => $result['error'] ?? 'Could not save the key.'], 400);
    }
    av_audit('notify.key_' . ($result['present'] ? 'set' : 'cleared'), 'whatsapp');
    jsonOut(['ok' => true, 'whatsapp_key_present' => $result['present']]);
}

if ($action === 'notifyMailSave') {
    /* The mailbox password for info@avesta.solutions. Same rules as the
     * TextMeBot key above and for the same reasons: super_admin only, stored
     * in avesta-secrets.php, never sent back to any browser. */
    requireRole(['super_admin']);
    require_once __DIR__ . '/notify-lib.php';
    require_once __DIR__ . '/mailer-lib.php';

    $b = json_decode((string) file_get_contents('php://input'), true);
    if (!is_array($b)) $b = [];
    $clear    = !empty($b['clear']);
    $password = $clear ? '' : (string) ($b['password'] ?? '');

    if (!$clear && trim($password) === '') {
        jsonOut(['ok' => false, 'error' => 'Enter the mailbox password, or use Clear to remove it.'], 400);
    }

    $result = av_mail_password_set($password);
    if (empty($result['ok'])) {
        jsonOut(['ok' => false, 'error' => $result['error'] ?? 'Could not save the password.'], 400);
    }
    av_audit('notify.mail_password_' . ($result['present'] ? 'set' : 'cleared'), 'smtp');
    jsonOut(['ok' => true, 'mail_available' => av_mail_available(), 'detail' => av_mail_describe()]);
}

if ($action === 'notifyMailTest') {
    /* Sends one real message, because the only honest test of email is email.
     * The address is the admin's own choice so a test cannot be used to post
     * mail at a stranger. */
    requireRole(['super_admin']);
    require_once __DIR__ . '/mailer-lib.php';

    $b = json_decode((string) file_get_contents('php://input'), true);
    if (!is_array($b)) $b = [];
    $to = trim((string) ($b['to'] ?? ''));
    if (!filter_var($to, FILTER_VALIDATE_EMAIL)) {
        jsonOut(['ok' => false, 'error' => 'Enter the address to send the test to.'], 400);
    }

    $sent = av_mail_send($to, 'Avesta test message',
        "This is a test from the Avesta portal.\n\n"
        . "If it reached your inbox and not your spam folder, the sign-in codes\n"
        . "and application alerts will arrive the same way.\n");
    av_audit($sent['ok'] ? 'notify.mail_test_sent' : 'notify.mail_test_failed', 'smtp');
    jsonOut(['ok' => !empty($sent['ok']), 'error' => (string) ($sent['error'] ?? '')]);
}

if ($action === 'notifySettings' || $action === 'notifySave' || $action === 'notifyTest') {
    requireRole(['admin']);
    require_once __DIR__ . '/notify-lib.php';

    if ($action === 'notifySettings') {
        require_once __DIR__ . '/mailer-lib.php';
        jsonOut(['ok' => true, 'settings' => av_notify_load(),
                 // So the page can say plainly why WhatsApp is off, rather
                 // than letting somebody switch it on and wonder.
                 'whatsapp_key_present' => av_notify_whatsapp_key() !== '',
                 // Same for email. This reports whether a mailbox password is
                 // configured, not whether PHP happens to have a mail()
                 // function — which it always does, and which told us nothing.
                 'mail_available' => av_mail_available(),
                 'mail_detail'    => av_mail_describe()]);
    }

    $b = json_decode((string) file_get_contents('php://input'), true) ?: $_POST;

    if ($action === 'notifyTest') {
        $sample = ['_key' => 'TEST-0000', 'full_name' => 'Test Application',
                   'loan_amt' => 1000.00, 'sel_dur' => '2 Weeks',
                   'submitted_at' => date('Y-m-d H:i')];
        $out = av_notify_new_application($sample);
        av_audit('notify.tested', '', ['sent' => count($out['sent'])]);
        jsonOut(['ok' => true, 'result' => $out]);
    }

    $clean = [];
    foreach (['email', 'whatsapp'] as $channel) {
        if (!isset($b[$channel])) continue;
        $clean[$channel] = [
            'on' => !empty($b[$channel]['on']),
            'to' => array_values(array_filter(array_map('trim',
                        (array) ($b[$channel]['to'] ?? [])), fn($v) => $v !== '')),
        ];
    }
    if (!av_notify_save($clean)) {
        jsonOut(['ok' => false, 'error' => 'Could not save the settings.'], 500);
    }
    av_audit('notify.settings_changed', '', [
        'email'    => count($clean['email']['to'] ?? []),
        'whatsapp' => count($clean['whatsapp']['to'] ?? []),
    ]);
    jsonOut(['ok' => true, 'settings' => av_notify_load()]);
}

// ── DISBURSEMENT ─────────────────────────────────────────────────────────────
// Recording that money went out. Nothing here sends any: Avesta is not
// licensed to lend, and a mobile-money integration behind an unlicensed lender
// is the one change in this codebase that could do real harm. A person pays
// out by whatever means they use, and records it here. When there is a licence
// and a provider account, that goes behind av_disbursement_record() with all
// of its refusals still in front of it.
if ($action === 'disbursementQueue' || $action === 'disburse') {
    requireRole(['admin', 'staff']);
    require_once __DIR__ . '/disbursement-lib.php';

    if ($action === 'disbursementQueue') {
        $records = loadRecords();
        jsonOut(['ok' => true,
                 'pending' => array_values(av_disbursement_pending($records)),
                 // Loans marked Disbursed from the status dropdown that never
                 // got a date. The rate engine cannot age these, so they never
                 // go overdue and never attract the penalty.
                 'undated' => array_values(av_disbursement_undated($records))]);
    }

    // Recording a payout asserts that money left the business, so it is admin.
    requireRole(['admin']);

    $b   = json_decode((string) file_get_contents('php://input'), true) ?: $_POST;
    $key = trim((string) ($b['_key'] ?? ''));

    av_lock_records();
    $records = loadRecords();
    $found = null;
    foreach ($records as $i => $r) {
        if (($r['_key'] ?? '') === $key) { $found = $i; break; }
    }
    if ($found === null) jsonOut(['ok' => false, 'error' => 'That loan was not found.'], 404);

    $result = av_disbursement_record($records[$found], $b);
    if (!$result['ok']) {
        jsonOut(['ok' => false, 'error' => $result['error'],
                 'difference_ngwee' => $result['difference_ngwee'] ?? null], 422);
    }

    $records[$found] = $result['record'];
    if (!saveRecords($records)) {
        jsonOut(['ok' => false,
                 'error' => 'The payout could not be saved. Check the loan before sending '
                          . 'any money, and do not record it twice.'], 500);
    }

    av_audit('loan.disbursed', $key, [
        'amount'    => $result['record']['disbursed_amount'],
        'method'    => $result['record']['disburse_method'],
        'reference' => $result['record']['disburse_reference'],
        'date'      => $result['record']['disburse_date'],
        'note'      => $result['record']['disburse_note'] ?? '',
    ]);
    jsonOut(['ok' => true, 'record' => $result['record']]);
}

// Splitting a payment that was held because it did not match. Its own branch
// because it is keyed by the remittance, not by an employer and a period.
if ($action === 'remittanceAllocate') {
    $me = requireRole(['admin']);
    require_once __DIR__ . '/remittance-lib.php';

    $b     = json_decode((string) file_get_contents('php://input'), true) ?: $_POST;
    $id    = trim((string) ($b['remittance_id'] ?? ''));
    $lines = [];
    foreach ((array) ($b['lines'] ?? []) as $l) {
        $lines[] = ['loan_key' => (string) ($l['loan_key'] ?? ''),
                    'ngwee' => (int) round(((float) ($l['amount'] ?? 0)) * 100)];
    }

    av_lock_records();
    $result = av_remittance_allocate_held($id, $lines, loadRecords());
    if (!$result['ok']) {
        jsonOut(['ok' => false, 'error' => $result['error'],
                 'difference_ngwee' => $result['difference_ngwee'] ?? null], 422);
    }
    if ($result['posted'] > 0 && !saveRecords($result['records'])) {
        error_log('Avesta: remittance ' . $id . ' split but records did not save');
        jsonOut(['ok' => false,
                 'error' => 'The split was saved but the loan book could not be updated. '
                          . 'Do not split it again — tell your administrator, quoting '
                          . $id . '.'], 500);
    }
    av_audit('remittance.allocated', $result['remittance']['employer_id'], [
        'id'     => $id,
        'period' => $result['remittance']['period'],
        'lines'  => count($result['remittance']['lines']),
        'posted' => $result['posted'],
    ]);
    jsonOut(['ok' => true, 'remittance' => $result['remittance'], 'posted' => $result['posted']]);
}

if ($action === 'deductionSchedule' || $action === 'remittances'
    || $action === 'remittanceRecord' || $action === 'remittanceReconcile') {
    $me = requireRole(['admin', 'staff']);
    require_once __DIR__ . '/remittance-lib.php';

    $b          = json_decode((string) file_get_contents('php://input'), true) ?: $_POST;
    $employerId = trim((string) ($b['employer_id'] ?? $_GET['employer_id'] ?? ''));
    $period     = trim((string) ($b['period'] ?? $_GET['period'] ?? date('Y-m')));

    if ($employerId === '') jsonOut(['ok' => false, 'error' => 'Which employer?'], 422);
    if (av_period_bounds($period) === null) {
        jsonOut(['ok' => false, 'error' => 'A period looks like 2026-11.'], 422);
    }

    if ($action === 'deductionSchedule') {
        av_audit('remittance.schedule_viewed', $employerId, ['period' => $period]);
        jsonOut(['ok' => true, 'schedule' => av_deduction_schedule($employerId, $period, loadRecords())]);
    }

    if ($action === 'remittances') {
        jsonOut(['ok' => true, 'remittances' => av_remittances_for($employerId, $period)]);
    }

    if ($action === 'remittanceReconcile') {
        jsonOut(['ok' => true, 'reconciliation' =>
            av_remittance_reconcile($employerId, $period, loadRecords())]);
    }

    // Recording one moves money in the loan book, so it is admin work.
    requireRole(['admin']);

    // Kwacha in, ngwee from here on. A remittance of "1800.005" is a typo, not
    // an amount, and rounding it quietly is how a loan book drifts.
    $received = (int) round(((float) ($b['received'] ?? 0)) * 100);
    $lines = null;
    if (isset($b['lines']) && is_array($b['lines']) && $b['lines'] !== []) {
        $lines = [];
        foreach ($b['lines'] as $l) {
            $lines[] = ['loan_key' => (string) ($l['loan_key'] ?? ''),
                        'ngwee' => (int) round(((float) ($l['amount'] ?? 0)) * 100)];
        }
    }

    av_lock_records();
    $records = loadRecords();
    $result  = av_remittance_record($employerId, $period, $received, $lines, $records);
    if (!$result['ok']) {
        jsonOut(['ok' => false, 'error' => $result['error'],
                 'difference_ngwee' => $result['difference_ngwee'] ?? null], 422);
    }

    // The loan book is saved only after the remittance is stored, and only if
    // anything was actually posted — a remittance awaiting allocation must not
    // rewrite the records for nothing.
    if ($result['posted'] > 0 && !saveRecords($result['records'])) {
        error_log('Avesta: remittance ' . $result['remittance']['id'] . ' saved but records did not');
        jsonOut(['ok' => false,
                 'error' => 'The remittance was recorded but the loan book could not be '
                          . 'updated. Do not record it again — tell your administrator, '
                          . 'quoting ' . $result['remittance']['id'] . '.'], 500);
    }

    av_audit('remittance.recorded', $employerId, [
        'id'        => $result['remittance']['id'],
        'period'    => $period,
        'received'  => round($received / 100, 2),
        'expected'  => round($result['remittance']['expected_ngwee'] / 100, 2),
        'status'    => $result['remittance']['status'],
        'posted'    => $result['posted'],
    ]);
    jsonOut(['ok' => true, 'remittance' => $result['remittance'], 'posted' => $result['posted']]);
}

// ── BACKUP ───────────────────────────────────────────────────────────────────
// The most dangerous endpoint on this site. One request hands over every
// application, every NRC scan, every bank statement and every password hash —
// the whole business in a single file. So: super admin only, not admins;
// written to the audit log before a byte leaves, because this is personal data
// leaving the server and the Data Protection Act expects that accounted for;
// and throttled, because rebuilding the archive reads every document on disk.
//
// backup-lib.php is required here rather than at the top of the file: it is
// needed by one caller a week, and every application submitted would otherwise
// pay to load it.
if ($action === 'backup' || $action === 'backupStatus') {
    requireRole(['super_admin']);
    require_once __DIR__ . '/backup-lib.php';

    $wait = av_backup_wait();

    // Reporting is always allowed. The portal needs to be able to say how big
    // the backup is and when it was last taken without taking another one.
    if ($action === 'backupStatus') {
        $manifest = av_backup_manifest();
        $last = av_audit_read(1, '', 'backup.downloaded');
        jsonOut(['ok' => true,
                 'counts'      => $manifest['counts'],
                 'size_bytes'  => av_backup_size($manifest),
                 'filename'    => av_backup_name(),
                 'last_taken'  => $last[0]['ts'] ?? null,
                 'last_by'     => $last[0]['user'] ?? null,
                 'retry_after' => $wait,
                 'warnings'    => $manifest['warnings']]);
    }

    if ($wait > 0) {
        header('Retry-After: ' . $wait);
        jsonOut(['ok' => false, 'retry_after' => $wait,
                 'error' => 'A backup was taken in the last '
                          . ceil(AV_BACKUP_MIN_INTERVAL / 60) . ' minutes. '
                          . 'Try again in ' . $wait . ' second(s).'], 429);
    }

    $now      = time();
    $manifest = av_backup_manifest(null, $now);
    $size     = av_backup_size($manifest);

    // Logged BEFORE the first byte goes out. A download abandoned halfway still
    // took a copy of whatever had already left, and logging first is also what
    // stops the throttle being sidestepped by aborting the request.
    av_audit('backup.downloaded', av_backup_name($now), [
        'records'   => $manifest['counts']['records'],
        'accounts'  => $manifest['counts']['accounts'],
        'documents' => $manifest['counts']['documents'],
        'bytes'     => $size,
    ]);

    // Buffering off for two reasons: a folder of scans must not be held in
    // memory, and with the buffer gone PHP notices a disconnected browser on
    // the next write and stops, instead of reading every document on the
    // server to send it nowhere.
    while (ob_get_level() > 0) ob_end_clean();
    @set_time_limit(300);

    header_remove('Content-Type');
    header('Content-Type: application/x-tar');
    header('Content-Length: ' . $size);          // exact, so a truncated download shows as one
    header('Content-Disposition: attachment; filename="' . av_backup_name($now) . '"');
    header('Cache-Control: private, no-store');
    header('X-Content-Type-Options: nosniff');

    $out = fopen('php://output', 'wb');
    av_backup_stream(null, $out, $now, $manifest);
    fclose($out);
    exit;
}

// ── DEFAULT ───────────────────────────────────────────────────────────────────
// A named action that reached here was not handled: a caller's typo, an action
// that has been renamed, or a method the branch did not match. Answering those
// `ok: true` is how a request that did nothing gets read as success — so a
// request this server did not carry out says so, and only the bare path keeps
// the friendly reply that uptime checks and the tests rely on.
if ($action !== '') {
    jsonOut(['ok' => false, 'error' => 'Unknown action: ' . $action], 404);
}
jsonOut(['ok' => true, 'message' => 'Avesta API ready. Use ?action=ping to test.']);
