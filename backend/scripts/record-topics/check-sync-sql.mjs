#!/usr/bin/env node
/**
 * Rolled-back check of the record-topics loader SQL against production (CA_0440 design).
 * Applies the CA_0440 body inside a transaction, runs SYNC_SOURCE_SUBJECTS on two real bills
 * three times (insert, no-op, change), checks the counts and the queue, then ROLLS BACK.
 *
 *   cd backend && npx tsx scripts/record-topics/check-sync-sql.mjs
 */
import 'dotenv/config';
import fs from 'node:fs';
import pg from 'pg';
import { SYNC_SOURCE_SUBJECTS } from '../../src/lib/recordTopics/sourceSubjects.ts';
import { TOPIC_TAGS_SQL } from '../../src/lib/recordTopics/read.ts';
import { writeClassifications } from '../../src/lib/recordTopics/job.ts';

const sql = fs.readFileSync(new URL('../../migrations/CA_0440_record_topic_tags.sql', import.meta.url), 'utf8')
  .replace(/^\s*BEGIN\s*;\s*$/m, '').replace(/^\s*COMMIT\s*;\s*$/m, '');
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
const fail = (m) => { throw new Error(m); };
try {
  await client.query('BEGIN');
  await client.query(sql);
  const { rows: bills } = await client.query(
    `SELECT id FROM essentials.legislative_bills WHERE jurisdiction = 'federal' AND external_id LIKE '119-HR-%' LIMIT 2`);
  if (bills.length !== 2) fail('need two federal bills');
  const ids = bills.map((b) => b.id);
  const run = async (rows) => (await client.query(SYNC_SOURCE_SUBJECTS, [JSON.stringify(rows), ids, ['crs_subject']])).rows[0];
  const want = [
    { bill_id: ids[0], source: 'crs_subject', subject: 'Alpha' },
    { bill_id: ids[0], source: 'crs_subject', subject: 'Beta' },
    { bill_id: ids[1], source: 'crs_subject', subject: 'Gamma' },
  ];
  const a = await run(want);
  console.log('first  ', a);
  if (a.added !== 3 || a.removed !== 0 || a.queued !== 2) fail('first run wrong');
  await client.query('DELETE FROM essentials.bill_topic_queue WHERE bill_id = ANY($1)', [ids]);
  const b = await run(want);
  console.log('repeat ', b);
  if (b.added !== 0 || b.removed !== 0 || b.queued !== 0) fail('repeat run must be a no-op');
  const c = await run([want[0]]);
  console.log('change ', c);
  if (c.added !== 0 || c.removed !== 2 || c.queued !== 2) fail('change run wrong');
  const left = (await client.query(
    'SELECT count(*)::int n FROM essentials.bill_source_subjects WHERE bill_id = ANY($1)', [ids])).rows[0].n;
  if (left !== 1) fail(`expected 1 subject left, got ${left}`);
  console.log('SYNC SQL OK');

  // Read side: published class with a topic + a category; held class; ceremonial; and a held tag that must not show.
  const { rows: [t] } = await client.query(`SELECT id AS topic_id FROM inform.compass_topics LIMIT 1`);
  const { rows: [cat] } = await client.query(`SELECT id, title FROM inform.compass_categories ORDER BY title LIMIT 1`);
  const { rows: more } = await client.query(
    `SELECT id FROM essentials.legislative_bills WHERE jurisdiction = 'federal' AND external_id LIKE '119-S-%' LIMIT 2`);
  const [pub, held] = ids; const [cer, none] = more.map((r) => r.id);
  await client.query(`INSERT INTO essentials.bill_record_class (bill_id, ceremonial, method, input_hash, status) VALUES
    ($1, false, 'model', 'h', 'published'), ($2, false, 'model', 'h', 'held'), ($3, true, 'model', 'h', 'published')`,
    [pub, held, cer]);
  await client.query(`INSERT INTO essentials.bill_topic_tags (bill_id, topic_id, category_id, method, status) VALUES
    ($1, $2, NULL, 'model', 'published'), ($1, NULL, $3, 'model', 'published'), ($4, $2, NULL, 'model', 'held')`,
    [pub, t.topic_id, cat.id, held]);
  const got = Object.fromEntries((await client.query(TOPIC_TAGS_SQL, [[pub, held, cer, none]])).rows.map((r) => [r.bill_id, r.tags]));
  console.log('read   ', got);
  if (JSON.stringify(got[pub]) !== JSON.stringify([t.topic_id, cat.title])) fail('published tags wrong');
  if (held in got || none in got) fail('held or unclassified bill must be absent (null)');
  if (JSON.stringify(got[cer]) !== '[]') fail('ceremonial must be []');
  console.log('READ SQL OK');

  // Write side: re-deriving `pub` replaces its model rows, keeps a manual row, and a manual 'suppressed' blocks a tag.
  const { rows: [t2] } = await client.query(`SELECT id FROM inform.compass_topics WHERE id <> $1 LIMIT 1`, [t.topic_id]);
  await client.query(`INSERT INTO essentials.bill_topic_tags (bill_id, topic_id, method, status) VALUES ($1, $2, 'manual', 'suppressed')`,
    [pub, t2.id]);
  await client.query(`INSERT INTO essentials.bill_topic_queue (bill_id, reason) VALUES ($1, 'check') ON CONFLICT DO NOTHING`, [pub]);
  await writeClassifications(client, [{
    billId: pub, tags: { ceremonial: false, topicIds: [t2.id], categoryIds: [] }, method: 'model', model: 'm',
    promptVersion: 'p', hash: 'h2', status: 'published',
  }], [pub]);
  const rowsNow = (await client.query(
    `SELECT topic_id::text, category_id::text, method, status FROM essentials.bill_topic_tags WHERE bill_id = $1 ORDER BY method`, [pub])).rows;
  console.log('write  ', rowsNow);
  if (rowsNow.length !== 1 || rowsNow[0].method !== 'manual') fail('model rows must be replaced and the manual suppression kept');
  const k = (await client.query(`SELECT input_hash FROM essentials.bill_record_class WHERE bill_id = $1`, [pub])).rows[0];
  if (k.input_hash !== 'h2') fail('class row not updated');
  const q = (await client.query(`SELECT count(*)::int n FROM essentials.bill_topic_queue WHERE bill_id = $1`, [pub])).rows[0].n;
  if (q !== 0) fail('bill not dequeued');
  if ((await client.query(TOPIC_TAGS_SQL, [[pub]])).rows[0].tags.length !== 0) fail('a suppressed tag must not be served');
  console.log('WRITE SQL OK');
} finally {
  await client.query('ROLLBACK');
  const gone = (await client.query(`SELECT to_regclass('essentials.bill_topic_queue') AS t`)).rows[0].t;
  console.log('rolled back; queue table now:', gone);
  await client.end();
}
