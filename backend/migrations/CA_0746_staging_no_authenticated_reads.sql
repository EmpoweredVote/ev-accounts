BEGIN;

-- =============================================================================
-- CA_0746: signed-in callers lose every right on the staging review tables
-- =============================================================================
-- Created 2026-12-14. Steward slot CA_0746. Author: Chris Andrews.
-- Finding D4-07 of the 2026-12 security audit (ev-cto,
-- reports/security-audit-2026-12/04-database.md).
--
-- THE FINDING
-- Each of the six `staging` tables (review queues for politicians, stances and
-- building photos, with their reviewer logs) granted SELECT to `authenticated`
-- and carried a read policy of `USING (true)` for it. So every signed-in user
-- held a right to every row, reviewer logs included.
--
-- HOW REACHABLE IT WAS (measured 2026-12-14)
-- Not through a browser today: `staging` is not in the data API's served
-- schemas (authenticator's pgrst.db_schemas). It was one config change away,
-- and reachable through any SQL-injection bug in a function a browser may call.
--
-- WHO READS STAGING, CHECKED FIRST
-- * backend/src/lib/stagingService.ts, over the `ev_api` connection (bypasses
--   row security). Its header already says `supabaseAnon.schema('staging')`
--   would fail. Unchanged.
-- * No browser read of staging appears in pg_stat_statements since its reset on
--   2026-12-08 (control: the same view records 692 signed-in reads of
--   civic_spaces.connected_profiles).
-- * No front end in the workspace calls `.schema('staging')`.
-- * No view outside staging reads a staging table, and staging has no function.
--
-- WHAT THIS DOES
-- 1. Drops the six "<table>: authenticated read" policies. Row security stays
--    ON, so with no policy a non-bypassing role sees nothing.
-- 2. Revokes SELECT on the six tables, and USAGE on the schema, from
--    `authenticated`.
-- 3. Removes the default that gave `authenticated` SELECT on each new staging
--    table.
-- ev_api, service_role and postgres keep every right they hold.
--
-- VALUES THIS OVERWRITES
--   policies, each  FOR SELECT TO authenticated USING (true):
--     "building_photo_review_logs: authenticated read"  ON staging.building_photo_review_logs
--     "building_photos: authenticated read"             ON staging.building_photos
--     "politician_review_logs: authenticated read"      ON staging.politician_review_logs
--     "politicians: authenticated read"                 ON staging.politicians
--     "review_logs: authenticated read"                 ON staging.review_logs
--     "stances: authenticated read"                     ON staging.stances
--   relacl, each of the six:
--     {postgres=arwdDxtm/postgres,authenticated=r/postgres,service_role=arwdDxtm/postgres,ev_api=arwd/postgres}
--   schema staging nspacl:
--     {postgres=UC/postgres,authenticated=U/postgres,service_role=U/postgres,ev_api=U/postgres}
--   pg_default_acl (postgres, staging, tables):
--     {authenticated=r/postgres,service_role=arwdDxtm/postgres,ev_api=arwd/postgres}
-- To undo: GRANT USAGE ON SCHEMA staging TO authenticated; GRANT SELECT ON the
-- six tables TO authenticated; recreate each policy FOR SELECT TO authenticated
-- USING (true); ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA staging
-- GRANT SELECT ON TABLES TO authenticated.
-- =============================================================================

DROP POLICY IF EXISTS "building_photo_review_logs: authenticated read" ON staging.building_photo_review_logs;
DROP POLICY IF EXISTS "building_photos: authenticated read"            ON staging.building_photos;
DROP POLICY IF EXISTS "politician_review_logs: authenticated read"     ON staging.politician_review_logs;
DROP POLICY IF EXISTS "politicians: authenticated read"                ON staging.politicians;
DROP POLICY IF EXISTS "review_logs: authenticated read"                ON staging.review_logs;
DROP POLICY IF EXISTS "stances: authenticated read"                    ON staging.stances;

REVOKE SELECT ON TABLE
  staging.building_photo_review_logs,
  staging.building_photos,
  staging.politician_review_logs,
  staging.politicians,
  staging.review_logs,
  staging.stances
FROM authenticated;

REVOKE USAGE ON SCHEMA staging FROM authenticated;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA staging
  REVOKE ALL ON TABLES FROM authenticated;

-- -----------------------------------------------------------------------------
-- Post-verify. Measures what `authenticated` can actually do.
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  n_tables   int;
  n_rights   int;
  n_policies int;
  n_rls_off  int;
  n_kept     int;
  denied     boolean := false;
BEGIN
  SELECT count(*) INTO n_tables FROM pg_class
   WHERE relnamespace = 'staging'::regnamespace AND relkind IN ('r', 'p');
  IF n_tables < 6 THEN
    RAISE EXCEPTION 'CA_0746: expected at least 6 staging tables, found %', n_tables;
  END IF;

  SELECT count(*) INTO n_rights
    FROM pg_class c
   CROSS JOIN (VALUES ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE')) p(priv)
   WHERE c.relnamespace = 'staging'::regnamespace AND c.relkind IN ('r', 'p', 'v', 'm')
     AND (has_table_privilege('authenticated', c.oid, p.priv) OR has_table_privilege('anon', c.oid, p.priv));
  IF n_rights <> 0 OR has_schema_privilege('authenticated', 'staging', 'USAGE')
     OR has_schema_privilege('anon', 'staging', 'USAGE') THEN
    RAISE EXCEPTION 'CA_0746: a browser role still holds % table right(s) or schema USAGE on staging', n_rights;
  END IF;

  SELECT count(*) INTO n_policies FROM pg_policies
   WHERE schemaname = 'staging' AND roles && ARRAY['anon', 'authenticated', 'public']::name[];
  SELECT count(*) INTO n_rls_off FROM pg_class
   WHERE relnamespace = 'staging'::regnamespace AND relkind IN ('r', 'p') AND NOT relrowsecurity;
  IF n_policies <> 0 OR n_rls_off <> 0 THEN
    RAISE EXCEPTION 'CA_0746: % browser policy(ies) remain, % table(s) have row security off', n_policies, n_rls_off;
  END IF;

  -- The API's own login keeps its rights on every table.
  SELECT count(*) INTO n_kept FROM pg_class c
   WHERE c.relnamespace = 'staging'::regnamespace AND c.relkind IN ('r', 'p')
     AND has_table_privilege('ev_api', c.oid, 'SELECT') AND has_table_privilege('ev_api', c.oid, 'UPDATE')
     AND has_table_privilege('service_role', c.oid, 'SELECT');
  IF n_kept <> n_tables THEN
    RAISE EXCEPTION 'CA_0746: ev_api or service_role lost rights (% of % tables kept)', n_kept, n_tables;
  END IF;

  -- A real read as a signed-in caller is refused.
  BEGIN
    SET LOCAL ROLE authenticated;
    PERFORM 1 FROM staging.review_logs LIMIT 1;
    RESET ROLE;
  EXCEPTION WHEN insufficient_privilege THEN
    RESET ROLE;
    denied := true;
  END;
  IF NOT denied THEN
    RAISE EXCEPTION 'CA_0746: authenticated could still read staging.review_logs';
  END IF;

  RAISE NOTICE 'CA_0746: authenticated holds no right on % staging table(s) and no schema USAGE; ev_api and service_role unchanged', n_tables;
END $$;

COMMIT;
