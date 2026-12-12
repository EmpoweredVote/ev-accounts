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
--   it depends on as little as possible outside its own schema.
--
-- 🔴 THE EXPRESSION IS NOT IDENTICAL, AND THIS COMMENT SAID IT WAS UNTIL 2026-12-12. auth.jwt()
--    is, read from pg_proc on prod 2026-12-11:
--        coalesce(nullif(current_setting('request.jwt.claim',  true), ''),     -- SINGULAR, FIRST
--                 nullif(current_setting('request.jwt.claims', true), ''))::jsonb
--    It reads the LEGACY SINGULAR GUC first. We read `request.jwt.claims` only. So a session
--    carrying only `request.jwt.claim` resolves an identity for THEM and none for US.
--    PostgREST sets the plural form, so nothing in production is in that state today — but
--    "today" is not an argument a security predicate gets to make, and gate C arm 3 now pins
--    BOTH halves: that theirs still reads the singular GUC (the premise — if that stops being
--    true the arm refuses a verdict instead of passing), and that ours answers FALSE there.
--    🔵 The divergence fails CLOSED: in that state we refuse a caller they would resolve. That is
--    the acceptable direction, and it is the reason this is a documented asymmetry and not a bug
--    to fix by reading the singular GUC too. Reading it would widen our input surface to a GUC
--    nothing sets, for no gain.
--
-- WHAT IT OVERWRITES
-- ------------------
-- Nothing — but that word was doing too much work until 2026-12-12, and this block now says what
-- the file WRITES as well as what it leaves behind.
--
-- 🔴 THE GATES WRITE TO A REAL MEMBER'S ROW. Gates C, E and H each need a suspended account and
--    production has none (0 of 14), so each one suspends a live member, asks the predicate, and
--    puts the row back. Gate I's second arm does the same with public.users.deleted_at.
--    ▶ ALL FOUR NOW RUN INSIDE A plpgsql SUBTRANSACTION THAT ALWAYS ROLLS BACK (BEGIN … RAISE …
--      EXCEPTION … END). The verdict survives in a plpgsql variable, which a rollback does not
--      touch; the write does not. So no suspension reaches the migration's own transaction, let
--      alone the committed database, and each gate re-reads the row afterwards and FAILS if it
--      did not come back.
--    🔴 Why this is not belt-and-braces: until 2026-12-12 gates C, E and H wrote, asserted, and
--       restored in open code. Inside one transaction the net effect was nil — but anyone running
--       this file statement-by-statement in a console (the obvious thing to do when a gate fails)
--       who stopped between the suspend and the restore would have left a REAL MEMBER SUSPENDED
--       IN PRODUCTION, and the file's own header told them nothing was being written.
--    ⚠ Measured 2026-12-10: there is NO trigger on connect.connected_profiles, so the probe left
--      no updated_at, no audit row and no trace even before this change. `trg_connected_profiles_
--      updated_at` exists only on the civic_spaces table of the same name. That is a measurement,
--      not a reason to write loosely.
--
-- Pre-change state, measured on prod 2026-12-10 and re-measured 2026-12-11:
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
-- THE TWO HOLES CLOSED ON 2026-12-11 (code review of #2186, findings 1 and 2)
-- ------------------------------------------------------------------------------
-- Both were the SAME FAULT this file exists to close: a gate that answers "yes" when it cannot
-- tell. Neither was ever applied — the file had not been run on prod.
--
-- (1) A DELETED ACCOUNT WAS ADMITTED. auth.ts refuses on three conditions; this function mirrored
--     one. The hard-delete case is the sharper half: deleteAccountCompletely CASCADES the
--     connect.connected_profiles row away, so the standing term read NOT EXISTS = "not suspended"
--     = may write, permanently. For a Civic Spaces write our API is not in the path at all, so
--     this predicate is the ONLY gate those paths have. Step 4; gate I; controls 11 and 12.
--     NOT mirrored and not mirrorable: auth.ts:199 refuses a token revoked by logout.
--     isTokenRevoked reads Upstash Redis over HTTP, so SQL cannot see it. Named in step 4.
--
-- (2) AN UNLINKED WorkOS TOKEN WAS ADMITTED UNCONDITIONALLY. The non-uuid branch returned TRUE on
--     the reasoning "not an Accounts account, so not a suspended one". True of a civic_spaces
--     persona id, FALSE of the other value that reaches it: a WorkOS sub on a token whose
--     external_id was never written (workosProvisionService.ts:155), which our own API refuses
--     (tokenIdentity.test.ts:106-109). Claim POSITION cannot separate them — both arrive in sub.
--     The branch now fails closed. Nothing is lost: ACCOUNTS-REPLY-6 S3 measured all four persona
--     ids as absent from public.users and from auth, so none can present a token. Gate F,
--     control 10.
--
-- SCOPE GREW THE SAME DAY: Civic Spaces note 7 S6 rules ELEVEN write paths behind this predicate,
-- moderation included, where their earlier inventory said eight.
--
-- FIVE MORE FROM THE SAME REVIEW, FIXED 2026-12-12 (findings 3-7). None is a hole; all five are
-- the file telling the reader something that was not true, which in a file whose whole value is
-- that it can be trusted on a second reading is its own kind of defect:
--   (3) THE CALLING POLICY MUST BE `TO authenticated`. Only that role holds EXECUTE, so a
--       `{public}` policy — four of Civic Spaces' fifteen write paths are `{public}` — raises
--       42501 naming this function instead of denying. Stated beside the GRANT and in the
--       COMMENT. Not fixed by granting anon: see the note there.
--   (4) THE TWO FUNCTIONS DO NOT READ THE SAME GUC. auth.jwt() reads `request.jwt.claim`
--       (singular) FIRST; we read the plural only. The header said "the expression is identical".
--       It is not. Gate C arm 3 pins the asymmetry and its premise; control 14.
--   (5) btrim() ON THE CLAIMS WAS A SILENT IDENTITY DIVERGENCE, not tidying. Removed; the
--       resolution is now byte-for-byte civic_spaces.current_user_id(). Gate F; control 13.
--   (6) THE GATES WRITE, AND THE HEADER SAID "NOTHING". Gates C, E and H now probe inside a
--       rolling-back subtransaction, as gate I already did. Controls 15-17.
--   (7) THIS FILE CANNOT BE APPLIED BY THE REPO'S OWN TOOL (ev_api has no USAGE on
--       civic_spaces). The apply path is now in the header, with the measurement.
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
--  10  non-uuid branch restored to RETURN true          gate F     'an UNLINKED WorkOS sub was
--      (the 2026-12-10 shipping behaviour)                          admitted. A suspension cannot
--                                                                   reach that caller'
--  11  public.users existence term removed              gate I     'a uuid with NO public.users
--                                                                   row was admitted'
--  12  deleted_at term removed, existence term kept     gate I     'a SOFT-DELETED account was
--                                                      (arm 1       admitted. auth.ts answers 401
--                                                       PASSED)     and this predicate answered
--                                                                   yes'
--  13  btrim() restored around both claims              gate F     'a whitespace external_id fell
--      (the 2026-12-11 resolution)                      (C PASSED)   through to sub and ADMITTED
--                                                                    4264e82e-… '
--  14  request.jwt.claim (singular) read first,         gate C     'we resolved an identity from
--      as auth.jwt() does                               (arm 3)      request.jwt.claim (singular),
--                                                                    which we are documented NOT
--                                                                    to read'
--  15  gate E's rollback sentinel removed               gate E     'the probe left 4264e82e-… as
--      (the probe allowed to commit)                                 suspended — the subtransaction
--                                                                    did not roll back'
--  16  gate C's rollback sentinel removed               gate C     same, on gate C's own probe
--  17  gate H's rollback sentinel removed               gate H     same, on gate H's own probe
--
-- 🔴 CONTROL 13 IS THE ONE THAT PROVES GATES C AND F ARE NOT REDUNDANT. With the btrim() back,
--    GATE C STILL PASSED — it feeds canonical uuids, where trimming is a no-op — and gate F
--    caught it. A normalisation fault and an ordering fault produce the same damage (we gate one
--    subject, their policy gates another) and only one gate can see each. Geometry decides, not
--    severity: C varies the claim ORDER, F varies the claim's SHAPE.
-- 🔴 CONTROLS 15-17 ARE THREE SEPARATE GATES, NOT ONE REPEATED. Each gate owns its own probe and
--    its own post-rollback read; a sentinel removed in one is invisible to the other two. The
--    ledger tracks which gate fired for exactly this reason.
--
-- 🔴 CONTROLS 11 AND 12 ARE BOTH NEEDED, AND 11 ALONE WOULD HAVE HIDDEN 12. Arm 1 of gate I
--    passes with the deleted_at term gone, because a soft-deleted user still HAS a public.users
--    row. Two arms of one gate, each with its own tamper. Same lesson as controls 4 and 6.
--
-- 🔴 CONTROL 6 EXISTS BECAUSE GATES D AND E LOOK REDUNDANT AND ARE NOT. Control 4 trips both, so
--    it cannot tell them apart. Control 6 is the fault D CANNOT SEE — every account answers "may
--    write", which is the correct answer for every active account D examines. D passed it. A
--    suspension silently failing to register is the exact failure this file exists to prevent.
-- 🔴🔴 CONTROL 7 WAS WRONG, AND IT IS WHY THE NON-UUID BRANCH NOW FAILS CLOSED. It read "a
--      non-uuid id is a civic_spaces-only member, so refusing would lock all 4 of them out", and
--      every word of the premise was checkable and unchecked. ACCOUNTS-REPLY-6 §3 measured those
--      four rows on 2026-12-10: non-uuid ids, in NO public.users row and NO auth account, created
--      2026-03-28 in the pre-fold-in id space. **They cannot present a token at all.** So control
--      7 exercised the branch only with identities that can never reach it — a control that could
--      not fail for the reason the branch existed — while the shape that DOES reach it, an
--      unlinked WorkOS `sub`, was admitted unconditionally. Control 10 is its replacement, and
--      gate F now asserts the refusal with a live account as the positive control.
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
-- HOW TO APPLY IT — NOT WITH THE REPO'S OWN TOOL
-- ------------------------------------------------
-- 🔴🔴 `backend/scripts/apply-migration-file.mjs` CANNOT RUN THIS FILE, and the header did not say
--      so until 2026-12-12. That tool connects as `ev_api`. Measured on prod 2026-12-11:
--        has_schema_privilege('ev_api','civic_spaces','USAGE')                      -> FALSE
--        has_table_privilege('ev_api','civic_spaces.connected_profiles','SELECT')   -> FALSE
--      Gate C calls civic_spaces.current_user_id() and gate F reads
--      civic_spaces.connected_profiles, so the run dies at gate C with 42501, "permission denied
--      for schema civic_spaces". That is the privacy wall doing its job (PRIVACY-ARCHITECTURE
--      property A: the engine pool has no reach into their schema) and it is not to be widened
--      for a migration's convenience.
-- ▶ APPLY THROUGH THE SUPABASE MCP, as backend/migrations/CLAUDE.md requires for exactly this
--   case, and dry-run it first inside BEGIN; … ROLLBACK;.
-- ⚠ The failure is LOUD and leaves nothing behind — 42501 inside the opening transaction, so the
--   CREATE FUNCTION rolls back with it. There is no half-applied state to clean up. It is in the
--   header because the next person should not have to discover it at 2am.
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
  --
  --    🔴 BYTE-FOR-BYTE THEIRS, AND THE btrim() THAT USED TO BE HERE WAS NOT TIDYING.
  --    Until 2026-12-12 both claims were wrapped in nullif(btrim(coalesce(…,'')),''). Theirs
  --    trims nothing. A whitespace-only external_id ('   ') is not '', so:
  --      * THEIRS resolves '   ' and their policy gates on '   ' (matching no row -> denied).
  --      * The trimming version nullified it, FELL THROUGH TO sub, and answered about a
  --        DIFFERENT SUBJECT — one that could be a live, active account, i.e. TRUE.
  --    That is control 1's fault class (we gate one person, they gate another) arriving through
  --    normalisation instead of through ordering, and gate C could not see it because gate C
  --    feeds canonical uuids only. Gate F's whitespace arm is the control; control 13 restores
  --    the btrim and watches it fire.
  v_who := coalesce(nullif(v_json ->> 'external_id', ''), v_json ->> 'sub');
  IF v_who IS NULL THEN
    RETURN false;
  END IF;

  -- 3. 🔴 A NON-UUID ID IS REFUSED. This branch returned TRUE until 2026-12-11; see "THE TWO
  --    HOLES CLOSED ON 2026-12-11" in the header. The old reasoning was "not an Accounts account,
  --    so not a suspended one", which is sound for a civic_spaces persona id and FALSE for the
  --    one other value that arrives here: a WorkOS `sub` (user_01…) on a token whose external_id
  --    is missing or blank. That is an Accounts account we FAILED TO RESOLVE, not a foreign one,
  --    and it was waved through unconditionally. Claim position cannot tell the two apart —
  --    civic_spaces.current_user_id() resolves external_id then sub, so a persona and an unlinked
  --    WorkOS token both arrive in `sub`.
  --    Nothing is locked out by refusing: the 4 non-uuid rows in civic_spaces.connected_profiles
  --    hold ids that are in NO public.users row and NO auth account (measured 2026-12-10, reported
  --    in ACCOUNTS-REPLY-6 §3), so none of them can present a token at all. Gate F is the control.
  IF NOT pg_input_is_valid(v_who, 'uuid') THEN
    RETURN false;
  END IF;

  -- 4. 🔴 THE ACCOUNT MUST STILL EXIST. auth.ts refuses on THREE conditions, not one, and until
  --    2026-12-11 this function mirrored only the third. public.users is the existence test:
  --      * NO ROW   -> hard-deleted (or never ours). auth.ts:218 answers 401. So: FALSE.
  --        🔴 deleteAccountCompletely CASCADES the connect.connected_profiles row away, so the
  --        standing term below reads NOT EXISTS = "not suspended" = TRUE on a deleted account.
  --        The existence test is what stops that, and it must come FIRST.
  --      * deleted_at SET -> soft-deleted. auth.ts:218 answers 401. So: FALSE.
  --    Gate I is the control for both arms.
  --
  --    ⚠ WHAT THIS STILL DOES NOT MIRROR, AND CANNOT: auth.ts:199 also refuses a token revoked by
  --    logout (isTokenRevoked). That state lives in Upstash Redis, reached over HTTP, and is not
  --    readable from SQL at all — so a signed-out token still satisfies this predicate until it
  --    expires. Named here rather than left to be discovered. Closing it would mean writing
  --    logout state to Postgres, which is a product decision and not this file's.
  --
  --    The standing term mirrors backend/src/middleware/auth.ts:224, and both choices there are
  --    load-bearing:
  --      * NO connected_profiles ROW means Inform tier, not suspension. Absence is not suspension.
  --      * connected_profiles.deleted_at is IGNORED, so soft-deleting a PROFILE cannot lift a
  --        suspension. (public.users.deleted_at above is a different column and a different act.)
  --    account_standing is NOT NULL DEFAULT 'active' (measured 2026-12-10), so <> 'active' is the
  --    whole of the condition and no NULL case can reach here.
  RETURN EXISTS (
    SELECT 1
      FROM public.users u
     WHERE u.id = v_who::uuid
       AND u.deleted_at IS NULL
  ) AND NOT EXISTS (
    SELECT 1
      FROM connect.connected_profiles cp
     WHERE cp.user_id = v_who::uuid
       AND cp.account_standing <> 'active'
  );
END;
$fn$;

REVOKE ALL ON FUNCTION connect.caller_may_write() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION connect.caller_may_write() TO authenticated;

-- 🔴🔴 THE POLICY THAT CALLS THIS MUST BE `TO authenticated`. A REQUIREMENT ON THE CALLER, NOT ON US.
-- ----------------------------------------------------------------------------------------------
-- `authenticated` is the only role with EXECUTE, by design (gate B). A policy written
-- `roles = {public}` applies to EVERY role, `anon` included — and when the planner evaluates it
-- for a role that cannot execute this function, the caller gets 42501 "permission denied for
-- function caller_may_write" INSTEAD of a clean denial. An error naming our function, surfacing
-- in their product, for a request that should simply have been refused.
--
-- ⚠ THIS IS A GUARD AGAINST A FUTURE GRANT, NOT A LIVE BREAK — AND THE HEADER SAID OTHERWISE
--   UNTIL 2026-12-12. It read "This is live, not theoretical", naming four of Civic Spaces'
--   `{public}` paths. That was WRONG, and they measured why (their note 9 §3, our reply 10 §1):
--   the TABLE ACL is checked BEFORE the policy is planned, so for a role holding no grant on the
--   table the policy's function is never called at all. Measured on prod 2026-12-12, from the
--   catalog (aclexplode over pg_class.relacl and pg_attribute.attacl, NOT information_schema,
--   which only shows grants involving a currently enabled role):
--     anon privileges anywhere in civic_spaces -> 0 table, 0 column
--     🔵 control, same query: authenticated -> 50 entries across 12 tables. The zero is real.
--   For the 42501 to reach anyone, a role must hold a write grant AND lack BYPASSRLS AND lack
--   EXECUTE on this function. On their database that set is EMPTY today.
--   ▶ So the clause is defence against `anon` ever gaining a grant in their schema — the Phase 18
--     fact most likely to be revisited — not against anything that can happen now. They closed it
--     anyway, and found SIX policies rather than the four we named: two SELECT policies carry the
--     same `{public}` role list (their PR #211, merged, not applied).
--
-- ⚠ THE CAUTIOUS-LOOKING FIX IS THE WRONG ONE. Granting EXECUTE to anon would make the error go
--   away, and it would do it by handing an anon caller a SECURITY DEFINER function that reads
--   public.users and connect.connected_profiles. The substance would still be safe — anon carries
--   no claims, so it always answers false — which is exactly why nobody would ever look at it
--   again. The `TO authenticated` clause belongs in their policy. Gate B is what stops this file
--   from quietly acquiring that grant later.

-- 🔴🔴 THE CEILING: EIGHT ROLES CARRY BYPASSRLS, SO THIS GATE IS NOT EVALUATED FOR THEM AT ALL.
-- ----------------------------------------------------------------------------------------------
-- Measured on prod 2026-12-12 (pg_roles.rolbypassrls), independently of Civic Spaces' note 9 §6,
-- which reported the same eight:
--   civic_spaces_app, ev_api, ev_ci_read, postgres, service_role, supabase_admin,
--   supabase_etl_admin, supabase_read_only_user
-- 🔴 TWO OF THE EIGHT ARE THE APPLICATION LOGINS — `civic_spaces_app` and `ev_api`. So every
--    server-side write either team makes is ungated by every policy either team writes, this
--    predicate included. For those roles a policy is not evaluated-and-refused; it is NOT
--    EVALUATED. Reply 5 named three roles and was short by five.
-- ⚠ This is not a defect and nothing here proposes changing it: the standing mirror (#2196) and
--   our own admin writes must work whatever the member's standing is, and the alternative is
--   worse. It is in the header because a later reader would otherwise infer that a suspended
--   account cannot be written FOR, and that is not what this file buys. What it buys is a gate on
--   `authenticated` browser traffic, by construction.

COMMENT ON FUNCTION connect.caller_may_write() IS
  'May the CALLING account write? TRUE = yes. Resolves its own caller from request.jwt.claims '
  '(external_id, then sub), identically to civic_spaces.current_user_id(). FALSE when suspended '
  'per connect.connected_profiles.account_standing, FALSE when the account is deleted (no '
  'public.users row, or users.deleted_at set), and FALSE when no identity can be resolved '
  '(fails closed). FALSE for a non-uuid id — it cannot be shown to be a live Accounts account. '
  'DOES NOT see a token revoked by logout: that state is in Redis, not SQL. '
  'THE POLICY THAT CALLS THIS MUST BE `TO authenticated`: only that role holds EXECUTE, so a '
  '`{public}` policy raises 42501 for anon instead of denying cleanly. '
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
  v_applied boolean := false; v_standing text;
  v_r1 boolean; v_theirs1 text; v_r2 boolean; v_theirs2 text;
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

  -- Both directions inside ONE subtransaction that always rolls back. The four verdicts leave it
  -- in plpgsql variables; the suspension does not. (Changed 2026-12-12 — see "WHAT IT OVERWRITES".)
  BEGIN
    UPDATE connect.connected_profiles SET account_standing = 'suspended' WHERE user_id = v_a;
    SELECT account_standing INTO v_standing FROM connect.connected_profiles WHERE user_id = v_a;
    v_applied := (v_standing = 'suspended');

    -- external_id = the SUSPENDED account, sub = the ACTIVE one. Preferring external_id (correct)
    -- answers false. Preferring sub (a flipped order) answers true. The two are distinguishable
    -- ONLY because the two accounts differ in the property the function reads.
    PERFORM set_config('request.jwt.claims',
                       json_build_object('external_id', v_a::text, 'sub', v_b::text)::text, true);
    v_r1      := connect.caller_may_write();
    v_theirs1 := civic_spaces.current_user_id();

    -- The mirror image, so a function that simply always answers false cannot pass this gate.
    PERFORM set_config('request.jwt.claims',
                       json_build_object('external_id', v_b::text, 'sub', v_a::text)::text, true);
    v_r2      := connect.caller_may_write();
    v_theirs2 := civic_spaces.current_user_id();

    RAISE EXCEPTION 'CC_0613 gate C probe rollback';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM <> 'CC_0613 gate C probe rollback' THEN
      RAISE;
    END IF;
  END;
  PERFORM set_config('request.jwt.claims', '', true);

  IF NOT v_applied THEN
    RAISE EXCEPTION 'CC_0613 gate C: the test suspension did not apply (standing was %) - refusing to read a verdict from it', v_standing;
  END IF;

  IF v_theirs1 IS DISTINCT FROM v_a::text THEN
    RAISE EXCEPTION 'CC_0613 gate C: civic_spaces.current_user_id() resolved %, expected the external_id %', v_theirs1, v_a;
  END IF;
  IF v_r1 IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'CC_0613 gate C: we resolved the sub where civic_spaces resolves the external_id. Their policy would gate % while the row is written by %', v_b, v_a;
  END IF;

  IF v_theirs2 IS DISTINCT FROM v_b::text THEN
    RAISE EXCEPTION 'CC_0613 gate C: civic_spaces.current_user_id() resolved %, expected %', v_theirs2, v_b;
  END IF;
  IF v_r2 IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'CC_0613 gate C: the active external_id % was refused - the function is not reading the external_id at all', v_b;
  END IF;

  IF (SELECT account_standing FROM connect.connected_profiles WHERE user_id = v_a) <> 'active' THEN
    RAISE EXCEPTION 'CC_0613 gate C: the probe left % suspended - the subtransaction did not roll back', v_a;
  END IF;

  -- -------------------------------------------------------------------------------------------
  -- 🔴 ARM 3 — THE TWO FUNCTIONS DO NOT READ THE SAME GUC, AND THE HEADER CLAIMED THEY DID.
  -- auth.jwt(), which civic_spaces.current_user_id() calls, reads `request.jwt.claim` (SINGULAR)
  -- and only then `request.jwt.claims`. We read the plural only. So a session carrying only the
  -- legacy singular GUC resolves for THEM and not for US.
  -- v_b is an ACTIVE account: if we read the singular GUC we would answer TRUE here, so this arm
  -- can tell the two apart. The direction we want is FALSE — fail closed on a claims source we
  -- deliberately do not read.
  -- 🔴 The first assertion is the PREMISE, not a formality. If auth.jwt() ever stops reading the
  --    singular GUC, theirs returns NULL, our false becomes trivially "correct", and this arm
  --    would pass while proving nothing. It refuses a verdict instead.
  -- -------------------------------------------------------------------------------------------
  PERFORM set_config('request.jwt.claims', '', true);
  PERFORM set_config('request.jwt.claim',
                     json_build_object('external_id', v_b::text)::text, true);
  v_r      := connect.caller_may_write();
  v_theirs := civic_spaces.current_user_id();
  PERFORM set_config('request.jwt.claim', '', true);

  IF v_theirs IS DISTINCT FROM v_b::text THEN
    RAISE EXCEPTION 'CC_0613 gate C arm 3: auth.jwt() did not resolve % from the SINGULAR request.jwt.claim (it resolved %). The premise of this arm is gone - re-measure auth.jwt() before trusting the asymmetry the header documents', v_b, v_theirs;
  END IF;
  IF v_r IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'CC_0613 gate C arm 3: we resolved an identity from request.jwt.claim (singular), which we are documented NOT to read. Either the function changed or the header is now wrong';
  END IF;

  RAISE NOTICE 'CC_0613 gate C ok: the FUNCTION resolves external_id over sub, same as civic_spaces.current_user_id(), proved both ways round; the probe suspension rolled back; and the singular-GUC asymmetry fails closed (arm 3)';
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
-- ⚠ No account is suspended today (0 of 14), so this gate MAKES one, asks, and the write is
--   UNDONE BY A SUBTRANSACTION ROLLBACK rather than by a second UPDATE (changed 2026-12-12; see
--   "WHAT IT OVERWRITES"). The verdict leaves the block in a plpgsql variable, which a rollback
--   does not touch. Nothing this gate writes can reach the migration's transaction.
-- 🔴 It asserts the tamper APPLIED before trusting the result: a suspension that did not take is a
--    control that proved nothing and looks exactly like a pass. That assertion is made INSIDE the
--    block, where the suspension exists, and read OUTSIDE it, after the rollback.
DO $gate_e$
DECLARE v_id uuid; v_standing text; v_r boolean; v_applied boolean := false;
BEGIN
  SELECT user_id INTO v_id
    FROM connect.connected_profiles
   WHERE account_standing = 'active' AND deleted_at IS NULL
   ORDER BY user_id LIMIT 1;

  IF v_id IS NULL THEN
    RAISE EXCEPTION 'CC_0613 gate E: no account available to suspend for the test — gate examined nothing';
  END IF;

  -- The probe, inside a subtransaction that ALWAYS rolls back. Nothing in here commits.
  BEGIN
    UPDATE connect.connected_profiles SET account_standing = 'suspended' WHERE user_id = v_id;

    SELECT account_standing INTO v_standing FROM connect.connected_profiles WHERE user_id = v_id;
    v_applied := (v_standing = 'suspended');

    PERFORM set_config('request.jwt.claims', json_build_object('sub', v_id::text)::text, true);
    v_r := connect.caller_may_write();

    -- The only way out of this block. plpgsql variables survive it; the UPDATE does not.
    RAISE EXCEPTION 'CC_0613 gate E probe rollback';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM <> 'CC_0613 gate E probe rollback' THEN
      RAISE;   -- a real error inside the probe must not be swallowed by the rollback sentinel
    END IF;
  END;
  PERFORM set_config('request.jwt.claims', '', true);

  IF NOT v_applied THEN
    RAISE EXCEPTION 'CC_0613 gate E: the test suspension did not apply (standing was %) — refusing to read a verdict from it', v_standing;
  END IF;
  IF v_r IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'CC_0613 gate E: a SUSPENDED account returned %, expected false (may not write)', v_r;
  END IF;

  -- 🔴 And the probe left nothing behind. This reads the row AFTER the rollback: if the
  --    subtransaction ever stops rolling back, this is what says so.
  SELECT account_standing INTO v_standing FROM connect.connected_profiles WHERE user_id = v_id;
  IF v_standing <> 'active' THEN
    RAISE EXCEPTION 'CC_0613 gate E: the probe left % as % — the subtransaction did not roll back', v_id, v_standing;
  END IF;
  RAISE NOTICE 'CC_0613 gate E ok: a suspended account may not write, and the probe suspension rolled back (% is active)', v_id;
END;
$gate_e$;

-- Gate F — AN IDENTITY WE CANNOT RESOLVE TO A LIVE ACCOUNT IS REFUSED.
-- ⚠ THIS GATE WAS INVERTED ON 2026-12-11. It used to assert the opposite — that a non-uuid id MAY
--   write — on the reasoning in old control 7. See "THE TWO HOLES CLOSED" (2): claim position
--   cannot separate a civic_spaces persona from an unlinked WorkOS sub, so the branch now fails
--   closed, and control 10 restores the old behaviour and watches this gate catch it.
-- 🔴 EVERY ASSERTION BELOW IS A REFUSAL, so a predicate that refused EVERYONE would pass them all
--    vacuously. The live-account control runs FIRST, before any of them, for that reason.
-- 🔴 Tested against ids taken from the live data as well as literals: if the personas are ever
--    deleted the gate says so instead of quietly passing on a literal it made up.
DO $gate_f$
DECLARE v_persona text; v_n integer := 0; v_live uuid;
BEGIN
  -- 🔴 THE CONTROL COMES FIRST. Every assertion below is a REFUSAL, and a predicate that refuses
  --    everyone would satisfy all of them vacuously. Prove it can still say yes.
  SELECT user_id INTO v_live FROM connect.connected_profiles
   WHERE account_standing = 'active' AND deleted_at IS NULL ORDER BY user_id LIMIT 1;
  IF v_live IS NULL THEN
    RAISE EXCEPTION 'CC_0613 gate F: no live account to control with. This gate examined NOTHING and refuses a verdict';
  END IF;
  PERFORM set_config('request.jwt.claims',
    json_build_object('external_id', v_live::text, 'sub', 'user_01GATEFCONTROL000')::text, true);
  IF NOT connect.caller_may_write() THEN
    RAISE EXCEPTION 'CC_0613 gate F: the control failed - a LIVE account was refused, so the refusals below prove nothing';
  END IF;

  -- Every non-uuid id actually present in their directory.
  FOR v_persona IN
    SELECT user_id FROM civic_spaces.connected_profiles
     WHERE user_id !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  LOOP
    PERFORM set_config('request.jwt.claims', json_build_object('sub', v_persona)::text, true);
    IF connect.caller_may_write() THEN
      RAISE EXCEPTION 'CC_0613 gate F: a non-uuid id (%) was ADMITTED. The predicate fails open on an identity it could not resolve', v_persona;
    END IF;
    v_n := v_n + 1;
  END LOOP;

  IF v_n = 0 THEN
    RAISE EXCEPTION 'CC_0613 gate F: no non-uuid id left in civic_spaces.connected_profiles. This gate examined NOTHING and refuses a verdict';
  END IF;

  -- 🔴 THE SHAPE THIS GATE EXISTS FOR, and the one the old gate could not distinguish: a WorkOS
  --    token whose external_id never got written (workosProvisionService.ts:155 documents the
  --    case; tokenIdentity.test.ts:106-109 pins it as one our own API refuses). It arrives in
  --    `sub`, exactly where a persona id arrives, and it IS an Accounts account.
  PERFORM set_config('request.jwt.claims', json_build_object('sub', 'user_01UNLINKEDPROBE00')::text, true);
  IF connect.caller_may_write() THEN
    RAISE EXCEPTION 'CC_0613 gate F: an UNLINKED WorkOS sub was admitted. A suspension cannot reach that caller';
  END IF;

  -- and the same account one step earlier: external_id present but blank, falling through to sub.
  PERFORM set_config('request.jwt.claims',
    json_build_object('external_id', '', 'sub', 'user_01UNLINKEDPROBE00')::text, true);
  IF connect.caller_may_write() THEN
    RAISE EXCEPTION 'CC_0613 gate F: a BLANK external_id fell through to a WorkOS sub and was admitted';
  END IF;

  -- 🔴 WHITESPACE IS NOT BLANK, AND THAT IS THE WHOLE POINT. '' and '   ' are the same thing to a
  --    trimming resolver and DIFFERENT THINGS to civic_spaces.current_user_id(), which does not
  --    trim: theirs resolves '   ' and gates on it. A trimming version here nullifies it, falls
  --    through to `sub` — and `sub` is a LIVE ACTIVE ACCOUNT in this probe, so it would answer
  --    TRUE about a subject their policy is not keying on. Refusal is the only consistent answer.
  --    Control 13 restores the btrim() and watches this fire. This arm is why the resolution in
  --    step 2 is byte-for-byte theirs.
  PERFORM set_config('request.jwt.claims',
    json_build_object('external_id', '   ', 'sub', v_live::text)::text, true);
  IF connect.caller_may_write() THEN
    RAISE EXCEPTION 'CC_0613 gate F: a whitespace external_id fell through to sub and ADMITTED %. civic_spaces.current_user_id() would have gated the whitespace, not that account', v_live;
  END IF;

  PERFORM set_config('request.jwt.claims', '', true);
  RAISE NOTICE 'CC_0613 gate F ok: % non-uuid directory ids refused, plus an unlinked WorkOS sub, a blank external_id and a whitespace external_id, with a live account admitted as the control', v_n;
END;
$gate_f$;

-- ---------------------------------------------------------------------------------------------
-- Gate I — a DELETED account may not write (both arms), and the probe does not persist
-- ---------------------------------------------------------------------------------------------
-- 🔴 auth.ts refuses a deleted account at :218 with a 401, BEFORE it ever reaches the suspension
--    check at :224. This function mirrored only :224 until 2026-12-11. For a Civic Spaces write
--    our API is not in the path at all, so this predicate is the ONLY gate those paths have.
-- 🔴 The soft-delete arm writes public.users.deleted_at on a REAL member. It does so inside a
--    plpgsql subtransaction that always rolls back, so the write never reaches the migration's
--    own transaction, and the verdict survives in a plpgsql variable, which a rollback does not
--    touch. The row is re-read AFTERWARDS and the gate fails if the probe persisted.
DO $gate_i$
DECLARE
  v_id uuid; v_live boolean; v_deleted boolean;
  v_absent constant uuid := '00000000-0000-4000-8000-0000deadbeef';
BEGIN
  -- Arm 1: hard-deleted = no public.users row. Assert the PREMISE before reading a verdict.
  IF EXISTS (SELECT 1 FROM public.users WHERE id = v_absent) THEN
    RAISE EXCEPTION 'CC_0613 gate I: the absent-uuid premise is false - % exists. Refusing a verdict', v_absent;
  END IF;
  PERFORM set_config('request.jwt.claims', json_build_object('external_id', v_absent::text)::text, true);
  IF connect.caller_may_write() THEN
    RAISE EXCEPTION 'CC_0613 gate I: a uuid with NO public.users row was admitted. deleteAccountCompletely cascades the profile away, so the standing term reads "not suspended" on a deleted account';
  END IF;

  -- Arm 2: soft-deleted = users.deleted_at set.
  SELECT user_id INTO v_id FROM connect.connected_profiles
   WHERE account_standing = 'active' AND deleted_at IS NULL ORDER BY user_id LIMIT 1;
  IF v_id IS NULL THEN
    RAISE EXCEPTION 'CC_0613 gate I: no live account to test with. This gate examined NOTHING and refuses a verdict';
  END IF;
  PERFORM set_config('request.jwt.claims',
    json_build_object('external_id', v_id::text, 'sub', 'user_01GATEIPROBE0000')::text, true);
  v_live := connect.caller_may_write();

  BEGIN
    UPDATE public.users SET deleted_at = now() WHERE id = v_id;
    IF (SELECT deleted_at FROM public.users WHERE id = v_id) IS NULL THEN
      RAISE EXCEPTION 'CC_0613 gate I: the test soft-delete did not apply - a tamper that did not land proves nothing';
    END IF;
    v_deleted := connect.caller_may_write();
    RAISE EXCEPTION 'CC_0613_GATE_I_ROLLBACK';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM <> 'CC_0613_GATE_I_ROLLBACK' THEN RAISE; END IF;
  END;

  -- The subtransaction is gone. Prove it is gone before reading anything from it.
  IF (SELECT deleted_at FROM public.users WHERE id = v_id) IS NOT NULL THEN
    RAISE EXCEPTION 'CC_0613 gate I: the test soft-delete did NOT roll back - a real member (%) is marked deleted', v_id;
  END IF;
  IF NOT v_live THEN
    RAISE EXCEPTION 'CC_0613 gate I: the control failed - a LIVE account was refused, so the refusal below proves nothing';
  END IF;
  IF v_deleted THEN
    RAISE EXCEPTION 'CC_0613 gate I: a SOFT-DELETED account was admitted. auth.ts answers 401 and this predicate answered yes';
  END IF;

  PERFORM set_config('request.jwt.claims', '', true);
  RAISE NOTICE 'CC_0613 gate I ok: a missing public.users row and a soft-deleted account are both refused, a live account is admitted, and the probe rolled back';
END;
$gate_i$;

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
        v_applied boolean := false; v_standing text;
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

  -- The suspended half, inside a subtransaction that always rolls back (2026-12-12).
  -- ⚠ RESET ROLE before the sentinel raise: the handler should run as the migration's own role,
  --   not as `authenticated`. The rollback would restore it anyway; doing it explicitly means the
  --   gate does not depend on that.
  BEGIN
    UPDATE connect.connected_profiles SET account_standing = 'suspended' WHERE user_id = v_id;
    SELECT account_standing INTO v_standing FROM connect.connected_profiles WHERE user_id = v_id;
    v_applied := (v_standing = 'suspended');

    SET LOCAL ROLE authenticated;
    v_susp := connect.caller_may_write();
    RESET ROLE;

    RAISE EXCEPTION 'CC_0613 gate H probe rollback';
  EXCEPTION WHEN OTHERS THEN
    RESET ROLE;
    IF SQLERRM <> 'CC_0613 gate H probe rollback' THEN
      RAISE;
    END IF;
  END;
  PERFORM set_config('request.jwt.claims', '', true);

  IF NOT v_applied THEN
    RAISE EXCEPTION 'CC_0613 gate H: the test suspension did not take (standing was %) — refusing to read a verdict from it', v_standing;
  END IF;
  IF v_active IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'CC_0613 gate H: as `authenticated` with a real token shape, an ACTIVE account returned % — this would lock everyone out', v_active;
  END IF;
  IF v_susp IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'CC_0613 gate H: as `authenticated` with a real token shape, a SUSPENDED account returned % — the predicate does not work for the role that calls it', v_susp;
  END IF;
  IF (SELECT account_standing FROM connect.connected_profiles WHERE user_id = v_id) <> 'active' THEN
    RAISE EXCEPTION 'CC_0613 gate H: the probe left % suspended — the subtransaction did not roll back', v_id;
  END IF;
  RAISE NOTICE 'CC_0613 gate H ok: as `authenticated`, with external_id/sub shaped as production sends them, active may write and suspended may not; the probe suspension rolled back';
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
