#!/usr/bin/env tsx
/**
 * Point a Compass topic at a subject, or stop pointing it (design §9b: a Compass change is a mapping edit).
 *
 *   cd backend && npx tsx scripts/record-topics/point-topic-at-subject.ts --topic gun-policy --subject gun-policy \
 *       --note "why" [--remove] [--apply]
 *
 * Reads no item and queues nothing: items keep their subjects; only which topics they serve changes. Prints the
 * topic's subjects before and after. Preview unless --apply. --by names who decided (default: $USER).
 */
import 'dotenv/config';
import { pool } from '../../src/lib/db.js';

const argv = process.argv.slice(2);
const val = (k: string) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
const topicKey = val('--topic'); const subjectKey = val('--subject');
const note = val('--note'); const by = val('--by') ?? process.env.USER ?? 'unknown';
const remove = argv.includes('--remove'); const apply = argv.includes('--apply');
if (!topicKey || !subjectKey || (!remove && !note)) {
  console.error('usage: point-topic-at-subject.ts --topic <topic_key> --subject <subject key> (--note "why" | --remove) [--by <name>] [--apply]');
  process.exit(2);
}
const now = async (topicId: string) => (await pool.query(
  `SELECT subject_key FROM essentials.compass_topic_subjects WHERE topic_id = $1 ORDER BY 1`, [topicId])).rows.map((r) => r.subject_key);
try {
  const t = (await pool.query(`SELECT id::text FROM inform.compass_topics WHERE topic_key = $1`, [topicKey])).rows[0];
  if (!t) { console.error(`no Compass topic ${topicKey}`); process.exit(2); }
  const s = (await pool.query(`SELECT key FROM essentials.record_subjects WHERE key = $1`, [subjectKey])).rows[0];
  if (!s) { console.error(`no subject ${subjectKey} in essentials.record_subjects`); process.exit(2); }
  console.log(`${topicKey} points at: ${(await now(t.id)).join(', ') || '(nothing)'}`);
  if (!apply) { console.log(`preview: would ${remove ? 'remove' : 'add'} ${subjectKey}; pass --apply`); process.exit(0); }
  const r = remove
    ? await pool.query(`DELETE FROM essentials.compass_topic_subjects WHERE topic_id = $1 AND subject_key = $2`, [t.id, subjectKey])
    : await pool.query(`INSERT INTO essentials.compass_topic_subjects (topic_id, subject_key, note, created_by)
                        VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING`, [t.id, subjectKey, note, by]);
  console.log(`${r.rowCount ? (remove ? 'removed' : 'added') : 'no change'}; ${topicKey} now points at: ${(await now(t.id)).join(', ') || '(nothing)'}`);
} finally {
  await pool.end();
}
