-- CA_0453 — check-only invite code function, caller aware (sign-up redesign D20, D35; Phase 3 item 9, amended).
--
-- connect.check_invite_code(p_code, p_caller default NULL) -> text
--   'ok' | 'not_found' | 'used' | 'expired' | 'own_code'
-- Claims NOTHING and takes NO lock (STABLE, read-only). Same order and same distinct outcomes as
-- connect.claim_connect_with_pseudonym (CA_0452): not found, used, expired, then own code.
-- 'own_code' is only ever returned when p_caller is given (a signed-in person): anonymous callers get only
-- ok / not_found / used / expired (D35).
--
-- ⚠ A check-only call lets someone guess codes. The only guard is the backend route's rate limit
-- (10 per 15 minutes per IP, backend/src/routes/signupRedesign.ts) — the function itself is not callable by
-- anon or authenticated; ev_api only.
--
-- Does not change claim_invite_code or signup_with_invite. Overwrites no value.
-- APPLIED to prod 2026-12-03 (rehearsal CHAIN DRY RUN OK first; applied in order CA_0449 to CA_0454 with apply-migration-file.mjs; read-only post-checks passed).
BEGIN;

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
           WHEN p_caller IS NOT NULL AND c.created_by IS NOT NULL AND c.created_by = p_caller THEN 'own_code'
           ELSE 'ok'
         END
    FROM (SELECT 1) AS one
    LEFT JOIN connect.invite_codes c ON c.code = upper(btrim(p_code));
$$;

REVOKE ALL ON FUNCTION connect.check_invite_code(text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION connect.check_invite_code(text, uuid) TO ev_api;

DO $$
BEGIN
  IF NOT has_function_privilege('ev_api', 'connect.check_invite_code(text, uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'ev_api needs EXECUTE on connect.check_invite_code';
  END IF;
  IF has_function_privilege('anon', 'connect.check_invite_code(text, uuid)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'connect.check_invite_code(text, uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'anon/authenticated must not execute connect.check_invite_code';
  END IF;
END $$;

COMMIT;
