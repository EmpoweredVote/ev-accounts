/**
 * jobHealthRules — the pure half of the job-health alarm (src/lib/jobHealth.ts).
 *
 * No database, no env, no email: it turns already-fetched rows into a list of problems,
 * so the rules can be unit-tested without secrets (CI's unit step runs without them).
 */
import type { ResendKeyResult } from './resendKeyCheck.js';
import { HOLD_CAP_BYTES } from './legiscan/archive.js';

export interface Problem {
  /** The job as a person would look it up: pg_cron jobname or Render cron service name. */
  job: string;
  /** What is wrong, in one short clause. */
  what: string;
  /** When it started being wrong, if known — rendered as "for 3d 4h". */
  since: Date | null;
}

export interface PgCronRow {
  jobname: string;
  schedule: string;
  active: boolean;
  last_start: Date | null;
  fails: number;
  first_fail_at: Date | null;
  newest_fail_at: Date | null;
  newest_fail_message: string | null;
  /**
   * True when the job's most recent run failed, however long ago (read over a longer window than `fails`). A weekly
   * job's failure leaves the 24h window after one day while the job is still broken (frozen-invariant-assert,
   * 2026-12-07). Unset = not known (treated as false).
   */
  latest_run_failed?: boolean;
  latest_fail_message?: string | null;
  /**
   * Only for an assert job paired with a results table (ASSERT_RESULT_TABLES in jobHealth.ts): ran_at of the newest
   * row there when that row passed (ok = true); null when it failed. A passing row newer than the assert's failure
   * means the cause was fixed and the check re-run by hand, so the failure is cleared. Unset = not a paired job.
   */
  newest_ok_result_at?: Date | null;
}

export interface ProofRow {
  /** Render cron service name (plus the step, when one service runs two jobs). */
  job: string;
  /** Newest "proof it ran" timestamp, from the manifest in docs/JOB-API-SPLIT.md. */
  newest: Date | null;
  /** Older than this = stale. */
  maxAgeMinutes: number;
  /**
   * Set when the service is suspended on purpose in Render (suspension is not a blueprint field, so the code has to
   * be told). Staleness is not reported; a proof NEWER than this is, because it means the job was resumed and the
   * mark is stale.
   */
  suspendedSince?: Date;
  /**
   * When this proof first went live (the deploy that started writing it). With no proof yet, "no proof it has ever
   * run" waits until maxAgeMinutes after this date: the job may simply not have reached its schedule since then.
   */
  proofLiveSince?: Date;
}

export interface HttpRow {
  status_code: number | null;
  timed_out: boolean;
  error_msg: string | null;
  responses: number;
  first_seen: Date;
}

export interface StrandedRow {
  adapter_name: string;
  runs: number;
  oldest_start: Date;
}

/**
 * A number the newest run of a job recorded (ops.job_run_log, CA_0446), with the range a healthy run reads. A run that
 * "succeeded" while reading far too few or too many rows is the shape of a broken read, not of a quiet week.
 */
export interface RunPlausibilityRow {
  job: string;
  /** When the newest logged run finished; null when the job has never logged one (rule (c) reports that). */
  finishedAt: Date | null;
  /** What was counted, as a person would say it. */
  metric: string;
  value: number | null;
  min: number;
  max: number;
}

/**
 * Bills waiting in essentials.bill_topic_queue for the weekly record-topics run on the operator's Mac. The Render job
 * never codes them (RECORD_TOPICS_MAX_MODEL_CALLS=0), so a Mac that stopped running shows up only as a queue that
 * stops draining.
 */
export interface QueueRow {
  count: number;
  /** queued_at of the oldest waiting bill; null when the queue is empty. */
  oldestQueuedAt: Date | null;
}

/**
 * The Mac run is weekly (Sundays 18:00 local), so a bill queued by the Sunday 14:00 UTC loaders is coded within hours.
 * 9 days = one missed run plus two days of slack.
 */
export const QUEUE_MAX_AGE_MINUTES = 9 * 24 * 60;

/**
 * One weekly run of ev-jobs-legiscan, from its ops.job_run_log row (job = 'legiscan'). The job writes to the bill
 * tables only when a state's dataset changed, so an off-season week leaves no trace there; this row is written every
 * run. `loaded` counts states that finished with no error, whether their sessions changed or were unchanged.
 */
export interface LegiscanRunRow {
  finishedAt: Date;
  ok: boolean;
  /** States the run set out to load. */
  states: number;
  /** States that finished without an error (loaded, or every session unchanged). */
  loaded: number;
  failedStates: string[];
  /**
   * Dataset downloads refused in the run, `<ST> <session_id> <kind>` (CA_0753, rule (m)). kind: 'repeat' (our ledger
   * refused a version LegiScan already sent), 'legiscan' (LegiScan refused: a suspension), 'gate' (the ledger could
   * not be read). Missing on runs before CA_0753.
   */
  datasetRefusals?: string[];
}

/**
 * Rule (i) fires when this many runs in a row loaded no state. One failed run already reaches a person through
 * Render's failure email; on 2026-11-22 and 2026-11-29 that email was the only signal, every state failed both weeks
 * (LegiScan's monthly query cap was spent), and nobody saw it. A second empty week is the alarm.
 */
export const LEGISCAN_EMPTY_RUNS = 2;

/**
 * One weekly run of the `member-ids` step (ev-jobs-legiscan), from its ops.job_run_log row (job = 'member-ids'):
 * the id map's health counts after the seat sync (src/lib/memberIdHealth.ts, ADR 0009 § 7). Null counts: the run
 * logged no health (the check failed; the run's own failure already reached Render's email).
 */
export interface MemberIdHealthRun {
  finishedAt: Date;
  counts: Record<string, number> | null;
  examples: Record<string, string[]>;
}

/**
 * Member-id counts that never alert: nobody can act on them (memory alerts-only-when-actionable). Open States
 * publishes new legislators days or weeks after they are seated, and the sync links them on its own when it does.
 * The total (no_openstates) is quiet only when BOTH runs carry the split, so the week the split first appears the
 * total still alerts instead of nothing alerting while the new count waits for its baseline.
 */
export const MEMBER_ID_LOG_ONLY = ['state_legislators_waiting_on_openstates'];
const MEMBER_ID_SPLIT_TOTAL = { total: 'state_legislators_no_openstates', part: 'state_legislators_openstates_unlinked' };

/** What each member-id health count is, as a person would say it. `name_rows:<type>` is built from the type. */
export const MEMBER_ID_HEALTH_LABELS: Record<string, string> = {
  ids_on_two_people: 'outside ids held by two people (the unique index uq_leg_id_map_type_value should refuse this)',
  people_two_ids_one_type: 'people holding two ids of one type',
  state_legislators_no_openstates: 'sitting state legislators with no trusted Open States id',
  state_legislators_openstates_unlinked: 'sitting state legislators Open States lists but we have not linked ' +
    '(action: in backend/, run `npx tsx scripts/member-ids/sync-member-ids.ts --states <st>` and read its problems ' +
    'for them; a conflict or a shared family name needs a manual row)',
  state_legislators_waiting_on_openstates: 'sitting state legislators Open States does not list yet (logged only)',
  congress_no_bioguide: 'sitting members of Congress with no bioguide id',
  skipped_votes_not_loaded: 'people newly linked whose skipped past votes have not loaded (action: in backend/, run ' +
    '`npx tsx scripts/bill-history/fill-on-add.ts`, read the dry run, then add --apply)',
};

export function memberIdHealthLabel(key: string): string {
  const t = /^name_rows:(.+)$/.exec(key)?.[1];
  if (t) return `'${t}' id rows made by name`;
  return MEMBER_ID_HEALTH_LABELS[key] ?? key;
}

/**
 * An imported LegiScan dataset with no copy in the legiscan-datasets bucket, from ops.legiscan_archive_gaps()
 * (CA_0576). It reads the bucket itself, so it sees a gap from any cause, not only the ones a run logged. Rule (k).
 */
export interface ArchiveGap {
  /** essentials.legiscan_dataset_state.jurisdiction: a lowercase state name, or 'federal'. */
  jurisdiction: string;
  sessionId: number;
  hash: string;
  importedAt: Date;
  /** Kept in ops.legiscan_archive_hold, so a run will save it without asking LegiScan. */
  held: boolean;
}

/** A row of ops.legiscan_archive_hold (without the ZIP). */
export interface HeldDataset {
  state: string;
  sessionId: number;
  hash: string;
  heldAt: Date;
  /** Retries after the run that held it; 0 = the next legiscan run has not tried yet. */
  attempts: number;
  lastError: string | null;
  bytes: number;
}

export { HOLD_CAP_BYTES };

/**
 * When ops.legiscan_archive_hold went live (CA_0576 applied 2026-12-07 ~03:20 UTC; no LegiScan run between then and
 * this instant). From then on a refused copy is held, so a lost one means the hold itself failed (full, or the write
 * errored): something a person can fix. A copy lost before then (US 2199 on 2026-12-06, and every dataset imported
 * before saving began on 2026-11-13) has nothing to fix: LegiScan's next version fills it. That is backlog, counted in
 * the job-health log line and never emailed (alerts are for things a person can act on).
 */
export const HOLD_SINCE = new Date('2026-12-07T03:30:00Z');

/**
 * A lost copy is alerted on for this long after its import, then counted as backlog: the action (fix the hold) is
 * the same for every loss, so a week of emails is enough to reach a person.
 */
export const LOST_COPY_ALERT_DAYS = 8;

/** The hold alerts once it holds this share of HOLD_CAP_BYTES. */
export const HOLD_ALERT_SHARE = 0.75;

const lostCopyIsRecent = (g: ArchiveGap, now: Date) =>
  g.importedAt >= HOLD_SINCE && now.getTime() - g.importedAt.getTime() <= LOST_COPY_ALERT_DAYS * 24 * 3_600_000;

/** Lost copies rule (k) does not email (old, or lost before the hold existed). Logged, so they stay visible. */
export function archiveBacklog(gaps: ArchiveGap[], now: Date): number {
  return gaps.filter((g) => !g.held && !lostCopyIsRecent(g, now)).length;
}

/** How many sources the last complete FEC burst window covered (see FEC_COVERAGE_MIN_SHARE). */
export interface FecCoverageRow {
  /** Start of the burst window checked: 06:00 UTC the day before the newest burst. */
  window_start: Date;
  /** Confirmed fec_house / fec_senate sources now. */
  sources: number;
  /** Of those, how many had a terminal success that started inside the window. */
  covered: number;
}

/**
 * A complete FEC burst window must cover at least this share of the confirmed sources.
 * Healthy days 2026-11-13..17 covered 1,650-1,652 of 1,656 (99.6%); the 12-hour cut-offs of
 * 2026-11-19..21 covered 781, 1,074 and 1,141 (47-69%). A source that never runs writes no row,
 * so no failure count can see this; runs-covered vs the full list is the only honest measure
 * (see fecBurstResume.ts). Watchlist #102.
 */
export const FEC_COVERAGE_MIN_SHARE = 0.9;

/** A job is stale once its newest run is older than this many of its own intervals. */
export const STALE_INTERVALS = 3;

/**
 * HTTP 409 from POST /internal/jobs/:name means `already-running`: the overlap guard
 * skipped a start because the previous run of that job had not finished. One or two in
 * the ~6 h pg_net keeps is one slow run (2026-11-17: a 10 m vq-consensus run skipped two
 * 5-minute starts) — the guard working, not a fault. Three or more means a run is stuck
 * past ~15 minutes or overlaps keep happening (a stuck 5-minute job makes ~12 an hour),
 * so that still alerts. Every other status alerts at any count.
 */
export const HTTP_CONFLICT_MIN_RESPONSES = 3;

/**
 * A paired assert job (see PgCronRow.newest_ok_result_at) is stale after one missed run: its interval plus this slack.
 * A hand fix clears its failure line, so a job that then stops running must not wait three intervals to be noticed.
 */
export const MISSED_RUN_SLACK_MINUTES = 2 * 24 * 60;

const MINUTE = 1;
const HOUR = 60;
const DAY = 24 * HOUR;

const isFixed = (field: string) => /^\d+(,\d+)*$/.test(field);

/**
 * Approximate minutes between runs for a pg_cron schedule, or null when the shape is not
 * one we recognise (that job then gets no staleness check — failures are still reported).
 * Only needs to be right to within a factor of ~2: the threshold is three intervals.
 */
export function scheduleIntervalMinutes(schedule: string): number | null {
  const s = schedule.trim();

  // pg_cron's sub-minute form: "30 seconds".
  const secs = /^(\d+)\s+seconds?$/i.exec(s);
  if (secs) return Math.max(1, Math.ceil(Number(secs[1]) / 60));

  const f = s.split(/\s+/);
  if (f.length !== 5) return null;
  const [min, hour, dom, month, dow] = f;
  if (month !== '*') return null;

  const step = (field: string) => /^\*\/(\d+)$/.exec(field)?.[1];

  if (min === '*' && hour === '*') return MINUTE;
  if (step(min) && hour === '*') return Number(step(min));
  if (!isFixed(min)) return null;
  if (hour === '*') return HOUR;
  if (step(hour)) return Number(step(hour)) * HOUR;
  if (!isFixed(hour)) return null;
  if (dom === '*' && dow === '*') return DAY;
  if (dom === '*' && isFixed(dow)) return 7 * DAY;
  if (isFixed(dom) && dow === '*') return 31 * DAY;
  return null;
}

/**
 * The failure a person fixed by hand, or null. Set when the job's newest results row passed and is newer than the
 * failure rule (a) or (b) would report (PgCronRow.newest_ok_result_at, 2026-12-14). The assert itself still shows the
 * failure in cron.job_run_details until its next run.
 */
export function clearedFailureAt(j: PgCronRow): Date | null {
  const failedAt = j.fails > 0 ? j.newest_fail_at : j.active && j.latest_run_failed ? j.last_start : null;
  return failedAt && j.newest_ok_result_at && j.newest_ok_result_at > failedAt ? failedAt : null;
}

/** One log line per failure cleared by a hand fix, so a cleared alert leaves a record. Never emailed. */
export function clearedLines(pgCron: PgCronRow[]): string[] {
  return pgCron.flatMap((j) => {
    const failedAt = clearedFailureAt(j);
    if (!failedAt || !j.newest_ok_result_at) return [];
    return [`${j.jobname} — not alerted: its run at ${failedAt.toISOString()} failed, but a passing check was recorded at ` +
      `${j.newest_ok_result_at.toISOString()} (fixed by hand); its next scheduled run confirms it`];
  });
}

/**
 * Build the problem list. `staleOverrideMinutes` replaces EVERY staleness threshold — it
 * exists only to prove the alarm fires (set it to 1 and every job trips).
 */
export function evaluate(input: {
  now: Date;
  pgCron: PgCronRow[];
  proofs: ProofRow[];
  http: HttpRow[];
  stranded: StrandedRow[];
  fecCoverage?: FecCoverageRow | null;
  plausibility?: RunPlausibilityRow[];
  queue?: QueueRow | null;
  resendKey?: ResendKeyResult | null;
  /** The newest ev-jobs-legiscan runs, newest first (rule (i)). */
  legiscanRuns?: LegiscanRunRow[];
  /** The two newest member-ids runs, newest first (rule (j)). */
  memberIdHealthRuns?: MemberIdHealthRun[];
  /** Imported datasets with no copy in the bucket (rule (k)). */
  archiveGaps?: ArchiveGap[];
  /** ops.legiscan_archive_hold, without the ZIPs (rule (k)). */
  archiveHeld?: HeldDataset[];
  /** Set when the rule (k) reads failed: reported as a problem, never a silent pass. */
  archiveCheckError?: string;
  staleOverrideMinutes?: number;
}): Problem[] {
  const { now, staleOverrideMinutes } = input;
  const problems: Problem[] = [];
  const ageMin = (d: Date) => (now.getTime() - d.getTime()) / 60_000;

  // (a) pg_cron failures, and (b) pg_cron staleness.
  for (const j of input.pgCron) {
    const cleared = clearedFailureAt(j) !== null;
    if (j.fails > 0 && !cleared) {
      const msg = (j.newest_fail_message ?? '').replace(/\s+/g, ' ').trim().slice(0, 200);
      problems.push({
        job: j.jobname,
        what: `${j.fails} failed run${j.fails === 1 ? '' : 's'} in the last 24h — newest: ${msg || '(no message)'}`,
        since: j.first_fail_at,
      });
    }
    if (!j.active) continue; // a paused job is a decision, not a fault
    if (j.fails === 0 && j.latest_run_failed && j.last_start && !cleared) {
      const msg = (j.latest_fail_message ?? '').replace(/\s+/g, ' ').trim().slice(0, 200);
      problems.push({
        job: j.jobname,
        what: `its latest run (${j.last_start.toISOString()}) failed and none has passed since — ${msg || '(no message)'}`,
        since: j.last_start,
      });
    }
    const interval = scheduleIntervalMinutes(j.schedule);
    if (interval === null && staleOverrideMinutes === undefined) continue;
    const limit = staleOverrideMinutes ??
      (j.newest_ok_result_at !== undefined ? (interval as number) + MISSED_RUN_SLACK_MINUTES : STALE_INTERVALS * (interval as number));
    // A job with no run yet is usually just new (cron.job keeps no creation time, so age
    // is unknowable). Skipped: if the scheduler itself died, every OTHER job goes stale.
    if (!j.last_start) {
      if (staleOverrideMinutes !== undefined) {
        problems.push({ job: j.jobname, what: `has never run (schedule ${j.schedule})`, since: null });
      }
    } else if (ageMin(j.last_start) > limit) {
      problems.push({
        job: j.jobname,
        what: `no run since ${j.last_start.toISOString()} (schedule ${j.schedule})`,
        since: j.last_start,
      });
    }
  }

  // (c) Render cron proof-of-run staleness.
  for (const p of input.proofs) {
    const limit = staleOverrideMinutes ?? p.maxAgeMinutes;
    if (p.suspendedSince) {
      if (p.newest && p.newest > p.suspendedSince) {
        problems.push({
          job: p.job,
          what: `marked suspended since ${p.suspendedSince.toISOString()} but it ran at ${p.newest.toISOString()}: ` +
            'if it was resumed, remove suspendedSince from its RENDER_PROOFS entry (jobHealth.ts) so its staleness is watched again',
          since: p.newest,
        });
      }
      continue;
    }
    if (!p.newest) {
      if (p.proofLiveSince && ageMin(p.proofLiveSince) <= limit) continue;
      problems.push({
        job: p.job,
        what: p.proofLiveSince
          ? `no proof it has ever run since its proof went live at ${p.proofLiveSince.toISOString()} (expected within ${formatDuration(p.maxAgeMinutes)})`
          : 'no proof it has ever run',
        since: p.proofLiveSince ?? null,
      });
    } else if (ageMin(p.newest) > limit) {
      problems.push({
        job: p.job,
        what: `no proof it ran since ${p.newest.toISOString()} (expected within ${formatDuration(p.maxAgeMinutes)})`,
        since: p.newest,
      });
    }
  }

  // (d) Stranded ingestion runs.
  for (const s of input.stranded) {
    problems.push({
      job: `ingestion_runs ${s.adapter_name}`,
      what: `${s.runs} run${s.runs === 1 ? '' : 's'} stuck in 'running' for over 24h`,
      since: s.oldest_start,
    });
  }

  // (e) A FEC burst that ran but reached only part of the list (cut off, or starved of the API key).
  const cov = input.fecCoverage;
  if (cov && cov.sources > 0 && cov.covered < FEC_COVERAGE_MIN_SHARE * cov.sources) {
    problems.push({
      job: 'ev-jobs-fec-burst',
      what:
        `the burst from ${cov.window_start.toISOString()} covered ${cov.covered} of ${cov.sources} FEC sources ` +
        `(${Math.round((100 * cov.covered) / cov.sources)}%, below ${Math.round(100 * FEC_COVERAGE_MIN_SHARE)}%)`,
      since: cov.window_start,
    });
  }

  // (f) The newest logged run read an implausible number of rows.
  for (const r of input.plausibility ?? []) {
    if (!r.finishedAt) continue; // never logged: rule (c) already says so
    if (r.value === null || !(r.value >= r.min && r.value <= r.max)) {
      problems.push({
        job: r.job,
        what:
          `the last run (${r.finishedAt.toISOString()}) read ${r.value ?? 'no count of'} ${r.metric}; ` +
          `a healthy run reads ${r.min}-${r.max}`,
        since: r.finishedAt,
      });
    }
  }

  // (g) Bills left waiting for the weekly Mac run (record-topics). An empty queue is healthy.
  const q = input.queue;
  if (q && q.count > 0 && q.oldestQueuedAt && ageMin(q.oldestQueuedAt) > (staleOverrideMinutes ?? QUEUE_MAX_AGE_MINUTES)) {
    problems.push({
      job: 'record-topics (weekly Mac run)',
      what:
        `${q.count} bill${q.count === 1 ? ' has' : 's have'} waited in the queue since ${q.oldestQueuedAt.toISOString()}; ` +
        `the Sunday run on the Mac has not coded ${q.count === 1 ? 'it' : 'them'}`,
      since: q.oldestQueuedAt,
    });
  }

  // (h) Resend refuses our key (ev-cto watchlist #110). Every email the API sends fails with it, and so does this
  // alarm's own email: runJobHealthCheck then throws, the Render cron exits 1, and Render's failure email (sent by
  // Render, not Resend) is what reaches a person. `unknown` (a 5xx, a 429, a network error) is not alarmed on.
  const rk = input.resendKey;
  if (rk && (rk.state === 'rejected' || rk.state === 'unset')) {
    problems.push({
      job: 'Resend email key (RESEND_API_KEY)',
      what:
        (rk.state === 'unset' ? 'RESEND_API_KEY is not set on this job' : `Resend refused the key (${rk.detail})`) +
        '; password resets, admin notices and this alarm cannot be emailed. Resend revokes a key it finds in public ' +
        'and emails its admins: check the Resend API Keys page, make a new key, and set it on ev-accounts-api and ' +
        'the ev-jobs-shared group',
      since: null,
    });
  }

  // (i) LegiScan ran but loaded no state, LEGISCAN_EMPTY_RUNS weeks in a row. An all-unchanged off-season week counts
  // every state as loaded, so it never fires; nor does one state failing while the rest load (Render's email covers it).
  const lr = (input.legiscanRuns ?? []).slice(0, LEGISCAN_EMPTY_RUNS);
  if (lr.length === LEGISCAN_EMPTY_RUNS && lr.every((r) => r.loaded === 0)) {
    const [newest] = lr;
    const oldest = lr[lr.length - 1];
    problems.push({
      job: 'ev-jobs-legiscan',
      what:
        `the last ${lr.length} runs (${[...lr].reverse().map((r) => r.finishedAt.toISOString()).join(', ')}) loaded no state: ` +
        `the newest failed in ${newest.failedStates.length} of ${newest.states} states; no state bills or votes are being written`,
      since: oldest.finishedAt,
    });
  }

  // (j) A member-id health count rose since the week before (ADR 0009 § 7). Standing counts are known backlogs and
  // never alert. A count the earlier run did not have is compared with 0 only when that run had the same family of
  // counts (a new `name_rows:<type>` is a rise from 0); a count added to the check later waits a week for its baseline.
  // The Open States gap is split (MEMBER_ID_LOG_ONLY): only the part Open States already lists alerts.
  const [newestIds, previousIds] = input.memberIdHealthRuns ?? [];
  if (newestIds?.counts && previousIds?.counts) {
    const before = previousIds.counts;
    const families = new Set(Object.keys(before).map((k) => k.split(':')[0]));
    for (const key of Object.keys(newestIds.counts).sort()) {
      const cur = newestIds.counts[key];
      const family = key.includes(':') ? key.split(':')[0] : null;
      const was = key in before ? before[key] : family !== null && families.has(family) ? 0 : null;
      if (was === null || !(cur > was)) continue;
      if (MEMBER_ID_LOG_ONLY.includes(key)) continue;
      const split = MEMBER_ID_SPLIT_TOTAL.part in newestIds.counts && MEMBER_ID_SPLIT_TOTAL.part in before;
      if (key === MEMBER_ID_SPLIT_TOTAL.total && split) continue;
      const seen = new Set(previousIds.examples[key] ?? []);
      const fresh = (newestIds.examples[key] ?? []).filter((e) => !seen.has(e)).slice(0, 5);
      problems.push({
        job: 'ev-jobs-legiscan (member-ids)',
        what:
          `${memberIdHealthLabel(key)} rose from ${was} to ${cur} between the runs of ` +
          `${previousIds.finishedAt.toISOString()} and ${newestIds.finishedAt.toISOString()}` +
          (fresh.length ? ` (new: ${fresh.join('; ')})` : ''),
        since: newestIds.finishedAt,
      });
    }
  }

  // (k) LegiScan dataset copies (CA_0576). A refused save is held in our database and saved by the next legiscan run,
  // never downloaded again (that got our key paused on 2026-11-13). Alert only when a person has something to learn:
  // a copy lost since the hold existed (the hold failed), a held one refused again on retry, a hold near its cap, or a
  // check that failed. Losses from before the hold have nothing to fix: backlog, logged only.
  const copies = 'ev-jobs-legiscan (dataset copies)';
  if (input.archiveCheckError) {
    problems.push({ job: copies, what: `could not check the legiscan-datasets bucket for missing copies: ${input.archiveCheckError.slice(0, 200)}`, since: null });
  }
  for (const g of input.archiveGaps ?? []) {
    if (g.held || !lostCopyIsRecent(g, now)) continue;
    problems.push({
      job: copies,
      what:
        `LegiScan dataset ${g.jurisdiction} session ${g.sessionId} (hash ${g.hash.slice(0, 10)}) was imported, the ` +
        `legiscan-datasets bucket refused its copy, and the hold did not keep it either. Action: read the Render log ` +
        `line "[legiscan-archive] … NOT held" for why (the hold full, or its write failed) and fix that, so the next ` +
        `refused copy is kept. This copy cannot be recovered without a repeat download, which the jobs never make; ` +
        `LegiScan's next version fills it. Alerted for ${LOST_COPY_ALERT_DAYS} days`,
      since: g.importedAt,
    });
  }
  for (const h of input.archiveHeld ?? []) {
    if (h.attempts < 1) continue;
    problems.push({
      job: copies,
      what:
        `held dataset ${h.state} ${h.sessionId} was refused again by the legiscan-datasets bucket after ${h.attempts} ` +
        `${h.attempts === 1 ? 'retry' : 'retries'} (${(h.lastError ?? 'no reason logged').slice(0, 200)}). It is safe in ` +
        `ops.legiscan_archive_hold; fix the cause and the next legiscan run saves it, with no LegiScan download`,
      since: h.heldAt,
    });
  }
  const heldBytes = (input.archiveHeld ?? []).reduce((n, h) => n + h.bytes, 0);
  if (heldBytes >= HOLD_ALERT_SHARE * HOLD_CAP_BYTES) {
    const mib = (n: number) => Math.round(n / 1_048_576);
    problems.push({
      job: copies,
      what:
        `ops.legiscan_archive_hold holds ${mib(heldBytes)} MiB of its ${mib(HOLD_CAP_BYTES)} MiB cap; ` +
        `once full, a refused copy is lost instead of held`,
      since: null,
    });
  }

  // (m) A refused LegiScan dataset download in the newest run (CA_0753). Each needs a person: 'legiscan' means LegiScan
  // has suspended dataset access (write to LegiScan); 'repeat' means the job wanted a version it has no copy of and may
  // not download again (put a copy in the bucket); 'gate' means the ledger could not be read (fix the database).
  const [newestRun] = input.legiscanRuns ?? [];
  if (newestRun?.datasetRefusals?.length) {
    const r = newestRun.datasetRefusals;
    const suspended = r.some((x) => x.endsWith(' legiscan'));
    problems.push({
      job: 'ev-jobs-legiscan (dataset downloads)',
      what:
        `${r.length} dataset ${r.length === 1 ? 'download was' : 'downloads were'} refused in the run of ` +
        `${newestRun.finishedAt.toISOString()}: ${r.slice(0, 10).join(', ')}${r.length > 10 ? ', …' : ''}. ` +
        (suspended
          ? 'LegiScan refused (dataset access suspended): no more downloads until LegiScan restores it; write to them. '
          : '') +
        `A 'repeat' needs a copy of that version in the legiscan-datasets bucket (it may not be downloaded again); ` +
        `a 'gate' means ops.legiscan_dataset_served could not be read`,
      since: newestRun.finishedAt,
    });
  }

  // HTTP triggers that pg_cron recorded as 'succeeded' but the API refused or never answered.
  for (const h of input.http) {
    if (h.status_code === 409 && h.responses < HTTP_CONFLICT_MIN_RESPONSES) continue;
    const what = h.timed_out
      ? 'timed out'
      : h.status_code === null
        ? `failed: ${h.error_msg ?? 'no status'}`
        : `answered HTTP ${h.status_code}`;
    problems.push({
      job: 'pg_cron → API trigger',
      what: `${h.responses} request${h.responses === 1 ? '' : 's'} ${what}`,
      since: h.first_seen,
    });
  }

  return problems;
}

export function formatDuration(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  const d = Math.floor(m / DAY);
  const h = Math.floor((m % DAY) / HOUR);
  const mm = m % HOUR;
  if (d > 0) return h > 0 ? `${d}d ${h}h` : `${d}d`;
  if (h > 0) return mm > 0 ? `${h}h ${mm}m` : `${h}h`;
  return `${mm}m`;
}

/** One line per problem: job name, what is wrong, how long it has been wrong. */
export function formatProblemLine(p: Problem, now: Date): string {
  const howLong = p.since
    ? `for ${formatDuration((now.getTime() - p.since.getTime()) / 60_000)}`
    : 'for an unknown time';
  // The profile list is a backlog, not an outage: it has no start time to report.
  if (p.job === 'officeholder-profiles') return `${p.job} — ${p.what}`;
  return `${p.job} — ${p.what} — ${howLong}`;
}
