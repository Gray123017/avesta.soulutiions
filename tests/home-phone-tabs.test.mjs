// The front page's phone tab strip.
//
// The front page measured 9.9 screens on a 360px phone, and the height was content,
// not controls. The five middle sections now become one horizontal strip of tabs
// showing a section at a time: 9.9 screens -> 5.0.
//
// Two properties carry the risk, and both are asserted here rather than trusted.
//
// First, the strip must never reach the committed HTML. The prerender runs at
// 1280px, where the phone media query does not match, so no strip is built and
// every section stays visible. If that ever inverts, the pages served to search
// engines and to anyone whose JavaScript did not arrive would show one section out
// of five, and nothing else in the build would complain. That is the test below
// on prerendered/home.html.
//
// Second, sections are hidden with the hidden attribute, never detached, so the
// content stays in the document; and tearing the strip down has to remove every
// attribute it added, or a visitor who rotates to landscape keeps stale ARIA.
//
// "What has changed" is deliberately absent from the prerendered HTML: it carries
// data-av-fresh and the prerender strips it so dated content cannot be baked in.
// So the committed page has four tagged sections and a phone has four or five.
// Anything that assumes exactly five here is wrong.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const app    = read('assets/avesta/app.js');
const styles = read('assets/avesta/styles.css');
const home   = read('prerendered/home.html');

// The strip's own source, so assertions below are not satisfied by a stray
// mention of a function name somewhere else in the file.
const fn = (name) => {
  const i = app.indexOf(`function ${name}(`);
  assert.notEqual(i, -1, `${name} not found in app.js`);
  let d = 0, j = app.indexOf('{', i);
  for (let k = j; k < app.length; k++) {
    if (app[k] === '{') d++;
    else if (app[k] === '}' && --d === 0) return app.slice(i, k + 1);
  }
  throw new Error(`could not read the body of ${name}`);
};

test('the middle sections are tagged for the strip', () => {
  const tags = app.match(/data-hometab="[^"]+"/g) || [];
  assert.ok(tags.length >= 4,
    `only ${tags.length} sections carry data-hometab; the strip needs the middle ones tagged`);
  // A tab label has to fit a strip; these are read on a 360px screen.
  for (const t of tags) {
    const label = t.slice(14, -1);
    assert.ok(label.length <= 14, `tab label "${label}" is too long for the strip`);
  }
});

test('the strip is built only on a phone, and only on the front page', () => {
  const body = fn('homeTabs');
  assert.match(body, /route!=='\/'/,
    'homeTabs must return early when the route is not the front page');
  assert.match(body, /compactMedia\.matches/,
    'homeTabs must return early unless the phone media query matches; this is what '
    + 'keeps the strip out of the prerendered HTML, which is captured at 1280px');
  const early = body.slice(0, body.indexOf('\n', body.indexOf('return')) + 1);
  assert.match(early, /if\s*\(\s*route!=='\/'\|\|!compactMedia\.matches\s*\)\s*return/,
    'both conditions must be in the one early return, before any DOM is built');
});

test('sections are hidden, never removed from the document', () => {
  const body = fn('homeTabs');
  assert.ok(!/\.remove\(\)/.test(body.replace(/homeTabStrip\.remove\(\)/g, '')),
    'homeTabs must not detach sections; hiding keeps them in the document');
  assert.match(body, /\.hidden=/, 'panels are shown and hidden with the hidden attribute');
});

test('tearing the strip down leaves no attributes behind', () => {
  const body = fn('clearHomeTabs');
  assert.match(body, /\.hidden=false/, 'every section must be unhidden again');
  for (const a of ['role', 'aria-labelledby', 'tabindex']) {
    assert.ok(body.includes(`'${a}'`),
      `clearHomeTabs does not remove ${a}; homeTabs sets it, so a visitor who `
      + 'returns to a wide window would keep stale ARIA');
  }
  assert.match(body, /removeAttribute/, 'the attributes must actually be removed');
});

test('the strip is a real tablist, operable by keyboard', () => {
  const body = fn('homeTabs');
  for (const bit of ['tablist', 'tab', 'tabpanel', 'aria-controls', 'aria-selected']) {
    assert.ok(body.includes(bit), `the strip is missing ${bit}`);
  }
  assert.match(body, /ArrowRight/, 'arrow keys must move along the strip');
  assert.match(body, /ArrowLeft/, 'arrow keys must move along the strip');
  assert.match(body, /tabIndex=/, 'a tablist carries one tab stop, not one per tab');
});

test('the strip offset is measured, not a number in the stylesheet', () => {
  // The header is 111px on a 360px screen, not the 72px its min-height suggests.
  // The first attempt hard-coded 71px and the header covered the strip by 40px.
  assert.match(fn('positionHomeTabs'), /getBoundingClientRect\(\)\.height/,
    'the offset must come from the measured header height');
  const m = styles.match(/\.hometabs\{[^}]*top:\s*(\d+)(px)?/);
  assert.ok(m, 'no .hometabs top rule found');
  assert.equal(m[1], '0',
    `the stylesheet hard-codes top:${m[1]}${m[2] || ''}; app.js sets the real value, `
    + 'and a stale number here is what put the strip under the header');
});

test('the committed front page keeps every section visible', () => {
  // This is the assertion that protects search engines and anyone without
  // JavaScript. If it fails, the served page shows one section out of five.
  assert.ok(!home.includes('hometabs'),
    'the prerendered front page contains a tab strip; it is captured at 1280px and '
    + 'must not');
  assert.ok(!home.includes('role="tabpanel"'),
    'the prerendered front page carries tabpanel roles; the strip leaked into the build');
  assert.ok(!/data-hometab="[^"]*"[^>]*\shidden/.test(home),
    'a section is hidden in the prerendered front page; every section must be visible there');

  const tagged = (home.match(/data-hometab="[^"]+"/g) || []).length;
  /* Was >= 4 until 13 December, when the loan walkthrough moved to /lending
     and the front page went from four tagged sections to three. The number
     is a proxy for "the sections are all still here"; the strip itself only
     needs two to be worth drawing, and homeTabs() builds it only on '/'. */
  assert.ok(tagged >= 3,
    `the prerendered front page has ${tagged} tagged sections; expected at least 3`);

  // And the prose itself is still there to be read and indexed.
  /* 'How borrowing from Avesta' was in this list until 13 December, when the
     walkthrough moved to /lending with the rest of the lending detail. The
     two arm headings replace it: they are the front page's actual subject
     now, and asserting them here means a build that drops either arm from
     the committed HTML fails rather than shipping. */
  for (const h of ['Built in Ndola', 'Good decisions start', 'See what the work involves',
                   'Short-term money', 'Technology fixed']) {
    assert.ok(home.includes(h), `"${h}" is missing from the prerendered front page`);
  }
});
