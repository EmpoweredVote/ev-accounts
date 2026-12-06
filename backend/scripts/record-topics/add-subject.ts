#!/usr/bin/env tsx
/**
 * Add a subject to the database and queue for re-reading only the items it is carved from (plan §6, design §9b).
 *
 *   cd backend && npx tsx scripts/record-topics/add-subject.ts --key short-term-rentals \
 *       --from 'OTHER:Economic Policy and Labor' --from residential-zoning            # preview
 *   ... --apply                                                                            # write
 *
 * The list file is the source: add the subject to data/record-topics/subjects/make_subjects.py, regenerate
 * subject-list.json (and the migration drafts), and merge, BEFORE running this. The script refuses a key the file
 * does not hold. It then:
 *   1. inserts the subject into essentials.record_subjects from the file (idempotent; an existing row must agree);
 *   2. queues every non-federal item carrying any --from label with reason `reread:subject-added:<key>`, which makes
 *      the record-topics job read it again although its input_hash is unchanged (job.ts).
 * A subject is never split or removed (the table's trigger refuses it), so --from names labels to carve FROM, which
 * keep their meaning. Federal items are never model-coded: a federal item under a --from label gets the new subject
 * only through a record_subject_map change (propose-crs-subject-map.ts, import-crs-subject-map.ts); their count is
 * printed so nothing is left silently.
 *
 * Reads bill_subject_tags by its indexes and legislative_bills by primary key only (root CLAUDE.md big-table rule).
 */
import 'dotenv/config';
import { pool } from '../../src/lib/db.js';
import { loadSubjectList, parseLabels } from '../../src/lib/recordTopics/subjects.js';

const argv = process.argv.slice(2);
const val = (k: string) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
const froms = argv.flatMap((a, i) => (a === '--from' ? [argv[i + 1]] : []));
const key = val('--key');
const apply = argv.includes('--apply');
if (!key || !froms.length) {
  console.error("usage: add-subject.ts --key <subject-key> --from <subject-key | 'OTHER:<category title>'> [...] [--apply]");
  process.exit(2);
}

const { list } = loadSubjectList();
const subject = list.subjects.find((s) => s.key === key);
if (!subject) { console.error(`${key} is not in subject-list.json: add it there, regenerate and merge first`); process.exit(2); }
const labels = parseLabels(list, froms);
if (labels.unknown.length) { console.error(`unknown --from label(s): ${labels.unknown.join(', ')}`); process.exit(2); }
if (labels.subjectKeys.includes(key)) { console.error('--from must not name the new subject itself'); process.exit(2); }

const REASON = `reread:subject-added:${key}`;
try {
  const { rows: existing } = await pool.query(
    `SELECT key, label, category_id::text FROM essentials.record_subjects WHERE key = $1`, [key]);
  if (existing.length && existing[0].category_id !== subject.category_id) {
    console.error(`${key} exists in the database under another category; a subject never changes category`); process.exit(1);
  }
  const { rows: items } = await pool.query(
    `SELECT DISTINCT t.bill_id, b.source
       FROM essentials.bill_subject_tags t
       JOIN essentials.legislative_bills b ON b.id = t.bill_id
      WHERE t.subject_key = ANY($1::text[]) OR t.category_id = ANY($2::uuid[])`,
    [labels.subjectKeys, labels.categoryIds]);
  const toQueue = items.filter((r) => r.source !== 'congress').map((r) => r.bill_id as string);
  const federal = items.length - toQueue.length;
  console.log(`subject ${key} (${subject.label}, ${subject.category}): ${existing.length ? 'already in the database' : 'not yet in the database'}`);
  console.log(`items under ${froms.join(', ')}: ${items.length}; to re-read: ${toQueue.length}; federal (map change instead): ${federal}`);
  if (!apply) { console.log('preview only; pass --apply to insert the subject and queue the items'); process.exit(0); }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      `INSERT INTO essentials.record_subjects (key, label, category_id, include, not_this, origin, list_version)
       VALUES ($1, $2, $3::uuid, $4, $5, $6, $7) ON CONFLICT (key) DO NOTHING`,
      [subject.key, subject.label, subject.category_id, subject.include, subject.not_this, subject.origin, list.version]);
    let queued = 0;
    for (let i = 0; i < toQueue.length; i += 5000) {
      // A queued row keeps its first reason; an item already queued for another reason is read anyway.
      const r = await client.query(
        `INSERT INTO essentials.bill_topic_queue (bill_id, reason) SELECT unnest($1::uuid[]), $2
         ON CONFLICT (bill_id) DO UPDATE SET reason = EXCLUDED.reason
           WHERE essentials.bill_topic_queue.reason NOT LIKE 'reread:%'`,
        [toQueue.slice(i, i + 5000), REASON]);
      queued += r.rowCount ?? 0;
    }
    await client.query('COMMIT');
    console.log(`inserted ${key}; queued ${queued} item(s) with reason ${REASON}. Run scripts/record-topics/run.ts next.`);
  } catch (e) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw e;
  } finally {
    client.release();
  }
} finally {
  await pool.end();
}
