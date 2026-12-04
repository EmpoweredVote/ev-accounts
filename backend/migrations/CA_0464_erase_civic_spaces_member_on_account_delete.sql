-- CA_0464 — Erase a deleted account's civic-spaces copy: public name, memberships and links (D40 follow-up 1).
--
-- WHAT:
--   id_vault.erase_civic_spaces_member(uuid) -> jsonb
--       For one account id, deletes from civic_spaces:
--         connected_profiles  the member's row (it holds display_name = the public name, and avatar_url)
--         slice_members       every community membership (trg_decrement_slice_count keeps the counts right)
--         friendships         every row where the member is user_low or user_high
--         follows             every row where the member is follower_id or target_id
--         blocks              every row where the member is blocker_id or blocked_id
--         notifications       every row addressed to the member (recipient_id)
--       Returns the count removed from each, as jsonb. Removes nothing (all zeros) for an account with no rows, so a
--       second call is harmless. SECURITY DEFINER, search_path ''. ev_api may EXECUTE it; nobody else.
--   A one-time cleanup of the one account that was deleted before this function existed (see LEFTOVER below).
--
-- WHAT STAYS: posts and replies (civic-spaces shows the author as "Deleted member" when no profile row exists —
--   civic-spaces PR "fix/deleted-member-author"); flags the member filed; notifications addressed to OTHER members
--   that name the member as actor (they read "Someone"); moderators and action_log rows. This matches the privacy
--   page: activity stays, the link to the person goes.
--
-- WHY: civic-spaces keeps its own copy of the public name. ev-accounts' /api/civic-spaces/assign upserts
--   civic_spaces.connected_profiles (user_id, display_name) the first time a member opens civic-spaces. Every
--   civic_spaces table keys on user_id as TEXT with no foreign key, so deleting the account (auth.users, cascading to
--   public.users) never reaches them, and CA_0462's erase covers only behavior.pseudonyms. Measured on production
--   2026-12-04 (read-only): one account deleted before D40 still had its public name here.
--   deleteAccountCompletely (backend/src/lib/accountDeletion.ts) calls this function as step 2b, after the name erase
--   and before WorkOS and the account delete.
--
-- WHY id_vault, not civic_spaces: ev_api has no USAGE on schema civic_spaces (the privacy wall, CA_0112), and the
--   function must be callable from the backend's main pool. A SECURITY DEFINER function in id_vault, owned by
--   postgres, reaches exactly these six tables for exactly one id, without widening ev_api's grants.
--
-- LEFTOVER (the one-time cleanup in this file): every uuid-shaped user id found in the six tables above with no row
--   in auth.users and none in public.users is erased with the same function. Measured 2026-12-04: 1 such account,
--   holding 1 connected_profiles row and 2 slice_members rows (and nothing in the other four tables). It also holds
--   1 post and 2 replies, which stay. The gate refuses to run if it finds more than 1 such account, so a surprise
--   cannot turn into a mass delete. Non-uuid ids (4 profiles with ids beginning "fake-", seed data from 2026-03-28)
--   are not accounts and are left alone.
--
-- 🔴 OLD VALUES ARE DELIBERATELY NOT RECORDED. The migration rules ask a migration that overwrites a value to record
--   the old value in its header. This one erases a deleted member's public name; writing that name here would publish
--   it in git and defeat the erasure. The header records what was removed (the counts above) and why, never the
--   name or the account id.
--
-- 🔴 DEPLOY ORDER: apply this BEFORE the code that calls it merges (fix/civic-spaces-erase-on-account-delete).
--   Today's code does not call it, so applying early is safe. Merging first would make every account deletion fail
--   at step 2b (ERASE_FAILED, function does not exist) until this is applied.
--
-- ACCESS MODEL: no table, view or grant changes on civic_spaces. EXECUTE revoked from PUBLIC, anon, authenticated;
--   granted to ev_api.
-- Depends on CA_0112 (civic_spaces schema in this database), CA_0462 (id_vault, the D40 erase).
-- DRY RUN 2026-12-04 (dry-run-migration.mjs, rolled back): OK. Self-test passed; cleanup found 1 account and removed
--   1 profile and 2 memberships; read back inside the transaction: 11 profiles, 0 uuid orphans, 0 fixture slices left.
--   Control: a copy with the follows DELETE removed FAILED at the self-test's count check, as it must.
-- APPLIED to prod 2026-12-04 with apply-migration-file.mjs (go from Chris Andrews). Self-test OK; cleanup removed
--   1 profile and 2 memberships. Read back after: 11 profiles, 0 uuid orphans, ev_api may EXECUTE, anon may not,
--   no fixture left. The code that calls it (this PR) is NOT merged yet.
BEGIN;

CREATE OR REPLACE FUNCTION id_vault.erase_civic_spaces_member(p_account uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_id       text := p_account::text;
  v_notif    int;
  v_friends  int;
  v_follows  int;
  v_blocks   int;
  v_members  int;
  v_profiles int;
BEGIN
  IF p_account IS NULL THEN RAISE EXCEPTION 'erase_civic_spaces_member: account id is NULL'; END IF;

  DELETE FROM civic_spaces.notifications WHERE recipient_id = v_id;
  GET DIAGNOSTICS v_notif = ROW_COUNT;
  DELETE FROM civic_spaces.friendships WHERE user_low = v_id OR user_high = v_id;
  GET DIAGNOSTICS v_friends = ROW_COUNT;
  DELETE FROM civic_spaces.follows WHERE follower_id = v_id OR target_id = v_id;
  GET DIAGNOSTICS v_follows = ROW_COUNT;
  DELETE FROM civic_spaces.blocks WHERE blocker_id = v_id OR blocked_id = v_id;
  GET DIAGNOSTICS v_blocks = ROW_COUNT;
  DELETE FROM civic_spaces.slice_members WHERE user_id = v_id;
  GET DIAGNOSTICS v_members = ROW_COUNT;
  DELETE FROM civic_spaces.connected_profiles WHERE user_id = v_id;
  GET DIAGNOSTICS v_profiles = ROW_COUNT;

  RETURN jsonb_build_object(
    'profiles', v_profiles, 'memberships', v_members, 'friendships', v_friends,
    'follows', v_follows, 'blocks', v_blocks, 'notifications', v_notif);
END;
$$;
REVOKE ALL ON FUNCTION id_vault.erase_civic_spaces_member(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION id_vault.erase_civic_spaces_member(uuid) TO ev_api;

-- Post-verify 1: a self-test on a throwaway fixture (ids are fresh random uuids, names zzCsTest_ + suffix) that
-- leaves no row behind. A second member's rows are the control that the erase removes only the one account.
DO $$
DECLARE
  v_sfx    text := substr(md5(random()::text || clock_timestamp()::text), 1, 8);
  v_a      text := gen_random_uuid()::text;   -- the member being erased
  v_b      text := gen_random_uuid()::text;   -- another member, whose own rows must survive
  v_lo     text;
  v_hi     text;
  v_slice  uuid;
  v_post   uuid;
  v_count0 int;
  v_count1 int;
  v_n      int;
  v_res    jsonb;
BEGIN
  v_lo := LEAST(v_a, v_b); v_hi := GREATEST(v_a, v_b);

  -- Fixture: a throwaway slice, both members in it, a post by A, and one row of every link kind.
  INSERT INTO civic_spaces.slices (slice_type, geoid, sibling_index)
  VALUES ('city', 'zzCsTest_' || v_sfx, 1) RETURNING id INTO v_slice;
  INSERT INTO civic_spaces.connected_profiles (user_id, display_name) VALUES
    (v_a, 'zzCsTestA_' || v_sfx), (v_b, 'zzCsTestB_' || v_sfx);
  INSERT INTO civic_spaces.slice_members (user_id, slice_id) VALUES (v_a, v_slice), (v_b, v_slice);
  INSERT INTO civic_spaces.posts (slice_id, user_id, body) VALUES (v_slice, v_a, 'zzCsTest post') RETURNING id INTO v_post;
  INSERT INTO civic_spaces.friendships (user_low, user_high, status) VALUES (v_lo, v_hi, 'FRIEND');
  INSERT INTO civic_spaces.follows (follower_id, target_id) VALUES (v_a, v_b), (v_b, v_a);
  INSERT INTO civic_spaces.blocks (blocker_id, blocked_id) VALUES (v_b, v_a);
  INSERT INTO civic_spaces.notifications (recipient_id, event_type, actor_id, reference_id) VALUES
    (v_a, 'friend_request', v_b, v_b),   -- addressed to A: goes
    (v_b, 'friend_accepted', v_a, v_a);  -- addressed to B, names A: stays

  -- Assert the fixture is present before acting on it.
  SELECT current_member_count INTO v_count0 FROM civic_spaces.slices WHERE id = v_slice;
  IF v_count0 <> 2 THEN RAISE EXCEPTION 'self-test fixture: slice count % (want 2)', v_count0; END IF;
  SELECT count(*) INTO v_n FROM civic_spaces.connected_profiles WHERE user_id IN (v_a, v_b);
  IF v_n <> 2 THEN RAISE EXCEPTION 'self-test fixture: % profile row(s) (want 2)', v_n; END IF;
  SELECT count(*) INTO v_n FROM civic_spaces.follows WHERE v_a IN (follower_id, target_id);
  IF v_n <> 2 THEN RAISE EXCEPTION 'self-test fixture: % follow row(s) (want 2)', v_n; END IF;

  v_res := id_vault.erase_civic_spaces_member(v_a::uuid);

  -- The returned counts are exactly the fixture's rows for A.
  IF v_res <> jsonb_build_object('profiles', 1, 'memberships', 1, 'friendships', 1,
                                 'follows', 2, 'blocks', 1, 'notifications', 1) THEN
    RAISE EXCEPTION 'erase returned % (want 1 profile, 1 membership, 1 friendship, 2 follows, 1 block, 1 notification)', v_res;
  END IF;

  -- Nothing of A's is left in the six tables.
  SELECT (SELECT count(*) FROM civic_spaces.connected_profiles WHERE user_id = v_a)
       + (SELECT count(*) FROM civic_spaces.slice_members      WHERE user_id = v_a)
       + (SELECT count(*) FROM civic_spaces.friendships        WHERE v_a IN (user_low, user_high))
       + (SELECT count(*) FROM civic_spaces.follows            WHERE v_a IN (follower_id, target_id))
       + (SELECT count(*) FROM civic_spaces.blocks             WHERE v_a IN (blocker_id, blocked_id))
       + (SELECT count(*) FROM civic_spaces.notifications      WHERE recipient_id = v_a)
    INTO v_n;
  IF v_n <> 0 THEN RAISE EXCEPTION 'erase left % row(s) for the erased member', v_n; END IF;

  -- What stays: A's post; B's profile, membership and B's own notification (which names A as actor).
  SELECT count(*) INTO v_n FROM civic_spaces.posts WHERE id = v_post AND user_id = v_a;
  IF v_n <> 1 THEN RAISE EXCEPTION 'erase removed the member''s post (posts must stay)'; END IF;
  SELECT count(*) INTO v_n FROM civic_spaces.connected_profiles WHERE user_id = v_b;
  IF v_n <> 1 THEN RAISE EXCEPTION 'erase removed the other member''s profile'; END IF;
  SELECT count(*) INTO v_n FROM civic_spaces.slice_members WHERE user_id = v_b;
  IF v_n <> 1 THEN RAISE EXCEPTION 'erase removed the other member''s membership'; END IF;
  SELECT count(*) INTO v_n FROM civic_spaces.notifications WHERE recipient_id = v_b AND actor_id = v_a;
  IF v_n <> 1 THEN RAISE EXCEPTION 'erase removed a notification addressed to the other member'; END IF;

  -- The slice count fell by one (the decrement trigger fired).
  SELECT current_member_count INTO v_count1 FROM civic_spaces.slices WHERE id = v_slice;
  IF v_count1 <> v_count0 - 1 THEN RAISE EXCEPTION 'slice count % after erase (want %)', v_count1, v_count0 - 1; END IF;

  -- A second call removes nothing.
  v_res := id_vault.erase_civic_spaces_member(v_a::uuid);
  IF v_res <> jsonb_build_object('profiles', 0, 'memberships', 0, 'friendships', 0,
                                 'follows', 0, 'blocks', 0, 'notifications', 0) THEN
    RAISE EXCEPTION 'a second erase returned % (want all zeros)', v_res;
  END IF;

  -- Clean up the fixture: B's rows, then the slice (posts and memberships cascade from it).
  PERFORM id_vault.erase_civic_spaces_member(v_b::uuid);
  DELETE FROM civic_spaces.posts WHERE slice_id = v_slice;
  DELETE FROM civic_spaces.slices WHERE id = v_slice;
  SELECT (SELECT count(*) FROM civic_spaces.slices WHERE geoid = 'zzCsTest_' || v_sfx)
       + (SELECT count(*) FROM civic_spaces.connected_profiles WHERE user_id IN (v_a, v_b))
       + (SELECT count(*) FROM civic_spaces.posts WHERE id = v_post)
       + (SELECT count(*) FROM civic_spaces.notifications WHERE v_a IN (recipient_id, actor_id) OR v_b IN (recipient_id, actor_id))
    INTO v_n;
  IF v_n <> 0 THEN RAISE EXCEPTION 'self-test left % fixture row(s) behind', v_n; END IF;

  RAISE NOTICE 'CA_0464 self-test OK: one member erased from six tables, the other member and the post kept';
END $$;

-- The one-time cleanup: accounts deleted before this function existed. Gated at 1 (measured 2026-12-04).
DO $$
DECLARE
  v_ids  text[];
  v_id   text;
  v_res  jsonb;
  v_left int;
BEGIN
  SELECT coalesce(array_agg(DISTINCT u), ARRAY[]::text[]) INTO v_ids
    FROM (SELECT user_id AS u FROM civic_spaces.connected_profiles
          UNION ALL SELECT user_id     FROM civic_spaces.slice_members
          UNION ALL SELECT user_low    FROM civic_spaces.friendships
          UNION ALL SELECT user_high   FROM civic_spaces.friendships
          UNION ALL SELECT follower_id FROM civic_spaces.follows
          UNION ALL SELECT target_id   FROM civic_spaces.follows
          UNION ALL SELECT blocker_id  FROM civic_spaces.blocks
          UNION ALL SELECT blocked_id  FROM civic_spaces.blocks
          UNION ALL SELECT recipient_id FROM civic_spaces.notifications) s
   WHERE u ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
     AND NOT EXISTS (SELECT 1 FROM auth.users a   WHERE a.id::text = s.u)
     AND NOT EXISTS (SELECT 1 FROM public.users p WHERE p.id::text = s.u);

  RAISE NOTICE 'CA_0464 cleanup: % deleted account(s) with civic-spaces rows (measured 2026-12-04: 1)', cardinality(v_ids);
  IF cardinality(v_ids) > 1 THEN
    RAISE EXCEPTION 'CA_0464 cleanup: found % deleted accounts, expected at most 1. Measure again before erasing.', cardinality(v_ids);
  END IF;

  FOREACH v_id IN ARRAY v_ids LOOP
    v_res := id_vault.erase_civic_spaces_member(v_id::uuid);
    RAISE NOTICE 'CA_0464 cleanup: removed %', v_res;   -- counts only; never the id or the name
  END LOOP;

  -- End state: no uuid-shaped civic-spaces profile row without an account.
  SELECT count(*) INTO v_left
    FROM civic_spaces.connected_profiles cp
   WHERE cp.user_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
     AND NOT EXISTS (SELECT 1 FROM auth.users a WHERE a.id::text = cp.user_id);
  IF v_left <> 0 THEN RAISE EXCEPTION 'CA_0464 cleanup: % profile row(s) of deleted accounts remain', v_left; END IF;
END $$;

-- Post-verify 2: grants.
DO $$
BEGIN
  IF NOT has_function_privilege('ev_api', 'id_vault.erase_civic_spaces_member(uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'ev_api needs EXECUTE on id_vault.erase_civic_spaces_member';
  END IF;
  IF has_function_privilege('anon', 'id_vault.erase_civic_spaces_member(uuid)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'id_vault.erase_civic_spaces_member(uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'anon/authenticated must not execute id_vault.erase_civic_spaces_member';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_proc p, aclexplode(p.proacl) x
              WHERE p.oid = 'id_vault.erase_civic_spaces_member(uuid)'::regprocedure
                AND x.grantee = 0 AND x.privilege_type = 'EXECUTE') THEN
    RAISE EXCEPTION 'PUBLIC must not execute id_vault.erase_civic_spaces_member';
  END IF;
  IF has_schema_privilege('ev_api', 'civic_spaces', 'USAGE') THEN
    RAISE EXCEPTION 'ev_api must not hold USAGE on civic_spaces (the privacy wall, CA_0112)';
  END IF;
END $$;

COMMIT;
