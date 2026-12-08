-- CA_0634_fl_former_legislators_ids.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08 (bill-history 4.x FL, p4 run W5).
--
-- =============================================================================
-- CA_0634: manual Open States person ids for four former Florida legislators who now hold an office we track
-- =============================================================================
-- WHY: "a record follows the official" (ADR 0010 § 5, amendment 2026-12-05). The FL backfill (Open States 2017A-2024,
-- bill-history 4.x FL) skips former members we do not hold. These four hold an office we track, and their office's own page
-- states their legislative service. Never by name alone: each row names the page read (saved in
-- .planning/research/bill-history/4-fl/pages/). Open States holds two records each for Fine and Bean; each pair carries the
-- same legislature member photo number (Fine 4646; Bean s04_5094), so both ids are his.
--
--   Blaise Ingoglia (8c7b61e3, Chief Financial Officer): ocd-person/ab1a279b (House 35, Senate 11). 4,613 votes, 116
--     sponsorships 2018-2024 (dry run).
--   Randy Fine (a5a58bc3, U.S. Representative FL-6, F000484): ocd-person/4f34e436 (House 53) and 24414448 (House 33, Senate
--     19). 3,258 + 1,153 votes, 131 sponsorships.
--   Byron Donalds (13972902, U.S. Representative FL-19, D000032): ocd-person/7dfce09a (House 80). 1,789 votes, 25 sponsorships.
--   Aaron Bean (34042ebd, U.S. Representative FL-4, B001314): ocd-person/ed150829 (Senate 4) and 437b5b8d (Senate 4,
--     2013-2014 record). 1,644 + 9 votes, 41 sponsorships.
--   Not linked here (follow-up 4x-fl-followups): Jay Collins (Lt. Governor; two politician rows ddb290a8 / ee966041),
--   Wilton Simpson and Jared Moskowitz (their pages state no legislative service), county and city office holders.
--   None of the four holds an Open States id today, and none of the ids is held by anyone (read 2026-12-08).
--
-- WHAT THIS DOES: inserts 6 rows (id_type 'openstates', match_method 'manual'). Overwrites nothing (OLD VALUES: none).
--   Idempotent: a re-run inserts 0 and the gate passes.
-- GATE: PRE — each politician exists with the expected name; each id is held by no one (or by this file on a re-run).
--   POST — the 6 rows present, 'manual', tagged; exactly 6 map rows carry the tag.
--
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0634_fl_former_legislators_ids.sql
-- =============================================================================

BEGIN;

DO $$
DECLARE v_name text; v_bad text;
BEGIN
  SELECT full_name INTO v_name FROM essentials.politicians WHERE id = '8c7b61e3-709d-42f5-acf1-0c6a7e328f0a';
  IF v_name IS NULL OR v_name NOT LIKE '%Ingoglia%' THEN RAISE EXCEPTION 'CA_0634 PRE: politician 8c7b61e3 is %, expected Ingoglia', coalesce(v_name, 'missing'); END IF;
  SELECT full_name INTO v_name FROM essentials.politicians WHERE id = 'a5a58bc3-e654-4a35-8418-84e1ba57506f';
  IF v_name IS NULL OR v_name NOT LIKE '%Fine%' THEN RAISE EXCEPTION 'CA_0634 PRE: politician a5a58bc3 is %, expected Fine', coalesce(v_name, 'missing'); END IF;
  SELECT full_name INTO v_name FROM essentials.politicians WHERE id = '13972902-fa8a-4ebc-91f6-b451db77c7d1';
  IF v_name IS NULL OR v_name NOT LIKE '%Donalds%' THEN RAISE EXCEPTION 'CA_0634 PRE: politician 13972902 is %, expected Donalds', coalesce(v_name, 'missing'); END IF;
  SELECT full_name INTO v_name FROM essentials.politicians WHERE id = '34042ebd-71f0-4a8c-abd8-7389da45b754';
  IF v_name IS NULL OR v_name NOT LIKE '%Bean%' THEN RAISE EXCEPTION 'CA_0634 PRE: politician 34042ebd is %, expected Bean', coalesce(v_name, 'missing'); END IF;

  SELECT string_agg(m.id_value || ' -> ' || m.politician_id || ' (' || m.match_method || ')', '; ') INTO v_bad
    FROM essentials.legislative_politician_id_map m
   WHERE m.id_type = 'openstates' AND m.id_value IN ('ocd-person/ab1a279b-2b48-4c1b-988e-09f469142391',
       'ocd-person/4f34e436-9669-41ba-8469-eff589b84943',
       'ocd-person/24414448-9244-4c72-bf3f-1930103b746d',
       'ocd-person/7dfce09a-bb6d-4567-b7e9-1e607b359417',
       'ocd-person/ed150829-99d1-497e-bc0b-91bf4e06c5e7',
       'ocd-person/437b5b8d-78de-43d2-ac45-3937a72c7cf2')
     AND NOT (m.match_method = 'manual' AND m.source LIKE '%(CA_0634)');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0634 PRE: id already held: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (politician_id, id_type, id_value, match_method, source, verified_at)
VALUES
  ('8c7b61e3-709d-42f5-acf1-0c6a7e328f0a', 'openstates', 'ocd-person/ab1a279b-2b48-4c1b-988e-09f469142391', 'manual',
   'manual: FL Open States record "Blaise Ingoglia" (House 35, Senate 11) checked 2026-12-08 against https://www.myfloridacfo.com/about/meet-the-cfo ("serving in the Florida Senate, representing the 11th district, from 2022 to 2025, and the Florida House of Representatives from 2014 to 2022 in the 35th district"); bill-history 4.x FL (CA_0634)',
   now()),
  ('a5a58bc3-e654-4a35-8418-84e1ba57506f', 'openstates', 'ocd-person/4f34e436-9669-41ba-8469-eff589b84943', 'manual',
   'manual: FL Open States record "Randy Fine" (House 53; legislature photo 4646) checked 2026-12-08 against https://fine.house.gov/about ("In 2016, he was elected to the Florida House, where he served the maximum eight years before moving on to the Florida Senate"); bill-history 4.x FL (CA_0634)',
   now()),
  ('a5a58bc3-e654-4a35-8418-84e1ba57506f', 'openstates', 'ocd-person/24414448-9244-4c72-bf3f-1930103b746d', 'manual',
   'manual: FL Open States record "Randy Fine" (House 33, Senate 19; legislature photo 4646) checked 2026-12-08 against https://fine.house.gov/about ("In 2016, he was elected to the Florida House, where he served the maximum eight years before moving on to the Florida Senate"); bill-history 4.x FL (CA_0634)',
   now()),
  ('13972902-fa8a-4ebc-91f6-b451db77c7d1', 'openstates', 'ocd-person/7dfce09a-bb6d-4567-b7e9-1e607b359417', 'manual',
   'manual: FL Open States record "Byron Donalds" (House 80) checked 2026-12-08 against https://donalds.house.gov/about ("Elected to the Florida House of Representatives in 2016, Byron represented Hendry County and east Collier County"); bill-history 4.x FL (CA_0634)',
   now()),
  ('34042ebd-71f0-4a8c-abd8-7389da45b754', 'openstates', 'ocd-person/ed150829-99d1-497e-bc0b-91bf4e06c5e7', 'manual',
   'manual: FL Open States record "Aaron Bean" (Senate 4; Senate photo s04_5094) checked 2026-12-08 against https://bean.house.gov/about ("Aaron was elected to the Florida Senate in 2012 and served as Senate President Pro Tempore"); bill-history 4.x FL (CA_0634)',
   now()),
  ('34042ebd-71f0-4a8c-abd8-7389da45b754', 'openstates', 'ocd-person/437b5b8d-78de-43d2-ac45-3937a72c7cf2', 'manual',
   'manual: FL Open States record "Bean" (Senate 4, 2013-2014; Senate photo s04_5094) checked 2026-12-08 against https://bean.house.gov/about ("Aaron was elected to the Florida Senate in 2012 and served as Senate President Pro Tempore"); bill-history 4.x FL (CA_0634)',
   now())
ON CONFLICT (id_type, id_value) DO NOTHING;

DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map
   WHERE id_type = 'openstates' AND match_method = 'manual' AND source LIKE '%(CA_0634)'
     AND ((politician_id = '8c7b61e3-709d-42f5-acf1-0c6a7e328f0a' AND id_value = 'ocd-person/ab1a279b-2b48-4c1b-988e-09f469142391') OR (politician_id = 'a5a58bc3-e654-4a35-8418-84e1ba57506f' AND id_value = 'ocd-person/4f34e436-9669-41ba-8469-eff589b84943') OR (politician_id = 'a5a58bc3-e654-4a35-8418-84e1ba57506f' AND id_value = 'ocd-person/24414448-9244-4c72-bf3f-1930103b746d') OR (politician_id = '13972902-fa8a-4ebc-91f6-b451db77c7d1' AND id_value = 'ocd-person/7dfce09a-bb6d-4567-b7e9-1e607b359417') OR (politician_id = '34042ebd-71f0-4a8c-abd8-7389da45b754' AND id_value = 'ocd-person/ed150829-99d1-497e-bc0b-91bf4e06c5e7') OR (politician_id = '34042ebd-71f0-4a8c-abd8-7389da45b754' AND id_value = 'ocd-person/437b5b8d-78de-43d2-ac45-3937a72c7cf2'));
  IF v_n <> 6 THEN RAISE EXCEPTION 'CA_0634 POST: % of 6 rows present', v_n; END IF;
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map WHERE source LIKE '%(CA_0634)';
  IF v_n <> 6 THEN RAISE EXCEPTION 'CA_0634 POST: % map rows carry the CA_0634 tag, expected 6', v_n; END IF;
  RAISE NOTICE 'CA_0634 OK: Ingoglia, Fine, Donalds and Bean hold their Open States ids (manual)';
END $$;

COMMIT;
