-- Migration CA_0868: a covering index on essentials.legislative_bills, so a member's newest bills are picked without
-- reading every bill
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-30 (ev-qa issue 27).
--
-- WHY: GET /api/essentials/politicians/:id/bills returns up to 250 newest bills a member sponsored or cosponsored. The
--   member is known in the cosponsor table, but the date and status are only in the bill's row. So the query read the
--   full row of EVERY bill of the career, scattered over a 596 MB table, to keep 200. After CA_0867 this was the
--   slowest call on a member's page. Measured on production 2026-12-30, first requests of 8 members: up to 1,860
--   blocks from disk and 1.2 s in this statement; page calls of up to 3.1 s. pg_stat_statements since 2026-12-08:
--   763 calls, slowest 17.7 s.
--
-- WHAT: one btree index, (id) INCLUDE (introduced_at, status_label). getBillsByPolitician picks the ids from it alone,
--   then reads only the bills it returns. The same small index serves every member, so it stays in memory. Index only:
--   no row, column, grant or policy changes, and it overwrites no value. The query change ships in the same PR; the
--   old query works with or without this index.
--
-- BUILD: on production the index was built first with CREATE INDEX CONCURRENTLY, by hand, so that bill loads never
--   waited. This file records it and builds it on a fresh database.
--
-- UNDO: DROP INDEX CONCURRENTLY IF EXISTS essentials.idx_leg_bills_id_introduced_status;
--
-- STATUS: APPLIED 2026-12-30 (CONCURRENTLY build in 9.6 s, 47 MB, then apply-migration-file.mjs; post-verify ok). Both
--   post-verify checks watched failing first, in dry runs of copies without the CREATE INDEX. Old and new query gave the
--   same rows for 42 members in 168 comparisons.
--
-- Idempotent: IF NOT EXISTS.

SET lock_timeout = '10s';

CREATE INDEX IF NOT EXISTS idx_leg_bills_id_introduced_status
  ON essentials.legislative_bills (id) INCLUDE (introduced_at, status_label);

-- Post-verify: the index is valid, and picking newest bills reads it alone (EXPLAIN only).
DO $$
DECLARE
  v_pid  uuid;
  v_line text;
  v_plan text := '';
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_index WHERE indexrelid = to_regclass('essentials.idx_leg_bills_id_introduced_status')
                  AND indisvalid AND indisready) THEN
    RAISE EXCEPTION 'CA_0868: essentials.idx_leg_bills_id_introduced_status is missing or INVALID';
  END IF;

  -- The plan check needs a populated table: on an empty one Postgres rightly ignores every index.
  IF (SELECT reltuples FROM pg_class WHERE oid = 'essentials.legislative_bills'::regclass) < 100000 THEN
    RETURN;
  END IF;

  SELECT politician_id INTO v_pid FROM essentials.legislative_bill_cosponsors WHERE politician_id IS NOT NULL LIMIT 1;

  FOR v_line IN EXECUTE format('EXPLAIN SELECT b.id FROM essentials.legislative_bills b
      WHERE b.id IN (SELECT id FROM essentials.legislative_bills WHERE sponsor_id = %L
                     UNION SELECT bill_id FROM essentials.legislative_bill_cosponsors WHERE politician_id = %L)
        AND COALESCE(b.status_label, '''') != ''Introduced''
      ORDER BY b.introduced_at DESC NULLS LAST, b.id LIMIT 200', v_pid, v_pid) LOOP
    v_plan := v_plan || v_line || E'\n';
  END LOOP;
  IF v_plan NOT LIKE '%Index Only Scan using idx_leg_bills_id_introduced_status%' THEN
    RAISE EXCEPTION 'CA_0868: the bills query does not read the new index alone:%', E'\n' || v_plan;
  END IF;
END $$;
