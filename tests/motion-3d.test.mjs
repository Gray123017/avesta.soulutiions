// The motion layer, and the cost of the 3D scene.
//
// The 3D library is the heaviest thing on this site by a wide margin. Measured:
// the whole of three is 2084KB raw and 411KB gzipped; tree-shaken to what the
// scene actually uses it is 535KB and 134KB gzipped. That is still several
// seconds on a Zambian mobile bundle, and it is paid by someone who may be
// buying data by the megabyte.
//
// So the scene is allowed to exist on exactly these terms, and each one is
// pinned below because every one of them is easy to undo by accident:
//
//   1. av3d.js is never part of a bundle. Putting it in one would move 134KB
//      onto the critical path of every page that bundle serves.
//   2. It is fetched only when its canvas is near the viewport.
//   3. It is not fetched at all for a visitor who asked to reduce motion or
//      who is saving data.
//   4. A drawn fallback lives in the markup, so the space is never blank while
//      the scene loads, when it is skipped, or when the fetch fails.
//
// Also pinned: the counting numbers use data-av-countup, not data-av-count.
// showcase.js already owns the latter for the quote total and reads it as the
// target value rather than the element's text; sharing it ran two animations
// on the same number.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const read = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const motion  = read('assets/avesta/motion.js');
const app     = read('assets/avesta/app.js');
const bundles = read('asset-bundles.php');
const css     = read('assets/avesta/motion.css');

test('the 3D library is never bundled', () => {
  assert.ok(!/['"]av3d\.js['"]/.test(bundles),
    'av3d.js appears in asset-bundles.php. It is 134KB gzipped and must stay a '
    + 'lazy import, not part of any bundle.');
  const dir = new URL('../assets/avesta/', import.meta.url);
  for (const f of readdirSync(dir)) {
    if (!/^b-.*\.js$/.test(f)) continue;
    const built = readFileSync(new URL(f, dir), 'utf8');
    assert.ok(!built.includes('THREE.WebGLRenderer') && !built.includes('WebGLRenderer('),
      `${f} contains the 3D renderer; the library was inlined into a bundle`);
  }
});

test('the 3D scene stays inside its size budget', () => {
  const p = new URL('../assets/avesta/av3d.js', import.meta.url);
  assert.ok(existsSync(p), 'av3d.js is missing; run node scripts/build-3d.mjs');
  const gz = gzipSync(readFileSync(p)).length;
  assert.ok(gz <= 160 * 1024,
    `av3d.js is ${(gz / 1024).toFixed(0)}KB gzipped, over the 160KB budget. The `
    + 'untree-shaken library was 411KB; do not let it drift back toward that.');
});

test('the scene is only fetched when its canvas comes into view', () => {
  assert.match(motion, /onceVisible\([\s\S]{0,400}?import\(/,
    'the dynamic import must sit inside the visibility callback, not run on load');
  assert.match(motion, /IntersectionObserver/,
    'visibility is observed, not guessed from scroll position');
});

test('reduce-motion and save-data skip the download entirely', () => {
  // Not merely "do not animate": the bytes must not be requested at all.
  const start = motion.slice(motion.indexOf('var hosts = root.querySelectorAll'));
  assert.match(start, /if \(reduce \|\| saveData\(\) \|\| !canWebGL\(\)\)/,
    'the guard must run before mount3d, so no fetch happens');
  const guardIdx = start.indexOf('if (reduce || saveData()');
  const mountIdx = start.indexOf('mount3d(');
  assert.ok(guardIdx !== -1 && mountIdx > guardIdx,
    'mount3d is reached before the guard; the library would download anyway');
  assert.match(motion, /prefers-reduced-motion: reduce/);
  assert.match(motion, /saveData/);
  assert.match(motion, /2g\$/, 'a 2g connection should count as saving data');
});

test('the space is never blank: a drawn fallback ships in the markup', () => {
  assert.match(app, /class="av3d-fallback"[\s\S]{0,200}<svg/,
    'the 3D host must contain an inline SVG fallback');
  assert.match(css, /\.av3d\[data-av-3d-state="live"\] \.av3d-fallback \{[^}]*opacity: 0/,
    'the fallback should only fade out once the scene reports it is live');
});

test('the fallback draws its links with strokes, not gradients', () => {
  // A gradient defaults to objectBoundingBox, which has zero area on an
  // axis-aligned line and paints nothing. That silently blanked these same
  // network links once already.
  const block = app.slice(app.indexOf('av3d-fallback'), app.indexOf('</svg></div>'));
  assert.ok(!/url\(#/.test(block),
    'the fallback references a gradient; on an axis-aligned line it paints nothing');
  assert.match(block, /stroke="#d98e3b"/, 'the links should be a plain stroke');
});

test('the counter does not fight showcase.js over one attribute', () => {
  assert.match(motion, /\[data-av-countup\]/);
  assert.ok(!/\[data-av-count\]/.test(motion),
    'motion.js must not claim data-av-count; showcase.js owns it for the quote '
    + 'total and reads it as a target value, not as text');
});

test('tilt never sticks to a touch screen', () => {
  assert.match(motion, /\(hover: hover\) and \(pointer: fine\)/,
    'pointer depth should only attach where there is a real pointer, or a tap '
    + 'leaves the card transformed with nothing to clear it');
  assert.match(motion, /translateY\(-3px\)/,
    'the lift sitewide-motion.css applies on hover must be carried in this '
    + 'transform too, or an inline transform silently cancels it');
});

test('motion is re-scanned after the pages render', () => {
  // The site renders into main after load, so the DOMContentLoaded pass of
  // motion.js sees none of this markup.
  assert.match(app, /window\.avMotion\.start\(document\)/,
    'render() must re-scan, or nothing on a rendered page animates');
  assert.match(motion, /data-av-countup-done|data-av-3d-state/,
    'repeat scans must be idempotent');
});
