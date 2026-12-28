-- CA_0810 — Idaho: office contact details for 20 legislators who took office in late 2026.
--
-- SOURCES, READ 2026-12-28 BY curl: legislature.idaho.gov/legislators/<code>/, matched on chamber, district, seat (A or B)
--   and surname: Statehouse phone (the site marks it "Session Only"), page, and the chamber's mailing address.
--   The site offers a contact form and prints no email address, so none is written.
-- LEFT OUT ON PURPOSE: members' home phone numbers.
-- OUTGOING MEMBERS: none of the predecessors has a stored contact, address, email or page, so nothing is removed.
-- @profile-decision: no-newcomer — fills in contact details for people already seated
-- ROLLBACK: delete the contacts whose source ends '(CA_0810)' and the addresses of the same people.

BEGIN;

CREATE TEMP TABLE _c (pid uuid, nm text, src text, phone text, email text, web text) ON COMMIT DROP;
INSERT INTO _c VALUES
  ('0d3e5121-728b-5c42-bd22-f300a0af90b9', 'Casey Hunter Swensen', 'legislature.idaho.gov/legislators/3coshx/, read 2026-12-28 (CA_0810)', '(208) 332-1318', NULL, 'https://legislature.idaho.gov/legislators/3coshx/'),
  ('1d588fe2-2561-5f27-ba8a-02476c08db6b', 'Cherie Vollmer', 'legislature.idaho.gov/legislators/3cosi5/, read 2026-12-28 (CA_0810)', '(208) 332-1182', NULL, 'https://legislature.idaho.gov/legislators/3cosi5/'),
  ('23a8a3b8-aa39-5e3d-b796-1636e4b14a6d', 'Jae'' M. Etchart', 'legislature.idaho.gov/legislators/3cosi2/, read 2026-12-28 (CA_0810)', '(208) 332-1176', NULL, 'https://legislature.idaho.gov/legislators/3cosi2/'),
  ('2f78982c-d3f0-51d2-b664-92fc67efee5c', 'Nathan "Nate" Roberts', 'legislature.idaho.gov/legislators/c2mi0/, read 2026-12-28 (CA_0810)', '(208) 332-1031', NULL, 'https://legislature.idaho.gov/legislators/c2mi0/'),
  ('315afa30-0cda-5a3d-9fa3-05a6a97ed183', 'Colton Bennett', 'legislature.idaho.gov/legislators/3coshz/, read 2026-12-28 (CA_0810)', '(208) 332-1184', NULL, 'https://legislature.idaho.gov/legislators/3coshz/'),
  ('364f37dd-cb2e-57d1-b069-88eea8d680aa', 'Brent Reinke', 'legislature.idaho.gov/legislators/3coshw/, read 2026-12-28 (CA_0810)', '(208) 332-1347', NULL, 'https://legislature.idaho.gov/legislators/3coshw/'),
  ('41ee75e9-7e32-5632-a1a0-4e9c30b2c00f', 'Anita G. Janis', 'legislature.idaho.gov/legislators/3cosi6/, read 2026-12-28 (CA_0810)', '(208) 332-1174', NULL, 'https://legislature.idaho.gov/legislators/3cosi6/'),
  ('48d30680-a4ae-5ec5-9a09-e7b830b1538b', 'Chance B. Requa', 'legislature.idaho.gov/legislators/3coshh/, read 2026-12-28 (CA_0810)', '(208) 332-1061', NULL, 'https://legislature.idaho.gov/legislators/3coshh/'),
  ('50fbc861-94d1-5c49-86c5-0c706af4118c', 'Grayson Stone', 'legislature.idaho.gov/legislators/3coshi/, read 2026-12-28 (CA_0810)', '(208) 332-1188', NULL, 'https://legislature.idaho.gov/legislators/3coshi/'),
  ('62348c16-6656-5d52-8af1-4dedabba475a', 'Mary Elizabeth Shea', 'legislature.idaho.gov/legislators/3cosi8/, read 2026-12-28 (CA_0810)', '(208) 332-1079', NULL, 'https://legislature.idaho.gov/legislators/3cosi8/'),
  ('77f9ecb7-6507-5b20-8d84-31ba044747fc', 'Kimberly Royer', 'legislature.idaho.gov/legislators/3cosiz/, read 2026-12-28 (CA_0810)', '(208) 332-1166', NULL, 'https://legislature.idaho.gov/legislators/3cosiz/'),
  ('7bfb0e54-ae1b-5c05-9029-d486237d446b', 'Megan Woller', 'legislature.idaho.gov/legislators/3cosi3/, read 2026-12-28 (CA_0810)', '(208) 332-1083', NULL, 'https://legislature.idaho.gov/legislators/3cosi3/'),
  ('7fe71f7e-5e4c-5e2a-ad68-4b946af96d3c', 'Jane L. Sauter', 'legislature.idaho.gov/legislators/3coshy/, read 2026-12-28 (CA_0810)', '(208) 332-1035', NULL, 'https://legislature.idaho.gov/legislators/3coshy/'),
  ('9f4d16c7-958f-5732-be31-a07d2a7ee56b', 'Brian Beckley', 'legislature.idaho.gov/legislators/3cosi0/, read 2026-12-28 (CA_0810)', '(208) 332-1054', NULL, 'https://legislature.idaho.gov/legislators/3cosi0/'),
  ('a1420125-0652-52f1-977b-ba19cee6e84b', 'Debra "Debbie" K. Geyer', 'legislature.idaho.gov/legislators/3cosi1/, read 2026-12-28 (CA_0810)', '(208) 332-1044', NULL, 'https://legislature.idaho.gov/legislators/3cosi1/'),
  ('acc6d939-d211-5b4f-bf05-819f000c2255', 'Nancy Gregory', 'legislature.idaho.gov/legislators/3coshv/, read 2026-12-28 (CA_0810)', '(208) 332-1407', NULL, 'https://legislature.idaho.gov/legislators/3coshv/'),
  ('b2f6d7f4-649f-52c3-9f15-b9fa8e4c45a6', 'Kelly Walton', 'legislature.idaho.gov/legislators/3cosi4/, read 2026-12-28 (CA_0810)', '(208) 332-1037', NULL, 'https://legislature.idaho.gov/legislators/3cosi4/'),
  ('b500c978-8248-5b28-906a-9978f7fafeb5', 'Scott Herndon', 'legislature.idaho.gov/legislators/c2mfj/, read 2026-12-28 (CA_0810)', '(208) 332-1349', NULL, 'https://legislature.idaho.gov/legislators/c2mfj/'),
  ('b84abe58-4f68-4724-a815-45f090258f45', 'Soñia R. Galaviz', 'legislature.idaho.gov/legislators/c2mhy/, read 2026-12-28 (CA_0810)', '(208) 332-1409', NULL, 'https://legislature.idaho.gov/legislators/c2mhy/'),
  ('e3ddcc3d-bae5-56f0-a7a6-1979ee2bcebb', 'Kevin Marsh', 'legislature.idaho.gov/legislators/3cosi7/, read 2026-12-28 (CA_0810)', '(208) 332-1032', NULL, 'https://legislature.idaho.gov/legislators/3cosi7/');
CREATE TEMP TABLE _a (pid uuid, a1 text, a2 text, st text, zip text, phone text) ON COMMIT DROP;
INSERT INTO _a VALUES
  ('0d3e5121-728b-5c42-bd22-f300a0af90b9', 'P.O. Box 83720', '', 'ID', '83720-0081', '(208) 332-1318'),
  ('1d588fe2-2561-5f27-ba8a-02476c08db6b', 'P.O. Box 83720', '', 'ID', '83720-0038', '(208) 332-1182'),
  ('23a8a3b8-aa39-5e3d-b796-1636e4b14a6d', 'P.O. Box 83720', '', 'ID', '83720-0038', '(208) 332-1176'),
  ('2f78982c-d3f0-51d2-b664-92fc67efee5c', 'P.O. Box 83720', '', 'ID', '83720-0038', '(208) 332-1031'),
  ('315afa30-0cda-5a3d-9fa3-05a6a97ed183', 'P.O. Box 83720', '', 'ID', '83720-0038', '(208) 332-1184'),
  ('364f37dd-cb2e-57d1-b069-88eea8d680aa', 'P.O. Box 83720', '', 'ID', '83720-0081', '(208) 332-1347'),
  ('41ee75e9-7e32-5632-a1a0-4e9c30b2c00f', 'P.O. Box 83720', '', 'ID', '83720-0038', '(208) 332-1174'),
  ('48d30680-a4ae-5ec5-9a09-e7b830b1538b', 'P.O. Box 83720', '', 'ID', '83720-0038', '(208) 332-1061'),
  ('50fbc861-94d1-5c49-86c5-0c706af4118c', 'P.O. Box 83720', '', 'ID', '83720-0038', '(208) 332-1188'),
  ('62348c16-6656-5d52-8af1-4dedabba475a', 'P.O. Box 83720', '', 'ID', '83720-0038', '(208) 332-1079'),
  ('77f9ecb7-6507-5b20-8d84-31ba044747fc', 'P.O. Box 83720', '', 'ID', '83720-0038', '(208) 332-1166'),
  ('7bfb0e54-ae1b-5c05-9029-d486237d446b', 'P.O. Box 83720', '', 'ID', '83720-0038', '(208) 332-1083'),
  ('7fe71f7e-5e4c-5e2a-ad68-4b946af96d3c', 'P.O. Box 83720', '', 'ID', '83720-0038', '(208) 332-1035'),
  ('9f4d16c7-958f-5732-be31-a07d2a7ee56b', 'P.O. Box 83720', '', 'ID', '83720-0038', '(208) 332-1054'),
  ('a1420125-0652-52f1-977b-ba19cee6e84b', 'P.O. Box 83720', '', 'ID', '83720-0038', '(208) 332-1044'),
  ('acc6d939-d211-5b4f-bf05-819f000c2255', 'P.O. Box 83720', '', 'ID', '83720-0081', '(208) 332-1407'),
  ('b2f6d7f4-649f-52c3-9f15-b9fa8e4c45a6', 'P.O. Box 83720', '', 'ID', '83720-0038', '(208) 332-1037'),
  ('b500c978-8248-5b28-906a-9978f7fafeb5', 'P.O. Box 83720', '', 'ID', '83720-0081', '(208) 332-1349'),
  ('b84abe58-4f68-4724-a815-45f090258f45', 'P.O. Box 83720', '', 'ID', '83720-0081', '(208) 332-1409'),
  ('e3ddcc3d-bae5-56f0-a7a6-1979ee2bcebb', 'P.O. Box 83720', '', 'ID', '83720-0038', '(208) 332-1032');

DO $$
DECLARE n int;
BEGIN
  SELECT count(DISTINCT c.pid) INTO n FROM _c c
    JOIN essentials.politicians p ON p.id = c.pid AND p.full_name = c.nm
    JOIN essentials.office_current_holder h ON h.politician_id = c.pid
    JOIN essentials.offices o ON o.id = h.office_id JOIN essentials.districts d ON d.id = o.district_id
   WHERE lower(d.state) = 'id'
     AND NOT EXISTS (SELECT 1 FROM essentials.politician_contacts x WHERE x.politician_id = c.pid)
     AND NOT EXISTS (SELECT 1 FROM essentials.addresses x WHERE x.politician_id = c.pid);
  IF n <> 20 THEN RAISE EXCEPTION 'CA_0810 P1: % of 20 people are seated in ID under this name with no contact or address yet', n; END IF;
END $$;

INSERT INTO essentials.politician_contacts (id, politician_id, source, email, phone, fax, contact_type, website_url, contact_synced_at)
SELECT gen_random_uuid(), pid, src, email, phone, NULL, 'office', web, now() FROM _c;
INSERT INTO essentials.addresses (politician_id, address1, address2, address3, state, postal_code, phone1, phone2)
SELECT pid, a1, a2, '', st, zip, phone, '' FROM _a;


DO $$
DECLARE n int; ph int; em int; wb int;
BEGIN
  SELECT count(*), count(phone), count(email), count(website_url) INTO n, ph, em, wb FROM essentials.politician_contacts WHERE source LIKE '%(CA_0810)';
  IF (n, ph, em, wb) IS DISTINCT FROM (20, 20, 0, 20) THEN RAISE EXCEPTION 'CA_0810 V1: % contacts, % phones, % emails, % pages; expected 20, 20, 0, 20', n, ph, em, wb; END IF;
  SELECT count(*) INTO n FROM essentials.addresses WHERE politician_id IN (SELECT pid FROM _c);
  IF n <> 20 THEN RAISE EXCEPTION 'CA_0810 V2: % addresses, expected 20', n; END IF;
  RAISE NOTICE 'CA_0810: 20 contacts and 20 addresses added';
END $$;

COMMIT;
