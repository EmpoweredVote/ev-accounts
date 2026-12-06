/**
 * memberIdHealth — the weekly health check of essentials.legislative_politician_id_map (ADR 0009 § 7, task ID-6).
 *
 * Measured by the `member-ids` job (first step of the Render cron ev-jobs-legiscan) right after the seat sync, and
 * written with the sync's own numbers to ops.job_run_log (job = 'member-ids', CA_0446). job-health rule (j)
 * (jobHealthRules.ts) compares the newest row with the one before and alerts on a RISE in any count, never on a
 * standing count: the standing numbers are known backlogs (2026-12-05: 1 person with two LegiScan ids, 138 sitting
 * state legislators with no trusted Open States id, 321 rows made by name).
 *
 * THE COUNTS (keys of MemberIdHealth.counts)
 *   ids_on_two_people              one (id_type, id_value) held by two politicians. Should be 0: the unique index
 *                                  uq_leg_id_map_type_value (CA_0401) refuses it, so this count is a control on the index.
 *   people_two_ids_one_type        a politician holding two values of one id type. Id types of states that issue a new
 *                                  member id per session or per chamber move are exempt (UNSTABLE_ID_TYPE).
 *   state_legislators_no_openstates sitting state legislators with no trusted (seat, id_crosswalk, manual) openstates
 *                                  id. The same rows as the view essentials.legislator_member_id_gaps (CA_0402); the
 *                                  SQL is written out here so the control can point it at a tampered copy of the map
 *                                  (scripts/member-ids/id-health-control.ts checks the two agree).
 *   congress_no_bioguide           sitting members of Congress (not the 'Candidate for …' placeholder seats, not DC's
 *                                  shadow senators) with no bioguide id of any match method.
 *   name_rows:<id_type>            rows made by name, per id type. Nothing treats them as links (memberIds.ts).
 *   bioguide_column_differs        politicians whose politicians.bioguide_id disagrees with the map, in either
 *                                  direction. Left out once the column is dropped (task ID-2b).
 *
 * Every query reads the id map (~10k rows), politicians (~91k) and the current-holder views; none touches a table on
 * the never-aggregate list.
 */
import type { Pool, PoolClient } from 'pg';
import { syncMemberIds } from './memberIdSync.js';

type Db = Pick<PoolClient, 'query'> | Pick<Pool, 'query'>;

/**
 * States whose legislature issues a new member id every session (AZ, SD, WI) or on a move between chambers (VA, KS,
 * MA, MD): a person holding two of those ids is normal. Measured 2026-11-19 (legislatorSeatMatch.ts header; ADR 0009
 * § 7). No such id type is stored today; the rule is here so that adding one does not raise a false alarm.
 */
export const UNSTABLE_ID_TYPE = '^(az|sd|wi|va|ks|ma|md)-';

/** At most this many example labels are kept per count, so the run-log row stays small. */
export const EXAMPLES_PER_COUNT = 10;

export interface MemberIdHealth {
  counts: Record<string, number>;
  /** Up to EXAMPLES_PER_COUNT labels per count (none for name_rows: they are a backlog, not news). */
  examples: Record<string, string[]>;
}

export interface MemberIdHealthTables {
  /** Default essentials.legislative_politician_id_map. The control passes a temp copy it can tamper. */
  map?: string;
  /** Default essentials.politicians. Needs id, full_name, bioguide_id. */
  politicians?: string;
}

const ident = /^[a-z_][a-z0-9_]*(\.[a-z_][a-z0-9_]*)?$/;

export async function measureMemberIdHealth(db: Db, tables: MemberIdHealthTables = {}): Promise<MemberIdHealth> {
  const map = tables.map ?? 'essentials.legislative_politician_id_map';
  const pol = tables.politicians ?? 'essentials.politicians';
  for (const t of [map, pol]) if (!ident.test(t)) throw new Error(`memberIdHealth: not a table name: ${t}`);

  const counts: Record<string, number> = {};
  const examples: Record<string, string[]> = {};
  const listed = async (key: string, sql: string, params: unknown[] = []) => {
    const { rows } = await db.query<{ label: string }>(sql, params);
    counts[key] = rows.length;
    examples[key] = rows.slice(0, EXAMPLES_PER_COUNT).map((r) => r.label);
  };

  await listed('ids_on_two_people', `
    SELECT id_type || ' ' || id_value AS label FROM ${map}
     GROUP BY id_type, id_value HAVING count(DISTINCT politician_id) > 1 ORDER BY 1`);

  await listed('people_two_ids_one_type', `
    SELECT coalesce(p.full_name, m.politician_id::text) || ' (' || m.id_type || ' ' ||
           string_agg(m.id_value, ', ' ORDER BY m.id_value) || ')' AS label
      FROM ${map} m LEFT JOIN ${pol} p ON p.id = m.politician_id
     WHERE m.id_type !~ $1
     GROUP BY m.politician_id, p.full_name, m.id_type HAVING count(*) > 1 ORDER BY 1`, [UNSTABLE_ID_TYPE]);

  // The definition of essentials.legislator_member_id_gaps (CA_0402), against ${map}.
  await listed('state_legislators_no_openstates', `
    SELECT DISTINCT p.full_name || ' (' || upper(d.state) || ' ' || coalesce(d.label, d.district_type) || ')' AS label
      FROM essentials.office_current_holder och
      JOIN essentials.offices o ON o.id = och.office_id
      JOIN essentials.districts d ON d.id = o.district_id
      JOIN ${pol} p ON p.id = och.politician_id
     WHERE d.district_type IN ('STATE_UPPER', 'STATE_LOWER')
       AND NOT EXISTS (
         SELECT 1 FROM ${map} m
          WHERE m.politician_id = p.id AND m.id_type = 'openstates' AND m.match_method IN ('seat', 'id_crosswalk', 'manual'))
     ORDER BY 1`);

  // current_office_holders (the base view), not office_current_holder: see incumbency.ts on speed.
  await listed('congress_no_bioguide', `
    SELECT DISTINCT p.full_name || ' (' || upper(d.state) || ' ' || d.district_type || ')' AS label
      FROM essentials.current_office_holders coh
      JOIN essentials.offices o ON o.id = coh.office_id
      JOIN essentials.districts d ON d.id = o.district_id
      JOIN ${pol} p ON p.id = coh.politician_id
     WHERE d.district_type IN ('NATIONAL_LOWER', 'NATIONAL_UPPER')
       AND coalesce(o.title, '') NOT ILIKE 'Candidate for%'
       AND coalesce(o.title, '') NOT ILIKE '%shadow%'
       AND NOT EXISTS (SELECT 1 FROM ${map} m WHERE m.politician_id = p.id AND m.id_type = 'bioguide')
     ORDER BY 1`);

  const { rows: byName } = await db.query<{ id_type: string; n: number }>(
    `SELECT id_type, count(*)::int AS n FROM ${map} WHERE match_method = 'name' GROUP BY id_type ORDER BY id_type`);
  for (const r of byName) counts[`name_rows:${r.id_type}`] = r.n;

  const [schema, table] = pol.includes('.') ? pol.split('.') : [null, pol];
  const { rows: col } = await db.query(
    `SELECT 1 FROM information_schema.columns
      WHERE column_name = 'bioguide_id' AND table_name = $2 AND ($1::text IS NULL OR table_schema = $1)`,
    [schema, table]);
  if (col.length) {
    // Joins, not a correlated lookup per politician: one pass over each table.
    await listed('bioguide_column_differs', `
      WITH mb AS (
        SELECT politician_id, array_agg(id_value ORDER BY id_value) AS vals
          FROM ${map} WHERE id_type = 'bioguide' GROUP BY politician_id
      ), side AS (
        SELECT p.id, p.full_name, nullif(btrim(p.bioguide_id), '') AS col, mb.vals
          FROM ${pol} p LEFT JOIN mb ON mb.politician_id = p.id
         WHERE nullif(btrim(p.bioguide_id), '') IS NOT NULL OR mb.politician_id IS NOT NULL
      )
      SELECT coalesce(full_name, id::text) || ' (column ' || coalesce(col, 'empty') ||
             ', map ' || coalesce(array_to_string(vals, ', '), 'none') || ')' AS label
        FROM side
       WHERE vals IS NULL OR col IS NULL OR vals <> ARRAY[col]
       ORDER BY 1`);
  }
  return { counts, examples };
}

/** The report as lines, for the job log and the control script. */
export function formatMemberIdHealth(h: MemberIdHealth): string[] {
  return Object.keys(h.counts).sort().map((k) => {
    const ex = h.examples[k]?.length ? `: ${h.examples[k].join('; ')}${h.counts[k] > h.examples[k].length ? '; …' : ''}` : '';
    return `${k} = ${h.counts[k]}${ex}`;
  });
}

/**
 * The weekly `member-ids` job: the seat sync (applies), then the health check, then one ops.job_run_log row with both.
 * The row is written before any throw, so job-health sees a run that failed as well as one that passed. It throws when
 * a state's Open States file could not be read (as before), or when the health check itself failed.
 */
export async function runMemberIdsJob(pool: Pool): Promise<void> {
  const r = await syncMemberIds(pool, { apply: true });
  let health: MemberIdHealth | null = null;
  let healthError: string | null = null;
  try {
    health = await measureMemberIdHealth(pool);
    for (const line of formatMemberIdHealth(health)) console.info(`[member-ids] health: ${line}`);
  } catch (err) {
    healthError = (err as Error).message;
    console.error(`[member-ids] health check failed: ${healthError}`);
  }
  const metrics = {
    new_rows: r.fresh.length, confirmed: r.confirmed, conflicts: r.conflicts.length, blind: r.blind,
    health, health_error: healthError,
  };
  try {
    await pool.query(`INSERT INTO ops.job_run_log (job, ok, metrics) VALUES ('member-ids', $1, $2::jsonb)`,
      [r.blind.length === 0 && healthError === null, JSON.stringify(metrics)]);
  } catch (err) {
    console.error(`[member-ids] could not write ops.job_run_log: ${(err as Error).message}`);
  }
  if (r.blind.length) throw new Error(`member-ids: no Open States file read for ${r.blind.join(', ')}`);
  if (healthError) throw new Error(`member-ids: health check failed: ${healthError}`);
}
