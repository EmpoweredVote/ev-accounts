-- CA_0462 — Erase a deleted account's pseudonym; hold its names as one-way hashes (D40).
--
-- WHAT:
--   behavior.erased_name_holds  (name_hash bytea PK, held_until) — a 90-day hold on a name that belonged to a
--                               deleted account, stored only as sha256(lower(name)). It can answer "is this name
--                               held?" for a name someone types, and cannot be read back into the name.
--   behavior.name_is_held(text) the ONE hold check: a live plain hold in pseudonym_holds OR a live hashed hold.
--   behavior.erase_pseudonym(uuid)
--                               for the current name and every old_name in its history: lock the name key (the same
--                               pg_advisory_xact_lock(hashtext(lower(name))) as CA_0451), upsert a 90-day hashed hold
--                               (GREATEST on conflict), delete the plain hold for that name key; then delete the
--                               pseudonym row (history and vault link cascade). Granted to nobody.
--   id_vault.erase_account_pseudonym(uuid) -> boolean
--                               resolves the vault link and calls erase_pseudonym; true when it erased, false when the
--                               account has no pseudonym (so a second call is harmless). ev_api may EXECUTE it.
--                               The backend must call it BEFORE deleting the account row, because the vault link
--                               cascades away with the account and nothing else can find the pseudonym after that.
--   id_vault.account_delete_blockers(uuid) -> text[]
--                               the distinct schema.table names that hold a row for the account under a foreign key
--                               the account delete would trip: every single-column key to public.users(id) or
--                               auth.users(id) whose delete rule is NO ACTION or RESTRICT (confdeltype 'a'/'r'), plus
--                               SET NULL on a NOT NULL column (which fails the same way). Read from pg_constraint at
--                               call time, so a key added later is covered. Empty array when none. ev_api may EXECUTE
--                               it. The backend calls it BEFORE the erase: the erase and the WorkOS delete cannot be
--                               undone, so they must not run for an account whose delete would then fail. Measured on
--                               production 2026-12-04 (catalog only): 19 such keys, the largest table scanned
--                               inform.politician_answers (~44k rows, no index on editor_id).
--
-- 🔴 DEPLOY ORDER: Apply CA_0462 and CA_0463 BEFORE the code that calls them merges (feat/account-delete-erasure).
--   Both are safe with today's code.
--
-- NOTE: a prior name in the history that another live member now holds also gets a hashed hold. Harmless: that name
--   is already taken by its live row, and the hold only keeps it taken for up to 90 days after that member leaves it.
--
-- WHY (D40): a deleted account's public name and its name history must not outlive the account, but the names must
--   stay taken for 90 days so nobody can pick one up and pass as the former member. A plain-text hold would keep the
--   name itself; a hash keeps only the ability to recognise it. This reverses the CA_0450 header note that the
--   pseudonym row stays and keeps holding its name after account deletion.
--
-- REPLACES (CREATE OR REPLACE; bodies unchanged except hold checks, which now call behavior.name_is_held):
--   behavior.name_is_available(text)                       — from CA_0449
--   behavior.create_pseudonym(uuid, text, text)            — from CA_0451
--   behavior.change_pseudonym(uuid, text, text, text, text) — from CA_0451
--   The prior bodies are in those two files verbatim. Grants are restated as they were.
--   The old hold clauses, verbatim, so this file records the old rule on its own:
--     CA_0449 name_is_available:
--       AND NOT EXISTS (SELECT 1 FROM behavior.pseudonym_holds
--                        WHERE name_key = lower(btrim(p_name)) AND held_until > now());
--     CA_0451 create_pseudonym:
--       IF EXISTS (SELECT 1 FROM behavior.pseudonym_holds
--                   WHERE name_key = lower(v_candidate) AND held_until > now()) THEN
--     CA_0451 change_pseudonym:
--       IF EXISTS (SELECT 1 FROM behavior.pseudonym_holds WHERE name_key = lower(v_new) AND held_until > now()) THEN
--
-- ACCESS MODEL: as CA_0449 / CA_0450. RLS on with no policies, no table privilege for PUBLIC, anon, authenticated
--   or ev_api; every function SECURITY DEFINER with search_path = ''. The new table has no account column (D9).
--
-- Overwrites no stored value: it adds one empty table and replaces three function bodies. Existing plain holds are
--   left as they are; only an erase converts them.
-- Depends on CA_0449, CA_0450, CA_0451.
-- APPLIED to prod 2026-12-04 with apply-migration-file.mjs (dry run OK first; post-verify passed; read-only checks after: grants, availability, 13 blocking keys left).
BEGIN;

CREATE TABLE IF NOT EXISTS behavior.erased_name_holds (
  name_hash  bytea       PRIMARY KEY CHECK (octet_length(name_hash) = 32),
  held_until timestamptz NOT NULL
);
ALTER TABLE behavior.erased_name_holds ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON behavior.erased_name_holds FROM PUBLIC, anon, authenticated, ev_api;

-- The one hold check. Same key as name_is_available: lower(btrim(name)).
CREATE OR REPLACE FUNCTION behavior.name_is_held(p_name text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (SELECT 1 FROM behavior.pseudonym_holds
                  WHERE name_key = lower(btrim(p_name)) AND held_until > now())
      OR EXISTS (SELECT 1 FROM behavior.erased_name_holds
                  WHERE name_hash = pg_catalog.sha256(pg_catalog.convert_to(lower(btrim(p_name)), 'UTF8'))
                    AND held_until > now());
$$;
REVOKE ALL ON FUNCTION behavior.name_is_held(text) FROM PUBLIC, anon, authenticated, ev_api;

-- From CA_0449; the hold clause now calls name_is_held.
CREATE OR REPLACE FUNCTION behavior.name_is_available(p_name text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT NOT EXISTS (SELECT 1 FROM behavior.pseudonyms WHERE lower(display_name) = lower(btrim(p_name)))
     AND NOT behavior.name_is_held(p_name);
$$;
REVOKE ALL ON FUNCTION behavior.name_is_available(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION behavior.name_is_available(text) TO ev_api;

-- From CA_0451; the hold check now calls name_is_held.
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
    IF behavior.name_is_held(v_candidate) THEN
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

-- From CA_0451; the hold check now calls name_is_held.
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
    IF behavior.name_is_held(v_new) THEN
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

-- Erase one pseudonym. Locks the row first so a concurrent change_pseudonym (which takes the same row lock)
-- cannot add a history row between reading the names and deleting them. Name keys are locked in sorted order.
CREATE OR REPLACE FUNCTION behavior.erase_pseudonym(p_pseudonym uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_keys text[];
  v_key  text;
BEGIN
  PERFORM 1 FROM behavior.pseudonyms WHERE pseudonym_id = p_pseudonym FOR UPDATE;
  IF NOT FOUND THEN RETURN; END IF;

  SELECT array_agg(k ORDER BY k) INTO v_keys
    FROM (SELECT lower(btrim(display_name)) AS k FROM behavior.pseudonyms WHERE pseudonym_id = p_pseudonym
          UNION
          SELECT lower(btrim(old_name)) FROM behavior.pseudonym_history WHERE pseudonym_id = p_pseudonym) s;

  FOREACH v_key IN ARRAY v_keys LOOP
    PERFORM pg_advisory_xact_lock(hashtext(v_key));
    INSERT INTO behavior.erased_name_holds (name_hash, held_until)
    VALUES (pg_catalog.sha256(pg_catalog.convert_to(v_key, 'UTF8')), now() + interval '90 days')
    ON CONFLICT (name_hash) DO UPDATE
      SET held_until = GREATEST(behavior.erased_name_holds.held_until, EXCLUDED.held_until);
    DELETE FROM behavior.pseudonym_holds WHERE name_key = v_key;
  END LOOP;

  DELETE FROM behavior.pseudonyms WHERE pseudonym_id = p_pseudonym;
END;
$$;
REVOKE ALL ON FUNCTION behavior.erase_pseudonym(uuid) FROM PUBLIC, anon, authenticated, ev_api;

CREATE OR REPLACE FUNCTION id_vault.erase_account_pseudonym(p_account uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_id uuid;
BEGIN
  v_id := id_vault.pseudonym_for_account(p_account);
  IF v_id IS NULL THEN RETURN false; END IF;
  PERFORM behavior.erase_pseudonym(v_id);
  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION id_vault.erase_account_pseudonym(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION id_vault.erase_account_pseudonym(uuid) TO ev_api;

-- The tables whose rows would stop the account delete. Every key to the account is read live from the catalog;
-- each check is one EXISTS with quoted identifiers, so nothing is aggregated.
CREATE OR REPLACE FUNCTION id_vault.account_delete_blockers(p_account uuid)
RETURNS text[]
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  r     record;
  v_hit boolean;
  v_out text[] := ARRAY[]::text[];
BEGIN
  FOR r IN
    SELECT n.nspname AS sch, t.relname AS tbl, a.attname AS col
      FROM pg_catalog.pg_constraint c
      JOIN pg_catalog.pg_class t      ON t.oid = c.conrelid
      JOIN pg_catalog.pg_namespace n  ON n.oid = t.relnamespace
      JOIN pg_catalog.pg_attribute a  ON a.attrelid = c.conrelid  AND a.attnum = c.conkey[1]
      JOIN pg_catalog.pg_attribute fa ON fa.attrelid = c.confrelid AND fa.attnum = c.confkey[1]
     WHERE c.contype = 'f'
       AND c.confrelid IN ('public.users'::pg_catalog.regclass, 'auth.users'::pg_catalog.regclass)
       AND pg_catalog.array_length(c.conkey, 1) = 1
       AND fa.attname = 'id'
       AND c.conparentid = 0
       AND (c.confdeltype IN ('a', 'r') OR (c.confdeltype = 'n' AND a.attnotnull))
     ORDER BY 1, 2, 3
  LOOP
    CONTINUE WHEN (r.sch || '.' || r.tbl) = ANY (v_out);
    EXECUTE pg_catalog.format('SELECT EXISTS (SELECT 1 FROM %I.%I WHERE %I = $1)', r.sch, r.tbl, r.col)
      INTO v_hit USING p_account;
    IF v_hit THEN v_out := v_out || (r.sch || '.' || r.tbl); END IF;
  END LOOP;
  RETURN v_out;
END;
$$;
REVOKE ALL ON FUNCTION id_vault.account_delete_blockers(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION id_vault.account_delete_blockers(uuid) TO ev_api;

-- Post-verify for account_delete_blockers: an unknown account has none; a positive control (a real row under a
-- blocking key) is named; grants as intended. The control reads one non-null value with LIMIT 1, never a count.
DO $$
DECLARE
  r       record;
  v_res   text[];
  v_ctrl  uuid;
  v_tbl   text;
  v_keys  int := 0;
BEGIN
  v_res := id_vault.account_delete_blockers(gen_random_uuid());
  IF v_res IS NULL OR cardinality(v_res) <> 0 THEN
    RAISE EXCEPTION 'account_delete_blockers: an unknown account returned % (want an empty array)', v_res;
  END IF;

  -- Positive control: the first blocking key that holds any value; the function must name its table for that id.
  FOR r IN
    SELECT n.nspname AS sch, t.relname AS tbl, a.attname AS col
      FROM pg_constraint c
      JOIN pg_class t      ON t.oid = c.conrelid
      JOIN pg_namespace n  ON n.oid = t.relnamespace
      JOIN pg_attribute a  ON a.attrelid = c.conrelid  AND a.attnum = c.conkey[1]
      JOIN pg_attribute fa ON fa.attrelid = c.confrelid AND fa.attnum = c.confkey[1]
     WHERE c.contype = 'f'
       AND c.confrelid IN ('public.users'::regclass, 'auth.users'::regclass)
       AND array_length(c.conkey, 1) = 1 AND fa.attname = 'id' AND c.conparentid = 0
       AND (c.confdeltype IN ('a', 'r') OR (c.confdeltype = 'n' AND a.attnotnull))
     ORDER BY 1, 2, 3
  LOOP
    v_keys := v_keys + 1;
    IF v_ctrl IS NULL THEN
      EXECUTE format('SELECT %I FROM %I.%I WHERE %I IS NOT NULL LIMIT 1', r.col, r.sch, r.tbl, r.col) INTO v_ctrl;
      IF v_ctrl IS NOT NULL THEN v_tbl := r.sch || '.' || r.tbl; END IF;
    END IF;
  END LOOP;
  RAISE NOTICE 'account_delete_blockers: % blocking key(s) in the catalog', v_keys;
  IF v_ctrl IS NULL THEN
    RAISE NOTICE 'account_delete_blockers: no row under any blocking key; positive control skipped';
  ELSE
    v_res := id_vault.account_delete_blockers(v_ctrl);
    IF NOT (v_tbl = ANY (v_res)) THEN
      RAISE EXCEPTION 'account_delete_blockers: control row in % not reported (got %)', v_tbl, v_res;
    END IF;
    RAISE NOTICE 'account_delete_blockers: positive control named % (% table(s) for that account)', v_tbl, cardinality(v_res);
  END IF;

  IF NOT has_function_privilege('ev_api', 'id_vault.account_delete_blockers(uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'ev_api needs EXECUTE on id_vault.account_delete_blockers';
  END IF;
  IF has_function_privilege('anon', 'id_vault.account_delete_blockers(uuid)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'id_vault.account_delete_blockers(uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'anon/authenticated must not execute id_vault.account_delete_blockers';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_proc p, aclexplode(p.proacl) x
              WHERE p.oid = 'id_vault.account_delete_blockers(uuid)'::regprocedure
                AND x.grantee = 0 AND x.privilege_type = 'EXECUTE') THEN
    RAISE EXCEPTION 'PUBLIC must not execute id_vault.account_delete_blockers';
  END IF;
END $$;

-- Post-verify: a self-test on a throwaway fixture (zzErTest_/zzErOld_ + random suffix) that leaves no row behind,
-- then CA_0449's schema checks and the function grants.
DO $$
DECLARE
  v_sfx  text := substr(md5(random()::text || clock_timestamp()::text), 1, 8);
  v_cur  text := 'zzErTest_' || v_sfx;
  v_old  text := 'zzErOld_'  || v_sfx;
  v_exp  text := 'zzErExp_'  || v_sfx;
  v_id   uuid;
  v_n    int;
  v_hit  boolean;
  f      text;
BEGIN
  -- Fixture: a pseudonym whose history holds one earlier name, with a plain hold on that earlier name.
  INSERT INTO behavior.pseudonyms (display_name, name_source, name_changed_at)
  VALUES (v_cur, 'chosen', now()) RETURNING pseudonym_id INTO v_id;
  INSERT INTO behavior.pseudonym_history (pseudonym_id, old_name, new_name, source, changed_by)
  VALUES (v_id, v_old, v_cur, 'chosen', 'member');
  INSERT INTO behavior.pseudonym_holds (name_key, held_until) VALUES (lower(v_old), now() + interval '90 days');

  -- Assert the fixture is present before acting on it.
  SELECT count(*) INTO v_n FROM behavior.pseudonyms WHERE pseudonym_id = v_id;
  IF v_n <> 1 THEN RAISE EXCEPTION 'self-test fixture: pseudonym row count % (want 1)', v_n; END IF;
  SELECT count(*) INTO v_n FROM behavior.pseudonym_history WHERE pseudonym_id = v_id;
  IF v_n <> 1 THEN RAISE EXCEPTION 'self-test fixture: history row count % (want 1)', v_n; END IF;
  SELECT count(*) INTO v_n FROM behavior.pseudonym_holds WHERE name_key = lower(v_old);
  IF v_n <> 1 THEN RAISE EXCEPTION 'self-test fixture: plain hold count % (want 1)', v_n; END IF;

  PERFORM behavior.erase_pseudonym(v_id);

  -- The name and its history are gone.
  SELECT count(*) INTO v_n FROM behavior.pseudonyms WHERE pseudonym_id = v_id;
  IF v_n <> 0 THEN RAISE EXCEPTION 'erase left the pseudonym row'; END IF;
  SELECT count(*) INTO v_n FROM behavior.pseudonym_history WHERE pseudonym_id = v_id;
  IF v_n <> 0 THEN RAISE EXCEPTION 'erase left % history row(s)', v_n; END IF;
  -- No plain-text hold for either name.
  SELECT count(*) INTO v_n FROM behavior.pseudonym_holds WHERE name_key IN (lower(v_cur), lower(v_old));
  IF v_n <> 0 THEN RAISE EXCEPTION 'erase left % plain hold(s)', v_n; END IF;
  -- Exactly two hashed holds, each about 90 days long.
  SELECT count(*) INTO v_n FROM behavior.erased_name_holds
   WHERE name_hash IN (sha256(convert_to(lower(v_cur), 'UTF8')), sha256(convert_to(lower(v_old), 'UTF8')))
     AND held_until BETWEEN now() + interval '89 days' AND now() + interval '91 days';
  IF v_n <> 2 THEN RAISE EXCEPTION 'erase wrote % hashed hold(s) of ~90 days (want 2)', v_n; END IF;

  -- The hashed holds keep both names taken, whatever the case and surrounding spaces.
  FOREACH f IN ARRAY ARRAY[v_cur, v_old] LOOP
    IF behavior.name_is_available('  ' || f || ' ') OR behavior.name_is_available(' ' || upper(f) || '  ')
       OR NOT behavior.name_is_held(lower(f)) THEN
      RAISE EXCEPTION 'an erased name is not held';
    END IF;
  END LOOP;
  -- create_pseudonym refuses a held name (the hold check runs before any insert, so no account is needed).
  v_hit := false;
  BEGIN
    PERFORM behavior.create_pseudonym(gen_random_uuid(), upper(v_old), 'chosen');
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM = 'NAME_TAKEN' THEN v_hit := true; ELSE RAISE; END IF;
  END;
  IF NOT v_hit THEN RAISE EXCEPTION 'create_pseudonym accepted a name under a hashed hold'; END IF;

  -- An expired hashed hold does not hold: a fresh name with a past held_until is available.
  INSERT INTO behavior.erased_name_holds (name_hash, held_until)
  VALUES (sha256(convert_to(lower(v_exp), 'UTF8')), now() - interval '1 day');
  IF NOT behavior.name_is_available(v_exp) THEN
    RAISE EXCEPTION 'an expired hashed hold still makes a name unavailable';
  END IF;
  DELETE FROM behavior.erased_name_holds WHERE name_hash = sha256(convert_to(lower(v_exp), 'UTF8'));
  GET DIAGNOSTICS v_n = ROW_COUNT;
  IF v_n <> 1 THEN RAISE EXCEPTION 'expired-hold fixture cleanup removed % row(s) (want 1)', v_n; END IF;

  -- An account with no pseudonym: false, and nothing written.
  IF id_vault.erase_account_pseudonym(gen_random_uuid()) THEN
    RAISE EXCEPTION 'erase_account_pseudonym returned true for an account with no pseudonym';
  END IF;

  -- Remove the fixture holds, then show the test can tell: with them gone both names are free again,
  -- so the "not available" above came from the hashed holds and nothing else.
  DELETE FROM behavior.erased_name_holds
   WHERE name_hash IN (sha256(convert_to(lower(v_cur), 'UTF8')), sha256(convert_to(lower(v_old), 'UTF8')));
  GET DIAGNOSTICS v_n = ROW_COUNT;
  IF v_n <> 2 THEN RAISE EXCEPTION 'fixture cleanup removed % hashed hold(s) (want 2)', v_n; END IF;
  IF NOT behavior.name_is_available(v_cur) OR NOT behavior.name_is_available(v_old) THEN
    RAISE EXCEPTION 'control: a fixture name is still unavailable after its hashed hold was removed';
  END IF;

  -- CA_0449's checks, re-run with the new table in the schema.
  SELECT count(*) INTO v_n FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
   WHERE n.nspname = 'behavior' AND c.relkind = 'r' AND NOT c.relrowsecurity;
  IF v_n <> 0 THEN RAISE EXCEPTION '% behavior table(s) without RLS', v_n; END IF;
  SELECT count(*) INTO v_n FROM information_schema.role_table_grants
   WHERE table_schema = 'behavior' AND grantee IN ('PUBLIC', 'anon', 'authenticated', 'ev_api');
  IF v_n <> 0 THEN RAISE EXCEPTION 'unexpected table grants in behavior: %', v_n; END IF;
  SELECT count(*) INTO v_n FROM information_schema.columns
   WHERE table_schema = 'behavior' AND (column_name ~* '(user|account)');
  IF v_n <> 0 THEN RAISE EXCEPTION 'behavior must hold no account column (D9); found %', v_n; END IF;

  -- Function access: ev_api may call the account-level eraser only; anon/authenticated call none of the three.
  IF NOT has_function_privilege('ev_api', 'id_vault.erase_account_pseudonym(uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'ev_api needs EXECUTE on id_vault.erase_account_pseudonym';
  END IF;
  IF has_function_privilege('ev_api', 'behavior.erase_pseudonym(uuid)', 'EXECUTE')
     OR has_function_privilege('ev_api', 'behavior.name_is_held(text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'ev_api must not execute behavior.erase_pseudonym or behavior.name_is_held';
  END IF;
  FOREACH f IN ARRAY ARRAY[
    'id_vault.erase_account_pseudonym(uuid)', 'behavior.erase_pseudonym(uuid)', 'behavior.name_is_held(text)'] LOOP
    IF has_function_privilege('anon', f, 'EXECUTE') OR has_function_privilege('authenticated', f, 'EXECUTE') THEN
      RAISE EXCEPTION 'anon/authenticated must not execute %', f;
    END IF;
  END LOOP;
  -- The three replaced functions keep their CA_0449/CA_0451 grants.
  FOREACH f IN ARRAY ARRAY[
    'behavior.name_is_available(text)', 'behavior.create_pseudonym(uuid, text, text)',
    'behavior.change_pseudonym(uuid, text, text, text, text)'] LOOP
    IF NOT has_function_privilege('ev_api', f, 'EXECUTE') THEN RAISE EXCEPTION 'ev_api needs EXECUTE on %', f; END IF;
    IF has_function_privilege('anon', f, 'EXECUTE') OR has_function_privilege('authenticated', f, 'EXECUTE') THEN
      RAISE EXCEPTION 'anon/authenticated must not execute %', f;
    END IF;
  END LOOP;
END $$;

COMMIT;
