# Decision checker: a model panel decides the bills the readers could not (G0 holds)

Date: 2026-12-18. Amends §4.1 (G0) of `2026-12-16-bill-readers-decision-checker-design.md` and the audit of
`2026-12-17-checker-audit-without-chris-design.md`. Approach B, chosen by Chris 2026-12-18 ("go with B").

## Why

G0 is the main reason the checker holds too many bills. On the replay, G0 held 51 bills: 24 where one reader abstained,
14 where both abstained, 9 splits and 4 where neither reader could read the text. On the first live run (7 test tables,
2026-12-17), G0 held 13 of 35 bills: 4 one-abstain, 3 both-abstain, 4 split and 2 cannot-read. The bar is 25% held;
the live run held 71%.

A G0 hold used to wait for Chris. He has left stop 1 (memory `bill-decisions-explained-not-asked`, 2026-12-17): disputed
bills go to a panel of outside models from different companies plus an Opus judge, and each decision carries a
plain-English explanation he reads afterwards, not a question. Today, nothing reads a G0 hold, so it is held for good.
The replay data say the panel has something to work with: in 15 of 24 one-abstain bills, the reader who answered
matched Chris, and in all 9 splits one reader was right.

## Goals, non-goals, anti-goals

- Goal: abstain and split holds get a decided answer from a panel, with a plain explanation, and that answer then faces
  the same gates G1 to G3 as a reader answer.
- Goal: panel-decided bills are measured as their own group (stratum), so their accuracy is visible apart from the
  readers'.
- Goal: the audit stays independent of the panel that decided the bill.
- Non-goal: fixing text faults. Both readers `cannot-read` means the text is missing or unreadable (MI-SB-219-2017 and
  MI-SB-22-2023 are saved copies with no change marks). The panel cannot read missing words either, so the bill stays
  held as a fault, as now.
- Non-goal: changing the readers' switch. `apply` stays refused until Chris sets `bill_readers_calibrated`.
- Non-goal: re-scoring the replay exam. The replay is a finished, scored run.
- Anti-goal: a panel grading itself. No company whose model helped decide a bill may sit on the audit of that bill, and
  no company may be both a decider and G3 for the same bill.
- Anti-goal: a panel answer that skips a gate. Applying a panel answer with G1, G2 or G3 unrun or failed is the failure
  this design exists to avoid.
- Anti-goal: a guess written as a decision. If the two judge reads disagree, or a bill with identical text was decided
  differently, the bill stays held (`_panel.settle` already does this).

## Approaches considered

- **A. The panel decides and its answer is applied directly.** Dropped. It skips G1 to G3, and the audit would be the
  same kind of panel asked again, so the audit would measure nothing.
- **B. The panel's answer goes back through G1 to G3, with separate companies for deciding and auditing, and is scored
  as its own stratum (chosen).** Costs one more panel run per held bill. It keeps every gate and an independent audit.
- **C. The panel decides and only canaries check it.** Dropped. The pool of canaries that can be tampered with is 20 of
  59, so a verdict would take many runs, and canaries test precedent, not the hard bills the panel gets.

## Design

### Who sits where (companies)

Four roles, and no company in two of them for the same bill:

| Role | Models |
|---|---|
| Readers (G0) | Claude Opus, two reads |
| Decision panel | `deepseek/deepseek-v4-pro` plus one more company (see below); Opus judge, two reads |
| Third model (G3) | `qwen/qwen4-max` |
| Audit panel | `openai/gpt-6.2-sol`, `x-ai/grok-4.7`, `z-ai/glm-5.3`; Opus judge, two reads |

- DeepSeek is the only company from the 2026-12-16 bake-off not already used for G3 or the audit. It scored 22 right,
  7 wrong on the 30 tuning bills.
- The second decision company is chosen by a small bake-off on the same 30 tuning bills, the same way G3 was chosen.
  Candidates: Google (Gemini) and Mistral. Pick the one with the most right answers; a tie goes to fewer wrong, then
  lower cost. A candidate must score at least DeepSeek's 22 right with no more than 7 wrong. If neither does, try
  Moonshot (Kimi) the same way; if that also fails, the panel runs with DeepSeek alone and the report says so. Budget:
  about 2 × 30 × 22k ≈ 1.3M outside tokens, about $1–3.
- 🔴 `_openrouter.FALLBACK` is `deepseek/deepseek-v4-pro`. For a panel-decided bill, G3 must not fall back to a
  decision company. If G3's own model fails, the bill is held by G3, never asked of a decision model.
- The vendor check (`audit_exam`, m16) is extended: it also reads each sealed decision's panel models and refuses an
  audit model whose company decided that bill.

Known shared risk: the readers, both judges and the person who wrote the rulings are Claude family. That cannot be
removed while Opus is the judge. It is reduced because the audit judge never sees the decision panel's opinions, and the
canaries (known answers) are not decided by any panel. Record this in the stratum's report.

### Flow

1. `checker.py decide` runs as now. A G0 hold of kind `abstain` or `split` gets `g0.panel: "due"`. Kind `cannot-read`
   (both) and `no-verdict` do not.
2. **`checker.py panel prepare --profile … --dir D`** (new). For each `due` bill without a panel result:
   - asks the two decision models with `_panel.ask_all` on reader 1's prompt;
   - writes two judge prompts with `_panel.judge_prompt`, one in each order. The opinions are: reader 1 and reader 2
     (answer plus reasoning, including an abstain's reason), then each decision model;
   - writes `D/panel/jobs.tsv` for `wave.py` (2 Opus jobs a bill) and prints the token estimate before any call.
3. The judge wave runs: `wave.py D/panel/jobs.tsv --out D/panel/wave --add-dir D`.
4. **`checker.py panel load --dir D`** (new) runs `_panel.settle` on the two judge reads and on identical-text twins (the
   twin lookup the audit uses). It writes `D/<bill>/panel.json`: answer, status (`decided` or `unsettled`), the judge's
   explanation, decisive clause, why-not-others, rulings, confidence, models, tokens.
5. `checker.py decide` runs again. A G0 hold with a `decided` `panel.json` continues:
   - answer = the panel's answer; `decided_by: "panel"` on the decision line; `g0` keeps the readers' result.
   - G1 uses the rulings the judge cites (both reads; union if they differ).
   - G2 as now.
   - G3: qwen reads reader 1's prompt and must give the panel's answer. No fallback.
   - `checks.json` for a panel bill records the judge's rulings and `decisive_clause` beside the readers' `g0`.
     `apply`'s `recheck` and `reverse_rows` read the judge's rulings for a row with `decided_by: "panel"` (today both
     read `g0.rulings`, which for an abstain or split are empty or point the other way). When the rung changes,
     `apply` passes the judge's `decisive_clause` as the deciding words, not the readers' quotes.
   - If the panel was `unsettled`, the bill stays held by G0 with `why` = the panel's reason.
   - Identical-text twins (step 4) are every bill with the same text in this run **and** every row already settled in
     the topic's stage5 tables (by Chris or the checker), e.g. HI-SB-416-2023 against 2024. Any disagreement makes the
     panel result `unsettled`; the panel never overrides a settled twin, and no rule picks a winner. G1 does not catch
     this, because a twin is not a ruling example.
6. `spot seal`: a panel-decided bill that would apply is sealed with stratum `panel` (before the switch:
   `before-switch-panel`). **Every** panel-decided bill is sealed and audited until the stratum reaches its verdict (20
   audits), not 1 in 10, because it is a new route.
7. `spot audit prepare/load` and `spot score` as now, with the audit panel. `spot score` reports the panel stratum on its
   own line, with the same bar and brake as the readers' stratum. A brake on the panel stratum stops only panel decisions.
   - The panel stratum mirrors the readers' exactly: its verdict is a report, as the readers' is; its brake is a gate in
     `apply`, as the readers' is (`brake(X)` already stops apply). It keeps its own `answered`, `canaries` and `misses`
     files (or a stratum column in them) so a panel miss brakes only panel bills.
   - The verdict counts `panel` (after-switch) audits only, as the readers' counts `live` only. `before-switch-panel`
     audits are reported apart and do not count.
   - Sampling drops to 1 in 10 only after a PASSED panel verdict; a NOT PASSED verdict keeps every panel bill audited.
8. `apply` (after Chris's switch) settles a panel-decided bill like any other. **Not in this build:** the writer to
   `essentials.bill_rung_decisions` (CA_0751). No code writes that table yet, the first measurement never runs `apply`,
   and the writer serves reader-decided bills (`method = 'checker'`) as much as panel ones, so it is built once, before
   the readers' switch is offered, as its own piece of work (topic lookup, superseding an earlier row, a settle that
   worked with a write that failed). Until then each panel decision keeps, in `D/<bill>/panel.json` and the decision
   line, every field that row needs: answer, direction, decisive clause, explanation, why-not-others, rulings, proposed
   rule, confidence, earlier answer and `positions` (every reader and model answer).

### Canaries

Canary bills go through the same `decide`. If the readers abstain or split on a canary, the canary takes the panel route
as well, and its known answer scores the panel route. The canary report counts panel-routed canaries apart.

### Reversal

`reverse` already re-checks every checker-settled row against today's precedent. Panel-decided rows are settled by the
checker, so they are covered with no change. Keep `decided_by` in the row history so a reversal shows the route.

## First measurement (record-only)

Run on the live test run `stage5/checker-live-1/live-2026-12-17` (the test profile), on its G0 holds less the 2
cannot-read bills: 11 bills. Steps: bake-off for the second company → `panel prepare` → judge wave → `panel load` →
`decide` → `spot seal` → audit → `spot score`.

Cost estimate, stated before each step:
- bake-off: ~1.3M outside tokens;
- decision panel: 11 × 2 models × ~22k ≈ 0.5M outside tokens; judge 22 Opus reads × ~150k ≈ 3.3M;
- G3: up to 11 × ~20k ≈ 0.2M;
- audit of what passes: up to 11 × 3 × ~35k ≈ 1.2M outside tokens, judge up to 22 × ~150k ≈ 3.3M.

Report: held rate before and after, panel outcomes (decided / unsettled), gate results on panel answers, audit agreement
on the panel stratum. No verdict is possible from 11 bills; say so.

## Decided by Chris

- Approach B (2026-12-18).

## Calls made under the standing instruction ("go with your recs")

- DeepSeek plus one bake-off-chosen company decide; the audit companies stay as they are.
- No G3 fallback for panel-decided bills.
- Every panel-decided bill is audited until 20 audits, then the stratum samples like the readers' (1 in 10).
- Both-cannot-read stays a held fault.
- The judge sees both readers' reasoning, including abstain reasons.
- The panel stratum's verdict is a report and its brake a gate, as for the readers; only after-switch audits count;
  sampling relaxes only after a PASSED verdict.
- Panel rows are re-checked (`recheck`, `reverse`) against the judge's rulings, and settled with the judge's clause.
- Twins include rows already settled in the tables; a disagreement leaves the bill held.
- The `bill_rung_decisions` writer is a separate piece of work, done before the readers' switch is offered.
- Bake-off floor: 22 right, ≤ 7 wrong; then Kimi; then DeepSeek alone.

## Left to the builder

- File layout under `D/panel/`, CLI flag names, and how `panel prepare` reuses `spot_audit`'s code.
- Whether the bake-off reuses `replay bakeoff` directly (it refuses if `exam.json` exists in the replay folder: run it in
  its own folder).
- Tests: each new refusal (vendor clash, G3 fallback on a panel bill, unsettled panel, panel bill with G1 conflict) gets a
  check that is watched failing first, per `docs/agent-rules/verification.md`.
