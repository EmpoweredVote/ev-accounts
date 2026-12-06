-- CA_0473 — Indianapolis City-County Council districts COUNTY -> LOCAL, and rank council candidates by what the body is.
-- Created 2026-12-05 with Chris Andrews. Steward slot CA_0473. Step 6 of the council-label plan agreed 2026-12-04
-- (guard: backend/scripts/check-council-label-ambiguity.mjs, defects list backend/data/council-label-defects.json).
-- Option A, chosen by Chris Andrews 2026-12-05 over "retype only" (B) and "leave it" (C).
--
-- WHY
--   Indianapolis and Marion County are one consolidated government (Unigov); its 25-member City-County Council is the
--   city council for every Indianapolis address. Its 25 districts sit on X0062 (the Indiana county-council layer) typed
--   COUNTY, so connect.resolve_jurisdiction_at_point, which takes a member's city council only from LOCAL rows, never
--   offers them. Measured 2026-12-04 at 104 sample points: most Indianapolis points resolve NO city council, and points
--   in Center and Warren townships resolve the township's small-claims constable or board as the "city council". The one
--   Connected member in Marion County resolves Center Township's constable today and District 13 after this file.
--
--   Retyping alone (B) is wrong, measured: X layers rank first and then sort by geo_id, and '1809700010' sorts ahead of
--   'lawrence-in-council-district-3', so every sample point in Lawrence and Beech Grove (excluded cities inside Marion
--   County with their own councils and ward maps) moved from its own ward to an Indianapolis district (12 of 12).
--
-- WHAT
--   1. district_type COUNTY -> LOCAL on the 25 Marion County X0062 rows (geo_id 1809700001..25). Nothing else on them.
--   2. CREATE OR REPLACE connect.resolve_jurisdiction_at_point with ONE change, the first ORDER BY key of the city
--      council pick. Everything else is the CA_0466 definition, byte for byte.
--        OLD:  CASE WHEN gb.mtfcc LIKE 'X%' THEN 0 ELSE 1 END,
--        NEW:  CASE WHEN gb.mtfcc LIKE 'X%' AND gb.mtfcc <> 'X0062' THEN 0   -- ward maps
--                   WHEN gb.mtfcc = 'G4110' THEN 1                          -- the city's own council
--                   WHEN gb.mtfcc = 'X0062' THEN 2                          -- consolidated city-county council
--                   ELSE 3 END,                                             -- township (G4040) and CDP (G4120) boards
--      The old rule tied G4110, G4040 and G4120 and broke the tie on geo_id, so a township board could beat a town's
--      council by sort order. Measured: outside Marion County that changes exactly 3 of 12 city-township overlap points,
--      all in Monroe County, each from a township board to the town it sits in (Ellettsville x2, Stinesville x1).
--
-- OLD VALUES
--   district_type was 'COUNTY' on all 25 ids below. Reverse: UPDATE essentials.districts SET district_type = 'COUNTY'
--   WHERE id IN (<the 25 ids>); and re-run the function body from CA_0466_county_name_from_boundary.sql.
--   '427a4619-4157-4d75-9b67-a516185005d3', 'b95a2995-5daf-4bb6-83ee-5809ce551446', '2b1542e4-b0f8-4793-bfaf-7e9bb7644a51'
--   '06c55ac4-b343-4012-b0c8-275a26cf8291', 'b5c243f5-fc3d-4caa-ab2d-3d3f2e28243f', '1422a33e-799e-4b4b-83f5-e24cfa531734'
--   '5693a79a-ab4e-4928-ab81-d0be72715806', 'abce55c8-f6c2-40cb-b920-1c4f38d5a5dc', '19a6d5d5-7656-4997-a668-f022e0ac3318'
--   '28e18934-c01d-4666-8112-24ed9004d653', '483b1679-0138-4523-a32b-f12cbc0ddfa0', '2af14486-e240-4aa4-bf25-1771c2f35266'
--   '514e01b3-a06a-490e-9e89-da16aec083a3', '58c7e560-957d-444a-9c8e-cd798a4bbb50', '38010b72-1ab6-4e7e-ae15-b9a3dc20e172'
--   'bab5766c-f6c9-475f-9a7e-f3baeb31098e', 'a4b258a4-6707-49fe-8206-d7e677a5bc3f', 'cf3de5f7-2500-4c51-9f24-bc2c349e8ca7'
--   'dd7bf973-3ada-428e-87fe-69fa1a2ab972', '2b694b89-2322-4990-a950-684d96e9fce3', '6a0324a0-0a58-4117-a16e-f05a2a930522'
--   '04e324ae-5146-404e-bb5b-2c98ccab10c2', 'f3072621-0796-41c9-a5d6-88c49e70234a', '4b47009c-bb38-4742-baec-898710892cee'
--   '31aa4a6a-c586-4b76-8912-f2a47b0c916e'
--
-- OTHER READERS OF district_type, CHECKED 2026-12-05
--   - Address search (districtQueries GEOFENCE_DISTRICT_JOIN) and race lookup (geoIdGuard MTFCC_DISTRICT_TYPE_GUARD):
--     the X catch-all admits LOCAL and COUNTY, so the same rows match.
--   - essentials frontend groupHierarchy.js: LOCAL and COUNTY are both the Local tier and both group under the
--     government name (Marion County); a LOCAL council beside COUNTY row officers is the Macon-Bibb shape it already tests.
--   - readrankService frame: X + COUNTY framed the race by its county, X + LOCAL by a city. The same PR keeps X0062 on
--     the county frame, so "Marion County" does not become "Indianapolis city (balance)" or "Lawrence".
--     Measured in one rolled-back transaction: today all 25 frame as 'Marion County'; LOCAL with the old code splits
--     them across Beech Grove, Indianapolis city (balance), Lawrence, Meridian Hills and Speedway; LOCAL with the new
--     code, 'Marion County' again. 🔴 APPLY THIS FILE ONLY AFTER THAT CODE IS DEPLOYED, or read-rank reframes them.
--   - Address search measured the same way at 32 Marion points (every council district, and each part of one inside
--     Lawrence or Beech Grove): the same offices before and after at 32 of 32, the councillor present at all 32, and
--     typed LOCAL after at all 32 (the retype was visible to the code under test).
--   - topicApplicability, campaignFinance*: both types are in the same local set. getRepresentativesByJurisdiction
--     reads no city council. Body-completeness and reachability: every row keeps its office and polygon.
--
-- GATE
--   Pre: refuse unless the 25 ids are X0062/COUNTY, each holds exactly one City-County Council office, 25 X0062
--   boundaries exist for Marion, and the live function still carries the OLD ranking (else: already applied).
--   Post: (1) the 25 are LOCAL; (2) every Marion sample point outside Lawrence and Beech Grove names an Indianapolis
--   district, and the district covering its point; (3) every sample point inside Lawrence or Beech Grove names that
--   city's own council, never an Indianapolis district; (4) outside Marion, every city-township overlap point whose
--   council changed moved from a township to the town or city that contains it, and exactly 3 changed; (5) every
--   Connected profile resolves the same, except a profile whose new council is an Indianapolis district (city_council
--   and its name may change there, nothing else), and city_council_name elsewhere only on geo_ids that still carry
--   several LOCAL labels (the known LIMIT 1 instability).
--   Tamper controls, each watched failing ON ITS OWN GATE (an earlier gate switched off where one caught it first):
--   one row pre-set to LOCAL (pre-check); one row left COUNTY (gate 1; with gate 1 off, gate 2 '1809700005 -> NULL');
--   the old ranking kept, i.e. option B (gate 3, 10 Lawrence/Beech Grove points); G4110 ranked below townships or tied
--   with them as before (gate 4 count, 0 of 12 changed); Bloomington ward 3 deleted (gate 4 rule, '180586000003 ->
--   1805860'); a non-Marion member's council row deleted (gate 5). ⚠ No ranking tamper can reach gate 4's rule on
--   today's data: every overlap point outside the three towns sits on a ward map, which ranks first either way.

BEGIN;

CREATE TEMP TABLE _ca0473_target ON COMMIT DROP AS
SELECT d.id, d.geo_id FROM essentials.districts d WHERE d.id IN (
  '427a4619-4157-4d75-9b67-a516185005d3', 'b95a2995-5daf-4bb6-83ee-5809ce551446', '2b1542e4-b0f8-4793-bfaf-7e9bb7644a51',
  '06c55ac4-b343-4012-b0c8-275a26cf8291', 'b5c243f5-fc3d-4caa-ab2d-3d3f2e28243f', '1422a33e-799e-4b4b-83f5-e24cfa531734',
  '5693a79a-ab4e-4928-ab81-d0be72715806', 'abce55c8-f6c2-40cb-b920-1c4f38d5a5dc', '19a6d5d5-7656-4997-a668-f022e0ac3318',
  '28e18934-c01d-4666-8112-24ed9004d653', '483b1679-0138-4523-a32b-f12cbc0ddfa0', '2af14486-e240-4aa4-bf25-1771c2f35266',
  '514e01b3-a06a-490e-9e89-da16aec083a3', '58c7e560-957d-444a-9c8e-cd798a4bbb50', '38010b72-1ab6-4e7e-ae15-b9a3dc20e172',
  'bab5766c-f6c9-475f-9a7e-f3baeb31098e', 'a4b258a4-6707-49fe-8206-d7e677a5bc3f', 'cf3de5f7-2500-4c51-9f24-bc2c349e8ca7',
  'dd7bf973-3ada-428e-87fe-69fa1a2ab972', '2b694b89-2322-4990-a950-684d96e9fce3', '6a0324a0-0a58-4117-a16e-f05a2a930522',
  '04e324ae-5146-404e-bb5b-2c98ccab10c2', 'f3072621-0796-41c9-a5d6-88c49e70234a', '4b47009c-bb38-4742-baec-898710892cee',
  '31aa4a6a-c586-4b76-8912-f2a47b0c916e');

-- Sample points. Marion: one interior point per council district, plus one per district x place it crosses
-- (Indianapolis balance, Lawrence, Beech Grove, Southport, Speedway; Center, Warren, Lawrence, Wayne townships).
CREATE TEMP TABLE _ca0473_marion ON COMMIT DROP AS
WITH cc AS (SELECT geo_id, geometry g FROM essentials.geofence_boundaries WHERE mtfcc = 'X0062' AND geo_id LIKE '18097000%'),
     pl AS (SELECT geo_id, mtfcc, geometry g FROM essentials.geofence_boundaries
             WHERE (mtfcc = 'G4110' AND geo_id IN ('1842426', '1804204', '1836003', '1871828', '1871486'))
                OR (mtfcc = 'G4040' AND geo_id IN ('1809711512', '1809780144', '1809742444', '1809781800'))),
     p AS (SELECT cc.geo_id AS council, public.ST_PointOnSurface(cc.g) AS pt FROM cc
           UNION ALL
           SELECT cc.geo_id, public.ST_PointOnSurface(public.ST_Intersection(cc.g, pl.g)) FROM cc JOIN pl ON public.ST_Intersects(cc.g, pl.g)
            WHERE public.ST_Area(public.ST_Intersection(cc.g, pl.g)) > 1e-7)
SELECT p.council, public.ST_Y(p.pt) AS lat, public.ST_X(p.pt) AS lng,
       (SELECT gb.geo_id FROM essentials.geofence_boundaries gb
         WHERE gb.mtfcc = 'G4110' AND gb.geo_id IN ('1842426', '1804204') AND public.ST_Covers(gb.geometry, p.pt) LIMIT 1) AS own_city
  FROM p;

-- Outside Marion: one point per overlap of a city (G4110) and a township or CDP (G4040/G4120) that both carry LOCAL rows.
CREATE TEMP TABLE _ca0473_overlap ON COMMIT DROP AS
WITH cityl AS (SELECT gb.geo_id, gb.geometry g FROM essentials.geofence_boundaries gb
                WHERE gb.mtfcc = 'G4110' AND EXISTS (SELECT 1 FROM essentials.districts d WHERE d.geo_id = gb.geo_id AND d.district_type = 'LOCAL')),
     twpl AS (SELECT gb.geo_id, gb.geometry g FROM essentials.geofence_boundaries gb
                WHERE gb.mtfcc IN ('G4040', 'G4120') AND gb.geo_id NOT LIKE '18097%'
                  AND EXISTS (SELECT 1 FROM essentials.districts d WHERE d.geo_id = gb.geo_id AND d.district_type = 'LOCAL'))
SELECT a.geo_id AS city, b.geo_id AS twp,
       public.ST_Y(public.ST_PointOnSurface(public.ST_Intersection(a.g, b.g))) AS lat,
       public.ST_X(public.ST_PointOnSurface(public.ST_Intersection(a.g, b.g))) AS lng
  FROM cityl a JOIN twpl b ON public.ST_Intersects(a.g, b.g)
 WHERE public.ST_Area(public.ST_Intersection(a.g, b.g)) > 1e-7;

ALTER TABLE _ca0473_overlap ADD COLUMN j jsonb;
UPDATE _ca0473_overlap SET j = connect.resolve_jurisdiction_at_point(lat, lng);

CREATE TEMP TABLE _ca0473_before ON COMMIT DROP AS
SELECT user_id, connect.resolve_user_jurisdiction(user_id) AS j
  FROM connect.connected_profiles
 WHERE encrypted_lat IS NOT NULL AND encrypted_lng IS NOT NULL AND location_consent = true;

-- Pre-check.
DO $$
DECLARE n_target int; n_shape int; n_bounds int; n_marion int; n_overlap int; src text;
BEGIN
  SELECT count(*) INTO n_target FROM _ca0473_target;
  IF n_target <> 25 THEN RAISE EXCEPTION 'CA_0473: expected 25 target rows, found %', n_target; END IF;
  SELECT count(*) INTO n_shape FROM essentials.districts d JOIN _ca0473_target t ON t.id = d.id
   WHERE d.mtfcc = 'X0062' AND d.district_type = 'COUNTY' AND d.geo_id LIKE '18097000%'
     AND (SELECT count(*) FROM essentials.offices o JOIN essentials.chambers c ON c.id = o.chamber_id
           WHERE o.district_id = d.id AND c.name = 'City-County Council') = 1
     AND (SELECT count(*) FROM essentials.offices o WHERE o.district_id = d.id) = 1;
  IF n_shape = 0 AND (SELECT count(*) FROM essentials.districts d JOIN _ca0473_target t ON t.id = d.id WHERE d.district_type = 'LOCAL') = 25 THEN
    RAISE EXCEPTION 'CA_0473: the 25 rows are already LOCAL; already applied?';
  END IF;
  IF n_shape <> 25 THEN RAISE EXCEPTION 'CA_0473: only % of 25 rows are X0062/COUNTY with one City-County Council office', n_shape; END IF;
  SELECT count(*) INTO n_bounds FROM essentials.geofence_boundaries WHERE mtfcc = 'X0062' AND geo_id LIKE '18097000%';
  IF n_bounds <> 25 THEN RAISE EXCEPTION 'CA_0473: expected 25 Marion X0062 boundaries, found %', n_bounds; END IF;
  SELECT prosrc INTO src FROM pg_proc WHERE oid = 'connect.resolve_jurisdiction_at_point(double precision,double precision)'::regprocedure;
  IF position('CASE WHEN gb.mtfcc LIKE ''X%'' THEN 0 ELSE 1 END' IN src) = 0 THEN
    RAISE EXCEPTION 'CA_0473: the resolver no longer carries the CA_0466 ranking; re-read it before replacing';
  END IF;
  SELECT count(*) INTO n_marion FROM _ca0473_marion;
  SELECT count(*) INTO n_overlap FROM _ca0473_overlap;
  IF n_marion < 25 OR n_overlap < 10 THEN RAISE EXCEPTION 'CA_0473: sample too small (marion %, overlap %)', n_marion, n_overlap; END IF;
END $$;

UPDATE essentials.districts d SET district_type = 'LOCAL' FROM _ca0473_target t WHERE d.id = t.id AND d.district_type = 'COUNTY';

CREATE OR REPLACE FUNCTION connect.resolve_jurisdiction_at_point(p_lat double precision, p_lng double precision)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_point         public.geometry;
  v_result        jsonb;
  v_cc_geo_id     text;
  v_cc_label      text;
  v_muni_geo_id   text;
BEGIN
  IF p_lat IS NULL OR p_lng IS NULL THEN
    RAISE EXCEPTION 'resolve_jurisdiction_at_point: lat and lng are required';
  END IF;

  v_point := public.ST_SetSRID(public.ST_MakePoint(p_lng, p_lat), 4326);

  SELECT jsonb_build_object(
    'congressional',        MAX(d.geo_id)  FILTER (WHERE d.district_type = 'NATIONAL_LOWER'),
    'congressional_name',   MAX(d.label)   FILTER (WHERE d.district_type = 'NATIONAL_LOWER'),
    'state_senate',         MAX(d.geo_id)  FILTER (WHERE d.district_type = 'STATE_UPPER'),
    'state_senate_name',    MAX(d.label)   FILTER (WHERE d.district_type = 'STATE_UPPER'),
    'state_house',          MAX(d.geo_id)  FILTER (WHERE d.district_type = 'STATE_LOWER'),
    'state_house_name',     MAX(d.label)   FILTER (WHERE d.district_type = 'STATE_LOWER'),
    'county',               MAX(d.geo_id)  FILTER (WHERE d.district_type = 'COUNTY'),
    -- CA_0466: the county's own name from its boundary. MAX(d.label) picked the alphabetically last county-level
    -- district, which in Indiana is an office ('Monroe County Treasurer'), not the county.
    'county_name',          MAX(gb.name)   FILTER (WHERE d.district_type = 'COUNTY'),
    'school_district',      MAX(d.geo_id)  FILTER (WHERE d.district_type = 'SCHOOL'),
    'school_district_name', MAX(d.label)   FILTER (WHERE d.district_type = 'SCHOOL')
  )
  INTO v_result
  FROM essentials.geofence_boundaries gb
  JOIN essentials.districts d ON d.geo_id = gb.geo_id
    AND (
      (gb.mtfcc = 'G5210' AND d.district_type = 'STATE_UPPER')
      OR (gb.mtfcc = 'G5220' AND d.district_type = 'STATE_LOWER')
      OR (gb.mtfcc = 'G5200' AND d.district_type = 'NATIONAL_LOWER')
      OR (gb.mtfcc = 'G4020' AND d.district_type = 'COUNTY')
      OR (gb.mtfcc IN ('G5400', 'G5410', 'G5420') AND d.district_type = 'SCHOOL')
    )
  WHERE public.ST_Covers(gb.geometry, v_point);

  SELECT d.geo_id, d.label
    INTO v_cc_geo_id, v_cc_label
    FROM essentials.geofence_boundaries gb
    JOIN essentials.districts d ON d.geo_id = gb.geo_id
      AND d.district_type = 'LOCAL'
    WHERE public.ST_Covers(gb.geometry, v_point)
      AND (
        gb.mtfcc LIKE 'X%'
        OR gb.mtfcc IN ('G4040', 'G4110', 'G4120')
      )
    -- CA_0473: rank by what the body is, not only by which layer drew it. A ward map wins; then the city's own
    -- council; then a consolidated city-county council map (X0062, Indianapolis), which covers cities inside the
    -- county that keep their own council (Lawrence, Beech Grove); then township and CDP boards.
    ORDER BY
      CASE WHEN gb.mtfcc LIKE 'X%' AND gb.mtfcc <> 'X0062' THEN 0
           WHEN gb.mtfcc = 'G4110' THEN 1
           WHEN gb.mtfcc = 'X0062' THEN 2
           ELSE 3 END,
      CASE WHEN d.geo_id LIKE '%/place:%' THEN 0
           WHEN d.geo_id LIKE '%/county:%' THEN 1
           ELSE 2 END,
      d.geo_id
    LIMIT 1;

  SELECT d.geo_id
    INTO v_muni_geo_id
    FROM essentials.geofence_boundaries gb
    JOIN essentials.districts d ON d.geo_id = gb.geo_id
      AND d.district_type = 'LOCAL_EXEC'
    WHERE public.ST_Covers(gb.geometry, v_point)
      AND gb.mtfcc IN ('G4110', 'G4040', 'G4120')
    ORDER BY d.geo_id
    LIMIT 1;

  v_result := v_result || jsonb_build_object(
    'city_council',      v_cc_geo_id,
    'city_council_name', v_cc_label,
    'municipality',      v_muni_geo_id
  );

  -- City, state and nation, read straight from the boundary layers by mtfcc (see
  -- CC_0038 for why not via essentials.districts, and why nation is resolved, not
  -- asserted). city is null for unincorporated addresses, and that is correct.
  v_result := v_result || jsonb_build_object(
    'city',   (SELECT gb.geo_id FROM essentials.geofence_boundaries gb
                WHERE gb.mtfcc = 'G4110'
                  AND public.ST_Covers(gb.geometry, v_point)
                ORDER BY gb.geo_id LIMIT 1),
    'state',  (SELECT gb.geo_id FROM essentials.geofence_boundaries gb
                WHERE gb.mtfcc = 'G4000' AND gb.geo_id <> 'US'
                  AND public.ST_Covers(gb.geometry, v_point)
                ORDER BY gb.geo_id LIMIT 1),
    'nation', (SELECT gb.geo_id FROM essentials.geofence_boundaries gb
                WHERE gb.mtfcc = 'G4000' AND gb.geo_id = 'US'
                  AND public.ST_Covers(gb.geometry, v_point)
                LIMIT 1)
  );

  RETURN v_result;
END;
$function$;

-- Post-verify.
DO $$
DECLARE
  n_local int; n_marion int; n_wrong_indy int; n_wrong_city int; n_overlap int; n_changed int; n_bad_change int;
  n_checked int; n_prof_bad int; n_prof_moved int; detail text;
BEGIN
  SELECT count(*) INTO n_local FROM essentials.districts d JOIN _ca0473_target t ON t.id = d.id WHERE d.district_type = 'LOCAL';
  IF n_local <> 25 THEN RAISE EXCEPTION 'CA_0473: % of 25 rows are LOCAL', n_local; END IF;

  CREATE TEMP TABLE _ca0473_marion_after ON COMMIT DROP AS
  SELECT m.*, connect.resolve_jurisdiction_at_point(m.lat, m.lng) AS j FROM _ca0473_marion m;
  SELECT count(*) INTO n_marion FROM _ca0473_marion_after;

  -- (2) Outside Lawrence and Beech Grove: an Indianapolis district, and the one that covers the point.
  SELECT count(*), string_agg(DISTINCT council || ' -> ' || coalesce(j->>'city_council', 'NULL'), '; ')
    INTO n_wrong_indy, detail
    FROM _ca0473_marion_after a
   WHERE a.own_city IS NULL
     AND (a.j->>'city_council' IS NULL OR a.j->>'city_council' NOT LIKE '18097000%'
          OR NOT EXISTS (SELECT 1 FROM essentials.geofence_boundaries gb
                          WHERE gb.mtfcc = 'X0062' AND gb.geo_id = a.j->>'city_council'
                            AND public.ST_Covers(gb.geometry, public.ST_SetSRID(public.ST_MakePoint(a.lng, a.lat), 4326))));
  IF n_wrong_indy <> 0 THEN RAISE EXCEPTION 'CA_0473: % Indianapolis point(s) not on their own council district: %', n_wrong_indy, detail; END IF;

  -- (3) Inside Lawrence or Beech Grove: that city's own council, never an Indianapolis district.
  SELECT count(*), string_agg(DISTINCT own_city || ' -> ' || coalesce(j->>'city_council', 'NULL'), '; ')
    INTO n_wrong_city, detail
    FROM _ca0473_marion_after a
   WHERE a.own_city IS NOT NULL
     AND (a.j->>'city_council' IS NULL OR a.j->>'city_council' LIKE '18097000%'
          OR NOT (a.j->>'city_council' = a.own_city
                  OR a.j->>'city_council' LIKE CASE a.own_city WHEN '1842426' THEN 'lawrence-in-council-district-%'
                                                                ELSE 'beech-grove-in-council-district-%' END));
  IF n_wrong_city <> 0 THEN RAISE EXCEPTION 'CA_0473: % Lawrence/Beech Grove point(s) lost their own council: %', n_wrong_city, detail; END IF;
  IF (SELECT count(*) FROM _ca0473_marion_after WHERE own_city IS NOT NULL) = 0 THEN
    RAISE EXCEPTION 'CA_0473: no sample point fell inside Lawrence or Beech Grove; gate (3) examined nothing';
  END IF;

  -- (4) Outside Marion: a change may only move a point from its township to the city that contains it.
  SELECT count(*),
         count(*) FILTER (WHERE (o.j->>'city_council') IS DISTINCT FROM (connect.resolve_jurisdiction_at_point(o.lat, o.lng)->>'city_council')),
         count(*) FILTER (WHERE (o.j->>'city_council') IS DISTINCT FROM (connect.resolve_jurisdiction_at_point(o.lat, o.lng)->>'city_council')
                            AND NOT (o.j->>'city_council' = o.twp AND connect.resolve_jurisdiction_at_point(o.lat, o.lng)->>'city_council' = o.city))
    INTO n_overlap, n_changed, n_bad_change FROM _ca0473_overlap o;
  IF n_bad_change <> 0 THEN
    RAISE EXCEPTION 'CA_0473: % overlap point(s) changed council other than township -> its city: %', n_bad_change,
      (SELECT string_agg(o.city || '/' || o.twp || ': ' || coalesce(o.j->>'city_council', 'NULL') || ' -> ' ||
                         coalesce(connect.resolve_jurisdiction_at_point(o.lat, o.lng)->>'city_council', 'NULL'), '; ')
         FROM _ca0473_overlap o WHERE (o.j->>'city_council') IS DISTINCT FROM (connect.resolve_jurisdiction_at_point(o.lat, o.lng)->>'city_council'));
  END IF;
  IF n_changed <> 3 THEN RAISE EXCEPTION 'CA_0473: % of % overlap points changed council, measured 3; re-measure', n_changed, n_overlap; END IF;

  -- (5) Profiles.
  SELECT count(*),
         count(*) FILTER (WHERE (connect.resolve_user_jurisdiction(b.user_id)->>'city_council') LIKE '18097000%'
                            AND (b.j->>'city_council') IS DISTINCT FROM (connect.resolve_user_jurisdiction(b.user_id)->>'city_council')),
         count(*) FILTER (WHERE
           (b.j - 'city_council' - 'city_council_name') IS DISTINCT FROM (connect.resolve_user_jurisdiction(b.user_id) - 'city_council' - 'city_council_name')
           OR (coalesce(connect.resolve_user_jurisdiction(b.user_id)->>'city_council', '') NOT LIKE '18097000%' AND (
                (b.j->>'city_council') IS DISTINCT FROM (connect.resolve_user_jurisdiction(b.user_id)->>'city_council')
                OR ((SELECT count(DISTINCT d.label) FROM essentials.districts d
                      WHERE d.district_type = 'LOCAL' AND d.geo_id = b.j->>'city_council') <= 1
                    AND (b.j->>'city_council_name') IS DISTINCT FROM (connect.resolve_user_jurisdiction(b.user_id)->>'city_council_name')))))
    INTO n_checked, n_prof_moved, n_prof_bad
    FROM _ca0473_before b;
  IF n_checked = 0 THEN RAISE EXCEPTION 'CA_0473: gate examined no profiles'; END IF;
  IF n_prof_bad <> 0 THEN
    RAISE EXCEPTION 'CA_0473: % of % profiles changed outside the Indianapolis council: %', n_prof_bad, n_checked,
      (SELECT string_agg(DISTINCT k || ' ' || coalesce(b.j->>k, 'NULL') || ' -> ' ||
                         coalesce(connect.resolve_user_jurisdiction(b.user_id)->>k, 'NULL'), '; ')
         FROM _ca0473_before b, jsonb_object_keys(b.j) k
        WHERE b.j->>k IS DISTINCT FROM connect.resolve_user_jurisdiction(b.user_id)->>k
          AND coalesce(connect.resolve_user_jurisdiction(b.user_id)->>'city_council', '') NOT LIKE '18097000%');
  END IF;

  RAISE NOTICE 'CA_0473: 25 rows LOCAL; % Marion points, % overlap points (% changed, all township -> city); % profiles, % moved onto an Indianapolis district',
    n_marion, n_overlap, n_changed, n_checked, n_prof_moved;
END $$;

COMMIT;
