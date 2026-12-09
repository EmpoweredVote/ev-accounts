-- CA_0693_or_legiscan_ids_by_seat_16.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-09 (follow-ups run 2, worker B7).
-- APPLIED to prod 2026-12-09 (apply-migration-file.mjs; 16 rows) under Chris's blanket permission (follow-ups run 2). Then
-- filled from disk (legiscan-member-fill.ts --from-disk, LEGISCAN_API_KEY blanked, no LegiScan query): session 2252 votes
-- 0 -> 3,456 (cosponsor rows offered 417, primary sponsors filled 30 on 30 distinct bills that had none). Dry run = an
-- independent count of the vote files, person by person; read back by session_id + politician_id equal (16 people);
-- control David Gomberg (linked, untouched) 228 before and after.
-- Inserts only; overwrites nothing, so there are no old values to record. Rollback:
--   DELETE FROM essentials.legislative_politician_id_map WHERE id_type = 'legiscan' AND source LIKE '%(CA_0693)';
--   (then the votes the fill added: DELETE FROM essentials.legislative_votes WHERE session_id =
--    'c1b8e0b3-6d94-4933-951d-94960e26fe26' AND politician_id IN (<the 16 politician ids below>); they had 0 rows before.)
--
-- =============================================================================
-- CA_0693: LegiScan ids for 16 sitting Oregon legislators (14 by seat, 2 by hand)
-- =============================================================================
-- WHY: bill-history tasks 38 / 65 / 4.x OR. 16 of 90 sitting Oregon legislators had no LegiScan id, and none of them had
-- a stored vote in 2025R1 (LegiScan 2191) or 2026R1 (2252). The 2026R1 people file is now on disk (dataset OR-2252, hash
-- 6f8a4bb495681282ad830474dd16e520 = essentials.legiscan_dataset_state; saved by worker B2 2026-12-09). It lists all 16
-- (3,456 votes between them in its 724 roll calls). Each already holds a trusted Open States id (`seat`), so only the
-- LegiScan id is new. 2025R1 stays without a fill: its dataset (2191) is not held anywhere and cannot be downloaded now.
--
-- EVIDENCE (no LegiScan query):
--   1. pairLegiscanPerson (the importer's own seat rule) pairs 14 of them with exactly this politician in 2252.
--      Control over the same file: 67 already-linked person rows pair to the person holding the id, 0 to someone else,
--      7 refused (LegiScan prints a stale "Rep" role with a Senate district, or an old House district).
--   2. Two by hand ('manual'), each refused by the seat rule for one stated reason only:
--      - Julie Fahey HD-14 (House Speaker): LegiScan 18583 "Julianne Fahey", Rep HD-014, ballotpedia key "Julie_Fahey".
--        Refused only because the given name differs (Julie is short for Julianne).
--      - David Brock Smith SD-1: LegiScan 18581 "David Smith", first "David", middle "Brock", nickname "DB", district
--        SD-001, role printed "Rep" (he moved from HD-1 to SD-1 in 2023; 207 of his 235 votes in 2252 are Senate roll
--        calls). The Legislature's code for him is "Sen Smith DB".
--   3. The Legislature's own member list for 2026R1 (Open Data Service, Legislators?$filter=SessionKey eq '2026R1',
--      fetched 2026-12-09, sha256 59581221605c9ee17d7f287a08d0cc13d1efedf55eede2788e6040e703356ee0) names each of the 16
--      for the same chamber and district.
--   4. No LegiScan id here is on any politician, and none of the 16 holds another LegiScan id (guards below).
--
-- After apply: legiscan-member-fill.ts --from-disk for session 2252 (LegiScan-only; weekly job's session).

BEGIN;

CREATE TEMP TABLE ca_0693_rows (politician_id uuid, legiscan_id text, district_type text, district_label text,
                               surname text, legiscan_name text, files text, match_method text) ON COMMIT DROP;
INSERT INTO ca_0693_rows VALUES
  ('05152597-fd40-49bb-bcd3-9e21945ae8b0', '22316', 'STATE_LOWER', 'State House District 58', 'Levy', 'Bobby Levy', '2252', 'seat'),
  ('d5386673-4244-44ca-8e54-e1af61803f6e', '22322', 'STATE_LOWER', 'State House District 9', 'Wright', 'Boomer Wright', '2252', 'seat'),
  ('73519742-09c3-4204-871b-076ff1397a14', '24263', 'STATE_LOWER', 'State House District 38', 'Nguyễn', 'Daniel Nguyen', '2252', 'seat'),
  ('3c7c9b46-a054-41a7-8752-f0d8706f754d', '18600', 'STATE_LOWER', 'State House District 55', 'Reschke', 'Werner Reschke', '2252', 'seat'),
  ('ea9746ba-9fd2-4622-b781-b3ed35d18d17', '23848', 'STATE_LOWER', 'State House District 17', 'Diehl', 'Ed  Diehl', '2252', 'seat'),
  ('b5d3a442-3229-412a-8da4-e8eb8b9fdb3a', '23856', 'STATE_LOWER', 'State House District 37', 'Walters', 'Jules Walters', '2252', 'seat'),
  ('529ea93b-c234-4df5-ae22-6ba32d0ae9a4', '22308', 'STATE_UPPER', 'State Senate District 14', 'Lieber', 'Katherine Lieber', '2252', 'seat'),
  ('80ed3ab4-f7f6-4738-a9b7-49e6f52ad61e', '22318', 'STATE_UPPER', 'State Senate District 23', 'Pham', 'Khanh Pham', '2252', 'seat'),
  ('b548a0f7-5086-4124-a510-49ef8f60f515', '6221', 'STATE_UPPER', 'State Senate District 11', 'Thatcher', 'Kim Thatcher', '2252', 'seat'),
  ('3778353d-cbc9-43cf-866a-a7c01397503a', '20616', 'STATE_LOWER', 'State House District 6', 'Wallan', 'Kimberly Wallan', '2252', 'seat'),
  ('7360da53-a6df-42d9-89b4-fff76af23de6', '26279', 'STATE_LOWER', 'State House District 22', 'Muñoz', 'Lesly Munoz', '2252', 'seat'),
  ('5e5e267a-808e-4a57-9f80-7c3e47fcb5f6', '22320', 'STATE_LOWER', 'State House District 50', 'Ruiz', 'Ricki Ruiz', '2252', 'seat'),
  ('9ada0539-e66c-444f-b220-86a8138b5277', '23912', 'STATE_LOWER', 'State House District 45', 'Trần', 'Thuy Tran', '2252', 'seat'),
  ('37247ac1-5444-4fdd-b58e-123b5db4d0fe', '22314', 'STATE_LOWER', 'State House District 49', 'Hudson', 'Zach Hudson', '2252', 'seat'),
  ('24398310-8e0c-487e-a11c-253e3060f77c', '18583', 'STATE_LOWER', 'State House District 14', 'Fahey', 'Julianne Fahey', '2252', 'manual'),
  ('ae7e8d67-e8a4-49a7-bb5c-715c99168374', '18581', 'STATE_UPPER', 'State Senate District 1', 'Brock Smith', 'David Smith', '2252', 'manual');
DO $$
DECLARE v_bad text; v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM ca_0693_rows;
  IF v_n <> 16 THEN RAISE EXCEPTION 'CA_0693 PRE: % rows staged, expected 16', v_n; END IF;
  SELECT count(*) INTO v_n FROM ca_0693_rows WHERE match_method NOT IN ('seat', 'manual');
  IF v_n <> 0 THEN RAISE EXCEPTION 'CA_0693 PRE: % rows staged with a method other than seat or manual', v_n; END IF;

  -- The id is on no other person.
  SELECT string_agg(m.id_value || ' on ' || m.politician_id, ', ') INTO v_bad
    FROM ca_0693_rows r JOIN essentials.legislative_politician_id_map m
      ON m.id_type = 'legiscan' AND m.id_value = r.legiscan_id AND m.politician_id <> r.politician_id;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0693 PRE: LegiScan id already linked to someone else: %', v_bad; END IF;

  -- The person has no other LegiScan id.
  SELECT string_agg(r.politician_id || ' holds ' || m.id_value, ', ') INTO v_bad
    FROM ca_0693_rows r JOIN essentials.legislative_politician_id_map m
      ON m.id_type = 'legiscan' AND m.politician_id = r.politician_id AND m.id_value <> r.legiscan_id;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0693 PRE: politician already holds another LegiScan id: %', v_bad; END IF;

  -- The person sits in the seat LegiScan gives, under that family name.
  SELECT string_agg(r.legiscan_id || ' ' || r.legiscan_name, ', ') INTO v_bad
    FROM ca_0693_rows r
   WHERE NOT EXISTS (
     SELECT 1 FROM essentials.office_current_holder och
       JOIN essentials.offices o ON o.id = och.office_id JOIN essentials.districts d ON d.id = o.district_id
       JOIN essentials.politicians p ON p.id = och.politician_id
      WHERE och.politician_id = r.politician_id AND d.district_type = r.district_type
        AND upper(d.state) IN ('OR', '41') AND d.label = r.district_label
        AND p.last_name = r.surname);
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0693 PRE: not seated in the LegiScan seat under that name: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (id, politician_id, id_type, id_value, verified_at, source, match_method)
SELECT gen_random_uuid(), r.politician_id, 'legiscan', r.legiscan_id, now(),
       CASE r.match_method WHEN 'seat' THEN 'seat rule (pairLegiscanPerson) on LegiScan OR people files '
            ELSE 'LegiScan OR people files ' END || r.files || ': ' || r.legiscan_name || ' at ' ||
       r.district_label || '; the Legislature''s own 2026R1 member list (Open Data Service) names the same member for the district (CA_0693)',
       r.match_method
  FROM ca_0693_rows r
 WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
                    WHERE m.id_type = 'legiscan' AND m.id_value = r.legiscan_id);

DO $$
DECLARE v_bad text;
BEGIN
  SELECT string_agg(r.legiscan_id, ', ') INTO v_bad FROM ca_0693_rows r
   WHERE (SELECT count(*) FROM essentials.legislative_politician_id_map m
           WHERE m.id_type = 'legiscan' AND m.id_value = r.legiscan_id) <> 1
      OR NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
           WHERE m.id_type = 'legiscan' AND m.id_value = r.legiscan_id AND m.politician_id = r.politician_id
             AND m.match_method = r.match_method);
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0693 POST: not exactly one row, on the right person, with the staged method, for: %', v_bad; END IF;
  RAISE NOTICE 'CA_0693 OK: 16 OR legislators hold their LegiScan id';
END $$;

COMMIT;
