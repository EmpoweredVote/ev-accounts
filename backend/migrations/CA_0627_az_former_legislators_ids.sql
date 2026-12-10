-- CA_0627_az_former_legislators_ids.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08 (bill-history 4.x AZ, p4 run W4).
--
-- =============================================================================
-- CA_0627: manual Open States person ids for three former Arizona legislators who now hold an office we track
-- =============================================================================
-- WHY: "a record follows the official" (ADR 0010 § 5, amendment 2026-12-05). The AZ backfill (Open States 2017-2024,
-- bill-history 4.x AZ) skips former members we do not hold. These three hold an office we track, and their office's own
-- page states their legislative service. Never by name alone: each row names the page read (saved in
-- .planning/research/bill-history/4-az/pages/).
--
--   Katie Hobbs (ca092ddd-8ce5-4521-bbbe-38f453650b04, Governor)
--     Open States ocd-person/6e522a2a-e7b7-4713-a40f-c897e4341a87 "Katie Hobbs" (Senate 2013-01-07..2019-01-14; Secretary
--     of State 2019-2021; Governor from 2023). https://azgovernor.gov/governor/meet-governor-katie-hobbs (read 2026-12-08):
--     "After being elected to the Arizona House in 2010, Governor Hobbs went on to serve in the Arizona State Legislature
--     for four terms, including two as Senate Minority Leader." 534 votes, 124 sponsorships in 2017-2018 (dry run).
--   Kimberly Yee (ad8c25f3-538c-48f3-b8db-1d72d7d6d4ca, Treasurer)
--     Open States ocd-person/ff55f877-a410-4d9d-a22f-6b10ef911359 "Kimberly Yee". https://www.aztreasury.gov/treasurer-kimberly-yee
--     (read 2026-12-08): "In 2010, she became the first Asian American woman elected to the Arizona Legislature and served
--     for eight years, both in the House and the Senate. Kimberly served as Senate Majority Leader". 534 votes, 62
--     sponsorships in 2017-2018.
--   Andrés Cano (0e4bebcf-76b4-49df-9197-c114e84d3bd1, Pima County Supervisor, District 5)
--     Open States ocd-person/bf8c0b1e-77ff-49b8-8837-a82bfec24654 "Andrés Cano" / "Andres Cano" (House).
--     https://www.pima.gov/supervisor-andres-cano-district-5 (read 2026-12-08): "As Minority Leader in the Arizona House of
--     Representatives, he played a central role in negotiating a bipartisan $18 billion state budget". 2,991 votes, 598
--     sponsorships in 2019-2023.
--   None of the three holds an Open States id today, and none of the ids is held by anyone (read 2026-12-08).
--
-- WHAT THIS DOES: inserts 3 rows (id_type 'openstates', match_method 'manual'). Overwrites nothing (OLD VALUES: none).
--   Idempotent: a re-run inserts 0 and the gate passes.
-- GATE: PRE — each politician exists with the expected name; each id is held by no one (or by this file on a re-run).
--   POST — the 3 rows present, 'manual', tagged; exactly 3 map rows carry the tag.
--
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0627_az_former_legislators_ids.sql
-- =============================================================================

BEGIN;

DO $$
DECLARE v_name text; v_bad text;
BEGIN
  SELECT full_name INTO v_name FROM essentials.politicians WHERE id = 'ca092ddd-8ce5-4521-bbbe-38f453650b04';
  IF v_name IS NULL OR v_name NOT LIKE '%Hobbs%' THEN RAISE EXCEPTION 'CA_0627 PRE: politician ca092ddd is %, expected Hobbs', coalesce(v_name, 'missing'); END IF;
  SELECT full_name INTO v_name FROM essentials.politicians WHERE id = 'ad8c25f3-538c-48f3-b8db-1d72d7d6d4ca';
  IF v_name IS NULL OR v_name NOT LIKE '%Yee%' THEN RAISE EXCEPTION 'CA_0627 PRE: politician ad8c25f3 is %, expected Yee', coalesce(v_name, 'missing'); END IF;
  SELECT full_name INTO v_name FROM essentials.politicians WHERE id = '0e4bebcf-76b4-49df-9197-c114e84d3bd1';
  IF v_name IS NULL OR v_name NOT LIKE '%Cano%' THEN RAISE EXCEPTION 'CA_0627 PRE: politician 0e4bebcf is %, expected Cano', coalesce(v_name, 'missing'); END IF;

  SELECT string_agg(m.id_value || ' -> ' || m.politician_id || ' (' || m.match_method || ')', '; ') INTO v_bad
    FROM essentials.legislative_politician_id_map m
   WHERE m.id_type = 'openstates' AND m.id_value IN ('ocd-person/6e522a2a-e7b7-4713-a40f-c897e4341a87', 'ocd-person/ff55f877-a410-4d9d-a22f-6b10ef911359', 'ocd-person/bf8c0b1e-77ff-49b8-8837-a82bfec24654')
     AND NOT (m.match_method = 'manual' AND m.source LIKE '%(CA_0627)');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0627 PRE: id already held: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (politician_id, id_type, id_value, match_method, source, verified_at)
VALUES
  ('ca092ddd-8ce5-4521-bbbe-38f453650b04', 'openstates', 'ocd-person/6e522a2a-e7b7-4713-a40f-c897e4341a87', 'manual',
   'manual: AZ Open States record "Katie Hobbs" (Senate 2013-01-07..2019-01-14) checked 2026-12-08 against https://azgovernor.gov/governor/meet-governor-katie-hobbs ("went on to serve in the Arizona State Legislature for four terms, including two as Senate Minority Leader"); bill-history 4.x AZ (CA_0627)',
   now()),
  ('ad8c25f3-538c-48f3-b8db-1d72d7d6d4ca', 'openstates', 'ocd-person/ff55f877-a410-4d9d-a22f-6b10ef911359', 'manual',
   'manual: AZ Open States record "Kimberly Yee" (Senate) checked 2026-12-08 against https://www.aztreasury.gov/treasurer-kimberly-yee ("elected to the Arizona Legislature and served for eight years, both in the House and the Senate"); bill-history 4.x AZ (CA_0627)',
   now()),
  ('0e4bebcf-76b4-49df-9197-c114e84d3bd1', 'openstates', 'ocd-person/bf8c0b1e-77ff-49b8-8837-a82bfec24654', 'manual',
   'manual: AZ Open States record "Andrés Cano" (House) checked 2026-12-08 against https://www.pima.gov/supervisor-andres-cano-district-5 ("As Minority Leader in the Arizona House of Representatives"); bill-history 4.x AZ (CA_0627)',
   now())
ON CONFLICT (id_type, id_value) DO NOTHING;

DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map
   WHERE id_type = 'openstates' AND match_method = 'manual' AND source LIKE '%(CA_0627)'
     AND ((politician_id = 'ca092ddd-8ce5-4521-bbbe-38f453650b04' AND id_value = 'ocd-person/6e522a2a-e7b7-4713-a40f-c897e4341a87')
       OR (politician_id = 'ad8c25f3-538c-48f3-b8db-1d72d7d6d4ca' AND id_value = 'ocd-person/ff55f877-a410-4d9d-a22f-6b10ef911359')
       OR (politician_id = '0e4bebcf-76b4-49df-9197-c114e84d3bd1' AND id_value = 'ocd-person/bf8c0b1e-77ff-49b8-8837-a82bfec24654'));
  IF v_n <> 3 THEN RAISE EXCEPTION 'CA_0627 POST: % of 3 rows present', v_n; END IF;
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map WHERE source LIKE '%(CA_0627)';
  IF v_n <> 3 THEN RAISE EXCEPTION 'CA_0627 POST: % map rows carry the CA_0627 tag, expected 3', v_n; END IF;
  RAISE NOTICE 'CA_0627 OK: Hobbs, Yee and Cano hold their Open States ids (manual)';
END $$;

COMMIT;
