-- CA_0525 — connect.council_layer_roles: one table says what each X layer is, and the council resolver reads it.
-- Created 2026-12-05 with Chris Andrews. Steward slot CA_0525. Follows step 8 of the council-label plan (CA_0500);
-- the table design was chosen by Chris Andrews 2026-12-05 over a repo list compared against the function source.
-- Guard: backend/scripts/check-council-layer-roles.mjs (defects list backend/data/council-layer-role-defects.json).
--
-- WHY
--   connect.resolve_jurisdiction_at_point fills a member's "City Council" from LOCAL rows, and ranks every X layer
--   first as a city ward map (CA_0473). Each layer that is NOT a ward map has so far been handled by writing its code
--   into the function: X0062 (Indianapolis, CA_0473), X-CA-SPD and X0024 (special districts, CA_0500), X-IN-TWPB
--   (Marion township boards, CA_0509). Nothing warned the author of a new layer, so the defect shipped and was found
--   later each time. Measured 2026-12-05, three more layers hold LOCAL rows for bodies that are not a city council and
--   take the slot today (written down as defects, not fixed here; see the defects file):
--     X0066 Wayne County Commission (MI): 10 of 15 district points, 5 of them inside a city;
--     X0069 Fayette County magisterial districts (KY): beats the Lexington-Fayette council (X0068) at all 12 points;
--     X0074 Harrison County supervisors (MS): 5 of 5 points, 1 inside a city.
--
-- WHAT
--   1. CREATE TABLE connect.council_layer_roles (mtfcc PK, role, decided_in, note). role is one of
--        council             a council's ward map; ranks first (the CA_0473 default for an X layer)
--        council_below_city  a consolidated city-county council map; a city inside it with its own council wins
--        township_board      township boards drawn by district; rank with the township rows
--        not_council         a local body that is never a city council; never fills the slot
--      Not readable by anon, authenticated or ev_api (connect's default privileges grant them; revoked here). RLS on.
--      The resolver is SECURITY DEFINER (owner postgres), so it reads the table without a grant.
--   2. Seed 54 rows: every X layer whose boundaries carry LOCAL rows today (57, read through the boundary's mtfcc as
--      the resolver joins, not districts.mtfcc, which is NULL on X0006-X0012), except the three defects above, which stay
--      unclassified until their own fix decides what each is (they rank exactly as now in the meantime).
--   3. CREATE OR REPLACE the resolver with ONE change, in the council pick: LEFT JOIN the table, exclude not_council,
--      and rank township_board 3 and council_below_city 2. The four layer codes leave the function. Every other line is
--      the live body, byte for byte (the pre-check pins it by md5). With this seed the result is identical everywhere.
--   🔴 From now on, classify a new layer by INSERTing a row here, never by writing its code into the function.
--   check:council-layer-roles fails CI on a LOCAL X layer with no row, and on a layer code written into the function.
--
-- OLD VALUES
--   No row is overwritten. The function's previous source is the CA_0509 body (md5 2cf205c3f5bde3de60a1a99fbea07be8).
--   Reverse: re-run the CREATE OR REPLACE from CA_0509_marion_township_board_districts.sql, then
--   DROP TABLE connect.council_layer_roles.
--
-- GATE
--   Pre: the live source hashes to the CA_0509 body; the table does not exist; after the seed, every LOCAL X layer is
--   either classified or one of the three named defects, and no defect is classified.
--   Sample points, resolved before and after: one per LOCAL geo_id on every X layer (each layer once per geo_id), and
--   one per G4040 / G4110 boundary holding a LOCAL row (the competitors ranked 1 and 3).
--   Post: (1) every point's whole result is unchanged; (2) every Connected profile's whole result is unchanged;
--   (3) the function's owner, grants, SECURITY DEFINER and search_path are unchanged, it reads the table and it holds no
--   X layer code; (4) anon, authenticated and ev_api hold no privilege on the table, RLS is on, 54 rows.
--   Dry run 2026-12-05: 1276 points (975 X, 301 city/township) and 12 profiles resolve unchanged; 54 layers classified.
--   The first seed read districts.mtfcc and missed X0006-X0012 (NULL there); the boundary join found them (57 layers).
--   Tamper controls, each watched failing on its own gate: table already there (pre, "already applied?"); md5 moved
--   (pre); X0091 left out of the seed (seed check); X0007, whose district rows have NULL mtfcc, left out (seed check,
--   proving the boundary join); X0066 seeded (seed check, "defect layer is classified"); X0062 as council (gate 1, 15
--   points: Lawrence and Beech Grove lose their own councils); X-IN-TWPB as council (gate 1, 17 points); X0024 as council
--   (gate 1, Bend); a profile's council row retyped with gate 1 off (gate 2, city_council and its name); EXECUTE granted
--   to anon (gate 3); 'X-CA-SPD' left in the function (gate 3; a first pattern missed codes with a hyphen after the X,
--   caught by the check's unit test); the REVOKE left out (gate 4, privileges); RLS left off (gate 4).
--   check:council-layer-roles, run on this migration applied inside a rolled-back transaction: PASS (57 layers, 54
--   classified, 3 defects); RED on 'X-CA-SPD' written back into the function; RED (NEW) with X0074's defect entry
--   removed; its --selftest: 5 of 5 tampers red.

BEGIN;

-- Sample points. Resolved now, with the old function.
CREATE TEMP TABLE _ca0525_pts ON COMMIT DROP AS
SELECT DISTINCT ON (gb.mtfcc, gb.geo_id) gb.mtfcc, gb.geo_id, public.ST_PointOnSurface(gb.geometry) AS pt
  FROM essentials.geofence_boundaries gb
 WHERE (gb.mtfcc LIKE 'X%' OR gb.mtfcc IN ('G4040', 'G4110', 'G4120'))
   AND EXISTS (SELECT 1 FROM essentials.districts d WHERE d.geo_id = gb.geo_id AND d.district_type = 'LOCAL')
 ORDER BY gb.mtfcc, gb.geo_id;
ALTER TABLE _ca0525_pts ADD COLUMN j jsonb, ADD COLUMN j2 jsonb;
UPDATE _ca0525_pts SET j = connect.resolve_jurisdiction_at_point(public.ST_Y(pt), public.ST_X(pt));

-- Profiles: filter first, resolve second (the resolver raises for a member with no location; CA_0479).
CREATE TEMP TABLE _ca0525_prof ON COMMIT DROP AS
SELECT p.user_id, NULL::jsonb AS j, NULL::jsonb AS j2
  FROM connect.connected_profiles p
 WHERE p.encrypted_lat IS NOT NULL AND p.encrypted_lng IS NOT NULL AND p.location_consent = true;
UPDATE _ca0525_prof f SET j = r.j FROM (SELECT user_id, connect.resolve_user_jurisdiction(user_id) AS j FROM _ca0525_prof) r
 WHERE r.user_id = f.user_id;

CREATE TEMP TABLE _ca0525_fn ON COMMIT DROP AS
SELECT md5(prosrc) h, proowner, proacl::text acl, prosecdef, proconfig::text cfg
  FROM pg_proc WHERE oid = 'connect.resolve_jurisdiction_at_point(double precision,double precision)'::regprocedure;

-- Pre-check.
DO $$
BEGIN
  IF to_regclass('connect.council_layer_roles') IS NOT NULL THEN
    RAISE EXCEPTION 'CA_0525: connect.council_layer_roles already exists; already applied?';
  END IF;
  IF (SELECT h FROM _ca0525_fn) IS DISTINCT FROM '2cf205c3f5bde3de60a1a99fbea07be8' THEN
    RAISE EXCEPTION 'CA_0525: the resolver is no longer the CA_0509 body (md5 %); re-read it before replacing', (SELECT h FROM _ca0525_fn);
  END IF;
  IF (SELECT count(*) FROM _ca0525_pts WHERE mtfcc LIKE 'X%') < 900 OR (SELECT count(*) FROM _ca0525_pts WHERE mtfcc = 'G4110') < 200
     OR (SELECT count(*) FROM _ca0525_prof WHERE j IS NOT NULL) < 5 THEN
    RAISE EXCEPTION 'CA_0525: sample too small: % X points, % city points, % profiles',
      (SELECT count(*) FROM _ca0525_pts WHERE mtfcc LIKE 'X%'), (SELECT count(*) FROM _ca0525_pts WHERE mtfcc = 'G4110'),
      (SELECT count(*) FROM _ca0525_prof WHERE j IS NOT NULL);
  END IF;
END $$;

-- 1. The table.
CREATE TABLE connect.council_layer_roles (
  mtfcc      text PRIMARY KEY CHECK (mtfcc LIKE 'X%'),
  role       text NOT NULL CHECK (role IN ('council', 'council_below_city', 'township_board', 'not_council')),
  decided_in text NOT NULL CHECK (decided_in ~ '^C[AC]_[0-9]{4}$'),
  note       text NOT NULL CHECK (length(note) > 0)
);
COMMENT ON TABLE connect.council_layer_roles IS
  'What each X boundary layer holding LOCAL rows is, for the member city-council pick in connect.resolve_jurisdiction_at_point '
  '(CA_0525). council: a ward map, ranks first. council_below_city: a consolidated council map; a city''s own council inside '
  'it wins. township_board: ranks with township rows. not_council: never fills the slot. A new layer gets a row here, never '
  'a code in the function; check:council-layer-roles fails CI on a LOCAL X layer with no row.';
-- connect's default privileges grant anon SELECT, authenticated arw and ev_api arwd on every new table. This is
-- configuration read only by the SECURITY DEFINER resolver and by the CI check (as postgres), so revoke them.
REVOKE ALL ON connect.council_layer_roles FROM anon, authenticated, ev_api;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON connect.council_layer_roles FROM service_role;
GRANT SELECT ON connect.council_layer_roles TO service_role;
ALTER TABLE connect.council_layer_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY council_layer_roles_service_read ON connect.council_layer_roles FOR SELECT TO service_role USING (true);

-- 2. The seed: every X layer whose boundaries carry LOCAL rows, measured 2026-12-05 the way the resolver joins (on the
--    boundary's mtfcc: X0006-X0012 and 75 X0001 rows have NULL districts.mtfcc), except the three defects.
INSERT INTO connect.council_layer_roles (mtfcc, role, decided_in, note) VALUES
  ('X-CA-SPD', 'not_council', 'CA_0500', 'California special districts (water, health, parks, community services); boards, not a city council'),
  ('X-IN-TWPB', 'township_board', 'CA_0509', 'Marion County IN township board districts (Center, Warren); rank with the townships, below the City-County Council'),
  ('X0001', 'council', 'CA_0525', '217 districts (CA,IN,ut,UT), e.g. 180586000001; chambers: City Common Council - District 1, City Common Council - District 2, 21 more'),
  ('X0006', 'council', 'CA_0525', '11 districts (CA), e.g. sf-supervisor-district-1; chambers: Board of Supervisors'),
  ('X0007', 'council', 'CA_0525', '9 districts (CA), e.g. sd-council-district-1; chambers: City Council'),
  ('X0008', 'council', 'CA_0525', '6 districts (CA), e.g. fremont-council-district-1; chambers: City Council'),
  ('X0009', 'council', 'CA_0525', '8 districts (CA), e.g. berkeley-council-district-1; chambers: City Council'),
  ('X0010', 'council', 'CA_0525', '10 districts (CA), e.g. sj-council-district-1; chambers: City Council'),
  ('X0011', 'council', 'CA_0525', '8 districts (CA), e.g. sacramento-council-district-1; chambers: City Council'),
  ('X0012', 'council', 'CA_0525', '4 districts (or), e.g. portland-or-council-district-1; chambers: City Council'),
  ('X0013', 'council', 'CA_0525', '9 districts (ma), e.g. boston-ma-council-district-1; chambers: City Council'),
  ('X0014', 'council', 'CA_0525', '88 districts (ma), e.g. brockton-ma-council-ward-1; chambers: City Council'),
  ('X0015', 'council', 'CA_0525', '6 districts (nv), e.g. las-vegas-nv-council-ward-1; chambers: Las Vegas City Council'),
  ('X0016', 'council', 'CA_0525', '4 districts (nv), e.g. henderson-nv-council-ward-1; chambers: Henderson City Council'),
  ('X0017', 'council', 'CA_0525', '4 districts (nv), e.g. north-las-vegas-nv-council-ward-1; chambers: North Las Vegas City Council'),
  ('X0020', 'council', 'CA_0525', '6 districts (az), e.g. tucson-az-ward-1; chambers: City Council'),
  ('X0022', 'council', 'CA_0525', '5 districts (ca), e.g. palm-springs-ca-council-district-1; chambers: City Council'),
  ('X0023', 'council', 'CA_0525', '5 districts (ca), e.g. indio-ca-council-district-1; chambers: City Council'),
  ('X0024', 'not_council', 'CA_0500', 'Bend Metro Park & Recreation District (OR); a park district board, not a city council'),
  ('X0025', 'council', 'CA_0525', '7 districts (wa), e.g. seattle-wa-council-district-1; chambers: City Council'),
  ('X0028', 'council', 'CA_0525', '3 districts (wa), e.g. bainbridgeisland-wa-ward-central; chambers: none yet'),
  ('X0030', 'council', 'CA_0525', '10 districts (tx), e.g. austin-tx-council-district-1; chambers: City Council'),
  ('X0032', 'council', 'CA_0525', '7 districts (co), e.g. colorado-springs-co-city-limits; chambers: City Council'),
  ('X0035', 'council', 'CA_0525', '35 districts (tn), e.g. nashville-tn-council-district-1; chambers: Metropolitan Council'),
  ('X0036', 'council', 'CA_0525', '5 districts (fl), e.g. bradenton-fl-council-ward-1; chambers: City Council'),
  ('X0041', 'council', 'CA_0525', '9 districts (fl,FL), e.g. fort-lauderdale-fl-commission-district-1; chambers: City Commission'),
  ('X0042', 'council', 'CA_0525', '6 districts (ga), e.g. milledgeville-ga-council-district-1; chambers: City Council'),
  ('X0044', 'council', 'CA_0525', '8 districts (ga), e.g. columbus-ga-council-district-1; chambers: Columbus Council'),
  ('X0045', 'council', 'CA_0525', '9 districts (ga), e.g. macon-bibb-ga-commission-district-1; chambers: Macon-Bibb County Commission'),
  ('X0046', 'council', 'CA_0525', '9 districts (CA), e.g. long-beach-ca-council-district-1; chambers: City Council'),
  ('X0048', 'council', 'CA_0525', '6 districts (in), e.g. fort-wayne-in-council-district-1; chambers: Fort Wayne Common Council'),
  ('X0050', 'council', 'CA_0525', '6 districts (in), e.g. gary-in-council-district-1; chambers: Gary Common Council'),
  ('X0052', 'council', 'CA_0525', '5 districts (mn), e.g. duluth-mn-council-district-1; chambers: Duluth City Council'),
  ('X0053', 'council', 'CA_0525', '7 districts (mn), e.g. saint-paul-mn-ward-1; chambers: Saint Paul City Council'),
  ('X0056', 'council', 'CA_0525', '7 districts (nc), e.g. charlotte-nc-council-district-1; chambers: Charlotte City Council'),
  ('X0058', 'council', 'CA_0525', '10 districts (pa), e.g. phl-council-district-1; chambers: Philadelphia City Council'),
  ('X0059', 'council', 'CA_0525', '4 districts (sc), e.g. cola-council-district-1; chambers: Columbia City Council'),
  ('X0062', 'council_below_city', 'CA_0473', 'Indianapolis City-County Council (consolidated); a city inside Marion County that keeps its own council (Lawrence, Beech Grove) wins'),
  ('X0063', 'council', 'CA_0525', '10 districts (oh), e.g. akron-oh-ward-1; chambers: Akron City Council'),
  ('X0065', 'council', 'CA_0525', '7 districts (mi), e.g. detroit-mi-council-district-1; chambers: Detroit Board of Police Commissioners, Detroit City Council'),
  ('X0067', 'council', 'CA_0525', '7 districts (nd), e.g. grand-forks-nd-ward-1; chambers: Grand Forks City Council'),
  ('X0068', 'council', 'CA_0525', '12 districts (ky), e.g. lexington-fayette-ky-council-district-1; chambers: Lexington-Fayette Urban County Council'),
  ('X0070', 'council', 'CA_0525', '6 districts (ks), e.g. wichita-ks-council-district-1; chambers: Wichita City Council'),
  ('X0072', 'council', 'CA_0525', '4 districts (sd), e.g. aberdeen-sd-council-district-northeast; chambers: Aberdeen City Council'),
  ('X0073', 'council', 'CA_0525', '7 districts (ms), e.g. biloxi-ms-ward-1; chambers: Biloxi City Council'),
  ('X0075', 'council', 'CA_0525', '14 districts (MO), e.g. stlouis-mo-ward-1; chambers: Board of Aldermen'),
  ('X0077', 'council', 'CA_0525', '12 districts (ga), e.g. atlanta-ga-council-1; chambers: Atlanta City Council'),
  ('X0081', 'council', 'CA_0525', '6 districts (ak), e.g. anchorage-ak-assembly-1; chambers: Anchorage Assembly'),
  ('X0082', 'council', 'CA_0525', '9 districts (hi), e.g. honolulu-hi-council-district-1; chambers: Honolulu City Council'),
  ('X0083', 'council', 'CA_0525', '6 districts (id), e.g. boise-id-council-district-1; chambers: Boise City Council'),
  ('X0085', 'council', 'CA_0525', '7 districts (ms), e.g. jackson-ms-ward-1; chambers: Jackson City Council'),
  ('X0086', 'council', 'CA_0525', '6 districts (nv), e.g. reno-nv-council-ward-1; chambers: Reno City Council'),
  ('X0089', 'council', 'CA_0525', '6 districts (ca), e.g. santa-cruz-ca-council-district-1; chambers: City Council'),
  ('X0091', 'council', 'CA_0525', '141 districts (in), e.g. beech-grove-in-council-district-1; chambers: Beech Grove Common Council, Bluffton Common Council, 23 more');

DO $$
DECLARE detail text;
BEGIN
  SELECT string_agg(DISTINCT d.mtfcc, ', ') INTO detail
    FROM (SELECT gb.mtfcc FROM essentials.geofence_boundaries gb
            JOIN essentials.districts dd ON dd.geo_id = gb.geo_id AND dd.district_type = 'LOCAL'
           WHERE gb.mtfcc LIKE 'X%') d
   WHERE d.mtfcc NOT IN ('X0066', 'X0069', 'X0074')
     AND NOT EXISTS (SELECT 1 FROM connect.council_layer_roles r WHERE r.mtfcc = d.mtfcc);
  IF detail IS NOT NULL THEN
    RAISE EXCEPTION 'CA_0525: LOCAL X layer(s) loaded since the measurement, not classified here: %; classify them first', detail;
  END IF;
  IF EXISTS (SELECT 1 FROM connect.council_layer_roles WHERE mtfcc IN ('X0066', 'X0069', 'X0074')) THEN
    RAISE EXCEPTION 'CA_0525: a defect layer is classified; its fix must decide its role and measure the result';
  END IF;
END $$;

-- 3. The resolver, reading the table.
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
    -- CA_0525: what an X layer is (council ward map, consolidated council, township board, or not a council at all)
    -- is read from connect.council_layer_roles, never from a layer code written here. A layer with no row ranks as a
    -- ward map, the CA_0473 default; check:council-layer-roles fails CI until someone classifies it.
    LEFT JOIN connect.council_layer_roles r ON r.mtfcc = gb.mtfcc
    WHERE public.ST_Covers(gb.geometry, v_point)
      AND (
        gb.mtfcc LIKE 'X%'
        OR gb.mtfcc IN ('G4040', 'G4110', 'G4120')
      )
      -- CA_0500: a special district (water, health, parks, community services) is a local body, never a city council.
      -- Its layer carries LOCAL rows so that address search lists its board; it must not fill the council slot.
      AND r.role IS DISTINCT FROM 'not_council'
    -- CA_0473: rank by what the body is, not only by which layer drew it. A ward map wins; then the city's own
    -- council; then a consolidated city-county council map (role council_below_city: Indianapolis), which covers
    -- cities inside the county that keep their own council (Lawrence, Beech Grove); then township and CDP boards
    -- (CA_0509: role township_board ranks with them, though its layer code starts with X).
    ORDER BY
      CASE WHEN r.role = 'township_board' THEN 3
           WHEN r.role = 'council_below_city' THEN 2
           WHEN gb.mtfcc LIKE 'X%' THEN 0
           WHEN gb.mtfcc = 'G4110' THEN 1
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
DECLARE n int; detail text; f record; o record; fn_src text;
BEGIN
  UPDATE _ca0525_pts SET j2 = connect.resolve_jurisdiction_at_point(public.ST_Y(pt), public.ST_X(pt));
  UPDATE _ca0525_prof f2 SET j2 = r.j FROM (SELECT user_id, connect.resolve_user_jurisdiction(user_id) AS j FROM _ca0525_prof) r
   WHERE r.user_id = f2.user_id;

  -- (1) Every point resolves exactly as before.
  SELECT count(*), string_agg(mtfcc || ' ' || geo_id || ': ' || coalesce(j->>'city_council', 'NULL') || ' -> ' || coalesce(j2->>'city_council', 'NULL'), '; ')
    INTO n, detail FROM _ca0525_pts WHERE j IS DISTINCT FROM j2;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0525 gate 1: % point(s) resolve differently: %', n, left(detail, 600); END IF;

  -- (2) Every Connected profile resolves exactly as before (keys only in the message; no member detail).
  SELECT count(*), string_agg(DISTINCT k, ', ') INTO n, detail
    FROM _ca0525_prof p, LATERAL (SELECT jsonb_object_keys(p.j || p.j2) k) x
   WHERE (p.j->k) IS DISTINCT FROM (p.j2->k);
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0525 gate 2: % profile value(s) changed: %', n, detail; END IF;

  -- (3) Function: same owner, grants, security and search_path; reads the table; no X layer code left in it.
  SELECT prosrc, proowner, proacl::text acl, prosecdef, proconfig::text cfg INTO f
    FROM pg_proc WHERE oid = 'connect.resolve_jurisdiction_at_point(double precision,double precision)'::regprocedure;
  SELECT * INTO o FROM _ca0525_fn;
  IF f.proowner IS DISTINCT FROM o.proowner OR f.acl IS DISTINCT FROM o.acl OR f.prosecdef IS DISTINCT FROM o.prosecdef
     OR f.cfg IS DISTINCT FROM o.cfg THEN
    RAISE EXCEPTION 'CA_0525 gate 3: resolver owner/grants/security/search_path changed: % / % / % / %', f.proowner, f.acl, f.prosecdef, f.cfg;
  END IF;
  IF position('connect.council_layer_roles' IN f.prosrc) = 0 THEN
    RAISE EXCEPTION 'CA_0525 gate 3: the resolver does not read connect.council_layer_roles';
  END IF;
  IF f.prosrc ~ $re$'X[A-Za-z0-9-]+'$re$ THEN
    RAISE EXCEPTION 'CA_0525 gate 3: the resolver still names an X layer: %', substring(f.prosrc FROM $re$'X[A-Za-z0-9-]+'$re$);
  END IF;

  -- (4) The table: closed to the API roles, RLS on, 54 rows.
  SELECT string_agg(r || ':' || p, ', ') INTO detail
    FROM unnest(ARRAY['anon', 'authenticated', 'ev_api']) r, unnest(ARRAY['SELECT', 'INSERT', 'UPDATE', 'DELETE']) p
   WHERE has_table_privilege(r, 'connect.council_layer_roles', p);
  IF detail IS NOT NULL THEN RAISE EXCEPTION 'CA_0525 gate 4: API roles hold privileges on the table: %', detail; END IF;
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'connect.council_layer_roles'::regclass) THEN
    RAISE EXCEPTION 'CA_0525 gate 4: RLS is off on connect.council_layer_roles';
  END IF;
  SELECT count(*) INTO n FROM connect.council_layer_roles;
  IF n <> 54 THEN RAISE EXCEPTION 'CA_0525 gate 4: expected 54 rows, found %', n; END IF;

  RAISE NOTICE 'CA_0525: % points (% X, % city/township) and % profiles resolve unchanged; % layers classified',
    (SELECT count(*) FROM _ca0525_pts), (SELECT count(*) FROM _ca0525_pts WHERE mtfcc LIKE 'X%'),
    (SELECT count(*) FROM _ca0525_pts WHERE mtfcc NOT LIKE 'X%'), (SELECT count(*) FROM _ca0525_prof), n;
END $$;

COMMIT;
