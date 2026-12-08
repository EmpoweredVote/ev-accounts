-- CA_0584_mn_former_legislators_ids.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08 UTC.
-- APPLIED to prod 2026-12-08 04:20 UTC under Chris's overnight blanket yes (gate passed: 5 rows; read back 5 manual rows).
-- Fill then applied: openstates-import.ts MN --only-people, 14 sessions (2017-2018, 2017s1, 2019-2020, 2019s1,
-- 2020s1-s7, 2021-2022, 2021s1, 2025s1), routes 4-mn/mn-routes-task47.json (= mn-routes.json row for row): member votes
-- 1,360 / 42 / 911 = 2,313 (Moran 909, Omar 486, Her 468, Flanagan 450, Fischbach 0), cosponsorships 1,564, primary
-- sponsor set on 347 bills. Every session read-back equal to the full plan. OLD VALUES: the 347 bills' sponsor_id was
-- NULL before (checked against the plan: every other stored sponsor equal); list in 4-mn/task47-sponsor-rollback.jsonl.
--
-- =============================================================================
-- CA_0584: trusted Open States ids for five former MN legislators who now hold another office (a record follows
-- the official, ADR 0010 § 5 as amended by CA_0495)
-- =============================================================================
-- WHY: bill-history task 47 (.planning/todos/2026-12-07-bill-history-47-mn-people-leads.md). The MN load (PR #1953)
-- skipped these people's 2017-2020 votes and 2017-2022 sponsorships as "not held": none had an Open States row in the
-- id map. Same pattern as CA_0579 (SD), CA_0581 (CO) and CA_0582 (HI).
--
-- PROOF (fetched with curl 2026-12-08 UTC; pages saved in .planning/research/bill-history/4-mn/pages/task47/). A name
-- match alone is never a link (ADR 0009). For each person, (a) the Legislative Reference Library's legislator record
-- (www.lrl.mn.gov/legdb/fulldetail?ID=<n>, the Legislature's own record) gives the same chamber and district as the
-- Open States record, and names the person's CURRENT office under "Other government service"; and (b) an official page
-- of that current office states the legislative service. Each Open States record is the only MN person of that surname
-- in the 2026-11 dump, and each LRL name search returns one legislator of that name in these years.
--   Moran      LRL 15356 "Rena Moran": House 2011-2022, District 65A; County Commissioner, Ramsey County, 2023 to ?
--              = Open States House 65A. ramseycountymn.gov/your-government/leadership/board-commissioners/
--              rena-moran-district-4: "a former member of the Minnesota House of Representatives ... She served six
--              terms before retiring to run for Ramsey County Commissioner in 2022." (Not Nitza Morán: she is a Puerto
--              Rico senator in our database and is in no MN record.)
--   Omar       LRL 15470 "Ilhan Omar": House 2017-2018, District 60B; U.S. Representative, 5th Congressional District,
--              Minnesota, 2019 to ? = Open States House 60B. omar.house.gov/about: represents Minnesota's 5th
--              Congressional District, sworn in January 2019, former Policy Fellow at the Humphrey School (LRL lists
--              the same fellowship, 2014-2015). She already holds bioguide O000173 (seat): a second id type.
--              WEAKER: the house.gov page does not name the state House; the LRL record carries the link.
--   Her        LRL 15532 "Kaohly Vang Her": House 2019-2025, District 64A; Mayor, Saint Paul = Open States House 64A
--              (membership 2019-01-08 to 2026-01-24). stpaul.gov/departments/mayors-office: "Saint Paul residents
--              elected Kaohly Her ... mayor in 2025 ... State Representative"; same degrees as LRL (UW-Madison finance,
--              Northeastern MBA, St. Thomas).
--   Flanagan   LRL 15451 "Peggy Flanagan": House 2015-2018, District 46A; Lieutenant Governor 01/07/2019 to ? = Open
--              States House 46A. mn.gov/governor/about-gov/peggyflanagan/index.jsp: "In 2015, Peggy was elected to the
--              Minnesota House of Representatives to serve her home community of St. Louis Park". Her politician row
--              also carries a U.S. Senate candidacy (same uuid); one person.
--   Fischbach  LRL 10180 "Michelle L. Fischbach": Senate 1996-2012 (District 14), 2013-2018 (District 13); U.S.
--              Representative, 7th Congressional District, 01/03/2021 to ? = Open States Senate 13.
--              fischbach.house.gov/about: "In 1996, Michelle was elected to the Minnesota Senate in a special election,
--              a position she held until 2018." She already holds bioguide F000470 (seat): a second id type.
-- Dump votes / sponsorships these rows let the importer load (MN 2017-2020 hold House floor votes only, so Fischbach
-- gains sponsorships only): Moran 909/610, Omar 486/267, Her 468/267, Flanagan 450/220, Fischbach 0/98.
--
-- NOT HERE: LegiScan ids. Neither Her nor Moran holds a LegiScan row. Moran left the House in January 2023 (LRL), so
-- she has no 2023-2024 record. Her served 2023-2025: her 2023-2024 votes are a LegiScan fill
-- (legiscan-member-fill.ts) after a LegiScan id row, a separate step. Namesakes the surname match also
-- found are not leads: Nitza Morán, Dan Sparks, Dan Hall, Keith Allen, Isaac Schultz (task file).
--
-- WHAT THIS DOES: inserts 5 'openstates' rows (match_method 'manual', source names the pages). Overwrites nothing.
-- Idempotent: a re-run writes 0 rows and the gate passes.
--
-- GATE: before — each uuid is the named person; no id is linked to someone else; each person holds a current office;
-- nobody already holds a different Open States id. After — all 5 rows trusted.

BEGIN;

CREATE TEMP TABLE ca0584_rows (pid uuid, full_name text, id_type text, id_value text, src text) ON COMMIT DROP;
INSERT INTO ca0584_rows VALUES
  ('18eb9f24-297d-4c64-bf14-819b79005138', 'Rena Moran', 'openstates', 'ocd-person/cb46f2ee-fe23-437b-9c49-7c52d13d6d5d', 'https://www.lrl.mn.gov/legdb/fulldetail?ID=15356 (read 2026-12-08): House 2011-2022 District 65A, Ramsey County Commissioner 2023-; https://www.ramseycountymn.gov/your-government/leadership/board-commissioners/rena-moran-district-4 (read 2026-12-08): former member of the Minnesota House, six terms = the Open States record House 65A (CA_0584)'),
  ('2c67befa-c051-4f89-853e-8de6525e4e7a', 'Ilhan Omar', 'openstates', 'ocd-person/c9e4a141-de1e-4b69-83ad-2a5018f5be84', 'https://www.lrl.mn.gov/legdb/fulldetail?ID=15470 (read 2026-12-08): House 2017-2018 District 60B, U.S. Representative MN-5 2019-; https://omar.house.gov/about (read 2026-12-08): represents MN-5 since January 2019 = the Open States record House 60B (CA_0584)'),
  ('644b3ee9-31fd-4210-b2bc-54b47d6e9a19', 'Kaohly Her', 'openstates', 'ocd-person/92da7ead-83b1-4d16-9acd-c403152fa0b0', 'https://www.lrl.mn.gov/legdb/fulldetail?ID=15532 (read 2026-12-08): House 2019-2025 District 64A, Mayor of Saint Paul; https://www.stpaul.gov/departments/mayors-office (read 2026-12-08): elected mayor 2025, former State Representative = the Open States record House 64A (CA_0584)'),
  ('c788d228-1757-4069-bca4-6a9586819dc8', 'Peggy Flanagan', 'openstates', 'ocd-person/d563a09c-876b-4384-a7cc-a15f3d5d064c', 'https://www.lrl.mn.gov/legdb/fulldetail?ID=15451 (read 2026-12-08): House 2015-2018 District 46A, Lieutenant Governor 2019-; https://mn.gov/governor/about-gov/peggyflanagan/index.jsp (read 2026-12-08): elected to the Minnesota House in 2015 (St. Louis Park) = the Open States record House 46A (CA_0584)'),
  ('dbb2888a-78f8-4f86-b793-52e90a9a2826', 'Michelle Fischbach', 'openstates', 'ocd-person/fb9dc23c-c4c6-4869-80a1-92129bf49819', 'https://www.lrl.mn.gov/legdb/fulldetail?ID=10180 (read 2026-12-08): Senate 1996-2018 (District 13 from 2013), U.S. Representative MN-7 2021-; https://fischbach.house.gov/about (read 2026-12-08): Minnesota Senate 1996-2018 = the Open States record Senate 13 (CA_0584)');

DO $$
DECLARE v_bad text;
BEGIN
  SELECT string_agg(r.pid || ' is ' || coalesce(p.full_name, 'missing') || ', not ' || r.full_name, ', ') INTO v_bad
    FROM ca0584_rows r LEFT JOIN essentials.politicians p ON p.id = r.pid
   WHERE p.full_name IS DISTINCT FROM r.full_name;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0584 PRE: wrong person: %', v_bad; END IF;

  SELECT string_agg(r.id_type || ' ' || r.id_value || ' on ' || m.politician_id, ', ') INTO v_bad
    FROM ca0584_rows r JOIN essentials.legislative_politician_id_map m ON m.id_type = r.id_type AND m.id_value = r.id_value
   WHERE m.politician_id <> r.pid;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0584 PRE: id linked to someone else: %', v_bad; END IF;

  SELECT string_agg(DISTINCT r.full_name, ', ') INTO v_bad FROM ca0584_rows r
   WHERE NOT EXISTS (SELECT 1 FROM essentials.office_current_holder och WHERE och.politician_id = r.pid);
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0584 PRE: no current office: %', v_bad; END IF;

  SELECT string_agg(r.full_name || ' ' || m.id_value, ', ') INTO v_bad
    FROM ca0584_rows r JOIN essentials.legislative_politician_id_map m ON m.politician_id = r.pid AND m.id_type = 'openstates'
   WHERE m.id_value <> r.id_value;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0584 PRE: person already holds another Open States id: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (id, politician_id, id_type, id_value, verified_at, source, match_method)
SELECT gen_random_uuid(), r.pid, r.id_type, r.id_value, now(), r.src, 'manual'
  FROM ca0584_rows r
 WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m WHERE m.id_type = r.id_type AND m.id_value = r.id_value);

DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM ca0584_rows r
    JOIN essentials.legislative_politician_id_map m ON m.id_type = r.id_type AND m.id_value = r.id_value AND m.politician_id = r.pid
   WHERE m.match_method = 'manual';
  IF v_n <> 5 THEN RAISE EXCEPTION 'CA_0584 POST: % of 5 rows trusted', v_n; END IF;
  RAISE NOTICE 'CA_0584 OK: 5 Open States ids trusted for 5 former MN legislators';
END $$;

COMMIT;
