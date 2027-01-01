---
name: season-topic-prep
description: "Prepare one compass topic for the next season, from audit to an applied Season revision: measure the seat rate, classify every blank, pick the Source or Wording path, run Stages 0–4 (census with gate pre-screen, frozen test set, blind drafts, seatability test with the adversarial check, revision package), save every source to the shared store, and post each stage's status to the topic's Monday Story; then Stage 5, code everyone the topic applies to with an early check on the rungs. For local topics, Stage L first checks each city council's inventory through eight gates. Triggers on: 'prep a topic', 'season prep', 'topic prep', 'topic audit', 'seat rate', 'Stage 0a', 'Stage 0', 'Stage 1', 'Stage 2', 'Stage 3', 'Stage 4', 'Stage 0–4', 'Stage 5', 'code everyone', 'Stage L', 'local inventory'."
argument-hint: "<topic_key> [stage]"
---

# /season-topic-prep — prepare one compass topic for the next season

## Purpose

Every compass topic must be prepared before a new season goes live, so that it follows the rulebook (L1–L10, T1–T6) and the codebook **and seats as many politicians as the evidence honestly allows**. Some topics now seat only about 20% of the people researched, and a topic that seats that few is failing even when every blank is correct. Raise the rate in three ways only, never by lowering the evidence standard: find more sources for the same people, combine sources (codebook E2 joint evidence), and adjust the rungs where the wording itself blocks seats. From Season 3 on the order is audit → research at scale → find where people get stuck → fix → push live, because Season 2 changed wording first and learned too late that small changes would have seated many more people. This skill runs that order for one topic, from audit to an applied Season revision, so you never need to ask why the topic is being prepared.

## When to use

- The runner names a topic to prepare, audit or fix, or asks for its seat rate.
- The runner names a stage (0a, 0, 1, 2, 3, 4) of a topic already in progress. Read that topic's research folder
  and its latest Monday update, then continue from the first stage whose output file is missing.

The design and its reasons: `docs/superpowers/specs/2026-10-20-season-topic-prep-skill-design.md`.

**This file is the card: the stage order, the rules for every stage, and which reference file to Read when
each stage starts.** 🔴 The full text of each stage is in `reference/` (links below). Read a stage's file when that
stage starts, never before, and do not work a stage from this card alone.

## Before every stage

1. Read your role's sheet in [sheets/](sheets/) (`census.md`, `drafter.md`, `validator.md`, `desk.md`, `researcher.md`): it is generated from the rulings store. For any other question run `npm run rulings --prefix backend -- find "<question>"`. [RULINGS.md](RULINGS.md) stays the full reference: read the parts your stage needs, not the whole file. A blind drafter never reads it: it reads `sheets/drafter-rulebook.md` (the same page without the rulings that name an instrument). A ruling there is applied, not
   re-argued. When a step cites a ruling by name (RULINGS.md "…"), read that entry. A Stage 5 coder reads only its sheet.
2. Read the codebook `docs/codebook/stance-and-quote-codebook.md`. It wins over this skill. Record its version in the stage's output file.
3. The rulebook as **ruled** is the tables in `docs/superpowers/specs/2026-10-07-season3-ladder-evaluation.md`
   ("Rulebook rulings" for L1–L10, "Evidence rules, seatability test" for E1, E2 and T1–T6). Read those first.
   `docs/superpowers/specs/2026-10-07-season3-design.md` §2–§4 is the **proposal** they ruled on: where the two
   differ, the ruling wins (for example L10 is five rungs always, with no fewer-rung exception, and E1 lets a
   co-sponsorship seat a chair alone). T4 is replaced by the adversarial check
   ([ADVERSARIAL-CHECK.md](ADVERSARIAL-CHECK.md)).

## Hard rules

- 🔴 **Draft-season rows are written and approved without a per-batch yes only when the matching check set holds**
  (`auto_yes.py`; ruling `process.draft-writes-free`, which is also the off switch). The open season, revision rows,
  migrations and merges each still need the runner's explicit yes, as does any other database write. Read-only `SELECT`s are fine. Never print `DATABASE_URL`.
- Never seat by presuming what a source does not say. An absence read into silence is not evidence. A blank spoke
  is correct.
- An item used to write a ladder never counts toward that ladder's test (exposure). List it in `EXCLUDE.txt`.
- Never ask the runner to read a whole bill. Ask about one quoted sentence (see "How to ask for a ruling").
- No party names and no partisan colours.
- Fetching manners: one item at a time for meeting and bill portals; no scripted bulk requests and no loops;
  respect robots and terms.
- 🔴 **A state or federal bill's text comes from one command, never a page fetch or a `curl`:**
  `npm run bill-text --prefix backend -- get <bill> --out <abs dir>` ([SOURCE-STORE.md](SOURCE-STORE.md) "Bill texts").
  It reads our saved copy first and saves what it downloads, so the next topic makes no request.
- **For any other page or document** (a news story, a campaign page, an ordinance, minutes): `npm run page --prefix backend --
  save --url "<address>" --topic <key> --people "<ids>"` (or `--nobody`). It asks the robots file, fetches the page once, keeps it
  with its address and date, sends it to the store every topic reads, and prints the text file to read (`pdftoppm` the kept PDF
  for strike-through). Never a `curl` of your own: a page saved without its address is lost to everyone else. Rules:
  [SOURCE-STORE.md](SOURCE-STORE.md) "Web pages". A blocked portal is a gap, never
  "none". Record it in the store's `dead-ends.jsonl`.
- 🔴 **Bill sessions stay packed; never unpack, copy or download one for a scan.** They are read in memory at the old folder paths
  (`<stage5>/legiscan/ds/<ST>-<id>`), so an empty path there is normal and never means "no votes". `ls`, `grep`, `find` and `jq` do
  not see them: use the tools, or Python with the `bill_sessions` line at its top ([SOURCE-STORE.md](SOURCE-STORE.md) "Working files of a closed topic").
  Only to look at one session by hand: `npm run session -- session <ST>-<id>`, and `npm run session -- tidy --go` when done.
  Work in a copy of the repo that holds the newest `origin/master`: older tools fill the disk.
- **Dry mode** (research only, or a test run of this skill) stops at Stage 4 yes #1, before the slot reservation.
  Write the source store as a staging copy (`--root <research folder>/<stage>/store-staging`), merged later with
  `source-store -- merge` (reference/settings-and-commands.md).
- 🔴 **Keep files that name people or instruments out of the session scratchpad.** A subagent's scratchpad is the
  session's scratchpad, so a blind drafter that writes a helper there "touches" those files and is void. Keep
  named working files in the research folder.
- 🔴 **Before creating any research folder, look for an existing trail** and never start a second trail for a topic
  ([reference/settings-and-commands.md](reference/settings-and-commands.md)). 🔴 Every file path passed to a
  CLI (`npm run <name> --prefix backend`) must be absolute. Repo changes go through your own worktree, a
  branch and a PR, committed with an explicit pathspec.

## Settings and commands

Read [reference/settings-and-commands.md](reference/settings-and-commands.md) at the first stage of each session:
settings, research folder, source store, migration slots, every command (`npm run topic:seat-rate` and the rest) and
the `gates.tsv` columns.

**`rows.tsv` columns** (tab-separated, this header exactly): `politician_id`, `office_id`, `level`, `value`,
`blank_reason`, `blank_class`, `record_kind`, `gate`. `level` is federal, state, local, judicial or school.
`value` is empty, 0 (blank) or 1–5 (halves allowed). `blank_class` is `source-gap`, `gate`, `wording`, `no-lever`,
`off-question` or `nay-only` (Stage 0a step 3). `record_kind` is `vote-yes`, `vote-no`, `sponsor`, `author`,
`own-words` or `none`; it describes the person's **on-question** record, so a Yea on a question this ladder no
longer asks is `none` (ruling, RULINGS.md "Off-question records"). `gate` is empty or one of
`multi-subject`, `consent`, `higher-law-duty`, `near-unanimous`, `off-version-sponsor`, `pre-seating`,
`study-directive`.

## Stages — read the file when the stage starts

| Stage | Read | 🛑 Chris's stops (list items; look the rulings up first) |
|---|---|---|
| Exploring a subject that is not a topic yet: keep, merge or drop | [reference/new-topic.md](reference/new-topic.md) | keep, merge or drop; the ladder wording; an act that fits two topics |
| Path decision, 0a audit and diagnose, splitting or merging a topic | [reference/stage0a-audit.md](reference/stage0a-audit.md) | the season decision (keep, change, retire); a path the table does not decide; a split or merge |
| Source path (instead of Stages 1–4) | [reference/source-path.md](reference/source-path.md) | a wording problem after draft rows exist |
| 0 census, with a gate pre-screen | [reference/stage0-census.md](reference/stage0-census.md) | an unsettled ruling |
| 1 frozen test set; 2 blind drafts | [reference/stage1-2-test-set-and-drafts.md](reference/stage1-2-test-set-and-drafts.md) | an unsettled judgment call; an open question |
| Before the owner sees a new or changed rung: the wording test on clean readers | [reference/ladder-wording-test.md](reference/ladder-wording-test.md) | the ladder wording |
| 3 seatability test and adversarial check | [reference/stage3-seatability.md](reference/stage3-seatability.md) | no draft passes every bar; an unsettled ruling or dispute |
| Before any bill-table rung change (a ruling, a rung review, a reader or desk finding): the impact check, then its learning step after the re-code | [reference/rule-impact.md](reference/rule-impact.md) | each warning sign, before the change is applied |
| A head session planning work in chunks for subagents (a charter from the owner) | [reference/head-session.md](reference/head-session.md) | the charter's own list only |
| End of every stage: Monday step, then tracker step. Last: the lessons step and the scorecard row | [reference/monday-and-tracker.md](reference/monday-and-tracker.md), [reference/lessons-and-scorecard.md](reference/lessons-and-scorecard.md) | — |

## Local topics (city councils and mayors)

- Each city first passes Stage L, the local inventory, once: follow [LOCAL.md](LOCAL.md). The local rulings
  LR1–LR9 are in [RULINGS.md](RULINGS.md) "Local rulings".
- 🔴 Stage 0 refuses a city without a passing, non-stale trust file:
  `npm run local:trust --prefix backend -- --check --city <abs dir> --topics <abs topics.json> --codebook <abs docs/codebook/local-inventory-tagging.md>`
  must exit 0.
- The census for a local topic comes from `npm run local:census`, over the trusted cities only (LOCAL.md "How
  Stage L feeds Stages 0–5").
- 🔴 The tagging codebook (`docs/codebook/local-inventory-tagging.md`) and the `local-inventory/` research folder
  go on every drafter's forbidden list.

## Stage 4 — revision package and apply

Follow [STAGE4-RECIPE.md](STAGE4-RECIPE.md) and [templates/stage4-revision.sql](templates/stage4-revision.sql).
It writes `stage4/README.md` (package, approvals owed, progress log) and `stage4/revision.md`.

🛑 Stops, each a separate yes: the package (text, rung map, rationale, public note, annex lines, Stage 5 triage
sentences); applying the migration on production; merging the PR. Then re-audit the carried seats (recipe step 9;
one that does not plainly carry is a one-person case), propose RULINGS.md lines for any ruling that generalises
(same PR), and 📋 Monday step with stage `done` and the revision id.

## Stage 5 — code everyone

After Stage 4, follow [STAGE5.md](STAGE5.md): build the roster of everyone the topic applies to, pre-fill from the
roll calls on file, one search round per person (own words for everyone), code from the saved findings, and stop at the
early check after federal and two or three contrasting states. 🔴 No database write before the early check passes;
then `desk.py write --auto` writes each batch when its check sets hold.

The last step of every topic is STAGE5.md "Closing a topic": nobody missing, pages stored, then its files off the Mac.

## Who runs the steps: a slim head and one fresh session per step

Chris Andrews, 2026-12-26: "a slim session head that just keeps going until it absolutely needs me, which is usually just
reserved for rung wording changes … it can start a new sub session for each new step."

- A topic's open steps stand in `.planning/todos/<topic>-NEXT.md` in the workspace root (`N. [ ] **Short plain name.**`).
- 🔴 Write a step's bold name as if it were public: the Season 3 tracker shows it to the whole organization. It says in
  short, plain words what the step does, in under 110 characters, with no names of people (officials or staff, Chris
  too), no rung wording, batch names, step numbers, file names, paths or links; those go after the bold part. If the
  step's scope changes, update its name. The tracker's filter hides some of these, but it does not catch people's names.
- 🔴 A head session that is handed such a file does not do the steps in the chat, and never hands the next one back to Chris.
  It checks that no runner is on the topic (`.planning/runs/<topic>/lock`) and no `STOP` file is there, then starts
  `.planning/tools/run-topic-steps.py <topic>` detached (its own process session, output to a file). The runner opens a
  fresh session for each step, changes login at a usage limit, and stops only for a `NEEDS CHRIS:` line or when done.
- 🔴 Never edit a step that a session is working on: it read the step at its start and will not see the change. Add a new step.
- Only a rung wording change, or something voters see, is a question for Chris. Everything else: decide, log, go on.
- Record what a step taught in the same session: the topic's own facts in its NEXT file and TRAIL, and anything true for
  every topic here, as a lesson (`npm run lessons -- add`) and as a change to the rule or tool it concerns.

## The list

What waits on Chris is one list, `npm run waiting --prefix backend`; nothing waits in a chat. File an item with
`scripts/stage5/waiting.py add` (write and reader tools file their own) and carry on with work that does not
depend on it. Answers: a proposal, `rulings answer`; a `bill-split`, `bill_table.py settle --answer "<his words>" --by
"<Chris …>"`; a one-person group, `one_person.py recode` once its ruling is active; `batch-held` or `fault`, fix the
cause, re-run the step, then `waiting.py close` (the desk closes only a batch's own items, on approval); a hand-check `row-held`, first STAGE5.md section 9 "First, try the page yourself", then `--hand-checked` or Chris's `--unverifiable-blank`; a `question` or `decision`,
his words, then `waiting.py close`. A topic with a blocking item searches but does not code or write.

## How to ask for a ruling

One plain question per ruling, each with a recommendation. Never a batch of options with no view.

> **Q3 — Does a separate part on colleges make the bill multi-subject?**
> The bill's section 4 says: "…" (one quoted sentence). In plain words: it sets rules for colleges, not schools.
> Reading A: it is a separate subject, so the vote cannot seat. Reading B: it is part of the same subject.
> **Recommend A**, because … . Cost: 6 rows stay blank.

**Look up before you ask.** Run `npm run rulings --prefix backend -- find "<the question in plain words>" --topic <topic> --stage <stage> --kind <kind>`.
If a ruling settles it, apply it and cite its id in your output. Do not ask.

If none does, write the question down as a proposal:

```
npm run rulings --prefix backend -- propose --id <short-id> --question "…" --kind <kind> --topic <topic|all> \
  --quote "…" --reading "A: …" --reading "B: …" --recommend "…" --cost "…" \
  --searched "<the find you ran>" --nearest "<id>:<why it does not settle this>" --names-people <true|false> --names-instruments <true|false>
```

Give `--nearest none` only when the search found nothing close. A proposal never seats or blanks anyone until its
status is `active`. Write it, then add it to the list (an open proposal is listed by itself) and carry on with work
that does not depend on it. Record Chris's answer with the tool, never by editing `RULINGS.md`:

```
npm run rulings --prefix backend -- answer <id> --accept|--refuse|--already <ruling-id> \
  --by "Chris Andrews" --words "<his words>" --section <section> [--roles drafter,coder --coder-line "…"] [--takes-effect-with <revision>]
```

`--by` is exactly `Chris Andrews` or `Chris Cantrell`; `--already <ruling-id>` closes it when Chris says it was
already ruled. After an accept, run `npm run rulings --prefix backend -- build`, commit the ruling file and
`RULINGS.md` in the same PR, and rebuild the coder sheet of every Stage 5 folder it applies to (`build --coder-sheet
<stage5 folder> --topic <key>`): coders read only that sheet. A proposal that names a person is never committed. Note
the answer in the stage file's "Rulings" section.
