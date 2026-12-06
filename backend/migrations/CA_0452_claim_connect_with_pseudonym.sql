-- CA_0452 — "claim code + make Connect profile + make pseudonym" on an existing, verified account
-- (sign-up redesign D4, D6, D24; Phase 1 item 2). Serves BOTH a new Connect sign-up (after the email is
-- verified) and an Inform upgrade: it is the same action (D24, D34).
--
-- connect.claim_connect_with_pseudonym(p_user_id, p_invite_code, p_name, p_name_source,
--                                      p_sealed_name, p_sealed_address, p_key_version) -> jsonb
--   {ok, inviter_id, pseudonym_id, display_name}
--
-- ALL OR NOTHING: one function = one transaction. Any exception (code problem, name taken, name shape, a failed
--   vault write) rolls back the code claim, the profile row, the chain row, the pseudonym AND the vault seal
--   together. The code stays unclaimed and the vault holds nothing for the person.
--   The backend ENCRYPTS name + address first (public key, off-database; a failure there stops everything, D24)
--   and passes the ciphertext in. This function writes it through id_vault.seal_upsert INSIDE the same
--   transaction, so there is never a sealed identity without a Connect account (Chris, 2026-12-02: no removal
--   function needed, nothing reaches the vault until everything else has succeeded).
--
-- Distinct, ordered errors (the exception MESSAGE): CODE_NOT_FOUND (404) / CODE_USED (409) / CODE_EXPIRED (410) /
--   OWN_CODE (403), then ALREADY_CONNECT, then VAULT_FAILED (a missing sealed part), then the name errors from behavior.create_pseudonym
--   (NAME_TAKEN, BAD_SHAPE, ...). Row lock on the code: FOR UPDATE, as claim_invite_code and signup_with_invite.
--
-- WHAT IT WRITES (matches the LIVE connect.signup_with_invite, read from prod 2026-12-02, NOT migration 085):
--   connected_profiles(user_id, display_name = the pseudonym, legal_name NULL — the vault holds it,
--   account_standing 'active', verification_status 'verified', verification_method 'invite', total_xp 0,
--   completed_onboarding false); invite_codes marked claimed; invite_chains row when the code has a creator
--   (admin-made codes carry the admin as creator, so the admin stays the inviter, D5).
--   ⚠ The live function does NOT transfer yellow gems (migration file 085 describes a version that does; the
--   live body shows it is not what runs). This function does not move or zero any gem balance either: an
--   upgrading Inform account keeps its inform_profiles row as it is. Whether gems should move is open.
--
-- Not callable by anon or authenticated; ev_api only (the backend route rate limits and authenticates).
-- Depends on CA_0118 (id_vault.seal_upsert), CA_0449-0451. Overwrites no value (seal_upsert upserts the person's own row).
-- APPLIED to prod 2026-12-03 (rehearsal CHAIN DRY RUN OK first; applied in order CA_0449 to CA_0454 with apply-migration-file.mjs; read-only post-checks passed).
BEGIN;

CREATE OR REPLACE FUNCTION connect.claim_connect_with_pseudonym(
  p_user_id uuid, p_invite_code text, p_name text, p_name_source text,
  p_sealed_name bytea, p_sealed_address bytea, p_key_version smallint)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_code connect.invite_codes%ROWTYPE;
  v_ps   jsonb;
BEGIN
  SELECT * INTO v_code FROM connect.invite_codes WHERE code = upper(btrim(p_invite_code)) FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'CODE_NOT_FOUND'; END IF;
  IF v_code.is_claimed THEN RAISE EXCEPTION 'CODE_USED'; END IF;
  IF v_code.expires_at IS NOT NULL AND v_code.expires_at < now() THEN RAISE EXCEPTION 'CODE_EXPIRED'; END IF;
  IF v_code.created_by IS NOT NULL AND v_code.created_by = p_user_id THEN RAISE EXCEPTION 'OWN_CODE'; END IF;

  IF EXISTS (SELECT 1 FROM connect.connected_profiles WHERE user_id = p_user_id) THEN
    RAISE EXCEPTION 'ALREADY_CONNECT';
  END IF;

  -- Both sealed parts are required: the new flow never makes a Connect account without them (D24).
  IF p_sealed_name IS NULL OR p_sealed_address IS NULL OR p_key_version IS NULL THEN
    RAISE EXCEPTION 'VAULT_FAILED';
  END IF;

  v_ps := behavior.create_pseudonym(p_user_id, p_name, p_name_source);

  PERFORM id_vault.seal_upsert(p_user_id, p_sealed_name, p_sealed_address, p_key_version);

  UPDATE connect.invite_codes
     SET is_claimed = true, claimed_by = p_user_id, claimed_at = now(), updated_at = now()
   WHERE id = v_code.id;

  INSERT INTO connect.connected_profiles (
    user_id, legal_name, display_name, account_standing,
    verification_status, verification_method, total_xp, completed_onboarding
  ) VALUES (
    p_user_id, NULL, v_ps->>'display_name', 'active',
    'verified', 'invite', 0, false
  );

  IF v_code.created_by IS NOT NULL THEN
    INSERT INTO connect.invite_chains (inviter_id, invitee_id, invite_code_id)
    VALUES (v_code.created_by, p_user_id, v_code.id);
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'inviter_id', v_code.created_by,
    'pseudonym_id', v_ps->>'pseudonym_id',
    'display_name', v_ps->>'display_name'
  );
END;
$$;

REVOKE ALL ON FUNCTION connect.claim_connect_with_pseudonym(uuid, text, text, text, bytea, bytea, smallint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION connect.claim_connect_with_pseudonym(uuid, text, text, text, bytea, bytea, smallint) TO ev_api;

DO $$
BEGIN
  IF NOT has_function_privilege('ev_api', 'connect.claim_connect_with_pseudonym(uuid, text, text, text, bytea, bytea, smallint)', 'EXECUTE') THEN
    RAISE EXCEPTION 'ev_api needs EXECUTE';
  END IF;
  IF has_function_privilege('anon', 'connect.claim_connect_with_pseudonym(uuid, text, text, text, bytea, bytea, smallint)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'connect.claim_connect_with_pseudonym(uuid, text, text, text, bytea, bytea, smallint)', 'EXECUTE') THEN
    RAISE EXCEPTION 'anon/authenticated must not execute claim_connect_with_pseudonym';
  END IF;
END $$;

COMMIT;
