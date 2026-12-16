BEGIN;

-- =============================================================================
-- CA_0749: two owner-rights functions so civic-spaces can stop reading other
--          members' standing columns (audit D4-06, step 1 of 2)
-- =============================================================================
-- Created 2026-12-16. Steward slot CA_0749. Author: Chris Andrews.
-- Finding D4-06 of the 2026-12 security audit (ev-cto,
-- reports/security-audit-2026-12/04-database.md; task
-- tasks/2026-12-14-civic-spaces-connected-profiles-narrow.md).
-- Step 2 is CA_0750, which narrows `authenticated` to five columns of
-- civic_spaces.connected_profiles. 🔴 Apply CA_0750 only after the civic-spaces
-- front end that calls these two functions is deployed: until then the
-- member directory, member search and the viewer's own profile still read the
-- columns CA_0750 removes, and every one of them would fail with 42501.
--
-- THE FINDING
-- Every signed-in user can read every row and every column of
-- civic_spaces.connected_profiles, including other members' account_standing
-- and is_suspended (policy connected_profiles_select_authenticated, USING (true),
-- and a table-wide SELECT grant).
--
-- WHY TWO FUNCTIONS, NOT ONE (measured 2026-12-16)
-- The civic-spaces client reads the standing columns in two ways, and a column
-- grant blocks both, because Postgres needs SELECT on a column used in a filter
-- as well as on one that is returned:
-- * useProfile reads the VIEWER's own is_suspended and account_standing
--   (135 calls in pg_stat_statements since 2026-12-08). -> my_profile_standing()
-- * useMemberDirectory and useMemberSearch (two branches) FILTER other members on
--   `is_suspended IS NOT TRUE`, so a suspended member is hidden from discovery
--   (civic-spaces, 2026-12-14). They return no standing column, but the filter
--   alone needs the grant. -> discoverable_members()
-- The attribution reads (useFeed, useBoostedFeed, useThread, useFriends,
-- useProfileById) use only user_id, display_name, avatar_url, tier and
-- created_at, and keep reading the table directly.
--
-- WHAT EACH FUNCTION BYPASSES
-- Both are SECURITY DEFINER, owned by postgres, which skips row security. The
-- only policy on this table for `authenticated` is USING (true), so the bypass
-- reaches no row a signed-in caller could not already read. What it reaches that
-- the caller cannot, after CA_0750, is the two standing columns:
-- * my_profile_standing returns them for the caller's own row only, keyed on
--   civic_spaces.current_user_id() (the JWT), never on an argument.
-- * discoverable_members uses is_suspended only in its WHERE clause and returns
--   none of the standing columns.
-- 🔴 Residual signal, by design and not new: a member who appears as an author in
-- the feed but not in search can be inferred to be suspended. That follows from
-- the 2026-12-14 decision to hide suspended members from discovery and not from
-- attribution, and exists today without this migration.
--
-- WHO MAY CALL
-- `authenticated` only. Postgres grants EXECUTE to PUBLIC on every new function,
-- and `anon` holds USAGE on civic_spaces, so each function revokes PUBLIC and
-- anon beside its own CREATE. civic-spaces check:anon-read asserts the
-- anon-executable DEFINER set is exactly its four public RPCs.
--
-- VALUES THIS OVERWRITES
-- None. Neither function existed on 2026-12-16 (checked by name in pg_proc).
-- To undo: DROP FUNCTION civic_spaces.my_profile_standing();
--          DROP FUNCTION civic_spaces.discoverable_members(text, text[], integer);
-- =============================================================================

CREATE OR REPLACE FUNCTION civic_spaces.my_profile_standing()
RETURNS TABLE (account_standing text, is_suspended boolean)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT cp.account_standing, cp.is_suspended
    FROM civic_spaces.connected_profiles cp
   WHERE cp.user_id = civic_spaces.current_user_id();
$$;

COMMENT ON FUNCTION civic_spaces.my_profile_standing() IS
  'The caller''s own account_standing and is_suspended, keyed on the JWT. '
  'Zero rows when the caller has no profile. CA_0749, audit D4-06.';

REVOKE ALL ON FUNCTION civic_spaces.my_profile_standing() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION civic_spaces.my_profile_standing() TO authenticated;

-- p_term:     a name fragment, matched anywhere, case ignored. % _ and \ are
--             matched literally. NULL = no name filter.
-- p_user_ids: restrict to these members. NULL = everyone.
-- At least one of the two must be given; with neither, no rows.
-- Suspended members are never returned (`IS NOT TRUE`, the same form as every
-- public RPC in this schema, so a NULL fails open).
CREATE OR REPLACE FUNCTION civic_spaces.discoverable_members(
  p_term     text    DEFAULT NULL,
  p_user_ids text[]  DEFAULT NULL,
  p_limit    integer DEFAULT 50
)
RETURNS TABLE (user_id text, display_name text, avatar_url text, tier text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT cp.user_id, cp.display_name, cp.avatar_url, cp.tier
    FROM civic_spaces.connected_profiles cp
   WHERE cp.is_suspended IS NOT TRUE
     AND (p_term IS NOT NULL OR p_user_ids IS NOT NULL)
     AND (p_user_ids IS NULL OR cp.user_id = ANY (p_user_ids))
     AND (p_term IS NULL
          OR cp.display_name ILIKE '%' || replace(replace(replace(p_term, '\', '\\'), '%', '\%'), '_', '\_') || '%')
   ORDER BY cp.display_name, cp.user_id
   LIMIT least(greatest(coalesce(p_limit, 50), 1), 50);
$$;

COMMENT ON FUNCTION civic_spaces.discoverable_members(text, text[], integer) IS
  'Member discovery (directory, add-a-friend search): user_id, display_name, avatar_url, tier, '
  'suspended members excluded. Never use it for attribution. CA_0749, audit D4-06.';

REVOKE ALL ON FUNCTION civic_spaces.discoverable_members(text, text[], integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION civic_spaces.discoverable_members(text, text[], integer) TO authenticated;

-- -----------------------------------------------------------------------------
-- Post-verify. Calls both functions as `authenticated` with a planted caller.
-- The plants are made and removed inside a sub-transaction that is always rolled
-- back, so no row survives this block.
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  f         record;
  v_active  text := 'ca0749-probe-active-'    || gen_random_uuid();
  v_susp    text := 'ca0749-probe-suspended-' || gen_random_uuid();
  v_tag     text := 'Ca0749Probe' || substr(md5(random()::text), 1, 8);
  own_a     text;
  own_s     boolean;
  own_s2    boolean;
  n_none    int;
  n_term    int;
  n_ids     int;
  n_susp    int;
  n_wild    int;
BEGIN
  -- Shape and rights of both functions.
  FOR f IN
    SELECT p.oid, p.proname, p.prosecdef, p.proconfig, pg_get_userbyid(p.proowner) AS owner
      FROM pg_proc p
     WHERE p.pronamespace = 'civic_spaces'::regnamespace
       AND p.proname IN ('my_profile_standing', 'discoverable_members')
  LOOP
    IF NOT f.prosecdef OR f.owner <> 'postgres'
       OR f.proconfig IS DISTINCT FROM ARRAY['search_path=""'] THEN
      RAISE EXCEPTION 'CA_0749: % has secdef=% owner=% config=%', f.proname, f.prosecdef, f.owner, f.proconfig;
    END IF;
    IF has_function_privilege('anon', f.oid, 'EXECUTE')
       OR NOT has_function_privilege('authenticated', f.oid, 'EXECUTE') THEN
      RAISE EXCEPTION 'CA_0749: % EXECUTE is wrong (anon must lack it, authenticated must hold it)', f.proname;
    END IF;
    IF EXISTS (SELECT 1 FROM aclexplode((SELECT proacl FROM pg_proc WHERE oid = f.oid)) a WHERE a.grantee = 0) THEN
      RAISE EXCEPTION 'CA_0749: PUBLIC still holds EXECUTE on %', f.proname;
    END IF;
  END LOOP;
  IF (SELECT count(*) FROM pg_proc WHERE pronamespace = 'civic_spaces'::regnamespace
        AND proname IN ('my_profile_standing', 'discoverable_members')) <> 2 THEN
    RAISE EXCEPTION 'CA_0749: expected exactly one of each function';
  END IF;

  -- Behaviour, as a signed-in caller, against two planted profiles.
  BEGIN
    INSERT INTO civic_spaces.connected_profiles (user_id, display_name, account_standing)
    VALUES (v_active, v_tag || ' Active',    'active'),
           (v_susp,   v_tag || ' Suspended', 'suspended');

    PERFORM set_config('request.jwt.claims', json_build_object('sub', v_susp)::text, true);
    SET LOCAL ROLE authenticated;
    SELECT s.account_standing, s.is_suspended INTO own_a, own_s FROM civic_spaces.my_profile_standing() s;
    SELECT count(*) INTO n_none FROM civic_spaces.discoverable_members(NULL, NULL);
    SELECT count(*) INTO n_term FROM civic_spaces.discoverable_members(v_tag);
    SELECT count(*) INTO n_ids  FROM civic_spaces.discoverable_members(NULL, ARRAY[v_active, v_susp]);
    SELECT count(*) INTO n_susp FROM civic_spaces.discoverable_members(v_tag, NULL) d WHERE d.user_id = v_susp;
    SELECT count(*) INTO n_wild FROM civic_spaces.discoverable_members('%' || v_tag);
    RESET ROLE;

    PERFORM set_config('request.jwt.claims', json_build_object('sub', v_active)::text, true);
    SET LOCAL ROLE authenticated;
    SELECT s.is_suspended INTO own_s2 FROM civic_spaces.my_profile_standing() s;
    RESET ROLE;

    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'ca0749_probe_rollback';
  EXCEPTION WHEN SQLSTATE 'P0001' THEN
    RESET ROLE;
    IF SQLERRM <> 'ca0749_probe_rollback' THEN RAISE; END IF;
  END;

  IF own_a IS DISTINCT FROM 'suspended' OR own_s IS DISTINCT FROM true OR own_s2 IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'CA_0749: my_profile_standing returned (%, %) for the suspended plant and % for the active one',
      own_a, own_s, own_s2;
  END IF;
  IF n_none <> 0 OR n_term <> 1 OR n_ids <> 1 OR n_susp <> 0 OR n_wild <> 0 THEN
    RAISE EXCEPTION 'CA_0749: discoverable_members counts none=% term=% ids=% suspended=% literal-%%=% (want 0 1 1 0 0)',
      n_none, n_term, n_ids, n_susp, n_wild;
  END IF;
  IF EXISTS (SELECT 1 FROM civic_spaces.connected_profiles WHERE user_id IN (v_active, v_susp)) THEN
    RAISE EXCEPTION 'CA_0749: a probe row survived the rollback';
  END IF;

  RAISE NOTICE 'CA_0749: both functions owner-rights, search_path empty, authenticated-only; own standing and discovery filter behave on planted rows';
END $$;

COMMIT;
