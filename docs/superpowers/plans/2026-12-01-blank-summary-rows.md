# Blank-summary rows Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let `summary-write.ts` give a checked position summary a home when the person was coded `doesnt-fit` but has
no `politician_context` row in the draft season, by creating that person's blank answer (`value = 0`) and context row
in the same transaction.

**Architecture:** `applyWrite` keeps its UPDATE path for people who already have a context row. For a passed summary
with no row, it checks four facts inside the transaction (the summary is a `doesnt-fit` summary, Stage 5 recorded a
`doesnt-fit` outcome for this person in this season, the person has no answer for this topic in any season, and the
season pins exactly one revision of the topic), then INSERTs the `value = 0` answer and the context row carrying the
summary and its `summary_sha256`. A new `--check-db` dry run runs the same transaction and rolls it back, so the runner
sees what would be created before saying yes.

**Tech Stack:** TypeScript (tsx), node-postgres, vitest.

**Spec:** `docs/superpowers/specs/2026-11-22-position-summaries-and-local-officials-design.md` §7 "Storage and
display". That section says Stage 5 "already writes" every `doesnt-fit` person a `value = 0` answer and a context row.
Measured on 2026-12-01 it does not: in Season 3 gun-policy, 72 of 828 `doesnt-fit` people have those rows (each made
when a review row for a person with an older answer was approved); 756 have neither, and none of the 756 has an
answer or context row for gun-policy in any other season. The runner ruled on 2026-12-01 that the summary write
creates the missing rows ("Yes, plan that fix"). Task 2 amends §7 to match.

## Global Constraints

- Draft season only: `assertDraftSeason` and the `FOR SHARE` status re-check inside the transaction stay as they are.
- Nothing is written without `--apply --yes "<the runner's words>"`; one transaction per run; any error rolls back all of it.
- A seated person with no context row is still refused. Only a `doesnt-fit` summary may create rows. A summary never creates a seat.
- The created answer is `value = 0`, `write_in_text = NULL` (CHECK `politician_answers_blank_has_no_write_in`).
- `topic_revision_id` is the season's pin from `inform.season_questions (season_id, topic_id)`; both tables carry a FK to that pin.
- `editor_id` comes from a new `--editor-id <uuid>` flag: the same editor uuid `approve-batch.ts` uses (the 72 existing blank rows carry `854fbc06-40fc-458d-b523-20ef8e5ad1b2`). Creating rows without it is refused per person; updates still run.
- A person with an answer for this topic in any season is refused with a reason that names the review queue: that path (verify → approve) owns them, and a new Season 3 `0` would hide an older seat when the season opens.
- Every created pair is recorded in `<batch>/created-rows.jsonl` before its INSERT (`saved_at, politician_id, topic_id, season_id, topic_revision_id, created: ["politician_answers","politician_context"]`), the way `old-context.jsonl` records an overwrite. That file is the undo list.
- Root `CLAUDE.md`: a blank is `value = 0`; displays and averages exclude it. This is the shape the 72 rows already have in production, so no read path changes.

## Review Focus

- A `doesnt-fit` summary whose person also has a seated answer in another season: must be refused, not blanked. (Task 1 test "refuses a person with an answer in another season".)
- A summary whose stored code file says `doesnt-fit` but the database outcome says `seated` or `no-stance` (code re-coded, batch not re-written): must be refused. (Task 1 test "refuses when the database outcome is not doesnt-fit".)
- A run where one INSERT hits a primary-key conflict (another session wrote the row between the SELECT and the INSERT): the whole transaction rolls back and nothing is half-written. (Task 1 test "an INSERT error rolls back every write".)
- `--check-db` must write no file (`old-context.jsonl`, `created-rows.jsonl`, `write-log.jsonl`) and end in ROLLBACK. (Task 1 test "check-db ends in ROLLBACK and writes no file".)
- A season with zero or two pins for the topic: refuse the whole run before any write. (Task 1 test "refuses the run when the season pins the topic other than once".)

---

### Task 1: Create blank rows in `applyWrite`, plus `--check-db`

**Files:**
- Modify: `backend/scripts/stage5/summary-write.ts` (`applyWrite`, `run`, `main`, the file header comment)
- Test: `backend/scripts/stage5/summaryWrite.test.ts`

**Interfaces:**
- Produces: `applyWrite(q, o: { rows: Evaluated[]; topicKey: string; seasonId: string; dir: string; editorId?: string; commit?: boolean }): Promise<WriteResult>` where `WriteResult = { written: string[]; created: string[]; refused: { politician_id: string; reason: string }[] }`. `written` is updates only; `created` is people given new rows. `commit` defaults to true; false ends in ROLLBACK and writes no file.
- Produces: `run(o: { …existing; editorId?: string; checkDb?: boolean })`. `--check-db` needs a connection and no `--yes`; it calls `applyWrite` with `commit: false`.
- `summaryLine` / the printed result adds `created N` next to `written N`; `write-log.jsonl` adds `created`.

- [ ] **Step 1: Extend the test fake database.** `fakeDb` gains options `outcomes?: Record<string, string>` (database outcome per person, default none), `answersElsewhere?: string[]`, `pins?: number` (default 1, revision id `'R1'`), `failInsertFor?: string`. It answers `SELECT … FROM inform.topic_research_outcomes`, `SELECT … FROM inform.politician_answers`, `SELECT … FROM inform.season_questions`, and records `INSERT INTO inform.politician_answers` / `INSERT INTO inform.politician_context` (throwing for `failInsertFor`). `setup` gains `outcome?: Record<string, 'seated' | 'doesnt-fit'>` so a row's `code_outcome`, code file and `people.json` say `doesnt-fit` with `value: null`.

- [ ] **Step 2: Write the failing tests** (replace "a person with no context row in the season is refused, not inserted" with the first two):
  - `refuses a seated person with no context row, and inserts nothing` — p2 missing, seated → `refused` = p2, reason `/no context row/`, no INSERT in the log.
  - `creates a blank answer and a context row for a doesnt-fit person with no row` — p2 missing, `outcome: {p2: 'doesnt-fit'}`, `outcomes: {p2: 'doesnt-fit'}`, `editorId: 'E1'` → `created` = `['p2']`, `written` = `['p1','p3']`; the answers INSERT params hold `'p2'`, `'T1'`, `'S3'`, `'R1'`, `'E1'` and value `0`; the context INSERT params hold the text, sources, `shownSha256(text)`, `'R1'`, `'E1'`.
  - `refuses when the database outcome is not doesnt-fit` — as above with `outcomes: {p2: 'seated'}` and again with no outcome row → refused, reason `/outcome/`, no INSERT.
  - `refuses a person with an answer in another season` — `answersElsewhere: ['p2']` → refused, reason `/review queue/`.
  - `refuses creating rows without --editor-id, and still runs the updates` — no `editorId` → p2 refused, reason `/--editor-id/`; `written` = `['p1','p3']`.
  - `records created rows before inserting them` — `created-rows.jsonl` has one line for p2 with `topic_revision_id: 'R1'`, and its write precedes the first INSERT: the fake's `INSERT INTO inform.politician_answers` handler reads `created-rows.jsonl` and records whether p2's line is already there; the test asserts it was.
  - `refuses the run when the season pins the topic other than once` — `pins: 0` and `pins: 2` → `run` rejects with `/pin/`, no UPDATE or INSERT, log ends in ROLLBACK.
  - `an INSERT error rolls back every write` — `failInsertFor: 'p2'` → `run` rejects; last statement is `ROLLBACK`.
  - `check-db ends in ROLLBACK and writes no file` — `checkDb: true` without `yes` → result lists would-be `written` and `created`; last statement `ROLLBACK`; no `old-context.jsonl`, `created-rows.jsonl` or `write-log.jsonl` in the batch folder.

- [ ] **Step 3: Run them and watch them fail.** Run: `npx vitest run scripts/stage5/summaryWrite.test.ts` from `backend/`. Expected: the new tests FAIL (no `created`, no INSERT path, no `checkDb`); the old ones pass.

- [ ] **Step 4: Implement.** In `applyWrite`, after the topic lookup, read the pin (`SELECT topic_revision_id::text … FROM inform.season_questions WHERE season_id = $1 AND topic_id = $2`) and throw unless exactly one row. For each passed row with no context row: refuse unless `e.summary.code_outcome === 'doesnt-fit'`; refuse unless `topic_research_outcomes` holds `outcome = 'doesnt-fit'` for (person, topic, season); refuse if any `politician_answers` row exists for (person, topic) in any season; refuse if no `editorId`. Collect survivors; append `created-rows.jsonl` (only when `commit`), then per person INSERT the answer (`value 0`) and the context row (`reasoning, sources, summary_sha256, topic_revision_id, editor_id`), each checked for `rowCount === 1`. Keep `old-context.jsonl` for updates only. With `commit: false`, write no file and end in `ROLLBACK`. In `main`, read `--editor-id` and `--check-db`; `--check-db` opens the pool like `--apply`. Update the header comment: "Update, or for a doesnt-fit person with no row, create the blank answer and context row (ruling 2026-12-01)".

- [ ] **Step 5: Run the tests.** Run: `npx vitest run scripts/stage5/summaryWrite.test.ts`, then `npm test` and `npx tsc --noEmit -p .` from `backend/`. Expected: all pass, no type errors.

- [ ] **Step 6: Positive control.** Temporarily drop the `answersElsewhere` refusal and watch `refuses a person with an answer in another season` fail; restore it and confirm the tamper is gone (`git diff` shows only the intended change).

- [ ] **Step 7: Commit.** `git commit -F <msg> -- backend/scripts/stage5/summary-write.ts backend/scripts/stage5/summaryWrite.test.ts`

### Task 2: Documentation, ruling and PR

**Files:**
- Modify: `docs/superpowers/specs/2026-11-22-position-summaries-and-local-officials-design.md` §7, the `doesnt-fit` bullet
- Modify: `.claude/skills/season-topic-prep/STAGE5.md` §7b (step 8 row of the table, and the dry-run note near "The dry run is the default")
- Modify: `.claude/skills/season-topic-prep/RULINGS.md`, "Position summaries" section (line ~399)

- [ ] **Step 1:** In the spec, replace "Stage 5 already writes them a `value = 0` answer and a `politician_context` row" with the measured fact (72 of 828 on 2026-12-01; the rest have neither) and the ruling: the summary write creates both rows for a `doesnt-fit` person with a recorded outcome and no answer in any season; a person with an older answer goes through the review queue.
- [ ] **Step 2:** In STAGE5.md step 8, add `--check-db` (read-only, ends in ROLLBACK) before `--apply`, and `--editor-id <uuid>` to the apply command; name `created-rows.jsonl` beside `old-context.jsonl`.
- [ ] **Step 3:** Add the ruling (2026-12-01, the runner's words "Yes, plan that fix") to the "Position summaries" rulings.
- [ ] **Step 4:** Commit with an explicit pathspec; push; open a PR to `master` and set it to merge itself.

### Task 3: Write the five round 5 blanks (runner-gated)

Not code. Runs after Task 1's PR merges, from `backend/` with `--env-file=.env` and `ADMIN_INGEST_TOKEN=placeholder`.

- [ ] **Step 1:** `summary-write.ts --profile <stage5>/topic-profile.json --batch sample-04 --check-db --editor-id <uuid>`. Expected: `created 5` (Robinson, Krentz, Stuart, Gillespie, Varner), `written` = the 23 already written (same text, so the update rewrites the same value and appends a second, identical entry to `old-context.jsonl`), Webster refused (seated, no row; he stays out under the federal-01 "moved" ruling).
- [ ] **Step 2:** 🛑 Show the runner the five names and the would-create count. Write nothing until the runner says yes.
- [ ] **Step 3:** On yes, the same command with `--apply --yes "<runner's words>"`. Read back: five `value = 0` answers and five context rows whose `summary_sha256` equals the sha256 of their `reasoning`; `created-rows.jsonl` lists the five.
