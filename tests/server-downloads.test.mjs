import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, mkdirSync, writeFileSync, utimesSync, symlinkSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync, execFileSync} from 'node:child_process';

/* Installers that live on the server, not in Git.
 *
 * The desktop builds are 90 to 120 MB each. GitHub refuses any file over
 * 100 MiB, and a deploy that pulls a few hundred megabytes of installers on
 * every push is slow for no reason. So these are uploaded straight to
 * public_html/downloads/<product id>/ through hPanel, where a Git deploy
 * leaves them alone, and the page lists whatever is actually in that folder.
 *
 * Listing the folder, rather than naming files in the source, is what keeps
 * the 28 November rule intact: the page cannot offer a file that is not on
 * the disk, because the only names it knows are the ones it just read off
 * the disk. An empty folder is an "On request" card, never a dead button.
 */

const php = process.env.AVESTA_TEST_PHP || 'php';
const hasPhp = spawnSync(php, ['-v']).status === 0;

/* Run a PHP expression against downloads.php with a temporary site root. */
const call = (root, expr) => JSON.parse(execFileSync(php, ['-r',
  'ob_start(); include "downloads.php"; ob_end_clean();'
  + '$root = ' + JSON.stringify(root) + ';'
  + 'echo json_encode(' + expr + ');'], {encoding: 'utf8'}));

const phpStr = v => "'" + String(v).replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'";
const product = (id, status = 'available') =>
  `['id'=>${phpStr(id)},'name'=>'Demo','status'=>${phpStr(status)},'server_files'=>true]`;

function site(files) {
  const root = mkdtempSync(join(tmpdir(), 'av-dl-'));
  for (const [name, bytes = 4096, ageDays = 0] of files) {
    const dir = join(root, 'downloads', 'demo');
    mkdirSync(dir, {recursive: true});
    const path = join(dir, name);
    writeFileSync(path, Buffer.alloc(bytes, 1));
    const t = Date.now() / 1000 - ageDays * 86400;
    utimesSync(path, t, t);
  }
  return root;
}

test('lists only real installers, one button per platform, in a fixed order', {skip: !hasPhp}, () => {
  const root = site([
    ['app_1.0.0_amd64.deb'], ['App-Setup-1.0.0-x64.exe'], ['app-1.0.0.x86_64.rpm'],
    ['App-1.0.0-x86_64.AppImage'], ['App-source-1.0.0.zip'], ['notes.pdf'],
    ['.hidden.exe'], ['evil.php'], ['README.txt', 100], ['SHA256SUMS.txt', 100]
  ]);
  try {
    const r = call(root, `av_server_builds(${product('demo')}, $root)`);
    assert.deepEqual(r.builds.map(b => b.platform), ['win', 'deb', 'rpm', 'appimage']);
    assert.deepEqual(r.notes.map(n => n.file).sort(), ['README.txt', 'SHA256SUMS.txt']);
    for (const b of r.builds) assert.match(b.href, /^\/downloads\/demo\/[^/]+$/);
  } finally { rmSync(root, {recursive: true, force: true}); }
});

test('when a folder holds several versions, the newest one is offered', {skip: !hasPhp}, () => {
  const root = site([['App-Setup-1.0.0-x64.exe', 4096, 30], ['App-Setup-1.0.1-x64.exe', 4096, 0]]);
  try {
    const r = call(root, `av_server_builds(${product('demo')}, $root)`);
    assert.equal(r.builds.length, 1);
    assert.equal(r.builds[0].file, 'App-Setup-1.0.1-x64.exe');
    assert.equal(call(root, `av_product_badge(${product('demo')}, $root)`), 'v1.0.1');
  } finally { rmSync(root, {recursive: true, force: true}); }
});

test('file names are URL-encoded in the link', {skip: !hasPhp}, () => {
  const root = site([['MoneyTrack Setup 1.0.0.exe']]);
  try {
    const r = call(root, `av_server_builds(${product('demo')}, $root)`);
    assert.equal(r.builds[0].href, '/downloads/demo/MoneyTrack%20Setup%201.0.0.exe');
  } finally { rmSync(root, {recursive: true, force: true}); }
});

test('an empty or missing folder offers nothing to download and says On request', {skip: !hasPhp}, () => {
  const root = mkdtempSync(join(tmpdir(), 'av-dl-'));
  try {
    const actions = call(root, `av_product_actions(${product('demo')}, $root)`);
    assert.ok(!actions.some(a => a.download), 'no file, no download button');
    assert.match(actions[0].href, /^mailto:/);
    assert.equal(call(root, `av_effective_status(${product('demo')}, $root)`), 'on_request');
  } finally { rmSync(root, {recursive: true, force: true}); }
});

test('with files present the card offers them, Windows first, with the size', {skip: !hasPhp}, () => {
  const root = site([['app_1.0.0_amd64.deb', 3 * 1024 * 1024], ['App-Setup-1.0.0-x64.exe', 5 * 1024 * 1024]]);
  try {
    const actions = call(root, `av_product_actions(${product('demo')}, $root)`);
    assert.equal(actions[0].kind, 'primary');
    assert.ok(actions[0].download);
    assert.match(actions[0].label, /Windows/);
    assert.match(actions[0].label, /5 MB/);
    assert.match(actions[1].label, /\.deb/);
    assert.equal(call(root, `av_effective_status(${product('demo')}, $root)`), 'available');
  } finally { rmSync(root, {recursive: true, force: true}); }
});

test('a product not marked available never offers its server files', {skip: !hasPhp}, () => {
  /* Uploading a build is not the same as deciding to publish it. BizPOS and
   * Sentinel carry client and company data; they stay on request until
   * somebody changes the status on purpose. */
  const root = site([['App-Setup-1.0.0-x64.exe']]);
  try {
    const p = product('demo', 'on_request');
    const actions = call(root, `av_product_actions(${p}, $root)`);
    assert.ok(!actions.some(a => a.download));
  } finally { rmSync(root, {recursive: true, force: true}); }
});

test('a product id cannot walk out of the downloads folder', {skip: !hasPhp}, () => {
  const root = site([['App-Setup-1.0.0-x64.exe']]);
  try {
    for (const id of ['../demo', 'demo/..', '', 'DEMO', 'de mo']) {
      const r = call(root, `av_server_builds(${product(id)}, $root)`);
      assert.deepEqual(r.builds, [], `id ${JSON.stringify(id)} should list nothing`);
    }
  } finally { rmSync(root, {recursive: true, force: true}); }
});

test('a symlink in the folder is not offered', {skip: !hasPhp}, () => {
  const root = site([['App-Setup-1.0.0-x64.exe']]);
  try {
    symlinkSync('/etc/hostname', join(root, 'downloads', 'demo', 'Other-Setup-9.9.9-x64.msi'));
    const r = call(root, `av_server_builds(${product('demo')}, $root)`);
    assert.deepEqual(r.builds.map(b => b.file), ['App-Setup-1.0.0-x64.exe']);
  } finally { rmSync(root, {recursive: true, force: true}); }
});

test('installers for server-hosted products are never committed to Git', {skip: !hasPhp}, () => {
  /* The repository is public and GitHub refuses files over 100 MiB. A build
   * that slips into a commit is either rejected or published twice. */
  const products = JSON.parse(execFileSync(php, ['-r',
    'ob_start(); include "downloads.php"; ob_end_clean(); echo json_encode($products);'], {encoding: 'utf8'}));
  const tracked = execFileSync('git', ['ls-files', 'downloads'], {encoding: 'utf8'}).split('\n').filter(Boolean);
  for (const p of products.filter(p => p.server_files)) {
    const inGit = tracked.filter(f => f.startsWith(`downloads/${p.id}/`));
    assert.deepEqual(inGit, [], `"${p.name}" is server-hosted but has files in Git`);
  }
  assert.ok(products.some(p => p.id === 'moneycoach' && p.server_files),
    'MoneyCoach should be listed as a server-hosted product');
});
