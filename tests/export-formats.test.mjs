// Excel and PDF exports of the loan book.
//
// Both writers are hand-built in export-lib.php. That is a deliberate choice,
// not an oversight: this is shared hosting where an extension present on one
// PHP build is missing on the next, and a library that reads the loan book is
// a dependency trusted with NRC numbers. The .xlsx is a ZIP written with
// stored entries, needing no zip extension; the PDF is written as PDF.
//
// The assertions that matter are about the data rather than the bytes:
//
//   A Zambian phone number starts with a zero and an NRC contains slashes and
//   is long. Write either as a number and Excel silently eats the leading zero
//   or renders the NRC in scientific notation, and the staff member reading
//   the export has no way to know. So text stays text, and only a plain
//   decimal that survives the round trip becomes a number - which matters the
//   other way too, because an amount written as text cannot be summed.
//
//   And an export is every applicant's name, NRC, phone, address, income and
//   borrowing in one file. It is the most sensitive thing this system emits,
//   so it is admin only and it is audited.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const root = new URL('../', import.meta.url).pathname;
const lib  = readFileSync(join(root, 'export-lib.php'), 'utf8');
const api  = readFileSync(join(root, 'api.php'), 'utf8');
const admin = readFileSync(join(root, 'app/admin.php'), 'utf8');

/** Run a snippet with export-lib.php loaded, and return what it printed. */
function php(code) {
  const f = join(mkdtempSync(join(tmpdir(), 'avx-')), 's.php');
  writeFileSync(f, `<?php require '${join(root, 'export-lib.php')}'; ${code}`);
  return execFileSync('php', [f], { encoding: 'utf8' });
}

test('a phone number keeps its leading zero and an NRC stays text', () => {
  const out = php(`
    foreach (['0975123456', '220045/67/1', '00123', '1234567890123456789'] as $v) {
      echo $v, '=', av_xlsx_is_number($v) ? 'number' : 'text', "\\n";
    }
  `).trim().split('\n');
  assert.equal(out[0], '0975123456=text', 'a leading zero would be eaten by Excel');
  assert.equal(out[1], '220045/67/1=text', 'an NRC is not a number');
  assert.equal(out[2], '00123=text');
  assert.equal(out[3], '1234567890123456789=text',
    'beyond 15 digits a float loses precision, so it must stay text');
});

test('an amount is written as a number, so it can be summed', () => {
  const out = php(`
    foreach (['2500.00', '15000', '750.5', '-12.25', '0'] as $v) {
      echo $v, '=', av_xlsx_is_number($v) ? 'number' : 'text', "\\n";
    }
  `).trim().split('\n');
  for (const line of out) {
    assert.ok(line.endsWith('=number'), `${line} should be a number in the sheet`);
  }
});

test('the workbook is a readable zip with the parts Excel needs', () => {
  const b64 = php(`echo base64_encode(av_xlsx(['A','B'], [['1','x']], 'Sheet'));`).trim();
  const buf = Buffer.from(b64, 'base64');
  assert.equal(buf.subarray(0, 2).toString(), 'PK', 'not a zip');
  const text = buf.toString('latin1');
  for (const part of ['[Content_Types].xml', '_rels/.rels', 'xl/workbook.xml',
                      'xl/worksheets/sheet1.xml', 'xl/styles.xml']) {
    assert.ok(text.includes(part), `the workbook is missing ${part}`);
  }
  // Stored, not deflated: method 0 in the local header.
  assert.equal(buf.readUInt16LE(8), 0, 'entries must be stored, so no zip extension is needed');
});

test('a sheet name Excel would reject is corrected rather than passed on', () => {
  const name = php(`
    $x = av_xlsx(['A'], [['1']], 'Loans/2026: [draft] with a very long name indeed');
    preg_match('/<sheet name="([^"]*)"/', $x, $m); echo $m[1];
  `).trim();
  assert.ok(!/[\\/?*[\]:]/.test(name), `"${name}" still contains a character Excel rejects`);
  assert.ok(name.length <= 31, `"${name}" is longer than Excel's 31-character limit`);
});

test('the PDF is a real PDF, paginates, and numbers its pages', () => {
  const out = php(`
    $rows = [];
    for ($i = 0; $i < 140; $i++) $rows[] = ['2026-12-01', 'Borrower ' . $i, '250'];
    $pdf = av_pdf_table('Loan book', ['Date','Name','Amount'], $rows, '140 applications');
    echo substr($pdf, 0, 8), "\\n";
    echo substr_count($pdf, '/Type /Page '), "\\n";
    echo (strpos($pdf, '%%EOF') !== false ? 'eof' : 'no-eof'), "\\n";
    echo (strpos($pdf, 'page 4 of 4') !== false ? 'numbered' : 'not-numbered'), "\\n";
  `).trim().split('\n');
  assert.equal(out[0], '%PDF-1.4');
  assert.ok(Number(out[1]) > 1, '140 rows should not be one page');
  assert.equal(out[2], 'eof');
  assert.equal(out[3], 'numbered', 'each page should say which of how many it is');
});

test('a bracket in a name cannot break the PDF', () => {
  // An unescaped ( or ) ends a PDF string early and corrupts the file.
  const out = php(`echo av_pdf_str('Mary (Banda) \\\\ Phiri');`).trim();
  assert.ok(!/(?<!\\)[()]/.test(out), `unescaped bracket in ${out}`);
});

test('exporting the loan book is admin only and is written to the audit log', () => {
  const i = api.indexOf("if ($action === 'exportRecords')");
  assert.ok(i !== -1, 'the export endpoint is missing');
  // Comments stripped, so commenting the audit call out fails this rather
  // than leaving the matching text behind in the file.
  const block = api.slice(i, i + 3800)
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
  assert.match(block, /requireRole\(\['admin'\]\)/, 'anyone below admin must not export');
  assert.match(block, /av_audit\('records\.exported'/,
    'a bulk export of personal data has to be answerable: who took it, and how much');
  assert.match(block, /'rows' => count\(\$rows\)/, 'the audit entry should record the size');
});

test('the export carries no document scans', () => {
  // Comments stripped first: the block explains in prose why documents are
  // left out, and matching that prose would pass whatever the code did.
  const block = api.slice(api.indexOf("if ($action === 'exportRecords')"),
                          api.indexOf("if ($action === 'listDeleted')"))
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
  assert.ok(!/_base64/i.test(block),
    'an export is a spreadsheet, not a way to carry NRC scans out in bulk');
  assert.ok(!/DOCS_DIR|documents\//i.test(block),
    'the export must not read the documents folder');
});

test('the portal asks the server for the file rather than building it', () => {
  assert.match(admin, /function exportRecords\(format\)/);
  assert.match(admin, /action=exportRecords&format=/);
  assert.ok(!/function exportCSV\(\) \{/.test(admin),
    'the old in-page builder is back; it exported this browser\'s cache rather '
    + 'than the loan book, and could not be audited');
});
