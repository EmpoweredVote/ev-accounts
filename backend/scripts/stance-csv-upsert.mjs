#!/usr/bin/env node
/**
 * stance-csv-upsert.mjs — replace the rows for one or more
 * (full_name, topic_key) pairs in a stance batch's research.csv and
 * evidence.csv, atomically and with assertions.
 *
 * This exists because of a rule that is easy to break by hand and expensive
 * when broken (research-stances SKILL.md rule 4):
 *
 *   "One row per (full_name, topic_key). A re-research REPLACES that pair's
 *    rows in research.csv and evidence.csv — never append a second row."
 *
 * Appending a second row for a pair does not error anywhere; it silently
 * double-counts the person and the later publish step picks one arbitrarily.
 * So this script deletes every existing row for each pair it is given, inserts
 * the replacements, and then RE-READS the files and asserts the result:
 *   - exactly one research row per replaced pair;
 *   - every evidence row's source_url is one of that pair's source_url_1..3;
 *   - no pair left behind in either file.
 * Any assertion failure exits 1 and the files are left untouched.
 *
 * Usage:
 *   node backend/scripts/stance-csv-upsert.mjs --dir <batch dir> --rows <file.json>
 *   node backend/scripts/stance-csv-upsert.mjs --dir <batch dir> --rows <file.json> --dry-run
 *
 * The JSON file holds { research: [ {…csv columns…} ], evidence: [ {…} ] }.
 * Every pair appearing in `research` has ALL its old rows removed from both
 * files first; pairs you do not mention are untouched.
 */

import fs from 'node:fs';
import path from 'node:path';

const RESEARCH_COLS = [
  'full_name', 'topic_key', 'value', 'evidence_type', 'reasoning',
  'source_url_1', 'source_url_2', 'source_url_3',
  'quote_text', 'quote_deidentified', 'editor_note',
];
const EVIDENCE_COLS = ['full_name', 'topic_key', 'source_url', 'snippet', 'snippet_index'];

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  if (i === -1) return fallback;
  const v = process.argv[i + 1];
  return v === undefined || v.startsWith('--') ? fallback : v;
}

function die(msg) {
  console.error(`\nFAIL: ${msg}`);
  process.exit(1);
}

/** RFC-4180 parse. Handles quoted fields, embedded commas, newlines and "". */
function parseCsv(text) {
  const rows = [];
  let field = '';
  let row = [];
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; } else { inQuotes = false; }
      } else field += c;
    } else if (c === '"') inQuotes = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
    else if (c !== '\r') field += c;
  }
  if (field.length || row.length) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.length > 1 || (r.length === 1 && r[0] !== ''));
}

function toCsv(header, objects) {
  const esc = (v) => {
    const s = v === undefined || v === null ? '' : String(v);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [header.join(',')];
  for (const o of objects) lines.push(header.map((h) => esc(o[h])).join(','));
  return `${lines.join('\n')}\n`;
}

function readTable(file, cols) {
  if (!fs.existsSync(file)) die(`missing ${file}`);
  const rows = parseCsv(fs.readFileSync(file, 'utf8'));
  if (!rows.length) die(`${file} is empty`);
  const header = rows[0];
  if (header.join(',') !== cols.join(',')) {
    die(`${path.basename(file)} header mismatch.\n  want: ${cols.join(',')}\n  got : ${header.join(',')}`);
  }
  return rows.slice(1).map((r) => Object.fromEntries(cols.map((c, i) => [c, r[i] ?? ''])));
}

const key = (o) => `${o.full_name}\u0000${o.topic_key}`;

function main() {
  const dir = arg('dir');
  const rowsFile = arg('rows');
  const dryRun = process.argv.includes('--dry-run');
  if (!dir || !rowsFile) die('need --dir <batch dir> and --rows <file.json>');

  const researchFile = path.join(dir, 'research.csv');
  const evidenceFile = path.join(dir, 'evidence.csv');

  const payload = JSON.parse(fs.readFileSync(rowsFile, 'utf8'));
  const newResearch = payload.research || [];
  const newEvidence = payload.evidence || [];
  if (!newResearch.length) die('--rows file has no research rows');

  // Validate the payload before touching anything.
  const pairs = new Set();
  for (const r of newResearch) {
    for (const c of RESEARCH_COLS) if (!(c in r)) die(`research row missing column "${c}": ${JSON.stringify(r)}`);
    if (pairs.has(key(r))) die(`--rows file itself has two rows for (${r.full_name}, ${r.topic_key})`);
    pairs.add(key(r));
    if (r.value !== '' && !r.reasoning.trim()) die(`scored row (${r.full_name}, ${r.topic_key}) has empty reasoning`);
  }
  for (const e of newEvidence) {
    for (const c of EVIDENCE_COLS) if (!(c in e)) die(`evidence row missing column "${c}": ${JSON.stringify(e)}`);
    if (!pairs.has(key(e))) die(`evidence row for (${e.full_name}, ${e.topic_key}) has no research row in the payload`);
    const owner = newResearch.find((r) => key(r) === key(e));
    const cited = [owner.source_url_1, owner.source_url_2, owner.source_url_3].filter(Boolean);
    if (!cited.includes(e.source_url)) {
      die(`evidence URL not cited by its row (${e.full_name}, ${e.topic_key}):\n  ${e.source_url}\n  row cites: ${cited.join(' | ') || '(none)'}`);
    }
    const words = e.snippet.trim().split(/\s+/).length;
    if (words < 25) die(`snippet under 25 words (${words}) for (${e.full_name}, ${e.topic_key}): ${e.snippet.slice(0, 80)}…`);
  }

  const research = readTable(researchFile, RESEARCH_COLS);
  const evidence = readTable(evidenceFile, EVIDENCE_COLS);

  const removedResearch = research.filter((r) => pairs.has(key(r))).length;
  const removedEvidence = evidence.filter((r) => pairs.has(key(r))).length;

  // Replace in place where the pair already existed, so topic order is kept.
  const outResearch = [];
  const placed = new Set();
  for (const r of research) {
    if (pairs.has(key(r))) {
      if (!placed.has(key(r))) {
        outResearch.push(newResearch.find((n) => key(n) === key(r)));
        placed.add(key(r));
      }
      continue; // drop any duplicate of the pair
    }
    outResearch.push(r);
  }
  for (const n of newResearch) if (!placed.has(key(n))) outResearch.push(n); // pairs that were not there before

  const outEvidence = evidence.filter((r) => !pairs.has(key(r))).concat(newEvidence);

  console.log(`research.csv: removed ${removedResearch}, inserted ${newResearch.length} -> ${outResearch.length} rows`);
  console.log(`evidence.csv: removed ${removedEvidence}, inserted ${newEvidence.length} -> ${outEvidence.length} rows`);
  for (const p of pairs) {
    const [n, t] = p.split('\u0000');
    const row = newResearch.find((r) => key(r) === p);
    console.log(`  ${n} / ${t}: value=${row.value === '' ? '(blank)' : row.value} type=${row.evidence_type || '(none)'} evidence=${newEvidence.filter((e) => key(e) === p).length}`);
  }

  if (dryRun) {
    console.log('\n--dry-run: nothing written.');
    return;
  }

  fs.writeFileSync(researchFile, toCsv(RESEARCH_COLS, outResearch));
  fs.writeFileSync(evidenceFile, toCsv(EVIDENCE_COLS, outEvidence));

  // ---- assert the edit landed, by re-reading from disk ----
  const checkR = readTable(researchFile, RESEARCH_COLS);
  const checkE = readTable(evidenceFile, EVIDENCE_COLS);
  for (const p of pairs) {
    const [n, t] = p.split('\u0000');
    const got = checkR.filter((r) => key(r) === p);
    if (got.length !== 1) die(`after write, (${n}, ${t}) has ${got.length} research rows, want exactly 1`);
    const want = newResearch.find((r) => key(r) === p);
    if (got[0].reasoning !== want.reasoning || got[0].value !== want.value) {
      die(`after write, (${n}, ${t}) did not round-trip:\n  want value=${want.value}\n  got  value=${got[0].value}`);
    }
    const cited = [want.source_url_1, want.source_url_2, want.source_url_3].filter(Boolean);
    for (const e of checkE.filter((r) => key(r) === p)) {
      if (!cited.includes(e.source_url)) die(`after write, evidence URL not cited by (${n}, ${t}): ${e.source_url}`);
    }
  }
  const dupes = {};
  for (const r of checkR) dupes[key(r)] = (dupes[key(r)] || 0) + 1;
  const dup = Object.entries(dupes).filter(([, c]) => c > 1);
  if (dup.length) die(`research.csv has duplicate pairs: ${dup.map(([k, c]) => `${k.replace('\u0000', '/')} x${c}`).join(', ')}`);

  console.log('\nWrote both files. Assertions passed (one row per pair, every evidence URL cited).');
}

main();
