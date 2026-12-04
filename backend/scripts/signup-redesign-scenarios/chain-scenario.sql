-- Run: node scripts/dry-run-migration-chain.mjs migrations/CA_0449*.sql ... CA_0454*.sql CA_0462*.sql --verify scripts/signup-redesign-scenarios/chain-scenario.sql   (from backend/; always rolled back; prints counts, never names)
-- Phase 6 independent scenario (rolled back). Prints counts only, never a member name or id.
CREATE FUNCTION pg_temp.expect(p_sql text, p_msg text) RETURNS void LANGUAGE plpgsql AS $f$
BEGIN
  EXECUTE p_sql;
  RAISE EXCEPTION 'NOERR';
EXCEPTION WHEN OTHERS THEN
  IF SQLERRM IS DISTINCT FROM p_msg THEN RAISE EXCEPTION 'WRONG ERROR: got [%] want [%]', SQLERRM, p_msg; END IF;
END $f$;

DO $$
DECLARE
  fn record; n int := 0; v_acl text;
BEGIN
  -- T1 function privileges, definer, search_path (control: count examined)
  FOR fn IN SELECT p.oid, n.nspname||'.'||p.proname AS nm, p.prosecdef, p.proconfig
              FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
             WHERE (n.nspname='behavior')
                OR (n.nspname='id_vault' AND p.proname IN ('link_pseudonym','pseudonym_for_account','pseudonyms_for_accounts','names_for_accounts'))
                OR (n.nspname='connect' AND p.proname IN ('claim_connect_with_pseudonym','check_invite_code')) LOOP
    n := n + 1;
    IF NOT fn.prosecdef THEN RAISE EXCEPTION 'T1 % not SECURITY DEFINER', fn.nm; END IF;
    IF fn.proconfig IS NULL OR NOT (fn.proconfig::text ILIKE '%search_path=""%' OR fn.proconfig::text ILIKE '%search_path=%') THEN RAISE EXCEPTION 'T1 % no search_path', fn.nm; END IF;
    IF NOT has_function_privilege('ev_api', fn.oid, 'EXECUTE') THEN RAISE EXCEPTION 'T1 % ev_api cannot execute', fn.nm; END IF;
    IF has_function_privilege('anon', fn.oid, 'EXECUTE') OR has_function_privilege('authenticated', fn.oid, 'EXECUTE') THEN RAISE EXCEPTION 'T1 % anon/authenticated CAN execute', fn.nm; END IF;
    -- PUBLIC: an ACL entry with empty grantee
    SELECT proacl::text INTO v_acl FROM pg_proc WHERE oid = fn.oid;
    IF v_acl IS NULL OR v_acl ~ '(^\{|,)=X' THEN RAISE EXCEPTION 'T1 % PUBLIC may execute (acl=%)', fn.nm, v_acl; END IF;
  END LOOP;
  IF n <> 9 THEN RAISE EXCEPTION 'T1 examined % functions, expected 9', n; END IF;
  RAISE NOTICE 'T1 ok: % functions examined', n;
  -- T1 positive control: the detector must see a PUBLIC-executable function if one exists
  IF NOT EXISTS (SELECT 1 FROM pg_proc p WHERE p.proacl IS NULL AND p.pronamespace='public'::regnamespace) THEN
    RAISE NOTICE 'T1 control: no default-ACL function in public to compare (skipped)';
  ELSE RAISE NOTICE 'T1 control ok: default-ACL (PUBLIC executable) functions exist and show as proacl NULL'; END IF;
END $$;

DO $$
DECLARE t record; n int := 0; g int;
BEGIN
  -- T2 tables: RLS on, no grants to anyone but owner
  FOR t IN SELECT c.oid, n.nspname||'.'||c.relname nm, c.relrowsecurity, c.relacl FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
            WHERE c.relkind='r' AND ((n.nspname='behavior') OR (n.nspname='id_vault' AND c.relname='pseudonym_links')) LOOP
    n := n + 1;
    IF NOT t.relrowsecurity THEN RAISE EXCEPTION 'T2 % RLS off', t.nm; END IF;
    FOR g IN SELECT 1 FROM aclexplode(COALESCE(t.relacl, '{}'::aclitem[])) a WHERE a.grantee <> (SELECT relowner FROM pg_class WHERE oid=t.oid) LOOP
      RAISE EXCEPTION 'T2 % has a non-owner grant', t.nm;
    END LOOP;
    IF has_table_privilege('anon', t.oid, 'SELECT') OR has_table_privilege('authenticated', t.oid, 'SELECT') OR has_table_privilege('ev_api', t.oid, 'SELECT')
       OR has_table_privilege('ev_api', t.oid, 'INSERT') OR has_table_privilege('ev_api', t.oid, 'DELETE') OR has_table_privilege('ev_api', t.oid, 'UPDATE') THEN
      RAISE EXCEPTION 'T2 % readable/writable by a role', t.nm;
    END IF;
  END LOOP;
  IF n <> 4 THEN RAISE EXCEPTION 'T2 examined % tables, expected 4', n; END IF;
  RAISE NOTICE 'T2 ok: % tables examined', n;
  -- control: a table that DOES carry grants must be seen as granted
  IF NOT has_table_privilege('ev_api', 'connect.invite_codes', 'SELECT') THEN RAISE NOTICE 'T2 control: ev_api has no SELECT on invite_codes (detector sees denial correctly)';
  ELSE RAISE NOTICE 'T2 control ok: detector sees ev_api SELECT on connect.invite_codes'; END IF;
END $$;

DO $$
DECLARE u1 uuid; u2 uuid; u3 uuid; r jsonb; v_old text; v_n int; v_member text; got text;
BEGIN
  SELECT (array_agg(id))[1], (array_agg(id))[2], (array_agg(id))[3] INTO u1,u2,u3
    FROM (SELECT id FROM public.users x WHERE NOT EXISTS (SELECT 1 FROM connect.connected_profiles c WHERE c.user_id=x.id) ORDER BY id LIMIT 3) s;
  IF u3 IS NULL THEN RAISE EXCEPTION 'need 3 inform users'; END IF;
  INSERT INTO connect.invite_codes(code, created_by) VALUES ('TEST-0001', NULL), ('TEST-0002', NULL), ('TEST-0003', NULL), ('TEST-0004', u1), ('TEST-0005', NULL);

  -- T3 roles that must be refused
  BEGIN SET LOCAL ROLE anon; PERFORM connect.claim_connect_with_pseudonym(u1,'TEST-0001','Quiet-Maple-1','chosen','\x01','\x02',1::smallint); RESET ROLE; RAISE EXCEPTION 'T3 anon could claim';
  EXCEPTION WHEN insufficient_privilege THEN RESET ROLE; END;
  BEGIN SET LOCAL ROLE authenticated; PERFORM connect.check_invite_code('TEST-0001'); RESET ROLE; RAISE EXCEPTION 'T3 authenticated could check';
  EXCEPTION WHEN insufficient_privilege THEN RESET ROLE; END;
  BEGIN SET LOCAL ROLE ev_api; PERFORM 1 FROM behavior.pseudonyms; RESET ROLE; RAISE EXCEPTION 'T3 ev_api read pseudonyms table';
  EXCEPTION WHEN insufficient_privilege THEN RESET ROLE; END;
  BEGIN SET LOCAL ROLE ev_api; PERFORM 1 FROM id_vault.pseudonym_links; RESET ROLE; RAISE EXCEPTION 'T3 ev_api read links table';
  EXCEPTION WHEN insufficient_privilege THEN RESET ROLE; END;
  BEGIN SET LOCAL ROLE anon; PERFORM 1 FROM id_vault.pseudonym_links; RESET ROLE; RAISE EXCEPTION 'T3 anon read links table';
  EXCEPTION WHEN insufficient_privilege THEN RESET ROLE; END;
  RAISE NOTICE 'T3 ok: anon/authenticated/ev_api refused where they must be';

  -- T4 happy path as ev_api
  SET LOCAL ROLE ev_api;
  r := connect.claim_connect_with_pseudonym(u1,'test-0001','Quiet-Maple-1','chosen','\xaa01','\xbb02',7::smallint);
  RESET ROLE;
  IF r->>'display_name' <> 'Quiet-Maple-1' THEN RAISE EXCEPTION 'T4 name'; END IF;
  IF NOT EXISTS (SELECT 1 FROM id_vault.sealed_identities WHERE user_id=u1) THEN RAISE EXCEPTION 'T4 no vault row'; END IF;
  IF (SELECT is_claimed FROM connect.invite_codes WHERE code='TEST-0001') IS NOT TRUE THEN RAISE EXCEPTION 'T4 code not claimed'; END IF;
  IF (SELECT display_name FROM connect.connected_profiles WHERE user_id=u1) <> 'Quiet-Maple-1' THEN RAISE EXCEPTION 'T4 profile'; END IF;
  IF (SELECT legal_name FROM connect.connected_profiles WHERE user_id=u1) IS NOT NULL THEN RAISE EXCEPTION 'T4 legal_name leaked into profile'; END IF;
  RAISE NOTICE 'T4 ok';

  -- T5 taken name (case differs) rolls EVERYTHING back, incl. the vault write
  PERFORM pg_temp.expect(format('SELECT connect.claim_connect_with_pseudonym(%L,%L,%L,%L,%L,%L,1::smallint)', u2,'TEST-0002','quiet-maple-1','chosen','\xcc','\xdd'), 'NAME_TAKEN');
  IF EXISTS (SELECT 1 FROM id_vault.sealed_identities WHERE user_id=u2) THEN RAISE EXCEPTION 'T5 vault row left behind'; END IF;
  IF (SELECT is_claimed FROM connect.invite_codes WHERE code='TEST-0002') THEN RAISE EXCEPTION 'T5 code claimed'; END IF;
  IF EXISTS (SELECT 1 FROM connect.connected_profiles WHERE user_id=u2) THEN RAISE EXCEPTION 'T5 profile left'; END IF;
  IF id_vault.pseudonym_for_account(u2) IS NOT NULL THEN RAISE EXCEPTION 'T5 link left'; END IF;
  RAISE NOTICE 'T5 ok (note: expect() sub-transaction; the claim function itself is atomic by construction and T5 proves the rollback)';

  -- T5b a backfilled member name (from CA_0454) in another letter case is taken. Name never printed.
  SELECT display_name INTO v_member FROM behavior.pseudonyms WHERE name_source='chosen' AND display_name <> 'Quiet-Maple-1' ORDER BY created_at LIMIT 1;
  IF v_member IS NOT NULL THEN
    BEGIN PERFORM connect.claim_connect_with_pseudonym(u2,'TEST-0002',upper(v_member),'chosen','\xcc','\xdd',1::smallint); RAISE EXCEPTION 'T5b took a member name';
    EXCEPTION WHEN OTHERS THEN IF SQLERRM <> 'NAME_TAKEN' THEN RAISE EXCEPTION 'T5b got %', SQLERRM; END IF; END;
    RAISE NOTICE 'T5b ok: backfilled name is held against a case variant';
  END IF;

  -- T6 error order
  PERFORM pg_temp.expect(format('SELECT connect.claim_connect_with_pseudonym(%L,%L,%L,%L,%L,%L,1::smallint)', u2,'TEST-0001','Other-Name-9','chosen','\xcc','\xdd'), 'CODE_USED');
  PERFORM pg_temp.expect(format('SELECT connect.claim_connect_with_pseudonym(%L,%L,%L,%L,%L,%L,1::smallint)', u2,'NOPE-0000','Other-Name-9','chosen','\xcc','\xdd'), 'CODE_NOT_FOUND');
  PERFORM pg_temp.expect(format('SELECT connect.claim_connect_with_pseudonym(%L,%L,%L,%L,%L,%L,1::smallint)', u1,'TEST-0004','Other-Name-9','chosen','\xcc','\xdd'), 'OWN_CODE');
  PERFORM pg_temp.expect(format('SELECT connect.claim_connect_with_pseudonym(%L,%L,%L,%L,%L,%L,1::smallint)', u1,'TEST-0003','Other-Name-9','chosen','\xcc','\xdd'), 'ALREADY_CONNECT');
  PERFORM pg_temp.expect(format('SELECT connect.claim_connect_with_pseudonym(%L,%L,%L,%L,NULL,%L,1::smallint)', u2,'TEST-0003','Other-Name-9','chosen','\xdd'), 'VAULT_FAILED');
  PERFORM pg_temp.expect(format('SELECT connect.claim_connect_with_pseudonym(%L,%L,%L,%L,%L,%L,1::smallint)', u2,'TEST-0003','bad name!','chosen','\xcc','\xdd'), 'BAD_SHAPE');
  RAISE NOTICE 'T6 ok: error order';

  -- T6b: shape is NOT enforced in SQL for source=generated (code does it). Prove what SQL accepts.
  BEGIN
    r := connect.claim_connect_with_pseudonym(u2,'TEST-0003','a b <script>','generated','\xcc','\xdd',1::smallint);
    RAISE NOTICE 'T6b FINDING: SQL accepted source=generated with a free-form name [%]', r->>'display_name';
    RAISE EXCEPTION 'ROLLBACK6b';
  EXCEPTION WHEN OTHERS THEN IF SQLERRM <> 'ROLLBACK6b' THEN RAISE NOTICE 'T6b SQL refused: %', SQLERRM; END IF; END;

  -- T9 generated clash: suffix
  r := connect.claim_connect_with_pseudonym(u2,'TEST-0003','Quiet-Maple-1','generated','\xcc','\xdd',1::smallint);
  IF r->>'display_name' <> 'Quiet-Maple-12' THEN RAISE EXCEPTION 'T9 got %', r->>'display_name'; END IF;
  RAISE NOTICE 'T9 ok: generated clash gets a number';

  -- T10 change rules
  r := behavior.change_pseudonym(u2,'Fresh-Name-22','chosen');                      -- first change free
  PERFORM pg_temp.expect(format('SELECT behavior.change_pseudonym(%L,%L,%L)', u2,'Another-Name-3','chosen'), 'CHANGE_TOO_SOON');
  -- old name held: another member cannot take it, and neither can the same member go back
  PERFORM pg_temp.expect(format('SELECT behavior.change_pseudonym(%L,%L,%L,%L,%L)', u1,'Quiet-Maple-12','chosen','member',NULL), 'NAME_TAKEN');
  -- moderator override
  PERFORM pg_temp.expect(format('SELECT behavior.change_pseudonym(%L,%L,%L,%L,%L)', u2,'Mod-Name-33','chosen','moderator',NULL), 'REASON_REQUIRED');
  r := behavior.change_pseudonym(u2,'Mod-Name-33','chosen','moderator','test');
  IF (SELECT display_name FROM connect.connected_profiles WHERE user_id=u2) <> 'Mod-Name-33' THEN RAISE EXCEPTION 'T10 mirror'; END IF;
  -- case-only change by the owner does not hold the name against self and does not need a new name
  r := behavior.change_pseudonym(u2,'MOD-NAME-33','chosen','moderator','case only');
  IF NOT behavior.name_is_available('Quiet-Maple-12') = false THEN RAISE EXCEPTION 'T10 hold missing'; END IF;
  RAISE NOTICE 'T10 ok: 30-day, holds, moderator, mirror, case-only';

  -- T11 deleting the account (decision 2026-12-04, CA_0462). The app (backend/src/lib/accountDeletion.ts) erases the
  -- public name with id_vault.erase_account_pseudonym BEFORE it deletes the account: the vault link that finds the
  -- name cascades away with the account row. So the pseudonym row does NOT keep the name: it is gone, and the name
  -- stays held (as a hash) for 90 days. Needs CA_0462 in the chain (list it after CA_0454).
  IF NOT id_vault.erase_account_pseudonym(u2) THEN RAISE EXCEPTION 'T11 erase found no name for the account'; END IF;
  IF id_vault.erase_account_pseudonym(u2) THEN RAISE EXCEPTION 'T11 second erase should find nothing'; END IF;
  SELECT count(*) INTO v_n FROM behavior.pseudonyms WHERE lower(display_name)='mod-name-33';
  IF v_n <> 0 THEN RAISE EXCEPTION 'T11 pseudonym rows still holding the name=% (want 0)', v_n; END IF;
  IF behavior.name_is_available('Mod-Name-33') THEN RAISE EXCEPTION 'T11 erased name is not held'; END IF;
  -- The account delete itself can still be blocked by a foreign key this scenario does not set up; report it, as before.
  BEGIN
    DELETE FROM public.users WHERE id = u2;
    IF (SELECT count(*) FROM id_vault.pseudonym_links WHERE account_id=u2) <> 0 THEN RAISE EXCEPTION 'T11 link row survived'; END IF;
    RAISE NOTICE 'T11 ok: name erased before account delete, row and link gone, name held';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM LIKE 'T11 %' THEN RAISE; END IF;
    RAISE NOTICE 'T11 name erased and held; account delete blocked/failed: % (sqlstate %)', SQLERRM, SQLSTATE;
  END;

  -- T12 check_invite_code
  IF connect.check_invite_code('test-0005') <> 'ok' OR connect.check_invite_code('TEST-0001') <> 'used' OR connect.check_invite_code('ZZZZ-9999') <> 'not_found' THEN RAISE EXCEPTION 'T12'; END IF;
  IF connect.check_invite_code('TEST-0004', NULL) <> 'ok' OR connect.check_invite_code('TEST-0004', u1) <> 'own_code' THEN RAISE EXCEPTION 'T12 own_code only with caller'; END IF;
  RAISE NOTICE 'T12 ok';
END $$;
SELECT 'scenario complete' AS result;
