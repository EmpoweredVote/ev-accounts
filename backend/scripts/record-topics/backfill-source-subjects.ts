#!/usr/bin/env tsx
/**
 * One-time backfill of record-topic inputs (design §8, steps 1–2). Resumable and idempotent: it brings stored
 * subjects in line with the source, fills only EMPTY summaries, and queues any bill whose inputs changed.
 * Writes nothing without --apply.
 *
 *   cd backend
 *   npx tsx scripts/record-topics/backfill-source-subjects.ts --federal [--apply] [--after <uuid>]
 *   npx tsx scripts/record-topics/backfill-source-subjects.ts --state <cache-dir> [--apply] [--only IN,OH]
 *
 * --federal  Copies legislative_bills.topic_tags (source 'congress') into bill_source_subjects. The first tag is the
 *            CRS policy area when it is one of the seeded 34 (record_subject_map), the rest are CRS subjects. Reads
 *            the table in primary-key batches (one pass, off-peak; design §3). ⚠ The legacy column kept at most 10
 *            tags, so a bill with more CRS subjects is short of some until federal-bills next reloads its Congress.
 * --state    Reads a local LegiScan dataset cache (<dir>/<ST>-<session>/<ST>/<session name>/bill/*.json), the same
 *            files the weekly job loads, so no LegiScan call is made. Stores subjects and fills empty summaries
 *            with the bill's description, for bills we already hold (matched on external_id legiscan-<bill_id>).
 *            A bill in a dataset newer than the cache gets its inputs on the next weekly legiscan run that sees it.
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { pool } from '../../src/lib/db.js';
import { jurisdictionFor } from '../../src/lib/legiscan/helpers.js';
import {
  cleanSubject, legiscanSubjectRows, queueBills, syncSourceSubjects, type SourceSubjectRow,
} from '../../src/lib/recordTopics/sourceSubjects.js';

const args = process.argv.slice(2);
const flag = (name: string) => args.includes(name);
const value = (name: string) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const apply = flag('--apply');
const BATCH = 2000;

/** In --apply mode, a real transaction; otherwise one that is rolled back, so counts are exact and nothing stays. */
async function inTx<T>(fn: (c: { query: (t: string, p?: unknown[]) => Promise<any> }) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const out = await fn(client);
    await client.query(apply ? 'COMMIT' : 'ROLLBACK');
    return out;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}

async function federal(): Promise<void> {
  const { rows: pa } = await pool.query(
    `SELECT subject FROM essentials.record_subject_map WHERE source = 'crs_policy_area' AND status = 'confirmed'`);
  const policyAreas = new Set(pa.map((r) => r.subject as string));
  if (policyAreas.size !== 34) throw new Error(`expected the 34 seeded CRS policy areas, found ${policyAreas.size} (is CA_0440 applied?)`);
  let after = value('--after') ?? '00000000-0000-0000-0000-000000000000';
  let bills = 0, added = 0, removed = 0, queued = 0, noPolicyArea = 0;
  for (;;) {
    const { rows } = await pool.query(
      `SELECT id, topic_tags FROM essentials.legislative_bills
        WHERE id > $1::uuid AND source = 'congress' ORDER BY id LIMIT ${BATCH}`, [after]);
    if (!rows.length) break;
    after = rows[rows.length - 1].id;
    const subjectRows: SourceSubjectRow[] = [];
    for (const r of rows) {
      const tags = ((r.topic_tags ?? []) as string[]).map(cleanSubject).filter(Boolean);
      tags.forEach((t, i) => {
        const isPa = i === 0 && policyAreas.has(t);
        subjectRows.push({ billId: r.id, source: isPa ? 'crs_policy_area' : 'crs_subject', subject: t });
      });
      if (!tags.length || !policyAreas.has(tags[0])) noPolicyArea++;
    }
    const res = await inTx((c) => syncSourceSubjects(c, rows.map((r) => r.id), ['crs_policy_area', 'crs_subject'], subjectRows));
    bills += rows.length; added += res.added; removed += res.removed; queued += res.queued;
    console.log(`federal: ${bills} bills, +${added} −${removed} subjects, ${queued} queued, ${noPolicyArea} with no policy area; last ${after}`);
  }
  console.log(`${apply ? 'APPLIED' : 'DRY RUN (rolled back)'} federal: ${bills} bills, ${added} subjects added, ${removed} removed, ${queued} queued`);
}

function* cachedBills(dir: string, only: Set<string> | null): Generator<{ state: string; files: string[] }> {
  for (const ds of fs.readdirSync(dir).sort()) {
    const state = ds.split('-')[0];
    if (!/^[A-Z]{2}$/.test(state) || state === 'US' || (only && !only.has(state))) continue;
    const stDir = path.join(dir, ds, state);
    if (!fs.existsSync(stDir)) continue;
    for (const session of fs.readdirSync(stDir)) {
      const billDir = path.join(stDir, session, 'bill');
      if (!fs.existsSync(billDir)) continue;
      yield { state, files: fs.readdirSync(billDir).filter((f) => f.endsWith('.json')).map((f) => path.join(billDir, f)) };
    }
  }
}

async function state(dir: string): Promise<void> {
  const only = value('--only') ? new Set(value('--only')!.split(',').map((s) => s.trim().toUpperCase())) : null;
  let seen = 0, matched = 0, added = 0, removed = 0, filled = 0, queued = 0;
  for (const { state: st, files } of cachedBills(dir, only)) {
    const jurisdiction = jurisdictionFor(st);
    for (let i = 0; i < files.length; i += BATCH) {
      const parsed = files.slice(i, i + BATCH).map((f) => JSON.parse(fs.readFileSync(f, 'utf8')).bill);
      seen += parsed.length;
      const { rows } = await pool.query(
        `SELECT id, external_id, coalesce(summary, '') = '' AS no_summary FROM essentials.legislative_bills
          WHERE jurisdiction = $1 AND external_id = ANY($2::text[])`,
        [jurisdiction, parsed.map((b) => `legiscan-${b.bill_id}`)]);
      const ours = new Map(rows.map((r) => [r.external_id as string, r]));
      const ids: string[] = [];
      const subjectRows: SourceSubjectRow[] = [];
      const fills: Array<[string, string]> = [];
      for (const b of parsed) {
        const row = ours.get(`legiscan-${b.bill_id}`);
        if (!row) continue;
        ids.push(row.id);
        subjectRows.push(...legiscanSubjectRows(row.id, b));
        const desc = typeof b.description === 'string' ? b.description.trim() : '';
        if (row.no_summary && desc) fills.push([row.id, desc]);
      }
      if (!ids.length) continue;
      matched += ids.length;
      const res = await inTx(async (c) => {
        const s = await syncSourceSubjects(c, ids, ['legiscan'], subjectRows);
        let f = 0, q = 0;
        if (fills.length) {
          // A fill of an EMPTY summary only: nothing is overwritten, so no old value needs recording.
          const upd = await c.query(
            `UPDATE essentials.legislative_bills b SET summary = v.summary
               FROM jsonb_to_recordset($1::jsonb) AS v(id uuid, summary text)
              WHERE b.id = v.id AND coalesce(b.summary, '') = '' RETURNING b.id`,
            [JSON.stringify(fills.map(([id, summary]) => ({ id, summary })))]);
          f = upd.rows.length;
          q = await queueBills(c, upd.rows.map((r: any) => r.id), 'summary');
        }
        return { ...s, filled: f, queued: s.queued + q };
      });
      added += res.added; removed += res.removed; filled += res.filled; queued += res.queued;
    }
    console.log(`state ${st}: ${seen} cached bills read, ${matched} ours, +${added} −${removed} subjects, ${filled} summaries filled, ${queued} queued`);
  }
  console.log(`${apply ? 'APPLIED' : 'DRY RUN (rolled back)'} state: ${seen} read, ${matched} matched, ${added} subjects added, `
    + `${removed} removed, ${filled} summaries filled, ${queued} queued`);
  if (seen > 0 && matched === 0) throw new Error('read bills but matched none of ours: wrong cache dir or jurisdiction key');
}

try {
  if (flag('--federal')) await federal();
  else if (value('--state')) await state(value('--state')!);
  else { console.error('usage: --federal | --state <cache-dir>  [--apply]'); process.exitCode = 2; }
} finally {
  await pool.end();
}
