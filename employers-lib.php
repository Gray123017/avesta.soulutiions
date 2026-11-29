<?php
/**
 * The employer register.
 *
 * The check-off channel rests on this. An employer signs up with Avesta, lists
 * its branches, enrols its staff, and from then on deducts their repayments at
 * payroll and remits the money here. The employee is the borrower; the employer
 * collects. Nothing in this file lends money or moves any — it is the register
 * of who works where, which is what every later step has to be able to trust.
 *
 * Two rules are worth more than the rest, because breaking either one takes
 * money off the wrong person's wages:
 *
 *   One payroll number, one person, within an employer. Two people sharing one
 *   means the payroll office deducts from whoever the number resolves to.
 *
 *   One active enrolment per person, across all employers. Two means two
 *   payrolls both deducting for the same loan.
 *
 * Someone who leaves is marked as having left and KEPT. There is usually a
 * balance to settle out of a final pay, and a deleted record cannot be settled
 * against. Nothing here ever removes a person.
 *
 * Stored through the same guarded store as every other data file, so fetching
 * it over the web answers 404 rather than handing over the staff register.
 */

require_once __DIR__ . '/auth.php';

const AV_EMPLOYER_STATUSES = ['pending', 'active', 'suspended'];

/**
 * Where the register lives. Call with a path once, at the top of a test, to
 * point the whole library at a throwaway file.
 */
// av_weeks_from_duration() reads a stored term. Required here rather than
// assumed, because this file was loaded in contexts that had it and contexts
// that did not, and the difference only shows at the moment somebody is told
// what to deduct from a salary.
require_once __DIR__ . '/rates-lib.php';

function av_employers_path(?string $set = null): string {
    static $path = null;
    if ($set !== null) { $path = $set; av_employers_reset_cache(); }
    return $path ?? (__DIR__ . '/employers.json');
}

/** The file actually on disk — the guarded .php, not the legacy .json name. */
function av_employers_store(): string {
    return avStorePath(av_employers_path());
}

function av_employers_reset_cache(): void {
    av_employers_cache(null, true);
}

/** Read-through cache, so a page that asks several questions reads one file. */
function av_employers_cache(?array $set = null, bool $clear = false): ?array {
    static $data = null;
    if ($clear) { $data = null; return null; }
    if ($set !== null) $data = $set;
    return $data;
}

/**
 * Take the employer register for this request, before reading it.
 *
 * The lock has to cover the read: this store is written by reading the whole
 * file, changing part of it and writing the whole file back, so two requests
 * that both read it will each write back a copy without the other's change.
 *
 * The cache is dropped as well. A request that read the store earlier and then
 * locked would write back what it cached before the lock, which is the same
 * lost update wearing a different hat.
 */
function av_employers_lock(): bool {
    if (!av_store_lock(av_employers_path())) return false;
    av_employers_reset_cache();
    return true;
}

function av_employers_load(): array {
    $cached = av_employers_cache();
    if ($cached !== null) return $cached;

    $data = avStoreRead(av_employers_path());
    if (!is_array($data) || !isset($data['employers']) || !is_array($data['employers'])) {
        $data = ['version' => 1, 'employers' => []];
    }
    av_employers_cache($data);
    return $data;
}

function av_employers_save(array $data): bool {
    $data['version'] = 1;
    av_employers_cache($data);
    return avStoreWrite(av_employers_path(), $data);
}

/** Every employer, register and all. Staff included — admin use only. */
function av_employers_all(): array {
    return av_employers_load()['employers'];
}

function av_employer_find(string $id): ?array {
    foreach (av_employers_all() as $e) {
        if (($e['id'] ?? '') === $id) return $e;
    }
    return null;
}

/** Replace one employer in place. Returns false if it is not there any more. */
function av_employer_put(array $employer): bool {
    $data = av_employers_load();
    foreach ($data['employers'] as $i => $e) {
        if (($e['id'] ?? '') === $employer['id']) {
            $data['employers'][$i] = $employer;
            return av_employers_save($data);
        }
    }
    return false;
}

/** Names are compared with spacing and case ignored, so one company is one record. */
function av_employer_key(string $name): string {
    return strtolower(preg_replace('/\s+/', ' ', trim($name)));
}

function av_employer_id(string $prefix): string {
    return $prefix . '_' . bin2hex(random_bytes(6));
}

// ── employers ────────────────────────────────────────────────────────────────

/**
 * Register an employer. It starts pending: nobody can borrow against an
 * employer until a person has checked that the employer agreed to any of this.
 */
function av_employer_create(array $in): array {
    av_employers_lock();
    $name = trim((string) ($in['name'] ?? ''));
    if ($name === '') return ['ok' => false, 'error' => 'An employer needs a name.'];

    foreach (av_employers_all() as $e) {
        if (av_employer_key($e['name'] ?? '') === av_employer_key($name)) {
            return ['ok' => false,
                    'error' => 'That employer is already registered. Two records for one '
                             . 'company would split its staff across both.',
                    'employer' => $e];
        }
    }

    $employer = [
        'id'              => av_employer_id('emp'),
        'name'            => $name,
        'registration_no' => trim((string) ($in['registration_no'] ?? '')),
        'contact_name'    => trim((string) ($in['contact_name'] ?? '')),
        'contact_phone'   => trim((string) ($in['contact_phone'] ?? '')),
        'contact_email'   => trim((string) ($in['contact_email'] ?? '')),
        'notes'           => trim((string) ($in['notes'] ?? '')),
        'status'          => 'pending',
        'created_at'      => date('c'),
        'created_by'      => av_user()['username'] ?? 'system',
        'branches'        => [],
        'employees'       => [],
    ];

    $data = av_employers_load();
    $data['employers'][] = $employer;
    if (!av_employers_save($data)) {
        return ['ok' => false, 'error' => 'The register could not be written.'];
    }
    return ['ok' => true, 'employer' => $employer];
}

function av_employer_set_status(string $id, string $status): array {
    av_employers_lock();
    if (!in_array($status, AV_EMPLOYER_STATUSES, true)) {
        return ['ok' => false, 'error' => 'Unknown status.'];
    }
    $employer = av_employer_find($id);
    if ($employer === null) return ['ok' => false, 'error' => 'Employer not found.'];

    $employer['status'] = $status;
    $employer['status_changed_at'] = date('c');
    if (!av_employer_put($employer)) return ['ok' => false, 'error' => 'Could not save.'];
    return ['ok' => true, 'employer' => $employer];
}

function av_employer_update(string $id, array $in): array {
    av_employers_lock();
    $employer = av_employer_find($id);
    if ($employer === null) return ['ok' => false, 'error' => 'Employer not found.'];

    foreach (['registration_no', 'contact_name', 'contact_phone', 'contact_email', 'notes'] as $f) {
        if (array_key_exists($f, $in)) $employer[$f] = trim((string) $in[$f]);
    }
    if (array_key_exists('name', $in)) {
        $name = trim((string) $in['name']);
        if ($name === '') return ['ok' => false, 'error' => 'An employer needs a name.'];
        foreach (av_employers_all() as $other) {
            if (($other['id'] ?? '') !== $id
                && av_employer_key($other['name'] ?? '') === av_employer_key($name)) {
                return ['ok' => false, 'error' => 'Another employer is already registered under that name.'];
            }
        }
        $employer['name'] = $name;
    }
    if (!av_employer_put($employer)) return ['ok' => false, 'error' => 'Could not save.'];
    return ['ok' => true, 'employer' => $employer];
}

// ── branches ─────────────────────────────────────────────────────────────────

function av_employer_add_branch(string $employerId, string $name, string $town = ''): array {
    av_employers_lock();
    $employer = av_employer_find($employerId);
    if ($employer === null) return ['ok' => false, 'error' => 'Employer not found.'];

    $name = trim($name);
    if ($name === '') return ['ok' => false, 'error' => 'A branch needs a name.'];

    foreach ($employer['branches'] as $b) {
        if (av_employer_key($b['name'] ?? '') === av_employer_key($name)) {
            return ['ok' => false, 'error' => 'That branch is already listed.', 'branch' => $b];
        }
    }

    $branch = ['id' => av_employer_id('br'), 'name' => $name,
               'town' => trim($town), 'created_at' => date('c')];
    $employer['branches'][] = $branch;
    if (!av_employer_put($employer)) return ['ok' => false, 'error' => 'Could not save.'];
    return ['ok' => true, 'branch' => $branch, 'employer' => $employer];
}

/**
 * Remove a branch nobody is assigned to.
 *
 * Refused while staff are on it: an enrolment pointing at a branch that no
 * longer exists is a deduction with nowhere to be collected, and the people it
 * would strand are exactly the ones already repaying.
 */
function av_employer_remove_branch(string $employerId, string $branchId): array {
    av_employers_lock();
    $employer = av_employer_find($employerId);
    if ($employer === null) return ['ok' => false, 'error' => 'Employer not found.'];

    $onIt = 0;
    foreach ($employer['employees'] as $e) {
        if (($e['branch_id'] ?? '') === $branchId && ($e['status'] ?? '') === 'active') $onIt++;
    }
    if ($onIt > 0) {
        return ['ok' => false,
                'error' => $onIt . ' member(s) of staff are still assigned to that branch. '
                         . 'Move them first.'];
    }

    $kept = array_values(array_filter($employer['branches'],
        fn($b) => ($b['id'] ?? '') !== $branchId));
    if (count($kept) === count($employer['branches'])) {
        return ['ok' => false, 'error' => 'Branch not found.'];
    }
    $employer['branches'] = $kept;
    if (!av_employer_put($employer)) return ['ok' => false, 'error' => 'Could not save.'];
    return ['ok' => true, 'employer' => $employer];
}

function av_employer_branch(array $employer, string $branchId): ?array {
    foreach ($employer['branches'] as $b) {
        if (($b['id'] ?? '') === $branchId) return $b;
    }
    return null;
}

// ── staff ────────────────────────────────────────────────────────────────────

/** The payroll number as it is compared: spacing and case do not distinguish. */
function av_payroll_key(string $no): string {
    return strtolower(preg_replace('/\s+/', '', trim($no)));
}

/** The enrolment a person is currently on, anywhere, or null. */
function av_employer_active_enrolment(string $userId): ?array {
    foreach (av_employers_all() as $employer) {
        foreach ($employer['employees'] as $e) {
            if (($e['user_id'] ?? '') === $userId && ($e['status'] ?? '') === 'active') {
                return ['employer' => $employer, 'enrolment' => $e];
            }
        }
    }
    return null;
}

/**
 * Where this person works, for the application form and their own account
 * page: the employer, the branch and their enrolment, or null.
 */
function av_employer_for_user(string $userId): ?array {
    $found = av_employer_active_enrolment($userId);
    if ($found === null) return null;

    $employer = $found['employer'];
    return [
        'employer'  => ['id' => $employer['id'], 'name' => $employer['name'],
                        'status' => $employer['status']],
        'branch'    => av_employer_branch($employer, $found['enrolment']['branch_id'] ?? ''),
        'enrolment' => $found['enrolment'],
    ];
}

/**
 * Put somebody on an employer's payroll register.
 *
 * Refused if the payroll number is taken at this employer, or if the person is
 * already active somewhere. Both of those end with a deduction coming off the
 * wrong salary, which is worse than an enrolment that has to be done twice.
 */
function av_employer_enrol(string $employerId, array $in): array {
    av_employers_lock();
    $employer = av_employer_find($employerId);
    if ($employer === null) return ['ok' => false, 'error' => 'Employer not found.'];

    $userId    = trim((string) ($in['user_id'] ?? ''));
    $name      = trim((string) ($in['name'] ?? ''));
    $payrollNo = trim((string) ($in['payroll_no'] ?? ''));
    $branchId  = trim((string) ($in['branch_id'] ?? ''));

    if ($name === '')      return ['ok' => false, 'error' => 'The employee needs a name.'];
    if ($payrollNo === '') return ['ok' => false, 'error' => 'A payroll number is required — it is what the deduction is matched against.'];

    if (av_employer_branch($employer, $branchId) === null) {
        return ['ok' => false, 'error' => 'That branch does not belong to this employer.'];
    }

    foreach ($employer['employees'] as $e) {
        if (($e['status'] ?? '') !== 'active') continue;
        if (av_payroll_key($e['payroll_no'] ?? '') === av_payroll_key($payrollNo)) {
            return ['ok' => false,
                    'error' => 'That payroll number is already in use at this employer. '
                             . 'A repayment would be deducted from the wrong salary.'];
        }
    }

    if ($userId !== '') {
        $already = av_employer_active_enrolment($userId);
        if ($already !== null) {
            return ['ok' => false,
                    'error' => 'That person is already enrolled with '
                             . $already['employer']['name'] . '. Mark them as having left '
                             . 'there first, or both payrolls will deduct.'];
        }
    }

    $enrolment = [
        'id'          => av_employer_id('enr'),
        'user_id'     => $userId,
        'name'        => $name,
        'payroll_no'  => $payrollNo,
        'branch_id'   => $branchId,
        'status'      => 'active',
        'enrolled_at' => date('c'),
        'enrolled_by' => av_user()['username'] ?? 'system',
        'left_at'     => null,
    ];
    $employer['employees'][] = $enrolment;
    if (!av_employer_put($employer)) return ['ok' => false, 'error' => 'Could not save.'];
    return ['ok' => true, 'enrolment' => $enrolment, 'employer' => $employer];
}

/**
 * Mark somebody as having left. Never deletes them.
 *
 * There is usually a balance to settle out of a final pay, and the audit trail
 * of who was enrolled when is the thing a dispute is settled from.
 */
function av_employer_mark_left(string $employerId, string $enrolmentId, string $date = ''): array {
    av_employers_lock();
    $employer = av_employer_find($employerId);
    if ($employer === null) return ['ok' => false, 'error' => 'Employer not found.'];

    foreach ($employer['employees'] as $i => $e) {
        if (($e['id'] ?? '') !== $enrolmentId) continue;

        $employer['employees'][$i]['status']  = 'left';
        $employer['employees'][$i]['left_at'] = $date !== '' ? $date : date('Y-m-d');
        $employer['employees'][$i]['left_by'] = av_user()['username'] ?? 'system';
        if (!av_employer_put($employer)) return ['ok' => false, 'error' => 'Could not save.'];
        return ['ok' => true, 'enrolment' => $employer['employees'][$i]];
    }
    return ['ok' => false, 'error' => 'That enrolment is not on this employer.'];
}

// ── what the application form is allowed to see ──────────────────────────────

/**
 * The employers an applicant may pick, and their branches. Nothing else.
 *
 * This list goes to every signed-in applicant, so it carries no staff, no
 * payroll numbers and no contact details — only what is needed to choose. An
 * employer that is pending or suspended is not on it: a check-off loan against
 * an employer that has not signed, or has stopped remitting, has no way to be
 * collected.
 */
function av_employers_choosable(): array {
    $out = [];
    foreach (av_employers_all() as $e) {
        if (($e['status'] ?? '') !== 'active') continue;

        $branches = [];
        foreach ($e['branches'] as $b) {
            $branches[] = ['id' => $b['id'], 'name' => $b['name'], 'town' => $b['town'] ?? ''];
        }
        $out[] = ['id' => $e['id'], 'name' => $e['name'], 'branches' => $branches];
    }
    usort($out, fn($a, $b) => strcasecmp($a['name'], $b['name']));
    return $out;
}

/** Is this employer-and-branch pair one an application may actually name? */
function av_employer_choice_valid(string $employerId, string $branchId): bool {
    foreach (av_employers_choosable() as $e) {
        if ($e['id'] !== $employerId) continue;
        if ($branchId === '') return true;
        foreach ($e['branches'] as $b) {
            if ($b['id'] === $branchId) return true;
        }
        return false;
    }
    return false;
}

// ── tying an application to the register ────────────────────────────────────

/**
 * Settle which employer an application is actually against.
 *
 * Until this existed, "my employer is signed up with Avesta" was a line of
 * free text — a wish rather than a fact, and Avesta would have been expecting
 * deductions from a payroll it had no agreement with.
 *
 * The order matters:
 *
 *   1. Another channel: nothing to do. Left exactly as it arrived.
 *   2. The applicant is enrolled: the register wins, whatever the browser
 *      sent. Somebody does not get to choose which employer they work for
 *      when there is already a record saying, and an edited form field must
 *      not be able to point a deduction at a different company's payroll.
 *   3. They named a registered, active employer: taken, and marked as claimed
 *      rather than confirmed — nobody has checked it against a payroll yet.
 *   4. They typed a name: allowed only while $require is false, which is the
 *      rollout position whilst the register is being filled in.
 *
 * $require comes from requireRegisteredEmployer in categories.json; it is
 * passed in rather than read here so this stays a pure decision that a test
 * can drive both ways.
 *
 * Returns ['ok' => true, 'payload' => …] or ['ok' => false, 'error' => …]
 * with a sentence written for the applicant.
 */
function av_employer_bind(array $payload, string $userId = '', ?bool $require = null): array {
    if (trim((string) ($payload['applicant_category'] ?? '')) !== 'company_employee') {
        return ['ok' => true, 'payload' => $payload];
    }
    $require = $require ?? false;

    // 2. The register is the fact.
    if ($userId !== '') {
        $mine = av_employer_for_user($userId);
        if ($mine !== null) {
            $payload['employer_id']         = $mine['employer']['id'];
            $payload['branch_id']           = $mine['branch']['id'] ?? '';
            $payload['employer_branch']     = $mine['branch']['name'] ?? '';
            $payload['checkoff_employer']   = $mine['employer']['name'];
            $payload['checkoff_payroll_no'] = $mine['enrolment']['payroll_no'] ?? '';
            $payload['enrolment_id']        = $mine['enrolment']['id'] ?? null;
            $payload['employer_source']     = 'register';
            return ['ok' => true, 'payload' => $payload];
        }
    }

    // 3. Named from the register, but not enrolled on it yet.
    $employerId = trim((string) ($payload['employer_id'] ?? ''));
    $branchId   = trim((string) ($payload['branch_id'] ?? ''));

    if ($employerId !== '') {
        if (!av_employer_choice_valid($employerId, $branchId)) {
            // Two different mistakes, two different sentences: picking a
            // company that is not available, and picking a branch that is not
            // theirs, need different things done about them.
            $employer = av_employer_find($employerId);
            if ($employer === null || ($employer['status'] ?? '') !== 'active') {
                return ['ok' => false,
                        'error' => 'That employer is not one we can lend through at the moment. '
                                 . 'Choose another, or apply as formally employed instead.'];
            }
            return ['ok' => false,
                    'error' => 'That branch does not belong to the employer you chose. '
                             . 'Pick the branch where you actually work.'];
        }

        $employer = av_employer_find($employerId);
        $branch   = av_employer_branch($employer, $branchId);
        $payload['employer_id']       = $employerId;
        $payload['branch_id']         = $branchId;
        $payload['employer_branch']   = $branch['name'] ?? '';
        $payload['checkoff_employer'] = $employer['name'];
        $payload['enrolment_id']      = null;
        $payload['employer_source']   = 'claimed';
        return ['ok' => true, 'payload' => $payload];
    }

    // 4. A typed name, and whether that is still good enough.
    if ($require) {
        return ['ok' => false,
                'error' => 'Please choose your employer from the list. If they are not on it, '
                         . 'they have not signed up with us yet — apply as formally employed '
                         . 'instead, and we will take it from there.'];
    }
    $payload['employer_source'] = 'typed';
    return ['ok' => true, 'payload' => $payload];
}

/** Does the published file say this channel must name a registered employer? */
function av_employer_required_by_config(?array $categories = null): bool {
    if ($categories === null) {
        if (!function_exists('av_categories_load')) return false;
        try { $categories = av_categories_load(); } catch (Throwable $e) { return false; }
    }
    return !empty($categories['categories']['company_employee']['requireRegisteredEmployer']);
}

// ── what a company may see about its own staff ──────────────────────────────

/**
 * The employer's view of its own payroll.
 *
 * A company deducting at source needs to know who is enrolled, what comes off
 * which salary this month, and what is still owed. It does not need — and must
 * never be shown — the NRC scan, the bank statement, the home address, the
 * security, the location the application was made from, or how the borrower
 * paid anything themselves. The employee handed those to a lender, not to
 * their boss.
 *
 * So this is built as a narrow projection rather than a loan record with a few
 * fields hidden. A field has to be named here to be seen, which means a new
 * field added to an application tomorrow is invisible to employers by default
 * rather than published to them by accident.
 *
 * Nothing is read from the request: the caller passes the employer id it got
 * from the session.
 */
function av_employer_staff_view(string $employerId, string $period, array $records): array {
    /* av_deduction_schedule() and av_period_bounds() live in remittance-lib,
       which requires THIS file — so a file-level require here would be a
       cycle. Required at call time instead: by then nothing is mid-load, and
       the dependency is written down rather than left to whichever caller
       happens to have loaded both. */
    require_once __DIR__ . '/remittance-lib.php';

    $employer = av_employer_find($employerId);
    $empty = ['employer' => null, 'period' => $period, 'branches' => [], 'staff' => [],
              'totals' => ['staff' => 0, 'with_loans' => 0,
                           'outstanding_ngwee' => 0, 'due_this_month_ngwee' => 0]];
    if ($employer === null) return $empty;

    // The schedule already knows what is due this month, and already refuses to
    // count a loan that was never paid out. Reusing it keeps the number the
    // employer sees and the number Avesta asks for as the same number.
    $schedule = av_deduction_schedule($employerId, $period, $records);
    $dueByLoan = [];
    /* The schedule does not only work out a figure — it refuses to invent one
       for a loan with no repayment dates on it, and says why. Dropping that
       and keeping only the number turned "we cannot tell you what to collect"
       into "nothing to collect", which is the opposite. */
    $flagByLoan = [];
    foreach ($schedule['lines'] as $l) {
        $dueByLoan[$l['loan_key']] = (int) $l['expected_ngwee'];
        $flagByLoan[$l['loan_key']] = ['needs_attention' => !empty($l['needs_attention']),
                                       'problem'         => (string) ($l['problem'] ?? '')];
    }

    $today = date('Y-m-d');
    $staff = [];
    $totOut = 0; $totDue = 0; $withLoans = 0; $needsAttention = 0;

    foreach ($employer['employees'] as $person) {
        $owner = (string) ($person['user_id'] ?? '');
        $loans = [];

        foreach ($records as $r) {
            if ((string) ($r['_owner'] ?? '') !== $owner || $owner === '') continue;
            if (av_status_closed((string) ($r['status'] ?? ''))) continue;
            // Not paid out means nothing to collect, and nothing to tell the
            // employer about. Same rule as the deduction schedule.
            $start = trim((string) ($r['disburse_date'] ?? ''));
            if ($start === '') continue;

            $outstanding = av_record_outstanding_ngwee($r);
            if ($outstanding <= 0) continue;

            $total = av_record_total_ngwee($r);
            $weeks = av_weeks_from_duration($r['sel_dur'] ?? '');
            $due = null;
            if ($weeks > 0 && preg_match('/^\d{4}-\d{2}-\d{2}$/', $start)) {
                $ts = strtotime($start . ' +' . $weeks . ' weeks');
                if ($ts) $due = date('Y-m-d', $ts);
            }

            $loans[] = [
                'reference'             => (string) ($r['_key'] ?? ''),
                'borrowed_ngwee'        => av_ngwee($r['loan_amt'] ?? $r['loan_amount'] ?? 0),
                'total_repayable_ngwee' => $total,
                'paid_ngwee'            => max(0, $total - $outstanding),
                'outstanding_ngwee'     => $outstanding,
                'due_this_month_ngwee'  => $dueByLoan[$r['_key'] ?? ''] ?? 0,
                'due_date'              => $due,
                // Flagged so the company knows to chase the deduction. What
                // Avesta charges for lateness is between Avesta and the
                // borrower, so no penalty figure travels with it.
                'overdue'               => $due !== null && $due < $today,
                'started'               => $start,
                'needs_attention'       => $flagByLoan[$r['_key'] ?? '']['needs_attention'] ?? false,
                'problem'               => $flagByLoan[$r['_key'] ?? '']['problem'] ?? '',
            ];
            if (!empty($loans[count($loans) - 1]['needs_attention'])) $needsAttention++;
            $totOut += $outstanding;
            $totDue += $dueByLoan[$r['_key'] ?? ''] ?? 0;
        }

        if ($loans) $withLoans++;
        $branch = av_employer_branch($employer, (string) ($person['branch_id'] ?? ''));
        $staff[] = [
            'name'       => (string) ($person['name'] ?? ''),
            'payroll_no' => (string) ($person['payroll_no'] ?? ''),
            'branch'     => $branch['name'] ?? '',
            'left'       => ($person['status'] ?? '') === 'left',
            'left_at'    => $person['left_at'] ?? null,
            'loans'      => $loans,
        ];
    }

    $branches = [];
    foreach ($employer['branches'] as $b) {
        $branches[] = ['name' => $b['name'], 'town' => $b['town'] ?? ''];
    }

    return [
        'employer' => ['id' => $employer['id'], 'name' => $employer['name'],
                       'status' => $employer['status']],
        'period'   => $period,
        'branches' => $branches,
        'staff'    => $staff,
        'totals'   => ['staff' => count($staff), 'with_loans' => $withLoans,
                       'outstanding_ngwee' => $totOut, 'due_this_month_ngwee' => $totDue],
        'needs_attention' => $needsAttention,
    ];
}

/**
 * Everyone signed under a company, for the staff portal.
 *
 * "A company applying" is a company that has an agreement with Avesta for the
 * employees on its register to borrow, repaid over a stipulated period of
 * about a month. Staff need that as a list of its own: who is on which
 * register, what each of them owes, and what Avesta should be asking each
 * payroll office for this period.
 *
 * It is assembled from av_employer_staff_view() and nothing else, one call
 * per employer. That function is also what builds the employer's own portal,
 * so the figure Avesta quotes down the phone and the figure the payroll
 * office is looking at are the same figure, computed once. A second
 * implementation here would be a second answer to "what do we owe", and the
 * two would drift the first time either changed.
 *
 * Sorted by what is due this period, biggest first: the list exists to answer
 * "who do I ring first", and alphabetical order answers a different question.
 * Companies with nobody enrolled are kept, because a company that signed an
 * agreement and never sent its register is exactly the one to chase.
 */
function av_company_book(string $period, array $records): array {
    /* av_deduction_schedule() and av_period_bounds() live in remittance-lib,
       which requires THIS file — so a file-level require here would be a
       cycle. Required at call time instead: by then nothing is mid-load, and
       the dependency is written down rather than left to whichever caller
       happens to have loaded both. */
    require_once __DIR__ . '/remittance-lib.php';

    if (av_period_bounds($period) === null) $period = date('Y-m');

    $employers = [];
    $totals = ['employers' => 0, 'staff' => 0, 'with_loans' => 0,
               'outstanding_ngwee' => 0, 'due_this_month_ngwee' => 0,
               'overdue_loans' => 0, 'needs_attention' => 0];

    foreach (av_employers_all() as $employer) {
        $view = av_employer_staff_view((string) ($employer['id'] ?? ''), $period, $records);
        if ($view['employer'] === null) continue;

        $overdue = 0;
        foreach ($view['staff'] as $person) {
            foreach ($person['loans'] as $loan) {
                if (!empty($loan['overdue'])) $overdue++;
            }
        }
        $view['overdue_loans'] = $overdue;

        $employers[] = $view;
        $totals['employers']++;
        $totals['staff']               += $view['totals']['staff'];
        $totals['with_loans']          += $view['totals']['with_loans'];
        $totals['outstanding_ngwee']   += $view['totals']['outstanding_ngwee'];
        $totals['due_this_month_ngwee'] += $view['totals']['due_this_month_ngwee'];
        $totals['overdue_loans']       += $overdue;
        $totals['needs_attention']     += (int) ($view['needs_attention'] ?? 0);
    }

    usort($employers, function ($a, $b) {
        $d = $b['totals']['due_this_month_ngwee'] <=> $a['totals']['due_this_month_ngwee'];
        if ($d !== 0) return $d;
        $d = $b['totals']['outstanding_ngwee'] <=> $a['totals']['outstanding_ngwee'];
        if ($d !== 0) return $d;
        return strcasecmp((string) $a['employer']['name'], (string) $b['employer']['name']);
    });

    return ['period' => $period, 'employers' => $employers, 'totals' => $totals];
}
