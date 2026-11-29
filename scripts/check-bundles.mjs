/* Fail the build when a committed bundle no longer matches its parts.
 *
 * The bundles are committed, because Hostinger deploys by pulling the
 * repository and runs no build. That makes them the one kind of file that can
 * go stale without anything noticing: somebody edits styles.css, every test
 * passes, and the live site keeps serving the old rules baked into b-home.css
 * — the same failure mode as a hand-written ?v= string, which is why
 * asset-version.php derives the version from file contents.
 *
 * So this recomputes every bundle and compares. A mismatch names the file and
 * the command that fixes it.
 */
import {readFileSync, existsSync} from 'node:fs';
import {expected} from './build-bundles.mjs';

const stale = [];
const missing = [];

for (const [path, content] of Object.entries(expected())) {
  if (!existsSync(path)) { missing.push(path); continue; }
  if (readFileSync(path, 'utf8') !== content) stale.push(path);
}

if (missing.length || stale.length) {
  const lines = [];
  if (missing.length) lines.push('  never built: ' + missing.join(', '));
  if (stale.length) lines.push('  out of date: ' + stale.join(', '));
  throw new Error(
    'Asset bundles do not match the files they are built from.\n'
    + lines.join('\n')
    + '\n  Fix: node scripts/build-bundles.mjs, then commit the result.\n'
    + '  A stale bundle ships the old CSS or JS to every visitor while every\n'
    + '  other check stays green.');
}

console.log(`Asset bundles current (${Object.keys(expected()).length} files).`);
