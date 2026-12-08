-- CA_0641_ga_former_legislators_legiscan_ids.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08 (bill-history disk-gaps run, W1 GA).
--
-- =============================================================================
-- CA_0641: manual LegiScan person ids for three former Georgia legislators who now hold a statewide office we track
-- =============================================================================
-- WHY: "a record follows the official" (ADR 0010 § 5). The GA LegiScan supplement from disk (2017-2022, ADR 0010 § 3a
-- "LegiScan supplement from disk") attaches votes only through trusted `legiscan` id-map rows; the GA dump gives no person
-- id to any 2017-2020 voter, so these three officials' Senate/House votes reach them only through LegiScan. CA_0632 gave
-- each a manual Open States id from their office's own page. Here the LegiScan person of the SAME SEAT is added: never by
-- name alone. Each LegiScan record (datasets on disk, GA-1404 2017-2018 and GA-1786 2021-2022) names the chamber and
-- district the official page and the Open States record name; the pages are saved in
-- .planning/research/bill-history/4-ga/pages/ (read 2026-12-08).
--
--   Tyler Harper (3ce6826c-234b-4335-958a-f6c44232c487, Commissioner of Agriculture)
--     LegiScan 15157 "Tyler Harper", Sen SD-007 (2017-2018 through 2021-2022); Open States Senate 7 (CA_0632).
--     https://agr.georgia.gov/commissioner-tyler-harper: "From 2012-2022, Harper represented Southeast and South-Central
--     Georgia in the State Senate". 3,429 member votes in the six sessions (dry run).
--   Burt Jones (14acb49e-85a6-4367-87fa-0a087d085912, Lieutenant Governor)
--     LegiScan 15158 "Burt Jones", Sen SD-025 (2017-2018 through 2021-2022); Open States Senate 25 (CA_0632).
--     https://ltgov.georgia.gov/burt-jones: "Burt was elected to the State Senate for Georgia's 25th District in 2012."
--     3,429 member votes.
--   Jason Shaw (b7fc88c4-4051-47a8-85ac-4792e5dfec46, Public Service Commissioner)
--     LegiScan 12042 "James Shaw" (first James, middle S., nickname Jason), Rep HD-176 (2017-2018, 2018 special);
--     Open States House 176 to 2019-01-03 (CA_0632).
--     https://psc.ga.gov/about-the-psc/commissioners/jason-shaw/: names his service for House District 176 and "his tenure
--     in the Georgia General Assembly". 1,018 member votes.
--   None of the three holds a `legiscan` row today, and none of the ids is held by anyone (read 2026-12-08).
--
-- WHAT THIS DOES: inserts 3 rows (id_type 'legiscan', match_method 'manual'). Overwrites nothing (OLD VALUES: none).
--   Idempotent: a re-run inserts 0 and the gate passes.
-- GATE: PRE — each politician exists with the expected name and holds the CA_0632 Open States row; each LegiScan id is
--   held by no one (or by this file on a re-run); none of the three holds another legiscan row.
--   POST — the 3 rows present, 'manual', tagged; exactly 3 map rows carry the tag.
--
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0641_ga_former_legislators_legiscan_ids.sql
-- =============================================================================

BEGIN;

DO $$
DECLARE v_name text; v_bad text; v_n int;
BEGIN
  SELECT full_name INTO v_name FROM essentials.politicians WHERE id = '3ce6826c-234b-4335-958a-f6c44232c487';
  IF v_name IS NULL OR v_name NOT LIKE '%Harper%' THEN RAISE EXCEPTION 'CA_0641 PRE: politician 3ce6826c is %, expected Harper', coalesce(v_name, 'missing'); END IF;
  SELECT full_name INTO v_name FROM essentials.politicians WHERE id = '14acb49e-85a6-4367-87fa-0a087d085912';
  IF v_name IS NULL OR v_name NOT LIKE '%Burt Jones%' THEN RAISE EXCEPTION 'CA_0641 PRE: politician 14acb49e is %, expected Burt Jones', coalesce(v_name, 'missing'); END IF;
  SELECT full_name INTO v_name FROM essentials.politicians WHERE id = 'b7fc88c4-4051-47a8-85ac-4792e5dfec46';
  IF v_name IS NULL OR v_name NOT LIKE '%Jason Shaw%' THEN RAISE EXCEPTION 'CA_0641 PRE: politician b7fc88c4 is %, expected Jason Shaw', coalesce(v_name, 'missing'); END IF;

  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map
   WHERE id_type = 'openstates' AND match_method = 'manual' AND source LIKE '%(CA_0632)'
     AND politician_id IN ('3ce6826c-234b-4335-958a-f6c44232c487', '14acb49e-85a6-4367-87fa-0a087d085912', 'b7fc88c4-4051-47a8-85ac-4792e5dfec46');
  IF v_n <> 3 THEN RAISE EXCEPTION 'CA_0641 PRE: % of the 3 CA_0632 Open States rows present', v_n; END IF;

  SELECT string_agg(m.id_value || ' -> ' || m.politician_id || ' (' || m.match_method || ')', '; ') INTO v_bad
    FROM essentials.legislative_politician_id_map m
   WHERE m.id_type = 'legiscan'
     AND (m.id_value IN ('15157', '15158', '12042')
          OR m.politician_id IN ('3ce6826c-234b-4335-958a-f6c44232c487', '14acb49e-85a6-4367-87fa-0a087d085912', 'b7fc88c4-4051-47a8-85ac-4792e5dfec46'))
     AND NOT (m.match_method = 'manual' AND m.source LIKE '%(CA_0641)');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0641 PRE: LegiScan id or person already mapped: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (politician_id, id_type, id_value, match_method, source, verified_at)
VALUES
  ('3ce6826c-234b-4335-958a-f6c44232c487', 'legiscan', '15157', 'manual',
   'manual: GA LegiScan person 15157 "Tyler Harper" (Sen SD-007, 2017-2022 datasets) = Open States Senate 7 (CA_0632), checked 2026-12-08 against https://agr.georgia.gov/commissioner-tyler-harper ("From 2012-2022, Harper represented Southeast and South-Central Georgia in the State Senate"); bill-history disk-gaps W1 (CA_0641)',
   now()),
  ('14acb49e-85a6-4367-87fa-0a087d085912', 'legiscan', '15158', 'manual',
   'manual: GA LegiScan person 15158 "Burt Jones" (Sen SD-025, 2017-2022 datasets) = Open States Senate 25 (CA_0632), checked 2026-12-08 against https://ltgov.georgia.gov/burt-jones ("Burt was elected to the State Senate for Georgia''s 25th District in 2012"); bill-history disk-gaps W1 (CA_0641)',
   now()),
  ('b7fc88c4-4051-47a8-85ac-4792e5dfec46', 'legiscan', '12042', 'manual',
   'manual: GA LegiScan person 12042 "James Shaw" (nickname Jason; Rep HD-176, 2017-2018 dataset) = Open States House 176 (CA_0632), checked 2026-12-08 against https://psc.ga.gov/about-the-psc/commissioners/jason-shaw/ (House District 176; "his tenure in the Georgia General Assembly"); bill-history disk-gaps W1 (CA_0641)',
   now())
ON CONFLICT (id_type, id_value) DO NOTHING;

DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map
   WHERE id_type = 'legiscan' AND match_method = 'manual' AND source LIKE '%(CA_0641)'
     AND ((politician_id = '3ce6826c-234b-4335-958a-f6c44232c487' AND id_value = '15157')
       OR (politician_id = '14acb49e-85a6-4367-87fa-0a087d085912' AND id_value = '15158')
       OR (politician_id = 'b7fc88c4-4051-47a8-85ac-4792e5dfec46' AND id_value = '12042'));
  IF v_n <> 3 THEN RAISE EXCEPTION 'CA_0641 POST: % of 3 rows present', v_n; END IF;
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map WHERE source LIKE '%(CA_0641)';
  IF v_n <> 3 THEN RAISE EXCEPTION 'CA_0641 POST: % map rows carry the CA_0641 tag, expected 3', v_n; END IF;
  RAISE NOTICE 'CA_0641 OK: Harper, Jones and Shaw hold their LegiScan ids (manual)';
END $$;

COMMIT;
