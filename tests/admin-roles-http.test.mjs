import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, copyFileSync, cpSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:net';

/* Who may make somebody else an administrator.
 *
 * Gray asked for a way to add another admin, and said on the call that it
 * should be his to do as super admin — "give admin access to another person".
 *
 * Two things were in the way of that.
 *
 * createUser was gated on requireRole(['admin']), and requireRole lets a
 * super_admin through any role check rather than restricting to it. So the
 * gate read "admin or above" and ANY admin could mint another admin. Only the
 * super_admin role itself was protected. An account meant to work the loan
 * book could quietly grant that same power to anyone else, and the only trace
 * was a user.created line that looked like any other.
 *
 * And there was no way to change an existing user's role at all, so the thing
 * Gray actually described — promoting someone who already has a staff login —
 * could not be done from the portal in any way.
 *
 * These tests are written from the outside, over real HTTP with real
 * sessions, because the question is what the server allows, not what the
 * buttons offer.
 */

const php = process.env.AVESTA_TEST_PHP || 'php';
const hasPhp = spawnSync(php, ['-v']).status === 0;

test('only a super admin can create or promote an administrator',
  { skip: !hasPhp, timeout: 30000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'avesta-admin-roles-'));
  let server;
  try {
    for (const f of ['api.php', 'auth.php', 'asset-version.php', 'asset-bundles.php',
                     'portal.php', 'apply.php', 'rates-lib.php', 'categories-lib.php',
                     'backup-lib.php', 'employers-lib.php']) {
      copyFileSync(f, join(dir, f));
    }
    mkdirSync(join(dir, 'assets', 'avesta'), { recursive: true });
    for (const f of ['rates.json', 'categories.json']) {
      copyFileSync(join('assets', 'avesta', f), join(dir, 'assets', 'avesta', f));
    }
    cpSync('app', join(dir, 'app'), { recursive: true });
    mkdirSync(join(dir, 'sessions'));

    // Four real accounts, then a session for each.
    writeFileSync(join(dir, 'fixture.php'), `<?php
      require __DIR__.'/auth.php';
      $people = [
        ['boss',  'super_admin', 'Gray Muyengu'],
        ['ada',   'admin',       'Ada Admin'],
        ['sam',   'staff',       'Sam Staff'],
        ['bob',   'borrower',    'Bob Borrower'],
      ];
      foreach ($people as [$name, $role, $full]) {
        $r = av_create_user($name, 'Kalulushi!7River', $full, $role, '');
        if (empty($r['ok'])) { fwrite(STDERR, $name.': '.$r['error']."\\n"); exit(1); }
        $ids[$name] = $r['user']['id'];
        session_id('test-'.$name); av_session_start();
        $_SESSION = ['uid'=>$r['user']['id'],'username'=>$name,'name'=>$full,
          'role'=>$role,'seen'=>time(),'started'=>time()];
        session_write_close();
      }
      echo json_encode($ids);
    `);
    const config = ['-d', 'session.save_path=' + join(dir, 'sessions')];
    const fx = spawnSync(php, [...config, join(dir, 'fixture.php')], { encoding: 'utf8', cwd: dir });
    assert.equal(fx.status, 0, fx.stderr);
    const ids = JSON.parse(fx.stdout.trim().split('\n').pop());

    const socket = createServer();
    await new Promise(r => socket.listen(0, '127.0.0.1', r));
    const port = socket.address().port;
    await new Promise(r => socket.close(r));
    server = spawn(php, [...config, '-S', '127.0.0.1:' + port, '-t', dir], { stdio: 'ignore' });

    const call = async (action, who, body) => {
      const res = await fetch(`http://127.0.0.1:${port}/api.php?action=${action}`, {
        headers: { ...(who ? { Cookie: 'AVESTASESS=test-' + who } : {}),
                   ...(body ? { 'Content-Type': 'application/json' } : {}) },
        ...(body ? { method: 'POST', body: JSON.stringify(body) } : {}),
      });
      const text = await res.text();
      let json = null;
      try { json = JSON.parse(text); } catch { /* keep the text for the message */ }
      return { status: res.status, json, text };
    };
    for (let i = 0; i < 40; i++) {
      try { await call('ping'); break; } catch { await new Promise(r => setTimeout(r, 50)); }
    }

    /* ── creating an administrator ─────────────────────────────────────── */

    // THE ONE THAT MATTERS: an ordinary admin must not be able to mint
    // another admin. Before this change the gate read "admin or above" and
    // this returned 200.
    let r = await call('createUser', 'ada',
      { username: 'mole', password: 'Kalulushi!7River', name: 'Mole', role: 'admin' });
    assert.equal(r.status, 403,
      'an admin created another admin — that is the power to hand out the loan book: ' + r.text);

    for (const role of ['admin', 'super_admin']) {
      r = await call('createUser', 'ada',
        { username: 'mole' + role, password: 'Kalulushi!7River', name: 'M', role });
      assert.equal(r.status, 403, `an admin created a ${role}: ` + r.text);
    }

    // Staff and borrowers were never allowed near it and still are not.
    for (const who of ['sam', 'bob']) {
      r = await call('createUser', who,
        { username: 'x' + who, password: 'Kalulushi!7River', name: 'X', role: 'staff' });
      assert.equal(r.status, 403, `${who} should not create accounts: ` + r.text);
    }

    // An admin keeps the day job: staff and borrower accounts are still theirs
    // to create. Restricting the privileged roles must not take that away.
    r = await call('createUser', 'ada',
      { username: 'newstaff', password: 'Kalulushi!7River', name: 'New Staff', role: 'staff' });
    assert.equal(r.status, 200, 'an admin must still be able to add staff: ' + r.text);

    // The super admin can do what Gray asked for.
    r = await call('createUser', 'boss',
      { username: 'secondadmin', password: 'Kalulushi!7River', name: 'Second Admin', role: 'admin' });
    assert.equal(r.status, 200, 'the super admin must be able to add an admin: ' + r.text);
    assert.equal(r.json.user.role, 'admin');

    /* ── promoting somebody who already has a login ────────────────────── */

    /* Nobody below super admin may change a role, not even to a lesser one.
     *
     * Checked before any promotion happens, because a role change rotates
     * the target's auth_version and kills their session: ask sam this after
     * promoting him and the answer is 401 "not signed in" rather than the
     * 403 the question was about. */
    for (const who of ['ada', 'sam', 'bob']) {
      r = await call('setUserRole', who, { id: ids.bob, role: 'admin' });
      assert.equal(r.status, 403, `${who} changed a role: ` + r.text);
    }

    // "Or maybe give admin access to another person" — the case there was no
    // endpoint for at all.
    r = await call('setUserRole', 'boss', { id: ids.sam, role: 'admin' });
    assert.equal(r.status, 200, 'the super admin must be able to promote staff to admin: ' + r.text);
    assert.equal(r.json.user.role, 'admin');

    // And take it back.
    r = await call('setUserRole', 'boss', { id: ids.sam, role: 'staff' });
    assert.equal(r.status, 200, r.text);
    assert.equal(r.json.user.role, 'staff');

    /* ── the rails ─────────────────────────────────────────────────────── */

    // Demoting yourself is how an organisation locks itself out of its own
    // portal with one click and no warning.
    r = await call('setUserRole', 'boss', { id: ids.boss, role: 'staff' });
    assert.equal(r.status, 400, 'a super admin demoted themselves: ' + r.text);

    // The last way in has to stay open. ada is the only other admin-or-above
    // once boss is excluded, so demoting her while boss exists is fine — but
    // the count must be enforced, not assumed.
    r = await call('setUserRole', 'boss', { id: ids.ada, role: 'staff' });
    assert.equal(r.status, 200, 'demoting an admin while another remains is allowed: ' + r.text);

    // An unknown role must not be silently accepted as something else.
    // av_create_user() quietly rewrites an unknown role to 'borrower', which
    // would make "role: owner" land as a borrower rather than be refused.
    r = await call('setUserRole', 'boss', { id: ids.bob, role: 'owner' });
    assert.equal(r.status, 400, 'an unknown role was accepted: ' + r.text);

    r = await call('setUserRole', 'boss', { id: 'nobody', role: 'staff' });
    assert.equal(r.status, 404, r.text);

    /* ── a demotion has to take effect now, not at next sign-in ───────── */

    /* av_user() reads the role out of the SESSION, not out of the account:
     *
     *     'role' => $_SESSION['role'] ?? 'borrower'
     *
     * so stripping someone's admin rights in the user store does nothing to
     * the session they already hold. They stay an administrator until they
     * choose to log out, which is exactly backwards for the one action you
     * would take in a hurry — somebody has left, or an account is suspected.
     *
     * auth.php already has the mechanism: a changed auth_version makes
     * av_user() wipe the session on its next request. A role change has to
     * rotate it, so the next thing that account does is sign in again.
     */
    r = await call('setUserRole', 'boss', { id: ids.ada, role: 'staff' });
    assert.equal(r.status, 200, r.text);

    const after = await call('users', 'ada');
    assert.equal(after.status, 401,
      'a demoted admin kept their session and their rights; rotate auth_version on a role change');

    /* ── it is written down ────────────────────────────────────────────── */

    // Granting administrator rights is the single most consequential thing
    // anyone can do in this portal, so it has to be in the audit log with
    // both roles named — "user.role_changed" alone does not say what to.
    const log = await call('auditLog', 'boss');
    assert.equal(log.status, 200, log.text);
    const entries = JSON.stringify(log.json);
    assert.match(entries, /role_changed/, 'a role change must be audited');
    assert.match(entries, /"from":"staff"/, 'the audit entry must name the role it was');
    assert.match(entries, /"to":"admin"/, 'and the role it became');
  } finally {
    if (server) server.kill();
    rmSync(dir, { recursive: true, force: true });
  }
});
