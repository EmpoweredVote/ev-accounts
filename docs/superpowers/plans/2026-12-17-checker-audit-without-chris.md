# Decision checker audit without Chris — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the spot-check sheet Chris answers with an audit panel (reliability) and known-answer canaries with
a text tamper (validity). No bill goes to Chris.

**Architecture:** The sealed 1-in-10 sample, the ledger, the verdict and the brake in `checker.py spot` stay. Only the
reference answer changes: an audit answer sealed in the ledger (`kind: audit`) instead of Chris's settle. The panel
and judge scripts move from `.planning/.../answer-review/` into `backend/scripts/stage5/_panel.py`. Canaries reuse
`replay_prepare`'s leave-one-out and run through `decide` but never `apply`.

**Tech Stack:** Python 3 stdlib, `_openrouter.py`, `wave.py` for Opus judge jobs, `shadow.py` ledger, checks in
`check_tools.py`.

**Spec:** `docs/superpowers/specs/2026-12-17-checker-audit-without-chris-design.md` (amends §5.2 of
`2026-12-16-bill-readers-decision-checker-design.md`).

## Global Constraints

- Never set `bill_readers_calibrated`; never re-score a finished verdict with a changed key.
- Audit models: `openai/gpt-6.2-sol`, `x-ai/grok-4.7`, `z-ai/glm-5.3`. Never G3's vendor (`qwen`). They are written
  into `exam.json` before the first audit.
- Audit verdict at 20 decided: PASSED at 19 or more. Canary bar at least 95% at 20 applied. Tamper bar at least 90%
  at 20. Brake: 2 misses in the last 20 of either kind.
- Print the token and dollar cost before any model step, and the measured cost after.
- An audit prompt never shows the checker's answer as a decision, the row's why, or its deciding words. Assert it.
- Never print the OpenRouter key. Tests use `OrStub`, never the network.

## Review Focus

1. A bill whose two judge reads agree but whose identical-text twin disagrees must come out `unsettled`, never decided.
2. A judge reply of `"3"` must normalise to `rung 3`; a malformed reply must count as unsettled, not crash.
3. A canary must never reach `apply`, even when it passes every gate.
4. A tamper whose words were not all removed must be refused, not scored (a tamper that did not apply proves nothing).
5. `spot score` on a ledger with both old Chris-answered rows and audit rows must score only the exam's truth source.

---

### Task 1: The panel in the repo (`_panel.py`)

**Files:** Create `backend/scripts/stage5/_panel.py`; test in `backend/scripts/stage5/check_tools.py`.

**Interfaces — Produces:**
- `norm(answer) -> str` (`'3'` → `'rung 3'`; `'no rung'` → `'no-rung'`; anything else → `''`).
- `ask_all(prompt, models, key, base=None) -> {model: {'answer', 'argument', 'error'}}` (through `_openrouter.ask`).
- `judge_prompt(reader_prompt, opinions, reverse=False) -> str` (opinions listed in order, or reversed).
- `settle(read1, read2, twins={}) -> {'answer', 'status': 'decided'|'unsettled', 'why'}`.

- [ ] Write the checks `panel_settles_only_when_both_reads_and_twins_agree` (agree → decided; reads differ →
  unsettled; twin differs → unsettled; `'3'` and `'rung 3'` agree) and `panel_ask_all_reads_each_model_through_the_stub`
  (an `OrStub` with one `None` reply → that model has `error`, the others answer).
- [ ] Run `CHECK_TOOLS_ONLY=panel_ python3 -I scripts/stage5/check_tools.py`. Expected: FAIL (no module).
- [ ] Implement `_panel.py` from `answer-review/panel.py`, `final.py` and `load.py`.
- [ ] Run again. Expected: PASS. Commit `_panel.py` and `check_tools.py`.

### Task 2: `checker.py spot audit prepare | load`

**Files:** Modify `backend/scripts/stage5/checker.py` (`spot()`); test in `check_tools.py`.

**Interfaces — Consumes:** Task 1. **Produces:** `<X>/audit/<bill>/{prompt.md, panel/<model>.json, judge-1.md,
judge-2.md}`, `<X>/audit/jobs.tsv` (wave.py format: name, prompt_file, model, tools), and ledger entries
`{'kind': 'audit', 'bill', 'answer', 'status', 'models'}`.

- [ ] Write the check `spot_audit_is_blind_sealed_and_needs_both_reads`:
  1. Two sealed live bills, one with a twin.
  2. `prepare` writes `prompt.md` without the row's why or deciding words, then tampers a why into one prompt → exit 2 with "not blind".
  3. With stub panel replies and judge files, `load` appends one audit entry per bill.
  4. A judge pair that disagrees → `status unsettled`.
  5. A second `load` appends nothing.
- [ ] Run. Expected: FAIL (unknown subcommand).
- [ ] Implement:
  - `prepare` builds each prompt from the sealed `reader-1.md` and refuses a leak (`sheet_leaks` minus the
    bare-answer test, since the ladder names every rung). It prints the cost, calls `ask_all` (or `--no-models` for
    tests), and writes the judge prompts and `jobs.tsv`.
  - `load` reads `judge-1.json` and `judge-2.json` and appends to the ledger through `shadow.append`.
- [ ] Run. Expected: PASS. Commit.

### Task 3: `spot score` against the audit

**Files:** Modify `checker.py` (`spot()` score branch, `_write_misses`, `brake`); `shadow.exam` gets a `truth` field.

- [ ] Write the check `spot_score_uses_the_exam_truth_source`:
  1. Its `exam.json` says `truth: audit`.
  2. Audit rows give 19 agreeing and 1 disagreeing → PASSED 19/20.
  3. An unsettled audit is printed and not scored.
  4. A row Chris settled in the table is ignored.
  5. Two disagreements in the last 20 with no lesson → BRAKE line.
  6. `misses.tsv` column `reference` replaces `chris`.
  
  Also add: `spot sheet` exits 2 with "retired: the audit panel replaces the sheet (spec 2026-12-17)".
- [ ] Run. Expected: FAIL.
- [ ] Implement. `truth: chris` keeps today's path, so old folders still score.
- [ ] Run the whole suite. Expected: all pass. Commit.

### Task 4: Canaries

**Files:** Modify `checker.py` (new `canary()` command: `pool | add | score`); test in `check_tools.py`.

**Interfaces — Consumes:** `replay_prepare` (leave-one-out), `read_decisions`, replay `score.json`, answer-review
`verdicts.txt`. **Produces:** `exam.json` key `canary_pool` (sorted bill list plus the rule that built it);
`<run>/canary/<bill>/` prompts; decision lines with `canary: true`.

- [ ] Write the checks:
  - `canary_pool_follows_the_four_rules`: a bulk-accepted answer is out unless upheld; a bill no ruling names is out
    unless its identical-text twin is named; a held replay bill is out.
  - `canary_never_applies`: a canary that passes every gate is in `decisions.jsonl` with `canary: true`, and `apply`
    leaves its row unchanged.
  - `canary_add_draws_one_per_ten_by_seed`: 25 live bills → 3 canaries, the same three on a re-run.
- [ ] Run. Expected: FAIL.
- [ ] Implement. `apply` skips `canary: true` lines first, before any other test.
- [ ] Run the whole suite. Commit.

### Task 5: The text tamper

**Files:** Modify `checker.py` (`canary add --tamper`); test in `check_tools.py`.

- [ ] Write the check `canary_tamper_cuts_every_deciding_piece_or_refuses`:
  1. The tampered prompt holds none of the row's deciding-words pieces (`bill_table.words_source` finds none).
  2. A row whose words are not found in the text → refused, with "tamper not applied".
  3. Scoring: held or a different answer → pass; the same answer applied → a canary miss that feeds the brake.
- [ ] Run. Expected: FAIL. Implement. Run the whole suite. Commit.

### Task 6: Guide and spec

**Files:** Modify `.claude/skills/season-topic-prep/reference/decision-checker.md` ("The proof" and "Costs"), and
add a one-line pointer in the 2026-12-16 spec §5.2.

- [ ] Replace the spot-check bullet with the audit and the canaries. Keep the page the same length or shorter.
- [ ] Run the whole suite. Commit.

### Run (after the build; Chris raises the OpenRouter cap first)

1. Write `exam.json` with the audit models and bars.
2. Build the canary pool.
3. On the next live checker run, add the canaries, decide, then `spot audit prepare`.
4. Run the judge wave, then `load` and `score`.
5. Report the verdict, the brake and the cost.
