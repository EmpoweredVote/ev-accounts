/**
 * compassSpokeOrientationService — which compass spokes a user has drawn flipped.
 *
 * Half the spokes on a compass are drawn inverted by a deterministic coin flip,
 * deliberately, so no direction on the chart reads as a political side. A user can
 * flip a spoke by hand, and that flip must survive reloads, devices and season
 * rollovers. This table (CC_0601) stores the flip as a standing setting.
 *
 * 🔴 WHY THIS IS NOT `compass_responses.inverted`.
 * That column looks like the obvious home and is not usable:
 *   - It is STOMPED TO `false` by every answer write. `postAnswerSchema` defaults
 *     `inverted` to false, and `upsert_compass_answer` sets it on conflict, so
 *     answering a question silently un-flips its spoke.
 *   - It is per season (compass_responses is unique on user, topic, season), so a
 *     rollover would re-randomise it anyway.
 *   - `upsert_compass_answer` ALWAYS writes an `inform.compass_change_history` row.
 *     A flip is not an answer change, so there is no honest write for it to ride
 *     along with; re-posting an unchanged answer would forge an audit entry with
 *     old_value = new_value. NOTHING IN THIS FILE MAY WRITE TO compass_change_history.
 *
 * HOW THIS TABLE IS PROTECTED — TWO DIFFERENT THINGS AGAINST TWO DIFFERENT CALLERS,
 * AND NEITHER COVERS FOR THE OTHER.
 *
 *   Against this file: EVERY statement here is scoped by the owner (`WHERE owner_id = $1`,
 *   or the owner value written into the row on the upsert). `ev_api` carries rolbypassrls,
 *   so RLS is not in the path at all here. Remove that predicate from a query and nothing
 *   else stops it touching another user's rows.
 *
 *   Against PostgREST (anon / authenticated): RLS, on with no policies — default deny.
 *   🔴 DO NOT READ "ev_api bypasses RLS" AS LICENCE TO DROP IT. An earlier draft of
 *   CC_0601's header read that way and it is wrong: in the `essentials` schema the default
 *   privileges hand anon SELECT on every new table, so there RLS is the only belt. `inform`
 *   measured differently — but that is a measurement of schema-wide state anyone can change,
 *   not a guarantee. Keep both. 🔴 The measurement, its date and the condition it depends on
 *   are in CC_0601_compass_spoke_orientation.sql's header; read it there rather than
 *   assuming, and do not restate it here where it would drift.
 *
 * WRITES NAME THE TOPICS THEY TOUCH AND NO OTHERS. putSpokeOrientation never
 * replaces the whole map, so a flip in one tab cannot revert a flip in another.
 *
 * All reads and writes go through `pool` (lib/db.ts).
 */

import { pool } from './db.js';
import { getPromotedTopics } from './compassService.js';

export interface SpokeOrientation {
  topicId: string;
  inverted: boolean;
}

interface OrientationRow {
  topic_id: string;
  inverted: boolean;
}

const toOrientation = (r: OrientationRow): SpokeOrientation => ({
  topicId: r.topic_id,
  inverted: r.inverted,
});

export async function getSpokeOrientation(ownerId: string): Promise<SpokeOrientation[]> {
  const { rows } = await pool.query<OrientationRow>(
    `SELECT topic_id::text AS topic_id, inverted
       FROM inform.compass_spoke_orientation
      WHERE owner_id = $1`,
    [ownerId],
  );
  return rows.map(toOrientation);
}

/**
 * Upsert the given flips and return the rows actually written.
 *
 * Ids are validated against `getPromotedTopics()` — the same set
 * `upsert_compass_answer` validates against — and unknown ids are SKIPPED, not
 * rejected: a retired topic in a stale client map must not block the flips beside
 * it. All surviving items go in ONE statement (unnest of two arrays).
 */
export async function putSpokeOrientation(
  ownerId: string,
  items: SpokeOrientation[],
): Promise<SpokeOrientation[]> {
  if (items.length === 0) return [];

  const asked = new Set((await getPromotedTopics()).map(t => t.id));
  // Last write wins for a repeated id: ON CONFLICT cannot touch one row twice
  // in a single statement.
  const surviving = new Map<string, boolean>();
  for (const it of items) {
    if (asked.has(it.topicId)) surviving.set(it.topicId, it.inverted);
  }
  if (surviving.size === 0) return [];

  const { rows } = await pool.query<OrientationRow>(
    `INSERT INTO inform.compass_spoke_orientation (owner_id, topic_id, inverted)
     SELECT $1::uuid, u.topic_id, u.inverted
       FROM unnest($2::uuid[], $3::boolean[]) AS u(topic_id, inverted)
     ON CONFLICT (owner_id, topic_id) DO UPDATE
       SET inverted = EXCLUDED.inverted, updated_at = now()
     RETURNING topic_id::text AS topic_id, inverted`,
    [ownerId, [...surviving.keys()], [...surviving.values()]],
  );
  return rows.map(toOrientation);
}

/** Delete every orientation row the owner has. Returns the number deleted. */
export async function clearSpokeOrientation(ownerId: string): Promise<number> {
  const res = await pool.query(
    `DELETE FROM inform.compass_spoke_orientation WHERE owner_id = $1`,
    [ownerId],
  );
  return res.rowCount ?? 0;
}
