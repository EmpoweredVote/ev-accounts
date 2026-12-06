-- CA_0530 — the member page finds county and judicial districts drawn on X layers, as address search does.
-- Created 2026-12-05 with Chris Andrews. Steward slot CA_0530. Part 1 of handoff 4 (three county bodies typed LOCAL);
-- part 2 retypes X0066, X0069 and X0074 to COUNTY and must not be applied before this file and its code are live.
-- Code in the same PR: backend/src/lib/essentialsService.ts (getLocalOfficialsByUserId asks for the exact
-- (geo_id, district_type) pairs this function returns), backend/src/lib/mergeMemberOfficials.ts and
-- backend/src/routes/essentials.ts (Path 0 county and school; vacant seats kept per office).
--
-- WHY
--   A signed-in member's page (GET /api/essentials/representatives/me) merges two lookups. The stored-jurisdiction
--   lookup finds county seats only WHERE geo_id = the county FIPS (sheriff, DA, county judges). The location lookup,
--   this function, admitted X layers only for LOCAL rows ("COUNTY is excluded here — pre-computed county_geo_id handles
--   it"), and the service filtered to LOCAL/LOCAL_EXEC again. So a county district drawn on an X layer (supervisors,
--   commissioners, county council districts) and an appellate district on X0029 never reached the member page, while
--   address search showed them (districtQueries.ts GEOFENCE_DISTRICT_JOIN). Measured 2026-12-05 at the point of LA
--   Supervisor District 1 (X0005): address search returns the Supervisor and the 2nd District Court of Appeal; both
--   member lookups miss both. 39 X layers hold COUNTY or JUDICIAL rows.
--
-- WHAT
--   1. CREATE FUNCTION connect.local_districts_at_point(geometry): the location rule, moved out of the RPC so a gate
--      can test it on a sample point without decrypting anyone's location. Its X arms now copy address search:
--        X% (any)                          LOCAL       (unchanged)
--        X% except X0002, X0003, X0004     COUNTY      (new; address search: the X0001 arm and the catch-all)
--        X% except X0001 .. X0004          JUDICIAL    (new; address search: the catch-all and the X0029 arm)
--      G4040 / G4110 / G4120 -> LOCAL, LOCAL_EXEC are unchanged. X0002 (SCHOOL), X0003 (STATE_BOARD_EDUCATION),
--      X-CA-SBOE and X-ST-BOARD (STATE_BOARD) stay out, as before: that gap is not this change.
--      No EXECUTE for PUBLIC, anon, authenticated or ev_api. The RPC is SECURITY DEFINER (owner postgres) and calls it.
--   2. CREATE OR REPLACE connect.resolve_user_local_officials with ONE change: its RETURN QUERY selects from the new
--      function. Every other line is the live body (the pre-check pins its md5). Owner, grants, SECURITY DEFINER and
--      search_path are unchanged (gate 4).
--   Deploy order: either order is safe. Old code with this function: the service's own type filter drops the new rows,
--   as today. New code with the old function: the function returns only LOCAL/LOCAL_EXEC pairs, the same rows as today.
--
-- OLD VALUES
--   No row is written. The RPC's previous source has md5 57324c577639320b0af2c23b40d632f2 (prosrc, 2026-12-05); its
--   RETURN QUERY was:
--     SELECT d.geo_id, d.district_type FROM essentials.geofence_boundaries gb
--       JOIN essentials.districts d ON d.geo_id = gb.geo_id AND (
--         (gb.mtfcc = 'G4040' AND d.district_type IN ('LOCAL', 'LOCAL_EXEC'))
--         OR (gb.mtfcc IN ('G4110', 'G4120') AND d.district_type IN ('LOCAL', 'LOCAL_EXEC'))
--         OR (gb.mtfcc LIKE 'X%' AND d.district_type = 'LOCAL'))
--      WHERE public.ST_Covers(gb.geometry, v_point);
--   Reverse: CREATE OR REPLACE the RPC with that RETURN QUERY in place of the call to the new function, then
--   DROP FUNCTION connect.local_districts_at_point(public.geometry).
--
-- GATE
--   Pre: the live RPC source hashes to 57324c57…; the new function does not exist.
--   Sample points: one per geo_id on every X layer holding LOCAL, COUNTY or JUDICIAL rows, and one per G4040 / G4110 /
--   G4120 boundary holding LOCAL or LOCAL_EXEC rows. Old answer = the old RETURN QUERY above, run at the point.
--   Post: (1) at every point the new answer keeps every old row and adds only COUNTY or JUDICIAL rows on X layers;
--   positive control: LA Supervisor District 1 (X0005) is new at its own point; every X COUNTY/JUDICIAL sample geo_id
--   is found at its own point. (2) at every point the new answer's X rows equal what address search's X arms admit for
--   LOCAL, COUNTY and JUDICIAL. (3) every Connected profile with a location: the RPC's new answer keeps every old row
--   and adds only COUNTY or JUDICIAL rows (counts are reported, never ids). (4) the RPC's owner, ACL, SECURITY DEFINER
--   and search_path are unchanged and it calls the new function; the new function is STABLE, search_path '', and
--   PUBLIC, anon, authenticated and ev_api cannot execute it.
--   Dry run 2026-12-05: 1939 points; 12 profiles, 11 gain rows (23 rows added, all X-layer COUNTY/JUDICIAL: LA, Orange
--   and Buncombe supervisors/commissioners, Monroe IN county council (X0001), Indiana and California appellate
--   districts (X0029)); nothing lost.
--   Tamper controls, each watched failing on its own gate: md5 changed (pre); the COUNTY arm left out (gate 1, the LA
--   positive control); the G4040 arm left out (gate 1, 113 old rows lost); X0001 left out of the COUNTY arm (gate 1,
--   10 Monroe districts not found at their own point); the X0001 arm left out of gate 2's address-search copy (gate 2,
--   403 rows differ: proves gate 2 reads rows; today the new rule and address search differ in no row, so no tamper of
--   the rule alone reaches gate 2 before gate 1); LOCAL_EXEC left out of the G4040 arm with gate 1a off (gate 3, 5
--   profile rows lost); EXECUTE granted to anon (gate 4); VOLATILE (gate 4); the RPC made SECURITY INVOKER (gate 4).

BEGIN;

DO $pre$
BEGIN
  IF (SELECT md5(prosrc) FROM pg_proc WHERE oid = 'connect.resolve_user_local_officials(uuid)'::regprocedure)
     <> '57324c577639320b0af2c23b40d632f2' THEN
    RAISE EXCEPTION 'CA_0530 pre: connect.resolve_user_local_officials changed since this file was written; re-read it';
  END IF;
  IF to_regprocedure('connect.local_districts_at_point(public.geometry)') IS NOT NULL THEN
    RAISE EXCEPTION 'CA_0530 pre: connect.local_districts_at_point already exists (already applied?)';
  END IF;
END
$pre$;

-- Function facts, read before the replace.
CREATE TEMP TABLE _ca0530_fn ON COMMIT DROP AS
SELECT p.proowner, p.prosecdef, p.proconfig, p.proacl::text AS acl
  FROM pg_proc p WHERE p.oid = 'connect.resolve_user_local_officials(uuid)'::regprocedure;

-- Sample points and their old answers.
CREATE TEMP TABLE _ca0530_pts ON COMMIT DROP AS
SELECT DISTINCT ON (gb.mtfcc, gb.geo_id) gb.mtfcc, gb.geo_id, public.ST_PointOnSurface(gb.geometry) AS pt
  FROM essentials.geofence_boundaries gb
 WHERE EXISTS (SELECT 1 FROM essentials.districts d WHERE d.geo_id = gb.geo_id
                 AND ((gb.mtfcc LIKE 'X%' AND d.district_type IN ('LOCAL', 'COUNTY', 'JUDICIAL'))
                   OR (gb.mtfcc IN ('G4040', 'G4110', 'G4120') AND d.district_type IN ('LOCAL', 'LOCAL_EXEC'))))
 ORDER BY gb.mtfcc, gb.geo_id;

CREATE TEMP TABLE _ca0530_old ON COMMIT DROP AS
SELECT DISTINCT s.mtfcc AS src_mtfcc, s.geo_id AS src_geo_id, gb.mtfcc, d.geo_id, d.district_type
  FROM _ca0530_pts s
  JOIN essentials.geofence_boundaries gb ON public.ST_Covers(gb.geometry, s.pt)
  JOIN essentials.districts d ON d.geo_id = gb.geo_id
   AND ((gb.mtfcc = 'G4040' AND d.district_type IN ('LOCAL', 'LOCAL_EXEC'))
     OR (gb.mtfcc IN ('G4110', 'G4120') AND d.district_type IN ('LOCAL', 'LOCAL_EXEC'))
     OR (gb.mtfcc LIKE 'X%' AND d.district_type = 'LOCAL'));

-- Profiles: filter first, call second. The RPC returns an empty set (no error) for a profile without consent.
CREATE TEMP TABLE _ca0530_prof ON COMMIT DROP AS
SELECT p.user_id FROM connect.connected_profiles p
 WHERE p.location_consent = true AND p.encrypted_lat IS NOT NULL AND p.encrypted_lng IS NOT NULL;

CREATE TEMP TABLE _ca0530_prof_old ON COMMIT DROP AS
SELECT DISTINCT f.user_id, r.geo_id, r.district_type
  FROM _ca0530_prof f CROSS JOIN LATERAL connect.resolve_user_local_officials(f.user_id) r;

-- 1. The location rule, as its own function.
CREATE FUNCTION connect.local_districts_at_point(p_point public.geometry)
 RETURNS TABLE(geo_id text, district_type text)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $fn$
  -- The member page's location lookup (CA_0530). Keep the X arms in step with GEOFENCE_DISTRICT_JOIN in
  -- backend/src/lib/districtQueries.ts for LOCAL, COUNTY and JUDICIAL:
  --   G4040, G4110, G4120                -> LOCAL, LOCAL_EXEC (city boundaries)
  --   X% (any)                           -> LOCAL             (ward and other sub-city maps)
  --   X% except X0002, X0003, X0004      -> COUNTY            (supervisor, commissioner, county council districts)
  --   X% except X0001 .. X0004           -> JUDICIAL          (appellate districts, X0029)
  -- Whole-county seats (geo_id = county FIPS) come from the stored county_geo_id, not from here.
  -- ST_Covers, not ST_Contains: a point on a boundary line still matches.
  SELECT d.geo_id, d.district_type
    FROM essentials.geofence_boundaries gb
    JOIN essentials.districts d ON d.geo_id = gb.geo_id
      AND (
        (gb.mtfcc = 'G4040'                AND d.district_type IN ('LOCAL', 'LOCAL_EXEC'))
        OR (gb.mtfcc IN ('G4110', 'G4120') AND d.district_type IN ('LOCAL', 'LOCAL_EXEC'))
        OR (gb.mtfcc LIKE 'X%'             AND d.district_type = 'LOCAL')
        OR (gb.mtfcc LIKE 'X%' AND gb.mtfcc NOT IN ('X0002', 'X0003', 'X0004')
                                           AND d.district_type = 'COUNTY')
        OR (gb.mtfcc LIKE 'X%' AND gb.mtfcc NOT IN ('X0001', 'X0002', 'X0003', 'X0004')
                                           AND d.district_type = 'JUDICIAL')
      )
   WHERE public.ST_Covers(gb.geometry, p_point);
$fn$;

REVOKE ALL ON FUNCTION connect.local_districts_at_point(public.geometry) FROM PUBLIC, anon, authenticated, ev_api;

-- 2. The RPC calls it. Every other line is the live body.
CREATE OR REPLACE FUNCTION connect.resolve_user_local_officials(p_user_id uuid)
 RETURNS TABLE(geo_id text, district_type text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_key           text;
  v_encrypted_lat bytea;
  v_encrypted_lng bytea;
  v_lat           float8;
  v_lng           float8;
  v_point         public.geometry;
BEGIN
  -- Fetch key from Vault (SECURITY DEFINER allows vault schema access)
  SELECT decrypted_secret INTO v_key
    FROM vault.decrypted_secrets
   WHERE name = 'location_encryption_key'
   LIMIT 1;

  IF v_key IS NULL THEN
    RAISE EXCEPTION 'location_encryption_key not found in Vault';
  END IF;

  -- Fetch encrypted coordinates; location_consent check is implicit —
  -- only rows where upsert_user_location completed will have consent = true.
  SELECT cp.encrypted_lat, cp.encrypted_lng
    INTO v_encrypted_lat, v_encrypted_lng
    FROM connect.connected_profiles cp
   WHERE cp.user_id = p_user_id
     AND cp.location_consent = true;

  -- Return empty set if user has no stored location (no error — caller handles gracefully).
  IF v_encrypted_lat IS NULL THEN
    RETURN;
  END IF;

  -- Decrypt: bytea → UTF8 text → float8.
  -- convert_from() required — bytea::text gives hex representation (\x...) not
  -- the original string. convert_from(bytea, 'UTF8') recovers the original text.
  -- extensions. prefix required; pgcrypto installs into extensions schema in Supabase.
  v_lat := convert_from(extensions.pgp_sym_decrypt_bytea(v_encrypted_lat, v_key), 'UTF8')::float8;
  v_lng := convert_from(extensions.pgp_sym_decrypt_bytea(v_encrypted_lng, v_key), 'UTF8')::float8;

  -- Build geometry point: ST_MakePoint(longitude, latitude) — X=lng, Y=lat per PostGIS convention.
  -- LONGITUDE FIRST. SRID 4326 (WGS84) must match geofence_boundaries.geometry SRID.
  -- public. prefix required; PostGIS installs into public schema in this Supabase project.
  v_point := public.ST_SetSRID(public.ST_MakePoint(v_lng, v_lat), 4326);

  -- Return the districts at this point. The rule lives in connect.local_districts_at_point (CA_0530),
  -- so a migration gate can test it on a sample point without decrypting anyone's location.
  RETURN QUERY
  SELECT a.geo_id, a.district_type
    FROM connect.local_districts_at_point(v_point) a;
END;
$function$;


-- Gates.
DO $gate$
DECLARE
  n bigint;
  n_pts bigint;
  n_prof bigint;
  n_gain_prof bigint;
  n_gain_rows bigint;
  v_la text := 'ocd-division/country:us/state:ca/county:los_angeles/council_district:1';
BEGIN
  CREATE TEMP TABLE _ca0530_new ON COMMIT DROP AS
  SELECT DISTINCT s.mtfcc AS src_mtfcc, s.geo_id AS src_geo_id, a.geo_id, a.district_type
    FROM _ca0530_pts s CROSS JOIN LATERAL connect.local_districts_at_point(s.pt) a;
  SELECT count(*) INTO n_pts FROM _ca0530_pts;

  -- 1a. Nothing the old rule returned is lost.
  SELECT count(*) INTO n FROM (
    SELECT src_mtfcc, src_geo_id, geo_id, district_type FROM _ca0530_old
    EXCEPT SELECT src_mtfcc, src_geo_id, geo_id, district_type FROM _ca0530_new) x;
  IF n > 0 THEN RAISE EXCEPTION 'CA_0530 gate 1: % old (point, district) rows lost', n; END IF;

  -- 1b. Every added row is a COUNTY or JUDICIAL district on an X layer.
  SELECT count(*) INTO n FROM (
    SELECT src_mtfcc, src_geo_id, geo_id, district_type FROM _ca0530_new
    EXCEPT SELECT src_mtfcc, src_geo_id, geo_id, district_type FROM _ca0530_old) added
   WHERE added.district_type NOT IN ('COUNTY', 'JUDICIAL')
      OR NOT EXISTS (SELECT 1 FROM essentials.geofence_boundaries gb
                      WHERE gb.geo_id = added.geo_id AND gb.mtfcc LIKE 'X%');
  IF n > 0 THEN RAISE EXCEPTION 'CA_0530 gate 1: % added rows are not X-layer COUNTY/JUDICIAL', n; END IF;

  -- 1c. Positive control: LA Supervisor District 1 is new at its own point.
  IF NOT EXISTS (SELECT 1 FROM _ca0530_new WHERE src_mtfcc = 'X0005' AND src_geo_id = v_la
                    AND geo_id = v_la AND district_type = 'COUNTY')
     OR EXISTS (SELECT 1 FROM _ca0530_old WHERE src_mtfcc = 'X0005' AND src_geo_id = v_la AND geo_id = v_la) THEN
    RAISE EXCEPTION 'CA_0530 gate 1: LA Supervisor District 1 is not new at its own point';
  END IF;

  -- 1d. Every X COUNTY/JUDICIAL sample geo_id is found at its own point (X0002-X0004 hold none; X0001 JUDICIAL none).
  SELECT count(*) INTO n FROM _ca0530_pts s
   WHERE s.mtfcc LIKE 'X%'
     AND EXISTS (SELECT 1 FROM essentials.districts d WHERE d.geo_id = s.geo_id
                   AND d.district_type IN ('COUNTY', 'JUDICIAL'))
     AND NOT EXISTS (SELECT 1 FROM _ca0530_new w WHERE w.src_mtfcc = s.mtfcc AND w.src_geo_id = s.geo_id
                       AND w.geo_id = s.geo_id AND w.district_type IN ('COUNTY', 'JUDICIAL'));
  IF n > 0 THEN RAISE EXCEPTION 'CA_0530 gate 1: % X COUNTY/JUDICIAL districts not found at their own point', n; END IF;

  -- 2. Parity with address search's X arms (GEOFENCE_DISTRICT_JOIN), for LOCAL, COUNTY and JUDICIAL.
  CREATE TEMP TABLE _ca0530_addr ON COMMIT DROP AS
  SELECT DISTINCT s.mtfcc AS src_mtfcc, s.geo_id AS src_geo_id, d.geo_id, d.district_type
    FROM _ca0530_pts s
    JOIN essentials.geofence_boundaries gb ON gb.mtfcc LIKE 'X%' AND public.ST_Covers(gb.geometry, s.pt)
    JOIN essentials.districts d ON d.geo_id = gb.geo_id
     AND d.district_type IN ('LOCAL', 'COUNTY', 'JUDICIAL')
     AND ((gb.mtfcc = 'X0001' AND d.district_type IN ('LOCAL', 'COUNTY'))
       OR (gb.mtfcc = 'X0029' AND d.district_type = 'JUDICIAL')
       OR (gb.mtfcc NOT IN ('X0001', 'X0002', 'X0003', 'X0004') AND d.district_type IN ('LOCAL', 'COUNTY', 'JUDICIAL')));
  SELECT count(*) INTO n FROM (
    (SELECT w.src_mtfcc, w.src_geo_id, w.geo_id, w.district_type FROM _ca0530_new w
      WHERE EXISTS (SELECT 1 FROM essentials.geofence_boundaries gb WHERE gb.geo_id = w.geo_id AND gb.mtfcc LIKE 'X%')
        AND w.district_type IN ('LOCAL', 'COUNTY', 'JUDICIAL')
     EXCEPT SELECT * FROM _ca0530_addr)
    UNION ALL
    (SELECT * FROM _ca0530_addr
     EXCEPT SELECT w.src_mtfcc, w.src_geo_id, w.geo_id, w.district_type FROM _ca0530_new w)) x;
  IF n > 0 THEN RAISE EXCEPTION 'CA_0530 gate 2: % rows differ from address search on X layers', n; END IF;

  -- 3. Every Connected profile: nothing lost, only COUNTY/JUDICIAL added. Counts only.
  CREATE TEMP TABLE _ca0530_prof_new ON COMMIT DROP AS
  SELECT DISTINCT f.user_id, r.geo_id, r.district_type
    FROM _ca0530_prof f CROSS JOIN LATERAL connect.resolve_user_local_officials(f.user_id) r;
  SELECT count(*) INTO n_prof FROM _ca0530_prof;
  SELECT count(*) INTO n FROM (SELECT * FROM _ca0530_prof_old EXCEPT SELECT * FROM _ca0530_prof_new) x;
  IF n > 0 THEN RAISE EXCEPTION 'CA_0530 gate 3: % profile rows lost', n; END IF;
  SELECT count(*) INTO n FROM (SELECT * FROM _ca0530_prof_new EXCEPT SELECT * FROM _ca0530_prof_old) x
   WHERE x.district_type NOT IN ('COUNTY', 'JUDICIAL');
  IF n > 0 THEN RAISE EXCEPTION 'CA_0530 gate 3: % profile rows added that are not COUNTY/JUDICIAL', n; END IF;
  SELECT count(DISTINCT user_id), count(*) INTO n_gain_prof, n_gain_rows
    FROM (SELECT * FROM _ca0530_prof_new EXCEPT SELECT * FROM _ca0530_prof_old) x;

  -- 4. Function attributes.
  IF NOT EXISTS (SELECT 1 FROM pg_proc p, _ca0530_fn f
                  WHERE p.oid = 'connect.resolve_user_local_officials(uuid)'::regprocedure
                    AND p.proowner = f.proowner AND p.prosecdef = f.prosecdef
                    AND p.proconfig IS NOT DISTINCT FROM f.proconfig AND p.proacl::text = f.acl
                    AND p.prosrc LIKE '%connect.local_districts_at_point(v_point)%'
                    AND p.prosrc NOT LIKE '%essentials.geofence_boundaries%') THEN
    RAISE EXCEPTION 'CA_0530 gate 4: resolve_user_local_officials owner/ACL/definer/search_path/body not as intended';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_proc p WHERE p.oid = 'connect.local_districts_at_point(public.geometry)'::regprocedure
                    AND p.provolatile = 's' AND p.proconfig = ARRAY['search_path=""']) THEN
    RAISE EXCEPTION 'CA_0530 gate 4: local_districts_at_point is not STABLE with search_path ''''';
  END IF;
  IF has_function_privilege('anon', 'connect.local_districts_at_point(public.geometry)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'connect.local_districts_at_point(public.geometry)', 'EXECUTE')
     OR has_function_privilege('ev_api', 'connect.local_districts_at_point(public.geometry)', 'EXECUTE')
     OR EXISTS (SELECT 1 FROM pg_proc p, aclexplode(p.proacl) a
                 WHERE p.oid = 'connect.local_districts_at_point(public.geometry)'::regprocedure
                   AND a.grantee = 0) THEN
    RAISE EXCEPTION 'CA_0530 gate 4: local_districts_at_point is executable beyond its owner and service_role';
  END IF;

  RAISE NOTICE 'CA_0530 ok: % points; % profiles, % gain rows (% rows added, all X-layer COUNTY/JUDICIAL)',
    n_pts, n_prof, n_gain_prof, n_gain_rows;
END
$gate$;

COMMIT;
