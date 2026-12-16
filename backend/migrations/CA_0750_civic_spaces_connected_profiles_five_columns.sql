BEGIN;

-- =============================================================================
-- CA_0750: signed-in callers read five columns of civic_spaces.connected_profiles,
--          no longer every member's standing (audit D4-06, step 2 of 2)
-- =============================================================================
-- Created 2026-12-16. Steward slot CA_0750. Author: Chris Andrews.
-- Finding D4-06 of the 2026-12 security audit (ev-cto,
-- reports/security-audit-2026-12/04-database.md; task
-- tasks/2026-12-14-civic-spaces-connected-profiles-narrow.md).
--
-- 🔴 ORDER. Apply this only after BOTH of these are true:
--   1. CA_0749 is applied (civic_spaces.my_profile_standing and
--      civic_spaces.discoverable_members exist). This file refuses to run without them.
--   2. The civic-spaces front end that calls them is deployed. Before that,
--      useProfile reads is_suspended/account_standing and useMemberDirectory and
--      useMemberSearch filter on is_suspended, and after this file each of those
--      requests fails with 42501: the member directory, add-a-friend search and the
--      viewer's own write gate break for every signed-in member. Nothing in SQL can
--      see a deploy, so this is the one precondition no gate below checks.
--
-- THE FINDING
-- Every signed-in user could read every row and every column of this table,
-- including other members' account_standing and is_suspended.
--
-- WHO READS THE TABLE AS `authenticated`, CHECKED FIRST (2026-12-16)
-- * pg_stat_statements since 2026-12-08, every PostgREST read of this table:
--   user_id, display_name, avatar_url, tier (539 + 15 + 5 + 4 calls), the same
--   plus created_at (4), and the viewer's own row with is_suspended and
--   account_standing (135, useProfile; moved to my_profile_standing by CA_0749's
--   front-end change). After that change no browser read names a standing column.
-- * Policy civic_spaces.follows.follows_insert_empowered reads this table as the
--   caller: user_id and tier only. Both stay granted.
-- * View public.connected_profiles selects this table with security_invoker = on.
--   🔴 Postgres checks EVERY column the view names against the caller, not only
--   the ones a query asks for (measured in the 2026-12-16 dry run: even
--   `SELECT user_id FROM public.connected_profiles` is refused). So after this
--   file the view is wholly unreadable to `authenticated`. Nothing reads it as
--   `authenticated`: no browser read of it appears in pg_stat_statements, no
--   front end in the workspace queries it, and its one reader, trigger function
--   connect.snapshot_author_display_name (on connect.posts / threads / claims), is
--   SECURITY DEFINER owned by postgres. Its grant is left as it is, because
--   civic-spaces check:grants pins `authenticated` SELECT on every view it owns;
--   narrowing the view to five columns is a separate change if one is wanted.
-- * Every other function that reads this table is SECURITY DEFINER and owned by
--   postgres (get_public_feed / post / replies, split_slice, mod_action via
--   caller_may_write, id_vault.erase_civic_spaces_member): column grants do not
--   reach them.
-- * ev-accounts writes through civic_spaces_app (arwd), which this file does not touch.
-- * The table is in no publication, so realtime is unaffected.
--
-- WHAT THIS DOES
-- Replaces authenticated's table-wide SELECT with SELECT on
-- (user_id, display_name, avatar_url, tier, created_at). Refused from now on:
-- account_standing, is_suspended, updated_at, ui_theme. The row policy
-- connected_profiles_select_authenticated (USING (true)) is unchanged: every
-- signed-in member may still see every other member's public name.
--
-- VALUES THIS OVERWRITES (read 2026-12-16)
--   relacl:  {postgres=arwdDxtm/postgres,authenticated=r/postgres,service_role=arwdDxtm/postgres,civic_spaces_app=arwd/postgres}
--   attacl:  NULL on all nine columns
-- To undo: REVOKE SELECT (user_id, display_name, avatar_url, tier, created_at)
--   ON civic_spaces.connected_profiles FROM authenticated;
--   GRANT SELECT ON civic_spaces.connected_profiles TO authenticated;
-- =============================================================================

DO $$
BEGIN
  IF to_regprocedure('civic_spaces.my_profile_standing()') IS NULL
     OR to_regprocedure('civic_spaces.discoverable_members(text, text[], integer)') IS NULL THEN
    RAISE EXCEPTION 'CA_0750: apply CA_0749 first (and deploy the civic-spaces front end that calls it)';
  END IF;
END $$;

REVOKE SELECT ON TABLE civic_spaces.connected_profiles FROM authenticated;
GRANT SELECT (user_id, display_name, avatar_url, tier, created_at)
  ON TABLE civic_spaces.connected_profiles TO authenticated;

-- -----------------------------------------------------------------------------
-- Post-verify. Measured as `authenticated` (SET LOCAL ROLE), not from grant text.
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_probe   text := 'ca0750-probe-' || gen_random_uuid();
  n_read    int;
  own_s     boolean;
  denied_standing  boolean := false;
  denied_suspended boolean := false;
  denied_filter    boolean := false;
  denied_theme     boolean := false;
  denied_updated   boolean := false;
  denied_view      boolean := false;
  n_follow  int;
BEGIN
  -- Grant shape.
  IF has_table_privilege('authenticated', 'civic_spaces.connected_profiles', 'SELECT') THEN
    RAISE EXCEPTION 'CA_0750: authenticated still holds table-wide SELECT';
  END IF;
  IF NOT (has_column_privilege('authenticated', 'civic_spaces.connected_profiles', 'user_id', 'SELECT')
      AND has_column_privilege('authenticated', 'civic_spaces.connected_profiles', 'display_name', 'SELECT')
      AND has_column_privilege('authenticated', 'civic_spaces.connected_profiles', 'avatar_url', 'SELECT')
      AND has_column_privilege('authenticated', 'civic_spaces.connected_profiles', 'tier', 'SELECT')
      AND has_column_privilege('authenticated', 'civic_spaces.connected_profiles', 'created_at', 'SELECT')) THEN
    RAISE EXCEPTION 'CA_0750: authenticated lost one of the five columns';
  END IF;
  IF NOT (has_table_privilege('civic_spaces_app', 'civic_spaces.connected_profiles', 'SELECT')
      AND has_table_privilege('civic_spaces_app', 'civic_spaces.connected_profiles', 'UPDATE')
      AND has_table_privilege('service_role', 'civic_spaces.connected_profiles', 'SELECT')) THEN
    RAISE EXCEPTION 'CA_0750: civic_spaces_app or service_role lost rights';
  END IF;

  -- Plant one suspended profile so every read below has a row to refuse or return.
  -- Undone by the sub-transaction rollback at the end of this block.
  BEGIN
    INSERT INTO civic_spaces.connected_profiles (user_id, display_name, account_standing)
    VALUES (v_probe, 'CA_0750 probe', 'suspended');
    PERFORM set_config('request.jwt.claims', json_build_object('sub', v_probe)::text, true);
    SET LOCAL ROLE authenticated;

    -- The five columns read, for every row (the select policy is unchanged).
    SELECT count(*) INTO n_read FROM (
      SELECT user_id, display_name, avatar_url, tier, created_at
        FROM civic_spaces.connected_profiles WHERE user_id = v_probe) s;
    -- The follows insert policy's own subquery.
    SELECT count(*) INTO n_follow FROM (
      SELECT user_id FROM civic_spaces.connected_profiles WHERE tier = 'connected' AND user_id = v_probe) s;
    -- Own standing, through the function.
    SELECT s.is_suspended INTO own_s FROM civic_spaces.my_profile_standing() s;

    BEGIN PERFORM account_standing FROM civic_spaces.connected_profiles LIMIT 1;
    EXCEPTION WHEN insufficient_privilege THEN denied_standing := true; END;
    BEGIN PERFORM is_suspended FROM civic_spaces.connected_profiles LIMIT 1;
    EXCEPTION WHEN insufficient_privilege THEN denied_suspended := true; END;
    BEGIN PERFORM user_id FROM civic_spaces.connected_profiles WHERE is_suspended IS NOT TRUE LIMIT 1;
    EXCEPTION WHEN insufficient_privilege THEN denied_filter := true; END;
    BEGIN PERFORM ui_theme FROM civic_spaces.connected_profiles LIMIT 1;
    EXCEPTION WHEN insufficient_privilege THEN denied_theme := true; END;
    BEGIN PERFORM updated_at FROM civic_spaces.connected_profiles LIMIT 1;
    EXCEPTION WHEN insufficient_privilege THEN denied_updated := true; END;
    -- The public view, even on a granted column (see the header).
    BEGIN PERFORM user_id FROM public.connected_profiles LIMIT 1;
    EXCEPTION WHEN insufficient_privilege THEN denied_view := true; END;

    RESET ROLE;
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'ca0750_probe_rollback';
  EXCEPTION WHEN SQLSTATE 'P0001' THEN
    RESET ROLE;
    IF SQLERRM <> 'ca0750_probe_rollback' THEN RAISE; END IF;
  END;

  IF n_read <> 1 OR n_follow <> 1 THEN
    RAISE EXCEPTION 'CA_0750: granted reads returned table=% follows-subquery=% (want 1 1)', n_read, n_follow;
  END IF;
  IF own_s IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'CA_0750: my_profile_standing returned % for a suspended caller', own_s;
  END IF;
  IF NOT (denied_standing AND denied_suspended AND denied_filter AND denied_theme AND denied_updated AND denied_view) THEN
    RAISE EXCEPTION 'CA_0750: refused? account_standing=% is_suspended=% filter=% ui_theme=% updated_at=% view=%',
      denied_standing, denied_suspended, denied_filter, denied_theme, denied_updated, denied_view;
  END IF;
  IF EXISTS (SELECT 1 FROM civic_spaces.connected_profiles WHERE user_id = v_probe) THEN
    RAISE EXCEPTION 'CA_0750: the probe row survived the rollback';
  END IF;

  RAISE NOTICE 'CA_0750: authenticated reads the five columns; standing, suspension, theme and updated_at refused (and the public view with them); own standing via my_profile_standing';
END $$;

COMMIT;
