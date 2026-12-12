-- =============================================================================
-- CA_0735: read-only login `ev_ci_read` for GitHub Actions' live-DB checks
-- =============================================================================
-- Created 2026-12-11 with Chris Andrews. Design: docs/superpowers/specs/2026-12-10-db-approval-workflow-design.md,
-- phase 0.
--
-- WHY. This repo is public. `DATABASE_URL` was a repository-level Actions secret (set 2026-07-30), readable by any
-- workflow run from any branch, including a workflow file the branch itself rewrote. Measured 2026-12-11 from
-- Supabase's postgres log (a check-address-reachability.mjs query at 23:44 UTC): that secret logs in as `ev_api`,
-- which holds full DML on eight schemas and BYPASSRLS (migration 1386), and, measured 2026-12-11, can read AND
-- write public.users and read inform.compass_responses (member data). So any branch push could take a login that
-- writes production and reads member accounts. This file creates the login CI moves to instead, under a NEW
-- secret, `DATABASE_URL_CI_READ`; the old secret is deleted once CI is green on it.
--
-- WHAT IT CAN DO. SELECT on exactly the relations the 29 CI steps read, listed below, and EXECUTE on one
-- counts-only function. Nothing else: no write privilege, no CREATE, no app_auth, no member-data table.
-- The list was measured, not guessed: every query the 28 Node checks sent on 2026-12-11 was logged and replayed
-- as this role (EXPLAIN, inside a rolled-back transaction), plus the two queries in check-headshot-faces.py.
-- 🔴 A NEW CI CHECK THAT READS ANOTHER TABLE NEEDS A GRANT HERE (in a new migration), and, for a new schema, an
-- entry in READABLE_SCHEMAS in backend/scripts/check-ci-login-readonly.mjs. That check fails on anything readable
-- outside those schemas.
--
-- WHY BYPASSRLS. The checks count rows and compare against baselines. ev_api, which they ran as until now,
-- bypasses RLS; a login that did not would see fewer rows on RLS-enabled tables and could read a real defect as
-- green. BYPASSRLS widens nothing beyond the table grants below: without SELECT on a table it reads nothing.
--
-- WHY NOINHERIT AND NO MEMBERSHIPS. A member of another role holds what that role holds.
--
-- ROLE SETTINGS. default_transaction_read_only = on is a seatbelt, not the fence: a session can SET it off. The
-- fence is the grants. statement_timeout = 300s: the longest check (check-tiger-layer-fidelity) ran 254 s on
-- 2026-12-11, nearly all of it downloading Census files rather than in the database.
--
-- 🔴 NO PASSWORD IN THIS FILE. Migrations are public and committed. The password is set once, from Chris's Mac,
-- with psql's `\password ev_ci_read` (prompts, never echoed, sends only a hash), and pasted straight into
-- `gh secret set DATABASE_URL_CI_READ`. It is never written to a file.
--
-- ⚠ KNOWN, NOT CHANGED HERE: PUBLIC holds USAGE on schema `net`, EXECUTE on net.http_* and INSERT on
-- net.http_request_queue, so this login (like every login) can make the database send an HTTP request.
-- Postgres has no per-role deny; closing it means revoking from PUBLIC, a separate decision.
--
-- APPLIED to production 2026-12-12 00:17 UTC with apply-migration-file.mjs, Chris Andrews's yes. Post-verify OK: reads
-- the 34 granted relations, writes none, no member data. No password set at apply time.
--
-- Rollback: DROP FUNCTION inform.ci_lens_durability_counts(int, uuid); REVOKE ALL ... FROM ev_ci_read on each
-- object below; DROP ROLE ev_ci_read.
-- =============================================================================

-- ── 1. The role. Idempotent: re-running resets the attributes. ───────────────
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ev_ci_read') THEN
    CREATE ROLE ev_ci_read LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOINHERIT BYPASSRLS;
  ELSE
    ALTER ROLE ev_ci_read LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOINHERIT BYPASSRLS;
  END IF;
END $$;

ALTER ROLE ev_ci_read SET default_transaction_read_only = on;
ALTER ROLE ev_ci_read SET statement_timeout = '300s';
ALTER ROLE ev_ci_read SET idle_in_transaction_session_timeout = '60s';

-- ── 2. Schema usage. ─────────────────────────────────────────────────────────
GRANT USAGE ON SCHEMA essentials, inform, connect, steward, transparent_motivations TO ev_ci_read;

-- ── 3. SELECT, table by table. Never `ON ALL TABLES`. ────────────────────────
GRANT SELECT ON
  essentials.chambers,
  essentials.current_office_holders,
  essentials.districts,
  essentials.elections,
  essentials.geofence_boundaries,
  essentials.geofence_child_county,
  essentials.geofence_child_county_stale,
  essentials.governments,
  essentials.office_current_holder,
  essentials.office_next_term,
  essentials.office_terms,
  essentials.offices,
  essentials.politician_images,
  essentials.politician_merges,
  essentials.politicians,
  essentials.quotes,
  essentials.race_candidates,
  essentials.races,
  essentials.readrank_questions,
  inform.compass_lens_topics,
  inform.compass_lenses,
  inform.compass_stance_revisions,
  inform.compass_topic_revisions,
  inform.compass_topic_roles,
  inform.compass_topics,
  inform.compass_topics_current,
  inform.compass_topics_promoted,
  inform.politician_answers,
  inform.politician_context,
  inform.season_questions,
  inform.seasons,
  connect.council_layer_roles,
  steward.migration_slots,
  transparent_motivations.politician_sources
TO ev_ci_read;
-- public.spatial_ref_sys (check-spatial-ref-baseline) is NOT granted here: postgres does not own it and a GRANT
-- is a no-op ("no privileges were granted"). PUBLIC already holds SELECT on it, so this role reads it anyway.

-- ── 4. Lens durability, counts only. ─────────────────────────────────────────
-- CI cannot read the lens tables or public.users (member data), and a public log must not carry an owner id.
-- This function states check-lens-durability.mjs's two conditions in SQL and returns five numbers. The script's
-- full run (a machine with the owner login) calls it too and FAILS if any number differs from what its unit-tested
-- finders computed, and its --selftest checks the function against planted rows at every stage.
--   condition 1: an owner whose account still exists, other than the CI account, removed more than one DISTINCT
--                lens_key in the window, and at least one of those removals is unacknowledged. Acked rows are
--                GROUPED, not dropped.
--   condition 2: an unacknowledged hard_delete under an owner whose account still exists (CI account included).
CREATE OR REPLACE FUNCTION inform.ci_lens_durability_counts(p_window_days int, p_ci_owner uuid)
RETURNS TABLE (removal_events int, unacked int, ci_rows int, multi_owner_groups int, orphan_hard_deletes int)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $fn$
  WITH r AS (
    SELECT h.owner_id, h.lens_key, h.op,
           (u.id IS NOT NULL)          AS owner_exists,
           (h.owner_id = p_ci_owner)   AS owner_is_ci,
           (a.history_id IS NOT NULL)  AS acked
      FROM inform.compass_user_lens_history h
      LEFT JOIN public.users u ON u.id = h.owner_id
      LEFT JOIN inform.compass_lens_alert_acks a ON a.history_id = h.id
     WHERE h.op IN ('soft_delete', 'hard_delete')
       AND h.created_at >= now() - make_interval(days => p_window_days)
  ), groups AS (
    SELECT owner_id
      FROM r
     WHERE owner_exists AND NOT owner_is_ci
     GROUP BY owner_id
    HAVING count(DISTINCT lens_key) > 1 AND bool_or(NOT acked)
  )
  SELECT (SELECT count(*) FROM r)::int,
         (SELECT count(*) FROM r WHERE NOT acked)::int,
         (SELECT count(*) FROM r WHERE owner_is_ci)::int,
         (SELECT count(*) FROM groups)::int,
         (SELECT count(*) FROM r WHERE op = 'hard_delete' AND owner_exists AND NOT acked)::int
$fn$;

COMMENT ON FUNCTION inform.ci_lens_durability_counts(int, uuid) IS
  'Counts only, for public CI logs. Mirrors check-lens-durability.mjs; the full run fails on any mismatch. CA_0735.';

REVOKE ALL ON FUNCTION inform.ci_lens_durability_counts(int, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION inform.ci_lens_durability_counts(int, uuid) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION inform.ci_lens_durability_counts(int, uuid) TO ev_ci_read;

-- ── 5. Post-verify. Every assertion read from the catalog. ───────────────────
DO $$
DECLARE
  r record;
  n int;
  extra text;
  granted text[] := ARRAY[
    'essentials.chambers','essentials.current_office_holders','essentials.districts','essentials.elections',
    'essentials.geofence_boundaries','essentials.geofence_child_county','essentials.geofence_child_county_stale',
    'essentials.governments','essentials.office_current_holder','essentials.office_next_term','essentials.office_terms',
    'essentials.offices','essentials.politician_images','essentials.politician_merges','essentials.politicians',
    'essentials.quotes','essentials.race_candidates','essentials.races','essentials.readrank_questions',
    'inform.compass_lens_topics','inform.compass_lenses','inform.compass_stance_revisions','inform.compass_topic_revisions',
    'inform.compass_topic_roles','inform.compass_topics','inform.compass_topics_current','inform.compass_topics_promoted','inform.politician_answers',
    'inform.politician_context','inform.season_questions','inform.seasons','connect.council_layer_roles',
    'steward.migration_slots','transparent_motivations.politician_sources'];
  public_known text[] := ARRAY['public.geography_columns','public.geometry_columns','public.spatial_ref_sys',
                                'essentials.v_duplicate_person_suspects'];
BEGIN
  SELECT * INTO r FROM pg_roles WHERE rolname = 'ev_ci_read';
  IF r IS NULL THEN RAISE EXCEPTION 'post-verify: ev_ci_read does not exist'; END IF;
  IF r.rolsuper OR r.rolcreaterole OR r.rolcreatedb OR r.rolreplication OR r.rolinherit OR NOT r.rolbypassrls
     OR NOT r.rolcanlogin THEN
    RAISE EXCEPTION 'post-verify: ev_ci_read has the wrong attributes';
  END IF;
  IF NOT (r.rolconfig @> ARRAY['default_transaction_read_only=on']) THEN
    RAISE EXCEPTION 'post-verify: default_transaction_read_only is not set';
  END IF;

  SELECT count(*) INTO n FROM pg_auth_members m JOIN pg_roles x ON x.oid = m.member WHERE x.rolname = 'ev_ci_read';
  IF n > 0 THEN RAISE EXCEPTION 'post-verify: ev_ci_read is a member of % role(s)', n; END IF;

  -- No write privilege on any relation outside the platform schemas.
  SELECT count(*) INTO n
    FROM pg_class c JOIN pg_namespace s ON s.oid = c.relnamespace
   WHERE c.relkind IN ('r','p','v','m','f')
     AND s.nspname NOT IN ('pg_catalog','information_schema','pg_toast','extensions','graphql','graphql_public',
                           'pgbouncer','realtime','storage','vault','supabase_functions','supabase_migrations',
                           'net','cron','pgsodium','pgsodium_masks','auth')
     AND has_table_privilege('ev_ci_read', c.oid, 'INSERT, UPDATE, DELETE, TRUNCATE');
  IF n > 0 THEN RAISE EXCEPTION 'post-verify: ev_ci_read can write % relation(s)', n; END IF;

  -- Member data: none of it.
  SELECT count(*) INTO n
    FROM pg_class c JOIN pg_namespace s ON s.oid = c.relnamespace
   WHERE c.relkind IN ('r','p','v','m','f')
     AND (s.nspname = 'app_auth'
          OR (s.nspname || '.' || c.relname) IN ('public.users','inform.compass_responses','inform.compass_user_lenses',
                                                  'inform.compass_user_lens_history','inform.compass_lens_alert_acks'))
     AND has_table_privilege('ev_ci_read', c.oid, 'SELECT');
  IF n > 0 THEN RAISE EXCEPTION 'post-verify: ev_ci_read can read % member-data relation(s)', n; END IF;

  -- Exactly the grants above. Readable and NOT granted here is allowed only for what PUBLIC already reads
  -- (measured 2026-12-11): the two PostGIS catalog views, public.spatial_ref_sys (which check-spatial-ref-baseline
  -- reads) and essentials.v_duplicate_person_suspects (politician data, not member data).
  SELECT count(*) INTO n
    FROM unnest(granted) g(rel)
   WHERE NOT has_table_privilege('ev_ci_read', g.rel, 'SELECT');
  IF n > 0 THEN RAISE EXCEPTION 'post-verify: % granted relation(s) are not readable', n; END IF;
  SELECT string_agg(s.nspname || '.' || c.relname, ', '), count(*) INTO extra, n
    FROM pg_class c JOIN pg_namespace s ON s.oid = c.relnamespace
   WHERE c.relkind IN ('r','p','v','m','f')
     AND s.nspname IN ('essentials','inform','connect','steward','transparent_motivations','public')
     AND has_table_privilege('ev_ci_read', c.oid, 'SELECT')
     AND (s.nspname || '.' || c.relname) <> ALL (granted || public_known);
  IF n > 0 THEN RAISE EXCEPTION 'post-verify: ev_ci_read can read % unplanned relation(s): %', n, extra; END IF;
  IF NOT has_function_privilege('ev_ci_read', 'inform.ci_lens_durability_counts(int, uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'post-verify: ev_ci_read cannot run the counts function';
  END IF;
  IF has_function_privilege('anon', 'inform.ci_lens_durability_counts(int, uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'post-verify: anon can run the counts function';
  END IF;

  RAISE NOTICE 'CA_0735 post-verify OK: ev_ci_read reads the % granted relations, writes none, no member data', cardinality(granted);
END $$;
