-- CA_0770 — Los Angeles County cities: delete four empty "<City> Mayor" district rows.
-- Clean-up that CA_0769 made necessary (city council corrections approved by Chris Andrews 2026-12-22).
--
-- WHY. CA_0769 moved the one seat on each row to the city's at-large district, because these councils choose their own mayor.
--   The rows now hold no office, and check:body-completeness counts them (LOCAL_EXEC 22, allowed 18). Deleting them, rather than
--   raising the baseline, is the right fix. No foreign key references essentials.districts, and no district column in another table holds these ids.
--
-- DELETES (full prior values, read 2026-12-22)
--   shared by all four: {"district_type": "LOCAL_EXEC", "district_id": "0", "state": "CA", "num_officials": "1", "mtfcc": "G4110", "is_judicial": false, "has_unknown_boundaries": false, "retention": false, "population_source_year": 2023, "representation_basis": "residency"}
--   {"id": "178ac4ca-fe04-40b2-a0f4-3caf1eb37e4b", "external_id": "-200627", "ocd_id": "ocd-division/country:us/state:ca/place:commerce", "label": "Commerce Mayor", "geo_id": "0614974", "population": 11672, "official_web_url": "https://www.commerceca.gov/", "census_unit_id": "161191"}
--   {"id": "f65af310-3142-499a-b894-4ef540998a89", "external_id": "-200923", "ocd_id": "ocd-division/country:us/state:ca/place:rancho_palos_verdes", "label": "Rancho Palos Verdes Mayor", "geo_id": "0659514", "population": 39980, "official_web_url": "https://www.rpvca.gov/", "census_unit_id": "184452"}
--   {"id": "a7cfde3a-f3d6-401b-af55-14c45dad3083", "external_id": "-200949", "ocd_id": "ocd-division/country:us/state:ca/place:rosemead", "label": "Rosemead Mayor", "geo_id": "0662896", "population": 49305, "official_web_url": "https://rosemeadca.gov/", "census_unit_id": "123120"}
--   {"id": "e61f8e30-588a-4a83-ab3f-511781ede080", "external_id": "-200973", "ocd_id": "ocd-division/country:us/state:ca/place:san_marino", "label": "San Marino Mayor", "geo_id": "0668224", "population": 11977, "official_web_url": "https://sanmarinoca.gov/", "census_unit_id": "161181"}
--   every other column is NULL
-- ROLLBACK: insert the rows above.

BEGIN;

DO $$
DECLARE n int;
BEGIN
  DELETE FROM essentials.districts d USING (VALUES ('178ac4ca-fe04-40b2-a0f4-3caf1eb37e4b'::uuid, 'Commerce Mayor', '0614974'), ('f65af310-3142-499a-b894-4ef540998a89'::uuid, 'Rancho Palos Verdes Mayor', '0659514'), ('a7cfde3a-f3d6-401b-af55-14c45dad3083'::uuid, 'Rosemead Mayor', '0662896'), ('e61f8e30-588a-4a83-ab3f-511781ede080'::uuid, 'San Marino Mayor', '0668224')) AS v(id, label, geo_id)
   WHERE d.id = v.id AND d.label = v.label AND d.geo_id = v.geo_id AND d.district_type = 'LOCAL_EXEC'
     AND NOT EXISTS (SELECT 1 FROM essentials.offices o WHERE o.district_id = d.id);
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 4 THEN RAISE EXCEPTION 'CA_0770: % of 4 empty mayor districts deleted', n; END IF;
END $$;

COMMIT;
