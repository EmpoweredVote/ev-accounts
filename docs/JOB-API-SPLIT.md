# Job / API split — `EV_ROLE` (Move 1)

**Status:** Move 1 only — code + PR. No deploy, no new Render/Supabase service, no plan
change. Rationale and destination: `ev-cto/tasks/2026-08-25-hosting-decision-followup.md`
(step 5) and `ev-cto/knowledge/decisions/0002-render-vs-cloudflare.md`.

## The problem

`ev-accounts-api` serves every platform login **and**, in the same process, runs the
scheduled jobs, an SQS long-poll loop, boot-recovery calls, and a ~2 GB Cal-Access
import. That mix blocks a second copy of the API and caused the 2026-07-22 P1
(`backend/src/lib/cache.ts`). Goal: the API process serves requests only; the jobs run
from their own entry points.

## What this PR changes

One env var, `EV_ROLE` (`backend/src/lib/env.ts`), read only in `backend/src/index.ts`:

| `EV_ROLE` | Behaviour |
|---|---|
| unset (default) | **Exactly today**: Express + every cron + SQS worker + boot recovery. Nothing changes until a later move sets `EV_ROLE=api`. |
| `api` | Express only. Zero crons, no SQS worker, no boot recovery. |
| `worker` | The SQS ingestion long-poll loop only. No HTTP listener. |

A blank/whitespace `EV_ROLE` is coerced to unset, so a stray empty value in the dashboard
cannot brick the login API.

**Per-job entry:** `backend/src/jobs/run.ts`, run as `node dist/jobs/run.js <job-name>`.
It runs one named job to completion, then exits (0 ok / 1 job threw / 2 unknown name). It
binds no HTTP port and registers no cron — it imports only `backend/src/jobs/registry.ts`,
never `index.ts`. Model: `backend/src/lambda/cron-*.ts`. Each job calls the **same**
run-function the in-process cron calls, so behaviour and DB writes are unchanged.

The Dockerfile `CMD` is untouched (`node … dist/index.js`), so the deployed service keeps
today's behaviour until someone sets `EV_ROLE=api`. Move 2 (not here) creates the job
homes and flips the flag.

## Job-health manifest

Intended home is per `ev-cto` step 5: heavy/long → Render cron; light/frequent →
Supabase Cron (no new vendor). "Proof it ran" is the durable write that must advance if
the job worked — the thing to watch after Move 2.

| Job (`run.js <name>`) | Source | Schedule (today) | Intended home | Proof it ran |
|---|---|---|---|---|
| `fec-burst` | `cron/campaignFinanceCron.ts:34` | `0 6 * * *` (daily 06:00 UTC) — **HEAVY**: 33 min min, seen 9h32m; cut at Render's 12-hour ceiling 2026-11-19..21 while a local backfill shared the FEC key. Since then it walks least recently tried first (a timed-out source goes to the back, and resumes from its saved place via `fec_fetch_checkpoints`, CA_0410) and starts no source after `FEC_BURST_BUDGET_MINUTES` (default 540); job health alerts when a complete burst window covered under 90% of confirmed sources | Render cron (12h-cap risk — measure) | `transparent_motivations.ingestion_runs` row `adapter_name='fec'` → `status=completed`, `completed_at` set (the task's "reaching 662"); data in `.contributions` (`data_source='fec'`) |
| `fec-auto-match` | none — admin endpoint / `scripts/run-fec-auto-match*.ts` only until 2026-09-24 (added then) | FIRST step of `ev-jobs-fec-burst` (`0 6 * * *`), before `fec-burst`, so links it confirms are ingested in the same run — **LIGHT**: only new queue entries plus `needs_research` rows older than 7 days; 63 re-checks took 7 min at the 15/min FEC limiter | Render cron (folded into `ev-jobs-fec-burst`) | log line `[fecResearch] fec-auto-match: processed=… errors=…`; new `politician_sources` rows (`source_system LIKE 'fec%'`) get `created_at` (DEFAULT since CA_0249) and re-checked rows get `updated_at` = the run. A run where every search failed exits 1. |
| `fec-finance-summary` | none — `scripts/run-fec-finance-summary.ts` by hand only until 2026-09-25 (added then) | SECOND step of `ev-jobs-fec-burst` (`0 6 * * *`), after `fec-auto-match`, before `fec-burst` — **LIGHT (capped)**: stalest first (no summary, then oldest `finance_summary->>'refreshed_at'`), at most `FEC_FINANCE_SUMMARY_MAX_PEOPLE` (default 150) people sent to FEC, ~3 calls each at 15/min = ~30 min; ~1,430 resolvable people turn over in ~10 days | Render cron (folded into `ev-jobs-fec-burst`) | `essentials.politicians.finance_summary->>'refreshed_at'` advances on the people it summarised; log line `=== FEC FINANCE SUMMARY RUN COMPLETE ===` with `attempted`/`succeeded`/`deferred`. A run where every attempt failed exits 1. |
| `pac-career-nightly` | none — added 2026-11-18 (CA_0390–CA_0394) | `ev-jobs-pac-career-nightly` (`0 5 * * *`, daily 05:00 UTC, after FEC's ~03:05 UTC load and before the burst). Until 2026-11-21 it was the LAST step of `ev-jobs-fec-burst`, and it never ran on the three days the burst was cut at the 12-hour ceiling (watchlist #102) — **LIGHT on the database**: streams FEC's daily e-filing zips (0.1–1 MB a quiet day, ~1 GB on a filing deadline) on Render, keeps only our campaigns' reports, writes a few hundred rows; no FEC API calls | Render cron (own service) | a `transparent_motivations.fec_pac_efiling_days` row per day read (`loaded_at` advances even when nothing was kept); log lines `[pac-career] <day>: … kept …` |
| `pac-career-weekly` | none — added 2026-11-18 | `ev-jobs-pac-career-weekly` (`0 15 * * 3`, Wednesdays 15:00 UTC) — ~1,900 FEC totals calls through the shared limiter, stalest first | Render cron | `transparent_motivations.fec_candidate_ids.totals_fetched_at` advances; a run with any failed totals call exits 1 |
| `la-county-netfile` | `cron/campaignFinanceCron.ts:50` | `0 3 1 * *` (monthly) — since 2026-09-24 the ingest is followed by the local `finance_summary` writers (LA_SOCRATA, then LA_COUNTY_NETFILE; `runNetfileIngestWithSummaries`). A summary failure is logged, not fatal | Render cron | `transparent_motivations.ingestion_runs` row `adapter_name='la_county_netfile'` → `status=completed`; then log lines `[finance-summary LA_SOCRATA] done {…}` and `[finance-summary LA_COUNTY_NETFILE] done {…}` |
| `local-finance-summary` | none — on demand only (added 2026-09-24) | no schedule; also runs inside `la-county-netfile` | CLI / internal jobs route | the two `[finance-summary …] done {…}` log lines; exits 1 when any row errored |
| `ocpf` | `cron/campaignFinanceCron.ts:66` | `0 4 1 * *` (monthly) | Render cron | `transparent_motivations.ingestion_runs` row `adapter_name='ocpf'` → `status=completed` |
| `cal-access` | none — admin endpoint only until 2026-09-23 (added then) | `0 16 * * *` (daily 16:00 UTC; the SOS ZIP read 2026-09-23 was last-modified 08:55 UTC — one observation) — **HEAVY**: the 1.58 GB ZIP is held in memory while it is parsed once, ~1.9 GB peak, ~2.5 min parse | Render cron, plan `pro` (2c-4g) — `standard` (2 GB) is too tight for a 1.9 GB peak | changed day: one `ingestion_runs` row per confirmed link, `adapter_name='cal_access'`, and `data_source_metadata` `cal_access_zip_etag` → `last_sync_status='ok'` with the new ETag; unchanged day (304): no runs, `last_sync_status='not_modified'`, `last_sync_at` advances |
| `calibration-lapse` | `cron/calibrationLapse.ts` | `0 2 * * *` (daily) | Supabase Cron (light daily) | `calibration_lapse_runs` run-date row, finalized with `warned_25`/`warned_30`/`demoted` |
| `district-staleness` | `cron/districtStaleness.ts` | `0 3 * * 0` (weekly Sun) | Supabase Cron (light weekly) | `connect.connected_profiles.districts_last_verified_at = now()` advances on resolved rows |
| `reap-stale-ingestion-runs` | `cron/reapStaleRuns.ts` | `30 5 * * *` (daily 05:30 UTC) | Supabase Cron — or fold into `fec-burst` (see note) | `transparent_motivations.ingestion_runs.status` `running`→`failed` + `completed_at` on stale rows (0 reaped is a valid run — watch it never grows) |
| `geo-overlap-warm` | none — added 2026-11-24 (CC_0511); also called by `load-state-tiger-boundaries.ts` at the end of a load, and on boot when `GEO_OVERLAP_WARM_ON_BOOT` is set | `ev-jobs-geo-overlap-warm` (`40 * * * *`, hourly at :40; created 2026-11-25) — **LIGHT**: 53 `G4000` seeds, writes ≤53 rows totalling ~640 kB, reads no big table. Measured on prod 2026-11-24: **124 s cold, 348 ms when nothing moved** (0.3% of the cold cost), and its four queries wrote **0 temp blocks** | Render cron (own service) | a row in `ops.job_run_log` with `job='geo-overlap-warm'` from every cron run (`runGeoOverlapWarmJob`; the boot warm and the boundary loaders log none), carrying `seeds`, `computed`, `alreadyCurrent`, `swept`, `failed`, `version`, `fingerprint`; `ok` is false when a seed failed or no version was readable. job-health checks it is under 3 hours old and that `seeds` is 53 and `failed` is 0. Also one log line with every number: `[geo-overlap-warm] mtfcc=G4000 version=… fingerprint=… seeds=53 computed=… alreadyCurrent=… swept=… failed=… in …ms`. **`computed=0 alreadyCurrent=53` is a HEALTHY run, not a no-op** — it means no boundary and no resolver constant moved. `computed=53` means one of them did. `failed>0` names each seed it skipped |
| `vq-consensus` | `vq/scheduler.ts:22` | `*/5 * * * *` (every 5 min; own overlap guard) | Supabase Cron (drives the Supabase-Cron choice) | `validation_quests.consensus_records.threshold_met_at` / `finalized_at` — **only when eligible quests resolve** (no per-run marker) |
| `vq-rotation` | `vq/scheduler.ts` | `0 4 * * *` (daily 04:00 UTC) | Supabase Cron (light daily) | new `validation_quests.user_quest_assignments` rows (fresh `expires_at`) |
| `trivia-expiration` | `trivia/cron/startCron.ts:14` | `0 * * * *` (hourly) | Supabase Cron | trivia `questions.status` `active`→`expired` on newly-expired rows |
| `trivia-election-detection` | `trivia/cron/startCron.ts` | `0 6 * * *` ET (daily) | Supabase Cron (LLM spend — measure) | trivia `election_races.questions_generated` `false`→`true` — **no write when 0 races detected** |
| `trivia-pipeline` | `trivia/cron/startCron.ts` | `0 2 * * *` ET (daily) | Supabase Cron (LLM spend — measure) | new trivia `generation_jobs` row per collection with terminal `status` |
| `leadership-drift` | `lib/leadershipDrift/` (added 2026-11-29) | `ev-jobs-leadership-drift` (`30 13 * * *`, daily 13:30 UTC; the job itself runs the check only on a run day — every Monday, January 1–21 of an odd year, and the 14 days after a federal general election, `schedule.ts`; `LEADERSHIP_DRIFT_FORCE_RUN=1` overrides) — **LIGHT**: reads `essentials.legislative_leadership_roles` (~30 rows), congress-legislators `legislators-current.yaml`, senate.gov, house.gov, clerk.house.gov and 11 leaders' office and party sites (`officeSites.ts`). Writes a change only when the sources settle it (`rules.ts` `settle`): two agreeing official sources outrank congress-legislators (the email says it was stale); one official page plus congress-legislators also settles; officials that disagree, or one source alone, hold. Ends the old row, inserts the new one, never deletes, one transaction with a post-check. **Commits only with `LEADERSHIP_DRIFT_APPLY=1`**, else a dry run (rolled back). `scripts/leadership-drift-rehearse.ts` exercises the write path on production data, always rolled back | Render cron (own service) | a row in `ops.job_run_log` (CA_0446) with `job='leadership-drift'` at the end of every run day's run, carrying what it read (`metrics.ours_rows`, sources, findings, written, held). job-health checks it is under 8 days old and that `ours_rows` is 20–40 (27 on 2026-11-29). An email to `JOB_HEALTH_ALERT_TO` (else `ADMIN_EMAIL`) for **every write**, hold, stop or difference. Exits 1 when the database cannot be read, a write fails (rolled back, mailed first) or the mail cannot be sent |
| `reach-report` | `lib/reachReportJob.ts` (added 2026-12-04, ev-cto decision 0043) | `ev-jobs-reach-report` (`0 14 1 * *`, the 1st of each month 14:00 UTC; first run 2027-01-01). 🔴 Auto-deploy is OFF (ev-infra `render.yaml`): deploy it by hand before the 1st, or it runs the old build — **LIGHT**: members by county and visits by place for the month just ended (`REACH_REPORT_MONTH=YYYY-MM` for a manual run) | Render cron (own service) | a row in `ops.job_run_log` with `job='reach-report'` after the email is sent (`metrics.month`, `recipients`, `manual`). job-health checks it is under 40 days old (silent until 2027-01-23, 40 days after the proof went live). The email to `JOB_HEALTH_ALERT_TO` (else `ADMIN_EMAIL`) itself; a run that cannot send exits 1 and logs no row |
| `job-health` | `lib/jobHealth.ts` (added 2026-10-26) | `ev-jobs-job-health` (`0 13 * * *`, daily 13:00 UTC). Until 2026-12 Supabase Cron `ev-job-health` started it over HTTP; `CA_0457` unschedules that once the Render cron has run green. Moved so that a run which cannot send its email (a revoked Resend key, rule (h), ev-cto watchlist #110) exits 1 and Render's failure email says so; from pg_cron that failure was an HTTP 500 only this check reads | Render cron | the Render run history; an email to `JOB_HEALTH_ALERT_TO` (comma-separated; falls back to `ADMIN_EMAIL`) **only** when something is wrong (silent on a healthy day, by design); exits 1 when that email cannot be sent, with the problem lines in the log |

### Who is told when a job fails

| Job home | Watcher | Reaches a human by |
|---|---|---|
| Render cron (`ev-jobs-*`) — non-zero exit | Render. Workspace notifications: email on, "failure" (checked 2026-10-26); every cron service is `notifyOnFail: default`, so it inherits that | Render email to both workspace admins |
| Render cron — stopped running, or exits 0 having done nothing | `job-health` rule (c): the "proof it ran" column above, 48h for daily jobs, 40 days for monthly ones | `job-health` email |
| pg_cron — a run fails | `job-health` rule (a), via `ops.pg_cron_health()` (CA_0332). Supabase has no built-in pg_cron alert | `job-health` email |
| pg_cron — stops being scheduled | `job-health` rule (b): newest run older than 3× the job's own interval | `job-health` email |
| pg_cron HTTP trigger refused (401, 5xx, timeout) — pg_cron still says `succeeded` | `job-health`, via `ops.http_trigger_health()` (pg_net keeps ~6h of responses; `vq-consensus` fires every 5 min, so a dead API or a rotated token shows). **409 (`already-running`) is reported only at 3+ responses in that window** (`HTTP_CONFLICT_MIN_RESPONSES`): one or two are one slow run skipping its next starts, the overlap guard working; 3+ means a run stuck past ~15 min or repeated overlaps. Every other status alerts at any count | `job-health` email |
| Resend refuses `RESEND_API_KEY` (revoked, deleted) — every email fails, and `sendEmail` only logs | `job-health` rule (h): `GET /domains` with the key once a day (`lib/resendKeyCheck.ts`); a 5xx, 429 or network error is logged, not alarmed on | the alert email fails, so `ev-jobs-job-health` exits 1 and **Render** emails both workspace admins; the problem lines are in that run's log. ⚠ The separate Resend key WorkOS holds for verification codes is not checked: WorkOS → Email Events shows its failures |
| `ingestion_runs` stuck in `running` > 24h | `job-health` rule (d) | `job-health` email |
| `ev-jobs-legiscan` — ran, but loaded no state (every state errored) | `job-health` rule (i): the two newest `ops.job_run_log` rows with `job='legiscan'` both have `loaded = 0`. An all-unchanged off-season week counts every state as loaded, so it never fires. One failed run is left to Render's email; on 2026-11-22 and 2026-11-29 that email was the only signal and nobody saw it. No row in 9 days is rule (c) | `job-health` email |
| `ev-jobs-legiscan` — a LegiScan dataset was imported but its copy is not in the `legiscan-datasets` bucket | `job-health` rule (k), from `ops.legiscan_archive_gaps()` and `ops.legiscan_archive_hold` (CA_0576), which read the bucket itself, so a gap from any cause shows. A refused save is held in the database and saved by the next `legiscan` run, never downloaded again, so a held copy waiting for its first retry is not a problem. Alerts only on what a person can act on: a copy lost (not held) in the last 8 days, imported after the hold went live (2026-12-07 03:30 UTC), which means the hold itself failed; a held copy refused again on retry (fix the cause; the next run saves it); the hold at 75% of its 256 MiB cap; or the check itself failing. Copies lost before the hold existed (US 2199 on 2026-12-06, everything before 2026-11-13) have nothing to fix: backlog, counted in the job-health log line and never emailed; LegiScan's next version fills each. The run rows (`job='legiscan'`, `job='federal-votes'`) also log `archive_saved`, `archive_held`, `archive_failed_datasets`, `held_saved`, `held_still` | `job-health` email |
| The id map (`essentials.legislative_politician_id_map`) — a health count rose | `job-health` rule (j): the `member-ids` step of `ev-jobs-legiscan` (runs first) logs one `ops.job_run_log` row with `job='member-ids'`, carrying the seat sync's numbers and `metrics.health.counts` (ADR 0009 § 7, `lib/memberIdHealth.ts`): ids held by two people, people with two ids of one type, sitting state legislators with no trusted Open States id, members of Congress with no bioguide id, `name` rows per id type, `politicians.bioguide_id` differing from the map. Any count above the run before is a problem; a standing count never is. No row in 9 days is rule (c) | `job-health` email |
| Render cron — ran, but read an implausible number of rows | `job-health` rule (f): the newest `ops.job_run_log` row's count against a declared range (`RUN_PLAUSIBILITY` in `lib/jobHealth.ts`: `leadership-drift`, 20–40 current federal leadership rows and 5 local officer rows; `geo-overlap-warm`, 53 seeds and 0 failed) | `job-health` email |

Not covered by a staleness rule, on purpose: `trivia-election-detection` (writes nothing on a
zero-race day). Render's failure email is its only watcher. `legiscan` writes its bill tables only
when a dataset changed, so from 2026-12 each scheduled run logs a row to `ops.job_run_log` (states,
loaded, failed_states, sessions_unchanged, queries_this_month), proved within 9 days and read by rule (i). When a job is added here, add its proof to `RENDER_PROOFS` in
`lib/jobHealth.ts` too. A job with no natural proof (it writes only when something changes) logs one row per
run to `ops.job_run_log` (CA_0446) and is proved by that.

Not in the manifest, by design:
- **`discovery-sweep`** (`cron/discoverySweep.ts`, `0 2 * * 0`) — default-OFF
  (`DISCOVERY_SWEEP_ENABLED`) and on-demand only, so it has no active schedule to move.
  Left off.
- **SQS ingestion worker** (`campaignFinanceScheduler.ts:765`) — a long-poll **loop**, not
  a run-to-completion job. It stays in the process as `EV_ROLE=worker`. See below.
- **Boot recovery** (`reapStaleIngestionRuns` on boot, `maybeResumeFecBurstOnBoot`,
  `maybeResumeBackfillOnBoot`) — these exist only because the always-on API restarts
  mid-job. Once a job owns its own process (Render cron won't restart it mid-run), they
  are obsolete. `reap-stale-ingestion-runs` stays available on demand. **Note:** with FEC
  moved to a Render cron that platform-locks overlapping runs, the 05:30 reaper's original
  rationale (API auto-deploy stranding `running` rows) largely goes away — decide at Move 2
  whether it stays a separate job or folds into `fec-burst`.

## The SQS loop stays (flagged)

The task says: do not delete the SQS poll loop unless the Lambda SQS event-source mapping
is confirmed deployed and draining. It is **not**. The only IaC that wires
`sqs-worker.handler` to an SQS event source is a CDK stack under `docs/infra/`
(`docs/infra/lib/infra-stack.ts`, `SqsWorkerFunction` + `SqsEventSource`), which **no CI
pipeline deploys**, and the live Render runtime bypasses all Lambda handlers via the
`!isLambda` gate. So the in-process long-poll loop (`startSqsWorker`, only active when
`SQS_INGEST_QUEUE_URL` is set) is the sole possible drainer today. This PR keeps it and
gives it a home outside the API process: `EV_ROLE=worker`. Deleting it is a later decision,
once the Lambda mapping is confirmed live in AWS.

## What still blocks running two copies of the API

After `EV_ROLE=api` removes the crons, the SQS worker, and boot recovery from the API
process, two API copies still share these process-local states. **Not fixed here — listed
for Move 2+.**

1. **Five `express-rate-limit` limiters** — `routes/auth.ts`, `invites.ts`, `feedback.ts`,
   `events.ts`, `essentialsCoordinateLookup.ts`. **Already wired** to a shared Upstash
   store (`lib/rateLimitStore.ts`). Residual: when `UPSTASH_REDIS_REST_URL`/`_TOKEN` are
   unset they fall back to the per-instance `MemoryStore`, so a second copy multiplies
   every cap by the instance count (the 6-second smoke run logged exactly this fallback).
   **Action:** confirm Upstash is configured on the API service — no code change needed.
2. **In-memory cache** (`lib/cache.ts`, the 2026-07-22 P1) — same shape: Upstash-backed
   shared mode with a per-process in-memory fallback (smoke log: `[cache] … using
   in-memory fallback`). Residual: without Upstash, two copies hold divergent caches.
   **Action:** confirm Upstash configured; verify which entries must be consistent across
   copies.
3. **Process-local locks:**
   - `inProcessLocks` (`lib/campaignFinanceScheduler.ts:95`) — a **fallback** mutex used
     only when the Redis distributed lock is unavailable. The on-demand ingestion path
     (`POST /admin/ingest/:adapter`) still runs on the API; with `REDIS_URL` set the Redis
     lock is cross-instance, but without it two copies are not serialised. **Action:**
     require the Redis lock for ingestion before running two copies.
   - `lockHeld` (`lib/discoveryCron.ts:71`) — a per-process boolean that API routes
     acquire directly (`acquireRunLock`). The scheduled sweep is off under `EV_ROLE=api`,
     but the on-demand discovery route can still be triggered; two copies each hold their
     own boolean and could run concurrently (double Anthropic spend, double writes).
     **Action:** replace with a shared (Redis) lock.

## `EV_ROLE=api` rollout (Move 2 — NOT done in this PR)

Move 1 ships the code with `EV_ROLE` **unset** (today's behaviour). Flipping the API to
`api` is a later, founder-gated, costs-money step. Order matters: the API currently runs
every job, so turning it request-only must not leave a job with **no** home (a gap) or
**two** homes at once (double writes / double spend).

**Pre-conditions**

1. This PR is merged and deployed to `ev-accounts-api` with `EV_ROLE` unset — no behaviour
   change, so it can ship ahead of the cutover.
2. Every job has a new home created (see the manifest above), each with the **same env** as
   the API (`DATABASE_URL`, `SUPABASE_*`, `FEC_API_KEY`, `ANTHROPIC_API_KEY`, …). Start
   commands, same Docker image:
   - Render cron (heavy): `node dist/jobs/run.js fec-burst` (`0 6 * * *`),
     `… la-county-netfile` (`0 3 1 * *`), `… ocpf` (`0 4 1 * *`).
   - Ingestion drain: confirm the Lambda SQS event-source mapping is live **and delete the
     loop**, or run a worker service `EV_ROLE=worker node --dns-result-order=ipv4first
     dist/index.js` with `SQS_INGEST_QUEUE_URL` set **on the worker only**.
   - Supabase Cron (light/frequent): `vq-consensus` (`*/5`), `trivia-expiration` (hourly),
     and the light daily/weekly — `calibration-lapse`, `district-staleness`,
     `reap-stale-ingestion-runs`, `vq-rotation`, `trivia-election-detection`,
     `trivia-pipeline`.

**Cutover**

3. Create the job homes but leave their schedules **paused**.
4. Set `EV_ROLE=api` on `ev-accounts-api` and redeploy. This atomically stops the API from
   running any cron, the SQS loop, and boot recovery. (`TRIVIA_CRONS_ENABLED` /
   `VQ_CRONS_ENABLED` become irrelevant on the API — they only gate the in-`index` starters,
   which `api` never calls; the per-job runner ignores them.)
5. Confirm the API still answers `/api/health` and normal traffic, and its logs show the
   `EV_ROLE=api` banner and **zero** cron/SQS/boot lines.
6. **Enable** the job-home schedules. Run each once on demand and confirm its "proof it ran"
   signal (from the manifest) advances. Watch one full cycle of the frequent jobs
   (`vq-consensus`, `trivia-expiration`).

Pausing until after the flip means no job runs in two places at once; enabling right after
keeps the gap to minutes. FEC ingestion is the exception — its Redis lock already serialises
across processes, so brief overlap there is safe.

**Rollback (one step):** unset `EV_ROLE` on `ev-accounts-api` and redeploy → the API resumes
running everything in-process exactly as today; pause the new job homes. The default path is
preserved precisely to make this a single-variable revert.

**Watch after cutover:** `fec-burst` may exceed Render's 12-hour cap (measure; if so, move
that one job to Render Workflows / Cloud Run Jobs); `trivia-pipeline` and
`trivia-election-detection` are LLM spend (measure). And before a **second** API copy, clear
the "blocks two copies" list above.

## Proof of the three run modes (hermetic, bogus DB — never touched prod)

Built `dist/` run from a directory with no `.env`, dummy env, `DATABASE_URL` at a refused
port. Full logs captured; key signals:

- **Unset (default):** `[server] listening on port …` + all core cron registrations
  (`[cron] … registered` for calibration, FEC daily 06:00, Netfile monthly, OCPF monthly,
  district-staleness weekly, reaper daily 05:30) + `startSqsWorker` called
  (`SQS_INGEST_QUEUE_URL not set — SQS worker disabled`) + `startVqCrons`/`startTriviaCrons`
  called + boot recovery ran (`[startup] stale ingestion-run reap failed …` against the
  bogus DB). Same as today.
- **`EV_ROLE=api`:** `[server] EV_ROLE=api — serving requests only; no crons, no SQS
  worker, no boot recovery` + `[server] listening …`, and **zero** cron/worker/boot
  signatures. It still runs the request-path inits (campaign-finance schema warm-up,
  trivia session storage).
- **`EV_ROLE=worker`:** `[server] EV_ROLE=worker …` + `startSqsWorker` call, and **no**
  `listening` line — binds no HTTP port.
- **Per-job:** `node dist/jobs/run.js district-staleness` → `[jobs] running
  "district-staleness"` → fails fast on the bogus DB → exit 1, **no** `listening` line.
  Unknown name → exit 2 + usage.

## Verification

- `npm run build` — passes. `tsc` type-checks the registry: each entry is a named import of
  a real run-function, so a renamed or removed job export fails the build.
- `npm run test:unit` — passes. No unit test imports the job registry: importing it pulls in
  the env-validating chain (`supabase.ts` → `env.ts`, which exits at import when secrets are
  absent), and CI's unit step runs without secrets — `ci.yml` documents this rule and
  excludes another such file by name. The registry wiring is guarded by `tsc` above and by
  the runtime proofs below.
- Integration tests under `../tests/**` need real secrets and are unaffected: the `index.ts`
  edits are all inside the `NODE_ENV !== 'test'` guard, and `env.ts` only adds one optional
  field.
