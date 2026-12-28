# The decision checker: stop 1 without Chris

Spec: `docs/superpowers/specs/2026-12-16-bill-readers-decision-checker-design.md`. Tool: `backend/scripts/stage5/checker.py`.

Chris, 2026-12-16: "I want to remove me from the stop-1 questions ... make sure our decisions are reliable and valid
across the topic." The checker decides each flagged bill the rulings do not settle, tests the decision, applies what
passes, holds the rest, and reverses a decision later evidence contradicts.

## The gates, in order (free before paid)

| Gate | Passes when | A held bill gets |
|---|---|---|
| G0 readers | both readers give the same answer, neither `ask-chris` nor `cannot-read`; reader 2 read the prompt re-ordered (the bill first, the rulings reversed), so agreement is also stability on a re-read. A text fault (no change marks, no prior law: `bill_readers.text_fault`, `prior-law-status.tsv`) gets no reader prompt and is held here as `text-fault` | `bill-split`, `fault` (both cannot-read, or a text fault) or `question` item |
| G1 precedent | the answer is among the answers of the example bills of every ruling both readers cite (`_precedent.py`) | `question` item |
| G2 impact | `rule_impact` raises no warning sign but `gated` (it reads the votes, not the decision) | `question` item |
| GQ quote (Claude only) | every quote the answer rests on (both readers', or the panel judge's clause) is in the bill's text OUTSIDE struck words (pieces in any order; numbers matched exactly), and each reader has a piece of 4+ words in the operative text as passed or in the ENACTED official title, never a staff summary (D89c, D91; `bill_table.quote_check`, `enacted_title`: Utah has no title, any title is cut at its digest or summary); an empty or "..." quote holds; `--gq strict` needs every piece operative (W6 side line); free | `question` item |
| G3 third check | Claude only: every G3 identity gives the same answer (`third prepare --option sonnet\|method\|both`; a missing answer holds). Outside: another vendor's model (OpenRouter, `qwen/qwen4-max`, bake-off 2026-12-16) | `question` item |

A held bill keeps its flag: its people stay out of the record and the spoke stays blank, which is correct. Its row
gets `checker: {held, why, run}`; the list item blocks nothing and is seen at the season approval. A held bill is not
a question for Chris: the panel decides it and writes why ([bill-reader-learning.md](bill-reader-learning.md) §1a).

## Claude only (Chris 2026-12-21, D83)

No OpenRouter. `independence: claude-only` (profile or exam; the default for new ones) runs every check on Claude
models as wave.py jobs and never imports `_openrouter`; `independence: outside` keeps the old path. **A new exam
must state `independence`** (D89, D91c): one without it is refused, except the 15 old outside exams listed by
fingerprint in `checker.KNOWN_OLD_EXAMS` (a copy with any identifying field changed refuses). Every OpenRouter call
refuses unless `EV_ALLOW_OPENROUTER=1`, set only on Chris's say-so. Design: `.planning/research/bill-reader-calibration/claude-only-design-2026-12-21/`.

- **We check in different ways, not only with different models.** Identity = model + method:
  `anthropic/claude-sonnet-5-5` (blind on the reader prompt, answer only), `method/question-list@opus` (fact questions,
  then the method's fixed rung table; the method stays in its research folder, `--method-dir` or `fact_method_dir`,
  pinned by sha256). Every comparison that was by company is by identity. Spellings map to one id (`sonnet`,
  `Claude-Sonnet-5.5`, a dated or `[1m]` name); an unknown id, or `method/...` without `@`, is refused.
- **Each answer is checked:** job names carry the prompt's sha256 and, for the method, its files' (an answer to
  another prompt or method is never read; a panel made with other method files is stale), and a wave result counts
  only when its `modelUsage` names the identity's model with the most output tokens, Haiku alone beside it (D91e).
- **One model generation a run** (D97, D98): an exam that says `"models": {"opus": "claude-opus-5-6", "sonnet":
  "claude-sonnet-5-6"}` fixes what `opus` and `sonnet` mean for every tool of that run (`_models.py`, from the nearest
  `exam.json` above the run's files). Such a run stops (exit 2) on any reader, panel, G3 or audit answer, decision line
  or `panel.json` another model or run made; a leftover answer is never "already done". Exams that name none stay on 5.5
  and behave as before. A change of generation is a change of configuration: it needs its own new exam.
- **G3:** `checker.py decide` (holds at G3), `checker.py third prepare --dir <run> --option sonnet|method|both`,
  `wave.py <run>/third/jobs.tsv --out <run>/third/wave`, `decide` again. A bill the panel decided takes
  `--panel-option` (or `opus`), refused when it repeats one of that bill's panel deciders.
- **Panel:** deciders Sonnet blind + the method (`panel prepare` twice: deciders' jobs, then the judges'); the judge
  stays Opus x2 in opposite orders; a decider that is G3's is refused.
- **Audit** (`audit_mode: claude-only` in `exam.json`): witnesses Sonnet blind x2 (reader 1's and reader 2's prompt),
  the method and the mechanical quote check; judge Opus x2 in opposite orders; tiebreak a third Opus read with the
  witnesses rotated (`spot audit tiebreak` writes `audit/tiebreak-jobs.tsv`). A bill's own G3 identity never witnesses
  it. `prepare` writes `audit/jobs.tsv`: run it, prepare again for the judges, then `load`; score-order is unchanged.
- **What it cannot catch:** a misreading every Claude model shares. Only the mechanical checks and Chris's original
  answers are free of it. The bars do not move.

## The switch

`apply` settles only when the topic profile says `"bill_readers_calibrated": true`. That is Chris's switch; no tool
sets it. Until then the checker is record-only: run `decide`, then `spot seal` before the stop-1 sheet goes out, and
Chris's answers score the checker for free (stratum `before-switch`). `bill_readers.py settle` is retired, so the
switch cannot open a path that skips G1 to G3.

## Reversing a decision

`checker.py reverse` re-runs G1 on every checker-settled row; a conflict reopens it (`bill_table.py reopen`: flag
back, people held, history kept). It runs by itself at the start of every `decide` (not a `--leave-out` replay) and
at the end of every `apply`, so a ruling changed by any route (the rulings tool or a hand edit) or a Chris settle is
caught by the next run, which decides the reopened bill in the same pass; run it by hand to catch it sooner. A
sampled bill keeps its first seal when reopened; if a later run applies another answer, that answer is sealed beside
it (`reseal`) and the bill scores right only when every applied answer is right. A settle refused after its seal
voids the seal (`seal-void`; the copy moves to `sealed-void/`).
When Chris changes the rung of a checker-settled bill, `bill_table.py settle` logs it in `reader-overturns.tsv` and
files a step lesson, as for readers ([bill-reader-learning.md](bill-reader-learning.md) step 1).

## The proof

- **Replay** (`checker.py replay prepare | exam | decide | score`): Chris's past answers, each bill's own answer
  hidden (its pre-stop-1 row, its state section left out, a ruling line naming only it dropped, its backers uncoded
  for G2, itself out of the precedent index). `exam` writes the bar once, before any model step: applied precision
  ≥ 95%, held ≤ 25%, ≥ 30 applied; the clean stratum is printed apart. Run folder:
  `.planning/research/bill-reader-calibration/checker-replay/`.
- **Audit** (`checker.py spot audit prepare | load | tiebreak`, then `spot score`; spec 2026-12-17): 1 in 10 applied
  decisions, chosen by `sha256(seed + bill)` and sealed before apply in `shadow/<topic>-checker/`, are re-decided
  blind by three outside vendors (never G3's) and a judge read twice in opposite orders; decided only when both reads
  and identical-text bills agree. No bill goes to Chris. Verdict at 20 audited: pass at 19.
  - **The judge never decided the bill** (2026-12-21, D66; charter: no company both decides and checks or audits the
    same bill). It is an outside model through OpenRouter, picked per bill from `exam.json` `audit_judges`
    (`AUDIT_JUDGE_MODELS`: `openai/gpt-6.2-sol`, `x-ai/grok-4.7`, `z-ai/glm-5.3`): the first company that is not the
    readers' (Anthropic), a panel decider, the panel judge (Anthropic) or G3's. The next such company is the tiebreak
    judge. The audit refuses, naming the bill, when either is missing, and refuses an exam that names no judge (one
    written before 2026-12-21 was judged by Opus): start a new `--spot-root`.
  - **A split keeps its place.** An unsettled audit (the reads disagree, or an identical-text bill does) gets exactly
    one tiebreak read (`spot audit tiebreak`). It is settled when the tiebreak matches one of the two reads; otherwise
    it counts as NOT right. Until its tiebreak is read it waits in its place, and no verdict is recorded past it.
  - **The first 20 are counted in run order, per route** (`spot order`, then `spot score-order`). The tool draws the
    order; it never takes a hand-made one. `spot order --seed <n> --dir <run dir>` writes the seed into `exam.json`
    before the folder holds any seal; each `spot order --bills <file> --dir <run dir>` then appends a part ordered by
    `sha256(seed + bill)`, before its decide. A bill already decided in the run folder, already placed or already
    sealed is refused, and apply and `spot seal` refuse to seal a bill with no place (it stays flagged).
    `score-order` counts the readers and the panel apart, gives record-only (`before-switch`) seals a verdict, prints
    every place, writes `order-score.tsv`, and feeds `answered*.tsv` and `misses.tsv`, so two misses brake the route.
    - A bill of the order not sealed yet waits in its place (not decided yet: on both routes; panel answer still to
      come: on the panel route; applied and sampled: on its route). It takes no place when its run records it held,
      a text fault, not sent, never sampled (`sampled` false, set by decide: after the switch 9 in 10; before it,
      decide samples every bill, as `spot seal` seals every one) or refused at apply for having no place in the
      order. A refused seal or settle keeps waiting: the next apply seals it in its place. One that can never succeed
      waits for good (apply prints NO VERDICT for it on every run): re-decide it or record it held to free its place.
      A bill settled by hand after such a refusal is freed by the next decide (a `not-sent` row replaces its row). Apply writes its own
      holds (the impact re-check) back into `decisions.jsonl`; decide writes a held `not-sent` row for every bill of
      the order this table holds and does not send (left for the runner, not flagged). Because record-only
      decisions are all sampled, applying them after the switch seals every applied bill (more audits; the score
      is still right); deciding again after the switch restores 1 in 10.
    - `spot order` places only bills a bill table holds, and writes `spot-root.json` into each run folder it
      registers; decide, apply and `spot seal` there refuse to run unless `--spot-root` names that spot folder, and
      `spot seal-held` unless `--spot-root` names a held-audit folder of its own.
    - A part's run folders are append-only (`spot order --add-dir <run dir> --part <n>`); the latest folder's
      decision of a bill counts.
    - A sealed bill not yet audited, or unsettled with no tiebreak, waits too. No verdict is recorded past a waiting
      place. When the first 20 places of a recorded verdict change later, the verdict is voided in the ledger
      (`order-verdict-void`: it stops counting, also for the panel's sampling), the run is still scored and braked,
      and the command exits 2; that route gets no verdict in the folder: start a new `--spot-root`.
    - In an ordered folder `spot score` is refused and the panel's sampling reads the panel route's `order-verdict`.
  - **Judge reads are checked.** Every judge file, and every earlier try in it, must name its model, and that model
    must be the bill's judge (tiebreak judge for `tiebreak.json`); a try that failed (an error) answered nothing and is
    not checked. An answer of `ask-chris` or `cannot-read` is a
    failed read: asked at most twice more, every try kept; after three, the read counts as no answer. Identical-text
    twins of a bill the tiebreak settled are compared when the score is taken, and only a bill's first tiebreak counts.
- **Canaries** (`checker.py canary pool | add | decide [--tamper] | score`): one known-answer bill per 10 live bills,
  hidden by the replay's leave-one-out in `<run>/canary/`, never applied; a tampered copy with every copy of the
  deciding fact cut must be held or answered differently (confirm the fact is gone before scoring a tamper; the tool
  refuses a cut that leaves any 6-word run of it). Bars: 95% right at 20, 90% of tampers at 20.
- **Brake:** 2 audit disagreements or 2 canary misses in the last 20 hold every `apply` until each has a lesson and a
  fix commit (`spot fixed --bill <id> --lesson <file> --commit <sha>`).

## Costs

Say the tokens before every model step (memory `cost-in-tokens`). Claude only (plan guesses, printed by each
`prepare`): Sonnet blind ~30,000 a read, the fact-question method ~60,000 (Opus), an Opus judge read ~150,000. Readers ≈ 128,000 tokens a bill (two Opus agents,
exam of 53); the third model ≈ 30,000 at most, paid only for bills that passed G0 to G2. `decide` prints both. Audit: ~$0.15 of outside models and two outside judge reads a bill (OpenRouter; not measured yet, plan guess ~$0.20), plus one tiebreak read an unsettled bill; canaries add ~600,000 per 10 live bills.
