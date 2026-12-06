-- CA_0466 — county_name comes from the county boundary, not the alphabetically last county district label.
-- Created 2026-12-04 with Chris Andrews. Steward slot CA_0466.
--
-- WHY
--   connect.resolve_jurisdiction_at_point set county_name = MAX(d.label) over every essentials.districts row of type
--   COUNTY with the county's geo_id. Indiana stores one COUNTY-type district per county OFFICE (Assessor, Auditor,
--   Coroner, ..., Treasurer: 1,617 rows for Indiana against one per county elsewhere), so MAX returned
--   'Monroe County Treasurer' / 'Marion County Treasurer' as the member's county. Found 2026-12-04 by the reach
--   report (ev-cto 0043). county_geo_id was always right; only the name was wrong.
--
-- WHAT
--   1. Re-create connect.resolve_jurisdiction_at_point with ONE changed line: county_name = MAX(gb.name), the
--      G4020 boundary's own name ('Monroe County'). The rest of the body is the live definition read from prod
--      with pg_get_functiondef on 2026-12-04 (identical in logic to CA_0368's). Wrappers
--      (resolve_user_jurisdiction) call it, so they follow.
--   2. Backfill the stored county_name where it differs from the boundary name.
--
-- OLD VALUES OVERWRITTEN (measured 2026-12-04, before this migration):
--   connect.connected_profiles  county_geo_id 18097  'Marion County Treasurer' -> 'Marion County'  1 row
--   connect.connected_profiles  county_geo_id 18105  'Monroe County Treasurer' -> 'Monroe County'  4 rows
--   inform.account_jurisdictions                      none differed
--   Every row with those geo_ids held that old value, so the reversal is exact:
--     UPDATE connect.connected_profiles SET county_name = 'Marion County Treasurer' WHERE county_geo_id = '18097';
--     UPDATE connect.connected_profiles SET county_name = 'Monroe County Treasurer' WHERE county_geo_id = '18105';
--   The old function body is in the repo (CA_0368) and recorded above as one changed line.
--
-- GATE
--   For every Connected profile with a stored point, the resolver's answer before and after is identical except
--   county_name, and the new county_name equals the boundary name.
--   ⚠ city_council_name is left out of that comparison. It is not changed here, but it is NOT stable: the
--   city-council query orders by d.geo_id only, and 23 LOCAL geo_ids carry several labels (Indiana again: e.g.
--   '1809711512' holds 'District 1'..'District 5' and a township constable), so LIMIT 1 can return a different
--   label on a different plan. The first dry run of this file failed on exactly that, for one profile, with the
--   function unchanged in that part. Tracked as its own bug; not fixed here. No stored county_name differs from its
--   boundary afterwards. A point in Bloomington, IN resolves to 'Monroe County'.
--
-- IDEMPOTENT: CREATE OR REPLACE; the UPDATEs touch only rows that still differ.

BEGIN;

CREATE TEMP TABLE _ca0466_before ON COMMIT DROP AS
SELECT user_id, connect.resolve_user_jurisdiction(user_id) AS j
  FROM connect.connected_profiles
 WHERE encrypted_lat IS NOT NULL AND encrypted_lng IS NOT NULL AND location_consent = true;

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
    ORDER BY
      CASE WHEN gb.mtfcc LIKE 'X%' THEN 0 ELSE 1 END,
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

UPDATE connect.connected_profiles cp
   SET county_name = gb.name
  FROM essentials.geofence_boundaries gb
 WHERE gb.mtfcc = 'G4020' AND gb.geo_id = cp.county_geo_id
   AND cp.county_name IS DISTINCT FROM gb.name;

UPDATE inform.account_jurisdictions aj
   SET county_name = gb.name
  FROM essentials.geofence_boundaries gb
 WHERE gb.mtfcc = 'G4020' AND gb.geo_id = aj.county_geo_id
   AND aj.county_name IS DISTINCT FROM gb.name;

-- Post-verify.
DO $$
DECLARE
  n_checked int;
  n_other   int;
  n_name    int;
  n_stored  int;
  v_bloom   text;
BEGIN
  SELECT count(*),
         count(*) FILTER (WHERE (b.j - 'county_name' - 'city_council_name') IS DISTINCT FROM (connect.resolve_user_jurisdiction(b.user_id) - 'county_name' - 'city_council_name')),
         count(*) FILTER (WHERE b.j->>'county' IS NOT NULL
                            AND connect.resolve_user_jurisdiction(b.user_id)->>'county_name' IS DISTINCT FROM
                                (SELECT gb.name FROM essentials.geofence_boundaries gb WHERE gb.mtfcc = 'G4020' AND gb.geo_id = b.j->>'county'))
    INTO n_checked, n_other, n_name
    FROM _ca0466_before b;
  IF n_checked = 0 THEN RAISE EXCEPTION 'CA_0466: gate examined no profiles'; END IF;
  IF n_other <> 0 THEN RAISE EXCEPTION 'CA_0466: % profile(s) changed in a key other than county_name (city_council_name excluded, see header)', n_other; END IF;
  IF n_name <> 0 THEN RAISE EXCEPTION 'CA_0466: % profile(s) resolve a county_name that is not the boundary name', n_name; END IF;

  SELECT (SELECT count(*) FROM connect.connected_profiles x JOIN essentials.geofence_boundaries gb
            ON gb.mtfcc = 'G4020' AND gb.geo_id = x.county_geo_id WHERE x.county_name IS DISTINCT FROM gb.name)
       + (SELECT count(*) FROM inform.account_jurisdictions x JOIN essentials.geofence_boundaries gb
            ON gb.mtfcc = 'G4020' AND gb.geo_id = x.county_geo_id WHERE x.county_name IS DISTINCT FROM gb.name)
    INTO n_stored;
  IF n_stored <> 0 THEN RAISE EXCEPTION 'CA_0466: % stored county_name(s) still differ from the boundary', n_stored; END IF;

  v_bloom := connect.resolve_jurisdiction_at_point(39.1653, -86.5264)->>'county_name';
  IF v_bloom IS DISTINCT FROM 'Monroe County' THEN
    RAISE EXCEPTION 'CA_0466: Bloomington resolves county_name %, expected Monroe County', v_bloom;
  END IF;
  RAISE NOTICE 'CA_0466: % profiles checked; only county_name changed; Bloomington -> %', n_checked, v_bloom;
END $$;

COMMIT;
