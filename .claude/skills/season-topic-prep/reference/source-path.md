# season-topic-prep — Source path

> Reference file for `/season-topic-prep` (the card is `../SKILL.md`). Read it when Stage 0a picks the Source path.
> Links are relative to the skill folder, so they start with `../`.

## Source path (instead of Stages 1–4)

1. Read the store first (as Stage 0, step 1). For each source-gap row, collect the missing record or the person's
   own words with collectors briefed from [templates/BRIEF-census-local.md](../templates/BRIEF-census-local.md) or [templates/BRIEF-census-state.md](../templates/BRIEF-census-state.md), aimed at the named
   people. **Save every source to the store.**
2. Look for joint evidence (codebook V4.2, E2): independent sources that together meet every clause of one rung.
3. Hand coding to the research-stances pipeline with `--season draft`, against the topic's current Season 3 pin,
   only once Stage 0a chose the Source path (rows written now pin that revision for the season). No yes per batch:
   save `gate-output-final.txt` (stance-gate), `verify-dry-run.txt` (the verifier without `--apply`) and
   `audit-output.txt` (`audit-chair-evidence.mjs --csv … 2>&1`) in the batch, run `auto_yes.py check source-batch
   <batch>`, then `verify-stance-research.ts --dir <batch> --season draft --apply --auto <batch>/auto-yes-source-batch.json
   --editor-id <the automatic writer's id>`. A failed check is a `batch-held` item. 🛑 A wording problem after draft
   rows exist is a ladder proposal: withdraw them (so the topic can be re-pinned) or defer the rewording.
4. Rows go through the existing review queue. Re-measure with `topic:seat-rate --season draft --research …`.
5. 📋 Monday step (stage `done`, or `0a` again if a wording problem showed up).
