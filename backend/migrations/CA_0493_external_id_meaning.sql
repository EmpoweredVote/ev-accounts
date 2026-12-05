-- CA_0493_external_id_meaning.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-05.
--
-- =============================================================================
-- CA_0493: say what external_id means (politicians, chambers, districts); clear the one 0
-- =============================================================================
-- WHY: follow-up to Task ID-7 of the bill-history build-out (ADR 0009 § 2; local note
-- .planning/research/bill-history/politicians-external-id.md). external_id reads like an outside person id and is
-- not one. The retired Go server's GORM model created it. Negative values are keys our seeding migrations mint, one
-- block per batch, used as the ON CONFLICT key. Positive values are retired vendor keys for a person IN ONE OFFICE
-- (BallotReady office-holder databaseId, Cicero OfficialID), or on chambers/districts a BallotReady position id or
-- a Cicero chamber/district key. The column had no comment, so each reader re-derived this.
--
-- STATE BEFORE (read-only, prod, 2026-12-05):
--   politicians.external_id: 10,457 negative, 493 positive, 1 zero, 83,184 NULL. No column comment.
--   chambers.external_id:    151 negative, 323 positive, 2,406 NULL. No column comment.
--   districts.external_id:   301 negative, 316 positive, 12,263 NULL. No column comment.
--
-- WHAT THIS DOES:
--   1. COMMENT ON COLUMN for the three columns (none existed, so nothing is overwritten).
--   2. OVERWRITES ONE VALUE. Old value recorded here:
--        essentials.politicians id a9882d8b-b20d-4b0c-b509-c2883b4352e0 (Faizah Malik, source NULL):
--        external_id 0 -> NULL.
--      0 was the Go server's "no key" (it read NULL as COALESCE(p.external_id, 0)). Left as 0 it is the only
--      non-negative value that is no vendor key, and backend/scripts/export-partner-csv.mts (which flags
--      external_id < 0 as synthetic) ships it to partners as a real upstream key. NULL says "no key" everywhere.
-- REVERSAL:
--   UPDATE essentials.politicians SET external_id = 0 WHERE id = 'a9882d8b-b20d-4b0c-b509-c2883b4352e0';
--   COMMENT ON COLUMN essentials.politicians.external_id IS NULL;  (same for chambers, districts)
--
-- GATE (post-verify, below): no politicians row holds 0; the named row is NULL and still exists; each of the three
--   columns carries a comment starting 'Legacy row key, not'. Watched failing first (2026-12-05): the dry run with
--   the UPDATE removed stopped on "CA_0493: a politicians row still holds external_id 0"; the dry run with the
--   districts COMMENT removed stopped on "CA_0493: essentials.districts.external_id has no CA_0493 comment".
-- =============================================================================

BEGIN;

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM essentials.politicians WHERE external_id = 0;
  IF n > 1 THEN
    RAISE EXCEPTION 'CA_0493 PRE: % politicians hold external_id 0, expected at most 1', n;
  END IF;
  IF n = 1 AND NOT EXISTS (SELECT 1 FROM essentials.politicians
                            WHERE external_id = 0 AND id = 'a9882d8b-b20d-4b0c-b509-c2883b4352e0'
                              AND full_name = 'Faizah Malik') THEN
    RAISE EXCEPTION 'CA_0493 PRE: the row holding external_id 0 is not Faizah Malik (a9882d8b…)';
  END IF;
END $$;

UPDATE essentials.politicians
   SET external_id = NULL
 WHERE id = 'a9882d8b-b20d-4b0c-b509-c2883b4352e0' AND external_id = 0;

COMMENT ON COLUMN essentials.politicians.external_id IS
'Legacy row key, not a person id. Negative = minted by our seeding migrations, one block per batch (for example -(state FIPS || seq) or -(place GEOID || seq)); used as the ON CONFLICT key, so probe a block before minting. Positive = a retired vendor key from the Go server for a person IN ONE OFFICE: BallotReady office-holder databaseId (source ballotready) or Cicero OfficialID (source cicero). NULL = none. Outside person ids live in essentials.legislative_politician_id_map (ADR 0009). CA_0493.';

COMMENT ON COLUMN essentials.chambers.external_id IS
'Legacy row key, not an outside id to match on. Negative = minted by our seeding migrations. Positive = a retired vendor key from the Go server: BallotReady position databaseId or Cicero chamber id. NULL = none. CA_0493.';

COMMENT ON COLUMN essentials.districts.external_id IS
'Legacy row key, not an outside id to match on. Negative = minted by our seeding migrations. Positive = a retired vendor key from the Go server: BallotReady position databaseId or Cicero district key (SK). NULL = none. Districts route by geo_id and district_type, not this. CA_0493.';

DO $$
DECLARE t text;
BEGIN
  IF EXISTS (SELECT 1 FROM essentials.politicians WHERE external_id = 0) THEN
    RAISE EXCEPTION 'CA_0493: a politicians row still holds external_id 0';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM essentials.politicians
                  WHERE id = 'a9882d8b-b20d-4b0c-b509-c2883b4352e0' AND external_id IS NULL) THEN
    RAISE EXCEPTION 'CA_0493: Faizah Malik (a9882d8b…) is missing or her external_id is not NULL';
  END IF;
  FOREACH t IN ARRAY ARRAY['politicians', 'chambers', 'districts'] LOOP
    IF coalesce(col_description(('essentials.' || t)::regclass,
                  (SELECT attnum FROM pg_attribute
                    WHERE attrelid = ('essentials.' || t)::regclass AND attname = 'external_id')), '')
       NOT LIKE 'Legacy row key, not%' THEN
      RAISE EXCEPTION 'CA_0493: essentials.%.external_id has no CA_0493 comment', t;
    END IF;
  END LOOP;
  RAISE NOTICE 'CA_0493: 0 cleared; external_id comments set on politicians, chambers, districts';
END $$;

COMMIT;
