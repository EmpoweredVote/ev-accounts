#!/usr/bin/env tsx
/**
 * Queue federal bills to be coded by the model (ruling 2026-12-01, option B of
 * data/record-topics/subjects/checks/2026-12-federal-map/test.md). Federal bills were tagged from the CRS term map
 * ('subject_map' and 'carried' rows); the job now sends them to the model instead, reading title and summary only.
 *
 *   cd backend && npx tsx scripts/record-topics/queue-federal-model.ts                       # preview: count only
 *   cd backend && npx tsx scripts/record-topics/queue-federal-model.ts --ids-from <sample.json> --apply   # a pilot
 *   cd backend && npx tsx scripts/record-topics/queue-federal-model.ts --apply               # every federal bill
 *
 * Writes only essentials.bill_topic_queue, reason 'reread:federal-model-2026-12' (`reread:` forces a re-read).
 * Then code them on the logged-in machine: scripts/record-topics/run-until.sh, with RECORD_TOPICS_JURISDICTIONS=federal.
 * Reads legislative_bills on `source` once (≈400k rows, ~174k federal); no aggregate over a big table.
 */
import 'dotenv/config';
import fs from 'node:fs';
import { pool } from '../../src/lib/db.js';

const args = process.argv.slice(2);
const apply = args.includes('--apply');
const idsFrom = args.includes('--ids-from') ? args[args.indexOf('--ids-from') + 1] : null;
const REASON = 'reread:federal-model-2026-12';

let ids: string[];
if (idsFrom) {
  const want = (JSON.parse(fs.readFileSync(idsFrom, 'utf8')).bills as Array<{ bill_id: string }>).map((b) => b.bill_id);
  const { rows } = await pool.query<{ id: string }>(
    `SELECT id::text FROM essentials.legislative_bills WHERE id = ANY($1::uuid[]) AND source = 'congress'`, [want]);
  ids = rows.map((r) => r.id);
  if (ids.length !== want.length) throw new Error(`${want.length - ids.length} of the ids are not federal bills`);
} else {
  const { rows } = await pool.query<{ id: string }>(
    `SELECT id::text FROM essentials.legislative_bills WHERE source = 'congress' ORDER BY id`);
  ids = rows.map((r) => r.id);
}
console.log(`${ids.length} federal bills ${apply ? 'to queue' : '(preview; pass --apply to queue them)'}`);
if (apply) {
  let queued = 0;
  for (let i = 0; i < ids.length; i += 5000) {
    const r = await pool.query(
      `INSERT INTO essentials.bill_topic_queue (bill_id, reason) SELECT unnest($1::uuid[]), $2
       ON CONFLICT (bill_id) DO UPDATE SET reason = EXCLUDED.reason`, [ids.slice(i, i + 5000), REASON]);
    queued += r.rowCount ?? 0;
  }
  console.log(`queued ${queued}`);
}
await pool.end();
