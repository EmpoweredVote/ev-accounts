-- CA_0752: let the CI read-only role use the `extensions` schema, where PostGIS now lives
--
-- WHY
-- ---
-- Supabase moved PostGIS (and we moved btree_gist) from `public` to `extensions` on 2026-12-16.
-- CC_0619 prepared `ev_ci_read` for that by appending `extensions` to its search_path. That half
-- is in place. The other half was never done: `ev_ci_read` holds no USAGE on schema `extensions`.
--
-- Postgres SILENTLY DROPS a schema the session cannot use from the effective search path. So the
-- role's configured path `"$user", public, extensions` behaves as `"$user", public`, and every bare
-- PostGIS name the CI checks call fails with `42883 function st_isvalid(extensions.geometry) does
-- not exist`. Note the error resolves the column TYPE as `extensions.geometry` (a column's type
-- needs no schema lookup) but not the function: that asymmetry is the fingerprint of a missing
-- USAGE, not of a missing search_path entry.
--
-- CI has been red since the move: the `address-search reachability` job fails on every master push
-- (runs 49884850187, 49914435740, 50121613498), in both of its PostGIS steps:
--   check-address-reachability.mjs       ST_IsValid   -> 42883
--   check-council-district-vintage.mjs   ST_AsGeoJSON -> 42883, every registered city
--
-- WHY CC_0619 LOOKED COMPLETE
-- ---------------------------
-- CC_0619 verified its bare names by running them as `postgres` under a mimicked path. `postgres`
-- holds USAGE (UC) on `extensions`, so the probe could not see a privilege gap. A search_path is a
-- list of names to try; whether each name counts is a separate privilege check, made per role.
--
-- WHAT WAS MEASURED ON PRODUCTION, 2026-12-17 (read-only, before this file)
-- ------------------------------------------------------------------------
--   pg_extension: postgis -> extensions, btree_gist -> extensions
--   ev_ci_read setconfig = {default_transaction_read_only=on, statement_timeout=300s,
--                           idle_in_transaction_session_timeout=60s,
--                           search_path="$user", public, extensions}
--   has_schema_privilege(role, 'extensions', 'USAGE'):
--     ev_ci_read false · ev_api true · anon true · authenticated true
--     civic_spaces_app false · focused_communities_app false
--   EXECUTE on extensions.st_isvalid(extensions.geometry): true for every role above (PUBLIC).
--
-- OLD VALUE (pg_namespace.nspacl for `extensions`, before this file):
--   {postgres=UC/postgres,anon=U/postgres,authenticated=U/postgres,service_role=U/postgres,
--    dashboard_user=UC/postgres,ev_api=U/postgres,trivia_content=U/postgres}
--   Rollback: REVOKE USAGE ON SCHEMA extensions FROM ev_ci_read;
--
-- WHAT THIS DOES NOT DO
-- ---------------------
--   · USAGE only, never CREATE. ev_ci_read stays read-only (default_transaction_read_only=on is
--     asserted unchanged in gate B).
--   · civic_spaces_app and focused_communities_app are left WITHOUT USAGE on purpose. Neither has
--     run a PostGIS statement, and `extensions` also holds `pg_stat_statements`, which those app
--     roles have no reason to read. CC_0619's search_path entry for them is therefore inert until
--     one of them needs PostGIS; grant it then, with the reason.
--   · No deploy: the build filter ignores backend/migrations/**, and nothing in backend/src changes.
--   · A privilege is checked per statement, not at session start, so no pool needs recycling.

BEGIN;

-- Gate A: the pre-image. Prove ev_ci_read still lacks USAGE (as the header records) and that the
-- schema holds PostGIS, before changing anything.
DO $gate_a$
DECLARE
  v_ns text;
BEGIN
  SELECT n.nspname INTO v_ns
  FROM pg_extension e JOIN pg_namespace n ON n.oid = e.extnamespace
  WHERE e.extname = 'postgis';
  IF v_ns IS DISTINCT FROM 'extensions' THEN
    RAISE EXCEPTION 'CA_0752 gate A: postgis lives in %, not extensions. Re-measure before applying.', coalesce(v_ns, '<absent>');
  END IF;
  IF has_schema_privilege('ev_ci_read', 'extensions', 'USAGE') THEN
    RAISE EXCEPTION 'CA_0752 gate A: ev_ci_read already holds USAGE on extensions. The header says it does not; re-measure.';
  END IF;
  RAISE NOTICE 'CA_0752 gate A ok: postgis in extensions, ev_ci_read has no USAGE (the post-verify predicate reads false before the change).';
END
$gate_a$;

GRANT USAGE ON SCHEMA extensions TO ev_ci_read;

-- Gate B: the post-verify.
DO $gate_b$
DECLARE
  v_ro int;
BEGIN
  IF NOT has_schema_privilege('ev_ci_read', 'extensions', 'USAGE') THEN
    RAISE EXCEPTION 'CA_0752 gate B: ev_ci_read still lacks USAGE on extensions.';
  END IF;
  IF has_schema_privilege('ev_ci_read', 'extensions', 'CREATE') THEN
    RAISE EXCEPTION 'CA_0752 gate B: ev_ci_read holds CREATE on extensions. Only USAGE was intended.';
  END IF;
  IF NOT has_function_privilege('ev_ci_read', 'extensions.st_isvalid(extensions.geometry)', 'EXECUTE')
     OR NOT has_function_privilege('ev_ci_read', 'extensions.st_asgeojson(extensions.geometry, integer, integer)', 'EXECUTE') THEN
    RAISE EXCEPTION 'CA_0752 gate B: ev_ci_read cannot EXECUTE the PostGIS functions the CI checks call.';
  END IF;
  SELECT count(*) INTO v_ro
  FROM pg_db_role_setting s JOIN pg_roles r ON r.oid = s.setrole
  CROSS JOIN LATERAL unnest(s.setconfig) cfg
  WHERE r.rolname = 'ev_ci_read'
    AND cfg IN ('default_transaction_read_only=on', 'search_path="$user", public, extensions');
  IF v_ro <> 2 THEN
    RAISE EXCEPTION 'CA_0752 gate B: ev_ci_read kept % of 2 expected settings (read-only flag, search_path).', v_ro;
  END IF;
  IF has_schema_privilege('civic_spaces_app', 'extensions', 'USAGE')
     OR has_schema_privilege('focused_communities_app', 'extensions', 'USAGE') THEN
    RAISE EXCEPTION 'CA_0752 gate B: an app role gained USAGE on extensions. This file grants ev_ci_read only.';
  END IF;
  RAISE NOTICE 'CA_0752 gate B ok: ev_ci_read has USAGE (not CREATE), can execute st_isvalid/st_asgeojson, kept read-only + search_path; app roles untouched.';
END
$gate_b$;

COMMIT;
