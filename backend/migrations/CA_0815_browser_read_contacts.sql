-- CA_0815 — Office contact details for 49 officials whose sites had to be opened in a browser.
--
-- SOURCES, READ 2026-12-28 in a browser window: the page in each row's source, which names the person in the seat.
-- LEFT EMPTY because the page does not give it, or only through a form or an unlabelled link: phone or email where NULL.
--   Geraldine Davis-Duzick: the page prints 'gdavisdzuick@', which misspells her name, so it is not stored.
--   Cynthia Arvizo: the printed address is stored; the link behind it still points at her predecessor.
--   Heather Moraitis: the number is the page's Office Contact, answered by her commission assistant.
--   Hawaii: the pages print no zip code.
--
-- DELETES (prior value, read 2026-12-28): John Taylor (c7490e09-0985-4e97-9a30-71afd6b8867c) left Iron County School
--   District 1 to Ryan Paul and holds no seat:
--   politician_contacts 8cecab44-cd7d-4d63-9084-3d70313c67f9  office, (435) 586-2804, John.taylor@ironmail.org,
--   source ut-school-iron, contact_synced_at 2026-05-28T22:46:11.999Z
-- @profile-decision: no-newcomer — fills in contact details for people already seated
-- ROLLBACK: delete the contacts whose source ends '(CA_0815)' and the addresses of the same people, and undo the extra step below.

BEGIN;

CREATE TEMP TABLE _c (pid uuid, nm text, src text, phone text, email text, web text) ON COMMIT DROP;
INSERT INTO _c VALUES
  ('0c97b78f-a2fb-5543-bf19-99f5d24d4a62', 'Micah P.K. Aiu', 'www.capitol.hawaii.gov/legislature/legislators.aspx, read 2026-12-28 (CA_0815)', '(808) 586-9470', 'repaiu@capitol.hawaii.gov', 'https://www.capitol.hawaii.gov/legislature/memberpage.aspx?member=248&year=2027'),
  ('53eac1f3-33d3-5019-85ee-fecdcea376c5', 'Pā‘ele Kiakona', 'www.capitol.hawaii.gov/legislature/legislators.aspx, read 2026-12-28 (CA_0815)', '(808) 586-6160', 'repkiakona@capitol.hawaii.gov', 'https://www.capitol.hawaii.gov/legislature/memberpage.aspx?member=319&year=2027'),
  ('bc16a641-0cb4-599a-b3ef-66feee7f3ba9', 'Bob McDermott', 'www.capitol.hawaii.gov/legislature/legislators.aspx, read 2026-12-28 (CA_0815)', '(808) 586-6360', 'senmcdermott@capitol.hawaii.gov', 'https://www.capitol.hawaii.gov/legislature/memberpage.aspx?member=91&year=2027'),
  ('44a8f7f3-03e9-5dbe-9d41-85c98f76499f', 'Tricia M.K.L. Nakamatsu', 'www.capitol.hawaii.gov/legislature/legislators.aspx, read 2026-12-28 (CA_0815)', '(808) 586-6130', 'sennakamatsu@capitol.hawaii.gov', 'https://www.capitol.hawaii.gov/legislature/memberpage.aspx?member=320&year=2027'),
  ('8dbffbe4-f716-5081-8b0a-1ad8ca7c3eeb', 'Corey Rosenlee', 'www.capitol.hawaii.gov/legislature/legislators.aspx, read 2026-12-28 (CA_0815)', '(808) 586-8490', 'reprosenlee@capitol.hawaii.gov', 'https://www.capitol.hawaii.gov/legislature/memberpage.aspx?member=317&year=2027'),
  ('31deb169-0c74-546e-90cd-247087bd1e2d', 'Ian M. Ross', 'www.capitol.hawaii.gov/legislature/legislators.aspx, read 2026-12-28 (CA_0815)', '(808) 586-9425', 'repross@capitol.hawaii.gov', 'https://www.capitol.hawaii.gov/legislature/memberpage.aspx?member=316&year=2027'),
  ('d39cb33d-e229-41a8-8d4b-d55f98a1e000', 'Jackson D. Sayama', 'www.capitol.hawaii.gov/legislature/legislators.aspx, read 2026-12-28 (CA_0815)', '(808) 586-6250', 'sensayama@capitol.hawaii.gov', 'https://www.capitol.hawaii.gov/legislature/memberpage.aspx?member=120&year=2027'),
  ('cce4f011-9af7-54f8-8fa2-97ba0e09fd74', 'Derek Turbin', 'www.capitol.hawaii.gov/legislature/legislators.aspx, read 2026-12-28 (CA_0815)', '(808) 586-6900', 'repturbin@capitol.hawaii.gov', 'https://www.capitol.hawaii.gov/legislature/memberpage.aspx?member=315&year=2027'),
  ('2d99fcbc-8ce8-5273-960c-5a6e4f071c02', 'James Wataru', 'www.capitol.hawaii.gov/legislature/legislators.aspx, read 2026-12-28 (CA_0815)', '(808) 586-6420', 'repwataru@capitol.hawaii.gov', 'https://www.capitol.hawaii.gov/legislature/memberpage.aspx?member=318&year=2027'),
  ('9cacca58-d29a-42ef-92a1-027af917fcf7', 'Jeannine Wisnosky Stehlin', 'www.culvercity.gov/City-Hall/City-Council, read 2026-12-28 (CA_0815)', '(310) 253-6000', 'Jeannine.Wisnosky.Stehlin@culvercity.gov', 'https://www.culvercity.gov/City-Hall/City-Council/Council-Member-Jeannine-Wisnosky-Stehlin'),
  ('d7f9fd1e-00dc-45b2-9e9d-a3ff6d7a7788', 'Ying Min Li', 'www.fremont.gov/government/mayor-city-council, read 2026-12-28 (CA_0815)', '(510) 284-4007', 'yli@fremont.gov', 'https://www.fremont.gov/government/mayor-city-council'),
  ('67b41cba-1524-49a1-a8b5-91624b5bbbee', 'Felipe Ortiz', 'www.indio.org/departments/city-council/meet-your-representatives, read 2026-12-28 (CA_0815)', '(760) 574-0306', NULL, 'https://www.indio.org/departments/city-council/meet-your-representatives'),
  ('27b019ff-125a-473c-9a64-40233ce81968', 'Evan Trubee', 'www.palmdesert.gov/government/city-council, read 2026-12-28 (CA_0815)', '(760) 776-6311', 'cityhall@palmdesert.gov', 'https://www.palmdesert.gov/government/city-council'),
  ('c70d6462-0dbc-467f-b56b-9b341a845c70', 'John Greenwood', 'www.palmdesert.gov/government/city-council, read 2026-12-28 (CA_0815)', '(760) 346-0611', 'cityhall@palmdesert.gov', 'https://www.palmdesert.gov/government/city-council'),
  ('337e1dc2-83e6-4f3e-82b6-0d94fbc45f33', 'Heather Moraitis', 'www.fortlauderdale.gov/Government/City-Commission/Commissioner-Heather-Moraitis-District-1, read 2026-12-28 (CA_0815)', '(954) 828-5033', NULL, 'https://www.fortlauderdale.gov/Government/City-Commission/Commissioner-Heather-Moraitis-District-1'),
  ('8d295b45-7e0d-4b0c-bc5a-112eea7fb26b', 'Esmeralda Villeda', 'www.cityofnorthlasvegas.com/our-city/city-council/ward-1, read 2026-12-28 (CA_0815)', '(702) 633-1011', NULL, 'https://www.cityofnorthlasvegas.com/our-city/city-council/ward-1'),
  ('6ba5b899-561b-44bd-a127-c308801438c3', 'Kathleen Marshall', 'www.reno.gov/government/city-council/index.php, read 2026-12-28 (CA_0815)', NULL, NULL, 'https://www.reno.gov/government/city-council/index.php'),
  ('f902aef2-ce79-47d8-83ac-5b3a95e7b510', 'Matthew Johnson', 'www.reno.gov/government/city-council/index.php, read 2026-12-28 (CA_0815)', NULL, NULL, 'https://www.reno.gov/government/city-council/index.php'),
  ('83f3170e-6573-4edb-8bcb-30de36bf664d', 'Jaclyn Fries', 'www.indy.gov/activity/councilor-jaclyn-fries, read 2026-12-28 (CA_0815)', '(317) 223-9152', 'jaclyn.fries@indy.gov', 'https://www.indy.gov/activity/councilor-jaclyn-fries'),
  ('b850d1d7-d65f-4fdb-8b8d-7e5d1725e60f', 'Ken Pfalzgraf', 'www.aadusd.k12.ca.us/board-of-education/board-members, read 2026-12-28 (CA_0815)', NULL, 'kpfalzgraf@aadusd.k12.ca.us', 'https://www.aadusd.k12.ca.us/board-of-education/board-members'),
  ('43f6c9a9-2da0-4a2c-9286-d32fa431d337', 'Michael E. Hammett', 'www.aadusd.k12.ca.us/board-of-education/board-members, read 2026-12-28 (CA_0815)', NULL, 'mhammett@aadusd.k12.ca.us', 'https://www.aadusd.k12.ca.us/board-of-education/board-members'),
  ('b345335d-4598-45c1-baf7-138c5b566523', 'Geraldine Rose Davis-Duzick', 'www.aadusd.k12.ca.us/board-of-education/board-members, read 2026-12-28 (CA_0815)', NULL, NULL, 'https://www.aadusd.k12.ca.us/board-of-education/board-members'),
  ('90e664b0-9497-46b2-a3eb-e52c468aeecf', 'Ben Berk', 'www.avdistrict.org/about/board-of-trustees, read 2026-12-28 (CA_0815)', NULL, 'bberk@avhsd.org', 'https://www.avdistrict.org/about/board-of-trustees'),
  ('ca5f5d74-ff41-479f-a0b5-bfe7ee70b98a', 'Cynthia Arvizo', 'www.azusa.org/board-of-education, read 2026-12-28 (CA_0815)', NULL, 'carvizo@azusa.org', 'https://www.azusa.org/board-of-education'),
  ('016a5594-e879-44ab-8316-07f00c1d3f9b', 'John Paul Drayer', 'www.busd.k12.ca.us/governance/boardofeducation, read 2026-12-28 (CA_0815)', NULL, 'johnpauldrayer@busd.k12.ca.us', 'https://www.busd.k12.ca.us/governance/boardofeducation'),
  ('c7fb212d-50f3-49e0-85b2-7dbabe9fc35d', 'George Michel Saikali', 'www.burbankusd.org/board-of-education/board-members, read 2026-12-28 (CA_0815)', NULL, 'georgesaikali@burbankusd.org', 'https://www.burbankusd.org/board-of-education/board-members'),
  ('f457c761-6b94-4d43-9f96-55ea5f733b16', 'Rosemary T. Morrison', 'www.burbankusd.org/board-of-education/board-members, read 2026-12-28 (CA_0815)', NULL, 'rosemarymorrison@burbankusd.org', 'https://www.burbankusd.org/board-of-education/board-members'),
  ('a1c301cf-475d-4f5f-b186-6628fc81f307', 'Yaquelin "Ms. Yaquie" Amador', 'www.hawthornesd.org/board/members, read 2026-12-28 (CA_0815)', NULL, NULL, 'https://www.hawthornesd.org/board/members'),
  ('e5979209-7f0c-4614-86ea-c4274ad9320b', 'Ryan Paul', 'www.irondistrict.org/page/board-members, read 2026-12-28 (CA_0815)', NULL, 'Ryan.Paul@ironmail.org', 'https://www.irondistrict.org/page/board-members'),
  ('c21be6a9-37c0-419d-9fc9-18b41bd4514b', 'Ana Laura Quiles', 'www.keppelunion.org/page/board-of-trustees, read 2026-12-28 (CA_0815)', NULL, NULL, 'https://www.keppelunion.org/page/board-of-trustees'),
  ('c8730086-8ef0-586d-9b72-4c0a791edf3c', 'Blanca Nava', 'www.keppelunion.org/page/board-of-trustees, read 2026-12-28 (CA_0815)', NULL, NULL, 'https://www.keppelunion.org/page/board-of-trustees'),
  ('e1b27b2b-f039-5e7c-b2b1-9668e37963e7', 'Alma Rodriguez', 'www.keppelunion.org/page/board-of-trustees, read 2026-12-28 (CA_0815)', NULL, NULL, 'https://www.keppelunion.org/page/board-of-trustees'),
  ('58cb4afb-4ad1-4b21-b789-c62f25cd7c4f', 'Coral Edwardsen', 'www.lvusd.org/board-of-education/about-the-board, read 2026-12-28 (CA_0815)', NULL, 'cedwardsen@lvusd.org', 'https://www.lvusd.org/board-of-education/about-the-board'),
  ('d8723307-1b48-4256-8171-be31b292adfd', 'Varun "Sunny" Tamrakar', 'www.lawndalesd.net/board/lesd-board-of-trustees, read 2026-12-28 (CA_0815)', NULL, NULL, 'https://www.lawndalesd.net/board/lesd-board-of-trustees'),
  ('fd4f1125-65f1-44cb-82bf-34b00c86e776', 'Jaime Vaca', 'www.lennox.k12.ca.us/board/board-of-trustees, read 2026-12-28 (CA_0815)', NULL, NULL, 'https://www.lennox.k12.ca.us/board/board-of-trustees'),
  ('70814856-4008-4a95-bb4c-73df4fb17e2c', 'José Luis Becerra', 'www.lennox.k12.ca.us/board/board-of-trustees, read 2026-12-28 (CA_0815)', NULL, NULL, 'https://www.lennox.k12.ca.us/board/board-of-trustees'),
  ('a860da23-8a7e-4dab-932c-1a4a58bc0ee9', 'Anthony Armendarez', 'www.nlmusd.org/about/board-of-education, read 2026-12-28 (CA_0815)', NULL, 'marmendarez@nlmusd.org', 'https://www.nlmusd.org/about/board-of-education'),
  ('02e76657-fd42-438d-80b3-583ebd5a54dd', 'Malaika Ware', 'www.nlmusd.org/about/board-of-education, read 2026-12-28 (CA_0815)', NULL, 'mware@nlmusd.org', 'https://www.nlmusd.org/about/board-of-education'),
  ('b3878eff-8a74-4b63-b945-5970c668da7d', 'Mark Copland', 'www.nlmusd.org/about/board-of-education, read 2026-12-28 (CA_0815)', NULL, 'mcopland@nlmusd.org', 'https://www.nlmusd.org/about/board-of-education'),
  ('c2bd1ea5-7b05-4f71-834d-df4ba87b8174', 'Yesenia Cuarenta', 'www.paramountusd.com/board/board-of-education/yesenia-cuarenta-president, read 2026-12-28 (CA_0815)', NULL, 'YCuarenta@paramount.k12.ca.us', 'https://www.paramountusd.com/board/board-of-education/yesenia-cuarenta-president'),
  ('07b9a2d0-4202-4d27-ad22-465bf2c1fe95', 'Tricia Bass-Riedel', 'www.paramountusd.com/board/board-of-education/tricia-bass-riedel-vice-president-clerk, read 2026-12-28 (CA_0815)', NULL, 'LBass-Riedel@paramount.k12.ca.us', 'https://www.paramountusd.com/board/board-of-education/tricia-bass-riedel-vice-president-clerk'),
  ('36460189-7e2c-411f-b6fd-81287a04971b', 'Sonia Olmos', 'www.paramountusd.com/board/board-of-education/sonia-de-leon-board-member, read 2026-12-28 (CA_0815)', NULL, 'SOlmos@paramount.k12.ca.us', 'https://www.paramountusd.com/board/board-of-education/sonia-de-leon-board-member'),
  ('5eb63ff4-d2e7-405e-88c3-c00f4af8defc', 'Felita Kealing', 'www.pusd.us/about/board-of-education/board-members/district1, read 2026-12-28 (CA_0815)', NULL, NULL, 'https://www.pusd.us/about/board-of-education/board-members/district1'),
  ('3ef586ff-14c8-4875-9258-fd3fe4e85498', 'Cynthia Torres', 'www.pusd.us/about/board-of-education/board-members/district7, read 2026-12-28 (CA_0815)', NULL, NULL, 'https://www.pusd.us/about/board-of-education/board-members/district7'),
  ('0904f90a-3b39-4c0f-be6a-39b896c332e8', 'Jennifer Mak', 'www.tusd.org/about/boe, read 2026-12-28 (CA_0815)', NULL, NULL, 'https://www.tusd.org/about/boe'),
  ('be3732b7-f9d3-4547-aa51-52629d912357', 'Nathalie M. Rosen', 'www.mbusd.org/page/members, read 2026-12-28 (CA_0815)', NULL, 'nrosen@mbusd.org', 'https://www.mbusd.org/page/members'),
  ('e7bafee9-7ca8-484f-be51-6c93eb04c3da', 'David Cienfuegos', 'www.bhusd.org/school-district-beverly-hills-unified-/board-of-education/board-of-education-overview, read 2026-12-28 (CA_0815)', NULL, NULL, 'https://www.bhusd.org/school-district-beverly-hills-unified-/board-of-education/board-of-education-overview'),
  ('1fc42d4a-7313-4c01-a6a6-d0d78d2f745f', 'Krista Carson Elhai', 'www.cusd.claremont.edu/o/cusd/page/cusd-board-of-education, read 2026-12-28 (CA_0815)', NULL, NULL, 'https://www.cusd.claremont.edu/o/cusd/page/cusd-board-of-education'),
  ('482a6c4f-03af-4bae-ba97-305730a7a21b', 'Valerie Rountree', 'www.cusd.claremont.edu/o/cusd/page/cusd-board-of-education, read 2026-12-28 (CA_0815)', NULL, NULL, 'https://www.cusd.claremont.edu/o/cusd/page/cusd-board-of-education');
CREATE TEMP TABLE _a (pid uuid, a1 text, a2 text, st text, zip text, phone text) ON COMMIT DROP;
INSERT INTO _a VALUES
  ('0c97b78f-a2fb-5543-bf19-99f5d24d4a62', '415 South Beretania St.', 'Hawaii State Capitol, Room 326', 'HI', '', '(808) 586-9470'),
  ('53eac1f3-33d3-5019-85ee-fecdcea376c5', '415 South Beretania St.', 'Hawaii State Capitol, Room 317', 'HI', '', '(808) 586-6160'),
  ('bc16a641-0cb4-599a-b3ef-66feee7f3ba9', '415 South Beretania St.', 'Hawaii State Capitol, Room 217', 'HI', '', '(808) 586-6360'),
  ('44a8f7f3-03e9-5dbe-9d41-85c98f76499f', '415 South Beretania St.', 'Hawaii State Capitol, Room 204', 'HI', '', '(808) 586-6130'),
  ('8dbffbe4-f716-5081-8b0a-1ad8ca7c3eeb', '415 South Beretania St.', 'Hawaii State Capitol, Room 305', 'HI', '', '(808) 586-8490'),
  ('31deb169-0c74-546e-90cd-247087bd1e2d', '415 South Beretania St.', 'Hawaii State Capitol, Room 318', 'HI', '', '(808) 586-9425'),
  ('d39cb33d-e229-41a8-8d4b-d55f98a1e000', '415 South Beretania St.', 'Hawaii State Capitol, Room 231', 'HI', '', '(808) 586-6250'),
  ('cce4f011-9af7-54f8-8fa2-97ba0e09fd74', '415 South Beretania St.', 'Hawaii State Capitol, Room 304', 'HI', '', '(808) 586-6900'),
  ('2d99fcbc-8ce8-5273-960c-5a6e4f071c02', '415 South Beretania St.', 'Hawaii State Capitol, Room 319', 'HI', '', '(808) 586-6420'),
  ('8d295b45-7e0d-4b0c-bc5a-112eea7fb26b', '2250 Las Vegas Blvd. North', 'Suite 910', 'NV', '89030', '(702) 633-1011'),
  ('83f3170e-6573-4edb-8bcb-30de36bf664d', '200 E. Washington St.', 'City-County Building, Suite T-441', 'IN', '46204', '(317) 223-9152');

DO $$
DECLARE n int;
BEGIN
  SELECT count(DISTINCT c.pid) INTO n FROM _c c
    JOIN essentials.politicians p ON p.id = c.pid AND p.full_name = c.nm
    JOIN essentials.office_current_holder h ON h.politician_id = c.pid
    JOIN essentials.offices o ON o.id = h.office_id JOIN essentials.districts d ON d.id = o.district_id
   WHERE lower(d.state) IN ('hi','ca','nv','fl','in','ut')
     AND NOT EXISTS (SELECT 1 FROM essentials.politician_contacts x WHERE x.politician_id = c.pid)
     AND NOT EXISTS (SELECT 1 FROM essentials.addresses x WHERE x.politician_id = c.pid);
  IF n <> 49 THEN RAISE EXCEPTION 'CA_0815 P1: % of 49 people are seated under this name with no contact or address yet', n; END IF;
END $$;

INSERT INTO essentials.politician_contacts (id, politician_id, source, email, phone, fax, contact_type, website_url, contact_synced_at)
SELECT gen_random_uuid(), pid, src, email, phone, NULL, 'office', web, now() FROM _c;
INSERT INTO essentials.addresses (politician_id, address1, address2, address3, state, postal_code, phone1, phone2)
SELECT pid, a1, a2, '', st, zip, phone, '' FROM _a;

DO $$
DECLARE n int;
BEGIN
  SELECT count(politician_id) INTO n FROM essentials.office_current_holder WHERE politician_id = 'c7490e09-0985-4e97-9a30-71afd6b8867c';
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0815 P2: John Taylor still holds a seat'; END IF;
  DELETE FROM essentials.politician_contacts WHERE id = '8cecab44-cd7d-4d63-9084-3d70313c67f9' AND politician_id = 'c7490e09-0985-4e97-9a30-71afd6b8867c' AND email = 'John.taylor@ironmail.org';
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0815: deleted % contacts, expected 1', n; END IF;
END $$;

DO $$
DECLARE n int; ph int; em int; wb int;
BEGIN
  SELECT count(*), count(phone), count(email), count(website_url) INTO n, ph, em, wb FROM essentials.politician_contacts WHERE source LIKE '%(CA_0815)';
  IF (n, ph, em, wb) IS DISTINCT FROM (49, 17, 30, 49) THEN RAISE EXCEPTION 'CA_0815 V1: % contacts, % phones, % emails, % pages; expected 49, 17, 30, 49', n, ph, em, wb; END IF;
  SELECT count(*) INTO n FROM essentials.addresses WHERE politician_id IN (SELECT pid FROM _c);
  IF n <> 11 THEN RAISE EXCEPTION 'CA_0815 V2: % addresses, expected 11', n; END IF;
  RAISE NOTICE 'CA_0815: 49 contacts and 11 addresses added';
END $$;

COMMIT;
