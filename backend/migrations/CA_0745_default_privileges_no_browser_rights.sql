BEGIN;

-- =============================================================================
-- CA_0745: a new table in public, trivia or validation_quests is no longer born
--          with every right for signed-out and signed-in callers
-- =============================================================================
-- Created 2026-12-14. Steward slot CA_0745. Author: Chris Andrews.
-- Finding D4-03 of the 2026-12 security audit (ev-cto,
-- reports/security-audit-2026-12/04-database.md).
--
-- THE BUG
-- Default privileges for tables that `postgres` creates gave `anon` and
-- `authenticated` `arwdDxtm` (read, insert, update, delete, truncate, references,
-- trigger, maintain) in three schemas the data API serves or that hold user
-- data. Row security was then the only protection, and nothing forces a
-- migration to switch it on. CA_0744 removed the truncate-class rights this left
-- on 55 existing relations; this stops new ones getting them.
--
-- WHAT THIS DOES
-- For objects created by `postgres` in public, trivia and validation_quests:
--   * tables (and views): anon and authenticated get NOTHING by default;
--   * sequences: anon and authenticated get NOTHING by default.
-- Every other grantee keeps its default (postgres, service_role, ev_api,
-- trivia_content). A migration that wants a browser role to read a new table
-- now grants it in the same file, which docs/agent-rules/migrations.md already
-- requires ("grant only what each role needs").
--
-- WHAT BREAKS, CHECKED FIRST (2026-12-14)
-- * Nothing that exists. Default privileges apply only to objects created
--   after this runs; existing tables keep every grant they hold.
-- * No browser read of a trivia, validation_quests or EV public table appears in
--   pg_stat_statements since its reset on 2026-12-08 (control: the same view
--   records 692 signed-in reads of civic_spaces.connected_profiles).
-- * Civic-Trivia-Championships writes explicit GRANTs in its own migrations
--   (supabase/migrations/*: 6 and 5 GRANT lines in its two table migrations).
-- * empowered-validation-quests subscribes to realtime changes on an existing
--   table; a NEW table it wants realtime on needs GRANT SELECT TO authenticated.
-- * A new table whose rows browser roles may INSERT through a `serial` column
--   also needs GRANT USAGE on that sequence (identity columns do not).
--
-- NOT CHANGED, AND WHY
-- * supabase_admin's own default rule in `public` (same `arwdDxtm` for both
--   roles). postgres cannot change another role's defaults (tried 2026-12-14:
--   "permission denied to change default privileges"). It applies only to
--   objects supabase_admin creates, which are extension objects.
-- * Read-only defaults for anon/authenticated in essentials, meetings,
--   treasury, transparent_motivations, connect, civic, compass_deprecated: out
--   of scope for D4-03, recorded in the root CLAUDE.md for essentials. staging's
--   default is removed by CA_0746.
--
-- VALUES THIS OVERWRITES (pg_default_acl, defaclrole = postgres)
--   public             tables     {postgres=arwdDxtm, anon=arwdDxtm, authenticated=arwdDxtm, service_role=arwdDxtm}
--   public             sequences  {postgres=rwU, anon=rwU, authenticated=rwU, service_role=rwU}
--   trivia             tables     {anon=arwdDxtm, authenticated=arwdDxtm, service_role=arwdDxtm, ev_api=arwd, trivia_content=arwd}
--   trivia             sequences  {anon=rwU, authenticated=rwU, service_role=rwU, ev_api=rU, trivia_content=rU}
--   validation_quests  tables     {anon=arwdDxtm, authenticated=arwdDxtm, service_role=arwdDxtm}
--   validation_quests  sequences  {anon=rwU, authenticated=rwU, service_role=rwU}
-- To undo, per schema:
--   ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA <s> GRANT ALL ON TABLES TO anon, authenticated;
--   ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA <s> GRANT ALL ON SEQUENCES TO anon, authenticated;
-- =============================================================================

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON TABLES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON SEQUENCES FROM anon, authenticated;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA trivia
  REVOKE ALL ON TABLES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA trivia
  REVOKE ALL ON SEQUENCES FROM anon, authenticated;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA validation_quests
  REVOKE ALL ON TABLES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA validation_quests
  REVOKE ALL ON SEQUENCES FROM anon, authenticated;

-- -----------------------------------------------------------------------------
-- Post-verify. Creates a probe table and sequence in each schema, as postgres,
-- and measures what each role was given. The probes live inside an inner block
-- that always ends by raising SQLSTATE EV745, which the block catches: Postgres
-- then rolls the inner block back, probes included. So nothing is left behind and
-- the file needs no DROP. Any real failure raises P0001, which is not caught and
-- aborts the migration.
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  s          text;
  r          text;
  p          text;
  n_bad      int := 0;
  bad_list   text := '';
  keep       record;
BEGIN
  BEGIN
    CREATE TABLE public._ca0745_probe (id serial PRIMARY KEY);
    CREATE TABLE trivia._ca0745_probe (id serial PRIMARY KEY);
    CREATE TABLE validation_quests._ca0745_probe (id serial PRIMARY KEY);

    FOREACH s IN ARRAY ARRAY['public', 'trivia', 'validation_quests'] LOOP
      FOREACH r IN ARRAY ARRAY['anon', 'authenticated'] LOOP
        FOREACH p IN ARRAY ARRAY['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER', 'MAINTAIN'] LOOP
          IF has_table_privilege(r, format('%I._ca0745_probe', s), p) THEN
            n_bad := n_bad + 1;
            bad_list := bad_list || format('%s table %s %s; ', s, r, p);
          END IF;
        END LOOP;
        FOREACH p IN ARRAY ARRAY['USAGE', 'SELECT', 'UPDATE'] LOOP
          IF has_sequence_privilege(r, format('%I._ca0745_probe_id_seq', s), p) THEN
            n_bad := n_bad + 1;
            bad_list := bad_list || format('%s sequence %s %s; ', s, r, p);
          END IF;
        END LOOP;
      END LOOP;
    END LOOP;
    IF n_bad <> 0 THEN
      RAISE EXCEPTION 'CA_0745: a new object still grants browser roles % right(s): %', n_bad, bad_list;
    END IF;

    -- Every other grantee keeps its default.
    FOR keep IN
      SELECT * FROM (VALUES
        ('public', 'service_role', 'DELETE'), ('public', 'service_role', 'TRUNCATE'),
        ('trivia', 'service_role', 'DELETE'), ('trivia', 'ev_api', 'DELETE'),
        ('trivia', 'trivia_content', 'INSERT'),
        ('validation_quests', 'service_role', 'DELETE')
      ) v(sch, rol, priv)
    LOOP
      IF NOT has_table_privilege(keep.rol, format('%I._ca0745_probe', keep.sch), keep.priv) THEN
        RAISE EXCEPTION 'CA_0745: % lost its default % in %', keep.rol, keep.priv, keep.sch;
      END IF;
    END LOOP;
    IF NOT has_sequence_privilege('trivia_content', 'trivia._ca0745_probe_id_seq', 'USAGE')
       OR NOT has_sequence_privilege('service_role', 'public._ca0745_probe_id_seq', 'USAGE') THEN
      RAISE EXCEPTION 'CA_0745: another role lost its default sequence USAGE';
    END IF;

    RAISE EXCEPTION 'probes checked' USING ERRCODE = 'EV745';
  EXCEPTION WHEN SQLSTATE 'EV745' THEN
    NULL;  -- the inner block, probes included, is rolled back here
  END;

  IF EXISTS (SELECT 1 FROM pg_class WHERE relname LIKE '\_ca0745\_probe%') THEN
    RAISE EXCEPTION 'CA_0745: a probe object was left behind';
  END IF;

  RAISE NOTICE 'CA_0745: new tables and sequences in public, trivia, validation_quests give anon and authenticated nothing; other grantees keep their defaults; probes rolled back';
END $$;

COMMIT;
