/**
 * The readiness snapshot and the open-season guard (spec 2026-12-12 §9.2, §9.3; plan Tasks 9 and 10).
 *
 * `season:ready` (backend/scripts/season-ready/) stores a snapshot of the draft season in `inform.season_readiness`
 * when every topic is ready. `POST /admin/seasons/draft/:id/open` calls `checkReadiness` at the press: it re-reads
 * the same snapshot and refuses on any difference from the newest record, naming each topic and field. No timestamp
 * columns or triggers: a new row or a changed status moves a count, and a new revision moves a pin (§9.3). A re-write
 * of an existing row's value moves neither and is NOT caught here; Chris decided 2026-12-15 against a value
 * fingerprint, so season:ready is re-run after any change to a draft row.
 *
 * Three filtered reads, each `WHERE season_id = $1`, the counts also `AND topic_id = ANY($2)` (CLAUDE.md "Never
 * aggregate the big tables": none of these tables is on that list, and every read is still filtered by season and
 * topic). Every result is deterministic (ordered reads, topics by key with a plain `<`, count keys sorted).
 *
 * Pure apart from the client it is handed (`query(sql, params)`), so it is tested with a fake. No db.js import: that
 * module validates the whole env at import time, and the season:ready script imports this file.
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
  // @draft-reads: ADMIN-ONLY — counts for season:ready and the admin open-season guard; never shown to a voter.
  outcomes: `SELECT o.topic_id::text AS topic_id, o.outcome, count(*)::int AS n
  FROM inform.topic_research_outcomes o
 WHERE o.season_id = $1 AND o.topic_id = ANY($2::uuid[])
 GROUP BY o.topic_id, o.outcome
 ORDER BY o.topic_id, o.outcome`,
  /** Draft-season review-row counts per topic by status. */
  review: `SELECT r.topic_id::text AS topic_id, r.status, count(*)::int AS n
  FROM inform.stance_research_review r
 WHERE r.season_id = $1 AND r.topic_id = ANY($2::uuid[])
 GROUP BY r.topic_id, r.status
 ORDER BY r.topic_id, r.status`,
} as const;

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** topic id -> {value: count}, each object built with its keys in sorted order (a stable JSON for the record). */
function tally(rows: any[], col: string): Map<string, Record<string, number>> {
  const m = new Map<string, Map<string, number>>();
  for (const r of rows) {
    const t = m.get(String(r.topic_id)) ?? new Map<string, number>();
    t.set(String(r[col]), (t.get(String(r[col])) ?? 0) + Number(r.n));
    m.set(String(r.topic_id), t);
  }
  return new Map([...m].map(([k, t]) => [k, Object.fromEntries([...t].sort((a, b) => cmp(a[0], b[0])))]));
}

export async function readinessSnapshot(client: Client, seasonId: string): Promise<Snapshot> {
  const pins = (await client.query(SNAPSHOT_SQL.pins, [seasonId])).rows
    .map((r) => ({ topic_id: String(r.topic_id), key: String(r.key), revision_id: String(r.revision_id) }))
    .sort((a, b) => cmp(a.key, b.key) || cmp(a.topic_id, b.topic_id));
  if (!pins.length) return { season_id: seasonId, topics: [] };
  const ids = pins.map((p) => p.topic_id);
  const outcomes = tally((await client.query(SNAPSHOT_SQL.outcomes, [seasonId, ids])).rows, 'outcome');
  const review = tally((await client.query(SNAPSHOT_SQL.review, [seasonId, ids])).rows, 'status');
  return {
    season_id: seasonId,
    topics: pins.map((p) => ({ topic_id: p.topic_id, key: p.key, revision_id: p.revision_id, outcomes: outcomes.get(p.topic_id) ?? {}, review: review.get(p.topic_id) ?? {} })),
  };
}

/** The readiness record's table (migration CA_0740). Append-only: ev_api holds SELECT and INSERT only. */
export const READINESS_TABLE = 'inform.season_readiness';

/** The newest record for the season. `id` breaks a tie on created_at (two records written in one transaction). */
export const READINESS_RECORD_SQL = `SELECT snapshot
  FROM ${READINESS_TABLE}
 WHERE season_id = $1
 ORDER BY created_at DESC, id DESC
 LIMIT 1`;

function isSnapshot(x: unknown): x is Snapshot {
  if (!x || typeof x !== 'object') return false;
  const s = x as Snapshot;
  return typeof s.season_id === 'string' && Array.isArray(s.topics) && s.topics.every((t) =>
    t && typeof t.key === 'string' && typeof t.topic_id === 'string' && typeof t.revision_id === 'string'
    && t.outcomes && typeof t.outcomes === 'object' && t.review && typeof t.review === 'object');
}

/** Count maps compared key by key over the union of keys; a key missing on one side counts as 0. */
function countDiffs(topic: string, field: string, was: Record<string, number>, now: Record<string, number>): string[] {
  const keys = [...new Set([...Object.keys(was), ...Object.keys(now)])].sort(cmp);
  const out: string[] = [];
  for (const k of keys) {
    const a = Number(was[k] ?? 0);
    const b = Number(now[k] ?? 0);
    if (a !== b) out.push(`topic ${topic}: ${field}.${k} was ${a} in the readiness record, now ${b}`);
  }
  return out;
}

/**
 * Every difference between the stored snapshot and the current one, topic by topic (keyed on the topic key) and
 * field by field. Never a text comparison: two snapshots that differ only in row or key order are equal.
 */
export function compareSnapshots(recorded: Snapshot, current: Snapshot): string[] {
  const reasons: string[] = [];
  if (recorded.season_id !== current.season_id) {
    reasons.push(`season_id was ${recorded.season_id} in the readiness record, now ${current.season_id}`);
  }
  const was = new Map(recorded.topics.map((t) => [t.key, t]));
  const now = new Map(current.topics.map((t) => [t.key, t]));
  const keys = [...new Set([...was.keys(), ...now.keys()])].sort(cmp);
  for (const key of keys) {
    const a = was.get(key);
    const b = now.get(key);
    if (!a) { reasons.push(`topic ${key}: in the season now, not in the readiness record`); continue; }
    if (!b) { reasons.push(`topic ${key}: in the readiness record, no longer in the season`); continue; }
    for (const f of ['topic_id', 'revision_id'] as const) {
      if (a[f] !== b[f]) reasons.push(`topic ${key}: ${f} was ${a[f]} in the readiness record, now ${b[f]}`);
    }
    reasons.push(...countDiffs(key, 'outcomes', a.outcomes, b.outcomes));
    reasons.push(...countDiffs(key, 'review', a.review, b.review));
  }
  return reasons;
}

export type Readiness = { ok: true } | { ok: false; reasons: string[] };

/** Spec §9.3: ready only when the newest readiness record for the season still matches the database. */
export async function checkReadiness(client: Client, seasonId: string): Promise<Readiness> {
  const { rows } = await client.query(READINESS_RECORD_SQL, [seasonId]);
  if (!rows.length) return { ok: false, reasons: ['no readiness record: run season:ready'] };
  const recorded = rows[0].snapshot;
  if (!isSnapshot(recorded)) {
    return { ok: false, reasons: ['the readiness record\'s snapshot is unreadable: run season:ready again'] };
  }
  const reasons = compareSnapshots(recorded, await readinessSnapshot(client, seasonId));
  return reasons.length ? { ok: false, reasons } : { ok: true };
}
