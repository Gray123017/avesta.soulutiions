/* Fail the build when the prerendered pages no longer match what app.js
 * would produce.
 *
 * These files are committed, because Hostinger deploys by pulling the
 * repository and runs no build. That makes them the second kind of file that
 * can go stale in silence: edit a sentence in app.js, every test passes, and
 * the site serves the old sentence to anyone whose JavaScript has not
 * arrived — including search engines and link previews, which never run it.
 * The visitor with JavaScript sees the new wording a second later, so the
 * two disagree and nothing reports it.
 *
 * Re-rendering here would need a browser in CI. Comparing hashes does not,
 * and catches the same mistake: if app.js, domain.js or the data they read
 * has changed since the pages were built, they are out of date.
 */
import { readFileSync, existsSync } from 'node:fs';
import { ROUTES, SOURCES, sourceHashes } from './build-prerender.mjs';

const MANIFEST = 'prerendered/manifest.json';

if (!existsSync(MANIFEST)) {
  throw new Error('No prerendered pages. Run: node scripts/build-prerender.mjs');
}

const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8'));
const now = sourceHashes();
const changed = SOURCES.filter(f => manifest.builtFrom?.[f] !== now[f]);

const missing = Object.keys(ROUTES).filter(r =>
  !existsSync(`prerendered/${r}.html`) || !existsSync(`prerendered/${r}.critical.css`));
const empty = Object.keys(ROUTES).filter(r =>
  existsSync(`prerendered/${r}.html`)
  && readFileSync(`prerendered/${r}.html`, 'utf8').replace(/<[^>]*>/g, '').trim().length < 200);

if (changed.length || missing.length || empty.length) {
  const lines = [];
  if (changed.length) lines.push('  changed since the pages were built: ' + changed.join(', '));
  if (missing.length) lines.push('  never built: ' + missing.join(', '));
  if (empty.length) lines.push('  rendered almost nothing: ' + empty.join(', '));
  throw new Error(
    'The prerendered pages are out of date.\n' + lines.join('\n')
    + '\n  Fix: node scripts/build-prerender.mjs, then commit the result.\n'
    + '  Until then the site serves the previous wording to every visitor\n'
    + '  whose JavaScript has not arrived, and to everything that never runs it.');
}

console.log(`Prerendered pages current (${Object.keys(ROUTES).length} routes).`);
