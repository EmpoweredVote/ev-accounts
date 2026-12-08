-- CA_0642_pa_former_legislators_legiscan_ids.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08 (bill-history disk-gaps run, W3 PA).
--
-- =============================================================================
-- CA_0642: manual LegiScan person ids for four former Pennsylvania legislators who now sit in the U.S. House
-- =============================================================================
-- WHY: "a record follows the official" (ADR 0010 § 5). The PA LegiScan supplement from disk (2017-2022 and 2023-2024S1,
-- ADR 0010 § 3a "LegiScan supplement from disk") attaches votes only through trusted `legiscan` id-map rows; the PA dump gives
-- no person id to any 2017-2020 voter, so these four officials' votes reach them only through LegiScan. CA_0638 gave each a
-- manual Open States id from their office's own page. Here the LegiScan person of the SAME SEAT is added: never by name
-- alone. Each LegiScan record (datasets on disk PA-1424 2017-2018, PA-1648 2019-2020, PA-1817 2021-2022, PA-2045 2023
-- special) names the chamber and district of the Open States record CA_0638 linked; the pages are saved with sha256 in
-- .planning/research/bill-history/4-pa/pages/ (read 2026-12-08).
--
--   Madeleine Dean (bf942e86-fe8c-496f-9a36-212e9f9403e3, U.S. Representative)
--     LegiScan 13961 "Madeleine Dean Cunnane" (last name "Dean Cunnane", Ballotpedia Madeleine_Dean), Rep HD-153 (PA-1424);
--     Open States House 153 to 2018-12-31 (CA_0638). https://dean.house.gov/about (sha256 292cbfdf…): "special election to
--     the Pennsylvania State House in 2012". 3,323 member votes (dry run).
--   Ryan Mackenzie (38f9fb6c-b2de-4a79-a9fa-82f400a6a6f2, U.S. Representative)
--     LegiScan 13960 "Ryan E. Mackenzie", Rep HD-134 (PA-1424, PA-1648, PA-1817), HD-187 (PA-2045); Open States House 134 then
--     187 to 2024-12-01 (CA_0638). https://mackenzie.house.gov/about (sha256 52aa42e9…): "Member of the Pennsylvania House of
--     Representatives from 2012-2024". 5,994 member votes (dry run; most where Open States holds none).
--   Guy Reschenthaler (6840c7e6-2169-43a4-8490-1e73c8704cbd, U.S. Representative)
--     LegiScan 17726 "Guy Reschenthaler", Sen SD-037 (PA-1424); Open States Senate 37 to 2019-01-03 (CA_0638).
--     https://reschenthaler.house.gov/about (sha256 7226c605…): "in 2015, he was elected to serve in Pennsylvania's State
--     Senate". 864 member votes.
--   Summer L. Lee (117883ff-7a9a-42cb-b42b-82223f1d618d, U.S. Representative)
--     LegiScan 19984 "Summer L. Lee", Rep HD-034 (PA-1648, PA-1817); Open States House 34 to 2022-12-07 (CA_0638).
--     https://summerlee.house.gov/about (sha256 d6ee1949…): "served in the Pennsylvania State House since 2019". 3,710 votes.
--   Not linked: Austin Davis (LegiScan 19564, Rep HD-035; Lieutenant Governor): no official page found yet (4x-pa-followups
--   item 2). Joseph Markosek (LegiScan 364, HD-025, 2017-2018): the seat's successor is Brandon J. Markosek, another person.
--   None of the four holds a `legiscan` row today, and none of the ids is held by anyone (read 2026-12-08).
--
-- WHAT THIS DOES: inserts 4 rows (id_type 'legiscan', match_method 'manual'). Overwrites nothing (OLD VALUES: none).
--   Idempotent: a re-run inserts 0 and the gate passes.
-- GATE: PRE — each politician exists with the expected name and holds the CA_0638 Open States row; each LegiScan id is held by
--   no one (or by this file on a re-run); none of the four holds another legiscan row.
--   POST — the 4 rows present, 'manual', tagged; exactly 4 map rows carry the tag.
--
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0642_pa_former_legislators_legiscan_ids.sql
-- =============================================================================

BEGIN;

DO $$
DECLARE v_name text; v_bad text; v_n int;
BEGIN
  SELECT full_name INTO v_name FROM essentials.politicians WHERE id = 'bf942e86-fe8c-496f-9a36-212e9f9403e3';
  IF v_name IS NULL OR v_name NOT LIKE '%Dean%' THEN RAISE EXCEPTION 'CA_0642 PRE: politician bf942e86 is %, expected Madeleine Dean', coalesce(v_name, 'missing'); END IF;
  SELECT full_name INTO v_name FROM essentials.politicians WHERE id = '38f9fb6c-b2de-4a79-a9fa-82f400a6a6f2';
  IF v_name IS NULL OR v_name NOT LIKE '%Mackenzie%' THEN RAISE EXCEPTION 'CA_0642 PRE: politician 38f9fb6c is %, expected Ryan Mackenzie', coalesce(v_name, 'missing'); END IF;
  SELECT full_name INTO v_name FROM essentials.politicians WHERE id = '6840c7e6-2169-43a4-8490-1e73c8704cbd';
  IF v_name IS NULL OR v_name NOT LIKE '%Reschenthaler%' THEN RAISE EXCEPTION 'CA_0642 PRE: politician 6840c7e6 is %, expected Guy Reschenthaler', coalesce(v_name, 'missing'); END IF;
  SELECT full_name INTO v_name FROM essentials.politicians WHERE id = '117883ff-7a9a-42cb-b42b-82223f1d618d';
  IF v_name IS NULL OR v_name NOT LIKE '%Summer%Lee%' THEN RAISE EXCEPTION 'CA_0642 PRE: politician 117883ff is %, expected Summer L. Lee', coalesce(v_name, 'missing'); END IF;

  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map
   WHERE id_type = 'openstates' AND match_method = 'manual' AND source LIKE '%(CA_0638)%'
     AND politician_id IN ('bf942e86-fe8c-496f-9a36-212e9f9403e3', '38f9fb6c-b2de-4a79-a9fa-82f400a6a6f2',
                           '6840c7e6-2169-43a4-8490-1e73c8704cbd', '117883ff-7a9a-42cb-b42b-82223f1d618d');
  IF v_n <> 4 THEN RAISE EXCEPTION 'CA_0642 PRE: % of the 4 CA_0638 Open States rows present', v_n; END IF;

  SELECT string_agg(m.id_value || ' -> ' || m.politician_id || ' (' || m.match_method || ')', '; ') INTO v_bad
    FROM essentials.legislative_politician_id_map m
   WHERE m.id_type = 'legiscan'
     AND (m.id_value IN ('13961', '13960', '17726', '19984')
          OR m.politician_id IN ('bf942e86-fe8c-496f-9a36-212e9f9403e3', '38f9fb6c-b2de-4a79-a9fa-82f400a6a6f2',
                                 '6840c7e6-2169-43a4-8490-1e73c8704cbd', '117883ff-7a9a-42cb-b42b-82223f1d618d'))
     AND NOT (m.match_method = 'manual' AND m.source LIKE '%(CA_0642)');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0642 PRE: LegiScan id or person already mapped: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (politician_id, id_type, id_value, match_method, source, verified_at)
VALUES
  ('bf942e86-fe8c-496f-9a36-212e9f9403e3', 'legiscan', '13961', 'manual',
   'manual: PA LegiScan person 13961 "Madeleine Dean Cunnane" (Rep HD-153, 2017-2018 dataset) = Open States House 153 (CA_0638), checked 2026-12-08 against https://dean.house.gov/about ("special election to the Pennsylvania State House in 2012"); bill-history disk-gaps W3 (CA_0642)',
   now()),
  ('38f9fb6c-b2de-4a79-a9fa-82f400a6a6f2', 'legiscan', '13960', 'manual',
   'manual: PA LegiScan person 13960 "Ryan E. Mackenzie" (Rep HD-134 2017-2022, HD-187 2023 special) = Open States House 134 then 187 (CA_0638), checked 2026-12-08 against https://mackenzie.house.gov/about ("Member of the Pennsylvania House of Representatives from 2012-2024"); bill-history disk-gaps W3 (CA_0642)',
   now()),
  ('6840c7e6-2169-43a4-8490-1e73c8704cbd', 'legiscan', '17726', 'manual',
   'manual: PA LegiScan person 17726 "Guy Reschenthaler" (Sen SD-037, 2017-2018 dataset) = Open States Senate 37 (CA_0638), checked 2026-12-08 against https://reschenthaler.house.gov/about ("in 2015, he was elected to serve in Pennsylvania''s State Senate"); bill-history disk-gaps W3 (CA_0642)',
   now()),
  ('117883ff-7a9a-42cb-b42b-82223f1d618d', 'legiscan', '19984', 'manual',
   'manual: PA LegiScan person 19984 "Summer L. Lee" (Rep HD-034, 2019-2022 datasets) = Open States House 34 (CA_0638), checked 2026-12-08 against https://summerlee.house.gov/about ("served in the Pennsylvania State House since 2019"); bill-history disk-gaps W3 (CA_0642)',
   now())
ON CONFLICT (id_type, id_value) DO NOTHING;

DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map
   WHERE id_type = 'legiscan' AND match_method = 'manual' AND source LIKE '%(CA_0642)'
     AND ((politician_id = 'bf942e86-fe8c-496f-9a36-212e9f9403e3' AND id_value = '13961')
       OR (politician_id = '38f9fb6c-b2de-4a79-a9fa-82f400a6a6f2' AND id_value = '13960')
       OR (politician_id = '6840c7e6-2169-43a4-8490-1e73c8704cbd' AND id_value = '17726')
       OR (politician_id = '117883ff-7a9a-42cb-b42b-82223f1d618d' AND id_value = '19984'));
  IF v_n <> 4 THEN RAISE EXCEPTION 'CA_0642 POST: % of 4 rows present', v_n; END IF;
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map WHERE source LIKE '%(CA_0642)';
  IF v_n <> 4 THEN RAISE EXCEPTION 'CA_0642 POST: % map rows carry the CA_0642 tag, expected 4', v_n; END IF;
  RAISE NOTICE 'CA_0642 OK: Dean, Mackenzie, Reschenthaler and Summer Lee hold their LegiScan ids (manual)';
END $$;

COMMIT;
