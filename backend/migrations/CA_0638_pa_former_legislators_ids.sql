-- CA_0638_pa_former_legislators_ids.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08 (bill-history 4.x PA, p4 run W7).
--
-- =============================================================================
-- CA_0638: manual Open States person ids for four former Pennsylvania legislators who now sit in the U.S. House
-- =============================================================================
-- WHY: "a record follows the official" (ADR 0010 § 5, amendment 2026-12-05). The PA backfill (Open States 2017-2022 and
-- 2023-2024S1, bill-history 4.x PA) skips former members we do not hold. These four hold an office we track, and their
-- office's own page states their legislative service. Never by name alone: each row names the page read (saved with sha256
-- in .planning/research/bill-history/4-pa/pages/).
--
--   Madeleine Dean (bf942e86-fe8c-496f-9a36-212e9f9403e3, U.S. Representative, bioguide D000631)
--     Open States ocd-person/ad0edc6b-be65-40c9-93bd-d71925460165 "Madeleine Dean" (House 153, to 2018-12-31).
--     https://dean.house.gov/about (read 2026-12-08): "before winning a special election to the Pennsylvania State House in 2012". 0 votes (2017-2018 votes carry no person id), 583 sponsorships in 2017-2018 (dry run).
--   Ryan Mackenzie (38f9fb6c-b2de-4a79-a9fa-82f400a6a6f2, U.S. Representative, bioguide M001230)
--     Open States ocd-person/7c9d9526-f375-446d-afd5-e2601c585f9a "Ryan Mackenzie" (House 134 then 187, to 2024-12-01).
--     https://mackenzie.house.gov/about (read 2026-12-08): "Ryan served as a Member of the Pennsylvania House of Representatives from 2012-2024". 1,188 votes, 1,353 sponsorships in 2017-2022 and 2023-2024S1 (dry run).
--   Guy Reschenthaler (6840c7e6-2169-43a4-8490-1e73c8704cbd, U.S. Representative, bioguide R000610)
--     Open States ocd-person/a73761e3-9242-4809-a9b9-aeb5c728cb52 "Guy Reschenthaler" (Senate 37, to 2019-01-03).
--     https://reschenthaler.house.gov/about (read 2026-12-08): "in 2015, he was elected to serve in Pennsylvania's State Senate". 0 votes (no person id), 541 sponsorships in 2017-2018 (dry run).
--   Summer L. Lee (117883ff-7a9a-42cb-b42b-82223f1d618d, U.S. Representative, bioguide L000602)
--     Open States ocd-person/67abfeb8-5be8-4377-837c-6af5bd4c0f93 "Summer L. Lee" (House 34, to 2022-12-07).
--     https://summerlee.house.gov/about (read 2026-12-08): "Congresswoman Lee served in the Pennsylvania State House since 2019". 1,178 votes, 591 sponsorships in 2019-2022 (dry run).
--   Not linked: Austin Davis (Lieutenant Governor; House 35 to 2022-12-07, 1,178 votes): no pa.gov page found. "Boyle" in the
--   2021-2022 House is Rep. Kevin Boyle (Open States 1acc497e), not U.S. Rep. Brendan Boyle: a namesake, refused. Follow-up
--   4x-pa-followups.
--   None of the four holds an Open States id today, and none of the ids is held by anyone (read 2026-12-08).
--
-- WHAT THIS DOES: inserts 4 rows (id_type 'openstates', match_method 'manual'). Overwrites nothing (OLD VALUES: none).
--   Idempotent: a re-run inserts 0 and the gate passes.
-- GATE: PRE — each politician holds the U.S. Representative office with the expected name; each id is held by no one (or by
--   this file on a re-run). POST — the 4 rows present, 'manual', tagged; exactly 4 map rows carry the tag.
--
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0638_pa_former_legislators_ids.sql
-- =============================================================================

BEGIN;

DO $$
DECLARE v_name text; v_bad text;
BEGIN
  SELECT p.full_name INTO v_name FROM essentials.politicians p JOIN essentials.office_current_holder och ON och.politician_id = p.id
    JOIN essentials.offices o ON o.id = och.office_id WHERE p.id = 'bf942e86-fe8c-496f-9a36-212e9f9403e3' AND o.title = 'U.S. Representative';
  IF v_name IS NULL OR v_name NOT LIKE '%Dean%' THEN RAISE EXCEPTION 'CA_0638 PRE: politician bf942e86 is %, expected U.S. Rep. Madeleine Dean', coalesce(v_name, 'missing'); END IF;
  SELECT p.full_name INTO v_name FROM essentials.politicians p JOIN essentials.office_current_holder och ON och.politician_id = p.id
    JOIN essentials.offices o ON o.id = och.office_id WHERE p.id = '38f9fb6c-b2de-4a79-a9fa-82f400a6a6f2' AND o.title = 'U.S. Representative';
  IF v_name IS NULL OR v_name NOT LIKE '%Mackenzie%' THEN RAISE EXCEPTION 'CA_0638 PRE: politician 38f9fb6c is %, expected U.S. Rep. Ryan Mackenzie', coalesce(v_name, 'missing'); END IF;
  SELECT p.full_name INTO v_name FROM essentials.politicians p JOIN essentials.office_current_holder och ON och.politician_id = p.id
    JOIN essentials.offices o ON o.id = och.office_id WHERE p.id = '6840c7e6-2169-43a4-8490-1e73c8704cbd' AND o.title = 'U.S. Representative';
  IF v_name IS NULL OR v_name NOT LIKE '%Reschenthaler%' THEN RAISE EXCEPTION 'CA_0638 PRE: politician 6840c7e6 is %, expected U.S. Rep. Guy Reschenthaler', coalesce(v_name, 'missing'); END IF;
  SELECT p.full_name INTO v_name FROM essentials.politicians p JOIN essentials.office_current_holder och ON och.politician_id = p.id
    JOIN essentials.offices o ON o.id = och.office_id WHERE p.id = '117883ff-7a9a-42cb-b42b-82223f1d618d' AND o.title = 'U.S. Representative';
  IF v_name IS NULL OR v_name NOT LIKE '%Summer%' THEN RAISE EXCEPTION 'CA_0638 PRE: politician 117883ff is %, expected U.S. Rep. Summer L. Lee', coalesce(v_name, 'missing'); END IF;

  SELECT string_agg(m.id_value || ' -> ' || m.politician_id || ' (' || m.match_method || ')', '; ') INTO v_bad
    FROM essentials.legislative_politician_id_map m
   WHERE m.id_type = 'openstates' AND m.id_value IN ('ocd-person/ad0edc6b-be65-40c9-93bd-d71925460165', 'ocd-person/7c9d9526-f375-446d-afd5-e2601c585f9a', 'ocd-person/a73761e3-9242-4809-a9b9-aeb5c728cb52', 'ocd-person/67abfeb8-5be8-4377-837c-6af5bd4c0f93')
     AND NOT (m.match_method = 'manual' AND m.source LIKE '%(CA_0638)');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0638 PRE: id already held: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (politician_id, id_type, id_value, match_method, source, verified_at)
VALUES
  ('bf942e86-fe8c-496f-9a36-212e9f9403e3', 'openstates', 'ocd-person/ad0edc6b-be65-40c9-93bd-d71925460165', 'manual',
   'manual: PA Open States record "Madeleine Dean" (House 153, to 2018-12-31) checked 2026-12-08 against https://dean.house.gov/about ("before winning a special election to the Pennsylvania State House in 2012"); bill-history 4.x PA (CA_0638)',
   now()),
  ('38f9fb6c-b2de-4a79-a9fa-82f400a6a6f2', 'openstates', 'ocd-person/7c9d9526-f375-446d-afd5-e2601c585f9a', 'manual',
   'manual: PA Open States record "Ryan Mackenzie" (House 134 then 187, to 2024-12-01) checked 2026-12-08 against https://mackenzie.house.gov/about ("Ryan served as a Member of the Pennsylvania House of Representatives from 2012-2024"); bill-history 4.x PA (CA_0638)',
   now()),
  ('6840c7e6-2169-43a4-8490-1e73c8704cbd', 'openstates', 'ocd-person/a73761e3-9242-4809-a9b9-aeb5c728cb52', 'manual',
   'manual: PA Open States record "Guy Reschenthaler" (Senate 37, to 2019-01-03) checked 2026-12-08 against https://reschenthaler.house.gov/about ("in 2015, he was elected to serve in Pennsylvania''s State Senate"); bill-history 4.x PA (CA_0638)',
   now()),
  ('117883ff-7a9a-42cb-b42b-82223f1d618d', 'openstates', 'ocd-person/67abfeb8-5be8-4377-837c-6af5bd4c0f93', 'manual',
   'manual: PA Open States record "Summer L. Lee" (House 34, to 2022-12-07) checked 2026-12-08 against https://summerlee.house.gov/about ("Congresswoman Lee served in the Pennsylvania State House since 2019"); bill-history 4.x PA (CA_0638)',
   now())
ON CONFLICT (id_type, id_value) DO NOTHING;

DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map
   WHERE id_type = 'openstates' AND match_method = 'manual' AND source LIKE '%(CA_0638)'
     AND ((politician_id = 'bf942e86-fe8c-496f-9a36-212e9f9403e3' AND id_value = 'ocd-person/ad0edc6b-be65-40c9-93bd-d71925460165')
       OR (politician_id = '38f9fb6c-b2de-4a79-a9fa-82f400a6a6f2' AND id_value = 'ocd-person/7c9d9526-f375-446d-afd5-e2601c585f9a')
       OR (politician_id = '6840c7e6-2169-43a4-8490-1e73c8704cbd' AND id_value = 'ocd-person/a73761e3-9242-4809-a9b9-aeb5c728cb52')
       OR (politician_id = '117883ff-7a9a-42cb-b42b-82223f1d618d' AND id_value = 'ocd-person/67abfeb8-5be8-4377-837c-6af5bd4c0f93'));
  IF v_n <> 4 THEN RAISE EXCEPTION 'CA_0638 POST: % of 4 rows present', v_n; END IF;
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map WHERE source LIKE '%(CA_0638)';
  IF v_n <> 4 THEN RAISE EXCEPTION 'CA_0638 POST: % map rows carry the CA_0638 tag, expected 4', v_n; END IF;
  RAISE NOTICE 'CA_0638 OK: Dean, Mackenzie, Reschenthaler and Summer Lee hold their Open States ids (manual)';
END $$;

COMMIT;
