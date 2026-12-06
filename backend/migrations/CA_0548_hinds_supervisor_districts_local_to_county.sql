-- CA_0548 — Hinds County's five supervisor districts are county seats: retype them LOCAL -> COUNTY.
-- Created 2026-12-06 with Chris Andrews. Steward slot CA_0548; county:28049 claimed. Follows CA_0539 (#1857), which did
-- the same for Wayne, Fayette and Harrison counties on X layers.
-- 🔴 Release order: apply only after (a) CA_0547 is applied (pre-check) and (b) this PR's code is DEPLOYED: address
--   search (GEOFENCE_DISTRICT_JOIN) and the shared guard (MTFCC_DISTRICT_TYPE_GUARD) admit COUNTY on Mississippi G4040
--   only from this PR. Applied before the deploy, all 20 Hinds officials vanish from address search and the master-only
--   reachability check goes red.
--
-- WHY
--   CC_0322 seeded Hinds County's supervisor districts on TIGER county subdivisions (G4040), which in Mississippi ARE
--   the supervisor districts (Miss. Const. art. 6 s 170), and typed them LOCAL. Each carries four county offices in
--   Hinds County chambers under the county government (Board of Supervisors, Constables, Election Commission, Justice
--   Court): 20 offices, all held, 0 races. Because they are LOCAL, the member resolver
--   (connect.resolve_jurisdiction_at_point, which reads only LOCAL rows on G4040/G4110/G4120 and X layers) names a
--   supervisor district as the member's "City Council" at 175 of 200 random Hinds points (seed 42), including inside
--   Clinton, Byram, Terry, Raymond, Bolton and Utica, which have no council rows. Inside Jackson its ward map wins.
--   Every other county commission map we hold is COUNTY; the justice court goes COUNTY too, as Harrison's did in
--   CA_0539 (Chris Andrews' choice; the Texas justices of the peace are COUNTY).
--
-- READERS CHECKED (with COUNTY on MS G4040)
--   council pick       reads only LOCAL: these rows leave the slot (the fix).
--   address search     GEOFENCE_DISTRICT_JOIN + MTFCC_DISTRICT_TYPE_GUARD: admit (G4040, ms, COUNTY) from this PR.
--   member page        connect.local_districts_at_point: admits it from CA_0547 (pre-check).
--   essentials tabs    classify by type and title: supervisors and election commissioners -> County Legislators;
--                      constables -> County Officials; justice court judges stay on the Judges tab (as Harrison).
--   read-rank          scopes by mtfcc (G4040 'district'); 0 races hang off these offices.
--   stored values      0 connected_profiles / account_jurisdictions council values point at these geo_ids.
--
-- OLD VALUES (all five were district_type 'LOCAL', mtfcc G4040, state 'ms')
--   06240177-574d-4d2e-98c2-365ddd46dce8  2804990225  Hinds County Supervisor District 1
--   a6f67b53-d2e9-4492-a404-5ac3e26e86ac  2804990963  Hinds County Supervisor District 2
--   6361744a-3041-4e3d-b82f-d95db278b889  2804991701  Hinds County Supervisor District 3
--   10b7c75a-7cf5-452b-bb0b-826026990874  2804992439  Hinds County Supervisor District 4
--   31e3ba3e-2af6-4857-b55a-5a835c54db5a  2804993177  Hinds County Supervisor District 5
--   Reverse: UPDATE essentials.districts SET district_type = 'LOCAL' WHERE id IN (the five) AND district_type = 'COUNTY'.
--
-- GATE
--   Pre: the five rows are LOCAL with 20 offices and 0 races; no other row sits on their geo_ids; 0 stored member
--   council values point at them; connect.local_districts_at_point carries CA_0547's MS COUNTY arm; the sample has its
--   measured shape and at least one point resolves its council to a target.
--   Samples: 'target' = one point on each of the five; 'hinds' = 200 random points in the county (ST_GeneratePoints,
--   seed 42); 'other' = one point on every other X / G4040 / G4110 / G4120 boundary with LOCAL, LOCAL_EXEC, COUNTY or
--   JUDICIAL rows. Located Connected profiles.
--   Post: (1) the five are COUNTY, none LOCAL. (2) no point's council is a target. (3) no other resolver key changes.
--   (4) a council changes only where it was a target; each new council covers its point. (5) the size equals the
--   measurement (see below); every Jackson point keeps its ward. (6) at every point the member page returns the same
--   districts with LOCAL -> COUNTY on the five only, and the same number of offices; the points that change are exactly
--   those that carried a target. (7) every located profile: same jurisdiction, same districts by the same rule, no
--   office lost (counts only).
--   The measurement for (5): before the change the council resolves to a supervisor district at 175 of the 200 Hinds
--   points and at 3 of the 5 target points (the other 2 fall inside Jackson and resolve to a Jackson ward); after it,
--   every one of those is left with no council. 25 Hinds points resolve to a Jackson ward, before and after.
--
-- DRY RUN 2026-12-06 (chained after CA_0547 in one rolled-back transaction):
--   CA_0548: 2139 points (178 changed council, 178 of them left with none, 0 other); hinds 175/175, target 3/3;
--   12 located profiles, offices 430 before, 430 after. Address-search check (this PR's MTFCC_DISTRICT_TYPE_GUARD vs
--   master's) on the five: master admits 0 of 5 COUNTY rows, this PR admits 5, 20 offices round-trip. Scope control:
--   an Indiana G4040 row typed COUNTY is admitted by neither.
-- CONTROLS, each watched failing on its own gate (one change per copy, inserted after the change's row count):
--   pre  CA_0548 run without CA_0547                        -> "apply CA_0547 first"
--   G1   the UPDATE skips 2804993177                       -> gate 1: wrote 4 row(s), expected 5
--   G2   the same, gate 1 off                              -> gate 2: 51 point(s) still resolve to a supervisor district
--   G3   Hinds G4020 county row 28049 retyped LOCAL        -> gate 3: 426 value(s) changed (county, county_name)
--   G4   el-monte-council-district-4 retyped LOCAL_EXEC    -> gate 4: 2 point(s) changed council without a target
--   G5   jackson-ms-ward-7 retyped LOCAL_EXEC, gate 4 off  -> gate 5: hinds 182/175
--   G6   first X0005 COUNTY row retyped LOCAL_EXEC         -> gate 6: the member page's districts changed at 93 point(s)
--   G7   one profile's stored council row LOCAL_EXEC, 4+6 off -> gate 7: 2 of 12 located profiles changed

BEGIN;

-- About 2,000 sample points are each resolved twice; indexed point-in-polygon lookups, not a scan of a large table.
SET LOCAL statement_timeout = '600s';

CREATE TEMP TABLE _ca0548_target ON COMMIT DROP AS
SELECT * FROM (VALUES
  ('06240177-574d-4d2e-98c2-365ddd46dce8'::uuid, '2804990225'), ('a6f67b53-d2e9-4492-a404-5ac3e26e86ac'::uuid, '2804990963'),
  ('6361744a-3041-4e3d-b82f-d95db278b889'::uuid, '2804991701'), ('10b7c75a-7cf5-452b-bb0b-826026990874'::uuid, '2804992439'),
  ('31e3ba3e-2af6-4857-b55a-5a835c54db5a'::uuid, '2804993177')
) AS t(id, geo_id);

CREATE FUNCTION pg_temp.ca0548_local(p_pt public.geometry) RETURNS jsonb LANGUAGE sql STABLE AS $f$
  WITH a AS MATERIALIZED (SELECT * FROM connect.local_districts_at_point(p_pt))
  SELECT jsonb_build_object(
    'pairs', coalesce((SELECT jsonb_agg(a.geo_id || '|' || a.district_type ORDER BY a.geo_id || '|' || a.district_type COLLATE "C") FROM a), '[]'::jsonb),
    'offices', (SELECT count(*) FROM a
                  JOIN essentials.districts d ON d.geo_id = a.geo_id AND d.district_type = a.district_type
                  JOIN essentials.offices o ON o.district_id = d.id
                 WHERE coalesce(o.title, '') NOT ILIKE 'Candidate for%'))
$f$;

CREATE FUNCTION pg_temp.ca0548_local_user(p_user uuid) RETURNS jsonb LANGUAGE sql VOLATILE AS $f$
  WITH a AS MATERIALIZED (SELECT * FROM connect.resolve_user_local_officials(p_user))
  SELECT jsonb_build_object(
    'pairs', coalesce((SELECT jsonb_agg(a.geo_id || '|' || a.district_type ORDER BY a.geo_id || '|' || a.district_type COLLATE "C") FROM a), '[]'::jsonb),
    'offices', (SELECT count(*) FROM a
                  JOIN essentials.districts d ON d.geo_id = a.geo_id AND d.district_type = a.district_type
                  JOIN essentials.offices o ON o.district_id = d.id
                 WHERE coalesce(o.title, '') NOT ILIKE 'Candidate for%'))
$f$;

CREATE FUNCTION pg_temp.ca0548_expect(p_before jsonb) RETURNS jsonb LANGUAGE sql STABLE AS $f$
  SELECT jsonb_build_object(
    'pairs', coalesce((SELECT jsonb_agg(x ORDER BY x COLLATE "C") FROM (
               SELECT CASE WHEN split_part(e, '|', 2) = 'LOCAL' AND split_part(e, '|', 1) IN (SELECT geo_id FROM _ca0548_target)
                           THEN split_part(e, '|', 1) || '|COUNTY' ELSE e END AS x
                 FROM jsonb_array_elements_text(p_before->'pairs') e) s), '[]'::jsonb),
    'offices', p_before->'offices')
$f$;

CREATE TEMP TABLE _ca0548_pts ON COMMIT DROP AS
SELECT 'target'::text AS src, gb.mtfcc, gb.geo_id AS tag, public.ST_PointOnSurface(gb.geometry) AS pt
  FROM essentials.geofence_boundaries gb
 WHERE gb.mtfcc = 'G4040' AND gb.geo_id IN (SELECT geo_id FROM _ca0548_target)
UNION ALL
SELECT 'hinds', 'G4020', '28049#' || row_number() OVER (), g.geom
  FROM essentials.geofence_boundaries gb
 CROSS JOIN LATERAL public.ST_Dump(public.ST_GeneratePoints(gb.geometry, 200, 42)) g
 WHERE gb.mtfcc = 'G4020' AND gb.geo_id = '28049'
UNION ALL
SELECT 'other', w.mtfcc, w.geo_id, public.ST_PointOnSurface(w.geometry)
  FROM essentials.geofence_boundaries w
 WHERE (w.mtfcc LIKE 'X%' OR w.mtfcc IN ('G4040', 'G4110', 'G4120'))
   AND w.geo_id NOT IN (SELECT geo_id FROM _ca0548_target)
   AND EXISTS (SELECT 1 FROM essentials.districts d WHERE d.geo_id = w.geo_id
                 AND d.district_type IN ('LOCAL', 'LOCAL_EXEC', 'COUNTY', 'JUDICIAL'));
ALTER TABLE _ca0548_pts ADD COLUMN lat double precision, ADD COLUMN lng double precision,
  ADD COLUMN j jsonb, ADD COLUMN j2 jsonb, ADD COLUMN l jsonb, ADD COLUMN l2 jsonb;
UPDATE _ca0548_pts SET lat = public.ST_Y(pt), lng = public.ST_X(pt);
UPDATE _ca0548_pts SET j = connect.resolve_jurisdiction_at_point(lat, lng), l = pg_temp.ca0548_local(pt);

-- Profiles: filter first, resolve second (the resolver raises for a member with no location; CA_0479).
CREATE TEMP TABLE _ca0548_prof ON COMMIT DROP AS
SELECT p.user_id, NULL::jsonb AS j, NULL::jsonb AS j2, NULL::jsonb AS l, NULL::jsonb AS l2
  FROM connect.connected_profiles p
 WHERE p.encrypted_lat IS NOT NULL AND p.encrypted_lng IS NOT NULL AND p.location_consent = true;
UPDATE _ca0548_prof f SET j = r.j, l = r.l
  FROM (SELECT user_id, connect.resolve_user_jurisdiction(user_id) AS j, pg_temp.ca0548_local_user(user_id) AS l FROM _ca0548_prof) r
 WHERE r.user_id = f.user_id;

-- Pre-check.
DO $$
DECLARE n int; detail text;
BEGIN
  SELECT count(*) INTO n FROM _ca0548_target t JOIN essentials.districts d ON d.id = t.id AND d.geo_id = t.geo_id
   WHERE d.district_type = 'LOCAL' AND d.mtfcc = 'G4040' AND lower(d.state) = 'ms';
  IF n <> 5 THEN RAISE EXCEPTION 'CA_0548 pre: expected the 5 Hinds rows LOCAL on G4040, found %; already applied?', n; END IF;
  SELECT count(*) INTO n FROM essentials.districts d
   WHERE d.geo_id IN (SELECT geo_id FROM _ca0548_target) AND d.id NOT IN (SELECT id FROM _ca0548_target);
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0548 pre: % other district row(s) share the five geo_ids; re-read', n; END IF;
  SELECT count(*) INTO n FROM essentials.offices o WHERE o.district_id IN (SELECT id FROM _ca0548_target);
  IF n <> 20 THEN RAISE EXCEPTION 'CA_0548 pre: expected 20 offices on the five, found %; re-read', n; END IF;
  SELECT count(*) INTO n FROM essentials.races r JOIN essentials.offices o ON o.id = r.office_id
   WHERE o.district_id IN (SELECT id FROM _ca0548_target);
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0548 pre: % race(s) hang off these offices; check them before retyping', n; END IF;
  SELECT (SELECT count(*) FROM connect.connected_profiles WHERE city_council_geo_id IN (SELECT geo_id FROM _ca0548_target))
       + (SELECT count(*) FROM inform.account_jurisdictions WHERE city_council_geo_id IN (SELECT geo_id FROM _ca0548_target)) INTO n;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0548 pre: % stored member council value(s) point at these rows; they need a refresh', n; END IF;
  IF position($a$(gb.mtfcc = 'G4040' AND lower(d.state) = 'ms' AND d.district_type = 'COUNTY')$a$ IN
       (SELECT prosrc FROM pg_proc WHERE oid = 'connect.local_districts_at_point(public.geometry)'::regprocedure)) = 0 THEN
    RAISE EXCEPTION 'CA_0548 pre: connect.local_districts_at_point lacks the MS G4040 COUNTY arm; apply CA_0547 first';
  END IF;

  SELECT string_agg(src || ' ' || c, ', ' ORDER BY src) INTO detail FROM (SELECT src, count(*) c FROM _ca0548_pts WHERE src <> 'other' GROUP BY 1) x;
  IF detail IS DISTINCT FROM 'hinds 200, target 5' OR (SELECT count(*) FROM _ca0548_pts WHERE src = 'other') < 1000 THEN
    RAISE EXCEPTION 'CA_0548 pre: sample is not the measured shape: %, other %', detail, (SELECT count(*) FROM _ca0548_pts WHERE src = 'other');
  END IF;
  IF (SELECT count(*) FROM _ca0548_pts WHERE j->>'city_council' IN (SELECT geo_id FROM _ca0548_target)) = 0 THEN
    RAISE EXCEPTION 'CA_0548 pre: no sample point resolves its council to a target; the gates below would examine nothing';
  END IF;
  IF (SELECT count(*) FROM _ca0548_prof) = 0 THEN RAISE EXCEPTION 'CA_0548 pre: no located Connected profile to check'; END IF;
END $$;

-- The change.
DO $$
DECLARE n int;
BEGIN
  UPDATE essentials.districts d SET district_type = 'COUNTY'
    FROM _ca0548_target t WHERE d.id = t.id AND d.district_type = 'LOCAL';
  GET DIAGNOSTICS n = ROW_COUNT;
  IF /*G1*/ n <> 5 THEN RAISE EXCEPTION 'CA_0548 gate 1: wrote % row(s), expected 5', n; END IF;
END $$;

-- Post-verify.
DO $$
DECLARE n int; n_pts int; n_changed int; n_null int; n_other int; n_prof int; detail text; v_size text;
BEGIN
  UPDATE _ca0548_pts SET j2 = connect.resolve_jurisdiction_at_point(lat, lng), l2 = pg_temp.ca0548_local(pt);
  UPDATE _ca0548_prof f SET j2 = r.j, l2 = r.l
    FROM (SELECT user_id, connect.resolve_user_jurisdiction(user_id) AS j, pg_temp.ca0548_local_user(user_id) AS l FROM _ca0548_prof) r
   WHERE r.user_id = f.user_id;
  SELECT count(*) INTO n_pts FROM _ca0548_pts;
  SELECT count(*) INTO n_prof FROM _ca0548_prof;

  -- (1) The five are COUNTY; none is LOCAL.
  SELECT count(*) INTO n FROM essentials.districts WHERE id IN (SELECT id FROM _ca0548_target) AND district_type = 'LOCAL';
  IF /*G1*/ (n <> 0 OR (SELECT count(*) FROM essentials.districts WHERE id IN (SELECT id FROM _ca0548_target) AND district_type = 'COUNTY') <> 5) THEN
    RAISE EXCEPTION 'CA_0548 gate 1: % of the five still LOCAL', n;
  END IF;

  -- (2) No point resolves its council to a target.
  SELECT count(*), string_agg(src || ' ' || tag || ' -> ' || (j2->>'city_council'), '; ') INTO n, detail
    FROM _ca0548_pts WHERE j2->>'city_council' IN (SELECT geo_id FROM _ca0548_target);
  IF /*G2*/ n <> 0 THEN RAISE EXCEPTION 'CA_0548 gate 2: % point(s) still resolve their council to a supervisor district: %', n, left(detail, 600); END IF;

  -- (3) Every other resolver key is unchanged at every point.
  SELECT count(*), string_agg(DISTINCT k, ', ') INTO n, detail
    FROM _ca0548_pts p, jsonb_object_keys(p.j || p.j2) k
   WHERE k NOT IN ('city_council', 'city_council_name') AND (p.j->k) IS DISTINCT FROM (p.j2->k);
  IF /*G3*/ n <> 0 THEN RAISE EXCEPTION 'CA_0548 gate 3: % value(s) changed outside the council keys: %', n, detail; END IF;

  -- (4) The council changed only where it was a target; every new council covers its point.
  SELECT count(*), string_agg(src || ' ' || tag || ': ' || coalesce(j->>'city_council', 'NULL') || ' -> ' || coalesce(j2->>'city_council', 'NULL'), '; ')
    INTO n, detail
    FROM _ca0548_pts
   WHERE (j->>'city_council') IS DISTINCT FROM (j2->>'city_council')
     AND coalesce(j->>'city_council', '') NOT IN (SELECT geo_id FROM _ca0548_target);
  IF /*G4*/ n <> 0 THEN RAISE EXCEPTION 'CA_0548 gate 4: % point(s) changed council without a supervisor district before: %', n, left(detail, 600); END IF;
  SELECT count(*), string_agg(src || ' ' || tag || ' -> ' || (j2->>'city_council'), '; ') INTO n, detail
    FROM _ca0548_pts p
   WHERE (p.j->>'city_council') IS DISTINCT FROM (p.j2->>'city_council') AND p.j2->>'city_council' IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM essentials.geofence_boundaries gb JOIN essentials.districts d ON d.geo_id = gb.geo_id AND d.district_type = 'LOCAL'
                      WHERE gb.geo_id = p.j2->>'city_council' AND public.ST_Covers(gb.geometry, p.pt));
  IF /*G4*/ n <> 0 THEN RAISE EXCEPTION 'CA_0548 gate 4: % new council(s) do not cover their point: %', n, left(detail, 600); END IF;

  -- (5) The size of the change on the Hinds samples equals the measurement; Jackson keeps its wards.
  SELECT string_agg(src || ' ' || c || '/' || z, ', ' ORDER BY src) INTO v_size
    FROM (SELECT src,
                 count(*) FILTER (WHERE (j->>'city_council') IS DISTINCT FROM (j2->>'city_council')) c,
                 count(*) FILTER (WHERE (j->>'city_council') IS DISTINCT FROM (j2->>'city_council') AND j2->>'city_council' IS NULL) z
            FROM _ca0548_pts WHERE src IN ('target', 'hinds') GROUP BY 1) x;
  IF /*G5*/ v_size IS DISTINCT FROM 'hinds 175/175, target 3/3' THEN
    RAISE EXCEPTION 'CA_0548 gate 5: changed/left-empty by sample: %; measured hinds 175/175, target 3/3', v_size;
  END IF;
  SELECT count(*), string_agg(tag || ' -> ' || coalesce(j2->>'city_council', 'NULL'), '; ') INTO n, detail
    FROM _ca0548_pts WHERE src IN ('target', 'hinds') AND j->>'city_council' LIKE 'jackson-ms-ward-%'
     AND (j2->>'city_council') IS DISTINCT FROM (j->>'city_council');
  IF /*G5*/ (n <> 0 OR (SELECT count(*) FROM _ca0548_pts WHERE src = 'hinds' AND j2->>'city_council' LIKE 'jackson-ms-ward-%') <> 25) THEN
    RAISE EXCEPTION 'CA_0548 gate 5: Jackson ward points changed (%: %) or are not the measured 25', n, detail;
  END IF;

  -- (6) The member page's location half: same districts (LOCAL -> COUNTY on the five only), same number of offices.
  SELECT count(*), string_agg(src || ' ' || tag, '; ') INTO n, detail
    FROM _ca0548_pts WHERE l2 IS DISTINCT FROM pg_temp.ca0548_expect(l);
  IF /*G6*/ n <> 0 THEN RAISE EXCEPTION 'CA_0548 gate 6: the member page''s districts changed at % point(s): %', n, left(detail, 600); END IF;
  IF /*G6*/ ((SELECT count(*) FROM _ca0548_pts WHERE l2 IS DISTINCT FROM l) <> (SELECT count(*) FROM _ca0548_pts WHERE l->'pairs' ?| ARRAY(SELECT geo_id || '|LOCAL' FROM _ca0548_target))
     OR (SELECT count(*) FROM _ca0548_pts WHERE l->'pairs' ?| ARRAY(SELECT geo_id || '|LOCAL' FROM _ca0548_target)) < 200) THEN
    RAISE EXCEPTION 'CA_0548 gate 6: the LOCAL -> COUNTY rule did not reach every point that carries a target row';
  END IF;

  -- (7) Profiles: same jurisdiction, same local districts (same rule), no office lost. Counts only.
  SELECT count(*) INTO n FROM _ca0548_prof
   WHERE j2 IS DISTINCT FROM j OR l2 IS DISTINCT FROM pg_temp.ca0548_expect(l);
  IF /*G7*/ n <> 0 THEN RAISE EXCEPTION 'CA_0548 gate 7: % of % located profiles changed', n, n_prof; END IF;
  IF /*G7*/ (SELECT count(*) FROM _ca0548_prof WHERE (l2->>'offices')::int < (l->>'offices')::int) <> 0 THEN
    RAISE EXCEPTION 'CA_0548 gate 7: a located profile lost an office';
  END IF;

  SELECT count(*) FILTER (WHERE (j->>'city_council') IS DISTINCT FROM (j2->>'city_council')),
         count(*) FILTER (WHERE (j->>'city_council') IS DISTINCT FROM (j2->>'city_council') AND j2->>'city_council' IS NULL),
         count(*) FILTER (WHERE src = 'other' AND (j->>'city_council') IS DISTINCT FROM (j2->>'city_council'))
    INTO n_changed, n_null, n_other FROM _ca0548_pts;
  RAISE NOTICE 'CA_0548: % points (% changed council, % of them left with none, % other); %; % located profiles, offices % before, % after',
    n_pts, n_changed, n_null, n_other, v_size,
    n_prof, (SELECT sum((l->>'offices')::int) FROM _ca0548_prof), (SELECT sum((l2->>'offices')::int) FROM _ca0548_prof);
END $$;

COMMIT;
