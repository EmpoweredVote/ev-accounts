-- Migration CA_0734: an index on office_terms for future terms, so office_next_term and the CI seating check stop
-- reading the whole table
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-11 (scheduled-jobs review,
-- step 4; Chris approved fixing the repeat readers, 2026-12-11).
--
-- WHY: job-health rule (l) (CA_0706) reported, on 2026-12-11, 1.1 GB read from disk in 226 calls (~5 MB a call):
--     SELECT t.office_id, min(t.term_start)::text AS term_start FROM essentials.office_terms t
--      WHERE t.term_start > CURRENT_DATE AND t.politician_id IS NOT NULL GROUP BY t.office_id
--   It is scripts/check-seating-invariants.mjs (`npm run check:seating`, ci.yml), on every CI run. Its partner query
--   reads the view essentials.office_next_term, which has the same WHERE. No index leads with term_start, so EXPLAIN
--   (no ANALYZE) on prod is a Seq Scan of the whole 30 MB heap, for 1,765 of 32,982 rows (measured 2026-12-11).
--
-- WHAT: one partial btree index, (term_start) INCLUDE (office_id) WHERE politician_id IS NOT NULL. The WHERE matches
--   both queries; CURRENT_DATE cannot go in an index predicate (not immutable), so the date is the key instead and
--   `term_start > CURRENT_DATE` becomes a range scan. Index only: no row, column, view or query changes.
--
-- COST, written before applying:
--   IO: one read of the 30 MB heap to build. The index holds only rows with a politician, a few hundred kB.
--   Locks: plain CREATE INDEX takes SHARE on office_terms: reads go on, writes wait for the build (well under a
--     second at this size). lock_timeout 10s makes it give up rather than queue behind a long seating transaction.
--   Plain, not CONCURRENTLY, so the file runs inside one transaction and the dry-run and apply tools can run it.
--
-- UNDO:
--   DROP INDEX IF EXISTS essentials.office_terms_future_start_idx;
--
-- STATUS: APPLIED 2026-12-11 20:05 UTC (apply-migration-file.mjs; post-verify ok). Post-verify watched failing first,
--   with a wrong index name (dry run of a tampered copy). After: EXPLAIN of the CI query is an Index Only Scan on this
--   index (cost 4,343 -> 315); the whole index is 640 kB and a call reads only its future-term end, against the 30 MB
--   heap before. `npm run check:seating` passes unchanged (office_next_term agrees on 1,765 offices).
--
-- Idempotent: IF NOT EXISTS.

SET lock_timeout = '10s';

CREATE INDEX IF NOT EXISTS office_terms_future_start_idx
  ON essentials.office_terms USING btree (term_start) INCLUDE (office_id)
  WHERE politician_id IS NOT NULL;

-- Post-verify: the index exists and is valid, and both the CI check's query and the view plan on it (EXPLAIN only).
DO $$
DECLARE
  v_line text;
  v_plan text;
  v_sql  text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_index WHERE indexrelid = to_regclass('essentials.office_terms_future_start_idx')
                  AND indisvalid AND indisready) THEN
    RAISE EXCEPTION 'CA_0734: essentials.office_terms_future_start_idx is missing or INVALID';
  END IF;

  FOREACH v_sql IN ARRAY ARRAY[
    $q$SELECT t.office_id, min(t.term_start)::text AS term_start FROM essentials.office_terms t
        WHERE t.term_start > CURRENT_DATE AND t.politician_id IS NOT NULL GROUP BY t.office_id$q$,
    $q$SELECT office_id, term_start::text AS term_start FROM essentials.office_next_term$q$
  ] LOOP
    v_plan := '';
    FOR v_line IN EXECUTE 'EXPLAIN ' || v_sql LOOP
      v_plan := v_plan || v_line || E'\n';
    END LOOP;
    IF v_plan NOT LIKE '%office_terms_future_start_idx%' THEN
      RAISE EXCEPTION 'CA_0734: a future-term query does not use the new index:%', E'\n' || v_sql || E'\n' || v_plan;
    END IF;
  END LOOP;
  RAISE NOTICE 'CA_0734: index valid; the CI seating query and office_next_term both plan on it';
END $$;
