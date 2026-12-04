-- CA_0460 — invite codes that only one account can use (admin "Promote to Connect", sign-up redesign).
--
-- WHY: with the sign-up redesign live (2026-12-04), a Connect account must carry a public name (behavior.pseudonyms)
-- and a sealed legal name and address (id_vault). The old admin promotion (connect.promote_to_connected) created a
-- Connect profile with neither, and named the person from the part of their Supabase email before the @ — for a new
-- account that is a random placeholder. Chris chose (2026-12-04): admin promotion becomes a Connect invite LOCKED to
-- the one account, which the member finishes themselves through the normal upgrade.
--
-- WHAT:
--   1. connect.invite_codes.reserved_for uuid -> public.users(id) ON DELETE CASCADE. NULL = an ordinary code.
--      CASCADE, not SET NULL: unlocking a reserved code when its account is deleted would hand a live code to anyone.
--   2. Trigger connect.enforce_invite_reservation, BEFORE INSERT OR UPDATE: a claim of a reserved code by any other
--      account raises 'CODE_RESERVED'. On the TABLE, so it holds for every claimer: claim_connect_with_pseudonym,
--      both signup_with_invite overloads and public.claim_invite_code (the four functions that UPDATE the table,
--      read from pg_proc on 2026-12-04). An empty claimed_by never counts as another account, so deleting the account
--      that claimed a code (claimed_by ON DELETE SET NULL) is never blocked; the post-verify exercises that update.
--   3. connect.check_invite_code: new status 'reserved' when the code is reserved for someone other than the caller
--      (or the caller is signed out). Order: not_found, used, expired, reserved, own_code.
--   4. connect.create_reserved_invite(p_admin, p_target) -> jsonb {code, expires_at, reused}: returns the target's
--      live reserved code if one exists (so "send again" re-sends the same code), else makes a new one in the same
--      format and lifetime as public.admin_create_invite (8 of 32 characters, 4-4, 30 days). Refuses an unknown
--      account (USER_NOT_FOUND) and an account that is already Connect (ALREADY_CONNECT).
--
-- Overwrites one definition: connect.check_invite_code, previously CA_0453 (same body without the 'reserved' line).
-- Overwrites no data. Adds a NULL column, so every existing code behaves exactly as before.
-- Grants: the table keeps its grants and RLS (only SELECT policies for authenticated; ev_api writes). The two new
-- functions are ev_api only.
-- APPLIED to prod 2026-12-04 with apply-migration-file.mjs (post-verify passed), before the code merged. Read back:
-- column + CASCADE FK, trigger enabled, both functions ev_api only (control: now() open), RLS on, 23 codes / 17 used /
-- 0 reserved. Applied BEFORE the code that calls create_reserved_invite deploys (the change is backward compatible:
-- a NULL column, a trigger that is a no-op for ordinary codes, one new check status).
-- Dry run: `node scripts/dry-run-migration.mjs migrations/CA_0460_invite_codes_reserved_for.sql` -> DRY RUN OK, post-verify
-- passed. Controls watched failing: lock removed; 'reserved' status removed.
BEGIN;

ALTER TABLE connect.invite_codes
  ADD COLUMN IF NOT EXISTS reserved_for uuid REFERENCES public.users (id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS invite_codes_reserved_for_idx
  ON connect.invite_codes (reserved_for) WHERE reserved_for IS NOT NULL;

CREATE OR REPLACE FUNCTION connect.enforce_invite_reservation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  -- An empty claimed_by is never "another account": deleting the claimant (claimed_by ON DELETE SET NULL) passes.
  IF NEW.reserved_for IS NOT NULL AND NEW.claimed_by IS NOT NULL AND NEW.claimed_by <> NEW.reserved_for THEN
    RAISE EXCEPTION 'CODE_RESERVED';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION connect.enforce_invite_reservation() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS invite_codes_enforce_reservation ON connect.invite_codes;
CREATE TRIGGER invite_codes_enforce_reservation
  BEFORE INSERT OR UPDATE ON connect.invite_codes
  FOR EACH ROW EXECUTE FUNCTION connect.enforce_invite_reservation();

CREATE OR REPLACE FUNCTION connect.check_invite_code(p_code text, p_caller uuid DEFAULT NULL)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT CASE
           WHEN c.id IS NULL THEN 'not_found'
           WHEN c.is_claimed THEN 'used'
           WHEN c.expires_at IS NOT NULL AND c.expires_at < now() THEN 'expired'
           WHEN c.reserved_for IS NOT NULL AND (p_caller IS NULL OR c.reserved_for <> p_caller) THEN 'reserved'
           WHEN p_caller IS NOT NULL AND c.created_by IS NOT NULL AND c.created_by = p_caller THEN 'own_code'
           ELSE 'ok'
         END
    FROM (SELECT 1) AS one
    LEFT JOIN connect.invite_codes c ON c.code = upper(btrim(p_code));
$$;

REVOKE ALL ON FUNCTION connect.check_invite_code(text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION connect.check_invite_code(text, uuid) TO ev_api;

CREATE OR REPLACE FUNCTION connect.create_reserved_invite(p_admin uuid, p_target uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_charset constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_code text;
  v_attempt int := 0;
  v_row connect.invite_codes%ROWTYPE;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.users WHERE id = p_target) THEN
    RAISE EXCEPTION 'USER_NOT_FOUND';
  END IF;
  IF EXISTS (SELECT 1 FROM connect.connected_profiles WHERE user_id = p_target) THEN
    RAISE EXCEPTION 'ALREADY_CONNECT';
  END IF;

  SELECT * INTO v_row
    FROM connect.invite_codes
   WHERE reserved_for = p_target AND NOT is_claimed AND (expires_at IS NULL OR expires_at > now())
   ORDER BY created_at DESC
   LIMIT 1;
  IF FOUND THEN
    RETURN jsonb_build_object('code', v_row.code, 'expires_at', v_row.expires_at, 'reused', true);
  END IF;

  WHILE v_attempt < 3 LOOP
    v_attempt := v_attempt + 1;
    v_code := '';
    FOR i IN 1..8 LOOP
      v_code := v_code || substr(v_charset, (floor(random() * 32))::int + 1, 1);
    END LOOP;
    v_code := substr(v_code, 1, 4) || '-' || substr(v_code, 5, 4);
    BEGIN
      INSERT INTO connect.invite_codes (code, created_by, reserved_for, expires_at, label)
      VALUES (v_code, p_admin, p_target, now() + interval '30 days', 'admin connect invite')
      RETURNING * INTO v_row;
      RETURN jsonb_build_object('code', v_row.code, 'expires_at', v_row.expires_at, 'reused', false);
    EXCEPTION WHEN unique_violation THEN
      CONTINUE;
    END;
  END LOOP;
  RAISE EXCEPTION 'Failed to generate invite code after 3 collision retries';
END;
$$;

REVOKE ALL ON FUNCTION connect.create_reserved_invite(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION connect.create_reserved_invite(uuid, uuid) TO ev_api;

-- ---------------------------------------------------------------------------------------------------------------
-- Post-verify. Privileges first, then the behaviour, on throwaway rows that are deleted before COMMIT.
-- ---------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  v_owner  uuid;
  v_target uuid;
  v_other  uuid;
  v_res    jsonb;
  v_res2   jsonb;
  v_raised boolean;
BEGIN
  -- privileges
  IF NOT has_function_privilege('ev_api', 'connect.create_reserved_invite(uuid, uuid)', 'EXECUTE')
     OR NOT has_function_privilege('ev_api', 'connect.check_invite_code(text, uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'post-verify: ev_api must execute both functions';
  END IF;
  IF has_function_privilege('anon', 'connect.create_reserved_invite(uuid, uuid)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'connect.create_reserved_invite(uuid, uuid)', 'EXECUTE')
     OR has_function_privilege('anon', 'connect.check_invite_code(text, uuid)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'connect.check_invite_code(text, uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'post-verify: anon/authenticated must not execute the invite functions';
  END IF;
  IF (SELECT relrowsecurity FROM pg_class WHERE oid = 'connect.invite_codes'::regclass) IS NOT TRUE THEN
    RAISE EXCEPTION 'post-verify: RLS must stay on for connect.invite_codes';
  END IF;

  -- three existing accounts that are NOT Connect, used read-only as stand-ins (nothing about them changes)
  SELECT jsonb_agg(s.id) INTO v_res
    FROM (SELECT u.id FROM public.users u
           WHERE NOT EXISTS (SELECT 1 FROM connect.connected_profiles cp WHERE cp.user_id = u.id)
           ORDER BY u.id LIMIT 3) s;
  IF coalesce(jsonb_array_length(v_res), 0) < 3 THEN
    RAISE EXCEPTION 'post-verify: needs three non-Connect accounts to test with';
  END IF;
  v_owner  := (v_res->>0)::uuid;
  v_target := (v_res->>1)::uuid;
  v_other  := (v_res->>2)::uuid;

  -- create, then reuse
  v_res := connect.create_reserved_invite(v_owner, v_target);
  IF (v_res->>'reused')::boolean IS NOT FALSE OR (v_res->>'code') !~ '^[A-Z2-9]{4}-[A-Z2-9]{4}$' THEN
    RAISE EXCEPTION 'post-verify: first call must make a new well-formed code, got %', v_res - 'code';
  END IF;
  v_res2 := connect.create_reserved_invite(v_owner, v_target);
  IF (v_res2->>'reused')::boolean IS NOT TRUE OR v_res2->>'code' <> v_res->>'code' THEN
    RAISE EXCEPTION 'post-verify: second call must reuse the same code';
  END IF;

  -- the check
  IF connect.check_invite_code(v_res->>'code', NULL) <> 'reserved'
     OR connect.check_invite_code(v_res->>'code', v_other) <> 'reserved'
     OR connect.check_invite_code(v_res->>'code', v_target) <> 'ok' THEN
    RAISE EXCEPTION 'post-verify: check_invite_code must say reserved to others and ok to the target';
  END IF;

  -- the lock: another account cannot claim it
  v_raised := false;
  BEGIN
    UPDATE connect.invite_codes SET is_claimed = true, claimed_by = v_other, claimed_at = now()
     WHERE code = v_res->>'code';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM = 'CODE_RESERVED' THEN v_raised := true; ELSE RAISE; END IF;
  END;
  IF NOT v_raised THEN RAISE EXCEPTION 'post-verify: a claim by another account was NOT refused'; END IF;

  -- the target can claim it, and clearing claimed_by afterwards (what deleting the claimant does) is allowed
  UPDATE connect.invite_codes SET is_claimed = true, claimed_by = v_target, claimed_at = now()
   WHERE code = v_res->>'code';
  UPDATE connect.invite_codes SET claimed_by = NULL WHERE code = v_res->>'code';
  IF connect.check_invite_code(v_res->>'code', v_target) <> 'used' THEN
    RAISE EXCEPTION 'post-verify: a claimed reserved code must read as used';
  END IF;

  -- an ordinary code is untouched by all of this
  IF connect.check_invite_code('ZZZZ-ZZZZ', NULL) <> 'not_found' THEN
    RAISE EXCEPTION 'post-verify: an unknown code must still be not_found';
  END IF;

  -- refusals
  v_raised := false;
  BEGIN PERFORM connect.create_reserved_invite(v_owner, '00000000-0000-0000-0000-000000000000');
  EXCEPTION WHEN raise_exception THEN v_raised := SQLERRM = 'USER_NOT_FOUND'; END;
  IF NOT v_raised THEN RAISE EXCEPTION 'post-verify: unknown account must raise USER_NOT_FOUND'; END IF;
  v_raised := false;
  BEGIN PERFORM connect.create_reserved_invite(v_owner, (SELECT user_id FROM connect.connected_profiles LIMIT 1));
  EXCEPTION WHEN raise_exception THEN v_raised := SQLERRM = 'ALREADY_CONNECT'; END;
  IF NOT v_raised THEN RAISE EXCEPTION 'post-verify: a Connect account must raise ALREADY_CONNECT'; END IF;

  -- clean up the throwaway code
  DELETE FROM connect.invite_codes WHERE code = v_res->>'code';
  IF EXISTS (SELECT 1 FROM connect.invite_codes WHERE reserved_for IS NOT NULL) THEN
    RAISE EXCEPTION 'post-verify: no reserved code may remain after the test';
  END IF;
  RAISE NOTICE 'CA_0460 post-verify passed';
END $$;

COMMIT;
