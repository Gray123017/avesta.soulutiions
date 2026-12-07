<?php
/**
 * Reading a spreadsheet somebody uploaded.
 *
 * The writer in export-lib.php stores its entries uncompressed, but Excel
 * deflates everything, so a file that came out of Excel cannot be read by
 * looking for stored entries. This reads the ZIP properly - central directory,
 * local headers, inflate - using nothing but zlib's gzinflate, which is
 * compiled into PHP rather than being an extension that may or may not be
 * installed on a given shared host.
 *
 * None of this trusts the file. An uploaded spreadsheet is somebody else's
 * data arriving at a lending system, so every limit here is deliberate: a
 * bounded number of entries, a bounded uncompressed size per entry and
 * overall, and no path that escapes the archive. A zip bomb and a traversal
 * are both cheap to attempt and expensive to miss.
 */

declare(strict_types=1);

const AV_ZIP_MAX_ENTRIES   = 64;
const AV_ZIP_MAX_ENTRY     = 24 * 1024 * 1024;   // one part of a workbook
const AV_ZIP_MAX_TOTAL     = 64 * 1024 * 1024;   // everything we inflate
const AV_IMPORT_MAX_ROWS   = 5000;

/**
 * Read a ZIP into name => contents.
 *
 * @return array<string,string>
 * @throws RuntimeException when the file is not a readable archive, or asks
 *                          for more than the limits above.
 */
function av_unzip(string $bytes): array
{
    $eocd = strrpos($bytes, "PK\x05\x06");
    if ($eocd === false) {
        throw new RuntimeException('That is not a readable .xlsx file.');
    }
    $count  = unpack('v', substr($bytes, $eocd + 10, 2))[1];
    $cdSize = unpack('V', substr($bytes, $eocd + 12, 4))[1];
    $cdOff  = unpack('V', substr($bytes, $eocd + 16, 4))[1];

    if ($count > AV_ZIP_MAX_ENTRIES) {
        throw new RuntimeException('That file contains too many parts to be a spreadsheet.');
    }
    if ($cdOff + $cdSize > strlen($bytes)) {
        throw new RuntimeException('That .xlsx file is truncated or damaged.');
    }

    $out = [];
    $p = $cdOff;
    $total = 0;

    for ($i = 0; $i < $count; $i++) {
        if (substr($bytes, $p, 4) !== "PK\x01\x02") break;
        $method   = unpack('v', substr($bytes, $p + 10, 2))[1];
        $compSize = unpack('V', substr($bytes, $p + 20, 4))[1];
        $uncSize  = unpack('V', substr($bytes, $p + 24, 4))[1];
        $nameLen  = unpack('v', substr($bytes, $p + 28, 2))[1];
        $extraLen = unpack('v', substr($bytes, $p + 30, 2))[1];
        $cmtLen   = unpack('v', substr($bytes, $p + 32, 2))[1];
        $localOff = unpack('V', substr($bytes, $p + 42, 4))[1];
        $name     = substr($bytes, $p + 46, $nameLen);
        $p += 46 + $nameLen + $extraLen + $cmtLen;

        // A workbook has no directories to climb out of; anything that tries is
        // not a workbook.
        if ($name === '' || str_contains($name, '..') || $name[0] === '/' || str_contains($name, "\0")) {
            continue;
        }
        if (substr($name, -1) === '/') continue;        // a folder entry

        if ($uncSize > AV_ZIP_MAX_ENTRY) {
            throw new RuntimeException('That spreadsheet is too large to read here.');
        }
        $total += $uncSize;
        if ($total > AV_ZIP_MAX_TOTAL) {
            throw new RuntimeException('That spreadsheet is too large to read here.');
        }

        // The local header repeats the name and carries its own extra field,
        // whose length usually differs from the central one.
        if (substr($bytes, $localOff, 4) !== "PK\x03\x04") continue;
        $lNameLen  = unpack('v', substr($bytes, $localOff + 26, 2))[1];
        $lExtraLen = unpack('v', substr($bytes, $localOff + 28, 2))[1];
        $dataOff   = $localOff + 30 + $lNameLen + $lExtraLen;
        $raw       = substr($bytes, $dataOff, $compSize);

        if ($method === 0) {
            $out[$name] = $raw;
        } elseif ($method === 8) {
            $inflated = @gzinflate($raw);
            if ($inflated === false) {
                throw new RuntimeException('Part of that spreadsheet could not be read.');
            }
            if (strlen($inflated) > AV_ZIP_MAX_ENTRY) {
                throw new RuntimeException('That spreadsheet is too large to read here.');
            }
            $out[$name] = $inflated;
        }
        // Any other method (encrypted, LZMA) is simply not taken.
    }

    if (!$out) throw new RuntimeException('That .xlsx file appears to be empty.');
    return $out;
}

/** The text of a shared string, including one split across runs. */
function av_xlsx_si_text(SimpleXMLElement $si): string
{
    $text = '';
    foreach ($si->children() as $child) {
        $n = $child->getName();
        if ($n === 't') {
            $text .= (string) $child;
        } elseif ($n === 'r') {           // a run, from mixed formatting
            foreach ($child->children() as $rc) {
                if ($rc->getName() === 't') $text .= (string) $rc;
            }
        }
    }
    return $text;
}

/** Column letters back to a zero-based index: A1 => 0, AA3 => 26. */
function av_xlsx_col_index(string $ref): int
{
    $n = 0;
    $len = strlen($ref);
    for ($i = 0; $i < $len; $i++) {
        $c = $ref[$i];
        if ($c < 'A' || $c > 'Z') break;
        $n = $n * 26 + (ord($c) - 64);
    }
    return max(0, $n - 1);
}

/**
 * Rows of strings from the first worksheet.
 *
 * Gaps matter. A sheet omits empty cells entirely, so reading cells in
 * document order would shift every value after a blank into the wrong column
 * and import a phone number as an address. Each cell is placed at the index
 * its own reference gives.
 *
 * @return array<int,array<int,string>>
 */
function av_xlsx_rows(string $bytes): array
{
    $files = av_unzip($bytes);

    $sheetName = null;
    foreach (array_keys($files) as $n) {
        if (preg_match('#^xl/worksheets/sheet\d+\.xml$#', $n)) { $sheetName = $n; break; }
    }
    if ($sheetName === null) {
        throw new RuntimeException('That .xlsx file has no worksheet in it.');
    }

    $shared = [];
    if (isset($files['xl/sharedStrings.xml'])) {
        $prev = libxml_use_internal_errors(true);
        $xml = simplexml_load_string($files['xl/sharedStrings.xml'], 'SimpleXMLElement', LIBXML_NONET);
        libxml_use_internal_errors($prev);
        if ($xml !== false) {
            foreach ($xml->si as $si) $shared[] = av_xlsx_si_text($si);
        }
    }

    $prev = libxml_use_internal_errors(true);
    $sheet = simplexml_load_string($files[$sheetName], 'SimpleXMLElement', LIBXML_NONET);
    libxml_use_internal_errors($prev);
    if ($sheet === false) {
        throw new RuntimeException('The worksheet in that file could not be read.');
    }

    $rows = [];
    foreach ($sheet->sheetData->row as $row) {
        $line = [];
        foreach ($row->c as $c) {
            $ref  = (string) $c['r'];
            $idx  = $ref === '' ? count($line) : av_xlsx_col_index($ref);
            $type = (string) $c['t'];

            if ($type === 's') {
                $i = (int) $c->v;
                $val = $shared[$i] ?? '';
            } elseif ($type === 'inlineStr') {
                $val = isset($c->is) ? av_xlsx_si_text($c->is) : '';
            } elseif ($type === 'str') {
                $val = (string) $c->v;                      // a formula result
            } else {
                $val = isset($c->v) ? (string) $c->v : '';
            }
            $line[$idx] = $val;
        }
        if ($line) {
            ksort($line);
            // Fill the gaps so every row is the same shape.
            $max = max(array_keys($line));
            for ($i = 0; $i <= $max; $i++) if (!isset($line[$i])) $line[$i] = '';
            ksort($line);
        }
        $rows[] = array_values($line);
        if (count($rows) > AV_IMPORT_MAX_ROWS + 1) {
            throw new RuntimeException('That file has more than ' . AV_IMPORT_MAX_ROWS . ' rows.');
        }
    }
    return $rows;
}

/**
 * Rows from a CSV, whatever Excel decided to save it as.
 *
 * @return array<int,array<int,string>>
 */
function av_csv_rows(string $bytes): array
{
    if (str_starts_with($bytes, "\xEF\xBB\xBF")) $bytes = substr($bytes, 3);

    // Excel on a machine set to a comma decimal separator writes semicolons.
    $firstLine = strtok($bytes, "\r\n") ?: '';
    $sep = (substr_count($firstLine, ';') > substr_count($firstLine, ',')) ? ';' : ',';

    $fh = fopen('php://temp', 'r+');
    fwrite($fh, $bytes);
    rewind($fh);
    $rows = [];
    while (($line = fgetcsv($fh, 0, $sep, '"', '\\')) !== false) {
        if ($line === [null]) continue;                  // a blank line
        $rows[] = array_map(static fn ($v) => (string) ($v ?? ''), $line);
        if (count($rows) > AV_IMPORT_MAX_ROWS + 1) {
            fclose($fh);
            throw new RuntimeException('That file has more than ' . AV_IMPORT_MAX_ROWS . ' rows.');
        }
    }
    fclose($fh);
    return $rows;
}
