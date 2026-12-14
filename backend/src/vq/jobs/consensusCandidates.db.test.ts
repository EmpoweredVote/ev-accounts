/**
 * #1614 equivalence test: validation_quests.consensus_candidate_quests() must return every quest the old
 * per-quest loop in runConsensusPass could act on, and must leave out the quests it could not.
 *
 * WHY A REAL DATABASE. The threshold filter is SQL. A mocked supabase client would test the mock.
 *
 * HOW IT IS SAFE. Opt-in only: it runs when VQ_DB_TEST_URL is set, never on DATABASE_URL, so neither CI nor a
 * dev's `npm test` reaches a database by accident. Everything runs inside ONE transaction that always ends in
 * ROLLBACK: it creates the function from the migration file itself (so it tests the file, applied or not), seeds
 * its own quests, and reads them back. Point it at a scratch Postgres that holds the validation_quests schema:
 *
 *   VQ_DB_TEST_URL=postgres://localhost:55432/vq npx vitest run src/vq/jobs/consensusCandidates.db.test.ts
 *
 * PROVING IT BITES. VQ_DB_TEST_TAMPER=strict turns the filter's `>=` into `>` before the file runs (a quest at
 * exactly the threshold drops out); VQ_DB_TEST_TAMPER=no-records drops the open-record branch. Each must FAIL.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { computeConsensus, CONSENSUS_THRESHOLDS } from '../services/consensus.js';

const DB_URL = process.env.VQ_DB_TEST_URL;
const TAMPER = process.env.VQ_DB_TEST_TAMPER ?? '';

const backendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

/** The migration file (CA_0742; the pattern also accepts the CA_PENDING_ name it had before its slot). */
function migrationSql(): string {
  const migDir = path.join(backendDir, 'migrations');
  const numbered = readdirSync(migDir).filter((f) => /^CA_\d+_vq_consensus_candidate_quests\.sql$/.test(f));
  const pending = path.join(backendDir, 'CA_PENDING_vq_consensus_candidate_quests.sql');
  const file = numbered.length === 1 ? path.join(migDir, numbered[0]) : pending;
  if (!existsSync(file)) throw new Error(`migration file not found (${file})`);
  let sql = readFileSync(file, 'utf8');
  // The test owns the transaction: drop the file's own BEGIN; / COMMIT; lines.
  sql = sql.replace(/^BEGIN;\s*$/m, '').replace(/^COMMIT;\s*$/m, '');
  if (TAMPER === 'strict') {
    const before = sql;
    sql = sql.replace('AND s.normalized_answer IS NOT NULL) >= p_min_submissions', 'AND s.normalized_answer IS NOT NULL) > p_min_submissions');
    if (sql === before) throw new Error('tamper "strict" did not apply');
  } else if (TAMPER === 'no-records') {
    const before = sql;
    sql = sql.replace('AND c.finalized_at IS NULL)\n         );', 'AND false)\n         );');
    if (sql === before) throw new Error('tamper "no-records" did not apply');
  } else if (TAMPER) {
    throw new Error(`unknown VQ_DB_TEST_TAMPER "${TAMPER}"`);
  }
  return sql;
}

type Sub = { answer: string | null; type?: 'human_connected' | 'human_empowered' | 'ai_agent'; credibility?: number };
type Fixture = {
  key: string;
  status: 'active' | 'under_review' | 'consensus_reached';
  subs: Sub[];
  record?: 'open' | 'finalized';
  /** What the new filter must answer. */
  candidate: boolean;
};

const n = (k: number, answer = 'yes'): Sub[] => Array.from({ length: k }, () => ({ answer }));
const MIN = CONSENSUS_THRESHOLDS.LOW.min_submissions;

const FIXTURES: Fixture[] = [
  { key: 'zero submissions', status: 'active', subs: [], candidate: false },
  { key: 'one below threshold', status: 'active', subs: n(MIN - 1), candidate: false },
  { key: 'at threshold, agreeing', status: 'active', subs: n(MIN), candidate: true },
  { key: 'above threshold, agreeing', status: 'active', subs: n(MIN + 3), candidate: true },
  { key: 'at threshold but one unanswered', status: 'active', subs: [...n(MIN - 1), { answer: null }], candidate: false },
  { key: 'at threshold, split answers', status: 'active', subs: [...n(2, 'yes'), ...n(2, 'no')], candidate: true },
  { key: 'mostly AI (human floor)', status: 'active', subs: [{ answer: 'yes' }, ...Array.from({ length: 5 }, () => ({ answer: 'yes', type: 'ai_agent' as const }))], candidate: true },
  { key: 'under_review at threshold', status: 'under_review', subs: n(MIN), candidate: true },
  { key: 'below threshold, open record (48 h window)', status: 'active', subs: n(1), record: 'open', candidate: true },
  { key: 'zero submissions, open record', status: 'active', subs: [], record: 'open', candidate: true },
  { key: 'above threshold, finalized record', status: 'active', subs: n(MIN + 1), record: 'finalized', candidate: true },
  { key: 'below threshold, finalized record', status: 'active', subs: n(1), record: 'finalized', candidate: false },
  { key: 'consensus_reached at threshold', status: 'consensus_reached', subs: n(MIN + 2), candidate: false },
  // The filter ignores credibility (a superset): this quest is fetched, and the algorithm then finds 3 eligible.
  { key: 'at threshold, one quarantined submitter', status: 'active', subs: [...n(MIN - 1), { answer: 'yes', credibility: 10 }], candidate: true },
];

/**
 * The old loop's decision for one quest, as processQuest made it: does it do anything besides return
 * 'pending' or 'skipped' with no write and no log line?
 */
function oldLoopActs(f: Fixture): boolean {
  if (f.status !== 'active' && f.status !== 'under_review') return false; // never fetched
  if (f.record === 'finalized') return false; // 'skipped'
  if (f.record === 'open') return true; // 48 h window or finalization
  const result = computeConsensus({
    questId: f.key,
    questType: 'fact',
    bridgingWaived: true,
    submissions: f.subs
      .filter((s) => s.answer !== null)
      .map((s, i) => ({
        id: `${f.key}-${i}`,
        userId: `${f.key}-u${i}`,
        normalizedAnswer: s.answer!,
        submitterType: s.type ?? 'human_connected',
        credibilityScore: s.credibility ?? 100,
        accuracyRate: null,
        createdAt: new Date(Date.UTC(2026, 0, 1, 0, i)).toISOString(),
      })),
  });
  return result.status !== 'pending';
}

describe.skipIf(!DB_URL)('consensus_candidate_quests (#1614)', () => {
  let client: pg.Client;
  const idByKey = new Map<string, string>();
  let candidates = new Set<string>();

  beforeAll(async () => {
    client = new pg.Client({ connectionString: DB_URL });
    await client.connect();
    await client.query('BEGIN');
    await client.query(migrationSql());

    const createdBy = randomUUID();
    const tag = randomUUID().slice(0, 8);
    for (const f of FIXTURES) {
      const { rows } = await client.query(
        `INSERT INTO validation_quests.verification_quests
           (type, question_text, difficulty_tier, geographic_scope, xp_reward, gem_reward, created_by, status, bridging_waived)
         VALUES ('fact', $1, 1, 'national', 0, 0, $2, $3::validation_quests.quest_status, true)
         RETURNING id`,
        [`#1614 fixture ${tag}: ${f.key}`, createdBy, f.status]
      );
      const questId = rows[0].id as string;
      idByKey.set(f.key, questId);
      for (const s of f.subs) {
        await client.query(
          `INSERT INTO validation_quests.verification_submissions
             (quest_id, user_id, submitter_type, answer_text, normalized_answer)
           VALUES ($1, $2, $3, coalesce($4, ''), $4)`,
          [questId, randomUUID(), s.type ?? 'human_connected', s.answer]
        );
      }
      if (f.record) {
        await client.query(
          `INSERT INTO validation_quests.consensus_records
             (quest_id, consensus_answer, confidence_level, total_submissions, alignment_percentage,
              human_count, ai_count, human_percentage, threshold_met_at, finalized_at)
           VALUES ($1, 'yes', 'low', 4, 100, 4, 0, 100, now() - interval '1 hour',
                   CASE WHEN $2 THEN now() ELSE NULL END)`,
          [questId, f.record === 'finalized']
        );
      }
    }

    const { rows } = await client.query(
      'SELECT id FROM validation_quests.consensus_candidate_quests($1)',
      [MIN]
    );
    candidates = new Set(rows.map((r) => r.id as string));
  });

  afterAll(async () => {
    if (client) {
      await client.query('ROLLBACK').catch(() => undefined);
      await client.end();
    }
  });

  it('seeded every fixture', () => {
    expect(idByKey.size).toBe(FIXTURES.length);
  });

  it.each(FIXTURES.map((f) => [f.key, f] as const))('%s', (_key, f) => {
    expect(candidates.has(idByKey.get(f.key)!)).toBe(f.candidate);
  });

  it('never drops a quest the old loop would act on', () => {
    const dropped = FIXTURES.filter((f) => oldLoopActs(f) && !candidates.has(idByKey.get(f.key)!)).map((f) => f.key);
    expect(dropped).toEqual([]);
  });

  it('the fixtures include quests the old loop acted on and quests it did not', () => {
    // A control set where the old loop acts on everything (or nothing) could not catch a wrong filter.
    const acts = FIXTURES.filter(oldLoopActs).length;
    expect(acts).toBeGreaterThan(2);
    expect(FIXTURES.length - acts).toBeGreaterThan(2);
  });
});
