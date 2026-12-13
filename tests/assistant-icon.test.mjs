import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, existsSync} from 'node:fs';

/* The G.I.T launcher's 3D icon, 13 December 2026.
 *
 * Gray asked for a 3D animated icon on the Ask G.I.T button. The obvious
 * way to read "3D" here is the one the site already owns: av3d.js, the
 * tree-shaken Three.js scene on the IT page. It is the wrong tool for this
 * job and the numbers are not close.
 *
 *   av3d.js                       535 KB raw / 134 KB gzipped
 *   a whole page of this site     ~373 KB raw / ~92 KB gzipped
 *
 * scripts/build-3d.mjs says it plainly: "That is still a real cost on a
 * Zambian mobile connection, which is why app.js loads it only when the
 * canvas scrolls into view and never when the visitor has asked to save
 * data or to reduce motion." The IT page can make that bargain because the
 * canvas is the point of the section and nobody sees it unless they scroll
 * to it. The launcher is on every public page, above the fold, always. It
 * would be a megabyte and a half of WebGL per five pages, for an icon that
 * is 32 pixels across, to animate something a CSS transform animates for
 * nothing.
 *
 * So the icon is CSS 3D: two faces, real perspective, zero bytes of
 * JavaScript. These tests exist to stop a future "let's make it properly
 * 3D" turning a 32px button into the heaviest thing on the page, and to
 * keep it still for anyone who asked for less motion.
 */

const assistant = readFileSync('assets/avesta/assistant.js', 'utf8');
const css = readFileSync('assets/avesta/styles.css', 'utf8');

/** The stylesheet with comments stripped, so a comment that mentions a
 *  property is not mistaken for the property. */
const cssCode = css.replace(/\/\*[\s\S]*?\*\//g, '');

test('the launcher icon is built from two faces in real 3D space', () => {
  assert.match(assistant, /git-3d/,
    'the launcher no longer builds the 3D icon');
  assert.match(assistant, /git-3d-face[^"]*front/,
    'the icon has no front face');
  assert.match(assistant, /git-3d-face[^"]*back/,
    'the icon has no back face — a one-sided icon rotating in 3D shows a '
    + 'blank half-turn');
  assert.match(cssCode, /\.git-3d\s*\{[^}]*perspective:/,
    'the icon has no perspective, so its rotation is a flat squash rather '
    + 'than a turn in depth');
  assert.match(cssCode, /transform-style:\s*preserve-3d/,
    'without preserve-3d the two faces collapse into the same plane');
  assert.match(cssCode, /backface-visibility:\s*hidden/,
    'without backface-visibility the front face shows through, mirrored, '
    + 'while the back is turned towards the viewer');
});

test('the card has thickness, so it never blinks out mid-turn', () => {
  /* A face with no thickness is invisible seen exactly side-on, and no
     amount of tilting avoids it: turning the front to the back moves the
     face's normal from pointing at the viewer to pointing away, and every
     continuous path between those two passes through side-on. The first
     build of this icon disappeared completely once per turn, which at 32px
     reads as a rendering fault rather than as a flip. The edge is the card's
     thickness: side-on for most of the rotation, face-on at exactly the
     moment both faces vanish. Delete it and the blink comes back. */
  assert.match(assistant, /git-3d-edge/,
    'the launcher has lost the card edge, so the icon vanishes halfway '
    + 'through every turn');
  const edge = cssCode.match(/\.git-3d-edge\s*\{([^}]*)\}/);
  assert.ok(edge, '.git-3d-edge has no styles');
  assert.match(edge[1], /transform:\s*rotateY\(90deg\)/,
    'the edge must be turned 90deg to the faces — that is the whole point of '
    + 'it, to be face-on when they are side-on');
  assert.match(cssCode, /\.git-3d-face\.front\s*\{[^}]*translateZ/,
    'the faces are not pushed apart, so the card has no depth for the edge '
    + 'to be the edge of');
});

test('the icon costs nothing to download', () => {
  /* The whole reason this is CSS. av3d.js is 134 KB gzipped — more than a
     page of this site — and the launcher is on every page, above the fold,
     before anybody has asked for anything. */
  assert.doesNotMatch(assistant, /av3d|three(\.min)?\.js|import\s+.*['"]three/,
    'assistant.js is pulling in the 3D library for the launcher icon. That '
    + 'is 134 KB gzipped on every page, above the fold, for a 32px button. '
    + 'The icon is CSS 3D on purpose — see the note at the top of this file.');
  assert.doesNotMatch(assistant, /WebGLRenderer|getContext\(['"]webgl/,
    'the launcher is starting a WebGL context');
  if (existsSync('assets/avesta/av3d.js')) {
    const kb = Math.round(readFileSync('assets/avesta/av3d.js').length / 1024);
    assert.ok(kb > 100,
      'av3d.js has shrunk a lot — if it is now small enough to ship on every '
      + `page (${kb} KB raw), this test's reasoning is worth revisiting.`);
  }
});

test('the icon holds still for anyone who asked for less motion', () => {
  /* The site's convention, from artwork.css: opt in with no-preference
     rather than opting out with reduce, so the default for a browser that
     does not report a preference is stillness. */
  const spin = cssCode.indexOf('git-3d-spin');
  assert.ok(spin !== -1, 'the spin animation has been renamed or removed');
  const guard = cssCode.lastIndexOf('prefers-reduced-motion: no-preference', spin);
  assert.ok(guard !== -1,
    'the spin is not inside @media (prefers-reduced-motion: no-preference). '
    + 'A permanently rotating icon in the corner of a page about borrowing '
    + 'money is exactly what that preference exists to switch off.');
  /* And the keyframes must not be applied anywhere outside that guard. */
  const applications = [...cssCode.matchAll(/animation:[^;]*git-3d-spin/g)];
  assert.ok(applications.length >= 1, 'nothing uses the spin animation');
  for (const m of applications) {
    const before = cssCode.slice(0, m.index);
    const opened = before.lastIndexOf('prefers-reduced-motion: no-preference');
    assert.ok(opened !== -1,
      'the spin is applied outside the reduced-motion guard');
  }
});

test('the open panel does not spin its own logo', () => {
  /* Once the panel is open the person is reading and typing. A logo
     turning over in the header beside their answer is noise. */
  assert.match(assistant, /chat-brand/, 'the panel header has changed shape');
  const header = assistant.slice(assistant.indexOf('chat-brand'),
    assistant.indexOf('chat-brand') + 400);
  assert.doesNotMatch(header, /git-3d/,
    'the panel header uses the animated icon. Keep the flat one there.');
});

test('the icon stays decorative and the button keeps its words', () => {
  /* "Ask G.I.T" is what a screen reader should hear, once. The icon is
     scenery and must not add a second announcement. */
  const start = assistant.indexOf("launcher.innerHTML");
  const markup = assistant.slice(start, assistant.indexOf('\n', start));
  assert.match(markup, /aria-hidden="true"/,
    'the 3D icon is not hidden from screen readers, so the button announces '
    + 'its decoration as well as its name');
  assert.match(markup, /Ask G\.I\.T/,
    'the launcher has lost its visible text label');
});
