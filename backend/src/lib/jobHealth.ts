/**
 * jobHealth — the alarm for scheduled jobs that fail or stop running.
 *
 * ev-cto task 2026-09-14-cron-failure-alerting. The donor-name refresh failed 54 nights
 * in a row (2026-07-23 → 2026-09-14) and nothing said a word. This reads every job's run
 * history once a day and sends ONE email when something is wrong. On a healthy day it
 * sends nothing and writes nothing — a daily "all fine" email is how alarms get ignored.
 *
 * WHAT WATCHES WHAT
 *   - Render cron services: Render itself emails every workspace admin when a cron run
 *     exits non-zero (workspace notification setting "failure", email on; every
 *     ev-jobs-* service inherits it). This check adds proof-of-run staleness on top, for
 *     the failure Render cannot see: a job that stopped being scheduled, or that exits 0
 *     having done nothing.
 *   - The weekly record-topics run on the operator's Mac (rule (g)): it leaves no mark of its own, so a queue whose
 *     oldest bill is over 9 days old is the sign it stopped.
 *   - The id map (rule (j), ADR 0009 § 7): the weekly member-ids step logs health counts; a rise from the week
 *     before is a problem (src/lib/memberIdHealth.ts).
 *   - pg_cron (Supabase Cron): Supabase has no built-in alert, so this is the only
 *     watcher. Read through ops.pg_cron_health() / ops.http_trigger_health() (CA_0332),
 *     because ev_api cannot read the cron schema.
 *
 *   - The Resend key (rule (h), ev-cto watchlist #110): this alarm sends through Resend, so a
 *     revoked key would silence it along with every other email. The check runs as the
 *     Render cron `ev-jobs-job-health`, not pg_cron: when the alert email cannot be sent,
 *     runJobHealthCheck throws, the run exits 1, and Render's own failure email (sent by
 *     Render, not Resend) reaches the admins. A pg_cron-triggered run had no such path —
 *     a throw became an HTTP 500 that only this check reads.
 *
 *   - Disk reads (rule (l), big-table read guard 3, 2026-12-10): any query whose pg_stat_statements block-read count grew by
 *     more than 1 GiB since the last daily check (src/lib/readVolume.ts, CA_0706). Emailed only for a NEW offender
 *     or a query whose daily read jumped to 3x what it was last emailed at; a repeat goes to the log only (Chris,
 *     2026-12-10; the emailed list is ops.statement_read_reported, CA_0710). Today's counters and the emailed list are
 *     saved only after the run ends cleanly (not in a JOB_HEALTH_STALE_OVERRIDE_MINUTES test run), so a run whose
 *     email failed re-reports the same reads next day.
 *
 *   - New officeholders with an empty profile (rule (m), 2026-12-22): Mondays only, one summary line for people who took
 *     office 7 to 60 days ago and still have no photo or contact details (src/lib/officeholderProfiles.ts).
 *
 * Proof-of-run signals come from the manifest in docs/JOB-API-SPLIT.md; keep RENDER_PROOFS in
 * step with it.
 */
import { pool } from './db.js';
import { sendEmail } from './emailService.js';
import { BURST_WINDOW_START_SQL } from './fecBurstResume.js';
import { probeResendKey } from './resendKeyCheck.js';
import { daysBefore, loadFollowUps, PROFILE_GRACE_DAYS, PROFILE_WINDOW_DAYS, profileGapSummary, readNewOfficeholders } from './officeholderProfiles.js';
import { READ_VOLUME_MAX_LINES, readVolumeLogLines, readVolumeProblems, runReadVolumeCheck, saveReported, saveSnapshot } from './readVolume.js';
import {
  evaluate,
  LEGISCAN_EMPTY_RUNS,
  formatProblemLine,
  archiveBacklog,
  clearedLines,
  type ArchiveGap,
  type HeldDataset,
  type FecCoverageRow,
  type HttpRow,
  type LegiscanRunRow,
  type MemberIdHealthRun,
  type PgCronRow,
  type Problem,
  type ProofRow,
  type QueueRow,
  type RunPlausibilityRow,
  type StrandedRow,
} from './jobHealthRules.js';

const HOURS = 60;
const DAYS = 24 * HOURS;

/**
 * Render cron jobs and the durable write that proves each one ran.
 *
 * A service suspended on purpose carries `suspendedSince`: its staleness is not reported, but a run after that
 * date is (the mark is then stale).
 *
 * Deliberately NOT here — Render's own failure email is its only watcher:
 *  - ev-jobs-trivia-election-detection: writes nothing on a day with zero races.
 */
export const RENDER_PROOFS: Array<{ job: string; maxAgeMinutes: number; sql: string; suspendedSince?: Date; proofLiveSince?: Date }> = [
  {
    job: 'ev-jobs-fec-burst',
    maxAgeMinutes: 48 * HOURS,
    sql: `SELECT max(completed_at) AS newest FROM transparent_motivations.ingestion_runs
          WHERE adapter_name = 'fec' AND status IN ('completed', 'completed_with_warning')
            AND started_at > now() - interval '60 days'`,
  },
  {
    // Logged as the LAST step of a run that got to the end (pacCareerJob.ts logFinishedRun). It used to read
    // fec_pac_efiling_days, which the run writes early: from 2026-11-21 to 2026-12-11 the job crashed every night
    // (out of memory) after that write, and this check called it healthy.
    job: 'ev-jobs-pac-career-nightly',
    maxAgeMinutes: 48 * HOURS,
    sql: `SELECT max(finished_at) AS newest FROM ops.job_run_log WHERE job = 'pac-career-nightly' AND ok`,
  },
  {
    // Same as the nightly: it used to read fec_candidate_ids.totals_fetched_at, written before the crash.
    // proofLiveSince: the hand deploy of #2201 (auto-deploy is off), Thu 2026-12-11 20:14 UTC, after that week's
    // Wednesday run. The first run that can write this proof is Wed 2026-12-16 15:00 UTC; until 9 days after the
    // deploy, a missing row is not news. Remove the mark once a row exists.
    job: 'ev-jobs-pac-career-weekly',
    maxAgeMinutes: 9 * DAYS,
    sql: `SELECT max(finished_at) AS newest FROM ops.job_run_log WHERE job = 'pac-career-weekly' AND ok`,
    proofLiveSince: new Date('2026-12-11T20:14:00Z'),
  },
  {
    // 🔴 SUSPENDED in Render 2026-12-09 16:26 UTC on purpose (ev-infra #36: almost nobody plays Civic Trivia), and
    // weekly (Mondays 07:00 UTC) since ev-infra #34. Suspension is not a blueprint field, so this mark is how the
    // check knows. If the job runs again, job-health reports this mark as stale: then delete suspendedSince.
    job: 'ev-jobs-trivia-pipeline',
    maxAgeMinutes: 9 * DAYS,
    sql: `SELECT max(created_at) AS newest FROM trivia.generation_jobs`,
    suspendedSince: new Date('2026-12-09T16:26:47Z'),
  },
  {
    // Advances on an unchanged (304) day too: markNotModified sets last_sync_at.
    job: 'ev-jobs-cal-access (cal-access)',
    maxAgeMinutes: 48 * HOURS,
    sql: `SELECT max(last_sync_at) AS newest FROM transparent_motivations.data_source_metadata
          WHERE source_system = 'cal_access_zip_etag'`,
  },
  {
    // The Indiana download is unconditional, so its per-year ETag row is written every run.
    job: 'ev-jobs-cal-access (indiana)',
    maxAgeMinutes: 48 * HOURS,
    sql: `SELECT max(last_sync_at) AS newest FROM transparent_motivations.data_source_metadata
          WHERE source_system LIKE 'indiana_zip_etag_%'`,
  },
  {
    // Writes its table only when leadership changes, so each finished run logs a row instead (CA_0446). It runs at
    // least every Monday (leadershipDrift/schedule.ts), so 8 days without a row means it stopped.
    job: 'ev-jobs-leadership-drift',
    maxAgeMinutes: 8 * DAYS,
    sql: `SELECT max(finished_at) AS newest FROM ops.job_run_log WHERE job = 'leadership-drift'`,
  },
  {
    // The bill tables change only when a state's dataset changed, so each scheduled run logs a row instead (rule (i)
    // reads the same rows). Weekly, Sundays 14:00 UTC: 9 days is one missed run plus two days.
    job: 'ev-jobs-legiscan',
    maxAgeMinutes: 9 * DAYS,
    sql: `SELECT max(finished_at) AS newest FROM ops.job_run_log WHERE job = 'legiscan'`,
  },
  {
    // The member-ids step of the same cron (runs first) logs its own row with the id map's health counts (rule (j)).
    job: 'ev-jobs-legiscan (member-ids)',
    maxAgeMinutes: 9 * DAYS,
    sql: `SELECT max(finished_at) AS newest FROM ops.job_run_log WHERE job = 'member-ids'`,
  },
  {
    // Hourly at :40 (created 2026-11-25). The store it writes changes only when a boundary or the resolver moves, so
    // each cron run logs a row instead (geoOverlapWarm.ts runGeoOverlapWarmJob). 3 hours is two missed runs.
    job: 'ev-jobs-geo-overlap-warm',
    maxAgeMinutes: 3 * HOURS,
    sql: `SELECT max(finished_at) AS newest FROM ops.job_run_log WHERE job = 'geo-overlap-warm'`,
  },
  {
    // Monthly, 1st at 14:00 UTC (decision 0043); logs a row after the email is sent (reachReportJob.ts). 40 days is
    // one missed run plus slack. proofLiveSince: the first run is 2027-01-01, so until 40 days after this mark a
    // missing row is not news. 🔴 Auto-deploy is OFF on this cron: it writes no row until someone deploys it by hand.
    // Remove the mark once a row exists.
    job: 'ev-jobs-reach-report',
    maxAgeMinutes: 40 * DAYS,
    sql: `SELECT max(finished_at) AS newest FROM ops.job_run_log WHERE job = 'reach-report'`,
    proofLiveSince: new Date('2026-12-14T00:00:00Z'),
  },
  {
    job: 'ev-jobs-la-county-netfile',
    maxAgeMinutes: 40 * DAYS,
    sql: `SELECT max(completed_at) AS newest FROM transparent_motivations.ingestion_runs
          WHERE adapter_name = 'la_county_netfile' AND status = 'completed'`,
  },
  {
    job: 'ev-jobs-ocpf',
    maxAgeMinutes: 40 * DAYS,
    sql: `SELECT max(completed_at) AS newest FROM transparent_motivations.ingestion_runs
          WHERE adapter_name = 'ocpf' AND status = 'completed'`,
  },
];

/**
 * What the newest logged run of a job read, against the range a healthy run reads (rule (f)). Reads one row per job
 * through the (job, finished_at) index of ops.job_run_log.
 */
export const RUN_PLAUSIBILITY: Array<{ job: string; metric: string; min: number; max: number; sql: string }> = [
  {
    // 27 current federal leadership rows on 2026-11-29 (CA_0444). Far fewer means a broken read of our table; far more
    // means rows were added without old ones being ended.
    job: 'ev-jobs-leadership-drift',
    metric: 'current federal leadership rows',
    min: 20,
    max: 40,
    sql: `SELECT finished_at, (metrics->>'ours_rows')::int AS value FROM ops.job_run_log
          WHERE job = 'leadership-drift' ORDER BY finished_at DESC LIMIT 1`,
  },
  {
    // The local bodies' officer rows (leadershipDrift/localBodies.ts): LA County Chair and Chair Pro Tem, Bloomington
    // President, Vice President and Parliamentarian. Exactly 5: the job only ever ends one row as it inserts its
    // successor, so any other count means a broken read or a hand edit. Read from the newest run that logged it, so
    // runs from before the local half existed (2026-11-30) are not read as a count of none.
    job: 'ev-jobs-leadership-drift',
    metric: 'current local board officer rows',
    min: 5,
    max: 5,
    sql: `SELECT finished_at, (metrics->>'local_rows')::int AS value FROM ops.job_run_log
          WHERE job = 'leadership-drift' AND metrics ? 'local_rows' ORDER BY finished_at DESC LIMIT 1`,
  },
  {
    // The 53 G4000 rows (the states and territories, plus `US`) the warm lists. Exactly 53 since 2026-11-24; fewer means a broken
    // listing or a run that found no version (it logs 0). If a G4000 row is ever added or removed on purpose, change
    // this range with it.
    job: 'ev-jobs-geo-overlap-warm',
    metric: 'state seeds',
    min: 53,
    max: 53,
    sql: `SELECT finished_at, (metrics->>'seeds')::int AS value FROM ops.job_run_log
          WHERE job = 'geo-overlap-warm' ORDER BY finished_at DESC LIMIT 1`,
  },
  {
    // A seed whose compute threw is skipped and stays cold until a run computes it (geoOverlapWarm.ts).
    job: 'ev-jobs-geo-overlap-warm',
    metric: 'failed seeds',
    min: 0,
    max: 0,
    sql: `SELECT finished_at, (metrics->>'failed')::int AS value FROM ops.job_run_log
          WHERE job = 'geo-overlap-warm' ORDER BY finished_at DESC LIMIT 1`,
  },
];

/**
 * The last COMPLETE FEC burst window — 06:00 UTC yesterday to 06:00 UTC today (relative to the
 * newest burst) — against the confirmed source list. Not today's window: this check runs at 13:00
 * UTC, while a burst may still be walking. Small tables only (ingestion_runs is ~270k rows and
 * read through its politician_source_id index; politician_sources is small).
 */
export const FEC_COVERAGE_SQL = `
  WITH w AS (SELECT (${BURST_WINDOW_START_SQL}) - interval '1 day' AS ws),
  confirmed AS (
    SELECT id FROM transparent_motivations.politician_sources
     WHERE source_system IN ('fec_house', 'fec_senate') AND research_status = 'confirmed'
  )
  SELECT w.ws AS window_start,
         (SELECT count(*) FROM confirmed)::int AS sources,
         (SELECT count(DISTINCT r.politician_source_id)
            FROM transparent_motivations.ingestion_runs r
            JOIN confirmed c ON c.id = r.politician_source_id
           WHERE r.adapter_name = 'fec'
             AND r.status IN ('completed', 'completed_with_warning')
             AND r.started_at >= w.ws AND r.started_at < w.ws + interval '1 day')::int AS covered
    FROM w
`;

/**
 * The assert jobs and the table each one asserts on (every one reads only that table's newest row). The assert reads only the newest row; when a person fixes the
 * cause and re-runs the check by hand, a passing row lands there, but cron.job_run_details still holds the failed
 * assert until next week. A passing newest row newer than the failure clears it (2026-12-14: both asserts failed early
 * morning, both were fixed that afternoon, and the alert ran on). Small tables (one row a day at most, plus hand runs).
 * Read the newest row in the same order the assert functions do (ran_at, then id): two runs in one transaction share
 * now(), and ran_at alone can pick the older, passing row.
 */
export const ASSERT_RESULT_TABLES: Record<string, string> = {
  'anon-execute-sweep-assert': 'treasury.anon_execute_runs',
  'ev-designation-sweep-assert': 'essentials.office_designation_sweeps',
  'frozen-invariant-assert': 'treasury.frozen_invariant_runs',
  'out-of-period-assert': 'treasury.out_of_period_runs',
  'transaction-tree-assert': 'treasury.transaction_tree_runs',
  'zero-baseline-tie-assert': 'treasury.zero_baseline_tie_runs',
};

/**
 * pg_cron jobs that raise to say work is owed, not that something broke. Each raise is reported for its 24 hours and
 * then dropped: "the latest run failed and none has passed since" would repeat a weekly reminder in every daily email.
 * ev-designation-review-weekly raises when a rotating Mayor or Vice Mayor title has lapsed with no successor recorded.
 */
const REMINDER_JOBS = new Set(['ev-designation-review-weekly']);

/** The pg_cron rows rule (a)/(b) reads, with the latest-run and fixed-by-hand facts filled in. Reads only. */
export async function readPgCron(): Promise<PgCronRow[]> {
  const pgCron = (await pool.query<PgCronRow>(`SELECT * FROM ops.pg_cron_health()`)).rows;
  // Read again over 35 days (covers a monthly job) for one fact the 24h read cannot give: did the LATEST run fail.
  // newest_fail_at equals last_start exactly when the newest run is a failure (both are its start_time).
  const latest = (await pool.query<{ jobname: string; last_start: Date | null; newest_fail_at: Date | null; newest_fail_message: string | null }>(
    `SELECT jobname, last_start, newest_fail_at, newest_fail_message FROM ops.pg_cron_health(interval '35 days')`)).rows;
  const latestByName = new Map(latest.map((r) => [r.jobname, r]));
  for (const j of pgCron) {
    if (REMINDER_JOBS.has(j.jobname)) continue;
    const l = latestByName.get(j.jobname);
    j.latest_run_failed = !!(l?.newest_fail_at && l.last_start && l.newest_fail_at.getTime() >= l.last_start.getTime());
    j.latest_fail_message = j.latest_run_failed ? l!.newest_fail_message : null;
  }
  for (const j of pgCron) {
    const table = ASSERT_RESULT_TABLES[j.jobname];
    if (!table) continue;
    const row = (await pool.query<{ ran_at: Date; ok: boolean }>(`SELECT ran_at, ok FROM ${table} ORDER BY ran_at DESC, id DESC LIMIT 1`)).rows[0];
    j.newest_ok_result_at = row?.ok ? row.ran_at : null;
  }
  return pgCron;
}

export interface JobHealthResult {
  problems: Problem[];
  lines: string[];
  emailed: boolean;
}

/**
 * Run every check; email once if anything is wrong.
 * JOB_HEALTH_STALE_OVERRIDE_MINUTES (testing only) replaces every staleness threshold.
 * Throws if there are problems and the email could not be sent — an alarm that cannot
 * ring must fail loudly in the job log.
 */
export async function runJobHealthCheck(): Promise<JobHealthResult> {
  const now = new Date();
  const overrideRaw = process.env.JOB_HEALTH_STALE_OVERRIDE_MINUTES;
  const staleOverrideMinutes = overrideRaw ? Number(overrideRaw) : undefined;
  if (staleOverrideMinutes !== undefined && !(staleOverrideMinutes > 0)) {
    throw new Error(`JOB_HEALTH_STALE_OVERRIDE_MINUTES must be a positive number, got "${overrideRaw}"`);
  }

  const pgCron = await readPgCron();
  const http = (await pool.query<HttpRow>(`SELECT * FROM ops.http_trigger_health()`)).rows;
  const stranded = (
    await pool.query<StrandedRow>(
      `SELECT adapter_name, count(*)::int AS runs, min(started_at) AS oldest_start
       FROM transparent_motivations.ingestion_runs
       WHERE status = 'running' AND started_at < now() - interval '24 hours'
       GROUP BY adapter_name ORDER BY adapter_name`,
    )
  ).rows;
  const proofs: ProofRow[] = [];
  for (const p of RENDER_PROOFS) {
    const { rows } = await pool.query<{ newest: Date | null }>(p.sql);
    proofs.push({ job: p.job, newest: rows[0]?.newest ?? null, maxAgeMinutes: p.maxAgeMinutes, suspendedSince: p.suspendedSince, proofLiveSince: p.proofLiveSince });
  }

  const fecCoverage = (await pool.query<FecCoverageRow>(FEC_COVERAGE_SQL)).rows[0] ?? null;

  const plausibility: RunPlausibilityRow[] = [];
  for (const p of RUN_PLAUSIBILITY) {
    const row = (await pool.query<{ finished_at: Date; value: number | null }>(p.sql)).rows[0];
    plausibility.push({ job: p.job, metric: p.metric, min: p.min, max: p.max, finishedAt: row?.finished_at ?? null, value: row?.value ?? null });
  }

  // Bills waiting for the weekly Mac run. The queue is small (empty after each run); no index on queued_at needed.
  const queueRow = (
    await pool.query<{ count: number; oldest_queued_at: Date | null }>(
      `SELECT count(*)::int AS count, min(queued_at) AS oldest_queued_at FROM essentials.bill_topic_queue`,
    )
  ).rows[0];
  const queue: QueueRow = { count: queueRow?.count ?? 0, oldestQueuedAt: queueRow?.oldest_queued_at ?? null };

  // Rule (i): the newest ev-jobs-legiscan runs, through the (job, finished_at) index.
  const legiscanRuns: LegiscanRunRow[] = (
    await pool.query<{ finished_at: Date; ok: boolean; metrics: Record<string, unknown> }>(
      `SELECT finished_at, ok, metrics FROM ops.job_run_log WHERE job = 'legiscan'
       ORDER BY finished_at DESC LIMIT ${LEGISCAN_EMPTY_RUNS}`,
    )
  ).rows.map((r) => ({
    finishedAt: r.finished_at,
    ok: r.ok,
    states: Number(r.metrics.states ?? 0),
    loaded: Number(r.metrics.loaded ?? 0),
    failedStates: Array.isArray(r.metrics.failed_states) ? (r.metrics.failed_states as string[]) : [],
    datasetRefusals: Array.isArray(r.metrics.dataset_refusals) ? (r.metrics.dataset_refusals as string[]) : [],
  }));

  // Rule (j): the two newest member-ids runs, through the same index.
  const memberIdHealthRuns: MemberIdHealthRun[] = (
    await pool.query<{ finished_at: Date; metrics: { health?: { counts?: Record<string, number>; examples?: Record<string, string[]> } | null } }>(
      `SELECT finished_at, metrics FROM ops.job_run_log WHERE job = 'member-ids' ORDER BY finished_at DESC LIMIT 2`,
    )
  ).rows.map((r) => ({
    finishedAt: r.finished_at,
    counts: r.metrics.health?.counts ?? null,
    examples: r.metrics.health?.examples ?? {},
  }));

  // Rule (k): imported LegiScan datasets with no copy in the bucket, and the hold (CA_0576). Both small. A failed read
  // is reported as a problem, never skipped.
  let archiveGaps: ArchiveGap[] = [];
  let archiveHeld: HeldDataset[] = [];
  let archiveCheckError: string | undefined;
  try {
    archiveGaps = (
      await pool.query<{ jurisdiction: string; session_id: number; dataset_hash: string; imported_at: Date; held: boolean }>(
        `SELECT jurisdiction, session_id, dataset_hash, imported_at, held FROM ops.legiscan_archive_gaps()`,
      )
    ).rows.map((r) => ({ jurisdiction: r.jurisdiction, sessionId: r.session_id, hash: r.dataset_hash, importedAt: r.imported_at, held: r.held }));
    archiveHeld = (
      await pool.query<{ state: string; session_id: number; dataset_hash: string; held_at: Date; attempts: number; last_error: string | null; zip_bytes: number }>(
        `SELECT state, session_id, dataset_hash, held_at, attempts, last_error, zip_bytes FROM ops.legiscan_archive_hold ORDER BY held_at`,
      )
    ).rows.map((r) => ({
      state: r.state, sessionId: r.session_id, hash: r.dataset_hash, heldAt: r.held_at, attempts: r.attempts, lastError: r.last_error, bytes: r.zip_bytes,
    }));
  } catch (err) {
    archiveCheckError = (err as Error).message;
  }

  const resendKey = await probeResendKey();
  if (resendKey.state === 'unknown') console.warn(`[job-health] could not tell whether Resend accepts the key: ${resendKey.detail}`);

  // Rule (l): disk reads per query since the last daily check. A failed read is reported as a problem, never skipped.
  let readVolume: Awaited<ReturnType<typeof runReadVolumeCheck>> | null = null;
  let readVolumeError: string | undefined;
  try {
    readVolume = await runReadVolumeCheck(pool, undefined, now);
  } catch (err) {
    readVolumeError = (err as Error).message;
  }
  const saveReadSnapshot = async () => {
    if (!readVolume || staleOverrideMinutes !== undefined) return;
    try {
      await saveSnapshot(pool, readVolume.counters, now);
    } catch (err) {
      console.error(`[job-health] could not save the read-volume snapshot (tomorrow's window will be longer): ${(err as Error).message}`);
    }
    try {
      const { alert, repeat } = readVolume.classified;
      await saveReported(pool, alert.slice(0, READ_VOLUME_MAX_LINES), repeat, readVolume.texts, now);
    } catch (err) {
      console.error(`[job-health] could not save the read-volume reported list (the same queries will be emailed again): ${(err as Error).message}`);
    }
  };

  // Rule (m): Mondays (UTC) only, and never in a TEST run. A failed read is reported as a problem, never skipped.
  const profileProblems: Problem[] = [];
  if (now.getUTCDay() === 1 && staleOverrideMinutes === undefined) {
    try {
      const people = await readNewOfficeholders(pool, daysBefore(now, PROFILE_WINDOW_DAYS), daysBefore(now, PROFILE_GRACE_DAYS));
      const what = profileGapSummary(people, loadFollowUps(), daysBefore(now, 0));
      console.info(`[job-health] officeholder profiles: ${people.length} new officeholder(s) checked`);
      if (what) profileProblems.push({ job: 'officeholder-profiles', what, since: null });
    } catch (err) {
      profileProblems.push({ job: 'officeholder-profiles', what: `the check could not run: ${(err as Error).message}`, since: null });
    }
  }

  const problems = [
    ...profileProblems,
    ...evaluate({ now, pgCron, proofs, http, stranded, fecCoverage, plausibility, queue, resendKey, legiscanRuns, memberIdHealthRuns, archiveGaps, archiveHeld, archiveCheckError, staleOverrideMinutes }),
    ...readVolumeProblems(
      readVolume ? { result: readVolume.result, classified: readVolume.classified, texts: readVolume.texts } : { error: readVolumeError },
    ),
  ];
  const lines = problems.map((p) => formatProblemLine(p, now));
  console.info(
    `[job-health] checked ${pgCron.length} pg_cron jobs, ${proofs.length} Render proofs` +
      (fecCoverage ? `, FEC coverage ${fecCoverage.covered}/${fecCoverage.sources}` : '') +
      `${staleOverrideMinutes !== undefined ? ` (TEST: stale after ${staleOverrideMinutes}m)` : ''}` +
      `, Resend key ${resendKey.state}` +
      (archiveCheckError
        ? ', dataset copies NOT checked'
        : `, dataset copies: ${archiveGaps.length} missing (${archiveGaps.filter((g) => g.held).length} held, ` +
          `${archiveBacklog(archiveGaps, now)} backlog), ${archiveHeld.length} in the hold`) +
      (readVolume
        ? `, read volume: ${readVolume.result.hits.length} counter(s) over 1 GiB of ${readVolume.result.examined} ` +
          `(${readVolume.result.basis}): ${readVolume.classified.alert.length} new or jumped (emailed), ` +
          `${readVolume.classified.repeat.length} already reported (log only)`
        : ', read volume NOT checked') +
      ` — ${problems.length} problem(s)`,
  );
  for (const line of lines) console.warn(`[job-health] ${line}`);
  for (const line of clearedLines(pgCron)) console.info(`[job-health] ${line}`);
  if (readVolume) for (const line of readVolumeLogLines(readVolume.classified, readVolume.texts)) console.info(`[job-health] ${line}`);

  if (problems.length === 0) {
    await saveReadSnapshot();
    return { problems, lines, emailed: false };
  }

  // Comma-separated list. JOB_HEALTH_ALERT_TO wins; ADMIN_EMAIL is the fallback.
  const to = (process.env.JOB_HEALTH_ALERT_TO || process.env.ADMIN_EMAIL || '')
    .split(',')
    .map((a) => a.trim())
    .filter(Boolean);
  if (to.length === 0) throw new Error('[job-health] problems found but neither JOB_HEALTH_ALERT_TO nor ADMIN_EMAIL is set');

  const subject =
    `${staleOverrideMinutes !== undefined ? '[TEST] ' : ''}` +
    `Scheduled jobs: ${problems.length} problem${problems.length === 1 ? '' : 's'}`;
  const sent = await sendEmail({ to, subject, html: renderEmail(lines, now, staleOverrideMinutes) });
  // The lines go into the error too: when the email cannot be sent, the Render run log is the only copy.
  if (!sent) {
    throw new Error(`[job-health] ${problems.length} problem(s) found but the alert email was not sent:\n${lines.join('\n')}`);
  }
  console.info(`[job-health] alert emailed to ${to.join(', ')}`);
  await saveReadSnapshot();
  return { problems, lines, emailed: true };
}

const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function renderEmail(lines: string[], now: Date, staleOverrideMinutes?: number): string {
  const test =
    staleOverrideMinutes !== undefined
      ? `<p><strong>TEST RUN:</strong> every staleness threshold was set to ${staleOverrideMinutes} minute(s), so healthy jobs are listed too.</p>`
      : '';
  return `${test}<p>The daily job-health check (${now.toISOString()}) found:</p>
<ul>${lines.map((l) => `<li>${escapeHtml(l)}</li>`).join('\n')}</ul>
<p>Where to look: pg_cron jobs in <code>cron.job_run_details</code>; Render cron jobs in the
Render dashboard run history; proof-of-run signals in <code>docs/JOB-API-SPLIT.md</code>
(ev-accounts).</p>`;
}
