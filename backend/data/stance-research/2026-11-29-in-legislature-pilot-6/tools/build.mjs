// Build research.csv + evidence.csv rows for ONE person from a spec, cutting every snippet out of the
// cached page text (the same fetch the verifier makes) between two anchors. Exits 1 if any anchor misses
// or a snippet is under 25 words. Replaces that person's rows in both files (never appends a duplicate).
// Usage: node build.mjs <spec.mjs>
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { parse } = require('csv-parse/sync');
const { stringify } = require('csv-stringify/sync');

const BATCH = new URL('../', import.meta.url);
const cacheText = (url) => {
  const f = new URL('../2026-11-28-in-legislature-pilot/_cache/' + createHash('sha1').update(url).digest('hex').slice(0, 12) + '.txt', BATCH);
  if (!existsSync(f)) throw new Error(`not cached (fetch with page.ts first): ${url}`);
  return readFileSync(f, 'utf8');
};
const RCOLS = ['full_name', 'topic_key', 'value', 'blank_reason', 'evidence_type', 'reasoning',
  'source_url_1', 'source_url_2', 'source_url_3', 'quote_text', 'quote_deidentified', 'editor_note'];
const ECOLS = ['full_name', 'topic_key', 'source_url', 'snippet', 'snippet_index'];

const spec = (await import(new URL(process.argv[2], `file:///${process.cwd().replace(/\\/g, '/')}/`))).default;
const errors = [];
const rrows = []; const erows = [];
for (const row of spec.rows) {
  const urls = row.sources ?? [];
  rrows.push({
    full_name: spec.full_name, topic_key: row.topic_key, value: String(row.value ?? 0),
    blank_reason: row.value ? '' : row.blank_reason, evidence_type: row.value ? row.evidence_type : 'blank',
    reasoning: row.reasoning, source_url_1: urls[0] ?? '', source_url_2: urls[1] ?? '', source_url_3: urls[2] ?? '',
    quote_text: row.quote_text ?? '', quote_deidentified: row.quote_deidentified ?? '', editor_note: row.editor_note ?? '',
  });
  const idx = new Map();
  for (const ev of row.evidence ?? []) {
    let snippet;
    if (ev.literal) snippet = ev.literal;           // e.g. a canonical LegiScan line (the verifier rebuilds it)
    else {
      const text = cacheText(ev.url);
      const a = text.indexOf(ev.from);
      if (a < 0) { errors.push(`${row.topic_key}: start anchor missing on ${ev.url}: ${ev.from}`); continue; }
      const b = text.indexOf(ev.to, a);
      if (b < 0) { errors.push(`${row.topic_key}: end anchor missing on ${ev.url}: ${ev.to}`); continue; }
      snippet = text.slice(a, b + ev.to.length);
      const words = snippet.split(/\s+/).filter(Boolean).length;
      if (words < 25) errors.push(`${row.topic_key}: snippet only ${words} words on ${ev.url}`);
    }
    if (!urls.includes(ev.url)) errors.push(`${row.topic_key}: evidence url not cited by row: ${ev.url}`);
    const i = idx.get(ev.url) ?? 0; idx.set(ev.url, i + 1);
    erows.push({ full_name: spec.full_name, topic_key: row.topic_key, source_url: ev.url, snippet, snippet_index: String(i) });
  }
}
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }

const merge = (file, cols, fresh) => {
  const path = new URL(file, BATCH);
  const old = existsSync(path) ? parse(readFileSync(path, 'utf8'), { columns: true }) : [];
  const kept = old.filter((r) => r.full_name !== spec.full_name);
  writeFileSync(path, stringify([...kept, ...fresh], { header: true, columns: cols }));
  return kept.length;
};
const kr = merge('research.csv', RCOLS, rrows);
const ke = merge('evidence.csv', ECOLS, erows);
console.log(`${spec.full_name}: ${rrows.length} rows (${rrows.filter((r) => r.value !== '0').length} scored), ${erows.length} snippets; other people kept: ${kr} rows / ${ke} snippets`);
