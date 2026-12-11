# Stance-research skills that learn: precedents, lessons and a scorecard (project 1 of 4)

Date: 2026-12-11. Owner: Chris Andrews. Status: draft for approval.
Skills it changes: `.claude/skills/season-topic-prep/` (all stages, including Stage 5 and Stage L) and
`.claude/skills/research-stances/`.

## 1. Why

Chris wants the compass stance research to run on its own, with him coming in only when a rung decision has to
be made. Later, the whole season cycle (add topics, retire topics, code everyone) should run by itself every 3–6
months. That cannot happen while the skills ask him the same kinds of question again and again, and while what
one run learns is lost to the next.

This is project 1 of four, agreed 2026-12-11, in this order:

1. **Precedents and learning** (this document).
2. Running without Chris: free writes to the draft season, checks that pass on their own, questions that arrive
   as a list instead of stopping a run. Chris chose this direction (option B, 2026-12-11): skills write freely to
   the draft season; he approves once per season, when it goes live. Its own design.
3. Splitting `season-topic-prep` into smaller skills (audit, ladder-building, local inventory; Stage 5 is already
   split into per-session cards by its tools). Its own design.
4. Running the cycle on a schedule. Its own design.

Project 1 comes first because the others depend on it, and because it cuts Chris's questions even with the skills
as they run today.

## 2. What Chris decided (2026-12-11)

- **What counts as his question.** Ladder questions (rung wording, splitting or merging a topic, the path) are his.
  A question about a **kind of record** (can a federal resolution seat a chair? is a separate college section a
  second subject?) comes to him **once**; his answer becomes a precedent the skills apply from then on. A
  disagreement about **one person** does not come to him: the spoke stays blank and the case goes on a list.
- **He wants the one-person list**, grouped by cause, because a ruling of his may settle a whole group and stop it
  recurring. He reads it when he likes, at the latest when he approves the season.
- **Rulings are stored as one small file each** (approach B, §5), with the readable pages generated from them.
- **Who can rule:** Chris Andrews or Chris Cantrell. Each ruling records who made it. The existing entries that
  say only "the runner" are recorded as Chris Andrews's, without a hand-check. In this document, "Chris" means
  either of them where a ruling is concerned.

## 3. Goals, non-goals, anti-goals

**Goals**

1. A skill can tell "already ruled" from "new question" before it asks, by looking up precedents, without
   reading every ruling.
2. Each role (coder, census, drafter, validator, desk) gets a short rule sheet holding exactly the precedents its
   step needs, generated from one source, so copies cannot drift.
3. Every ruling Chris makes enters the precedent store the same day, in the same shape, without anyone retyping it.
4. Every run ends with a lessons step that puts each surprise where the next run will read it.
5. Every run adds a row to a scorecard, so Chris can see whether the skills are improving. The headline number is
   **questions asked of Chris per run**, and within it **questions a precedent already answered** (should be 0).
6. One-person cases are listed per topic, grouped by cause, each group with a drafted ruling for Chris.

**Non-goals (later projects or out of scope)**

- Removing stop points or the per-batch yes (project 2). Runs still stop where they stop today, except that
  one-person cases are listed instead of asked (§6.4).
- Splitting the skill (project 3) or scheduling (project 4).
- Changing any ruling, rung, ladder or the codebook. This project moves rulings; it does not change them.
- Storing rulings in the database.
- Changing `scout-jurisdiction`'s own learning step (it already has one; it may adopt this later).

**Anti-goals (failure even if it works)**

- **Unpublished placements made public.** ev-accounts is a public repo. A ruling that names a person (and so may
  reveal an unpublished draft placement) never enters the repo (§6.1).
- **A proposal treated as a ruling.** Only Chris Andrews or Chris Cantrell makes rulings (RULINGS.md "How to add a
  ruling" rule 1). Nothing a
  skill drafts may seat or blank anyone until Chris accepts it.
- **Lessons that change a skill's steps without review.** Step changes go through a pull request Chris approves.
- **A rule sheet that grows without limit**, so slim sessions carry it all again (the problem `RULINGS.md` has now:
  985 lines).
- **More questions to Chris than today.** The list and the proposals replace questions; they must not add to them.
- **A drafter sheet that leaks the test set.** A precedent that names a bill or a person can break exposure
  (RULINGS.md "Exposure"); blind drafters must never receive one.

## 4. How it works today (what this touches)

- **`season-topic-prep/RULINGS.md`**: 79 rulings in sections (ladder rulebook, coding, census and test set,
  process, Stage 5, local LR1–LR18, topic-scoped readings). Each entry has **Ruling**, **Date and source**,
  **Scope**. "How to add a ruling" (end of file) is the current process. Every stage is told to read the parts it
  needs.
- **Topic annexes**, `docs/codebook/annex/season3/<topic>.md` (5 topics): the record of a topic's own readings.
- **Per-topic coder sheets**, `.planning/research/s3-prep-<topic>/stage5/coder-rulings.md` (local, not in the repo;
  gun-policy 562 lines, voting-rights 219). Sections tagged `{all}`, `{federal}` or `{state:xx}`;
  `stage5_prompts.py` cuts the sections a coder gets. They mix three things: Chris's rulings, digests of the
  ladder, and notes about a state's legislature or store ("Missouri notes", 160 lines).
- **`templates/stage5-coder-rulings-standing.md`**: a hand-written summary of rulings every coder gets.
- **Stage 5 measurement**: `close_state.py` already writes usage, every question a session asked, and every wait of
  five minutes or more (`MEASURES.md`, `usage-<xx>.json`). Stages 0–4 and `research-stances` measure nothing.
- **Learning today**: Stage 5 session A writes legislature facts into `backend/data/legislatures/<xx>.json`;
  `scout-jurisdiction` has a required learning step (list every surprise, route it, edit the file). Nothing else.
- **Questions**: desktop stages ask in chat and record the answer in the stage file's "Rulings" section; slim
  Stage 5 sessions end with `STOP question <file>` and the desk passes the answer back (`leg.py`).
- **Tracker**: `.planning/s3-tracker/build-data.mjs` builds `data.json`; "What waits on me?" lists decisions.
  `backend/scripts/stage5/next_step.py` names each stage's card by path.

## 5. Approaches considered

- **A. Keep one `RULINGS.md` and add an index** (id, question, tags) plus a search tool. Least change, but the
  coder sheets and the standing summary stay hand-copied and keep drifting.
- **B. One file per ruling; generate the readable pages and every role's sheet from them.** More work up front
  (converting about 80 rulings plus the rulings inside the two topic coder sheets), but one source, sheets that
  cannot drift, and a lookup that reads structured fields. **Chosen by Chris, 2026-12-11.**
- **C. Rulings in the database.** Ruled out: rulings change through reviewed pull requests, and the skills work
  from files.

## 6. The design

### 6.1 The precedent store

- **Where:** one Markdown file per ruling with a short front-matter block, then the ruling text as it reads today,
  in one of two roots that the tool reads as one store:
  - `.claude/skills/season-topic-prep/rulings/` in the repo, for every ruling that names no person. Every change is
    a reviewed diff.
  - `~/Documents/GitHub/.planning/research/rulings-local/`, local and never pushed, for any ruling that names a
    person (ev-accounts is public; these can reveal unpublished draft placements). A check refuses a repo ruling
    with `names_people: true`. Generated output that includes local rulings is written under `.planning/` only.
- **Fields (front matter):**
  - `id`: stable, short, readable (for example `coding.furthest-act`, `local.lr4`, `gun-policy.r5-l`).
  - `question`: the one-line question the ruling answers, in plain words ("Can a sponsorship alone seat a
    chair?"). This is what the lookup matches on.
  - `kind`: `ladder` | `record-kind` | `coding` | `census` | `process` | `local` | `source`.
  - `scope`: which topics (`all` or keys), levels, states, and stages it applies to.
  - `roles`: which sheets carry it (`coder`, `census`, `drafter`, `validator`, `desk`, `researcher`).
  - `names_instruments`: true when the text names a bill, roll call or person (keeps it off drafter sheets).
  - `names_people`: true when the text names a person (puts it in the local root).
  - `coder_line`: for rulings with the `coder` role, the one or two sentences a coder gets (as the hand-written
    standing summary does today), so sheets stay small. A hash of the full text is stored beside it; when the text
    changes, the check flags the line for re-review, so the two cannot silently drift.
  - `status`: `active` | `waiting` | `replaced` | `proposed` | `refused`; `replaced_by` when replaced.
    `waiting` is a ruling Chris made that takes effect only with a ladder revision (the coder sheets' "not a coder
    rule yet" entries): `takes_effect_with` names the revision, and the ruling enters sheets only once that
    revision is applied.
  - `ruled`: date, who (Chris Andrews or Chris Cantrell), source file (as today's **Date and source**).
- **Stays as today:** the codebook wins; a ruling for one topic is also recorded in that topic's annex; a newer
  ruling edits the older entry to say what replaced it.
- **Not rulings, so not in the store:** legislature and store notes (they belong in
  `backend/data/legislatures/<xx>.json` or a topic's notes file), ladder digests (generated from the pinned
  revision, or kept as a hand-written topic file), and **readings of one named bill** ("IN-HB-1365-2023 is no rung
  act", the suppressor-bill list): those are data about a bill, and go in the topic's Stage 5 bill table, which
  already records which rung a Yes on each bill supports. A ruling about a *kind* of bill stays a ruling. The
  conversion sorts each section of the two coder sheets into ruling, note, digest or bill reading.

### 6.2 Generated pages and sheets

A `rulings` tool builds, from the store:

- **`RULINGS.md`**, in today's section order and entry layout, so Chris reads the same page. Marked generated.
- **One sheet per role**, and for coders per topic and unit (state, federal), replacing the `{all}` rulings
  sections of `coder-rulings.md` and the standing-rules template. A coder sheet carries each ruling's `coder_line`
  and id, not its full text. Every reader of `coder-rulings.md` switches to the sheet (`stage5_prompts.py`,
  `coder-inputs.ts`, `record-script.ts`, and the stage cards). Notes, digests and the bill table's readings are
  appended from their own files, unchanged.
- **The topic-scoped list** for each annex, as a check: the tool reports any active topic ruling missing from its
  annex, and the reverse.
- Drafter sheets never carry an entry with `names_instruments: true`.

A check (run in CI and by the tool) fails when a generated file differs from what the store would build, when two
active entries answer the same question, or when a `replaced_by` points nowhere.

### 6.3 Looking up before asking

Before a skill raises any question to Chris, it runs the lookup with the question in plain words plus its stage,
topic and kind. The tool returns the nearest active precedents with their ids.

- If one answers it, the skill applies it, cites the id in its output, and does not ask.
- If none does, the question goes to Chris **as a proposal** (§6.5), and records what was searched and the nearest
  ids with one line each on why they do not settle it. A question without that record is a defect the scorecard
  counts.

### 6.4 One-person cases

- **What counts:** every case today's flow would send to Chris about where one person sits: coders who still
  disagree after the existing checks, a fresh coding that disagrees with a saved code (the voting-rights rung-5
  re-test kind), a summary two checkers read differently.
- **What happens:** the spoke stays blank (a blank is correct under the rules; in the draft season it is
  invisible to voters) and the case is appended to `<research folder>/stage5/one-person-cases.tsv`: person, unit,
  finding ids, the codes each side gave, each side's reason, and the stage that produced it.
- **Grouping:** a step at the end of each state (and on demand) groups the cases by cause and, for any group of
  three or more, drafts a ruling that would settle the whole group, as a proposal (§6.5). The readable page is
  `one-person-cases.md`, largest group first.
- **When Chris accepts a group's ruling**, the people in that group are listed for re-coding under it.
- **Changes today's flow in one place only:** these cases no longer stop a run to ask Chris. Everything else stops
  as it does now.

### 6.5 Proposals: how a question becomes a precedent

- Any question for Chris, and any drafted group ruling, is written as a store file with `status: proposed`, the
  question, one quoted sentence of the record when there is one, the readings, the recommendation and its cost
  (today's "How to ask for a ruling" format, unchanged).
- The tracker lists open proposals under "What waits on me?", with counts per topic.
- Chris's answer is written into the same file (`active` or `refused`, his words, who, date). The generated pages
  are rebuilt in the same pull request. No one retypes the ruling.
- Chris has a third answer: **"already ruled: <id>"**. It closes the proposal without a new ruling, and it is the
  only thing that counts toward the scorecard's "already answered by a precedent" column, so the asking skill
  never grades itself. The lessons review (§6.6) reads these cases to improve the lookup.
- A proposal never seats or blanks anyone, and never enters a sheet, until it is `active`.

### 6.6 The lessons step

Every stage of `season-topic-prep` and every `research-stances` run ends with a required lessons step, modelled
on `scout-jurisdiction`'s:

1. List each surprise: something that failed, took far longer than expected, or that Chris corrected.
2. Route each one:

   | The lesson applies to | Put it in |
   |---|---|
   | one legislature or host | `backend/data/legislatures/<xx>.json` (facts only, as today) |
   | one source or site | the source store's dead-ends or traps |
   | one topic | the topic's notes in its research folder |
   | a rule Chris stated in passing | a proposal (§6.5), never a ruling |
   | a step of the skill, for every topic | a lesson file in `.claude/skills/season-topic-prep/lessons/` |

3. The first four are edited in the same run. A step lesson is only filed: it records the run, what happened, and
   the change it suggests.

**Review.** At least once per season, and whenever 5 or more step lessons are waiting, a review pass reads them:
a lesson seen in two or more runs becomes a change to the skill's text, in one pull request for Chris; a lesson
already fixed, or not seen again for a season, is deleted. The skill's own text should get shorter or stay the
same size where possible: a review that only adds is flagged.

### 6.7 The scorecard

- One row per run (Stage 5: per state leg; other stages: per stage session; `research-stances`: per politician
  run), appended to `.planning/research/scorecard.tsv` by the closing step. Stage 5 fills it from what
  `close_state.py` already measures; other stages use the same usage reader on their own transcript.
- Columns: date, topic, stage, unit, sessions, tokens or cost, hours, **questions to Chris**, **of them already
  answered by a precedent**, waits of 5 minutes or more, people in scope, placed, blank, **one-person cases**, step
  lessons filed.
- The tracker shows, per topic, questions per run and one-person cases per run over time. These two falling is the
  sign that the learning works.

## 7. Constraints

- The codebook wins over every ruling and every sheet.
- Only Chris makes rulings; a proposal is not a ruling.
- Slim Stage 5 sessions have a size cap: sheets must be no larger than the sections they replace, and should be
  smaller.
- Exposure and blindness rules hold: drafters never see instrument-naming rulings; the store and the one-person
  files go on the drafters' forbidden list where the research folder does today.
- No database writes in this project.
- `next_step.py` and the stage cards keep working; any path that moves is updated in the same change.
- Repo rules apply: own worktree, explicit pathspec commits, a pull request per piece.

## 8. Moving the existing rulings

1. Convert each `RULINGS.md` entry to a store file, mechanically, keeping its text. The dated rulings in
   `research-stances/SKILL.md` (for example 2026-08-24, 2026-11-02) move into the store too, with the
   `researcher` role; that skill's card then reads its sheet.
2. **Control:** the generated `RULINGS.md` must reproduce today's file (differences limited to a generated-file
   header and whitespace). Watch the check fail on a deliberately changed entry first.
3. Sort each section of the two topic coder sheets into ruling, note or digest. Rulings Chris made there become
   topic-scoped store files; notes and digests stay in their own files.
   Rulings that name a person go to the local root.
4. Draft each coder-role ruling's `coder_line`; Chris reads them once, in the conversion pull request.
5. Switch every reader to the generated sheets. **Control:** for one past gun-policy state and one voting-rights
   state, every ruling and bill reading the old cut carried is present in the new sheet or the bill table (list
   any difference for Chris).

## 8a. Calls made in writing this (check these)

- Rulings that name a person live in a local, never-pushed root; general rulings live in the repo.
- Coder sheets carry a short `coder_line` per ruling, with a drift guard, so they stay within the slim-session cap.
- A reading of one named bill is bill-table data, not a ruling.
- A new `waiting` status holds rulings that take effect with a ladder revision.
- Only Chris's "already ruled" answer counts a question as already answered.
- `research-stances`' dated rulings move into the store.

## 9. Left to the builder

- The tool's language and command names (the stage 5 tools are Python, the other CLIs are TypeScript npm scripts;
  either is fine).
- How the lookup matches a question (fields and words are enough to start; it can improve later).
- Exact id scheme, file names and front-matter syntax.
- How cases are grouped by cause, and where each existing question point writes its proposal.
- The order of the pull requests. A sensible order: store and generator with the control (§8 steps 1–2); lookup
  and proposals; lessons step and scorecard; one-person list; coder sheets switch-over (§8 steps 3–4).
