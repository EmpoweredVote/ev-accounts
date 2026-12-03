-- CA_0449 — Pseudonym tables (sign-up redesign D9, D12, D15; Phase 3 item 10).
--
-- WHAT: a new schema `behavior` with three tables and one read function.
--   behavior.pseudonyms         one row per public name. NO account id (D9): the account link lives in the vault
--                               (CA_0450). Unique ignoring case (D12) so the INSERT is the availability check.
--   behavior.pseudonym_history  every change: old, new, when, chosen/generated, member/moderator, reason (D15).
--   behavior.pseudonym_holds    a name given up is held 90 days so nobody can take it (D15). Written by CA_0451.
--   behavior.name_is_available  lowercased name against names and live holds. Never says who holds a name.
--
-- WHY NOT a shape CHECK on display_name: the 12 existing members keep names they typed freely (D18), some of
--   which may be shorter than 5 characters or hold spaces. The 5-24 / letters, digits, - _ rule is enforced in
--   code and in CA_0451's functions for NEW names only.
--
-- ACCESS MODEL (same as id_vault, CA_0118): ev_api is a BYPASSRLS role, so GRANTS are its only control. It gets
--   USAGE on the schema and EXECUTE on functions, and NO privilege on any table. anon and authenticated get
--   nothing, stated explicitly (REVOKE) rather than assumed. RLS is on with no policies = deny for any role that
--   does not bypass RLS. Names are read through the SECURITY DEFINER functions in this schema and in id_vault.
--
-- Overwrites no value. Applies nothing to existing rows.
-- APPLIED to prod 2026-12-03 (rehearsal CHAIN DRY RUN OK first; applied in order CA_0449 to CA_0454 with apply-migration-file.mjs; read-only post-checks passed).
BEGIN;

CREATE SCHEMA IF NOT EXISTS behavior;
REVOKE ALL ON SCHEMA behavior FROM PUBLIC;
REVOKE ALL ON SCHEMA behavior FROM anon, authenticated;
GRANT USAGE ON SCHEMA behavior TO ev_api;

CREATE TABLE IF NOT EXISTS behavior.pseudonyms (
  pseudonym_id    uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  display_name    text        NOT NULL CHECK (btrim(display_name) <> '' AND display_name = btrim(display_name)),
  name_source     text        NOT NULL CHECK (name_source IN ('generated', 'chosen')),
  created_at      timestamptz NOT NULL DEFAULT now(),
  name_changed_at timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS pseudonyms_name_ci_uq ON behavior.pseudonyms (lower(display_name));

CREATE TABLE IF NOT EXISTS behavior.pseudonym_history (
  id           bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  pseudonym_id uuid        NOT NULL REFERENCES behavior.pseudonyms (pseudonym_id) ON DELETE CASCADE,
  old_name     text        NOT NULL,
  new_name     text        NOT NULL,
  source       text        NOT NULL CHECK (source IN ('generated', 'chosen')),
  changed_at   timestamptz NOT NULL DEFAULT now(),
  changed_by   text        NOT NULL CHECK (changed_by IN ('member', 'moderator')),
  reason       text,
  CHECK (changed_by = 'member' OR reason IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS pseudonym_history_pseudonym_idx ON behavior.pseudonym_history (pseudonym_id, changed_at DESC);

CREATE TABLE IF NOT EXISTS behavior.pseudonym_holds (
  name_key   text        PRIMARY KEY CHECK (name_key = lower(name_key)),
  held_until timestamptz NOT NULL
);

ALTER TABLE behavior.pseudonyms        ENABLE ROW LEVEL SECURITY;
ALTER TABLE behavior.pseudonym_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE behavior.pseudonym_holds   ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON behavior.pseudonyms        FROM PUBLIC, anon, authenticated, ev_api;
REVOKE ALL ON behavior.pseudonym_history FROM PUBLIC, anon, authenticated, ev_api;
REVOKE ALL ON behavior.pseudonym_holds   FROM PUBLIC, anon, authenticated, ev_api;

CREATE OR REPLACE FUNCTION behavior.name_is_available(p_name text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT NOT EXISTS (SELECT 1 FROM behavior.pseudonyms WHERE lower(display_name) = lower(btrim(p_name)))
     AND NOT EXISTS (SELECT 1 FROM behavior.pseudonym_holds
                      WHERE name_key = lower(btrim(p_name)) AND held_until > now());
$$;
REVOKE ALL ON FUNCTION behavior.name_is_available(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION behavior.name_is_available(text) TO ev_api;

-- Post-verify: unique index present; RLS on for all three; nobody but the owner holds a table privilege;
-- no column anywhere in the schema looks like an account link; ev_api can call the read function only.
DO $$
DECLARE
  v_n int;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname = 'behavior' AND indexname = 'pseudonyms_name_ci_uq'
                   AND indexdef ILIKE '%lower(display_name)%') THEN
    RAISE EXCEPTION 'unique lower(display_name) index missing';
  END IF;

  SELECT count(*) INTO v_n FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
   WHERE n.nspname = 'behavior' AND c.relkind = 'r' AND NOT c.relrowsecurity;
  IF v_n <> 0 THEN RAISE EXCEPTION '% behavior table(s) without RLS', v_n; END IF;

  SELECT count(*) INTO v_n FROM information_schema.role_table_grants
   WHERE table_schema = 'behavior' AND grantee IN ('PUBLIC', 'anon', 'authenticated', 'ev_api');
  IF v_n <> 0 THEN RAISE EXCEPTION 'unexpected table grants in behavior: %', v_n; END IF;

  SELECT count(*) INTO v_n FROM information_schema.columns
   WHERE table_schema = 'behavior' AND (column_name ~* '(user|account)');
  IF v_n <> 0 THEN RAISE EXCEPTION 'behavior must hold no account column (D9); found %', v_n; END IF;

  IF NOT has_function_privilege('ev_api', 'behavior.name_is_available(text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'ev_api needs EXECUTE on behavior.name_is_available';
  END IF;
  IF has_function_privilege('anon', 'behavior.name_is_available(text)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'behavior.name_is_available(text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'anon/authenticated must not execute behavior.name_is_available';
  END IF;
END $$;

COMMIT;
