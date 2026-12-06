# Handoff: record subjects, the steps that need the operator's Mac

**Date:** 2026-11-30. **Repo:** `ev-accounts`. **PR:** #1668 (includes #1661). Read this whole file before acting.

## Where things stand

- **Decided** (design §9b of `2026-11-29-record-topic-tags-design.md`): items carry SUBJECTS from our own list (130,
  only grows); Compass topics POINT AT subjects (`essentials.compass_topic_subjects`); a Compass change is a mapping
  edit. Stance research uses tags only to FIND candidates and judges each against the question. Evidence:
  `2026-11-30-record-tagging-evaluation.md`. Plan with every step and pass mark:
  `docs/superpowers/plans/2026-11-30-record-subjects.md`.
- **Built and tested locally, not applied to production:** the subject list
  (`backend/data/record-topics/subjects/subject-list.json`), two migration drafts, the job's subject mode, the
  API's `subjects` field, and the scripts in `backend/scripts/record-topics/`.
- **Nothing has been written to production.** Until the first migration is applied, the job and the API behave
  exactly as before.

## Rules that bind this work (also in the root and `backend/migrations/` CLAUDE.md)

- Work in your own worktree; `npm ci` in `backend/`; copy and byte-compare `backend/.env`; run from `backend/`.
- Model work runs on the Claude subscription through the local CLI (`RECORD_TOPICS_CALLER=cli`), never the API.
  The child process must not see `ANTHROPIC_API_KEY`. Use the main login, not the `claude-ev` config.
- Migration numbers come from the allocator, author Chris Andrews → `CA_`. One migration per file.
- Never run an unfiltered aggregate on the big tables (`legislative_votes`, `contributions`, ...). `EXPLAIN` first.
- Commit with an explicit pathspec. Report to the operator in short, plain English.

## Steps, in order

### 1. Merge #1668 (if not already merged)

It may have been merged by the cloud session that opened it. `git fetch` and check. Work from `master` after that.

### 2. Apply the two migrations, in one sitting

Follow `backend/data/record-topics/subjects/migration-drafts/README.md` exactly: reserve two `CA_` slots, copy the
drafts into `backend/migrations/` with the placeholders replaced, dry-run A, apply A, dry-run B, apply B.
🔴 Once A exists the API reads subjects, and every item shows none until B has carried today's tags over, so do not
stop between them. The drafts were tested on Postgres 16 with stand-in tables; this is their first run against
Postgres 17 and the real `inform` tables. Read each post-verify's output. Commit both migration files.

### 3. Re-score the 300-item sample through the real pipeline (plan §5.1)

```bash
RECORD_TOPICS_CALLER=cli RECORD_TOPICS_VOCAB=subjects npx tsx scripts/record-topics/recode-gold-sample.ts \
  ../backend/data/record-topics/gold/sample-2026-11-29.json claude-haiku-5-5 <out-haiku.json>
# same with claude-opus-5-5, then score Haiku against Opus:
npx tsx scripts/record-topics/recode-gold-sample.ts --as-codes <out-opus.json> <codes.json>
npx tsx scripts/record-topics/score-gold.ts ../backend/data/record-topics/gold/sample-2026-11-29.json <out-haiku.json> <codes.json>
```
(Adjust paths to where you run from.) **Pass mark: exact agreement at least 0.78.** This is also the first test of
the revised omnibus rule (coding rule 9). Below the mark, stop and report; do not run step 4.

### 4. Re-read the category-only items and resume the queue (plan §5.2, §5.3)

```bash
npx tsx scripts/record-topics/queue-subject-reread.ts            # preview; expect roughly 27,000 (state ~40%, council ~27%)
npx tsx scripts/record-topics/queue-subject-reread.ts --apply
RECORD_TOPICS_CALLER=cli RECORD_TOPICS_MODEL_PUBLISH=1 RECORD_TOPICS_MAX_MODEL_CALLS=<n> npx tsx scripts/record-topics/run.ts
```
The run logs `vocabulary: SUBJECTS ...` at the start; if it says TOPICS, the migrations are not in place: stop.
Then the paused queue (~158k) drains through the same `run.ts`. Check `extensions.pg_stat_statements` after the
first run.

### 5. Federal: propose, review, import (plan §4)

```bash
npx tsx scripts/record-topics/propose-crs-subject-map.ts --top 1000 --model claude-opus-5-5 \
  --out ../backend/data/record-topics/crs-subject-map/proposals-subjects-<date>.json
```
The operator reviews by bill count. A review page does not exist yet: build one (a private Artifact page, one term
per screen, confirm / reject / edit, saved as it goes) or review the JSON with the operator. Write the decisions as
the `TermDecision` array described in `import-crs-subject-map.ts`, then:
```bash
npx tsx scripts/record-topics/import-crs-subject-map.ts --in decisions.json                       # preview
npx tsx scripts/record-topics/import-crs-subject-map.ts --in decisions.json --backup <file> --apply
```
and run `run.ts` to re-derive the queued federal bills (no model).

### 6. Check 2: human filter check (plan §0.2)

**Done on today's tags, 2026-11-30: PASS** (`backend/data/record-topics/subjects/checks/2026-11-filter-check.md`):
precision 0.961, recall 0.937 over 283 items. The operator answered 30 items directly and settled the 18 where a
blind Opus judge and the tags disagreed; the judge's answers stood for the other 250. Weak spots: sex and gender
bills under civil-rights, traffic cameras under public-safety-approach. Four coding rules for them were adopted the
same day as subject list **v1.1** (rules 16-19; `checks/2026-11-filter-check-rules.md`), so steps 3 and 4 code with
them. **Still owed: the repeat on real subject tags after step 4**, done the same way, before publishing the new
tags. How it was built:


Pass marks: precision at least 0.90, recall at least 0.80. Build a private review page (Artifact with a database;
load the artifact-capabilities and artifact-design skills first), one item per screen, buttons "Yes, about this
subject" / "No" / "Can't tell", items from all pairs shuffled, no tags or politician names shown. Ten
(politician, subject) pairs: 6 state legislators from at least 4 states (include Matt Pierce, Indiana) and 4
Bloomington council members; include residential-zoning, taxes and one public-safety subject. For each pair, every
item the person voted on or sponsored with any published tag in the subject's category, up to 30 (random, keeping
the tagged share). Before publishing, prove the scorer gives 1.0 / 1.0 on a made-up perfect answer set and lower
when one answer is flipped. Precision = tagged items the operator said Yes to / tagged items; recall = Yes items
that were tagged / all Yes items; leave out "Can't tell". Write results to
`backend/data/record-topics/subjects/checks/2026-11-filter-check.md`. Before step 4 it uses today's tags (the 56
carried subjects keep their keys); repeat it on real subject tags after step 4, then publish the tags.

### 7. Re-run check 1 on real tags (plan §5.7)

Same 20 people as `subjects/checks/2026-11-candidate-count.md`, with the new rule (subject-tagged items only), using
`scripts/record-topics/candidate-record-items.ts`. Pass mark: median at most 40 candidates per (politician, topic).
Also report distinct (item, topic) pairs to judge, per level.

## Open, for the operator to decide

- Wiring `candidate-record-items.ts` into season-topic-prep Stage 5 (it has its own instrument census).
- The Essentials frontend: filter by `subjects`, grouped by category (a separate PR in that repo). Then a later
  migration drops `bill_topic_tags` and the legacy `legislative_bills.topic_tags`.
