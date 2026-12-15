/**
 * geoOverlapWarm — store every state's overlap answer before anyone asks for it,
 * then delete the answers to questions nobody is asking any more.
 *
 * WHY IT EXISTS. The durable store (CC_0511) removes the hourly recompute, but a
 * COLD store still makes the first visitor pay for it, and for a state that is
 * 3.3 seconds even warm — branch 3 runs ST_Intersection against a 12,103-vertex
 * outline for California. Civic Spaces reported it as a 7,199 ms app-boot call.
 * Warming the 53 G4000 seeds means no member is ever that first visitor.
 *
 * WHAT IT DOES, in this order:
 *   1. read the version;
 *   2. list the seeds of `seedMtfcc` (default G4000);
 *   3. skip the ones already stored at this (version, fingerprint);
 *   4. compute the rest and write them in ONE upsert;
 *   5. THEN sweep rows at any other version or fingerprint;
 *   6. log one line carrying all five numbers.
 *
 * 🔴 THE SWEEP IS LAST, AND THAT IS NOT TIDINESS. Sweeping first would leave a
 * window in which nothing at all is warm — the cold 7-second call this work
 * exists to remove, manufactured by the job that exists to prevent it.
 *
 * 🟢 IT IS A NEAR NO-OP WHEN EVERYTHING IS CURRENT: three queries and no
 * geometry. That matters because GEO_OVERLAP_WARM_ON_BOOT makes every API
 * instance run it on every deploy. A bounded, correct stampede on a cold store
 * is the trade the design accepts; an unbounded one on every restart is not.
 *
 * ⚠ THE SEED LISTING, MEASURED ON PROD 2026-11-24 WITH `EXPLAIN` (never ANALYZE):
 *
 *     Index Only Scan using geofence_boundaries_geo_id_mtfcc_key
 *       on geofence_boundaries  (cost=0.42..1296.42 rows=91 width=13)
 *       Index Cond: (mtfcc = 'G4000'::text)
 *
 *   The unique key is `(geo_id, mtfcc)` and Postgres 17 cannot skip into the
 *   middle of a composite index, so `mtfcc = …` does NOT lead it and the scan
 *   walks the whole index. It is still cheap — ~1,296, and INDEX ONLY, so it
 *   never touches the 158 MB heap. It returns 53 rows (estimate 91).
 *   🔴 SELECT geo_id, mtfcc ONLY. Adding `geometry` would detoast every polygon
 *   in the table to list 53 state outlines.
 *
 * ⚠ Render cron schedules live in EmpoweredVote/ev-infra's render.yaml, never
 *   here: `ev-jobs-geo-overlap-warm`, hourly at :40. The cron runs
 *   runGeoOverlapWarmJob (below), which logs each run for job-health.
 *
 * Design: docs/superpowers/specs/2026-11-24-geo-overlap-precompute-design.md
 */

import { pool } from './db.js';
import type { GeoPair } from './geoIdGuard.js';
import { computeOverlapPairs, OVERLAP_QUERY_FINGERPRINT } from './essentialsBrowseService.js';
import {
  seedKey,
  readGeofenceVersion,
  readStoredPairs,
  writeStoredPairs,
  sweepSupersededPairs,
} from './geoOverlapStore.js';

export interface WarmResult {
  /** The geofence version everything was written at, or null if it was unreadable. */
  version: string | null;
  /** The resolver fingerprint those rows were written under. */
  fingerprint: string;
  /** Seeds listed (53 G4000 rows on prod). 0 when the version was unreadable and nothing was listed. */
  seeds: number;
  /** Seeds computed and stored by this run. */
  computed: number;
  /** Seeds already stored at this (version, fingerprint) — the skipped ones. */
  alreadyCurrent: number;
  /** Rows deleted because they answered a superseded question. */
  swept: number;
  /** Seeds whose computation threw. They are skipped, never stored half-done. */
  failed: number;
}

/**
 * How long one seed's compute may take.
 *
 * 🔴 MEASURED, AND IT IS NOT A ROUND NUMBER PULLED OUT OF THE AIR. `ev_api`
 * carries statement_timeout = 30 s. Timing all 53 G4000 seeds on prod
 * 2026-11-24: 52 of them finish inside 3.8 s and the whole set costs 122 s —
 * but one of those "53 states" is `US`, the WHOLE COUNTRY, which resolves
 * 40,899 pairs in 83 SECONDS. At 30 s the job dies on that seed every run and
 * warms nothing after it.
 *
 * ⚠ IT GOES ON THE CONNECTION, NOT ON A FUNCTION. The same lesson is written at
 * load-state-tiger-boundaries.ts: a function-level `SET statement_timeout` is
 * applied after the statement's timer is already armed and does not reschedule
 * it. Two probe functions, one with the SET and one without, both died at
 * exactly 30 s.
 */
const WARM_STATEMENT_TIMEOUT = '600s';

export async function warmGeoOverlapPairs(
  opts: { seedMtfcc?: string; dryRun?: boolean } = {}
): Promise<WarmResult> {
  const seedMtfcc = opts.seedMtfcc ?? 'G4000';
  const dryRun = opts.dryRun ?? false;
  const fingerprint = OVERLAP_QUERY_FINGERPRINT;
  const started = Date.now();

  // 0. Our own connection, so the timeout above applies to every query below and
  //    to nothing else in the process.
  const db = await pool.connect();
  try {
    await db.query(`SET statement_timeout = '${WARM_STATEMENT_TIMEOUT}'`);

    // 1. The version, first. Everything written below is tagged with this value,
    //    and a run that cannot read it must not guess one.
    const version = await readGeofenceVersion(db);
    if (version === null) {
      console.log(
        `[geo-overlap-warm] no geofence version readable — nothing warmed. ` +
          `This is the expected shape of a deploy that landed before CC_0511 was applied.`
      );
      return { version: null, fingerprint, seeds: 0, computed: 0, alreadyCurrent: 0, swept: 0, failed: 0 };
    }

    // 2. The seeds.
    const { rows } = await db.query(
      `SELECT geo_id, mtfcc
         FROM essentials.geofence_boundaries
        WHERE mtfcc = $1
        ORDER BY geo_id`,
      [seedMtfcc]
    );
    const seeds: GeoPair[] = rows.map((r) => ({
      geo_id: r.geo_id as string,
      mtfcc: r.mtfcc as string,
    }));

    // 3. What is already current. A hit here is a seed this run must not touch.
    const stored = await readStoredPairs(seeds, version, fingerprint, db);
    const alreadyCurrent = stored.size;
    const missing = seeds.filter((s) => !stored.has(seedKey(s)));

    // 4. Compute the rest, then write them all in ONE upsert.
    //
    // ⚠ No filterSeedsPresent here, deliberately: these seeds came OUT of
    //   geofence_boundaries three queries ago, so the check that keeps the read
    //   path's caller-supplied seeds out of the primary key has nothing to do.
    //
    // 🔴 ONE SEED'S FAILURE MUST NOT COST THE OTHERS THEIR WARM STATE. The
    //   pathological seed exists and is named above; a run that aborts on it
    //   leaves every seed after it in the listing cold, for ever, because the
    //   next run aborts in the same place.
    const entries: Array<{ seed: GeoPair; pairs: GeoPair[] }> = [];
    const failures: string[] = [];
    for (const seed of missing) {
      try {
        entries.push({ seed, pairs: await computeOverlapPairs([seed], db) });
      } catch (err) {
        failures.push(seedKey(seed));
        console.warn(
          `[geo-overlap-warm] ${seedKey(seed)} failed to compute — skipped, not stored:`,
          err instanceof Error ? err.message : err
        );
      }
    }
    if (entries.length > 0 && !dryRun) {
      await writeStoredPairs(entries, version, fingerprint, db);
    }

    // 5. The sweep, LAST. See the header.
    //
    // 🔴 AND ONLY IF THE VERSION HELD STILL. Step 1 read it up to 124 seconds
    //    ago. If an ingest bumped it since, live requests have been writing
    //    CORRECT rows at the new version — and a sweep holding the OLD one
    //    deletes every one of them, while this run's own rows are already
    //    unreadable. That is an empty store and a cold window for every state,
    //    caused by the job whose whole purpose is to prevent exactly that. The
    //    next run sweeps; nothing is lost but one cycle.
    let swept = 0;
    if (!dryRun) {
      const versionNow = await readGeofenceVersion(db);
      if (versionNow === version) {
        swept = await sweepSupersededPairs(version, fingerprint, db);
      } else {
        console.warn(
          `[geo-overlap-warm] the geofence version moved ${version} -> ${versionNow} during this ` +
            `run — SWEEP SKIPPED, because sweeping at ${version} would delete the rows written at ` +
            `${versionNow}. The next run sweeps.`
        );
      }
    }

    const result: WarmResult = {
      version,
      fingerprint,
      seeds: seeds.length,
      computed: entries.length,
      alreadyCurrent,
      swept,
      failed: failures.length,
    };

    // 6. One line, every number, and the elapsed time. A green run can be a
    //    no-op; this is how a reader tells which it was without re-deriving it.
    console.log(
      `[geo-overlap-warm]${dryRun ? ' DRY RUN' : ''} mtfcc=${seedMtfcc} ` +
        `version=${version} fingerprint=${fingerprint} seeds=${seeds.length} ` +
        `computed=${result.computed} alreadyCurrent=${result.alreadyCurrent} ` +
        `swept=${result.swept} failed=${result.failed}` +
        `${failures.length > 0 ? ` (${failures.join(', ')})` : ''} in ${Date.now() - started}ms`
    );

    return result;
  } finally {
    // 🔴 THE RAISED TIMEOUT MUST NOT LEAVE WITH THE CONNECTION. A bare
    //    `SET statement_timeout` outside a transaction is a SESSION setting, and
    //    release() hands the connection back to the idle pool still carrying it.
    //    With GEO_OVERLAP_WARM_ON_BOOT set, one connection per boot would then
    //    serve ordinary requests with no 30-second guard — silently, and that
    //    guard is what stops a runaway query pinning a connection.
    //
    //    The house precedent (contributionTotals.ts:34) scopes the raise with
    //    BEGIN / SET LOCAL / COMMIT. That shape is wrong HERE, because this run
    //    takes up to 124 seconds and a transaction open that long holds a
    //    snapshot against a table other sessions are loading. So: reset
    //    explicitly, and if the reset itself cannot run, DESTROY the connection
    //    rather than return a tainted one to the pool.
    try {
      await db.query('RESET statement_timeout');
      db.release();
    } catch {
      db.release(true);
    }
  }
}

/**
 * The Render cron entry point (`ev-jobs-geo-overlap-warm`, hourly at :40): warm, then write one ops.job_run_log row
 * (CA_0446) so job-health can see the run — no row in 3 hours, fewer than 53 seeds or any failed seed is a problem
 * there (jobHealth.ts). Only the cron logs a row: the boot warm and the boundary loaders call warmGeoOverlapPairs
 * directly, and their runs prove nothing about the schedule.
 *
 * A row is written only when the warm returned. A run that threw writes none, so it reads as a missed run, and
 * Render's failure email covers the throw itself.
 */
export async function runGeoOverlapWarmJob(
  opts: {
    warm?: () => Promise<WarmResult>;
    recordRun?: (ok: boolean, metrics: Record<string, unknown>) => Promise<void>;
  } = {}
): Promise<WarmResult> {
  const warm = opts.warm ?? (() => warmGeoOverlapPairs());
  const recordRun =
    opts.recordRun ??
    (async (ok, metrics) => {
      await pool.query(
        `INSERT INTO ops.job_run_log (job, ok, metrics) VALUES ('geo-overlap-warm', $1, $2::jsonb)`,
        [ok, JSON.stringify(metrics)]
      );
    });
  const r = await warm();
  await recordRun(r.version !== null && r.failed === 0, {
    version: r.version,
    fingerprint: r.fingerprint,
    seeds: r.seeds,
    computed: r.computed,
    alreadyCurrent: r.alreadyCurrent,
    swept: r.swept,
    failed: r.failed,
  });
  return r;
}
