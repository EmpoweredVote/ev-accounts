#!/usr/bin/env node
// Read LA County RR/CC's "List of Offices to be Filled" booklet BY TEXT POSITION.
//
// 🔴 WHY GEOMETRY AND NOT `pdftotext`. `CC_0456` used this booklet for Crescenta Valley and
//    recorded that `pdftotext -layout` INTERLEAVES ITS COLUMNS ACROSS ADJACENT DISTRICTS, so a
//    name read off it can belong to the district above or below. The booklet's value here is
//    exactly its OFFICEHOLDER column — the sitting member of each seat up for election — so a
//    column that drifts by one row is the whole defect, and it produces real names from the real
//    document in the wrong places. Same family as the Racine PDF (root CLAUDE.md), and the fix is
//    the same: cluster runs by y, read each row left-to-right by x.
//
// Usage: node read-offices-booklet.mjs <file.pdf> [--grep REGEX] [--json out.json]
//                                       [--min-pages N] [--expect REGEX ...]
//
// ⚠ THE CONTROLS ARE PARAMETERS, NOT CONSTANTS, BECAUSE THE SAME READER IS USED ON TWO
//   DOCUMENTS. The booklet is 15 pages and says "OFFICES TO BE FILLED"; the canceled-elections
//   list is 4 pages and says something else. Defaulting to the booklet's controls and then
//   deleting them to read the other file would leave the second read with no control at all.
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
const require = createRequire(path.join(process.cwd(), 'package.json'));
const pdfjs = require('pdfjs-dist/legacy/build/pdf.mjs');

const file = process.argv[2];
if (!file) { console.error('usage: read-offices-booklet.mjs <file.pdf> [--grep REGEX] [--json out.json]'); process.exit(2); }
const gi = process.argv.indexOf('--grep');
const grep = gi === -1 ? null : new RegExp(process.argv[gi + 1], 'i');
const ji = process.argv.indexOf('--json');
const jsonOut = ji === -1 ? null : process.argv[ji + 1];
const mi = process.argv.indexOf('--min-pages');
const MIN_PAGES = mi === -1 ? 5 : Number(process.argv[mi + 1]);
// every --expect REGEX must appear in the extracted text, or the parse proved nothing
const EXPECT = process.argv.reduce((a, v, i) => (v === '--expect' ? [...a, process.argv[i + 1]] : a), [])
  .map((r) => new RegExp(r, 'i'));
if (!EXPECT.length) EXPECT.push(/OFFICES?\s+TO\s+BE\s+FILLED/i, /NOVEMBER\s+3,?\s+2026/i);

const Y_TOL = 3;   // points; a printed row's glyphs share a baseline within this

const doc = await pdfjs.getDocument({ data: new Uint8Array(readFileSync(file)), useSystemFonts: true }).promise;
const pages = [];
for (let p = 1; p <= doc.numPages; p++) {
  const page = await doc.getPage(p);
  const content = await page.getTextContent();
  const runs = content.items
    .filter((i) => i.str && i.str.trim())
    .map((i) => ({ x: i.transform[4], y: i.transform[5], s: i.str.replace(/\s+/g, ' ').trim() }));
  // cluster into rows on y, then order each row left-to-right on x
  const rows = [];
  for (const r of runs.sort((a, b) => b.y - a.y || a.x - b.x)) {
    const last = rows[rows.length - 1];
    if (last && Math.abs(last.y - r.y) <= Y_TOL) { last.runs.push(r); last.y = (last.y + r.y) / 2; }
    else rows.push({ y: r.y, runs: [r] });
  }
  pages.push({ page: p, rows: rows.map((rw) => ({ y: Math.round(rw.y),
    cells: rw.runs.sort((a, b) => a.x - b.x).map((r) => ({ x: Math.round(r.x), s: r.s })) })) });
}

// 🔴 A POSITIVE CONTROL BEFORE ANY "NOT IN THE BOOKLET" IS BELIEVED. If the reader produced no
//    rows, or the document is not the one we think, every absence below would be vacuous.
const allText = pages.flatMap((p) => p.rows.map((r) => r.cells.map((c) => c.s).join(' '))).join('\n');
if (pages.length < MIN_PAGES) throw new Error(`only ${pages.length} pages parsed, expected at least ${MIN_PAGES} — wrong document, or the parse produced nothing`);
for (const re of EXPECT) {
  if (!re.test(allText)) throw new Error(`the extracted text does not match ${re} — wrong document, or the parse produced nothing, and every absence below would be vacuous`);
}

if (jsonOut) { writeFileSync(jsonOut, JSON.stringify({ file, pages: doc.numPages, rows: pages }, null, 1)); console.log(`wrote ${jsonOut}`); }

console.log(`${path.basename(file)} — ${doc.numPages} pages, ${pages.reduce((a, p) => a + p.rows.length, 0)} printed rows`);
if (grep) {
  let hits = 0;
  for (const p of pages) {
    for (let i = 0; i < p.rows.length; i++) {
      const line = p.rows[i].cells.map((c) => c.s).join('  |  ');
      if (!grep.test(line)) continue;
      hits++;
      console.log(`\n── p${p.page} y${p.rows[i].y}`);
      for (let k = Math.max(0, i - 2); k < Math.min(p.rows.length, i + 12); k++) {
        const mark = k === i ? '>>' : '  ';
        console.log(`${mark} y${String(p.rows[k].y).padStart(4)}  ` + p.rows[k].cells.map((c) => `x${c.x}:${c.s}`).join('  |  '));
      }
    }
  }
  console.log(`\n${hits} matching row(s)`);
}
