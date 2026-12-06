-- CA_0532 — the member page finds school trustee areas and state boards drawn on X layers, as address search does.
-- Created 2026-12-06 with Chris Andrews. Steward slot CA_0532. Follows CA_0530 (#1848), which moved the member page's
-- location rule into connect.local_districts_at_point and admitted X-layer COUNTY and JUDICIAL rows.
-- 🔴 Release order: apply only after essentials PR "fix(tabs): only education boards go to Educators" is live.
--   Before it, essentials puts every STATE_BOARD row (CA Board of Equalization, utility commissions, NH Executive
--   Council) on the Educators tab and every STATE_BOARD_EDUCATION row in "Uncategorized"; this file would add those rows
--   to members' pages in the wrong place. No ev-accounts code depends on this file: getLocalOfficialsByUserId already
--   asks for exactly the (geo_id, district_type) pairs the function returns (CA_0530).
--
-- WHY
--   After CA_0530 the member page (GET /api/essentials/representatives/me) still missed four X layers that address search
--   shows (districtQueries.ts GEOFENCE_DISTRICT_JOIN):
--     X0002       SCHOOL                 347 school board trustee areas (CA, IN, UT)
--     X0003       STATE_BOARD_EDUCATION  64 state board of education districts (AL, CO, NE, NM, TX, UT)
--     X-CA-SBOE   STATE_BOARD            4 California Board of Equalization districts
--     X-ST-BOARD  STATE_BOARD            31 seats: LA and NE Public Service Commissions, NH Executive Council,
--                                        CU and University of Nebraska regents
--   The stored-jurisdiction lookup finds SCHOOL only at the stored school_district_geo_id (a whole district), and no
--   STATE_BOARD or STATE_BOARD_EDUCATION at all; buildStatewideQuery does not admit those types either.
--
-- WHAT
--   CREATE OR REPLACE connect.local_districts_at_point(geometry) with four more X arms, each copied from address search:
--     X0002 -> SCHOOL; X0003 -> STATE_BOARD_EDUCATION; X-CA-SBOE, X-ST-BOARD -> STATE_BOARD.
--   Every earlier arm is unchanged. Owner, ACL, STABLE and search_path '' are unchanged (gate 4). The RPC
--   connect.resolve_user_local_officials is not touched (it calls this function; its md5 is pinned).
--   After this file the function's X arms equal address search's X arms for every district type (gate 2).
--
-- OLD VALUES
--   No row is written. The function's previous source has md5 f66ea52465368aef2d8a174063b0af8d (prosrc, CA_0530 as
--   applied 2026-12-06). Reverse: re-run the CREATE FUNCTION body from CA_0530_member_page_x_layer_county_districts.sql
--   as CREATE OR REPLACE.
--
-- GATE
--   Pre: the function hashes to f66ea524…; the RPC hashes to 120a5e4c… (CA_0530's body).
--   Sample points: one per geo_id on every X layer holding a row of any type the function or address search admits
--   there, and one per G4040 / G4110 / G4120 boundary holding LOCAL or LOCAL_EXEC rows. Old answer = the live function,
--   called before the replace (not a copy of its rule).
--   Post: (1) at every point the new answer keeps every old row and adds only the four new (layer, type) pairs;
--   positive controls: CA Board of Equalization District 1 and one X0002 trustee area are new at their own points;
--   every X0002/X0003/X-CA-SBOE/X-ST-BOARD sample geo_id is found at its own point. (2) at every point the new answer's
--   X-layer rows equal what address search's X arms admit, for every type. (3) every Connected profile with a location:
--   the RPC's new answer keeps every old row and adds only SCHOOL, STATE_BOARD_EDUCATION or STATE_BOARD rows (counts
--   only). (4) owner, ACL, volatility and search_path of the function unchanged; the RPC unchanged.
--   Dry run 2026-12-06: 2385 points; 12 profiles, 10 gain rows (15 rows added: SCHOOL 9, STATE_BOARD 6); nothing lost.
--   Tamper controls, each watched failing on its own gate: md5 changed (pre); X-CA-SBOE left out (gate 1, the Board of
--   Equalization control); X0003 left out (gate 1, 64 districts not found at their own point); the X% LOCAL arm left out
--   (gate 1, 2210 old rows lost); SCHOOL admitted on G4110/G4120 (gate 1b, 1 added row outside the four arms; a first
--   try, LOCAL_EXEC on X layers, changed no row because none exist, so it proved nothing); the X0002 arm left out of gate
--   2's address-search copy (gate 2, 1402 rows differ: proves gate 2 reads rows; today no rule-only tamper reaches it
--   before gate 1); LOCAL_EXEC left out of the G4040 arm with gate 1a off (gate 3, 5 profile rows lost); EXECUTE granted
--   to anon (gate 4); VOLATILE (gate 4).

BEGIN;

DO $pre$
BEGIN
  IF (SELECT md5(prosrc) FROM pg_proc WHERE oid = 'connect.local_districts_at_point(public.geometry)'::regprocedure)
     <> 'f66ea52465368aef2d8a174063b0af8d' THEN
    RAISE EXCEPTION 'CA_0532 pre: connect.local_districts_at_point changed since this file was written (already applied?)';
  END IF;
  IF (SELECT md5(prosrc) FROM pg_proc WHERE oid = 'connect.resolve_user_local_officials(uuid)'::regprocedure)
     <> '120a5e4c097ee5d9de4b8b8137ac72c2' THEN
    RAISE EXCEPTION 'CA_0532 pre: connect.resolve_user_local_officials changed since CA_0530; re-read it';
  END IF;
END
$pre$;

CREATE TEMP TABLE _ca0532_fn ON COMMIT DROP AS
SELECT p.proowner, p.provolatile, p.proconfig, p.proacl::text AS acl
  FROM pg_proc p WHERE p.oid = 'connect.local_districts_at_point(public.geometry)'::regprocedure;

CREATE TEMP TABLE _ca0532_pts ON COMMIT DROP AS
SELECT DISTINCT ON (gb.mtfcc, gb.geo_id) gb.mtfcc, gb.geo_id, public.ST_PointOnSurface(gb.geometry) AS pt
  FROM essentials.geofence_boundaries gb
 WHERE EXISTS (SELECT 1 FROM essentials.districts d WHERE d.geo_id = gb.geo_id
                 AND ((gb.mtfcc LIKE 'X%' AND d.district_type IN
                        ('LOCAL', 'COUNTY', 'JUDICIAL', 'SCHOOL', 'STATE_BOARD_EDUCATION', 'STATE_BOARD'))
                   OR (gb.mtfcc IN ('G4040', 'G4110', 'G4120') AND d.district_type IN ('LOCAL', 'LOCAL_EXEC'))))
 ORDER BY gb.mtfcc, gb.geo_id;

-- Old answers, from the live function itself.
CREATE TEMP TABLE _ca0532_old ON COMMIT DROP AS
SELECT DISTINCT s.mtfcc AS src_mtfcc, s.geo_id AS src_geo_id, a.geo_id, a.district_type
  FROM _ca0532_pts s CROSS JOIN LATERAL connect.local_districts_at_point(s.pt) a;

CREATE TEMP TABLE _ca0532_prof ON COMMIT DROP AS
SELECT p.user_id FROM connect.connected_profiles p
 WHERE p.location_consent = true AND p.encrypted_lat IS NOT NULL AND p.encrypted_lng IS NOT NULL;

CREATE TEMP TABLE _ca0532_prof_old ON COMMIT DROP AS
SELECT DISTINCT f.user_id, r.geo_id, r.district_type
  FROM _ca0532_prof f CROSS JOIN LATERAL connect.resolve_user_local_officials(f.user_id) r;

CREATE OR REPLACE FUNCTION connect.local_districts_at_point(p_point public.geometry)
 RETURNS TABLE(geo_id text, district_type text)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $fn$
  -- The member page's location lookup (CA_0530, CA_0532). Its X arms equal the X arms of GEOFENCE_DISTRICT_JOIN in
  -- backend/src/lib/districtQueries.ts, for every district type; keep the two in step.
  --   G4040, G4110, G4120                -> LOCAL, LOCAL_EXEC (city boundaries)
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

DO $gate$
DECLARE
  n bigint;
  n_pts bigint;
  n_prof bigint;
  n_gain_prof bigint;
  n_gain_rows bigint;
  v_boe text;
  v_trustee text;
  v_by_type text;
BEGIN
  CREATE TEMP TABLE _ca0532_new ON COMMIT DROP AS
  SELECT DISTINCT s.mtfcc AS src_mtfcc, s.geo_id AS src_geo_id, a.geo_id, a.district_type
    FROM _ca0532_pts s CROSS JOIN LATERAL connect.local_districts_at_point(s.pt) a;
  SELECT count(*) INTO n_pts FROM _ca0532_pts;

  -- 1a. Nothing the old function returned is lost.
  SELECT count(*) INTO n FROM (SELECT * FROM _ca0532_old EXCEPT SELECT * FROM _ca0532_new) x;
  IF n > 0 THEN RAISE EXCEPTION 'CA_0532 gate 1: % old (point, district) rows lost', n; END IF;

  -- 1b. Every added row is one of the four new (layer, type) pairs.
  SELECT count(*) INTO n FROM (SELECT * FROM _ca0532_new EXCEPT SELECT * FROM _ca0532_old) added
   WHERE NOT EXISTS (SELECT 1 FROM essentials.geofence_boundaries gb
                      WHERE gb.geo_id = added.geo_id
                        AND ((gb.mtfcc = 'X0002' AND added.district_type = 'SCHOOL')
                          OR (gb.mtfcc = 'X0003' AND added.district_type = 'STATE_BOARD_EDUCATION')
                          OR (gb.mtfcc IN ('X-CA-SBOE', 'X-ST-BOARD') AND added.district_type = 'STATE_BOARD')));
  IF n > 0 THEN RAISE EXCEPTION 'CA_0532 gate 1: % added rows are not one of the four new layer arms', n; END IF;

  -- 1c. Positive controls: a Board of Equalization district and a trustee area are new at their own points.
  SELECT s.geo_id INTO v_boe FROM _ca0532_pts s WHERE s.mtfcc = 'X-CA-SBOE' ORDER BY s.geo_id LIMIT 1;
  SELECT s.geo_id INTO v_trustee FROM _ca0532_pts s
   WHERE s.mtfcc = 'X0002' AND EXISTS (SELECT 1 FROM essentials.districts d WHERE d.geo_id = s.geo_id AND d.district_type = 'SCHOOL')
   ORDER BY s.geo_id LIMIT 1;
  IF v_boe IS NULL OR v_trustee IS NULL THEN RAISE EXCEPTION 'CA_0532 gate 1: positive-control districts not found'; END IF;
  IF NOT EXISTS (SELECT 1 FROM _ca0532_new WHERE src_mtfcc = 'X-CA-SBOE' AND src_geo_id = v_boe AND geo_id = v_boe AND district_type = 'STATE_BOARD')
     OR EXISTS (SELECT 1 FROM _ca0532_old WHERE src_mtfcc = 'X-CA-SBOE' AND src_geo_id = v_boe AND geo_id = v_boe)
     OR NOT EXISTS (SELECT 1 FROM _ca0532_new WHERE src_mtfcc = 'X0002' AND src_geo_id = v_trustee AND geo_id = v_trustee AND district_type = 'SCHOOL')
     OR EXISTS (SELECT 1 FROM _ca0532_old WHERE src_mtfcc = 'X0002' AND src_geo_id = v_trustee AND geo_id = v_trustee) THEN
    RAISE EXCEPTION 'CA_0532 gate 1: Board of Equalization or trustee-area control is not new at its own point';
  END IF;

  -- 1d. Every sample geo_id on the four layers is found at its own point.
  SELECT count(*) INTO n FROM _ca0532_pts s
   WHERE s.mtfcc IN ('X0002', 'X0003', 'X-CA-SBOE', 'X-ST-BOARD')
     AND EXISTS (SELECT 1 FROM essentials.districts d WHERE d.geo_id = s.geo_id
                   AND d.district_type IN ('SCHOOL', 'STATE_BOARD_EDUCATION', 'STATE_BOARD'))
     AND NOT EXISTS (SELECT 1 FROM _ca0532_new w WHERE w.src_mtfcc = s.mtfcc AND w.src_geo_id = s.geo_id
                       AND w.geo_id = s.geo_id AND w.district_type IN ('SCHOOL', 'STATE_BOARD_EDUCATION', 'STATE_BOARD'));
  IF n > 0 THEN RAISE EXCEPTION 'CA_0532 gate 1: % school/state-board districts not found at their own point', n; END IF;

  -- 2. Parity with every X arm of address search (GEOFENCE_DISTRICT_JOIN), for every district type.
  CREATE TEMP TABLE _ca0532_addr ON COMMIT DROP AS
  SELECT DISTINCT s.mtfcc AS src_mtfcc, s.geo_id AS src_geo_id, d.geo_id, d.district_type
    FROM _ca0532_pts s
    JOIN essentials.geofence_boundaries gb ON gb.mtfcc LIKE 'X%' AND public.ST_Covers(gb.geometry, s.pt)
    JOIN essentials.districts d ON d.geo_id = gb.geo_id
     AND ((gb.mtfcc = 'X0001' AND d.district_type IN ('LOCAL', 'COUNTY'))
       OR (gb.mtfcc = 'X0002' AND d.district_type = 'SCHOOL')
       OR (gb.mtfcc = 'X0003' AND d.district_type = 'STATE_BOARD_EDUCATION')
       OR (gb.mtfcc = 'X0029' AND d.district_type = 'JUDICIAL')
       OR (gb.mtfcc = 'X-CA-SBOE' AND d.district_type = 'STATE_BOARD')
       OR (gb.mtfcc = 'X-ST-BOARD' AND d.district_type = 'STATE_BOARD')
       OR (gb.mtfcc NOT IN ('X0001', 'X0002', 'X0003', 'X0004') AND d.district_type IN ('LOCAL', 'COUNTY', 'JUDICIAL')));
  SELECT count(*) INTO n FROM (
    (SELECT w.* FROM _ca0532_new w
      WHERE EXISTS (SELECT 1 FROM essentials.geofence_boundaries gb WHERE gb.geo_id = w.geo_id AND gb.mtfcc LIKE 'X%')
     EXCEPT SELECT * FROM _ca0532_addr)
    UNION ALL
    (SELECT * FROM _ca0532_addr EXCEPT SELECT * FROM _ca0532_new)) x;
  IF n > 0 THEN RAISE EXCEPTION 'CA_0532 gate 2: % rows differ from address search on X layers', n; END IF;

  -- 3. Every Connected profile: nothing lost; only school and state-board rows added. Counts only.
  CREATE TEMP TABLE _ca0532_prof_new ON COMMIT DROP AS
  SELECT DISTINCT f.user_id, r.geo_id, r.district_type
    FROM _ca0532_prof f CROSS JOIN LATERAL connect.resolve_user_local_officials(f.user_id) r;
  SELECT count(*) INTO n_prof FROM _ca0532_prof;
  SELECT count(*) INTO n FROM (SELECT * FROM _ca0532_prof_old EXCEPT SELECT * FROM _ca0532_prof_new) x;
  IF n > 0 THEN RAISE EXCEPTION 'CA_0532 gate 3: % profile rows lost', n; END IF;
  SELECT count(*) INTO n FROM (SELECT * FROM _ca0532_prof_new EXCEPT SELECT * FROM _ca0532_prof_old) x
   WHERE x.district_type NOT IN ('SCHOOL', 'STATE_BOARD_EDUCATION', 'STATE_BOARD');
  IF n > 0 THEN RAISE EXCEPTION 'CA_0532 gate 3: % profile rows added that are not school or state-board rows', n; END IF;
  SELECT count(DISTINCT user_id), count(*) INTO n_gain_prof, n_gain_rows
    FROM (SELECT * FROM _ca0532_prof_new EXCEPT SELECT * FROM _ca0532_prof_old) x;
  SELECT string_agg(t.district_type || ' ' || t.n, ', ' ORDER BY t.district_type) INTO v_by_type
    FROM (SELECT district_type, count(*) n
            FROM (SELECT * FROM _ca0532_prof_new EXCEPT SELECT * FROM _ca0532_prof_old) x GROUP BY 1) t;

  -- 4. Attributes.
  IF NOT EXISTS (SELECT 1 FROM pg_proc p, _ca0532_fn f
                  WHERE p.oid = 'connect.local_districts_at_point(public.geometry)'::regprocedure
                    AND p.proowner = f.proowner AND p.provolatile = f.provolatile
                    AND p.proconfig IS NOT DISTINCT FROM f.proconfig AND p.proacl::text = f.acl) THEN
    RAISE EXCEPTION 'CA_0532 gate 4: local_districts_at_point owner/ACL/volatility/search_path changed';
  END IF;
  IF (SELECT md5(prosrc) FROM pg_proc WHERE oid = 'connect.resolve_user_local_officials(uuid)'::regprocedure)
     <> '120a5e4c097ee5d9de4b8b8137ac72c2' THEN
    RAISE EXCEPTION 'CA_0532 gate 4: resolve_user_local_officials changed';
  END IF;

  RAISE NOTICE 'CA_0532 ok: % points; % profiles, % gain rows (% rows added, all school or state-board: %)',
    n_pts, n_prof, n_gain_prof, n_gain_rows, v_by_type;
END
$gate$;

COMMIT;
