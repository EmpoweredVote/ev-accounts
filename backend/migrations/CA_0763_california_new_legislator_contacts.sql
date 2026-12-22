-- CA_0763 — California: office contact details for 21 legislators who took office 2026-12-07, and removal of office details still
-- listed for officials who have left and hold no seat. Approved by Chris Andrews (California profile backlog).
--
-- SOURCES, READ 2026-12-22 BY curl
--   * assembly.ca.gov/assemblymembers/NN, the member's own page: Capitol and district offices, website.
--   * senate.ca.gov/senators: the same. Neither publishes a member email address, so none is written.
-- NOT INCLUDED: Assembly District 32. The Assembly lists it as vacant (David Couch has not taken the oath).
--
-- DELETES (prior values, read 2026-12-22)
--   politician_contacts d6420a68-82a7-4b8a-93f9-cc211c3f0787  Bob Blumenfield: city_website, no phone, no email, https://lacity.gov, scraped
--   politician_contacts 98081177-9518-4693-b84f-0e5d898b71a8  Bob Blumenfield: office, no phone, councilmember.blumenfield@lacity.org, no url, civicpatch:928579c0
--   politician_contacts a48061d7-3f9b-4da0-8e33-abf7375f90c8  Sharon Quirk-Silva: office, (714) 525-6515, no email, no url, scraped
--   politician_contacts 1bd37d90-ec48-4801-92c2-8ab9e504eea7  Karen Ruth Bass: city_website, no phone, no email, https://lacity.gov, scraped
--   politician_contacts c29d1793-e65e-4c9a-be52-1f16334dc618  Karen Ruth Bass: office, (213) 473-3231, no email, https://mayor.lacity.gov/about-mayor-karen-bass, civicpatch:928579c0
--   politician_contacts eea8516d-a5fb-48b6-8afb-c936598fb9de  Jeff Gonzalez: office, (213) 745-6656, no email, no url, scraped
--   politician_contacts 7abde393-4737-4ef9-b1fe-f6fb703fe264  Mike A. Gipson: office, (310) 324-6408, no email, no url, scraped
--   politician_contacts 93b2b44e-2bcf-4af8-923b-742778ad005a  Curren D. Price Jr.: office, no phone, councilmember.price@lacity.org, no url, civicpatch:928579c0
--   politician_contacts ff1a2806-35ee-4ca2-904e-cddfe460b2a9  Yang Shao: office, (510) 284-4019, yshao@fremont.gov, https://www.fremont.gov/government/mayor-city-council, civicpatch:928579c0
--   politician_contacts 9f28309c-14bf-4319-a2c2-9bcd5dfb86b2  Jacqui Irwin: office, (805) 370-0542, no email, no url, scraped
--   politician_contacts 3a3d0e58-cf68-431d-925c-b658bcd6ace0  Tom Lackey: office, (661) 267-7636, no email, no url, scraped
--   politician_contacts 72d59543-beb1-4e80-9f38-3841d448c76a  Al Muratsuchi: office, (310) 375-0691, no email, no url, scraped
--   addresses aefb9dc4-1b7e-406b-9044-47746d9ab8aa  Bob Blumenfield: 200 N. Spring Street|Room 465|, CA 90012, phones (213) 473-7003|
--   addresses 942c6d51-29df-47cf-b55d-1a0ff5690451  Bob Blumenfield: 19040 Vanowen St.||, CA 91335, phones (818) 774-4330|
--   addresses b38f98f9-9bf3-4191-9f51-51683b5538dd  Karen Ruth Bass: 200 N. Spring St.||, CA 90012, phones (213) 978-0600|
--   addresses 82f78085-fd34-48ca-8f58-c55854f3a9b5  Tony Strickland: 1021 O Street|Room 6730|, CA 95814, phones (916) 651-4036|
--   addresses 9d274ecf-5e2f-4fc5-9543-b26902b9dd95  Tony Strickland: 301 Main Street|Suite 212|, CA 92648, phones (714) 374-4000|
-- OVERWRITES: politicians.urls, email_addresses and web_form_url set to NULL. Prior values:
--   Bob Blumenfield (0379cbef-05d8-4fd7-ba51-92b7661a4bbc): urls {https://cd3.lacity.gov/}, email_addresses {councilmember.blumenfield@lacity.org}, web_form_url https://cityoflaprod.service-now.com/css?id=css_cd03_int
--   Karen Ruth Bass (21c9e711-fb18-4afb-884f-08acd2b598ba): urls {https://mayor.lacity.gov/}, email_addresses {}, web_form_url NULL/empty
--   Tony Strickland (863ef272-ea35-482b-aee2-447c06bd469d): urls {https://sr36.senate.ca.gov/}, email_addresses NULL, web_form_url NULL/empty
--   Kept: Hydee Feldstein Soto's and Hilda L. Solis's own sites, which are not office pages.
-- ROLLBACK: re-insert the rows above, restore the three columns, delete contacts whose source ends '(CA_0763)' and the
--   addresses of the same people.

BEGIN;

CREATE TEMP TABLE _new_contact (pid uuid, src text, phone text, web text) ON COMMIT DROP;
INSERT INTO _new_contact VALUES
  ('804ca377-f124-4ece-84ee-ca2616372216', 'assembly.ca.gov/assemblymembers/35, read 2026-12-22 (CA_0763)', '(916) 319-2035', 'https://a35.asmdc.org/'),
  ('00a441bc-358d-41f7-802e-58442ccfcfe1', 'assembly.ca.gov/assemblymembers/31, read 2026-12-22 (CA_0763)', '(916) 319-2031', 'https://a31.asmdc.org/'),
  ('22854534-cb46-4a66-9d62-3df99c7a4b43', 'assembly.ca.gov/assemblymembers/65, read 2026-12-22 (CA_0763)', '(916) 319-2065', 'https://a65.asmdc.org/'),
  ('24d28aaa-5420-482b-9a6f-58b5a99f207c', 'assembly.ca.gov/assemblymembers/27, read 2026-12-22 (CA_0763)', '(916) 319-2027', 'https://a27.asmdc.org/'),
  ('98b2d8bf-08fa-54f4-a70a-405505259804', 'assembly.ca.gov/assemblymembers/34, read 2026-12-22 (CA_0763)', '(916) 319-2034', 'https://ad34.asmrc.org/'),
  ('ad4809b3-48bc-42c3-9ebc-ea898543b188', 'assembly.ca.gov/assemblymembers/58, read 2026-12-22 (CA_0763)', '(916) 319-2058', 'https://a58.asmdc.org/'),
  ('38ea7bfa-2b1c-4248-a293-a400644de878', 'assembly.ca.gov/assemblymembers/03, read 2026-12-22 (CA_0763)', '(916) 319-2003', 'https://ad03.asmrc.org/'),
  ('fbf60a79-0f60-43c3-93d3-83b5e01e900c', 'assembly.ca.gov/assemblymembers/36, read 2026-12-22 (CA_0763)', '(916) 319-2036', 'https://obeso-martinez.asmdc.org/'),
  ('84ff1de0-3b92-45dc-a49b-e6c17af01495', 'assembly.ca.gov/assemblymembers/12, read 2026-12-22 (CA_0763)', '(916) 319-2012', 'https://a12.asmdc.org/'),
  ('2bdba609-e28d-43c2-9d18-f9c9292f7cc6', 'assembly.ca.gov/assemblymembers/47, read 2026-12-22 (CA_0763)', '(916) 319-2047', 'https://a47.asmdc.org/'),
  ('cb39159d-d293-41c7-a1ac-a379c39de3c4', 'assembly.ca.gov/assemblymembers/66, read 2026-12-22 (CA_0763)', '(916) 319-2066', 'https://a66.asmdc.org/'),
  ('16e44d2d-83b5-424d-bcbd-d1544899a33e', 'assembly.ca.gov/assemblymembers/70, read 2026-12-22 (CA_0763)', '(916) 319-2070', 'https://a70.asmdc.org/'),
  ('a1467b58-9cc8-4611-a03e-07defc1679bf', 'senate.ca.gov/senators, read 2026-12-22 (CA_0763)', '(916) 651-4034', 'https://sd34.senate.ca.gov/'),
  ('47b7df86-b8f1-406a-babd-003abd7d8787', 'senate.ca.gov/senators, read 2026-12-22 (CA_0763)', '(916) 651-4024', 'https://sd24.senate.ca.gov/'),
  ('afef17f9-221d-4f3d-98e9-084e233a6a13', 'senate.ca.gov/senators, read 2026-12-22 (CA_0763)', '(916) 651-4036', 'https://sd36.senate.ca.gov/'),
  ('ab26d178-4f69-4ffc-9485-ac03f87643e2', 'senate.ca.gov/senators, read 2026-12-22 (CA_0763)', '(916) 651-4002', 'https://sd02.senate.ca.gov/'),
  ('2326fe1b-923d-4e2f-9598-0c8a23528df8', 'senate.ca.gov/senators, read 2026-12-22 (CA_0763)', '(916) 651-4014', 'https://sd14.senate.ca.gov/'),
  ('6cc169ff-f305-4742-9aa2-94ed7935de02', 'senate.ca.gov/senators, read 2026-12-22 (CA_0763)', '(916) 651-4040', 'https://sd40.senate.ca.gov/'),
  ('cd54f7db-c118-40e5-ab80-afac68b16c94', 'senate.ca.gov/senators, read 2026-12-22 (CA_0763)', '(916) 651-4012', 'https://sr12.senate.ca.gov/'),
  ('3ce8b7fa-a703-45be-9e07-71b1a8ebfa8d', 'senate.ca.gov/senators, read 2026-12-22 (CA_0763)', '(916) 651-4026', 'https://sd26.senate.ca.gov/'),
  ('afb73624-a48b-4224-922a-1de864dfc653', 'senate.ca.gov/senators, read 2026-12-22 (CA_0763)', '(916) 651-4410', 'https://sd10.senate.ca.gov/');
CREATE TEMP TABLE _new_address (pid uuid, a1 text, a2 text, zip text, phone text) ON COMMIT DROP;
INSERT INTO _new_address VALUES
  ('804ca377-f124-4ece-84ee-ca2616372216', '1021 O Street', 'Suite 5340', '95814', '(916) 319-2035'),
  ('804ca377-f124-4ece-84ee-ca2616372216', '1430 Truxtun Avenue', 'Suite 803', '93301', '(661) 335-0302'),
  ('00a441bc-358d-41f7-802e-58442ccfcfe1', '1021 O Street', 'Suite 4110', '95814', '(916) 319-2031'),
  ('00a441bc-358d-41f7-802e-58442ccfcfe1', '2550 Mariposa Mall', 'Room 5031', '93721', '(559) 445-5532'),
  ('22854534-cb46-4a66-9d62-3df99c7a4b43', '1021 O Street', 'Suite 5630', '95814', '(916) 319-2065'),
  ('22854534-cb46-4a66-9d62-3df99c7a4b43', '879 West 190th Street', 'Suite 920', '90248', '(562) 252-0865'),
  ('24d28aaa-5420-482b-9a6f-58b5a99f207c', '1021 O Street', 'Suite 4350', '95814', '(916) 319-2027'),
  ('24d28aaa-5420-482b-9a6f-58b5a99f207c', '512 West 18th Street', '', '95340', '(209) 726-5465'),
  ('24d28aaa-5420-482b-9a6f-58b5a99f207c', '2550 Mariposa Mall', 'Suite 3088', '93721', '(559) 890-2705'),
  ('98b2d8bf-08fa-54f4-a70a-405505259804', '1021 O Street', 'Suite 4540', '95814', '(916) 319-2034'),
  ('98b2d8bf-08fa-54f4-a70a-405505259804', '41301 12th Street West', 'Suite F', '93551', '(661) 267-7636'),
  ('98b2d8bf-08fa-54f4-a70a-405505259804', '14955 Dale Evans Parkway', '', '92307', '(760) 539-1341'),
  ('ad4809b3-48bc-42c3-9ebc-ea898543b188', '1021 O Street', 'Suite 5110', '95814', '(916) 319-2058'),
  ('ad4809b3-48bc-42c3-9ebc-ea898543b188', '391 North Main Street', 'Suite 210', '92878', '(951) 371-6860'),
  ('38ea7bfa-2b1c-4248-a293-a400644de878', '1021 O Street', 'Suite 4240', '95814', '(916) 319-2003'),
  ('38ea7bfa-2b1c-4248-a293-a400644de878', '2060 Talbert Drive', 'Suite 110', '95928', '(530) 895-4217'),
  ('38ea7bfa-2b1c-4248-a293-a400644de878', '1130 Civic Center Boulevard', '1st Floor', '95993', '(530) 671-0303'),
  ('fbf60a79-0f60-43c3-93d3-83b5e01e900c', '1021 O Street', 'Suite 4330', '95814', '(916) 319-2036'),
  ('fbf60a79-0f60-43c3-93d3-83b5e01e900c', '81893 Dr. Carreon Boulevard', 'Suite 5', '92201', '(760) 347-2360'),
  ('fbf60a79-0f60-43c3-93d3-83b5e01e900c', '1101 Airport Road', 'Suite D', '92251', '(760) 355-8656'),
  ('84ff1de0-3b92-45dc-a49b-e6c17af01495', '1021 O Street', 'Suite 5310', '95814', '(916) 319-2012'),
  ('84ff1de0-3b92-45dc-a49b-e6c17af01495', '3501 Civic Center Drive', 'Room 412', '94903', '(415) 479-4920'),
  ('84ff1de0-3b92-45dc-a49b-e6c17af01495', '11 English Street', '', '94952', '(707) 576-2631'),
  ('84ff1de0-3b92-45dc-a49b-e6c17af01495', '50 D Street', 'Suite 301', '95404', '(707) 576-2631'),
  ('2bdba609-e28d-43c2-9d18-f9c9292f7cc6', '1021 O Street', 'Suite 4230', '95814', '(916) 319-2047'),
  ('2bdba609-e28d-43c2-9d18-f9c9292f7cc6', '41-608 Indian Trail Road', 'Suite D-1', '92270', '(760) 346-6342'),
  ('cb39159d-d293-41c7-a1ac-a379c39de3c4', '1021 O Street', 'Suite 5330', '95814', '(916) 319-2066'),
  ('cb39159d-d293-41c7-a1ac-a379c39de3c4', '3424 West Carson Street', 'Suite 450', '90503', '(310) 375-0691'),
  ('16e44d2d-83b5-424d-bcbd-d1544899a33e', '1021 O Street', 'Suite 4720', '95814', '(916) 319-2070'),
  ('16e44d2d-83b5-424d-bcbd-d1544899a33e', '14361 Beach Boulevard', 'Suite 211', '92683', '(714) 379-0970'),
  ('a1467b58-9cc8-4611-a03e-07defc1679bf', '1021 O Street', 'Suite 6610', '95814-4900', '(916) 651-4034'),
  ('a1467b58-9cc8-4611-a03e-07defc1679bf', '1000 East Santa Ana Boulevard', 'Suite 220B', '92701', '(714) 558-3785'),
  ('47b7df86-b8f1-406a-babd-003abd7d8787', '1021 O Street', 'Suite 7610', '95814-4900', '(916) 651-4024'),
  ('47b7df86-b8f1-406a-babd-003abd7d8787', '111 Penn Street', 'Suite 101', '90245', '(310) 414-8190'),
  ('afef17f9-221d-4f3d-98e9-084e233a6a13', '1021 O Street', 'Suite 6730', '95814-4900', '(916) 651-4036'),
  ('afef17f9-221d-4f3d-98e9-084e233a6a13', '301 Main Street', 'Suite 212', '92648', '(714) 374-4000'),
  ('ab26d178-4f69-4ffc-9485-ac03f87643e2', '1021 O Street', 'Suite 8630', '95814-4900', '(916) 651-4002'),
  ('ab26d178-4f69-4ffc-9485-ac03f87643e2', '3501 Civic Center Drive', 'Suite 425', '94903', '(415) 479-6612'),
  ('ab26d178-4f69-4ffc-9485-ac03f87643e2', '50 D Street', 'Suite 120A', '95404', '(707) 576-2771'),
  ('ab26d178-4f69-4ffc-9485-ac03f87643e2', '200 South School Street', 'Suite F', '95482', '(707) 468-8914'),
  ('ab26d178-4f69-4ffc-9485-ac03f87643e2', '1080 Mason Mall', 'Suite 4', '95531', '(707) 464-1255'),
  ('ab26d178-4f69-4ffc-9485-ac03f87643e2', '1036 5th Street', 'Suite D', '95501', '(707) 445-6508'),
  ('2326fe1b-923d-4e2f-9598-0c8a23528df8', '1021 O Street', 'Suite 7620', '95814-4900', '(916) 651-4014'),
  ('2326fe1b-923d-4e2f-9598-0c8a23528df8', '2550 Mariposa Mall', 'Suite 2016', '93721', '(559) 264-3070'),
  ('2326fe1b-923d-4e2f-9598-0c8a23528df8', '510 West Main Street', 'Suite E', '95340', '(209) 726-5495'),
  ('6cc169ff-f305-4742-9aa2-94ed7935de02', '1021 O Street', 'Suite 7110', '95814-4900', '(916) 651-4040'),
  ('6cc169ff-f305-4742-9aa2-94ed7935de02', '10650 Treena Street', 'Suite 110', '92131', '(858) 547-3818'),
  ('cd54f7db-c118-40e5-ab80-afac68b16c94', '1021 O Street', 'Suite 7150', '95814-4900', '(916) 651-4012'),
  ('cd54f7db-c118-40e5-ab80-afac68b16c94', '5701 Truxtun Avenue', 'Suite 150', '93309', '(661) 323-0443'),
  ('cd54f7db-c118-40e5-ab80-afac68b16c94', '567 West Shaw Avenue', 'Suite A-3', '93704', '(559) 243-8580'),
  ('3ce8b7fa-a703-45be-9e07-71b1a8ebfa8d', '1021 O Street', 'Suite 7530', '95814-4900', '(916) 651-4026'),
  ('3ce8b7fa-a703-45be-9e07-71b1a8ebfa8d', '1808 West Sunset Boulevard', '', '90026', '(213) 483-9300'),
  ('afb73624-a48b-4224-922a-1de864dfc653', '1021 O Street', 'Suite 8530', '95814-4900', '(916) 651-4410'),
  ('afb73624-a48b-4224-922a-1de864dfc653', '39510 Paseo Padre Parkway', 'Suite 280', '94538', '(510) 794-3900');
CREATE TEMP TABLE _drop (kind text, id uuid, pid uuid) ON COMMIT DROP;
INSERT INTO _drop VALUES
  ('contact', 'd6420a68-82a7-4b8a-93f9-cc211c3f0787', '0379cbef-05d8-4fd7-ba51-92b7661a4bbc'),
  ('contact', '98081177-9518-4693-b84f-0e5d898b71a8', '0379cbef-05d8-4fd7-ba51-92b7661a4bbc'),
  ('contact', 'a48061d7-3f9b-4da0-8e33-abf7375f90c8', '1e29ce86-9e02-4079-b50d-bb0d039613a2'),
  ('contact', '1bd37d90-ec48-4801-92c2-8ab9e504eea7', '21c9e711-fb18-4afb-884f-08acd2b598ba'),
  ('contact', 'c29d1793-e65e-4c9a-be52-1f16334dc618', '21c9e711-fb18-4afb-884f-08acd2b598ba'),
  ('contact', 'eea8516d-a5fb-48b6-8afb-c936598fb9de', '5ad32852-789e-4013-995b-6f0aa6a5a5d4'),
  ('contact', '7abde393-4737-4ef9-b1fe-f6fb703fe264', '6133e73c-4c33-4cfc-9fd3-de1382729f42'),
  ('contact', '93b2b44e-2bcf-4af8-923b-742778ad005a', '725d4081-e820-4064-83dc-3f8470bd7c2b'),
  ('contact', 'ff1a2806-35ee-4ca2-904e-cddfe460b2a9', '7db82a3d-5aa2-4150-996e-b170b50b47fe'),
  ('contact', '9f28309c-14bf-4319-a2c2-9bcd5dfb86b2', '97285c92-b664-4687-a1e4-6d88cf9c7fe4'),
  ('contact', '3a3d0e58-cf68-431d-925c-b658bcd6ace0', 'e8bdd8a7-a1b2-43e3-afd4-df975980819e'),
  ('contact', '72d59543-beb1-4e80-9f38-3841d448c76a', 'ea803096-927f-41fe-98e1-deab56291810'),
  ('address', 'aefb9dc4-1b7e-406b-9044-47746d9ab8aa', '0379cbef-05d8-4fd7-ba51-92b7661a4bbc'),
  ('address', '942c6d51-29df-47cf-b55d-1a0ff5690451', '0379cbef-05d8-4fd7-ba51-92b7661a4bbc'),
  ('address', 'b38f98f9-9bf3-4191-9f51-51683b5538dd', '21c9e711-fb18-4afb-884f-08acd2b598ba'),
  ('address', '82f78085-fd34-48ca-8f58-c55854f3a9b5', '863ef272-ea35-482b-aee2-447c06bd469d'),
  ('address', '9d274ecf-5e2f-4fc5-9543-b26902b9dd95', '863ef272-ea35-482b-aee2-447c06bd469d');
CREATE TEMP TABLE _clear (pid uuid) ON COMMIT DROP;
INSERT INTO _clear VALUES ('0379cbef-05d8-4fd7-ba51-92b7661a4bbc'), ('21c9e711-fb18-4afb-884f-08acd2b598ba'), ('863ef272-ea35-482b-aee2-447c06bd469d');

DO $$
DECLARE n int;
BEGIN
  SELECT count(DISTINCT h.politician_id) INTO n FROM _new_contact c
    JOIN essentials.office_current_holder h ON h.politician_id = c.pid
    JOIN essentials.offices o ON o.id = h.office_id JOIN essentials.districts d ON d.id = o.district_id
   WHERE lower(d.state) = 'ca' AND d.district_type IN ('STATE_LOWER', 'STATE_UPPER')
     AND NOT EXISTS (SELECT 1 FROM essentials.politician_contacts x WHERE x.politician_id = c.pid)
     AND NOT EXISTS (SELECT 1 FROM essentials.addresses x WHERE x.politician_id = c.pid);
  IF n <> 21 THEN RAISE EXCEPTION 'CA_0763 P1: % of 21 legislators are seated with no contact or address yet', n; END IF;
  SELECT count(*) INTO n FROM essentials.office_current_holder WHERE politician_id IN (SELECT pid FROM _drop UNION SELECT pid FROM _clear);
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0763 P2: % person/people losing office details still hold a seat', n; END IF;

  DELETE FROM essentials.politician_contacts c USING _drop d WHERE d.kind = 'contact' AND c.id = d.id AND c.politician_id = d.pid;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 12 THEN RAISE EXCEPTION 'CA_0763: deleted % contacts, expected 12', n; END IF;
  DELETE FROM essentials.addresses a USING _drop d WHERE d.kind = 'address' AND a.id = d.id AND a.politician_id = d.pid;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 5 THEN RAISE EXCEPTION 'CA_0763: deleted % addresses, expected 5', n; END IF;
  UPDATE essentials.politicians SET urls = NULL, email_addresses = NULL, web_form_url = NULL WHERE id IN (SELECT pid FROM _clear);
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 3 THEN RAISE EXCEPTION 'CA_0763: cleared % people, expected 3', n; END IF;
END $$;

INSERT INTO essentials.politician_contacts (id, politician_id, source, email, phone, fax, contact_type, website_url, contact_synced_at)
SELECT gen_random_uuid(), pid, src, NULL, phone, NULL, 'office', web, now() FROM _new_contact;
INSERT INTO essentials.addresses (politician_id, address1, address2, address3, state, postal_code, phone1, phone2)
SELECT pid, a1, a2, '', 'CA', zip, phone, '' FROM _new_address;

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM essentials.politician_contacts WHERE source LIKE '%(CA_0763)' AND phone <> '' AND website_url LIKE 'https://%';
  IF n <> 21 THEN RAISE EXCEPTION 'CA_0763 V1: % contact rows, expected 21', n; END IF;
  SELECT count(*) INTO n FROM essentials.addresses WHERE politician_id IN (SELECT pid FROM _new_contact);
  IF n <> 54 THEN RAISE EXCEPTION 'CA_0763 V2: % addresses, expected 54', n; END IF;
  RAISE NOTICE 'CA_0763: 21 contacts and 54 addresses added; 12 contacts and 5 addresses removed; 3 people cleared';
END $$;

COMMIT;
