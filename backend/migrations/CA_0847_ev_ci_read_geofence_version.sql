-- CA_0847: let the CI read-only role read the boundary version stamp
--
-- WHY
-- ---
-- PR #2945 lets check-address-reachability.mjs (--shapes auto, master pushes) skip its ST_IsValid pass over every
-- polygon when no boundary has changed for 72 h. It learns that from essentials.geofence_version.bumped_at. ev_ci_read
-- has no SELECT there, so the check falls back to the full pass: 422 MB from disk a push instead of 39 MB
-- (measured on production 2026-12-29).
--
-- The table is one row: a counter, a transaction id and a timestamp. It holds no personal data.
--
-- OLD VALUE, measured on production 2026-12-29:
--   has_table_privilege('ev_ci_read', 'essentials.geofence_version', 'SELECT') = false
--   Rollback: REVOKE SELECT ON essentials.geofence_version FROM ev_ci_read;
--
-- RLS is on with no policy; ev_ci_read has BYPASSRLS, so the grant alone is enough (gate B asserts both).

BEGIN;

DO $gate_a$
BEGIN
  IF has_table_privilege('ev_ci_read', 'essentials.geofence_version', 'SELECT') THEN
    RAISE EXCEPTION 'CA_0847 gate A: ev_ci_read already holds SELECT on essentials.geofence_version. Re-measure.';
  END IF;
END
$gate_a$;

GRANT SELECT ON essentials.geofence_version TO ev_ci_read;

DO $gate_b$
BEGIN
  IF NOT has_table_privilege('ev_ci_read', 'essentials.geofence_version', 'SELECT') THEN
    RAISE EXCEPTION 'CA_0847 gate B: ev_ci_read still lacks SELECT.';
  END IF;
  IF has_table_privilege('ev_ci_read', 'essentials.geofence_version', 'INSERT, UPDATE, DELETE, TRUNCATE') THEN
    RAISE EXCEPTION 'CA_0847 gate B: ev_ci_read holds a write privilege. Only SELECT was intended.';
  END IF;
  IF NOT (SELECT rolbypassrls FROM pg_roles WHERE rolname = 'ev_ci_read') THEN
    RAISE EXCEPTION 'CA_0847 gate B: ev_ci_read no longer bypasses RLS, so the grant alone returns no row.';
  END IF;
  IF (SELECT count(*) FROM essentials.geofence_version WHERE bumped_at IS NOT NULL) <> 1 THEN
    RAISE EXCEPTION 'CA_0847 gate B: expected one stamp row with a date.';
  END IF;
  RAISE NOTICE 'CA_0847 ok: ev_ci_read can read the boundary version stamp, and only read it.';
END
$gate_b$;

COMMIT;
