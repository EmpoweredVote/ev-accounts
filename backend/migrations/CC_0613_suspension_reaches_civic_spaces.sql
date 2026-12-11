-- CC_0613: a suspension in Accounts reaches Civic Spaces
--
-- WHY
-- ---
-- An admin suspending an account sets connect.connected_profiles.account_standing = 'suspended'
-- (backend/src/lib/adminService.ts:226). backend/src/middleware/auth.ts:224 then refuses every
-- request to THIS API with 403.
--
-- 🔴 Civic Spaces never sees that. Its posts do not go through this API: useCreatePost and
--    useCreateReply INSERT straight into civic_spaces.posts / civic_spaces.replies through
--    PostgREST, so the 403 never runs. Measured on prod 2026-12-10: the INSERT policies on both
--    tables check the author id, slice membership and (replies) the block relationship, and
--    NEITHER MENTIONS SUSPENSION IN ANY FORM.
--
--    The only thing between a suspended account and a post was a React gate —
--    `!profile?.is_suspended` (ThreadView.tsx:149, SliceFeedPanel.tsx:213/412) — reading
--    civic_spaces.connected_profiles.is_suspended, a column NOTHING HAS EVER WRITTEN. It is
--    false in all 11 rows and always would be. A browser-side gate is not a security control in
--    any case: the row is reachable from any client holding the user's own token.
--
--    Found 2026-12-10 from Civic Spaces' own note 4, which listed is_suspended as one of three
--    columns with no writer. The other two are read by a renderer. This one is read by a gate.
--
-- WHAT THIS DOES
-- --------------
--   1. connect.is_account_suspended(text) — one authoritative answer, from the table that holds
--      the truth, callable from a policy.
--   2. One RESTRICTIVE INSERT policy on civic_spaces.posts and one on civic_spaces.replies.
--
-- 🔴 RESTRICTIVE, AND ADDITIVE ON PURPOSE. Their four permissive policies are NOT edited, not
--    dropped and not rewritten. A restrictive policy is ANDed with whatever the permissive ones
--    decide, so this file can only ever subtract permission, and reverting it is two DROP POLICY
--    lines. Rewriting their expressions to append a clause would put their block-relationship
--    logic and their sibling-slice logic at risk for no gain.
--
-- WHAT IT OVERWRITES
-- ------------------
-- Nothing is replaced. For the record, the pre-change state measured on prod 2026-12-10:
--   * connect.is_account_suspended              — did not exist.
--   * civic_spaces.posts policies               — 4, all PERMISSIVE, all TO authenticated:
--       posts_insert_slice_member [INSERT]   WITH CHECK ((user_id = civic_spaces.current_user_id())
--         AND (slice_id IN (SELECT slice_members.slice_id FROM civic_spaces.slice_members
--                            WHERE (slice_members.user_id = civic_spaces.current_user_id()))))
--       posts_select_slice_member [SELECT], posts_select_sibling_slice [SELECT],
--       posts_update_own [UPDATE]
--   * civic_spaces.replies policies             — 4, all PERMISSIVE, all TO authenticated:
--       replies_insert_slice_member [INSERT] WITH CHECK (author = current_user_id AND post is in
--         a slice the author belongs to AND no block in either direction)
--       replies_select_slice_member, replies_select_sibling_slice, replies_update_own
--   * suspension clause in any of the eight    — ABSENT. That is the defect.
--   * accounts suspended at the time of writing — 0 of 14 live connect profiles. Nothing is being
--     bypassed today; this closes the hole before the first suspension, not after it.
--
-- WHAT THIS DELIBERATELY DOES NOT DO
-- ----------------------------------
-- ⚠ UPDATE is not restricted. posts_update_own is the only write path for BOTH editing a post
--   and soft-deleting it (is_deleted). Restricting it would stop a suspended member deleting
--   their own words, which is a product decision for Civic Spaces and not ours to take.
-- ⚠ blocks, flags, follows and friendships are not restricted either. A suspended account can
--   still block, flag and follow. Same reason: those are their product's semantics. The helper
--   makes each of them a one-line policy when they decide.
-- Both are written up for Civic Spaces in ACCOUNTS-REPLY-4.
--
-- CONTROLS — every gate below was WATCHED FAILING before this file was trusted. Dry-run against
-- prod inside BEGIN; … ROLLBACK; on 2026-12-10; prod re-read afterwards and unchanged (no
-- function, no policies, 0 suspended, 12 posts, no gate rows left behind).
--
--   #  tamper                                         fired on   what it printed
--   1  both RESTRICTIVE policies omitted              gate G     'a SUSPENDED account inserted a
--                                                                 post. The policy does not work.'
--   2  uuid cast stripped of its exception block      gate C     22P02 on a real persona id
--   3  REVOKE … FROM PUBLIC omitted                   gate B     acl {=X/postgres,…} — the PUBLIC grant
--   4  predicate inverted to `= 'active'`             gate D     an ACTIVE account reported suspended
--   5  SECURITY DEFINER dropped                       gate A     not SECURITY DEFINER
--   6  predicate changed to a standing that never     gate E     a SUSPENDED account returned false
--      occurs (`= 'banned'`)                          (D PASSED)
--   7  AS RESTRICTIVE dropped (so PERMISSIVE)         gate F     is PERMISSIVE, not RESTRICTIVE
--
-- 🔴 CONTROL 1 IS THE EVIDENCE FOR THE WHOLE FILE. With the policies absent, a suspended account
--    REALLY DID insert a post into civic_spaces.posts. The hole is measured, not inferred.
-- 🔴 CONTROL 6 EXISTS BECAUSE GATES D AND E LOOK REDUNDANT AND ARE NOT. Control 4 trips both, so
--    it cannot tell them apart. Control 6 is the fault D CANNOT SEE — every account answers "not
--    suspended", which is the correct answer for every active account D examines. D passed it.
--    A suspension silently stopping work is the exact failure this file exists to prevent, and
--    gate E is the only thing that would catch it.
--
-- Author: Chris Cantrell. Slot CC_0613 reserved via `steward slot CC`.

BEGIN;

-- ---------------------------------------------------------------------------------------------
-- 1. The helper
-- ---------------------------------------------------------------------------------------------
--
-- 🔴 SECURITY DEFINER IS REQUIRED HERE, FOR TWO INDEPENDENT REASONS. Neither is "convenience",
--    and removing it does not merely loosen this — it breaks it in two different ways:
--
--    (a) connect.connected_profiles has RLS enabled with exactly one policy:
--          "connected_profiles: owner select" USING ((SELECT auth.uid()) = user_id AND deleted_at IS NULL)
--        auth.uid() RAISES 22P02 for our tokens, because a WorkOS `sub` is `user_01…` and not a
--        uuid. Called as `authenticated`, this function would ERROR inside a policy rather than
--        return false — and an error in a policy is a broken product, not a denial.
--    (b) That policy also hides soft-deleted rows. auth.ts:224 deliberately IGNORES deleted_at
--        so that soft-deleting a profile cannot lift a suspension. Reading through the policy
--        would reintroduce exactly that escape.
--
-- 🔴 THE REVOKE BELONGS BESIDE THE CREATE. Postgres grants EXECUTE on a new function to PUBLIC
--    by default, anon holds USAGE on `connect`, and PostgREST exposes the schema — so without the
--    REVOKE this would be anon-callable from the moment it exists, and nothing would error.
--
-- ⚠ plpgsql, not sql, ON PURPOSE. civic_spaces.current_user_id() returns TEXT and their ids are
--   a text column; 9 of the 12 rows in civic_spaces.posts have a non-uuid author id (the demo
--   personas, e.g. `fake-author-0000-…`). A `WHERE cp.user_id = p_user_id::uuid` in a SQL body
--   would let the planner evaluate the cast before any shape guard and raise 22P02 on those ids.
--   The explicit exception block below is the only form that guarantees the order.
CREATE OR REPLACE FUNCTION connect.is_account_suspended(p_user_id text)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $fn$
DECLARE
  v_id        uuid;
  v_suspended boolean;
BEGIN
  IF p_user_id IS NULL OR btrim(p_user_id) = '' THEN
    RETURN false;
  END IF;

  BEGIN
    v_id := btrim(p_user_id)::uuid;
  EXCEPTION WHEN invalid_text_representation THEN
    -- An id that is not a uuid is not an Accounts account, so it cannot be a SUSPENDED Accounts
    -- account. This is the persona rows and anything else living only in civic_spaces.
    RETURN false;
  END;

  -- Mirrors backend/src/middleware/auth.ts:224 exactly, and the two choices there are load-bearing:
  --   * NO ROW means Inform tier, not suspension. Absence is not suspension.
  --   * deleted_at is IGNORED, so soft-deleting a profile cannot lift a suspension.
  -- account_standing is NOT NULL DEFAULT 'active' (measured 2026-12-10), so <> 'active' is the
  -- whole of the condition and no NULL case can reach here.
  SELECT EXISTS (
           SELECT 1
             FROM connect.connected_profiles cp
            WHERE cp.user_id = v_id
              AND cp.account_standing <> 'active'
         )
    INTO v_suspended;

  RETURN v_suspended;
END;
$fn$;

REVOKE ALL ON FUNCTION connect.is_account_suspended(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION connect.is_account_suspended(text) TO authenticated;

COMMENT ON FUNCTION connect.is_account_suspended(text) IS
  'Is this account suspended, per connect.connected_profiles.account_standing? Absence = not '
  'suspended (Inform tier); soft-delete does not lift a suspension; a non-uuid id returns false. '
  'SECURITY DEFINER because the table RLS calls auth.uid(), which raises 22P02 on WorkOS tokens. '
  'CC_0613.';

-- ---------------------------------------------------------------------------------------------
-- 2. The policies
-- ---------------------------------------------------------------------------------------------
DROP POLICY IF EXISTS posts_insert_not_suspended   ON civic_spaces.posts;
DROP POLICY IF EXISTS replies_insert_not_suspended ON civic_spaces.replies;

CREATE POLICY posts_insert_not_suspended ON civic_spaces.posts
  AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (NOT connect.is_account_suspended(civic_spaces.current_user_id()));

CREATE POLICY replies_insert_not_suspended ON civic_spaces.replies
  AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (NOT connect.is_account_suspended(civic_spaces.current_user_id()));

-- ---------------------------------------------------------------------------------------------
-- GATES
-- ---------------------------------------------------------------------------------------------
-- Gate A — the function has the shape its security depends on.
DO $gate_a$
DECLARE r record;
BEGIN
  -- ⚠ Looked up by regprocedure, NOT by comparing pg_get_function_identity_arguments to 'text'.
  --   That function INCLUDES THE PARAMETER NAMES — it returns 'p_user_id text' — so the obvious
  --   comparison matches nothing and the gate reports the function missing one statement after
  --   creating it. Watched doing exactly that on the first dry run, 2026-12-10.
  SELECT p.prosecdef, p.provolatile, p.proconfig
    INTO r
    FROM pg_proc p
   WHERE p.oid = to_regprocedure('connect.is_account_suspended(text)');

  IF NOT FOUND THEN
    RAISE EXCEPTION 'CC_0613 gate A: connect.is_account_suspended(text) does not exist';
  END IF;
  IF NOT r.prosecdef THEN
    RAISE EXCEPTION 'CC_0613 gate A: not SECURITY DEFINER; it would hit the auth.uid() policy and raise 22P02';
  END IF;
  IF r.provolatile <> 's' THEN
    RAISE EXCEPTION 'CC_0613 gate A: expected STABLE, found volatility %', r.provolatile;
  END IF;
  IF r.proconfig IS NULL OR NOT (r.proconfig::text LIKE '%search_path=%') THEN
    RAISE EXCEPTION 'CC_0613 gate A: search_path is not pinned on a SECURITY DEFINER function';
  END IF;
  RAISE NOTICE 'CC_0613 gate A ok: SECURITY DEFINER, STABLE, search_path pinned';
END;
$gate_a$;

-- Gate B — who can call it. The default PUBLIC grant is the failure this gate exists for.
DO $gate_b$
DECLARE v_anon boolean; v_auth boolean; v_acl text;
BEGIN
  SELECT coalesce(p.proacl::text, '') INTO v_acl
    FROM pg_proc p
   WHERE p.oid = to_regprocedure('connect.is_account_suspended(text)');

  -- A bare '=X/' entry in the ACL is the PUBLIC grant.
  IF v_acl LIKE '%{=X/%' OR v_acl LIKE '%,=X/%' THEN
    RAISE EXCEPTION 'CC_0613 gate B: PUBLIC still holds EXECUTE (acl %) — anon can call it', v_acl;
  END IF;

  v_anon := has_function_privilege('anon',          'connect.is_account_suspended(text)', 'EXECUTE');
  v_auth := has_function_privilege('authenticated', 'connect.is_account_suspended(text)', 'EXECUTE');

  IF v_anon THEN
    RAISE EXCEPTION 'CC_0613 gate B: anon can execute it';
  END IF;
  IF NOT v_auth THEN
    RAISE EXCEPTION 'CC_0613 gate B: authenticated CANNOT execute it — every INSERT would fail, not just suspended ones';
  END IF;
  RAISE NOTICE 'CC_0613 gate B ok: anon no, authenticated yes, no PUBLIC entry';
END;
$gate_b$;

-- Gate C — the shape guard. A non-uuid id must return false, NOT raise.
-- 🔴 This is the gate the plpgsql body exists for. It is tested against ids taken from the live
--    data, not invented ones: if the personas are ever deleted the gate says so instead of
--    passing on a literal it made up.
DO $gate_c$
DECLARE v_persona text; v_r boolean;
BEGIN
  SELECT user_id INTO v_persona
    FROM civic_spaces.connected_profiles
   WHERE user_id !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
   ORDER BY user_id
   LIMIT 1;

  IF v_persona IS NULL THEN
    RAISE EXCEPTION 'CC_0613 gate C: no non-uuid id left in civic_spaces.connected_profiles to test the shape guard with. This gate examined nothing — it REFUSES a verdict rather than pass.';
  END IF;

  v_r := connect.is_account_suspended(v_persona);
  IF v_r IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'CC_0613 gate C: a non-uuid id returned %, expected false', v_r;
  END IF;

  IF connect.is_account_suspended(NULL)  IS DISTINCT FROM false
     OR connect.is_account_suspended('') IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'CC_0613 gate C: NULL or empty id did not return false';
  END IF;
  RAISE NOTICE 'CC_0613 gate C ok: non-uuid id (%) , NULL and empty all return false without raising', left(v_persona, 12) || '…';
END;
$gate_c$;

-- Gate D — an ACTIVE account is not suspended. This is the gate that stops this file taking the
-- whole product down; if it is wrong in this direction, nobody can post.
DO $gate_d$
DECLARE v_id uuid; v_n integer;
BEGIN
  SELECT count(*) INTO v_n FROM connect.connected_profiles WHERE account_standing = 'active';
  IF v_n = 0 THEN
    RAISE EXCEPTION 'CC_0613 gate D: no active profile to test with — gate examined nothing';
  END IF;

  FOR v_id IN SELECT user_id FROM connect.connected_profiles WHERE account_standing = 'active'
  LOOP
    IF connect.is_account_suspended(v_id::text) THEN
      RAISE EXCEPTION 'CC_0613 gate D: an ACTIVE account (%) reported suspended', v_id;
    END IF;
  END LOOP;
  RAISE NOTICE 'CC_0613 gate D ok: all % active accounts report not-suspended', v_n;
END;
$gate_d$;

-- Gate E — a SUSPENDED account reports suspended.
-- ⚠ No account is suspended today (0 of 14), so this gate MAKES one, asserts, and puts it back.
--   The whole migration is one transaction owned by apply-migration-file.mjs, so any failure
--   between the two writes rolls the suspension back with everything else.
-- 🔴 It asserts the tamper applied before trusting the result: a suspension that did not take is
--    a control that proved nothing and looks exactly like a pass.
DO $gate_e$
DECLARE v_id uuid; v_standing text; v_r boolean;
BEGIN
  SELECT user_id INTO v_id
    FROM connect.connected_profiles
   WHERE account_standing = 'active' AND deleted_at IS NULL
   ORDER BY user_id LIMIT 1;

  IF v_id IS NULL THEN
    RAISE EXCEPTION 'CC_0613 gate E: no account available to suspend for the test — gate examined nothing';
  END IF;

  UPDATE connect.connected_profiles SET account_standing = 'suspended' WHERE user_id = v_id;

  SELECT account_standing INTO v_standing FROM connect.connected_profiles WHERE user_id = v_id;
  IF v_standing <> 'suspended' THEN
    RAISE EXCEPTION 'CC_0613 gate E: the test suspension did not apply (standing is %) — refusing to read a verdict from it', v_standing;
  END IF;

  v_r := connect.is_account_suspended(v_id::text);

  -- Put it back BEFORE raising on a bad result, so the message is about the gate and not about
  -- a user left suspended by a failed migration.
  UPDATE connect.connected_profiles SET account_standing = 'active' WHERE user_id = v_id;

  IF v_r IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'CC_0613 gate E: a SUSPENDED account returned %, expected true', v_r;
  END IF;

  SELECT account_standing INTO v_standing FROM connect.connected_profiles WHERE user_id = v_id;
  IF v_standing <> 'active' THEN
    RAISE EXCEPTION 'CC_0613 gate E: failed to restore the test account to active (standing is %)', v_standing;
  END IF;
  RAISE NOTICE 'CC_0613 gate E ok: a suspended account reports suspended, and the test account is active again';
END;
$gate_e$;

-- Gate F — both policies exist, are RESTRICTIVE, are on INSERT, and name the helper.
DO $gate_f$
DECLARE r record; v_n integer := 0;
BEGIN
  FOR r IN
    SELECT tablename, policyname, permissive, cmd, roles::text AS roles, coalesce(with_check,'') AS wc
      FROM pg_policies
     WHERE schemaname = 'civic_spaces'
       AND policyname IN ('posts_insert_not_suspended', 'replies_insert_not_suspended')
  LOOP
    v_n := v_n + 1;
    IF r.permissive <> 'RESTRICTIVE' THEN
      RAISE EXCEPTION 'CC_0613 gate F: %.% is %, not RESTRICTIVE — a PERMISSIVE policy here would GRANT posting, not restrict it', r.tablename, r.policyname, r.permissive;
    END IF;
    IF r.cmd <> 'INSERT' THEN
      RAISE EXCEPTION 'CC_0613 gate F: %.% applies to %, expected INSERT', r.tablename, r.policyname, r.cmd;
    END IF;
    IF r.roles NOT LIKE '%authenticated%' THEN
      RAISE EXCEPTION 'CC_0613 gate F: %.% is not TO authenticated (roles %)', r.tablename, r.policyname, r.roles;
    END IF;
    IF r.wc NOT LIKE '%is_account_suspended%' THEN
      RAISE EXCEPTION 'CC_0613 gate F: %.% does not call is_account_suspended; its check is %', r.tablename, r.policyname, r.wc;
    END IF;
  END LOOP;

  IF v_n <> 2 THEN
    RAISE EXCEPTION 'CC_0613 gate F: expected 2 new policies, found %', v_n;
  END IF;

  -- Their four permissive policies per table must be untouched: this file adds, never edits.
  SELECT count(*) INTO v_n FROM pg_policies
   WHERE schemaname = 'civic_spaces' AND tablename IN ('posts','replies') AND permissive = 'PERMISSIVE';
  IF v_n <> 8 THEN
    RAISE EXCEPTION 'CC_0613 gate F: expected Civic Spaces 8 permissive policies to be untouched, found %', v_n;
  END IF;
  RAISE NOTICE 'CC_0613 gate F ok: 2 restrictive INSERT policies added, their 8 permissive policies untouched';
END;
$gate_f$;

-- Gate G — END TO END, as `authenticated`, through the policy itself.
-- 🔴🔴 GATES A–F PROVE THE PARTS. ONLY THIS ONE PROVES THE PRODUCT. A policy can name the right
--      function, be restrictive, be on the right command and still not stop an INSERT — a
--      migration that checks only the catalogue has read its own SQL back to itself.
--      It runs the real INSERT twice as the real role, once suspended and once active.
DO $gate_g$
DECLARE
  v_user text; v_slice uuid; v_post uuid; v_blocked boolean := false; v_allowed boolean := false;
BEGIN
  -- A member whose id is a real Accounts account; refuse a verdict if there is no such pair.
  SELECT sm.user_id, sm.slice_id INTO v_user, v_slice
    FROM civic_spaces.slice_members sm
    JOIN connect.connected_profiles cp ON cp.user_id::text = sm.user_id
   WHERE cp.account_standing = 'active'
   ORDER BY sm.user_id, sm.slice_id
   LIMIT 1;

  IF v_user IS NULL THEN
    RAISE EXCEPTION 'CC_0613 gate G: no slice member with a live Accounts profile — this gate examined NOTHING and refuses a verdict';
  END IF;

  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_user)::text, true);

  -- --- suspended: the INSERT must be refused ---
  UPDATE connect.connected_profiles SET account_standing = 'suspended' WHERE user_id::text = v_user;
  IF NOT connect.is_account_suspended(v_user) THEN
    RAISE EXCEPTION 'CC_0613 gate G: the test suspension did not take — refusing to read a verdict from it';
  END IF;

  BEGIN
    SET LOCAL ROLE authenticated;
    INSERT INTO civic_spaces.posts (slice_id, user_id, title, body)
    VALUES (v_slice, v_user, 'CC_0613 gate G', 'must not be insertable while suspended');
    RESET ROLE;
  EXCEPTION WHEN insufficient_privilege THEN
    RESET ROLE;
    v_blocked := true;
  END;

  UPDATE connect.connected_profiles SET account_standing = 'active' WHERE user_id::text = v_user;

  IF NOT v_blocked THEN
    DELETE FROM civic_spaces.posts WHERE title = 'CC_0613 gate G';
    RAISE EXCEPTION 'CC_0613 gate G: a SUSPENDED account inserted a post. The policy does not work.';
  END IF;

  -- --- active: the same INSERT must still succeed ---
  -- 🔴 Without this half the gate would pass just as well if the policy blocked EVERYONE.
  BEGIN
    SET LOCAL ROLE authenticated;
    INSERT INTO civic_spaces.posts (slice_id, user_id, title, body)
    VALUES (v_slice, v_user, 'CC_0613 gate G', 'must be insertable while active')
    RETURNING id INTO v_post;
    RESET ROLE;
    v_allowed := true;
  EXCEPTION WHEN insufficient_privilege THEN
    RESET ROLE;
    v_allowed := false;
  END;

  IF NOT v_allowed THEN
    RAISE EXCEPTION 'CC_0613 gate G: an ACTIVE member could NOT post. This file breaks Civic Spaces.';
  END IF;

  -- Leave no test rows behind. Keyed on the id we just created, not on the title.
  DELETE FROM civic_spaces.posts WHERE id = v_post;
  IF EXISTS (SELECT 1 FROM civic_spaces.posts WHERE title = 'CC_0613 gate G') THEN
    RAISE EXCEPTION 'CC_0613 gate G: a gate post was left behind';
  END IF;

  PERFORM set_config('request.jwt.claims', '', true);
  RAISE NOTICE 'CC_0613 gate G ok: suspended INSERT refused, active INSERT allowed, no rows left behind';
END;
$gate_g$;

-- Closing notice.
DO $notice$
DECLARE v_suspended integer; v_profiles integer;
BEGIN
  SELECT count(*) FILTER (WHERE account_standing <> 'active'), count(*)
    INTO v_suspended, v_profiles
    FROM connect.connected_profiles;
  RAISE NOTICE 'CC_0613 done: % of % Accounts profiles are suspended; from now on a suspension stops posts and replies in Civic Spaces.', v_suspended, v_profiles;
END;
$notice$;

COMMIT;
