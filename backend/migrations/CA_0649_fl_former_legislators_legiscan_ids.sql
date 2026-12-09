-- CA_0649_fl_former_legislators_legiscan_ids.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08 (bill-history 9x FL people
-- leads, combined follow-ups run, worker B1).
--
-- =============================================================================
-- CA_0649: trusted LegiScan ids for the four former Florida legislators CA_0634 gave Open States ids
-- =============================================================================
-- WHY: CA_0634 (p4 run W5) linked Blaise Ingoglia, Randy Fine, Byron Donalds and Aaron Bean to their Open States records
-- from their current offices' pages, but gave them no LegiScan row, so the FL LegiScan supplements from disk (PR #2047,
-- #2055) skipped their LegiScan votes (2018-2024: Fine 3,039, Ingoglia 2,776, Bean 2,451, Donalds 1,104). Ingoglia holds
-- LegiScan 17099 only as a 'name' row (untrusted). Never by name alone: each LegiScan person's role in the FL datasets on
-- disk (people files of FL-1469 ... FL-2059) is the same chamber and district as the Open States record CA_0634 checked
-- against the same official page:
--   Ingoglia 17099: Rep HD-035, Sen SD-011 = Open States House 35, Senate 11; myfloridacfo.com "Florida Senate, representing
--     the 11th district, from 2022 to 2025, and the Florida House of Representatives from 2014 to 2022 in the 35th district".
--   Fine 19017: Rep HD-053, HD-033 = Open States House 53 and House 33; fine.house.gov "elected to the Florida House".
--   Donalds 18109: Rep HD-080 = Open States House 80; donalds.house.gov "Elected to the Florida House of Representatives
--     in 2016".
--   Bean 15774: Sen SD-004 = Open States Senate 4; bean.house.gov "elected to the Florida Senate in 2012".
--   No other FL legislator of these family names sat in those districts (the LegiScan people files list one each).
--
-- WHAT THIS DOES: inserts 3 rows (Fine, Donalds, Bean; match_method 'manual') and raises one: Ingoglia's 17099.
-- OLD VALUES (the one overwrite): essentials.legislative_politician_id_map id 93dbdfdc-3079-49bb-9e71-1e88e398e20d
--   (politician 8c7b61e3 Blaise Ingoglia, legiscan 17099): match_method 'name', source 'legiscan-state-people',
--   verified_at 2026-10-07 21:13:23.145747+00. Rollback: set those three back.
-- Idempotent. GATE: PRE — each uuid is the named person and already holds the CA_0634 Open States row; no id linked to
-- someone else; nobody holds another LegiScan id. POST — 4 rows trusted and tagged.

BEGIN;

CREATE TEMP TABLE ca0649_rows (pid uuid, full_name text, id_value text, src text) ON COMMIT DROP;
INSERT INTO ca0649_rows VALUES
  ('8c7b61e3-709d-42f5-acf1-0c6a7e328f0a', 'Blaise Ingoglia', '17099', 'manual: FL LegiScan person 17099 "Blaise Ingoglia" (Rep HD-035, Sen SD-011 in the FL datasets on disk) = the Open States record CA_0634 linked from https://www.myfloridacfo.com/about/meet-the-cfo (House 35 2014-2022, Senate 11 2022-2025); bill-history 9x FL people leads (CA_0649)'),
  ('a5a58bc3-e654-4a35-8418-84e1ba57506f', 'Randy Fine', '19017', 'manual: FL LegiScan person 19017 "Randy Fine" (Rep HD-053, HD-033 in the FL datasets on disk) = the Open States records CA_0634 linked from https://fine.house.gov/about (elected to the Florida House in 2016); bill-history 9x FL people leads (CA_0649)'),
  ('13972902-fa8a-4ebc-91f6-b451db77c7d1', 'Byron Donalds', '18109', 'manual: FL LegiScan person 18109 "Byron Donalds" (Rep HD-080 in the FL datasets on disk) = the Open States record CA_0634 linked from https://donalds.house.gov/about (elected to the Florida House in 2016); bill-history 9x FL people leads (CA_0649)'),
  ('34042ebd-71f0-4a8c-abd8-7389da45b754', 'Aaron Bean', '15774', 'manual: FL LegiScan person 15774 "Aaron Bean" (Sen SD-004 in the FL datasets on disk) = the Open States records CA_0634 linked from https://bean.house.gov/about (elected to the Florida Senate in 2012); bill-history 9x FL people leads (CA_0649)');

DO $$
DECLARE v_bad text;
BEGIN
  SELECT string_agg(r.pid || ' is ' || coalesce(p.full_name, 'missing'), ', ') INTO v_bad
    FROM ca0649_rows r LEFT JOIN essentials.politicians p ON p.id = r.pid WHERE p.full_name IS DISTINCT FROM r.full_name;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0649 PRE: wrong person: %', v_bad; END IF;
  SELECT string_agg(r.full_name, ', ') INTO v_bad FROM ca0649_rows r
   WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m WHERE m.politician_id = r.pid AND m.id_type = 'openstates' AND m.source LIKE '%(CA_0634)');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0649 PRE: no CA_0634 Open States row: %', v_bad; END IF;
  SELECT string_agg(r.id_value || ' on ' || m.politician_id, ', ') INTO v_bad
    FROM ca0649_rows r JOIN essentials.legislative_politician_id_map m ON m.id_type = 'legiscan' AND m.id_value = r.id_value WHERE m.politician_id <> r.pid;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0649 PRE: id linked to someone else: %', v_bad; END IF;
  SELECT string_agg(r.full_name || ' ' || m.id_value, ', ') INTO v_bad
    FROM ca0649_rows r JOIN essentials.legislative_politician_id_map m ON m.politician_id = r.pid AND m.id_type = 'legiscan' WHERE m.id_value <> r.id_value;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0649 PRE: person holds another LegiScan id: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (id, politician_id, id_type, id_value, verified_at, source, match_method)
SELECT gen_random_uuid(), r.pid, 'legiscan', r.id_value, now(), r.src, 'manual' FROM ca0649_rows r
 WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m WHERE m.id_type = 'legiscan' AND m.id_value = r.id_value);

UPDATE essentials.legislative_politician_id_map m SET match_method = 'manual', source = r.src, verified_at = now()
  FROM ca0649_rows r
 WHERE m.id_type = 'legiscan' AND m.id_value = r.id_value AND m.politician_id = r.pid AND m.id_value = '17099' AND m.match_method = 'name';

DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM ca0649_rows r JOIN essentials.legislative_politician_id_map m
    ON m.id_type = 'legiscan' AND m.id_value = r.id_value AND m.politician_id = r.pid AND m.match_method = 'manual' AND m.source LIKE '%(CA_0649)';
  IF v_n <> 4 THEN RAISE EXCEPTION 'CA_0649 POST: % of 4 rows trusted', v_n; END IF;
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map WHERE source LIKE '%(CA_0649)';
  IF v_n <> 4 THEN RAISE EXCEPTION 'CA_0649 POST: % rows carry the tag, expected 4', v_n; END IF;
  RAISE NOTICE 'CA_0649 OK: LegiScan ids trusted for Ingoglia, Fine, Donalds, Bean';
END $$;

COMMIT;
