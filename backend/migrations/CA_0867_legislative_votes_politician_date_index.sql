-- Migration CA_0867: index essentials.legislative_votes by (politician_id, vote_date), newest first
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-30 (ev-qa issue 27).
--
-- WHY: GET /api/essentials/politicians/:id/votes returns a member's 100 newest votes, but no index held a member's votes
--   in date order. Postgres found the member through idx_leg_vote (politician_id, bill_id, ...), read EVERY vote of the
--   career from the table, sorted them and kept 100. A member's rows are scattered over the 6.2 GB heap (correlation of
--   politician_id 0.009), so nearly every vote is its own disk read. When the pages are not cached that is the page's
--   wait. Measured on production 2026-12-30, first requests: 14,120 blocks (110 MB) from disk and 3.8 s in this one
--   statement for one senator, 10,719 blocks and 4.9 s for one House member; repeats 0.3 s. pg_stat_statements since
--   2026-12-08: 762 calls, 553 blocks read per call, slowest 17.6 s. legislative-summary runs the same statement.
--
-- WHAT: one btree index, (politician_id, vote_date DESC NULLS LAST). The order must match the query's ORDER BY exactly,
--   NULLS LAST included, or Postgres sorts again. Index only: no row, column, grant, policy or query changes, and it
--   overwrites no value. Tested first with a hypothetical index (hypopg, rolled back): the planner picks it, and the
--   estimated cost falls from 7,002 to 339.
--
-- COST: see STATUS for size and build time. Each inserted vote writes one more index entry. Building it reads the
--   table twice (about 12 GB, once).
--
-- BUILD: on production the index was built first with CREATE INDEX CONCURRENTLY, by hand, so that vote loads never
--   waited. This file records it and builds it on a fresh database.
--
-- UNDO: DROP INDEX CONCURRENTLY IF EXISTS essentials.idx_leg_votes_politician_date;
--
-- STATUS: APPLIED 2026-12-30 (CONCURRENTLY build in 2 min 24 s, 231 MB, then apply-migration-file.mjs; post-verify ok).
--   Both post-verify checks watched failing first, in dry runs of copies without the CREATE INDEX. After, first requests
--   of 8 members not read before the build: 2 to 242 blocks from disk and 2 to 97 ms in this statement.
--
-- Idempotent: IF NOT EXISTS.

SET lock_timeout = '10s';

CREATE INDEX IF NOT EXISTS idx_leg_votes_politician_date
  ON essentials.legislative_votes (politician_id, vote_date DESC NULLS LAST);

-- Post-verify: the index is valid, and the route's query plans on it with no sort (EXPLAIN only).
DO $$
DECLARE
  v_pid  uuid;
  v_line text;
  v_plan text := '';
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_index WHERE indexrelid = to_regclass('essentials.idx_leg_votes_politician_date')
                  AND indisvalid AND indisready) THEN
    RAISE EXCEPTION 'CA_0867: essentials.idx_leg_votes_politician_date is missing or INVALID';
  END IF;

  -- The plan check needs a populated table: on an empty one Postgres rightly ignores every index.
  IF (SELECT reltuples FROM pg_class WHERE oid = 'essentials.legislative_votes'::regclass) < 1000000 THEN
    RETURN;
  END IF;

  -- The member with the most votes in the planner's statistics; reads no table row.
  SELECT (most_common_vals::text::uuid[])[1] INTO v_pid
    FROM pg_stats WHERE schemaname = 'essentials' AND tablename = 'legislative_votes' AND attname = 'politician_id';
  IF v_pid IS NULL THEN
    RAISE EXCEPTION 'CA_0867: no statistics for legislative_votes.politician_id, so the plan was not checked';
  END IF;

  FOR v_line IN EXECUTE format('EXPLAIN SELECT v.id, b.title FROM essentials.legislative_votes v
      LEFT JOIN essentials.legislative_bills b ON b.id = v.bill_id
      WHERE v.politician_id = %L ORDER BY v.vote_date DESC NULLS LAST LIMIT 100', v_pid) LOOP
    v_plan := v_plan || v_line || E'\n';
  END LOOP;
  IF v_plan NOT LIKE '%idx_leg_votes_politician_date%' OR v_plan LIKE '%Sort%' THEN
    RAISE EXCEPTION 'CA_0867: the votes query does not use the new index:%', E'\n' || v_plan;
  END IF;
END $$;
