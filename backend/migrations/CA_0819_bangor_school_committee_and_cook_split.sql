-- CA_0819: split two people named Mallory Cook, and seat the November 2026 Bangor School Committee (ME).
--
-- @profile-decision: follow-up — Emily Tilton, Jamie Beck, Mallory Cook (Bangor School Committee)
--
-- @incumbency-decision: no-effect — no race in essentials.races is for any Bangor School Committee office, so no race's incumbent can move.
--    Measured on production 2026-12-28, just after the apply: 9 people have held these 7 seats, and none of them has a
--    race_candidates row. The one candidacy on the split record is House District 149 (is_incumbent = false), which is
--    a different office and chamber from the school term that moved.
--
-- 1. TWO PEOPLE, ONE ROW. 26931a0b-1fef-4e37-9d6a-ea5a1dfeb279 was seeded as the Bangor School Committee member
--    (migration 265). The 2026 House District 149 winner was then linked to it by name.
--    legislature.maine.gov/house/MemberProfiles/Details/3191 (read 2026-12-28): Mallory A. Cook, residence South
--    Berwick, York County, "South Berwick Town Council - 2017- 2026".
--    bangordailynews.com 2025-10-09: the committee candidate, 37, "has lived in Bangor for nine years".
--    The photo, contact, address, Open States id, race and Season 3 research on the row belong to the legislator, so
--    the row stays with the legislator. A new row takes the school seat and the seed's external_id.
-- 2. NOVEMBER 2026. Brydon re-elected; Tilton and Beck elected; Surrette (term-limited) and Okere did not run
--    (bangordailynews.com 2026-10-14 and 2026-11-04). Sworn in Monday 2026-11-09 (wabi.tv 2026-11-09).
--    Seats are at-large, so which newcomer takes which of the two seats is arbitrary.
--
-- OVERWRITTEN VALUES (measured 2026-12-28):
--    politicians 26931a0b: external_id -890023, office_id 226378b6-6964-423d-bda6-31b2295dda61
--    office_terms 0977d05f-e8df-4f66-bdeb-33eb9c5df47f: politician_id 26931a0b-1fef-4e37-9d6a-ea5a1dfeb279
--    open terms of Surrette (office 56d621aa), Okere (f5aa3ba1), Brydon (c1a3081e): term_end NULL, how_ended NULL
BEGIN;

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM essentials.politicians WHERE id='26931a0b-1fef-4e37-9d6a-ea5a1dfeb279'
    AND full_name='Mallory Cook' AND external_id=-890023 AND office_id='226378b6-6964-423d-bda6-31b2295dda61';
  IF n<>1 THEN RAISE EXCEPTION 'pre: Cook row changed since measured'; END IF;
  SELECT count(*) INTO n FROM essentials.office_terms WHERE id='0977d05f-e8df-4f66-bdeb-33eb9c5df47f'
    AND politician_id='26931a0b-1fef-4e37-9d6a-ea5a1dfeb279' AND office_id='226378b6-6964-423d-bda6-31b2295dda61';
  IF n<>1 THEN RAISE EXCEPTION 'pre: Cook school term changed'; END IF;
  SELECT count(*) INTO n FROM essentials.office_current_holder h JOIN essentials.politicians p ON p.id=h.politician_id
   WHERE (h.office_id,p.full_name) IN (('56d621aa-53f1-464f-8340-bf88e87f6c17'::uuid,'Tim Surrette'),
     ('f5aa3ba1-9c0e-47b3-9193-6a571f6aeebe'::uuid,'Shelly Okere'),('c1a3081e-e0a5-41a0-9661-592a3835b724'::uuid,'Katie Brydon'));
  IF n<>3 THEN RAISE EXCEPTION 'pre: expected 3 measured holders, found %', n; END IF;
  SELECT count(*) INTO n FROM essentials.politicians WHERE full_name IN ('Emily Tilton','Jamie Beck');
  IF n<>0 THEN RAISE EXCEPTION 'pre: a newcomer row already exists'; END IF;
END $$;

UPDATE essentials.politicians SET external_id=NULL, office_id='279cb520-0361-4170-a30d-05919f320807'
 WHERE id='26931a0b-1fef-4e37-9d6a-ea5a1dfeb279';

-- Two different people: evidence in part 1 of the header.
SET LOCAL essentials.allow_duplicate_name = 'on';
INSERT INTO essentials.politicians (id,full_name,first_name,last_name,external_id,office_id,is_active,is_appointed,is_vacant,source) VALUES
 ('b7d0f3a2-5c41-4e8e-9a63-1f0c2d7e8a11','Mallory Cook','Mallory','Cook',-890023,'226378b6-6964-423d-bda6-31b2295dda61',true,false,false,
  'Bangor School Committee member elected 2025-11-04; not the Maine House District 149 representative of the same name (CA_0819)');
SET LOCAL essentials.allow_duplicate_name = 'off';
INSERT INTO essentials.politicians (id,full_name,first_name,last_name,external_id,office_id,is_active,is_appointed,is_vacant,source) VALUES
 ('b7d0f3a2-5c41-4e8e-9a63-1f0c2d7e8a12','Emily Tilton','Emily','Tilton',NULL,'56d621aa-53f1-464f-8340-bf88e87f6c17',true,false,false,'wabi.tv 2026-11-09 (CA_0819)'),
 ('b7d0f3a2-5c41-4e8e-9a63-1f0c2d7e8a13','Jamie Beck','Jamie','Beck',NULL,'f5aa3ba1-9c0e-47b3-9193-6a571f6aeebe',true,false,false,'wabi.tv 2026-11-09 (CA_0819)');

UPDATE essentials.office_terms SET politician_id='b7d0f3a2-5c41-4e8e-9a63-1f0c2d7e8a11'
 WHERE id='0977d05f-e8df-4f66-bdeb-33eb9c5df47f';

SELECT essentials.seat_officeholder('56d621aa-53f1-464f-8340-bf88e87f6c17','b7d0f3a2-5c41-4e8e-9a63-1f0c2d7e8a12','2026-11-09',
 'Elected 2026-11-03, sworn in 2026-11-09: wabi.tv/2026/11/09/bangor-school-committee-members-sworn (CA_0819)');
SELECT essentials.seat_officeholder('f5aa3ba1-9c0e-47b3-9193-6a571f6aeebe','b7d0f3a2-5c41-4e8e-9a63-1f0c2d7e8a13','2026-11-09',
 'Elected 2026-11-03, sworn in 2026-11-09: wabi.tv/2026/11/09/bangor-school-committee-members-sworn (CA_0819)');
SELECT essentials.seat_officeholder('c1a3081e-e0a5-41a0-9661-592a3835b724','fc2bc0b7-a2d0-4db8-8411-ed06b8a27a24','2026-11-09',
 'Re-elected 2026-11-03, sworn in 2026-11-09: wabi.tv/2026/11/09/bangor-school-committee-members-sworn (CA_0819)',
 p_allow_reelection => true);

DO $$
DECLARE names text; n int;
BEGIN
  SELECT string_agg(p.full_name, ', ' ORDER BY p.full_name) INTO names FROM essentials.offices o
    JOIN essentials.office_current_holder h ON h.office_id=o.id JOIN essentials.politicians p ON p.id=h.politician_id
   WHERE o.chamber_id=(SELECT chamber_id FROM essentials.offices WHERE id='226378b6-6964-423d-bda6-31b2295dda61') AND NOT o.is_vacant;
  IF names IS DISTINCT FROM 'Ben Speed, Ben Sprague, Emily Tilton, Jamie Beck, Katie Brydon, Mallory Cook, Sara Luciano' THEN
    RAISE EXCEPTION 'post: committee is %', names; END IF;
  SELECT count(*) INTO n FROM essentials.office_current_holder WHERE politician_id='26931a0b-1fef-4e37-9d6a-ea5a1dfeb279'
    AND office_id='279cb520-0361-4170-a30d-05919f320807';
  IF n<>1 OR (SELECT count(*) FROM essentials.office_terms WHERE politician_id='26931a0b-1fef-4e37-9d6a-ea5a1dfeb279')<>1 THEN
    RAISE EXCEPTION 'post: the legislator should hold House District 149 only'; END IF;
  RAISE NOTICE 'post OK: committee is %; legislator holds HD 149 only', names;
END $$;
COMMIT;
