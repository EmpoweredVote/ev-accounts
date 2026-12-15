# season-topic-prep — Path decision, Stage 0a, splitting or merging

> Reference file for `/season-topic-prep` (the card is `../SKILL.md`). Read it when Stage 0a starts, or when a split or merge comes up.
> Links are relative to the skill folder, so they start with `../`.

🛑 marks Chris's ladder decisions: each is a proposal or a `decision` list item (SKILL.md "The list") that blocks
the topic's coding and writes.

## Every topic, every season: keep, change or retire

Stage 0a audits **every** topic at the start of each season and ends with one 🛑 recommendation in `diagnosis.md`:
**keep** (seat rate, blank classes and restructure check all clear), **change** (the path below) or **retire**. All
keep recommendations go in one item in the research root's list (`waiting.py add --research <research root> --kind
decision --topic all --short season-<n>-keep --blocks none`, an audit line per topic); change, retire and a path
ruling are one item each, in the topic's own list (`--research <research>/s3-prep-<key> --blocks topic`).
Write Chris's answer to `<research>/s3-prep-<key>/season-<n>-decision.json` (`{"decision", "by", "at", "words",
"audit"}`), then `waiting.py close`. A **kept** topic skips Stages 1–4: its Stage 5 roster is new people only (minus
everyone with an outcome on this topic in an earlier season, as the federal set-up does), with no early check; a
doesn't-fit share over the early check's bar adds a `decision` item that reopens it.

## The path decision (Stage 0a decides it)

Read the rows **in this order**; the first that applies decides.

| # | What Stage 0a finds | Path |
|---|---|---|
| 1 | The rungs mix two objects that real laws regulate apart (the restructure check, step 7) | 🛑 Keep the topic, or split or merge it. A split follows "Splitting or merging a topic" below. |
| 2 | A **real** lint hit (one that survives the reading in step 5) on a rung that holds seats or would hold the commonest record | **Wording path**: full Stages 0–4, whatever the blank split. A real hit on an empty rung only: note it and go on to row 3. |
| 3 | Many `off-question` blanks (a quarter or more of the classified blanks) | 🛑 A question-scope ruling: keep the question (those rows stay blank) or widen it (a material rewrite, Wording path). |
| 4 | Most blanks are **wording** | **Wording path**: full Stages 0–4. |
| 5 | Most blanks are **gates** | Run the Stage 0 census first, to find gate-free records (action-item votes, divided roll calls). No wording work before it. Then re-measure with the census rows classified: if wording blanks now hold the majority, continue on the **Wording path** (Stage 1 on); otherwise take the **Source path**. |
| 6 | Most blanks are **source gaps** | **Source path**: targeted collection plus joint evidence, then re-measure. No rewording. |
| 7 | The topic has no history | Wording path's census, to get a baseline. |

"Most" means one class holds more than half of the classified blanks; `nay-only` and `off-question` rows count in
the total but are never the majority a path is chosen for (no collection and no rung change on this question seats
them). "Lint fails" always means a real hit after reading, never a raw hit. When no row decides, or the result is
otherwise unclear, 🛑 **the path is Chris's ruling** (one question, with your recommendation).

## Stage 0a — audit and diagnose

1. Read the served revision in the open and the draft season, and every existing row for the topic:
   `inform.politician_answers`, `politician_context`, `stance_research_review`, `stance_coder_labels`, gold labels.
   The served rung text is `inform.compass_stance_revisions` joined on the season's
   `season_questions.topic_revision_id` (`topic:ladder-lint` prints it); `inform.compass_stances` still holds
   Season 1's text, so never read the ladder from there. Run the queries with `npm run db:ro`.
   - **Coder labels with no answer row** (shadow runs) are lever evidence: report them by kind in `diagnosis.md`,
     not `rows.tsv`; their people are exposure candidates (`EXCLUDE.txt`).
   - **List every instrument the live ladder or its annex names.** Their records are exposed (RULINGS.md
     "Exposure"), so the census knows before it spends fetches on them.
2. Measure the seat rate now: `npm run topic:seat-rate --prefix backend -- --topic <key> --season open`, then
   `--season draft`. Note overall, per level and per rung. The tool drops answers with no current office ("no
   current office: N", listed in `rows.skipped.tsv`): report them apart in `diagnosis.md`.
3. Classify **every** blank into one class: **source gap** (no evidence, or the deciding text was never fetched);
   **gate** (consent agenda, near-unanimous, higher-law duty, multi-subject, off-version sponsor, pre-seating);
   **wording** (compound-partial, absence or degree clause, a Yea or sponsorship that shows a side but no rung,
   nested rungs); **no lever** (the level cannot act; own words only); **off-question** (a real own act or own
   words on a question this ladder no longer asks, codebook V2 `adjacent` or `off`); **nay-only** (the only
   on-question record is a No vote, or a pause or keep vote no rung states: it shows a side for ever, so no
   wording change seats it; `record_kind` = `vote-no`). Write `stage0a/rows.tsv`. Start it with
   `npm run topic:seat-rate --prefix backend -- --topic <key> --season open --rows-out <absolute path>/stage0a/rows.tsv`
   (`--season draft` when the draft season holds the rows you classify). It pre-fills `blank_class` where a stored
   reason maps (`direction-only` never does: read the record and choose `wording` or `nay-only`). Fill `blank_class`,
   `record_kind` and `gate` by hand for every row; copy the untouched starter to `rows.starter.tsv` first. A row
   blanked by a repair migration has its reason in `rows.reasons.tsv` (from `politician_context.reasoning`).
   - Names and notes go in sidecars (`rows.reasons.tsv`, `rows.skipped.tsv`, your `row-notes.tsv`), forbidden to
     drafters like `rows.tsv`.
4. Re-run the seat rate with `--research <absolute path to stage0a>` for the class breakdown and the affirmative
   rate (T1 definition). When the report says fewer than 10 rows are affirmative, make the overall rate the headline.
   **Then check every seated row** against every clause of its rung (codebook V4.2): a seat that rests on one of a
   rung's two clauses is at risk in the adversarial check. Count the seats at risk; they are losses a rung change
   could protect, and they decide whether the Source path's freeze of the rungs is safe.
5. Lint the current rungs: `npm run topic:ladder-lint --prefix backend -- --topic <key> --season draft` (and
   `--season open` if the pins differ). Read each raw hit against L1–L10 and the T6
   stated-act rule. Known false positives: a "without" that names who a fallback is for ("voters without one"),
   an "every <object>" that is the object itself, an "and" inside one object list. Also compare each rung with the
   annex's operative clauses: a rung that states two or more of them is an L6 check by hand.
   Read the topic's Season 2 annex lines on single-subject too: a line such as "an omnibus election bill that
   includes an ID clause → multi-subject" predates codebook 0.5, under which a bill is multi-subject only when a part
   is evidence for **another served topic**. Flag such a line for the Season 3 annex before the census pre-screen,
   because it decides the commonest state records (as CA_0318 did).
6. Pick the path (the table above, in order). Write `stage0a/diagnosis.md`: headline first, counts, the seats at
   risk, the losses a rung change could recover, the path and why. Describe losses by kind; name no person and no
   instrument (a Stage 2 drafter may read this file). Names go in the sidecars; a ruling question may name them.
7. **Restructure check.** Do the rungs mix two objects that real laws regulate apart (for example ID to vote and
   proof to register)? Count the people with records on each and on both. If many records sit on one object only,
   say so in the diagnosis; it is path row 1.
8. 🛑 Path ruling, only when the table does not decide; the season decision (above). 📋 Monday step.
9. Once the path is decided, add one line on its own to `diagnosis.md`:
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
