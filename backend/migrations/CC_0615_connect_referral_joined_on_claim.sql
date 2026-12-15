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
-- ⚠ THE DEPLOYED BODY IS STORED WITH CRLF LINE ENDINGS. They are normalised to LF here. A
--    verbatim copy would make every future diff of this file read as a whole-file rewrite.
--
-- 🟡 public.notifications HAS NO READER TODAY. Measured 2026-12-14: the only mention of
--    public.notifications or public.notification_events anywhere in backend/src or admin/src
--    was a comment in a dead enrollService wrapper, which CC_0614 deleted. This file writes
--    history on purpose: the Phase 2 inbox reads it, and an inbox that opens with an empty
--    list because nothing was being recorded is worse than one that opens with the real past.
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
