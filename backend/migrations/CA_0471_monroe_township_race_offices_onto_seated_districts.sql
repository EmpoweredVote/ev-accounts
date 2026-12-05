-- CA_0471 — Monroe County IN: move 20 township race offices onto the seated township districts; delete 11 duplicate
-- district rows. Created 2026-12-04 with Chris Andrews. Steward slot CA_0471. Step 4 of the council-label plan agreed
-- 2026-12-04 (guard: backend/scripts/check-council-label-ambiguity.mjs, defects list backend/data/council-label-defects.json).
--
-- WHY
--   Each of Monroe County's 11 townships carries two LOCAL district rows on one geo_id (G4040): an older
--   'Van Buren Township' row and the seated 'Monroe County: Van Buren Township Board' row. The member city-council
--   resolver (ORDER BY ..., geo_id LIMIT 1) picks between them at random; one member's profile flips between the two.
--
-- MEASURED 2026-12-04, before this migration
--   - The two loads split the work, they do not duplicate people. The older rows hold 20 offices ('X Township Board',
--     'X Township Trustee'; Bean Blossom and Polk only a trustee) with 0 office_terms, 0 politicians.office_id or
--     inform.politicians.district_id references, no chamber, and 44 races (2026 primary + general; CA_0128, CC_0273).
--     The newer rows hold every seated official and no race except Polk's board race (CA_0128 already put Polk's board
--     office on the newer row: this file does the same for the other 20).
--   - Each older office maps to exactly ONE target on its own geo_id: '... Board' -> LOCAL 'Monroe County: <title>',
--     '... Trustee' -> LOCAL_EXEC 'Monroe County: <title>'.
--   - Race lookup (electionService fetchDistrictRaceRows' join with MTFCC_DISTRICT_TYPE_GUARD, visibility window
--     dropped) per township before/after in a rolled-back transaction: 45 races, same ids, all 11 townships.
--   - Address search (buildDistrictQuery) at an interior point of each township: identical office sets before/after.
--     Positive control: none of the 20 moved offices is returned either way (no seated holder), so races are the only
--     reader this move can affect, and they are unchanged.
--
-- WHAT
--   1. UPDATE essentials.offices SET district_id = <target> for the 20 offices.
--   2. DELETE the 11 older district rows, then office-less.
--
-- OLD VALUES. Districts deleted (whole rows; reverse with json_populate_record as in CA_0469):
--   {"id":"19e5cb0c-dca2-4b02-a4e6-9bf68db2d997","external_id":null,"ocd_id":null,"label":"Bean Blossom Township","district_type":"LOCAL","district_id":"election-twp-bean-blossom","subtype":null,"state":"IN","city":null,"num_officials":null,"valid_from":null,"valid_to":null,"last_update_date":null,"mtfcc":"G4040","geo_id":"1810503808","is_judicial":null,"has_unknown_boundaries":null,"retention":null,"tiger_geoid":null,"government_id":null,"population":null,"population_source_year":null,"official_web_url":null,"census_unit_id":null,"representation_basis":"residency"}
--   {"id":"9b2870cc-90cf-46a9-9ba1-82a51b9d6075","external_id":null,"ocd_id":null,"label":"Benton Township","district_type":"LOCAL","district_id":"election-twp-benton","subtype":null,"state":"IN","city":null,"num_officials":null,"valid_from":null,"valid_to":null,"last_update_date":null,"mtfcc":"G4040","geo_id":"1810504816","is_judicial":null,"has_unknown_boundaries":null,"retention":null,"tiger_geoid":null,"government_id":null,"population":null,"population_source_year":null,"official_web_url":null,"census_unit_id":null,"representation_basis":"residency"}
--   {"id":"b8e6c0db-4d35-449d-bba6-8de5c6db34b6","external_id":null,"ocd_id":null,"label":"Bloomington Township","district_type":"LOCAL","district_id":"election-twp-bloomington","subtype":null,"state":"IN","city":null,"num_officials":null,"valid_from":null,"valid_to":null,"last_update_date":null,"mtfcc":"G4040","geo_id":"1810505878","is_judicial":null,"has_unknown_boundaries":null,"retention":null,"tiger_geoid":null,"government_id":null,"population":null,"population_source_year":null,"official_web_url":null,"census_unit_id":null,"representation_basis":"residency"}
--   {"id":"4c44ea8c-d596-4d8d-865e-ed6015bafe21","external_id":null,"ocd_id":null,"label":"Clear Creek Township","district_type":"LOCAL","district_id":"election-twp-clear-creek","subtype":null,"state":"IN","city":null,"num_officials":null,"valid_from":null,"valid_to":null,"last_update_date":null,"mtfcc":"G4040","geo_id":"1810513420","is_judicial":null,"has_unknown_boundaries":null,"retention":null,"tiger_geoid":null,"government_id":null,"population":null,"population_source_year":null,"official_web_url":null,"census_unit_id":null,"representation_basis":"residency"}
--   {"id":"a6686f0c-abd6-4773-b32d-efe5c3f84552","external_id":null,"ocd_id":null,"label":"Indian Creek Township","district_type":"LOCAL","district_id":"election-twp-indian-creek","subtype":null,"state":"IN","city":null,"num_officials":null,"valid_from":null,"valid_to":null,"last_update_date":null,"mtfcc":"G4040","geo_id":"1810536072","is_judicial":null,"has_unknown_boundaries":null,"retention":null,"tiger_geoid":null,"government_id":null,"population":null,"population_source_year":null,"official_web_url":null,"census_unit_id":null,"representation_basis":"residency"}
--   {"id":"cfa91e39-295c-4805-af5e-952654090d36","external_id":null,"ocd_id":null,"label":"Perry Township","district_type":"LOCAL","district_id":"election-twp-perry","subtype":null,"state":"IN","city":null,"num_officials":null,"valid_from":null,"valid_to":null,"last_update_date":null,"mtfcc":"G4040","geo_id":"1810559112","is_judicial":null,"has_unknown_boundaries":null,"retention":null,"tiger_geoid":null,"government_id":null,"population":null,"population_source_year":null,"official_web_url":null,"census_unit_id":null,"representation_basis":"residency"}
--   {"id":"c20560a6-1492-4625-99dc-8b297fda230b","external_id":null,"ocd_id":null,"label":"Polk Township","district_type":"LOCAL","district_id":"election-twp-polk","subtype":null,"state":"IN","city":null,"num_officials":null,"valid_from":null,"valid_to":null,"last_update_date":null,"mtfcc":"G4040","geo_id":"1810560984","is_judicial":null,"has_unknown_boundaries":null,"retention":null,"tiger_geoid":null,"government_id":null,"population":null,"population_source_year":null,"official_web_url":null,"census_unit_id":null,"representation_basis":"residency"}
--   {"id":"30cb14ae-2a6e-4cf9-a0bd-9770c0e15467","external_id":null,"ocd_id":null,"label":"Richland Township","district_type":"LOCAL","district_id":"election-twp-richland","subtype":null,"state":"IN","city":null,"num_officials":null,"valid_from":null,"valid_to":null,"last_update_date":null,"mtfcc":"G4040","geo_id":"1810564152","is_judicial":null,"has_unknown_boundaries":null,"retention":null,"tiger_geoid":null,"government_id":null,"population":null,"population_source_year":null,"official_web_url":null,"census_unit_id":null,"representation_basis":"residency"}
--   {"id":"47da6bd0-a4ee-4b86-ac51-7fc4d76d919a","external_id":null,"ocd_id":null,"label":"Salt Creek Township","district_type":"LOCAL","district_id":"election-twp-salt-creek","subtype":null,"state":"IN","city":null,"num_officials":null,"valid_from":null,"valid_to":null,"last_update_date":null,"mtfcc":"G4040","geo_id":"1810567590","is_judicial":null,"has_unknown_boundaries":null,"retention":null,"tiger_geoid":null,"government_id":null,"population":null,"population_source_year":null,"official_web_url":null,"census_unit_id":null,"representation_basis":"residency"}
--   {"id":"b08b3353-5186-4acc-ae6f-656f4251fd8d","external_id":null,"ocd_id":null,"label":"Van Buren Township","district_type":"LOCAL","district_id":"election-twp-van-buren","subtype":null,"state":"IN","city":null,"num_officials":null,"valid_from":null,"valid_to":null,"last_update_date":null,"mtfcc":"G4040","geo_id":"1810578542","is_judicial":null,"has_unknown_boundaries":null,"retention":null,"tiger_geoid":null,"government_id":null,"population":null,"population_source_year":null,"official_web_url":null,"census_unit_id":null,"representation_basis":"residency"}
--   {"id":"0ffb7273-b6a2-4653-b4e8-f8d2f3703175","external_id":null,"ocd_id":null,"label":"Washington Township","district_type":"LOCAL","district_id":"election-twp-washington","subtype":null,"state":"IN","city":null,"num_officials":null,"valid_from":null,"valid_to":null,"last_update_date":null,"mtfcc":"G4040","geo_id":"1810580828","is_judicial":null,"has_unknown_boundaries":null,"retention":null,"tiger_geoid":null,"government_id":null,"population":null,"population_source_year":null,"official_web_url":null,"census_unit_id":null,"representation_basis":"residency"}
--   Offices moved (office id -> old district_id); reverse with UPDATE essentials.offices SET district_id = <old>:
--   {"office":"0bbce550-0b3b-48cf-92b8-05dc6eb20eda","old_district":"47da6bd0-a4ee-4b86-ac51-7fc4d76d919a"}
--   {"office":"11be4cdb-141e-4675-a78e-8fecf45d9416","old_district":"c20560a6-1492-4625-99dc-8b297fda230b"}
--   {"office":"128f41d8-bcec-4be1-b04a-62b614168e2b","old_district":"47da6bd0-a4ee-4b86-ac51-7fc4d76d919a"}
--   {"office":"15ffa6a5-2af6-4b15-bc1c-3d9f900e2334","old_district":"30cb14ae-2a6e-4cf9-a0bd-9770c0e15467"}
--   {"office":"16cf2b08-aa20-461b-9264-61363b92558e","old_district":"b8e6c0db-4d35-449d-bba6-8de5c6db34b6"}
--   {"office":"18102de0-ca85-4957-9e78-5ba098c35660","old_district":"b8e6c0db-4d35-449d-bba6-8de5c6db34b6"}
--   {"office":"2025b982-3f1c-4a0d-9a1c-a24d46ac1a79","old_district":"4c44ea8c-d596-4d8d-865e-ed6015bafe21"}
--   {"office":"31b0fb7d-cfeb-4a28-a316-56f2331f3aef","old_district":"0ffb7273-b6a2-4653-b4e8-f8d2f3703175"}
--   {"office":"4f3f3a6d-9f8e-4079-a6f7-93e5c8a2869d","old_district":"9b2870cc-90cf-46a9-9ba1-82a51b9d6075"}
--   {"office":"54cfb4f6-37ff-4c84-bfa1-0695d1147712","old_district":"cfa91e39-295c-4805-af5e-952654090d36"}
--   {"office":"67df2778-1d86-4750-b76f-f4a363af6974","old_district":"4c44ea8c-d596-4d8d-865e-ed6015bafe21"}
--   {"office":"7d32174c-a987-4163-963e-05fc25f4a551","old_district":"a6686f0c-abd6-4773-b32d-efe5c3f84552"}
--   {"office":"a8c9cc56-47ca-4853-9c2f-87231ee547c1","old_district":"cfa91e39-295c-4805-af5e-952654090d36"}
--   {"office":"b7c1f2da-733c-4085-a57f-6aa019efbe2b","old_district":"b08b3353-5186-4acc-ae6f-656f4251fd8d"}
--   {"office":"c92cba7b-1443-4104-ab1f-d1ec98dd8a06","old_district":"0ffb7273-b6a2-4653-b4e8-f8d2f3703175"}
--   {"office":"ce3b4c4b-3e6b-44fd-bf5d-5dd407e0ac31","old_district":"30cb14ae-2a6e-4cf9-a0bd-9770c0e15467"}
--   {"office":"ce661f57-ef86-432e-8332-c59abbef4170","old_district":"a6686f0c-abd6-4773-b32d-efe5c3f84552"}
--   {"office":"d1d466c3-c4af-4f1e-8bb0-9a7bd163c829","old_district":"9b2870cc-90cf-46a9-9ba1-82a51b9d6075"}
--   {"office":"d7346490-6000-439b-97d6-e05f242a40bc","old_district":"b08b3353-5186-4acc-ae6f-656f4251fd8d"}
--   {"office":"d7d6bd6f-9f40-4895-b221-7819323f8a38","old_district":"19e5cb0c-dca2-4b02-a4e6-9bf68db2d997"}
--
-- GATE
--   Pre: 11 older rows, 20 offices, 44 races on them, 0 terms, 0 references, one target each.
--   Post: 0 older rows; the 20 offices sit on their targets with the same 44 races; 45 races still reach the 11
--   townships through LOCAL/LOCAL_EXEC (the G4040 arm of MTFCC_DISTRICT_TYPE_GUARD); each township geo_id carries one
--   LOCAL label; every Connected profile resolves identically except city_council_name on a geo_id that still carries
--   several labels; no profile or township point resolves an older label.
--   Tamper controls, one change each, each watched failing: a race moved off the 20 before the pre-check (44 -> 43),
--   one township left unmoved (older row survives), a race moved away after the move (43 of 44), Perry's board row
--   retyped LOCAL_EXEC (label gate; the first draft MISSED this, see the comment there), a single-label member's ward
--   relabelled (strict profile gate).
--   ▶ When the guard is on master, this PR deletes the 11 Monroe entries from its defects list.
--
-- IDEMPOTENT: a second run finds no older rows and the pre-check refuses with "already applied".

BEGIN;

CREATE TEMP TABLE _ca0471_map ON COMMIT DROP AS
SELECT o.id AS office_id, old.id AS old_district, old.geo_id, old.label AS old_label, t.id AS target
  FROM essentials.districts old
  JOIN essentials.offices o ON o.district_id = old.id
  LEFT JOIN essentials.districts t
    ON t.geo_id = old.geo_id AND t.label = 'Monroe County: ' || o.title
   AND t.district_type = CASE WHEN o.title ILIKE '%trustee%' THEN 'LOCAL_EXEC' ELSE 'LOCAL' END
 WHERE old.geo_id LIKE '18105%' AND old.mtfcc = 'G4040' AND old.district_type = 'LOCAL'
   AND old.label NOT LIKE 'Monroe County:%';

CREATE TEMP TABLE _ca0471_races ON COMMIT DROP AS
SELECT r.id, r.office_id FROM essentials.races r WHERE r.office_id IN (SELECT office_id FROM _ca0471_map);

CREATE TEMP TABLE _ca0471_before ON COMMIT DROP AS
SELECT user_id, connect.resolve_user_jurisdiction(user_id) AS j
  FROM connect.connected_profiles
 WHERE encrypted_lat IS NOT NULL AND encrypted_lng IS NOT NULL AND location_consent = true;

-- Pre-check.
DO $$
DECLARE n_old int; n_off int; n_tgt int; n_races int; n_terms int; n_refs int;
BEGIN
  SELECT count(DISTINCT old_district), count(*), count(DISTINCT target) INTO n_old, n_off, n_tgt FROM _ca0471_map;
  IF n_old = 0 THEN RAISE EXCEPTION 'CA_0471: no older township rows; already applied?'; END IF;
  IF n_old <> 11 OR n_off <> 20 OR n_tgt <> 20 THEN
    RAISE EXCEPTION 'CA_0471: expected 11 rows / 20 offices / 20 distinct targets, found % / % / %', n_old, n_off, n_tgt;
  END IF;
  SELECT count(*) INTO n_races FROM _ca0471_races;
  IF n_races <> 44 THEN RAISE EXCEPTION 'CA_0471: expected 44 races on the moved offices, found %', n_races; END IF;
  SELECT count(*) INTO n_terms FROM essentials.office_terms WHERE office_id IN (SELECT office_id FROM _ca0471_map);
  SELECT (SELECT count(*) FROM essentials.politicians WHERE office_id IN (SELECT office_id FROM _ca0471_map))
       + (SELECT count(*) FROM inform.politicians WHERE district_id IN (SELECT old_district::text FROM _ca0471_map))
    INTO n_refs;
  IF n_terms + n_refs <> 0 THEN RAISE EXCEPTION 'CA_0471: moved offices carry % term(s) and % reference(s)', n_terms, n_refs; END IF;
END $$;

CREATE TEMP TABLE _ca0471_reach_before ON COMMIT DROP AS
SELECT count(*) AS n FROM essentials.races r JOIN essentials.offices o ON o.id = r.office_id
  JOIN essentials.districts d ON d.id = o.district_id
 WHERE d.geo_id IN (SELECT geo_id FROM _ca0471_map) AND d.district_type IN ('LOCAL', 'LOCAL_EXEC');

UPDATE essentials.offices o SET district_id = m.target FROM _ca0471_map m WHERE o.id = m.office_id;

DELETE FROM essentials.districts d
 WHERE d.id IN (SELECT old_district FROM _ca0471_map)
   AND NOT EXISTS (SELECT 1 FROM essentials.offices o WHERE o.district_id = d.id);

-- Post-verify.
DO $$
DECLARE n_left int; n_on int; n_races int; n_reach int; n_reach0 int; n_multi int; n_checked int; n_other int; n_old_name int; n_points int;
BEGIN
  SELECT count(*) INTO n_left FROM essentials.districts WHERE id IN (SELECT old_district FROM _ca0471_map);
  IF n_left <> 0 THEN RAISE EXCEPTION 'CA_0471: % older row(s) survived', n_left; END IF;

  SELECT count(*) INTO n_on FROM essentials.offices o JOIN _ca0471_map m ON m.office_id = o.id WHERE o.district_id = m.target;
  IF n_on <> 20 THEN RAISE EXCEPTION 'CA_0471: only % of 20 offices sit on their target', n_on; END IF;

  SELECT count(*) INTO n_races FROM essentials.races r JOIN _ca0471_races b ON b.id = r.id AND b.office_id = r.office_id;
  IF n_races <> 44 THEN RAISE EXCEPTION 'CA_0471: only % of 44 races still point at their office', n_races; END IF;

  SELECT n INTO n_reach0 FROM _ca0471_reach_before;
  SELECT count(*) INTO n_reach FROM essentials.races r JOIN essentials.offices o ON o.id = r.office_id
    JOIN essentials.districts d ON d.id = o.district_id
   WHERE d.geo_id IN (SELECT geo_id FROM _ca0471_map) AND d.district_type IN ('LOCAL', 'LOCAL_EXEC');
  IF n_reach <> n_reach0 OR n_reach <> 45 THEN RAISE EXCEPTION 'CA_0471: races reaching the townships % -> % (expected 45)', n_reach0, n_reach; END IF;

  -- Counted from the 11 geo_ids, not from the LOCAL rows: a township left with NO LOCAL row must fail too (the first
  -- draft grouped LOCAL rows and passed a tamper that retyped Perry's board row away).
  SELECT count(*) INTO n_multi FROM (SELECT DISTINCT geo_id FROM _ca0471_map) g
   WHERE (SELECT array_agg(DISTINCT d.label) FROM essentials.districts d WHERE d.district_type = 'LOCAL' AND d.geo_id = g.geo_id)
         IS DISTINCT FROM ARRAY[(SELECT max(d.label) FROM essentials.districts d
                                  WHERE d.geo_id = g.geo_id AND d.label LIKE 'Monroe County: % Township Board')];
  IF n_multi <> 0 THEN RAISE EXCEPTION 'CA_0471: % of 11 townships do not carry exactly one LOCAL label, their board', n_multi; END IF;

  SELECT count(*),
         count(*) FILTER (WHERE (b.j - 'city_council_name') IS DISTINCT FROM (connect.resolve_user_jurisdiction(b.user_id) - 'city_council_name')
                             OR (coalesce(b.j->>'city_council', '') NOT IN (SELECT geo_id FROM _ca0471_map)
                                 AND (SELECT count(DISTINCT d.label) FROM essentials.districts d
                                       WHERE d.district_type = 'LOCAL' AND d.geo_id = b.j->>'city_council') <= 1
                                 AND b.j->>'city_council_name' IS DISTINCT FROM connect.resolve_user_jurisdiction(b.user_id)->>'city_council_name')),
         count(*) FILTER (WHERE connect.resolve_user_jurisdiction(b.user_id)->>'city_council_name' IN (SELECT old_label FROM _ca0471_map))
    INTO n_checked, n_other, n_old_name
    FROM _ca0471_before b;
  IF n_checked = 0 THEN RAISE EXCEPTION 'CA_0471: gate examined no profiles'; END IF;
  IF n_other <> 0 THEN
    RAISE EXCEPTION 'CA_0471: % of % profiles changed beyond the allowed name change: %', n_other, n_checked,
      (SELECT string_agg(DISTINCT k || ' ' || coalesce(b.j->>k, 'NULL') || ' -> ' ||
                         coalesce(connect.resolve_user_jurisdiction(b.user_id)->>k, 'NULL'), '; ')
         FROM _ca0471_before b, jsonb_object_keys(b.j) k
        WHERE b.j->>k IS DISTINCT FROM connect.resolve_user_jurisdiction(b.user_id)->>k);
  END IF;
  IF n_old_name <> 0 THEN RAISE EXCEPTION 'CA_0471: % profile(s) still resolve an older township label', n_old_name; END IF;

  SELECT count(*) INTO n_points FROM essentials.geofence_boundaries gb
   WHERE gb.mtfcc = 'G4040' AND gb.geo_id IN (SELECT geo_id FROM _ca0471_map)
     AND connect.resolve_jurisdiction_at_point(public.ST_Y(public.ST_PointOnSurface(gb.geometry)),
                                               public.ST_X(public.ST_PointOnSurface(gb.geometry)))->>'city_council_name'
         IN (SELECT old_label FROM _ca0471_map);
  IF n_points <> 0 THEN RAISE EXCEPTION 'CA_0471: % township point(s) still resolve an older label', n_points; END IF;

  RAISE NOTICE 'CA_0471: 20 offices moved, 11 rows deleted, 45 races still reach; % profiles checked', n_checked;
END $$;

COMMIT;
