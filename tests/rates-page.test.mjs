import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync, spawnSync} from 'node:child_process';

/* The published rates page.
 *
 * Added 29 November 2026 after Gray sent fnbzambia.co.zm. Both Zambian banks
 * whose sites we looked at carry one — FNB call it "Rates + Pricing", Indo
 * Zambia "Tariff Guide" — and Avesta had nowhere to send somebody who simply
 * wanted to read the price, nor anywhere to point a regulator. The figures
 * existed in the calculator and in the signed agreement, which is not the
 * same as publishing them.
 *
 * Every number on the page is read from the published table, and the late
 * ladder is walked out of av_overdue_state() day by day rather than worked
 * out in the template. The first version did the arithmetic by hand and was
 * one day out on every boundary: it told a borrower 35% on day 31, when the
 * engine charges 45%. On a page whose only job is to state the price
 * correctly, that is a bug to design out rather than patch.
 */

const php = process.env.AVESTA_TEST_PHP || 'php';
const hasPhp = spawnSync(php, ['-v']).status === 0;
const source = readFileSync('legal.php', 'utf8');
const rates = JSON.parse(readFileSync('assets/avesta/rates.json', 'utf8'));

const render = () => execFileSync(php, ['-r',
  `$_GET['p']='rates'; ob_start(); include 'legal.php'; echo ob_get_clean();`],
  {encoding: 'utf8'});

const rows = (html, which) => {
  const bodies = [...html.matchAll(/<tbody>([\s\S]*?)<\/tbody>/g)].map(m => m[1]);
  assert.ok(bodies[which], 'table ' + which + ' is missing from the page');
  return [...bodies[which].matchAll(/<td>([\s\S]*?)<\/td>/g)].map(m => m[1].replace(/<[^>]+>/g, '').trim());
};

test('THE ONE THAT MATTERS: every term and rate on the page is the published one',
  {skip: !hasPhp}, () => {
  const html = render();
  const cells = rows(html, 0);
  for (const [weeks, pct] of Object.entries(rates.terms)) {
    if (!/^\d+$/.test(weeks)) continue;
    const i = cells.indexOf(`${weeks} week${weeks === '1' ? '' : 's'}`);
    assert.ok(i !== -1, `the page does not list the published ${weeks}-week term`);
    assert.equal(cells[i + 1], pct + '%', `${weeks} weeks is published at ${pct}% but the page says ${cells[i + 1]}`);
    // And the worked example must be arithmetic, not decoration.
    // Displayed with thousands separators, as money should be.
    const money = n => n.toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2});
    assert.equal(cells[i + 2], money(1000 * pct / 100));
    assert.equal(cells[i + 3], money(1000 + 1000 * pct / 100));
  }
});

test('THE ONE THAT MATTERS: the late-charge bands are the ones the engine applies',
  {skip: !hasPhp}, () => {
  const html = render();
  const cells = rows(html, 1);
  const bands = [];
  for (let i = 0; i < cells.length; i += 2) {
    const m = cells[i].match(/Day (\d+)(?: to (\d+)| onwards)/);
    assert.ok(m, 'unreadable band label: ' + cells[i]);
    bands.push({from: Number(m[1]), to: m[2] ? Number(m[2]) : null, pct: cells[i + 1]});
  }
  assert.ok(bands.length >= 3, 'expected several bands');

  // Ask the engine what it charges on the first and last day of each band.
  const charge = day => execFileSync(php, ['-r',
    `require 'rates-lib.php'; $d='2026-01-01';
     $s = av_overdue_state($d, date('Y-m-d', strtotime($d.' +${day} days')));
     echo empty($s['overdue']) ? 'none' : $s['bandPercent'];`], {encoding: 'utf8'}).trim();

  for (const b of bands) {
    assert.equal(charge(b.from) + '%', b.pct,
      `the page says ${b.pct} from day ${b.from}, the engine charges ${charge(b.from)}%`);
    if (b.to) {
      assert.equal(charge(b.to) + '%', b.pct,
        `the page says ${b.pct} through day ${b.to}, the engine charges ${charge(b.to)}%`);
      assert.notEqual(charge(b.to + 1) + '%', b.pct, `the band should end at day ${b.to}`);
    }
  }
  // The day before the first band must not be overdue at all.
  assert.equal(charge(bands[0].from - 1), 'none',
    'the grace period is shorter on the page than in the engine');
});

test('the ladder is walked, not worked out in the template', {skip: !hasPhp}, () => {
  const block = source.slice(source.indexOf("if ($page === 'rates')"), source.indexOf("elseif ($page === 'privacy')"));
  assert.match(block, /av_overdue_state\(/,
    'the bands must come from the engine; doing the arithmetic here was wrong by a day on every boundary');
  assert.doesNotMatch(block, /\$pct \+= \(float\) \$o\['stepPercent'\]/,
    'the hand-rolled ladder is back');
});

test('it says the things a borrower is most often surprised by', {skip: !hasPhp}, () => {
  const text = render().replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  assert.match(text, /replaces/i, 'the late charge replaces the term rate rather than adding to it');
  assert.match(text, /never bring what you owe below|never less/i,
    'going overdue can cost more or the same, never less');
  assert.match(text, /no arrangement fee|no application fee/i, 'the absence of fees is worth stating');
  assert.match(text, /priced by the table in force on the day you signed/i,
    'a published change must not look like it reaches back into a running loan');
  assert.match(text, /complaints/i, 'it should point at the complaints route');
});

test('it is readable with no JavaScript at all', {skip: !hasPhp}, () => {
  const text = render().replace(/<script[\s\S]*?<\/script>/g, '').replace(/<[^>]+>/g, ' ');
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  assert.ok(words > 300,
    `only ${words} words render without JavaScript; the rest of the public site has this problem `
    + 'and a rates page is the one that most needs to survive it');
});

test('nothing on it claims a licence Avesta does not hold', {skip: !hasPhp}, () => {
  const text = render().replace(/<[^>]+>/g, ' ');
  assert.doesNotMatch(text, /licen[cs]ed by|registered with the Bank of Zambia|authorised/i,
    'advertising a licence before it is issued is what the Money-Lenders Act prohibits');
});

test('the page is reachable from the site', () => {
  assert.match(readFileSync('index.php', 'utf8'), /legal\.php\?p=rates/, 'the footer should link it');
  assert.match(readFileSync('assets/avesta/app.js', 'utf8'), /'\/rates':'\/legal\.php\?p=rates'/,
    '/rates should route to it');
  // The class attribute carries a PHP tag, so this cannot be anchored on '>'.
  assert.match(source, /<a href="legal\.php\?p=rates"[\s\S]{0,80}?>Rates/,
    'it needs a tab beside the other policies');
});

/* Adopted from Standard Chartered's credit-card comparison, but done with
 * Avesta's own published figures rather than a PDF: the cost-per-week column
 * is what turns a price list into a comparison. 15/20/25/30/55 reads as
 * though the one-week loan is the cheap one; per week it is the dearest of
 * the five, and that is the fact a borrower is choosing on. */
test('the comparison shows cost per week, computed from the published rates', () => {
  const html = render();
  /* rates.json carries a _comment alongside the terms; the page filters on
   * ctype_digit, so the test has to agree with it rather than count keys. */
  const terms = Object.fromEntries(
    Object.entries(rates.terms).filter(([k]) => /^\d+$/.test(k)));

  assert.match(html, /<th>Cost per week<\/th>/);

  const termRows = [...html.matchAll(/<tr>\s*<td>(\d+) weeks?<\/td>([\s\S]*?)<\/tr>/g)];
  assert.equal(termRows.length, Object.keys(terms).length, 'one row per published term');

  let cheapestWeeks = null, cheapestCost = Infinity;
  for (const [, weeks, body] of termRows) {
    const cells = [...body.matchAll(/<td[^>]*>(?:<strong>)?([\d,]+\.\d\d)/g)].map(
      (m) => Number(m[1].replace(/,/g, '')));
    // interest, total, cost-per-week
    assert.equal(cells.length, 3, `row for ${weeks} weeks should carry three figures`);
    const [interest, , perWeek] = cells;
    const expected = interest / Number(weeks);
    assert.ok(Math.abs(perWeek - expected) < 0.01,
      `${weeks} weeks: page says ${perWeek}/week, the published rate gives ${expected.toFixed(2)}`);
    if (perWeek < cheapestCost) { cheapestCost = perWeek; cheapestWeeks = Number(weeks); }
  }

  /* Exactly one row is marked cheapest, and it is the arithmetic one — not a
   * term somebody decided to push.
   *
   * Matched inside each row, never across them: a lazy [\s\S]*? run from the
   * first <tr> will happily reach the marker eight rows later and report the
   * one-week loan as the cheapest, which is the opposite of the truth. */
  const marked = termRows
    .filter(([, , body]) => /<td class="best">/.test(body))
    .map(([, weeks]) => Number(weeks));
  assert.deepEqual(marked, [cheapestWeeks],
    'the marked row must be the one with the lowest weekly cost');

  // And the page says which way the trade-off runs, so the mark is not a nudge.
  assert.match(html.replace(/\s+/g, ' '), /smaller total and the higher weekly cost/);
});

/* Standard Chartered puts a fraud warning next to its application prompts.
 * Advance-fee fraud works because the borrower has nothing to check a claimed
 * fee against — this page is that something, so the warning belongs here.
 * Every claim in it must already be published, or it is a new promise. */
test('the advance-fee warning claims nothing the page has not already stated', () => {
  const html = render();
  /* Flattened: the source wraps sentences across lines, so a phrase that
   * reads as one line in the browser is not one line in the file. */
  const flat = (t) => t.replace(/\s+/g, ' ');
  const warn = flat(html.slice(html.indexOf('box warn'), html.indexOf('If you pay late')));
  assert.ok(warn.length > 200, 'the warning should be on the rates page');

  // It rests on the no-fee statement directly above it.
  assert.match(html, /no arrangement fee, no application fee and no early-settlement/);

  // The two numbers and the address are the ones in the page footer; a wrong
  // one here would send a worried borrower to whoever owns it.
  for (const contact of ['+260971013108', '+260769974200', 'info@avesta.solutions']) {
    assert.ok(warn.includes(contact), `the warning must name ${contact}`);
    assert.ok(html.lastIndexOf(contact) > html.indexOf('box warn'),
      `${contact} should also be the one in the footer`);
  }

  // It tells the reader what to do, not merely that fraud exists.
  assert.match(warn, /call us on one of those two numbers before you pay anything/);
});
