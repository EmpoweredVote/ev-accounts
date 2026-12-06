-- Migration CA_0468: index legislative_bills by session_id; drop two duplicate unique indexes
--
-- WHY: ADR 0010 § 7 (docs/adr/0010-bill-history-backfill.md), Task 3.1 of the bill-history build-out.
--   1. The Open States backfill and the overlap checks read one session's bills at a time
--      (`WHERE session_id = $1`). No index on essentials.legislative_bills leads with session_id, so
--      today every such read walks the whole table (399k rows; the backfill adds about 464k). The
--      LegiScan importer already runs `WHERE jurisdiction = $1 AND session_id = $2` once per changed
--      session, and benefits too.
--   2. Two unique indexes duplicate a unique CONSTRAINT's own index, column for column:
--        idx_cosponsor  (bill_id, politician_id)       = uq_leg_bill_cosponsors  (constraint, unique)
--        idx_bill_ext   (external_id, jurisdiction)    = uq_leg_bills_ext_juris  (constraint, unique)
--      Neither duplicate backs a constraint (pg_constraint.conindid lists only the uq_ and pkey
--      indexes), so dropping them changes no rule: every ON CONFLICT (bill_id, politician_id) and
--      ON CONFLICT (external_id, jurisdiction) is still inferred from the constraint's index.
--   Measured 2026-12-04 (pg_stat_user_indexes, prod):
--      idx_cosponsor  101 MB, 65,453 scans  | uq_leg_bill_cosponsors 101 MB, 561,543 scans
--      idx_bill_ext    40 MB, 79,345 scans  | uq_leg_bills_ext_juris  40 MB,  14,540 scans
--   The duplicates are scanned only because the planner may pick either of two identical indexes;
--   after the drop it uses the constraint's index for the same lookups. They cost 141 MB and a
--   second write on every bill and cosponsor insert.
--
-- UNDO:
--   DROP INDEX CONCURRENTLY IF EXISTS essentials.idx_leg_bills_session;
--   CREATE UNIQUE INDEX CONCURRENTLY idx_cosponsor ON essentials.legislative_bill_cosponsors USING btree (bill_id, politician_id);
--   CREATE UNIQUE INDEX CONCURRENTLY idx_bill_ext  ON essentials.legislative_bills USING btree (external_id, jurisdiction);
--
-- CRITICAL: CREATE/DROP INDEX CONCURRENTLY cannot run inside a transaction block, so this file has NO
--   BEGIN/COMMIT, and the dry-run and apply tools (which wrap a transaction) cannot run it. Apply it
--   OUTSIDE a transaction, as CA_0445 was:
--       psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f migrations/CA_0468_bill_history_session_index_and_duplicate_drops.sql
--   Do NOT use psql -1 / --single-transaction. CONCURRENTLY takes no lock that blocks reads or writes.
--   Do not apply while the weekly LegiScan job runs (Sundays 14:00 UTC): a concurrent build waits for
--   every open write transaction on the table.
--
-- STATUS: APPLIED 2026-12-04 22:44 UTC (psql via the session pooler; pre-check ok, post-verify ok). idx_leg_bills_session
--   2.8 MB, valid; duplicates gone; EXPLAIN of a WHERE session_id = $1 read now uses idx_leg_bills_session.
--
-- Idempotent: IF NOT EXISTS / IF EXISTS; the pre-check passes with the duplicates already gone.
-- An interrupted CREATE INDEX CONCURRENTLY leaves an INVALID index of the same name, which IF NOT EXISTS
-- would then skip: the post-verify refuses that case. Drop it and re-run.

-- Pre-check: each constraint index that stays is present, valid, unique, and has the same columns as the
-- duplicate it replaces. If not, drop nothing.
DO $$
DECLARE
  pair record;
BEGIN
  FOR pair IN
    SELECT * FROM (VALUES
      ('essentials.uq_leg_bill_cosponsors', 'essentials.idx_cosponsor'),
      ('essentials.uq_leg_bills_ext_juris', 'essentials.idx_bill_ext')
    ) AS v(keep, dup)
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_index k
       WHERE k.indexrelid = to_regclass(pair.keep) AND k.indisvalid AND k.indisunique
         AND EXISTS (SELECT 1 FROM pg_constraint c WHERE c.conindid = k.indexrelid AND c.contype = 'u')
    ) THEN
      RAISE EXCEPTION 'CA_0468: % is missing, invalid, not unique or not a constraint index. Not dropping %.', pair.keep, pair.dup;
    END IF;
    IF to_regclass(pair.dup) IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM pg_index k, pg_index d
       WHERE k.indexrelid = to_regclass(pair.keep) AND d.indexrelid = to_regclass(pair.dup)
         AND k.indrelid = d.indrelid AND k.indkey::text = d.indkey::text AND d.indisunique
         AND k.indpred IS NULL AND d.indpred IS NULL AND k.indexprs IS NULL AND d.indexprs IS NULL
    ) THEN
      RAISE EXCEPTION 'CA_0468: % is not a column-for-column duplicate of %. Not dropping it.', pair.dup, pair.keep;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_constraint c WHERE c.conindid = to_regclass(pair.dup)) THEN
      RAISE EXCEPTION 'CA_0468: % backs a constraint. Not dropping it.', pair.dup;
    END IF;
  END LOOP;
END $$;

SET lock_timeout = '10s';

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_leg_bills_session
  ON essentials.legislative_bills USING btree (session_id);

DROP INDEX CONCURRENTLY IF EXISTS essentials.idx_cosponsor;
DROP INDEX CONCURRENTLY IF EXISTS essentials.idx_bill_ext;

RESET lock_timeout;

-- Post-verify gate: the new index is valid and leads with session_id; the duplicates are gone; the
-- constraint indexes are still valid.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_index i
     WHERE i.indexrelid = to_regclass('essentials.idx_leg_bills_session') AND i.indisvalid
       AND i.indkey[0] = (SELECT attnum FROM pg_attribute
                           WHERE attrelid = 'essentials.legislative_bills'::regclass AND attname = 'session_id')
  ) THEN
    RAISE EXCEPTION 'CA_0468: idx_leg_bills_session missing, INVALID (an interrupted build: drop it and re-run) or not on session_id.';
  END IF;
  IF to_regclass('essentials.idx_cosponsor') IS NOT NULL OR to_regclass('essentials.idx_bill_ext') IS NOT NULL THEN
    RAISE EXCEPTION 'CA_0468: a duplicate index is still present (an interrupted drop leaves it INVALID). Re-run.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_index WHERE indexrelid = to_regclass('essentials.uq_leg_bill_cosponsors') AND indisvalid)
     OR NOT EXISTS (SELECT 1 FROM pg_index WHERE indexrelid = to_regclass('essentials.uq_leg_bills_ext_juris') AND indisvalid) THEN
    RAISE EXCEPTION 'CA_0468: a constraint index is missing or INVALID after the drops.';
  END IF;
END $$;
