# season-topic-prep — Stage 3 seatability test and adversarial check

> Reference file for `/season-topic-prep` (the card is `../SKILL.md`). Read it when Stage 3 starts.
> Moved here word for word from the old single-file SKILL.md (2026-12-03); rules unchanged. Links are relative to the skill folder, so they start with `../`.

## Stage 3 — seatability test and adversarial check

1. Verify the freeze: `shasum -a 256 -c` against `stage1/FROZEN.md`. Any mismatch stops the stage.
2. **Pre-register before any label** (`stage3/preregistration.json`, hashed): T3 pairs (10, among items that can
   seat), the validation sample, the winner and tie rule, default readings, variants, and the T1 unit rule:
   **pooled T1 counts each (person, record) once**, so a person in both the draw and an earlier season's stratum for
   the same record is one item. Note that items on one instrument share a chair, so the validation sample's
   agreement is item-weighted (16 items may be 13 instrument readings); say how many instrument readings it holds.
3. **Before scoring, list every instrument whose act is `unresolved`** (a section unread, a page blocked, a
   marked-up PDF whose strike-through the text extraction lost; render it with `pdftoppm` and read the image).
   Fetch or rule each first: a missing source can decide the winner. Record the first-pass and final scores both.
   Then the one-pass act checklist per instrument, with verbatim quotes. Map acts to every ladder × variant ×
   codebook version. Apply the gates.
4. Score: **T1** ≥ 60% of affirmative records, on ungated rows, at lever levels that acted (own words reported
   apart, no regression against the control); **T3** 10 of 10 pre-registered pairs; **T5** cost reported (seats and
   voter answers that move); **T6** 0 lint hits (or a written reason per hit). Write `stage3/rows.tsv` for the
   leading draft and check it with `topic:seat-rate --research-only <absolute path to stage3>`.
   **If no draft passes every bar**, report which bar fails and why, and 🛑 ask the runner: accept the leading draft
   with a written reason, or write a further draft from the Stage 3 lesson on the same frozen set (RULINGS.md "A
   third draft after Stage 3"; no new test set is needed).
5. Blind validation: separate validator subagents code the sample from the codebook, ladder, annex, the
   **pre-registered default readings** and the frozen texts only (ruling, RULINGS.md "Validators get the default
   readings"). Bar ≥ 95%. **Below 95%, stop:** find the checklist gap that explains the misses, fix it, re-code and
   re-validate. If one checklist entry does not explain the misses, run full holistic coding of the set instead of
   the checklist (spec §5.4), then validate again.
6. **Adversarial check** (replaces T4): follow [ADVERSARIAL-CHECK.md](../ADVERSARIAL-CHECK.md) with
   [templates/adversary-prompt.md](../templates/adversary-prompt.md). It writes `stage3/disputes.md` and
   `stage3/expert-queue.json`. Read every closure against the **winning draft's own annex lines** for that rung, and
   have a second subagent review the closed-attack table before Stage 3 passes.
   After every ruling that rewords a rung, check the axis name and poles against rungs 1 and 5 again.
7. Write `stage3/results.md`: a one-page summary first (table of T1, T3, T5, T6, validation; winner; rulings owed;
   disputes; the closed attacks with their one-line reasons), then method and detail.
8. 🛑 Each ruling and each dispute. **Stage 3 passes only when every dispute is ruled.** 📋 Monday step.
