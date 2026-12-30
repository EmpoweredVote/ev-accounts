-- CA_0849_ops_statement_read_snapshot_calls.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-29 (PR 2960).
-- APPLIED to prod 2026-12-29 (apply-migration-file.mjs; both gates passed, 4,888 snapshot rows kept).
--
-- WHY: the daily read-volume email (job-health rule (l), src/lib/readVolume.ts) printed each query's running call
-- total as "calls since the last daily check". ops.statement_read_snapshot (CA_0706) kept the blocks and not the
-- calls, so there was nothing to subtract.
--
-- WHAT: one nullable column, ops.statement_read_snapshot.calls. NULL means "saved before calls were kept", and the
-- check then says the number is not known. The table-level grants to ev_api and the RLS policy cover the new column.
--
-- OVERWRITES: nothing. Existing rows get NULL; the next daily check replaces the whole table anyway.
-- ORDER: apply BEFORE the PR's code merges. Code without the column in its INSERT keeps working (it leaves NULL).
-- Rollback: ALTER TABLE ops.statement_read_snapshot DROP COLUMN calls;

BEGIN;

SET LOCAL lock_timeout = '5s';

DO $gate_a$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_attribute
              WHERE attrelid = 'ops.statement_read_snapshot'::regclass AND attname = 'calls' AND NOT attisdropped) THEN
    RAISE EXCEPTION 'CA_0849 gate A: ops.statement_read_snapshot already has a calls column. Re-measure.';
  END IF;
END
$gate_a$;

ALTER TABLE ops.statement_read_snapshot
  ADD COLUMN calls bigint CHECK (calls >= 0);

COMMENT ON COLUMN ops.statement_read_snapshot.calls IS
  'pg_stat_statements calls when the snapshot was taken (CA_0849). NULL: saved before calls were kept.';

DO $gate_b$
BEGIN
  IF NOT (has_column_privilege('ev_api', 'ops.statement_read_snapshot', 'calls', 'SELECT')
          AND has_column_privilege('ev_api', 'ops.statement_read_snapshot', 'calls', 'INSERT')) THEN
    RAISE EXCEPTION 'CA_0849 gate B: ev_api cannot read or write the calls column.';
  END IF;
  IF has_column_privilege('anon', 'ops.statement_read_snapshot', 'calls', 'SELECT')
     OR has_column_privilege('authenticated', 'ops.statement_read_snapshot', 'calls', 'SELECT') THEN
    RAISE EXCEPTION 'CA_0849 gate B: anon or authenticated can read the calls column.';
  END IF;
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'ops.statement_read_snapshot'::regclass) THEN
    RAISE EXCEPTION 'CA_0849 gate B: RLS is off on ops.statement_read_snapshot.';
  END IF;
  RAISE NOTICE 'CA_0849 ok: % snapshot rows kept, calls not yet known.', (SELECT count(*) FROM ops.statement_read_snapshot);
END
$gate_b$;

COMMIT;
