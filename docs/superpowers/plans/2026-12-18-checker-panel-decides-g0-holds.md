# Panel decides G0 holds — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A G0 hold where the readers abstained or split gets a decided answer from a model panel, which then faces G1–G3, is sealed and audited as its own stratum, and is re-checked and reversed on the judge's rulings.

**Architecture:** Two new `checker.py` subcommands (`panel prepare`, `panel load`) write `D/<bill>/panel.json`; `decide` reads it and routes the panel answer through G1–G3 with `decided_by: "panel"`. Seal, audit, score, brake and canary code gain a stratum key (`readers` / `panel`). No database writer in this build.

**Tech Stack:** Python 3 (stdlib only), `wave.py` for Opus judge jobs, OpenRouter via `_openrouter.ask`. Checks in `check_tools.py` (subprocess style, `OrStub` stand-in).

**Spec:** `docs/superpowers/specs/2026-12-18-checker-panel-decides-g0-holds-design.md`

## Global Constraints

- Work in worktree `_worktrees/ev-accounts/apply-path`, branch `bill-readers/apply-path-m8-m10` (PR #2317). Commit with an explicit pathspec.
- Run tools as `python3 -I scripts/stage5/<tool>.py` from `backend/`.
- Every check is watched failing first on a tampered tools copy (`check_tools.py --tools <copy>`), per `docs/agent-rules/verification.md`.
- Company = the model id's prefix before `/`. No company in two roles for one bill: decision panel vs G3, decision panel vs audit.
- `DECISION_MODELS` starts as `['deepseek/deepseek-v4-pro']`; the bake-off (Task 7) adds the second company.
- `apply` stays refused unless `bill_readers_calibrated` is true. Never set it.
- State token cost before every model step. Never re-score the replay exam. Never print the OpenRouter key.
- Constants: `SPOT_CHECKPOINT, SPOT_PASS, BRAKE_WINDOW, BRAKE_MISSES = 20, 19, 20, 2` apply to the panel stratum unchanged.

## Review Focus

1. A bill whose panel is `unsettled` must stay held by G0 with the panel's reason, never fall through to G1 with `answer=None`.
2. A panel bill whose G3 model shares a company with a decision model must be held at G3, not asked.
3. A panel answer that disagrees with an identical-text row already settled in any stage5 table must load as `unsettled`.
4. `reverse` on a panel-settled row must read the judge's rulings, not the readers' empty `g0.rulings`.
5. Re-running `decide` after `panel load` must not re-ask the panel or change reader-decided bills.

---

### Task 1: Decision companies and the panel opinion list (`_panel.py`)

**Files:**
- Modify: `backend/scripts/stage5/_panel.py`
- Test: `backend/scripts/stage5/check_tools.py`

**Interfaces:**
- Produces: `DECISION_MODELS: list[str]`; `company(model: str) -> str`; `clash(a: list[str], b: list[str]) -> list[str]` (companies in both); `g0_opinions(g0: dict, outside: dict[str, dict]) -> list[tuple[str, str|None, str|None]]` — reader 1, reader 2 (answer, reasoning incl. abstain reason), then each outside model (answer, reasoning or error).

- [ ] **Step 1: Write failing check `panel_companies_and_g0_opinions`**: `clash(['deepseek/a','google/b'], ['qwen/x','deepseek/y']) == ['deepseek']`; `g0_opinions({'answers':['ask-chris','rung 3'],'reasoning':['text is unclear','sets a wait']}, {'deepseek/a':{'answer':'rung 3','reasoning':'r'}})` returns 3 tuples in order reader 1, reader 2, `outside model deepseek/a`; `'deepseek' not in {company(m) for m in AUDIT_MODELS + [_openrouter.MODEL]}` for every `DECISION_MODELS` entry.
- [ ] **Step 2: Run** `CHECK_TOOLS_ONLY=panel_companies python3 -I scripts/stage5/check_tools.py` — expect FAIL (no attribute).
- [ ] **Step 3: Implement** the four names in `_panel.py`.
- [ ] **Step 4: Run** the same command — expect PASS.
- [ ] **Step 5: Commit** `_panel.py check_tools.py`.

### Task 2: `checker.py panel prepare` and `panel load`

**Files:**
- Modify: `backend/scripts/stage5/checker.py` (new `panel()`; `main()` dispatch; header usage)
- Test: `check_tools.py`

**Interfaces:**
- Consumes: Task 1; `_panel.ask_all`, `_panel.judge_prompt`, `_panel.settle`, `read_decisions`.
- Produces: `D/panel/jobs.tsv` (2 Opus jobs a bill, names `panel1-<bill>`, `panel2-<bill>`); `D/panel/<bill>/outside/<model>.json`, `judge-1.json`, `judge-2.json`; `D/<bill>/panel.json` = `{answer, status: decided|unsettled, why, direction, decisive_clause, explanation, why_not_others, rulings: list[str], proposed_rule, confidence, earlier_answer, positions: list[{who, answer}], models: list[str], tokens: {outside, judge}}`; `settled_twins(prof, bills, store) -> dict[str, list[tuple[str, str]]]` (bill → [(twin, settled answer)] from every `bill-table-xx.json` row with `settled_by` set and identical operative text).

- [ ] **Step 1: Write failing checks:**
  - `panel_prepare_asks_only_abstain_and_split`: decisions with kinds agree/abstain/split/cannot-read → jobs.tsv has 4 rows (abstain + split bills), stub received 2 × `len(DECISION_MODELS)` calls; re-run asks 0 more.
  - `panel_load_decides_on_two_agreeing_reads`: judge files both `rung 3` → `panel.json` status `decided`, explanation copied, `positions` holds reader and model answers.
  - `panel_load_unsettled_when_reads_differ_or_a_settled_twin_disagrees`: reads `rung 3`/`rung 2` → unsettled; reads agree `rung 3` but a table row with identical operative text is settled `rung 2` → unsettled, `why` names the twin.
  - `panel_prepare_refuses_a_decision_company_that_is_g3_or_audit`: `--decision-models qwen/foo` → exit 2, nothing written.
- [ ] **Step 2: Run** `CHECK_TOOLS_ONLY=panel_ python3 -I scripts/stage5/check_tools.py` — expect 4 FAIL.
- [ ] **Step 3: Implement** `panel()` with `prepare` (prints estimate `bills × models × 22k` outside and `2 × bills × 150k` judge before any call; reuses saved outside answers; an error is asked again) and `load` (`_panel.settle(r1, r2, twins)` where twins = run twins via `audit_twins` plus `settled_twins`). `--decision-models` default `_panel.DECISION_MODELS`.
- [ ] **Step 4: Run** — expect PASS; then the full `check_tools.py` — expect all pass.
- [ ] **Step 5: Commit.**

### Task 3: `decide` takes the panel route

**Files:**
- Modify: `backend/scripts/stage5/checker.py` `decide()` (G0 branch, G1 rulings, G3 guard, `sampled`)
- Test: `check_tools.py`

**Interfaces:**
- Consumes: `D/<bill>/panel.json` (Task 2).
- Produces on each decision line: `decided_by: "readers" | "panel"`; `g0.panel: "due" | "decided" | "unsettled" | None`; `panel: {answer, rulings, decisive_clause, explanation, models}` when decided. `panel_verdict(X) -> str | None` (the recorded `checker-verdict` for stratum `panel`). A panel bill's `sampled` is `True` unless `panel_verdict(X) == 'PASSED'`.

- [ ] **Step 1: Write failing checks:**
  - `decide_panel_answer_faces_g1_to_g3`: abstain bill with decided `panel.json` `rung 3` and stub G3 `rung 3` → `result: apply`, `decided_by: panel`; same with stub G3 `rung 2` → held G3.
  - `decide_panel_g1_reads_judge_rulings`: readers cite none; judge cites a ruling whose examples are all `no-rung`; panel answer `rung 3` → held G1.
  - `decide_unsettled_panel_stays_g0`: `panel.json` unsettled → held G0, `why` contains the panel's reason, `answer` null, no G3 call.
  - `decide_panel_g3_company_clash_holds`: `--model deepseek/x` with a decided panel bill → held G3 `company`, stub got 0 calls.
  - `decide_cannot_read_never_due`: both cannot-read → `g0.panel` null.
- [ ] **Step 2: Run** — expect FAIL.
- [ ] **Step 3: Implement** in the `kind != 'agree'` branch: abstain/split set `g0.panel`; if `panel.json` decided, set `answer`, `decided_by`, `panel`, and continue to G1 with `rulings = [panel.rulings, panel.rulings]`; G3 guard via `_panel.clash([model], panel.models)`.
- [ ] **Step 4: Run** the new checks and the full suite — expect PASS (reader-route checks unchanged).
- [ ] **Step 5: Commit.**

### Task 4: `apply`, `recheck` and `reverse` use the judge's record

**Files:**
- Modify: `checker.py` `recheck()`, `apply()` (checks.json, deciding words), `reverse_rows()`
- Test: `check_tools.py`

**Interfaces:**
- Consumes: decision line fields from Task 3.
- Produces: `checks.json` gains `decided_by` and `panel` (rulings, decisive_clause); helper `cited_rulings(d_or_checks: dict) -> list[list[str]]` returning the judge's rulings for a panel row, else `g0.rulings`.

- [ ] **Step 1: Write failing checks:**
  - `apply_panel_bill_settles_with_the_judge_clause`: rung changes → the settle command's `--deciding-words` is the judge's `decisive_clause`; row's `checks.decided_by == 'panel'`.
  - `reverse_reopens_a_panel_row_on_the_judge_rulings`: settled panel row, a ruling it cites changes its examples → reopened; same ruling cited only by readers → not reopened.
- [ ] **Step 2: Run** — expect FAIL.
- [ ] **Step 3: Implement** `cited_rulings`, use it in `recheck` and `reverse_rows`; for `decided_by == 'panel'`, `qs = [panel.decisive_clause]`.
- [ ] **Step 4: Run** new + full suite — PASS.
- [ ] **Step 5: Commit.**

### Task 5: Panel stratum in seal, audit, score and brake

**Files:**
- Modify: `checker.py` `spot()` (seal, score), `apply()` (stratum and brake per route), `audit_exam()`, `brake()`, `_write_misses()`; `shadow.py` only if `seal_decision` validates stratum names
- Test: `check_tools.py`

**Interfaces:**
- Produces: strata `live`, `before-switch`, `panel`, `before-switch-panel`. `brake(X, route='readers'|'panel') -> str|None` reading `answered.tsv` / `answered-panel.tsv`, canary rows with `route`, and `misses.tsv` rows with a `route` column (missing = readers). `checker-verdict` ledger entries carry `stratum` (`live` or `panel`); an entry without one is `live`.

- [ ] **Step 1: Write failing checks:**
  - `seal_panel_bills_under_their_own_stratum`: record-only `spot seal` → a panel decision sealed `before-switch-panel`; apply after switch → `panel`, sealed even when `ck.sampled` is false.
  - `score_reports_panel_apart_and_verdicts_from_panel_only`: 20 `panel` audits all right → a `checker-verdict` with `stratum: panel`; `before-switch-panel` audits don't count; readers' verdict unchanged.
  - `panel_misses_brake_only_panel_bills`: 2 open panel misses → apply holds the panel bill with `brake`, settles the reader bill.
  - `the_audit_refuses_a_company_that_decided_the_bill`: a sealed panel decision with models `openai/x` → `spot audit prepare` exit 2.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement.** Seal stratum from `decided_by`. Score writes `answered-panel.tsv` for `panel`. `apply` computes `braked = {'readers': brake(X), 'panel': brake(X, 'panel')}` and uses `braked[d['decided_by']]`. `audit_exam` adds each sealed decision's `panel.models` companies to the clash set.
- [ ] **Step 4: Run** new + full suite — PASS. Run `shadow.py verify` on the fixture — exit 0.
- [ ] **Step 5: Commit.**

### Task 6: Canaries count the panel route apart; docs

**Files:**
- Modify: `checker.py` canary score (`route` column in `canaries.tsv`), file header; `.claude/skills/season-topic-prep/reference/bill-reader-learning.md` (one paragraph: the panel route, its stratum, no Chris)
- Test: `check_tools.py`

- [ ] **Step 1: Write failing check `canary_panel_route_is_counted_apart`**: a canary whose readers split and whose panel decides right → `canaries.tsv` row `route: panel`, score prints a panel line.
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** full suite — PASS.
- [ ] **Step 5: Commit** checker.py, check_tools.py, bill-reader-learning.md. Push the branch; wait for CI green on PR #2317.

### Task 7: Bake-off for the second decision company (operational, no code)

- [ ] **Step 1:** State cost (~1.3M outside tokens, $1–3). Run `checker.py replay bakeoff` in a new folder `.planning/research/bill-reader-calibration/checker-replay/bakeoff-panel/` on the same 30 tuning bills, `--models google/<current gemini pro id>,mistralai/<current large id>` (look up ids on OpenRouter first).
- [ ] **Step 2:** Apply the rule: ≥ 22 right and ≤ 7 wrong; most right, then fewer wrong, then cost. Neither → run Moonshot (Kimi) the same way; still none → DeepSeek alone.
- [ ] **Step 3:** Set `DECISION_MODELS` in `_panel.py`, rerun `check_tools.py` (Task 1's company check must still pass), commit with the scores in the message.

### Task 8: First measurement on the live test run (record-only)

Folder `D = stage5/checker-live-1/live-2026-12-17`, test profile `checker-live-1/topic-profile.test.json`. 11 bills (13 G0 holds less MI-SB-219-2017 and MI-SB-22-2023).

- [ ] **Step 1:** Re-run `decide` per state so lines gain `g0.panel` (reuses G3 only with matching prompt hash: ~20k tokens a bill may be re-asked; state it).
- [ ] **Step 2:** State cost, then `checker.py panel prepare --profile … --dir $D` (~0.5M outside).
- [ ] **Step 3:** State cost (~3.3M Opus), run `wave.py $D/panel/jobs.tsv --out $D/panel/wave --add-dir $D`, then `panel load`.
- [ ] **Step 4:** `decide` per state again (G3 up to ~0.2M), then `spot seal`.
- [ ] **Step 5:** State cost, `spot audit prepare` (≤ 1.2M outside) → judge wave (≤ 3.3M Opus) → `spot audit load` → `spot score`.
- [ ] **Step 6:** Report in chat: held rate before/after, panel decided/unsettled, gate results on panel answers, audit agreement on `before-switch-panel`, tokens per step; no verdict possible. Append results to `.planning/todos/2026-12-17-checker-live-1-handoff.md` and update memory `bill-readers-decision-checker`.
