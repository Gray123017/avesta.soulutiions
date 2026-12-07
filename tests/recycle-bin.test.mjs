// Deleting an application.
//
// The complaint was that deleted records came back. There were three separate
// reasons, and all three had to go:
//
// 1. pushDeleteToRemote never read the response. A 403, a 500 or a dropped
//    connection all looked exactly like success, and the caller did not await
//    it either. The record went from localStorage, stayed on the server, and
//    returned at the next sync.
//
// 2. The sync only ever added. A record deleted by one admin stayed in every
//    other admin's localStorage for good, showing on their dashboard as though
//    nothing had happened.
//
// 3. Addressing. The portal re-keys a record whose key does not carry
//    STORAGE_KEY so loadRecords can find it, but the server still knows it by
//    its original id. Sending the local key got a 404 - observed - and for a
//    delete that is indistinguishable from reason 1.
//
// And deletion is now reversible: the record moves to a bin for 48 hours with
// its documents, and only the purge destroys either. That matters beyond
// convenience, because the documents are NRC scans: deleting them at once made
// an accidental delete unrecoverable, and keeping them forever would be a
// different problem. The bin is a personal-data store, so it is in the backup
// allowlist, the deny rules and .gitignore like every other one.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const api      = read('api.php');
const admin    = read('app/admin.php');
const htaccess = read('.htaccess');
const ignore   = read('.gitignore');
const backup   = read('backup-lib.php');

test('deleting moves the record to the bin instead of destroying it', () => {
  const block = api.slice(api.indexOf("if ($action === 'deleteRecord')"),
                          api.indexOf("if ($action === 'listDeleted')"));
  assert.match(block, /_deleted_at/, 'the moved record must be stamped with a time');
  assert.match(block, /saveDeleted\(/, 'it must be written to the bin');
  assert.ok(!/deleteDocumentsFolder\(/.test(block),
    'deleteRecord must NOT destroy the documents; without them a restore gives '
    + 'back an application with no NRC, which is not a restore');
});

test('only the purge destroys documents, and only after the full window', () => {
  const purge = api.slice(api.indexOf('function av_purge_expired_deleted'));
  assert.match(purge, /deleteDocumentsFolder\(/,
    'the purge is the one place documents are destroyed');
  assert.match(purge, /AV_RECYCLE_HOURS \* 3600/, 'the window must come from the constant');
  assert.match(api, /define\('AV_RECYCLE_HOURS', 48\)/, 'the window is 48 hours');
});

test('a bin entry with no timestamp is stamped, not kept forever', () => {
  const purge = api.slice(api.indexOf('function av_purge_expired_deleted'),
                          api.indexOf('function saveRecords'));
  assert.match(purge, /\$at <= 0/,
    'a row with no _deleted_at must be given one, or it never expires');
});

test('restore and list exist and are admin only', () => {
  for (const act of ['listDeleted', 'restoreRecord']) {
    const i = api.indexOf(`if ($action === '${act}')`);
    assert.ok(i !== -1, `${act} is missing`);
    assert.match(api.slice(i, i + 220), /requireRole\(\['admin'\]\)/,
      `${act} must be admin only`);
  }
  // Restoring something whose window has passed must not half-work.
  const r = api.slice(api.indexOf("if ($action === 'restoreRecord')"));
  assert.match(r, /av_purge_expired_deleted\(\)/,
    'restore must purge first, so an expired record cannot be restored');
});

test('the client only forgets a record once the server has confirmed', () => {
  const fn = admin.slice(admin.indexOf('async function pushDeleteToRemote'),
                         admin.indexOf('function avServerKey'));
  assert.match(fn, /res\.ok|data\.ok === false/,
    'the response must actually be checked');
  assert.match(fn, /throw new Error/, 'a failure must be raised, not logged and swallowed');
  assert.ok(!/catch\s*\(e\)\s*\{\s*console\.warn/.test(fn),
    'the old swallow-everything catch is back');

  const del = admin.slice(admin.indexOf('async function deleteRecord(key)'),
                          admin.indexOf('async function deleteRecord(key)') + 1600);
  const awaitAt = del.indexOf('await pushDeleteToRemote');
  const removeAt = del.indexOf('localStorage.removeItem(key)');
  assert.ok(awaitAt !== -1, 'the delete must be awaited');
  assert.ok(removeAt > awaitAt,
    'the record is removed locally before the server agreed; a failed delete '
    + 'then looks identical to a successful one until the next sync');
});

test('the local cache drops whatever the server no longer has', () => {
  assert.match(admin, /const live = new Set\(json\.records\.map/,
    'the sync must prune, or one admin deleting leaves it on every other screen');
  assert.match(admin, /!live\.has\(k\)\) localStorage\.removeItem\(k\)/);
});

test('every call that addresses one record sends the server\'s own key', () => {
  assert.match(admin, /function avServerKey\(/);
  // The bug this prevents was observed as a 404 on delete.
  const bare = admin.match(/URLSearchParams\(\{ ?key ?: ?(?!avServerKey)[a-zA-Z_.]+/g) || [];
  assert.equal(bare.length, 0,
    'these calls send the local key rather than avServerKey(): ' + bare.join(', '));
  const bareJson = admin.match(/JSON\.stringify\(\{ ?key: ?(?!avServerKey)[a-zA-Z_.]+/g) || [];
  assert.equal(bareJson.length, 0,
    'these JSON calls send the local key: ' + bareJson.join(', '));
});

test('the bin is in all three lists, like every other personal-data store', () => {
  assert.match(backup, /'records_deleted\.php'/,
    'missing from av_backup_allowlist(): a restore from backup would lose it');
  assert.match(htaccess, /records_deleted/,
    'missing from the deny list: it would be fetchable over the web');
  assert.match(ignore, /records_deleted/,
    'missing from .gitignore: deleted applicants would be pushed to a public repo');
});
