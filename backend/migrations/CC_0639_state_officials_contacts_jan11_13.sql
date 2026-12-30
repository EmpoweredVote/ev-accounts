-- CC_0639_state_officials_contacts_jan11_13.sql
-- CC_0639: office contact details for 13 new state officials who take office January 11 to 13, 2027.
--
-- 🔴 DO NOT APPLY BEFORE 2027-01-13. These are the OFFICE's details, and until each person's start date they still
-- reach the outgoing official. P1 refuses the whole file unless every person holds the stated state's seat today.
-- (The database clock is UTC, so a date begins at 4pm Pacific the day before.)
--
-- SOURCES: each office's own page, read 2026-12-30. A script required every phone, email, street and postcode below to be
-- on that page. Rows and pages: backend/data/state-officials-headshots-2026/contacts.json.
--   Margaret Croke (IL): https://illinoiscomptroller.gov/about/contact-us/
--   Allison Russo (OH): https://www.ohiosos.gov/
--   Amy Acton (OH): https://governor.ohio.gov/contact
--   Brad Boles (OK): https://oklahoma.gov/occ.html
--   Cindy Byrd (OK): https://oklahoma.gov/treasurer/contact-us.html
--   Jon Echols (OK): https://oklahoma.gov/oag/about/contact.html
--   Mike Mazzei (OK): https://oklahoma.gov/governor/contact.html
--   Keisha Bottoms (GA): https://gov.georgia.gov/contact-us
--   Keisha Sean Waites (GA): https://oci.georgia.gov/about-us
--   Lydia Powell (GA): https://gadoe.org/contact/
--   Penny Brown Reynolds (GA): https://sos.ga.gov/
--   Rob Sand (IA): https://governor.iowa.gov/contact-us
--   David Stumbo (SC): https://www.scag.gov/
-- The city is held in address3, as existing rows do, because the table has no city column.
-- Campaign and transition contacts are deliberately not here: they are not the office's.
-- NOT INCLUDED: T. W. Shannon (OK Lieutenant Governor): no contact page found. Katherine Juhan-Arnold and Nikki Porcher
-- (GA): not read to this standard.
--
-- OVERWRITES: nothing. P2 refuses if any of these people already has a contact or address row.
-- STATUS: SCHEDULED by CC_0640 (pg_cron). Do not apply by hand unless that job is unscheduled first.
-- By hand, only if the job failed: node scripts/apply-migration-file.mjs migrations/CC_0639_state_officials_contacts_jan11_13.sql
-- ROLLBACK: delete the contacts whose source ends '(CC_0639)' and the addresses of the same people.
BEGIN;

CREATE TEMP TABLE cc_0639_in (pid uuid, name text, st text, page text, phone text, email text, web text,
  a1 text, a2 text, city text, zip text) ON COMMIT DROP;
INSERT INTO cc_0639_in VALUES
  ('ea55f2af-a2e5-4918-8650-09f77a24fbac', 'Margaret Croke', 'IL', 'https://illinoiscomptroller.gov/about/contact-us/', '(217) 782-6000', NULL, 'https://illinoiscomptroller.gov/', '325 West Adams Street', '', 'Springfield', '62704'),
  ('e17fcba8-1237-4210-8e65-859ed52d38bb', 'Allison Russo', 'OH', 'https://www.ohiosos.gov/', '(614) 466-2655', NULL, 'https://www.ohiosos.gov/', NULL, NULL, NULL, NULL),
  ('f30a607f-e510-4e51-8be4-ff239d733667', 'Amy Acton', 'OH', 'https://governor.ohio.gov/contact', '(614) 644-4357', NULL, 'https://governor.ohio.gov/', '77 South High Street', '30th Floor', 'Columbus', '43215'),
  ('575e5ae0-04b2-496c-b25d-27092e6e0b99', 'Brad Boles', 'OK', 'https://oklahoma.gov/occ.html', '(405) 521-2211', NULL, 'https://oklahoma.gov/occ.html', '2401 North Lincoln Blvd.', '', 'Oklahoma City', '73105'),
  ('7f6ef527-09c0-4fa6-b232-25324bed6322', 'Cindy Byrd', 'OK', 'https://oklahoma.gov/treasurer/contact-us.html', '(405) 521-3191', NULL, 'https://oklahoma.gov/treasurer.html', '2300 N. Lincoln Blvd.', 'Room 217', 'Oklahoma City', '73105'),
  ('73c17329-d183-413d-935e-d85073319c78', 'Jon Echols', 'OK', 'https://oklahoma.gov/oag/about/contact.html', '(405) 521-3921', NULL, 'https://oklahoma.gov/oag.html', '313 NE 21st Street', '', 'Oklahoma City', '73105'),
  ('8d504ea6-b3cc-4622-8136-fc5029b04b76', 'Mike Mazzei', 'OK', 'https://oklahoma.gov/governor/contact.html', '(405) 521-2342', NULL, 'https://oklahoma.gov/governor.html', '2300 N. Lincoln Blvd.', 'Suite 212', 'Oklahoma City', '73105'),
  ('dbcec582-574e-4aa4-a518-6fad572ae12c', 'Keisha Bottoms', 'GA', 'https://gov.georgia.gov/contact-us', '(404) 656-1776', NULL, 'https://gov.georgia.gov/', '206 Washington Street', '111 State Capitol', 'Atlanta', '30334'),
  ('698a8687-8ba2-4a0e-bb2b-3ab589bf5ccc', 'Keisha Sean Waites', 'GA', 'https://oci.georgia.gov/about-us', '(404) 656-2070', NULL, 'https://oci.georgia.gov/', '2 Martin Luther King Jr. Dr.', 'West Tower, Suite 702', 'Atlanta', '30334'),
  ('8da501e8-d79f-4991-9c74-5e82fa49aef4', 'Lydia Powell', 'GA', 'https://gadoe.org/contact/', NULL, 'askdoe@gadoe.org', 'https://gadoe.org/', NULL, NULL, NULL, NULL),
  ('0a762179-d02c-454b-b840-63c1b0d7f6a3', 'Penny Brown Reynolds', 'GA', 'https://sos.ga.gov/', '(404) 656-2881', NULL, 'https://sos.ga.gov/', '214 State Capitol', '', 'Atlanta', '30334'),
  ('1446d8e1-e0f8-48b9-87d7-254c13aeafd3', 'Rob Sand', 'IA', 'https://governor.iowa.gov/contact-us', '(515) 281-5211', NULL, 'https://governor.iowa.gov/', '1007 East Grand Avenue', '', 'Des Moines', '50319'),
  ('0e5143bb-bb29-4139-a869-5777e9760a6c', 'David Stumbo', 'SC', 'https://www.scag.gov/', '(803) 734-3970', NULL, 'https://www.scag.gov/', '1000 Assembly Street', 'Rembert Dennis Building', 'Columbia', '29201');

DO $$
DECLARE n int; bad text;
BEGIN
  SELECT count(*) INTO n FROM cc_0639_in;
  IF n <> 13 THEN RAISE EXCEPTION 'CC_0639 P0: % rows, expected 13', n; END IF;

  SELECT string_agg(t.name, ', ') INTO bad FROM cc_0639_in t
   WHERE NOT EXISTS (
     SELECT 1 FROM essentials.office_current_holder h
       JOIN essentials.offices o   ON o.id = h.office_id
       JOIN essentials.districts d ON d.id = o.district_id
       JOIN essentials.politicians p ON p.id = h.politician_id
      WHERE h.politician_id = t.pid AND upper(d.state) = t.st AND p.full_name = t.name
        AND h.term_start BETWEEN DATE '2027-01-01' AND CURRENT_DATE);
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0639 P1: not in office yet: %', bad; END IF;

  SELECT string_agg(t.name, ', ') INTO bad FROM cc_0639_in t
   WHERE EXISTS (SELECT 1 FROM essentials.politician_contacts c WHERE c.politician_id = t.pid)
      OR EXISTS (SELECT 1 FROM essentials.addresses a WHERE a.politician_id = t.pid);
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0639 P2: already has contact details: %', bad; END IF;
END $$;

INSERT INTO essentials.politician_contacts (politician_id, source, email, phone, contact_type, website_url, contact_synced_at)
SELECT pid, page || ', read 2026-12-30 (CC_0639)', email, phone, 'office', web, now() FROM cc_0639_in;

INSERT INTO essentials.addresses (politician_id, address1, address2, address3, state, postal_code, phone1, phone2)
SELECT pid, a1, a2, city, st, zip, phone, '' FROM cc_0639_in WHERE a1 IS NOT NULL;

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM cc_0639_in t JOIN essentials.politician_contacts c ON c.politician_id = t.pid
   WHERE c.contact_type = 'office' AND c.website_url = t.web AND c.phone IS NOT DISTINCT FROM t.phone
     AND c.email IS NOT DISTINCT FROM t.email AND coalesce(c.phone, c.email) IS NOT NULL;
  IF n <> 13 THEN RAISE EXCEPTION 'CC_0639 V1: % contact rows right, expected 13', n; END IF;
  SELECT count(*) INTO n FROM cc_0639_in t JOIN essentials.addresses a ON a.politician_id = t.pid
   WHERE a.address1 = t.a1 AND a.address3 = t.city AND a.state = t.st AND a.postal_code = t.zip;
  IF n <> 11 THEN RAISE EXCEPTION 'CC_0639 V2: % addresses right, expected 11', n; END IF;
  RAISE NOTICE 'CC_0639 OK: 13 office contacts and 11 addresses added';
END $$;

COMMIT;
