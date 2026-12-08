-- CA_0590_ga_legiscan_ids_by_seat_22.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08 (night-38-nv-pa-tn-ga).
-- APPLIED to prod 2026-12-08 under Chris's blanket overnight permission (apply-migration-file.mjs; read back: 21 seat
-- rows + 1 manual). Then filled from disk (legiscan-member-fill.ts --from-disk, no LegiScan query) for the 18 with votes
-- there: votes 2008 0 -> 18,638, 2167 0 -> 21,768 (cosponsor rows offered 1,674 / 2,406; sponsors filled 315 / 328);
-- read back by session_id + politician_id = an independent count of the vote files (46 person-sessions, 0 mismatches,
-- control Brad Thomas, linked and untouched, 1,152 / 1,146 before and after).
-- Inserts only; overwrites nothing, so there are no old values to record. Rollback:
--   DELETE FROM essentials.legislative_politician_id_map WHERE id_type = 'legiscan' AND source LIKE '%(CA_0590)';
--
-- =============================================================================
-- CA_0590: LegiScan ids for 22 sitting Georgia legislators (21 by the seat rule, 1 manual), paired by seat
-- =============================================================================
-- WHY: bill-history task 38. 23 of 236 sitting Georgia legislators had no LegiScan id.
--   * 17 are listed in the LegiScan people files for 2023-2024 (2008) and/or 2025-2026 (2167) and had NO stored votes in
--     either session. Cause: both sessions were last read 2026-10-07 with the October exact-first-name rule ("Sylvia
--     Wayfer" / "Sylvia", "Matt" / "James", "Rick" / "Ricky", "Chas" / "Charles", "Larry Walker, III" / "Larry Walker"),
--     and are unchanged since, so never re-read by the seat rule (PR #1811).
--   * 4 won 2026 special elections and are listed only in the 2026 1st Special Session file (2268), which the database
--     does not hold: Alvin Payton HD-177, Venola Mason HD-94, Lanny Thomas SD-53, and Sheila Nelson HD-130 (returning;
--     HD-125 2015-2022 under the same LegiScan id). Linked so a later load of that session finds them (as CA_0585 did for
--     Florida's Nathan and Scott). No held votes to fill.
--   * Freddie Powell Sims (SD-12, since 2009) is LegiScan 2008 "Freddie Sims", Sen SD-012, in all 12 GA files on disk
--     (2011-2026), and had no stored votes. The seat rule refuses her only because she has no trusted Open States id:
--     Open States dropped Senate District 12 after her March 2026 retirement announcement (CA_0561, which seated her on
--     2026-12-06 from the Legislature's own list). Same seat, same surname, the Legislature's list names her for District
--     12, so the link rests on the seat, not the name; recorded as 'manual' because the importer's rule did not make it.
--   * The 23rd, Adrienne White Carden (SD-7, special election 2026), is in no file we hold: correct, no action.
--
-- EVIDENCE (no LegiScan query; people files from local copies under .planning/research/legiscan-cache/datasets, hashes
-- for 2008 / 2167 = essentials.legiscan_dataset_state):
--   1. pairLegiscanPerson (the importer's own rule) pairs each of the 21 'seat' rows with exactly this politician in the
--      files listed per row. Each holds a trusted Open States id (seat). Control: over all 12 GA files on disk (2011-2026),
--      1,589 already-linked person rows pair to the person holding the id, 0 pair to someone else (25 refusals: older
--      district numbers, chamber moves).
--   2. The Legislature's member lists (legis.ga.gov/members/{house,senate}?session=1033 and ?session=1034, browser-captured
--      2026-12-06 by task 2.9) name each of the 22 for the same chamber and district (member ids in the task file).
--   3. No LegiScan id here is on any politician, and none of the 22 holds another LegiScan id.
--
-- After apply: legiscan-member-fill.ts --from-disk for sessions 2008 and 2167 (LegiScan-only; no crosswalk row), people
-- with votes there. Disk count: 40,406 votes.

BEGIN;

CREATE TEMP TABLE ca0590_rows (politician_id uuid, legiscan_id text, district_type text, district_label text,
                               last_name text, legiscan_name text, files text, match_method text) ON COMMIT DROP;
INSERT INTO ca0590_rows VALUES
  ('08f8ab63-35e2-4bd2-9b54-b6edadf4b179', '26222', 'STATE_LOWER', 'State House District 64', 'Baker', 'Sylvia Baker', '2167 2268', 'seat'),
  ('79878ead-3065-4c47-8f42-711a39a72678', '24875', 'STATE_LOWER', 'State House District 172', 'Cannon', 'Charles Cannon', '2008 2114 2167 2268', 'seat'),
  ('9f3f381e-4d59-4a7e-9638-ba409556e800', '22328', 'STATE_LOWER', 'State House District 118', 'Crowe', 'Clint Crowe', '1786 1919 2008 2114 2167 2268', 'seat'),
  ('0c210cd6-bc2f-4bf4-8a53-b9dcbfee6452', '22329', 'STATE_LOWER', 'State House District 167', 'DeLoach', 'Buddy DeLoach', '1786 1919 2008 2114 2167 2268', 'seat'),
  ('e9a34a4a-13a6-4e84-8475-3e891e9317ea', '12040', 'STATE_LOWER', 'State House District 155', 'Hatchett', 'James Hatchett', '971 1124 1404 1614 1618 1738 1786 1919 2008 2114 2167 2268', 'seat'),
  ('07f1594a-b9ac-409e-b074-fc65c9316c8e', '16731', 'STATE_UPPER', 'State Senate District 22', 'Jones II', 'Harold Jones', '1124 1404 1614 1618 1738 1786 1919 2008 2114 2167 2268', 'seat'),
  ('94706ec2-4d1a-4687-97f9-f6add83fbb94', '26674', 'STATE_LOWER', 'State House District 94', 'Mason', 'Venola Mason', '2268', 'seat'),
  ('c9aaf920-9c5c-403e-9122-7c78c986a56a', '22339', 'STATE_LOWER', 'State House District 26', 'McDonald III', 'Lauren McDonald', '1786 1919 2008 2114 2167 2268', 'seat'),
  ('8a2490a8-e99a-4540-8f45-a85c563ae031', '18894', 'STATE_LOWER', 'State House District 130', 'Nelson', 'Sheila Nelson', '1404 1614 1618 1738 1786 1919 2268', 'seat'),
  ('f113ab4e-bd66-4112-bacc-4973eb004083', '26237', 'STATE_LOWER', 'State House District 169', 'O''Steen', 'Angie O''Steen', '2167 2268', 'seat'),
  ('b62eacbe-934f-492e-8263-8e26ab5cec41', '26675', 'STATE_LOWER', 'State House District 177', 'Payton', 'Alvin Payton', '2268', 'seat'),
  ('1295e8c6-a9a2-43aa-9eee-2113e3a21142', '16735', 'STATE_UPPER', 'State Senate District 33', 'Rhett', 'Michael Rhett', '1124 1404 1614 1618 1738 1786 1919 2008 2114 2167 2268', 'seat'),
  ('1d87226a-0e86-4ecb-b4d1-9c158549885d', '22343', 'STATE_LOWER', 'State House District 18', 'Smith', 'Tyler Smith', '1786 1919 2008 2114 2167 2268', 'seat'),
  ('70122a4a-afd3-4727-8d27-6ac7a1bc2dda', '15195', 'STATE_LOWER', 'State House District 150', 'Stinson', 'Patty Stinson', '2008 2114 2167 2268', 'seat'),
  ('72392db9-7b7f-42ba-b490-2be7b05ecc03', '26676', 'STATE_UPPER', 'State Senate District 53', 'Thomas', 'Lanny Thomas', '2268', 'seat'),
  ('1b14b507-4e91-4c97-aefd-1eec5bb072cf', '17843', 'STATE_UPPER', 'State Senate District 20', 'Walker, III', 'Larry Walker', '1124 1404 1614 1618 1738 1786 1919 2008 2114 2167 2268', 'seat'),
  ('f561d1f0-e6ff-4791-8048-e26805ceaa93', '24452', 'STATE_LOWER', 'State House District 163', 'Westbrook', 'Anne Westbrook', '2008 2114 2167 2268', 'seat'),
  ('267a7590-9ce3-4151-9d40-d0db381d664c', '18708', 'STATE_UPPER', 'State Senate District 25', 'Williams', 'Ricky Williams', '1404 1614 1618 1738 1786 1919 2008 2114 2167 2268', 'seat'),
  ('03d68da6-c1e0-4c48-b732-4cd9bc4febfd', '20992', 'STATE_LOWER', 'State House District 37', 'Williams', 'Mary Williams', '1618 1738 1786 1919 2008 2114 2167 2268', 'seat'),
  ('7c216769-195a-4dff-90b1-e72e6f25f4c4', '20993', 'STATE_LOWER', 'State House District 148', 'Williams, Jr.', 'Noel Williams', '1618 1738 1786 1919 2008 2114 2167 2268', 'seat'),
  ('05a68843-680e-45a9-8218-97dab0381324', '11777', 'STATE_LOWER', 'State House District 112', 'Williamson', 'Bruce Williamson', '971 1124 1404 1614 1618 1738 1786 1919 2008 2114 2167 2268', 'seat'),
  ('58abaf9d-0afa-48e1-942d-742ff678e1c3', '2008', 'STATE_UPPER', 'State Senate District 12', 'Sims', 'Freddie Sims', '971 1124 1404 1614 1618 1738 1786 1919 2008 2114 2167 2268', 'manual');
DO $$
DECLARE v_bad text; v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM ca0590_rows;
  IF v_n <> 22 THEN RAISE EXCEPTION 'CA_0590 PRE: % rows staged, expected 22', v_n; END IF;
  SELECT count(*) INTO v_n FROM ca0590_rows WHERE match_method = 'manual';
  IF v_n <> 1 THEN RAISE EXCEPTION 'CA_0590 PRE: % manual rows staged, expected 1', v_n; END IF;

  -- The id is on no other person.
  SELECT string_agg(m.id_value || ' on ' || m.politician_id, ', ') INTO v_bad
    FROM ca0590_rows r JOIN essentials.legislative_politician_id_map m
      ON m.id_type = 'legiscan' AND m.id_value = r.legiscan_id AND m.politician_id <> r.politician_id;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0590 PRE: LegiScan id already linked to someone else: %', v_bad; END IF;

  -- The person has no other LegiScan id.
  SELECT string_agg(r.politician_id || ' holds ' || m.id_value, ', ') INTO v_bad
    FROM ca0590_rows r JOIN essentials.legislative_politician_id_map m
      ON m.id_type = 'legiscan' AND m.politician_id = r.politician_id AND m.id_value <> r.legiscan_id;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0590 PRE: politician already holds another LegiScan id: %', v_bad; END IF;

  -- The person sits in the seat LegiScan gives, and carries the family name.
  SELECT string_agg(r.legiscan_id || ' ' || r.legiscan_name, ', ') INTO v_bad
    FROM ca0590_rows r
   WHERE NOT EXISTS (
     SELECT 1 FROM essentials.office_current_holder och
       JOIN essentials.offices o ON o.id = och.office_id JOIN essentials.districts d ON d.id = o.district_id
       JOIN essentials.politicians p ON p.id = och.politician_id
      WHERE och.politician_id = r.politician_id AND d.district_type = r.district_type
        AND upper(d.state) IN ('GA', '13') AND d.label = r.district_label AND lower(p.last_name) = lower(r.last_name));
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0590 PRE: not seated in the LegiScan seat under that name: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (id, politician_id, id_type, id_value, verified_at, source, match_method)
SELECT gen_random_uuid(), r.politician_id, 'legiscan', r.legiscan_id, now(),
       CASE WHEN r.match_method = 'seat'
            THEN 'seat rule (pairLegiscanPerson) on LegiScan GA people files ' || r.files || ': ' || r.legiscan_name || ' at ' ||
                 r.district_label || '; the legis.ga.gov member list names the same member for the district (CA_0590)'
            ELSE 'same seat in LegiScan GA people files ' || r.files || ': ' || r.legiscan_name || ' at ' || r.district_label ||
                 '; the legis.ga.gov member list names her for the district (member 209, CA_0561); seat rule refused only for'
                 || ' want of a trusted Open States id (Open States dropped the district) (CA_0590)'
       END,
       r.match_method
  FROM ca0590_rows r
 WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
                    WHERE m.id_type = 'legiscan' AND m.id_value = r.legiscan_id);

DO $$
DECLARE v_bad text;
BEGIN
  SELECT string_agg(r.legiscan_id, ', ') INTO v_bad FROM ca0590_rows r
   WHERE (SELECT count(*) FROM essentials.legislative_politician_id_map m
           WHERE m.id_type = 'legiscan' AND m.id_value = r.legiscan_id) <> 1
      OR NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
           WHERE m.id_type = 'legiscan' AND m.id_value = r.legiscan_id AND m.politician_id = r.politician_id
             AND m.match_method = r.match_method);
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0590 POST: not exactly one row of the staged kind on the right person for: %', v_bad; END IF;
  RAISE NOTICE 'CA_0590 OK: 22 Georgia legislators hold their LegiScan id (21 seat, 1 manual)';
END $$;

COMMIT;
