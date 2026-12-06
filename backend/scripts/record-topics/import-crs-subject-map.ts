#!/usr/bin/env tsx
/**
 * Write reviewed source-term decisions into essentials.record_subject_map (plan §4, design §9b), then queue the
 * federal bills carrying the changed terms so the record-topics job re-derives them from the map (no model).
 *
 *   cd backend && npx tsx scripts/record-topics/import-crs-subject-map.ts --in decisions.json \
 *       --backup data/record-topics/crs-subject-map/replaced-<date>.json            # preview
 *   ... --apply                                                                     # write
 *
 * decisions.json: an array of TermDecision (src/lib/recordTopics/subjects.ts): { subject, decision: confirm|reject,
 * subjects?, categories?, ceremonial?, none?, edited?, reviewed_by, note? }. A decision is authoritative for its term:
 * the term's existing rows are replaced. Before anything is replaced the old rows are written to --backup (required
 * with --apply), so no previous value is lost (the overwrite rule in backend/migrations/CLAUDE.md, applied here).
 *
 * Reads bill_source_subjects through its (source, subject) index only; never a whole-table read.
 */
import 'dotenv/config';
import fs from 'node:fs';
import { pool } from '../../src/lib/db.js';
import { loadSubjectList, rowsForDecision, type TermDecision } from '../../src/lib/recordTopics/subjects.js';

const argv = process.argv.slice(2);
const val = (k: string) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
const inFile = val('--in'); const backup = val('--backup'); const apply = argv.includes('--apply');
if (!inFile || (apply && !backup)) {
  console.error('usage: import-crs-subject-map.ts --in <decisions.json> [--backup <file> --apply]'); process.exit(2);
}
const { list } = loadSubjectList();
const decisions = JSON.parse(fs.readFileSync(inFile, 'utf8')) as TermDecision[];
const rows = decisions.flatMap((d) => rowsForDecision(list, d)); // throws on any bad decision before touching the db
const terms = [...new Map(decisions.map((d) => [`${d.source ?? 'crs_subject'}\u0000${d.subject}`, d])).values()];
const counts = rows.reduce<Record<string, number>>((a, r) => { const k = `${r.status}:${r.target_kind}`; a[k] = (a[k] ?? 0) + 1; return a; }, {});
console.log(`${decisions.length} decisions on ${terms.length} terms -> ${rows.length} rows`, counts);

try {
  const sources = terms.map((d) => d.source ?? 'crs_subject'); const subjects = terms.map((d) => d.subject);
  const { rows: old } = await pool.query(
    `SELECT m.* FROM essentials.record_subject_map m
       JOIN unnest($1::text[], $2::text[]) AS t(source, subject) ON t.source = m.source AND t.subject = m.subject`,
    [sources, subjects]);
  const { rows: bills } = await pool.query(
    `SELECT DISTINCT s.bill_id FROM essentials.bill_source_subjects s
       JOIN unnest($1::text[], $2::text[]) AS t(source, subject) ON t.source = s.source AND t.subject = s.subject`,
    [sources, subjects]);
  console.log(`existing rows for these terms: ${old.length}; federal bills carrying them: ${bills.length}`);
  if (!apply) { console.log('preview only; pass --backup <file> --apply to write'); process.exit(0); }

  fs.writeFileSync(backup!, JSON.stringify({ replacedAt: new Date().toISOString(), from: inFile, rows: old }, null, 2) + '\n');
  console.log(`backed up ${old.length} row(s) to ${backup}`);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      `DELETE FROM essentials.record_subject_map m USING unnest($1::text[], $2::text[]) AS t(source, subject)
        WHERE t.source = m.source AND t.subject = m.subject`, [sources, subjects]);
    await client.query(
      `INSERT INTO essentials.record_subject_map
         (source, subject, target_kind, subject_key, category_id, method, status, reviewed_by, reviewed_at, note)
       SELECT source, subject, target_kind, subject_key, category_id, method, status, reviewed_by, now(), note
         FROM jsonb_to_recordset($1::jsonb) AS r(source text, subject text, target_kind text, subject_key text,
                                                category_id uuid, method text, status text, reviewed_by text, note text)`,
      [JSON.stringify(rows)]);
    let queued = 0;
    const ids = bills.map((b) => b.bill_id);
    for (let i = 0; i < ids.length; i += 5000) {
      const r = await client.query(
        `INSERT INTO essentials.bill_topic_queue (bill_id, reason) SELECT unnest($1::uuid[]), $2 ON CONFLICT (bill_id) DO NOTHING`,
        [ids.slice(i, i + 5000), `crs-map:${new Date().toISOString().slice(0, 10)}`]);
      queued += r.rowCount ?? 0;
    }
    await client.query('COMMIT');
    console.log(`wrote ${rows.length} row(s); queued ${queued} federal bill(s) to be re-derived from the map`);
  } catch (e) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw e;
  } finally {
    client.release();
  }
} finally {
  await pool.end();
}
