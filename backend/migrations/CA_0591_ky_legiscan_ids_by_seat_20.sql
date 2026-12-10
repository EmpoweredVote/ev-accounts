-- CA_0591_ky_legiscan_ids_by_seat_20.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08 (night-38-ky).
-- APPLIED to prod 2026-12-08 under Chris's blanket overnight permission (apply-migration-file.mjs; 20 seat rows). Then
-- filled from disk (legiscan-member-fill.ts --from-disk, LEGISCAN_API_KEY blanked, no LegiScan query): votes 2179 0 -> 6,855,
-- 2247 0 -> 9,395 (cosponsor rows offered 448 / 570; sponsors filled 265 / 246); read back by session_id + politician_id =
-- an independent count of the vote files (40 person-sessions, 0 mismatches; control Keturah Herron, linked and untouched,
-- 366 / 436 before and after).
-- Inserts only; overwrites nothing, so there are no old values to record. Rollback:
--   DELETE FROM essentials.legislative_politician_id_map WHERE id_type = 'legiscan' AND source LIKE '%(CA_0591)';
--
-- =============================================================================
-- CA_0591: LegiScan ids for 20 sitting Kentucky legislators, paired by seat
-- =============================================================================
-- WHY: bill-history task 38. 20 of 138 sitting Kentucky legislators had no LegiScan id, and none of the 20 had a stored
-- vote in 2025 (2179) or 2026 (2247). All 20 are listed in both LegiScan people files. Cause: both sessions were last read
-- 2026-10-07, before the seat rule (PR #1811), and are unchanged since, so never re-read. The October name rule missed
-- nicknames and middle names ("George Wise" / Max, "Robert Mills" / Robby, "Billy" / Bill, "Kimberly" / Kim, "Joshua" /
-- Josh, "Nicolas" / Nick, "Jennifer Henson Decker", "Susan Tyler Witten", "Deanna Frazier Gordon"), and two of our rows
-- store last_name 'Jr.' (George Brown Jr., Jim Gooch Jr.), so the guard below matches the family name in full_name.
--
-- EVIDENCE (no LegiScan query; people files from local copies under .planning/research/legiscan-cache/datasets, hashes
-- for 2179 / 2247 = essentials.legiscan_dataset_state):
--   1. pairLegiscanPerson (the importer's own rule, with the task 63 initials fix) pairs each row with exactly this
--      politician in every file listed per row. Each holds a trusted Open States id (seat). Control: over the held files,
--      235 already-linked person rows pair to the person holding the id, 0 to someone else, 0 refused; over all 25 KY
--      files on disk (1998-2026), 1,100 same, 0 someone else, 6 refused (Herron and Rawlings at seats now held by others).
--   2. The Legislature's member lists (legislature.ky.gov/Legislators/senate and /house-of-representatives, fetched
--      2026-12-08, 38 + 100 members) name each of the 20 for the same chamber and district. Casey Chambers Armstrong
--      (LegiScan 24909) is the list's "Cassie Chambers Armstrong", SD-19 (LegiScan's own ballotpedia key is
--      Cassie_Chambers_Armstrong).
--   3. No LegiScan id here is on any politician, and none of the 20 holds another LegiScan id.
--
-- After apply: legiscan-member-fill.ts --from-disk for sessions 2179 and 2247 (LegiScan-only; no crosswalk row).

BEGIN;

CREATE TEMP TABLE ca0591_rows (politician_id uuid, legiscan_id text, district_type text, district_label text,
                               surname text, legiscan_name text, files text, match_method text) ON COMMIT DROP;
INSERT INTO ca0591_rows VALUES
  ('2e786a12-3e89-47c3-aa8c-7183e3b7798c', '23627', 'STATE_UPPER', 'State Senate District 12', 'Bledsoe', 'Amanda Mays Bledsoe', '2024 2120 2179 2247', 'seat'),
  ('0a790d4c-9524-48b7-858d-3a57e9b1512d', '20473', 'STATE_LOWER', 'State House District 95', 'Laferty', 'Ashley Tackett Laferty', '1585 1664 1708 1747 1849 1853 1993 2024 2120 2179 2247', 'seat'),
  ('fab8aec8-9f3a-4d95-bfa0-545eb2ce3cf3', '22069', 'STATE_LOWER', 'State House District 91', 'Wesley', 'Billy Wesley', '1747 1849 1853 1993 2024 2120 2179 2247', 'seat'),
  ('220beec0-b596-4685-895b-2d19ebb03246', '24909', 'STATE_UPPER', 'State Senate District 19', 'Chambers Armstrong', 'Casey Chambers Armstrong', '2024 2120 2179 2247', 'seat'),
  ('f189cf49-5309-4815-9dbd-3fb8f4c85772', '20477', 'STATE_LOWER', 'State House District 81', 'Gordon', 'Deanna Frazier Gordon', '1853 1993 2024 2120 2179 2247', 'seat'),
  ('35de0809-a7a8-458e-bf71-7e10743d00a1', '16640', 'STATE_LOWER', 'State House District 77', 'Brown', 'George Brown', '1103 1161 1257 1470 1585 1664 1708 1747 1849 1853 1993 2024 2120 2179 2247', 'seat'),
  ('78eb69f5-9449-4fdd-879b-c771364549d2', '23565', 'STATE_UPPER', 'State Senate District 20', 'Williams', 'Gex Williams', '2024 2120 2179 2247', 'seat'),
  ('7a8c600a-9e2e-44cc-93ea-887b7cb2f765', '22054', 'STATE_LOWER', 'State House District 58', 'Decker', 'Jennifer Henson Decker', '1747 1849 1853 1993 2024 2120 2179 2247', 'seat'),
  ('ca789fb3-1814-4624-b70c-d1d590f42278', '1151', 'STATE_LOWER', 'State House District 12', 'Gooch', 'Jim Gooch', '24 86 356 357 972 1027 1049 1103 1161 1257 1470 1585 1664 1708 1747 1849 1853 1993 2024 2120 2179 2247', 'seat'),
  ('088c5ac7-7e78-4af4-a846-5368702d7663', '22051', 'STATE_LOWER', 'State House District 83', 'Branscum', 'Joshua Branscum', '1747 1849 1853 1993 2024 2120 2179 2247', 'seat'),
  ('29f219c6-a3d4-4bba-8df1-8c04f9c2c1b3', '21423', 'STATE_LOWER', 'State House District 63', 'Banta', 'Kimberly Banta', '1664 1747 1849 1853 1993 2024 2120 2179 2247', 'seat'),
  ('18f80171-25ba-4ed1-baee-76810bf26f29', '25774', 'STATE_LOWER', 'State House District 2', 'Holloway', 'Kimberly Holloway', '2179 2247', 'seat'),
  ('7fe409b9-8c3b-4318-9e74-18284d203736', '16603', 'STATE_UPPER', 'State Senate District 16', 'Wise', 'George Wise', '1103 1161 1257 1470 1585 1664 1708 1747 1849 1853 1993 2024 2120 2179 2247', 'seat'),
  ('fdbf79b2-a20e-420f-a602-13c074e17ebb', '25782', 'STATE_LOWER', 'State House District 94', 'Whitaker', 'Mitch Whitaker', '2179 2247', 'seat'),
  ('58e5acc8-d7fe-422f-b726-93626ebc636c', '23698', 'STATE_LOWER', 'State House District 82', 'Wilson', 'Nicolas Wilson', '2024 2120 2179 2247', 'seat'),
  ('84bbf8f6-c12f-4e47-99e8-e5175cf0ebda', '20485', 'STATE_LOWER', 'State House District 3', 'Bridges', 'Randy Bridges', '1585 1664 1708 1747 1849 1853 1993 2024 2120 2179 2247', 'seat'),
  ('0e7af788-d735-46ec-9cd2-cd3818e002fd', '18339', 'STATE_UPPER', 'State Senate District 4', 'Mills', 'Robert Mills', '1257 1585 1664 1747 1849 1853 1993 2024 2120 2179 2247', 'seat'),
  ('4b91ccf0-721e-4698-a991-6af411b0bcfb', '23699', 'STATE_LOWER', 'State House District 31', 'Witten', 'Susan Tyler Witten', '2024 2120 2179 2247', 'seat'),
  ('acfa7c08-102a-4ce7-b099-561cb256c76f', '23011', 'STATE_LOWER', 'State House District 89', 'Truett', 'Timmy Truett', '1853 1993 2024 2120 2179 2247', 'seat'),
  ('42d330b8-ad14-4bda-acbb-1eb2e50e27ec', '23566', 'STATE_LOWER', 'State House District 4', 'Williams', 'Wade Williams', '2024 2120 2179 2247', 'seat');
DO $$
DECLARE v_bad text; v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM ca0591_rows;
  IF v_n <> 20 THEN RAISE EXCEPTION 'CA_0591 PRE: % rows staged, expected 20', v_n; END IF;
  SELECT count(*) INTO v_n FROM ca0591_rows WHERE match_method <> 'seat';
  IF v_n <> 0 THEN RAISE EXCEPTION 'CA_0591 PRE: % rows staged with a method other than seat', v_n; END IF;

  -- The id is on no other person.
  SELECT string_agg(m.id_value || ' on ' || m.politician_id, ', ') INTO v_bad
    FROM ca0591_rows r JOIN essentials.legislative_politician_id_map m
      ON m.id_type = 'legiscan' AND m.id_value = r.legiscan_id AND m.politician_id <> r.politician_id;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0591 PRE: LegiScan id already linked to someone else: %', v_bad; END IF;

  -- The person has no other LegiScan id.
  SELECT string_agg(r.politician_id || ' holds ' || m.id_value, ', ') INTO v_bad
    FROM ca0591_rows r JOIN essentials.legislative_politician_id_map m
      ON m.id_type = 'legiscan' AND m.politician_id = r.politician_id AND m.id_value <> r.legiscan_id;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0591 PRE: politician already holds another LegiScan id: %', v_bad; END IF;

  -- The person sits in the seat LegiScan gives, and carries the family name.
  SELECT string_agg(r.legiscan_id || ' ' || r.legiscan_name, ', ') INTO v_bad
    FROM ca0591_rows r
   WHERE NOT EXISTS (
     SELECT 1 FROM essentials.office_current_holder och
       JOIN essentials.offices o ON o.id = och.office_id JOIN essentials.districts d ON d.id = o.district_id
       JOIN essentials.politicians p ON p.id = och.politician_id
      WHERE och.politician_id = r.politician_id AND d.district_type = r.district_type
        AND upper(d.state) IN ('KY', '21') AND d.label = r.district_label
        AND p.full_name ILIKE '%' || r.surname || '%');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0591 PRE: not seated in the LegiScan seat under that name: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (id, politician_id, id_type, id_value, verified_at, source, match_method)
SELECT gen_random_uuid(), r.politician_id, 'legiscan', r.legiscan_id, now(),
       'seat rule (pairLegiscanPerson) on LegiScan KY people files ' || r.files || ': ' || r.legiscan_name || ' at ' ||
       r.district_label || '; the legislature.ky.gov member list names the same member for the district (CA_0591)',
       r.match_method
  FROM ca0591_rows r
 WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
                    WHERE m.id_type = 'legiscan' AND m.id_value = r.legiscan_id);

DO $$
DECLARE v_bad text;
BEGIN
  SELECT string_agg(r.legiscan_id, ', ') INTO v_bad FROM ca0591_rows r
   WHERE (SELECT count(*) FROM essentials.legislative_politician_id_map m
           WHERE m.id_type = 'legiscan' AND m.id_value = r.legiscan_id) <> 1
      OR NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
           WHERE m.id_type = 'legiscan' AND m.id_value = r.legiscan_id AND m.politician_id = r.politician_id
             AND m.match_method = 'seat');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0591 POST: not exactly one seat row on the right person for: %', v_bad; END IF;
  RAISE NOTICE 'CA_0591 OK: 20 Kentucky legislators hold their LegiScan id (seat)';
END $$;

COMMIT;
