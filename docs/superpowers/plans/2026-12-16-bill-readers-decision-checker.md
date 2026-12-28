# Bill readers decision checker — implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A checker that decides each flagged gun-policy bill, tests each decision (readers agree on a re-ordered
re-read, precedent, impact, a third model), applies what passes when Chris's switch is on, holds the rest, reverses
on later conflict, and proves itself by a leave-one-out replay on 281 past answers plus a blind spot-check.

**Architecture:** Python stage5 tools, run as subprocesses like every other stage5 tool. A new `checker.py` drives
four gates; two small modules (`_precedent.py`, `_openrouter.py`) hold G1 and G3; `bill_readers.py`,
`rule_impact.py`, `bill_table.py` and `shadow.py` gain the hooks the gates need. Tests are checks in
`check_tools.py` (no network, no database, no node).

**Tech Stack:** Python 3 stdlib only (`urllib.request` for OpenRouter), `python3 -I`, `check_tools.py`.

**Spec:** `docs/superpowers/specs/2026-12-16-bill-readers-decision-checker-design.md` (read it first; section
numbers below are its).

## Global Constraints

- Never set `bill_readers_calibrated`; `checker.py apply` only reads it.
- Gate order G0 → G1 → G2 → G3; G3 (paid) runs only on bills that passed G0–G2.
- `gated` impact sign is recorded, never holds; every other sign and exit 2 hold.
- Precedent = rows whose `settled_by` is not `readers` or `checker`; a ruling example with no row is no example.
- Third model `google/gemini-4-argon`, fallback `openai/gpt-6.3-astra`, temperature 0, fixed seed, one model per run.
- Replay bar (written to `exam.json` before any model step, never changed): applied precision ≥ 95%, held ≤ 25% of
  examined, ≥ 30 applied; clean stratum printed, verdict only at ≥ 30 applied; Wilson 95% intervals.
- Spot-check: 1 in 10 by `sha256(seed + bill)`; own folder `shadow/<topic>-checker/`; verdict at 20 answered,
  pass at ≥ 19/20; brake at 2 misses in the last 20.
- A missing or malformed reader or third-model file is a hold, never dropped.
- Every gate and the scorer get a positive control watched failing first (tamper asserted present, one change per
  tamper, count examined printed).
- State token cost before any model step; measure after (`*.result.json` usage, OpenRouter `usage`).
- Commit with explicit pathspec only; this worktree is this session's.

## Review Focus

1. A ruling line that names X in a non-key form ("S.B. 915") inside a multi-bill list: must count as naming X
   (sole/shared decided on all forms). → Task 1 test `leave_out_reads_every_form_of_the_bill`.
2. Third model returns prose around the JSON, or an answer outside the allowed list: hold with reason, not crash.
   → Task 5 test `third_model_bad_reply_is_a_hold`.
3. A re-run of `decide` on a run folder that already has `decisions.jsonl`: must not append duplicates or re-pay G3
   for bills already answered. → Task 6 test `decide_rerun_reuses_answers`.
4. A bill flagged in the table but with no reader folder: hold `no-verdict`, counted in the replay as held.
   → Task 6 test `missing_readers_is_a_hold`; Task 7 scorer test.
5. `reverse` on a checker-settled row Chris has since settled: must leave Chris's row alone.
   → Task 3 test `reopen_refuses_a_chris_row`.

---

### Task 1: Reader prompts — shared G0 sort, re-ordered reader 2, leave-out, retire `settle`

**Files:**
- Modify: `backend/scripts/stage5/bill_readers.py` (`prompts` 509–582, `settle` 583–664)
- Modify: `.claude/skills/season-topic-prep/templates/stage5-bill-reader-prompt.md` (only if a slot is needed;
  prefer reordering the filled text)
- Test: `backend/scripts/stage5/check_tools.py`

**Interfaces:**
- Produces: `bill_readers.sort_pair(ans: list[dict] | None, bad: list[str]) -> tuple[str, str | None]` returning
  `(kind, answer)`, kind ∈ `agree | split | abstain | cannot-read | no-verdict`; answer is the agreed value for
  `agree`/`cannot-read`, else None.
- Produces: `bill_readers.reorder(text: str) -> str`: "## The bill" block (through the cited-law block) moved before
  "## The rulings that apply", ruling lines in that block in reverse order; idempotence not required.
- Produces: `prompts --leave-out <bill>` (repeatable is not needed: one bill per call) writing
  `<out>/<bill>/leave-out.json` `{"bill", "state_section_dropped": bool, "dropped_lines": [str], "redacted_lines":
  [str], "stratum": "clean|sole|shared"}`; `bill_readers.leave_out(secs: list[str], bill: str, state_tag: str) ->
  tuple[list[str], dict]`.

- [ ] **Step 1: Write failing checks** `bill_readers_reader2_reads_a_reordered_prompt` (reader-2.md has the bill's
  id line before the rulings heading; its ruling lines are reader-1's reversed; both pass the blindness check),
  `leave_out_drops_state_section_and_sole_lines` (fixture sheet: `{all}` line naming only X → gone; `{all}` line
  naming X and Y → kept with `[a bill]`; `{state:xx}` section → gone; stratum `shared`),
  `leave_out_reads_every_form_of_the_bill` (a line "S.B. 915 and HB 3" counts as naming X=XX-SB-915-…, stratum
  shared), `leave_out_clean_when_named_nowhere`, `sort_pair_kinds` (one case per kind),
  `bill_readers_settle_is_retired` (exit 2, message names `checker.py apply`, table unchanged).
- [ ] **Step 2: Run** `CHECK_TOOLS_ONLY=leave_out python3 -I scripts/stage5/check_tools.py` (and the other names)
  from `backend/`. Expected: FAIL.
- [ ] **Step 3: Implement** `sort_pair`, `reorder`, `leave_out`, the `--leave-out` option (also skips the own-state
  section selection in `prompts`), and replace `settle()`'s body with the refusal. `calibrate` uses `sort_pair`.
- [ ] **Step 4: Run** the new checks and the existing `bill_readers` and `shadow` checks. Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "bill_readers: G0 sort, re-ordered reader 2, --leave-out; settle retired" -- <files>`

### Task 2: Impact check as a function, with a row override and uncoded backers

**Files:**
- Modify: `backend/scripts/stage5/rule_impact.py` (`check` 100–200)
- Test: `backend/scripts/stage5/check_tools.py`

**Interfaces:**
- Produces: `rule_impact.load_findings(store: str, topic: str) -> list[tuple[str, list[dict]]]` (read once per run).
- Produces: `rule_impact.impact(rows: dict, changes: dict[str, int | None], sides, findings, stage5: str, topic: str,
  uncoded: set[str] = frozenset()) -> dict` with `{"signs": [{"kind", "text", "pids"}], "people": int,
  "control": [ok, scored]}`; `uncoded` = bills whose backers are treated as having no code on file.
- Produces: CLI `check … [--row <bill>=<row json file>]… [--uncoded <bill>]…`; output and exit codes unchanged.

- [ ] **Step 1: Write failing checks** `rule_impact_row_override_changes_before` (override row rung 2 vs table rung 4
  gives a different `before`), `rule_impact_uncoded_backers_leave_control` (control denominator drops by the bill's
  coded backers; `other-side` cannot fire for that bill), `rule_impact_function_matches_cli` (same signs).
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement**: split `check()` into `load_findings` + `impact`; CLI parses the new options and calls
  them. Existing `rule_impact` checks must stay green unchanged.
- [ ] **Step 4: Run** `CHECK_TOOLS_ONLY=rule_impact …`. Expected: PASS.
- [ ] **Step 5: Commit.**

### Task 3: `bill_table.py` — settle by checker, `checks` record, `reopen`, overturn for checker rows

**Files:**
- Modify: `backend/scripts/stage5/bill_table.py` (`settle` 259–315, `learn_from_overturns` 316–357, `main`)
- Test: `backend/scripts/stage5/check_tools.py`

**Interfaces:**
- Produces: `settle(..., by='checker', quotes=<run>/<bill>, checks=<dict>)` writes row `checks`; CLI `--checks <json
  file>`; `--by checker` needs `--checks` and `--quotes`.
- Produces: `bill_table.reopen(table: str, bill: str, why: str, by: str) -> None`; CLI `reopen <table> <bill> --why
  "…" --by checker`: only a row whose `settled_by == 'checker'`; restores `flag` to `checker decision reopened: <why>`,
  pushes `rung, deciding_words, why, answered, settled_by, checks` to `history` with the date.
- Changes: the overturn lesson fires when the old `settled_by` is `readers` or `checker`.

- [ ] **Step 1: Write failing checks** `settle_by_checker_writes_checks`, `settle_by_checker_needs_checks`,
  `reopen_restores_flag_and_history`, `reopen_refuses_a_chris_row` (row settled by "Chris Andrews" → exit 2,
  unchanged), `chris_overturning_a_checker_row_files_a_lesson`.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `CHECK_TOOLS_ONLY=settle` and `=reopen` and `=overturn`. Expected: PASS.
- [ ] **Step 5: Commit.**

### Task 4: `_precedent.py` — the ruling-keyed precedent index and G1

**Files:**
- Create: `backend/scripts/stage5/_precedent.py`
- Test: `backend/scripts/stage5/check_tools.py`

**Interfaces:**
- Produces: `Index(rulings_dir: str, stage5: str, topic: str, exclude: set[str] = frozenset())`;
  `Index.instances(ruling_id) -> dict[str, str]` (bill → `rung n`/`no-rung`); `Index.missing` (example keys with no
  row); `Index.g1(answer: str, cited: list[list[str]], bill: str) -> dict` →
  `{"result": "pass"|"conflict"|"no-precedent", "rulings": [...], "consulted": {ruling: {bill: answer}},
  "conflicts": [ruling]}`. `cited` = the two readers' `rulings` lists; intersection, else union.
- Reads active rulings (`status: active`, `scope.topics` holds topic) from YAML front matter (`coder_line` and
  `proposal.readings`) with `bill_readers.bill_pattern` matched against every row key of the stage5 tables
  (`bill-table-??.json` in `stage5` and `stage5/*/`, backups and parts not read). Rows with `settled_by` in
  `readers, checker` and keys in `exclude` are skipped.

- [ ] **Step 1: Write failing checks** `precedent_conflict_fires` (positive control: ruling names A rung 3; decision
  rung 4 → conflict; assert the tamper by printing consulted), `precedent_set_membership_allows_two_rungs`,
  `precedent_skips_reader_and_checker_rows`, `precedent_excluded_bill_is_no_precedent`,
  `precedent_counts_examples_with_no_row`.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement** (no YAML dependency: the front matter fields needed are single-quoted or plain scalars;
  parse with the same reader `rulings` tools use if one exists in Python, else a small line parser covered by
  the checks).
- [ ] **Step 4: Run.** Expected: PASS. Also run once on the real store and print `len(missing)` (expect ~63).
- [ ] **Step 5: Commit.**

### Task 5: `_openrouter.py` — the third model

**Files:**
- Create: `backend/scripts/stage5/_openrouter.py`
- Test: `backend/scripts/stage5/check_tools.py`

**Interfaces:**
- Produces: `for_third(reader_md: str) -> str` (replaces "## Your output" section with: reply with only the JSON
  object, same keys); `ask(prompt: str, model: str, seed: int, key: str, base: str = env OPENROUTER_BASE_URL or
  "https://openrouter.ai/api/v1") -> dict` → `{"answer", "quote", "rulings", "reasoning", "model", "usage":
  {"prompt_tokens", "completion_tokens"}, "error": str|None}`; validated with `bill_readers.answer_ok`. Key from
  `OPENROUTER_API_KEY` (env, else `backend/.env`); never printed. Temperature 0, `response_format` JSON schema,
  one retry on HTTP 429/5xx, then `error`.

- [ ] **Step 1: Write failing checks** against a local `http.server` stub on a free port:
  `third_model_good_reply`, `third_model_bad_reply_is_a_hold` (prose around JSON → extracted; answer "rung 9" →
  `error`), `third_model_key_never_printed` (stderr/stdout lack the key), `for_third_keeps_blindness` (no OUT path).
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit.**

### Task 6: `checker.py decide | apply | reverse`

**Files:**
- Create: `backend/scripts/stage5/checker.py`
- Test: `backend/scripts/stage5/check_tools.py`

**Interfaces:**
- Consumes: Tasks 1–5.
- Produces: `decide --profile <json> --table <bill-table-xx.json> --dir <reader run dir> [--model <id>] [--seed n]
  [--leave-out] [--row-dir <dir>] [--no-third]` → `<dir>/decisions.jsonl`, one line per flagged bill:
  `{"bill", "answer", "result": "apply"|"hold", "held_by": "G0|G1|G2|G3"|null, "why", "g0": {...}, "g1": {...},
  "g2": {"signs", "run"}, "g3": {...}, "sampled": bool, "tokens": {...}}`. `sampled` = first 8 hex digits of
  `sha256(seed + bill)` < `0x19999999`. With `--leave-out`, the bill is excluded from the index and G2 uses
  `<row-dir>/<bill>.json` as the row override and the bill as uncoded. A bill already in `decisions.jsonl` with a G3
  answer is not asked again.
- Produces: `apply --profile … --table … --dir …` → refuses (exit 2) unless `bill_readers_calibrated` is true, or
  while the brake is on (Task 8); settles `apply` lines with `bill_table.py settle --by checker --checks
  <dir>/<bill>/checks.json`; writes `checker` on held rows and adds one `waiting.py add --kind question --blocks none` item per held
  bill (the season-approval list; never a stop); seals sampled bills (Task 8); then runs `reverse`.
- Produces: `reverse --profile … --stage5 <dir>` → G1 on every checker row; conflict → `bill_table.py reopen`.
- Token line printed at the end: readers (from `<dir>/wave/*.result.json`) and third model, per bill.

- [ ] **Step 1: Write failing checks** on a made-up stage5 with fake reader files and the Task 5 stub:
  `checker_all_pass_applies` (switch on), `checker_record_only_when_switch_off` (table unchanged, decisions written),
  one control per gate watched failing: `checker_g0_split_holds`, `checker_g1_conflict_holds`,
  `checker_g2_sign_holds_but_gated_does_not`, `checker_g3_disagree_holds`; `missing_readers_is_a_hold`,
  `decide_rerun_reuses_answers` (stub counts calls: second run 0), `reverse_reopens_on_new_conflict`.
- [ ] **Step 2: Run** `CHECK_TOOLS_ONLY=checker`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the checks, then the whole `check_tools.py`. Expected: all PASS.
- [ ] **Step 5: Commit.**

### Task 7: `checker.py replay prepare | decide | score`

**Files:**
- Modify: `backend/scripts/stage5/checker.py`
- Test: `backend/scripts/stage5/check_tools.py`

**Interfaces:**
- Produces: `replay prepare --profile <json> --truth <tsv> --pre <tables dir> --root <dir> [--seed n] [--pilot 30]`:
  for each truth bill, a one-row table copy (pre-stop-1 row, flagged) in `<root>/rows/<bill>.json` and a per-state
  table at `<root>/tables/`; reader prompts via `bill_readers.py prompts --leave-out <bill>` into
  `<root>/run/<bill>/`; `<root>/strata.tsv`; the answer-blind G2 pre-measure (every answer, per bill) in
  `<root>/g2-premeasure.tsv` with the share held whatever the answer; `<root>/order.txt` (seeded) with the pilot
  slice first; then `exam.json` `{"topic", "created", "seed", "bar": {"precision": 95, "held_max": 25,
  "min_applied": 30, "clean_min_applied": 30}, "model", "g2_premeasure_share", "examined": 281, "pilot": [...]}`.
  Refuses to overwrite an existing `exam.json`. Prints the token estimate (readers 128,000 × bills; third ≤ 30,000 ×
  bills) and the two `wave.py` commands (pilot, rest).
- Produces: `replay decide --root <dir> [--only pilot|rest]` → `checker.py decide --leave-out` over `<root>/run`.
- Produces: `replay score --root <dir> --truth <tsv>` → `<root>/score.json` and printed report: verdict line
  (`PASS` / `NOT PASSED` / clean `NO VERDICT`), precision with Wilson interval overall and per stratum, held share,
  held by gate, wrong reader-agreed decisions and the gate that caught each, right decisions held by gate,
  no-precedent decisions scored, tokens per bill. Exit 0 PASS, 1 otherwise, 2 bad input.
- Produces: `checker.wilson(k: int, n: int) -> tuple[float, float]` (z = 1.96).

- [ ] **Step 1: Write failing checks** `replay_prepare_writes_exam_once` (second run exit 2, file unchanged),
  `replay_prompts_hide_the_answer` (Chris's words and the live row's `answered` absent from both prompts; own-state
  section absent), `replay_score_control` (tamper one applied decision against truth → precision drops by exactly
  one; assert the tamper is present first), `replay_missing_reader_counts_held`, `wilson_known_values`
  (`wilson(19,20)` ≈ (0.764, 0.991)).
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the checks and the whole `check_tools.py`. Expected: PASS.
- [ ] **Step 5: Commit.**

### Task 8: Spot-check and brake (`shadow.py`, `checker.py spot-sheet`)

**Files:**
- Modify: `backend/scripts/stage5/shadow.py` (`CHECKPOINT` 58, `exam` 99, `seal` 164, `score` 260)
- Modify: `backend/scripts/stage5/checker.py`
- Test: `backend/scripts/stage5/check_tools.py`

**Interfaces:**
- Changes: `shadow.exam()` reads `checkpoint` from `exam.json` (default 50 for existing folders, 20 for a folder
  made by `checker.py`); `seal --checker <run dir>` also copies `decisions.jsonl`'s line and the G3 answer into
  `sealed/<bill>/`, and accepts a row settled by `checker` (refuses one settled by Chris).
- Produces: `checker.py spot-sheet --root <shadow/<topic>-checker> --tables <…> --out <md>`: per sealed, unanswered
  bill: id, title, operative text path, saved copy path, the ladder, the `settle --by "<Chris …>"` command; no
  answer, no table guess, no recommendation (checked: the decided answer's words and `why` absent).
- Produces: `checker.brake(root) -> str | None` (reason when 2 misses among the last 20 answered and any miss lacks
  a lesson id in `<root>/misses.tsv`); `apply` holds everything while it returns a reason.

- [ ] **Step 1: Write failing checks** `shadow_checkpoint_from_exam`, `seal_checker_copies_decision`,
  `spot_sheet_is_blind` (tamper: put the answer in the sheet → the check sees it), `brake_on_two_misses_in_twenty`,
  `apply_holds_while_braked`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the checks, the existing shadow check, and the whole `check_tools.py`. Expected: PASS.
- [ ] **Step 5: Commit.**

### Task 9: Docs and card

**Files:**
- Create: `.claude/skills/season-topic-prep/reference/decision-checker.md` (the gates, the switch, holds, reverse,
  spot-check and brake, the replay and how to read its report)
- Modify: `backend/scripts/stage5/README.md` (rows for `checker.py`, `_precedent.py`, `_openrouter.py`; the 3b row
  says `settle` is retired), `reference/bill-reader-learning.md` (checker overturns and spot-check misses enter step
  1), `templates/stage5-card-A.md` (A5: readers → `checker.py decide`, `apply` when the switch is on)

- [ ] **Step 1: Write the docs.**
- [ ] **Step 2: Run** `python3 -I scripts/stage5/check_tools.py` (some checks read the card). Expected: PASS.
- [ ] **Step 3: Commit.**

### Task 10: Run the replay (operations; no new code unless a fault is found)

- [ ] **Step 1:** In the worktree, one tiny OpenRouter call to confirm `google/gemini-4-argon` answers (≈ 200 tokens);
  else pin the fallback. Record the id.
- [ ] **Step 2:** `replay prepare` (free) into `.planning/research/bill-reader-calibration/checker-replay/`. Read
  `strata.tsv` counts and the G2 pre-measure share. If G2 alone would hold > 25% whatever the answer, stop and
  revise G2 before `exam.json` exists (answer-blind; allowed by spec 5.1). Then `exam.json` is written.
- [ ] **Step 3:** State the token estimate to Chris in the chat. Run the pilot slice wave (≈ 4.8M), `replay decide
  --only pilot`, `replay score`. Fix any pipeline fault; log it in `RESULTS.md`; re-run only the affected bills.
- [ ] **Step 4:** Run the rest (≈ 40M; stop at 50M total), `replay decide`, `replay score`.
- [ ] **Step 5:** Write `checker-replay/RESULTS.md` (verdict, strata, per-gate tables, tokens), file a step lesson
  (`npm run lessons -- add`), update memory, push the branch and open the PR (stacked on #2294), and report to Chris
  in plain words with the recommendation on the switch.
