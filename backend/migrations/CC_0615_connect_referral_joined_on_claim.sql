-- CC_0615: public.claim_invite_code() — tell both people when a referral lands
--
-- WHY
-- ---
-- Civic Spaces note 12 §6 asked for a notification when an invited person actually joins.
-- Today nothing is written: claim_invite_code marks the code claimed, records the chain row,
-- and returns. The inviter learns that their invitation worked only by noticing their slot
-- count move, and the person who joined is never told who vouched for them.
--
-- Design §15.4 (operator ruling 2026-12-14): tell BOTH parties, and name the other one. The
-- invitee seeing who invited them is the point, not a leak — the whole trust model of Connect
-- is "somebody vouched for you", and that is worth nothing if the newcomer does not know who.
--
-- WHAT THIS FILE ADDS, AND WHERE
-- ------------------------------
-- Two rows in public.notifications, type 'referral_joined', inserted INSIDE the existing
-- `IF v_row.created_by IS NOT NULL THEN` branch, immediately after the invite_chains INSERT.
--
-- 🔴 THE BRANCH IS LOAD-BEARING. An ADMIN-CREATED code has created_by IS NULL. Outside that
--    branch there is no inviter: one of the two rows would carry user_id = NULL, and
--    public.notifications.user_id is NOT NULL, so the INSERT would raise 23502 inside a
--    SECURITY DEFINER function and take the whole claim down with it. An admin code claimed
--    today succeeds and writes no chain row; after this file it succeeds and writes no
--    notification either. That is the same behaviour, deliberately.
--
-- 🔴 A PARTY MAY HAVE NO PROFILE ROW, OR A NULL DISPLAY NAME. connect.connected_profiles is
--    written at enrollment, and a claim can land before it. `SELECT … INTO` leaves the
--    variable NULL when no row matches, which COALESCE inside the query cannot catch — so
--    each name is coalesced TWICE: once for a NULL display_name on a row that exists, once
--    for no row at all. The notification is still written, with 'A member' in place of the
--    name. A missing display name must not cost someone their notification.
--
-- VALUES THIS FILE OVERWRITES (repo rule: record the old value in the header). This is a
-- CREATE OR REPLACE of a function deployed in `public`. Nothing is created in `public` — the
-- function is already there. The deployed body, read from pg_proc on production 2026-12-14,
-- is reproduced below unchanged except for the insert described above:
--
--     CREATE OR REPLACE FUNCTION public.claim_invite_code(p_code text, p_claimant_user_id uuid)
--      RETURNS jsonb
--      LANGUAGE plpgsql
--      SECURITY DEFINER
--      SET search_path TO 'public'
--     ...
--       -- Record invite chain (only for user-created codes, not admin codes)
--       IF v_row.created_by IS NOT NULL THEN
--         INSERT INTO connect.invite_chains (inviter_id, invitee_id, invite_code_id)
--         VALUES (v_row.created_by, p_claimant_user_id, v_row.id);
--       END IF;                                    <-- the two notification rows go in here
--
-- The signature, the return shape ('success', 'error', 'inviter_id', 'code_id') and all four
-- refusal paths are unchanged, so backend/src/lib/inviteService.ts needs no change.
--
-- 🔴 WHERE `SET search_path TO 'public'` CAME FROM — IT IS NOT NEW HERE, AND NO MIGRATION IN
--    THIS REPO EVER SET IT. Migration 025_rpc_pool_migration.sql:634 created this function
--    with NO search_path setting at all, nothing since has replaced it, and neither of the two
--    search-path hardening passes (1066, CA_0350) names it. Production therefore already
--    disagrees with this repo's SQL history about this function, by one setting, from an apply
--    nobody recorded. This file copies the DEPLOYED body, so it carries the deployed setting;
--    it did not add it. Written down here because a reader diffing this file against 025 would
--    otherwise conclude that it did.
--
-- 🟡 `TO 'public'` IS WEAKER THAN connect.sanction_invitee's `TO ''`, AND IS KEPT ANYWAY. Every
--    table reference in this body is schema-qualified (connect.invite_codes, connect.invite_chains,
--    connect.connected_profiles, public.notifications), including the `v_row connect.invite_codes`
--    rowtype, so pg_temp cannot shadow a name here and now() / jsonb_build_object() resolve from
--    pg_catalog, which is always searched. What remains is operator resolution, which still
--    consults public. Tightening it to '' is a separate, deliberate change to a function this
--    file is otherwise copying unaltered, and it belongs in its own migration with its own
--    verification — not folded into a notification change.
--
-- ⚠ THE DEPLOYED BODY IS STORED WITH CRLF LINE ENDINGS. They are normalised to LF here. A
--    verbatim copy would make every future diff of this file read as a whole-file rewrite.
--
-- 🟡 public.notifications HAS NO READER TODAY. Measured 2026-12-14: the only mention of
--    public.notifications or public.notification_events anywhere in backend/src or admin/src
--    was a comment in a dead enrollService wrapper, which CC_0614 deleted. This file writes
--    history on purpose: the Phase 2 inbox reads it, and an inbox that opens with an empty
--    list because nothing was being recorded is worse than one that opens with the real past.
--
-- VERIFIED AGAINST THE DEPLOYED BODY, 2026-12-15
-- --------------------------------------------
-- This file's function body, with the edits listed above backed OUT of it, was compared
-- line by line against pg_get_functiondef from production: identical. So "this is the
-- deployed body plus one intended change" is a measurement here, not a claim. Re-run that
-- comparison immediately before applying if any time has passed — an apply nobody recorded
-- is exactly how CC_0615's sibling drifted.
--
-- APPLY
-- -----
-- 🔴 HAND-APPLIED BY THE OPERATOR AFTER MERGE. The `db migration` workflow is inert.
-- 🔴 Civic Spaces owes one correction that this file does not fix and does not block: their
--    `referral_graduated` copy says "your slot is free", which the release-at-claim ruling
--    (§15.2) makes false.

CREATE OR REPLACE FUNCTION public.claim_invite_code(p_code text, p_claimant_user_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_row            connect.invite_codes;
  v_inviter_name   text;
  v_claimant_name  text;
BEGIN
  -- Lock the row
  SELECT * INTO v_row
  FROM connect.invite_codes
  WHERE code = p_code
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'INVALID_CODE');
  END IF;

  IF v_row.is_claimed THEN
    RETURN jsonb_build_object('success', false, 'error', 'CODE_ALREADY_CLAIMED');
  END IF;

  IF v_row.expires_at IS NOT NULL AND v_row.expires_at < now() THEN
    RETURN jsonb_build_object('success', false, 'error', 'CODE_EXPIRED');
  END IF;

  IF v_row.created_by IS NOT NULL AND v_row.created_by = p_claimant_user_id THEN
    RETURN jsonb_build_object('success', false, 'error', 'SELF_INVITE_BLOCKED');
  END IF;

  -- Mark claimed
  UPDATE connect.invite_codes
  SET is_claimed = true,
      claimed_by = p_claimant_user_id,
      claimed_at = now(),
      updated_at = now()
  WHERE id = v_row.id;

  -- Record invite chain (only for user-created codes, not admin codes)
  IF v_row.created_by IS NOT NULL THEN
    INSERT INTO connect.invite_chains (inviter_id, invitee_id, invite_code_id)
    VALUES (v_row.created_by, p_claimant_user_id, v_row.id);

    -- Tell both people the referral landed, and name the other one.
    -- Coalesced twice on purpose: once for a NULL display_name on a row that exists, once
    -- for no connected_profiles row at all, which leaves SELECT INTO holding NULL.
    SELECT COALESCE(cp.display_name, 'A member') INTO v_inviter_name
    FROM connect.connected_profiles cp
    WHERE cp.user_id = v_row.created_by;
    v_inviter_name := COALESCE(v_inviter_name, 'A member');

    SELECT COALESCE(cp.display_name, 'A member') INTO v_claimant_name
    FROM connect.connected_profiles cp
    WHERE cp.user_id = p_claimant_user_id;
    v_claimant_name := COALESCE(v_claimant_name, 'A member');

    INSERT INTO public.notifications (user_id, type, payload)
    VALUES
      (
        v_row.created_by,
        'referral_joined',
        jsonb_build_object(
          'role',              'inviter',
          'counterparty_id',   p_claimant_user_id,
          'counterparty_name', v_claimant_name,
          'invite_code_id',    v_row.id
        )
      ),
      (
        p_claimant_user_id,
        'referral_joined',
        jsonb_build_object(
          'role',              'invitee',
          'counterparty_id',   v_row.created_by,
          'counterparty_name', v_inviter_name,
          'invite_code_id',    v_row.id
        )
      );
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'inviter_id', v_row.created_by,
    'code_id', v_row.id
  );
END;
$function$;

-- ---------------------------------------------------------------------------------------
-- POST-VERIFY
--
-- 🔴 WITHOUT THIS, AN APPLY THAT DID ONLY PART OF THE WORK EXITS CLEAN. Applied once, by
--    hand, with no runner to check it afterwards. Every gate raises, which rolls the file back.
-- ---------------------------------------------------------------------------------------
DO $gate$
DECLARE
  v_def     text;
  v_args    text;
  v_result  jsonb;
  v_before  bigint;
  v_after   bigint;
BEGIN
  -- Gate A: the replacement took, and it carries the emit.
  SELECT pg_get_functiondef(p.oid), pg_get_function_identity_arguments(p.oid)
    INTO v_def, v_args
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public' AND p.proname = 'claim_invite_code';
  IF v_def IS NULL THEN
    RAISE EXCEPTION 'CC_0615 gate A: public.claim_invite_code does not exist after the replace';
  END IF;
  IF v_def NOT LIKE '%referral_joined%' THEN
    RAISE EXCEPTION 'CC_0615 gate A: the live body does not emit referral_joined — the replace did not take';
  END IF;

  -- Gate B: the signature callers depend on is unchanged. CREATE OR REPLACE with a different
  -- argument list creates a SECOND overload and leaves the old one live, which looks like
  -- success and changes nothing. inviteService.ts calls this by name.
  IF v_args IS DISTINCT FROM 'p_code text, p_claimant_user_id uuid' THEN
    RAISE EXCEPTION 'CC_0615 gate B: identity arguments are now (%) — a new overload was created instead of a replacement', v_args;
  END IF;
  IF (SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
       WHERE n.nspname = 'public' AND p.proname = 'claim_invite_code') <> 1 THEN
    RAISE EXCEPTION 'CC_0615 gate B: more than one public.claim_invite_code exists';
  END IF;
  IF v_def NOT LIKE '%SECURITY DEFINER%' THEN
    RAISE EXCEPTION 'CC_0615 gate B: SECURITY DEFINER was lost';
  END IF;

  -- Gate C — POSITIVE CONTROL, and it writes nothing. A code that does not exist returns on
  -- the NOT FOUND arm before any UPDATE, so this exercises the real function end to end and
  -- proves the refusal shape every caller branches on survived the rewrite.
  SELECT count(*) INTO v_before FROM public.notifications;
  v_result := public.claim_invite_code('CC0615-GATE-NO-SUCH-CODE', gen_random_uuid());
  IF v_result IS DISTINCT FROM jsonb_build_object('success', false, 'error', 'INVALID_CODE') THEN
    RAISE EXCEPTION 'CC_0615 gate C: an unknown code returned % — the refusal shape changed', v_result;
  END IF;
  SELECT count(*) INTO v_after FROM public.notifications;
  IF v_after <> v_before THEN
    RAISE EXCEPTION 'CC_0615 gate C: the control wrote % notification row(s); it must write none', v_after - v_before;
  END IF;

  RAISE NOTICE 'CC_0615 OK: claim_invite_code emits referral_joined to both parties inside the created_by branch; signature, overload count, SECURITY DEFINER and the INVALID_CODE refusal all unchanged; the control wrote nothing.';
END
$gate$;
