# Migration drafts for design §9b (record subjects)

Two migrations, written 2026-11-30 in a cloud session that could not reach the slot allocator. They are drafts
**outside `backend/migrations/`** on purpose: CI fails a migration whose slot its author did not reserve, and a
number must never be counted by hand (`backend/migrations/CLAUDE.md`). Plan: `docs/superpowers/plans/2026-11-30-record-subjects.md` §2.

| Draft | What it does |
|---|---|
| `A_record_subjects.sql` | Creates `record_subjects` (130 rows, only grows), `compass_topic_subjects` (57 rows), `bill_subject_tags`, `bill_question_links`; lets `record_subject_map` target a subject. RLS, grants and policies in the same file. |
| `B_record_subjects_carry_over.sql` | Copies every `bill_topic_tags` row into `bill_subject_tags` (topic → subject of the same key; category → Other box). Overwrites nothing. |

Both are generated from `../subject-list.json` by `../make_migration_drafts.py`. Edit the list, then regenerate;
`src/lib/recordTopics/subjects.test.ts` fails if the drafts and the list disagree.

## Turning them into migrations (operator's Mac, own worktree, from `backend/`)

1. Reserve two slots, author Chris Andrews:
   ```bash
   npm run steward -- slot CA --purpose "record subjects: list, topic mapping, subject tags, question links (design 9b)"
   npm run steward -- slot CA --purpose "record subjects: carry over bill_topic_tags (design 9b)"
   ```
2. Copy each draft into `backend/migrations/` under its slot, replacing the placeholder everywhere in the file:
   ```bash
   sed 's/{{SLOT_A}}/CA_NNNN/g; s/{{SLOT_B}}/CA_MMMM/g' ../data/record-topics/subjects/migration-drafts/A_record_subjects.sql > migrations/CA_NNNN_record_subjects.sql
   sed 's/{{SLOT_A}}/CA_NNNN/g; s/{{SLOT_B}}/CA_MMMM/g' ../data/record-topics/subjects/migration-drafts/B_record_subjects_carry_over.sql > migrations/CA_MMMM_record_subjects_carry_over.sql
   grep -c '{{SLOT' migrations/CA_NNNN_record_subjects.sql migrations/CA_MMMM_record_subjects_carry_over.sql   # must print 0 and 0
   ```
   A file with a placeholder left in refuses to run.
3. Dry-run A with `node scripts/dry-run-migration.mjs migrations/CA_NNNN_record_subjects.sql`. B's dry run needs A's
   tables, so dry-run B after applying A, just before applying B. One migration per file, never concatenated.
4. Apply A, then B, **in the same sitting**: once A exists the API reads subjects, and until B has run every item reads
   as classified with no subjects.

## Tested 2026-11-30 (local Postgres 16, stand-in schema)

On a local database holding stand-ins for `inform.compass_categories`, `inform.compass_topics` (the codebook's real
ids and keys), `inform.compass_topic_categories` and `essentials.legislative_bills`, with production's default
privileges on `essentials` reproduced, CA_0440 was applied and then:

- A and B applied cleanly, and again a second time (idempotent). 400 sample tags carried: 269 published topic tags,
  30 held, 100 Other boxes, 1 manual suppression kept as manual.
- A refused to run with its placeholder unreplaced.
- B refused when a tag on a judge-only topic existed (no subject of that key).
- A's own access check failed, and rolled the whole file back, on a database WITHOUT production's default privileges:
  the check is not blind.
- The record-topics job then ran end to end in subject mode with a fake model (state item by model, federal items by
  a subject row and by an old topic row; a manual suppression survived re-derivation), and the API read path returned
  subjects and the derived `topic_tags`.

Not tested: Postgres 17 (production), and the real `inform` tables, which have more columns than the stand-ins.
