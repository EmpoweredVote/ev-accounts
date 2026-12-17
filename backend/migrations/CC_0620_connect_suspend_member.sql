-- ============================================================================================
-- CC_0620 — connect.suspend_member(uuid): an authoritative standing verb for Civic Spaces
--           moderation.
--
-- Author: Chris Cantrell (chris@empowered.vote)
-- Slot:   CC_0620, reserved from the allocator 2026-12-16.
--
-- ============================================================================================
-- WHAT IS BROKEN
-- ============================================================================================
--
-- 🔴🔴 THE CIVIC SPACES MODERATOR "SUSPEND" BUTTON DOES NOT SUSPEND ANYONE.
--
-- civic_spaces.mod_action's suspend branch writes THE DISPLAY MIRROR:
--
--     UPDATE civic_spaces.connected_profiles
--        SET account_standing = 'suspended'
--      WHERE user_id = COALESCE(p_user_id, v_author_id);
--
-- Enforcement does not read that table. connect.caller_may_write() (CC_0613, applied
-- 2026-12-12) reads connect.connected_profiles. Measured 2026-12-16 on production:
--
--   * the ONLY trigger on civic_spaces.connected_profiles is trg_connected_profiles_updated_at,
--     an updated_at setter. Nothing propagates the mirror back to connect.
--   * so a moderator-suspended member keeps FULL WRITE ACCESS, in every one of the thirteen
--     RESTRICTIVE policies their 20261213000000_suspension_gate.sql installed.
--
-- 🟢 NOT REACHABLE TODAY, AND THAT IS WHY THIS IS A CALM FIX RATHER THAN AN INCIDENT.
--    Measured 2026-12-16: civic_spaces.moderators = 0 rows, civic_spaces.flags = 0 rows,
--    civic_spaces.action_log = 0 rows. mod_action raises 'forbidden' unless
--    civic_spaces.is_moderator(), so the button cannot be pressed by anyone. It goes live the
--    day the first moderator is seated.
--
-- ⚠ WHY THE 2026-12-13 EXCHANGE DID NOT CATCH THIS, stated plainly because the reasoning was
--   ours and it was wrong in one place. Reply 11 §2 declined a re-run of the mirror's suspend
--   direction, arguing: "If the mirror's suspend direction were broken, a suspended member is
--   still stopped and merely sees a worse message." That holds for an ACCOUNTS-INITIATED
--   suspension, where connect is written first and the mirror is a cache behind it (reply 12).
--   It does NOT hold for a MODERATOR-INITIATED one, because there the mirror write is the ONLY
--   write — there is no authoritative write behind it to fall back on. The decline was about
--   spending a production identity on a test and is not reopened here; this is a different
--   defect found by a different question.
--
--   🔵 Reply 11 §5 is the other half: CA_0349 looked straight at mod_action in 2026-11-02 and
--      asked "does anything call this?" rather than "what does this write?". Third question,
--      same function: "does what it writes mean anything?" That is this file.
--
-- ============================================================================================
-- WHY A VERB IN connect, AND NOT AN UPDATE IN THEIR MIGRATION
-- ============================================================================================
--
-- mod_action is SECURITY DEFINER owned by postgres; postgres owns connect.connected_profiles
-- and the table does not FORCE row security (measured: relforcerowsecurity = false). So their
-- function COULD write our table directly, with no help from us. We are not doing that, for the
-- reason their own 20261213000000 header gives for the read side:
--
--     "theirs  connect.caller_may_write() -- Asks a QUESTION; we never read account_standing
--              ourselves, or a new standing value would silently admit writes."
--
-- The write side has the same shape. If civic_spaces writes the literal 'suspended' into our
-- table, then the MEANING of suspension lives in their repo: a new standing value, a change to
-- what suspension costs (spec §14.2 — suspension takes invite keys), or the muted state now
-- under discussion would all have to be re-implemented there, and nothing would error if it
-- were not. A verb keeps the meaning here and gives them one call with one meaning.
--
-- 🔴 THE VERB IS DELIBERATELY NARROW: suspend only, no standing parameter. A generic
--    set_standing(user, text) would hand the literal back across the boundary and re-create
--    exactly the coupling this avoids. Reinstatement is NOT here: their queue has four actions
--    (remove / dismiss / warn / suspend) and no unsuspend, and reinstatement is an Accounts
--    admin act with its own audit trail.
--
-- ============================================================================================
-- WHAT THIS FUNCTION DELIBERATELY DOES NOT DO
-- ============================================================================================
--
-- * 🔴 IT IS NOT GRANTED TO authenticated OR anon, and that is the opposite of CC_0613.
--   caller_may_write() is granted to authenticated because RLS evaluates it AS THE CALLER. This
--   one is a WRITE VERB: granting it to authenticated would let any signed-in member suspend
--   any account. It needs no grant at all — mod_action is SECURITY DEFINER owned by postgres,
--   so inside it the effective user is postgres, which owns this function and holds EXECUTE
--   implicitly. Gate C pins that assumption rather than trusting it.
--
-- * ⚠ It writes NO row to public.admin_audit_log. That table's actor_id is uuid NOT NULL with
--   an FK to public.users(id), and the moderator id it would have to record is
--   civic_spaces.current_user_id(), which is text and may be a persona id that is in no
--   public.users row (measured 2026-12-16: 2 of 5 civic_spaces authors have non-uuid ids). A
--   row that cannot be written is worse than one that was never promised. The moderation paper
--   trail is civic_spaces.action_log, which mod_action already writes, and which has a `notes`
--   column their UI does not currently send. Named for them in the note that accompanies this.
--
-- * ⚠ It ignores connected_profiles.deleted_at, exactly as caller_may_write() does and for the
--   same reason: soft-deleting a profile row must not be a way to dodge a suspension.
--
-- * It does not dock tolerance_rating and does not call connect.sanction_invitee. A moderator
--   suspension is a direct act on the member, not a sanction charged to their inviter.
--
-- ============================================================================================
-- MEASURED PRE-IMAGE (production, 2026-12-16 — re-measure before the real apply)
-- ============================================================================================
--
--   connect.connected_profiles            14 rows: 12 active, 2 suspended
--   civic_spaces.connected_profiles        6 rows: 6 active (the mirror covers 6 of the 14)
--   civic_spaces.moderators                0 rows
--   civic_spaces.flags                     0 rows
--   civic_spaces.action_log                0 rows
--   to_regprocedure('connect.suspend_member(uuid)')   NULL — this file creates it
--
--   Distinct authors of posts/replies: 5. Of those:
--     2  non-uuid ids ('fake-author-...'), no live account — already refused by caller_may_write
--     1  valid uuid, NO live public.users row            — already refused by caller_may_write
--     2  live accounts WITH a connect row                — the only two who can write today
--   🔵 So every author who can currently write has a connect row for this verb to find. The
--      zero-row case below is reachable in principle (a live account that posts before a Connect
--      profile exists) and is handled by returning false rather than by inventing a row.
--
-- ============================================================================================
-- VERIFIED AFTER APPLY, FROM A SEPARATE CONNECTION (2026-12-16)
-- ============================================================================================
--
-- 🔵 Read back from a different session than the one that applied it, because a check run by the
--    thing it is checking proves less. Copying note 10 §0 and reply 11 §1.
--
--   prosecdef / provolatile / owner   true / v / postgres
--   proconfig                         {"search_path=pg_catalog, pg_temp"}
--   proacl                            {postgres=X/postgres,service_role=X/postgres}
--   anon / authenticated EXECUTE      false / false
--   postgres EXECUTE                  true
--
-- ⚠ service_role holds EXECUTE from Supabase's default privileges, not from this file —
--   CC_0613's acl carries the same entry. That role already bypasses everything it could reach
--   through this verb, so it is not an escalation, but "only the owner can call it" would have
--   been wrong and is not claimed.
--
-- 🔴 AND THE ONE THAT MATTERS MOST: connect.connected_profiles still reads 12 active / 2
--    non-active, the same as the pre-image, and the gate E fixture uuid has no row. Gate D
--    suspends a REAL account inside a subtransaction; this confirms the undo worked and no
--    member was left suspended by the act of applying.
--
-- ============================================================================================
-- SABOTAGE RUN AGAINST THE GATES (each applied alone to a dry run, watched to fire)
-- ============================================================================================
--
--   1  REVOKE line deleted                      -> gate B  (PUBLIC holds EXECUTE)
--   2  GRANT EXECUTE TO authenticated added     -> gate B  (authenticated can execute)
--   3  SECURITY DEFINER dropped                 -> gate A  (not SECURITY DEFINER)
--   4  body returns true unconditionally        -> gate E  (claimed a row it did not write)
--   5  WHERE clause widened to 1=1              -> gate D  (suspended more than its target)
--
-- 🔴 A gate that has not been watched failing is a decoration. Results recorded in the PR body.
-- ============================================================================================

BEGIN;

-- ---------------------------------------------------------------------------------------------
-- THE FUNCTION
-- ---------------------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION connect.suspend_member(p_user_id uuid)
  RETURNS boolean
  LANGUAGE plpgsql
  VOLATILE
  SECURITY DEFINER
  SET search_path = pg_catalog, pg_temp
AS $function$
DECLARE
  v_rows integer;
BEGIN
  -- A NULL target is a caller bug, not a member who cannot be found. Fail loudly: the whole
  -- point of this file is that a moderation act must not fail silently.
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'connect.suspend_member: p_user_id is NULL';
  END IF;

  -- 🔴 NO deleted_at FILTER. See the header: a soft-deleted profile row must not be a route
  --    around a suspension. caller_may_write() makes the same choice on the same column.
  UPDATE connect.connected_profiles
     SET account_standing = 'suspended'
   WHERE user_id = p_user_id;

  GET DIAGNOSTICS v_rows = ROW_COUNT;

  -- false means "no Connect profile for this id, so nothing was suspended". The caller decides
  -- what to do about it; this function does not INSERT one. Creating a connected_profiles row
  -- would promote the member from Inform tier to Connect as a side effect of being moderated,
  -- and caller_may_write()'s header is explicit that absence of a row means Inform tier, not
  -- suspension.
  RETURN v_rows > 0;
END;
$function$;

-- 🔴 THE REVOKE IS NOT TIDYING. Postgres grants EXECUTE on a new function to PUBLIC by default,
--    and anon holds USAGE on the connect schema (measured 2026-12-12, reply 11 §3: anon has
--    USAGE on 14 of 15 schemas, control `vault` false). Without this line a brand-new
--    SECURITY DEFINER function that suspends accounts arrives callable by anonymous visitors.
--    Gate B asserts it three ways.
-- 🔴 AND THERE IS NO GRANT AFTER IT. That is intentional and is the difference from CC_0613.
REVOKE ALL ON FUNCTION connect.suspend_member(uuid) FROM PUBLIC;

COMMENT ON FUNCTION connect.suspend_member(uuid) IS
  'Sets connect.connected_profiles.account_standing to suspended for one member and returns '
  'whether a row changed. The authoritative write behind a Civic Spaces moderator suspension, '
  'which before CC_0620 wrote only the display mirror and therefore suspended nobody. '
  'Not granted to anon or authenticated. It is reached from civic_spaces.mod_action, which is '
  'SECURITY DEFINER owned by postgres. Supabase default privileges also leave service_role '
  'holding EXECUTE, exactly as on CC_0613; that role already bypasses everything, so it is not '
  'an escalation. Never grant it to authenticated or anon. CC_0620.';

-- ---------------------------------------------------------------------------------------------
-- GATES
-- ---------------------------------------------------------------------------------------------

-- Gate A — the function has the shape its security depends on.
DO $gate_a$
DECLARE r record;
BEGIN
  SELECT p.prosecdef, p.provolatile, p.proconfig, p.pronargs, pg_get_userbyid(p.proowner) AS owner
    INTO r
    FROM pg_proc p
   WHERE p.oid = to_regprocedure('connect.suspend_member(uuid)');

  IF NOT FOUND THEN
    RAISE EXCEPTION 'CC_0620 gate A: connect.suspend_member(uuid) does not exist';
  END IF;
  IF r.pronargs <> 1 THEN
    RAISE EXCEPTION 'CC_0620 gate A: it takes % argument(s), expected 1', r.pronargs;
  END IF;
  IF NOT r.prosecdef THEN
    RAISE EXCEPTION 'CC_0620 gate A: not SECURITY DEFINER — mod_action''s owner would need rights of its own';
  END IF;
  IF r.provolatile <> 'v' THEN
    RAISE EXCEPTION 'CC_0620 gate A: expected VOLATILE (it writes), found volatility %', r.provolatile;
  END IF;
  IF r.proconfig IS NULL OR NOT (r.proconfig::text LIKE '%search_path=%') THEN
    RAISE EXCEPTION 'CC_0620 gate A: search_path is not pinned on a SECURITY DEFINER function';
  END IF;
  IF r.owner <> 'postgres' THEN
    RAISE EXCEPTION 'CC_0620 gate A: owner is %, not postgres — gate C''s reachability argument does not hold', r.owner;
  END IF;
  RAISE NOTICE 'CC_0620 gate A ok: one argument, SECURITY DEFINER, VOLATILE, search_path pinned, owned by postgres';
END;
$gate_a$;

-- Gate B — 🔴 WHO CANNOT CALL IT. This is the inverse of CC_0613's gate B and the difference
-- matters: a write verb granted to authenticated is an account-suspension weapon for every
-- signed-in member.
DO $gate_b$
DECLARE v_anon boolean; v_auth boolean; v_acl text;
BEGIN
  SELECT coalesce(p.proacl::text, '') INTO v_acl
    FROM pg_proc p
   WHERE p.oid = to_regprocedure('connect.suspend_member(uuid)');

  -- A bare '=X/' entry in the ACL is the PUBLIC grant.
  IF v_acl LIKE '%{=X/%' OR v_acl LIKE '%,=X/%' THEN
    RAISE EXCEPTION 'CC_0620 gate B: PUBLIC still holds EXECUTE (acl %) — anon can suspend accounts', v_acl;
  END IF;

  v_anon := has_function_privilege('anon',          'connect.suspend_member(uuid)', 'EXECUTE');
  v_auth := has_function_privilege('authenticated', 'connect.suspend_member(uuid)', 'EXECUTE');

  IF v_anon THEN
    RAISE EXCEPTION 'CC_0620 gate B: anon can execute a suspension verb';
  END IF;
  IF v_auth THEN
    RAISE EXCEPTION 'CC_0620 gate B: authenticated can execute it — any signed-in member could suspend any account';
  END IF;
  RAISE NOTICE 'CC_0620 gate B ok: no PUBLIC entry, anon no, authenticated no';
END;
$gate_b$;

-- Gate C — 🔴🔴 THE CALLER CAN ACTUALLY REACH IT.
-- The whole design rests on one unverified-by-default assumption: that civic_spaces.mod_action
-- runs as a role holding EXECUTE here. It is SECURITY DEFINER owned by postgres today. If that
-- ownership ever changes, every moderator suspension starts raising instead of working — which
-- is at least loud, but this gate makes it loud HERE, at apply time, instead of there.
-- ⚠ Reads their object. Read-only, and deliberately not a dependency: if mod_action is absent
--   (a fresh database, their repo not yet applied) the gate reports and does not fail.
DO $gate_c$
DECLARE v_owner text; v_can boolean;
BEGIN
  SELECT pg_get_userbyid(p.proowner) INTO v_owner
    FROM pg_proc p
   WHERE p.oid = to_regprocedure('civic_spaces.mod_action(text,text,text,text,text)');

  IF v_owner IS NULL THEN
    RAISE NOTICE 'CC_0620 gate C skipped: civic_spaces.mod_action is not present in this database';
    RETURN;
  END IF;

  v_can := has_function_privilege(v_owner, 'connect.suspend_member(uuid)', 'EXECUTE');
  IF NOT v_can THEN
    RAISE EXCEPTION 'CC_0620 gate C: mod_action runs as % which CANNOT execute connect.suspend_member — moderator suspensions would raise', v_owner;
  END IF;
  RAISE NOTICE 'CC_0620 gate C ok: mod_action runs as % and can execute the verb', v_owner;
END;
$gate_c$;

-- Gate D — 🔴 IT ACTUALLY SUSPENDS, AND ONLY ITS TARGET.
-- Runs against a REAL active account inside a subtransaction and undoes it. The second half is
-- the one that matters: a function whose WHERE clause was widened would still pass "the target
-- is now suspended" and fail only on "nobody else moved". Sabotage 5 is the control.
DO $gate_d$
DECLARE
  v_target      uuid;
  v_ret         boolean;
  v_target_now  text;
  v_other_moved integer;
  v_active_before integer;
BEGIN
  SELECT count(*) INTO v_active_before
    FROM connect.connected_profiles WHERE account_standing = 'active';
  IF v_active_before < 2 THEN
    RAISE EXCEPTION 'CC_0620 gate D: needs at least 2 active accounts to tell "only its target" from "all rows"; found %', v_active_before;
  END IF;

  SELECT user_id INTO v_target
    FROM connect.connected_profiles
   WHERE account_standing = 'active'
   ORDER BY user_id
   LIMIT 1;

  BEGIN
    v_ret := connect.suspend_member(v_target);

    SELECT account_standing INTO v_target_now
      FROM connect.connected_profiles WHERE user_id = v_target;

    SELECT count(*) INTO v_other_moved
      FROM connect.connected_profiles
     WHERE user_id <> v_target AND account_standing <> 'active';

    -- Undo the probe. Everything above is already captured in variables.
    RAISE EXCEPTION 'cc0620_probe_rollback';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM <> 'cc0620_probe_rollback' THEN RAISE; END IF;
  END;

  IF NOT v_ret THEN
    RAISE EXCEPTION 'CC_0620 gate D: returned false for a real active account %', v_target;
  END IF;
  IF v_target_now <> 'suspended' THEN
    RAISE EXCEPTION 'CC_0620 gate D: target standing is % after the call, expected suspended', v_target_now;
  END IF;
  -- 2 accounts were already suspended before this migration; the probe must not have added to them.
  IF v_other_moved <> 2 THEN
    RAISE EXCEPTION 'CC_0620 gate D: % non-target rows are non-active, expected the 2 pre-existing — the WHERE clause is too wide', v_other_moved;
  END IF;

  -- And the undo worked.
  SELECT account_standing INTO v_target_now
    FROM connect.connected_profiles WHERE user_id = v_target;
  IF v_target_now <> 'active' THEN
    RAISE EXCEPTION 'CC_0620 gate D: probe did not roll back — % is still %', v_target, v_target_now;
  END IF;

  RAISE NOTICE 'CC_0620 gate D ok: suspended % and only %, then rolled back', v_target, v_target;
END;
$gate_d$;

-- Gate E — a member with no Connect profile returns FALSE and writes nothing.
-- This is the case that makes the caller's error message honest rather than a lie about success.
DO $gate_e$
DECLARE
  v_ghost uuid := '00000000-0000-4000-8000-00000000c620';
  v_ret   boolean;
  v_rows  integer;
BEGIN
  IF EXISTS (SELECT 1 FROM connect.connected_profiles WHERE user_id = v_ghost) THEN
    RAISE EXCEPTION 'CC_0620 gate E: the fixture uuid is a real profile; pick another';
  END IF;

  BEGIN
    v_ret := connect.suspend_member(v_ghost);
    SELECT count(*) INTO v_rows FROM connect.connected_profiles WHERE user_id = v_ghost;
    RAISE EXCEPTION 'cc0620_probe_rollback';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM <> 'cc0620_probe_rollback' THEN RAISE; END IF;
  END;

  IF v_ret THEN
    RAISE EXCEPTION 'CC_0620 gate E: returned true for an id with no Connect profile — the caller would report a suspension that did not happen';
  END IF;
  IF v_rows <> 0 THEN
    RAISE EXCEPTION 'CC_0620 gate E: it INSERTED a profile row; it must only ever UPDATE';
  END IF;
  RAISE NOTICE 'CC_0620 gate E ok: no profile -> false, and no row created';
END;
$gate_e$;

COMMIT;
