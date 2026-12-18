# Bill readers: a decision checker that takes Chris out of stop 1 — design

Date: 2026-12-16. Topic in scope: gun-policy. Branch `bill-readers/decision-checker`, stacked on PR #2294
(`bill-readers/clean-test`, which adds `shadow.py`). Handoff:
`~/Documents/GitHub/.planning/todos/2026-12-16-bill-readers-decision-checker-handoff.md`.

## 1. Intent

Chris, 2026-12-16: "I want to remove me from the stop-1 questions, so I thought we were doing something that would
have Claude evaluate those decisions and run tests or whatever to make sure our decisions are reliable and valid
across the topic." And: "don't wait for my yes. test it, go with your recs, make sure its defensible and consistent.
We want reliability and validity on our determinations." And: "it should basically always go with its
recommendations but then it needs to be able to learn and reverse its recommendations later if new evidence or a
better understanding shifts the conversation ... maybe we need to pull in OpenRouter and have it try a Google or
OpenAI model as another check".

So: a **checker** decides each flagged bill (stop 1), runs tests that show each decision is reliable and valid,
applies the ones that pass, holds the rest, and reverses a decision when later evidence conflicts with it. It
proves itself without Chris answering questions: a **replay** on his 281 past gun-policy answers with each bill's
own answer hidden, then a **small blind spot-check** of its live decisions.

This document was written under Chris's standing instruction (memory `go-with-recs-no-yes`); every choice below
marked *(rec)* is the recommendation applied without a per-item yes.

## 2. Goals, non-goals, anti-goals

Goals
- Every flagged bill the rulings do not settle gets a decision or a hold with a named reason, with no question to
  Chris.
- Each applied decision carries the results of every test it passed, so it can be defended and reversed.
- One honest accuracy number from the replay, and an ongoing one from the spot-check.
- Tokens stated before every model step and measured after (memory `cost-in-tokens`).

Non-goals
- Turning the readers on. `bill_readers_calibrated` is Chris's switch; the checker never sets it.
- Resolving holds. A held bill stays flagged (its people stay out of the record, the spoke stays blank, which the
  compass rules call correct) and is listed at the season approval, as today.
- Other topics. Voting-rights has 18 past answers, too few for a replay; its stop 1 stays.
- Changing the reader harness (agents via `wave.py`). Calling Opus directly would roughly halve reader tokens; that
  is a later token lesson, not this build.

Anti-goals (a failure even if it runs)
- Any threshold or bar tuned on the replay's results and then reported as the replay's pass. The bar is written to
  `exam.json` before the first model step and never changed.
- A re-score after a key change counted as a clean pass.
- A hold hidden from the report, or a gate that "found nothing" without a positive control watched failing first.
- A decision applied with any test unrun.

## 3. Approaches considered

1. **Fixed chain of gates, free before paid** *(rec, chosen)*: readers agree (with reader 2 reading a re-ordered
   prompt) → precedent consistency → impact check → third model. Any failure holds. Cheapest: the third model is
   paid only for bills that passed the free gates.
2. Third model on every bill and an adversarial Opus pass on any disagreement. More tokens on every bill, and the
   adversarial pass is itself a fourth judgement that would need its own measurement.
3. A trained act classifier (labels on all 2,963 table rows) as the "same kind of act" key. More parts, ~1M+ tokens
   to build, and the rulings already name kinds of act with example bills.

## 4. The checker

### 4.1 Gates, in order

| # | Gate | Cost | Passes when | Otherwise |
|---|---|---|---|---|
| G0 | Readers agree | paid (existing readers) | both reader files valid, same answer, neither `ask-chris` nor `cannot-read` | hold (split, abstain or unreadable), as `bill_readers.py settle` does today |
| G1 | Precedent | free | no cited ruling's precedent set excludes the answer (4.2) | hold, and a *conflict* record |
| G2 | Impact | free | `rule_impact.py check` on the change exits 0 (no warning sign) | hold (exit 1, signs listed; exit 2, no verdict) |
| G3 | Third model | paid (OpenRouter) | the third model gives the same answer | hold (disagree, abstain, malformed) |

**Stability (re-read) is built into G0 at no extra cost** *(rec)*: today both reader prompts are identical but for
the output file name. Reader 2's prompt now puts "The bill" before "The rulings that apply" and lists the ruling lines
in reverse order. Two readers that agree across a re-ordered prompt are stable under a re-read; two that split are
not. The reader template and its blindness checks are otherwise unchanged.

**Third model disagreement holds** *(rec)*; no adversarial pass. Reason: cheaper, and a held bill costs a blank
spoke, which is correct by the compass rules. The replay measures the hold rate; if it is too high, that is a lesson.

### 4.2 Precedent: the "same kind of act" key

The key is the **ruling** *(rec)*. Each active ruling of the topic (`.claude/skills/season-topic-prep/rulings/
<topic>.*.md`, `status: active`) names example bills in its `coder_line` and proposal readings. Those bills are its
*instances*. An instance's answer is its current bill-table row (`rung n` or `no-rung`), and only rows settled by
Chris or by the rulings count; rows settled by readers or by the checker never count as precedent (no
self-reinforcement). In practice *(rec, builder check Q3)*: `settled_by` is empty on 2,892 of 2,914 live rows (runner
settles, unnamed answers and rows never questioned cannot be told apart), so **every row whose `settled_by` is not
`readers` or `checker` is precedent**: each passed stop 1 and the season review. A ruling's example bill with no row
in any stage5 table (63 of 217 keys on 2026-12-16) is **no example**; its answer is not parsed from prose. The
report counts them.

For a decision on bill X with answer A: take the rulings both readers cite (if the two lists share none, the union).
For each such ruling R with at least one instance other than X: if A is not among R's instance answers, that is a
**conflict**. Set membership, not uniformity, because one ruling can name bills at two rungs (for example "harder =
rung 3, cheaper = rung 4"). A decision citing no ruling, or only rulings without instances, has **no precedent**:
not a block, recorded as such, and the replay reports how those decisions scored.

Bill keys are found in ruling text with `bill_readers.bill_pattern` (it already matches "SB 915", "S.B. 915" and the
row key), scoped to the ruling's state where the ruling names one.

### 4.3 Impact

`rule_impact.py check --changes <X ⇥ decided rung>` against the topic's stage5 folder, with the default thresholds of
2026-12-12 unchanged. "Before" is the row as it stands (live: the table author's flagged row; replay: the pre-stop-1
row). Exit 2 holds. Of the warning signs, **`gated` does not hold** *(rec, builder check Q5)*: it reads the bill's
votes, not the decision (most Yes acts near-unanimous), and gated acts seat no one anyway; it is printed and recorded.
Every other sign holds. Live, a flagged bill's backers have no code on file (the flag kept them out of the record
script), so `control` and `other-side` see few people; that is expected. The run file is kept beside the decision.

### 4.4 Third model

`google/gemini-4-argon` on OpenRouter *(rec)*: Google's flagship reasoning model, another vendor than the readers,
with structured output, temperature and seed. Fallback, if Argon is unavailable when a run starts:
`openai/gpt-6.3-astra`. The model id is pinned in the run's config and printed in every report; a run never mixes
models. It gets reader 1's prompt (same blindness, same scrub) with the output section replaced by "reply with only
the JSON object", temperature 0, a fixed seed, and a JSON schema for the answer. Key: `OPENROUTER_API_KEY` from
`backend/.env` (a worktree copies it, byte-compared). Its token use is read from the response's `usage` and logged.
The prompts carry public bill text and rulings only; the reader scrub already removes every person.

### 4.5 Apply, hold, record

`checker.py decide` writes one JSON record per bill (`<run>/decisions.jsonl`): the answer, each gate's result and
evidence (cited rulings, precedent instances consulted, impact run file, third model id and answer, token use).

G0's sorting of the two answers (agree / split / abstain / cannot-read / no verdict) moves out of
`bill_readers.py settle` into a shared function both use. Once the checker exists, **`bill_readers.py settle`
refuses** and points to `checker.py apply` *(rec, builder check Q4)*, so the switch cannot open a path that skips
G1–G3: one switch, Chris's, meaning "the checker decides".

`checker.py apply` settles each all-pass decision with `bill_table.py settle <bill> --by checker --quotes <run>/<bill>
[--rung …]` and writes the gate record to the row's new `checks` field. It refuses unless the topic profile says
`"bill_readers_calibrated": true` (Chris's switch). Until then the checker is **record-only**: decisions are written
and sealed, nothing is settled, and Chris's stop-1 answers (still given) become free, clean scoring for the checker.

A held bill stays flagged. Its row gets `checker: {"held": "<gate>", "why": "…", "run": "…"}` and appears in the
season-approval list with the gate that held it.

### 4.6 Reverse

`checker.py reverse` re-runs G1 on every checker-settled row with the current precedent index. It runs after any new
ruling, any Chris settle, and at the end of every `apply`. A checker decision that now conflicts is **re-opened**:
the flag is restored with the reason (a new `bill_table.py reopen <table> <bill> --why "…" --by checker`, since
`settle` refuses an unflagged row unless Chris settles it), the old values go to `history`, and the bill's people are held again. The next
run decides it afresh with the new evidence. When Chris changes the rung of a checker-settled bill, the existing
overturn path (`reader-overturns.tsv` plus a step lesson, 2026-12-16) fires for `--by checker` as it does for
readers (today it fires only when the old `settled_by` is `readers`), and `reverse` runs for the other bills citing the same rulings.

## 5. Proof without Chris answering questions

### 5.1 Replay on the 281 past answers (leave one out)

For each truth bill X (`truth-gun-policy.tsv`, 281 rows):
- X's row is its **pre-stop-1 row** (`bill-reader-calibration/tables/gun-policy/`), flagged; Chris's answer is
  nowhere in the prompt.
- **X's own state section of the coder sheet is left out entirely** *(rec, builder check Q1)*. The hand-written
  state notes hold Chris's stop-1 answers (`coder-rulings.md` "Runner answers …"): 280 of 281 truth bills are named
  there. Leaving the state out also matches live use ahead: the next states to code (AZ GA IN MA MI NC PA TX VA WI)
  have no state notes yet. The `{all}` sections stay.
- In the `{all}` sections, a line that names X **and no other bill** is dropped (the rule exists only because of X);
  a line that names X among other bills keeps its wording with X blanked as `[a bill]`, as today (fix round 3:
  dropping such lines dropped general rules and caused 6 of 10 pilot misses). New option `bill_readers.py prompts
  --leave-out <bill>` does both and records what it did per bill.
- X is removed from every precedent set (4.2) and from the precedent index entirely.
- G2 sees X's pre-stop-1 row in place of its live row, and **treats X's backers as having no code on file**, as they
  would live; the live codes were made after Chris answered and would leak his answer into `control` and `other-side`.
  (New `rule_impact.py check` options for a row override and uncoded backers; the live tables are not edited.)
- G0–G3 run as live. Reader 2 gets the re-ordered prompt.

Strata, scored apart *(rec)*, counted before any model step (answer-blind): **clean** (after the leave-out, X
is named nowhere in the prompt), **sole** (every line naming X was dropped), **shared** (some line naming X is kept
with X blanked: the leakiest). Residual leak, stated in the report and not removable: a ruling made after
Chris answered X can encode the convention his answer set without naming X. The spot-check (5.2) is the measure
free of that leak.

Before `exam.json` is written, one **answer-blind G2 pre-measure** runs for free: for each X, G2 on every possible
answer, giving the share of bills G2 would hold whatever the decision. It is recorded in `exam.json`. It may lead to
a design change before the bar is written (it reads no truth answer); nothing may change after.

**Pre-registered bar** (written to `checker-replay/exam.json` before any model step; never changed):
- applied precision (applied decisions equal to Chris's answer / applied) ≥ 95%, over all 281;
- held ≤ 25% of examined (Chris's cap of 1 in 4, practice sheet Q7, 2026-12-16);
- at least 30 applied;
- the same three printed for the clean stratum, with a verdict only if it has ≥ 30 applied;
- each precision printed with its Wilson 95% interval.
A bill with a missing or malformed reader file counts as held, never dropped.

Report, besides the verdict: which gate held each bill; for every reader-agreed decision that was wrong, which gate
(if any) caught it; for every right decision held, which gate held it (the cost of each gate); results for "no
precedent" decisions; tokens per bill split by readers and third model.

**Pilot slice** *(rec)*: the first 30 bills in a seeded order run first, as a pipeline check. They count in the
verdict. A pipeline fault found there is fixed and those bills re-run, logged in the report, never silently.

**Cost** (estimate, stated before the run): readers 281 × ~128,000 tokens (exam of 53's measured rate) ≈ 36M;
third model ≤ 281 × ~30,000 ≈ 8.5M; total ≈ 45M tokens. Pilot slice ≈ 4.8M. Stop at 50M.

### 5.2 Blind spot-check of live decisions

> **Replaced 2026-12-17:** Chris no longer answers the sheet. See `2026-12-17-checker-audit-without-chris-design.md`
> (audit panel and canaries); the seal, verdict and brake below still hold.

Once the switch is on, each applied decision is in the sample when `sha256(run seed + bill)` falls in the lowest
tenth: **1 in 10** *(rec)*, decided before apply, so the sample cannot be chosen after the outcome. Sampled bills
are sealed with `shadow.py` (reader files, third-model answer and the decision record, hashed into the chained
ledger) before any sheet goes out. `checker.py spot-sheet` writes Chris a **blind** sheet: the bill, its text and the
ladder, with no recommendation, no checker answer and no table guess (a normal stop-1 sheet shows a recommendation,
which would measure his agreement with it). He answers with `bill_table.py settle --by "Chris …"`; `shadow.py score`
counts only answers given after the seal.

The spot-check has **its own shadow folder** (`shadow/<topic>-checker/`) and its own `exam.json`; `shadow.py`'s
fixed `CHECKPOINT = 50` becomes a value read from `exam.json`. **First verdict at 20 answered spot-checks**
*(rec, builder check Q6)*: at 1 in 10 that is about 200 applied decisions, about one pass over the 10 states ahead.
Verdict: at least 19 of 20 right (95%), with the Wilson interval printed. `seal` learns to copy the decision record
and the third-model answer as well as the four reader files.

**Brake** *(rec)*: two misses among the last 20 answered spot-checks pauses `apply` (it holds instead) until each
miss has a filed lesson and a fix committed, and `reverse` has run. Every miss also goes through the overturn path.

While the switch is off, the same seal-then-score runs on the normal stop-1 sheets: the original shadow plan, at no
extra cost to Chris, scored as a separate "before the switch" stratum (those sheets show a recommendation, so they
are not blind in the spot-check's sense).

**What turns stop 1 off.** The replay passing is the evidence; the report then recommends that Chris set
`bill_readers_calibrated` for gun-policy. Until he does, he still answers stop 1 (the readers stay off by his rule).
The checker never sets the switch.

## 6. Constraints

- Never set `bill_readers_calibrated`; never count a re-score as a clean pass.
- Token cost stated before each model step; measured from `*.result.json` usage and OpenRouter `usage`.
- Gates watched failing first: G1 (a tampered decision outside a ruling's instance answers), G2 (a change known to
  raise a sign), G3 (a third-model answer tampered to differ) and the replay scorer (a decision tampered against
  truth) each need a positive control that fails before they are trusted (`docs/agent-rules/verification.md`).
- One session owns this worktree; commits by explicit pathspec.

## 7. Where things go

- `backend/scripts/stage5/checker.py` (`decide | apply | reverse | replay | spot-sheet | report`),
  `_precedent.py` (index and G1), `_openrouter.py` (client, usage).
- `bill_readers.py`: reader 2 re-ordered prompt; `prompts --drop-named`.
- `bill_table.py`: `--by checker`, the `checks` and `checker` fields, overturn path for checker rows.
- `shadow.py`: seal a checker run's sampled bills.
- Tests and controls in `check_tools.py`; docs in `backend/scripts/stage5/README.md`,
  `.claude/skills/season-topic-prep/reference/decision-checker.md` (new) and `bill-reader-learning.md`; card A5 line.
- Run folders (local, not committed): `.planning/research/bill-reader-calibration/checker-replay/`.

## 8. Left to the builder

File layout inside the scripts, exact JSON field names beyond those above, the order of the re-ordered prompt's
sections beyond "bill before rulings, rulings reversed", and how `replay` batches waves, within the bar and the
blindness rules above.
