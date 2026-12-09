-- CA_0677_wi_rodriguez_mason_openstates_legiscan_ids.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08 (bill-history 4x WI follow-ups
-- item 5, combined follow-ups run, worker B7).
--
-- =============================================================================
-- CA_0677: Open States AND LegiScan person ids for two former Wisconsin representatives who now hold an office we track
-- =============================================================================
-- WHY: "a record follows the official" (ADR 0010 § 5). WI 2017-2021 are `openstates+legiscan`: Open States gives their
-- sponsorships, and the LegiScan datasets on disk give their member votes (Open States' WI votes carry no person id). Both
-- were skipped as not held. One file gives both ids (CA_0647 pattern). Never by name alone: each row names the official page
-- that ties the office we hold to the Assembly seat, and the seat agrees with both records. Pages saved with sha256 in
-- .planning/research/bill-history/followups/wi/pages/INDEX.txt.
--
--   Sara Rodriguez (5f79c703-135e-4292-8198-bf113358a8d9, Wisconsin Lieutenant Governor)
--     Open States ocd-person/827a69f2-8b85-4a72-ac01-14be2c08aa6c "Sara Rodriguez" (website legis.wisconsin.gov/assembly/13/rodriguez).
--     LegiScan 21999 "Sara Rodriguez", Rep HD-013 (WI 2021, 2021S1 datasets on disk): 276 member votes, 431 sponsorships.
--     https://evers.wi.gov/ltgov/Pages/About_LG.aspx (read 2026-12-08 in a browser; ltgov.wi.gov redirects there): "Before her
--     election, she served in the Wisconsin State Assembly, representing Assembly District 13".
--   Cory Mason (6cd02c2b-6bca-4b74-9703-0917872bf3f7, Mayor, City of Racine)
--     Open States ocd-person/b58e5901-e3b6-49e1-869c-2849757ff889 "Cory Mason" (photo docs.legis.wisconsin.gov/2017/legislators/assembly).
--     LegiScan 3808 "Cory Mason", Rep HD-066 (WI 2017, a17, j17 datasets on disk): 197 member votes, 242 sponsorships.
--     Assembly Journal 2017-11-17 (docs.legis.wisconsin.gov/document/journals/2017/hist79664, read 2026-12-08): his letter to the
--     Governor resigning from the Assembly effective 2018-01-15, "The citizens of Racine have done me the honor of electing me
--     the Mayor of the City of Racine", signed "CORY MASON State Representative 66th Assembly District"; Executive Order 264 in
--     the same journal (hist78151). The city's page (cityofracinewi.gov/505/Mayor) names him the sitting mayor.
--   Not linked: Thomas Weatherston (Racine County Supervisor District 17). The county's page
--   (racinecounty.gov/.../thomas-weatherston-district-17, read 2026-12-08) states no Assembly service, and no official page
--   read ties the supervisor to Rep. Thomas Weatherston (AD-62, to 2019). Same name and county only: refused.
--   Neither politician holds an openstates or legiscan row today, and none of the four ids is held by anyone (read 2026-12-08).
--
-- WHAT THIS DOES: inserts 4 rows (2 'openstates', 2 'legiscan'; match_method 'manual'). Overwrites nothing (OLD VALUES: none).
--   Idempotent: a re-run inserts 0 and the gate passes.
-- GATE: PRE — each politician exists with the expected name and holds no row of either type except this file's; each id is
--   held by no one but this file. POST — the 4 rows present, 'manual', tagged; exactly 4 map rows carry the tag.
-- AFTER: openstates-import.ts --only-people (WI 2017-2021 sessions) and legiscan-supplement.ts --no-chamber re-runs.
--
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0677_wi_rodriguez_mason_openstates_legiscan_ids.sql
-- =============================================================================

BEGIN;

DO $$
DECLARE v_name text; v_bad text;
BEGIN
  SELECT full_name INTO v_name FROM essentials.politicians WHERE id = '5f79c703-135e-4292-8198-bf113358a8d9';
  IF v_name IS DISTINCT FROM 'Sara Rodriguez' THEN RAISE EXCEPTION 'CA_0677 PRE: politician 5f79c703 is %, expected Sara Rodriguez', coalesce(v_name, 'missing'); END IF;
  SELECT full_name INTO v_name FROM essentials.politicians WHERE id = '6cd02c2b-6bca-4b74-9703-0917872bf3f7';
  IF v_name IS DISTINCT FROM 'Cory Mason' THEN RAISE EXCEPTION 'CA_0677 PRE: politician 6cd02c2b is %, expected Cory Mason', coalesce(v_name, 'missing'); END IF;

  SELECT string_agg(m.id_type || ' ' || m.id_value || ' -> ' || m.politician_id || ' (' || m.match_method || ')', '; ') INTO v_bad
    FROM essentials.legislative_politician_id_map m
   WHERE ((m.id_type = 'openstates' AND m.id_value IN ('ocd-person/827a69f2-8b85-4a72-ac01-14be2c08aa6c', 'ocd-person/b58e5901-e3b6-49e1-869c-2849757ff889'))
       OR (m.id_type = 'legiscan' AND m.id_value IN ('21999', '3808'))
       OR (m.id_type IN ('openstates', 'legiscan') AND m.politician_id IN ('5f79c703-135e-4292-8198-bf113358a8d9', '6cd02c2b-6bca-4b74-9703-0917872bf3f7')))
     AND NOT (m.match_method = 'manual' AND m.source LIKE '%(CA_0677)');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0677 PRE: id or person already held: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (politician_id, id_type, id_value, match_method, source, verified_at)
VALUES
  ('5f79c703-135e-4292-8198-bf113358a8d9', 'openstates', 'ocd-person/827a69f2-8b85-4a72-ac01-14be2c08aa6c', 'manual',
   'manual: WI Open States record "Sara Rodriguez" (Assembly 13) checked 2026-12-08 against https://evers.wi.gov/ltgov/Pages/About_LG.aspx ("she served in the Wisconsin State Assembly, representing Assembly District 13"); bill-history 4x WI follow-ups (CA_0677)',
   now()),
  ('5f79c703-135e-4292-8198-bf113358a8d9', 'legiscan', '21999', 'manual',
   'manual: WI LegiScan person 21999 "Sara Rodriguez" (Rep HD-013) checked 2026-12-08 against https://evers.wi.gov/ltgov/Pages/About_LG.aspx ("she served in the Wisconsin State Assembly, representing Assembly District 13"); bill-history 4x WI follow-ups (CA_0677)',
   now()),
  ('6cd02c2b-6bca-4b74-9703-0917872bf3f7', 'openstates', 'ocd-person/b58e5901-e3b6-49e1-869c-2849757ff889', 'manual',
   'manual: WI Open States record "Cory Mason" (Assembly 66) checked 2026-12-08 against the Assembly Journal 2017-11-17, https://docs.legis.wisconsin.gov/document/journals/2017/hist79664 (resignation letter: elected "Mayor of the City of Racine", signed State Representative 66th Assembly District); bill-history 4x WI follow-ups (CA_0677)',
   now()),
  ('6cd02c2b-6bca-4b74-9703-0917872bf3f7', 'legiscan', '3808', 'manual',
   'manual: WI LegiScan person 3808 "Cory Mason" (Rep HD-066) checked 2026-12-08 against the Assembly Journal 2017-11-17, https://docs.legis.wisconsin.gov/document/journals/2017/hist79664 (resignation letter: elected "Mayor of the City of Racine", signed State Representative 66th Assembly District); bill-history 4x WI follow-ups (CA_0677)',
   now())
ON CONFLICT (id_type, id_value) DO NOTHING;

DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map
   WHERE match_method = 'manual' AND source LIKE '%(CA_0677)'
     AND ((politician_id = '5f79c703-135e-4292-8198-bf113358a8d9' AND id_type = 'openstates' AND id_value = 'ocd-person/827a69f2-8b85-4a72-ac01-14be2c08aa6c')
       OR (politician_id = '5f79c703-135e-4292-8198-bf113358a8d9' AND id_type = 'legiscan' AND id_value = '21999')
       OR (politician_id = '6cd02c2b-6bca-4b74-9703-0917872bf3f7' AND id_type = 'openstates' AND id_value = 'ocd-person/b58e5901-e3b6-49e1-869c-2849757ff889')
       OR (politician_id = '6cd02c2b-6bca-4b74-9703-0917872bf3f7' AND id_type = 'legiscan' AND id_value = '3808'));
  IF v_n <> 4 THEN RAISE EXCEPTION 'CA_0677 POST: % of 4 rows present', v_n; END IF;
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map WHERE source LIKE '%(CA_0677)';
  IF v_n <> 4 THEN RAISE EXCEPTION 'CA_0677 POST: % map rows carry the CA_0677 tag, expected 4', v_n; END IF;
  RAISE NOTICE 'CA_0677 OK: Rodriguez and Mason hold their Open States and LegiScan ids (manual)';
END $$;

COMMIT;
