/** season:ready, the filtered reads (CLAUDE.md "Never aggregate the big tables"; spec §9.2, §9.3). */
import { describe, it, expect } from 'vitest';
import pg from 'pg';
import { READINESS_TABLE, readinessSnapshot, SNAPSHOT_SQL, writeReadinessRecord } from './db.js';
import { REV, SEASON, TOPIC_ID } from './testkit.js';

type Call = { sql: string; params: unknown[] };
function fake(rows: Record<string, unknown[]>) {
  const calls: Call[] = [];
  return {
    calls,
    query: async (sql: string, params: unknown[] = []) => {
      calls.push({ sql, params });
      const key = Object.keys(rows).find((k) => sql.includes(k));
      return { rows: key ? rows[key] : [] };
    },
  };
}

const ROWS = {
  'inform.season_questions': [
    { topic_id: TOPIC_ID(2), key: 'bb', revision_id: REV(2) },
    { topic_id: TOPIC_ID(1), key: 'aa', revision_id: REV(1) },
  ],
  'inform.topic_research_outcomes': [
    { topic_id: TOPIC_ID(1), outcome: 'seated', n: 5 }, { topic_id: TOPIC_ID(1), outcome: 'no-stance', n: 2 },
    { topic_id: TOPIC_ID(2), outcome: 'doesnt-fit', n: 1 },
  ],
  'inform.stance_research_review': [{ topic_id: TOPIC_ID(1), status: 'pending', n: 3 }],
};

describe('readinessSnapshot', () => {
  it('filters every query on season_id = $1, and the per-topic counts on topic too', async () => {
    const c = fake(ROWS);
    await readinessSnapshot(c, SEASON.id);
    expect(c.calls).toHaveLength(3);
    for (const q of c.calls) {
      expect(q.sql).toMatch(/WHERE\s+(\w+\.)?season_id\s*=\s*\$1/);
      expect(q.params[0]).toBe(SEASON.id);
      expect(q.sql).not.toMatch(/count\(\*\)\s+FROM\s+\S+\s*;?\s*$/i);
    }
    for (const q of c.calls.slice(1)) {
      expect(q.sql).toMatch(/topic_id\s*=\s*ANY\(\$2/);
      expect(q.params[1]).toEqual([TOPIC_ID(1), TOPIC_ID(2)]);
    }
    expect(Object.values(SNAPSHOT_SQL)).toHaveLength(3);
  });

  it('returns the pin per topic and the counts by outcome and review status, topics in key order', async () => {
    const s = await readinessSnapshot(fake(ROWS), SEASON.id);
    expect(s).toEqual({
      season_id: SEASON.id,
      topics: [
        { topic_id: TOPIC_ID(1), key: 'aa', revision_id: REV(1), outcomes: { seated: 5, 'no-stance': 2 }, review: { pending: 3 } },
        { topic_id: TOPIC_ID(2), key: 'bb', revision_id: REV(2), outcomes: { 'doesnt-fit': 1 }, review: {} },
      ],
    });
  });

  it('is deterministic: ordered reads, topics by key, count keys sorted whatever order the rows arrive in', async () => {
    const shuffled = {
      ...ROWS,
      'inform.topic_research_outcomes': [...ROWS['inform.topic_research_outcomes']].reverse(),
    };
    const a = await readinessSnapshot(fake(ROWS), SEASON.id);
    const b = await readinessSnapshot(fake(shuffled), SEASON.id);
    expect(JSON.stringify(b)).toBe(JSON.stringify(a));
    expect(Object.keys(a.topics[0].outcomes)).toEqual(['no-stance', 'seated']);
    expect(Object.keys(a.topics[0])).toEqual(['topic_id', 'key', 'revision_id', 'outcomes', 'review']);
    expect(SNAPSHOT_SQL.outcomes).toMatch(/ORDER BY o\.topic_id, o\.outcome/);
    expect(SNAPSHOT_SQL.review).toMatch(/ORDER BY r\.topic_id, r\.status/);
  });

  it('a season with no pinned topic reads nothing more', async () => {
    const c = fake({});
    expect(await readinessSnapshot(c, SEASON.id)).toEqual({ season_id: SEASON.id, topics: [] });
    expect(c.calls).toHaveLength(1);
  });
});

describe('writeReadinessRecord', () => {
  it('inserts the season, the page hash, the snapshot and the checks into the readiness table', async () => {
    const c = fake({});
    const snap = { season_id: SEASON.id, topics: [] };
    await writeReadinessRecord(c, { season_id: SEASON.id, created_by: 'season:ready', season_md_sha256: 'f'.repeat(64), snapshot: snap, checks: { topics: [] } });
    expect(c.calls).toHaveLength(1);
    expect(c.calls[0].sql).toMatch(new RegExp(`INSERT INTO ${READINESS_TABLE.replace('.', '\\.')}`));
    expect(READINESS_TABLE).toBe('inform.season_readiness');
    expect(c.calls[0].sql).toMatch(/\(season_id, created_by, season_md_sha256, snapshot, checks\)/);
    expect(c.calls[0].params).toEqual([SEASON.id, 'season:ready', 'f'.repeat(64), JSON.stringify(snap), JSON.stringify({ topics: [] })]);
  });
});

// EXPLAIN (never ANALYZE) each snapshot query against a LOCAL database when one is named. Production plans are
// recorded in the PR, run once by hand. Skipped when SEASON_READY_EXPLAIN_URL is unset.
const url = process.env.SEASON_READY_EXPLAIN_URL;
describe.skipIf(!url)('EXPLAIN on a local database', () => {
  it('plans each snapshot query', async () => {
    const pool = new pg.Pool({ connectionString: url, max: 1 });
    try {
      for (const [name, sql] of Object.entries(SNAPSHOT_SQL)) {
        const params = name === 'pins' ? [SEASON.id] : [SEASON.id, [TOPIC_ID(1)]];
        const { rows } = await pool.query(`EXPLAIN ${sql}`, params);
        expect(rows.length, name).toBeGreaterThan(0);
      }
    } finally {
      await pool.end();
    }
  });
});
