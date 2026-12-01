#!/usr/bin/env tsx
/**
 * List a politician's legislative-record candidates for one Compass topic (plan §7, design §9b).
 *
 *   cd backend && npx tsx scripts/record-topics/candidate-record-items.ts --politician <uuid> --topic <topic_key> \
 *       [--season open|draft|<uuid>] [--level federal|state|local] [--widen] [--out <file.json>] [--explain]
 *
 * Candidates are the person's voted and sponsored items carrying a subject the topic points at. --widen adds items
 * that reached only the topic's category Other box, listed after the others and marked. Each candidate carries its
 * level (from the ITEM's jurisdiction: a person's record can span levels) and any cached judgement
 * (essentials.bill_question_links) at the topic version the season serves; a judgement at another version is shown
 * as stale. The console shows the first 40 in reading order and how many more there are; --out gets them all.
 *
 * 🔴 A candidate is a lead. The researcher reads and cites the item; a tag or a cached verdict is never a source.
 * Federal items are left out until federal items carry subjects (plan §4: a confirmed 'subject' row exists in
 * record_subject_map); the run says so when it leaves them out.
 *
 * Read-only. Every read is filtered by an indexed column (root CLAUDE.md big-table rule); --explain prints the plan
 * of the main query (EXPLAIN, never ANALYZE) and exits, which is the check to run once on a new machine.
 */
import 'dotenv/config';
import fs from 'node:fs';
import { pool } from '../../src/lib/db.js';
import { servedRevisionLateral } from '../../src/lib/seasonService.js';
import {
  CANDIDATE_CAP, CANDIDATES_SQL, jurisdictionLevel, orderCandidates, type Candidate, type Level,
} from '../../src/lib/recordTopics/candidates.js';
import { resolveSeasonTarget, seasonSpecFromArgv } from '../lib/seasonTarget.js';

const argv = process.argv.slice(2);
const val = (k: string) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
const politician = val('--politician'); const topicKey = val('--topic');
const level = val('--level') as Level | undefined; const out = val('--out');
const widen = argv.includes('--widen'); const explain = argv.includes('--explain');
if (!politician || !topicKey || (level && !['federal', 'state', 'local'].includes(level))) {
  console.error('usage: candidate-record-items.ts --politician <uuid> --topic <topic_key> [--season open|draft|<uuid>] [--level federal|state|local] [--widen] [--out file] [--explain]');
  process.exit(2);
}

try {
  const season = await resolveSeasonTarget(seasonSpecFromArgv(argv), (q, p) => pool.query(q, p));
  const draft = season.status === 'draft';
  const { rows: tq } = await pool.query(
    `SELECT t.id::text AS topic_id, eff.version, eff.question_text
       FROM inform.season_questions sq
       JOIN inform.compass_topics t ON t.id = sq.topic_id
      CROSS JOIN ${servedRevisionLateral('sq.topic_revision_id', 'eff', draft ? { includeApprovedWhen: 'true' } : {})}
      WHERE sq.season_id = $1 AND t.topic_key = $2`, [season.id, topicKey]);
  if (!tq.length) { console.error(`${topicKey} is not asked in season ${season.number} (${season.status})`); process.exit(2); }
  const { topic_id: topicId, version, question_text: question } = tq[0];
  const params = [politician, topicId, version, widen];
  if (explain) {
    const { rows } = await pool.query(`EXPLAIN ${CANDIDATES_SQL}`, params);
    for (const r of rows) console.log(r['QUERY PLAN']);
    process.exit(0);
  }
  const federalReady = (await pool.query(
    `SELECT EXISTS (SELECT 1 FROM essentials.record_subject_map WHERE target_kind = 'subject' AND status = 'confirmed') AS ok`)).rows[0].ok;
  const { rows } = await pool.query(CANDIDATES_SQL, params);
  const all = (rows as Candidate[]).map((c) => ({ ...c, level: jurisdictionLevel(c.jurisdiction), acts: c.acts ?? [] }));
  const byLevel = all.reduce<Record<string, number>>((a, c) => { a[c.level] = (a[c.level] ?? 0) + 1; return a; }, {});
  const kept = orderCandidates(all.filter((c) => (!level || c.level === level) && (federalReady || c.level !== 'federal')));
  const subjects = (await pool.query(
    `SELECT subject_key FROM essentials.compass_topic_subjects WHERE topic_id = $1 ORDER BY 1`, [topicId])).rows.map((r) => r.subject_key);

  console.log(`season ${season.number} (${season.status}); ${topicKey} v${version}: ${question}`);
  console.log(`subjects the topic points at: ${subjects.join(', ') || '(none)'}${widen ? ' + its category Other box' : ''}`);
  console.log(`candidates by level of the item: ${JSON.stringify(byLevel)}${level ? `; showing ${level} only` : ''}`);
  if (!federalReady && byLevel.federal) {
    console.log(`left out ${byLevel.federal} federal item(s): federal items carry no subjects until the source-term mapping is confirmed (plan §4)`);
  }
  const judged = kept.filter((c) => c.verdict).length; const stale = kept.filter((c) => !c.verdict && c.other_versions?.length).length;
  console.log(`${kept.length} candidate(s); judged at v${version}: ${judged}; judged only at another version (stale): ${stale}`);
  for (const c of kept.slice(0, CANDIDATE_CAP)) {
    const acts = c.acts.map((a) => `${a.act}${a.detail ? ` ${a.detail}` : ''}${a.on ? ` ${String(a.on).slice(0, 10)}` : ''}`).join('; ');
    const v = c.verdict ? ` [v${version}: ${c.verdict}]` : c.other_versions?.length ? ` [stale: judged at v${c.other_versions.join(', v')}]` : '';
    console.log(`- ${c.level} ${c.number} ${c.title.slice(0, 100)}${c.other_only ? ' (Other box)' : ''}${v}\n    ${acts}`);
  }
  if (kept.length > CANDIDATE_CAP) console.log(`... ${kept.length - CANDIDATE_CAP} more${out ? ` in ${out}` : ' (pass --out to get them all)'}`);
  if (out) {
    fs.writeFileSync(out, JSON.stringify({ politician, topic: topicKey, topic_id: topicId, topic_version: version, question,
      season: season.number, season_status: season.status, widen, level: level ?? null, federal_included: federalReady,
      by_level: byLevel, candidates: kept }, null, 2) + '\n');
    console.log(`wrote ${kept.length} candidate(s) to ${out}`);
  }
} finally {
  await pool.end();
}
