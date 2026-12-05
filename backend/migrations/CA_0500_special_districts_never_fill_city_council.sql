-- CA_0500 — special districts never fill a member's "City Council".
-- Created 2026-12-05 with Chris Andrews. Steward slot CA_0500. Step 8 of the council-label plan agreed 2026-12-04
-- (guard: backend/scripts/check-council-label-ambiguity.mjs). Option A, chosen by Chris Andrews 2026-12-05 over
-- giving special districts a district_type of their own (B).
--
-- WHY
--   connect.resolve_jurisdiction_at_point picks the city council from LOCAL rows and ranks every X layer except X0062
--   first, as a ward map (CA_0473). The 103 California special-district rows (layer X-CA-SPD, loaded by CA_0239,
--   CA_0241, CA_0242, CA_0244, CA_0248, CA_0250; 93 of them water-district divisions) and the Bend Metro Park &
--   Recreation District (layer X0024, 1 row) are LOCAL on X layers, so they outrank the city's own council and its
--   ward map. Measured 2026-12-05, one point per LA-area city that a special district overlaps: a special district
--   took the council slot at 68 of 94, and at 67 of those a real council was there to take it (Carson, Claremont,
--   Compton, El Monte: a water-district division instead of the city's council district).
--   No stored member value holds one yet (0 Connected profiles, 0 basic accounts), but the next location update of
--   an affected member would store it. CA_0479 skipped one such member for that reason.
--
-- WHAT
--   CREATE OR REPLACE connect.resolve_jurisdiction_at_point with ONE change: the city council pick also requires
--        AND gb.mtfcc NOT IN ('X-CA-SPD', 'X0024')
--   Everything else is the CA_0473 definition, byte for byte (the pre-check pins the live source by md5).
--   district_type stays LOCAL on every special-district row, so address search (GEOFENCE_DISTRICT_JOIN), race lookup
--   (geoIdGuard), topic scoping, elections, campaign finance and the essentials frontend still see them exactly as
--   before, and the Representatives list still shows each board. No code deploy is needed first.
--   ⚠ A NEW special-district layer must be added to this list, or it repeats the defect.
--
-- OLD VALUES
--   No row is written. The function's previous source is the CA_0473 body (md5 03a9f4190f7a131b8e080ba9d262dd8a).
--   Reverse: re-run the CREATE OR REPLACE from CA_0473_indianapolis_council_local_and_council_ranking.sql.
--
-- GATE
--   Pre: refuse if the live source already carries the exclusion (already applied), or if its md5 is not the CA_0473
--   body (someone changed it since; re-read before replacing). 103 X-CA-SPD and 1 X0024 LOCAL rows exist.
--   Sample points, resolved before and after: one per special district (spd), one per California city it overlaps
--   (city), one per other X-layer LOCAL geo_id, i.e. every ward map in the country (ward), and the Bend park district
--   (bend).
--   Post: (1) no point resolves to a special district; (2) every key other than city_council / city_council_name is
--   unchanged at every point; (3) a point's council changed only where it was a special district before; (4) every new
--   council is a LOCAL row whose own boundary covers the point, and the El Monte city point names
--   el-monte-council-district-4; (5) on the spd, bend and city samples, the number of changed points, and of those left
--   with no council, equal the measurement (ward points are not counted, as ward maps are still being loaded); (6) every Connected profile resolves the same, except one whose council was a special district
--   (city_council and its name may change there, nothing else); city_council_name elsewhere may differ only on
--   geo_ids that still carry several LOCAL labels (the known LIMIT 1 instability).
--   Dry run 2026-12-05: 1059 points (103 spd, 1 bend, 94 city, 861 ward), 262 changed council (96 ward), 38 of them left with
--   none (37 special-district points outside any council area, 1 city whose council is not loaded); 12 profiles, 1 moved
--   off a special district. Bend's point moves to Bend (At-Large); El Monte's to District 4.
--   Tamper controls, each watched failing ON ITS OWN GATE (an earlier gate switched off where one caught it first):
--   function already replaced (pre-check, "already applied?"); X0024 left out of the list (gate 1, the Bend point;
--   with gate 1 off, gate 5 'bend 0/0'); X0001 added to the list (gate 3, 143 ward points); nation key
--   broken in the function (gate 2, 'nation'); El Monte ward 4 swapped for ward 1 (gate 4 covers; with that check off,
--   gate 4 El Monte by name); a non-special council a profile resolves to retyped LOCAL_EXEC (gate 6).

BEGIN;

-- Sample points. Resolved now, with the old function.
CREATE TEMP TABLE _ca0500_pts ON COMMIT DROP AS
SELECT 'spd'::text AS src, gb.geo_id AS tag, public.ST_PointOnSurface(gb.geometry) AS pt
  FROM essentials.geofence_boundaries gb WHERE gb.mtfcc = 'X-CA-SPD'
UNION ALL
SELECT 'bend', gb.geo_id, public.ST_PointOnSurface(gb.geometry)
  FROM essentials.geofence_boundaries gb WHERE gb.mtfcc = 'X0024'
UNION ALL
SELECT 'city', c.geo_id, public.ST_PointOnSurface(c.geometry)
  FROM essentials.geofence_boundaries c
 WHERE c.mtfcc = 'G4110' AND c.geo_id LIKE '06%'
   AND EXISTS (SELECT 1 FROM essentials.geofence_boundaries s WHERE s.mtfcc = 'X-CA-SPD' AND public.ST_Intersects(s.geometry, c.geometry))
UNION ALL
SELECT 'ward', w.geo_id, public.ST_PointOnSurface(w.geometry)
  FROM essentials.geofence_boundaries w
 WHERE w.mtfcc LIKE 'X%' AND w.mtfcc NOT IN ('X-CA-SPD', 'X0024')
   AND EXISTS (SELECT 1 FROM essentials.districts d WHERE d.geo_id = w.geo_id AND d.district_type = 'LOCAL');
ALTER TABLE _ca0500_pts ADD COLUMN lat double precision, ADD COLUMN lng double precision, ADD COLUMN j jsonb, ADD COLUMN j2 jsonb;
UPDATE _ca0500_pts SET lat = public.ST_Y(pt), lng = public.ST_X(pt);
UPDATE _ca0500_pts SET j = connect.resolve_jurisdiction_at_point(lat, lng);

-- Profiles: filter first, resolve second (the resolver raises for a member with no location; CA_0479).
CREATE TEMP TABLE _ca0500_prof ON COMMIT DROP AS
SELECT p.user_id, NULL::jsonb AS j, NULL::jsonb AS j2
  FROM connect.connected_profiles p
 WHERE p.encrypted_lat IS NOT NULL AND p.encrypted_lng IS NOT NULL AND p.location_consent = true;
UPDATE _ca0500_prof f SET j = r.j FROM (SELECT user_id, connect.resolve_user_jurisdiction(user_id) AS j FROM _ca0500_prof) r
 WHERE r.user_id = f.user_id;

-- Pre-check.
DO $$
DECLARE fn_src text; n int;
BEGIN
  SELECT prosrc INTO fn_src FROM pg_proc WHERE oid = 'connect.resolve_jurisdiction_at_point(double precision,double precision)'::regprocedure;
  IF position('X-CA-SPD' IN fn_src) > 0 THEN RAISE EXCEPTION 'CA_0500: the resolver already excludes special districts; already applied?'; END IF;
  IF md5(fn_src) <> '03a9f4190f7a131b8e080ba9d262dd8a' THEN
    RAISE EXCEPTION 'CA_0500: the resolver is no longer the CA_0473 body (md5 %); re-read it before replacing', md5(fn_src);
  END IF;
  SELECT count(*) INTO n FROM essentials.districts WHERE mtfcc = 'X-CA-SPD' AND district_type = 'LOCAL';
  IF n <> 103 THEN RAISE EXCEPTION 'CA_0500: expected 103 X-CA-SPD LOCAL rows, found %', n; END IF;
  SELECT count(*) INTO n FROM essentials.districts WHERE mtfcc = 'X0024' AND district_type = 'LOCAL';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0500: expected 1 X0024 LOCAL row, found %', n; END IF;
  IF (SELECT count(*) FROM _ca0500_pts WHERE src = 'spd') <> 103 OR (SELECT count(*) FROM _ca0500_pts WHERE src = 'bend') <> 1
     OR (SELECT count(*) FROM _ca0500_pts WHERE src = 'city') < 50 OR (SELECT count(*) FROM _ca0500_pts WHERE src = 'ward') < 500 THEN
    RAISE EXCEPTION 'CA_0500: sample too small: %', (SELECT string_agg(src || ' ' || n, ', ') FROM (SELECT src, count(*) n FROM _ca0500_pts GROUP BY 1) x);
  END IF;
  IF (SELECT count(*) FROM _ca0500_pts WHERE j->>'city_council' LIKE 'ca-spd-%' OR j->>'city_council' = 'bend-or-park-rec-district') = 0 THEN
    RAISE EXCEPTION 'CA_0500: no sample point resolves to a special district before; the gates below would examine nothing';
  END IF;
  IF (SELECT count(*) FROM _ca0500_prof) = 0 THEN RAISE EXCEPTION 'CA_0500: no Connected profile to check'; END IF;
END $$;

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
      -- CA_0500: a special district (water, health, parks, community services) is a local body, never a city council.
      -- Its layer carries LOCAL rows so that address search lists its board; it must not fill the council slot.
      AND gb.mtfcc NOT IN ('X-CA-SPD', 'X0024')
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
DECLARE n int; n_pts int; n_changed int; n_null int; n_prof int; n_prof_moved int; detail text;
BEGIN
  UPDATE _ca0500_pts SET j2 = connect.resolve_jurisdiction_at_point(lat, lng);
  UPDATE _ca0500_prof f SET j2 = r.j FROM (SELECT user_id, connect.resolve_user_jurisdiction(user_id) AS j FROM _ca0500_prof) r
   WHERE r.user_id = f.user_id;
  SELECT count(*) INTO n_pts FROM _ca0500_pts;

  -- (1) No point resolves to a special district.
  SELECT count(*), string_agg(src || ' ' || tag || ' -> ' || (j2->>'city_council'), '; ') INTO n, detail
    FROM _ca0500_pts WHERE j2->>'city_council' LIKE 'ca-spd-%' OR j2->>'city_council' = 'bend-or-park-rec-district';
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0500 gate 1: % point(s) still resolve to a special district: %', n, left(detail, 600); END IF;

  -- (2) Every other key is unchanged at every point.
  SELECT count(*), string_agg(DISTINCT k, ', ') INTO n, detail
    FROM _ca0500_pts p, jsonb_object_keys(p.j || p.j2) k
   WHERE k NOT IN ('city_council', 'city_council_name') AND (p.j->k) IS DISTINCT FROM (p.j2->k);
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0500 gate 2: % value(s) changed outside the council keys: %', n, detail; END IF;

  -- (3) The council changed only where it was a special district before.
  SELECT count(*), string_agg(src || ' ' || tag || ': ' || coalesce(j->>'city_council', 'NULL') || ' -> ' || coalesce(j2->>'city_council', 'NULL'), '; ')
    INTO n, detail
    FROM _ca0500_pts
   WHERE (j->>'city_council') IS DISTINCT FROM (j2->>'city_council')
     AND NOT (j->>'city_council' LIKE 'ca-spd-%' OR j->>'city_council' = 'bend-or-park-rec-district');
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0500 gate 3: % point(s) changed council without a special district before: %', n, left(detail, 600); END IF;

  -- (4) Every new council is a LOCAL row whose own boundary covers the point; El Monte by name.
  SELECT count(*), string_agg(src || ' ' || tag || ' -> ' || (j2->>'city_council'), '; ') INTO n, detail
    FROM _ca0500_pts p
   WHERE (p.j->>'city_council') IS DISTINCT FROM (p.j2->>'city_council') AND p.j2->>'city_council' IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM essentials.geofence_boundaries gb JOIN essentials.districts d ON d.geo_id = gb.geo_id AND d.district_type = 'LOCAL'
                      WHERE gb.geo_id = p.j2->>'city_council' AND public.ST_Covers(gb.geometry, p.pt));
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0500 gate 4: % new council(s) do not cover their point: %', n, left(detail, 600); END IF;
  SELECT j2->>'city_council' INTO detail FROM _ca0500_pts WHERE src = 'city' AND tag = '0622230';
  IF detail IS DISTINCT FROM 'el-monte-council-district-4' THEN
    RAISE EXCEPTION 'CA_0500 gate 4: the El Monte city point names %, expected el-monte-council-district-4', coalesce(detail, 'NULL');
  END IF;

  -- (5) The size of the change equals the measurement, on the samples that come from fixed boundaries (special
  -- districts, Bend, California cities). Ward points are not counted: another session loading a ward map inside a
  -- special district adds a ward point that correctly changes (Downey did, between two dry runs on 2026-12-05). Gates 3
  -- and 4 still hold every ward point to "changed only off a special district, onto a council that covers it".
  SELECT string_agg(src || ' ' || c || '/' || z, ', ' ORDER BY src) INTO detail
    FROM (SELECT src, count(*) FILTER (WHERE (j->>'city_council') IS DISTINCT FROM (j2->>'city_council')) c,
                 count(*) FILTER (WHERE (j->>'city_council') IS DISTINCT FROM (j2->>'city_council') AND j2->>'city_council' IS NULL) z
            FROM _ca0500_pts GROUP BY 1) x;
  SELECT count(*) FILTER (WHERE (j->>'city_council') IS DISTINCT FROM (j2->>'city_council')),
         count(*) FILTER (WHERE (j->>'city_council') IS DISTINCT FROM (j2->>'city_council') AND j2->>'city_council' IS NULL)
    INTO n_changed, n_null FROM _ca0500_pts;
  IF (SELECT count(*) FILTER (WHERE src = 'spd' AND (j->>'city_council') IS DISTINCT FROM (j2->>'city_council')) <> 97
          OR count(*) FILTER (WHERE src = 'spd' AND (j->>'city_council') IS DISTINCT FROM (j2->>'city_council') AND j2->>'city_council' IS NULL) <> 37
          OR count(*) FILTER (WHERE src = 'city' AND (j->>'city_council') IS DISTINCT FROM (j2->>'city_council')) <> 68
          OR count(*) FILTER (WHERE src = 'city' AND (j->>'city_council') IS DISTINCT FROM (j2->>'city_council') AND j2->>'city_council' IS NULL) <> 1
          OR count(*) FILTER (WHERE src = 'bend' AND (j->>'city_council') IS DISTINCT FROM (j2->>'city_council') AND j2->>'city_council' IS NOT NULL) <> 1
        FROM _ca0500_pts) THEN
    RAISE EXCEPTION 'CA_0500 gate 5: changed/left-empty by sample %, measured bend 1/0, city 68/1, spd 97/37; re-measure', detail;
  END IF;

  -- (6) Profiles.
  SELECT count(*),
         count(*) FILTER (WHERE (j->>'city_council') IS DISTINCT FROM (j2->>'city_council')),
         count(*) FILTER (WHERE
           (j - 'city_council' - 'city_council_name') IS DISTINCT FROM (j2 - 'city_council' - 'city_council_name')
           OR (NOT coalesce(j->>'city_council' LIKE 'ca-spd-%' OR j->>'city_council' = 'bend-or-park-rec-district', false) AND (
                (j->>'city_council') IS DISTINCT FROM (j2->>'city_council')
                OR ((SELECT count(DISTINCT d.label) FROM essentials.districts d WHERE d.district_type = 'LOCAL' AND d.geo_id = j->>'city_council') <= 1
                    AND (j->>'city_council_name') IS DISTINCT FROM (j2->>'city_council_name')))))
    INTO n_prof, n_prof_moved, n FROM _ca0500_prof;
  IF n <> 0 THEN
    RAISE EXCEPTION 'CA_0500 gate 6: % of % profiles changed outside the special-district case: %', n, n_prof,
      (SELECT string_agg(DISTINCT k || ' ' || coalesce(f.j->>k, 'NULL') || ' -> ' || coalesce(f.j2->>k, 'NULL'), '; ')
         FROM _ca0500_prof f, jsonb_object_keys(f.j || f.j2) k
        WHERE (f.j->>k) IS DISTINCT FROM (f.j2->>k)
          AND NOT coalesce(f.j->>'city_council' LIKE 'ca-spd-%' OR f.j->>'city_council' = 'bend-or-park-rec-district', false));
  END IF;
  IF (SELECT count(*) FROM _ca0500_prof WHERE j2->>'city_council' LIKE 'ca-spd-%' OR j2->>'city_council' = 'bend-or-park-rec-district') <> 0 THEN
    RAISE EXCEPTION 'CA_0500 gate 6: a profile still resolves to a special district';
  END IF;

  RAISE NOTICE 'CA_0500: % points (% changed council, % of them left with none); % profiles, % moved off a special district',
    n_pts, n_changed, n_null, n_prof, n_prof_moved;
END $$;

COMMIT;
