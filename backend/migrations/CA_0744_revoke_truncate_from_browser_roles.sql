BEGIN;

-- =============================================================================
-- CA_0744: signed-out and signed-in callers lose TRUNCATE, TRIGGER, REFERENCES
--          and MAINTAIN on every EV table and view that granted them
-- =============================================================================
-- Created 2026-12-14. Steward slot CA_0744. Author: Chris Andrews.
-- Finding D4-08 of the 2026-12 security audit (ev-cto,
-- reports/security-audit-2026-12/04-database.md).
--
-- THE BUG
-- `anon` held TRUNCATE on 39 tables and `authenticated` on 43 (public, trivia,
-- validation_quests, civic_spaces). Row security does not stop a TRUNCATE. The
-- Supabase data API has no truncate call, so this is not reachable today; it
-- becomes reachable through any SQL-injection bug in a function a browser role
-- may call. The rights came from default privileges (D4-03, CA_0745), which gave
-- the two roles `arwdDxtm` (every right) on each new table in those schemas.
--
-- WHAT THIS DOES
-- Revokes four rights from `anon` and `authenticated` on the 55 relations owned
-- by `postgres` that grant any of them (measured 2026-12-14, list below):
--   TRUNCATE    empty a table, past row security          (the finding)
--   MAINTAIN    VACUUM, ANALYZE, REINDEX, CLUSTER, and LOCK TABLE in any mode,
--               which lets a caller block every reader of the table (Postgres 17)
--   TRIGGER     create a trigger on the table
--   REFERENCES  create a foreign key pointing at the table
-- No browser caller needs any of them: the data API issues only SELECT, INSERT,
-- UPDATE and DELETE. Those four DML rights are NOT touched; the post-verify
-- counts them before and after and requires them equal.
--
-- NOT CHANGED, AND WHY
-- * public.spatial_ref_sys, net._http_response, net.http_request_queue and two
--   PostGIS views are owned by supabase_admin. A REVOKE by postgres is a no-op
--   there (tried 2026-12-14: "no privileges could be revoked"). D4-02 / D4-09,
--   ev-cto decision 0006.
-- * New tables: CA_0745 changes the default privileges so they are not born
--   with these rights.
--
-- VALUES THIS OVERWRITES (rights removed, per relation; owner postgres)
--   civic_spaces.action_log                          table  authenticated:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN
--   civic_spaces.blocks                              table  authenticated:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN
--   civic_spaces.flags                               table  authenticated:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN
--   public.access_requests                           table  anon:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN authenticated:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN
--   public.action_log                                view   authenticated:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN
--   public.admin_audit_log                           table  anon:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN authenticated:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN
--   public.admin_users                               table  anon:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN authenticated:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN
--   public.blocks                                    view   authenticated:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN
--   public.calibration_lapse_runs                    table  anon:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN authenticated:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN
--   public.civic_notifications                       view   authenticated:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN
--   public.connected_profiles                        view   authenticated:MAINTAIN
--   public.cta_events                                table  anon:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN authenticated:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN
--   public.flags                                     view   authenticated:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN
--   public.follows                                   view   authenticated:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN
--   public.friendships                               view   authenticated:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN
--   public.moderators                                view   authenticated:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN
--   public.notification_events                       table  anon:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN authenticated:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN
--   public.notifications                             table  anon:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN authenticated:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN
--   public.politician_id_bridge                      table  anon:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN authenticated:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN
--   public.posts                                     view   authenticated:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN
--   public.replies                                   view   authenticated:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN
--   public.role_audit_log                            table  anon:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN authenticated:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN
--   public.roles                                     table  anon:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN authenticated:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN
--   public.slice_members                             view   authenticated:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN
--   public.slices                                    view   authenticated:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN
--   public.source_verifications                      table  anon:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN authenticated:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN
--   public.user_roles                                table  anon:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN authenticated:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN
--   public.users                                     table  anon:MAINTAIN authenticated:MAINTAIN
--   public.users_public                              view   anon:MAINTAIN authenticated:MAINTAIN
--   trivia.bobit_progress                            table  anon:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN authenticated:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN
--   trivia.claim_fingerprints                        table  anon:TRIGGER,REFERENCES,MAINTAIN authenticated:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN
--   trivia.collection_questions                      table  anon:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN authenticated:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN
--   trivia.collection_topics                         table  anon:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN authenticated:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN
--   trivia.collections                               table  anon:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN authenticated:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN
--   trivia.election_races                            table  anon:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN authenticated:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN
--   trivia.generation_jobs                           table  anon:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN authenticated:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN
--   trivia.player_prefs                              table  anon:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN authenticated:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN
--   trivia.player_stats                              table  anon:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN authenticated:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN
--   trivia.question_flags                            table  anon:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN authenticated:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN
--   trivia.questions                                 table  anon:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN authenticated:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN
--   trivia.topics                                    table  anon:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN authenticated:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN
--   trivia.user_collection_mutes                     table  anon:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN authenticated:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN
--   validation_quests.admin_override_log             table  anon:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN authenticated:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN
--   validation_quests.ai_agent_credentials           table  anon:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN authenticated:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN
--   validation_quests.consensus_records              table  anon:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN authenticated:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN
--   validation_quests.gem_reward_events              table  anon:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN authenticated:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN
--   validation_quests.quest_assignments              table  anon:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN authenticated:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN
--   validation_quests.quest_contests                 table  anon:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN authenticated:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN
--   validation_quests.user_notification_preferences  table  anon:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN authenticated:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN
--   validation_quests.user_notifications             table  anon:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN authenticated:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN
--   validation_quests.user_quest_assignments         table  anon:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN authenticated:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN
--   validation_quests.user_veracity_profiles         table  anon:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN authenticated:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN
--   validation_quests.veracity_event_logs            table  anon:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN authenticated:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN
--   validation_quests.verification_quests            table  anon:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN authenticated:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN
--   validation_quests.verification_submissions       table  anon:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN authenticated:TRUNCATE,TRIGGER,REFERENCES,MAINTAIN
-- To undo one relation:
--   GRANT TRUNCATE, TRIGGER, REFERENCES, MAINTAIN ON <relation> TO anon, authenticated;
-- (only the roles and rights listed for it above).
-- =============================================================================

-- DML rights the two roles hold anywhere, BEFORE: must be identical after.
CREATE TEMP TABLE _ca0744_dml ON COMMIT DROP AS
  SELECT n.nspname, c.relname, r.rolname, p.priv
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
   CROSS JOIN (VALUES ('anon'), ('authenticated')) r(rolname)
   CROSS JOIN (VALUES ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE')) p(priv)
   WHERE c.relkind IN ('r', 'p', 'v', 'm', 'f')
     AND n.nspname NOT IN ('pg_catalog', 'information_schema')
     AND has_table_privilege(r.rolname, c.oid, p.priv);

REVOKE TRUNCATE, TRIGGER, REFERENCES, MAINTAIN ON TABLE
  civic_spaces.action_log,
  civic_spaces.blocks,
  civic_spaces.flags,
  public.access_requests,
  public.action_log,
  public.admin_audit_log,
  public.admin_users,
  public.blocks,
  public.calibration_lapse_runs,
  public.civic_notifications,
  public.connected_profiles,
  public.cta_events,
  public.flags,
  public.follows,
  public.friendships,
  public.moderators,
  public.notification_events,
  public.notifications,
  public.politician_id_bridge,
  public.posts,
  public.replies,
  public.role_audit_log,
  public.roles,
  public.slice_members,
  public.slices,
  public.source_verifications,
  public.user_roles,
  public.users,
  public.users_public,
  trivia.bobit_progress,
  trivia.claim_fingerprints,
  trivia.collection_questions,
  trivia.collection_topics,
  trivia.collections,
  trivia.election_races,
  trivia.generation_jobs,
  trivia.player_prefs,
  trivia.player_stats,
  trivia.question_flags,
  trivia.questions,
  trivia.topics,
  trivia.user_collection_mutes,
  validation_quests.admin_override_log,
  validation_quests.ai_agent_credentials,
  validation_quests.consensus_records,
  validation_quests.gem_reward_events,
  validation_quests.quest_assignments,
  validation_quests.quest_contests,
  validation_quests.user_notification_preferences,
  validation_quests.user_notifications,
  validation_quests.user_quest_assignments,
  validation_quests.user_veracity_profiles,
  validation_quests.veracity_event_logs,
  validation_quests.verification_quests,
  validation_quests.verification_submissions
FROM anon, authenticated;

-- -----------------------------------------------------------------------------
-- Post-verify. Measures what the two roles can actually do, not only the ACL.
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  n_left      int;
  n_before    int;
  n_after     int;
  n_diff      int;
  left_list   text;
BEGIN
  -- 1. No relation owned by postgres still grants any of the four rights.
  SELECT count(*), string_agg(n.nspname || '.' || c.relname || ' ' || r.rolname || ' ' || p.priv, '; ')
    INTO n_left, left_list
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
   CROSS JOIN (VALUES ('anon'), ('authenticated')) r(rolname)
   CROSS JOIN (VALUES ('TRUNCATE'), ('TRIGGER'), ('REFERENCES'), ('MAINTAIN')) p(priv)
   WHERE c.relkind IN ('r', 'p', 'v', 'm', 'f')
     AND c.relowner = 'postgres'::regrole
     AND n.nspname NOT IN ('pg_catalog', 'information_schema')
     AND has_table_privilege(r.rolname, c.oid, p.priv);
  IF n_left <> 0 THEN
    RAISE EXCEPTION 'CA_0744: % grant(s) remain: %', n_left, left_list;
  END IF;

  -- 2. The DML rights are exactly what they were.
  SELECT count(*) INTO n_before FROM _ca0744_dml;
  SELECT count(*) INTO n_after
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
   CROSS JOIN (VALUES ('anon'), ('authenticated')) r(rolname)
   CROSS JOIN (VALUES ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE')) p(priv)
   WHERE c.relkind IN ('r', 'p', 'v', 'm', 'f')
     AND n.nspname NOT IN ('pg_catalog', 'information_schema')
     AND has_table_privilege(r.rolname, c.oid, p.priv);
  SELECT count(*) INTO n_diff FROM _ca0744_dml d
   WHERE NOT has_table_privilege(d.rolname, format('%I.%I', d.nspname, d.relname)::regclass, d.priv);
  IF n_before = 0 OR n_after <> n_before OR n_diff <> 0 THEN
    RAISE EXCEPTION 'CA_0744: DML rights changed (before %, after %, lost %)', n_before, n_after, n_diff;
  END IF;

  -- 3. A real TRUNCATE as each role is refused. Both tables are referenced by no
  --    foreign key, so a refusal can only be the permission check. Permission is
  --    checked before the lock is taken, so a refused call locks nothing. If either
  --    TRUNCATE ever succeeded, the RAISE below aborts the migration and the
  --    TRUNCATE rolls back with it.
  BEGIN
    SET LOCAL ROLE anon;
    TRUNCATE trivia.user_collection_mutes;
    RESET ROLE;
    RAISE EXCEPTION 'CA_0744: anon could TRUNCATE trivia.user_collection_mutes';
  EXCEPTION WHEN insufficient_privilege THEN
    RESET ROLE;
  END;
  BEGIN
    SET LOCAL ROLE authenticated;
    TRUNCATE civic_spaces.flags;
    RESET ROLE;
    RAISE EXCEPTION 'CA_0744: authenticated could TRUNCATE civic_spaces.flags';
  EXCEPTION WHEN insufficient_privilege THEN
    RESET ROLE;
  END;

  RAISE NOTICE 'CA_0744: 0 TRUNCATE/TRIGGER/REFERENCES/MAINTAIN grants left on postgres-owned relations; % DML grants unchanged; TRUNCATE refused for anon and authenticated',
    n_after;
END $$;

COMMIT;
