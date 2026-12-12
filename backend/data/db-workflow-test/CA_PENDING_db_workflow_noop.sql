-- =============================================================================
-- CA_PENDING: no-op test of the db-migration workflow (slot, rehearse, apply)
-- =============================================================================
-- Created 2026-12-12 for Chris Andrews. Design: docs/superpowers/specs/2026-12-10-db-approval-workflow-design.md,
-- Phase 1, "proved on one harmless migration".
--
-- WHAT IT CHANGES: nothing. The DO block counts zero rows (`WHERE false`) and its post-verify requires that count.
-- It overwrites no value, so there is no old value to record.
--
-- WATCHED FAILING FIRST. The first version of this file required 1 row, so its first rehearsal must FAIL with
-- "post-verify: expected 1 row, got 0". Only then is the requirement changed to 0 and rehearsed again; that
-- second rehearsal's sha256 is the one the apply must match (R2). The failing rehearsal's sha256 must be refused.
-- =============================================================================
BEGIN;

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM essentials.offices WHERE false;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_PENDING post-verify: expected 1 row, got %', n; END IF;
  RAISE NOTICE 'CA_PENDING post-verify OK: no-op, % rows touched', n;
END $$;

COMMIT;
