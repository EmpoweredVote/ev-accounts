-- CA_0771 — five Los Angeles County cities: put the rotating mayor and mayor pro tem labels on the people who hold them now.
-- Approved by Chris Andrews 2026-12-22. Running list: DE-61. Rule: migration 1863 (PR #2306), as in CA_0769.
--
-- WHY. These councils choose their own mayor; no mayoral race for any of them is in essentials.races. The seat keeps its
--   ballot name and the designation goes in brackets.
-- SOURCES, each city's own page, read 2026-12-22:
--   Manhattan Beach  manhattanbeach.gov/city-hall/city-council — Mayor Franklin (2026-05-19 to 2027-03-02), Mayor Pro Tem Tarnay
--   Downey           downeyca.org/our-city/mayor-city-council — Mayor Ortiz, Mayor Pro Tem Pemberton
--   Maywood          cityofmaywood.com/directory.aspx — Mayor Flores, Mayor Pro Tem Aguiluz
--   Malibu           malibucity.org/directory.aspx — Mayor Uhring, Mayor Pro Tem Conrad
--   Hawaiian Gardens hgcity.org/government/contact-councilmembers — Mayor Farfan, Mayor Pro Tem Vargas (the bio page is out of date)
-- ▶ These labels expire. Manhattan Beach changes on 2027-03-02.
--
-- OVERWRITES offices.title / normalized_position_name / district_id (where it moves to the at-large district):
--     5b48c7b6-bc21-4f07-b6a7-f812c9a6c949 Manhattan Beach, Joe Franklin: 'Council Member' / Council Member
--     4f88d9c8-2b0c-40d0-98f2-c3659debafc4 Manhattan Beach, Nina Trieu Tarnay: 'Council Member' / Council Member
--     303e89f6-380b-469b-b6ef-fe01894ca502 Manhattan Beach, Amy Thomas Howorth: 'Mayor' / Mayor / 0174c196-339f-42ff-811c-fe7731860a06
--     44ca5c68-3e7e-4e96-93eb-3c1773df842a Downey, Horacio Ortiz: 'Mayor Pro Tem' / NULL
--     3718d3c0-f7f0-40d0-8a8e-f8654ba779b8 Downey, Dorothy Pemberton: 'Councilmember' / Council Member
--     05912a5c-99a3-4302-9538-5c31014ba4ab Maywood, Jaime Flores: 'Council Member' / Council Member
--     8b3880cc-7571-4423-a9da-3e04ad81dd08 Maywood, Mayra Aguiluz: 'Mayor' / Mayor / fe9283ee-3e4f-41c9-a849-91c9893986a3
--     54b18c85-55e3-4a6e-a9a4-6684f11d0a73 Malibu, Steve Uhring: 'Council Member' / Council Member
--     10aad978-57e6-4266-9332-184fb84ca4be Malibu, Haylynn Conrad: 'Council Member' / Council Member
--     53f9f234-7cae-4825-b1d6-bb853759275d Malibu, Doug Stewart: 'Mayor' / Mayor / 8fea8aab-b388-4fc5-a2ac-03b8fa7b19f7
--     69be5457-96e0-44b5-b381-fffa6effd8bd Hawaiian Gardens, Victor Farfan: 'Council Member' / Council Member
--     4ddd6a96-9f08-4591-86f7-895305dd2861 Hawaiian Gardens, Ernie Vargas: 'Council Member' / Council Member
--     2a509d11-55c1-4a78-a981-f7163677e0cf Hawaiian Gardens, Dandy De Paula: 'Mayor' / Mayor / 4be2425e-7cf9-4dc0-9f97-afd9a668664a
-- DELETES the four "<City> Mayor" district rows this empties (full prior values):
--   {"id": "4be2425e-7cf9-4dc0-9f97-afd9a668664a", "label": "Hawaiian Gardens Mayor", "mtfcc": "G4110", "state": "CA", "geo_id": "0632506", "ocd_id": "ocd-division/country:us/state:ca/place:hawaiian_gardens", "retention": false, "population": 13396, "district_id": "0", "external_id": -200704, "is_judicial": false, "district_type": "LOCAL_EXEC", "num_officials": 1, "census_unit_id": "123121", "official_web_url": "https://www.hgcity.org/", "representation_basis": "residency", "has_unknown_boundaries": false, "population_source_year": 2023}
--   {"id": "8fea8aab-b388-4fc5-a2ac-03b8fa7b19f7", "label": "Malibu Mayor", "mtfcc": "G4110", "state": "CA", "geo_id": "0645246", "ocd_id": "ocd-division/country:us/state:ca/place:malibu", "retention": false, "population": 10277, "district_id": "0", "external_id": -200837, "is_judicial": false, "district_type": "LOCAL_EXEC", "num_officials": 1, "census_unit_id": "183830", "official_web_url": "https://www.malibucity.org/", "representation_basis": "residency", "has_unknown_boundaries": false, "population_source_year": 2023}
--   {"id": "0174c196-339f-42ff-811c-fe7731860a06", "label": "Manhattan Beach Mayor", "mtfcc": "G4110", "state": "CA", "geo_id": "0645400", "ocd_id": "ocd-division/country:us/state:ca/place:manhattan_beach", "retention": false, "population": 33369, "district_id": "0", "external_id": -200843, "is_judicial": false, "district_type": "LOCAL_EXEC", "num_officials": 1, "census_unit_id": "123112", "official_web_url": "https://www.manhattanbeach.gov/", "representation_basis": "residency", "has_unknown_boundaries": false, "population_source_year": 2023}
--   {"id": "fe9283ee-3e4f-41c9-a849-91c9893986a3", "label": "Maywood Mayor", "mtfcc": "G4110", "state": "CA", "geo_id": "0646492", "ocd_id": "ocd-division/country:us/state:ca/place:maywood", "retention": false, "population": 23824, "district_id": "0", "external_id": -200849, "is_judicial": false, "district_type": "LOCAL_EXEC", "num_officials": 1, "census_unit_id": "184447", "official_web_url": "https://www.cityofmaywood.com/", "representation_basis": "residency", "has_unknown_boundaries": false, "population_source_year": 2023}
-- ROLLBACK: insert those rows, then restore the values above.

BEGIN;

CREATE TEMP TABLE _titles (office_id uuid, holder text, old_title text, new_title text, old_district uuid, new_district uuid) ON COMMIT DROP;
INSERT INTO _titles VALUES
  ('5b48c7b6-bc21-4f07-b6a7-f812c9a6c949'::uuid, 'Joe Franklin', 'Council Member', 'Council Member (Mayor)', 'a03981d4-dc52-4d37-b8f6-03531ae880c5'::uuid, NULL::uuid),
  ('4f88d9c8-2b0c-40d0-98f2-c3659debafc4'::uuid, 'Nina Trieu Tarnay', 'Council Member', 'Council Member (Mayor Pro Tem)', 'a03981d4-dc52-4d37-b8f6-03531ae880c5'::uuid, NULL::uuid),
  ('303e89f6-380b-469b-b6ef-fe01894ca502'::uuid, 'Amy Thomas Howorth', 'Mayor', 'Council Member', '0174c196-339f-42ff-811c-fe7731860a06'::uuid, 'a03981d4-dc52-4d37-b8f6-03531ae880c5'::uuid),
  ('44ca5c68-3e7e-4e96-93eb-3c1773df842a'::uuid, 'Horacio Ortiz', 'Mayor Pro Tem', 'Councilmember (Mayor)', '39e05679-110c-48be-be51-5434b5da6727'::uuid, NULL::uuid),
  ('3718d3c0-f7f0-40d0-8a8e-f8654ba779b8'::uuid, 'Dorothy Pemberton', 'Councilmember', 'Councilmember (Mayor Pro Tem)', '8468daf6-6faa-49f2-b034-af135d008300'::uuid, NULL::uuid),
  ('05912a5c-99a3-4302-9538-5c31014ba4ab'::uuid, 'Jaime Flores', 'Council Member', 'Council Member (Mayor)', '1b3e2f11-b4db-4e9a-ae89-1c12df7288eb'::uuid, NULL::uuid),
  ('8b3880cc-7571-4423-a9da-3e04ad81dd08'::uuid, 'Mayra Aguiluz', 'Mayor', 'Council Member (Mayor Pro Tem)', 'fe9283ee-3e4f-41c9-a849-91c9893986a3'::uuid, '1b3e2f11-b4db-4e9a-ae89-1c12df7288eb'::uuid),
  ('54b18c85-55e3-4a6e-a9a4-6684f11d0a73'::uuid, 'Steve Uhring', 'Council Member', 'Council Member (Mayor)', '7c4c66f1-6c90-4f3b-8f05-4bacdacb64ba'::uuid, NULL::uuid),
  ('10aad978-57e6-4266-9332-184fb84ca4be'::uuid, 'Haylynn Conrad', 'Council Member', 'Council Member (Mayor Pro Tem)', '7c4c66f1-6c90-4f3b-8f05-4bacdacb64ba'::uuid, NULL::uuid),
  ('53f9f234-7cae-4825-b1d6-bb853759275d'::uuid, 'Doug Stewart', 'Mayor', 'Council Member', '8fea8aab-b388-4fc5-a2ac-03b8fa7b19f7'::uuid, '7c4c66f1-6c90-4f3b-8f05-4bacdacb64ba'::uuid),
  ('69be5457-96e0-44b5-b381-fffa6effd8bd'::uuid, 'Victor Farfan', 'Council Member', 'Council Member (Mayor)', '8ced1623-ec31-4bba-b847-a111851ae27d'::uuid, NULL::uuid),
  ('4ddd6a96-9f08-4591-86f7-895305dd2861'::uuid, 'Ernie Vargas', 'Council Member', 'Council Member (Mayor Pro Tem)', '8ced1623-ec31-4bba-b847-a111851ae27d'::uuid, NULL::uuid),
  ('2a509d11-55c1-4a78-a981-f7163677e0cf'::uuid, 'Dandy De Paula', 'Mayor', 'Council Member', '4be2425e-7cf9-4dc0-9f97-afd9a668664a'::uuid, '8ced1623-ec31-4bba-b847-a111851ae27d'::uuid);

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM _titles x JOIN essentials.offices o ON o.id = x.office_id AND o.title = x.old_title AND o.district_id = x.old_district
    JOIN essentials.office_current_holder h ON h.office_id = o.id JOIN essentials.politicians p ON p.id = h.politician_id AND p.full_name = x.holder;
  IF n <> 13 THEN RAISE EXCEPTION 'CA_0771 P1: % of 13 seats are as the header records', n; END IF;
  UPDATE essentials.offices o SET title = x.new_title, district_id = coalesce(x.new_district, o.district_id),
         normalized_position_name = CASE WHEN o.normalized_position_name = 'Mayor' THEN 'Council Member' ELSE o.normalized_position_name END
    FROM _titles x WHERE o.id = x.office_id;
  DELETE FROM essentials.districts d WHERE d.id IN ('4be2425e-7cf9-4dc0-9f97-afd9a668664a'::uuid, '8fea8aab-b388-4fc5-a2ac-03b8fa7b19f7'::uuid, '0174c196-339f-42ff-811c-fe7731860a06'::uuid, 'fe9283ee-3e4f-41c9-a849-91c9893986a3'::uuid) AND d.district_type = 'LOCAL_EXEC'
     AND NOT EXISTS (SELECT 1 FROM essentials.offices o WHERE o.district_id = d.id);
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 4 THEN RAISE EXCEPTION 'CA_0771 V1: % of 4 emptied districts deleted', n; END IF;
  SELECT count(*) INTO n FROM _titles x JOIN essentials.offices o ON o.id = x.office_id AND o.title = x.new_title
    JOIN essentials.districts d ON d.id = o.district_id AND d.district_type = 'LOCAL';
  IF n <> 13 THEN RAISE EXCEPTION 'CA_0771 V2: % of 13 titles set', n; END IF;
  RAISE NOTICE 'CA_0771: 13 titles set';
END $$;

COMMIT;
