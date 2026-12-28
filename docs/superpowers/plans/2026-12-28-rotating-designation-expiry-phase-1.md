# Rotating Designation Expiry — Phase 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give a rotating council designation (`Council Member (Mayor)`) a dated window, and let the database apply and withdraw the parenthetical on those dates with no human acting on the day.

**Architecture:** A new `essentials.office_designations` table holds the designation, the base title to revert to, and the window. A nightly `pg_cron` job runs a **two-pass** sweep (expire everything whose window closed, then apply everything whose window is open) that writes `offices.title` and refuses any office it cannot explain. A daily assert turns a silent sweep failure into a loud one; a weekly review job raises a hand when a designation has lapsed with nothing to replace it. **No read path changes** — all 31 backend files that build `office_title` are untouched.

**Tech Stack:** PostgreSQL 15 (Supabase, production), `pg_cron` 1.6, `plpgsql`, TypeScript + vitest for the one `jobHealth.ts` change.

**Spec:** `docs/superpowers/specs/2026-12-27-rotating-designation-expiry-design.md` (approved 2026-12-28)

## Global Constraints

- **`mcp__supabase-local` IS PRODUCTION.** Every apply is by hand as `postgres`; verify on **row counts**, never on a statement not raising.
- **Migration numbers come from the DB allocator ONLY** — `steward.claim_migration_slot('', 'chris@empowered.vote', <purpose>, <branch>, <machine>)`. Never pick a slot by hand. Re-check the slot **before COMMIT and again before PUSH**.
- **Claim slots as `chris@empowered.vote`**, never a model name — the `migration reservations` CI job compares `claimed_by` to the commit's `%ae`.
- **One migration per PR.** Four migrations here means four PRs.
- **Apply-first-then-merge:** apply by hand, verify, *then* open the PR, so `master` only ever receives migrations whose effects are already live.
- **The DB runs UTC.** `CURRENT_DATE` turns over 4–5pm Pacific the day before. Compare `date`, never `timestamptz`.
- **No git operations in `C:/EV-Accounts`.** Work in `C:/EV-Accounts-designations` on `feat/rotating-council-designations`; use `git -C`.
- **`py`, not `python`.** No heredocs for scripts containing backticks.
- 🔴 **`npm run db:ro` CANNOT run these verifications.** It wraps the file in
  `BEGIN READ ONLY` and always rolls back, so Postgres **refuses any write** — and the sweep
  tests must insert rows and update `offices.title`. It also **refuses any file containing
  `BEGIN`, `COMMIT`, `ROLLBACK` or `END`** before sending it, and prints only the **last**
  statement's rows. Its flag is `--file <ABSOLUTE path>`, not `-f`.
  **Verification therefore runs as `postgres` over the MCP**, one case per call, each wrapped
  `BEGIN; … ROLLBACK;` and ending in a single SELECT that reports the assertions as columns.
  Use `db:ro` only for the read-only pre-image measurements.
- Order is load-bearing: **everything stays inert until Task 6.** Nothing is scheduled until the no-op has been proven by hand and the alarm is registered.

## Review Focus

Five failure modes the spec implies that no task's happy path exercises. Each has a test added to the owning task.

1. **A sweep that changes nothing must still log a run** (Task 2). If the log row is written only when a title changes, then on every ordinary day the assert finds no new row and reports the job dead. This is the most likely way this ships broken.
2. **A seat that is unrepresentable because its base title already contains a parenthetical** (Task 1). `base_title !~ '[()]'` rejects `Council Member (At-Large 9)`, so such a city cannot carry a designation at all. The CHECK must fail loudly at write time rather than silently truncating.
3. **A seat that changes hands under a live designation** (Task 2). The designated member resigns mid-year; the office keeps the parenthetical and now implies the wrong person holds the title.
4. **The UTC boundary** (Task 4). A row ending `2027-12-12` stops applying at the first run after UTC midnight on 12-13, i.e. ~4–5pm Pacific on 12-12. Pinned so nobody later "fixes" it as an off-by-one.
5. **A wrong attachment** (Task 4). A designation written for a government that has a standalone elected `Mayor` office is migration 1863's South Tucson trap. Guard at write time.

---

### Task 1: The schema

**Files:**
- Create: `backend/migrations/<SLOT_A>_office_designations_schema.sql`
- Verify: `backend/scripts/verify-office-designations-schema.sql`

**Interfaces:**
- Consumes: nothing.
- Produces: `essentials.office_designations` and `essentials.office_designation_sweeps`, used by every later task.

`essentials.office_designations`:

| column | type |
|---|---|
| `id` | `uuid PRIMARY KEY DEFAULT gen_random_uuid()` |
| `office_id` | `uuid NOT NULL REFERENCES essentials.offices(id) ON DELETE CASCADE` |
| `government_id` | `uuid NOT NULL REFERENCES essentials.governments(id)` — denormalised; see Step 3 |
| `politician_id` | `uuid NULL REFERENCES essentials.politicians(id)` |
| `designation` | `text NOT NULL` |
| `base_title` | `text NOT NULL` |
| `effective_from` | `date NOT NULL` |
| `expires_after` | `date NOT NULL` |
| `expiry_basis` | `text NOT NULL CHECK (expiry_basis IN ('sourced','projected'))` |
| `holdover` | `boolean NOT NULL DEFAULT false` |
| `source` | `text NOT NULL` |
| `notes` | `text NULL` |
| `created_at` | `timestamptz NOT NULL DEFAULT now()` |

Constraints, named exactly:
- `office_designations_window_ck`: `CHECK (expires_after >= effective_from)`
- `office_designations_no_parens_ck`: `CHECK (designation !~ '[()]' AND base_title !~ '[()]')`
- `office_designations_no_overlap`: `EXCLUDE USING gist (office_id WITH =, daterange(effective_from, expires_after, '[]') WITH &&)`
- `office_designations_one_per_govt`: `EXCLUDE USING gist (government_id WITH =, designation WITH =, daterange(effective_from, expires_after, '[]') WITH &&)`

`essentials.office_designation_sweeps` — **column names are dictated by `ASSERT_RESULT_TABLES` in `backend/src/lib/jobHealth.ts:257`, which reads `id`, `ran_at` and `ok`. Do not rename them.**

| column | type |
|---|---|
| `id` | `bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY` |
| `ran_at` | `timestamptz NOT NULL DEFAULT clock_timestamp()` |
| `ok` | `boolean NOT NULL` |
| `applied` | `integer NOT NULL DEFAULT 0` |
| `expired` | `integer NOT NULL DEFAULT 0` |
| `unchanged` | `integer NOT NULL DEFAULT 0` |
| `conflicts` | `integer NOT NULL DEFAULT 0` |
| `detail` | `text NULL` |

- [ ] **Step 1: Claim the migration slot**

Run the allocator as `chris@empowered.vote` with purpose `office_designations schema`, branch `feat/rotating-council-designations`. Record the number as `<SLOT_A>`.

- [ ] **Step 2: Measure the pre-image, read-only**

```sql
SELECT to_regclass('essentials.office_designations') AS t1,
       to_regclass('essentials.office_designation_sweeps') AS t2,
       current_date, current_user;
```
Expected: both `NULL`. Record `current_date` and `current_user` in the migration header.

- [ ] **Step 3: Write the migration**

`BEGIN; … COMMIT;` with a header in the house style (see `1962_culver_city_2027_mayor_designation.sql`): what rule it applies, what was measured, and `-- No @incumbency-decision line: this file does not write essentials.office_terms.`

`gist` exclusion on `uuid` needs `btree_gist`; add `CREATE EXTENSION IF NOT EXISTS btree_gist;` and confirm in Step 2 whether it is already installed.

`government_id` is denormalised because an exclusion constraint cannot call a non-immutable function and the government is two joins away (`offices → chambers → government_id`). Add trigger `office_designations_govt_matches_office_tg` (`BEFORE INSERT OR UPDATE`) that resolves the office's real government and `RAISE EXCEPTION` on mismatch — the column must not be settable to a lie.

- [ ] **Step 4: Apply as `postgres` and verify on row counts**

```sql
SELECT to_regclass('essentials.office_designations') IS NOT NULL AS t1_exists,
       to_regclass('essentials.office_designation_sweeps') IS NOT NULL AS t2_exists,
       (SELECT count(*) FROM pg_constraint
         WHERE conrelid = 'essentials.office_designations'::regclass) AS n_constraints;
```
Expected: `t1_exists=t`, `t2_exists=t`, `n_constraints >= 6`.

- [ ] **Step 5: Prove the constraints reject what they must — Review Focus #2**

Each case is its own MCP call as `postgres`, wrapped `BEGIN; … ROLLBACK;`. Each of these must
RAISE (catch with a `DO` block that records the SQLSTATE, so one call can report several):
- `base_title = 'Council Member (At-Large 9)'` → rejected by `office_designations_no_parens_ck`
- `expires_after < effective_from` → rejected by `office_designations_window_ck`
- two rows, same `office_id`, overlapping ranges → rejected by `office_designations_no_overlap`
- two rows, same `government_id` and `designation = 'Mayor'`, overlapping → rejected by `office_designations_one_per_govt`
- a row whose `government_id` is not the office's government → rejected by the trigger
- two rows, same `office_id`, **abutting** ranges (`…12-12` then `12-13…`) → **ACCEPTED**, because this is the handover case

Save the statements as `backend/scripts/verify-office-designations-schema.sql` for the record,
with a header noting they are run over the MCP as `postgres`, **not** through `db:ro`.

- [ ] **Step 6: Commit and open the PR**

```bash
git -C C:/EV-Accounts-designations add backend/migrations backend/scripts
git -C C:/EV-Accounts-designations commit -m "feat(designations): dated designation schema [applied]"
```
Re-check the slot is still yours before pushing.

---

### Task 2: The two-pass sweep

**Files:**
- Create: `backend/migrations/<SLOT_B>_office_designation_sweep_fn.sql`
- Verify: `backend/scripts/verify-office-designation-sweep.sql`

**Interfaces:**
- Consumes: both tables from Task 1.
- Produces: `essentials.sweep_office_designations() RETURNS essentials.office_designation_sweeps` — returns the log row it wrote. Task 3's assert and Task 6's schedule both depend on it.

**The algorithm, because the signature does not determine it.** Two passes over the designation rows, in this order:

1. **Expire** — for every row where `CURRENT_DATE > effective_end`, target title is `base_title`.
2. **Apply** — for every row where `CURRENT_DATE BETWEEN effective_from AND effective_end`, target title is `base_title || ' (' || designation || ')'`.

where `effective_end := CASE WHEN holdover THEN expires_after + 90 ELSE expires_after END`.

**The conflict guard is per OFFICE, not per row.** For an office, build the set of titles any of its designation rows can explain — each row's `base_title`, and each row's composed title. If the office's current title is not in that set, **do not write it**; increment `conflicts` and append to `detail`. This is what makes a handover (Vice Mayor → Mayor on one `office_id`) an ordinary expire-then-apply instead of a false alarm.

**Always write exactly one log row**, including when nothing changed. `ok := (conflicts = 0)`.

- [ ] **Step 1: Write the verification script that must fail**

`backend/scripts/verify-office-designation-sweep.sql` — one case per MCP call as `postgres`,
each wrapped `BEGIN; … ROLLBACK;` so nothing survives. Cases:

```
test_sweep_logs_a_run_when_nothing_changes   -- Review Focus #1
test_sweep_expires_a_closed_window
test_sweep_applies_an_open_window
test_sweep_handles_handover_without_conflict -- two rows, one office, abutting
test_sweep_refuses_an_unexplained_title      -- conflicts = 1, title unchanged
test_sweep_ignores_a_future_window
test_holdover_survives_its_projected_date
test_holdover_expires_past_the_grace_limit
test_sweep_flags_a_seat_that_changed_hands   -- Review Focus #3
```

- [ ] **Step 2: Run it to verify it fails**

Run the first case over the MCP as `postgres`.
Expected: FAIL — `function essentials.sweep_office_designations() does not exist`.

- [ ] **Step 3: Claim slot `<SLOT_B>` and write the function**

`LANGUAGE plpgsql`, `SET search_path TO 'essentials', 'pg_catalog'`, matching `treasury.assert_last_frozen_invariant_ok`'s style.

For Review Focus #3: when a row has a non-null `politician_id` that is not a current holder of `office_id`, count it as a conflict and name the office in `detail`. A designation whose holder has left is not a title we should keep painting.

- [ ] **Step 4: Apply as `postgres`, then run the verification**

Run every case over the MCP as `postgres`.
Expected: every case PASS. In particular `test_sweep_logs_a_run_when_nothing_changes` must show `count(*) = 1` new row in `office_designation_sweeps` with `applied=0, expired=0, conflicts=0, ok=true`.

- [ ] **Step 5: Commit and open the PR**

---

### Task 3: The assert and the weekly review

**Files:**
- Create: `backend/migrations/<SLOT_C>_office_designation_assert_and_review.sql`
- Verify: `backend/scripts/verify-office-designation-assert.sql`

**Interfaces:**
- Consumes: Task 2's sweep and its log table.
- Produces: `essentials.assert_last_office_designation_sweep_ok() RETURNS void` and `essentials.review_office_designations() RETURNS TABLE(office_id uuid, government_name text, designation text, expired_on date, expiry_basis text, holdover boolean)`. Task 6 schedules both.

The assert mirrors `treasury.assert_last_frozen_invariant_ok` exactly — three `RAISE EXCEPTION` cases, in this order:
1. no row has ever been recorded → *"INCONCLUSIVE, not a pass"*
2. newest `ran_at` older than **36 hours** → the daily job has stopped
3. `NOT ok` → name the conflicts from `detail`

`review_office_designations()` returns the open review items: an office whose most recent designation window has closed and which has **no** row whose window is open today. It reads only.

- [ ] **Step 1: Write the failing verification**

```
test_assert_raises_when_no_run_recorded
test_assert_raises_when_newest_run_is_stale    -- backdate ran_at 40h
test_assert_raises_when_last_run_had_conflicts
test_assert_passes_after_a_clean_sweep
test_review_lists_a_lapsed_designation
test_review_is_empty_when_a_successor_exists
test_review_lists_a_holdover_past_its_projected_date
test_assert_passes_while_review_is_non_empty   -- Review Focus #1 corollary
```

The last one is the point of keeping them separate: **a pending yearly to-do must not look like a broken job.**

- [ ] **Step 2: Run it to verify it fails**

Run the first case over the MCP as `postgres`.
Expected: FAIL — functions do not exist.

- [ ] **Step 3: Claim slot `<SLOT_C>` and write both functions**

- [ ] **Step 4: Apply as `postgres`, run the verification**

Expected: every case PASS.

- [ ] **Step 5: Commit and open the PR**

---

### Task 4: Culver City's two rows, and the day-one no-op

**Files:**
- Create: `backend/migrations/<SLOT_D>_culver_city_designation_rows.sql`

**Interfaces:**
- Consumes: Tasks 1–3.
- Produces: the first two designation rows. Nothing depends on them.

| office | base_title | designation | effective_from | expires_after | basis | holdover |
|---|---|---|---|---|---|---|
| `b70b6ff5-097e-45fa-88c0-ed92c06e95e1` (Fish) | `Council Member` | `Mayor` | `2026-12-14` | `2027-12-12` | `projected` | `false` |
| `729f178e-92c8-4fea-a069-4223df8f677e` (McMorrin) | `Council Member` | `Vice Mayor` | `2026-12-14` | `2027-12-12` | `projected` | `false` |

`government_id` = `1c63e980-8558-40e4-ba2e-a68e8a30ed6c`. `politician_id` = `6ed5080f-e7cf-493b-9424-80dcbc8d54d0` (Fish), `1408cd55-dccb-40fa-9296-049af125ec6f` (McMorrin).

`source`: the city's release of 2026-12-15 (`culvercity.gov/News/City-Council-Transition-2026`), **plus** the basis for the date — the City Clerk's *Notice of City Council Reorganization* stating regular meetings are the second and fourth Monday, and reorganization falling on the second Monday of December in 2022, 2023, 2024 and 2026. `notes`: the charter was unreachable (403 from both code libraries), which is why the basis is `projected`.

- [ ] **Step 1: Guard against the wrong attachment — Review Focus #5**

```sql
SELECT count(*) FROM essentials.offices o
  JOIN essentials.chambers c ON c.id = o.chamber_id
 WHERE c.government_id = '1c63e980-8558-40e4-ba2e-a68e8a30ed6c'
   AND regexp_replace(o.title, '\([^)]*\)', ' ', 'g') ~* '\mmayor\M';
```
Expected: **0**. A non-zero result means this government has a standalone Mayor office and a designation row would be migration 1863's South Tucson trap. Put this guard in the migration as a `RAISE EXCEPTION`, not just in the plan.

- [ ] **Step 2: Claim slot `<SLOT_D>`, write the migration, apply as `postgres`**

- [ ] **Step 3: Prove the day-one no-op — the strongest evidence in this plan**

```sql
SELECT * FROM essentials.sweep_office_designations();
```
Expected: `applied=0, expired=0, unchanged=2, conflicts=0, ok=true`.

Any non-zero `applied` means the composition disagrees with what migration 1962 wrote and **the design is wrong** — stop and report rather than adjusting the data to fit.

- [ ] **Step 4: Prove the titles and the seat count are unmoved**

```sql
SELECT o.title, count(*) FROM essentials.current_office_holders coh
  JOIN essentials.offices o ON o.id = coh.office_id
  JOIN essentials.chambers c ON c.id = o.chamber_id
 WHERE c.government_id = '1c63e980-8558-40e4-ba2e-a68e8a30ed6c' GROUP BY 1 ORDER BY 1;
```
Expected exactly: `Council Member` ×3, `Council Member (Mayor)` ×1, `Council Member (Vice Mayor)` ×1 — **5 total**.

- [ ] **Step 5: Pin the UTC boundary — Review Focus #4**

In a transaction: set both rows' `expires_after` to `CURRENT_DATE - 1`, run the sweep, assert both titles read `Council Member` and the browse count is still 5; `ROLLBACK`. Add a comment in the migration recording that the lapse lands ~4–5pm Pacific the day before the nominal date, and that this is intended.

- [ ] **Step 6: Verify the served payload is unchanged**

```bash
curl -s -X POST https://accounts-api.empowered.vote/api/essentials/browse/by-government-list \
  -H 'Content-Type: application/json' -d '{"government_geo_ids":["0617568"]}'
```
Expected: still 5 Culver City members, titles identical to before this task.

- [ ] **Step 7: Commit and open the PR**

---

### Task 5: Register the assert with job health

**Files:**
- Modify: `backend/src/lib/jobHealth.ts:257-263`
- Test: `backend/src/lib/jobHealth.test.ts`

**Interfaces:**
- Consumes: Task 1's `essentials.office_designation_sweeps`.
- Produces: `export const ASSERT_RESULT_TABLES` (currently a private `const` — export it so it can be tested).

Without this entry, a conflict fixed by hand keeps alarming until `cron.job_run_details` ages out (up to 35 days), and `MISSED_RUN_SLACK_MINUTES` is not applied. The assert pair is the entire safety argument for this approach.

- [ ] **Step 1: Write the failing test**

```typescript
import { ASSERT_RESULT_TABLES } from './jobHealth.js';

it('maps the designation sweep assert to its results table', () => {
  expect(ASSERT_RESULT_TABLES['ev-designation-sweep-assert'])
    .toBe('essentials.office_designation_sweeps');
});

it('names a results table that exposes id, ran_at and ok for every assert job', () => {
  // every value is schema-qualified; readPgCron selects ran_at and ok from it
  for (const table of Object.values(ASSERT_RESULT_TABLES)) {
    expect(table).toMatch(/^[a-z_]+\.[a-z_]+$/);
  }
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `cd backend && npx vitest run src/lib/jobHealth.test.ts -t 'designation sweep assert'`
Expected: FAIL — `ASSERT_RESULT_TABLES is not exported`.

- [ ] **Step 3: Export the map and add the entry**

Add `'ev-designation-sweep-assert': 'essentials.office_designation_sweeps',` keeping the existing alphabetical order.

- [ ] **Step 4: Run the test and the static guards**

Run: `cd backend && npx vitest run src/lib/jobHealth.test.ts` then `npm run test:static-guards`
Expected: PASS.

- [ ] **Step 5: Commit and open the PR**

⚠ This is a `backend/src/**` change, so unlike the migrations it **will fire a Render deploy**. Confirm `deploy_ended` before Task 6.

---

### Task 6: Schedule — the only task that makes anything live

**Files:**
- Create: `backend/migrations/<SLOT_E>_office_designation_cron.sql`

**Interfaces:**
- Consumes: Tasks 2, 3 and 5.
- Produces: three `pg_cron` jobs.

| jobname | schedule (UTC) | command |
|---|---|---|
| `ev-designation-sweep` | `25 1 * * *` | `SELECT essentials.sweep_office_designations()` |
| `ev-designation-sweep-assert` | `35 1 * * *` | `SELECT essentials.assert_last_office_designation_sweep_ok()` |
| `ev-designation-review-weekly` | `45 1 * * 1` | review; raises when items are open — see Step 2 |

Times avoid the existing clusters (02:00, 02:47, 03:07, 03:22, 03:40, 04:13, 05:30, 06:23, 06:33, 08:17) and the hourly `0 * * * *` job. `cron.schedule` is upsert-by-jobname, so re-running is safe.

- [ ] **Step 1: Confirm Task 5 has deployed**

Nothing is scheduled before the alarm can see it.

- [ ] **Step 2: Claim slot `<SLOT_E>` and write the migration**

The weekly review's command raises when `review_office_designations()` returns rows, because a failing `pg_cron` job is already surfaced generically by `readPgCron` with no registration. The message must say plainly that this is **owed work, not a malfunction** — e.g. `REVIEW OWED (not a job failure): N designation(s) lapsed with no successor: ...`.

⚠ Trade-off, recorded deliberately: this uses job failure as a notification channel. It costs no TypeScript and reaches the operator weekly, which is what was asked for. If it proves confusing in practice, the alternative is a `jobHealthRules` entry, which is a larger change.

- [ ] **Step 3: Apply as `postgres` and verify the jobs exist**

```sql
SELECT jobname, schedule, active FROM cron.job
 WHERE jobname LIKE 'ev-designation-%' ORDER BY jobname;
```
Expected: 3 rows, all `active = true`.

- [ ] **Step 4: Run each job's command by hand once**

Expected: the sweep returns `unchanged=2, conflicts=0`; the assert returns void without raising; the review returns zero rows (Culver City's window is open, so nothing is owed).

- [ ] **Step 5: Confirm the next day that the schedule actually fired**

```sql
SELECT j.jobname, d.status, d.start_time, d.return_message
  FROM cron.job_run_details d JOIN cron.job j ON j.jobid = d.jobid
 WHERE j.jobname LIKE 'ev-designation-%' ORDER BY d.start_time DESC LIMIT 10;
```
Expected: `status = 'succeeded'` for the sweep and the assert. **A skipped job is not a passing one** — if there are no rows, the schedule did not fire and the task is not done.

- [ ] **Step 6: Commit and open the PR**

---

## Self-Review

**Spec coverage.** §7.1 → Task 1; §7.2 incl. the two-pass amendment → Task 2; §7.3 → Task 3; §7.4 → Task 6; §7.5 → Task 4; §7.7 → Task 3 and Task 6; §9.2's `jobHealth.ts` call → Task 5. §7.6 and §7.8–§7.10 are phases 2–3 and deliberately out of scope. §8's nine verification items map to Task 1 Step 5, Task 2 Step 4, Task 3 Step 4, and Task 4 Steps 3–6.

**Not covered, and why.** §9's open items — the sweeps-log retention policy and whether `HOLDOVER_GRACE_DAYS` becomes a column — are left as the spec leaves them. The 90-day grace is a literal in Task 2's function; lifting it to a column is a later change that costs nothing to defer.

**Type consistency.** `sweep_office_designations()` returns the log row type in Task 2 and is called that way in Tasks 4 and 6. The log table's `id` / `ran_at` / `ok` names match what `jobHealth.ts:281` selects. `effective_end` is derived identically in Task 2's expire and apply passes.

**Proportion.** Five SQL function bodies are specified by signature, behaviour and test rather than transcribed; the only prose algorithm is the two-pass order and the per-office conflict guard, which the signature genuinely does not determine.
