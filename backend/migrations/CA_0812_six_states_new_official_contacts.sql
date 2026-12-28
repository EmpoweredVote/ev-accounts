-- CA_0812 — Office contact details for eight new officials in six states, and removal of office details two departed members kept.
--
-- SOURCES, READ 2026-12-28 BY curl: the page in each row's source, which names the person in the seat. Kevin Hern's phone
--   and address: the Senate's own contact list. Hawaii's number is the Office of the Lieutenant Governor's.
-- LEFT EMPTY because the page does not give it: phones for the two Manatee commissioners and Caleb Stidham (the only number
--   on Elizabeth Arnold's page is not hers); phone and email for Reno's city attorney; emails for Shuham, Kawakami,
--   Stidham and Hern (contact forms).
--
-- DELETES (prior values, read 2026-12-28), Bruce Borders, who left Indiana House District 45 and holds no seat:
--   politician_contacts 021d24e6-4157-4096-bd36-6c5796482ec3  central, 800-382-9841, source officeholder
--   politician_contacts f1a62e12-b047-4619-be0b-38aeecbc8d98  office, 317-232-9647, source officeholder
--   politician_contacts 6184be86-b22b-4e9d-b538-3e7b6a3fcff7  primary, h45@iga.in.gov, source officeholder
--   addresses 63cc9dd6-2b6d-4a7d-b579-9b2dfd9117db  200 W. Washington Street||Indianapolis, IN 46204, phones 800-382-9841|
-- OVERWRITES
--   Bruce Borders (6882686d-8db8-445c-9a5c-8f85f0c1ad5e): email_addresses {h45@iga.in.gov} -> NULL; urls
--     {https://www.indianahouserepublicans.com/members/leadership/bruce-borders/, https://en.wikipedia.org/wiki/Bruce_Borders,
--     https://www.linkedin.com/in/bruce-borders-6679a286/, https://www.indianahouserepublicans.com/members/leadership/bruce-borders/}
--     -> the Wikipedia and LinkedIn entries only
--   Alan Armstrong (abbe5ec0-94fb-4230-bc7c-4b890e4e6387), who left the U.S. Senate and holds no seat:
--     urls {https://www.armstrong.senate.gov/} -> NULL, web_form_url https://www.armstrong.senate.gov/ -> NULL
-- ROLLBACK of these: re-insert the rows above and restore the three columns.
-- @profile-decision: no-newcomer — fills in contact details for people already seated
-- ROLLBACK: delete the contacts whose source ends '(CA_0812)' and the addresses of the same people, and undo the extra step below.

BEGIN;

CREATE TEMP TABLE _c (pid uuid, nm text, src text, phone text, email text, web text) ON COMMIT DROP;
INSERT INTO _c VALUES
  ('994042a4-1295-4e01-b7e3-958c43d01b8b', 'Caryl Shuham', 'www.broward.org/district6, read 2026-12-28 (CA_0812)', '(954) 357-7006', NULL, 'https://www.broward.org/district6'),
  ('ea646383-bf44-444e-88e4-abe69a0d4582', 'Elizabeth Arnold', 'www.mymanatee.org/government/government-information/board-of-county-commissioners/commissioners-detail/elizabeth-arnold, read 2026-12-28 (CA_0812)', NULL, 'elizabeth.arnold@mymanatee.org', 'https://www.mymanatee.org/government/government-information/board-of-county-commissioners/commissioners-detail/elizabeth-arnold'),
  ('c2bc37d4-e37c-4e51-9869-6aa2020a0bf9', 'Tara Poulton', 'www.mymanatee.org/government/government-information/board-of-county-commissioners/commissioners-detail/tara-poulton, read 2026-12-28 (CA_0812)', NULL, 'tara.poulton@mymanatee.org', 'https://www.mymanatee.org/government/government-information/board-of-county-commissioners/commissioners-detail/tara-poulton'),
  ('4e323f6e-b14f-4a8e-b2c0-943327258018', 'Zelalem Bogale', 'www.reno.gov/government/departments/city-attorney/index.php, read 2026-12-28 (CA_0812)', NULL, NULL, 'https://www.reno.gov/government/departments/city-attorney/index.php'),
  ('e9c692d8-1fe8-41a0-bead-8bb40981874e', 'Derek Kawakami', 'ltgov.hawaii.gov/lg-kawakami/, read 2026-12-28 (CA_0812)', '(808) 586-0255', NULL, 'https://ltgov.hawaii.gov/lg-kawakami/'),
  ('0eec4999-8e16-4afb-b302-d680581d63fc', 'Caleb Stidham', 'ohiohouse.gov/members/caleb-stidham/contact, read 2026-12-28 (CA_0812)', NULL, NULL, 'https://ohiohouse.gov/members/caleb-stidham'),
  ('004e999f-3a9c-434e-ac40-172879917caf', 'Sonia Vásquez Luna', 'house.vga.virginia.gov/members/H0408, read 2026-12-28 (CA_0812)', '(804) 698-1020', 'delsvasquezluna@house.virginia.gov', 'https://house.vga.virginia.gov/members/H0408'),
  ('96e589b9-d04a-4749-bf9f-9b66eaea5083', 'Kevin Hern', 'senate.gov/general/contact_information/senators_cfm.xml, read 2026-12-28 (CA_0812)', '(202) 224-4721', NULL, 'https://www.hern.senate.gov/');
CREATE TEMP TABLE _a (pid uuid, a1 text, a2 text, st text, zip text, phone text) ON COMMIT DROP;
INSERT INTO _a VALUES
  ('994042a4-1295-4e01-b7e3-958c43d01b8b', '115 S. Andrews Ave.', '', 'FL', '33301', '(954) 357-7006'),
  ('0eec4999-8e16-4afb-b302-d680581d63fc', '77 South High Street', 'Floor 10', 'OH', '43215', ''),
  ('004e999f-3a9c-434e-ac40-172879917caf', '201 North 9th Street', 'Room 921', 'VA', '23219', '(804) 698-1020'),
  ('004e999f-3a9c-434e-ac40-172879917caf', 'P.O. Box 1171', '', 'VA', '20110', ''),
  ('96e589b9-d04a-4749-bf9f-9b66eaea5083', '142 Hart Senate Office Building', '', 'DC', '20510', '(202) 224-4721');

DO $$
DECLARE n int;
BEGIN
  SELECT count(DISTINCT c.pid) INTO n FROM _c c
    JOIN essentials.politicians p ON p.id = c.pid AND p.full_name = c.nm
    JOIN essentials.office_current_holder h ON h.politician_id = c.pid
    JOIN essentials.offices o ON o.id = h.office_id JOIN essentials.districts d ON d.id = o.district_id
   WHERE lower(d.state) IN ('fl','nv','hi','oh','va','ok')
     AND NOT EXISTS (SELECT 1 FROM essentials.politician_contacts x WHERE x.politician_id = c.pid)
     AND NOT EXISTS (SELECT 1 FROM essentials.addresses x WHERE x.politician_id = c.pid);
  IF n <> 8 THEN RAISE EXCEPTION 'CA_0812 P1: % of 8 people are seated under this name with no contact or address yet', n; END IF;
END $$;

INSERT INTO essentials.politician_contacts (id, politician_id, source, email, phone, fax, contact_type, website_url, contact_synced_at)
SELECT gen_random_uuid(), pid, src, email, phone, NULL, 'office', web, now() FROM _c;
INSERT INTO essentials.addresses (politician_id, address1, address2, address3, state, postal_code, phone1, phone2)
SELECT pid, a1, a2, '', st, zip, phone, '' FROM _a;

DO $$
DECLARE n int;
BEGIN
  SELECT count(politician_id) INTO n FROM essentials.office_current_holder WHERE politician_id IN ('6882686d-8db8-445c-9a5c-8f85f0c1ad5e', 'abbe5ec0-94fb-4230-bc7c-4b890e4e6387');
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0812 P2: Borders or Armstrong still holds a seat'; END IF;
  DELETE FROM essentials.politician_contacts WHERE politician_id = '6882686d-8db8-445c-9a5c-8f85f0c1ad5e'
    AND id IN ('021d24e6-4157-4096-bd36-6c5796482ec3', 'f1a62e12-b047-4619-be0b-38aeecbc8d98', '6184be86-b22b-4e9d-b538-3e7b6a3fcff7');
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 3 THEN RAISE EXCEPTION 'CA_0812: deleted % contacts, expected 3', n; END IF;
  DELETE FROM essentials.addresses WHERE politician_id = '6882686d-8db8-445c-9a5c-8f85f0c1ad5e' AND id = '63cc9dd6-2b6d-4a7d-b579-9b2dfd9117db';
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0812: deleted % addresses, expected 1', n; END IF;
  UPDATE essentials.politicians SET email_addresses = NULL, urls = ARRAY['https://en.wikipedia.org/wiki/Bruce_Borders', 'https://www.linkedin.com/in/bruce-borders-6679a286/']
   WHERE id = '6882686d-8db8-445c-9a5c-8f85f0c1ad5e' AND email_addresses = ARRAY['h45@iga.in.gov'];
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0812: updated % rows for Borders, expected 1', n; END IF;
  UPDATE essentials.politicians SET urls = NULL, web_form_url = NULL
   WHERE id = 'abbe5ec0-94fb-4230-bc7c-4b890e4e6387' AND urls = ARRAY['https://www.armstrong.senate.gov/'];
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0812: updated % rows for Armstrong, expected 1', n; END IF;
END $$;

DO $$
DECLARE n int; ph int; em int; wb int;
BEGIN
  SELECT count(*), count(phone), count(email), count(website_url) INTO n, ph, em, wb FROM essentials.politician_contacts WHERE source LIKE '%(CA_0812)';
  IF (n, ph, em, wb) IS DISTINCT FROM (8, 4, 3, 8) THEN RAISE EXCEPTION 'CA_0812 V1: % contacts, % phones, % emails, % pages; expected 8, 4, 3, 8', n, ph, em, wb; END IF;
  SELECT count(*) INTO n FROM essentials.addresses WHERE politician_id IN (SELECT pid FROM _c);
  IF n <> 5 THEN RAISE EXCEPTION 'CA_0812 V2: % addresses, expected 5', n; END IF;
  RAISE NOTICE 'CA_0812: 8 contacts and 5 addresses added';
END $$;

COMMIT;
