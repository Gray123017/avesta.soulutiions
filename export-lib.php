<?php
/**
 * Excel and PDF writers, with nothing underneath them.
 *
 * Both formats are built here by hand rather than with a library, for two
 * reasons. This is shared hosting, where an extension that exists on one PHP
 * build is missing on the next — a ZipArchive that is present locally and
 * absent on the server would mean an export that works in testing and 500s for
 * Gray. And a loan book is applicant personal data, so every dependency that
 * touches it is a dependency that has to be trusted with NRC numbers.
 *
 * So: the .xlsx is a ZIP written with stored (uncompressed) entries, which
 * needs no zip extension at all, and the PDF is written as PDF, which is a
 * text format underneath. Neither is a general-purpose implementation. They do
 * one thing — a table of rows with a header — and they do not pretend
 * otherwise.
 */

declare(strict_types=1);

/* ─────────────────────────── ZIP (stored only) ─────────────────────────── */

/**
 * A ZIP archive with every entry stored rather than deflated.
 *
 * Stored entries are the part of the format that has been there since the
 * beginning and needs no compression code, no extension and no second
 * implementation to read. A loan book of a few thousand rows is a few hundred
 * kilobytes of XML; the compression is not worth a dependency.
 *
 * @param array<string,string> $files path inside the archive => contents
 */
function av_zip_store(array $files): string
{
    $local = '';
    $central = '';
    $offset = 0;

    foreach ($files as $name => $content) {
        $crc = crc32($content);
        $len = strlen($content);
        // DOS time/date. Fixed rather than "now" so the same loan book exported
        // twice produces byte-identical files, which makes this testable.
        $time = 0;
        $date = 0x2821;          // 2000-01-01

        $head = pack('V', 0x04034b50)   // local file header
              . pack('v', 10)            // version needed
              . pack('v', 0)             // flags
              . pack('v', 0)             // method 0 = stored
              . pack('v', $time)
              . pack('v', $date)
              . pack('V', $crc)
              . pack('V', $len)          // compressed size
              . pack('V', $len)          // uncompressed size
              . pack('v', strlen($name))
              . pack('v', 0)
              . $name;

        $local .= $head . $content;

        $central .= pack('V', 0x02014b50)
                  . pack('v', 20) . pack('v', 10) . pack('v', 0) . pack('v', 0)
                  . pack('v', $time) . pack('v', $date)
                  . pack('V', $crc) . pack('V', $len) . pack('V', $len)
                  . pack('v', strlen($name))
                  . pack('v', 0) . pack('v', 0) . pack('v', 0) . pack('v', 0)
                  . pack('V', 0x20)      // external attrs: archive
                  . pack('V', $offset)
                  . $name;

        $offset += strlen($head) + $len;
    }

    $end = pack('V', 0x06054b50)
         . pack('v', 0) . pack('v', 0)
         . pack('v', count($files)) . pack('v', count($files))
         . pack('V', strlen($central))
         . pack('V', $offset)
         . pack('v', 0);

    return $local . $central . $end;
}

/* ─────────────────────────────── XLSX ──────────────────────────────────── */

/** A1, B1 … Z1, AA1 and onwards. */
function av_xlsx_cell_ref(int $col, int $row): string
{
    $ref = '';
    for ($c = $col; $c >= 0; $c = intdiv($c, 26) - 1) {
        $ref = chr(65 + ($c % 26)) . $ref;
    }
    return $ref . $row;
}

/**
 * Is this value safe to write as a number, or must it stay text?
 *
 * A Zambian phone number and an NRC both look numeric and must not be: Excel
 * strips the leading zero from 0975… and renders a long NRC in scientific
 * notation, and the staff member reading the export has no way to know it
 * happened. So only a plain decimal that survives a round trip is written as a
 * number, and everything else is a string.
 */
function av_xlsx_is_number($v): bool
{
    if (is_int($v) || is_float($v)) return true;
    if (!is_string($v) || $v === '') return false;
    if ($v[0] === '0' && $v !== '0' && strpos($v, '0.') !== 0) return false;  // leading zero
    if (!preg_match('/^-?\d+(\.\d+)?$/', $v)) return false;
    if (strlen(ltrim($v, '-')) > 15) return false;                            // precision loss
    return true;
}

/**
 * One sheet of rows, as a real .xlsx.
 *
 * Every text cell is written inline rather than through a shared-strings
 * table. Shared strings save space when values repeat; a loan book repeats
 * very little, and an inline string is one less file that has to agree with
 * another.
 *
 * @param string[]   $headers
 * @param array<int,array<int,mixed>> $rows
 */
function av_xlsx(array $headers, array $rows, string $sheetName = 'Records'): string
{
    $esc = static function ($s): string {
        // Excel rejects the control characters that XML itself forbids, and a
        // pasted CV or address does occasionally carry one.
        $s = preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F]/u', '', (string) $s);
        return htmlspecialchars((string) $s, ENT_QUOTES | ENT_XML1, 'UTF-8');
    };

    $sheetRows = '';
    $r = 1;

    $cells = '';
    foreach (array_values($headers) as $i => $h) {
        $cells .= '<c r="' . av_xlsx_cell_ref($i, $r) . '" t="inlineStr" s="1">'
                . '<is><t>' . $esc($h) . '</t></is></c>';
    }
    $sheetRows .= '<row r="' . $r . '">' . $cells . '</row>';

    foreach ($rows as $row) {
        $r++;
        $cells = '';
        foreach (array_values($row) as $i => $v) {
            $ref = av_xlsx_cell_ref($i, $r);
            if (av_xlsx_is_number($v)) {
                $cells .= '<c r="' . $ref . '"><v>' . $esc((string) $v) . '</v></c>';
            } else {
                $cells .= '<c r="' . $ref . '" t="inlineStr"><is><t>' . $esc($v) . '</t></is></c>';
            }
        }
        $sheetRows .= '<row r="' . $r . '">' . $cells . '</row>';
    }

    $lastCol = av_xlsx_cell_ref(max(0, count($headers) - 1), $r);

    $sheet = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      . '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
      . '<sheetPr><outlinePr/></sheetPr>'
      . '<dimension ref="A1:' . $lastCol . '"/>'
      // Freeze the header, so somebody scrolling a thousand rows can still see
      // which column they are looking at.
      . '<sheetViews><sheetView workbookViewId="0" tabSelected="1">'
      . '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>'
      . '</sheetView></sheetViews>'
      . '<sheetFormatPr defaultRowHeight="15"/>'
      . '<cols>' . implode('', array_map(
            static fn ($i) => '<col min="' . ($i + 1) . '" max="' . ($i + 1) . '" width="20" customWidth="1"/>',
            array_keys(array_values($headers))
        )) . '</cols>'
      . '<sheetData>' . $sheetRows . '</sheetData>'
      . '<autoFilter ref="A1:' . $lastCol . '"/>'
      . '</worksheet>';

    $styles = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      . '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
      . '<fonts count="2">'
      . '<font><sz val="11"/><name val="Calibri"/></font>'
      . '<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>'
      . '</fonts>'
      . '<fills count="3">'
      . '<fill><patternFill patternType="none"/></fill>'
      . '<fill><patternFill patternType="gray125"/></fill>'
      . '<fill><patternFill patternType="solid"><fgColor rgb="FF163E33"/><bgColor indexed="64"/></patternFill></fill>'
      . '</fills>'
      . '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'
      . '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
      . '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>'
      . '<cellXfs count="2">'
      . '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'
      . '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>'
      . '</cellXfs></styleSheet>';

    $safeName = preg_replace('/[\\\\\\/\\?\\*\\[\\]:]/', '-', $sheetName);
    $safeName = substr($safeName === '' ? 'Records' : $safeName, 0, 31);

    return av_zip_store([
        '[Content_Types].xml' =>
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
          . '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
          . '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
          . '<Default Extension="xml" ContentType="application/xml"/>'
          . '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
          . '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
          . '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
          . '</Types>',
        '_rels/.rels' =>
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
          . '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
          . '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>'
          . '</Relationships>',
        'xl/workbook.xml' =>
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
          . '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" '
          . 'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
          . '<sheets><sheet name="' . htmlspecialchars($safeName, ENT_QUOTES | ENT_XML1, 'UTF-8')
          . '" sheetId="1" r:id="rId1"/></sheets></workbook>',
        'xl/_rels/workbook.xml.rels' =>
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
          . '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
          . '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>'
          . '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>'
          . '</Relationships>',
        'xl/worksheets/sheet1.xml' => $sheet,
        'xl/styles.xml' => $styles,
    ]);
}

/* ──────────────────────────────── PDF ──────────────────────────────────── */

/** Escape for a PDF literal string. */
function av_pdf_str(string $s): string
{
    // The base-14 fonts are single-byte, so anything outside Latin-1 cannot be
    // drawn. Transliterating is better than emitting mojibake: a name with an
    // accent stays readable rather than turning into rubbish.
    if (function_exists('iconv')) {
        $t = @iconv('UTF-8', 'ASCII//TRANSLIT//IGNORE', $s);
        if ($t !== false) $s = $t;
    }
    $s = preg_replace('/[\x00-\x1F\x7F]/', ' ', $s);
    return strtr($s, ['\\' => '\\\\', '(' => '\\(', ')' => '\\)']);
}

/** Width of a string in Helvetica, close enough to lay out a table. */
function av_pdf_width(string $s, float $size): float
{
    // Helvetica averages about 0.5 em across mixed text; digits are 0.556.
    return strlen($s) * $size * 0.5;
}

/** Cut a string to fit a column, with an ellipsis rather than a silent crop. */
function av_pdf_fit(string $s, float $max, float $size): string
{
    if (av_pdf_width($s, $size) <= $max) return $s;
    $keep = max(1, (int) floor($max / ($size * 0.5)) - 1);
    return substr($s, 0, $keep) . '.';
}

/**
 * A landscape A4 table, paginated, with a repeating header.
 *
 * @param string[] $headers
 * @param array<int,array<int,mixed>> $rows
 */
function av_pdf_table(string $title, array $headers, array $rows, string $subtitle = ''): string
{
    $W = 842.0; $H = 595.0;              // A4 landscape, points
    $ml = 28.0; $mr = 28.0;
    $usable = $W - $ml - $mr;
    $n = max(1, count($headers));
    $colW = $usable / $n;
    $size = $n > 8 ? 6.5 : ($n > 6 ? 7.5 : 8.5);
    $lineH = $size + 5.0;
    $top = $H - 64.0;
    $bottom = 44.0;
    $perPage = max(1, (int) floor(($top - $bottom) / $lineH));

    $pages = [];
    $chunks = array_chunk($rows, $perPage);
    if (!$chunks) $chunks = [[]];
    $total = count($chunks);

    foreach ($chunks as $p => $chunk) {
        $c = "q\n";
        // Title band
        $c .= "0.086 0.243 0.200 rg\n";
        $c .= sprintf("%.2f %.2f %.2f %.2f re f\n", 0.0, $H - 46.0, $W, 46.0);
        $c .= "BT /F2 14 Tf 1 1 1 rg " . sprintf("%.2f %.2f Td", $ml, $H - 30.0)
            . " (" . av_pdf_str($title) . ") Tj ET\n";
        if ($subtitle !== '') {
            $c .= "BT /F1 8 Tf 0.85 0.89 0.87 rg "
                . sprintf("%.2f %.2f Td", $ml, $H - 41.0)
                . " (" . av_pdf_str($subtitle) . ") Tj ET\n";
        }

        // Header row
        $y = $top;
        $c .= "0.90 0.93 0.91 rg " . sprintf("%.2f %.2f %.2f %.2f re f\n", $ml, $y - 3.0, $usable, $lineH);
        $c .= "0.086 0.243 0.200 rg\n";
        foreach (array_values($headers) as $i => $h) {
            $c .= "BT /F2 " . $size . " Tf "
                . sprintf("%.2f %.2f Td", $ml + ($i * $colW) + 3.0, $y + 1.0)
                . " (" . av_pdf_str(av_pdf_fit((string) $h, $colW - 6.0, $size)) . ") Tj ET\n";
        }
        $y -= $lineH;

        $c .= "0.11 0.13 0.12 rg\n";
        foreach ($chunk as $k => $row) {
            if ($k % 2 === 1) {
                $c .= "0.96 0.97 0.965 rg " . sprintf("%.2f %.2f %.2f %.2f re f\n", $ml, $y - 3.0, $usable, $lineH)
                    . "0.11 0.13 0.12 rg\n";
            }
            foreach (array_values($row) as $i => $v) {
                $c .= "BT /F1 " . $size . " Tf "
                    . sprintf("%.2f %.2f Td", $ml + ($i * $colW) + 3.0, $y + 1.0)
                    . " (" . av_pdf_str(av_pdf_fit((string) $v, $colW - 6.0, $size)) . ") Tj ET\n";
            }
            $y -= $lineH;
        }

        $c .= "0.42 0.47 0.45 rg BT /F1 7.5 Tf "
            . sprintf("%.2f %.2f Td", $ml, 26.0)
            . " (" . av_pdf_str('Avesta Enterprises  -  confidential  -  page ' . ($p + 1) . ' of ' . $total) . ") Tj ET\n";
        $c .= "Q";
        $pages[] = $c;
    }

    /* Objects: 1 catalog, 2 pages, 3 F1, 4 F2, then page + content per page. */
    $obj = [];
    $pageIds = [];
    $next = 5;
    foreach ($pages as $content) {
        $pageIds[] = $next;
        $obj[$next] = '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' . $W . ' ' . $H . ']'
                    . ' /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >>'
                    . ' /Contents ' . ($next + 1) . ' 0 R >>';
        $obj[$next + 1] = "<< /Length " . strlen($content) . " >>\nstream\n" . $content . "\nendstream";
        $next += 2;
    }
    $obj[1] = '<< /Type /Catalog /Pages 2 0 R >>';
    $obj[2] = '<< /Type /Pages /Count ' . count($pageIds) . ' /Kids ['
            . implode(' ', array_map(static fn ($i) => $i . ' 0 R', $pageIds)) . '] >>';
    $obj[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
    $obj[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
    ksort($obj);

    $pdf = "%PDF-1.4\n";
    $offsets = [];
    foreach ($obj as $id => $body) {
        $offsets[$id] = strlen($pdf);
        $pdf .= $id . " 0 obj\n" . $body . "\nendobj\n";
    }
    $xref = strlen($pdf);
    $count = max(array_keys($obj)) + 1;
    $pdf .= "xref\n0 " . $count . "\n0000000000 65535 f \n";
    for ($i = 1; $i < $count; $i++) {
        $pdf .= sprintf("%010d 00000 n \n", $offsets[$i] ?? 0);
    }
    $pdf .= "trailer\n<< /Size " . $count . " /Root 1 0 R >>\nstartxref\n" . $xref . "\n%%EOF";
    return $pdf;
}
