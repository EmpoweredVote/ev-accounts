-- CA_0470 — move four non-council offices' districts from LOCAL to LOCAL_EXEC (two clerks, two constables).
-- Created 2026-12-04 with Chris Andrews. Steward slot CA_0470. Step 3 of the council-label plan agreed 2026-12-04
-- (guard: backend/scripts/check-council-label-ambiguity.mjs, defects list backend/data/council-label-defects.json).
--
-- WHY
--   connect.resolve_jurisdiction_at_point fills a member's "City Council" from LOCAL districts, ORDER BY ..., geo_id
--   LIMIT 1. These four district rows hold one non-council office each but are typed LOCAL on the same city or
--   township geo_id as a council, so they compete to be the member's city council:
--     1805860     Bloomington (G4110)       'Bloomington City Clerk'            beside 'At-Large'
--     1820800     Ellettsville (G4110)      'Ellettsville Town Clerk/Treasurer' beside 'District 1'..'District 3', 'Ellettsville'
--     1809711512  Center Twp, Marion (G4040) '... Small Claims Court Constable' beside 'District 1'..'District 5'
--     1809780144  Warren Twp, Marion (G4040) '... Small Claims Court Constable' beside 'District 1'..'District 5'
--   Mayors and township trustees already sit in LOCAL_EXEC, and so do 15 other clerks. Agreed with Chris Andrews
--   2026-12-04: move these four there. Only Bloomington becomes unambiguous; the other three still need step 5.
--
-- MEASURED 2026-12-04, before this migration
--   - Address search: buildDistrictQuery (src/lib/districtQueries.ts) run at an interior point of each of the four
--     areas, before and after this UPDATE in one rolled-back transaction: 48/68/61/44 rows before and after, and the
--     only difference is district_type on the moved office (LOCAL -> LOCAL_EXEC). GEOFENCE_DISTRICT_JOIN and
--     geoIdGuard.ts admit both types on G4040, G4110 and G4120, so the four officials stay reachable.
--   - Each row holds exactly one office, titled as its label. No other column changes.
--
-- OLD VALUES (each row before, whole). Only district_type changes. To reverse exactly:
--   UPDATE essentials.districts SET district_type = 'LOCAL' WHERE id IN ('cf143e4d-5393-4840-98b3-6105f03e97a5',
--     '3aae0255-3833-4ebd-b788-36b153f24b82', 'afec1c66-a30a-4c5e-87de-f76617e9e9ad', '41fdbac5-2d5e-4882-b824-7e0a71ce4890');
--   {"id":"cf143e4d-5393-4840-98b3-6105f03e97a5","external_id":210487,"ocd_id":"ocd-division/country:us/state:in/place:bloomington","label":"Bloomington City Clerk","district_type":"LOCAL","district_id":"","subtype":"","state":"IN","city":"","num_officials":0,"valid_from":"","valid_to":"","last_update_date":"","mtfcc":"G4110","geo_id":"1805860","is_judicial":false,"has_unknown_boundaries":false,"retention":false,"tiger_geoid":null,"government_id":null,"population":null,"population_source_year":null,"official_web_url":null,"census_unit_id":null,"representation_basis":"residency"}
--   {"id":"3aae0255-3833-4ebd-b788-36b153f24b82","external_id":71963,"ocd_id":"ocd-division/country:us/state:in/county:marion/place:center","label":"Marion County: Center Township Small Claims Court Constable","district_type":"LOCAL","district_id":"","subtype":"","state":"IN","city":"","num_officials":0,"valid_from":"","valid_to":"","last_update_date":"","mtfcc":"G4040","geo_id":"1809711512","is_judicial":false,"has_unknown_boundaries":false,"retention":false,"tiger_geoid":null,"government_id":null,"population":null,"population_source_year":null,"official_web_url":null,"census_unit_id":null,"representation_basis":"residency"}
--   {"id":"41fdbac5-2d5e-4882-b824-7e0a71ce4890","external_id":73696,"ocd_id":"ocd-division/country:us/state:in/place:warren","label":"Marion County: Warren Township Small Claims Court Constable","district_type":"LOCAL","district_id":"","subtype":"","state":"IN","city":"","num_officials":0,"valid_from":"","valid_to":"","last_update_date":"","mtfcc":"G4040","geo_id":"1809780144","is_judicial":false,"has_unknown_boundaries":false,"retention":false,"tiger_geoid":null,"government_id":null,"population":null,"population_source_year":null,"official_web_url":null,"census_unit_id":null,"representation_basis":"residency"}
--   {"id":"afec1c66-a30a-4c5e-87de-f76617e9e9ad","external_id":251692,"ocd_id":"ocd-division/country:us/state:in/place:ellettsville","label":"Ellettsville Town Clerk/Treasurer","district_type":"LOCAL","district_id":"","subtype":"","state":"IN","city":"","num_officials":0,"valid_from":"","valid_to":"","last_update_date":"","mtfcc":"G4110","geo_id":"1820800","is_judicial":false,"has_unknown_boundaries":false,"retention":false,"tiger_geoid":null,"government_id":null,"population":null,"population_source_year":null,"official_web_url":null,"census_unit_id":null,"representation_basis":"residency"}
--
-- GATE
--   Pre: exactly these four rows, LOCAL, labels as above, one office each.
--   Post: all four LOCAL_EXEC; each geo_id's LOCAL label set is the old set minus the moved label, nothing else;
--   every Connected profile resolves identically, except city_council_name on these four geo_ids, which may change
--   but never to a moved label; an interior point of each area never resolves to a moved label.
--   ⚠ city_council_name is also allowed to differ for a profile whose council geo_id STILL carries several LOCAL
--   labels (the known LIMIT 1 instability, CA_0466 header): the first dry run failed on exactly that, with the Van Buren
--   Township member flipping between its two duplicate labels (step 4), a geo_id this file does not touch. A profile on
--   a single-label geo_id is held strict. That same run showed the Center Township member resolving the constable as
--   their city council, the defect this file removes.
--   Tamper controls, one change each, each watched failing: a target label altered before the pre-check (pre-check,
--   3 of 4), one row left LOCAL (3 of 4 LOCAL_EXEC), a council row moved too (label-set gate), a single-label member's
--   ward relabelled (strict profile gate). Dry run passed 3 of 3 after the gate change.
--   ▶ When the guard (check-council-label-ambiguity.mjs) is on master, this PR deletes the 1805860 entry from its
--     defects list and refreshes the fingerprints of 1820800, 1809711512 and 1809780144.
--
-- IDEMPOTENT: a second run finds the rows already LOCAL_EXEC and the pre-check refuses with "already applied".

BEGIN;

CREATE TEMP TABLE _ca0470_target ON COMMIT DROP AS
SELECT * FROM (VALUES
  ('cf143e4d-5393-4840-98b3-6105f03e97a5'::uuid, '1805860',    'Bloomington City Clerk'),
  ('afec1c66-a30a-4c5e-87de-f76617e9e9ad'::uuid, '1820800',    'Ellettsville Town Clerk/Treasurer'),
  ('3aae0255-3833-4ebd-b788-36b153f24b82'::uuid, '1809711512', 'Marion County: Center Township Small Claims Court Constable'),
  ('41fdbac5-2d5e-4882-b824-7e0a71ce4890'::uuid, '1809780144', 'Marion County: Warren Township Small Claims Court Constable')
) v(id, geo_id, label);

CREATE TEMP TABLE _ca0470_labels_before ON COMMIT DROP AS
SELECT d.geo_id, array_agg(DISTINCT d.label ORDER BY d.label) AS labels
  FROM essentials.districts d
 WHERE d.district_type = 'LOCAL' AND d.geo_id IN (SELECT geo_id FROM _ca0470_target)
 GROUP BY d.geo_id;

CREATE TEMP TABLE _ca0470_before ON COMMIT DROP AS
SELECT user_id, connect.resolve_user_jurisdiction(user_id) AS j
  FROM connect.connected_profiles
 WHERE encrypted_lat IS NOT NULL AND encrypted_lng IS NOT NULL AND location_consent = true;

-- Pre-check.
DO $$
DECLARE n_match int; n_exec int;
BEGIN
  SELECT count(*) FILTER (WHERE d.district_type = 'LOCAL_EXEC') INTO n_exec
    FROM essentials.districts d JOIN _ca0470_target t ON t.id = d.id;
  IF n_exec = 4 THEN RAISE EXCEPTION 'CA_0470: all four rows are already LOCAL_EXEC; already applied'; END IF;

  SELECT count(*) INTO n_match
    FROM essentials.districts d JOIN _ca0470_target t ON t.id = d.id
   WHERE d.district_type = 'LOCAL' AND d.geo_id = t.geo_id AND d.label = t.label
     AND (SELECT count(*) FROM essentials.offices o WHERE o.district_id = d.id) = 1;
  IF n_match <> 4 THEN RAISE EXCEPTION 'CA_0470: expected 4 matching LOCAL rows with one office each, found %; re-measure', n_match; END IF;
END $$;

UPDATE essentials.districts d SET district_type = 'LOCAL_EXEC'
  FROM _ca0470_target t
 WHERE d.id = t.id AND d.district_type = 'LOCAL';

-- Post-verify.
DO $$
DECLARE n_exec int; n_bad_sets int; n_checked int; n_other int; n_bad_name int; n_points int;
BEGIN
  SELECT count(*) INTO n_exec FROM essentials.districts d JOIN _ca0470_target t ON t.id = d.id WHERE d.district_type = 'LOCAL_EXEC';
  IF n_exec <> 4 THEN RAISE EXCEPTION 'CA_0470: only % of 4 rows are LOCAL_EXEC', n_exec; END IF;

  -- Each geo_id's LOCAL labels = the old set minus exactly the moved label.
  SELECT count(*) INTO n_bad_sets
    FROM _ca0470_labels_before b JOIN _ca0470_target t ON t.geo_id = b.geo_id
   WHERE (SELECT array_agg(DISTINCT d.label ORDER BY d.label) FROM essentials.districts d
           WHERE d.district_type = 'LOCAL' AND d.geo_id = b.geo_id)
         IS DISTINCT FROM array_remove(b.labels, t.label);
  IF n_bad_sets <> 0 THEN RAISE EXCEPTION 'CA_0470: % geo_id(s) lost or gained a LOCAL label other than the moved one', n_bad_sets; END IF;

  SELECT count(*),
         count(*) FILTER (WHERE (b.j - 'city_council_name') IS DISTINCT FROM (connect.resolve_user_jurisdiction(b.user_id) - 'city_council_name')
                             OR (coalesce(b.j->>'city_council', '') NOT IN (SELECT geo_id FROM _ca0470_target)
                                 AND (SELECT count(DISTINCT d.label) FROM essentials.districts d
                                       WHERE d.district_type = 'LOCAL' AND d.geo_id = b.j->>'city_council') <= 1
                                 AND b.j->>'city_council_name' IS DISTINCT FROM connect.resolve_user_jurisdiction(b.user_id)->>'city_council_name')),
         count(*) FILTER (WHERE connect.resolve_user_jurisdiction(b.user_id)->>'city_council_name' IN (SELECT label FROM _ca0470_target))
    INTO n_checked, n_other, n_bad_name
    FROM _ca0470_before b;
  IF n_checked = 0 THEN RAISE EXCEPTION 'CA_0470: gate examined no profiles'; END IF;
  IF n_other <> 0 THEN
    RAISE EXCEPTION 'CA_0470: % of % profiles changed outside city_council_name on the four geo_ids: %', n_other, n_checked,
      (SELECT string_agg(DISTINCT k || ' ' || coalesce(b.j->>k, 'NULL') || ' -> ' ||
                         coalesce(connect.resolve_user_jurisdiction(b.user_id)->>k, 'NULL'), '; ')
         FROM _ca0470_before b, jsonb_object_keys(b.j) k
        WHERE b.j->>k IS DISTINCT FROM connect.resolve_user_jurisdiction(b.user_id)->>k);
  END IF;
  IF n_bad_name <> 0 THEN RAISE EXCEPTION 'CA_0470: % profile(s) still resolve a moved label as city council', n_bad_name; END IF;

  SELECT count(*) INTO n_points
    FROM essentials.geofence_boundaries gb
    JOIN _ca0470_target t ON t.geo_id = gb.geo_id AND gb.mtfcc IN ('G4110', 'G4040')
   WHERE connect.resolve_jurisdiction_at_point(public.ST_Y(public.ST_PointOnSurface(gb.geometry)),
                                               public.ST_X(public.ST_PointOnSurface(gb.geometry)))->>'city_council_name'
         IN (SELECT label FROM _ca0470_target);
  IF n_points <> 0 THEN RAISE EXCEPTION 'CA_0470: % area interior point(s) still resolve a moved label', n_points; END IF;

  RAISE NOTICE 'CA_0470: 4 rows now LOCAL_EXEC; % profiles checked', n_checked;
END $$;

COMMIT;
