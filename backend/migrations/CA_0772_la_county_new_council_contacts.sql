-- CA_0772 — Los Angeles County cities: office contact details for 35 officials seated by CA_0769, and remove the city email
-- addresses and pages that five departed members no longer have. Approved by Chris Andrews 2026-12-22.
--
-- SOURCES: each city's own website, read 2026-12-22. Every phone and email below was found again in the saved page by script.
--   Many phones are the city's general or council-office number, because the city publishes no other.
-- LEFT OUT ON PURPOSE
--   * Maritza Cruz's email: Maywood prints it as "martiza.cruz@…", which looks like a misspelling.
--   * Jacky Elizalde's email: Pomona's link still goes to the previous member.
--   * A cell number Downey prints for Carrie Uva.
--   * Diamond Bar (Torres, Mao): no member page yet. Santa Monica (Oelsen): the site refused our reader.
--
-- DELETES politician_contacts (prior values), office rows of departed members:
--   {"full_name": "Arleen B. Rojas", "id": "f9a50ef4-716d-4b87-9e84-fe05b14e92fc", "politician_id": "258b185a-5b28-45a0-9e7f-a05a58080197", "source": "civicpatch:928579c0", "email": "arojas@carsonca.gov", "phone": "(310) 952-1700", "contact_type": "office", "website_url": "https://carsonca.gov/government/elected_officials/district_4.php", "contact_synced_at": "2025-07-18T21:09:36.000Z"}
--   {"full_name": "Claudia M. Frometa", "id": "518b609b-3ed6-4303-85f2-d5ecb809b451", "politician_id": "4967617f-5919-4816-8661-a675f05e8b66", "source": "civicpatch:928579c0", "email": "cfrometa@downeyca.org", "phone": "(562) 904-7274", "contact_type": "office", "website_url": "https://www.downeyca.org/our-city/mayor-city-council/claudia-m-frometa-of-district-4", "contact_synced_at": "2025-07-18T20:08:18.000Z"}
--   {"full_name": "Victor Preciado", "id": "ed047d2a-1ef2-44c9-9618-f41f72f68dd1", "politician_id": "56cecf7c-6de0-440f-b8e2-34945ec52333", "source": "civicpatch:928579c0", "email": "Victor.Preciado@pomonaca.gov", "phone": "(909) 630-3125", "contact_type": "office", "website_url": "https://www.pomonaca.gov/government/mayor-city-council/councilmember-victor-preciado", "contact_synced_at": "2025-07-17T19:19:34.000Z"}
--   {"full_name": "Andrea Alarcón", "id": "58346664-81c0-4515-bf38-2d292185b6b2", "politician_id": "579fb5f2-2313-4423-a412-b4ae101c6e8e", "source": "civicpatch:928579c0", "email": "aalarcon@cityofpalmdaleca.gov", "contact_type": "office", "website_url": "https://cityofpalmdale.org/308/Councilmember-Andrea-Alarcon", "contact_synced_at": "2025-07-17T18:51:29.000Z"}
-- OVERWRITES politicians.email_addresses and urls with NULL (each held exactly one value):
--   4967617f-5919-4816-8661-a675f05e8b66 Claudia M. Frometa: cfrometa@downeyca.org | https://www.downeyca.org/our-city/mayor-city-council/claudia-m-frometa-of-district-4
--   3ed36508-9ae9-41af-aaba-e5e39bb87aa7 Jennifer Perez: jperez@norwalkca.gov | https://www.norwalk.org/government/mayor_and_city_council/perez.php
--   1bb5c062-9b9d-44de-820b-c3efe0d08222 Tony Wu: tony.wu@westcovina.org | https://www.westcovina.gov/directory.aspx?eid=38
--   56cecf7c-6de0-440f-b8e2-34945ec52333 Victor Preciado: victor.preciado@pomonaca.gov | https://www.pomonaca.gov/government/mayor-city-council/councilmember-victor-preciado
--   579fb5f2-2313-4423-a412-b4ae101c6e8e Andrea Alarcón: aalarcon@cityofpalmdaleca.gov | https://www.cityofpalmdaleca.gov/308/Councilmember-Andrea-Alarcn
-- ROLLBACK: delete the politician_contacts rows whose source ends '(CA_0772)', then restore the values above.

BEGIN;

CREATE TEMP TABLE _new_contact (pid uuid, src text, email text, phone text, web text) ON COMMIT DROP;
INSERT INTO _new_contact VALUES
  ('d27c7d66-df34-402c-834f-a1447432e9b1', 'City of Alhambra website, read 2026-12-22 (CA_0772)', NULL, '(626) 570-5010', 'https://www.alhambraca.gov/321/Amy-J-Wong'),
  ('c2980484-af64-4de2-ad55-34342c600279', 'City of Alhambra website, read 2026-12-22 (CA_0772)', NULL, '(626) 570-5010', 'https://www.alhambraca.gov/337/Melissa-Michelson'),
  ('9eccba80-65c9-49a9-b3bd-fd45a629dfc1', 'City of Arcadia website, read 2026-12-22 (CA_0772)', 'srhee@ArcadiaCA.gov', '(626) 574-5403', 'https://www.arcadiaca.gov/government/city_council/council_member_steve_rhee.php'),
  ('3380cda8-97c9-45c5-9d88-42f9438df47f', 'City of Carson website, read 2026-12-22 (CA_0772)', 'jhollaway@carsonca.gov', '(310) 952-1700', 'https://carsonca.gov/government/elected_officials/district_4.php'),
  ('f7954692-0673-423b-b841-195519177bfd', 'City of Claremont website, read 2026-12-22 (CA_0772)', 'ajacobsen@claremontca.gov', '(909) 399-5444', 'https://www.claremontca.gov/Government/City-Council'),
  ('4ae37bb3-ca2b-4660-9986-aab1082bebf6', 'City of Commerce website, read 2026-12-22 (CA_0772)', NULL, '(323) 722-4805', 'https://www.commerceca.gov/m/directory/employee?eid=48'),
  ('6e369d21-8e8b-4bea-91db-b38abc756f33', 'City of Downey website, read 2026-12-22 (CA_0772)', 'cuva@downeyca.org', '(562) 904-7272', 'https://www.downeyca.org/our-city/mayor-city-council/claudia-m-frometa-of-district-4'),
  ('65bcfaeb-2fb5-4708-b5e7-b5a048bee1e9', 'City of El Segundo website, read 2026-12-22 (CA_0772)', 'jpickhaver@elsegundo.org', '(310) 524-2302', 'https://www.elsegundo.gov/our-city/city-council-elected-officials'),
  ('73e6d72a-0656-4812-a7a1-8a9fd81723e4', 'City of Glendora website, read 2026-12-22 (CA_0772)', 'tmerrick@cityofglendora.gov', '(626) 914-8200', 'https://www.cityofglendora.gov/City-Hall/City-Council/District-1-Teri-Merrick'),
  ('f13bda90-6742-4dfb-a13d-ddae1a14bf9f', 'City of Glendora website, read 2026-12-22 (CA_0772)', 'rmunoz@cityofglendora.gov', '(626) 914-8200', 'https://www.cityofglendora.gov/City-Hall/City-Council/District-4-Ralph-Munoz-IV'),
  ('bf64cb4b-82e2-482e-a56a-decb8be1957d', 'City of Hawaiian Gardens website, read 2026-12-22 (CA_0772)', NULL, '(562) 420-2641 ext. 201', 'https://www.hgcity.org/government/contact-councilmembers'),
  ('b9f3dcb2-fcfe-4bbd-84e9-6ead02c8694b', 'City of Hawaiian Gardens website, read 2026-12-22 (CA_0772)', NULL, '(562) 420-2641 ext. 201', 'https://www.hgcity.org/government/contact-councilmembers'),
  ('7f677cff-5408-4ef6-9535-42fbdfea6a1a', 'City of La Verne website, read 2026-12-22 (CA_0772)', NULL, '(909) 596-8726', 'https://www.laverneca.gov/m/directory/employee?eid=40'),
  ('dea19329-cdfb-4033-8a54-92e55844fc7a', 'City of Malibu website, read 2026-12-22 (CA_0772)', 'DSmith@malibucity.org', '(310) 456-2489', 'https://www.malibucity.org/m/directory/employee?eid=364'),
  ('f6a78c62-1d71-47ab-991f-63361a9cea16', 'City of Manhattan Beach website, read 2026-12-22 (CA_0772)', 'rmontgomery@manhattanbeach.gov', '(310) 802-5053', 'https://www.manhattanbeach.gov/city-hall/city-council'),
  ('f9815f61-1b8d-4d8c-9a6b-52641ead1cf3', 'City of Maywood website, read 2026-12-22 (CA_0772)', NULL, '(323) 562-5700', 'https://www.cityofmaywood.com/m/directory/employee?eid=10'),
  ('c4091b16-0c47-4dca-a5b2-6b7d4278baac', 'City of Montebello website, read 2026-12-22 (CA_0772)', NULL, NULL, 'https://www.montebelloca.gov/government/elected_officials/councilmember_torres'),
  ('43b017db-c806-41a1-af9c-a6bf6064db12', 'City of Monterey Park website, read 2026-12-22 (CA_0772)', NULL, '(626) 307-1359', 'https://www.montereypark.ca.gov/directory.aspx'),
  ('0a4a3325-e917-45fe-b5b0-9ac3eafef42d', 'City of Norwalk website, read 2026-12-22 (CA_0772)', NULL, '(562) 929-5700', 'https://www.norwalkca.gov/government/mayor_and_city_council/councilmember_legaspi.php'),
  ('d7012077-2295-401b-bff9-a68ae116c765', 'City of Palmdale website, read 2026-12-22 (CA_0772)', 'cgarcia@cityofpalmdaleca.gov', '(661) 267-5100', 'https://www.cityofpalmdaleca.gov/308/Councilmember-Cyndi-Garcia'),
  ('599cd2f1-c033-45bd-904a-30f68c813e8f', 'City of Palos Verdes Estates website, read 2026-12-22 (CA_0772)', 'msaroyan@pvestates.org', '(310) 378-0383', 'https://www.pvestates.org/government/city-council/councilmember-david-mcgowan'),
  ('d738d853-c111-4b8c-aad0-4c4ad5c787b8', 'City of Pomona website, read 2026-12-22 (CA_0772)', NULL, '(909) 620-2053', 'https://www.pomonaca.gov/government/mayor-city-council'),
  ('bb9791da-1c76-4a72-85ba-21a855c942c7', 'City of Rancho Palos Verdes website, read 2026-12-22 (CA_0772)', 'matthew.brach@rpvca.gov', '(310) 544-5200', 'https://www.rpvca.gov/citycouncil'),
  ('314ea246-9f9c-418e-bff9-80fde65228e0', 'City of Rancho Palos Verdes website, read 2026-12-22 (CA_0772)', 'David.Chura@rpvca.gov', '(310) 544-5200', 'https://www.rpvca.gov/citycouncil'),
  ('faf7b3f0-6e9e-4930-ba63-bfac25b14207', 'City of Rancho Palos Verdes website, read 2026-12-22 (CA_0772)', 'John.Cruikshank@rpvca.gov', '(310) 544-5200', 'https://www.rpvca.gov/citycouncil'),
  ('8a44e1c6-0f02-41c9-bdeb-a5bf261e7494', 'City of Rosemead website, read 2026-12-22 (CA_0772)', 'dlam@rosemeadca.gov', '(626) 569-2100', 'https://rosemeadca.gov/city_hall/city_council/index.php'),
  ('f00f0379-b2d2-46a9-b6d8-593e884516c7', 'City of San Marino website, read 2026-12-22 (CA_0772)', 'sboyle@SanMarinoCA.gov', '(626) 300-0705', 'https://www.sanmarinoca.gov/government/mayor___city_council_/index.php'),
  ('7b511cb7-0732-42c6-a2e8-883995189ace', 'City of Santa Clarita website, read 2026-12-22 (CA_0772)', 'bhaddoak@santaclarita.gov', '(661) 259-2489', 'https://santaclarita.gov/city-council/brett-haddoak/'),
  ('906a82d2-d0ff-4742-842f-041b3291111b', 'City of Santa Clarita website, read 2026-12-22 (CA_0772)', 'kdriscoll@santaclarita.gov', '(661) 259-2489', 'https://santaclarita.gov/city-council/kelvin-driscoll/'),
  ('c694eb36-ac62-4cd8-817d-60c333510a62', 'City of South El Monte website, read 2026-12-22 (CA_0772)', NULL, '(626) 579-6540 ext. 3217', 'https://www.cityofsouthelmonte.org/211/City-Council'),
  ('344e124f-fa81-4922-8b50-2b627d418866', 'City of South Gate website, read 2026-12-22 (CA_0772)', 'epelayo@sogate.org', '(323) 563-9543', 'https://www.cityofsouthgate.org/Government/City-Council/Meet-the-City-Council/Council-Member-Edgar-Pelayo'),
  ('7264adaf-bc00-46bc-ba55-84c1cfab1a4d', 'City of South Gate website, read 2026-12-22 (CA_0772)', 'jozaeta@sogate.org', '(323) 563-9543', 'https://www.cityofsouthgate.org/Government/City-Council/Meet-the-City-Council/Vice-Mayor-Jimmy-Ozaeta'),
  ('8fd087aa-ad3b-4376-89bd-93e1ec15a9df', 'City of West Covina website, read 2026-12-22 (CA_0772)', 'FS@westcovina.org', '(626) 806-4272', 'https://www.westcovina.gov/m/directory/employee?eid=38'),
  ('4a2d7c67-5f39-4508-ab17-53d4e0a93271', 'City of West Hollywood website, read 2026-12-22 (CA_0772)', 'hkrieger@weho.org', '(323) 848-6460', 'https://www.weho.org/city-government/city-council/councilmembers/helen-krieger'),
  ('cab7a13c-ebdb-41a0-a00a-73ad3b7fd419', 'City of West Hollywood website, read 2026-12-22 (CA_0772)', 'spost@weho.org', '(323) 848-6460', 'https://www.weho.org/city-government/city-council/councilmembers/stephen-j-post');

DO $$
DECLARE n int;
BEGIN
  SELECT count(DISTINCT c.pid) INTO n FROM _new_contact c JOIN essentials.office_terms t ON t.politician_id = c.pid AND t.source LIKE '%CA_0769'
    JOIN essentials.office_current_holder h ON h.politician_id = c.pid AND h.office_id = t.office_id
   WHERE NOT EXISTS (SELECT 1 FROM essentials.politician_contacts x WHERE x.politician_id = c.pid);
  IF n <> 35 THEN RAISE EXCEPTION 'CA_0772 P1: % of 35 officials are seated with no contact yet', n; END IF;
  DELETE FROM essentials.politician_contacts x WHERE x.id IN ('f9a50ef4-716d-4b87-9e84-fe05b14e92fc', '518b609b-3ed6-4303-85f2-d5ecb809b451', 'ed047d2a-1ef2-44c9-9618-f41f72f68dd1', '58346664-81c0-4515-bf38-2d292185b6b2') AND x.contact_type = 'office'
     AND NOT EXISTS (SELECT 1 FROM essentials.office_current_holder h WHERE h.politician_id = x.politician_id);
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 4 THEN RAISE EXCEPTION 'CA_0772 P2: % of 4 departed members'' rows deleted', n; END IF;
  UPDATE essentials.politicians p SET email_addresses = NULL, urls = NULL
    FROM (VALUES ('4967617f-5919-4816-8661-a675f05e8b66'::uuid, 'cfrometa@downeyca.org', 'https://www.downeyca.org/our-city/mayor-city-council/claudia-m-frometa-of-district-4'),('3ed36508-9ae9-41af-aaba-e5e39bb87aa7'::uuid, 'jperez@norwalkca.gov', 'https://www.norwalk.org/government/mayor_and_city_council/perez.php'),('1bb5c062-9b9d-44de-820b-c3efe0d08222'::uuid, 'tony.wu@westcovina.org', 'https://www.westcovina.gov/directory.aspx?eid=38'),('56cecf7c-6de0-440f-b8e2-34945ec52333'::uuid, 'victor.preciado@pomonaca.gov', 'https://www.pomonaca.gov/government/mayor-city-council/councilmember-victor-preciado'),('579fb5f2-2313-4423-a412-b4ae101c6e8e'::uuid, 'aalarcon@cityofpalmdaleca.gov', 'https://www.cityofpalmdaleca.gov/308/Councilmember-Andrea-Alarcn')) AS v(id, email, url)
   WHERE p.id = v.id AND p.email_addresses = ARRAY[v.email] AND p.urls = ARRAY[v.url]
     AND NOT EXISTS (SELECT 1 FROM essentials.office_current_holder h WHERE h.politician_id = p.id);
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 5 THEN RAISE EXCEPTION 'CA_0772 P3: % of 5 departed members cleared', n; END IF;
END $$;

INSERT INTO essentials.politician_contacts (id, politician_id, source, email, phone, fax, contact_type, website_url, contact_synced_at)
SELECT gen_random_uuid(), pid, src, email, phone, NULL, 'office', web, now() FROM _new_contact;

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM essentials.politician_contacts WHERE source LIKE '%(CA_0772)' AND website_url LIKE 'https://%';
  IF n <> 35 THEN RAISE EXCEPTION 'CA_0772 V1: % contact rows, expected 35', n; END IF;
  RAISE NOTICE 'CA_0772: 35 contacts added';
END $$;

COMMIT;
