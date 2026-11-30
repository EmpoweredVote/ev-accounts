#!/usr/bin/env tsx
/**
 * Save judgements on whether a vote on an item bears on a Compass question at one topic version (plan §7).
 *
 *   cd backend && npx tsx scripts/record-topics/save-question-links.ts --in verdicts.json [--replace] [--apply]
 *
 * verdicts.json: [{ bill_id, topic_key, topic_version, verdict: "speaks" | "does_not", reason, method: "model" |
 * "manual", model? }]. One row per (item, topic, version) in essentials.bill_question_links, shared by every
 * politician who voted on the item. An existing row is kept unless --replace (then its old value is printed first).
 *
 * 🔴 A link is a lead for stance research, never itself evidence for a chair: the researcher reads and cites the
 * item (spec §10, risk 3). Preview unless --apply.
 */
import 'dotenv/config';
import fs from 'node:fs';
import { pool } from '../../src/lib/db.js';

const argv = process.argv.slice(2);
const val = (k: string) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
const inFile = val('--in'); const replace = argv.includes('--replace'); const apply = argv.includes('--apply');
if (!inFile) { console.error('usage: save-question-links.ts --in <verdicts.json> [--replace] [--apply]'); process.exit(2); }

interface Verdict { bill_id: string; topic_key: string; topic_version: number; verdict: string; reason: string; method: string; model?: string }
const vs = JSON.parse(fs.readFileSync(inFile, 'utf8')) as Verdict[];
const bad = vs.filter((v) => !v.bill_id || !v.topic_key || !(Number.isInteger(v.topic_version) && v.topic_version >= 1)
  || !['speaks', 'does_not'].includes(v.verdict) || !v.reason?.trim() || !['model', 'manual'].includes(v.method));
if (bad.length) { console.error(`${bad.length} invalid verdict(s), e.g. ${JSON.stringify(bad[0])}`); process.exit(2); }

try {
  const { rows: existing } = await pool.query(
    `SELECT l.bill_id::text, t.topic_key, l.topic_version, l.verdict, l.reason, l.method, l.model, l.judged_at
       FROM essentials.bill_question_links l
       JOIN inform.compass_topics t ON t.id = l.topic_id
       JOIN jsonb_to_recordset($1::jsonb) AS r(bill_id uuid, topic_key text, topic_version int)
         ON r.bill_id = l.bill_id AND r.topic_key = t.topic_key AND r.topic_version = l.topic_version`, [JSON.stringify(vs)]);
  console.log(`${vs.length} verdict(s); already judged: ${existing.length}${existing.length ? (replace ? ' (will be replaced)' : ' (kept; pass --replace)') : ''}`);
  if (replace && existing.length) console.log('values being replaced:\n' + JSON.stringify(existing, null, 2));
  if (!apply) { console.log('preview only; pass --apply to write'); process.exit(0); }
  const r = await pool.query(
    `INSERT INTO essentials.bill_question_links (bill_id, topic_id, topic_version, verdict, reason, method, model)
     SELECT r.bill_id, t.id, r.topic_version, r.verdict, r.reason, r.method, r.model
       FROM jsonb_to_recordset($1::jsonb) AS r(bill_id uuid, topic_key text, topic_version int, verdict text, reason text,
                                              method text, model text)
       JOIN inform.compass_topics t ON t.topic_key = r.topic_key
     ON CONFLICT (bill_id, topic_id, topic_version) DO ${replace
       ? 'UPDATE SET verdict = EXCLUDED.verdict, reason = EXCLUDED.reason, method = EXCLUDED.method, model = EXCLUDED.model, judged_at = now()'
       : 'NOTHING'}`, [JSON.stringify(vs)]);
  console.log(`wrote ${r.rowCount} row(s)${vs.length - (r.rowCount ?? 0) ? `; ${vs.length - (r.rowCount ?? 0)} unchanged or with an unknown topic key` : ''}`);
} finally {
  await pool.end();
}
