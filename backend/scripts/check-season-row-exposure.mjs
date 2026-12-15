#!/usr/bin/env node
/**
 * check-season-row-exposure — fail when a browser role can read every row of a
 * season-scoped table straight from the Supabase data API.
 *
 * THE FAILURE THIS WATCHES (security audit 2026-12, finding D4-01). The rule is that
 * voters never see a draft season. The API keeps it: every reader in backend/src
 * excludes draft, and draftSeasonWrites.test.ts scans for one that does not. The
 * DATABASE kept nothing: `inform.politician_answers` and `inform.politician_context`
 * carried a read policy of `USING (true)` for `anon`, `inform` is a schema PostgREST
 * serves, and the publishable key is in every EV web page. One GET with that key,
 * filtered to the draft season, returned 4,824 rows (2026-11-28). CA_0439 fixed those
 * two tables. Nothing stopped the next table being made the same way. This does.
 *
 * WHAT IT FLAGS. A base or partitioned table that has ALL of:
 *   1. a schema the data API serves — read live from the `authenticator` role's
 *      `pgrst.db_schemas` setting, never from a copy here, so a newly served schema
 *      is covered the day it is served;
 *   2. a `season_id` column (pg_attribute, not information_schema: information_schema
 *      shows only the tables the CALLER holds a right on, and CI's login is
 *      `ev_ci_read`, so it would go blind on exactly the tables it cannot read);
 *   3. a PERMISSIVE read policy (FOR SELECT or FOR ALL) for `anon`, `authenticated`
 *      or PUBLIC whose USING clause is literally `true` (parentheses and spaces
 *      ignored);
 *   4. a SELECT grant to that same role, so the policy is reachable.
 * A season-scoped table that is public on purpose narrows its policy to published
 * seasons with `inform.published_season_ids()` (CA_0439, CA_0743). There is no
 * allowlist: no table in an exposed schema should hand out a draft season.
 *
 * NOT COVERED, on purpose:
 *   - Tables with row security OFF: check-rls-coverage.mjs fails on any of those a
 *     browser role can read, season or not.
 *   - Views and materialized views. Every EV view in an exposed schema runs with the
 *     caller's rights (audit §6), so it inherits the table's policy; a view without
 *     `security_invoker` is a separate check nobody has written yet.
 *   - A policy that is always true but not spelled `true` (`1 = 1`, `season_id IS
 *     NOT NULL`). Reading the shape of a predicate cannot prove what it admits.
 *   - A RESTRICTIVE policy that narrows a true one. None exists today; if one is
 *     added the check reports a false alarm, which is the safe direction.
 *
 * 🔴 POSITIVE CONTROL (the project's rule for any detector that reports "nothing
 * found"). A healthy database has no offender, so the control is MANUFACTURED: the
 * detector runs a second time with `$1` naming `inform.politician_answers`, whose
 * policies are then read as `true` IN THE QUERY. It must be flagged, for `anon` AND
 * for `authenticated`. If it is not, the detector is blind and the check ERRORS
 * (exit 2) instead of passing. The real run passes NULL, so both runs are the same
 * SQL text and differ only in that one parameter. Nothing is written: CI's login
 * cannot write. It also errors when it finds no served schema, or no season-scoped
 * table to examine, and it prints how many it examined.
 *
 * Live-DB check, so like check-rls-coverage it runs on the daily SCHEDULE, not on
 * push/PR: a policy changes when a migration is APPLIED, by hand, on the calendar —
 * a push applies nothing. It SKIPS itself green without DATABASE_URL (forks).
 *
 * Exit 0 = no season-scoped table is fully readable by a browser role (or skipped).
 * Exit 1 = at least one is. Exit 2 = error, including a blind detector.
 *
 * Usage:
 *   node scripts/check-season-row-exposure.mjs
 */
import 'dotenv/config';
import { pathToFileURL } from 'node:url';
import { Pool } from 'pg';

/** The table the positive control reads as if its read policy were `true`. */
export const CONTROL_TABLE = 'inform.politician_answers';

const BROWSER_ROLES = ['anon', 'authenticated'];

/**
 * The served schemas, parsed from `authenticator`'s `pgrst.db_schemas`. Shared by the
 * detector and the census so both see the same list.
 */
const EXPOSED_CTE = `
  exposed AS (
    SELECT DISTINCT btrim(s) AS nspname
      FROM pg_roles r
     CROSS JOIN LATERAL unnest(r.rolconfig) AS cfg
     CROSS JOIN LATERAL unnest(string_to_array(substring(cfg FROM '^pgrst\\.db_schemas=(.*)$'), ',')) AS s
     WHERE r.rolname = 'authenticator'
       AND cfg LIKE 'pgrst.db_schemas=%'
  ),
  seasonal AS (
    SELECT c.oid, n.nspname, c.relname
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      JOIN exposed e      ON e.nspname = n.nspname
     WHERE c.relkind IN ('r', 'p')
       AND EXISTS (SELECT 1 FROM pg_attribute a
                    WHERE a.attrelid = c.oid AND a.attname = 'season_id'
                      AND a.attnum > 0 AND NOT a.attisdropped)
  )`;

/**
 * The detector. 🔴 `$1` IS THE POSITIVE CONTROL: a table whose read policies are reported
 * as `USING (true)`. The real run passes NULL, which matches no table.
 */
export const DETECT_SQL = `
  WITH ${EXPOSED_CTE},
  pol AS (
    SELECT p.polrelid, p.polname, p.polroles,
           CASE WHEN p.polrelid = $1::regclass THEN 'true'
                ELSE pg_get_expr(p.polqual, p.polrelid) END AS qual
      FROM pg_policy p
     WHERE p.polcmd IN ('r', '*')
       AND p.polpermissive
  )
  SELECT t.nspname AS schema, t.relname AS name, pol.polname AS policy, rol.rolname AS role
    FROM seasonal t
    JOIN pol ON pol.polrelid = t.oid
    JOIN pg_roles rol ON rol.rolname = ANY ($2::text[])
   WHERE (0 = ANY (pol.polroles) OR rol.oid = ANY (pol.polroles))
     AND has_table_privilege(rol.oid, t.oid, 'SELECT')
     AND lower(regexp_replace(coalesce(pol.qual, ''), '[\\s()]', '', 'g')) = 'true'
   ORDER BY 1, 2, 4, 3`;

/** What the detector looked at, so a green run says how much it read. */
export const CENSUS_SQL = `
  WITH ${EXPOSED_CTE}
  SELECT (SELECT count(*) FROM exposed)::int  AS schemas,
         (SELECT count(*) FROM seasonal)::int AS tables,
         (SELECT count(*) FROM pg_policy p JOIN seasonal t ON t.oid = p.polrelid
           WHERE p.polcmd IN ('r', '*'))::int AS read_policies`;

/** Runs the whole check on one client. Returns { code, lines }. Writes nothing. */
export async function runCheck(client) {
  const lines = [];
  const census = (await client.query(CENSUS_SQL)).rows[0];
  if (census.schemas === 0) {
    return { code: 2, lines: ['FAIL (blind scan): no served schema found in authenticator\'s pgrst.db_schemas.'] };
  }
  if (census.tables === 0) {
    return { code: 2, lines: [`FAIL (blind scan): ${census.schemas} served schema(s), but no table with a season_id column.`] };
  }

  const offenders = (await client.query(DETECT_SQL, [null, BROWSER_ROLES])).rows;

  // ── Positive control: the same SQL, with CONTROL_TABLE's policies read as `true`.
  const planted = (await client.query(DETECT_SQL, [CONTROL_TABLE, BROWSER_ROLES])).rows;
  const seenFor = new Set(planted.filter((r) => `${r.schema}.${r.name}` === CONTROL_TABLE).map((r) => r.role));
  const missing = BROWSER_ROLES.filter((r) => !seenFor.has(r));
  if (missing.length > 0) {
    return {
      code: 2,
      lines: [
        `FAIL (blind scan): the planted control ${CONTROL_TABLE} was not flagged for: ${missing.join(', ')}.`,
        'Its policies were read as USING (true) and both browser roles hold SELECT on it, so the',
        'detector should have reported it. A green result from this detector would mean nothing.',
      ],
    };
  }

  const scope = `${census.tables} season-scoped table(s) and ${census.read_policies} read policy(ies) in ` +
    `${census.schemas} served schema(s); control ${CONTROL_TABLE} flagged for ${BROWSER_ROLES.join(' and ')}`;

  if (offenders.length === 0) {
    lines.push(`Season row exposure OK — no browser role can read every row of a season-scoped table. Examined ${scope}.`);
    return { code: 0, lines };
  }

  lines.push(
    `FAIL: ${offenders.length} read policy(ies) let a browser role read EVERY season of a season-scoped table,`,
    'draft seasons included, straight from the Supabase data API:',
    ...offenders.map((r) => `  ${r.schema}.${r.name}  policy "${r.policy}"  role ${r.role}  USING (true)`),
    '',
    'Narrow the policy to published seasons in a forward migration, as CA_0439 and CA_0743 do:',
    '  ALTER POLICY "<policy>" ON <schema>.<table>',
    '    USING (season_id IN (SELECT inform.published_season_ids()));',
    `Examined ${scope}.`,
  );
  return { code: 1, lines };
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain) {
  if (!process.env.DATABASE_URL) {
    console.log('SKIP: DATABASE_URL not set — this check needs a live database.');
    process.exit(0);
  }
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
  try {
    const client = await pool.connect();
    let result;
    try {
      result = await runCheck(client);
    } finally {
      client.release();
    }
    (result.code === 0 ? console.log : console.error)(result.lines.join('\n'));
    await pool.end();
    process.exit(result.code);
  } catch (err) {
    console.error('FAIL: check-season-row-exposure errored:', err.message);
    try { await pool.end(); } catch { /* already closed */ }
    process.exit(2);
  }
}
