/**
 * registry.ts — the catalogue of background jobs that can run as their OWN process.
 *
 * Part of the job/API split (ev-cto decision 0002 / hosting-decision-followup step 5).
 * The login API (`ev-accounts-api`) used to run every scheduled job in the SAME process
 * that serves logins; that mix blocks a second API copy and caused the 2026-07-22 P1.
 *
 * Each entry maps a stable job name to the SAME run-function the in-process node-cron
 * schedule calls in src/index.ts, so running a job here does EXACTLY what the cron did —
 * no behaviour change, no different DB writes. The schedule itself lives in the platform
 * (Render cron / Supabase Cron), not in this process.
 *
 * This module is deliberately side-effect free (no argv parsing, no process.exit, no
 * listener) so it can be imported and asserted in isolation. The executable wrapper that
 * actually runs a job and exits is src/jobs/run.ts.
 *
 * Each job is imported when it runs, never at the top of this file: a Render job has ~256 MB of heap, and loading
 * every job's code took ~100 MB of it (ev-jobs-pac-career-nightly, 2026-12-17 to 12-28). registry.test.ts holds this.
 *
 * Deliberately NOT here:
 *  - `discovery-sweep` — default-OFF (DISCOVERY_SWEEP_ENABLED) and on-demand only, so it
 *    has no active schedule to move out.
 *  - the SQS ingestion worker — a long-poll LOOP, not a run-to-completion job; it runs as
 *    `EV_ROLE=worker` (see src/index.ts) until the Lambda SQS event-source mapping is
 *    confirmed live.
 *  - boot-recovery (reap-on-boot, FEC burst/backfill resume) — these exist only because
 *    the always-on API restarts mid-job; once a job owns its own process they are moot.
 *    (`reap-stale-ingestion-runs` is still exposed here for on-demand use.)
 */

export type JobFn = () => Promise<unknown>;

/**
 * Stable job name → run-function. The name is the CLI contract:
 *   node dist/jobs/run.js <name>
 * Keep names kebab-case and stable — a platform schedule (Render cron / Supabase Cron)
 * will reference them by string.
 */
export const JOBS: Record<string, JobFn> = {
  // Core (backend/src/cron/) — the always-on jobs the API ran in-process.
  'calibration-lapse': async () => (await import('../lib/cronService.js')).runCalibrationLapseJob(),
  // The FEC ingest, then the whole-table totals (CA_0379) that the briefing reads instead of scanning
  // contributions itself (ev-cto decision 0038). fec-burst is the LAST step of ev-jobs-fec-burst, so the
  // totals see the day's rows. The totals run on Mondays and Thursdays, before each briefing. The ingest stops starting sources after FEC_BURST_BUDGET_MINUTES (default 9 h)
  // so the totals still run inside Render's 12-hour ceiling. A refresh failure is logged and does not fail the job.
  'fec-burst': async () => {
    await (await import('../lib/campaignFinanceScheduler.js')).runFecScheduledJob();
    await (await import('../lib/contributionTotals.js')).refreshContributionTotalsIfDue();
  },
  // Finds FEC ids for the federal research queue: new officeholders and candidates, plus a
  // re-check of needs_research rows older than 7 days. Until 2026-09-24 it ran only by hand
  // (admin endpoint / scripts). Runs as the FIRST step of ev-jobs-fec-burst, so links it
  // confirms get their contributions in the same run.
  'fec-auto-match': async () => (await import('../lib/fecResearch.js')).runFecAutoMatchJob(),
  // The federal finance_summary writer (scripts/run-fec-finance-summary.ts ran it only by hand until
  // 2026-09-25). Stalest first, at most FEC_FINANCE_SUMMARY_MAX_PEOPLE (default 150) people sent to FEC
  // per run, ~30 min. Meant as the SECOND step of ev-jobs-fec-burst: after fec-auto-match, so a link
  // confirmed that morning is summarised the same day.
  'fec-finance-summary': async () => (await import('../lib/fecFinanceSummary.js')).runFecFinanceSummaryJob(),
  // PAC money over a whole career (CA_0390–CA_0394). Nightly, as its OWN Render cron (ev-jobs-pac-career-nightly,
  // 05:00 UTC). Until 2026-11-21 it was the last step of ev-jobs-fec-burst and never ran when the burst hit Render's
  // 12-hour ceiling (watchlist #102). Reads FEC's daily e-filing zips (no API key, no rate limit) for our campaigns' reports, keeps their PAC gifts (11C) and
  // refunds (20C) per giver, and rebuilds fec_pac_career when anything changed. Reads no big table.
  'pac-career-nightly': async () => (await import('../lib/pacCareerJob.js')).runPacCareerNightly(),
  // Weekly: FEC per-cycle candidate totals for every id in fec_candidate_ids, stalest first (~1,900 API calls),
  // then the verdicts. Also keeps fec_candidate_totals current, which nothing refreshed before.
  'pac-career-weekly': async () => (await import('../lib/pacCareerJob.js')).runPacCareerWeekly(),
  // The ingest, then the local finance_summary writers (city first). Since 2026-09-24; a summary failure is
  // logged and does not fail the ingest. See src/lib/localFinanceSummary.ts.
  'la-county-netfile': async () => (await import('../lib/localFinanceSummary.js')).runNetfileIngestWithSummaries(),
  // On-demand only (no schedule): rewrite the LA_SOCRATA and LA_COUNTY_NETFILE finance_summary snapshots, e.g.
  // after disputing a committee link. Exits non-zero if any row failed.
  'local-finance-summary': async () => (await import('../lib/localFinanceSummary.js')).runLocalFinanceSummaries(),
  'ocpf': async () => (await import('../lib/campaignFinanceScheduler.js')).runAdapterForAll('ocpf'),
  // Weekly state-legislature votes and bills from LegiScan datasets (ev-cto decision 0031). About 1 query per
  // state when nothing changed. Needs LEGISCAN_API_KEY and migration 1901. Never reads or stores party.
  // Weekly member ids (CA_0401/CA_0402): every sitting state legislator's Open States person id (and GA, ID, PA,
  // SC member ids), matched by SEAT from data.openstates.org (public, no key). Adds only; an id held by another
  // person is listed, never moved. FIRST step of ev-jobs-legiscan, so a new member's id lands the same week.
  // Fails when a state's Open States file cannot be read, so the gap shows in job health.
  // Then the id map's health check (ADR 0009 § 7), logged to ops.job_run_log with the sync's numbers; job-health rule
  // (j) alerts on a rise from the week before. src/lib/memberIdHealth.ts.
  'member-ids': async () => (await import('../lib/memberIdHealth.js')).runMemberIdsJob((await import('../lib/db.js')).pool),
  'legiscan': async () => (await import('../lib/legiscan/refresh.js')).runLegiscanRefresh(),
  // Weekly federal bills and cosponsors for the Congress in session, from govinfo BILLSTATUS (public, no key,
  // ~60 MB). Until 2026-10-31 nothing loaded federal bills on a schedule. Creates the session row when a new
  // Congress starts. Run it BEFORE federal-votes (votes link to these bills). FEDERAL_DRY_RUN=1 rolls back.
  'federal-bills': async () => (await import('../lib/federal/federalBillsRefresh.js')).runFederalBillsRefresh(),
  // Weekly House and Senate roll calls for the Congress in session, from LegiScan's US dataset. Adds only
  // (member, roll call) pairs not stored yet, for members we hold a bioguide id for. Needs LEGISCAN_API_KEY.
  // About 3 queries a run, none when the dataset is unchanged. FEDERAL_VOTES_DRY_RUN=1 writes nothing.
  'federal-votes': async () => (await import('../lib/federal/federalVotesRefresh.js')).runFederalVotesRefresh(),
  // Weekly Bloomington Common Council votes, read from the city's Memorandum and Minutes files and checked four ways
  // before anything is confirmed. A city runs only when `enabled` in data/local-record/cities.json. Fails (non-zero
  // exit) when a NEW exception is logged, so job health shows it. LOCAL_RECORD_DRY_RUN=1 rolls every city back.
  'local-record': async () => (await import('../lib/localRecord/refresh.js')).runLocalRecordJob(),
  // By hand, not scheduled: the same run, but every Monroe County scan already OCR'd is read again whatever its date,
  // so an OCR or reader change reaches the older refused scans. Same checks; a roll call already written must read the
  // same or nothing of that file is written. LOCAL_RECORD_DRY_RUN=1 works as for local-record.
  'local-record-reread-scans': async () => (await import('../lib/localRecord/refresh.js')).runLocalRecordJob(undefined, { rereadScans: true }),
  // Topic tags for bills, votes and council items (CA_0440, design docs/superpowers/specs/2026-11-29-record-topic-tags-
  // design.md). Drains essentials.bill_topic_queue, which legiscan, federal-bills and local-record fill. Every bill,
  // federal included since 2026-12-01, is coded by the AI model against the subject list. The model runs on the
  // subscription from a logged-in machine (scripts/record-topics/run.ts); this Render step runs with
  // RECORD_TOPICS_MAX_MODEL_CALLS=0, so it leaves bills queued for that run. LAST step of ev-jobs-legiscan, after
  // local-record. RECORD_TOPICS_DRY_RUN=1 writes nothing.
  'record-topics': async () => (await import('../lib/recordTopics/job.js')).runRecordTopics(),
  // Never had an in-process cron: until 2026-09-23 it ran only from the admin endpoint.
  // Heavy (1.58 GB ZIP held in memory while it is parsed), so it runs as its own process.
  'cal-access': async () => (await import('../lib/campaignFinanceScheduler.js')).runAdapterForAll('cal_access'),
  // Never had a schedule either: until 2026-09-24 only the admin endpoint and
  // confirm-indiana.ts ran it, and the last run was 2026-05-01. Two ZIPs of ~1-3 MB a run.
  'indiana': async () => (await import('../lib/campaignFinanceScheduler.js')).runAdapterForAll('indiana'),
  'district-staleness': async () => (await import('../lib/districtStalenessService.js')).runDistrictStalenessCheck(),
  'reap-stale-ingestion-runs': async () => (await import('../lib/reapStaleIngestionRuns.js')).reapStaleIngestionRuns(),
  // Stores every state's overlap answer before a member asks for it, then deletes the
  // rows that answer a superseded question (CC_0511). It exists because the durable
  // store removes the hourly recompute but not the COLD one, and a cold state costs
  // 3.3 s even warm — Civic Spaces reported 7,199 ms at app boot. 53 seeds a run.
  // Proof of run is one log line carrying all five numbers:
  //   [geo-overlap-warm] mtfcc=G4000 version=… fingerprint=… seeds=53 computed=…
  //   alreadyCurrent=… swept=… in …ms
  // computed=0 with alreadyCurrent=53 is a HEALTHY run, not a no-op: it means nothing
  // moved. computed=53 means the geofence version or the resolver's SQL changed.
  // Each run also writes one ops.job_run_log row, which job-health reads (stale after 3 hours; seeds 53, failed 0).
  'geo-overlap-warm': async () => (await import('../lib/geoOverlapWarm.js')).runGeoOverlapWarmJob(),
  // Validation Quests (folded in) — no Lambda handler existed, so these are new entries.
  'vq-consensus': async () => (await import('../vq/jobs/consensusBatchJob.js')).runConsensusPass(),
  'vq-rotation': async () => (await import('../vq/services/questRotation.js')).runRotationPass(),
  // Civic Trivia (folded in) — likewise new entries.
  'trivia-expiration': async () => (await import('../trivia/cron/expirationSweep.js')).runExpirationSweep(),
  'trivia-election-detection': async () => (await import('../trivia/cron/electionDetection.js')).runElectionDetection(),
  'trivia-pipeline': async () => (await import('../trivia/cron/pipelineCron.js')).runPipelineCron(),
  // The alarm for all of the above (ev-cto task 2026-09-14): reads pg_cron run history and
  // each Render job's proof-of-run, emails JOB_HEALTH_ALERT_TO (else ADMIN_EMAIL) once when anything failed or went
  // stale, and is silent on a healthy day. Daily via Render cron `ev-jobs-job-health` (was Supabase Cron `ev-job-health`, CA_0457).
  'job-health': async () => (await import('../lib/jobHealth.js')).runJobHealthCheck(),
  // Keeps essentials.legislative_leadership_roles naming who holds each congressional leadership role. Started
  // daily; runs on Mondays, Jan 1-21 of odd years and two weeks after a general election (leadershipDrift/schedule.ts).
  // Compares it with congress-legislators, senate.gov, house.gov, clerk.house.gov and the leaders' office sites; writes
  // a change only when it is settled (rules in src/lib/leadershipDrift/plan.ts), ending the old row, never deleting;
  // holds and mails everything else to JOB_HEALTH_ALERT_TO (else ADMIN_EMAIL), and mails every write. Commits only
  // with LEADERSHIP_DRIFT_APPLY=1; otherwise a dry run. Logs each run to ops.job_run_log. Render ev-jobs-leadership-drift.
  'leadership-drift': async () => (await import('../lib/leadershipDrift/index.js')).runLeadershipDriftJob(),
  // Monthly funder reach report (ev-cto decision 0043): members by county and visits by place for the month that
  // just ended, emailed (exact counts, internal) to JOB_HEALTH_ALERT_TO (else ADMIN_EMAIL). Fails if not sent.
  // REACH_REPORT_MONTH=YYYY-MM for a manual run. Render cron ev-jobs-reach-report, 1st of the month.
  'reach-report': async () => (await import('../lib/reachReportJob.js')).runReachReportJob(),
};

/** Sorted job names, for help text and tests. */
export const JOB_NAMES: string[] = Object.keys(JOBS).sort();
