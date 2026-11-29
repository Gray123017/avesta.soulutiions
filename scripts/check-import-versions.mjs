/* Every ?v= written by hand inside a module import must match the file it
 * points at.
 *
 * av_asset() exists because Hostinger's CDN caches an asset for a week
 * (max-age=604800): the version string is derived from the file's contents,
 * so changing a file changes its URL and nobody is served the old one. A
 * static .js file cannot call PHP, so an import inside one carries its
 * version as a literal:
 *
 *     import {money} from './domain.js?v=5b10a8c017';
 *
 * which is the one place in the codebase where that protection is kept up by
 * hand. Edit domain.js, forget the hex, and every visitor keeps the previous
 * version for up to a week while the site reports nothing wrong — the exact
 * failure av_asset was built to make impossible.
 *
 * index.php also carries a <link rel="modulepreload"> for domain.js. Its href
 * comes from av_asset, so if the literal drifts the preload fetches one URL
 * and the import fetches another: the file is downloaded twice and the
 * preload becomes a pure cost.
 */
import {readFileSync, readdirSync} from 'node:fs';
import {execFileSync} from 'node:child_process';

const DIR = 'assets/avesta/';

/** av_asset's own version for a file, so there is one definition of it. */
function version(file) {
  return execFileSync('php', ['-r',
    `require 'asset-version.php'; echo av_asset_version('/assets/avesta/${file}');`],
    {encoding: 'utf8'}).trim();
}

const wrong = [];
for (const name of readdirSync(DIR)) {
  if (!name.endsWith('.js')) continue;
  const src = readFileSync(DIR + name, 'utf8');
  for (const m of src.matchAll(/from\s+'\.\/([a-z0-9-]+\.js)\?v=([^']+)'/g)) {
    const [, target, written] = m;
    const real = version(target);
    if (written !== real) {
      wrong.push(`${name} imports ${target}?v=${written}, but its contents hash to ${real}`);
    }
  }
}

if (wrong.length) {
  throw new Error(
    'A hand-written import version no longer matches its file.\n  '
    + wrong.join('\n  ')
    + '\n  Visitors keep the cached old copy for up to a week, and index.php\'s\n'
    + '  modulepreload fetches a different URL than the import, so the file is\n'
    + '  downloaded twice. Update the literal to the hash shown.');
}

console.log('Module import versions match their files.');
