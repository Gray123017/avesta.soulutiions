import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

/* The three routes belong on every page that leads to the form, 13 December.
 *
 * The route-first home page (#113) solved one problem on one page: a borrower
 * learns which papers their situation needs before they travel to Kansenshi.
 * Everybody who did not arrive through the home page still met the old
 * problem. From the navigation, from a search result, from a forwarded link,
 * /lending and /how-it-works both ran straight to "Start an application"
 * without ever saying what to bring.
 *
 * /how-it-works was the worse of the two, because it looked like it had the
 * answer. Under "Have these ready" sat a hand-typed checklist — "details of
 * collateral, salary check-off, an employer letter or guarantor, where
 * applicable", "relevant supporting documents, such as a payslip". A fourth
 * copy of the requirements, written in a different voice from the form, hedged
 * where the form is exact, and connected to categories.json by nothing at all.
 *
 * So these tests hold two things. The routes appear wherever someone is about
 * to apply, and every list of documents on the site is generated from
 * categories.json rather than typed by hand. The second is the one that will
 * earn its keep: a hand-typed list is the easiest thing in the world to add
 * and the hardest to notice going stale.
 */

const app = readFileSync('assets/avesta/app.js', 'utf8');
const catFile = JSON.parse(readFileSync('assets/avesta/categories.json', 'utf8'));
const rates = JSON.parse(readFileSync('assets/avesta/rates.json', 'utf8'));
const docLabels = Object.values(catFile.documentLabels || {});

/** The body of one page's render function, by name. */
function page(name) {
  const start = app.indexOf(`function ${name}(){`);
  assert.ok(start !== -1, `the ${name}() page function has been renamed or removed`);
  const end = app.indexOf('\nfunction ', start + 1);
  return app.slice(start, end === -1 ? app.length : end);
}

/* 'home' was here until 13 December. Gray's call, and the right one: the
   front page serves both arms now, and "which kind of borrower are you?"
   assumes the visitor came to borrow. The routes moved to /lending, where
   that assumption is already true. Everything else this file guards is
   unchanged — the routes still have to reach every page that leads to the
   form, and no page may type a document list by hand. */
const LEADS_TO_THE_FORM = ['lending', 'how'];

test('every page that leads to the form shows the routes', () => {
  for (const name of LEADS_TO_THE_FORM) {
    assert.match(page(name), /routeCards\(|routeSection\(/,
      `${name}() sends people to the application but never shows the three `
      + 'routes, so they reach the form without knowing what to bring. That is '
      + 'the trip to Kansenshi the route cards exist to prevent.');
  }
});

test('no page builds its own copy of the route cards', () => {
  /* One table, one renderer. A second copy would drift on the first day
     somebody edited the one they happened to be looking at. */
  const copies = [...app.matchAll(/class="route-card/g)].length;
  assert.equal(copies, 1,
    `"route-card" is written ${copies} times in app.js. Only routeCards() `
    + 'may build one; every page calls it.');
  const tables = [...app.matchAll(/const ROUTES\s*=/g)].length;
  assert.equal(tables, 1, 'there must be exactly one ROUTES table');
});

test('no document list anywhere is typed by hand', () => {
  /* The checklist that prompted this: a literal <li> naming a document,
     written beside the generated ones and indistinguishable from them on
     screen. routeCards() builds its items from r.docs, so in source it is
     an interpolation and never a literal — which makes the literal easy to
     find and easy to forbid. */
  const literalItems = [...app.matchAll(/<li>((?:(?!<\/li>)[^${])*)<\/li>/g)]
    .map(m => m[1]);
  const docWords = /\b(NRC|payslip|pay slip|bank statement|collateral|employer letter|proof of ownership|supporting document)/i;
  for (const item of literalItems) {
    assert.ok(!docWords.test(item),
      `a list item names a document by hand: "${item.trim()}". Document lists `
      + 'come from categories.json through ROUTES, or the site tells people to '
      + 'bring one thing and the form asks for another.');
  }
});

test('the route documents still match categories.json exactly', () => {
  /* Re-asserted here as well as in home-routes.test.mjs: the cards now
     appear on three pages, so the cost of this drifting has tripled. */
  const table = app.slice(app.indexOf('const ROUTES = ['),
    app.indexOf('\n];', app.indexOf('const ROUTES = [')));
  /* Only the docs: arrays. The titles and blurbs are prose and mention
     employers and payslips in passing; it is the Bring list that has to be
     word for word what the form will ask for. */
  const used = [...table.matchAll(/docs:\s*\[([^\]]*)\]/g)]
    .flatMap(m => [...m[1].matchAll(/'([^']+)'/g)].map(x => x[1]));
  assert.ok(used.length >= 3, 'no docs: arrays found in ROUTES');
  for (const doc of used) {
    assert.ok(docLabels.includes(doc),
      `a route asks for "${doc}", which is not a label in categories.json. `
      + `Known labels: ${docLabels.join(' / ')}`);
  }
});

test('the rates a borrower is quoted cover every term that is sold', () => {
  /* The how-it-works answer to "How is interest calculated?" listed 1, 2, 3
     and 4 weeks. Eight weeks at 55% opened for sale on 28 November and was
     never added, so the page quietly answered the question wrongly for the
     longest and most expensive term on offer. check-rates.mjs validates the
     numbers that ARE quoted; nothing checked for one that was missing. */
  const sold = Object.keys(rates.terms).filter(k => /^\d+$/.test(k));
  assert.ok(sold.length > 0, 'no numeric terms in rates.json');
  /* Read the rendered page, not the source. The sentence is generated from
     rates.json now, so the source holds an expression and the only place the
     words exist is the HTML a borrower is actually served. */
  const html = readFileSync('prerendered/how-it-works.html', 'utf8');
  for (const weeks of sold) {
    const pct = rates.terms[weeks];
    assert.match(html, new RegExp(`${pct}% for ${weeks} weeks?\\b`),
      `the rendered how-it-works page never says "${pct}% for ${weeks} `
      + `week(s)", but that term is on sale. A borrower reading the interest `
      + 'answer would not learn the cost of the term they are about to take.');
  }
  assert.doesNotMatch(page('how'), /\d+% for \d+ week/,
    'the interest answer has been typed out again. Generate it with '
    + 'rateSentence() so a term added to rates.json cannot be forgotten here.');
});

test('the honesty line travels with the cards', () => {
  /* Wherever the routes invite somebody to start, the page must also say
     that starting is not approval. On the home page that line is in the
     foot below the grid; the other pages need their own. */
  /* Read what is served, not what is written. routeSection() emits the line
     for every page that uses it, so the source of those pages does not
     contain the words — and a test that looked for them there would pass on
     a page where the section had been dropped entirely. */
  for (const file of ['lending', 'how-it-works']) {
    const html = readFileSync(`prerendered/${file}.html`, 'utf8');
    assert.match(html, /class="route-card/,
      `the rendered ${file} page has no route cards on it.`);
    assert.match(html, /Starting a route is not approval/,
      `the rendered ${file} page shows the routes but never says that `
      + 'starting one is not approval.');
  }
});

test('the application form itself promises nothing', () => {
  /* The marketing pages were careful and the form was not. Above the steps
     it read "Get your loan in three easy steps - no complicated paperwork,
     no hidden fees." Three claims in one line, on the only page where the
     applicant is actually committing: that they will get the loan, that it
     is easy, and that there are no fees they have not seen. Avesta has late
     charges, every application is assessed by a person, and the licence is
     not granted yet. This scans the borrower and staff apps, which the page
     functions above do not cover. */
  for (const file of ['app/index.php', 'app/admin.php', 'apply.php']) {
    const src = readFileSync(file, 'utf8')
      .replace(/<!--[\s\S]*?-->|\/\*[\s\S]*?\*\//g, '');
    assert.doesNotMatch(src, /\bget your loan\b|\byour loan in\b|\bloan approved in\b/i,
      `${file} tells the applicant they will get the loan. Approval is a `
      + 'decision a person makes after reading the application.');
    assert.doesNotMatch(src, /no hidden fees|no hidden charges/i,
      `${file} claims there are no hidden fees. Say what the charges are `
      + 'instead; the late-charge schedule is real and is published.');
    /* "licensed software" is the Windows-install service and is accurate.
       The forbidden claim is that Avesta is a licensed lender, which it is
       not until the Money Lenders Licence number exists. Spelling that out
       here because the bare word has now raised a false alarm twice, once
       in a grep of the live home page and once in this test. */
    assert.doesNotMatch(src, /\blicensed\b(?!\s+software)/i,
      `${file} uses the word "licensed" other than about software.`);
  }
});

test('no page promises what no page may promise', () => {
  for (const name of [...LEADS_TO_THE_FORM, 'calculator', 'about', 'contact']) {
    const body = page(name);
    assert.doesNotMatch(body, /\blicensed\b/i,
      `${name}() uses the word "licensed". Nothing may say so until the Money `
      + 'Lenders Licence number exists.');
    /* The word alone is not the problem — how-it-works asks "Is approval
       guaranteed?" and answers "No", which is exactly the copy we want. It
       is the claim that is forbidden, so match the claim. */
    assert.doesNotMatch(body,
      /(approval|repayment|loan)\s+is\s+guaranteed|guaranteed\s+(approval|loan)|pre-?approved|instant\s+approval/i,
      `${name}() promises approval.`);
  }
});
