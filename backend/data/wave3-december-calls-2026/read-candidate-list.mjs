#!/usr/bin/env node
// Read LA County RR/CC's "Candidate List" page AS A TABLE — one record per <tr>, fields by
// column — not as flattened text.
//
// 🔴🔴 WHY. Flattening this page with a tag-stripper and reading it in document order pairs a
//    contest heading with whatever names happen to follow it in the markup, which is NOT the
//    table's row order. Doing exactly that reported KEN CHASE, KEVIN KIM and GEORGE MICHEL
//    SAIKALI as the three candidates for SAN MARINO UNIFIED — contradicting the county's own
//    booklet, the district's roster and our data all at once. The tell was a 661 area code on a
//    626 district and the email `chase4sssd@gmail.com`, which is Sulphur Springs. Every name in
//    that reading was a real name from the real document, placed against the wrong contest.
//    Same family as the Racine PDF and the truncated-column finding in the root CLAUDE.md.
//
// Usage: node read-candidate-list.mjs <file.html> [--contest REGEX] [--json out.json]
import fs from 'node:fs';
import path from 'node:path';

const file = process.argv[2];
if (!file) { console.error('usage: read-candidate-list.mjs <file.html> [--contest REGEX] [--json out.json]'); process.exit(2); }
const ci = process.argv.indexOf('--contest');
const want = ci === -1 ? null : new RegExp(process.argv[ci + 1], 'i');
const ji = process.argv.indexOf('--json');
const jsonOut = ji === -1 ? null : process.argv[ji + 1];

const html = fs.readFileSync(file, 'utf8');
const unent = (s) => s
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"');
const cellText = (s) => unent(s.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

// header, so columns are named by the document rather than by my assumption about their order
const headers = [...html.matchAll(/<th\b[^>]*>([\s\S]*?)<\/th>/gi)].map((m) => cellText(m[1])).filter(Boolean);
const rows = [];
for (const rm of html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
  const cells = [...rm[1].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((m) => cellText(m[1]));
  if (cells.length) rows.push(cells);
}

// 🔴 CONTROLS. A parse that produced nothing, or that lost the columns, must not be allowed to
//    answer "this contest has no candidates" — the whole point of the read is counting them.
if (rows.length < 100) throw new Error(`only ${rows.length} table rows parsed — the parse failed`);
const widths = {};
for (const r of rows) widths[r.length] = (widths[r.length] || 0) + 1;
const modal = Number(Object.entries(widths).sort((a, b) => b[1] - a[1])[0][0]);
if (modal < 3) throw new Error(`the modal row has only ${modal} cells — the columns did not survive the parse`);
if (!headers.length) throw new Error('no <th> headers found — cannot name the columns from the document');

// 🔴🔴 THE DATA ROWS ARE ONE CELL WIDER THAN THE HEADER, BECAUSE THE NAME IS PRINTED TWICE —
//    cell 0 and cell 1 are the same string (a desktop and a mobile copy). Mapping headers onto
//    cells positionally without noticing puts every column one to the left, and "Office" lands
//    on "NOM File Date". That is not a crash: it reported 480 candidates across "23 contests",
//    which were 23 distinct FILING DATES, and every contest lookup then missed. ▶ Normalise the
//    row first, and assert the duplicate is really a duplicate before dropping it.
const normalise = (r) => {
  if (r.length === headers.length) return r;
  if (r.length === headers.length + 1 && r[0] === r[1]) return [r[0], ...r.slice(2)];
  return null;
};
const usable = rows.map(normalise).filter((r) => r && r.length === headers.length);
if (usable.length < rows.length - 5) {
  throw new Error(`only ${usable.length} of ${rows.length} rows could be aligned to ${headers.length} headers — the shape is not what this reader assumes`);
}

const iOffice = headers.findIndex((h) => /^office$|contest/i.test(h));
const iName = headers.findIndex((h) => /name|candidate/i.test(h));
if (iOffice === -1 || iName === -1) {
  throw new Error(`could not find an office and a name column in the headers: ${JSON.stringify(headers)}`);
}

const records = usable
  .map((r) => ({ office: r[iOffice], name: r[iName], inc: r[headers.findIndex((h) => /^INC$/i.test(h))], cells: r }))
  .filter((r) => r.office && r.name && r.office !== headers[iOffice]);

// 🔴 A SECOND CONTROL ON THE COLUMN ITSELF. The office column must look like offices, not like
//    dates — that is exactly the failure above, and it passed every other check in this file.
const dateish = records.filter((r) => /^\d{1,2}\/\d{1,2}\/\d{4}$/.test(r.office)).length;
if (dateish > records.length / 10) throw new Error(`${dateish} of ${records.length} "office" values look like dates — the column mapping is wrong`);

const byContest = new Map();
for (const r of records) {
  if (!byContest.has(r.office)) byContest.set(r.office, []);
  byContest.get(r.office).push(r);
}

console.log(`${path.basename(file)} — ${rows.length} <tr>, modal width ${modal}, ${records.length} candidate records across ${byContest.size} contests`);
console.log(`columns: ${headers.join(' | ')}`);
console.log(`office column = "${headers[iOffice]}" [${iOffice}], name column = "${headers[iName]}" [${iName}]\n`);

if (jsonOut) {
  fs.writeFileSync(jsonOut, JSON.stringify({ file, headers, contests: [...byContest].map(([k, v]) => ({ office: k, candidates: v })) }, null, 1));
  console.log(`wrote ${jsonOut}\n`);
}

if (want) {
  let n = 0;
  for (const [office, cands] of [...byContest].sort()) {
    if (!want.test(office)) continue;
    n++;
    console.log(`${office}  — ${cands.length} candidate(s)`);
    for (const c of cands) console.log(`     ${c.name}`);
  }
  console.log(`\n${n} matching contest(s)`);
}
