# Stance skills that run without Chris — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Draft-season writes and approvals run on automatic checks instead of Chris's per-batch yes; everything
that is his arrives on one list; he approves once per season by opening it, and the open button refuses until the
season is ready.

**Architecture:** `standing_yes.py` grows into `auto_yes.py`, one check tool with a check set per kind of draft write;
each write tool accepts its log (`--auto`). A store ruling (`process.draft-writes-free`) is the switch. Items for
Chris live in the rulings store (proposals), `one-person-cases.tsv`, and a new per-topic `waiting.jsonl`; `npm run
waiting` reads them all. `season:ready` builds the approval page and writes a readiness record that the open-season
route checks.

**Tech Stack:** Python 3 stdlib (`backend/scripts/stage5/`, tests in `check_tools.py`), TypeScript with tsx and vitest
(`backend/scripts/`, `backend/src/`), Postgres migrations (`backend/migrations/`), Markdown skill cards.

**Spec:** `docs/superpowers/specs/2026-12-12-stance-skills-running-without-chris-design.md` (read it first; § numbers
below refer to it). Project 1, which this builds on: `docs/superpowers/specs/2026-12-11-stance-skills-precedents-and-learning-design.md`.

## Global Constraints

- Draft season only. Every automatic write asserts the draft season (`assertDraftSeason` in
  `backend/scripts/lib/stage5Write.ts`, and its Python twin in the tool). The open season, migrations and merges keep
  a person's yes.
- Automatic writes never carry yes-words. They record `auto: <check set> <log sha256>` and the service editor id.
- The switch is the store ruling `process.draft-writes-free`; any status but `active` makes every `--auto` refuse.
- Slim sessions never write: `STAGE5_NO_DB_WRITE` and `refuseWriteInSlimSession` stay as they are.
- No unfiltered aggregate in production on the big tables (root CLAUDE.md). `season:ready` filters every read by
  season and topic; EXPLAIN (never ANALYZE) each new query once against production before its first real run.
- Migrations: slot from `npm run steward --prefix backend -- slot CA --purpose "..."` (author Chris Andrews → `CA_`);
  one migration per file; dry run with `backend/scripts/dry-run-migration.mjs`; **apply only on Chris's yes** with
  `apply-migration-file.mjs`. New tables in `inform`, RLS enabled and policies in the same file (on `essentials`/
  `inform`, default privileges grant `anon` SELECT: RLS is the only belt).
- Files that name people stay under `~/Documents/GitHub/.planning/` and are never committed.
- No party names, no partisan colours.
- Each check set has a positive control watched failing first, one tamper per condition, and prints the count it
  examined (`docs/agent-rules/verification.md`).
- Repo rules: work in your own worktree from `origin/master`; commit with an explicit pathspec
  (`git commit -F msg -- <paths>`); one PR per task group marked below; never merge without Chris's yes.
- Report to Chris in plain English, result first (root CLAUDE.md "How to report").
- Bars copied from the spec: bill readers switch on at **≥ 95%** agreement on **≥ 30** bills; season page sample
  **20 seats and 20 summaries per topic**, seeded; early-check bars unchanged (doesn't-fit > 1 in 5, a theme > 1 in 10).

## Review Focus

1. **A stale check log.** A batch file changes after `auto_yes.py` ran (a re-code, a re-run of a recipe step). The
   write must refuse. Pinned in Task 3 (`desk_write_auto_refuses_a_log_whose_files_changed`) and Task 4
   (`verifyAutoLog refuses a changed file`).
2. **The switch off mid-run.** `process.draft-writes-free` set to `replaced` while a desk is running: the next
   `--auto` must refuse, even with a passing log. Pinned in Task 3 and Task 4.
3. **A check that examined nothing.** An empty batch folder or a read-back with zero rows passes vacuously. Each
   check set must exit 2 (no verdict) when the count it examined is 0. Pinned in Task 2
   (`auto_yes_gives_no_verdict_on_an_empty_batch`).
4. **Readiness drift after the report.** A batch is written after `season:ready` and before Chris presses Open. The
   route must refuse, naming the topic whose counts moved. Pinned in Task 10.
5. **A held person slipping into an automatic write.** A person held by a one-person case or a bill split after the
   dry run. The `batch-write` set must fail. Pinned in Task 2 (`auto_yes_batch_write_fails_a_held_person_in_pids`).

---

## File map

| File | Responsibility |
|---|---|
| `.claude/skills/season-topic-prep/rulings/process.draft-writes-free.md` | the switch (Task 1) |
| `backend/scripts/stage5/_switch.py`, `backend/scripts/lib/draftWritesSwitch.ts` | read the switch (Task 1) |
| `backend/scripts/stage5/auto_yes.py` | check sets and check logs (Task 2); `standing_yes.py` becomes an alias |
| `backend/scripts/stage5/waiting.py` | add/close non-ruling list items in `<topic research>/waiting.jsonl` (Task 5) |
| `backend/scripts/stage5/desk.py` | `write --auto` (Task 3) |
| `backend/scripts/lib/autoYes.ts` | verify a check log from TS write tools (Task 4) |
| `backend/scripts/stage5/approve-batch.ts`, `summary-write.ts`, `backend/scripts/verify-stance-research.ts` | accept `--auto` (Task 4) |
| `backend/migrations/CA_XXXX_stance_pipeline_editor.sql` | service editor row (Task 4) |
| `backend/scripts/stage5/bill_table.py`, `bill_readers.py`, `templates/stage5-bill-reader-prompt.md` | readers (Task 6) |
| `backend/scripts/rulings/waiting.ts` | `npm run waiting` (Task 5) |
| `backend/scripts/stage5/next_step.py`, `run_state.py` | blocked topics (Task 7) |
| `backend/scripts/season-ready/*.ts` | `season:ready` (Task 9) |
| `backend/migrations/CA_YYYY_season_readiness.sql`, `backend/src/routes/seasonsAdmin.ts`, `backend/src/lib/seasonReadiness.ts` | the open guard (Task 10) |
| `backend/scripts/stage5/scorecard.py`, `close_state.py` | new columns (Task 11) |
| skill cards and templates | Task 8 |

PR groups: **PR A** Tasks 1–3; **PR B** Task 4; **PR C** Tasks 5 and 7; **PR D** Task 6; **PR E** Task 8;
**PR F** Tasks 9–10; **PR G** Task 11. Task 12 is an operational run with no PR of its own (its results go in PR D's
description and to Chris).

---

### Task 1: The switch ruling and its readers

**Files:**
- Create: `.claude/skills/season-topic-prep/rulings/process.draft-writes-free.md`
- Create: `backend/scripts/stage5/_switch.py`, `backend/scripts/lib/draftWritesSwitch.ts`, `backend/scripts/lib/draftWritesSwitch.test.ts`
- Modify: `.claude/skills/season-topic-prep/RULINGS.md` (regenerated), `backend/scripts/stage5/check_tools.py`

**Interfaces:**
- Produces: Python `_switch.draft_writes_free(repo_root: str | None = None) -> tuple[bool, str]` (ok, why);
  TS `draftWritesFree(repoRoot?: string): { ok: boolean; why: string }`. Both read the ruling file's front matter;
  `ok` only when `status: active`. Env `STAGE5_SWITCH_FILE` overrides the path (tests).

- [ ] **Step 1:** Write the ruling file in the store's format (copy front-matter keys from an existing `process.*`
  file): `id: process.draft-writes-free`, `kind: process`, `scope.topics: all`, `roles: [desk]`,
  `names_instruments: false`, `names_people: false`, `status: active`, ruled 2026-12-11 by `Chris Andrews`, source:
  project 1 spec §1 and the project 2 spec §2, §5.3. Body: spec §5.3's text (draft rows may be written and approved
  without a per-batch yes when the matching check set holds; open season, migrations and merges unchanged; any
  other status turns every automatic write off).
- [ ] **Step 2:** `npm run rulings --prefix backend -- build` then `npm run check:rulings --prefix backend`. Expected:
  exit 0; `RULINGS.md` gains the entry under "Process rulings".
- [ ] **Step 3: Failing tests.** `draftWritesSwitch.test.ts`: active → `{ok:true}`; `status: replaced` → `ok:false`,
  `why` names the status; missing file → `ok:false`, `why` says missing. In `check_tools.py`, `@check
  switch_reads_only_an_active_ruling_as_on` with the same three cases on `_switch.draft_writes_free`.
- [ ] **Step 4:** Run `npx vitest run scripts/lib/draftWritesSwitch.test.ts` and
  `CHECK_TOOLS_ONLY=switch_ python3 -I scripts/stage5/check_tools.py` from `backend/`. Expected: FAIL.
- [ ] **Step 5:** Implement both readers (front matter is the YAML between the first two `---` lines; read `status:`
  with a line match, no YAML dependency in Python).
- [ ] **Step 6:** Run both again. Expected: PASS.
- [ ] **Step 7:** Commit by pathspec.

### Task 2: `auto_yes.py`, the check sets and their controls

**Files:**
- Create: `backend/scripts/stage5/auto_yes.py`
- Modify: `backend/scripts/stage5/standing_yes.py` (becomes a 10-line alias: `write|approve <batch>` → `auto_yes.py
  check batch-write|batch-approve <batch> --no-log`, same exit codes and messages), `check_tools.py`

**Interfaces:**
- Consumes: `_switch.draft_writes_free`; `one_person.py held` output; `standing_yes.write_ok`, `approve_ok` (move
  their bodies into `auto_yes.py`; keep conditions unchanged).
- Produces: CLI `python3 -I scripts/stage5/auto_yes.py check <set> <batch dir> [--stage5 <dir>] [--no-log]` with
  `<set>` ∈ `batch-write`, `batch-approve`, `summary-write`, `source-batch`. Exit 0 all held; 1 some failed (each
  printed); 2 no verdict. Writes `<batch>/auto-yes-<set>.json` unless `--no-log`:
  `{"set": str, "version": 1, "ruling": "process.draft-writes-free", "at": iso, "conditions": [{"name": str,
  "held": bool, "examined": int, "detail": str}], "files": {"<relpath>": "<sha256>"}, "ok": bool}`.
  Python function `verify_log(path: str, want_set: str) -> list[str]` (problems; empty = usable) used by Task 3.

Conditions per set (spec §5.1): `batch-write` = today's `write_ok` + `draft-season` (the batch's `season.json` says
draft) + `early-check-passed` (`<stage5>/early-check*.md` for the unit's topic reports pass, or the profile's
`early_check_passed`) + `no-held-person` (no id in `pids-write.txt` is in `one_person.py held` or in a `bill-split`
item, Task 5 format) + `desk-check` (today's `desk-check.json` rule). `batch-approve` = today's `approve_ok` +
`own-words-skipped-unless-blind-check-passed`. `summary-write` = `--check-db` output newer than the newest
`summaries.jsonl`, its counts equal `PREVIEW.md`'s, both Claude checks present for every summary to write, no
"code changed since check" line. `source-batch` = the batch's verifier dry run, `stance-gate` and
`audit-chair-evidence --check` outputs are present and report 0 failures, and `season.json` says draft. Every set
also checks the switch; switch off → exit 1 with `switch` condition false.

- [ ] **Step 1: Failing tests** in `check_tools.py`, each on a copy of the existing standing-yes fixture batch:
  - `auto_yes_batch_write_holds_on_a_clean_batch_and_logs_hashes`: exit 0, log `ok: true`, every condition
    `examined > 0`, `files` holds `PREVIEW.md`.
  - one tamper check per condition, named `auto_yes_batch_write_fails_<condition>` (e.g. `_a_held_person_in_pids`,
    `_an_open_season`, `_no_early_check`, `_a_desk_check_with_odd_lines`, `_switch_off`): assert the tamper is in
    the file first, then exit 1 and **only that condition** false.
  - same pattern for `batch-approve` (`_an_own_words_seat_before_blind_check`), `summary-write`
    (`_check_db_older_than_assemble`, `_a_missing_second_check`), `source-batch` (`_a_gate_failure`).
  - `auto_yes_gives_no_verdict_on_an_empty_batch`: empty folder → exit 2.
  - `standing_yes_alias_keeps_its_exit_codes`: the old CLI on the clean and on one failing fixture → 0 and 1.
  - `verify_log_refuses_a_changed_file_another_set_and_a_failed_condition`.
- [ ] **Step 2:** `CHECK_TOOLS_ONLY=auto_yes python3 -I scripts/stage5/check_tools.py`. Expected: FAIL (no tool).
- [ ] **Step 3:** Implement `auto_yes.py`; then the alias.
- [ ] **Step 4:** Run the filtered checks, then the whole file (`python3 -I scripts/stage5/check_tools.py`).
  Expected: all pass; the existing `desk_write_*` checks still pass.
- [ ] **Step 5:** Watch the controls fail on a tampered tool copy: `python3 -I scripts/stage5/check_tools.py --tools
  <copy with one condition's check commented out>` → that condition's tamper check fails. Note the result in the
  PR description.
- [ ] **Step 6:** Commit.

### Task 3: `desk.py write --auto`

**Files:**
- Modify: `backend/scripts/stage5/desk.py` (`write`), `check_tools.py`

**Interfaces:**
- Consumes: `auto_yes.py check`, `auto_yes.verify_log`, `waiting.py add` (Task 5; until Task 5 lands, call it only
  if the file exists — Task 5 removes that guard).
- Produces: `desk.py write --profile P --state xx [--batch xx-01] --auto [--editor-id <uuid>]`. `--auto` replaces
  `--standing` (remove `--standing` and its messages). Order: `auto_yes.py check batch-write` → write steps →
  `auto_yes.py check batch-approve` → approve steps → read-back. The editor id under `--auto` is the profile's
  `auto_editor_id` (Task 4's service row), never `editor_id`. PREVIEW.md lines read
  `- WRITTEN (auto: batch-write <sha256 of the log>)` and `- APPROVED (auto: batch-approve <sha256>)`.
  On a check exit 1 or 2 it writes nothing further, adds a `batch-held` item (Task 5) with the failed conditions,
  and exits 4.

- [ ] **Step 1: Failing tests** (extend `desk_write_runs_the_write_stop_as_one_command_and_only_on_a_yes`'s fixture):
  `desk_write_auto_runs_checks_write_approve_in_order` (order list as today's standing test with `auto_yes.py check
  batch-write` / `batch-approve`); `desk_write_auto_writes_nothing_when_the_check_fails` (exit 4, no write-batch.sh
  call, a `batch-held` line); `desk_write_auto_refuses_a_log_whose_files_changed` (touch `PREVIEW.md` between check
  and write via the stub → exit 4); `desk_write_auto_refuses_when_the_switch_is_off`;
  `desk_write_has_no_standing_flag` (`--standing` → exit 2); `desk_write_auto_uses_the_auto_editor_id`.
- [ ] **Step 2:** Run `CHECK_TOOLS_ONLY=desk_write python3 -I scripts/stage5/check_tools.py`. Expected: new ones FAIL.
- [ ] **Step 3:** Implement; update the header docstring.
- [ ] **Step 4:** Run the whole `check_tools.py`. Expected: all pass.
- [ ] **Step 5:** Commit. Open **PR A** (Tasks 1–3).

### Task 4: `--auto` in the TypeScript write tools, and the service editor

**Files:**
- Create: `backend/scripts/lib/autoYes.ts`, `backend/scripts/lib/autoYes.test.ts`,
  `backend/migrations/CA_XXXX_stance_pipeline_editor.sql` (slot from the allocator)
- Modify: `backend/scripts/stage5/approve-batch.ts`, `backend/scripts/stage5/summary-write.ts`,
  `backend/scripts/verify-stance-research.ts`, their tests (`summaryWrite.test.ts`; add tests where none exist)

**Interfaces:**
- Consumes: `draftWritesFree()` (Task 1); the log format (Task 2).
- Produces: `verifyAutoLog(logPath: string, wantSet: 'batch-approve' | 'summary-write' | 'source-batch', baseDir:
  string): { ok: true; sha256: string } | { ok: false; problems: string[] }`. Each tool takes `--auto <log path>` as
  an alternative to `--yes "<words>"` (summary-write), to the runner's "approve" (approve-batch), and, for
  `verify-stance-research.ts --apply`, as required when the target season is draft and no `--yes` is given. With
  `--auto`: refuse unless `verifyAutoLog` is ok **and** the season is draft (`assertDraftSeason`) **and** the
  `--editor-id` equals env `EV_AUTO_EDITOR_ID`. Recorded text: `auto: <set> <sha256>`.
- Service editor: a `public.users` row for "stance-pipeline (automatic)". Read how `verify-stance-research.ts:327`
  and `resolveResearchReview` check an editor, and what `public.users` requires (columns, not-nulls, any WorkOS
  link), before writing the migration. The migration inserts the row idempotently, records nothing it overwrites
  (it overwrites nothing), and its post-verify gate asserts exactly one such row. Its id goes in each topic profile
  as `auto_editor_id` and in `backend/.env` as `EV_AUTO_EDITOR_ID` (name added to ev-infra with `sync: false` only if
  a Render service ever needs it — it does not today).

- [ ] **Step 1: Failing tests** in `autoYes.test.ts`: passes a good log; refuses another set; refuses a changed file
  (`verifyAutoLog refuses a changed file`); refuses a log with a failed condition; refuses when the switch is off.
  In `summaryWrite.test.ts`: `--apply --auto` with a good log takes the auto path and records `auto: summary-write`;
  with the wrong editor id refuses before any query.
- [ ] **Step 2:** `npx vitest run scripts/lib/autoYes.test.ts scripts/stage5/summaryWrite.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement `autoYes.ts` and wire the three tools (argument parsing before any database connection).
- [ ] **Step 4:** Run the tests and `npm run typecheck --prefix backend`. Expected: PASS.
- [ ] **Step 5:** Reserve the slot, write the migration, dry-run it:
  `node scripts/dry-run-migration.mjs migrations/CA_XXXX_stance_pipeline_editor.sql`. Expected: gate passes,
  rollback. **Stop and ask Chris for the apply yes**; apply with `apply-migration-file.mjs`; put the id in the
  profiles' `auto_editor_id` (research folder, not committed) and `.env`.
- [ ] **Step 6:** Commit. Open **PR B**.

### Task 5: The list — `waiting.py` and `npm run waiting`

**Files:**
- Create: `backend/scripts/stage5/waiting.py`, `backend/scripts/rulings/waiting.ts`, `backend/scripts/rulings/waiting.test.ts`
- Modify: `backend/package.json` (`"waiting": "tsx scripts/rulings/waiting.ts"`), `check_tools.py`, `desk.py`
  (drop Task 3's existence guard), `templates/stage5-card-desk.md` is Task 8's

**Interfaces:**
- Produces: `<topic research folder>/waiting.jsonl`, one JSON object per line:
  `{"id": "<kind>.<topic>.<unit|all>.<short>", "kind": "batch-held"|"row-held"|"bill-split"|"fault"|"question"|"decision",
  "topic": str, "unit": str|null, "blocks": "topic"|"batch"|"leg"|"step"|"none", "what": str, "answer_with": str,
  "people": [politician_id], "bills": [bill_id], "at": iso, "closed": null | {"at": iso, "by": str, "how": str}}`.
  Closing appends a new line with the same id and `closed` set (append-only; the last line per id wins).
- `python3 -I scripts/stage5/waiting.py add --research <dir> --kind K --topic T [--unit xx] --blocks B --what "…"
  --answer-with "…" [--people id,…] [--bills id,…]` (prints the id; same open id twice → no new line) and
  `close --research <dir> --id ID --by "<who>" --how "…"`. Python helper `open_items(research) -> list[dict]`.
- `npm run waiting --prefix backend -- [--topic k] [--research-root <dir>]` (default root
  `~/Documents/GitHub/.planning/research`): reads every `s3-prep-*/waiting.jsonl`, open rulings proposals
  (reuse `proposals.ts`'s open listing), and `one_person.py`'s groups (`stage5/one-person-cases.md` group lines).
  Prints grouped by topic, blocking items first, each line: id, age in days, what it blocks, answer command. Exit 0.
  `--json` prints the same as JSON for the tracker.
- `kind: decision` is the season review decision of spec §9.0 (Task 8 writes it; the grouped keep item uses
  `topic: "all"`).

- [ ] **Step 1: Failing tests**: `waiting_add_is_idempotent_and_close_appends` (check_tools);
  `waiting.test.ts`: lists blocking first; hides closed; merges proposals and one-person groups; `--json` shape.
- [ ] **Step 2:** Run both. Expected: FAIL.
- [ ] **Step 3:** Implement. In `desk.py`, `batch-held` items use `blocks: "batch"`; in `auto_yes.py batch-approve`,
  after a successful approval run, each pending row it leaves (own-words before blind check, re-research, refused,
  hand-check needed) becomes a `row-held` item with `blocks: "none"`, `people: [id]` and the reason (spec §5.2).
- [ ] **Step 4:** Run tests and the whole `check_tools.py`. Expected: PASS.
- [ ] **Step 5:** Commit.

### Task 6: The two bill readers

**Files:**
- Create: `.claude/skills/season-topic-prep/templates/stage5-bill-reader-prompt.md`,
  `backend/scripts/stage5/bill_readers.py`
- Modify: `backend/scripts/stage5/bill_table.py` (`settle`), `check_tools.py`

**Interfaces:**
- Produces: `bill_table.py settle <table> <ids…> --answer "…" [--by readers|"Chris Andrews"|"Chris Cantrell"]
  [--quotes <file>] [--rung <n|none> --deciding-words "…"]`. Records `settled_by` (default `runner` for back
  compatibility), `quotes` path; with `--rung`, moves the old `rung`, `deciding_words`, `why` into
  `row["history"]` (list, appended) and sets the new ones, then runs `check` on that row (words must be in the
  operative text; exit 2 and no write if not). `--by readers` requires `--quotes`.
- `bill_readers.py prompts --profile P --table <bill-table-xx.json> --out <dir>`: for each flagged bill the rulings
  sheet does not settle, writes `<dir>/<bill>/reader-1.md` and `reader-2.md` from the template (ladder from
  `coder-config.json`, the coder sheet, the row with its flag, operative text or saved summary; never people, never
  the other reader, never the table author's guess). Prints a `jobs.tsv` for `wave.py`.
- Reader answer file `<dir>/<bill>/reader-N.json`: `{"bill": str, "answer": "rung 1".."rung 5"|"no-rung"|"cannot-read",
  "quote": str, "rulings": [id]}`.
- `bill_readers.py settle --profile P --table … --dir <dir> --research <dir>`: agree → calls `settle --by readers
  --quotes <dir>/<bill>` (with `--rung` when the agreed rung differs); both `cannot-read` → settle as today's
  no-text hold; disagree → `waiting.py add --kind bill-split --blocks none --bills <bill>` and leaves the flag.
- `bill_readers.py calibrate --truth <tsv: bill, chris_answer_value, chris_words> --dir <dir>`: prints examined
  count, reader–reader agreement, reader–Chris agreement on bills the readers settled, and every miss; exit 0 only
  when examined ≥ 30 and both agreements ≥ 95%.
- The template's model line: Opus; the card runs the two readers through `wave.py` as two separate agents.

- [ ] **Step 1: Failing tests**: `bill_table_settle_by_readers_records_quotes_and_history`;
  `bill_table_settle_rung_refuses_words_not_in_the_text`; `bill_readers_prompts_hold_no_people_and_no_guess` (grep
  the written prompt for the fixture's person ids and the `why` text: absent);
  `bill_readers_settle_agree_split_and_cannot_read`; `bill_readers_calibrate_needs_30_and_95`.
- [ ] **Step 2:** `CHECK_TOOLS_ONLY=bill_ python3 -I scripts/stage5/check_tools.py`. Expected: new ones FAIL; the
  existing `bill_table_settle_closes_a_flag…` still passes.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the whole file. Expected: PASS.
- [ ] **Step 5:** Commit. Open **PR D** (results of Task 12's calibration go in its description before it is marked
  ready).

### Task 7: Blocked topics in the queue and in session B

**Files:**
- Modify: `backend/scripts/stage5/next_step.py`, `backend/scripts/stage5/run_state.py`, `check_tools.py`

**Interfaces:**
- Consumes: `waiting.open_items`, open ladder proposals for the topic (`npm run rulings -- open` output, or read the
  store files with `status: proposed` and `kind: ladder` whose scope names the topic).
- Produces: `next_step.py` skips a topic with an open item whose `blocks` is `topic` (or an open ladder proposal) and
  prints `skip <topic>: waits on <id>`. `run_state.py` with such an item runs only `record`, `plan` and `search`; at
  `recode`, `code`, `adopt` or `check` it exits 4 printing `topic waits on <id>: searching only` (spec §8).

- [ ] **Step 1: Failing tests**: `next_step_skips_a_topic_with_a_blocking_item`;
  `run_state_searches_but_does_not_code_while_a_ladder_question_waits`.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the whole file. Expected: PASS.
- [ ] **Step 5:** Commit. Open **PR C** (Tasks 5 and 7).

### Task 8: The skill text

**Files (modify):** `.claude/skills/season-topic-prep/SKILL.md`, `STAGE5.md`, `STAGE5-RUN-CARD.md`,
`STAGE5-NEW-TOPIC.md`, `STAGE4-RECIPE.md`, `reference/stage0a-audit.md`, `reference/source-path.md`,
`reference/settings-and-commands.md`, `reference/lessons-and-scorecard.md`, `templates/stage5-card-A.md`,
`templates/stage5-card-B.md`, `templates/stage5-card-desk.md`, `templates/stage5-slim-rules.md`,
`templates/stage5-job-*.md`, `.claude/skills/research-stances/SKILL.md` (draft hand-off only),
`backend/scripts/stage5/stage5_init.py` (`lint`), `check_tools.py`

Apply spec §4's table row by row. Each row's new text is short; cards must end shorter or the same size (measure
`wc -w` before and after per file; record both in the PR). Specifically:

- [ ] **Step 1:** SKILL.md: rewrite the hard rule to spec §5.3's wording citing `process.draft-writes-free`; the
  stages table's "Stops" column lists only Chris's stops; add a "The list" paragraph (`npm run waiting`, how each
  kind is answered); "How to ask for a ruling" ends with "then add it to the list and carry on with work that does
  not depend on it", replacing "Ask, then wait".
- [ ] **Step 2:** `reference/stage0a-audit.md`: every topic is audited at the start of each season; the audit ends in
  a keep/change/retire recommendation; keep recommendations are gathered into one `decision` item with `topic:
  "all"`; change and retire are one `decision` item each; the answer is written to
  `<research>/s3-prep-<key>/season-<n>-decision.json` (`{"decision", "by", "at", "words", "audit"}`). A kept topic's
  Stage 5 roster is new people only (the federal set-up's rule: minus everyone with an outcome on this topic in an
  earlier season), with no early check; a doesn't-fit share over the bar adds a `decision` item that reopens it.
- [ ] **Step 3:** STAGE4-RECIPE yes #1 also carries the Stage 5 triage sentences (`rung_acts`, `no_rung_kinds`).
  STAGE5-NEW-TOPIC step 3 becomes `stage5_init.py lint --profile P` (every rung number appears in `rung_acts`;
  `search.words` has 4–8 entries; `federal` first in the state order; summaries on) which writes `set_up_ok:
  "auto: lint, triage approved with Stage 4 yes #1 <date>"`. Add `@check stage5_init_lint_writes_set_up_ok_only_when_clean`.
- [ ] **Step 4:** Card A A5–A6: flags the rulings settle → `settle` as today; the rest → `bill_readers.py prompts`,
  two readers through `wave.py`, `bill_readers.py settle`; stop 1 is gone (stub list and roll-call host from the
  legislature profile; an unreadable host → `fault` item). Until a topic's calibration passed (Task 12), card A
  keeps today's stop 1 for that topic: the card reads `bill_readers_calibrated: true` in the profile.
- [ ] **Step 5:** Card B, desk card, slim rules, job cards: stop 3/4 → `desk.py write --auto`; on exit 4 the desk
  moves to the next state. Remove "A standing yes" section. `STOP question` → desk adds a `question` item and
  resumes the leg with "listed: <id>". Standing-check failure → Opus codes every script person and a `fault` item
  with both codes; control-person change → report line only; stop 2 → a ladder proposal (`blocks: topic`).
  LegiScan live → allowed within the CA_0459 gate; refusal → `fault` item.
- [ ] **Step 6:** STAGE5.md §4b, §5, §7 (steps 13–15), §7b (step 7 → `--auto`; the first-run 20-summary stop moves
  to the season page), §8 (below 95% → `row-held` stays and a `fault` item for the prompt fix). Source path:
  coding batches with `--season draft` use `verify-stance-research.ts --apply --auto` after `auto_yes.py check
  source-batch`. research-stances: one paragraph saying the open season keeps its approval; draft hand-offs use
  the Source path's command.
- [ ] **Step 7:** settings-and-commands: one matching trail → continue it; several → a `fault` item blocking the
  topic. lessons-and-scorecard: the new scorecard flags (Task 11) and the route "a check that should have caught
  it earlier is a step lesson for that check set".
- [ ] **Step 8:** Run `python3 -I scripts/stage5/check_tools.py`, `npm run check:rulings --prefix backend`, and
  `grep -rn "standing yes\|--standing" .claude/skills/ backend/scripts/stage5/*.py` (expected: none outside
  `standing_yes.py`'s alias docstring). Commit. Open **PR E**.

### Task 9: `season:ready`, the approval page

**Files:**
- Create: `backend/scripts/season-ready/cli.ts`, `topics.ts` (per-topic readiness from files), `db.ts` (filtered
  reads), `page.ts` (Markdown), `sample.ts` (seeded draw), and `*.test.ts` beside each
- Modify: `backend/package.json` (`"season:ready": "tsx scripts/season-ready/cli.ts"`)

**Interfaces:**
- Consumes: `waiting.ts`'s reader (export `readWaiting(root): Item[]` from Task 5), `season-<n>-decision.json`,
  Stage 5 queue files and early-check reports, `stage5/blind-check/result.md`, bill tables (`settled_by`),
  `scorecard.tsv`.
- Produces: `npm run season:ready --prefix backend -- --season draft [--research-root <dir>] [--out <dir>]
  [--write-record]`. Writes `<out>/SEASON.md` and `<out>/topics/<key>.md` (default out
  `~/Documents/GitHub/.planning/research/season-<n>-ready/`). Exit 0 ready, 1 not ready (each reason printed), 2
  usage. `--write-record` (only when ready) inserts the readiness record (Task 10's table) with the snapshot below.
- `db.ts` exports `readinessSnapshot(client, seasonId): Promise<Snapshot>` where `Snapshot = { season_id: string;
  topics: { topic_id: string; key: string; revision_id: string; outcomes: Record<string, number>; review:
  Record<string, number> }[] }` — the pin per topic from `inform.season_questions`, outcome counts from
  `inform.topic_research_outcomes`, and review-row counts by status from `inform.stance_research_review`, each
  `WHERE season_id = $1` (and topic). The same function is used by Task 10's route. EXPLAIN each query in a test
  against the local database if available; record the production EXPLAIN in the PR.
- Readiness per topic exactly as spec §9.2 items 0–5 (with keep/change/add branches); season ready when every topic
  is ready. Sample: seed written to `<out>/topics/<key>.sample-seed.txt` before drawing; 20 seats and 20 checked
  summaries; draw = order ids by sha256 of `seed + id` and take the first 20 (repeatable from the seed alone; the page states
  the method).

- [ ] **Step 1: Failing tests:** `topics.test.ts` — a kept topic with a new-people run and no early check is ready;
  a changed topic without an early check is not; an open `blocks: topic` item makes it not ready; a retired topic
  is ignored. `sample.test.ts` — same seed, same 20; different seed, different set; fewer than 20 → all.
  `page.test.ts` — the page lists reader-settled bills and copied/kept topics apart; names come only from files
  under the research root. `db.test.ts` — the snapshot's SQL text filters on `season_id` in every query.
- [ ] **Step 2:** `npx vitest run scripts/season-ready`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Commit.

### Task 10: The readiness record and the open-season guard

**Files:**
- Create: `backend/migrations/CA_YYYY_season_readiness.sql`, `backend/src/lib/seasonReadiness.ts`,
  `backend/src/lib/seasonReadiness.test.ts`
- Modify: `backend/src/routes/seasonsAdmin.ts` (`POST /draft/:id/open`), `backend/src/routes/seasonsAdmin.test.ts`

**Interfaces:**
- Table `inform.season_readiness(id uuid pk default gen_random_uuid(), season_id uuid not null references
  inform.seasons(id), created_at timestamptz not null default now(), created_by text not null, season_md_sha256 text
  not null, snapshot jsonb not null, checks jsonb not null)`. RLS enabled; no policy for `anon` or `authenticated`;
  `REVOKE ALL … FROM anon, authenticated`; `ev_api` gets SELECT, INSERT only (revoke UPDATE, DELETE, and say why in
  a comment). Post-verify gate asserts RLS on and the grants.
- `seasonReadiness.ts`: `checkReadiness(client, seasonId): Promise<{ ok: true } | { ok: false; reasons: string[] }>`
  — newest record for the season; none → reason "no readiness record: run season:ready"; else compare
  `readinessSnapshot(client, seasonId)` (moved from Task 9's `db.ts` into `backend/src/lib/` so the route can
  import it; `db.ts` re-exports it) with the record's snapshot, topic by topic, naming each topic and field that
  differs.
- Route: before `openSeason`, `checkReadiness`; on failure respond 409 `{ error: "SEASON_NOT_READY", reasons }`
  and audit `compass:season:open-refused`.

- [ ] **Step 1: Failing tests:** `seasonReadiness.test.ts` — no record → not ok; equal snapshot → ok; one topic's
  review counts changed → not ok and the reason names that topic (Review Focus 4); a pin changed → not ok.
  `seasonsAdmin.test.ts` — open refused with 409 and no `admin_open_season` call when not ready; opens as today when
  ready.
- [ ] **Step 2:** `npx vitest run src/lib/seasonReadiness.test.ts src/routes/seasonsAdmin.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement the lib and route; reserve the slot and write the migration.
- [ ] **Step 4:** Run the tests. Expected: PASS. Dry-run the migration. Expected: gate passes, rollback.
- [ ] **Step 5:** Commit. Open **PR F** (Tasks 9–10). **The apply waits for Chris's yes**, and must land in the same
  release as the route change: the route refuses every open until the table exists, so apply before deploying the
  route (no season open is planned before then; say so in the PR).

### Task 11: Scorecard columns

**Files:**
- Modify: `backend/scripts/stage5/scorecard.py`, `backend/scripts/stage5/close_state.py`, `check_tools.py`
- Local only (not committed): `~/Documents/GitHub/.planning/s3-tracker/build-data.mjs` reads `npm run waiting --
  --json` for "What waits on me?".

**Interfaces:**
- `COLS` gains, in this order after `lessons`: `auto_writes checks_held checks_failed list_items blocking_items
  reader_settled bill_splits`. New flags `--auto-writes N --checks-held N --checks-failed N --list-items N
  --blocking-items N --reader-settled N --bill-splits N`; empty cell when not given. `close_state.py` fills them
  from the batch's `auto-yes-*.json` files, `waiting.jsonl` lines added in the run window, and the bill table's
  `settled_by: readers` rows. `questions` now also counts `question` and `bill-split` items added in the window.
  An existing scorecard file with the old header: write the new header once, migrating old rows with empty cells
  (`scorecard.py migrate --out <tsv>`), never refuse silently.

- [ ] **Step 1: Failing tests:** `scorecard_writes_the_new_columns_and_empty_cells`;
  `scorecard_migrate_pads_old_rows`; `close_state_counts_auto_writes_and_list_items`.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the whole file. Expected: PASS (and `check_run_left_the_default_scorecard_alone` still passes).
- [ ] **Step 5:** Commit. Open **PR G**. Update the local tracker and rebuild it.

### Task 12: Calibrate the readers and run the controls on real past batches (operational)

No new code. Results go to Chris and into PR D's description.

- [ ] **Step 1:** Build the truth file: from gun-policy's and voting-rights' Stage 5 hand-overs (`HANDOVER-A.md`
  part 6, "the runner's answers word for word") and `STOP1-QUESTIONS.md` files, list every flag whose answer was a
  reading of one whole bill. A session that does not run the readers maps each to `rung n` / `no-rung` /
  `cannot-read`, keeping his words beside it (`.planning/research/bill-reader-calibration/truth.tsv`). Count them.
- [ ] **Step 2:** Run the readers on those bills (`bill_readers.py prompts`, `wave.py`), then
  `bill_readers.py calibrate`. Record examined, both agreement rates, every miss.
- [ ] **Step 3:** If examined ≥ 30 and both ≥ 95%: set `bill_readers_calibrated: true` in those topics' profiles and
  tell Chris, listing each miss. Otherwise file a step lesson on the reader prompt and tell Chris that stop 1 stays
  for now.
- [ ] **Step 4:** Run `auto_yes.py check batch-write` and `batch-approve` (`--no-log`) on three past written and
  approved batches (one gun-policy state, one voting-rights state, federal). Expected: both hold on each. Then on a
  copy of one, apply each Task 2 tamper by hand and watch it fail on that condition. Report the counts examined.

---

## Self-review notes

- Spec coverage: §4 rows → Task 8 (text) plus Tasks 2–7 (tools); §5 → Tasks 1–4; §6 → Task 5; §7 → Tasks 6, 12;
  §8 → Task 7; §9.0 → Task 8 step 2 and Task 9; §9.1–9.3 → Tasks 9–10; §10 → Task 11; §5.4 controls → Tasks 2, 12.
- Chris's yes is needed for: the two migration applies (Tasks 4 and 10) and every PR merge. Nothing else.
