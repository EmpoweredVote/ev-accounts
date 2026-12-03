# Plan: tag the legislative record with subjects (design §9b)

Date: 2026-11-30. Design: `specs/2026-11-29-record-topic-tags-design.md` §9b. Evidence:
`specs/2026-11-30-record-tagging-evaluation.md`. Subject list: `backend/data/record-topics/subjects/subject-list.json`
(v1, 130 subjects, coding rules and rulings inside).

**Status (2026-11-30):** §2, §3, §4 (scripts), §6 and §7 are written, not applied or merged. The two migrations are
drafts in `backend/data/record-topics/subjects/migration-drafts/` (the slot allocator was unreachable from the cloud
session that wrote them; its README says how to reserve, rename, dry-run and apply them). On this branch, with tests:
§3's code; `recode-gold-sample.ts` subject mode (§5.1); `queue-subject-reread.ts` (§5.2); `propose-crs-subject-map.ts`
now targeting subjects and `import-crs-subject-map.ts` (§4); `add-subject.ts`, `point-topic-at-subject.ts` and the
job's forced re-reads (`reread:` queue reasons) (§6); `candidate-record-items.ts`, `save-question-links.ts` and a
STEP 0.6 in the research-stances skill (§7). Every script was run against a local Postgres stand-in; nothing has been
applied to production or run against it. Not done: wiring §7 into season-topic-prep Stage 5, which has its own
instrument census (operator's call), and the review page for §4's proposals.

## What changes, in one paragraph

Items stop carrying Compass topic keys and carry **subjects** from our own list, which only grows. Compass
topics point at subjects through a mapping table. The record page reads subjects. Stance research reads the
mapping to find a politician's candidate items, then judges each against the question, and caches that
judgement per (item, topic version). Existing tags carry over: a v2 topic tag becomes the subject of the same
key. Only items that reached a category alone are re-read.

## 0. Before anything is built (owed checks)

These two were not run in the evaluation. Both need production or a person, so they run on the operator's Mac.

1. **Candidate count per politician (read-only).** Today's tags approximate the new mapping (the 56 carried
   subjects map 1:1). For 20 politicians across federal, state and city, and the topics each is asked
   (`compass_topic_roles`), count items they voted on or sponsored that carry the topic's tag, plus their items
   in the topic's category Other box. Report the median and the largest. Filter `legislative_votes` by
   `politician_id` only (its index leads with it); `EXPLAIN` first; no unfiltered aggregate (root `CLAUDE.md`).
   **Pass mark, set now:** median at most 40 candidates per (politician, topic). Above that, stance research
   needs a pre-filter before judging, and §7 below gains a step.
   **Result, 2026-11-30** (`backend/data/record-topics/subjects/checks/2026-11-candidate-count.md`): federal
   median 600 (FAIL), state 33 on 29% of items, projected about 80 (expected FAIL), city 7 (PASS). Nearly all of
   it was the category Other box, which every topic in a category shares (Steny Hoyer: the same 2,042 items for
   five democracy topics). Topic-tagged candidates alone: median 0 federal (no topic tags yet), 1 state, 0 city;
   largest 99 (Shelby Slawson, taxes). **Changes made in response** (ruling 2026-11-30, Chris Andrews): §7 drops
   the Other box from the default candidate list; coding rule 9 (omnibus) now also tags the subjects a summary
   names; federal candidates wait for §4; the check is re-run on real subject tags in §5 with a second measure.
2. **Human check of filters.** Ten (politician, subject) pairs, one yes or no per item: "is this item about
   this subject?" Built as a private review page from the gold sample until real subject tags exist; repeated
   on real tags after §4. Report the share of shown items that were wrong and the share of right items missing.
   Until subjects exist it uses today's tags on the 56 carried subjects, which keep their keys. **Pass marks, set
   now:** precision at least 0.90 (the number agreed in spec §7) and recall at least 0.80.

## 1. Merge order

This branch sits on `feat/record-topics-spot-check` (PR #1661, open). Merge #1661 first, then merge master into
this branch in its own worktree and **run the tests after a merge git calls clean** (root `CLAUDE.md`, the fifth
collision).

## 2. Migration (one file per migration; slots from the allocator)

Ask for each slot: `npm run steward --prefix backend -- slot CA --purpose "..."` (author Chris Andrews → `CA_`).
Write with the dry-run tool, one migration per file. All tables in `essentials`, **RLS enabled, grants and
policies in the same file**: on `essentials`, default privileges give `anon` SELECT on every new table until RLS
is on. Copy CA_0440's access block (ev_api and service_role only; revoke from PUBLIC, anon, authenticated).

**2a. Schema and seed.**
- `record_subjects`: `key` text PK, `label`, `category_id` → `inform.compass_categories`, `include`, `not_this`,
  `origin`, `list_version`, `added_at`. A trigger refuses DELETE and any UPDATE of `key` or `category_id`, so a
  subject can only be added or have its wording clarified. Seeded with the 130 rows of `subject-list.json`.
- `compass_topic_subjects`: (`topic_id` → `inform.compass_topics`, `subject_key` → `record_subjects`) PK, `note`,
  `created_by`, `created_at`. Seeded 1:1 for the 56 carried subjects (key = `topic_key`), plus
  `voting-rights → election-administration`, which the evaluation measured.
- `bill_subject_tags`: `bill_id`, `subject_key` or `category_id` (exactly one; a category row is the Other box),
  `method` (`subject_map` | `model` | `manual` | `carried`), `basis`, `status` (`published` | `held` |
  `suppressed`). Unique on (`bill_id`, coalesce of the two). Index on `subject_key`.
- `bill_question_links`: (`bill_id`, `topic_id`, `topic_version` int) PK, `verdict` (`speaks` | `does_not`),
  `reason`, `method` (`model` | `manual`), `model`, `judged_at`. Table comment: **a link says a vote on this item
  bears on the question; it is never evidence for a chair** (spec §10, risk 3).
- `record_subject_map` gains `target_kind = 'subject'` and a `subject_key` column, with the matching CHECK.
- Post-verify in the same file: 130 subjects, 56 + 1 mapping rows, every carried key equals a live
  `topic_key`, RLS on for every new table, and `anon` cannot SELECT any of them (a positive control: assert the
  check fails on a table created without RLS inside the same transaction, then drop it).

**2b. Carry-over (separate file).** Copy `bill_topic_tags` into `bill_subject_tags`: a topic row becomes the
subject row of the same key (`method = 'carried'`, `basis` = the old method and model); a category row becomes
that category's Other box row. Nothing is overwritten and `bill_topic_tags` stays as it is, so the old values are
kept by the copy itself. Post-verify: row counts equal, per method; every bill with a tag before has one after.
About 0.5M rows, written once.

## 3. Code (`backend/src/lib/recordTopics/`)

- **`codebook.ts`**: load `subject-list.json`; render the subject list and its `coding_rules`; answer schema
  `{ceremonial, subjects, other}` with `subjects` an enum of keys; `deriveFromAnswer` returns subject keys and
  Other-box category ids.
- **`job.ts`**: write `bill_subject_tags`. 🔴 **`input_hash` must cover the bill's text, the coding rules
  version and the model, but NOT the subject list's contents.** Otherwise adding one subject changes every hash
  and re-queues every item, which is the cost this design exists to avoid. Re-reads after an addition are queued
  explicitly (§6).
- **`subjectMap.ts`**: federal derivation emits subject rows from `record_subject_map` `subject` targets.
- **`read.ts`**: return a new field `subjects` (`[{key, label, category}]`, or the category title for an Other
  box), same null / `[]` rules as today. Keep `topic_tags`, derived through `compass_topic_subjects`, until the
  Essentials frontend has moved, so nothing breaks in between.
- **Tests**: a planted item per path (model, federal map, carried, manual suppression) that must come out with
  the expected subject, each watched failing first; a test that adding a subject row leaves every `input_hash`
  unchanged; a test that the read path returns `null` for a held class.

## 4. Federal mapping

Re-run `propose-crs-subject-map.ts` against the subject list (Opus, CLI, top 1,000 terms). The 122 terms already
mapped to a topic keep their target (the key is the same). Review by bill count on a private review page, which
replaces the one on hold; apply `confirmed` rows only. Federal items still never go to the model in bulk.

## 5. Re-read and resume (operator's Mac, CLI, main login)

1. Score the coding prompt on the 300-item gold sample through the real CLI path (`recode-gold-sample.ts`,
   batch 20), Haiku and Opus. This is also the first measurement of the revised omnibus rule (rule 9), which the
   evaluation did not test. **Pass mark, set now:** exact Haiku-Opus agreement at least 0.78. The evaluation
   measured 0.817 through subagents in batches of 75 and 0.797 for v2 through the CLI; 0.78 allows for the
   difference in how they were run. If `--effort low` is wanted, score it on the same 300 first.
2. Queue the category-only state and council items (reason `subject-list-v1`, about 27,000) and run.
3. Resume the paused queue (158,168) on the subject list.
4. Every run prints counts per method, level, status and subject; a run that tagged nothing must say so.
5. After the first run, check `extensions.pg_stat_statements` for the job's reads.
6. Repeat the human filter check (§0.2) on real tags, then set `status = 'published'`.
7. Re-run check 1 (§0.1) on real subject tags, with the §7 candidate rule, for federal (after §4) and state.
   Same 20 people. Two measures, pass marks set now:
   - median candidates per (politician, topic) at most 40;
   - **distinct (item, topic) pairs to judge** across all 20 people, reported per level. A judgement is cached per
     (item, topic version) and reused for everyone who voted on that item, so this, not the per-person list, is
     what judging costs. No pass mark: it is reported so the cost of a season's judging can be priced.

## 6. Adding a subject later

A script, `add-subject.ts`: insert the subject (key, label, category, wording); name the labels it is carved
from (for example `OTHER:Economic Policy and Labor`, `residential-zoning`); queue only items carrying those labels
for re-read. It prints the count first and asks for confirmation. A subject is never split or removed (the
trigger in §2a enforces it).

## 7. Stance research

- `candidate-record-items.ts --politician <id> --topic <key> --season open|draft|<uuid>`: lists the politician's
  voted and sponsored items carrying any subject the topic points at, with any cached `bill_question_links`
  verdict for the topic version the season serves.
  - **The category Other box is not in the default list** (check 1: it is shared by every topic in the category
    and made the lists 15 times too long). `--widen` adds it on purpose, for a politician with too few
    candidates; its items are listed after the subject-tagged ones and marked as such.
  - Over 40 candidates: sort by how recent the item is and whether it reached a recorded vote, and show the
    count left out. Nothing is dropped silently.
  - ~~**Federal:** refuse federal candidates until §4 has put subjects on federal items; until then federal
    research uses its existing sources.~~ Superseded 2026-12-02: federal bills are Haiku-coded (ruling 2026-12-01),
    so federal candidates are listed like any other.
  - **Speed:** run the council arm (votes joined to `legislative_roll_calls`) only for council members, or drive
    it from `legislative_roll_calls`. Check 1 showed it forces a read of every vote row the person has, because
    `roll_call_id` is not in `idx_leg_vote`.
- The judging step writes `bill_question_links` for items with no verdict at that version. A link reached under
  an older version shows as stale and is judged again only when used.
- Wire it into `research-stances` and `season-topic-prep` Stage 5 as a source of candidates. The researcher
  still reads and cites each item; a link is never itself a source.
- Draft seasons: the topic version comes from the season's pin, as everywhere else (ADR 0006).

## 8. Frontend and clean-up

- Essentials (`EmpoweredVote/essentials`, not this repo): filter by subject, grouped by category, reading the new
  `subjects` field. A separate PR there.
- Once it ships: stop deriving `topic_tags`; a later migration drops `bill_topic_tags` and the legacy
  `legislative_bills.topic_tags` column, recording what it drops in its header.
- No ev-infra change is needed: the Render run already does the federal map only
  (`RECORD_TOPICS_MAX_MODEL_CALLS=0`).

## Order and who runs what

| Step | Where | Blocks |
|---|---|---|
| 0.1 candidate count, 0.2 human check | Mac, operator | nothing; 0.1 may add a step to §7 |
| 1 merge #1661 | any | 2 |
| 2a, 2b migrations | Mac (apply), any (write) | 3 tests that touch the DB, 5 |
| 3 code and tests | cloud or Mac | 5 |
| 4 federal mapping | Mac (Opus CLI), operator review | publishing federal subjects |
| 5 re-read and resume | Mac (CLI) | 8 |
| 6 add-subject script | cloud or Mac | nothing |
| 7 stance research | cloud or Mac | nothing |
| 8 frontend, clean-up | essentials repo | dropping old tables |
