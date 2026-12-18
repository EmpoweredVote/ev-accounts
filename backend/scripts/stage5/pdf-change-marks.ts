/**
 * pdf-change-marks — the text of a saved bill PDF with its drawn change marks kept, for the bill readers.
 *
 *   npx tsx scripts/stage5/pdf-change-marks.ts <pdf>...
 *
 * pdftotext drops the lines a legislature draws through deleted words and under added ones, so a reader of a PDF copy
 * could not see a change: ND-SB-2034-2019's added "or other place of worship" read as old law (exam of 53,
 * 2026-12-16). This reads each page's geometry (scripts/lib/pdfMarkedText.ts, changeMarkedTextFromGeometry) and writes
 * `<pdf>.marks.json` beside the PDF:
 *   {"tool": "pdf-change-marks/1", "pdf_sha256": "...", "struck": n, "added": n, "uncertain": n, "widthFallbacks": n,
 *    "pages": n, "text": "... [-struck-] ... {+added+} ..."}
 * bill_readers.py (full_copy) shows that text only while pdf_sha256 is the PDF's own and some mark was found. Prints one
 * line per PDF; exit 1 when any PDF could not be read (no file is written for it).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { pdfChangeMarkedText } from '../lib/pdfMarkedText.js';

const pdfs = process.argv.slice(2);
if (!pdfs.length) { console.error('usage: pdf-change-marks.ts <pdf>...'); process.exit(2); }
let failed = 0;
for (const pdf of pdfs) {
  try {
    const buf = readFileSync(pdf);
    const r = await pdfChangeMarkedText(new Uint8Array(buf));
    const out = { tool: 'pdf-change-marks/1', pdf_sha256: createHash('sha256').update(buf).digest('hex'), ...r };
    writeFileSync(`${pdf}.marks.json`, JSON.stringify(out, null, 1) + '\n');
    console.log(`MARKS ${pdf}: struck ${r.struck}, added ${r.added}, uncertain ${r.uncertain}, width fallbacks ${r.widthFallbacks}, pages ${r.pages}`);
  } catch (e) {
    failed++;
    console.log(`UNREAD ${pdf}: ${(e as Error).message}`);
  }
}
process.exit(failed ? 1 : 0);
