-- CA_0820: office contact details for the seven Bangor School Committee members (ME).
--
-- @profile-decision: no-newcomer — fills in contact details for people already seated (CA_0819)
--
-- Source: https://www.bangorschools.net/page/school-committee, opened in a browser 2026-12-28 (it refuses curl).
--   Five members: the personal office address linked under each name.
--   Emily Tilton and Jamie Beck: the page still lists the board from before 2026-11-09 and gives them no address of
--   their own. They get the shared committee address, which the page says is "distributed to all school committee
--   members". No address was built from a colleague's pattern.
--   Phone left NULL: the page prints only the Superintendent's Office number.
-- Overwrites nothing: none of the seven had a politician_contacts row (measured 2026-12-28).
-- ROLLBACK: delete the politician_contacts rows whose source ends '(CA_0820)'.
BEGIN;
CREATE TEMP TABLE _c (pid uuid, nm text, email text) ON COMMIT DROP;
INSERT INTO _c VALUES
 ('fc2bc0b7-a2d0-4db8-8411-ed06b8a27a24','Katie Brydon','kbrydon@bangorschools.net'),
 ('b7d0f3a2-5c41-4e8e-9a63-1f0c2d7e8a11','Mallory Cook','malcook@bangorschools.net'),
 ('2a42b883-6335-448c-8adb-d27965d772b7','Sara Luciano','sluciano@bangorschools.net'),
 ('7fd1623b-6da0-4049-8701-817a2157e7fd','Ben Speed','benspeed@bangorschools.net'),
 ('d7d85d00-8d7a-41fb-a7ff-34a0168c9dec','Ben Sprague','bsprague@bangorschools.net'),
 ('b7d0f3a2-5c41-4e8e-9a63-1f0c2d7e8a12','Emily Tilton','bsdschoolcommittee@bangorschools.net'),
 ('b7d0f3a2-5c41-4e8e-9a63-1f0c2d7e8a13','Jamie Beck','bsdschoolcommittee@bangorschools.net');
DO $$
DECLARE n int;
BEGIN
  SELECT count(DISTINCT c.pid) INTO n FROM _c c
    JOIN essentials.politicians p ON p.id=c.pid AND p.full_name=c.nm
    JOIN essentials.office_current_holder h ON h.politician_id=c.pid
    JOIN essentials.offices o ON o.id=h.office_id AND o.title='School Committee Member'
     AND o.chamber_id=(SELECT chamber_id FROM essentials.offices WHERE id='226378b6-6964-423d-bda6-31b2295dda61')
   WHERE NOT EXISTS (SELECT 1 FROM essentials.politician_contacts x WHERE x.politician_id=c.pid);
  IF n<>7 THEN RAISE EXCEPTION 'pre: % of 7 are seated here with no contact row', n; END IF;
END $$;
INSERT INTO essentials.politician_contacts (id,politician_id,source,email,phone,fax,contact_type,website_url,contact_synced_at)
SELECT gen_random_uuid(),pid,'bangorschools.net/page/school-committee, read 2026-12-28 (CA_0820)',email,NULL,NULL,'office','https://www.bangorschools.net/page/school-committee',now() FROM _c;
DO $$
DECLARE n int; e int;
BEGIN
  SELECT count(*),count(DISTINCT email) INTO n,e FROM essentials.politician_contacts WHERE source LIKE '%(CA_0820)';
  IF n<>7 OR e<>6 THEN RAISE EXCEPTION 'post: % contacts, % addresses; expected 7 and 6', n, e; END IF;
  RAISE NOTICE 'post OK: 7 contacts added';
END $$;
COMMIT;
