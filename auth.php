<?php
/**
 * AVESTA — auth.php
 * Authentication, roles, rate limiting and the audit log.
 *
 * No database. Users live in users.json, the audit trail in audit_log.jsonl.
 * Passwords are stored as bcrypt hashes — never in plain text, never recoverable.
 *
 * Roles
 *   super_admin security owner; manages privileged accounts and permissions
 *   admin     operational administration; manages standard users
 *   staff     views and edits applications, cannot manage users
 *   borrower  sees only their own application
 *
 * FIRST RUN
 * There are no users until you create the first admin. Visit setup.php once,
 * in a browser, and it will let you create one — then it disables itself.
 */

// ── config ───────────────────────────────────────────────────────────────────
const USERS_FILE   = __DIR__ . '/users.json';
const AUDIT_FILE   = __DIR__ . '/audit_log.jsonl';
const THROTTLE_FILE= __DIR__ . '/login_attempts.json';

const SESSION_NAME     = 'AVESTASESS';
const SESSION_IDLE     = 3600;    // sign out after 1 hour of inactivity
const SESSION_MAX      = 43200;   // and after 12 hours regardless
const MAX_FAILS        = 5;       // failed logins before lockout
const LOCKOUT_SECONDS  = 900;     // 15 minutes
const ALLOW_SELF_SIGNUP = true;   // borrowers can create their own account
const AUDIT_MAX_LINES  = 20000;   // trimmed from the top beyond this


// ── DATA FILES THAT CANNOT BE FETCHED OVER THE WEB ──────────────────────────
/**
 * .htaccess keeps data files private on Apache and LiteSpeed. nginx ignores
 * it entirely, and so does PHP's built-in server — on such a host anyone
 * could simply request /records_data.json and read every application.
 *
 * So the store files are named .php and begin with an exit guard. Requested
 * directly they execute, print nothing and stop. Read from disk, the guard is
 * stripped off the front. This holds on any server that runs PHP at all,
 * which is every server this will ever sit on.
 *
 * Existing .json files are migrated on first read, so an upgrade needs no
 * manual step and loses nothing.
 */
const AV_GUARD = "<?php http_response_code(404); exit; ?>\n";

function avStorePath(string $legacyJsonPath): string {
    return preg_replace('/\.jsonl?$/', '', $legacyJsonPath) . '.php';
}

/**
 * Decode a guarded store: the AV_GUARD prologue, then the JSON behind it.
 * Also accepts a plain JSON file, so an unmigrated store still reads.
 * One definition, because backup-lib.php reads these files too.
 */
function av_guarded_decode(string $raw) {
    $cut = strpos($raw, '?>');
    return json_decode($cut === false ? $raw : substr($raw, $cut + 2), true);
}

function avStoreRead(string $legacyJsonPath) {
    $guarded = avStorePath($legacyJsonPath);

    if (is_file($guarded)) {
        return av_guarded_decode((string) @file_get_contents($guarded));
    }

    // Migrate an older unguarded file, once. The backup is written guarded
    // too — simply renaming the original would leave every record still
    // downloadable, which is the whole problem being fixed. The original is
    // only removed after the guarded copy has been read back successfully.
    if (is_file($legacyJsonPath)) {
        $data = json_decode((string) @file_get_contents($legacyJsonPath), true);
        if ($data === null) return null;

        if (!avStoreWrite($legacyJsonPath, $data)) return $data;   // keep the original

        $check = @file_get_contents(avStorePath($legacyJsonPath));
        $cut   = $check === false ? false : strpos($check, '?>');
        $back  = $cut === false ? null : json_decode(substr($check, $cut + 2), true);
        if ($back !== $data) return $data;                          // not verified: keep it

        avStoreWrite($legacyJsonPath . '.backup', $data);           // guarded backup
        @unlink($legacyJsonPath);
        return $data;
    }
    return null;
}

/**
 * Take a store for this request, and hold it.
 *
 * Every store here is written the same way: read the whole file, change one
 * part of it, write the whole file back. Locking only the write keeps the file
 * from being torn and does nothing about the real problem — two requests both
 * read the same file, each changes its own part, and each writes back a copy
 * with none of the other's change. The second write wins, silently.
 *
 * That cost a borrower a K500 payment before it was fixed for the loan book
 * (tests/concurrent-writes.test.mjs). The same shape is in every other store,
 * so the same lock is.
 *
 * Call it BEFORE the read, not before the write. Idempotent per path, and the
 * handle is kept for the life of the request: asking a second time on a second
 * handle would wait for a lock this same process already holds, which never
 * ends. There is no unlock, deliberately — the operating system releases it
 * when the request finishes, including on an error path that exits in the
 * middle.
 */
function av_store_lock(string $legacyJsonPath): bool {
    static $held = [];

    $lock = preg_replace('/\.json$/', '', $legacyJsonPath) . '.lock';
    if (isset($held[$lock])) return true;

    $fp = @fopen($lock, 'c+');
    if (!$fp) return false;
    if (!flock($fp, LOCK_EX)) { fclose($fp); return false; }

    $held[$lock] = $fp;
    return true;
}

function avStoreWrite(string $legacyJsonPath, $data): bool {
    $guarded = avStorePath($legacyJsonPath);
    $body = AV_GUARD . json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE);
    $tmp  = $guarded . '.tmp';
    if (@file_put_contents($tmp, $body, LOCK_EX) === false) return false;
    return @rename($tmp, $guarded);      // atomic: a crash cannot truncate it
}

// ── session ──────────────────────────────────────────────────────────────────
function av_session_start(): void {
    if (session_status() === PHP_SESSION_ACTIVE) return;

    $https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
          || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');

    session_name(SESSION_NAME);
    session_set_cookie_params([
        'lifetime' => 0,
        'path'     => '/',
        'httponly' => true,      // JavaScript cannot read the cookie
        'secure'   => $https,    // only sent over HTTPS once you have a cert
        'samesite' => 'Lax',     // blocks most cross-site request forgery
    ]);
    session_start();

    // Expire idle and over-long sessions server-side, not just by cookie age
    $now = time();
    if (!empty($_SESSION['uid'])) {
        $idle = $now - (int) ($_SESSION['seen'] ?? $now);
        $age  = $now - (int) ($_SESSION['started'] ?? $now);
        if ($idle > SESSION_IDLE || $age > SESSION_MAX) {
            av_logout('expired');
        } else {
            $_SESSION['seen'] = $now;
        }
    }
}

/**
 * The page a signed-in person belongs on, by role.
 *
 * One definition, because two places need the same answer and they were
 * drifting: login.php chose the destination with an inline ternary and sent
 * a borrower to index.php — the marketing page — while their actual profile
 * sat at account.php behind av_require_login(['borrower']). The header has
 * to point at the same place, and a second copy of this mapping would come
 * apart the first time a role is added, with the symptom being somebody
 * landing on a page that bounces them straight back to sign in.
 */
function av_home_for(string $role): string {
    switch ($role) {
        case 'borrower':    return 'account.php';   // their own profile and loans
        case 'employer':    return 'employer.php';  // one company's payroll
        case 'super_admin':
        case 'admin':
        case 'staff':       return 'portal.php';
        default:            return 'index.php';
    }
}

function av_user(): ?array {
    av_session_start();
    if (empty($_SESSION['uid'])) return null;
    $account = av_find_user((string) ($_SESSION['username'] ?? ''));
    if ($account && isset($account['auth_version'])
        && ($account['auth_version'] !== ($_SESSION['auth_version'] ?? ''))) {
        $_SESSION = [];
        session_regenerate_id(true);
        return null;
    }
    return [
        'id'       => $_SESSION['uid'],
        'username' => $_SESSION['username'] ?? '',
        'name'     => $_SESSION['name'] ?? '',
        'role'     => $_SESSION['role'] ?? 'borrower',
    ];
}

function av_is(string ...$roles): bool {
    $u = av_user();
    return $u !== null && in_array($u['role'], $roles, true);
}

/**
 * Central role hierarchy. Keep authorization decisions server-side so hiding
 * a button in the browser is never treated as a security boundary.
 */
function av_role_level(string $role): int {
    return [
        'borrower'    => 10,
        'staff'       => 20,
        'admin'       => 30,
        'super_admin' => 40,
    ][$role] ?? 0;
}

function av_at_least(string $role): bool {
    $u = av_user();
    return $u !== null && av_role_level((string) ($u['role'] ?? '')) >= av_role_level($role);
}

function av_can(string $permission): bool {
    $u = av_user();
    if ($u === null) return false;
    $role = (string) ($u['role'] ?? 'borrower');

    $permissions = [
        'borrower' => ['own_application'],
        'staff' => ['own_application', 'applications.view', 'applications.edit'],
        'admin' => [
            'own_application', 'applications.view', 'applications.edit',
            'users.view', 'users.manage_standard', 'password_resets.manage'
        ],
        'super_admin' => ['*'],
    ];

    $allowed = $permissions[$role] ?? [];
    return in_array('*', $allowed, true) || in_array($permission, $allowed, true);
}

function av_client_ip(): string {
    foreach (['HTTP_CF_CONNECTING_IP', 'HTTP_X_FORWARDED_FOR', 'REMOTE_ADDR'] as $k) {
        if (!empty($_SERVER[$k])) {
            $ip = trim(explode(',', $_SERVER[$k])[0]);
            if (filter_var($ip, FILTER_VALIDATE_IP)) return $ip;
        }
    }
    return '0.0.0.0';
}

// ── users ────────────────────────────────────────────────────────────────────
function av_load_users(): array {
    $d = avStoreRead(USERS_FILE);
    return is_array($d) ? $d : [];
}

function av_save_users(array $users): bool {
    return avStoreWrite(USERS_FILE, $users);
}

/**
 * Which employer a signed-in account belongs to, or ''.
 *
 * Read from the user store on every request, never from the session and never
 * from a parameter. A company must not be able to ask for another company's
 * payroll by editing a field, and an employer login that is revoked or moved
 * should stop working on the next request, not the next sign-in.
 */
function av_employer_of(?array $user = null): string {
    $user = $user ?? av_user();
    if ($user === null || ($user['role'] ?? '') !== 'employer') return '';

    foreach (av_load_users() as $u) {
        if (($u['id'] ?? '') === ($user['id'] ?? '')) {
            if (empty($u['active'])) return '';
            return (string) ($u['employer_id'] ?? '');
        }
    }
    return '';
}

function av_find_user(string $username): ?array {
    $u = strtolower(trim($username));
    foreach (av_load_users() as $row) {
        if (strtolower($row['username'] ?? '') === $u) return $row;
    }
    return null;
}

/* People remember the address they gave us, not whether they typed "gray",
 * "gray.m" or "graymuyengu" when they signed up. Every message we send goes
 * to that address and the password reset is sent there, so it is the one
 * identifier they are sure of — it just was not accepted at the front door.
 *
 * Returns every match, so the caller can refuse an ambiguous address rather
 * than sign somebody into whichever account happened to be first in the file.
 * An empty address matches nothing: accounts are allowed to have no email,
 * and comparing a blank submission against a blank stored value would hand
 * the first of them to anyone who sent nothing at all. */
function av_find_users_by_email(string $email): array {
    $needle = strtolower(trim($email));
    if ($needle === '' || !filter_var($needle, FILTER_VALIDATE_EMAIL)) return [];

    $out = [];
    foreach (av_load_users() as $row) {
        $stored = strtolower(trim((string) ($row['email'] ?? '')));
        if ($stored !== '' && $stored === $needle) $out[] = $row;
    }
    return $out;
}

/** Username or email, whichever they typed. */
function av_resolve_login(string $identifier): array {
    $identifier = trim($identifier);
    if ($identifier === '') return ['user' => null, 'ambiguous' => false];

    if ($user = av_find_user($identifier)) return ['user' => $user, 'ambiguous' => false];

    $byEmail = av_find_users_by_email($identifier);
    if (count($byEmail) === 1) return ['user' => $byEmail[0], 'ambiguous' => false];
    if (count($byEmail) > 1)   return ['user' => null, 'ambiguous' => true];

    return ['user' => null, 'ambiguous' => false];
}

function av_username_ok(string $u): bool {
    return (bool) preg_match('/^[a-zA-Z0-9._-]{3,32}$/', $u);
}

/* One list, so the sign-up page can say what the rules are before somebody
 * guesses, and cannot drift from what this function will actually accept.
 * Being refused for a rule you were never shown is what makes people give up.
 *
 * Ten characters and a blocklist, with no forced mixture of letters and
 * digits: NIST SP 800-63B asks for a length floor and a blocklist and advises
 * against composition rules, because a demand for a digit is answered with
 * "Password1" rather than with a longer phrase. */
function av_password_rules(): array {
    return [
        'min'    => 10,
        'max'    => 200,
        'common' => ['password', 'passw0rd', '1234567890', 'qwertyuiop', 'letmein123',
                     'avesta123', 'admin12345', 'zambia123', 'iloveyou1'],
    ];
}

/** Rejects the passwords that actually get broken, not arbitrary symbol rules. */
function av_password_problem(string $p, string $username = ''): ?string {
    $rules = av_password_rules();
    if (strlen($p) < $rules['min']) return 'Password must be at least ' . $rules['min'] . ' characters.';
    if (strlen($p) > $rules['max']) return 'Password is too long.';
    $low = strtolower($p);

    // Reject the username itself, and the username with trailing digits
    // stripped — "gray2" must not accept "graygraygray".
    if ($username !== '') {
        $stem = strtolower(rtrim($username, '0123456789'));
        foreach (array_unique([strtolower($username), $stem]) as $needle) {
            if (strlen($needle) >= 3 && strpos($low, $needle) !== false) {
                return 'Password must not contain your username.';
            }
        }
    }

    // A short word repeated is not a passphrase, however long the result
    for ($len = 2; $len <= 8; $len++) {
        if (strlen($p) >= $len * 2 && strlen($p) % $len === 0) {
            if (str_repeat(substr($p, 0, $len), (int) (strlen($p) / $len)) === $p) {
                return 'That password is just a short word repeated. Try a phrase instead.';
            }
        }
    }
    foreach ($rules['common'] as $c) {
        if ($low === $c || strpos($low, $c) !== false) return 'That password is too easy to guess.';
    }
    if (preg_match('/^(.)\1+$/', $p)) return 'That password is too easy to guess.';
    return null;
}

function av_create_user(string $username, string $password, string $name,
                        string $role = 'borrower', string $email = '',
                        string $employerId = ''): array {
    $username = trim($username);
    if (!av_username_ok($username)) {
        return ['ok' => false, 'error' => 'Username must be 3–32 letters, numbers, dot, dash or underscore.'];
    }
    if (av_find_user($username)) {
        return ['ok' => false, 'error' => 'That username is already taken.'];
    }
    if (($why = av_password_problem($password, $username)) !== null) {
        return ['ok' => false, 'error' => $why];
    }
    $email = strtolower(trim($email));
    if ($email !== '' && !filter_var($email, FILTER_VALIDATE_EMAIL)) {
        return ['ok' => false, 'error' => 'Enter a valid recovery email address.'];
    }
    /* One address, one account. Since an address can now be used to sign in,
       a shared one would be a question with two answers, and the honest
       thing to do with it is refuse rather than pick. */
    if ($email !== '' && av_find_users_by_email($email)) {
        return ['ok' => false, 'error' => 'That email address is already on another account.'];
    }
    // 'employer' is a company's own login. It sees one employer's payroll and
    // nothing else, so an account with that role is useless — and refused
    // below — without an employer attached to it.
    if (!in_array($role, ['super_admin', 'admin', 'staff', 'borrower', 'employer'], true)) {
        $role = 'borrower';
    }
    if ($role === 'employer' && trim($employerId) === '') {
        return ['ok' => false, 'error' => 'An employer login must be tied to an employer.'];
    }

    $users = av_load_users();
    $row = [
        'id'         => 'u_' . bin2hex(random_bytes(8)),
        'username'   => $username,
        'name'       => trim($name) !== '' ? trim($name) : $username,
        'role'       => $role,
        'pass_hash'  => password_hash($password, PASSWORD_DEFAULT),
        'active'     => true,
        'created_at' => date('c'),
        'last_login' => null,
        'email'      => $email,
        'email_verified_at' => null,
        // Only ever set for the 'employer' role. av_employer_of() reads it
        // from here at request time rather than from the session, so removing
        // it takes effect on the next request instead of the next sign-in.
        'employer_id' => $role === 'employer' ? trim($employerId) : '',
    ];
    $users[] = $row;
    if (!av_save_users($users)) {
        return ['ok' => false, 'error' => 'Could not save the user — check folder permissions.'];
    }
    unset($row['pass_hash']);
    return ['ok' => true, 'user' => $row];
}

function av_set_password(string $userId, string $newPassword): array {
    $users = av_load_users();
    foreach ($users as &$u) {
        if (($u['id'] ?? '') === $userId) {
            if (($why = av_password_problem($newPassword, $u['username'] ?? '')) !== null) {
                return ['ok' => false, 'error' => $why];
            }
            $u['pass_hash'] = password_hash($newPassword, PASSWORD_DEFAULT);
            $u['auth_version'] = bin2hex(random_bytes(16));
            $version = $u['auth_version'];
            unset($u);
            if (!av_save_users($users)) return ['ok' => false, 'error' => 'Could not save the change.'];
            if (session_status() === PHP_SESSION_ACTIVE && ($_SESSION['uid'] ?? '') === $userId) {
                $_SESSION['auth_version'] = $version;
            }
            return ['ok' => true];
        }
    }
    return ['ok' => false, 'error' => 'User not found.'];
}

// ── login throttling ─────────────────────────────────────────────────────────
/* ── PASSWORD RESETS ─────────────────────────────────────────────────────────
 * Manual fallback: if an email code fails or no verified email is available,
 * a reset is a request the admin sees,
 * verifies against the person's NRC and phone number, and then acts on by
 * issuing a temporary password. The temporary password must be changed at the
 * next sign-in, so it cannot quietly become someone's permanent password.
 */
define('AV_RESET_FILE', __DIR__ . '/password_resets.json');

// Stored through the same guarded store as users and records, so the file is
// never readable over the web even where .htaccess is ignored.
function av_resets_load(): array {
    $d = avStoreRead(AV_RESET_FILE);
    return is_array($d) ? $d : [];
}

function av_resets_save(array $rows): bool {
    return avStoreWrite(AV_RESET_FILE, $rows);
}

/**
 * Records a request. Deliberately says the same thing whether or not the
 * account exists: telling a stranger "no such user" hands them a way to find
 * out which usernames are real.
 */
function av_request_reset(string $username, string $phone): array {
    $phone    = trim($phone);

    /* Email or username, as the sign-in box takes. Somebody asking for help
       because they cannot get in is the last person who should be required
       to produce the username they have already forgotten. The record is
       filed under the real username once we know it, so two requests for
       one account — one by each spelling — still count as one. */
    $resolved = av_resolve_login($username);
    $user     = $resolved['user'];
    $username = $user ? strtolower((string) $user['username']) : strtolower(trim($username));

    $rows = av_resets_load();
    $open = 0;
    foreach ($rows as $r) {
        if (($r['username'] ?? '') === $username && ($r['status'] ?? '') === 'open') $open++;
    }
    // A request already waiting is enough; more would just bury the real one
    if ($user && $open < 3) {
        $rows[] = [
            'id'           => 'r_' . bin2hex(random_bytes(6)),
            'username'     => $username,
            'name'         => $user['name'] ?? $username,
            'phone'        => substr($phone, 0, 40),
            'requested_at' => date('c'),
            'ip'           => av_client_ip(),
            'status'       => 'open',
            'handled_by'   => null,
            'handled_at'   => null,
        ];
        if (count($rows) > 2000) $rows = array_slice($rows, -2000);
        av_resets_save($rows);
        av_audit('user.reset_requested', $username, ['phone' => substr($phone, 0, 40)]);
    }
    return ['ok' => true];
}

/** Words that are easy to read out over the phone and type once. */
function av_temp_password(): string {
    $words = ['Kwacha', 'Copper', 'Ndola', 'Kansenshi', 'Luangwa', 'Zambezi', 'Chipata',
              'Mufulira', 'Kabwe', 'Chembe', 'Kariba', 'Lusaka'];
    for ($i = 0; $i < 40; $i++) {
        $p = $words[random_int(0, count($words) - 1)] . '-'
           . $words[random_int(0, count($words) - 1)] . '-' . random_int(10, 99);
        if (av_password_problem($p) === null) return $p;
    }
    return 'Avesta-' . bin2hex(random_bytes(5));   // never reached in practice
}

/**
 * The admin resets someone's password. Returns the temporary password ONCE —
 * it is never stored in readable form, so if it is lost the reset is simply
 * done again.
 */
function av_admin_reset_password(string $userId, string $byUsername): array {
    $users = av_load_users();
    $target = null;
    foreach ($users as $u) if (($u['id'] ?? '') === $userId) { $target = $u; break; }
    if ($target === null) return ['ok' => false, 'error' => 'That account was not found.'];

    $temp = av_temp_password();
    $r = av_set_password($userId, $temp);
    if (!$r['ok']) return $r;

    // Force a change at the next sign-in
    $users = av_load_users();
    foreach ($users as &$u) {
        if (($u['id'] ?? '') === $userId) { $u['must_change'] = true; break; }
    }
    unset($u);
    if (!av_save_users($users)) return ['ok' => false, 'error' => 'Could not save the temporary-password requirement. Please retry.'];

    // Close any open requests for this person
    $rows = av_resets_load();
    $changed = false;
    foreach ($rows as &$row) {
        if (strcasecmp($row['username'] ?? '', $target['username'] ?? '') === 0 && ($row['status'] ?? '') === 'open') {
            $row['status'] = 'done';
            $row['handled_by'] = $byUsername;
            $row['handled_at'] = date('c');
            $changed = true;
        }
    }
    unset($row);
    if ($changed) av_resets_save($rows);

    av_audit('user.password_reset', $target['username'] ?? $userId, ['by' => $byUsername]);
    return ['ok' => true, 'temporary_password' => $temp,
            'username' => $target['username'] ?? '', 'name' => $target['name'] ?? ''];
}

/** Clears the forced change once the person has set their own password. */
function av_clear_must_change(string $userId): void {
    $users = av_load_users();
    $hit = false;
    foreach ($users as &$u) {
        if (($u['id'] ?? '') === $userId && !empty($u['must_change'])) { unset($u['must_change']); $hit = true; }
    }
    unset($u);
    if ($hit) { av_save_users($users); $_SESSION['must_change'] = false; }
}

function av_throttle_read(): array {
    if (!is_file(THROTTLE_FILE)) return [];
    $d = json_decode((string) @file_get_contents(THROTTLE_FILE), true);
    return is_array($d) ? $d : [];
}

function av_throttle_key(string $username): string {
    return strtolower($username) . '|' . av_client_ip();
}

/** Seconds remaining on a lockout, or 0 if the caller may try again. */
function av_locked_for(string $username): int {
    $all = av_throttle_read();
    $e = $all[av_throttle_key($username)] ?? null;
    if (!$e) return 0;
    if (($e['fails'] ?? 0) < MAX_FAILS) return 0;
    $left = LOCKOUT_SECONDS - (time() - (int) ($e['last'] ?? 0));
    return $left > 0 ? $left : 0;
}

function av_throttle_note(string $username, bool $success): void {
    $all = av_throttle_read();
    $key = av_throttle_key($username);
    $now = time();

    // Drop entries older than the lockout window so the file cannot grow forever
    foreach ($all as $k => $v) {
        if ($now - (int) ($v['last'] ?? 0) > LOCKOUT_SECONDS * 4) unset($all[$k]);
    }
    if ($success) {
        unset($all[$key]);
    } else {
        $prev = $all[$key]['fails'] ?? 0;
        if ($now - (int) ($all[$key]['last'] ?? 0) > LOCKOUT_SECONDS) $prev = 0;
        $all[$key] = ['fails' => $prev + 1, 'last' => $now];
    }
    @file_put_contents(THROTTLE_FILE, json_encode($all), LOCK_EX);
}

// ── audit log ────────────────────────────────────────────────────────────────
/**
 * Append-only record of who did what. The Data Protection Act expects a
 * controller to be able to show this; it is also the only way to answer
 * "who approved that loan" after the fact.
 */
function av_audit(string $action, string $target = '', array $detail = []): void {
    $u = av_user();
    $line = json_encode([
        'ts'      => date('c'),
        'user'    => $u['username'] ?? 'anonymous',
        'user_id' => $u['id'] ?? null,
        'role'    => $u['role'] ?? null,
        'action'  => $action,
        'target'  => $target,
        'detail'  => $detail,
        'ip'      => av_client_ip(),
    ], JSON_UNESCAPED_UNICODE);

    @file_put_contents(AUDIT_FILE, $line . "\n", FILE_APPEND | LOCK_EX);

    // Keep the file bounded — trim oldest entries occasionally
    if (@filesize(AUDIT_FILE) > 4 * 1024 * 1024) {
        $lines = @file(AUDIT_FILE, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) ?: [];
        if (count($lines) > AUDIT_MAX_LINES) {
            $keep = array_slice($lines, -AUDIT_MAX_LINES);
            @file_put_contents(AUDIT_FILE, implode("\n", $keep) . "\n", LOCK_EX);
        }
    }
}

function av_audit_read(int $limit = 200, string $filterUser = '', string $filterAction = ''): array {
    if (!is_file(AUDIT_FILE)) return [];
    $lines = @file(AUDIT_FILE, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) ?: [];
    $out = [];
    for ($i = count($lines) - 1; $i >= 0 && count($out) < $limit; $i--) {
        $row = json_decode($lines[$i], true);
        if (!is_array($row)) continue;
        if ($filterUser !== '' && strcasecmp($row['user'] ?? '', $filterUser) !== 0) continue;
        if ($filterAction !== '' && ($row['action'] ?? '') !== $filterAction) continue;
        $out[] = $row;
    }
    return $out;
}

// ── login / logout ───────────────────────────────────────────────────────────
function av_login(string $username, string $password): array {
    av_session_start();

    /* Username or email, whichever they remember. */
    $resolved = av_resolve_login($username);
    if ($resolved['ambiguous']) {
        av_audit('login.ambiguous_email', $username);
        return ['ok' => false,
                'error' => 'That email address is on more than one account. '
                         . 'Please sign in with your username.'];
    }
    $user = $resolved['user'];

    /* Throttle the account, not the spelling of it.
     *
     * The key used to be the submitted name, which was the same thing while
     * a username was the only way in. Now that an address works too, keying
     * on what was typed would give every account five tries as "graym" and
     * another five as "gray.m@example.test" — ten, and more for anyone with
     * a second address. Resolving first and counting against the account id
     * keeps five meaning five.
     *
     * An identifier that matches nothing still gets its own bucket, so an
     * unknown name locks out exactly as a real one does and the lockout
     * cannot be used to ask which accounts exist. */
    $throttleId = $user ? 'uid:' . $user['id'] : strtolower(trim($username));

    $wait = av_locked_for($throttleId);
    if ($wait > 0) {
        av_audit('login.locked_out', $username, ['seconds_left' => $wait]);
        return ['ok' => false, 'locked' => true,
                'error' => 'Too many failed attempts. Try again in ' . ceil($wait / 60) . ' minute(s).'];
    }

    // Always run a hash comparison, even when the user does not exist, so the
    // response time cannot be used to discover which usernames are real.
    $hash = $user['pass_hash'] ?? '$2y$10$usesomesillystringfoobarbazquxquuxcorgegraultgarply00000';
    $ok = password_verify($password, $hash) && $user !== null;

    if ($ok && empty($user['active'])) {
        av_audit('login.disabled_account', $username);
        return ['ok' => false, 'error' => 'This account has been disabled. Contact the administrator.'];
    }

    if (!$ok) {
        av_throttle_note($throttleId, false);
        $left = MAX_FAILS - (av_throttle_read()[av_throttle_key($throttleId)]['fails'] ?? 0);
        av_audit('login.failed', $username);
        return ['ok' => false,
                'error' => 'Incorrect sign-in details.'
                         . ($left > 0 && $left <= 2 ? ' ' . $left . ' attempt(s) left before lockout.' : '')];
    }

    av_throttle_note($throttleId, true);

    // New session id on login, so a session fixed before login is worthless
    session_regenerate_id(true);
    $_SESSION['uid']      = $user['id'];
    $_SESSION['username'] = $user['username'];
    $_SESSION['name']     = $user['name'];
    $_SESSION['role']     = $user['role'];
    $_SESSION['auth_version'] = $user['auth_version'] ?? '';
    $_SESSION['must_change'] = !empty($user['must_change']);
    $_SESSION['started']  = time();
    $_SESSION['seen']     = time();

    // Re-hash if PHP's default cost has moved on since the password was set
    if (password_needs_rehash($user['pass_hash'], PASSWORD_DEFAULT)) {
        av_set_password($user['id'], $password);
    }

    $users = av_load_users();
    foreach ($users as &$u) {
        if ($u['id'] === $user['id']) { $u['last_login'] = date('c'); break; }
    }
    unset($u);
    av_save_users($users);

    av_audit('login.success', $user['username'], ['role' => $user['role']]);

    return ['ok' => true, 'user' => [
        'id' => $user['id'], 'username' => $user['username'],
        'name' => $user['name'], 'role' => $user['role'],
    ]];
}

function av_logout(string $why = 'user'): void {
    av_session_start();
    if (!empty($_SESSION['uid'])) {
        av_audit('logout', $_SESSION['username'] ?? '', ['reason' => $why]);
    }
    $_SESSION = [];
    if (ini_get('session.use_cookies')) {
        $p = session_get_cookie_params();
        setcookie(session_name(), '', time() - 42000,
                  $p['path'], $p['domain'], $p['secure'], $p['httponly']);
    }
    session_destroy();
}

// ── page guard ───────────────────────────────────────────────────────────────
/**
 * Call at the top of any page that requires a session. Redirects to the login
 * page rather than rendering anything, so the HTML never reaches the browser.
 */
function av_require_login(array $roles = [], string $loginPage = 'login.php'): array {
    $u = av_user();
    // Someone signed in with a temporary password goes nowhere else until they
    // have set their own. Otherwise a password read out over the phone quietly
    // becomes the account's permanent password.
    if ($u !== null && !empty($_SESSION['must_change'])
        && basename((string) ($_SERVER['SCRIPT_NAME'] ?? '')) !== 'logout.php') {
        header('Location: ' . $loginPage . '?change=1');
        exit;
    }
    if ($u === null) {
        $to = $_SERVER['REQUEST_URI'] ?? '';
        header('Location: ' . $loginPage . ($to ? '?next=' . urlencode($to) : ''));
        exit;
    }
    if ($roles && !in_array($u['role'], $roles, true)) {
        av_audit('access.denied', $_SERVER['REQUEST_URI'] ?? '', ['role' => $u['role']]);
        http_response_code(403);
        header('Content-Type: text/html; charset=utf-8');
        echo '<!doctype html><meta charset="utf-8"><title>Not allowed</title>'
           . '<div style="font-family:system-ui;max-width:32rem;margin:15vh auto;padding:0 1.5rem;'
           . 'color:#163E33;line-height:1.6">'
           . '<h1 style="font-size:1.3rem">This area is for staff</h1>'
           . '<p>Your account does not have access to this page.</p>'
           . '<p><a href="index.php" style="color:#96591A">Back to the site</a> &middot; '
           . '<a href="logout.php" style="color:#96591A">Sign in as someone else</a></p></div>';
        exit;
    }
    return $u;
}
