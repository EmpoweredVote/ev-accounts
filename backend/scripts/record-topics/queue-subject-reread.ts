#!/usr/bin/env tsx
/**
 * Queue the items that reached a category alone for re-reading with the subject list (plan §5.2, design §9b).
 *
 *   cd backend && npx tsx scripts/record-topics/queue-subject-reread.ts            # preview: counts only
 *   cd backend && npx tsx scripts/record-topics/queue-subject-reread.ts --apply    # write the queue rows
 *
 * An item qualifies when every subject-tag row it has is an Other box (no subject), none of them is manual, and it is
 * not a federal bill (federal items are never model-coded; they get subjects from the source-term mapping, plan §4).
 * Items with a carried subject keep it and are not re-read (the evaluation's design). Ceremonial and "nothing fits"
 * items have no tag rows and are not touched.
 *
 * Reads essentials.bill_subject_tags (a few hundred thousand rows) and joins legislative_bills by primary key only:
 * no whole-table read of a big table (root CLAUDE.md). Writes only essentials.bill_topic_queue, reason
 * 'reread:subject-list-v1'; then run scripts/record-topics/run.ts on the logged-in machine.
 */
import 'dotenv/config';
import { pool } from '../../src/lib/db.js';

const apply = process.argv.includes('--apply');
const REASON = 'reread:subject-list-v1'; // `reread:` forces a re-read (job.ts)

const SELECT = `
  WITH other_only AS (
    SELECT t.bill_id
      FROM essentials.bill_subject_tags t
     GROUP BY t.bill_id
    HAVING bool_and(t.subject_key IS NULL) AND bool_and(t.method <> 'manual'))
  SELECT b.id, b.jurisdiction
    FROM other_only o
    JOIN essentials.legislative_bills b ON b.id = o.bill_id
   WHERE b.source IS DISTINCT FROM 'congress'`;

try {
  const { rows } = await pool.query(SELECT);
  const level = (j: string) => (/^(place|county|ocd-division):/.test(j) || /-[a-z]{2}$/.test(j) ? 'council' : 'state');
  const by = new Map<string, number>();
  for (const r of rows) by.set(level(r.jurisdiction ?? ''), (by.get(level(r.jurisdiction ?? '')) ?? 0) + 1);
  console.log(`items reaching a category alone (not federal, no manual row): ${rows.length}`);
  for (const [k, v] of by) console.log(`  ${k}: ${v}`);
  if (!apply) { console.log('preview only; pass --apply to queue them'); process.exit(0); }
  let queued = 0;
  for (let i = 0; i < rows.length; i += 5000) {
    const ids = rows.slice(i, i + 5000).map((r) => r.id);
    const res = await pool.query(
      `INSERT INTO essentials.bill_topic_queue (bill_id, reason)
       SELECT unnest($1::uuid[]), $2 ON CONFLICT (bill_id) DO NOTHING`, [ids, REASON]);
    queued += res.rowCount ?? 0;
  }
  console.log(`queued ${queued} (${rows.length - queued} were already queued), reason ${REASON}`);
} finally {
  await pool.end();
}
