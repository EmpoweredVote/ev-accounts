-- Run with CA_0449..CA_0453 (not 0454). Proves a failure AFTER the vault write rolls the vault write back too.
CREATE FUNCTION pg_temp.boom() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'LATE_FAILURE'; END $$;
DO $$
DECLARE u uuid; seen text := 'none';
BEGIN
  SELECT id INTO u FROM public.users x WHERE NOT EXISTS (SELECT 1 FROM connect.connected_profiles c WHERE c.user_id=x.id) LIMIT 1;
  INSERT INTO connect.invite_codes(code) VALUES ('LATE-0001');
  -- control first: the trigger is present and fires
  CREATE TRIGGER boom BEFORE INSERT ON connect.connected_profiles FOR EACH ROW EXECUTE FUNCTION pg_temp.boom();
  BEGIN
    PERFORM connect.claim_connect_with_pseudonym(u,'LATE-0001','Late-Fail-77','chosen','\x01','\x02',1::smallint);
  EXCEPTION WHEN OTHERS THEN seen := SQLERRM; END;
  IF seen <> 'LATE_FAILURE' THEN RAISE EXCEPTION 'tamper not applied or wrong error: %', seen; END IF;
  -- the failure came AFTER pseudonym + vault seal + code claim in the function. Nothing may remain.
  IF EXISTS (SELECT 1 FROM id_vault.sealed_identities WHERE user_id=u) THEN RAISE EXCEPTION 'VAULT ROW LEFT'; END IF;
  IF (SELECT is_claimed FROM connect.invite_codes WHERE code='LATE-0001') THEN RAISE EXCEPTION 'CODE CLAIMED'; END IF;
  IF id_vault.pseudonym_for_account(u) IS NOT NULL OR NOT behavior.name_is_available('Late-Fail-77') = true THEN RAISE EXCEPTION 'PSEUDONYM LEFT'; END IF;
  RAISE NOTICE 'late failure after vault write: everything rolled back';
END $$;
