#!/usr/bin/env node
// read-pdf-rows.mjs — read a PDF by COORDINATES, not by content-stream order.
//
// ═══════════════════════════════════════════════════════════════════════════════════════════════
// WHY THIS EXISTS
// ═══════════════════════════════════════════════════════════════════════════════════════════════
//
// 🔴 A PDF HAS NO ROWS. It stores positioned glyph runs, so "the next string" is not "the value in
// this row". Report generators routinely write a label and its figure at different baselines, and
// a reader that walks the stream pairs each label with the NEXT row's or the next CONTEST's
// number. It fails by producing REAL VALUES FROM THE REAL DOCUMENT IN THE WRONG PLACES, which is
// why it reads as a finding rather than as a bug — `CC_0423` reported Racine County's Sheriff
// contest as "Amy Vanderhoef 54,674", who is the Clerk of Circuit Court, and concluded that "not
// one number in that extraction may be read". The document was fine and every number was readable.
//
// ⚠ `pdftotext -layout` only MITIGATES this. It still emitted the drift above.
//
// ▶ The fix is to cluster the runs by `y` and read each row left-to-right by `x`. This file is the
//   generic form of what `data/local-races-2026-audit/read-racine-pdf.mjs` and
//   `data/wave3-december-calls-2026/read-offices-booklet.mjs` each do for one document.
//
// 🔴 IT ALWAYS RUNS A POSITIVE CONTROL. An empty result has two completely different causes — the
//    page is a SCAN with no text layer, or the reader is broken — and they look identical. Page 1
//    (or `--control=N`) must yield text, and the run says so before any other output. This is not
//    ceremony: San Bernardino's Clerk's Certificate is a scan, and only the control separated
//    "this page is an image" from "my extractor returned nothing".
//
// 🔴 BOUND A PARSE BY THE DOCUMENT'S OWN STRUCTURE, NOT BY A BLACKLIST OR A BYTE SLICE. This tool
//    hands you rows with their coordinates so you can find the document's own delimiters — a
//    heading, a section title, a table of contents. Do not slice a fixed number of bytes or stop
//    at a list of headings you thought of; the heading you did not think of is the one that breaks
//    it (the Nebraska canvass-book rule).
//
// ⚠ AND NEVER TRUNCATE THE OUTPUT WHILE LOOKING FOR SOMETHING. A truncated display manufactures
//   findings, including absences: a `head -40` over this tool's own output once hid the Las
//   Virgenes entry on page 9 and made a district look missing from a booklet that listed it.
//   Use `--find` (which reports EVERY matching page) or `--json`, and read the count it prints.
//
// ═══════════════════════════════════════════════════════════════════════════════════════════════
// USAGE
// ═══════════════════════════════════════════════════════════════════════════════════════════════
//
//   node scripts/lib/read-pdf-rows.mjs <file.pdf> [options]
//
//     --find=<text>     print every page whose rows contain <text> (case-insensitive), and mark
//                       the matching rows. Prints the number of matching pages.
//     --page=<n>        print one page (repeatable: --page=3 --page=9)
//     --all             print every page
//     --json            emit JSON instead of the aligned text view
//     --control=<n>     which page must yield text for the control (default 1)
//     --tolerance=<n>   y-clustering tolerance in points (default 2)
//
//   With none of --find/--page/--all it prints the control result and the page count only.
//
// As a module:  import { readPdfRows } from './read-pdf-rows.mjs'
//               const pages = await readPdfRows('file.pdf');     // [{ page, rows:[{y,cells,text}] }]
// ═══════════════════════════════════════════════════════════════════════════════════════════════

import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';

const require = createRequire(import.meta.url);

async function loadPdfjs() {
  // pdfjs-dist ships ESM under legacy/build/pdf.mjs; resolve it through this file's own
  // node_modules so the tool works from any cwd and from any worktree.
  const entry = require.resolve('pdfjs-dist/legacy/build/pdf.mjs');
  return import(url.pathToFileURL(entry).href);
}

/**
 * Read a PDF into rows, clustering text runs by y and ordering each row by x.
 * @returns {Promise<Array<{page:number, rows:Array<{y:number, cells:Array<{x:number,s:string}>, text:string}>}>>}
 */
export async function readPdfRows(file, { tolerance = 2, pages: only = null } = {}) {
  const pdfjs = await loadPdfjs();
  const data = new Uint8Array(fs.readFileSync(file));
  const doc = await pdfjs.getDocument({ data, useSystemFonts: true }).promise;
  const out = [];
  for (let n = 1; n <= doc.numPages; n++) {
    if (only && !only.includes(n)) continue;
    const page = await doc.getPage(n);
    const tc = await page.getTextContent();
    const buckets = new Map();
    for (const it of tc.items) {
      if (!it.str || !it.str.trim()) continue;
      const key = Math.round(it.transform[5] / tolerance) * tolerance;
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push({ x: it.transform[4], s: it.str });
    }
    const rows = [...buckets.entries()]
      .sort((a, b) => b[0] - a[0])                       // top of the page first
      .map(([y, items]) => {
        const cells = items.sort((a, b) => a.x - b.x).map((i) => ({ x: Math.round(i.x), s: i.s }));
        return { y, cells, text: cells.map((c) => c.s).join(' ').replace(/\s+/g, ' ').trim() };
      })
      .filter((r) => r.text);
    out.push({ page: n, rows });
  }
  out.numPages = doc.numPages;
  return out;
}

// ─── CLI ──────────────────────────────────────────────────────────────────────────────────────

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(url.fileURLToPath(import.meta.url));
if (isMain) {
  const argv = process.argv.slice(2);
  const file = argv.find((a) => !a.startsWith('--'));
  if (!file) {
    console.error('usage: read-pdf-rows.mjs <file.pdf> [--find=TEXT] [--page=N] [--all] [--json] [--control=N] [--tolerance=N]');
    process.exit(2);
  }
  const opt = (name, dflt) => {
    const hit = argv.find((a) => a.startsWith(`--${name}=`));
    return hit === undefined ? dflt : hit.slice(name.length + 3);
  };
  const find = opt('find', null);
  const control = Number(opt('control', 1));
  const tolerance = Number(opt('tolerance', 2));
  const wantPages = argv.filter((a) => a.startsWith('--page=')).map((a) => Number(a.slice(7)));
  const all = argv.includes('--all');
  const asJson = argv.includes('--json');

  const pages = await readPdfRows(file, { tolerance });

  // 🔴 THE POSITIVE CONTROL, ALWAYS, AND BEFORE ANYTHING ELSE.
  const ctrl = pages.find((p) => p.page === control);
  const ctrlRows = ctrl ? ctrl.rows.length : 0;
  const header = {
    file,
    pages: pages.numPages,
    control_page: control,
    control_rows: ctrlRows,
    control: ctrlRows > 0 ? 'OK' : 'NO TEXT LAYER ON THE CONTROL PAGE',
  };
  if (!asJson) {
    console.log(`file    : ${file}`);
    console.log(`pages   : ${pages.numPages}`);
    console.log(`control : page ${control} -> ${ctrlRows} rows  ${ctrlRows > 0 ? 'OK' : '🔴 NO TEXT'}`);
    if (ctrlRows > 0) console.log(`          first row: ${ctrl.rows[0].text.slice(0, 90)}`);
  }
  if (ctrlRows === 0) {
    console.error('\n🔴 The control page yielded no text, so an empty result from this document proves');
    console.error('   NOTHING about any other page — the reader cannot be trusted here. Either the PDF');
    console.error('   is a scan (render it and read it as a picture) or pdfjs could not parse it.');
    if (!asJson) process.exit(1);
  }

  const selected = all ? pages
    : wantPages.length ? pages.filter((p) => wantPages.includes(p.page))
    : find ? pages.filter((p) => p.rows.some((r) => r.text.toLowerCase().includes(find.toLowerCase())))
    : [];

  if (find && !asJson) {
    console.log(`matches : ${selected.length} page(s) contain "${find}"`);
    if (!selected.length) console.log('          ⚠ a zero here is a claim about your SEARCH TERM first. Check the control above,\n            then try a shorter or differently-cased needle before believing the document lacks it.');
  }

  if (asJson) {
    console.log(JSON.stringify({ ...header, matches: selected.length, pages: selected }, null, 2));
  } else {
    for (const p of selected) {
      console.log(`\n===== page ${p.page} (${p.rows.length} rows) =====`);
      for (const r of p.rows) {
        const hit = find && r.text.toLowerCase().includes(find.toLowerCase()) ? '  <<<' : '';
        console.log(`  [y=${String(r.y).padStart(4)}] ${r.cells.map((c) => `${c.s}@${c.x}`).join('  |  ')}${hit}`);
      }
    }
  }
}
