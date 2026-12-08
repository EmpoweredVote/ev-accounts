-- CA_0582_hi_former_legislators_ids.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-07.
-- APPLIED to prod 2026-12-08 UTC on Chris's yes (gate passed: 6 rows; read back 6 manual rows).
-- Loads then applied: openstates-import.ts HI 2017-2024 --only-people (routes 4-hi/hi-routes-task44.json): member votes
-- 1,733 / 1,840 / 882 / 496 / 913 / 383 / 821 / 740 = 7,808, cosponsorships 1,782; read-backs equal the plan.
--
-- =============================================================================
-- CA_0582: trusted Open States ids for six former HI legislators who now hold another office (a record follows
-- the official, ADR 0010 § 5 as amended by CA_0495)
-- =============================================================================
-- WHY: bill-history task 44 (.planning/todos/2026-12-07-bill-history-44-hi-people-leads.md). The HI load (PR #1951)
-- skipped these people's 2017-2024 votes and sponsorships as "not held": none had an Open States row in the id map.
-- Same pattern as CA_0579 (SD) and CA_0581 (CO).
--
-- PROOF (fetched with curl 2026-12-07; pages saved in .planning/research/bill-history/4-hi/pages/). A name match alone
-- is never a link (ADR 0009). For each person, (a) an official page of their CURRENT office states the legislative
-- service, and (b) the Legislature's own per-year member lists (data.capitol.hawaii.gov/legislature/legislators.aspx
-- ?chamber=S|H, year selector; www.capitol.hawaii.gov refuses scripts, data.capitol.hawaii.gov serves the same
-- application; saved in pages/hi-lists/ with each member page memberpage.aspx?member=<id>&year=<y>) give the same
-- chamber and district as the Open States record. Each record is the only HI legislator of that name in the 2026-11
-- dump (see Green and Nishimoto below).
--   Green      governor.hawaii.gov/about/: "Governor Green began his political career in the Hawai'i State House of
--              Representatives (2004-2008) and later served in the State Senate (2008-2018)". Legislature: Senate 3,
--              2017-2018 (member 172) = Open States Senate 3. WEAKER (no district number on the page). The dump also
--              holds Open States' Governor record ocd-person/c7e5e0d4-… (executive role only, 0 votes, 0
--              sponsorships): not mapped here.
--   Tokuda     tokuda.house.gov/about/biography: "From 2006-2018, she represented Kaneohe and Kailua in the Hawai`i
--              State Senate." Legislature: Senate 24, 2017-2018 (member 214) = Open States Senate 24. She already
--              holds bioguide T000487 (seat): a second id type.
--   Tupola     honolulucitycouncil.org/district-1-tupola: "In 2014, Dr. Tupola was elected to represent District 43
--              ('Ewa-Ma'ili) in the Hawai'i State House of Representatives". Legislature: House 43, 2016-2018
--              (member 140) = Open States House 43.
--   Okimoto    honolulucitycouncil.org/district-8-okimoto-1: "elected to the State House of Representatives for
--              District 36 ... until her departure from the House in 2022". Legislature: House 36, 2019-2022
--              (member 105) = Open States House 36.
--   Nishimoto  honolulucitycouncil.org/district-5-scott-nishimoto: "In 2002, Scott began his career ... in the State
--              Legislature. Over his 22 years of service in the legislature, Scott served as Chair of House
--              Judiciary". Legislature: one member id, 103, House 21 2016-2022 and House 23 2023-2024 = Open States
--              ocd-person/a2152aef-… (House 21, to 2022) AND ocd-person/ede18c33-… (House 23, 2023-2024): Open States
--              holds him twice (task 41 H5). WEAKER (no district number on the page). This file maps a2152aef only;
--              the 2023-2024 id's rows reach him through name_overrides.json person entries
--              (HI:2023 Regular Session / HI:2024, task 44, Chris 2026-12-07), so he holds one Open States id.
--   Galuteria  oha.org/trustee/brickwood-galuteria/ (archive.org copy of 2025-12-05; oha.org answers 403 to scripts,
--              archive.org approved by Chris 2026-12-07): "He was elected as an At-Large Trustee in 2022 ... his
--              prior role as a Hawai'i State Senator from 2008 to 2018." Legislature: Senate 12, 2017-2018 (member
--              170) = Open States Senate 12. WEAKER (no district number on the page).
-- Dump votes / sponsorships these rows let the importer load (HI 2017-2024 hold committee votes only): Nishimoto
-- 2,011/98 + 2,023/628 (routed), Galuteria 1,744/616, Okimoto 1,383/222, Tokuda 1,359/55, Tupola 915/38, Green
-- 392/185.
--
-- NOT HERE: Bob McDermott (S20) and Micah Aiu (H32), seated 2026-12-06 (CA_0526). The weekly member-ids sync matches by
-- seat from Open States' current roster, which still lists the outgoing members (Fevella, Shimizu); Chris 2026-12-07:
-- wait for the sync, no manual row. NOT HERE: Sylvia Luke (no current office; the Lieutenant Governor is now Derek
-- Kawakami). Kidani, Aquino, Holt, Shimabukuro: no politician row, not sitting (former members, ADR 0010 § 5).
--
-- WHAT THIS DOES: inserts 6 'openstates' rows (match_method 'manual', source names the page). Overwrites nothing.
-- Idempotent: a re-run writes 0 rows and the gate passes.
--
-- GATE: before — each uuid is the named person; no id is linked to someone else; each person holds a current office;
-- nobody already holds a different Open States id. After — all 6 rows trusted.

BEGIN;

CREATE TEMP TABLE ca0582_rows (pid uuid, full_name text, id_type text, id_value text, src text) ON COMMIT DROP;
INSERT INTO ca0582_rows VALUES
  ('76307cf7-47dd-4b0a-ac4b-ed218095bf47', 'Josh Green', 'openstates', 'ocd-person/342ddd0b-d580-4790-8aa1-3ffceed3cecc', 'https://governor.hawaii.gov/about/ (read 2026-12-07): State House 2004-2008, State Senate 2008-2018 (no district); HI Legislature member 172 Senate 3 2017-2018 = the Open States record (CA_0582)'),
  ('761aa2ac-d877-4654-97c7-60bf40980f63', 'Jill N. Tokuda', 'openstates', 'ocd-person/d87c604b-6fb5-413c-b4ce-48fc36b3ca9f', 'https://tokuda.house.gov/about/biography (read 2026-12-07): represented Kaneohe and Kailua in the State Senate 2006-2018; HI Legislature member 214 Senate 24 2017-2018 = the Open States record (CA_0582)'),
  ('b27e2c51-799a-45f8-ac0d-77d9668a0d6c', 'Andria Tupola', 'openstates', 'ocd-person/5392272d-487e-4539-9558-52fd33c486d0', 'https://www.honolulucitycouncil.org/district-1-tupola (read 2026-12-07): elected 2014 to represent District 43 in the State House; HI Legislature member 140 House 43 2016-2018 = the Open States record (CA_0582)'),
  ('668002be-eac2-411a-97b9-ecfc5afc748d', 'Val Aquino Okimoto', 'openstates', 'ocd-person/0893bbd0-5e0d-4dc4-aca4-cb771597301b', 'https://www.honolulucitycouncil.org/district-8-okimoto-1 (read 2026-12-07): State House District 36, 2018-2022; HI Legislature member 105 House 36 2019-2022 = the Open States record (CA_0582)'),
  ('6ab2c8fb-0e15-4273-af14-e3272f869440', 'Scott Y. Nishimoto', 'openstates', 'ocd-person/a2152aef-d03f-4050-8f98-1e31aabfedf1', 'https://www.honolulucitycouncil.org/district-5-scott-nishimoto (read 2026-12-07): 22 years in the State Legislature from 2002, Chair of House Judiciary (no district); HI Legislature member 103 House 21 2016-2022 = the Open States record (CA_0582)'),
  ('11e54ca2-ac74-4c4c-b9ea-3b68bb89f5d2', 'Brickwood Galuteria', 'openstates', 'ocd-person/5c519f9f-0957-4e7d-ab81-16c6480766cf', 'https://www.oha.org/trustee/brickwood-galuteria/ (archive.org copy 2025-12-05, read 2026-12-07): At-Large Trustee from 2022, State Senator 2008-2018 (no district); HI Legislature member 170 Senate 12 2017-2018 = the Open States record (CA_0582)');

DO $$
DECLARE v_bad text;
BEGIN
  SELECT string_agg(r.pid || ' is ' || coalesce(p.full_name, 'missing') || ', not ' || r.full_name, ', ') INTO v_bad
    FROM ca0582_rows r LEFT JOIN essentials.politicians p ON p.id = r.pid
   WHERE p.full_name IS DISTINCT FROM r.full_name;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0582 PRE: wrong person: %', v_bad; END IF;

  SELECT string_agg(r.id_type || ' ' || r.id_value || ' on ' || m.politician_id, ', ') INTO v_bad
    FROM ca0582_rows r JOIN essentials.legislative_politician_id_map m ON m.id_type = r.id_type AND m.id_value = r.id_value
   WHERE m.politician_id <> r.pid;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0582 PRE: id linked to someone else: %', v_bad; END IF;

  SELECT string_agg(DISTINCT r.full_name, ', ') INTO v_bad FROM ca0582_rows r
   WHERE NOT EXISTS (SELECT 1 FROM essentials.office_current_holder och WHERE och.politician_id = r.pid);
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0582 PRE: no current office: %', v_bad; END IF;

  SELECT string_agg(r.full_name || ' ' || m.id_value, ', ') INTO v_bad
    FROM ca0582_rows r JOIN essentials.legislative_politician_id_map m ON m.politician_id = r.pid AND m.id_type = 'openstates'
   WHERE m.id_value <> r.id_value;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0582 PRE: person already holds another Open States id: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (id, politician_id, id_type, id_value, verified_at, source, match_method)
SELECT gen_random_uuid(), r.pid, r.id_type, r.id_value, now(), r.src, 'manual'
  FROM ca0582_rows r
 WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m WHERE m.id_type = r.id_type AND m.id_value = r.id_value);

DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM ca0582_rows r
    JOIN essentials.legislative_politician_id_map m ON m.id_type = r.id_type AND m.id_value = r.id_value AND m.politician_id = r.pid
   WHERE m.match_method = 'manual';
  IF v_n <> 6 THEN RAISE EXCEPTION 'CA_0582 POST: % of 6 rows trusted', v_n; END IF;
  RAISE NOTICE 'CA_0582 OK: 6 Open States ids trusted for 6 former HI legislators';
END $$;

COMMIT;
