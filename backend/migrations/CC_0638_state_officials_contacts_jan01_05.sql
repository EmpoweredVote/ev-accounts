-- CC_0638_state_officials_contacts_jan01_05.sql
-- CC_0638: office contact details for 8 new state officials who take office January 1 to 5, 2027.
--
-- 🔴 DO NOT APPLY BEFORE 2027-01-05. These are the OFFICE's details, and until each person's start date they still
-- reach the outgoing official. P1 refuses the whole file unless every person holds the stated state's seat today.
-- (The database clock is UTC, so a date begins at 4pm Pacific the day before.)
--
-- SOURCES: each office's own page, read 2026-12-30. A script required every phone, email, street and postcode below to be
-- on that page. Rows and pages: backend/data/state-officials-headshots-2026/contacts.json.
--   John Atkins (LA): https://lpsc.louisiana.gov/Contact
--   Stephanie Hilferty (LA): https://lpsc.louisiana.gov/Contact
--   Eli Savit (MI): https://www.michigan.gov/ag
--   Zack Filipovich (MN): https://www.osa.state.mn.us/about/contact-us/contact-osa-staff/
--   Ted Lauzen (DE): https://treasurer.delaware.gov/contact/
--   Helena Foulkes (RI): https://governor.ri.gov/contact
--   Kim Ahern (RI): https://riag.ri.gov/contact-us
--   Don Haggar (SD): https://puc.sd.gov/contact/
-- The city is held in address3, as existing rows do, because the table has no city column.
-- Campaign and transition contacts are deliberately not here: they are not the office's.
-- NOT INCLUDED: Eric Barlow and Robert Short (WY): the state sites answered 503, so nothing could be read.
--
-- OVERWRITES: nothing. P2 refuses if any of these people already has a contact or address row.
-- STATUS: SCHEDULED by CC_0640 (pg_cron). Do not apply by hand unless that job is unscheduled first.
-- By hand, only if the job failed: node scripts/apply-migration-file.mjs migrations/CC_0638_state_officials_contacts_jan01_05.sql
-- ROLLBACK: delete the contacts whose source ends '(CC_0638)' and the addresses of the same people.
BEGIN;

CREATE TEMP TABLE cc_0638_in (pid uuid, name text, st text, page text, phone text, email text, web text,
  a1 text, a2 text, city text, zip text) ON COMMIT DROP;
INSERT INTO cc_0638_in VALUES
  ('fa4abe6a-3786-49f6-8312-ae8b009abef4', 'John Atkins', 'LA', 'https://lpsc.louisiana.gov/Contact', '(225) 342-4999', NULL, 'https://lpsc.louisiana.gov/District5', '602 North Fifth Street', '12th Floor', 'Baton Rouge', '70802'),
  ('8be37b44-2f8a-48e6-8a3d-47cfacba80ac', 'Stephanie Hilferty', 'LA', 'https://lpsc.louisiana.gov/Contact', '(225) 342-4999', NULL, 'https://lpsc.louisiana.gov/District1', '602 North Fifth Street', '12th Floor', 'Baton Rouge', '70802'),
  ('0e47a4d8-85eb-466c-a96b-c043e2e82724', 'Eli Savit', 'MI', 'https://www.michigan.gov/ag', '(517) 335-7622', NULL, 'https://www.michigan.gov/ag', '525 W. Ottawa St.', '', 'Lansing', '48906'),
  ('ac4bc067-4ee3-4ece-a550-c9f0e3e99626', 'Zack Filipovich', 'MN', 'https://www.osa.state.mn.us/about/contact-us/contact-osa-staff/', '(651) 296-2551', 'state.auditor@osa.state.mn.us', 'https://www.osa.state.mn.us/', '525 Park Street', 'Suite 500', 'St. Paul', '55103'),
  ('38e17ff5-cea9-45c4-86a6-bdd8919413df', 'Ted Lauzen', 'DE', 'https://treasurer.delaware.gov/contact/', '(302) 672-6700', NULL, 'https://treasurer.delaware.gov/', '820 Silver Lake Boulevard', 'Suite 100', 'Dover', '19904'),
  ('0f129b47-3ef0-405f-89c4-70b3c697b079', 'Helena Foulkes', 'RI', 'https://governor.ri.gov/contact', '(401) 222-2080', NULL, 'https://governor.ri.gov/', '82 Smith Street', '', 'Providence', '02903'),
  ('ef9e3c00-1d7c-45fa-a972-e6145fb13a5a', 'Kim Ahern', 'RI', 'https://riag.ri.gov/contact-us', '(401) 274-4400', NULL, 'https://riag.ri.gov/', '150 South Main Street', '', 'Providence', '02903'),
  ('6ec8a970-24da-4d61-a783-ccba65796fd2', 'Don Haggar', 'SD', 'https://puc.sd.gov/contact/', '(605) 773-3201', NULL, 'https://puc.sd.gov/', '500 E. Capitol Ave.', 'Capitol Building, 1st floor', 'Pierre', '57501');

DO $$
DECLARE n int; bad text;
BEGIN
  SELECT count(*) INTO n FROM cc_0638_in;
  IF n <> 8 THEN RAISE EXCEPTION 'CC_0638 P0: % rows, expected 8', n; END IF;

  SELECT string_agg(t.name, ', ') INTO bad FROM cc_0638_in t
   WHERE NOT EXISTS (
     SELECT 1 FROM essentials.office_current_holder h
       JOIN essentials.offices o   ON o.id = h.office_id
       JOIN essentials.districts d ON d.id = o.district_id
       JOIN essentials.politicians p ON p.id = h.politician_id
      WHERE h.politician_id = t.pid AND upper(d.state) = t.st AND p.full_name = t.name
        AND h.term_start BETWEEN DATE '2027-01-01' AND CURRENT_DATE);
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0638 P1: not in office yet: %', bad; END IF;

  SELECT string_agg(t.name, ', ') INTO bad FROM cc_0638_in t
   WHERE EXISTS (SELECT 1 FROM essentials.politician_contacts c WHERE c.politician_id = t.pid)
      OR EXISTS (SELECT 1 FROM essentials.addresses a WHERE a.politician_id = t.pid);
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0638 P2: already has contact details: %', bad; END IF;
END $$;

INSERT INTO essentials.politician_contacts (politician_id, source, email, phone, contact_type, website_url, contact_synced_at)
SELECT pid, page || ', read 2026-12-30 (CC_0638)', email, phone, 'office', web, now() FROM cc_0638_in;

INSERT INTO essentials.addresses (politician_id, address1, address2, address3, state, postal_code, phone1, phone2)
SELECT pid, a1, a2, city, st, zip, phone, '' FROM cc_0638_in WHERE a1 IS NOT NULL;

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM cc_0638_in t JOIN essentials.politician_contacts c ON c.politician_id = t.pid
   WHERE c.contact_type = 'office' AND c.website_url = t.web AND c.phone IS NOT DISTINCT FROM t.phone
     AND c.email IS NOT DISTINCT FROM t.email AND coalesce(c.phone, c.email) IS NOT NULL;
  IF n <> 8 THEN RAISE EXCEPTION 'CC_0638 V1: % contact rows right, expected 8', n; END IF;
  SELECT count(*) INTO n FROM cc_0638_in t JOIN essentials.addresses a ON a.politician_id = t.pid
   WHERE a.address1 = t.a1 AND a.address3 = t.city AND a.state = t.st AND a.postal_code = t.zip;
  IF n <> 8 THEN RAISE EXCEPTION 'CC_0638 V2: % addresses right, expected 8', n; END IF;
  RAISE NOTICE 'CC_0638 OK: 8 office contacts and 8 addresses added';
END $$;

COMMIT;
