-- Migration CA_0455_drop_bill_topic_tags: drop the retired derived topic tags
--
-- WHY: the record page now filters by subject (essentials#286, live 2026-12-02), and the API no longer derives or
--   serves topic_tags. Nothing reads or writes essentials.bill_topic_tags any more. Plan §8:
--   docs/superpowers/plans/2026-11-30-record-subjects.md. Needs CA_0447 and CA_0448 (the carry-over).
-- WHAT: DROP TABLE essentials.bill_topic_tags.
-- DROPS (counted in prod on 2026-12-02 before this was written):
--   essentials.bill_topic_tags: 215,927 rows, 51 MB with indexes.
--     method subject_map, status published: 160,809 rows (federal bills, from the CRS term map)
--     method model,       status published:  54,118 rows (Haiku)
--     method manual: 0 rows, so no human suppression or override is lost.
--   Every row was copied into essentials.bill_subject_tags by CA_0448 (388,098 rows there on 2026-12-02), which
--   refuses to finish if a topic tag has no subject of the same key. The old values are kept there as method 'carried'
--   until the job re-codes the bill. No foreign key, view or function points at the table.
-- KEEPS: legislative_bills.topic_tags, for now. It is a leftover duplicate, not a missing feed: the federal loader
--   (federalBillsRefresh.ts, since CA_0440) already writes Congress's policy area and subjects to
--   essentials.bill_source_subjects, and on 2026-12-02 the two held identical sets for all 174,210 federal bills.
--   Nothing reads the column. It is kept only because the loader and three scripts under scripts/federal-bills/
--   still write it; drop it in a later migration after they stop.
-- KEEPS: essentials.compass_topic_subjects, essentials.record_subject_map and bill_topic_queue: still used by other code.
-- SIZE: 51 MB table, dropped in one statement; not a big table under the root CLAUDE.md rule.
-- ROLLBACK: one-way. The table could only be restored from a backup; its content lives on in bill_subject_tags.
-- MERGE ORDER: merge the code change (this PR) before or with applying this. The code no longer touches the table.
-- Slot: CA_0455, reserved from the allocator. Idempotent.
-- APPLIED to prod 2026-12-02 (dry-run clean first; applied by the owner with psql).

BEGIN;

DO $$ BEGIN
  IF to_regclass('essentials.bill_subject_tags') IS NULL THEN RAISE EXCEPTION 'apply CA_0447 first'; END IF;
  IF (SELECT count(*) FROM essentials.bill_subject_tags) = 0 THEN
    RAISE EXCEPTION 'essentials.bill_subject_tags is empty; the carry-over (CA_0448) has not run';
  END IF;
END $$;

-- Refuse if a human-made tag would be lost: manual rows have no automatic way back.
DO $$
DECLARE n int;
BEGIN
  IF to_regclass('essentials.bill_topic_tags') IS NOT NULL THEN
    SELECT count(*) INTO n FROM essentials.bill_topic_tags WHERE method = 'manual';
    IF n <> 0 THEN RAISE EXCEPTION '% manual rows in bill_topic_tags; carry them over before dropping', n; END IF;
  END IF;
END $$;

DROP TABLE IF EXISTS essentials.bill_topic_tags;

-- Post-verify.
DO $$ BEGIN
  IF to_regclass('essentials.bill_topic_tags') IS NOT NULL THEN RAISE EXCEPTION 'bill_topic_tags still exists'; END IF;
  IF to_regclass('essentials.bill_subject_tags') IS NULL THEN RAISE EXCEPTION 'bill_subject_tags is gone'; END IF;
END $$;

COMMIT;
