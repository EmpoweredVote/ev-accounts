-- CA_0524_in_legiscan_ids_sitting_and_former.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-05.
-- APPLIED to prod 2026-12-05 on Chris's yes (apply-migration-file.mjs; gate passed: 12 rows). Controls watched failing
-- first: an id held by someone else (Beau Baird's 20593) and a former member marked sitting (Houchin) each failed PRE.
-- Loads then applied: legiscan-disk-import.ts IN 2017-2023 (9 sessions, 337,920 member votes incl. these 12 people);
-- legiscan-member-fill.ts --from-disk for group A on 2143 (votes 0 -> 2,573, sponsors filled 51) and 2234 (0 -> 1,853, 31).
--
-- =============================================================================
-- CA_0524: trusted LegiScan ids for 5 sitting Indiana legislators and 7 former ones who hold an office we track
-- =============================================================================
-- WHY: bill-history task 4.IN-b (.planning/todos/2026-12-05-bill-history-31-p4-in-legiscan-disk-loader.md). IN 2017-2023
-- load from the LegiScan datasets on disk (scripts/bill-history/legiscan-disk-import.ts), and votes attach ONLY through a
-- trusted `legiscan` row of the id map (ADR 0009). The loader's dry run (2026-12-05) listed every LegiScan person it
-- had to skip. Two groups of them are people we hold:
--
-- A. Five SITTING members with no LegiScan row at all (so their 2025 and 2026 LegiScan votes are missing too). The
--    importer's own seat pairing (pairLegiscanPerson + loadSeatCandidates('IN')) pairs each one: LegiScan seat = the seat
--    the politician holds; family name agrees; the politician has a seat-matched Open States id. LegiScan's people files
--    give the same seat in every IN dataset 2017-2026 the person appears in, including 2025 (2143) and 2026 (2234).
--    Same shape as the importer's own seat pairing and CA_0492: match_method 'id_crosswalk'.
--      5597  Michael Young       Sen SD-035 -> Senate 35  debcc50e-5de4-4208-82da-9e1a2b704ebc
--      16530 Micheal Aylesworth  Rep HD-011 -> House 11   36b039a6-2224-4b73-90b4-2de142d16183 (ours: Mike Aylesworth)
--      20013 John Prescott       Rep HD-033 -> House 33   a2bb7489-51a4-4498-be87-ef040eae4ccf (ours: J.D. Prescott)
--      22016 Mitch Gore          Rep HD-089 -> House 89   890e2fa1-bd19-43ae-b445-c92b80496710
--      22288 Blake Johnson       Rep HD-100 -> House 100  8c12dbdc-8afa-409a-8681-928c2e23e93e (ours: Robert B Johnson)
--    🔴 The same seat pairing also offered two NAMESAKES, refused here: 10818 "James Baird" Rep HD-044 -> Beau Baird
--    (60dec8ad, his son, who holds HD-44 now and has his own LegiScan id 20593) and 5494 "Patrick Bauer" Rep HD-006 ->
--    Maureen Bauer (fd414331, own id 22128). Seat + family name is a lead, never a link by itself.
--
-- B. Former legislators who now hold an elected office we track: a record follows the official (ADR 0010 § 5, ruling
--    2026-12-05). match_method 'manual'; each source names the page that states the service, read on a date.
--    Proof for Houchin, Spartz, Melton, Ellington: .planning/research/bill-history/4-in/former-proof/PROOF.md (CA_0523,
--    their Open States ids). New pages fetched 2026-12-05 with curl, quotes cut by script, saved beside it:
--      16533 Erin Houchin   Sen SD-047 2017-2022 -> US House IN-9   houchin.house.gov/about: "represented the 47th District
--                           in the Indiana Senate for eight years"
--      19458 Victoria Spartz Sen SD-020 2018-2020 -> US House IN-5  spartz.house.gov/about: "Indiana State Senator".
--                           WEAKER (no district): the only IN legislator of the name; dates agree.
--      17998 Eddie Melton   Sen SD-003 2017-2023 -> Mayor of Gary   gary.gov/office-of-the-mayor: "elected to the Indiana
--                           State Senate, representing the 3rd District"
--      17791 Jeff Ellington Rep HD-062 2017-2022 -> IN Senate 39 (from 2026-11-04; LegiScan's 2026 dataset predates it)
--                           = the House 62 record of his Open States id (CA_0523). WEAKER: Ballotpedia names the seat.
--      5541  Mark Messmer   Sen SD-048 2017-2023 -> US House IN-8   messmer.house.gov/about: "leadership in the Indiana
--                           Statehouse". WEAKER (no chamber or district): the only IN legislator of the name. Open
--                           States holds his Senate votes with no person id (CA_0523 left him out); LegiScan names him.
--      10818 James Baird    Rep HD-044 2017-2018 -> US House IN-4   baird.house.gov/about: "served eight years as a State
--                           Representative in the Indiana General Assembly". WEAKER (no district): the only IN legislator
--                           of the name James/Jim Baird; NOT Beau Baird (see A).
--      16704 Mike Braun     Rep HD-063 2017 -> Governor             in.gov/gov/about-the-governor/about-governor-mike-braun:
--                           "a State Representative from 2014-2017". WEAKER (no district): the only IN legislator of the
--                           name. ⚠ He already holds LegiScan 20294 (his US Senate record, Sen SD-IN in LegiScan's US
--                           datasets), so he will hold two legiscan ids; the member-ids health count "people with two ids
--                           of one type" goes 1 -> 2 (KS Thompson is the 1).
--    Not linked: Frank Mrvan Sr. (5587, Sen SD-001) is not Frank J. Mrvan (US House IN-1); Mike Speedy's seat as
--    Commissioner of Labor is stale (in.gov/dol names Tony Hardman); Charlie Brown (12223, Rep HD-003; Lake County
--    Council D3): the county page lists the councilman but no page found ties him to the House seat.
--
-- WHAT THIS DOES: inserts 12 legislative_politician_id_map rows, id_type 'legiscan'. Overwrites nothing. Idempotent: a
--   re-run inserts 0 rows and the gate passes. Votes load afterwards with legiscan-disk-import.ts (2017-2023, re-run of a
--   loaded session upserts only the new people's rows) and, for group A's 2025/2026 votes, legiscan-member-fill.ts.
--
-- GATE: before — no id is linked to someone else; every person holds a current office; group A each has a trusted Open
--   States id. After — all 12 rows present and trusted, each id on exactly one politician.

BEGIN;

CREATE TEMP TABLE ca0524_rows (legiscan_id text, pid uuid, method text, sitting boolean, src text) ON COMMIT DROP;
INSERT INTO ca0524_rows VALUES
  ('5597',  'debcc50e-5de4-4208-82da-9e1a2b704ebc', 'id_crosswalk', true,  'legiscan-state-people datasets 1408-2234: Sen SD-035 = our Senate 35; family name agrees; seat-matched Open States id (CA_0524)'),
  ('16530', '36b039a6-2224-4b73-90b4-2de142d16183', 'id_crosswalk', true,  'legiscan-state-people datasets 1408-2234: Rep HD-011 = our House 11; family name agrees; seat-matched Open States id (CA_0524)'),
  ('20013', 'a2bb7489-51a4-4498-be87-ef040eae4ccf', 'id_crosswalk', true,  'legiscan-state-people datasets 1631-2234: Rep HD-033 = our House 33; family name agrees; seat-matched Open States id (CA_0524)'),
  ('22016', '890e2fa1-bd19-43ae-b445-c92b80496710', 'id_crosswalk', true,  'legiscan-state-people datasets 1719-2234: Rep HD-089 = our House 89; family name agrees; seat-matched Open States id (CA_0524)'),
  ('22288', '8c12dbdc-8afa-409a-8681-928c2e23e93e', 'id_crosswalk', true,  'legiscan-state-people datasets 1719-2234: Rep HD-100 = our House 100; family name agrees; seat-matched Open States id (CA_0524)'),
  ('16533', '68568faf-1e0f-4ca2-89d9-bda625665712', 'manual', false, 'https://houchin.house.gov/about (read 2026-12-05): represented the 47th District in the Indiana Senate; LegiScan 16533 Sen SD-047 2017-2022 (CA_0524)'),
  ('19458', 'c8e48169-7259-43d8-a1e9-548f476398b5', 'manual', false, 'https://spartz.house.gov/about (read 2026-12-05): Indiana State Senator (no number); only IN legislator of the name; LegiScan 19458 Sen SD-020 2018-2020 (CA_0524)'),
  ('17998', '31546d5a-b051-4f90-a777-f6c15781532e', 'manual', false, 'https://www.gary.gov/office-of-the-mayor (read 2026-12-05): elected to the Indiana State Senate, 3rd District; LegiScan 17998 Sen SD-003 2017-2023 (CA_0524)'),
  ('17791', '6a7a36f8-2fa5-4e1b-bdc6-6df3b63a4ac4', 'manual', false, 'https://ballotpedia.org/Jeff_Ellington (read 2026-12-05): prior office Indiana House 62, 2016-2022 = his Open States record (CA_0523); LegiScan 17791 Rep HD-062 2017-2022 (CA_0524)'),
  ('5541',  'b695b4e2-ca56-470d-84d2-9912a483af16', 'manual', false, 'https://messmer.house.gov/about (read 2026-12-05): leadership in the Indiana Statehouse (no chamber); only IN legislator of the name; LegiScan 5541 Sen SD-048 2017-2023 (CA_0524)'),
  ('10818', '6b2cfe00-2c5a-47bf-a1ae-59a0a3ca8452', 'manual', false, 'https://baird.house.gov/about (read 2026-12-05): eight years a State Representative in the Indiana General Assembly (no district); only IN legislator James/Jim Baird, not Beau Baird (20593); LegiScan 10818 Rep HD-044 2017-2018 (CA_0524)'),
  ('16704', 'a73e7a2a-48b0-4636-8fa4-5324ede65833', 'manual', false, 'https://www.in.gov/gov/about-the-governor/about-governor-mike-braun (read 2026-12-05): State Representative 2014-2017 (no district); only IN legislator of the name; LegiScan 16704 Rep HD-063 2017 (his US Senate LegiScan id is 20294) (CA_0524)');

DO $$
DECLARE v_bad text;
BEGIN
  SELECT string_agg(r.legiscan_id || ' on ' || m.politician_id, ', ') INTO v_bad
    FROM ca0524_rows r JOIN essentials.legislative_politician_id_map m ON m.id_type = 'legiscan' AND m.id_value = r.legiscan_id
   WHERE m.politician_id <> r.pid;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0524 PRE: LegiScan id linked to someone else: %', v_bad; END IF;

  SELECT string_agg(r.legiscan_id, ', ') INTO v_bad FROM ca0524_rows r
   WHERE NOT EXISTS (SELECT 1 FROM essentials.office_current_holder och WHERE och.politician_id = r.pid);
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0524 PRE: person holds no current office: %', v_bad; END IF;

  SELECT string_agg(r.legiscan_id, ', ') INTO v_bad FROM ca0524_rows r
   WHERE r.sitting AND NOT EXISTS (
     SELECT 1 FROM essentials.legislative_politician_id_map m
      WHERE m.politician_id = r.pid AND m.id_type = 'openstates' AND m.match_method = 'seat');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0524 PRE: sitting member without a seat-matched Open States id: %', v_bad; END IF;

  SELECT string_agg(r.legiscan_id, ', ') INTO v_bad FROM ca0524_rows r
   WHERE r.sitting AND NOT EXISTS (
     SELECT 1 FROM essentials.office_current_holder och
       JOIN essentials.offices o ON o.id = och.office_id JOIN essentials.districts d ON d.id = o.district_id
      WHERE och.politician_id = r.pid AND d.district_type IN ('STATE_UPPER', 'STATE_LOWER') AND upper(d.state) = 'IN');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0524 PRE: sitting member holds no Indiana legislative seat: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (id, politician_id, id_type, id_value, verified_at, source, match_method)
SELECT gen_random_uuid(), r.pid, 'legiscan', r.legiscan_id, now(), r.src, r.method
  FROM ca0524_rows r
 WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m WHERE m.id_type = 'legiscan' AND m.id_value = r.legiscan_id);

DO $$
DECLARE v_n int; v_multi int;
BEGIN
  SELECT count(*) INTO v_n FROM ca0524_rows r
    JOIN essentials.legislative_politician_id_map m
      ON m.id_type = 'legiscan' AND m.id_value = r.legiscan_id AND m.politician_id = r.pid AND m.match_method = r.method;
  IF v_n <> 12 THEN RAISE EXCEPTION 'CA_0524 POST: % of 12 rows present and trusted', v_n; END IF;
  SELECT count(*) INTO v_multi FROM (
    SELECT m.id_value FROM essentials.legislative_politician_id_map m JOIN ca0524_rows r ON r.legiscan_id = m.id_value
     WHERE m.id_type = 'legiscan' GROUP BY m.id_value HAVING count(DISTINCT m.politician_id) > 1) x;
  IF v_multi <> 0 THEN RAISE EXCEPTION 'CA_0524 POST: % LegiScan id(s) on more than one politician', v_multi; END IF;
  RAISE NOTICE 'CA_0524 OK: 12 LegiScan ids trusted (5 sitting by seat, 7 former by official page)';
END $$;

COMMIT;
