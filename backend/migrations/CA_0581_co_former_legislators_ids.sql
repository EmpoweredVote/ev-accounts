-- CA_0581_co_former_legislators_ids.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-07.
-- APPLIED to prod 2026-12-07 (gate passed: 7 rows; read back 7 manual rows).
--
-- =============================================================================
-- CA_0581: trusted Open States ids for seven former CO legislators who now hold another office (a record follows
-- the official, ADR 0010 § 5 as amended by CA_0495)
-- =============================================================================
-- WHY: bill-history task 42 (.planning/todos/2026-12-07-bill-history-42-co-people-leads.md). The CO load (PR #1947)
-- skipped these people's 2017-2024 votes and sponsorships as "not held": none had an Open States row in the id map.
-- Same pattern as CA_0579 (SD).
--
-- PROOF (fetched with curl 2026-12-07; pages saved in .planning/research/bill-history/4-co/pages/). A name match alone
-- is never a link (ADR 0009). For each person, (a) an official page of their CURRENT office states the legislative
-- service, and (b) the legislature's own member page (leg.colorado.gov/legislators/<name>, saved as leg-<name>.html)
-- gives the same chamber and district as the Open States record. Each Open States record is the only CO legislator of
-- that given name and surname in the 2026-11 dump (other surname holders: Mary Young, James E "Jim" Kerr).
--   Zenzinger  jeffco.us/m/newsflash/Archive/Item/2317?arcId=5718 (2025-01-16): "Newly sworn-in Jefferson County
--              Commissioner Rachel Zenzinger is a former Colorado Senator from Arvada". Legislature: Senate 19 (Adams,
--              Jefferson) = Open States Senate 19, 2017-01-11..2025-01-08. WEAKER (no district number on the page).
--   Kerr       jeffco.us/4228/Andy-Kerr-District-2: "He joined the Colorado General Assembly in 2006 ... elected to
--              the State Senate, representing Senate District 22 until 2018." Legislature: Senate 22 = Open States.
--   Grantham   fremontcountyco.gov/commissioners/meet-commissioners: "In 2010 he was elected to his first term as
--              State Senator District 2 ... In 2017 and 2018 Kevin served as the President of the Colorado State
--              Senate." Legislature: Senate 2 = Open States Senate 2.
--   Scott      regents.cu.edu/meet-the-regents/ray-scott: "Scott served in the Colorado General Assembly for twelve
--              years, where he spent four years in the House of Representatives and eight years in the Senate."
--              Legislature: Senate 7 (Mesa) = Open States Senate 7. WEAKER (no district number on the page).
--   Young      treasury.colorado.gov/about-the-treasury/about-treasurer-dave-young: "As a state legislator, Young
--              served on the Joint Budget Committee and as Chair of the House Appropriations Committee".
--              Legislature: House 50 (Weld) = Open States House 50. WEAKER (no district number on the page).
--              The same site lists a Treasurer-Elect (Jeff Bridges): Young holds the office until January 2027.
--   Pettersen  pettersen.house.gov/about: "She served in the Colorado state legislature for a decade before being
--              elected in 2022". Legislature: Senate 22 (Jefferson) = Open States House 28 then Senate 22.
--              WEAKER (no district number on the page). She already holds bioguide P000620 (seat): a second id type.
--   Evans      gabeevans.house.gov/about/about: "In 2022, he was elected to serve Colorado House District 48".
--              Legislature: House 48 = Open States House 48, 2023-01-09..2025-01-06. Already holds bioguide E000300.
-- Dump votes / sponsorships these rows let the importer load: Zenzinger 6,004/427, Scott 4,400/63, Pettersen
-- 4,341/134, Evans 1,882/23, Grantham 171/19, Kerr 0/41, Young 0/48 (2017 CO votes are committee votes only).
--
-- NOT HERE: María González (HD-32). The weekly member-ids sync matches her by seat (dry run 2026-12-07: CO 1 new row,
-- hers). It missed her only because CA_0559 seated her at 2026-12-06 20:51 UTC, after that day's sync (14:02 UTC).
-- NOT HERE: the 'Soper' duplicate (ocd-person/990cde35-…, "John F Soper", House 34 2011-2012), whose id carries Matt
-- Soper's 2019A/2020A/2020B votes: route decided separately (task 42).
--
-- WHAT THIS DOES: inserts 7 'openstates' rows (match_method 'manual', source names the page). Overwrites nothing.
-- Idempotent: a re-run writes 0 rows and the gate passes.
--
-- GATE: before — each uuid is the named person; no id is linked to someone else; each person holds a current office;
-- nobody already holds a different Open States id. After — all 7 rows trusted.

BEGIN;

CREATE TEMP TABLE ca0581_rows (pid uuid, full_name text, id_type text, id_value text, src text) ON COMMIT DROP;
INSERT INTO ca0581_rows VALUES
  ('18afb4e1-8de0-46ac-b465-4a0a77d5d8b8', 'Rachel Zenzinger', 'openstates', 'ocd-person/f7486270-9e45-4213-9520-aa7150e34baa', 'https://www.jeffco.us/m/newsflash/Archive/Item/2317?arcId=5718 (read 2026-12-07): former Colorado Senator from Arvada (no district); leg.colorado.gov/legislators/rachel-zenzinger Senate 19 = the Open States record (CA_0581)'),
  ('2a4f8c88-c969-4b8d-b51f-b8e2479cf956', 'Andy Kerr', 'openstates', 'ocd-person/96149a77-fd88-4a24-b391-11f9f2ced36d', 'https://www.jeffco.us/4228/Andy-Kerr-District-2 (read 2026-12-07): House from 2006, Senate District 22 until 2018; leg.colorado.gov/legislators/andy-kerr Senate 22 = the Open States record (CA_0581)'),
  ('bc6296a0-66f5-47af-b466-ae00998c3c02', 'Kevin Grantham', 'openstates', 'ocd-person/71b91ca6-e09d-4b4e-a533-be2d43a33e8e', 'https://fremontcountyco.gov/commissioners/meet-commissioners (read 2026-12-07): State Senator District 2 from 2010, Senate President 2017-2018; leg.colorado.gov/legislators/kevin-grantham Senate 2 = the Open States record (CA_0581)'),
  ('b539ec45-dbec-45fe-98b3-5599d48df8e4', 'Ray Scott', 'openstates', 'ocd-person/01d42abe-6bf4-4e30-b58c-a52a29b8c809', 'https://regents.cu.edu/meet-the-regents/ray-scott (read 2026-12-07): twelve years in the General Assembly, four House and eight Senate (no district); leg.colorado.gov/legislators/ray-scott Senate 7 = the Open States record (CA_0581)'),
  ('8868cae5-a50a-483b-be2e-b581894c1b6b', 'Dave Young', 'openstates', 'ocd-person/f8dbcfdd-86f8-45e5-ae38-2f6e85ff7a54', 'https://treasury.colorado.gov/about-the-treasury/about-treasurer-dave-young (read 2026-12-07): state legislator, JBC member and House Appropriations chair (no district); leg.colorado.gov/legislators/dave-young House 50 = the Open States record (CA_0581)'),
  ('3142051c-9ded-4883-95fc-4af1de6e6eec', 'Brittany Pettersen', 'openstates', 'ocd-person/c06efba5-249e-44a1-8e50-551ac73b3da9', 'https://pettersen.house.gov/about (read 2026-12-07): served in the Colorado state legislature for a decade (no district); leg.colorado.gov/legislators/brittany-pettersen Senate 22 = the Open States record (CA_0581)'),
  ('0a636eab-2b48-42d6-a4c6-e5759fb4c306', 'Gabe Evans', 'openstates', 'ocd-person/2b736767-4c7e-4cd2-bd94-686a9302bba0', 'https://gabeevans.house.gov/about/about (read 2026-12-07): elected 2022 to Colorado House District 48; leg.colorado.gov/legislators/gabe-evans House 48 = the Open States record (CA_0581)');

DO $$
DECLARE v_bad text;
BEGIN
  SELECT string_agg(r.pid || ' is ' || coalesce(p.full_name, 'missing') || ', not ' || r.full_name, ', ') INTO v_bad
    FROM ca0581_rows r LEFT JOIN essentials.politicians p ON p.id = r.pid
   WHERE p.full_name IS DISTINCT FROM r.full_name;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0581 PRE: wrong person: %', v_bad; END IF;

  SELECT string_agg(r.id_type || ' ' || r.id_value || ' on ' || m.politician_id, ', ') INTO v_bad
    FROM ca0581_rows r JOIN essentials.legislative_politician_id_map m ON m.id_type = r.id_type AND m.id_value = r.id_value
   WHERE m.politician_id <> r.pid;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0581 PRE: id linked to someone else: %', v_bad; END IF;

  SELECT string_agg(DISTINCT r.full_name, ', ') INTO v_bad FROM ca0581_rows r
   WHERE NOT EXISTS (SELECT 1 FROM essentials.office_current_holder och WHERE och.politician_id = r.pid);
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0581 PRE: no current office: %', v_bad; END IF;

  SELECT string_agg(r.full_name || ' ' || m.id_value, ', ') INTO v_bad
    FROM ca0581_rows r JOIN essentials.legislative_politician_id_map m ON m.politician_id = r.pid AND m.id_type = 'openstates'
   WHERE m.id_value <> r.id_value;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0581 PRE: person already holds another Open States id: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (id, politician_id, id_type, id_value, verified_at, source, match_method)
SELECT gen_random_uuid(), r.pid, r.id_type, r.id_value, now(), r.src, 'manual'
  FROM ca0581_rows r
 WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m WHERE m.id_type = r.id_type AND m.id_value = r.id_value);

DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM ca0581_rows r
    JOIN essentials.legislative_politician_id_map m ON m.id_type = r.id_type AND m.id_value = r.id_value AND m.politician_id = r.pid
   WHERE m.match_method = 'manual';
  IF v_n <> 7 THEN RAISE EXCEPTION 'CA_0581 POST: % of 7 rows trusted', v_n; END IF;
  RAISE NOTICE 'CA_0581 OK: 7 Open States ids trusted for 7 former CO legislators';
END $$;

COMMIT;
