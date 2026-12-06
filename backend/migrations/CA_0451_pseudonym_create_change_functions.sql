-- CA_0451 — create_pseudonym and change_pseudonym (sign-up redesign D12-D15, D18).
--
-- create_pseudonym(account, name, source) -> jsonb {pseudonym_id, display_name}
--   Claims the name BY INSERT (the unique index on lower(display_name) is the check, D12). For a 'generated'
--   name a clash retries quietly with a number suffix (SwiftCedarOtter2 ... 20); for a 'chosen' name a clash
--   raises NAME_TAKEN. A name under a live 90-day hold also raises NAME_TAKEN (shown to people as "taken", never
--   "held", D25). Writes the vault link in the same transaction. One pseudonym per account.
--   Called from the same backend action as connect.claim_connect_with_pseudonym (CA_0452).
--
-- change_pseudonym(account, name, source, by, reason) -> jsonb {display_name}
--   One change per 30 days for a member (D14); the first change is free because name_changed_at starts NULL.
--   A moderator change ignores the limit and needs a reason (D13). Writes a history row, holds the OLD name
--   90 days (D15), and mirrors the new name onto connect.connected_profiles.display_name so every existing
--   reader shows the new name, older posts included (D16). A change that differs only in letter case keeps the
--   same name key, so it does not hold the name against its own owner.
--   The hold is checked under pg_advisory_xact_lock on the name key because a partial unique index cannot say
--   "for 90 days" (D15).
--
-- Shape rule for CHOSEN names, enforced here as well as in code: 5-24 characters, letters, digits, '-' and '_'.
-- Generated names are shaped by the generator; their numeric suffix could exceed 24, so no length rule here.
-- Blocklist and official-name checks live in code (backend/src/lib/pseudonymRules.ts), not SQL.
--
-- Error codes are the exception MESSAGE: BAD_SOURCE, BAD_SHAPE, NAME_TAKEN, ALREADY_HAS_PSEUDONYM,
-- NO_PSEUDONYM, CHANGE_TOO_SOON, REASON_REQUIRED.
-- Depends on CA_0449, CA_0450. Overwrites no value.
-- APPLIED to prod 2026-12-03 (rehearsal CHAIN DRY RUN OK first; applied in order CA_0449 to CA_0454 with apply-migration-file.mjs; read-only post-checks passed).
BEGIN;

CREATE OR REPLACE FUNCTION behavior.create_pseudonym(p_account uuid, p_name text, p_source text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_base      text := btrim(p_name);
  v_candidate text;
  v_id        uuid;
  v_try       int;
BEGIN
  IF p_source NOT IN ('generated', 'chosen') THEN RAISE EXCEPTION 'BAD_SOURCE'; END IF;
  IF p_source = 'chosen' AND v_base !~ '^[A-Za-z0-9_-]{5,24}$' THEN RAISE EXCEPTION 'BAD_SHAPE'; END IF;
  IF v_base IS NULL OR v_base = '' THEN RAISE EXCEPTION 'BAD_SHAPE'; END IF;
  IF id_vault.pseudonym_for_account(p_account) IS NOT NULL THEN RAISE EXCEPTION 'ALREADY_HAS_PSEUDONYM'; END IF;

  FOR v_try IN 1..(CASE WHEN p_source = 'generated' THEN 20 ELSE 1 END) LOOP
    v_candidate := CASE WHEN v_try = 1 THEN v_base ELSE v_base || v_try::text END;
    PERFORM pg_advisory_xact_lock(hashtext(lower(v_candidate)));
    IF EXISTS (SELECT 1 FROM behavior.pseudonym_holds
                WHERE name_key = lower(v_candidate) AND held_until > now()) THEN
      CONTINUE;
    END IF;
    BEGIN
      INSERT INTO behavior.pseudonyms (display_name, name_source)
      VALUES (v_candidate, p_source) RETURNING pseudonym_id INTO v_id;
      PERFORM id_vault.link_pseudonym(p_account, v_id);
      RETURN jsonb_build_object('pseudonym_id', v_id, 'display_name', v_candidate);
    EXCEPTION WHEN unique_violation THEN
      -- the name index fired (or, impossibly here, the link): try the next candidate or give up below
      NULL;
    END;
  END LOOP;
  RAISE EXCEPTION 'NAME_TAKEN';
END;
$$;

CREATE OR REPLACE FUNCTION behavior.change_pseudonym(
  p_account uuid, p_name text, p_source text,
  p_by text DEFAULT 'member', p_reason text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_new   text := btrim(p_name);
  v_id    uuid;
  v_old   text;
  v_when  timestamptz;
  v_same_key boolean;
BEGIN
  IF p_source NOT IN ('generated', 'chosen') OR p_by NOT IN ('member', 'moderator') THEN
    RAISE EXCEPTION 'BAD_SOURCE';
  END IF;
  IF p_by = 'moderator' AND (p_reason IS NULL OR btrim(p_reason) = '') THEN RAISE EXCEPTION 'REASON_REQUIRED'; END IF;
  IF v_new IS NULL OR v_new = '' OR (p_source = 'chosen' AND v_new !~ '^[A-Za-z0-9_-]{5,24}$') THEN
    RAISE EXCEPTION 'BAD_SHAPE';
  END IF;

  v_id := id_vault.pseudonym_for_account(p_account);
  IF v_id IS NULL THEN RAISE EXCEPTION 'NO_PSEUDONYM'; END IF;

  SELECT display_name, name_changed_at INTO v_old, v_when
    FROM behavior.pseudonyms WHERE pseudonym_id = v_id FOR UPDATE;

  IF p_by = 'member' AND v_when IS NOT NULL AND v_when > now() - interval '30 days' THEN
    RAISE EXCEPTION 'CHANGE_TOO_SOON';
  END IF;

  v_same_key := lower(v_new) = lower(v_old);
  IF NOT v_same_key THEN
    PERFORM pg_advisory_xact_lock(hashtext(lower(v_new)));
    IF EXISTS (SELECT 1 FROM behavior.pseudonym_holds WHERE name_key = lower(v_new) AND held_until > now()) THEN
      RAISE EXCEPTION 'NAME_TAKEN';
    END IF;
  END IF;

  BEGIN
    UPDATE behavior.pseudonyms
       SET display_name = v_new, name_source = p_source, name_changed_at = now()
     WHERE pseudonym_id = v_id;
  EXCEPTION WHEN unique_violation THEN
    RAISE EXCEPTION 'NAME_TAKEN';
  END;

  INSERT INTO behavior.pseudonym_history (pseudonym_id, old_name, new_name, source, changed_by, reason)
  VALUES (v_id, v_old, v_new, p_source, p_by, p_reason);

  IF NOT v_same_key THEN
    INSERT INTO behavior.pseudonym_holds (name_key, held_until)
    VALUES (lower(v_old), now() + interval '90 days')
    ON CONFLICT (name_key) DO UPDATE SET held_until = GREATEST(behavior.pseudonym_holds.held_until, EXCLUDED.held_until);
  END IF;

  UPDATE connect.connected_profiles SET display_name = v_new WHERE user_id = p_account;

  RETURN jsonb_build_object('display_name', v_new);
END;
$$;

REVOKE ALL ON FUNCTION behavior.create_pseudonym(uuid, text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION behavior.change_pseudonym(uuid, text, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION behavior.create_pseudonym(uuid, text, text) TO ev_api;
GRANT EXECUTE ON FUNCTION behavior.change_pseudonym(uuid, text, text, text, text) TO ev_api;

DO $$
BEGIN
  IF NOT has_function_privilege('ev_api', 'behavior.create_pseudonym(uuid, text, text)', 'EXECUTE')
     OR NOT has_function_privilege('ev_api', 'behavior.change_pseudonym(uuid, text, text, text, text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'ev_api needs EXECUTE on both functions';
  END IF;
  IF has_function_privilege('anon', 'behavior.create_pseudonym(uuid, text, text)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'behavior.create_pseudonym(uuid, text, text)', 'EXECUTE')
     OR has_function_privilege('anon', 'behavior.change_pseudonym(uuid, text, text, text, text)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'behavior.change_pseudonym(uuid, text, text, text, text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'anon/authenticated must not execute the pseudonym functions';
  END IF;
END $$;

COMMIT;
