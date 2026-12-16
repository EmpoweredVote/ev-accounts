-- CC_0616 — the inviter learns the joiner's NAME
--
-- WHAT THIS FIXES
--
-- CC_0615 (applied 2026-12-15) emitted BOTH referral_joined rows from
-- public.claim_invite_code. The invitee side was right. The inviter side could never have
-- been right, and this is structural, not an edge case:
--
--   * routes/connect.ts returns 409 ALREADY_CONNECTED when the caller already has a
--     connect.connected_profiles row, and only THEN claims the code.
--   * routes/invites.ts documents itself as "the first step toward BECOMING Connected",
--     and deliberately does not require requireConnected.
--   * public.complete_connect_flow is what INSERTs the connected_profiles row, afterwards.
--
-- So at the moment claim_invite_code runs, the claimant has no profile by construction.
-- `SELECT COALESCE(cp.display_name, 'A member') INTO v_claimant_name` always missed, the
-- assignment fallback always fired, and every inviter-side row said:
--
--     'counterparty_name', 'A member'
--
-- Measured on production 2026-12-15 before this migration: 13 invite_chains rows, all 13 of
-- those claimants hold a profile TODAY, none held one at claim time; 0 rows in
-- public.notifications, so no nameless history had accumulated yet. That empty table is the
-- whole reason this is worth a migration now rather than a note for later: a notification is
-- write-once history for the Phase 2 inbox, and a row written nameless can never be named.
--
-- Design 15.4 asks that the inviter be told "your code was claimed by <display name>".
--
-- WHAT IT DOES
--
-- Moves the INVITER-side emit to public.complete_connect_flow, which is the first moment the
-- joiner's name exists. It uses v_session.display_name_draft — a value the function has
-- already refused to run without (MISSING_REQUIRED_FIELDS), so no fallback is needed and
-- none is written; a fallback there would be dead code hiding a real failure.
--
-- The INVITEE-side emit STAYS in claim_invite_code. An inviter always holds a profile, so
-- that name was always available, and telling the newcomer who vouched for them at claim
-- time is the point of 15.4. Its double COALESCE stays: display_name is nullable and a
-- deleted profile is possible, and SELECT ... INTO leaves the variable NULL on no rows,
-- which an in-query COALESCE cannot catch.
--
-- WHY ONE FILE FOR TWO FUNCTIONS
--
-- This is one change with two halves, and they must land in a single transaction. Split
-- across two migrations, the window between them either emits the inviter row twice (if
-- complete_connect_flow goes first) or not at all (if claim_invite_code does). One file,
-- one atomic apply, no window. The repo's "one migration per file" rule is about not
-- concatenating unrelated migrations; this is one migration.
--
-- WHAT IT OVERWRITES, VERBATIM
--
-- From public.claim_invite_code as CC_0615 left it and as production runs it today, these
-- lines are REMOVED:
--
--     v_claimant_name  text;
--
--     SELECT COALESCE(cp.display_name, 'A member') INTO v_claimant_name
--     FROM connect.connected_profiles cp
--     WHERE cp.user_id = p_claimant_user_id;
--     v_claimant_name := COALESCE(v_claimant_name, 'A member');
--
--       (
--         v_row.created_by,
--         'referral_joined',
--         jsonb_build_object(
--           'role',              'inviter',
--           'counterparty_id',   p_claimant_user_id,
--           'counterparty_name', v_claimant_name,
--           'invite_code_id',    v_row.id
--         )
--       ),
--
-- and the remaining invitee tuple becomes the sole VALUES row. Nothing else in that function
-- moves: the FOR UPDATE lock, all four refusal arms, the mark-claimed UPDATE, the
-- invite_chains INSERT, the return shape and SET search_path TO 'public' are untouched.
--
-- public.complete_connect_flow is extended only. Its body is reproduced here exactly as
-- pg_get_functiondef returned it on 2026-12-15, with one DECLARE line and one guarded INSERT
-- added before the RETURN. Every refusal arm, the connected_profiles INSERT, the draft
-- purge, the public.users sync and the return shape are carried over unchanged.
--
-- 🔴 SET search_path TO 'public' on claim_invite_code is NOT set by any migration in this
-- repo — 025 created the function without it. CC_0615 recorded that drift and carried the
-- deployed setting rather than silently changing it; this file does the same, for the same
-- reason. complete_connect_flow carries SET search_path TO '' , which is why every table it
-- names below is schema-qualified.
--
-- IDEMPOTENT: both statements are CREATE OR REPLACE. Running this file twice is a no-op.

SET LOCAL lock_timeout = '5s';

CREATE OR REPLACE FUNCTION public.complete_connect_flow(p_user_id uuid, p_seal_name boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_session    connect.verification_sessions;
  v_inviter_id uuid;
BEGIN
  -- Lock the verification_session row for this transaction
  SELECT * INTO v_session
  FROM connect.verification_sessions
  WHERE user_id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'NO_SESSION';
  END IF;

  IF v_session.step_reached != 'review' THEN
    RAISE EXCEPTION 'INCOMPLETE_SESSION';
  END IF;

  IF v_session.display_name_draft IS NULL
     OR v_session.legal_name_draft IS NULL
     OR v_session.region_draft IS NULL
     OR v_session.home_address_draft IS NULL
  THEN
    RAISE EXCEPTION 'MISSING_REQUIRED_FIELDS';
  END IF;

  -- Idempotency check
  IF EXISTS (SELECT 1 FROM connect.connected_profiles WHERE user_id = p_user_id) THEN
    RAISE EXCEPTION 'ALREADY_CONNECTED';
  END IF;

  -- Create connected_profiles record (home_address intentionally excluded, per 060).
  -- legal_name is NULLed when the caller has already sealed it into id_vault
  -- (p_seal_name = true); otherwise the draft is written as before.
  INSERT INTO connect.connected_profiles
    (user_id, display_name, legal_name, account_standing, verification_status, tolerance_rating, verified_region)
  VALUES
    (p_user_id, v_session.display_name_draft,
     CASE WHEN p_seal_name THEN NULL ELSE v_session.legal_name_draft END,
     'active', 'verified', 10.00, v_session.region_draft);

  -- Advance session to complete AND purge the transient identity drafts.
  -- v_session captured them above (SELECT INTO), so the INSERT still had them;
  -- nulling here is atomic with profile creation. This is the whole point of the
  -- migration.
  UPDATE connect.verification_sessions
  SET step_reached       = 'complete',
      legal_name_draft   = NULL,
      home_address_draft = NULL,
      updated_at         = now()
  WHERE user_id = p_user_id;

  -- Sync display_name to public.users
  UPDATE public.users
  SET display_name = v_session.display_name_draft, updated_at = now()
  WHERE id = p_user_id;

  -- CC_0616: tell the inviter that the person they vouched for finished joining, BY NAME.
  -- This emit lived in claim_invite_code, which runs before any profile exists, so the name
  -- was always 'A member'. Here display_name_draft is guaranteed non-NULL: the
  -- MISSING_REQUIRED_FIELDS arm above refuses the call otherwise.
  --
  -- The guard is load-bearing. An admin-created code (created_by IS NULL) never produced an
  -- invite_chains row, so there is no inviter; public.notifications.user_id is NOT NULL, and
  -- an unguarded insert would be a 23502 inside a SECURITY DEFINER function on the LAST step
  -- of signup.
  SELECT ic.inviter_id INTO v_inviter_id
  FROM connect.invite_chains ic
  WHERE ic.invitee_id = p_user_id;

  IF v_inviter_id IS NOT NULL THEN
    INSERT INTO public.notifications (user_id, type, payload)
    VALUES (
      v_inviter_id,
      'referral_joined',
      jsonb_build_object(
        'role',              'inviter',
        'counterparty_id',   p_user_id,
        'counterparty_name', v_session.display_name_draft,
        'invite_code_id',    v_session.invite_code_id
      )
    );
  END IF;

  RETURN jsonb_build_object(
    'connected', true,
    'verification_status', 'verified',
    'tier', 'connected'
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.claim_invite_code(p_code text, p_claimant_user_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_row            connect.invite_codes;
  v_inviter_name   text;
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

    -- Tell the CLAIMANT who vouched for them. The inviter's half of this moved to
    -- complete_connect_flow in CC_0616, where the claimant's name exists.
    -- Coalesced twice on purpose: once for a NULL display_name on a row that exists, once
    -- for no connected_profiles row at all, which leaves SELECT INTO holding NULL.
    SELECT COALESCE(cp.display_name, 'A member') INTO v_inviter_name
    FROM connect.connected_profiles cp
    WHERE cp.user_id = v_row.created_by;
    v_inviter_name := COALESCE(v_inviter_name, 'A member');

    INSERT INTO public.notifications (user_id, type, payload)
    VALUES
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

DO $gate$
DECLARE
  v_grad_def    text;
  v_claim_def   text;
  v_grad_code   text;
  v_claim_code  text;
  v_grad_n      int;
  v_claim_n     int;
  v_emits       int;
  v_inviter     uuid;
  v_claimant    uuid;
  v_code        text;
  v_before      bigint;
  v_after       bigint;
  v_result      jsonb;
  v_roles       text;
BEGIN
  -- Gate A: exactly one overload of each, so the reads below cannot take an arbitrary row.
  SELECT count(*) INTO v_grad_n FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public' AND p.proname = 'complete_connect_flow';
  SELECT count(*) INTO v_claim_n FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public' AND p.proname = 'claim_invite_code';
  IF v_grad_n <> 1 OR v_claim_n <> 1 THEN
    RAISE EXCEPTION 'CC_0616 gate A: expected exactly one overload of each, found % and %', v_grad_n, v_claim_n;
  END IF;

  v_grad_def  := pg_get_functiondef('public.complete_connect_flow(uuid,boolean)'::regprocedure);
  v_claim_def := pg_get_functiondef('public.claim_invite_code(text,uuid)'::regprocedure);

  -- pg_get_functiondef returns the body's COMMENTS as well as its code, and this migration's
  -- body explains in prose what it removed -- including the words it must now never emit.
  -- Strip comment lines before any text check, or the gate trips on its own explanation.
  v_grad_code  := regexp_replace(v_grad_def,  '(?n)^[ ]*--.*', '', 'g');
  v_claim_code := regexp_replace(v_claim_def, '(?n)^[ ]*--.*', '', 'g');

  -- Gate B: the inviter emit is live in complete_connect_flow, named and guarded.
  IF position('referral_joined' in v_grad_code) = 0
     OR position('v_session.display_name_draft' in v_grad_code) = 0
     OR position('IF v_inviter_id IS NOT NULL THEN' in v_grad_code) = 0 THEN
    RAISE EXCEPTION 'CC_0616 gate B: complete_connect_flow does not carry the guarded, named inviter emit';
  END IF;
  IF position('A member' in v_grad_code) > 0 THEN
    RAISE EXCEPTION 'CC_0616 gate B: complete_connect_flow still carries an A member fallback';
  END IF;

  -- Gate C: claim_invite_code emits exactly ONE referral_joined row, and the dead lookup is gone.
  v_emits := (length(v_claim_code) - length(replace(v_claim_code, 'referral_joined', ''))) / length('referral_joined');
  IF v_emits <> 1 THEN
    RAISE EXCEPTION 'CC_0616 gate C: claim_invite_code names referral_joined % time(s), expected 1', v_emits;
  END IF;
  IF position('v_claimant_name' in v_claim_code) > 0 THEN
    RAISE EXCEPTION 'CC_0616 gate C: claim_invite_code still carries the claimant-name lookup';
  END IF;
  IF position('SECURITY DEFINER' in v_claim_def) = 0 OR position('SECURITY DEFINER' in v_grad_def) = 0 THEN
    RAISE EXCEPTION 'CC_0616 gate C: a function lost SECURITY DEFINER';
  END IF;
  IF pg_get_function_identity_arguments('public.claim_invite_code(text,uuid)'::regprocedure)
       <> 'p_code text, p_claimant_user_id uuid' THEN
    RAISE EXCEPTION 'CC_0616 gate C: claim_invite_code signature changed';
  END IF;

  -- Gate D: POSITIVE CONTROL. Run a real claim and require that exactly ONE notification is
  -- written, to the CLAIMANT, with role 'invitee'. Before this migration the same call wrote
  -- two, one of them nameless. Everything happens in a subtransaction that is rolled back.
  SELECT ic.inviter_id INTO v_inviter FROM connect.invite_chains ic LIMIT 1;
  SELECT u.id INTO v_claimant
    FROM public.users u
    LEFT JOIN connect.connected_profiles cp ON cp.user_id = u.id
    LEFT JOIN connect.invite_chains ic ON ic.invitee_id = u.id
   WHERE cp.user_id IS NULL AND ic.invitee_id IS NULL AND u.id <> v_inviter
   LIMIT 1;

  IF v_inviter IS NULL OR v_claimant IS NULL THEN
    RAISE EXCEPTION 'CC_0616 gate D: no usable inviter/claimant pair, so the control cannot run';
  END IF;

  SELECT count(*) INTO v_before FROM public.notifications;
  v_code := 'CC0616-GATE-' || substr(md5(random()::text), 1, 10);

  BEGIN
    INSERT INTO connect.invite_codes (code, created_by, is_claimed, expires_at)
    VALUES (v_code, v_inviter, false, now() + interval '1 day');

    v_result := public.claim_invite_code(v_code, v_claimant);
    IF (v_result->>'success')::boolean IS NOT TRUE THEN
      RAISE EXCEPTION 'CC_0616 gate D: the control claim failed: %', v_result::text;
    END IF;

    SELECT count(*) INTO v_after FROM public.notifications;
    IF v_after <> v_before + 1 THEN
      RAISE EXCEPTION 'CC_0616 gate D: expected exactly 1 new notification, got %', v_after - v_before;
    END IF;

    SELECT string_agg(n.user_id::text || '/' || (n.payload->>'role'), ',') INTO v_roles
      FROM public.notifications n
     WHERE n.type = 'referral_joined' AND n.user_id = v_claimant;
    IF v_roles IS DISTINCT FROM (v_claimant::text || '/invitee') THEN
      RAISE EXCEPTION 'CC_0616 gate D: the single row is not the claimant''s invitee row (got %)', v_roles;
    END IF;

    IF EXISTS (SELECT 1 FROM public.notifications WHERE type = 'referral_joined' AND user_id = v_inviter) THEN
      RAISE EXCEPTION 'CC_0616 gate D: claim_invite_code still wrote an inviter-side row';
    END IF;

    -- Always undo the control.
    RAISE EXCEPTION 'CC_0616_GATE_D_ROLLBACK';
  EXCEPTION
    WHEN raise_exception THEN
      IF SQLERRM <> 'CC_0616_GATE_D_ROLLBACK' THEN
        RAISE;
      END IF;
  END;

  -- Gate E: the control left nothing behind.
  SELECT count(*) INTO v_after FROM public.notifications;
  IF v_after <> v_before THEN
    RAISE EXCEPTION 'CC_0616 gate E: the control wrote % row(s) that survived', v_after - v_before;
  END IF;
  IF EXISTS (SELECT 1 FROM connect.invite_codes WHERE code LIKE 'CC0616-GATE-%') THEN
    RAISE EXCEPTION 'CC_0616 gate E: a control invite code survived';
  END IF;

  RAISE NOTICE 'CC_0616 OK: the inviter is now told by name from complete_connect_flow; claim_invite_code emits the invitee row only; control claimed a real code and wrote exactly 1 notification, then rolled back.';
END
$gate$;
