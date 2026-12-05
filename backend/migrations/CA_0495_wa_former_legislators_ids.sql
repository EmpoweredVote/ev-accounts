-- CA_0495_wa_former_legislators_ids.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-05.
-- APPLIED to prod 2026-12-05 (gate passed: 9 rows). Loads then applied: openstates-import.ts --only-people for WA
-- 2017-18/2019-20/2021-22 (+6,188 / +7,071 / +3,561 votes; read-backs equal the full plan); legiscan-member-fill.ts
-- for 2037 (Rolfes, Randall, Kuderer: votes 1,551 -> 4,153, sponsors filled 34).
--
-- =============================================================================
-- CA_0495: trusted ids for six former WA legislators who now hold another office (a record follows the official)
-- =============================================================================
-- WHY: ruling 2026-12-05 (bill-history task 3.5, .planning/todos/2026-12-05-bill-history-27-p3-5-fill-wa-vote-gaps.md):
-- if a former legislator still holds an elected office we track, their legislative votes are loaded. ADR 0010 § 5
-- said "former members skipped" only because they had no trusted Open States id; ADR 0010 is amended in the same PR.
-- The Open States importer and the LegiScan fill attach votes to any trusted map row, sitting or not.
--
-- PROOF (fetched 2026-12-05 with curl; quotes cut by script from the saved pages, kept with the pages in
-- .planning/research/bill-history/3-5/former-proof/PROOF.md). A name match alone is never a link (ADR 0009): of 13 WA
-- name matches between Open States' former legislators and our officeholders, 3 were other people (OH, MI, CO).
--   Hobbs        sos.wa.gov/node/11561: "the state senator for Washington's 44th legislative district from 2006 to 2021"
--   Kuderer      insurance.wa.gov/about-us/about-patty-kuderer: "appointed to the state House in 2015 and then became the
--                48th Legislative District's first female state Senator in 2017"
--   Rolfes       kitsap.gov/BOC_p/Pages/Dist1home.aspx: "served in the Washington State Senate from 2011 to 2023";
--                Kitsap County bulletin 2023-06-05: "has represented the 23 rd Legislative District"
--   Pellicciotti tre.wa.gov/node/235: "While representing the 30 th Legislative District"
--   Randall      randall.house.gov/about: "won the most competitive state senate district in Washington" (2018, 2022)
--   Baumgartner  baumgartner.house.gov/about: "served as a Washington State Senator" / "eight years in the State Senate"
--   Randall and Baumgartner are WEAKER (no district number): each is the only WA legislator of that name in Open States
--   and the dates agree. Every Open States record's seat equals the page's; LegiScan's people records (2037) give the
--   same seats (Rolfes SD-023, Randall SD-026, Kuderer SD-048).
--
-- WHAT THIS DOES:
--   * inserts 6 'openstates' rows (match_method 'manual', source names the page), one per person;
--   * inserts 2 'legiscan' rows (manual): Rolfes 3555, Randall 20598;
--   * raises Kuderer's existing legiscan row 17785 from 'name' to 'manual'. OLD VALUE (row d4ab184b-c7b7-4d04-86f4-01259cfdae63):
--     match_method 'name', source 'legiscan-state-people', verified_at 2026-10-08T12:24:48.793Z.
--   Idempotent: a re-run writes 0 rows and the gate passes.
--
-- GATE: before — no id is linked to someone else; each person holds a current office. After — all 9 rows trusted.

BEGIN;

CREATE TEMP TABLE ca0495_rows (pid uuid, id_type text, id_value text, src text) ON COMMIT DROP;
INSERT INTO ca0495_rows VALUES
  ('87f17e16-15dc-47d7-889a-40ee329f17b7', 'openstates', 'ocd-person/14816361-a653-4221-9673-416581c9d97d', 'https://sos.wa.gov/node/11561 (read 2026-12-05): state senator, 44th legislative district, 2006-2021; Open States record Senate 44 (CA_0495)'),
  ('9c3beb27-18df-4c31-86ac-3921d0c776ab', 'openstates', 'ocd-person/ef6a28f2-da94-4a3f-850a-b005cffa884d', 'https://www.insurance.wa.gov/about-us/about-patty-kuderer (read 2026-12-05): House 2015, 48th district Senator 2017; Open States record House/Senate 48 (CA_0495)'),
  ('8f96526a-f369-4f45-86ba-a2a3a3ea67f8', 'openstates', 'ocd-person/50811991-54a5-4145-abce-5db82db9cac2', 'https://www.kitsap.gov/BOC_p/Pages/Dist1home.aspx + Kitsap County bulletin 2023-06-05 (read 2026-12-05): Senate 2011-2023, 23rd district; Open States record Senate 23 (CA_0495)'),
  ('cb4548a9-9d24-4696-8f88-8cc140ae88ac', 'openstates', 'ocd-person/90c071c5-106f-4b94-a60c-8bb5abaaf2e2', 'https://tre.wa.gov/node/235 (read 2026-12-05): House, 30th legislative district; Open States record House 30 (CA_0495)'),
  ('ddbbc3e9-50e5-4ad1-94a3-a81eef7cb50b', 'openstates', 'ocd-person/f93ca36c-e072-46a3-a70a-2605b425517e', 'https://randall.house.gov/about (read 2026-12-05): won a WA state senate district 2018 and 2022 (no number); only WA legislator of the name in Open States, Senate 26 2019-2025 (CA_0495)'),
  ('c60ccfdc-8065-431b-90ef-8aac1cb1d667', 'openstates', 'ocd-person/a1bf3cb2-5ebd-4141-add6-82509854a88d', 'https://baumgartner.house.gov/about (read 2026-12-05): eight years a WA State Senator (no number); only WA legislator of the name in Open States, Senate 6 to 2019 (CA_0495)'),
  ('8f96526a-f369-4f45-86ba-a2a3a3ea67f8', 'legiscan', '3555',  'LegiScan people 3555 Sen SD-023 (dataset 2037) = the seat on https://www.kitsap.gov/BOC_p/Pages/Dist1home.aspx and the Open States record (read 2026-12-05, CA_0495)'),
  ('ddbbc3e9-50e5-4ad1-94a3-a81eef7cb50b', 'legiscan', '20598', 'LegiScan people 20598 Sen SD-026 (dataset 2037) = the Open States record''s seat; identity per https://randall.house.gov/about (read 2026-12-05, CA_0495)'),
  ('9c3beb27-18df-4c31-86ac-3921d0c776ab', 'legiscan', '17785', 'LegiScan people 17785 Sen SD-048 (dataset 2037) = the seat on https://www.insurance.wa.gov/about-us/about-patty-kuderer (read 2026-12-05, CA_0495)');

DO $$
DECLARE v_bad text;
BEGIN
  SELECT string_agg(r.id_type || ' ' || r.id_value || ' on ' || m.politician_id, ', ') INTO v_bad
    FROM ca0495_rows r JOIN essentials.legislative_politician_id_map m ON m.id_type = r.id_type AND m.id_value = r.id_value
   WHERE m.politician_id <> r.pid;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0495 PRE: id linked to someone else: %', v_bad; END IF;

  SELECT string_agg(DISTINCT r.pid::text, ', ') INTO v_bad FROM ca0495_rows r
   WHERE NOT EXISTS (SELECT 1 FROM essentials.office_current_holder och WHERE och.politician_id = r.pid);
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0495 PRE: no current office: %', v_bad; END IF;

  SELECT string_agg(m.id::text, ', ') INTO v_bad FROM essentials.legislative_politician_id_map m
   WHERE m.id_type = 'legiscan' AND m.id_value = '17785'
     AND NOT (m.id = 'd4ab184b-c7b7-4d04-86f4-01259cfdae63' AND (m.match_method = 'name' OR m.source LIKE '%(CA_0495)'));
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0495 PRE: Kuderer legiscan row not as recorded: %', v_bad; END IF;
END $$;

UPDATE essentials.legislative_politician_id_map m
   SET match_method = 'manual', source = m.source || '; ' || r.src, verified_at = now()
  FROM ca0495_rows r
 WHERE m.id = 'd4ab184b-c7b7-4d04-86f4-01259cfdae63' AND r.id_type = 'legiscan' AND r.id_value = '17785'
   AND m.match_method = 'name';

INSERT INTO essentials.legislative_politician_id_map (id, politician_id, id_type, id_value, verified_at, source, match_method)
SELECT gen_random_uuid(), r.pid, r.id_type, r.id_value, now(), r.src, 'manual'
  FROM ca0495_rows r
 WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m WHERE m.id_type = r.id_type AND m.id_value = r.id_value);

DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM ca0495_rows r
    JOIN essentials.legislative_politician_id_map m ON m.id_type = r.id_type AND m.id_value = r.id_value AND m.politician_id = r.pid
   WHERE m.match_method = 'manual';
  IF v_n <> 9 THEN RAISE EXCEPTION 'CA_0495 POST: % of 9 rows trusted', v_n; END IF;
  RAISE NOTICE 'CA_0495 OK: 6 Open States + 3 LegiScan ids trusted for 6 former WA legislators';
END $$;

COMMIT;
