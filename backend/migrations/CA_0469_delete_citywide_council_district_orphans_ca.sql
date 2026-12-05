-- CA_0469 — delete 26 office-less city-wide council "District N" rows in five California cities that have ward maps.
-- Created 2026-12-04 with Chris Andrews. Steward slot CA_0469. Step 2 of the council-label plan agreed 2026-12-04
-- (guard: backend/scripts/check-council-label-ambiguity.mjs, defects list backend/data/council-label-defects.json).
--
-- WHY
--   connect.resolve_jurisdiction_at_point picks a member's city council with ORDER BY ..., d.geo_id LIMIT 1 over LOCAL
--   districts. Bellflower, El Monte, Inglewood, Palmdale and West Covina each carry a second, older copy of their
--   council districts keyed to the WHOLE CITY boundary (G4110 geo_id), so one geo_id holds 'District 1'..'District N'
--   and the resolver can only guess among them. The real ward map exists for each city (X0001
--   '<city>-council-district-N'), carries every council office, and the resolver checks it first, so these rows are
--   reached only from a point a ward map misses, where they name a district at random.
--
-- MEASURED 2026-12-04, before this migration
--   - 26 rows, all district_type LOCAL on geo_ids 0604982, 0622230, 0636546, 0655156, 0684200.
--   - 0 offices point at any of them (essentials.offices, and the three _retired_ca02xx_offices tables).
--   - 0 inform.politicians.district_id values name any of them. essentials.districts has no inbound foreign key.
--   - Ward maps cover each city: Bellflower 99.93%, El Monte 99.55%, Inglewood 99.79%, Palmdale 99.93%,
--     West Covina 99.80% of the city's area; 5/6/4/5/5 ward rows, each holding its office.
--   - 0 Connected profiles and 0 basic accounts store any of these geo_ids as their city council.
--   - Same geo_id, other types, untouched: El Monte Mayor, Inglewood Mayor, West Covina City Officers (LOCAL_EXEC).
--
-- WHAT
--   DELETE the 26 rows by id. Nothing else changes.
--
-- OLD VALUES (every deleted row, whole, as row_to_json). To reverse exactly:
--   INSERT INTO essentials.districts SELECT * FROM json_populate_record(NULL::essentials.districts, '<one line below>');
--   {"id":"8db5a2e5-2172-474a-be23-e51c2a53f970","external_id":-201148,"ocd_id":"ocd-division/country:us/state:ca/place:bellflower","label":"District 1","district_type":"LOCAL","district_id":"0","subtype":null,"state":"CA","city":null,"num_officials":1,"valid_from":null,"valid_to":null,"last_update_date":null,"mtfcc":"G4110","geo_id":"0604982","is_judicial":false,"has_unknown_boundaries":false,"retention":false,"tiger_geoid":null,"government_id":null,"population":75122,"population_source_year":2023,"official_web_url":"https://bellflower.ca.gov/","census_unit_id":"161187","representation_basis":"residency"}
--   {"id":"ec8c43e5-3238-4607-80eb-fb39430396d9","external_id":null,"ocd_id":"ocd-division/country:us/state:ca/place:bellflower","label":"District 2","district_type":"LOCAL","district_id":"0","subtype":null,"state":"CA","city":null,"num_officials":1,"valid_from":null,"valid_to":null,"last_update_date":null,"mtfcc":"G4110","geo_id":"0604982","is_judicial":false,"has_unknown_boundaries":false,"retention":false,"tiger_geoid":null,"government_id":null,"population":75122,"population_source_year":2023,"official_web_url":"https://bellflower.ca.gov/","census_unit_id":"161187","representation_basis":"residency"}
--   {"id":"f6369fe9-5f53-4fd3-966c-90856294a2c3","external_id":null,"ocd_id":"ocd-division/country:us/state:ca/place:bellflower","label":"District 3","district_type":"LOCAL","district_id":"0","subtype":null,"state":"CA","city":null,"num_officials":1,"valid_from":null,"valid_to":null,"last_update_date":null,"mtfcc":"G4110","geo_id":"0604982","is_judicial":false,"has_unknown_boundaries":false,"retention":false,"tiger_geoid":null,"government_id":null,"population":75122,"population_source_year":2023,"official_web_url":"https://bellflower.ca.gov/","census_unit_id":"161187","representation_basis":"residency"}
--   {"id":"6d38d342-786e-4aa5-9486-2d0e4c6148ff","external_id":null,"ocd_id":"ocd-division/country:us/state:ca/place:bellflower","label":"District 4","district_type":"LOCAL","district_id":"0","subtype":null,"state":"CA","city":null,"num_officials":1,"valid_from":null,"valid_to":null,"last_update_date":null,"mtfcc":"G4110","geo_id":"0604982","is_judicial":false,"has_unknown_boundaries":false,"retention":false,"tiger_geoid":null,"government_id":null,"population":75122,"population_source_year":2023,"official_web_url":"https://bellflower.ca.gov/","census_unit_id":"161187","representation_basis":"residency"}
--   {"id":"c5273f71-eafa-4662-84b7-068ed3e55516","external_id":null,"ocd_id":"ocd-division/country:us/state:ca/place:bellflower","label":"District 5","district_type":"LOCAL","district_id":"0","subtype":null,"state":"CA","city":null,"num_officials":1,"valid_from":null,"valid_to":null,"last_update_date":null,"mtfcc":"G4110","geo_id":"0604982","is_judicial":false,"has_unknown_boundaries":false,"retention":false,"tiger_geoid":null,"government_id":null,"population":75122,"population_source_year":2023,"official_web_url":"https://bellflower.ca.gov/","census_unit_id":"161187","representation_basis":"residency"}
--   {"id":"ee390480-3d15-4fee-a181-e75c53e2b7cb","external_id":-201201,"ocd_id":"ocd-division/country:us/state:ca/place:el_monte","label":"District 1","district_type":"LOCAL","district_id":"0","subtype":null,"state":"CA","city":null,"num_officials":1,"valid_from":null,"valid_to":null,"last_update_date":null,"mtfcc":"G4110","geo_id":"0622230","is_judicial":false,"has_unknown_boundaries":false,"retention":false,"tiger_geoid":null,"government_id":null,"population":103794,"population_source_year":2023,"official_web_url":"https://www.elmonteca.gov/","census_unit_id":"161169","representation_basis":"residency"}
--   {"id":"ed9d15d1-53a4-45a5-b3de-1982176485f9","external_id":null,"ocd_id":"ocd-division/country:us/state:ca/place:el_monte","label":"District 2","district_type":"LOCAL","district_id":null,"subtype":null,"state":"CA","city":null,"num_officials":null,"valid_from":null,"valid_to":null,"last_update_date":null,"mtfcc":"G4110","geo_id":"0622230","is_judicial":null,"has_unknown_boundaries":null,"retention":null,"tiger_geoid":null,"government_id":null,"population":103794,"population_source_year":2023,"official_web_url":"https://www.elmonteca.gov/","census_unit_id":"161169","representation_basis":"residency"}
--   {"id":"717a7d6d-24ea-48ad-afe0-9890afb700d2","external_id":null,"ocd_id":"ocd-division/country:us/state:ca/place:el_monte","label":"District 3","district_type":"LOCAL","district_id":"0","subtype":null,"state":"CA","city":null,"num_officials":1,"valid_from":null,"valid_to":null,"last_update_date":null,"mtfcc":"G4110","geo_id":"0622230","is_judicial":false,"has_unknown_boundaries":false,"retention":false,"tiger_geoid":null,"government_id":null,"population":103794,"population_source_year":2023,"official_web_url":"https://www.elmonteca.gov/","census_unit_id":"161169","representation_basis":"residency"}
--   {"id":"12026291-cf3a-447e-bbba-42a51ba5bc2b","external_id":null,"ocd_id":"ocd-division/country:us/state:ca/place:el_monte","label":"District 4","district_type":"LOCAL","district_id":"0","subtype":null,"state":"CA","city":null,"num_officials":1,"valid_from":null,"valid_to":null,"last_update_date":null,"mtfcc":"G4110","geo_id":"0622230","is_judicial":false,"has_unknown_boundaries":false,"retention":false,"tiger_geoid":null,"government_id":null,"population":103794,"population_source_year":2023,"official_web_url":"https://www.elmonteca.gov/","census_unit_id":"161169","representation_basis":"residency"}
--   {"id":"7c450725-f951-4e96-ac83-0fe7d5e17cb0","external_id":null,"ocd_id":"ocd-division/country:us/state:ca/place:el_monte","label":"District 5","district_type":"LOCAL","district_id":null,"subtype":null,"state":"CA","city":null,"num_officials":null,"valid_from":null,"valid_to":null,"last_update_date":null,"mtfcc":"G4110","geo_id":"0622230","is_judicial":null,"has_unknown_boundaries":null,"retention":null,"tiger_geoid":null,"government_id":null,"population":103794,"population_source_year":2023,"official_web_url":"https://www.elmonteca.gov/","census_unit_id":"161169","representation_basis":"residency"}
--   {"id":"0e2b4e3b-be0b-4919-b0b2-f19ce898b23b","external_id":null,"ocd_id":"ocd-division/country:us/state:ca/place:el_monte","label":"District 6","district_type":"LOCAL","district_id":null,"subtype":null,"state":"CA","city":null,"num_officials":null,"valid_from":null,"valid_to":null,"last_update_date":null,"mtfcc":"G4110","geo_id":"0622230","is_judicial":null,"has_unknown_boundaries":null,"retention":null,"tiger_geoid":null,"government_id":null,"population":103794,"population_source_year":2023,"official_web_url":"https://www.elmonteca.gov/","census_unit_id":"161169","representation_basis":"residency"}
--   {"id":"1e602357-3db3-4afd-8aaf-dd6ff67de16b","external_id":null,"ocd_id":null,"label":"At-Large","district_type":"LOCAL","district_id":"0","subtype":null,"state":"CA","city":null,"num_officials":1,"valid_from":null,"valid_to":null,"last_update_date":null,"mtfcc":"G4110","geo_id":"0636546","is_judicial":false,"has_unknown_boundaries":false,"retention":false,"tiger_geoid":null,"government_id":null,"population":102865,"population_source_year":2023,"official_web_url":"https://www.cityofinglewood.org/","census_unit_id":"123110","representation_basis":"residency"}
--   {"id":"5b24e423-9dad-4655-814f-6c4954d91943","external_id":null,"ocd_id":"ocd-division/country:us/state:ca/place:inglewood","label":"District 1","district_type":"LOCAL","district_id":"0","subtype":null,"state":"CA","city":null,"num_officials":1,"valid_from":null,"valid_to":null,"last_update_date":null,"mtfcc":"G4110","geo_id":"0636546","is_judicial":false,"has_unknown_boundaries":false,"retention":false,"tiger_geoid":null,"government_id":null,"population":102865,"population_source_year":2023,"official_web_url":"https://www.cityofinglewood.org/","census_unit_id":"123110","representation_basis":"residency"}
--   {"id":"a090bc30-d3d2-4d7e-8c2b-c10ed9d47b0a","external_id":null,"ocd_id":"ocd-division/country:us/state:ca/place:inglewood","label":"District 2","district_type":"LOCAL","district_id":null,"subtype":null,"state":"CA","city":null,"num_officials":null,"valid_from":null,"valid_to":null,"last_update_date":null,"mtfcc":null,"geo_id":"0636546","is_judicial":null,"has_unknown_boundaries":null,"retention":null,"tiger_geoid":null,"government_id":null,"population":102865,"population_source_year":2023,"official_web_url":"https://www.cityofinglewood.org/","census_unit_id":"123110","representation_basis":"residency"}
--   {"id":"d3690d9d-c70a-426d-9826-074d01f05fc5","external_id":null,"ocd_id":"ocd-division/country:us/state:ca/place:inglewood","label":"District 3","district_type":"LOCAL","district_id":"0","subtype":null,"state":"CA","city":null,"num_officials":1,"valid_from":null,"valid_to":null,"last_update_date":null,"mtfcc":"G4110","geo_id":"0636546","is_judicial":false,"has_unknown_boundaries":false,"retention":false,"tiger_geoid":null,"government_id":null,"population":102865,"population_source_year":2023,"official_web_url":"https://www.cityofinglewood.org/","census_unit_id":"123110","representation_basis":"residency"}
--   {"id":"63d01cea-17b9-44f1-93b1-c0fe236fc0ae","external_id":null,"ocd_id":"ocd-division/country:us/state:ca/place:inglewood","label":"District 4","district_type":"LOCAL","district_id":"0","subtype":null,"state":"CA","city":null,"num_officials":1,"valid_from":null,"valid_to":null,"last_update_date":null,"mtfcc":"G4110","geo_id":"0636546","is_judicial":false,"has_unknown_boundaries":false,"retention":false,"tiger_geoid":null,"government_id":null,"population":102865,"population_source_year":2023,"official_web_url":"https://www.cityofinglewood.org/","census_unit_id":"123110","representation_basis":"residency"}
--   {"id":"f61fd139-b621-48d7-b06d-784ebfe9192e","external_id":-201330,"ocd_id":"ocd-division/country:us/state:ca/place:palmdale","label":"District 1","district_type":"LOCAL","district_id":"0","subtype":null,"state":"CA","city":null,"num_officials":1,"valid_from":null,"valid_to":null,"last_update_date":null,"mtfcc":"G4110","geo_id":"0655156","is_judicial":false,"has_unknown_boundaries":false,"retention":false,"tiger_geoid":null,"government_id":null,"population":161404,"population_source_year":2023,"official_web_url":"https://www.cityofpalmdaleca.gov/","census_unit_id":"183832","representation_basis":"residency"}
--   {"id":"6ad1e005-cf20-4cca-aa16-0e50eb1521da","external_id":null,"ocd_id":"ocd-division/country:us/state:ca/place:palmdale","label":"District 2","district_type":"LOCAL","district_id":"0","subtype":null,"state":"CA","city":null,"num_officials":1,"valid_from":null,"valid_to":null,"last_update_date":null,"mtfcc":"G4110","geo_id":"0655156","is_judicial":false,"has_unknown_boundaries":false,"retention":false,"tiger_geoid":null,"government_id":null,"population":161404,"population_source_year":2023,"official_web_url":"https://www.cityofpalmdaleca.gov/","census_unit_id":"183832","representation_basis":"residency"}
--   {"id":"21d57fc7-7c70-44ad-acd6-760842c72324","external_id":null,"ocd_id":"ocd-division/country:us/state:ca/place:palmdale","label":"District 3","district_type":"LOCAL","district_id":null,"subtype":null,"state":"CA","city":null,"num_officials":null,"valid_from":null,"valid_to":null,"last_update_date":null,"mtfcc":null,"geo_id":"0655156","is_judicial":null,"has_unknown_boundaries":null,"retention":null,"tiger_geoid":null,"government_id":null,"population":161404,"population_source_year":2023,"official_web_url":"https://www.cityofpalmdaleca.gov/","census_unit_id":"183832","representation_basis":"residency"}
--   {"id":"a1d3e3bf-e2d8-4c6d-8277-acac261a6f1f","external_id":null,"ocd_id":"ocd-division/country:us/state:ca/place:palmdale","label":"District 4","district_type":"LOCAL","district_id":"0","subtype":null,"state":"CA","city":null,"num_officials":1,"valid_from":null,"valid_to":null,"last_update_date":null,"mtfcc":"G4110","geo_id":"0655156","is_judicial":false,"has_unknown_boundaries":false,"retention":false,"tiger_geoid":null,"government_id":null,"population":161404,"population_source_year":2023,"official_web_url":"https://www.cityofpalmdaleca.gov/","census_unit_id":"183832","representation_basis":"residency"}
--   {"id":"7fe09a06-620f-45b6-ae56-78af65600cec","external_id":null,"ocd_id":"ocd-division/country:us/state:ca/place:palmdale","label":"District 5","district_type":"LOCAL","district_id":"0","subtype":null,"state":"CA","city":null,"num_officials":1,"valid_from":null,"valid_to":null,"last_update_date":null,"mtfcc":"G4110","geo_id":"0655156","is_judicial":false,"has_unknown_boundaries":false,"retention":false,"tiger_geoid":null,"government_id":null,"population":161404,"population_source_year":2023,"official_web_url":"https://www.cityofpalmdaleca.gov/","census_unit_id":"183832","representation_basis":"residency"}
--   {"id":"0e70a17e-2ed9-434b-bfac-284eae4a1358","external_id":-201105,"ocd_id":"ocd-division/country:us/state:ca/place:west_covina","label":"District 1","district_type":"LOCAL","district_id":"0","subtype":null,"state":"CA","city":null,"num_officials":1,"valid_from":null,"valid_to":null,"last_update_date":null,"mtfcc":"G4110","geo_id":"0684200","is_judicial":false,"has_unknown_boundaries":false,"retention":false,"tiger_geoid":null,"government_id":null,"population":105617,"population_source_year":2023,"official_web_url":"https://www.westcovina.gov/","census_unit_id":"100689","representation_basis":"residency"}
--   {"id":"adf5b635-a285-4be8-967b-8e3546ea26c5","external_id":null,"ocd_id":"ocd-division/country:us/state:ca/place:west_covina","label":"District 2","district_type":"LOCAL","district_id":"0","subtype":null,"state":"CA","city":null,"num_officials":1,"valid_from":null,"valid_to":null,"last_update_date":null,"mtfcc":"G4110","geo_id":"0684200","is_judicial":false,"has_unknown_boundaries":false,"retention":false,"tiger_geoid":null,"government_id":null,"population":105617,"population_source_year":2023,"official_web_url":"https://www.westcovina.gov/","census_unit_id":"100689","representation_basis":"residency"}
--   {"id":"8a0a99f1-a4cc-42f7-b4b8-baa00500075e","external_id":null,"ocd_id":"ocd-division/country:us/state:ca/place:west_covina","label":"District 3","district_type":"LOCAL","district_id":null,"subtype":null,"state":"CA","city":null,"num_officials":null,"valid_from":null,"valid_to":null,"last_update_date":null,"mtfcc":null,"geo_id":"0684200","is_judicial":null,"has_unknown_boundaries":null,"retention":null,"tiger_geoid":null,"government_id":null,"population":105617,"population_source_year":2023,"official_web_url":"https://www.westcovina.gov/","census_unit_id":"100689","representation_basis":"residency"}
--   {"id":"85817d95-d3f2-4b75-89ac-6a1fe05a249d","external_id":null,"ocd_id":"ocd-division/country:us/state:ca/place:west_covina","label":"District 4","district_type":"LOCAL","district_id":"0","subtype":null,"state":"CA","city":null,"num_officials":1,"valid_from":null,"valid_to":null,"last_update_date":null,"mtfcc":"G4110","geo_id":"0684200","is_judicial":false,"has_unknown_boundaries":false,"retention":false,"tiger_geoid":null,"government_id":null,"population":105617,"population_source_year":2023,"official_web_url":"https://www.westcovina.gov/","census_unit_id":"100689","representation_basis":"residency"}
--   {"id":"970809db-0230-46d3-85ea-ebe85eb6b290","external_id":null,"ocd_id":"ocd-division/country:us/state:ca/place:west_covina","label":"District 5","district_type":"LOCAL","district_id":"0","subtype":null,"state":"CA","city":null,"num_officials":1,"valid_from":null,"valid_to":null,"last_update_date":null,"mtfcc":"G4110","geo_id":"0684200","is_judicial":false,"has_unknown_boundaries":false,"retention":false,"tiger_geoid":null,"government_id":null,"population":105617,"population_source_year":2023,"official_web_url":"https://www.westcovina.gov/","census_unit_id":"100689","representation_basis":"residency"}
--
-- GATE
--   Pre: refuse unless exactly these 26 rows exist, all office-less and unreferenced, and every ward row holds an office.
--   Post: the 26 are gone; for every Connected profile with a point, the resolver's whole answer is unchanged; an
--   interior point of each city resolves to the same city_council before and after; and those five geo_ids no longer
--   carry a LOCAL row.
--   ⚠ FOUND BY THIS FILE'S FIRST DRY RUN: an interior point of El Monte, Inglewood, Palmdale and West Covina resolves
--   its city council to a SPECIAL DISTRICT (e.g. 'Upper San Gabriel Valley Municipal Water District - Division 5'),
--   because 103 X-CA-SPD districts are typed LOCAL and 'ca-spd-...' sorts ahead of '<city>-council-district-...'.
--   Only Bellflower resolves to its ward. This delete does not change that; it is tracked as its own defect.
--   ⚠ ONE DRY RUN OF FOUR FAILED the profile gate (1 of 12), and three fresh rolled-back comparisons with and without
--   the delete showed 0 changes. That is the known LIMIT 1 instability on shared geo_ids (CA_0466 header), not this
--   delete; the gate now names the changed key so a repeat can be read. Tamper controls, each watched failing:
--   a politician pointing at a target row (pre-check), one row left undeleted (survivor), a member's ward row deleted
--   (profile gate, named 'city_council 180586000006 -> 1805860'), Bellflower ward 3 deleted (city-point gate). Body-completeness ca|LOCAL baseline 42 -> 16 in the same PR.
--
-- IDEMPOTENT: a second run finds 0 rows and the pre-check refuses with a clear message (already applied).

BEGIN;

CREATE TEMP TABLE _ca0469_target ON COMMIT DROP AS
SELECT d.id, d.geo_id, d.label
  FROM essentials.districts d
 WHERE d.district_type = 'LOCAL'
   AND d.geo_id IN ('0604982', '0622230', '0636546', '0655156', '0684200');

CREATE TEMP TABLE _ca0469_before ON COMMIT DROP AS
SELECT user_id, connect.resolve_user_jurisdiction(user_id) AS j
  FROM connect.connected_profiles
 WHERE encrypted_lat IS NOT NULL AND encrypted_lng IS NOT NULL AND location_consent = true;

CREATE TEMP TABLE _ca0469_points ON COMMIT DROP AS
SELECT gb.geo_id,
       public.ST_Y(public.ST_PointOnSurface(gb.geometry)) AS lat,
       public.ST_X(public.ST_PointOnSurface(gb.geometry)) AS lng,
       connect.resolve_jurisdiction_at_point(public.ST_Y(public.ST_PointOnSurface(gb.geometry)),
                                             public.ST_X(public.ST_PointOnSurface(gb.geometry))) AS j
  FROM essentials.geofence_boundaries gb
 WHERE gb.mtfcc = 'G4110' AND gb.geo_id IN ('0604982', '0622230', '0636546', '0655156', '0684200');

-- Pre-check.
DO $$
DECLARE
  n_target int; n_offices int; n_retired int; n_pols int; n_stored int; n_bare_wards int; n_points int;
BEGIN
  SELECT count(*) INTO n_target FROM _ca0469_target;
  IF n_target = 0 THEN RAISE EXCEPTION 'CA_0469: no target rows; already applied?'; END IF;
  IF n_target <> 26 THEN RAISE EXCEPTION 'CA_0469: expected 26 target rows, found %; re-measure before deleting', n_target; END IF;

  SELECT count(*) INTO n_offices FROM essentials.offices o JOIN _ca0469_target t ON t.id = o.district_id;
  SELECT (SELECT count(*) FROM essentials._retired_ca0206_offices o JOIN _ca0469_target t ON t.id = o.district_id)
       + (SELECT count(*) FROM essentials._retired_ca0286_offices o JOIN _ca0469_target t ON t.id = o.district_id)
       + (SELECT count(*) FROM essentials._retired_ca0287_offices o JOIN _ca0469_target t ON t.id = o.district_id)
    INTO n_retired;
  SELECT count(*) INTO n_pols FROM inform.politicians p JOIN _ca0469_target t ON p.district_id = t.id::text;
  SELECT (SELECT count(*) FROM connect.connected_profiles WHERE city_council_geo_id IN (SELECT geo_id FROM _ca0469_target))
       + (SELECT count(*) FROM inform.account_jurisdictions WHERE city_council_geo_id IN (SELECT geo_id FROM _ca0469_target))
    INTO n_stored;
  IF n_offices + n_retired + n_pols + n_stored <> 0 THEN
    RAISE EXCEPTION 'CA_0469: target rows are referenced (offices %, retired %, politicians %, stored profiles %)',
      n_offices, n_retired, n_pols, n_stored;
  END IF;

  SELECT count(*) INTO n_bare_wards
    FROM essentials.districts d
   WHERE d.district_type = 'LOCAL'
     AND (d.geo_id LIKE 'bellflower-council-district-%' OR d.geo_id LIKE 'el-monte-council-district-%'
       OR d.geo_id LIKE 'inglewood-council-district-%' OR d.geo_id LIKE 'palmdale-council-district-%'
       OR d.geo_id LIKE 'west-covina-council-district-%')
     AND NOT EXISTS (SELECT 1 FROM essentials.offices o WHERE o.district_id = d.id);
  IF n_bare_wards <> 0 THEN RAISE EXCEPTION 'CA_0469: % ward row(s) hold no office; the ward map is not complete', n_bare_wards; END IF;

  -- The deleted rows must already be unreachable from inside each city. ⚠ The first draft asserted each point resolves
  -- to its WARD; it does not: El Monte, Inglewood, Palmdale and West Covina resolve to a special district
  -- (X-CA-SPD water/healthcare, also typed LOCAL), which sorts ahead of the ward. Separate defect, not fixed here.
  SELECT count(*) INTO n_points FROM _ca0469_points WHERE j->>'city_council' IS NOT NULL
     AND j->>'city_council' NOT IN (SELECT geo_id FROM _ca0469_target);
  IF n_points <> 5 THEN RAISE EXCEPTION 'CA_0469: only % of 5 city interior points resolve away from the target rows', n_points; END IF;
END $$;

DELETE FROM essentials.districts d USING _ca0469_target t WHERE d.id = t.id;

-- Post-verify.
DO $$
DECLARE
  n_left int; n_checked int; n_changed int; n_points_changed int; n_local int;
BEGIN
  SELECT count(*) INTO n_left FROM essentials.districts d JOIN _ca0469_target t ON t.id = d.id;
  IF n_left <> 0 THEN RAISE EXCEPTION 'CA_0469: % target row(s) survived the delete', n_left; END IF;

  SELECT count(*),
         count(*) FILTER (WHERE (b.j - 'city_council_name') IS DISTINCT FROM (connect.resolve_user_jurisdiction(b.user_id) - 'city_council_name')
                             OR ((SELECT count(DISTINCT d.label) FROM essentials.districts d
                                   WHERE d.district_type = 'LOCAL' AND d.geo_id = b.j->>'city_council') <= 1
                                 AND b.j->>'city_council_name' IS DISTINCT FROM connect.resolve_user_jurisdiction(b.user_id)->>'city_council_name'))
    INTO n_checked, n_changed
    FROM _ca0469_before b;
  IF n_checked = 0 THEN RAISE EXCEPTION 'CA_0469: gate examined no profiles'; END IF;
  -- city_council_name may differ ONLY for a profile whose council geo_id still carries several LOCAL labels (the known
  -- LIMIT 1 instability on geo_ids this file does not touch); everyone else is held to an identical answer.
  IF n_changed <> 0 THEN
    RAISE EXCEPTION 'CA_0469: % of % profiles resolve differently after the delete: %', n_changed, n_checked,
      (SELECT string_agg(DISTINCT k || ' ' || coalesce(b.j->>k, 'NULL') || ' -> ' ||
                         coalesce(connect.resolve_user_jurisdiction(b.user_id)->>k, 'NULL'), '; ')
         FROM _ca0469_before b, jsonb_object_keys(b.j) k
        WHERE b.j->>k IS DISTINCT FROM connect.resolve_user_jurisdiction(b.user_id)->>k);
  END IF;

  SELECT count(*) FILTER (WHERE p.j->>'city_council' IS DISTINCT FROM
                                connect.resolve_jurisdiction_at_point(p.lat, p.lng)->>'city_council')
    INTO n_points_changed FROM _ca0469_points p;
  IF n_points_changed <> 0 THEN RAISE EXCEPTION 'CA_0469: % city interior point(s) changed ward', n_points_changed; END IF;

  SELECT count(*) INTO n_local FROM essentials.districts
   WHERE district_type = 'LOCAL' AND geo_id IN ('0604982', '0622230', '0636546', '0655156', '0684200');
  IF n_local <> 0 THEN RAISE EXCEPTION 'CA_0469: % LOCAL row(s) still on the five city geo_ids', n_local; END IF;

  RAISE NOTICE 'CA_0469: 26 rows deleted; % profiles and 5 city points unchanged', n_checked;
END $$;

COMMIT;
