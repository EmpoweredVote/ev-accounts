-- CA_0461 — members lose direct write access to their profile and name records (the public-name back door).
--
-- WHY: the public name has rules (sign-up redesign D13-D16): shape, blocklist, official names, uniqueness, one change
-- per 30 days, a history row and a 90-day hold on the old name, all inside behavior.change_pseudonym. Measured on
-- prod 2026-12-04 (read-only), three records let a signed-in member write their own row directly, past every one of
-- those rules:
--   * civic_spaces.connected_profiles: policy "connected_profiles_update_own" (user_id = civic_spaces.current_user_id(),
--     which reads the WorkOS external_id claim, so it WORKS with today's tokens) over a table-level UPDATE grant. A
--     member could change not only display_name but tier, account_standing and is_suspended: a suspended member could
--     unsuspend themselves.
--   * connect.connected_profiles and public.users: policies "owner update" on auth.uid() = user_id / id. auth.uid() casts
--     the token's sub to uuid; a WorkOS sub is not a uuid, so these fail for today's tokens. A legacy Supabase token
--     (still accepted during the decision-0002 window) would pass, and the row's every column (gems, XP, verification,
--     standing on connected_profiles) was open to it.
-- Nothing legitimate uses these paths. Searched 2026-12-04: no app (civic-spaces, focused-communities, CTC, read-rank,
-- essentials, CompassV2, Empowered-Listening, treasury-tracker, validation-quests, ev-ui) writes connected_profiles or
-- users from the browser. The one server route that wrote public.users with the member's token (PATCH /api/account/me)
-- now refuses a name and writes avatar_url with the server connection (same change). All 22 database functions whose
-- body writes users or connected_profiles are SECURITY DEFINER (pg_proc, 2026-12-04; control: behavior.change_pseudonym
-- found by the same search), so they are untouched by a revoke from authenticated/anon.
--
-- WHAT: revoke every write privilege from anon and authenticated on the three tables and the three views over them;
-- drop the three owner-update policies (dead once the grant is gone, and a trap if a grant ever came back). SELECT and
-- the SELECT policies are kept. ev_api, civic_spaces_app, postgres and service_role keep what they hold.
--
-- 🔴 OVERWRITES GRANTS AND POLICIES. Old values, read on prod 2026-12-04:
--   table-level grants
--     civic_spaces.connected_profiles      authenticated: DELETE,INSERT,SELECT,UPDATE
--     connect.connected_profiles           anon: SELECT | authenticated: INSERT,SELECT,UPDATE
--     connect.connected_profiles_public    anon: SELECT | authenticated: INSERT,SELECT,UPDATE          (view)
--     public.connected_profiles            authenticated: DELETE,INSERT,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE (view)
--     public.users                         anon and authenticated: DELETE,INSERT,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE
--     public.users_public                  anon and authenticated: DELETE,INSERT,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE (view)
--   policies dropped
--     civic_spaces.connected_profiles "connected_profiles_update_own"  UPDATE TO authenticated
--         USING (user_id = civic_spaces.current_user_id()) WITH CHECK (user_id = civic_spaces.current_user_id())
--     connect.connected_profiles "connected_profiles: owner update"    UPDATE TO authenticated
--         USING (((SELECT auth.uid()) = user_id) AND (deleted_at IS NULL)) WITH CHECK (same)
--     public.users "users: owner update"                               UPDATE TO authenticated
--         USING (((SELECT auth.uid()) = id) AND (deleted_at IS NULL)) WITH CHECK (same)
-- All three were PERMISSIVE.
-- Overwrites no data.
-- APPLIED to prod 2026-12-04 with apply-migration-file.mjs (dry run OK first; a tampered copy without the civic_spaces
-- revoke failed the gate). Read back after: anon/authenticated hold SELECT only on all six; only the three SELECT
-- policies remain; ev_api and civic_spaces_app keep UPDATE. Applied before the PATCH /me code merges (safe: no screen
-- uses the revoked paths, and the server writes with its own role for WorkOS sign-ins).

BEGIN;

REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON civic_spaces.connected_profiles FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON connect.connected_profiles      FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON connect.connected_profiles_public FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.connected_profiles       FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.users                    FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.users_public             FROM anon, authenticated;

DROP POLICY IF EXISTS "connected_profiles_update_own"    ON civic_spaces.connected_profiles;
DROP POLICY IF EXISTS "connected_profiles: owner update" ON connect.connected_profiles;
DROP POLICY IF EXISTS "users: owner update"              ON public.users;

DO $$
DECLARE
  r record;
  v_rel text;
  v_role text;
  v_priv text;
BEGIN
  -- 1. No write privilege, table-level or on display_name, for anon or authenticated on any of the six.
  FOREACH v_rel IN ARRAY ARRAY['civic_spaces.connected_profiles','connect.connected_profiles',
                               'connect.connected_profiles_public','public.connected_profiles',
                               'public.users','public.users_public'] LOOP
    FOREACH v_role IN ARRAY ARRAY['anon','authenticated'] LOOP
      FOREACH v_priv IN ARRAY ARRAY['INSERT','UPDATE','DELETE','TRUNCATE'] LOOP
        IF has_table_privilege(v_role, v_rel, v_priv) THEN
          RAISE EXCEPTION 'CA_0461: % still has % on %', v_role, v_priv, v_rel;
        END IF;
      END LOOP;
      IF has_column_privilege(v_role, v_rel, 'display_name', 'UPDATE') THEN
        RAISE EXCEPTION 'CA_0461: % can still UPDATE %.display_name', v_role, v_rel;
      END IF;
    END LOOP;
  END LOOP;

  -- 2. Reads kept: members still read their own rows through the SELECT policies.
  IF NOT has_table_privilege('authenticated', 'civic_spaces.connected_profiles', 'SELECT')
     OR NOT has_table_privilege('authenticated', 'connect.connected_profiles', 'SELECT')
     OR NOT has_table_privilege('authenticated', 'public.users', 'SELECT') THEN
    RAISE EXCEPTION 'CA_0461: authenticated lost SELECT';
  END IF;

  -- 3. The server roles keep their writes (positive control: the check above is not blind to a role that has it).
  IF NOT has_table_privilege('ev_api', 'connect.connected_profiles', 'UPDATE')
     OR NOT has_table_privilege('ev_api', 'public.users', 'UPDATE')
     OR NOT has_table_privilege('civic_spaces_app', 'civic_spaces.connected_profiles', 'UPDATE') THEN
    RAISE EXCEPTION 'CA_0461: a server role lost UPDATE';
  END IF;

  -- 4. No UPDATE/INSERT/DELETE/ALL policy for anon/authenticated/public remains on the three tables.
  FOR r IN SELECT schemaname, tablename, policyname, cmd FROM pg_policies
            WHERE (schemaname, tablename) IN (('civic_spaces','connected_profiles'),('connect','connected_profiles'),('public','users'))
              AND cmd <> 'SELECT'
              AND roles && ARRAY['anon','authenticated','public']::name[] LOOP
    RAISE EXCEPTION 'CA_0461: write policy % (%) remains on %.%', r.policyname, r.cmd, r.schemaname, r.tablename;
  END LOOP;

  -- 5. RLS still on for the three tables.
  IF EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
              WHERE (n.nspname, c.relname) IN (('civic_spaces','connected_profiles'),('connect','connected_profiles'),('public','users'))
                AND NOT c.relrowsecurity) THEN
    RAISE EXCEPTION 'CA_0461: RLS is off on one of the three tables';
  END IF;

  RAISE NOTICE 'CA_0461 OK: anon/authenticated hold no write on the 6 relations; SELECT and server-role writes kept; 3 owner-update policies gone';
END $$;

COMMIT;
