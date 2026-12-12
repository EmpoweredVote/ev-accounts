/**
 * season:ready's database reads (spec 2026-12-12 §9.2, §9.3). Three filtered reads, each `WHERE season_id = $1`, the
 * counts also `AND topic_id = ANY($2)` (CLAUDE.md "Never aggregate the big tables": none of these tables is on that
 * list, and every read is still filtered by season and topic). The open-season route (Task 10) calls the same
 * `readinessSnapshot` at the press and refuses on any difference from the stored record.
 *
 * Pure apart from the client it is handed (`query(sql, params)`), so it is tested with a fake. No db.js import: that
 * module validates the whole env at import time.
 */
export type Query = (sql: string, params?: unknown[]) => Promise<{ rows: any[] }>;
export type Client = { query: Query };

export type SnapshotTopic = {
  topic_id: string;
  key: string;
  revision_id: string;
  outcomes: Record<string, number>;
  review: Record<string, number>;
};
export type Snapshot = { season_id: string; topics: SnapshotTopic[] };

export const SNAPSHOT_SQL = {
  /** The pin per topic: one row per topic in the season (PK season_id, topic_id). */
  pins: `SELECT sq.topic_id::text AS topic_id, ct.topic_key AS key, sq.topic_revision_id::text AS revision_id
  FROM inform.season_questions sq
  JOIN inform.compass_topics ct ON ct.id = sq.topic_id
 WHERE sq.season_id = $1
 ORDER BY ct.topic_key`,
  /** Draft-season outcome counts per topic. */
  outcomes: `SELECT o.topic_id::text AS topic_id, o.outcome, count(*)::int AS n
  FROM inform.topic_research_outcomes o
 WHERE o.season_id = $1 AND o.topic_id = ANY($2::uuid[])
 GROUP BY o.topic_id, o.outcome`,
  /** Draft-season review-row counts per topic by status. */
  review: `SELECT r.topic_id::text AS topic_id, r.status, count(*)::int AS n
  FROM inform.stance_research_review r
 WHERE r.season_id = $1 AND r.topic_id = ANY($2::uuid[])
 GROUP BY r.topic_id, r.status`,
} as const;

function tally(rows: any[], col: string): Map<string, Record<string, number>> {
  const m = new Map<string, Record<string, number>>();
  for (const r of rows) {
    const t = m.get(String(r.topic_id)) ?? {};
    t[String(r[col])] = (t[String(r[col])] ?? 0) + Number(r.n);
    m.set(String(r.topic_id), t);
  }
  return m;
}

export async function readinessSnapshot(client: Client, seasonId: string): Promise<Snapshot> {
  const pins = (await client.query(SNAPSHOT_SQL.pins, [seasonId])).rows
    .map((r) => ({ topic_id: String(r.topic_id), key: String(r.key), revision_id: String(r.revision_id) }))
    .sort((a, b) => a.key.localeCompare(b.key));
  if (!pins.length) return { season_id: seasonId, topics: [] };
  const ids = pins.map((p) => p.topic_id);
  const outcomes = tally((await client.query(SNAPSHOT_SQL.outcomes, [seasonId, ids])).rows, 'outcome');
  const review = tally((await client.query(SNAPSHOT_SQL.review, [seasonId, ids])).rows, 'status');
  return {
    season_id: seasonId,
    topics: pins.map((p) => ({ ...p, outcomes: outcomes.get(p.topic_id) ?? {}, review: review.get(p.topic_id) ?? {} })),
  };
}

/**
 * The readiness record (spec §9.3). The table is created by Task 10's migration (RLS on, admins only); this name and
 * these columns are what that migration must provide. Never run against production before it exists.
 */
export const READINESS_TABLE = 'inform.season_readiness_records';
export type ReadinessRecord = { season_id: string; season_md_sha256: string; snapshot: Snapshot; checks: unknown };

export async function writeReadinessRecord(client: Client, r: ReadinessRecord): Promise<void> {
  await client.query(
    `INSERT INTO ${READINESS_TABLE} (season_id, season_md_sha256, snapshot, checks) VALUES ($1, $2, $3::jsonb, $4::jsonb)`,
    [r.season_id, r.season_md_sha256, JSON.stringify(r.snapshot), JSON.stringify(r.checks)],
  );
}
