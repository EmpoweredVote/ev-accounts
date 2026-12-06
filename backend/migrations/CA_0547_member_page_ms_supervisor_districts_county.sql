-- CA_0547 — the member page admits COUNTY rows on Mississippi county subdivisions (supervisor districts), as address
-- search does from the same PR.
-- Created 2026-12-06 with Chris Andrews. Steward slot CA_0547; county:28049 claimed. Pairs with CA_0548 (retype).
--
-- WHY
--   In Mississippi the Census county subdivisions (G4040) ARE the county's supervisor districts (Miss. Const. art. 6
--   s 170; all 82 counties have exactly five; CC_0322). Hinds County's supervisors, constables, election commissioners
--   and justice court judges sit on five G4040 rows typed LOCAL, so the member resolver
--   (connect.resolve_jurisdiction_at_point, which reads only LOCAL) names a supervisor district as the member's "City
--   Council" at 175 of 200 random Hinds points, including inside Clinton, Byram, Terry, Raymond, Bolton and Utica.
--   CA_0548 retypes them COUNTY. Before it can, every reader that finds them by location must admit COUNTY on MS G4040:
--     address search   GEOFENCE_DISTRICT_JOIN (districtQueries.ts)   — same PR, code
--     shared guard     MTFCC_DISTRICT_TYPE_GUARD (geoIdGuard.ts)      — same PR, code
--     member page      connect.local_districts_at_point               — this file
--   SCOPED TO MS, as the DC and PR exceptions in those files are: elsewhere (IN, WI) a county subdivision is a township
--   or town, and no other state's G4040 should match a COUNTY row by accident.
--
-- WHAT
--   CREATE OR REPLACE connect.local_districts_at_point(geometry) with one more arm:
--     (gb.mtfcc = 'G4040' AND lower(d.state) = 'ms' AND d.district_type = 'COUNTY')
--   Every other arm is CA_0532's, unchanged. Owner, ACL, STABLE and search_path '' are unchanged (gate 5). The RPC
--   connect.resolve_user_local_officials is not touched (its md5 is pinned). No G4040 COUNTY row exists today, so this
--   file changes no answer (gate 1); it only lets CA_0548's rows stay on the page once they are COUNTY (gate 2).
--   Safe to apply before the code deploys: it admits nothing that exists.
--
-- OLD VALUES
--   No row is written. The function's previous source has md5 9c91d6c6e4f155596d97ba5f6795e7ff (prosrc, CA_0532 as
--   applied 2026-12-06). Reverse: re-run the CREATE FUNCTION body from CA_0532_member_page_x_layer_school_and_state_boards.sql
--   as CREATE OR REPLACE (only after CA_0548 is reversed, or Hinds's offices leave members' pages).
--
-- GATE
--   Pre: the function hashes to 9c91d6c6…; the RPC to 120a5e4c…; no G4040 row of any state is COUNTY.
--   Sample points: one per geo_id on every X layer holding a row the function admits, one per G4040 / G4110 / G4120
--   boundary holding LOCAL or LOCAL_EXEC rows (Hinds's five included). Old answer = the live function, called before
--   the replace.
--   Post: (1) at every point the new answer equals the old one. (2) positive and scope controls, in a sub-transaction
--   that is rolled back: Hinds District 1 retyped COUNTY is found at its own point; an Indiana G4040 township row
--   retyped COUNTY is NOT found at its own point. (3) at every sample point, and inside the control, the function's
--   G4040 rows equal what address search's G4040 arms admit. (4) every Connected profile with a location: the RPC's
--   answer is unchanged (counts only). (5) owner, ACL, volatility and search_path unchanged; the RPC unchanged.
--
-- DRY RUN 2026-12-06: "CA_0547 ok: 2385 points (25 on G4040), none changed; controls: 2804990225 found as COUNTY,
--   1810503808 not found; 12 profiles unchanged". About 3 minutes.
-- CONTROLS, each watched failing on its own gate (one change per copy):
--   pre  expected md5 altered                                  -> pre: function changed since this file was written
--   G1   extra arm G4040 -> SCHOOL                             -> gate 1: 2 (point, district) rows changed
--   G2   the MS COUNTY arm removed                             -> gate 2: Hinds 2804990225 not found at its own point
--   G2   the arm without its MS scope                          -> gate 2: Indiana 1810503808 IS found (not scoped to MS)
--   G3   address-search copy without its MS scope              -> gate 3: 0 at sample points, 1 in the control
--   G4   G4110/G4120 arm removed, gate 1 off                   -> gate 4: 12 profile rows changed
--        (the G4040 -> SCHOOL arm with gate 1 off is caught first by gate 3, 2 rows)
--   G5   ALTER FUNCTION ... SET work_mem                      -> gate 5: owner/ACL/volatility/search_path changed

BEGIN;

SET LOCAL statement_timeout = '600s';

DO $pre$
BEGIN
  IF (SELECT md5(prosrc) FROM pg_proc WHERE oid = 'connect.local_districts_at_point(public.geometry)'::regprocedure)
     <> '9c91d6c6e4f155596d97ba5f6795e7ff' THEN
    RAISE EXCEPTION 'CA_0547 pre: connect.local_districts_at_point changed since this file was written (already applied?)';
  END IF;
  IF (SELECT md5(prosrc) FROM pg_proc WHERE oid = 'connect.resolve_user_local_officials(uuid)'::regprocedure)
     <> '120a5e4c097ee5d9de4b8b8137ac72c2' THEN
    RAISE EXCEPTION 'CA_0547 pre: connect.resolve_user_local_officials changed since CA_0530; re-read it';
  END IF;
  IF EXISTS (SELECT 1 FROM essentials.districts d JOIN essentials.geofence_boundaries gb ON gb.geo_id = d.geo_id
              WHERE gb.mtfcc = 'G4040' AND d.district_type = 'COUNTY') THEN
    RAISE EXCEPTION 'CA_0547 pre: a G4040 row is already COUNTY; this file assumed none (CA_0548 applied first?)';
  END IF;
END
$pre$;

CREATE TEMP TABLE _ca0547_fn ON COMMIT DROP AS
SELECT p.proowner, p.provolatile, p.proconfig, p.proacl::text AS acl
  FROM pg_proc p WHERE p.oid = 'connect.local_districts_at_point(public.geometry)'::regprocedure;

CREATE TEMP TABLE _ca0547_pts ON COMMIT DROP AS
SELECT DISTINCT ON (gb.mtfcc, gb.geo_id) gb.mtfcc, gb.geo_id, public.ST_PointOnSurface(gb.geometry) AS pt
  FROM essentials.geofence_boundaries gb
 WHERE EXISTS (SELECT 1 FROM essentials.districts d WHERE d.geo_id = gb.geo_id
                 AND ((gb.mtfcc LIKE 'X%' AND d.district_type IN
                        ('LOCAL', 'COUNTY', 'JUDICIAL', 'SCHOOL', 'STATE_BOARD_EDUCATION', 'STATE_BOARD'))
                   OR (gb.mtfcc IN ('G4040', 'G4110', 'G4120') AND d.district_type IN ('LOCAL', 'LOCAL_EXEC'))))
 ORDER BY gb.mtfcc, gb.geo_id;

CREATE TEMP TABLE _ca0547_old ON COMMIT DROP AS
SELECT DISTINCT s.mtfcc AS src_mtfcc, s.geo_id AS src_geo_id, a.geo_id, a.district_type
  FROM _ca0547_pts s CROSS JOIN LATERAL connect.local_districts_at_point(s.pt) a;

CREATE TEMP TABLE _ca0547_prof ON COMMIT DROP AS
SELECT p.user_id FROM connect.connected_profiles p
 WHERE p.location_consent = true AND p.encrypted_lat IS NOT NULL AND p.encrypted_lng IS NOT NULL;

CREATE TEMP TABLE _ca0547_prof_old ON COMMIT DROP AS
SELECT DISTINCT f.user_id, r.geo_id, r.district_type
  FROM _ca0547_prof f CROSS JOIN LATERAL connect.resolve_user_local_officials(f.user_id) r;

CREATE OR REPLACE FUNCTION connect.local_districts_at_point(p_point public.geometry)
 RETURNS TABLE(geo_id text, district_type text)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $fn$
  -- The member page's location lookup (CA_0530, CA_0532, CA_0547). Its arms equal the matching arms of
  -- GEOFENCE_DISTRICT_JOIN in backend/src/lib/districtQueries.ts, for every district type; keep the two in step.
  --   G4040, G4110, G4120                -> LOCAL, LOCAL_EXEC (city boundaries)
  --   G4040 in MS only                   -> COUNTY            (Mississippi supervisor districts, CA_0547)
  --   X% (any)                           -> LOCAL             (ward and other sub-city maps)
  --   X% except X0002, X0003, X0004      -> COUNTY            (supervisor, commissioner, county council districts)
  --   X% except X0001 .. X0004           -> JUDICIAL          (appellate districts, X0029)
  --   X0002                              -> SCHOOL            (school board trustee areas)
  --   X0003                              -> STATE_BOARD_EDUCATION
  --   X-CA-SBOE, X-ST-BOARD              -> STATE_BOARD       (Board of Equalization, PSCs, NH Executive Council, regents)
  -- Whole-county and whole-school-district seats come from the stored county and school district, not from here.
  -- ST_Covers, not ST_Contains: a point on a boundary line still matches.
  SELECT d.geo_id, d.district_type
    FROM essentials.geofence_boundaries gb
    JOIN essentials.districts d ON d.geo_id = gb.geo_id
      AND (
        (gb.mtfcc = 'G4040'                AND d.district_type IN ('LOCAL', 'LOCAL_EXEC'))
        OR (gb.mtfcc = 'G4040' AND lower(d.state) = 'ms' AND d.district_type = 'COUNTY')
        OR (gb.mtfcc IN ('G4110', 'G4120') AND d.district_type IN ('LOCAL', 'LOCAL_EXEC'))
        OR (gb.mtfcc LIKE 'X%'             AND d.district_type = 'LOCAL')
        OR (gb.mtfcc LIKE 'X%' AND gb.mtfcc NOT IN ('X0002', 'X0003', 'X0004')
                                           AND d.district_type = 'COUNTY')
        OR (gb.mtfcc LIKE 'X%' AND gb.mtfcc NOT IN ('X0001', 'X0002', 'X0003', 'X0004')
                                           AND d.district_type = 'JUDICIAL')
        OR (gb.mtfcc = 'X0002'             AND d.district_type = 'SCHOOL')
        OR (gb.mtfcc = 'X0003'             AND d.district_type = 'STATE_BOARD_EDUCATION')
        OR (gb.mtfcc IN ('X-CA-SBOE', 'X-ST-BOARD') AND d.district_type = 'STATE_BOARD')
      )
   WHERE public.ST_Covers(gb.geometry, p_point);
$fn$;

-- Address search's G4040 arms (GEOFENCE_DISTRICT_JOIN, this PR), copied for gate 3.
CREATE FUNCTION pg_temp.ca0547_addr_g4040(p_point public.geometry)
 RETURNS TABLE(geo_id text, district_type text) LANGUAGE sql STABLE AS $f$
  SELECT d.geo_id, d.district_type
    FROM essentials.geofence_boundaries gb
    JOIN essentials.districts d ON d.geo_id = gb.geo_id
     AND ((gb.mtfcc = 'G4040' AND d.district_type IN ('LOCAL', 'LOCAL_EXEC'))
       OR (gb.mtfcc = 'G4040' AND lower(d.state) = 'ms' AND d.district_type = 'COUNTY'))
   WHERE public.ST_Covers(gb.geometry, p_point);
$f$;

-- The function's rows at a point that sit on a G4040 boundary covering it.
CREATE FUNCTION pg_temp.ca0547_fn_g4040(p_point public.geometry)
 RETURNS TABLE(geo_id text, district_type text) LANGUAGE sql STABLE AS $f$
  SELECT a.geo_id, a.district_type FROM connect.local_districts_at_point(p_point) a
   WHERE EXISTS (SELECT 1 FROM essentials.geofence_boundaries gb
                  WHERE gb.mtfcc = 'G4040' AND gb.geo_id = a.geo_id AND public.ST_Covers(gb.geometry, p_point));
$f$;

DO $gate$
DECLARE
  n bigint;
  n_pts bigint;
  n_g4040 bigint;
  n_prof bigint;
  v_ms_geo text;
  v_ms_pt public.geometry;
  v_in_geo text;
  v_in_pt public.geometry;
  v_ms_found boolean;
  v_in_found boolean;
  v_ctl_parity bigint;
  v_ctl_ran boolean := false;
BEGIN
  CREATE TEMP TABLE _ca0547_new ON COMMIT DROP AS
  SELECT DISTINCT s.mtfcc AS src_mtfcc, s.geo_id AS src_geo_id, a.geo_id, a.district_type
    FROM _ca0547_pts s CROSS JOIN LATERAL connect.local_districts_at_point(s.pt) a;
  SELECT count(*) INTO n_pts FROM _ca0547_pts;
  SELECT count(*) INTO n_g4040 FROM _ca0547_pts WHERE mtfcc = 'G4040';
  IF n_pts < 1000 OR n_g4040 < 20
     OR (SELECT count(*) FROM _ca0547_pts WHERE mtfcc = 'G4040' AND geo_id IN
           ('2804990225', '2804990963', '2804991701', '2804992439', '2804993177')) <> 5 THEN
    RAISE EXCEPTION 'CA_0547 sample too small or missing Hinds: % points, % on G4040', n_pts, n_g4040;
  END IF;

  -- 1. No answer changes today.
  SELECT count(*) INTO n FROM ((SELECT * FROM _ca0547_old EXCEPT SELECT * FROM _ca0547_new)
                     UNION ALL (SELECT * FROM _ca0547_new EXCEPT SELECT * FROM _ca0547_old)) x;
  IF n > 0 THEN RAISE EXCEPTION 'CA_0547 gate 1: % (point, district) rows changed; expected none', n; END IF;

  -- 2. Controls, rolled back: an MS supervisor district typed COUNTY is found; an Indiana township typed COUNTY is not.
  SELECT s.geo_id, s.pt INTO v_ms_geo, v_ms_pt FROM _ca0547_pts s
   WHERE s.mtfcc = 'G4040' AND s.geo_id = '2804990225';
  SELECT s.geo_id, s.pt INTO v_in_geo, v_in_pt FROM _ca0547_pts s
   WHERE s.mtfcc = 'G4040' AND s.geo_id LIKE '18%'
     AND EXISTS (SELECT 1 FROM essentials.districts d WHERE d.geo_id = s.geo_id AND d.district_type = 'LOCAL')
   ORDER BY s.geo_id LIMIT 1;
  IF v_ms_geo IS NULL OR v_in_geo IS NULL THEN RAISE EXCEPTION 'CA_0547 gate 2: control districts not found'; END IF;
  BEGIN
    UPDATE essentials.districts SET district_type = 'COUNTY'
     WHERE geo_id IN (v_ms_geo, v_in_geo) AND district_type = 'LOCAL';
    GET DIAGNOSTICS n = ROW_COUNT;
    IF n < 2 THEN RAISE EXCEPTION 'CA_0547 gate 2: control retype wrote % row(s), expected at least 2', n; END IF;
    v_ms_found := EXISTS (SELECT 1 FROM connect.local_districts_at_point(v_ms_pt) a
                           WHERE a.geo_id = v_ms_geo AND a.district_type = 'COUNTY');
    v_in_found := EXISTS (SELECT 1 FROM connect.local_districts_at_point(v_in_pt) a
                           WHERE a.geo_id = v_in_geo AND a.district_type = 'COUNTY');
    SELECT count(*) INTO v_ctl_parity FROM (
      (SELECT * FROM pg_temp.ca0547_fn_g4040(v_ms_pt) EXCEPT SELECT * FROM pg_temp.ca0547_addr_g4040(v_ms_pt))
      UNION ALL (SELECT * FROM pg_temp.ca0547_addr_g4040(v_ms_pt) EXCEPT SELECT * FROM pg_temp.ca0547_fn_g4040(v_ms_pt))
      UNION ALL (SELECT * FROM pg_temp.ca0547_fn_g4040(v_in_pt) EXCEPT SELECT * FROM pg_temp.ca0547_addr_g4040(v_in_pt))
      UNION ALL (SELECT * FROM pg_temp.ca0547_addr_g4040(v_in_pt) EXCEPT SELECT * FROM pg_temp.ca0547_fn_g4040(v_in_pt))) x;
    v_ctl_ran := true;
    RAISE EXCEPTION USING ERRCODE = 'EV547', MESSAGE = 'roll back the control';
  EXCEPTION WHEN SQLSTATE 'EV547' THEN NULL;
  END;
  IF NOT v_ctl_ran THEN RAISE EXCEPTION 'CA_0547 gate 2: the control did not run'; END IF;
  IF EXISTS (SELECT 1 FROM essentials.districts WHERE geo_id IN (v_ms_geo, v_in_geo) AND district_type = 'COUNTY') THEN
    RAISE EXCEPTION 'CA_0547 gate 2: the control retype was not rolled back';
  END IF;
  IF NOT v_ms_found THEN
    RAISE EXCEPTION 'CA_0547 gate 2: Hinds % typed COUNTY is not found at its own point', v_ms_geo;
  END IF;
  IF v_in_found THEN
    RAISE EXCEPTION 'CA_0547 gate 2: Indiana township % typed COUNTY IS found at its own point (rule not scoped to MS)', v_in_geo;
  END IF;

  -- 3. Parity with address search's G4040 arms: at every sample point, and inside the control.
  SELECT count(*) INTO n FROM (
    (SELECT s.mtfcc, s.geo_id, f.* FROM _ca0547_pts s CROSS JOIN LATERAL pg_temp.ca0547_fn_g4040(s.pt) f
     EXCEPT SELECT s.mtfcc, s.geo_id, a.* FROM _ca0547_pts s CROSS JOIN LATERAL pg_temp.ca0547_addr_g4040(s.pt) a)
    UNION ALL
    (SELECT s.mtfcc, s.geo_id, a.* FROM _ca0547_pts s CROSS JOIN LATERAL pg_temp.ca0547_addr_g4040(s.pt) a
     EXCEPT SELECT s.mtfcc, s.geo_id, f.* FROM _ca0547_pts s CROSS JOIN LATERAL pg_temp.ca0547_fn_g4040(s.pt) f)) x;
  IF n > 0 OR v_ctl_parity > 0 THEN
    RAISE EXCEPTION 'CA_0547 gate 3: G4040 rows differ from address search (% at sample points, % in the control)', n, v_ctl_parity;
  END IF;

  -- 4. Every Connected profile: unchanged. Counts only.
  CREATE TEMP TABLE _ca0547_prof_new ON COMMIT DROP AS
  SELECT DISTINCT f.user_id, r.geo_id, r.district_type
    FROM _ca0547_prof f CROSS JOIN LATERAL connect.resolve_user_local_officials(f.user_id) r;
  SELECT count(*) INTO n_prof FROM _ca0547_prof;
  IF n_prof = 0 THEN RAISE EXCEPTION 'CA_0547 gate 4: no located profiles to compare'; END IF;
  SELECT count(*) INTO n FROM ((SELECT * FROM _ca0547_prof_old EXCEPT SELECT * FROM _ca0547_prof_new)
                     UNION ALL (SELECT * FROM _ca0547_prof_new EXCEPT SELECT * FROM _ca0547_prof_old)) x;
  IF n > 0 THEN RAISE EXCEPTION 'CA_0547 gate 4: % profile rows changed', n; END IF;

  -- 5. Attributes.
  IF NOT EXISTS (SELECT 1 FROM pg_proc p, _ca0547_fn f
                  WHERE p.oid = 'connect.local_districts_at_point(public.geometry)'::regprocedure
                    AND p.proowner = f.proowner AND p.provolatile = f.provolatile
                    AND p.proconfig IS NOT DISTINCT FROM f.proconfig AND p.proacl::text = f.acl) THEN
    RAISE EXCEPTION 'CA_0547 gate 5: local_districts_at_point owner/ACL/volatility/search_path changed';
  END IF;
  IF (SELECT md5(prosrc) FROM pg_proc WHERE oid = 'connect.resolve_user_local_officials(uuid)'::regprocedure)
     <> '120a5e4c097ee5d9de4b8b8137ac72c2' THEN
    RAISE EXCEPTION 'CA_0547 gate 5: resolve_user_local_officials changed';
  END IF;

  RAISE NOTICE 'CA_0547 ok: % points (% on G4040), none changed; controls: % found as COUNTY, % not found; % profiles unchanged',
    n_pts, n_g4040, v_ms_geo, v_in_geo, n_prof;
END
$gate$;

COMMIT;
