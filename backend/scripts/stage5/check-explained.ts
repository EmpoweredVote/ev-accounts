/**
 * check-explained — after a write, does everyone researched on a topic have what a reader needs? (STAGE5 step 7.16;
 * Chris Andrews, 2026-12-22: a blank with evidence says what the evidence is, why it fits no rung, and cites it; a blank
 * with no evidence says the person was researched.)
 *
 *   npx tsx --env-file=.env scripts/stage5/check-explained.ts --topic <key> [--list]
 *
 * Reads the draft season only, and writes nothing.
 *   seated      an answer, an explanation and at least one source
 *   doesnt-fit  an explanation with at least one source (section 7b writes it; the profile shows only text that
 *               passed its checks), or a passage of their own words, which
 *               carries its source. With neither, the profile shows nothing at all
 *   no-stance   nothing more: the profile prints "We researched <name> and found no public stance" from the outcome
 * Exit 0: all fine. Exit 1: someone lacks it (--list prints the ids). Exit 2: bad arguments, or nobody to check.
 */
import { fileURLToPath } from 'node:url';

export interface ExplainedRow {
  politician_id: string; outcome: string; has_answer: boolean; has_explanation: boolean; sources: number; passages: number;
}

/** What is missing for one person, or null. An outcome this check does not know is a problem, never a pass. */
export function missing(r: ExplainedRow): string | null {
  if (r.outcome === 'seated') {
    if (!r.has_answer) return 'seated: no answer row (written but not approved?)';
    if (!r.has_explanation) return 'seated: no explanation';
    return r.sources > 0 ? null : 'seated: no source';
  }
  if (r.outcome === 'doesnt-fit') {
    if (r.passages > 0) return null;
    if (!r.has_explanation) return 'doesnt-fit: no explanation of the evidence (section 7b)';
    return r.sources > 0 ? null : 'doesnt-fit: an explanation with no source';
  }
  return r.outcome === 'no-stance' ? null : `unknown outcome ${r.outcome}`;
}

// @draft-reads: ADMIN-ONLY — a runner's check of the draft season; never shown to a voter.
// @zero-scope: counts-blanks — a blank answer row (value 0) is what this check looks for.
const SQL = `SELECT res.politician_id::text, res.outcome, (a.politician_id IS NOT NULL AND a.value <> 0) AS has_answer,
    CASE WHEN res.outcome = 'doesnt-fit' THEN coalesce(x.summary_sha256 = encode(sha256(convert_to(x.reasoning, 'UTF8')), 'hex'), false)
         ELSE coalesce(btrim(x.reasoning), '') <> '' END AS has_explanation, coalesce(cardinality(x.sources), 0)::int AS sources,
    (SELECT count(*)::int FROM inform.own_words_passages w
      WHERE w.politician_id = res.politician_id AND w.topic_id = res.topic_id AND w.season_id = res.season_id) AS passages
  FROM inform.topic_research_outcomes res
  LEFT JOIN inform.politician_answers a ON a.politician_id = res.politician_id AND a.topic_id = res.topic_id AND a.season_id = res.season_id
  LEFT JOIN inform.politician_context x ON x.politician_id = res.politician_id AND x.topic_id = res.topic_id AND x.season_id = res.season_id
 WHERE res.topic_id = $1 AND res.season_id = $2 AND res.politician_id IS NOT NULL ORDER BY res.politician_id`;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { flag, topicId, draftSeasonId } = await import('./batch-db.js');
  const { pool } = await import('../../src/lib/db.js');
  const topic = flag('--topic', 'check-explained.ts --topic <key> [--list]');
  const { rows } = await pool.query<ExplainedRow>(SQL, [await topicId(topic), await draftSeasonId()]);
  await pool.end();
  if (!rows.length) { console.error(`${topic}: nobody researched in the draft season, so nothing was checked`); process.exit(2); }
  const bad = new Map<string, string[]>();
  for (const r of rows) { const m = missing(r); if (m) bad.set(m, [...(bad.get(m) ?? []), r.politician_id]); }
  const n = (o: string) => rows.filter((r) => r.outcome === o).length;
  console.log(`${topic}: ${rows.length} researched (seated ${n('seated')}, doesnt-fit ${n('doesnt-fit')}, no-stance ${n('no-stance')})`);
  for (const [m, ids] of bad) { console.log(`MISSING ${ids.length}  ${m}`); if (process.argv.includes('--list')) for (const i of ids) console.log(`  ${i}`); }
  console.log(bad.size ? 'NOT EXPLAINED' : 'OK: everyone is explained');
  process.exit(bad.size ? 1 : 0);
}
