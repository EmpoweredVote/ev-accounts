-- CA_0640_tx_former_legislators_ids.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08 (bill-history 4.x TX, p4 run W7).
--
-- =============================================================================
-- CA_0640: manual Open States person ids for six former Texas legislators who now sit in the U.S. House
-- =============================================================================
-- WHY: "a record follows the official" (ADR 0010 § 5, amendment 2026-12-05). The TX backfill (Open States 85th 1st Called
-- Session, 86th, 87th and specials, bill-history 4.x TX) skips former members we do not hold. These six hold an office we
-- track, and their office's own page states their legislative service. Never by name alone: each row names the page read
-- (saved with sha256 in .planning/research/bill-history/4-tx/pages/). Counts are the TX load's dry run (dry3.json).
--
--   Pat Fallon (c6187c67-fa60-4fa2-917f-543cd7fc441f, U.S. Representative, bioguide F000246)
--     Open States ocd-person/ccecd8e2-0208-4819-a2b1-1234ad22f197 "Pat Fallon" (House 106 to 2019-01-07, Senate 30 to 2020-12-31).
--     https://fallon.house.gov/about (read 2026-12-08): "Pat Fallon represented North Texas in the State House and Senate". 286 votes, 451 sponsorships.
--   Lance Gooden (d141e4b7-f9a7-4ab0-927a-ba08348eab13, U.S. Representative, bioguide G000589)
--     Open States ocd-person/41a74bbc-9431-41db-bfc8-d0a0e1d361e0 "Lance Gooden" (House 4, to 2019-01-07).
--     https://gooden.house.gov/about (read 2026-12-08): "Congressman Gooden served three terms in the Texas House of Representatives". 18 sponsorships (85th 1st Called Session).
--   Sylvia Garcia (b956345e-e9fb-4e4f-97b3-ed2213f5da1e, U.S. Representative, bioguide G000587)
--     Open States ocd-person/b6fbdb10-d8ec-4a07-9ed4-7c66ec8b0dac "Sylvia Garcia" (Senate 6, to 2019-01-07).
--     https://sylviagarcia.house.gov/about (read 2026-12-08): "Sylvia was sworn into the Texas State Senate on March 11, 2013, representing Senate District 6". 18 sponsorships (85th 1st Called Session).
--   Jasmine Crockett (10d7e182-3200-41d1-b391-2b9abad273ca, U.S. Representative, bioguide C001130)
--     Open States ocd-person/7af5d3d8-fce7-41a9-8cce-92891bb60715 "Jasmine Crockett" (House 100, to 2023-01-03).
--     https://crockett.house.gov/about (read 2026-12-08): "run for the Texas House of Representatives". 1,230 votes, 264 sponsorships.
--   Jake Ellzey (bb7b3620-83cb-4b88-a823-95a8e09f6e46, U.S. Representative, bioguide E000071)
--     Open States ocd-person/64a07b70-c389-4243-a643-d44e34ea1a5a "Jake Ellzey" (House 10, to 2021-09-01).
--     https://ellzey.house.gov/about (read 2026-12-08): "He also served as the Texas State Representative for House District 10 before being elected to Congress". 1,226 votes, 213 sponsorships.
--   Julie Johnson (db2251fb-8188-4d17-917f-ade709e5e498, U.S. Representative, bioguide J000310)
--     Open States ocd-person/b40c5c95-3141-4ac5-9b0e-28b3b3162bf5 "Julie Johnson" (House 115, 2019-01-08 to 2025-01-06).
--     https://juliejohnson.house.gov/about (read 2026-12-08): "Congresswoman Julie Johnson comes to Washington from the Texas House of Representatives where she served three terms since 2018". 0 votes (her 2019-2021 votes carry no person id in the dump), 163 sponsorships.
--   Not linked: Craig Goldman (U.S. Representative; House 97 2013-2025, 2,414 votes): his house.gov page states no state service.
--   Dawn Buckingham (Land Commissioner; Senate 24, 545 votes): glo.texas.gov pages not found. Local officeholders by surname only.
--   Follow-up 4x-tx-followups.
--   None of the six holds an Open States id today, and none of the ids is held by anyone (read 2026-12-08).
--
-- WHAT THIS DOES: inserts 6 rows (id_type 'openstates', match_method 'manual'). Overwrites nothing (OLD VALUES: none).
--   Idempotent: a re-run inserts 0 and the gate passes.
-- GATE: PRE — each politician has the expected name and holds the expected bioguide id (a seat row); each Open States id is
--   held by no one (or by this file on a re-run). POST — the 6 rows present, 'manual', tagged; exactly 6 map rows carry the tag.
--
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0640_tx_former_legislators_ids.sql
-- =============================================================================

BEGIN;

DO $$
DECLARE v_name text; v_bad text;
BEGIN
  SELECT p.full_name INTO v_name FROM essentials.politicians p JOIN essentials.legislative_politician_id_map m ON m.politician_id = p.id
    WHERE p.id = 'c6187c67-fa60-4fa2-917f-543cd7fc441f' AND m.id_type = 'bioguide' AND m.id_value = 'F000246';
  IF v_name IS NULL OR v_name NOT LIKE '%Fallon%' THEN RAISE EXCEPTION 'CA_0640 PRE: politician c6187c67 is %, expected Pat Fallon (F000246)', coalesce(v_name, 'missing'); END IF;
  SELECT p.full_name INTO v_name FROM essentials.politicians p JOIN essentials.legislative_politician_id_map m ON m.politician_id = p.id
    WHERE p.id = 'd141e4b7-f9a7-4ab0-927a-ba08348eab13' AND m.id_type = 'bioguide' AND m.id_value = 'G000589';
  IF v_name IS NULL OR v_name NOT LIKE '%Gooden%' THEN RAISE EXCEPTION 'CA_0640 PRE: politician d141e4b7 is %, expected Lance Gooden (G000589)', coalesce(v_name, 'missing'); END IF;
  SELECT p.full_name INTO v_name FROM essentials.politicians p JOIN essentials.legislative_politician_id_map m ON m.politician_id = p.id
    WHERE p.id = 'b956345e-e9fb-4e4f-97b3-ed2213f5da1e' AND m.id_type = 'bioguide' AND m.id_value = 'G000587';
  IF v_name IS NULL OR v_name NOT LIKE '%Garcia%' THEN RAISE EXCEPTION 'CA_0640 PRE: politician b956345e is %, expected Sylvia Garcia (G000587)', coalesce(v_name, 'missing'); END IF;
  SELECT p.full_name INTO v_name FROM essentials.politicians p JOIN essentials.legislative_politician_id_map m ON m.politician_id = p.id
    WHERE p.id = '10d7e182-3200-41d1-b391-2b9abad273ca' AND m.id_type = 'bioguide' AND m.id_value = 'C001130';
  IF v_name IS NULL OR v_name NOT LIKE '%Crockett%' THEN RAISE EXCEPTION 'CA_0640 PRE: politician 10d7e182 is %, expected Jasmine Crockett (C001130)', coalesce(v_name, 'missing'); END IF;
  SELECT p.full_name INTO v_name FROM essentials.politicians p JOIN essentials.legislative_politician_id_map m ON m.politician_id = p.id
    WHERE p.id = 'bb7b3620-83cb-4b88-a823-95a8e09f6e46' AND m.id_type = 'bioguide' AND m.id_value = 'E000071';
  IF v_name IS NULL OR v_name NOT LIKE '%Ellzey%' THEN RAISE EXCEPTION 'CA_0640 PRE: politician bb7b3620 is %, expected Jake Ellzey (E000071)', coalesce(v_name, 'missing'); END IF;
  SELECT p.full_name INTO v_name FROM essentials.politicians p JOIN essentials.legislative_politician_id_map m ON m.politician_id = p.id
    WHERE p.id = 'db2251fb-8188-4d17-917f-ade709e5e498' AND m.id_type = 'bioguide' AND m.id_value = 'J000310';
  IF v_name IS NULL OR v_name NOT LIKE '%Julie Johnson%' THEN RAISE EXCEPTION 'CA_0640 PRE: politician db2251fb is %, expected Julie Johnson (J000310)', coalesce(v_name, 'missing'); END IF;

  SELECT string_agg(m.id_value || ' -> ' || m.politician_id || ' (' || m.match_method || ')', '; ') INTO v_bad
    FROM essentials.legislative_politician_id_map m
   WHERE m.id_type = 'openstates' AND m.id_value IN ('ocd-person/ccecd8e2-0208-4819-a2b1-1234ad22f197', 'ocd-person/41a74bbc-9431-41db-bfc8-d0a0e1d361e0', 'ocd-person/b6fbdb10-d8ec-4a07-9ed4-7c66ec8b0dac', 'ocd-person/7af5d3d8-fce7-41a9-8cce-92891bb60715', 'ocd-person/64a07b70-c389-4243-a643-d44e34ea1a5a', 'ocd-person/b40c5c95-3141-4ac5-9b0e-28b3b3162bf5')
     AND NOT (m.match_method = 'manual' AND m.source LIKE '%(CA_0640)');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0640 PRE: id already held: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (politician_id, id_type, id_value, match_method, source, verified_at)
VALUES
  ('c6187c67-fa60-4fa2-917f-543cd7fc441f', 'openstates', 'ocd-person/ccecd8e2-0208-4819-a2b1-1234ad22f197', 'manual',
   'manual: TX Open States record "Pat Fallon" (House 106 to 2019-01-07, Senate 30 to 2020-12-31) checked 2026-12-08 against https://fallon.house.gov/about ("Pat Fallon represented North Texas in the State House and Senate"); bill-history 4.x TX (CA_0640)',
   now()),
  ('d141e4b7-f9a7-4ab0-927a-ba08348eab13', 'openstates', 'ocd-person/41a74bbc-9431-41db-bfc8-d0a0e1d361e0', 'manual',
   'manual: TX Open States record "Lance Gooden" (House 4, to 2019-01-07) checked 2026-12-08 against https://gooden.house.gov/about ("Congressman Gooden served three terms in the Texas House of Representatives"); bill-history 4.x TX (CA_0640)',
   now()),
  ('b956345e-e9fb-4e4f-97b3-ed2213f5da1e', 'openstates', 'ocd-person/b6fbdb10-d8ec-4a07-9ed4-7c66ec8b0dac', 'manual',
   'manual: TX Open States record "Sylvia Garcia" (Senate 6, to 2019-01-07) checked 2026-12-08 against https://sylviagarcia.house.gov/about ("Sylvia was sworn into the Texas State Senate on March 11, 2013, representing Senate District 6"); bill-history 4.x TX (CA_0640)',
   now()),
  ('10d7e182-3200-41d1-b391-2b9abad273ca', 'openstates', 'ocd-person/7af5d3d8-fce7-41a9-8cce-92891bb60715', 'manual',
   'manual: TX Open States record "Jasmine Crockett" (House 100, to 2023-01-03) checked 2026-12-08 against https://crockett.house.gov/about ("run for the Texas House of Representatives"); bill-history 4.x TX (CA_0640)',
   now()),
  ('bb7b3620-83cb-4b88-a823-95a8e09f6e46', 'openstates', 'ocd-person/64a07b70-c389-4243-a643-d44e34ea1a5a', 'manual',
   'manual: TX Open States record "Jake Ellzey" (House 10, to 2021-09-01) checked 2026-12-08 against https://ellzey.house.gov/about ("He also served as the Texas State Representative for House District 10 before being elected to Congress"); bill-history 4.x TX (CA_0640)',
   now()),
  ('db2251fb-8188-4d17-917f-ade709e5e498', 'openstates', 'ocd-person/b40c5c95-3141-4ac5-9b0e-28b3b3162bf5', 'manual',
   'manual: TX Open States record "Julie Johnson" (House 115, 2019-01-08 to 2025-01-06) checked 2026-12-08 against https://juliejohnson.house.gov/about ("Congresswoman Julie Johnson comes to Washington from the Texas House of Representatives where she served three terms since 2018"); bill-history 4.x TX (CA_0640)',
   now())
ON CONFLICT (id_type, id_value) DO NOTHING;

DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map
   WHERE id_type = 'openstates' AND match_method = 'manual' AND source LIKE '%(CA_0640)'
     AND ((politician_id = 'c6187c67-fa60-4fa2-917f-543cd7fc441f' AND id_value = 'ocd-person/ccecd8e2-0208-4819-a2b1-1234ad22f197')
       OR (politician_id = 'd141e4b7-f9a7-4ab0-927a-ba08348eab13' AND id_value = 'ocd-person/41a74bbc-9431-41db-bfc8-d0a0e1d361e0')
       OR (politician_id = 'b956345e-e9fb-4e4f-97b3-ed2213f5da1e' AND id_value = 'ocd-person/b6fbdb10-d8ec-4a07-9ed4-7c66ec8b0dac')
       OR (politician_id = '10d7e182-3200-41d1-b391-2b9abad273ca' AND id_value = 'ocd-person/7af5d3d8-fce7-41a9-8cce-92891bb60715')
       OR (politician_id = 'bb7b3620-83cb-4b88-a823-95a8e09f6e46' AND id_value = 'ocd-person/64a07b70-c389-4243-a643-d44e34ea1a5a')
       OR (politician_id = 'db2251fb-8188-4d17-917f-ade709e5e498' AND id_value = 'ocd-person/b40c5c95-3141-4ac5-9b0e-28b3b3162bf5'));
  IF v_n <> 6 THEN RAISE EXCEPTION 'CA_0640 POST: % of 6 rows present', v_n; END IF;
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map WHERE source LIKE '%(CA_0640)';
  IF v_n <> 6 THEN RAISE EXCEPTION 'CA_0640 POST: % map rows carry the CA_0640 tag, expected 6', v_n; END IF;
  RAISE NOTICE 'CA_0640 OK: Fallon, Gooden, Sylvia Garcia, Crockett, Ellzey and Julie Johnson hold their Open States ids (manual)';
END $$;

COMMIT;
