# Stance-research skills that run without Chris: free draft writes, automatic checks, one list (project 2 of 4)

Date: 2026-12-12. Owner: Chris Andrews. Status: approved by Chris Andrews, 2026-12-12.
Builds on: `docs/superpowers/specs/2026-12-11-stance-skills-precedents-and-learning-design.md` (project 1: the
rulings store, proposals, the one-person list, lessons and the scorecard; merged 2026-12-11).
Skills and tools it changes: `.claude/skills/season-topic-prep/` (SKILL.md, STAGE5.md, the run card, the stage
cards and templates, `reference/`), `backend/scripts/stage5/`, `.claude/skills/research-stances/` (its Source-path
hand-off only), the s3 tracker, and the admin open-season route.

## 1. Why

Chris wants the compass stance research to run on its own, with him coming in only for decisions that are truly
his. Project 1 stopped him being asked the same kind of question twice. This project removes the stops that are
not questions at all: the yes before every draft-season batch, the yes to approve it, and the many small stops a
run makes because nobody told it what to do when a check fails.

**Chris's direction (option B, 2026-12-11):** skills write freely to the draft season. Voters cannot see the draft
season. He approves once per season, when it goes live. This document is how.

## 2. What Chris decided

- **2026-12-11, option B.** Free writes to the draft season; one approval per season, at opening.
- **2026-12-12, flagged bills (Q1 → B).** A flagged bill (stop 1 in every state: which rung a vote supports, a bill
  with no readable text, a flagged section) is decided by **two separate readers who must agree**. If they disagree,
  the bill goes on Chris's list and its people stay blank. At the season approval he sees every bill the readers
  decided, and can overturn any of them.
- **2026-12-12, a topic that is not ready (Q2 → A).** The season waits until every topic in it is ready. Opening
  without a topic (it joins the next season) is a fallback **only Chris chooses**, case by case. No tool or skill
  proposes it as a default or does it.
- **2026-12-12, every topic is reviewed every season (Q3 → B).** Each season, every topic gets a decision: keep it
  unchanged, change it, or retire it; new topics may be added. Chris: "We want to review every topic every season and
  some may be retired, some may be added, and hopefully most won't change at all so we wouldn't need to do a huge
  update every season. This season just happens to need lots of work." So a review is required for every topic, and
  a kept topic must be cheap (§9.0).
- **2026-12-12, approach 1.** One shared check tool for every draft-season write (§5).
- **Unchanged from project 1:** ladder questions and new kinds of record are his; one-person cases are not, and go
  on the list with the spoke blank.

## 3. Goals, non-goals, anti-goals

**Goals**

1. A Stage 5 state runs from roster to an approved draft-season batch with **no stop for Chris** when every check
   passes.
2. Every stop that remains is either Chris's decision (ladder, a new kind of record, a bill the readers split on) or
   a fault a person must fix. Either way it becomes **an item on one list**, the run notes it and moves on to work
   that does not depend on it, and nothing waits in a chat window.
3. Every automatic yes leaves a **check log** that says which conditions held, on which files, under which ruling.
4. Once per season, Chris gets **one approval page** and opens the season himself. The open-season button refuses
   until the season's checks pass.
5. The scorecard shows stops per run falling to near zero, and Chris's minutes per season.

**Non-goals**

- Splitting the skill (project 3) or running it on a schedule (project 4). This project makes a run able to go
  without Chris; project 4 starts runs without him.
- Writing to the **open** season without a yes. `research-stances` on the open season keeps its approval exactly
  as today (its ruling 3, "Review-all is the default; nothing auto-publishes", stands for the open season).
- Production schema changes and merges: migrations (including a Stage 4 revision's apply and the per-topic
  migrations such as CA_0322 and the `summary_sha256` column) and merging pull requests keep their yes.
- Changing any ruling, rung, ladder, bar (the early check's 1-in-5 and 1-in-10, the blind check's 95%) or the
  codebook.

**Anti-goals (failure even if it works)**

- **A draft row a voter can see.** Free writes are safe only because the draft season is invisible. Every check set
  asserts the target season is the draft one, and the existing draft-read rules (CLAUDE.md, "Voters must not see
  draft rows") stand.
- **A check that passes because it read nothing.** Every check set has a positive control that is watched failing
  first (verification.md), and every check prints how many rows or files it examined.
- **A "yes" that no person gave.** Automatic writes never carry yes-words. They carry a check log and the ruling id
  that allows them. Words in a file are never a person's yes.
- **More of Chris's time, not less.** The season page must be readable in one sitting; the list replaces stops, it
  must not add items that are not his.
- **A list nobody reads.** Items that block a topic say so; the tracker shows them first.
- **Silent fallback.** A failed check never lowers what is written (for example writing a batch minus whatever
  failed) unless that fallback is already a rule today (held people, a withheld summary).

## 4. Every place a run stops today, and what each becomes

Sources read: SKILL.md, `reference/*.md`, STAGE4-RECIPE.md, STAGE5.md, STAGE5-RUN-CARD.md, STAGE5-NEW-TOPIC.md,
`templates/stage5-card-{A,B,desk}.md`, `templates/stage5-slim-rules.md`, `templates/stage5-job-*.md`, LOCAL.md,
`research-stances/SKILL.md`, `standing_yes.py`, `desk.py`, `approve-batch.ts`, `summary-write.ts`, `noWriteGuard.ts`.

Kinds: **auto** = an automatic check set (§5) decides; **list** = an item on Chris's list (§6), the run moves on;
**his** = stays a stop for Chris, delivered as a list item; **keep** = stays a yes, unchanged; **readers** = the two
bill readers (§7).

| # | Where | Stop today | Becomes |
|---|---|---|---|
| 1 | settings-and-commands | more than one research trail for a topic: ask which | **auto** when exactly one trail matches the topic key; otherwise **list** (blocks that topic) |
| 2 | Stage 0a | path ruling when the table does not decide | **his** (ladder) |
| 3 | Stage 0a | rungs mix two objects: keep, split or merge | **his** (ladder) |
| 4 | Stage 0a | many off-question blanks: question-scope ruling | **his** (ladder) |
| 5 | Stage 0 | each ruling the census raises | lookup first (project 1); unsettled → **his** (kind of record) |
| 6 | Stage 1 | judgment calls on the test set | lookup first; unsettled → **his** |
| 7 | Stage 2 | open questions in `drafts.md` | **his** (ladder) |
| 8 | Stage 3 | no draft passes every bar: accept the leading draft? | **his** (ladder) |
| 9 | Stage 3 | each ruling and dispute | lookup first; unsettled → **his** |
| 10 | Stage 4 | yes #1, the package | **his** (ladder). It now also carries the Stage 5 triage sentences (row 13) |
| 11 | Stage 4 | yes #2, apply on production; yes #3, merge | **keep** |
| 12 | Stage 4 step 9 | a carried seat that does not plainly carry | one-person case: **list**, the seat stays blank in the new season |
| 13 | STAGE5-NEW-TOPIC | set-up stop: search lines, triage sentences, `sides`, summaries on, state order | triage sentences (`rung_acts`, `no_rung_kinds`) say what kind of record carries a rung: they move into the Stage 4 package (row 10). Search lines, summaries and state order become **auto** (a lint: every rung named in `rung_acts`, search words present, federal first). `set_up_ok` is written by the check, citing the Stage 4 yes |
| 14 | Source path | one yes per coding batch | **auto** (draft-season batch check set) |
| 15 | Source path | wording problem after draft rows exist: withdraw or defer | **his** (ladder) |
| 16 | Stage 5 card A, A2 | core set of bills (exit 10) | not a stop for Chris: session judgment, unchanged |
| 17 | Stage 5 card A, stop 1 | flagged bills, old bills, stub list | flags the rulings settle: `settle` as today. The rest: **readers** (§7). Stub list and "where do we read roll calls": **auto** from the legislature profile; a host the reader cannot open → **list** (fault) |
| 18 | Stage 5 card A, stop 1 | both-sides people | already one-person cases (project 1) |
| 19 | Stage 5 federal set-up | executive officials, "Candidate for U.S. Senate" seats | lookup first (these are kinds of record); unsettled → **his**, those people held meanwhile |
| 20 | Stage 5 card B, step 1 exit 4 | standing check failed (blind Opus code ≠ script code) | **auto** fallback already in the rule (Opus codes every script person) plus a **list** item showing both codes |
| 21 | Stage 5 card B, step 6 exit 4 | a control person changed | **auto** (search and code `reopened.tsv`, as today) plus a line in the run's report; no stop |
| 22 | Stage 5 card B, step 7 exit 4, stop 2 | early check over its bar | **his** (ladder). The topic's coding and writes wait; searching continues (§8) |
| 23 | Stage 5 card B, B9 | LegiScan live API | **auto** within the research share's counted gate (CA_0459); the gate refuses → **list** |
| 24 | Stage 5 card B, stop 3 / desk `STOP write` | the batch write | **auto** (batch write check set) |
| 25 | Stage 5 card B, stop 4 / desk | approve the review rows | **auto** (batch approve check set) |
| 26 | STAGE5 §7 | CA_0322 migration, two yeses, once per topic | **keep** (migration) |
| 27 | STAGE5 §7b step 7 | summary batch write | **auto** (summary check set) |
| 28 | STAGE5 §7b | first-run stop: 20 passed summaries per topic | moves into the season page's seeded sample (§9) |
| 29 | STAGE5 §7b | the `summary_sha256` migration | **keep** (migration) |
| 30 | STAGE5 §8 | blind check below 95% | **list** (the own-words hold stays, as today). At 95% or more the release PR is opened; merging it is **keep** |
| 31 | slim rules | `STOP question`, `STOP blocked` | `STOP question` → a **list** item via the desk; `STOP blocked` stays a fault, now also a **list** item when the desk cannot fix it |
| 32 | LOCAL.md | a Knight city other than Saint Paul and Charlotte | **keep** (an owner decision outside the season) |
| 33 | LOCAL.md | a counted `local:trust write` run fails | **list** (fault) |
| 34 | research-stances | approval of a batch | **keep** on the open season; **auto** only for a `--season draft` hand-off from the Source path (row 14) |

## 5. The automatic checks (approach 1)

### 5.1 One check tool

`standing_yes.py` grows into `auto_yes.py` (Python, beside it in `backend/scripts/stage5/`; the old name stays as a
thin alias until every card is switched). It holds one **check set** per kind of draft write:

| Check set | Used by | Conditions |
|---|---|---|
| `batch-write` | `desk.py write` | today's `standing_yes.py write` conditions, unchanged, plus: the target season is draft; the topic's early check passed (§8); no person in the batch is held (one-person cases, reader disagreements); `desk-check.json` present (row comparison by the desk, as today) |
| `batch-approve` | `desk.py write --approve` | today's `standing_yes.py approve` conditions, plus: own-words seats are skipped unless the topic's blind check passed (CLAUDE.md lists those topics) |
| `summary-write` | `summary-write.ts --apply` | `--check-db` ran after the newest assemble and its counts match `PREVIEW.md`; both Claude checks present for every written summary; no summary whose code changed since check |
| `source-batch` | Source path, research-stances `--season draft` | the research-stances batch checks it runs today (verifier, gate, audit-chair-evidence) all pass; season is draft |

Each run writes `<batch>/auto-yes-<set>.json`: the check set and its version, each condition with its result and the
count it examined, the sha256 of every file it read, the time, and the ruling id that allows the write
(`process.draft-writes-free`, §5.3). Exit 0 = every condition held. Exit 1 = at least one did not: each is printed,
**nothing is written**, and the desk adds a `batch-held` item to the list (§6) and moves on. Exit 2 = no verdict (a
missing file): same as exit 1.

### 5.2 How a write tool takes it

Each draft-write tool (`desk.py write`, `summary-write.ts --apply`, `approve-batch.ts`, the Source-path push) gains
`--auto <path to auto-yes-<set>.json>` as the third way to be allowed, beside `--yes "<words>"` and `--standing`.
The tool refuses `--auto` when:

- the log's check set is not the one for this write, or any condition in it is not `held`;
- any file the log hashed has changed since (the log is stale);
- the target season is not the draft one (`assertDraftSeason`, already in the write tools);
- `process.draft-writes-free` is not `active` in the rulings store.

What the tool records where a person's words went before (PREVIEW.md "WRITTEN", review notes, `write-log.jsonl`) is
`auto: <check set> <log sha256>`, never yes-words. `--yes "<words>"` stays for a write Chris chooses to make himself.
`--standing` is retired: the store ruling replaces it.

**Whose name goes on an automatic write.** Today `approve-batch.ts`, the verifier's `--apply` and
`summary-write.ts` record a person's editor id on each row. An automatic write records a **service identity**
(`stance-pipeline (automatic)`), a dedicated editor row made for this, never Chris's id. So the admin queue and the
review records show which rows no person approved. Creating that row is one seed migration (§14).

**What the automatic approval leaves pending, on purpose.** The `batch-approve` set approves only what
`approve-batch.ts` approves without a flag. These stay `pending`, each as a list item (§6, `row-held`):

- own-words seats while the topic's blind check has not passed (cleared when it passes; then approved by the same
  check set);
- people the verifier sent back for more research (cleared by the next round);
- rows `resolveResearchReview` refuses (reported, never forced);
- rows that need a person's statement: `--hand-checked` (Chris opened the page) and `--unverifiable-blank`. These
  are Chris's: the item carries the page and the reason, and he answers with the flag and his words.

Slim sessions still never write: `STAGE5_NO_DB_WRITE` and `refuseWriteInSlimSession` are unchanged. The desk runs
the write, as today; it just no longer waits for a person when the check set holds.

### 5.3 The ruling that allows it

Chris's option-B decision enters the store as `process.draft-writes-free` (kind `process`, ruled 2026-12-11 by
Chris Andrews, source: the project 1 design §1 and this document). Its text: skills may write and approve
draft-season rows without a per-batch yes when the matching check set holds; the open season, migrations and merges
are unchanged. SKILL.md's hard rule "No database write … without the runner's explicit yes" is rewritten to say
exactly that, with the ruling id. Setting the ruling to `replaced` or `refused` turns every automatic write off at
once (the tools check it, §5.2): this is the off switch.

### 5.4 Controls (verification.md)

For each check set, before it is used on a real batch: tamper one input per condition in a copy of a past batch
(one change per tamper), assert the tamper is present, and watch the check fail on that condition and no other.
Record which condition each control fired on. The tamper list lives with the tool's tests (`check_tools.py`).
Controls run on past batches only: gun-policy and voting-rights batches already written and approved.

## 6. The list

There is one list: **"What waits on Chris"**. It is a reader over files that already exist or that this project
adds; it is not a new store.

| Item | Comes from | Blocks |
|---|---|---|
| `proposal` (ladder, record-kind, process) | rulings store, `status: proposed` (project 1) | the topic, when kind is ladder; otherwise only the people or bills it names |
| `one-person` group | `one-person-cases.tsv` / `.md` (project 1) | nothing: those spokes stay blank |
| `bill-split` | readers who disagree (§7), in the bill table | nothing: the bill's people stay blank |
| `batch-held` | `auto_yes.py` exit 1 or 2 | that batch |
| `row-held` | review rows the automatic approval leaves pending (§5.2) | nothing: the row is not live when the season opens; a hand-check row needs Chris's statement |
| `fault` | `STOP blocked` the desk could not fix; a host the reader cannot open; a failed `local:trust` run; the LegiScan gate refusing | the step it names |
| `question` | a slim session's `STOP question` that is not a ruling (§4 row 31) | the leg that asked |

- **Command:** `npm run waiting --prefix backend` (TypeScript, beside `rulings`), printing items grouped by topic,
  blocking items first, each with its id, age, what it blocks and the one command that answers it. `npm run rulings
  -- open` stays and is one of its sources.
- **Answering:** each kind is answered with the tool that owns it today: `rulings answer` for proposals,
  `bill_table.py settle` for a bill split (with Chris's words), `one_person.py recode` once a group's ruling is
  active, and a re-run of the check for a held batch once its cause is fixed. The list never answers anything.
- **Where it shows:** the s3 tracker's "What waits on me?" reads it (it already lists proposals). Monday updates
  carry the blocking count per topic.
- **Items that name a person** are listed by person id in the repo-side output; names appear only in files under
  `.planning/` (as project 1 does for the one-person list).

## 7. The two bill readers (Q1 → B)

- **When:** card A step A5, for every flagged bill the rulings do not settle, and session B step B7 for a late bill
  with a flag.
- **Who:** two fresh Opus subagents, never Sonnet or Haiku. Each gets the ladder (`coder-config.json`), the topic's
  coder sheet, the bill-table row with its flag, and the bill's operative text or its saved summary. Neither sees the
  other's answer, the people on the bill, or the flag's author's guess.
- **What each answers:** one of `rung <n>` (a Yes supports rung n), `no-rung`, `cannot-read` (no readable text), with
  the one quoted sentence it rests on and the ruling ids it applied.
- **Agree:** `bill_table.py settle <id> --answer "readers agree: <answer>" --by readers --quotes <file>`, so the
  table records `settled_by: readers` and both readers' files. When their agreed rung differs from the table's
  `rung`, `settle` gains `--rung <n|none> --deciding-words "<the quoted sentence>"`, which rewrites `rung`,
  `deciding_words` and `why`, keeps the old values in the row's history, and runs `check` (the words must be in the
  operative text). Both `cannot-read` is agreement: the bill's people are
  held as today.
- **Disagree:** a `bill-split` item; the bill stays flagged, so its people stay out of the record script and the write
  (existing behavior of a flag).
- **Calibration before use.** Past stop-1 answers are ground truth: Chris answered them for gun-policy and
  voting-rights states. **In scope:** past flags whose answer was a reading of one whole bill (rung n, no rung, or
  no readable text). Out of scope: `per_vote` readings, old-bill and stub-list answers (row 17 handles those apart).
  Each in-scope answer is turned into one of the three values by a session that does not run the readers, and the
  mapping is written down with his words beside it. Run the readers over every in-scope bill. They are switched on
  when, on **at least 30 bills**, they agree with each other and with him on **95% or more** of the bills they
  settle (the blind check's bar and sample size), and every bill they settled against his answer is shown to Chris.
  Record the count examined. If there are fewer than 30, or they miss the bar, stop 1 stays as it is today for that
  topic, a step lesson is filed on the reader prompt, and the calibration runs again after the fix. Goal 1 then
  waits for the readers; everything else in this design does not.
- **At the season approval** the page lists every reader-settled bill. Chris overturns one with
  `bill_table.py settle <id> --answer "<his words>" --by "<Chris Andrews|Chris Cantrell>"`;
  `bill_table.py affected` names the people it moves; they are coded again as a round and re-written (draft).

## 8. Ladder questions while a run is going

- A ladder question (early check over its bar, Stage 0a–3 rulings, a wording problem after draft rows exist) is a
  `proposal` with kind `ladder`. It **blocks its topic's coding and writes**.
- While it waits, the topic keeps doing what does not depend on the rungs: roster, bill scans, searches (searching is
  rung-free: the searcher saves and decides nothing). Coding waits, because a code depends on the rungs.
- The hard rule "No database write before the early check passes" stays: the `batch-write` check set enforces it per
  topic, so a rung fix never leaves draft rows to undo.
- Other topics and other states continue. The desk takes the next state from the queue; `next_step.py` skips a
  topic with a blocking item and says why.

## 9. The season approval (Q2 → A)

### 9.0 Every topic, every season (Q3 → B)

Each topic in the draft season ends the season's prep with one **review decision**, recorded in its research folder
as `season-<n>-decision.json` (decision, who, date, Chris's words, the audit it rests on):

| Decision | How it is reached | What follows |
|---|---|---|
| **keep** | the Stage 0a audit finds no reason to change (seat rate, blank classes and the restructure check all clear) and recommends keep | Stage 5 for **new people only**: the roster minus everyone with an outcome on this topic in an earlier season (the rule the federal set-up already uses). The existing pin carries; no Stage 1–4 |
| **change** | the audit, or Chris, finds a reason | Stages 1–4 (or the Source path), then a full Stage 5, as today |
| **retire** | Chris rules it | the topic is removed from the draft season with the season-composition route, on his ruling; its old answers stay in their seasons |
| **add** | a new topic (`compass-topic-builder`) | Stages 0–5 as a new topic |

- Keep, change and retire are ladder decisions, so they are Chris's. To keep his time small, the audit's **keep**
  recommendations arrive as **one grouped list item** per season ("keep these topics unchanged", each with its
  audit line), which he answers in one go, refusing any topic he wants looked at. Change and retire come one item per
  topic, as today's path ruling.
- The Stage 0a audit runs on every topic at the start of each season. It is mostly reads and measurements, so it
  can run without Chris; only its recommendation waits on him.

### 9.1 The page

`npm run season:ready --prefix backend -- --season draft` builds `.planning/research/season-<n>-ready/` (local: it
names people), with `SEASON.md` (one page) and one page per topic.

**Season page:** each topic's state (ready / not ready, and why); totals; the list's open items; the checks of §9.2;
the scorecard's numbers for the season (runs, stops, questions, Chris's answers, cost).

**Topic page:**

- seat rate before (Season 2) and now; people seated, blank, held, out of scope;
- early-check result and the full report's recommendation (STAGE5 §6);
- blind check for own-words seats: passed, or the hold still on;
- every bill the readers decided, with each reader's quote;
- a **seeded sample of 20 seats** (seed written to `sample-seed.txt` before drawing, as STAGE5 §7b does), each with
  its rung, its quote and its source links, plus 20 checked summaries drawn the same way; this replaces the per-topic
  first-run summary stop (§4 row 28);
- the topic's open list items, each marked "blocks" or "stays blank this season".

### 9.2 What must hold before the season can open

A topic is **ready** when all of these hold:

0. It has a review decision (§9.0) that Chris answered. A retired topic is no longer in the season.
1. **change** or **add**: its Stage 4 revision is applied and pinned in the draft season. **keep**: its pin is the
   one the audit measured.
2. Every unit in its Stage 5 queue (new people only, for **keep**) is written and approved, or held with a list item
   that does not block.
3. **change** or **add**: its early check passed and its full report is written. **keep**: no early check (the rungs
   did not change); the new-people run's doesn't-fit share is shown on the page, and a share over the early check's
   bar is a list item that reopens the decision.
4. It has no open blocking item (§6).
5. Draft-season rows: no `pending` review row for the topic that is not a `row-held` list item (§5.2); `audit-chair-evidence.mjs --check` passes on its
   seats; the verifier's publish report has no seat without a verified source.

The season is **ready** when every topic in it is ready (Chris's Q2 answer). Season-wide checks also hold: the
draft-read checks (`check:` scripts for draft reads) pass on master, and the scorecard has a row for every run.

`season:ready` reads the database only with filtered reads (CLAUDE.md "Never aggregate the big tables"); the review
and answer tables are filtered by season and topic. It runs EXPLAIN on its own queries in its tests.

### 9.3 Opening

- Chris reads the page and presses **Open season** himself in the admin. That press is his once-per-season approval.
  No skill or tool calls the open route.
- When every condition holds, `season:ready` writes a **readiness record** (season id, time, sha256 of `SEASON.md`,
  the checks and their counts) to a new `inform` table, RLS on, readable by admins only.
- The open-season route (`POST /admin/seasons/draft/:id/open`) refuses unless a readiness record exists for that
  season **and still matches the database**. The record stores, per topic, the pinned revision id and the counts of
  draft-season outcomes and review rows by status (filtered reads by season and topic). At the press, the route
  re-reads the same filtered counts and pins and refuses on any difference, naming it. No timestamp columns or
  triggers. A new row or a changed status moves a count, and a new revision moves a pin. **A re-write of an existing
  row's value is not caught**: it changes no count and no pin, and the report's file hashes are not checked at the
  press. Chris decided on 2026-12-15 not to add a value fingerprint, so after any change to a draft row (an
  overturned reader-settled bill, a re-code) `season:ready` is run again before Open season is pressed. This needs
  one migration (the table, its grants and policies) and a route change.
- **Fallback (B), only on Chris's word:** he removes a not-ready topic from the draft season with the existing
  season-composition route, re-runs `season:ready`, and opens. The page says which topics were removed and by whom.

## 10. Scorecard and lessons

- The season page counts topics by decision (kept, changed, retired, added). A season where most topics are kept
  should cost little: the scorecard shows cost per kept topic apart from cost per changed topic.


- New scorecard columns: `auto writes`, `checks held`, `checks failed` (by check set), `list items added`,
  `blocking items added`, `reader-settled bills`, `bill splits`. "Questions to Chris" now counts list items of kind
  `proposal`, `bill-split` and `question`.
- The season page totals the season's rows. The headline is **Chris's items per season**, falling.
- The lessons step (project 1) gets one more route: a check that failed for a reason the check set should have
  caught earlier is a step lesson for that check set.

## 11. Constraints

- The codebook wins over every ruling, check and sheet.
- Only Chris Andrews or Chris Cantrell makes rulings and answers list items; a check, a reader or a proposal is not
  a ruling.
- Draft season only. The open season, migrations and merges are unchanged.
- No large-table aggregates in production (CLAUDE.md); `season:ready` and the check sets filter by season, topic and
  batch.
- Exposure and blindness: the bill readers are not drafters and may see bill texts; the list and the season page
  go on every drafter's forbidden list with the research folder.
- Repo rules: own worktree, explicit pathspec commits, one PR per piece, migrations through the allocator and the
  dry-run and apply tools, with Chris's yes for the apply.
- Slim-session size cap: card text that moves into a check must make the cards shorter, not longer.

## 12. Approaches considered

1. **One shared check tool before every draft write** (§5): grow `standing_yes.py` into a tool with one check set
   per kind of write; write tools accept its log; failures become list items; a season-ready report gates the open
   button. **Chosen by Chris, 2026-12-12.** It reuses conditions already proved in the Ohio-onward state batches and
   gives every write one place to look.
2. **Leave each tool as it is and have the desk supply the yes.** Less work, but the conditions stay spread over
   five tools, and the yes-text would no longer mean a person said it. Ruled out.
3. **Build the scheduler first and put the checks inside it.** That is project 4; it mixes two designs. Ruled out.

## 13. Calls made in writing this (check these)

- A kept topic gets Stage 5 for new people only, with no early check, and a doesn't-fit share over the bar reopens
  its decision.
- Keep recommendations reach Chris as one grouped item per season.
- Searching continues while a ladder question blocks a topic; coding and writes wait.
- "No draft write before the early check passes" stays, enforced by the `batch-write` check set.
- The Stage 5 triage sentences move into the Stage 4 package yes, so a new topic's set-up stop goes away.
- The bill readers must reach 95% against Chris's past answers before they replace stop 1.
- The season page's sample is 20 seats and 20 summaries per topic, seeded.
- The open-season route refuses without a readiness record that still matches the database's counts and pins (one
  new table, one migration); no timestamp columns. A re-write of a row's value is not caught: re-run `season:ready`.
- Automatic writes carry a service editor identity, not Chris's id (one seed migration).
- Review rows the automatic approval cannot approve stay pending as `row-held` items; hand-checks stay Chris's.
- Bill-reader calibration: one-bill readings only, at least 30 bills, 95%; below that, stop 1 stays for that topic.
- `--standing` is retired; `process.draft-writes-free` replaces it and is the off switch.
- `research-stances` on the open season keeps its approval.
- Control-person changes and the standing-check fallback become report lines and list items, not stops.

## 14. Left to the builder

- Exact file names, the check-log schema, and command names beyond those given.
- How `waiting` reads each source and formats its output.
- The readiness table's name and columns (within §9.3), and whether the guard sits in the route or in
  `admin_open_season`.
- The order of pull requests. A sensible order: the store ruling and `auto_yes.py` with controls; the write tools'
  `--auto`; the list; the bill readers and their calibration; the card and SKILL.md rewrites; `season:ready`; the
  readiness migration and route guard; the service-identity seed; scorecard columns.
