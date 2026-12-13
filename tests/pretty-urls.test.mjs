import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, existsSync} from 'node:fs';

/* The pretty URLs have to be real URLs, 13 December 2026.
 *
 * The site has two vocabularies for the same page. app.js talks in
 * /rates, /apply, /calculator; the server has legal.php, apply.php and
 * index.php?page=calculator. hostedURL() translates between them in the
 * browser, and build-prerender.mjs bakes the translated form into the
 * committed HTML — so every link the site emits points at a real file and
 * nothing is broken by the gap.
 *
 * The gap showed the moment a human typed one. avesta.solutions/rates
 * returned 404 on the live site, as did /apply, /calculator and /it: the
 * root .htaccess had no rewrite rules at all. /rates is the natural thing
 * to send a borrower, and it is the page that has to be reachable for the
 * rate disclosure to mean anything.
 *
 * These tests hold the two vocabularies together. app.js is the source of
 * truth for the names, index.php's $av_routes for the SPA pages, and the
 * .htaccess has to cover both. Add a route in one place and the build
 * fails until the other two agree.
 *
 * They also hold the shape of the rules, because the obvious "simplify"
 * — one catch-all into index.php — would swallow every asset request on
 * the site, and the obvious "tidy" — adding QSA everywhere — would hand
 * an attacker ?p= on the legal pages.
 */

const app = readFileSync('assets/avesta/app.js', 'utf8');
const htaccess = readFileSync('.htaccess', 'utf8');
const indexPhp = readFileSync('index.php', 'utf8');

/** hostedURL's legacy map, lifted and evaluated rather than re-typed. */
function legacyMap() {
  const m = app.match(/const legacy=(\{[^}]*\});/);
  assert.ok(m, 'the legacy map in hostedURL has been renamed or reshaped');
  // eslint-disable-next-line no-new-func
  return new Function('return ' + m[1])();
}

/** index.php's $av_routes — the only page values the server will honour. */
function spaRoutes() {
  const start = indexPhp.indexOf('$av_routes = [');
  assert.ok(start !== -1, '$av_routes has been renamed or removed');
  const body = indexPhp.slice(start, indexPhp.indexOf('];', start));
  return [...body.matchAll(/'([a-z-]*)'\s*=>/g)].map(x => x[1]).filter(Boolean);
}

/** Every RewriteRule in the file, as {pattern, target, flags}. */
function rewriteRules() {
  return [...htaccess.matchAll(/^\s*RewriteRule\s+(\S+)\s+(\S+)(?:\s+\[([^\]]*)\])?/gm)]
    .map(m => ({pattern: m[1], target: m[2], flags: (m[3] || '').split(',')}));
}

/** Does `path` (no leading slash) match this rule's pattern? */
function matches(rule, path) {
  return new RegExp(rule.pattern).test(path);
}

test('the rewrite block cannot take the site down if mod_rewrite is missing', () => {
  const start = htaccess.indexOf('<IfModule mod_rewrite.c>');
  assert.ok(start !== -1,
    'the rewrite rules must sit inside <IfModule mod_rewrite.c>. Without the '
    + 'guard, a host without the module answers 500 for every page on the site.');
  const end = htaccess.indexOf('</IfModule>', start);
  const block = htaccess.slice(start, end);
  assert.match(block, /RewriteEngine\s+On/,
    'RewriteEngine On must be inside the guarded block');
  for (const rule of rewriteRules()) {
    assert.ok(htaccess.indexOf('RewriteRule ' + rule.pattern) > start
      && htaccess.indexOf('RewriteRule ' + rule.pattern) < end,
      `the rule for ${rule.pattern} sits outside the mod_rewrite guard`);
  }
});

test('every legacy path in hostedURL answers on the server', () => {
  const legacy = legacyMap();
  const rules = rewriteRules();
  for (const [pretty, real] of Object.entries(legacy)) {
    const path = pretty.slice(1);
    const rule = rules.find(r => matches(r, path));
    assert.ok(rule,
      `${pretty} is in hostedURL's legacy map but has no rewrite rule, so `
      + `typing or forwarding avesta.solutions${pretty} gives a 404.`);
    assert.equal(rule.target, real,
      `${pretty} rewrites to ${rule.target} but hostedURL sends it to ${real}. `
      + 'The two must agree or the typed URL and the clicked link show '
      + 'different pages.');
  }
});

test('every SPA page in $av_routes answers on the server', () => {
  const rules = rewriteRules();
  for (const page of spaRoutes()) {
    const rule = rules.find(r => matches(r, page));
    assert.ok(rule,
      `/${page} is a page in index.php's $av_routes but has no rewrite rule, `
      + `so avesta.solutions/${page} gives a 404.`);
    assert.equal(rule.target, `/index.php?page=${page}`,
      `/${page} must rewrite to /index.php?page=${page}, not ${rule.target}`);
  }
});

test('the legal pages do not let an incoming query choose the page', () => {
  /* hostedURL maps /rates, /privacy, /terms and /complaints onto one file,
     legal.php, separated only by ?p=. Apache drops the incoming query when
     the substitution carries its own — unless QSA is set, which would let
     /rates?p=terms serve the terms page under the rates URL. */
  for (const rule of rewriteRules()) {
    if (!rule.target.includes('legal.php')) continue;
    assert.ok(!rule.flags.includes('QSA'),
      `${rule.pattern} rewrites to ${rule.target} with QSA, which lets a `
      + 'crafted ?p= override the page. Drop QSA: the target\'s own p= must win.');
  }
});

test('the apply route carries the applicant\'s category through', () => {
  const rule = rewriteRules().find(r => matches(r, 'apply'));
  assert.ok(rule, '/apply has no rewrite rule');
  assert.ok(!rule.target.includes('?'),
    `/apply rewrites to ${rule.target}. A substitution with its own query `
    + 'string makes Apache discard the incoming one, and /apply?cat=employed '
    + 'would reach the form with the route thrown away — the same bug '
    + 'hostedURL had.');
});

test('no rule is a catch-all', () => {
  /* The usual shape for this is one rule sending everything that is not a
     real file into a front controller. On this site that would swallow
     /assets/avesta/app.js the first time a deploy raced a cache, and the
     page would come back without styles or script and with no error. Every
     rule here names exactly one path. */
  const decoys = [
    'assets/avesta/app.js', 'assets/avesta/b-home.css', 'manifest.json',
    'sw.js', 'favicon.ico', 'api.php', 'login.php', 'downloads/avesta.zip',
    'documents/nrc-front.jpg', 'robots.txt'
  ];
  for (const rule of rewriteRules()) {
    for (const decoy of decoys) {
      assert.ok(!matches(rule, decoy),
        `the rule ${rule.pattern} also matches ${decoy}. Anchor it to the one `
        + 'path it is for.');
    }
  }
});

test('every rule points at a file that exists', () => {
  /* A typo in a target does not announce itself: the visitor gets a 404,
     which is the exact symptom of having no rule at all, so the fix looks
     like it silently did not work.
     Note /portal is deliberately sent to login.php even though portal.php
     exists beside it, and /it to index.php even though it.php does. Neither
     is shadowed — ^portal/?$ does not match "portal.php" — and hostedURL is
     the authority on where each name goes; the test above holds them equal. */
  for (const rule of rewriteRules()) {
    const file = rule.target.replace(/^\//, '').split('?')[0];
    assert.ok(existsSync(file),
      `${rule.pattern} rewrites to ${rule.target}, but ${file} is not in the `
      + 'repository. Every visitor to that pretty URL gets a 404.');
  }
});

test('the rules do not interfere with the files that must stay refused', () => {
  /* /documents/ is kept private by documents/.htaccess, and the data stores
     by the FilesMatch rules above. A rewrite that reached either would be
     the worst bug this file could carry, so the rules are checked against
     the exact paths those protect. */
  const protectedPaths = [
    'documents/', 'documents/nrc.jpg', 'records_data.json', 'users.json',
    'employers.json', 'audit_log.jsonl', 'avesta-secrets.php',
    '.git/config', 'tests/pretty-urls.test.mjs', 'prerendered/home.html'
  ];
  for (const rule of rewriteRules()) {
    for (const p of protectedPaths) {
      assert.ok(!matches(rule, p),
        `the rule ${rule.pattern} matches ${p}, which must never be rewritten.`);
    }
  }
});

test('the home page is not rewritten', () => {
  /* '' is in $av_routes because index.php uses it for the home page, but
     the server already serves / as index.php through DirectoryIndex. A rule
     for it would be a redirect loop. */
  for (const rule of rewriteRules()) {
    assert.ok(!matches(rule, ''),
      `the rule ${rule.pattern} matches the empty path, which is the home `
      + 'page and already served by DirectoryIndex. This is a redirect loop.');
  }
});
