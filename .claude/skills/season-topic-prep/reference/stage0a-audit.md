# season-topic-prep — Path decision, Stage 0a, splitting or merging

> Reference file for `/season-topic-prep` (the card is `../SKILL.md`). Read it when Stage 0a starts, or when a split or merge comes up.
> Moved here word for word from the old single-file SKILL.md (2026-12-03); rules unchanged. Links are relative to the skill folder, so they start with `../`.

## The path decision (Stage 0a decides it)

Read the rows **in this order**; the first that applies decides.

| # | What Stage 0a finds | Path |
|---|---|---|
| 1 | The rungs mix two objects that real laws regulate apart (the restructure check, step 7) | 🛑 Ask the runner: keep the topic, or split or merge it. A split follows "Splitting or merging a topic" below. |
| 2 | A **real** lint hit (one that survives the reading in step 5) on a rung that holds seats or would hold the commonest record | **Wording path**: full Stages 0–4, whatever the blank split. A real hit on an empty rung only: note it and go on to row 3. |
| 3 | Many `off-question` blanks (a quarter or more of the classified blanks) | 🛑 Ask the runner for a question-scope ruling: keep the question (those rows stay blank) or widen it (a material rewrite, Wording path). |
| 4 | Most blanks are **wording** | **Wording path**: full Stages 0–4. |
| 5 | Most blanks are **gates** | Run the Stage 0 census first, to find gate-free records (action-item votes, divided roll calls). No wording work before it. Then re-measure with the census rows classified: if wording blanks now hold the majority, continue on the **Wording path** (Stage 1 on); otherwise take the **Source path**. |
| 6 | Most blanks are **source gaps** | **Source path**: targeted collection plus joint evidence, then re-measure. No rewording. |
| 7 | The topic has no history | Wording path's census, to get a baseline. |

"Most" means one class holds more than half of the classified blanks; `nay-only` and `off-question` rows count in
the total but are never the majority a path is chosen for (no collection and no rung change on this question seats
them). "Lint fails" always means a real hit after reading, never a raw hit. When no row decides, or the result is
otherwise unclear, 🛑 **ask the runner to rule the path** (one question, with your recommendation).

## Stage 0a — audit and diagnose

1. Read the served revision in the open and the draft season, and every existing row for the topic:
   `inform.politician_answers`, `politician_context`, `stance_research_review`, `stance_coder_labels`, gold labels.
   The served rung text is `inform.compass_stance_revisions` joined on the season's
   `season_questions.topic_revision_id` (`topic:ladder-lint` prints it); `inform.compass_stances` still holds
   Season 1's text, so never read the ladder from there. Run the queries with `npm run db:ro`.
   - **Coder labels with no answer row** (shadow runs) are lever evidence: report them in `diagnosis.md` by kind,
     never in `rows.tsv`, and list the people as exposure candidates for Stage 1 (`EXCLUDE.txt`).
   - **List every instrument the live ladder or its annex names.** Their records are exposed (RULINGS.md
     "Exposure"), so the census knows before it spends fetches on them.
2. Measure the seat rate now: `npm run topic:seat-rate --prefix backend -- --topic <key> --season open`, then
   `--season draft`. Note overall, per level and per rung. Answers whose politician holds no current office
   (candidates, former holders the compass still shows) are dropped from the rate with one line ("no current
   office: N"); `--rows-out` lists them in `rows.skipped.tsv`. Report them apart in `diagnosis.md` (for example
   "109 answers, 9 with no current office, 7 seats").
3. Classify **every** blank into one class: **source gap** (no evidence, or the deciding text was never fetched);
   **gate** (consent agenda, near-unanimous, higher-law duty, multi-subject, off-version sponsor, pre-seating);
   **wording** (compound-partial, absence or degree clause, a Yea or sponsorship that shows a side but no rung,
   nested rungs); **no lever** (the level cannot act; own words only); **off-question** (a real own act or own
   words on a question this ladder no longer asks, codebook V2 `adjacent` or `off`); **nay-only** (the only
   on-question record is a No vote, or a pause or keep vote no rung states: it shows a side for ever, so no
   wording change seats it; `record_kind` = `vote-no`). Write `stage0a/rows.tsv`. Start it with
   `npm run topic:seat-rate --prefix backend -- --topic <key> --season open --rows-out <absolute path>/stage0a/rows.tsv`
   (use `--season draft` instead when the draft season holds the rows you classify): one row per database answer,
   with `blank_class` filled from the stored blank reason where one maps (`direction-only` never does: read the
   record and choose `wording` or `nay-only`), `record_kind` = `none` and `gate` empty. Then fill `blank_class`,
   `record_kind` and `gate` by hand for every row. It refuses to overwrite an existing file; copy the untouched
   starter to `rows.starter.tsv` before you edit.
   - **Where the reason lives.** The stored reason comes from `stance_research_review`. Rows blanked by a repair
     migration have no review row: their reason is prose in `politician_context.reasoning`, and the earliest
     season's context row holds the original evidence. `--rows-out` writes both (first 300 characters) to
     `rows.reasons.tsv` beside `rows.tsv`.
   - Names and notes go in sidecars (`rows.reasons.tsv`, `rows.skipped.tsv`, a `row-notes.tsv` of your own). All of
     them are forbidden to drafters, like `rows.tsv`.
4. Re-run the seat rate with `--research <absolute path to stage0a>` for the class breakdown and the affirmative
   rate (T1 definition). When fewer than 10 rows are affirmative, the report says so: make the overall rate the
   headline and say why (with only seated rows affirmative, the affirmative rate reads 100% and means nothing).
   **Then check every seated row** against every clause of its rung (codebook V4.2): a seat that rests on one of a
   rung's two clauses is at risk in the adversarial check. Count the seats at risk; they are losses a rung change
   could protect, and they decide whether the Source path's freeze of the rungs is safe.
5. Lint the current rungs: `npm run topic:ladder-lint --prefix backend -- --topic <key> --season draft` (and
   `--season open` if the pins differ). Check L1–L10 and the T6 stated-act rule by reading. The lint prints raw
   hits; read each. Known false positives: a "without" that names who a fallback is for ("voters without one"),
   an "every <object>" that is the object itself, an "and" inside one object list. Also compare each rung with the
   annex's operative clauses: a rung that states two or more of them is an L6 check by hand, whatever the lint
   says.
   Read the topic's Season 2 annex lines on single-subject too: a line such as "an omnibus election bill that
   includes an ID clause → multi-subject" predates codebook 0.5, under which a bill is multi-subject only when a part
   is evidence for **another served topic**. Flag such a line for the Season 3 annex before the census pre-screen,
   because it decides the commonest state records (voting-rights CA_0318 replaced its line this way).
6. Pick the path (the table above, in order). Write `stage0a/diagnosis.md`: headline first, counts, the seats at
   risk, the losses a rung change could recover, the path and why. Describe losses by kind; name no person and no
   instrument, because a Stage 2 drafter may read this file. Names go in the sidecars, which are forbidden to
   drafters; a ruling question to the runner may name them, because the drafter never reads it.
7. **Restructure check.** Do the rungs mix two objects that real laws regulate apart (for example ID to vote and
   proof to register)? Count the people with records on each and on both. If many records sit on one object only,
   say so in the diagnosis; it is path row 1.
8. 🛑 Path ruling, only when the table does not decide. 📋 Monday step.
9. Once the path is decided (by the table or the ruling), add one line on its own to `diagnosis.md`:
   `Path: wording`, `Path: source` or `Path: census-first`. `next_step.py` reads it to pick the topic's next stage;
   after a census-first re-measure, change it to `wording` or `source`.

## Splitting or merging a topic

A split (or merge) is a runner's ruling, asked as one question with the restructure check's counts. Bring: the
people with records on each object and on both, the rungs each new topic would keep, and what moves. A split
reopens, for **each** new topic: its own Stage 0a–4; a reissued frozen set (items move to the topic whose object
they act on; an item on both is in both); the rulings that named the old topic (re-read each, re-ask any whose
scope changes); and the single-subject readings, because a law with operative parts on both new topics becomes
multi-subject for each while both are served. Write the comparison in `<stage>/split-analysis/`. Nothing in the
database changes until each new topic reaches its own Stage 4.
