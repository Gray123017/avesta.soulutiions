/* Short drawn walkthroughs of what each service actually involves.
 *
 * Gray asked for flyers on the home page showing what each piece of work
 * does — and chose cards that play when tapped rather than anything that
 * opens by itself, because the landing page is 435ms to readable content
 * and most visitors are paying for their data by the megabyte.
 *
 * So the rule this file exists to hold: arriving at the home page must cost
 * nothing extra. The cards are text. The drawings, the captions and the
 * player are fetched the first time somebody taps one, and not before.
 *
 * The home page already had exactly one of these, for lending — drawn
 * rather than filmed, with a play button, captions, a progress strip and a
 * "read the steps instead" transcript. This extends that one mechanism
 * rather than introducing a second: one player, used by the page and by the
 * dialog.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';

const demos = JSON.parse(readFileSync('assets/avesta/demos.json', 'utf8'));
const bundles = readFileSync('asset-bundles.php', 'utf8');
const css = readFileSync('assets/avesta/showcase.css', 'utf8');

test('THE ONE THAT MATTERS: arriving at the home page costs nothing extra', () => {
  /* The whole point of tap-to-play. If the drawings rode along in the home
   * bundle, every visitor would pay for fourteen walkthroughs to read a
   * landing page, and the speed work that took it from 2041ms to 435ms
   * would be spent on something nobody asked to see. */
  /* Read the manifest, not the prose around it — the comments in that file
     name these very files to explain why they are absent. */
  const code = bundles.replace(/\/\*[\s\S]*?\*\//g, '');
  const home = code.slice(code.indexOf("'home' =>"), code.indexOf("'portal-head'"));

  assert.ok(!home.includes('demos.json'),
    'demos.json must not be in the home bundle — it is fetched on the first tap');
  assert.ok(!home.includes('demo-scenes.js'),
    'the scene drawings must not load with the landing page');

  // The listener and the shared player are small and do have to be there.
  assert.ok(home.includes('demos.js'), 'the click listener ships with the page');
  assert.ok(home.includes('explainer.js'), 'and the shared player');
});

test('every demo has captions, and they are readable without playing anything', () => {
  assert.ok(demos.demos.length >= 5, `expected a set of demos, found ${demos.demos.length}`);

  for (const d of demos.demos) {
    assert.ok(d.id && /^[a-z][a-z0-9-]+$/.test(d.id), `${d.id}: id should be a slug`);
    assert.ok(d.title && d.title.length < 70, `${d.id}: needs a short title`);
    assert.ok(Array.isArray(d.scenes) && d.scenes.length >= 3 && d.scenes.length <= 6,
      `${d.id}: wants three to six scenes, found ${d.scenes && d.scenes.length}`);

    for (const s of d.scenes) {
      assert.ok(s.caption && s.caption.length > 15,
        `${d.id}: every scene needs a caption — it is the transcript, and it is `
        + 'what somebody gets if they cannot or will not watch an animation');
      assert.ok(s.scene && s.scene.type,
        `${d.id}: every scene needs something to draw`);
    }
  }
});

test('the drawings never claim more than the service page does', () => {
  /* These are illustrations of our own work, so the captions are the place
   * a claim could creep in. Nothing here may promise an outcome, and
   * nothing may describe us as licensed while that licence number does not
   * exist. */
  /* "licensed software" is the customer's own licence for what we are
     installing, and is fine. What must never appear is this business
     describing itself as licensed or registered, because the Money Lenders
     Licence number does not exist yet. So the word is only a problem when
     it is about us. */
  const forbidden = /\bguarantee|\bapproved\b|\bcertified\b|\binstant\b|\bno credit check\b/i;
  const aboutUs = /\b(we are|we're|avesta is|fully|duly)\s+(licen[sc]ed|registered|certified)\b|\blicen[sc]ed\s+(lender|money ?lender|and registered)\b/i;
  for (const d of demos.demos) {
    for (const s of d.scenes) {
      assert.doesNotMatch(s.caption, forbidden,
        `${d.id}: "${s.caption}" makes a claim this business cannot make yet`);
      assert.doesNotMatch(s.caption, aboutUs,
        `${d.id}: "${s.caption}" calls Avesta licensed or registered, and the `
        + 'Money Lenders Licence number does not exist yet');
    }
    assert.doesNotMatch(d.title, forbidden, `${d.id}: the title makes a claim`);
    assert.doesNotMatch(d.title, aboutUs, `${d.id}: the title claims a licence`);
  }
});

test('a demo longer than the lending one still shows its last scene', () => {
  /* The existing CSS reveals scenes by number and stopped at four, because
   * the lending walkthrough has four. A five-scene demo would play, count
   * up, and quietly draw nothing on the fifth — the sort of fault that
   * looks like a blank panel and no error at all. */
  const longest = Math.max(...demos.demos.map(d => d.scenes.length));
  for (let n = 1; n <= longest; n++) {
    assert.match(css, new RegExp(`data-av-scene="${n}"\\]\\s*\\.av-scene-${n}`),
      `scene ${n} has no rule to reveal it, but a demo has ${longest} scenes`);
  }
});

test('one player, shared, not a second copy', () => {
  assert.ok(existsSync('assets/avesta/explainer.js'),
    'the play/step/transcript logic should live in one place');

  const showcase = readFileSync('assets/avesta/showcase.js', 'utf8');
  assert.match(showcase, /avExplainer/,
    'showcase.js should use the shared player for the lending walkthrough '
    + 'rather than keeping its own copy of it');

  const player = readFileSync('assets/avesta/explainer.js', 'utf8');
  assert.match(player, /prefers-reduced-motion/,
    'the player must still respect somebody who has asked for less movement');
  assert.match(player, /\[data-av-transcript\]/,
    'and still offer the steps as text');
});

test('the cards on the home page are inert text until tapped', () => {
  const app = readFileSync('assets/avesta/app.js', 'utf8');
  const grid = app.slice(app.indexOf('function demoCards'), app.indexOf('function demoCards') + 2600);
  assert.ok(grid.length > 100, 'the home page should offer the cards');
  /* A 16px play triangle is part of the card. What must not be here is a
     demo's artwork: the stage is 640x360 and its shapes reference avd-g. */
  assert.doesNotMatch(grid, /<video|<img/, 'no media in a card');
  assert.doesNotMatch(grid, /0 0 640 360|avd-g/,
    'a card is a title and a line of text; the drawing arrives when asked for');
  assert.match(grid, /data-av-demo="/,
    'each card should name the demo it opens');
});

test('the fonts resolve from the inlined critical CSS too', () => {
  /* Found while checking that tapping a card loads nothing extra: the
     landing page was already asking for /fonts/manrope.woff2 and getting a
     404, on production as well.
   *
   * styles.css declares the font with a relative url(fonts/…), which is
   * right for a stylesheet served out of assets/avesta/ — and wrong the
   * moment the same bytes are inlined into a page at the root, which is
   * exactly what the critical-CSS work does. The browser resolved it
   * against / and missed, so every first visit to every public page spent a
   * request on nothing and fell back to a system font until the async
   * bundle arrived with a copy that did resolve. A wasted round trip on
   * mobile data, working against the point of inlining it.
   *
   * An absolute path is correct from both places. */
  for (const f of readdirSync('prerendered').filter(n => n.endsWith('.critical.css'))) {
    const text = readFileSync('prerendered/' + f, 'utf8');
    assert.doesNotMatch(text, /url\((['"]?)fonts\//,
      `${f} asks for a font relative to the page it is inlined into, which is `
      + 'the site root, not assets/avesta — so it 404s');
  }
});

test('THE ONE THAT MATTERS: every scene the data asks for actually draws', () => {
  /* The shield scene inset every coordinate by hand, and on its innermost
     layer two of those subtractions went negative and produced "-36 --4" —
     not a number. The browser rejected the path and drew nothing, silently:
     no exception, no missing file, just an empty panel behind a caption
     that described something. Only the console said so.
   *
   * So every scene in demos.json is built here and the output checked, by
   * the same builders the page uses. A scene that draws nothing, or emits a
   * coordinate that is not a number, fails before it reaches anybody. */
  const src = readFileSync('assets/avesta/demo-scenes.js', 'utf8');
  const sandbox = { window: {}, matchMedia: () => ({ matches: false }) };
  new Function('window', src)(sandbox.window);
  const S = sandbox.window.avDemoScenes;
  assert.ok(S && typeof S.draw === 'function', 'the scene builders should load');

  for (const d of demos.demos) {
    for (const [i, s] of d.scenes.entries()) {
      assert.ok(S.types.includes(s.scene.type),
        `${d.id} scene ${i + 1} asks for "${s.scene.type}", which no builder draws`);

      const out = S.draw(s.scene);
      assert.ok(out && out.length > 40,
        `${d.id} scene ${i + 1} (${s.scene.type}) drew nothing`);

      for (const m of out.matchAll(/\sd="([^"]*)"/g)) {
        assert.doesNotMatch(m[1], /--|NaN|undefined|Infinity/,
          `${d.id} scene ${i + 1} (${s.scene.type}) emitted a path the browser `
          + `cannot read: ${m[1].replace(/\s+/g, ' ').slice(0, 70)}`);
      }
      // The space matters: without it this matches inside stroke-dasharray.
      for (const m of out.matchAll(/\s(?:x|y|cx|cy|r|width|height)="([^"]*)"/g)) {
        assert.ok(/^-?[\d.]+$/.test(m[1]),
          `${d.id} scene ${i + 1} (${s.scene.type}) has a bad coordinate: "${m[1]}"`);
        assert.ok(Number.isFinite(Number(m[1])) ,
          `${d.id} scene ${i + 1}: "${m[1]}" is not a number`);
      }
      assert.doesNotMatch(out, /width="-|height="-/,
        `${d.id} scene ${i + 1} (${s.scene.type}) has a negative size, which draws nothing`);
    }
  }
});

test('a gradient stroke on a flat line still paints', () => {
  /* The gradient was objectBoundingBox, the SVG default. A perfectly
     horizontal or vertical line has a bounding box with no area, so there is
     nothing for such a gradient to map onto and the stroke paints nothing at
     all — no error, no warning, just a missing mark.
   *
   * It silently blanked the CCTV survey path, the links between network
   * nodes and the fault marks on a device, and every test still passed,
   * because the markup was all perfectly correct. Only looking at it showed
   * anything was wrong. userSpaceOnUse takes absolute coordinates and works
   * whatever shape it is painting. */
  const src = readFileSync('assets/avesta/demo-scenes.js', 'utf8');
  const sandbox = { window: {} };
  new Function('window', src)(sandbox.window);
  const S = sandbox.window.avDemoScenes;

  assert.match(S.defs(), /gradientUnits="userSpaceOnUse"/,
    'a bounding-box gradient disappears on any axis-aligned line');
  assert.match(S.defs(), /x1="\d+"[^>]*y1="\d+"[^>]*x2="\d+"[^>]*y2="\d+"/,
    'userSpaceOnUse needs coordinates in the viewBox, not 0-to-1 fractions');

  /* And the scenes that depend on it: a stroke painted with the gradient on
     a line that is flat in one direction. */
  for (const spec of [{ type: 'site', cameras: 0, survey: true },
                      { type: 'network', nodes: 4, weak: 0 },
                      { type: 'device', state: 'fault' },
                      { type: 'printer', connected: true, queue: 1 }]) {
    const out = S.draw(spec);
    const flat = [...out.matchAll(/<path d="(M[\d.]+ [\d.]+ ?[HV][\d.]+)"[^>]*stroke="([^"]+)"/g)];
    for (const [, d, stroke] of flat) {
      if (!stroke.includes('url(')) continue;
      assert.ok(S.defs().includes('userSpaceOnUse'),
        `${spec.type} paints "${d}" with a gradient stroke, which needs userSpaceOnUse`);
    }
  }
});
