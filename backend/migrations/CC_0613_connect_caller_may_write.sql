-- CC_0613: connect.caller_may_write() — one authoritative answer to "may this caller write?"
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
--    NEITHER MENTIONS SUSPENSION IN ANY FORM. Civic Spaces reproduced every citation of that in
--    their own tree (their note 5 §1) and widened it: of their member write paths, six have no
--    suspension check in either layer.
--
--    Found 2026-12-10 from Civic Spaces' own note 4, which listed is_suspended as one of three
--    columns with no writer. The other two are read by a renderer. This one is read by a gate.
--
-- WHAT CHANGED IN THIS FILE, AND WHY IT IS SMALLER THAN IT WAS
-- ------------------------------------------------------------
-- 🔴 The first draft of CC_0613 also created two RESTRICTIVE INSERT policies on civic_spaces.posts
--    and civic_spaces.replies, and took the user id as an argument. Civic Spaces' note 5 §3
--    accepted the fix and split the work at the schema line, and BOTH of their objections are
--    right:
--
--    (a) THE POLICIES ARE THEIRS. Their schema, their scope decision, their migration. They are
--        applying it to nine write paths, not two, and they have a local rule we cannot hold in
--        our heads: check:anon-read asserts their anon-executable DEFINER set is exactly four
--        RPCs, and it runs by hand, not in CI.
--    (b) 🔴🔴 A PREDICATE THAT TAKES A CALLER-SUPPLIED ID IS AN ORACLE. is_account_suspended(text)
--        would have let any signed-in account enumerate who is suspended, one call at a time.
--        That is a privacy hole opened by the fix for a security hole. Zero arguments: the
--        function resolves its OWN caller and answers only about them.
--
--    So this file now ships the predicate and nothing else. The policies are in their migration.
--
-- WHAT IT DOES
-- ------------
--   connect.caller_may_write() -> boolean. TRUE = this caller may write. Zero arguments.
--
-- 🔴 IT ANSWERS A QUESTION, IT DOES NOT EXPOSE A COLUMN. Their policy says caller_may_write(),
--    never account_standing <> 'suspended'. The day we add a standing — 'banned', 'pending' —
--    their policy is already correct and nobody has to re-read it. The meaning of suspension
--    stays in the schema that defines it, and one boolean crosses the wall.
--
-- 🔴🔴 IT FAILS CLOSED. No claims, malformed claims, or claims with neither external_id nor sub
--      return FALSE — may not write. A security predicate that answers "sure, go ahead" when it
--      cannot tell who is asking is not a security predicate. Gate G is the control for this and
--      it is the one that would catch a future refactor turning the unknown case into a pass.
--
-- IDENTITY — THE NEW RISK THAT ZERO ARGUMENTS INTRODUCES
-- -------------------------------------------------------
-- 🔴🔴 WITH AN ARGUMENT, THE CALLER DECIDED WHO WAS BEING ASKED ABOUT. NOW WE DECIDE, AND IF WE
--      DECIDE DIFFERENTLY FROM CIVIC_SPACES THE GATE PROTECTS A DIFFERENT PERSON FROM THE ONE
--      WRITING THE ROW — and nothing errors. Their policies pair this predicate with
--      civic_spaces.current_user_id() in the same WITH CHECK, so the two must resolve identically
--      or the pairing is a silent mismatch.
--
--      civic_spaces.current_user_id() is, measured on prod 2026-12-10:
--        SELECT COALESCE(NULLIF(auth.jwt() ->> 'external_id', ''), auth.jwt() ->> 'sub')
--
--      This function resolves the same two claims in the same order. GATE C asserts the two agree,
--      on every claim shape in the live data, and REFUSES A VERDICT if it finds nothing to compare.
--      That gate is the reason to read this file twice.
--
-- ⚠ We read request.jwt.claims directly rather than calling auth.jwt(). auth.jwt() lives in the
--   `auth` schema, and the point of a SECURITY DEFINER function with a pinned search_path is that
--   it depends on as little as possible outside its own schema. The expression is identical; gate
--   C proves it, rather than this comment asserting it.
--
-- WHAT IT OVERWRITES
-- ------------------
-- Nothing. Pre-change state, measured on prod 2026-12-10 and re-measured 2026-12-11:
--   * connect.caller_may_write          — does not exist (0 rows in pg_proc).
--   * connect.is_account_suspended      — does not exist. The first draft was never applied.
--   * civic_spaces.posts / .replies     — 4 PERMISSIVE policies each, no suspension term. This
--                                         file does not touch them; Civic Spaces' migration does.
--   * accounts suspended                — 0 of 14 live connect profiles. Nothing is being
--                                         bypassed today; this closes the hole before the first
--                                         suspension, not after it.
--
-- SECURITY DEFINER IS REQUIRED, FOR TWO INDEPENDENT REASONS
-- ----------------------------------------------------------
--   (a) connect.connected_profiles has RLS with exactly one policy, measured 2026-12-10:
--         "connected_profiles: owner select"  USING ((SELECT auth.uid()) = user_id AND deleted_at IS NULL)
--       auth.uid() RAISES 22P02 for our tokens, because a WorkOS `sub` is `user_01…` and not a
--       uuid. Called as `authenticated`, this function would ERROR inside a policy rather than
--       return false — and an error in a policy is a broken product, not a denial.
--   (b) That policy also hides soft-deleted rows. auth.ts:224 deliberately IGNORES deleted_at so
--       that soft-deleting a profile cannot lift a suspension. Reading through the policy would
--       reintroduce exactly that escape.
--
-- 🔴 THE REVOKE BELONGS BESIDE THE CREATE. Postgres grants EXECUTE on a new function to PUBLIC by
--    default, anon holds USAGE on `connect`, and PostgREST exposes the schema — so without the
--    REVOKE this would be anon-callable from the moment it exists, and nothing would error. With
--    zero arguments and a caller-resolved identity an anon call is harmless in substance, which is
--    exactly why it would never be noticed. Gate B is the control.
--
-- CONTROLS — every gate below was WATCHED FAILING before this file was trusted.
-- ------------------------------------------------------------------------------
--   #  tamper (ONE change each)                      fired on   what it printed
--   1  identity order flipped (sub before external_id) gate C     'we resolved the sub where
--                                                                  civic_spaces resolves the
--                                                                  external_id. Their policy would
--                                                                  gate 4e6dde8f… while the row is
--                                                                  written by 4264e82e…'
--                                                      (A, B PASSED first)
--   2  fail-closed branch changed to RETURN true       gate G     'blank claims returned t — the
--                                                                  predicate FAILS OPEN'
--   3  REVOKE … FROM PUBLIC omitted                    gate B     acl {=X/postgres,postgres=X/…,
--                                                                  service_role=X/…,authenticated=X/…}
--   4  predicate inverted (standing = 'active')        gate D     'an ACTIVE account
--                                                                  (ffa4c064-…) was refused'
--   5  SECURITY DEFINER dropped                        gate A     'not SECURITY DEFINER'
--   6  predicate changed to a standing that never      gate E     'a SUSPENDED account returned t,
--      occurs (`= 'banned'`)                           (D PASSED)  expected false'
--   7  uuid guard changed to RETURN false              gate F     'a civic_spaces-only member
--                                                                  (fake-author-0000-…) was refused'
--   8  GRANT EXECUTE … TO authenticated omitted        gate B     'authenticated CANNOT execute it'
--                                                      (NOT H)
--   9  SECURITY DEFINER dropped, GATE A NOT RUN        gate H     22P02 'invalid input syntax for
--                                                                  type uuid: user_01GATEHPROBE…'
--
-- 🔴 CONTROL 6 EXISTS BECAUSE GATES D AND E LOOK REDUNDANT AND ARE NOT. Control 4 trips both, so
--    it cannot tell them apart. Control 6 is the fault D CANNOT SEE — every account answers "may
--    write", which is the correct answer for every active account D examines. D passed it. A
--    suspension silently failing to register is the exact failure this file exists to prevent.
-- 🔴 CONTROL 7 EXISTS BECAUSE THE SAFE-LOOKING CHOICE IS THE BREAKING ONE. A non-uuid id is a
--    civic_spaces-only member (4 of 11 rows on prod). "Unknown, so refuse" reads as the cautious
--    branch and would lock every one of them out of their own product, permanently, with a 42501
--    and no explanation. Not-an-Accounts-account cannot be a suspended Accounts account.
-- 🔴 CONTROL 8 WAS WRITTEN EXPECTING GATE H AND FIRED ON GATE B. Recorded as observed, not as
--    predicted. Two gates reading the same ACL is why H needed control 9 to reach it at all.
-- 🔴🔴 CONTROL 9 IS WHY GATE H USES THE PRODUCTION TOKEN SHAPE. With a fabricated uuid `sub` —
--      which no real WorkOS token carries — gate H PASSED against a SECURITY INVOKER function,
--      because auth.uid() parses a uuid sub happily. Measured 2026-12-11: auth.uid() RAISES 22P02
--      on `user_01…` and returns the uuid on a uuid sub, and it reads `sub` ONLY, so even
--      external_id + a WorkOS sub raises. The gate was uniform in the exact property it was
--      supposed to test. With the real shape it fires, and it proves reason (a) above in situ.
--
-- 🔴🔴 WHAT NO GATE IN THIS FILE CAN PROVE: that the predicate stops a real INSERT. That needs a
--      policy, and the policies are Civic Spaces'. Gate H is as far as our half reaches.
--      ▶ The end-to-end proof WAS run, against prod inside BEGIN; … ROLLBACK;, in the order Civic
--        Spaces' note 5 §4 asked for:
--          1. suspended, NO policy  -> INSERTED. civic_spaces.posts went 12 -> 13.
--                                      🔴 THE HOLE IS MEASURED, NOT INFERRED.
--          2. suspended, policy on  -> REFUSED 42501.
--          3. active,    policy on  -> INSERTED. So it does not block everyone.
--        The probe policy was dropped, posts returned to 12, and the whole transaction rolled
--        back. Prod re-read afterwards: 0 functions, 0 probe policies, 12 posts, 0 suspended,
--        14 live profiles, Civic Spaces' 8 policies untouched.
--        It is reported to them in ACCOUNTS-REPLY-5. It is deliberately NOT in this file, because
--        shipping it would mean shipping their policy.
--
-- Author: Chris Cantrell. Slot CC_0613 reserved via `steward slot CC`. The slot's recorded purpose
-- names the policies; this file no longer carries them, per Civic Spaces' note 5 §3. The slot is
-- the same work, split.

BEGIN;

-- ---------------------------------------------------------------------------------------------
-- The predicate
-- ---------------------------------------------------------------------------------------------
-- ⚠ plpgsql, not sql, ON PURPOSE, and pg_input_is_valid rather than an exception block. In a SQL
--   body the planner may evaluate a cast before any guard that was written above it and raise
--   22P02 on the 4 non-uuid persona ids in civic_spaces.connected_profiles. An explicit IF in
--   plpgsql guarantees the order. pg_input_is_valid is Postgres 16+; prod is 17.6, measured.
CREATE OR REPLACE FUNCTION connect.caller_may_write()
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $fn$
DECLARE
  v_claims text;
  v_json   jsonb;
  v_who    text;
BEGIN
  -- 1. No identity -> FALSE. Fail closed. See the header: this is control 2's gate.
  v_claims := current_setting('request.jwt.claims', true);
  IF v_claims IS NULL OR btrim(v_claims) = '' THEN
    RETURN false;
  END IF;

  IF NOT pg_input_is_valid(v_claims, 'jsonb') THEN
    RETURN false;
  END IF;
  v_json := v_claims::jsonb;

  -- 2. Resolve the caller EXACTLY as civic_spaces.current_user_id() does: external_id, then sub.
  --    Gate C asserts the two agree. Do not reorder these two lines without reading that gate.
  v_who := coalesce(
             nullif(btrim(coalesce(v_json ->> 'external_id', '')), ''),
             nullif(btrim(coalesce(v_json ->> 'sub', '')), '')
           );
  IF v_who IS NULL THEN
    RETURN false;
  END IF;

  -- 3. An id that is not a uuid is not an Accounts account, so it cannot be a SUSPENDED Accounts
  --    account. 🔴 TRUE, not false — see control 7 in the header.
  IF NOT pg_input_is_valid(v_who, 'uuid') THEN
    RETURN true;
  END IF;

  -- 4. Mirrors backend/src/middleware/auth.ts:224 exactly, and both choices there are load-bearing:
  --      * NO ROW means Inform tier, not suspension. Absence is not suspension.
  --      * deleted_at is IGNORED, so soft-deleting a profile cannot lift a suspension.
  --    account_standing is NOT NULL DEFAULT 'active' (measured 2026-12-10), so <> 'active' is the
  --    whole of the condition and no NULL case can reach here.
  RETURN NOT EXISTS (
    SELECT 1
      FROM connect.connected_profiles cp
     WHERE cp.user_id = v_who::uuid
       AND cp.account_standing <> 'active'
  );
END;
$fn$;

REVOKE ALL ON FUNCTION connect.caller_may_write() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION connect.caller_may_write() TO authenticated;

COMMENT ON FUNCTION connect.caller_may_write() IS
  'May the CALLING account write? TRUE = yes. Resolves its own caller from request.jwt.claims '
  '(external_id, then sub), identically to civic_spaces.current_user_id(). FALSE when suspended '
  'per connect.connected_profiles.account_standing, and FALSE when no identity can be resolved '
  '(fails closed). TRUE for a non-uuid id: not an Accounts account, so not a suspended one. '
  'Absence of a row = Inform tier = not suspended. Soft-delete does not lift a suspension. '
  'Zero arguments on purpose: an id parameter would let any caller enumerate who is suspended. '
  'SECURITY DEFINER because the table RLS calls auth.uid(), which raises 22P02 on WorkOS tokens. '
  'CC_0613.';

-- ---------------------------------------------------------------------------------------------
-- GATES
-- ---------------------------------------------------------------------------------------------

-- Gate A — the function has the shape its security depends on.
DO $gate_a$
DECLARE r record;
BEGIN
  -- ⚠ Looked up by regprocedure. pg_get_function_identity_arguments INCLUDES PARAMETER NAMES, so
  --   comparing it to a literal matched nothing on the first dry run of the previous draft and the
  --   gate reported the function missing one statement after creating it.
  SELECT p.prosecdef, p.provolatile, p.proconfig, p.pronargs
    INTO r
    FROM pg_proc p
   WHERE p.oid = to_regprocedure('connect.caller_may_write()');

  IF NOT FOUND THEN
    RAISE EXCEPTION 'CC_0613 gate A: connect.caller_may_write() does not exist';
  END IF;
  IF r.pronargs <> 0 THEN
    RAISE EXCEPTION 'CC_0613 gate A: it takes % argument(s). An id parameter makes it an oracle — see the header', r.pronargs;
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
  RAISE NOTICE 'CC_0613 gate A ok: zero-argument, SECURITY DEFINER, STABLE, search_path pinned';
END;
$gate_a$;

-- Gate B — who can call it. The default PUBLIC grant is the failure this gate exists for.
DO $gate_b$
DECLARE v_anon boolean; v_auth boolean; v_acl text;
BEGIN
  SELECT coalesce(p.proacl::text, '') INTO v_acl
    FROM pg_proc p
   WHERE p.oid = to_regprocedure('connect.caller_may_write()');

  -- A bare '=X/' entry in the ACL is the PUBLIC grant.
  IF v_acl LIKE '%{=X/%' OR v_acl LIKE '%,=X/%' THEN
    RAISE EXCEPTION 'CC_0613 gate B: PUBLIC still holds EXECUTE (acl %) — anon can call it', v_acl;
  END IF;

  v_anon := has_function_privilege('anon',          'connect.caller_may_write()', 'EXECUTE');
  v_auth := has_function_privilege('authenticated', 'connect.caller_may_write()', 'EXECUTE');

  IF v_anon THEN
    RAISE EXCEPTION 'CC_0613 gate B: anon can execute it';
  END IF;
  IF NOT v_auth THEN
    RAISE EXCEPTION 'CC_0613 gate B: authenticated CANNOT execute it — every gated INSERT would fail, not just suspended ones';
  END IF;
  RAISE NOTICE 'CC_0613 gate B ok: anon no, authenticated yes, no PUBLIC entry';
END;
$gate_b$;

-- Gate C — 🔴🔴 OUR IDENTITY AND THEIRS ARE THE SAME IDENTITY.
-- This is the gate that zero arguments made necessary. With an argument the caller named the
-- subject; now we resolve it, and if we resolve it differently from civic_spaces their policy
-- gates one person while the row is written by another. Nothing errors in that state.
-- 🔴 IT CALLS THE FUNCTION, and the fixtures VARY the property the function reads: the two test
--    accounts differ in standing, so the answer itself reveals which claim was resolved. A gate
--    that compared an inline copy of the resolution to theirs would pass with the order flipped
--    INSIDE the function. The first draft of this gate did exactly that.
-- 🔴 It is run BOTH WAYS ROUND, so a function that always answers false cannot pass it.
DO $gate_c$
DECLARE
  v_a uuid; v_b uuid; v_r boolean; v_theirs text;
BEGIN
  -- Two DIFFERENT live accounts, one of them suspended for the duration, so the function's ANSWER
  -- differs by which claim it resolved. That is what makes this a test OF THE FUNCTION and not of
  -- a copy of its logic sitting in this gate.
  -- 🔴 The first draft of this gate compared an inline re-implementation of the resolution to
  --    civic_spaces.current_user_id(). It would have passed with the order flipped INSIDE the
  --    function, because the function was never called. A control derived from the thing under
  --    test moves with the defect.
  SELECT user_id INTO v_a FROM connect.connected_profiles
   WHERE account_standing = 'active' AND deleted_at IS NULL ORDER BY user_id LIMIT 1;
  SELECT user_id INTO v_b FROM connect.connected_profiles
   WHERE account_standing = 'active' AND deleted_at IS NULL AND user_id <> v_a ORDER BY user_id LIMIT 1;

  IF v_a IS NULL OR v_b IS NULL THEN
    RAISE EXCEPTION 'CC_0613 gate C: needs two distinct live accounts and found %, %. This gate examined NOTHING and refuses a verdict', v_a, v_b;
  END IF;

  UPDATE connect.connected_profiles SET account_standing = 'suspended' WHERE user_id = v_a;
  IF (SELECT account_standing FROM connect.connected_profiles WHERE user_id = v_a) <> 'suspended' THEN
    RAISE EXCEPTION 'CC_0613 gate C: the test suspension did not apply - refusing to read a verdict from it';
  END IF;

  -- external_id = the SUSPENDED account, sub = the ACTIVE one. Preferring external_id (correct)
  -- answers false. Preferring sub (a flipped order) answers true. The two are distinguishable
  -- ONLY because the two accounts differ in the property the function reads.
  PERFORM set_config('request.jwt.claims',
                     json_build_object('external_id', v_a::text, 'sub', v_b::text)::text, true);
  v_r      := connect.caller_may_write();
  v_theirs := civic_spaces.current_user_id();

  IF v_theirs IS DISTINCT FROM v_a::text THEN
    RAISE EXCEPTION 'CC_0613 gate C: civic_spaces.current_user_id() resolved %, expected the external_id %', v_theirs, v_a;
  END IF;
  IF v_r IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'CC_0613 gate C: we resolved the sub where civic_spaces resolves the external_id. Their policy would gate % while the row is written by %', v_b, v_a;
  END IF;

  -- The mirror image, so a function that simply always answers false cannot pass this gate.
  PERFORM set_config('request.jwt.claims',
                     json_build_object('external_id', v_b::text, 'sub', v_a::text)::text, true);
  v_r      := connect.caller_may_write();
  v_theirs := civic_spaces.current_user_id();

  UPDATE connect.connected_profiles SET account_standing = 'active' WHERE user_id = v_a;
  PERFORM set_config('request.jwt.claims', '', true);

  IF v_theirs IS DISTINCT FROM v_b::text THEN
    RAISE EXCEPTION 'CC_0613 gate C: civic_spaces.current_user_id() resolved %, expected %', v_theirs, v_b;
  END IF;
  IF v_r IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'CC_0613 gate C: the active external_id % was refused - the function is not reading the external_id at all', v_b;
  END IF;

  IF (SELECT account_standing FROM connect.connected_profiles WHERE user_id = v_a) <> 'active' THEN
    RAISE EXCEPTION 'CC_0613 gate C: failed to restore the test account to active';
  END IF;
  RAISE NOTICE 'CC_0613 gate C ok: the FUNCTION resolves external_id over sub, same as civic_spaces.current_user_id(), proved both ways round';
END;
$gate_c$;

-- Gate D — an ACTIVE account may write. If this file is wrong in this direction, nobody can post.
DO $gate_d$
DECLARE v_id uuid; v_n integer;
BEGIN
  SELECT count(*) INTO v_n FROM connect.connected_profiles WHERE account_standing = 'active' AND deleted_at IS NULL;
  IF v_n = 0 THEN
    RAISE EXCEPTION 'CC_0613 gate D: no active profile to test with — gate examined nothing';
  END IF;

  FOR v_id IN SELECT user_id FROM connect.connected_profiles WHERE account_standing = 'active' AND deleted_at IS NULL
  LOOP
    PERFORM set_config('request.jwt.claims', json_build_object('sub', v_id::text)::text, true);
    IF NOT connect.caller_may_write() THEN
      RAISE EXCEPTION 'CC_0613 gate D: an ACTIVE account (%) was refused', v_id;
    END IF;
  END LOOP;
  PERFORM set_config('request.jwt.claims', '', true);
  RAISE NOTICE 'CC_0613 gate D ok: all % active accounts may write', v_n;
END;
$gate_d$;

-- Gate E — a SUSPENDED account may NOT write.
-- ⚠ No account is suspended today (0 of 14), so this gate MAKES one, asserts, and puts it back.
--   The whole migration is one transaction, so any failure between the two writes rolls the
--   suspension back with everything else.
-- 🔴 It asserts the tamper APPLIED before trusting the result: a suspension that did not take is a
--    control that proved nothing and looks exactly like a pass.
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

  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_id::text)::text, true);
  v_r := connect.caller_may_write();

  -- Put it back BEFORE raising on a bad result, so the message is about the gate and not about a
  -- user left suspended by a failed migration.
  UPDATE connect.connected_profiles SET account_standing = 'active' WHERE user_id = v_id;
  PERFORM set_config('request.jwt.claims', '', true);

  IF v_r IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'CC_0613 gate E: a SUSPENDED account returned %, expected false (may not write)', v_r;
  END IF;

  SELECT account_standing INTO v_standing FROM connect.connected_profiles WHERE user_id = v_id;
  IF v_standing <> 'active' THEN
    RAISE EXCEPTION 'CC_0613 gate E: failed to restore the test account to active (standing is %)', v_standing;
  END IF;
  RAISE NOTICE 'CC_0613 gate E ok: a suspended account may not write, and the test account is active again';
END;
$gate_e$;

-- Gate F — a civic_spaces-only member (non-uuid id) MAY write. See control 7: the cautious-looking
-- branch is the one that locks 4 of their 11 members out of their own product.
-- 🔴 Tested against ids taken from the live data as well as a literal: if the personas are ever
--    deleted the gate says so instead of quietly passing on a literal it made up.
DO $gate_f$
DECLARE v_persona text; v_n integer := 0;
BEGIN
  FOR v_persona IN
    SELECT user_id FROM civic_spaces.connected_profiles
     WHERE user_id !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  LOOP
    PERFORM set_config('request.jwt.claims', json_build_object('sub', v_persona)::text, true);
    IF NOT connect.caller_may_write() THEN
      RAISE EXCEPTION 'CC_0613 gate F: a civic_spaces-only member (%) was refused. Every one of them would be locked out', v_persona;
    END IF;
    v_n := v_n + 1;
  END LOOP;

  IF v_n = 0 THEN
    RAISE EXCEPTION 'CC_0613 gate F: no non-uuid id left in civic_spaces.connected_profiles. This gate examined NOTHING and refuses a verdict';
  END IF;

  PERFORM set_config('request.jwt.claims', json_build_object('sub', 'not-a-uuid-at-all')::text, true);
  IF NOT connect.caller_may_write() THEN
    RAISE EXCEPTION 'CC_0613 gate F: a literal non-uuid id was refused';
  END IF;
  PERFORM set_config('request.jwt.claims', '', true);
  RAISE NOTICE 'CC_0613 gate F ok: % live civic_spaces-only members and a literal non-uuid may all write', v_n;
END;
$gate_f$;

-- Gate G — 🔴🔴 IT FAILS CLOSED. Absent, blank, malformed and identity-less claims all return
-- FALSE. This is the gate a future "simplification" would trip, and control 2 proves it fires.
DO $gate_g$
DECLARE v_r boolean;
BEGIN
  PERFORM set_config('request.jwt.claims', '', true);
  v_r := connect.caller_may_write();
  IF v_r IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'CC_0613 gate G: blank claims returned % — the predicate FAILS OPEN', v_r;
  END IF;

  PERFORM set_config('request.jwt.claims', 'this is not json', true);
  v_r := connect.caller_may_write();
  IF v_r IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'CC_0613 gate G: malformed claims returned % — the predicate FAILS OPEN', v_r;
  END IF;

  PERFORM set_config('request.jwt.claims', '{"role":"authenticated"}', true);
  v_r := connect.caller_may_write();
  IF v_r IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'CC_0613 gate G: claims with no external_id and no sub returned % — the predicate FAILS OPEN', v_r;
  END IF;

  PERFORM set_config('request.jwt.claims', '{"sub":"","external_id":"   "}', true);
  v_r := connect.caller_may_write();
  IF v_r IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'CC_0613 gate G: blank-string claims returned % — the predicate FAILS OPEN', v_r;
  END IF;

  PERFORM set_config('request.jwt.claims', '', true);
  RAISE NOTICE 'CC_0613 gate G ok: absent, blank, malformed and identity-less claims all refuse';
END;
$gate_g$;

-- Gate H — AS THE REAL ROLE, WITH THE REAL TOKEN SHAPE.
-- Gates A-G run as the migration's own superuser role, which can call anything and bypasses RLS.
-- They cannot see a missing GRANT, and they cannot see a function that only works because the
-- caller was privileged.
-- 🔴🔴 THE CLAIM SHAPE IS THE POINT. Production sends external_id = our uuid and sub = `user_01…`
--      (a WorkOS id). An earlier draft of this gate fabricated a uuid `sub`, which NO REAL TOKEN
--      HAS — and with that shape the gate PASSED against a SECURITY INVOKER function, because
--      auth.uid() parses a uuid sub happily. Measured 2026-12-11: auth.uid() returns the uuid for
--      a uuid sub, and RAISES 22P02 for `user_01…` — and it reads `sub` only, ignoring
--      external_id, so the realistic shape raises too. A control set uniform in a property the
--      thing under test depends on cannot test that property.
-- 🔴 With the realistic shape this gate catches a missing SECURITY DEFINER on its own (control 9),
--    independently of gate A, because the RLS policy on connect.connected_profiles calls auth.uid().
-- 🔴🔴 WHAT IT STILL CANNOT PROVE: that an INSERT is stopped. That needs a policy, and the
--      policies are Civic Spaces'. See the header for the end-to-end proof run in the dry run.
DO $gate_h$
DECLARE v_id uuid; v_claims text; v_active boolean; v_susp boolean;
BEGIN
  SELECT user_id INTO v_id
    FROM connect.connected_profiles
   WHERE account_standing = 'active' AND deleted_at IS NULL
   ORDER BY user_id LIMIT 1;
  IF v_id IS NULL THEN
    RAISE EXCEPTION 'CC_0613 gate H: no account to test with — gate examined nothing';
  END IF;

  -- The production shape: the uuid in external_id, a WorkOS id in sub.
  v_claims := json_build_object('external_id', v_id::text, 'sub', 'user_01GATEHPROBE000000')::text;
  PERFORM set_config('request.jwt.claims', v_claims, true);

  SET LOCAL ROLE authenticated;
  v_active := connect.caller_may_write();
  RESET ROLE;

  UPDATE connect.connected_profiles SET account_standing = 'suspended' WHERE user_id = v_id;
  IF (SELECT account_standing FROM connect.connected_profiles WHERE user_id = v_id) <> 'suspended' THEN
    RAISE EXCEPTION 'CC_0613 gate H: the test suspension did not take — refusing to read a verdict from it';
  END IF;

  SET LOCAL ROLE authenticated;
  v_susp := connect.caller_may_write();
  RESET ROLE;

  UPDATE connect.connected_profiles SET account_standing = 'active' WHERE user_id = v_id;
  PERFORM set_config('request.jwt.claims', '', true);

  IF v_active IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'CC_0613 gate H: as `authenticated` with a real token shape, an ACTIVE account returned % — this would lock everyone out', v_active;
  END IF;
  IF v_susp IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'CC_0613 gate H: as `authenticated` with a real token shape, a SUSPENDED account returned % — the predicate does not work for the role that calls it', v_susp;
  END IF;
  IF (SELECT account_standing FROM connect.connected_profiles WHERE user_id = v_id) <> 'active' THEN
    RAISE EXCEPTION 'CC_0613 gate H: failed to restore the test account to active';
  END IF;
  RAISE NOTICE 'CC_0613 gate H ok: as `authenticated`, with external_id/sub shaped as production sends them, active may write and suspended may not';
END;
$gate_h$;

-- Closing notice.
DO $notice$
DECLARE v_suspended integer; v_profiles integer;
BEGIN
  SELECT count(*) FILTER (WHERE account_standing <> 'active'), count(*)
    INTO v_suspended, v_profiles
    FROM connect.connected_profiles
   WHERE deleted_at IS NULL;
  RAISE NOTICE 'CC_0613 done: connect.caller_may_write() is live. % of % live Accounts profiles are suspended. The predicate is ready; Civic Spaces'' policies are what make it bite.', v_suspended, v_profiles;
END;
$notice$;

COMMIT;
