-- Migration CA_0438_local_record_packet_source: the 'packet' source kind
--
-- WHY: the council sponsors work now reads the meeting packets (the agenda packet PDFs) for sponsors that the
--   legislation feed and the minutes do not name. A saved packet is a source document, and a sponsorship it
--   supports must say it came from a packet.
-- WHAT: widens two CHECK constraints, both created inline (so Postgres named them <table>_<column>_check).
--   essentials.local_record_source_documents.kind (local_record_source_documents_kind_check): adds 'packet'
--     (4 -> 5 values). CA_0426 created it, CA_0436 widened it.
--   essentials.legislative_sponsorships.source_kind (legislative_sponsorships_source_kind_check): adds 'packet'
--     (3 -> 4 values). CA_0435 created it inline: source_kind text NOT NULL CHECK (source_kind IN (...)).
-- Needs CA_0435 and CA_0436 applied first (CA_0435 creates legislative_sponsorships, CA_0436 sets the kind list
--   this file extends).
-- Overwrites nothing: it only loosens two CHECKs, so every existing row still passes. Old lists, for reference:
--   kind: memorandum, minutes, item_text, legislation_feed. source_kind: legislation_feed, memorandum, minutes.
-- Slot: CA_0438, reserved by the owner. Not applied by this commit. Idempotent.

ALTER TABLE essentials.local_record_source_documents
  DROP CONSTRAINT IF EXISTS local_record_source_documents_kind_check;
ALTER TABLE essentials.local_record_source_documents
  ADD CONSTRAINT local_record_source_documents_kind_check CHECK (
    kind IN ('memorandum', 'minutes', 'item_text', 'legislation_feed', 'packet'));

ALTER TABLE essentials.legislative_sponsorships
  DROP CONSTRAINT IF EXISTS legislative_sponsorships_source_kind_check;
ALTER TABLE essentials.legislative_sponsorships
  ADD CONSTRAINT legislative_sponsorships_source_kind_check CHECK (
    source_kind IN ('legislation_feed', 'memorandum', 'minutes', 'packet'));

-- Post-verify: both constraints exist and carry 'packet' and every old value.
DO $$
DECLARE
  kind_def text;
  src_def  text;
BEGIN
  SELECT pg_get_constraintdef(oid) INTO kind_def FROM pg_constraint
    WHERE conrelid = 'essentials.local_record_source_documents'::regclass
      AND conname = 'local_record_source_documents_kind_check';
  SELECT pg_get_constraintdef(oid) INTO src_def FROM pg_constraint
    WHERE conrelid = 'essentials.legislative_sponsorships'::regclass
      AND conname = 'legislative_sponsorships_source_kind_check';
  IF kind_def IS NULL OR kind_def NOT LIKE '%packet%' OR kind_def NOT LIKE '%legislation_feed%'
     OR kind_def NOT LIKE '%item_text%' OR kind_def NOT LIKE '%memorandum%' OR kind_def NOT LIKE '%minutes%' THEN
    RAISE EXCEPTION 'local_record_source_documents kind CHECK is wrong: %', kind_def;
  END IF;
  IF src_def IS NULL OR src_def NOT LIKE '%packet%' OR src_def NOT LIKE '%legislation_feed%'
     OR src_def NOT LIKE '%memorandum%' OR src_def NOT LIKE '%minutes%' THEN
    RAISE EXCEPTION 'legislative_sponsorships source_kind CHECK is wrong: %', src_def;
  END IF;
END $$;
