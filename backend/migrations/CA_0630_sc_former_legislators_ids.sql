-- CA_0630_sc_former_legislators_ids.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08 (bill-history 4.x SC, p4 run W5).
--
-- =============================================================================
-- CA_0630: manual Open States person ids for three former South Carolina legislators who now sit in Congress
-- =============================================================================
-- WHY: "a record follows the official" (ADR 0010 § 5, amendment 2026-12-05). The SC backfill (Open States 2017-2022,
-- bill-history 4.x SC) skips former members we do not hold. These three hold an office we track (U.S. Representative),
-- and their House office's own page states their legislative service. Never by name alone: each row names the page read
-- (saved in .planning/research/bill-history/4-sc/pages/).
--
--   Russell Fry (aded369b-b50c-439d-bd72-e9c5039a38c3, U.S. Representative SC-7, bioguide F000478)
--     Open States ocd-person/2426fbdd-e5db-4c4b-8ccf-ad4d72466b35 "Russell W. Fry" (House 106, to 2022-11-14).
--     https://fry.house.gov/about (read 2026-12-08): "Prior to this role, he represented State House District 106 (Horry
--     County) in South Carolina's General Assembly for seven years." 2,436 votes, 2,670 sponsorships in 2017-2022 (dry run).
--   Nancy Mace (096ba968-82d5-46ce-86ab-4b387973978d, U.S. Representative SC-1, bioguide M000194)
--     Open States ocd-person/94d1c8ae-8ade-49c2-a06e-88a7deae3556 "Nancy Mace" (House 99, to 2020-11-08).
--     https://mace.house.gov/about (read 2026-12-08): "she garnered acclaim as one of the most fiscally conservative members
--     of the South Carolina General Assembly". 0 votes (her 2018-2020 votes carry no person id), 1,297 sponsorships.
--   William R. Timmons IV (31d3830f-81dd-46b3-a69b-a19e392f09d6, U.S. Representative SC-4, bioguide T000480)
--     Open States ocd-person/f80f5cbc-aebf-462e-ae16-7e5d32e002a5 "William Timmons" (Senate 6, to 2018-11-09).
--     https://timmons.house.gov/about (read 2026-12-08): "As a state senator, he fought for accountability and transparency
--     in Columbia." 91 sponsorships in 2017-2018 (that session's votes carry no person id).
--   Not linked: Ralph Norman (U.S. Representative SC-5; SC House until 2017): his House office page states no legislative
--   service (norman.house.gov/about returns 404); 168 sponsorships in 2017 only.
--   None of the three holds an Open States id today, and none of the ids is held by anyone (read 2026-12-08).
--
-- WHAT THIS DOES: inserts 3 rows (id_type 'openstates', match_method 'manual'). Overwrites nothing (OLD VALUES: none).
--   Idempotent: a re-run inserts 0 and the gate passes.
-- GATE: PRE — each politician exists with the expected name; each id is held by no one (or by this file on a re-run).
--   POST — the 3 rows present, 'manual', tagged; exactly 3 map rows carry the tag.
--
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0630_sc_former_legislators_ids.sql
-- =============================================================================

BEGIN;

DO $$
DECLARE v_name text; v_bad text;
BEGIN
  SELECT full_name INTO v_name FROM essentials.politicians WHERE id = 'aded369b-b50c-439d-bd72-e9c5039a38c3';
  IF v_name IS NULL OR v_name NOT LIKE '%Fry%' THEN RAISE EXCEPTION 'CA_0630 PRE: politician aded369b is %, expected Fry', coalesce(v_name, 'missing'); END IF;
  SELECT full_name INTO v_name FROM essentials.politicians WHERE id = '096ba968-82d5-46ce-86ab-4b387973978d';
  IF v_name IS NULL OR v_name NOT LIKE '%Mace%' THEN RAISE EXCEPTION 'CA_0630 PRE: politician 096ba968 is %, expected Mace', coalesce(v_name, 'missing'); END IF;
  SELECT full_name INTO v_name FROM essentials.politicians WHERE id = '31d3830f-81dd-46b3-a69b-a19e392f09d6';
  IF v_name IS NULL OR v_name NOT LIKE '%Timmons%' THEN RAISE EXCEPTION 'CA_0630 PRE: politician 31d3830f is %, expected Timmons', coalesce(v_name, 'missing'); END IF;

  SELECT string_agg(m.id_value || ' -> ' || m.politician_id || ' (' || m.match_method || ')', '; ') INTO v_bad
    FROM essentials.legislative_politician_id_map m
   WHERE m.id_type = 'openstates' AND m.id_value IN ('ocd-person/2426fbdd-e5db-4c4b-8ccf-ad4d72466b35', 'ocd-person/94d1c8ae-8ade-49c2-a06e-88a7deae3556', 'ocd-person/f80f5cbc-aebf-462e-ae16-7e5d32e002a5')
     AND NOT (m.match_method = 'manual' AND m.source LIKE '%(CA_0630)');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0630 PRE: id already held: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (politician_id, id_type, id_value, match_method, source, verified_at)
VALUES
  ('aded369b-b50c-439d-bd72-e9c5039a38c3', 'openstates', 'ocd-person/2426fbdd-e5db-4c4b-8ccf-ad4d72466b35', 'manual',
   'manual: SC Open States record "Russell W. Fry" (House 106) checked 2026-12-08 against https://fry.house.gov/about ("he represented State House District 106 (Horry County) in South Carolina''s General Assembly for seven years"); bill-history 4.x SC (CA_0630)',
   now()),
  ('096ba968-82d5-46ce-86ab-4b387973978d', 'openstates', 'ocd-person/94d1c8ae-8ade-49c2-a06e-88a7deae3556', 'manual',
   'manual: SC Open States record "Nancy Mace" (House 99) checked 2026-12-08 against https://mace.house.gov/about ("one of the most fiscally conservative members of the South Carolina General Assembly"); bill-history 4.x SC (CA_0630)',
   now()),
  ('31d3830f-81dd-46b3-a69b-a19e392f09d6', 'openstates', 'ocd-person/f80f5cbc-aebf-462e-ae16-7e5d32e002a5', 'manual',
   'manual: SC Open States record "William Timmons" (Senate 6) checked 2026-12-08 against https://timmons.house.gov/about ("As a state senator, he fought for accountability and transparency in Columbia"); bill-history 4.x SC (CA_0630)',
   now())
ON CONFLICT (id_type, id_value) DO NOTHING;

DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map
   WHERE id_type = 'openstates' AND match_method = 'manual' AND source LIKE '%(CA_0630)'
     AND ((politician_id = 'aded369b-b50c-439d-bd72-e9c5039a38c3' AND id_value = 'ocd-person/2426fbdd-e5db-4c4b-8ccf-ad4d72466b35')
       OR (politician_id = '096ba968-82d5-46ce-86ab-4b387973978d' AND id_value = 'ocd-person/94d1c8ae-8ade-49c2-a06e-88a7deae3556')
       OR (politician_id = '31d3830f-81dd-46b3-a69b-a19e392f09d6' AND id_value = 'ocd-person/f80f5cbc-aebf-462e-ae16-7e5d32e002a5'));
  IF v_n <> 3 THEN RAISE EXCEPTION 'CA_0630 POST: % of 3 rows present', v_n; END IF;
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map WHERE source LIKE '%(CA_0630)';
  IF v_n <> 3 THEN RAISE EXCEPTION 'CA_0630 POST: % map rows carry the CA_0630 tag, expected 3', v_n; END IF;
  RAISE NOTICE 'CA_0630 OK: Fry, Mace and Timmons hold their Open States ids (manual)';
END $$;

COMMIT;
