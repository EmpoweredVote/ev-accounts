-- Migration CA_0456_drop_legislative_bills_topic_tags: drop the duplicate CRS tag column
--
-- WHY: legislative_bills.topic_tags held Congress's policy area and subjects as raw text. Since CA_0440 the federal
--   loader also writes them to essentials.bill_source_subjects, and that table is what the record job reads. The
--   column is a leftover copy that nothing reads. Follows CA_0455 (plan §8 of
--   docs/superpowers/plans/2026-11-30-record-subjects.md). The code stops writing the column in the same PR.
-- WHAT: ALTER TABLE essentials.legislative_bills DROP COLUMN topic_tags.
-- DROPS (counted in prod on 2026-12-02):
--   topic_tags (text[]): 174,210 of 399,025 rows hold a value, all of them federal (source 'congress'); no state or
--   council bill has one. No index, view or function uses the column.
--   Every one of those 174,210 bills has rows in bill_source_subjects (source crs_policy_area / crs_subject) and the two
--   sets were identical bill by bill, so no value is lost. The pre-check below refuses to run if that stops being true.
-- SIZE: a column drop is a catalogue change, not a rewrite. Not a big table operation under the root CLAUDE.md rule.
-- ROLLBACK: one-way; the values are reproducible from bill_source_subjects.
-- MERGE ORDER: merge the code (this PR) BEFORE applying. Until the loader stops writing the column, dropping it makes
--   the weekly federal refresh fail.
-- Slot: CA_0456, reserved from the allocator. Idempotent.
-- APPLIED to prod 2026-12-03 (dry-run clean first; code from #1718 was live before it ran).

BEGIN;

DO $$
DECLARE n int;
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns
              WHERE table_schema = 'essentials' AND table_name = 'legislative_bills' AND column_name = 'topic_tags') THEN
    SELECT count(*) INTO n
      FROM essentials.legislative_bills b
     WHERE b.topic_tags IS NOT NULL AND cardinality(b.topic_tags) > 0
       AND NOT EXISTS (SELECT 1 FROM essentials.bill_source_subjects s
                        WHERE s.bill_id = b.id AND s.source IN ('crs_policy_area', 'crs_subject'));
    IF n <> 0 THEN RAISE EXCEPTION '% bills have topic_tags but no source subjects; do not drop', n; END IF;
  END IF;
END $$;

ALTER TABLE essentials.legislative_bills DROP COLUMN IF EXISTS topic_tags;

-- Post-verify.
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns
              WHERE table_schema = 'essentials' AND table_name = 'legislative_bills' AND column_name = 'topic_tags') THEN
    RAISE EXCEPTION 'topic_tags still exists';
  END IF;
END $$;

COMMIT;
