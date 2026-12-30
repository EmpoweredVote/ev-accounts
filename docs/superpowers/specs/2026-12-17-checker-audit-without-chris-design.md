# Decision checker: proving it without Chris (replaces the spot-check sheet)

Date: 2026-12-17. Amends §5.2 of `2026-12-16-bill-readers-decision-checker-design.md`.

## Why

Chris, 2026-12-17: "the spot check plan needs another way to get to reliability/validity without involving me." He is
not an expert in these bills (memory `bill-decisions-explained-not-asked`). The old §5.2 sealed 1 in 10 applied
decisions and had Chris answer each blind. That made him the reference for every live decision, which is the job he
wants out of. The answer review of 2026-12-17 also showed his answers are not a clean reference: 15 of 42 disputed
answers were likely wrong, all of them recommendations accepted in bulk.

## Goals, non-goals, anti-goals

- Goal: an ongoing measure of **reliability** (would independent readers give the same answer?) and **validity** (does
  the answer track the bill's text and the settled precedent?) of applied decisions, with no bill sent to Chris.
- Goal: the same seal-before-apply discipline, verdict and brake as §5.2, so a bad run stops itself.
- Non-goal: a new gate. The audit measures applied decisions after the fact; the gates stay G0 to G3.
- Anti-goal: a check that is the checker grading itself. Every audit reader must be independent of the decision it
  grades: a different vendor from G3, blind to the checker's answer, and its answer sealed before it is compared.
- Anti-goal: two measures that catch the same fault and look like two confirmations. G0 already measures stability on
  a re-read and G2 already reads the votes; the audit does not repeat either.

## Approaches considered

1. **Audit panel on the sealed sample (chosen, part A).** The 1-in-10 sample is re-decided blind by three outside
   models from vendors other than G3's, then an Opus judge reads every opinion twice in opposite orders. This is the
   answer-review panel of 2026-12-17, already run on 22 bills. Measures agreement between independent readers.
   Limit: the panel reads the same rulings, so it measures reliability given the rulebook, not truth.
2. **Known-answer canaries with a text tamper (chosen, part B).** Bills whose answer is settled by more than one
   source go into each live run with their identity hidden (the replay's leave-one-out). The checker must get them
   right. A tampered copy, with the deciding words removed, must not get the same answer applied. Measures validity
   against precedent and whether decisions follow the text. Limit: canaries come from the past answer set.
3. Re-deciding a sample later with a fresh order (test-retest). Dropped: G0 already does this on every bill.
4. Votes as an outside criterion (do a bill's backers sit on its side?). Dropped as an audit: G2 already uses exactly
   this, so it would confirm G2 with G2's own data.
5. Advocacy groups' published positions on bills as an outside direction check. Deferred: the only source independent
   of the rulings, but it needs web collection, covers some bills, and checks direction, not rung. Revisit after A and B.

Chris's role in all of these: none per bill. He sees the verdict, the brake and the impact signs, as now.

## Part A: the audit panel

- **Sample:** unchanged. `sha256(seed + bill)` picks 1 in 10 decisions before `apply`, and the decision is sealed in
  `shadow/<topic>-checker/`.
- **Audit prompt:** the reader prompt for the bill (same rulings, same text, same saved copy). It must not show the
  checker's answer, the row's why, or its deciding words (`sheet_leaks`, as today).
- **Readers:** three OpenRouter models whose vendors differ from each other and from G3's (`qwen`). The models are
  named in `exam.json` before the first audit. Then an Opus final judge reads the bill and the three opinions, once in
  each order.
- **Decided** only when both judge reads agree, and bills with identical text agree (the HI-SB-416 twins rule).
  Otherwise the bill is `unsettled`: not scored, counted and printed, and sent to the answer review.
- **Seal:** each audit answer is appended to the ledger (`kind: audit`) before it is compared with the sealed decision.
- **Score:** agreement between the audit and the sealed decision. The first verdict comes at 20 decided audits:
  PASSED at 19 or more. The Wilson 95% interval is printed. The answer key of a finished verdict is never changed.
- **A disagreement** is not resolved by Chris. Both arguments go to the answer review (a panel decision plus a plain
  explanation in `essentials.bill_rung_decisions`). A change to the table still goes through the impact check.
- **Brake:** 2 disagreements in the last 20 decided audits hold every `apply` until each has a lesson and a fix commit
  (`spot fixed`, as today).

## Part B: canaries and the text tamper

- **Pool**, written once into `exam.json`. A bill qualifies when all of these hold:
  1. Its table answer is settled.
  2. Either the replay applied that answer and it matched, or the answer review upheld it.
  3. The answer review did not dispute it (changed, split or unsettled). Revised while building: 271 of 281
     answers record an accepted recommendation, so excluding those would leave almost no pool.
  4. A ruling names it, or names a bill with identical text.
- **Each live `decide` run** adds one canary per 10 live bills, drawn by `sha256(seed + run + bill)`. Each is built
  with the replay's leave-one-out (`replay_prepare`) in `<run>/canary/`. Canaries run through G0 to G3 like any bill;
  `apply` never reads that folder, so they are never applied. They are scored apart. First pool (2026-12-17): 52 bills.
- **Canary bar:** at least 95% right among applied canaries. A canary that is held counts toward held, never as
  right. Verdict at 20 applied canaries.
- **Tamper:** for each canary, a second copy with every deciding-words piece cut from the text and the saved copy.
  - The tamper must first be confirmed present (the words are absent).
  - Expected outcome: held, or a different answer. The bar is at least 90% at 20 tampers.
  - The same answer applied on the tampered copy means the checker decided without the deciding text. It counts as a
    canary miss.
- **Brake:** 2 canary misses in the last 20 apply the same brake as part A.

## Costs (state before each run)

- Part A, per audited bill: three outside models (about $0.20 together), plus two Opus judge reads (about 300k tokens).
- Part B, per canary: the reader cost of one bill (about 130k Opus tokens) plus the third model (up to 30k), twice
  with the tamper.
- Per 10 live bills, the total adds about 600k tokens to the 1.3M the live bills cost.
- The OpenRouter key's cap must be raised before part A runs (about $14.50 of $15 used).

## What is left to the builder

File layout, function names, and how the panel and judge scripts from
`.planning/research/bill-reader-calibration/answer-review/` (`panel.py`, `final.py`, `load.py`) move into
`backend/scripts/stage5/` with checks.
