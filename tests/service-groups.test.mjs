import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

/* What the four service areas actually cover, 24 December 2026.
 *
 * The IT page already grouped its twelve services into four areas and
 * already drew them as a horizontal tab strip. What it did not do was say
 * what any area covered. "Repairs & setup" and "Networks & CCTV" are filing
 * labels: you had to click each one to find out whether Avesta does the
 * thing you came for, and a visitor who does not find it on the first tab
 * mostly leaves rather than trying the other three.
 *
 * The reference Gray sent (Copy Cat's technology-solutions page) does this
 * one thing better than we did: every area is named AND described, so the
 * shape of the business lands in a single read. The line under the strip is
 * that, in Avesta's voice.
 *
 * What was deliberately NOT taken from that page: the partner logo wall,
 * "40 Years + Regional Experience", "Global Standards Compliance" and
 * "Endorsed by Renowned Organisations". Avesta cannot fill one of those
 * honestly today, and the standing rule here is no invented client counts,
 * partners or certifications. The last test below is what stops that
 * furniture arriving later one word at a time.
 */

const services = JSON.parse(readFileSync('assets/avesta/services.json', 'utf8'));
/* Keys beginning with _ are notes to whoever edits the file, the same
   convention rates.json uses. They are not areas. */
const notes = Object.fromEntries(
  Object.entries(JSON.parse(readFileSync('assets/avesta/service-groups.json', 'utf8')))
    .filter(([k]) => !k.startsWith('_')));
const app = readFileSync('assets/avesta/app.js', 'utf8');
const indexPhp = readFileSync('index.php', 'utf8');
const prerender = readFileSync('scripts/build-prerender.mjs', 'utf8');

const groupsInUse = [...new Set(services.map(s => s.group))];

test('every area that exists is described, and nothing else is', () => {
  /* Set equality, not "contains". A note for an area that no longer exists
     is dead text nobody will notice; an area with no note renders a blank
     line under the strip. app.js already carries a comment about an index
     map that silently drifted from services.json — this is the same hazard
     and the same remedy. */
  assert.deepEqual([...Object.keys(notes)].sort(), [...groupsInUse].sort(),
    'service-groups.json and the group values in services.json disagree. '
    + `Groups in use: ${groupsInUse.join(' / ')}. `
    + `Groups described: ${Object.keys(notes).join(' / ')}.`);
});

test('each line says something, and says it briefly', () => {
  for (const [group, line] of Object.entries(notes)) {
    assert.ok(typeof line === 'string' && line.trim().length > 20,
      `the line for "${group}" is empty or too short to be worth the space`);
    assert.ok(line.length <= 150,
      `the line for "${group}" is ${line.length} characters. It sits on one `
      + 'row under the tab strip; past about 150 it wraps and pushes the '
      + 'cards down the page, which is what the strip exists to avoid.');
    assert.ok(/[.!]$/.test(line.trim()),
      `the line for "${group}" is not a finished sentence`);
  }
});

test('the line reaches the page by all three routes it has to', () => {
  /* index.php inlines the public data and start() returns before it ever
     reaches the static-JSON fallback — index.php says so in a comment
     written after this exact trap caught somebody. A file wired only into
     the fetch silently never appears. */
  assert.match(indexPhp, /'serviceGroups'\s*=>\s*json_decode\(file_get_contents\([^)]*service-groups\.json/,
    'service-groups.json is not inlined in index.php $public_data, so the '
    + 'page renders before it ever arrives');
  /* Deliberately NOT fetched by the legacy fallback in start(). Adding it
     there made a fourth round trip on boot and frontend.test.mjs caught it
     by counting requests. The lines are an enhancement: without them
     serviceNote() returns '' and .service-note:empty takes the row back, so
     older HTML loses one sentence rather than a second of load time. */
  assert.doesNotMatch(app, /request\('\/assets\/avesta\/service-groups\.json'\)/,
    'the legacy fallback is fetching the area lines again — that is a fourth '
    + 'request on boot for one line of text');
  assert.match(app, /serviceNotes=data\.serviceGroups/,
    'app.js never reads the area lines out of the inlined block');
  assert.match(prerender, /assets\/avesta\/service-groups\.json/,
    'service-groups.json is not in build-prerender SOURCES, so changing a '
    + 'line will not rebuild the committed HTML and the guard will not '
    + 'notice the two have drifted apart');
});

test('the rendered IT page shows the area it opens on', () => {
  const html = readFileSync('prerendered/it.html', 'utf8');
  const first = notes[groupsInUse[0]];
  assert.ok(html.includes(first),
    `the committed IT page does not carry the line for "${groupsInUse[0]}". `
    + 'With the script blocked the strip is four bare labels again.');
  assert.match(html, /class="service-note"/,
    'the line has no element on the rendered page');
});

test('no area claims anything Avesta cannot show', () => {
  /* The furniture from the reference page, kept out by name. Each of these
     is a claim about standing rather than a statement of what gets done,
     and not one of them is true of Avesta today. */
  const banned = [
    /\bcertified\b/i, /\baccredited\b/i, /\bauthorised (?:partner|dealer)\b/i,
    /\b\d+\s*(?:\+|plus)?\s*years\b/i, /\bworld[- ]class\b/i, /\bleading\b/i,
    /\bindustry[- ]leading\b/i, /\baward\b/i, /\bglobal standards\b/i,
    /\btrusted by\b/i, /\bguaranteed\b/i, /\blicensed\b(?!\s+software)/i,
    /\bend[- ]to[- ]end\b/i, /\bseamless\b/i, /\bleverag/i,
  ];
  for (const [group, line] of Object.entries(notes)) {
    for (const re of banned) {
      assert.doesNotMatch(line, re,
        `the line for "${group}" uses ${re} — that is either a claim Avesta `
        + 'cannot show or the consultancy filler this site is written '
        + 'against. Say what gets done instead.');
    }
  }
});
