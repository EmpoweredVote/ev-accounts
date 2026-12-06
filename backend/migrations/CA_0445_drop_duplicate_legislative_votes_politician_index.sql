-- Migration CA_0445: drop the duplicate politician_id index on essentials.legislative_votes
--
-- WHY: ev-cto decision 0038 (Disk IO budget), task Part A4. idx_essentials_legislative_votes_politician_id
--   is (politician_id) alone. The unique idx_leg_vote is (politician_id, bill_id, session_id,
--   external_vote_id), so it already serves every `WHERE politician_id = $1` lookup. The single-column
--   index only costs disk and a write on every vote insert/update (LegiScan imports).
--   Measured 2026-11-29 (pg_stat_user_indexes): duplicate 150 MB, 1,514 scans; idx_leg_vote 1,485 MB,
--   10,678 scans, unique and valid. The planner picks the small one today only because it is smaller;
--   after the drop it uses idx_leg_vote (checked with EXPLAIN after apply).
--
-- UNDO: CREATE INDEX CONCURRENTLY idx_essentials_legislative_votes_politician_id
--         ON essentials.legislative_votes USING btree (politician_id);
--
-- CRITICAL: DROP INDEX CONCURRENTLY cannot run inside a transaction block, so this file has NO
--   BEGIN/COMMIT. Apply it OUTSIDE a transaction (same rule as CA_0316, CA_0386):
--       psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f migrations/CA_0445_drop_duplicate_legislative_votes_politician_index.sql
--   Do NOT use psql -1 / --single-transaction. CONCURRENTLY takes no lock that blocks reads or writes.
--
-- STATUS: APPLIED 2026-11-29 (pre-check ok, dropped, post-verify ok; EXPLAIN by politician_id now uses idx_leg_vote, cost 2647 -> 2687).
--
-- Idempotent: the pre-check passes with the duplicate already gone; IF EXISTS on the drop.

-- Pre-check: the covering unique index exists, is valid, and leads with politician_id.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_index i
     WHERE i.indexrelid = to_regclass('essentials.idx_leg_vote')
       AND i.indisvalid AND i.indisunique
       AND i.indkey[0] = (SELECT attnum FROM pg_attribute
                           WHERE attrelid = 'essentials.legislative_votes'::regclass
                             AND attname = 'politician_id')
  ) THEN
    RAISE EXCEPTION 'CA_0445: idx_leg_vote is missing, invalid, not unique or does not lead with politician_id. Not dropping.';
  END IF;
END $$;

SET lock_timeout = '10s';

DROP INDEX CONCURRENTLY IF EXISTS essentials.idx_essentials_legislative_votes_politician_id;

RESET lock_timeout;

-- Post-verify gate: the duplicate is gone and idx_leg_vote is still valid.
DO $$
BEGIN
  IF to_regclass('essentials.idx_essentials_legislative_votes_politician_id') IS NOT NULL THEN
    RAISE EXCEPTION 'CA_0445: duplicate index still present (an interrupted drop leaves it INVALID). Re-run.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_index WHERE indexrelid = to_regclass('essentials.idx_leg_vote') AND indisvalid) THEN
    RAISE EXCEPTION 'CA_0445: idx_leg_vote missing or INVALID after the drop.';
  END IF;
END $$;
