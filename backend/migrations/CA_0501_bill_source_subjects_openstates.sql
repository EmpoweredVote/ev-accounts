BEGIN;

-- =============================================================================
-- CA_0501: essentials.bill_source_subjects accepts source 'openstates' (bill-history task 1.4b)
-- =============================================================================
-- Created 2026-12-05 with Chris Andrews. Steward slot CA_0501. Changes one CHECK constraint; overwrites no
-- stored value and adds no row.
-- Why: task 1.4 (decision by Chris Andrews, 2026-12-05) puts every bill the Open States backfill loads (ADR 0010)
--   through the record-topics job. The Open States dump carries each state's own subject list per bill
--   (opencivicdata_bill.subject): measured on the converted 2017+ data, WA 95%, CA 97%, MN 97%, TN/MS/UT/HI ~100%,
--   OR 0%. The job reads stored source subjects as model input, as it does for LegiScan bills. The importer
--   (src/lib/openstates/billHistoryWrite.ts) writes them with source 'openstates', which the CHECK refused.
--   Note: .planning/research/bill-history/topic-tagging-decision.md (workspace root).
-- Old value (recorded so the change can be undone):
--   bill_source_subjects_source_check
--     CHECK ((source = ANY (ARRAY['legiscan'::text, 'crs_policy_area'::text, 'crs_subject'::text])))
--   Rows on 2026-12-05: crs_policy_area 174,207 · crs_subject 886,604 · legiscan 289,783 · openstates 0.
-- Not changed: record_subject_map_source_check. That table maps vocabularies to topics and is read for federal
--   terms only (design §9b); Open States subjects are model input, not mapped.
-- Grants and RLS: unchanged (CA_0440 set them on this table).
-- Rollback: delete the 'openstates' rows, then restore the old CHECK above.
-- Idempotent: drops and re-adds the constraint by name.
-- APPLIED to prod 2026-12-05 with scripts/apply-migration-file.mjs (dry run clean first). Read back: the CHECK names
--   all four sources; row counts per source unchanged (crs_policy_area 174,207 · crs_subject 886,604 · legiscan 289,783).

ALTER TABLE essentials.bill_source_subjects DROP CONSTRAINT IF EXISTS bill_source_subjects_source_check;
ALTER TABLE essentials.bill_source_subjects
  ADD CONSTRAINT bill_source_subjects_source_check
  CHECK (source IN ('legiscan', 'crs_policy_area', 'crs_subject', 'openstates'));

-- Post-verify: the new constraint is in place, names every old source plus 'openstates', and RLS is still on.
DO $$
DECLARE
  def text;
BEGIN
  SELECT pg_get_constraintdef(oid) INTO def
    FROM pg_constraint
   WHERE conrelid = 'essentials.bill_source_subjects'::regclass AND conname = 'bill_source_subjects_source_check';
  IF def IS NULL THEN RAISE EXCEPTION 'CA_0501: bill_source_subjects_source_check is missing'; END IF;
  IF def NOT LIKE '%''legiscan''%' OR def NOT LIKE '%''crs_policy_area''%' OR def NOT LIKE '%''crs_subject''%'
     OR def NOT LIKE '%''openstates''%' THEN
    RAISE EXCEPTION 'CA_0501: unexpected constraint: %', def;
  END IF;
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'essentials.bill_source_subjects'::regclass) THEN
    RAISE EXCEPTION 'CA_0501: RLS is off on essentials.bill_source_subjects';
  END IF;
  RAISE NOTICE 'CA_0501 ok: %', def;
END $$;

COMMIT;
