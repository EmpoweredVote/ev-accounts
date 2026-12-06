-- CA_0450 — The vault link account_id <-> pseudonym_id and its guarded readers (sign-up redesign D9).
--
-- WHAT: id_vault.pseudonym_links holds the ONLY link between an account and its pseudonym. The pseudonym
--   table (CA_0449) holds no account id. Same access model as id_vault.sealed_identities (CA_0118):
--   ev_api gets EXECUTE on the functions and NO privilege on the table; RLS on, no policies.
--
-- HONEST LIMIT (D9): activity (XP, answers, posts) still keys on the user id until Stage B. So this link is
--   the right SHAPE, not yet a protection: anyone who can read the activity tables can already join to the
--   account. Phase 6 must say the privacy goal is still open.
--
-- HOT PATH (D9): while activity keys on user id, a page of authors needs account -> pseudonym -> name.
--   The batch readers below (pseudonyms_for_accounts, names_for_accounts) exist so a page costs one call.
--   No caching is built here. Open question for Phase 6 / a founder call.
--
-- Account deletion: ON DELETE CASCADE removes the link; the pseudonym row stays and keeps holding its name.
--   Releasing the name on deletion is NOT decided here (listed in the Phase 5 handoff).
--
-- Depends on CA_0449. Overwrites no value.
-- APPLIED to prod 2026-12-03 (rehearsal CHAIN DRY RUN OK first; applied in order CA_0449 to CA_0454 with apply-migration-file.mjs; read-only post-checks passed).
BEGIN;

CREATE TABLE IF NOT EXISTS id_vault.pseudonym_links (
  account_id   uuid        PRIMARY KEY REFERENCES public.users (id) ON DELETE CASCADE,
  pseudonym_id uuid        NOT NULL UNIQUE REFERENCES behavior.pseudonyms (pseudonym_id) ON DELETE CASCADE,
  linked_at    timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE id_vault.pseudonym_links ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON id_vault.pseudonym_links FROM PUBLIC, anon, authenticated, ev_api;

CREATE OR REPLACE FUNCTION id_vault.link_pseudonym(p_account uuid, p_pseudonym uuid)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  INSERT INTO id_vault.pseudonym_links (account_id, pseudonym_id) VALUES (p_account, p_pseudonym);
$$;

CREATE OR REPLACE FUNCTION id_vault.pseudonym_for_account(p_account uuid)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT pseudonym_id FROM id_vault.pseudonym_links WHERE account_id = p_account;
$$;

CREATE OR REPLACE FUNCTION id_vault.pseudonyms_for_accounts(p_accounts uuid[])
RETURNS TABLE (account_id uuid, pseudonym_id uuid)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT l.account_id, l.pseudonym_id FROM id_vault.pseudonym_links l WHERE l.account_id = ANY (p_accounts);
$$;

-- The batch NAME reader: many accounts -> many current names, plus the 30-day "renamed recently" flag (D16).
-- Returns the current name only, never a prior one (D17).
CREATE OR REPLACE FUNCTION id_vault.names_for_accounts(p_accounts uuid[])
RETURNS TABLE (account_id uuid, display_name text, renamed_recently boolean)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT l.account_id,
         p.display_name,
         (p.name_changed_at IS NOT NULL AND p.name_changed_at > now() - interval '30 days')
    FROM id_vault.pseudonym_links l
    JOIN behavior.pseudonyms p ON p.pseudonym_id = l.pseudonym_id
   WHERE l.account_id = ANY (p_accounts);
$$;

REVOKE ALL ON FUNCTION id_vault.link_pseudonym(uuid, uuid)        FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION id_vault.pseudonym_for_account(uuid)       FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION id_vault.pseudonyms_for_accounts(uuid[])   FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION id_vault.names_for_accounts(uuid[])        FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION id_vault.link_pseudonym(uuid, uuid)      TO ev_api;
GRANT EXECUTE ON FUNCTION id_vault.pseudonym_for_account(uuid)     TO ev_api;
GRANT EXECUTE ON FUNCTION id_vault.pseudonyms_for_accounts(uuid[]) TO ev_api;
GRANT EXECUTE ON FUNCTION id_vault.names_for_accounts(uuid[])      TO ev_api;

DO $$
DECLARE
  v_n int;
  f text;
BEGIN
  SELECT count(*) INTO v_n FROM information_schema.role_table_grants
   WHERE table_schema = 'id_vault' AND table_name = 'pseudonym_links'
     AND grantee IN ('PUBLIC', 'anon', 'authenticated', 'ev_api');
  IF v_n <> 0 THEN RAISE EXCEPTION 'no role may hold a table grant on id_vault.pseudonym_links (found %)', v_n; END IF;
  SELECT count(*) INTO v_n FROM information_schema.column_privileges
   WHERE table_schema = 'id_vault' AND table_name = 'pseudonym_links'
     AND grantee IN ('PUBLIC', 'anon', 'authenticated', 'ev_api');
  IF v_n <> 0 THEN RAISE EXCEPTION 'no role may hold a column grant on id_vault.pseudonym_links (found %)', v_n; END IF;
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'id_vault.pseudonym_links'::regclass) THEN
    RAISE EXCEPTION 'RLS must be on for id_vault.pseudonym_links';
  END IF;
  FOREACH f IN ARRAY ARRAY[
    'id_vault.link_pseudonym(uuid, uuid)', 'id_vault.pseudonym_for_account(uuid)',
    'id_vault.pseudonyms_for_accounts(uuid[])', 'id_vault.names_for_accounts(uuid[])'] LOOP
    IF NOT has_function_privilege('ev_api', f, 'EXECUTE') THEN RAISE EXCEPTION 'ev_api needs EXECUTE on %', f; END IF;
    IF has_function_privilege('anon', f, 'EXECUTE') OR has_function_privilege('authenticated', f, 'EXECUTE') THEN
      RAISE EXCEPTION 'anon/authenticated must not execute %', f;
    END IF;
  END LOOP;
END $$;

COMMIT;
