-- Migration CA_0863: a partial index on saved_page_files for the files not read back yet, so a cleanup stops reading
-- the whole table twice
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-30 (disk-reader review).
--
-- WHY: `unverified()` in scripts/stage5/page_store.py asks for the files with no verified_at. No index served it, so
--   each call read the whole 182 MB heap (135 MiB from disk on average, 6 GiB in 47 calls, 27 to 30 December 2026) to
--   find a small share of the rows. `verify` and `tidy` (scripts/stage5/saved_pages.py) each call it once per cleanup.
--
-- WHAT: one partial btree index, (sha256) INCLUDE (file_type) WHERE verified_at IS NULL AND byte_size > 0: the query's
--   own WHERE, and the two columns it returns. A file leaves the index when it is read back. Index only: no row,
--   column, grant, policy or query changes, and it overwrites no value.
--
-- BUILD: on production the index was built first with CREATE INDEX CONCURRENTLY, by hand, so that uploads by running
--   research sessions never waited. This file records it and builds it on a fresh database.
--
-- UNDO: DROP INDEX IF EXISTS essentials.saved_page_files_unverified;
--
-- STATUS: APPLIED 2026-12-30 (CONCURRENTLY build in 1.0 s, then apply-migration-file.mjs; post-verify ok). Post-verify
--   watched failing first, in a dry run of a copy without the CREATE INDEX. After: Index Only Scan, 619 files found,
--   41 pages (0.3 MiB) read from disk; the index is 80 kB.
--
-- Idempotent: IF NOT EXISTS.

SET lock_timeout = '10s';

CREATE INDEX IF NOT EXISTS saved_page_files_unverified
  ON essentials.saved_page_files (sha256) INCLUDE (file_type)
  WHERE verified_at IS NULL AND byte_size > 0;

-- Post-verify: the index is valid, and the tool's query plans on it (EXPLAIN only).
DO $$
DECLARE
  v_line text;
  v_plan text := '';
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_index WHERE indexrelid = to_regclass('essentials.saved_page_files_unverified')
                  AND indisvalid AND indisready) THEN
    RAISE EXCEPTION 'CA_0863: essentials.saved_page_files_unverified is missing or INVALID';
  END IF;

  FOR v_line IN EXECUTE 'EXPLAIN select jsonb_build_array(sha256, file_type) from essentials.saved_page_files where verified_at is null and byte_size > 0' LOOP
    v_plan := v_plan || v_line || E'\n';
  END LOOP;
  IF v_plan NOT LIKE '%saved_page_files_unverified%' THEN
    RAISE EXCEPTION 'CA_0863: the unverified-files query does not use the new index:%', E'\n' || v_plan;
  END IF;
  RAISE NOTICE 'CA_0863: index valid; the unverified-files query plans on it';
END $$;
