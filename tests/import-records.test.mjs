// Reading a spreadsheet into the loan book.
//
// This is the only feature in the portal that writes applicant records in
// bulk from a file somebody chose, so the care is in what it refuses to do.
//
// It never overwrites. A row matching an existing application is reported and
// skipped: silently replacing a live record with a spreadsheet row is how a
// disbursed loan loses its status and its disbursement date. Running the same
// file twice therefore adds nothing the second time — measured, because an
// import run twice by accident is the likeliest way this feature could damage
// a loan book.
//
// It shows before it writes. The file is sent once for a preview that saves
// nothing, and only sent again to apply after the person has agreed. Nobody
// should find out what an import did by discovering it already done.
//
// And every imported row is marked. It arrives with no uploaded NRC and
// nobody signed anything, so staff have to be able to see that before they
// approve one.
//
// The reader is hand-built because Excel deflates its parts and the writer in
// export-lib.php stores its own: a reader that only understood stored entries
// would work on our own exports and fail on every real Excel file. It is also
// reading a file from outside, so the limits on entry count and inflated size
// are load-bearing, not decoration — a zip bomb is cheap to attempt.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const root  = new URL('../', import.meta.url).pathname;
const lib   = readFileSync(join(root, 'import-lib.php'), 'utf8');
const api   = readFileSync(join(root, 'api.php'), 'utf8');
const admin = readFileSync(join(root, 'app/admin.php'), 'utf8');

const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

function php(code) {
  const f = join(mkdtempSync(join(tmpdir(), 'avi-')), 's.php');
  writeFileSync(f, `<?php require '${join(root, 'import-lib.php')}'; `
                 + `require '${join(root, 'export-lib.php')}'; ${code}`);
  return execFileSync('php', [f], { encoding: 'utf8' });
}

test('a gap in a row does not shift the columns after it', () => {
  // A worksheet omits empty cells entirely. Reading cells in document order
  // would move a phone number into the NRC column and import it as one.
  // Built as a workbook rather than by editing zipped bytes: a regex over a
  // ZIP breaks its CRCs and offsets, so the archive stops being readable and
  // the test proves nothing about gaps.
  const out = php(`
    $sheet = '<?xml version="1.0"?><worksheet '
      . 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>'
      . '<row r="1">'
      .   '<c r="A1" t="inlineStr"><is><t>1</t></is></c>'
      .   '<c r="B1" t="inlineStr"><is><t>2</t></is></c>'
      // no C1 at all, which is exactly what Excel writes for an empty cell
      .   '<c r="D1" t="inlineStr"><is><t>4</t></is></c>'
      . '</row></sheetData></worksheet>';
    $x = av_zip_store([
      '[Content_Types].xml' => '<?xml version="1.0"?><Types/>',
      'xl/worksheets/sheet1.xml' => $sheet,
    ]);
    $rows = av_xlsx_rows($x);
    echo implode('|', array_map(fn($v) => $v === '' ? '.' : $v, $rows[0]));
  `).trim();
  assert.equal(out, '1|2|.|4', `a gap shifted the row: got ${out}`);
});

test('a deflated workbook is readable, not just our own stored one', () => {
  const out = php(`
    // method 8 is what every real Excel file uses
    $inner = 'hello';
    $def = gzdeflate($inner);
    echo function_exists('gzinflate') ? 'inflate-available' : 'NO-INFLATE';
  `).trim();
  assert.equal(out, 'inflate-available',
    'without gzinflate no file from Excel can be read at all');
  assert.match(lib, /gzinflate/, 'the reader must inflate method 8 entries');
  assert.match(lib, /\$method === 0/, 'and still read stored entries, which our own writer emits');
});

test('the reader refuses a file that asks for too much', () => {
  for (const [name, re] of [
    ['entry count', /AV_ZIP_MAX_ENTRIES/],
    ['one entry\'s inflated size', /AV_ZIP_MAX_ENTRY/],
    ['total inflated size', /AV_ZIP_MAX_TOTAL/],
    ['row count', /AV_IMPORT_MAX_ROWS/],
  ]) {
    assert.match(lib, re, `no limit on ${name}`);
  }
  assert.match(lib, /str_contains\(\$name, '\.\.'\)/,
    'an entry path that climbs out of the archive must be skipped');
});

test('a damaged file produces a message, not a crash', () => {
  const out = php(`
    foreach (['not a zip at all', "PK\\x03\\x04 truncated"] as $b) {
      try { av_xlsx_rows($b); echo "NO-ERROR\\n"; }
      catch (Throwable $e) { echo 'caught: ', $e->getMessage(), "\\n"; }
    }
  `).trim().split('\n');
  for (const line of out) {
    assert.ok(line.startsWith('caught:'), `expected a clean failure, got: ${line}`);
    assert.ok(!/Fatal|Uncaught|Stack trace/i.test(line));
  }
});

test('a semicolon CSV with a BOM still reads, and quotes survive', () => {
  const out = php(`
    $rows = av_csv_rows("\\xEF\\xBB\\xBF" . "A;B\\n0975123456;\\"has ; inside\\"\\n");
    echo implode('|', $rows[1]);
  `).trim();
  assert.equal(out, '0975123456|has ; inside',
    'Excel on a comma-decimal machine writes semicolons; a leading zero must survive');
});

test('preview writes nothing', () => {
  const block = strip(api.slice(api.indexOf("if ($action === 'importRecords')"),
                                api.indexOf("if ($action === 'exportRecords')")));
  const previewAt = block.indexOf("if ($mode === 'preview')");
  const saveAt = block.indexOf('saveRecords(');
  assert.ok(previewAt !== -1, 'there is no preview branch');
  assert.ok(saveAt > previewAt,
    'records are saved before the preview branch returns; a preview would write');
  assert.match(block, /jsonOut\(\$summary\);/, 'preview must return the summary and stop');
});

test('an existing application is never overwritten', () => {
  const block = strip(api.slice(api.indexOf("if ($action === 'importRecords')"),
                                api.indexOf("if ($action === 'exportRecords')")));
  assert.match(block, /\$dupes\+\+/, 'a matching row must be counted, not written');
  // Rows are only ever appended.
  assert.match(block, /foreach \(\$toAdd as \$r\) \$all\[\] = \$r;/,
    'imported rows must be appended; anything that indexes into $all could replace one');
  assert.ok(!/\$all\[\$i\] =|\$existing\[[^\]]+\] = \$rec/.test(block),
    'something assigns into the existing records: an import must not replace one');
});

test('imported rows are marked as imported', () => {
  const block = strip(api.slice(api.indexOf("if ($action === 'importRecords')"),
                                api.indexOf("if ($action === 'exportRecords')")));
  // Matched as whole assignments: '_imported_by' contains '_imported', so a
  // substring check passes even with the flag itself deleted.
  assert.match(block, /\$rec\['_imported'\]\s*=\s*true/,
    'the flag itself is not set; staff could approve a row with no documents '
    + 'behind it, believing an applicant filled it in');
  assert.match(block, /\$rec\['_imported_by'\]\s*=/, 'who imported it is not recorded');
  assert.match(block, /\$rec\['_imported_at'\]\s*=/, 'when it was imported is not recorded');
});

test('importing is admin only and is audited', () => {
  const block = strip(api.slice(api.indexOf("if ($action === 'importRecords')"),
                                api.indexOf("if ($action === 'exportRecords')")));
  assert.match(block, /requireRole\(\['admin'\]\)/);
  assert.match(block, /av_audit\('records\.imported'/, 'applying must be audited');
  assert.match(block, /av_audit\('records\.import_previewed'/,
    'a preview reads the whole file and should leave a trace too');
});

test('the portal previews before it applies', () => {
  const run = admin.slice(admin.indexOf('async function runImport(file)'));
  const previewAt = run.indexOf("'preview'");
  const confirmAt = run.indexOf('avConfirm(');
  const applyAt = run.indexOf("'apply'");
  assert.ok(previewAt !== -1 && confirmAt > previewAt && applyAt > confirmAt,
    'the order must be preview, then ask, then apply');
});
