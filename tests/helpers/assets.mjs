/* What a page actually loads, once bundles are resolved.
 *
 * Since 29 November the pages no longer name each stylesheet and script. They
 * ask for a bundle, and asset-bundles.php says which files that bundle is
 * concatenated from, in order. A test that greps a page for "responsive.css"
 * now finds nothing and would have to be deleted or weakened.
 *
 * None of those contracts should be weakened — the device baseline still has
 * to come before a page's own styles, assets still have to be versioned by
 * their contents, and an asset no page references is still dead weight. They
 * just have to be asked about the resolved list rather than the raw markup.
 * This resolves it the same way the browser ends up seeing it: every bundle
 * replaced by its parts, in order, at the position the bundle tag sits.
 */
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';

let cache = null;

/** The bundle manifest, read from the PHP the pages themselves use. */
export function manifest() {
  if (!cache) {
    cache = JSON.parse(execFileSync('php', ['-r',
      "require 'asset-bundles.php'; echo json_encode(av_bundles());"], {encoding: 'utf8'}));
  }
  return cache;
}

/**
 * Every asset a page loads, in load order, as paths like
 * "/assets/avesta/responsive.css". Bundle tags expand to their parts;
 * direct av_asset() tags are kept as they are.
 */
export function assetsFor(source) {
  const out = [];
  // One pass over the markup in document order, so a bundle's parts land
  // where the bundle tag sits rather than all at the end.
  const tag = /av_bundle_(css|js)\('([a-z0-9-]+)'\)|av_asset\('(\/assets\/avesta\/[a-zA-Z0-9._-]+)'\)/g;
  for (let m = tag.exec(source); m; m = tag.exec(source)) {
    const [, kind, bundle, direct] = m;
    if (direct) { out.push(direct); continue; }
    const spec = manifest()[bundle];
    if (!spec) throw new Error(`page asks for bundle "${bundle}", which asset-bundles.php does not define`);
    for (const file of (spec[kind] || [])) out.push('/assets/avesta/' + file);
  }
  return out;
}

/** The same, read from a file. */
export function assetsForPage(path) {
  return assetsFor(readFileSync(path, 'utf8'));
}

/** True when the page loads this asset, directly or through a bundle. */
export function loads(source, file) {
  return assetsFor(source).some((p) => p.endsWith('/' + file));
}

/** Index of an asset in the page's load order, or -1. */
export function orderOf(source, file) {
  return assetsFor(source).findIndex((p) => p.endsWith('/' + file));
}

/** Every file any bundle is built from. */
export function bundledFiles() {
  const out = new Set();
  for (const spec of Object.values(manifest())) {
    for (const kind of ['css', 'js']) {
      for (const f of (spec[kind] || [])) out.add(f);
    }
  }
  return out;
}
