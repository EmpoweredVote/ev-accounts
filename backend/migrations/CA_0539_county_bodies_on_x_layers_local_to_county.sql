-- CA_0539 — three county bodies drawn on X layers: district_type LOCAL -> COUNTY.
-- Created 2026-12-06 with Chris Andrews. Steward slot CA_0539. Handoff 4 part 2 of the council-label work (the long-term
-- fix chosen by Chris Andrews 2026-12-05 over marking the layers not_council in connect.council_layer_roles).
--
-- WHY
--   connect.resolve_jurisdiction_at_point fills a member's "City Council" from LOCAL rows. Three county bodies were filed
--   LOCAL on their own X layers, so they took that slot (backend/data/council-layer-role-defects.json, measured by
--   CA_0525):
--     X0066 Wayne County Commission (MI), 15 districts: the council slot at 10 of its 15 district points.
--     X0069 Fayette County magisterial districts (KY), 3 districts (magistrates, constables): beat the
--           Lexington-Fayette Urban County Council (X0068) at all 12 of that council's district points.
--     X0074 Harrison County supervisor districts (MS), 5 districts (supervisors, constables, election commission,
--           justice court): the slot at 5 of 5 points.
--   Every other county commission map we hold (about 39 X layers, e.g. X0005 LA supervisors) is COUNTY. The filing was
--   the error, so the fix is the type. Once no row on a layer is LOCAL, the layer leaves the council pick and the CI
--   check check:council-layer-roles reports it FIXED (this PR deletes the three defect entries).
--
--   The Harrison justice court stays on the same rows, COUNTY (Chris Andrews 2026-12-06): Texas justices of the peace
--   are COUNTY too; the essentials frontend puts any "Judge" title on the Judges tab whatever the type; and JUDICIAL
--   would need new district rows plus a geoIdGuard X arm (its X catch-all admits only LOCAL and COUNTY).
--
-- READERS CHECKED (2026-12-06, before writing this)
--   The member page reads X-layer COUNTY rows since CA_0530 (#1848, applied, deployed): connect.local_districts_at_point
--   admits X% COUNTY except X0002-X0004. Address search (districtQueries.ts GEOFENCE_DISTRICT_JOIN) and geoIdGuard.ts
--   admit X COUNTY. topicApplicability.ts and both campaign-finance services treat COUNTY like LOCAL.
--   electionGrouping.ts only reads races: there are none on these 41 offices. essentialsBrowseService.ts pairs districts
--   by geometry and passes the type through. resolve_jurisdiction_at_point's 'county' key reads G4020 only, so these
--   rows cannot become a member's county. position_descriptions match none of these titles under either type.
--   Essentials frontend (classify.js, run on these titles): commissioners and supervisors stay "County Legislators";
--   constables and magistrates move from "Local (Other)" to "County Officials"; election commissioners from
--   "City Council" to "County Legislators"; justice court judges stay on the Judges tab.
--   No stored member value points at these layers (0 connected_profiles.city_council_geo_id,
--   0 inform.account_jurisdictions.city_council_geo_id), and no located member lives in the three counties.
--
-- OLD VALUES
--   district_type was 'LOCAL' on all 23 rows below (the pre-check refuses any other state). Nothing else is written.
--     X0066  3612cf80-9087-47a6-9216-2c21f39e92b4  wayne-county-mi-commission-district-1   Wayne County Commission District 1
--     X0066  c50ec3ab-9898-4a16-94e4-5abde5f1a1be  wayne-county-mi-commission-district-2   Wayne County Commission District 2
--     X0066  a93a1ba0-ab1a-4eed-b285-f1e4f95efcda  wayne-county-mi-commission-district-3   Wayne County Commission District 3
--     X0066  806d71bc-2af6-447d-b8ee-d53e9020b9d6  wayne-county-mi-commission-district-4   Wayne County Commission District 4
--     X0066  c8269328-acd4-4622-a867-373ce9978dd7  wayne-county-mi-commission-district-5   Wayne County Commission District 5
--     X0066  6176b1a4-1156-42e5-9069-b72388b9c6df  wayne-county-mi-commission-district-6   Wayne County Commission District 6
--     X0066  733b1ef5-ba9b-43d3-bf7a-2e9580c3f212  wayne-county-mi-commission-district-7   Wayne County Commission District 7
--     X0066  db127fc3-6ef3-42e0-a415-35f6777935df  wayne-county-mi-commission-district-8   Wayne County Commission District 8
--     X0066  7b0f8822-21a3-440d-9859-8d7376841e2b  wayne-county-mi-commission-district-9   Wayne County Commission District 9
--     X0066  b84bb18c-388b-4b39-bcbc-da6fc6f2beb5  wayne-county-mi-commission-district-10  Wayne County Commission District 10
--     X0066  23b5a355-93c9-4b97-9f1e-66e694bc6172  wayne-county-mi-commission-district-11  Wayne County Commission District 11
--     X0066  d51e043f-98c3-4bf7-807b-e1fc86d69dd8  wayne-county-mi-commission-district-12  Wayne County Commission District 12
--     X0066  9916b47f-9929-43af-a8f8-427f8866ee21  wayne-county-mi-commission-district-13  Wayne County Commission District 13
--     X0066  0ca6a9c2-cd60-4ac0-b070-022984779676  wayne-county-mi-commission-district-14  Wayne County Commission District 14
--     X0066  88409f7f-cdde-436d-b0a5-5667481e79de  wayne-county-mi-commission-district-15  Wayne County Commission District 15
--     X0069  8cbff9c8-51ed-4960-a07d-e08b088031a2  fayette-county-ky-magisterial-district-1  Fayette County Magisterial District 1
--     X0069  23f4f09a-7021-4dcc-8e85-29cc3271d693  fayette-county-ky-magisterial-district-2  Fayette County Magisterial District 2
--     X0069  93eba269-ca12-432f-bdfc-9de906ff3cc9  fayette-county-ky-magisterial-district-3  Fayette County Magisterial District 3
--     X0074  c799f413-4bb3-424f-89c2-9d176a8f539b  harrison-ms-supervisor-district-1  Harrison County Supervisor District 1
--     X0074  61b90173-81bc-49d8-b34a-dd005ce74d90  harrison-ms-supervisor-district-2  Harrison County Supervisor District 2
--     X0074  feca1bb4-4af4-4baf-a250-0b59f9a5e205  harrison-ms-supervisor-district-3  Harrison County Supervisor District 3
--     X0074  5238bb6c-06dd-4baa-afa0-94579705a8a6  harrison-ms-supervisor-district-4  Harrison County Supervisor District 4
--     X0074  106e4925-633d-4492-a9c7-66eb4355dd6e  harrison-ms-supervisor-district-5  Harrison County Supervisor District 5
--   Reverse: UPDATE essentials.districts SET district_type = 'LOCAL' WHERE id IN (the 23 ids above);
--   and restore the three entries in backend/data/council-layer-role-defects.json.
--
-- GATE
--   Pre: the 23 ids exist, all LOCAL, and are every district row on the three layers; each layer's (geo_id, label)
--   sha256 equals its defect entry (the same fingerprint check:council-layer-roles computes), so the rows are the ones
--   measured; none of the three layers has a connect.council_layer_roles row; no race hangs off their 41 offices; no
--   stored member council value points at them; at least one sample point resolves its council to them.
--   Sample points, resolved before and after: one per district on the three layers (target), one per Lexington council
--   district X0068 (lex), and one per other X boundary carrying LOCAL, COUNTY or JUDICIAL rows (ward).
--   Post: (1) exactly 23 rows written, 0 LOCAL rows left on the three layers; (2) no point resolves its council to them;
--   (3) every resolver key other than city_council / city_council_name is unchanged at every point; (4) a point's
--   council changed only where it was one of these layers before, and every new council is a LOCAL row whose own
--   boundary covers the point; (5) the size of the change on the target and lex samples equals the measurement, every
--   lex point names its own X0068 district and every Fayette point an X0068 district; (6) the member page's location
--   half (connect.local_districts_at_point, joined to offices as getLocalOfficialsByUserId does) returns at every point
--   the same districts, with LOCAL -> COUNTY on the 23 geo_ids only, and the same number of offices; (7) every located
--   Connected profile resolves the same jurisdiction, the same local districts (same LOCAL -> COUNTY rule) and the same
--   number of offices.
--   Dry run 2026-12-06: 1603 points (23 target, 12 lex, 1568 ward); 30 changed council, 15 of them left with none, 0 ward
--   points changed. Wayne 10/10 and Harrison 5/5 (changed / left empty: no city council map under them), Fayette 3/0 and
--   Lexington 12/0, every Lexington point naming its own X0068 district: the CA_0525 measurement exactly (Lexington right at
--   all 15 points, Wayne's 10 and Harrison's 5 empty). 12 located profiles, 0 changed; their offices 430 before, 430 after.
--   check:council-layer-roles run on the same transaction after this file: the three layers report FIXED with the old
--   defects file, PASS with the emptied one; before this file, the emptied file FAILS with NEW X0066/X0069/X0074.
--   🔴 So APPLY THIS BEFORE MERGING: the check reads live prod on master pushes, and the emptied defects file is red
--   against the old rows.
--   Tamper controls, each asserted present, then watched failing ON ITS OWN GATE (an earlier gate switched off where it
--   caught it first): a target label changed (pre-check, X0074 fingerprint); harrison-ms-supervisor-district-5 left out of
--   the UPDATE (gate 1, 22 rows; with gate 1 off, gate 2 at that point); county 21067 retyped LOCAL (gate 3, county keys
--   at 30 points); el-monte-council-district-4 retyped LOCAL_EXEC (gate 4); Lexington council district 1 retyped COUNTY
--   (gate 5, by name); one X0005 LA supervisor row retyped LOCAL_EXEC (gate 6, 24 points); a located profile's council
--   retyped LOCAL_EXEC (gate 7, 1 of 12 profiles; gates 4 and 6 off).

BEGIN;

-- About 1,600 sample points are each resolved twice (before and after); the 30 s default is too short for that. These
-- are indexed point-in-polygon lookups on geofence_boundaries, not a scan of a large table.
SET LOCAL statement_timeout = '600s';

CREATE TEMP TABLE _ca0539_target ON COMMIT DROP AS
SELECT * FROM (VALUES
  ('X0066', '3612cf80-9087-47a6-9216-2c21f39e92b4'::uuid), ('X0066', 'c50ec3ab-9898-4a16-94e4-5abde5f1a1be'::uuid),
  ('X0066', 'a93a1ba0-ab1a-4eed-b285-f1e4f95efcda'::uuid), ('X0066', '806d71bc-2af6-447d-b8ee-d53e9020b9d6'::uuid),
  ('X0066', 'c8269328-acd4-4622-a867-373ce9978dd7'::uuid), ('X0066', '6176b1a4-1156-42e5-9069-b72388b9c6df'::uuid),
  ('X0066', '733b1ef5-ba9b-43d3-bf7a-2e9580c3f212'::uuid), ('X0066', 'db127fc3-6ef3-42e0-a415-35f6777935df'::uuid),
  ('X0066', '7b0f8822-21a3-440d-9859-8d7376841e2b'::uuid), ('X0066', 'b84bb18c-388b-4b39-bcbc-da6fc6f2beb5'::uuid),
  ('X0066', '23b5a355-93c9-4b97-9f1e-66e694bc6172'::uuid), ('X0066', 'd51e043f-98c3-4bf7-807b-e1fc86d69dd8'::uuid),
  ('X0066', '9916b47f-9929-43af-a8f8-427f8866ee21'::uuid), ('X0066', '0ca6a9c2-cd60-4ac0-b070-022984779676'::uuid),
  ('X0066', '88409f7f-cdde-436d-b0a5-5667481e79de'::uuid),
  ('X0069', '8cbff9c8-51ed-4960-a07d-e08b088031a2'::uuid), ('X0069', '23f4f09a-7021-4dcc-8e85-29cc3271d693'::uuid),
  ('X0069', '93eba269-ca12-432f-bdfc-9de906ff3cc9'::uuid),
  ('X0074', 'c799f413-4bb3-424f-89c2-9d176a8f539b'::uuid), ('X0074', '61b90173-81bc-49d8-b34a-dd005ce74d90'::uuid),
  ('X0074', 'feca1bb4-4af4-4baf-a250-0b59f9a5e205'::uuid), ('X0074', '5238bb6c-06dd-4baa-afa0-94579705a8a6'::uuid),
  ('X0074', '106e4925-633d-4492-a9c7-66eb4355dd6e'::uuid)
) AS t(mtfcc, id);
ALTER TABLE _ca0539_target ADD COLUMN geo_id text;
UPDATE _ca0539_target t SET geo_id = d.geo_id FROM essentials.districts d WHERE d.id = t.id;

-- The member page's location half at a point: its (geo_id, district_type) pairs, sorted, and the offices they carry
-- (getLocalOfficialsByUserId joins the same pairs to offices and drops 'Candidate for%' titles).
CREATE FUNCTION pg_temp.ca0539_local(p_pt public.geometry) RETURNS jsonb LANGUAGE sql STABLE AS $f$
  WITH a AS MATERIALIZED (SELECT * FROM connect.local_districts_at_point(p_pt))
  SELECT jsonb_build_object(
    'pairs', coalesce((SELECT jsonb_agg(a.geo_id || '|' || a.district_type ORDER BY a.geo_id || '|' || a.district_type COLLATE "C") FROM a), '[]'::jsonb),
    'offices', (SELECT count(*) FROM a
                  JOIN essentials.districts d ON d.geo_id = a.geo_id AND d.district_type = a.district_type
                  JOIN essentials.offices o ON o.district_id = d.id
                 WHERE coalesce(o.title, '') NOT ILIKE 'Candidate for%'))
$f$;

-- The same for a member, through the RPC the page calls.
CREATE FUNCTION pg_temp.ca0539_local_user(p_user uuid) RETURNS jsonb LANGUAGE sql VOLATILE AS $f$
  WITH a AS MATERIALIZED (SELECT * FROM connect.resolve_user_local_officials(p_user))
  SELECT jsonb_build_object(
    'pairs', coalesce((SELECT jsonb_agg(a.geo_id || '|' || a.district_type ORDER BY a.geo_id || '|' || a.district_type COLLATE "C") FROM a), '[]'::jsonb),
    'offices', (SELECT count(*) FROM a
                  JOIN essentials.districts d ON d.geo_id = a.geo_id AND d.district_type = a.district_type
                  JOIN essentials.offices o ON o.district_id = d.id
                 WHERE coalesce(o.title, '') NOT ILIKE 'Candidate for%'))
$f$;

-- What a 'before' value should become: LOCAL -> COUNTY on the 23 geo_ids, nothing else.
CREATE FUNCTION pg_temp.ca0539_expect(p_before jsonb) RETURNS jsonb LANGUAGE sql STABLE AS $f$
  SELECT jsonb_build_object(
    'pairs', coalesce((SELECT jsonb_agg(x ORDER BY x COLLATE "C") FROM (
               SELECT CASE WHEN split_part(e, '|', 2) = 'LOCAL' AND split_part(e, '|', 1) IN (SELECT geo_id FROM _ca0539_target)
                           THEN split_part(e, '|', 1) || '|COUNTY' ELSE e END AS x
                 FROM jsonb_array_elements_text(p_before->'pairs') e) s), '[]'::jsonb),
    'offices', p_before->'offices')
$f$;

-- Sample points. Resolved now, before the change.
CREATE TEMP TABLE _ca0539_pts ON COMMIT DROP AS
SELECT 'target'::text AS src, gb.mtfcc, gb.geo_id AS tag, public.ST_PointOnSurface(gb.geometry) AS pt
  FROM essentials.geofence_boundaries gb WHERE gb.mtfcc IN ('X0066', 'X0069', 'X0074')
UNION ALL
SELECT 'lex', gb.mtfcc, gb.geo_id, public.ST_PointOnSurface(gb.geometry)
  FROM essentials.geofence_boundaries gb WHERE gb.mtfcc = 'X0068'
UNION ALL
SELECT 'ward', w.mtfcc, w.geo_id, public.ST_PointOnSurface(w.geometry)
  FROM essentials.geofence_boundaries w
 WHERE w.mtfcc LIKE 'X%' AND w.mtfcc NOT IN ('X0066', 'X0068', 'X0069', 'X0074')
   AND EXISTS (SELECT 1 FROM essentials.districts d WHERE d.geo_id = w.geo_id AND d.district_type IN ('LOCAL', 'COUNTY', 'JUDICIAL'));
ALTER TABLE _ca0539_pts ADD COLUMN lat double precision, ADD COLUMN lng double precision,
  ADD COLUMN j jsonb, ADD COLUMN j2 jsonb, ADD COLUMN l jsonb, ADD COLUMN l2 jsonb;
UPDATE _ca0539_pts SET lat = public.ST_Y(pt), lng = public.ST_X(pt);
UPDATE _ca0539_pts SET j = connect.resolve_jurisdiction_at_point(lat, lng), l = pg_temp.ca0539_local(pt);

-- Profiles: filter first, resolve second (the resolver raises for a member with no location; CA_0479).
CREATE TEMP TABLE _ca0539_prof ON COMMIT DROP AS
SELECT p.user_id, NULL::jsonb AS j, NULL::jsonb AS j2, NULL::jsonb AS l, NULL::jsonb AS l2
  FROM connect.connected_profiles p
 WHERE p.encrypted_lat IS NOT NULL AND p.encrypted_lng IS NOT NULL AND p.location_consent = true;
UPDATE _ca0539_prof f SET j = r.j, l = r.l
  FROM (SELECT user_id, connect.resolve_user_jurisdiction(user_id) AS j, pg_temp.ca0539_local_user(user_id) AS l FROM _ca0539_prof) r
 WHERE r.user_id = f.user_id;

-- Pre-check.
DO $$
DECLARE n int; detail text;
BEGIN
  SELECT count(*) INTO n FROM _ca0539_target t JOIN essentials.districts d ON d.id = t.id
    JOIN essentials.geofence_boundaries gb ON gb.geo_id = d.geo_id AND gb.mtfcc = t.mtfcc
   WHERE d.district_type = 'LOCAL';
  IF n <> 23 THEN RAISE EXCEPTION 'CA_0539 pre: expected the 23 target rows LOCAL on their layers, found %; already applied?', n; END IF;
  SELECT count(*) INTO n FROM essentials.districts d JOIN essentials.geofence_boundaries gb ON gb.geo_id = d.geo_id
   WHERE gb.mtfcc IN ('X0066', 'X0069', 'X0074') AND d.id NOT IN (SELECT id FROM _ca0539_target);
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0539 pre: % district row(s) on the three layers are not in the target list; re-read', n; END IF;

  -- The fingerprint check:council-layer-roles computes: sha256 of the sorted "geo_id<TAB>label" lines.
  SELECT string_agg(mtfcc || ' ' || h, ', ') INTO detail FROM (
    SELECT mtfcc, encode(sha256(convert_to(string_agg(line, E'\n' ORDER BY line COLLATE "C"), 'UTF8')), 'hex') h
      FROM (SELECT DISTINCT gb.mtfcc, d.geo_id || E'\t' || d.label AS line
              FROM essentials.districts d JOIN essentials.geofence_boundaries gb ON gb.geo_id = d.geo_id
             WHERE gb.mtfcc IN ('X0066', 'X0069', 'X0074') AND d.district_type = 'LOCAL') l
     GROUP BY 1) x
   WHERE (mtfcc, h) NOT IN (('X0066', '0b071605c0c1e35ba823fc9e303836d52b046115dbe0be8249be9db150121e33'),
                            ('X0069', '410d57c1990d8aa0e26387b5d4dc24f43ed7788b4e27e871e4dad03e5cf63732'),
                            ('X0074', '646d0b8e5fcea2a4ff424b4b41a4ef9a6540dfc34437eaf11741d9874ea62cf1'));
  IF detail IS NOT NULL THEN
    RAISE EXCEPTION 'CA_0539 pre: layer rows differ from the measured defect (fingerprint %); re-measure', detail;
  END IF;

  SELECT count(*) INTO n FROM connect.council_layer_roles WHERE mtfcc IN ('X0066', 'X0069', 'X0074');
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0539 pre: % of the three layers already have a council_layer_roles row', n; END IF;
  SELECT count(*) INTO n FROM essentials.races r JOIN essentials.offices o ON o.id = r.office_id
   WHERE o.district_id IN (SELECT id FROM _ca0539_target);
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0539 pre: % race(s) hang off these offices; check them before retyping', n; END IF;
  SELECT (SELECT count(*) FROM connect.connected_profiles WHERE city_council_geo_id IN (SELECT geo_id FROM _ca0539_target))
       + (SELECT count(*) FROM inform.account_jurisdictions WHERE city_council_geo_id IN (SELECT geo_id FROM _ca0539_target)) INTO n;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0539 pre: % stored member council value(s) point at these rows; they need a refresh', n; END IF;

  SELECT string_agg(mtfcc || ' ' || c, ', ' ORDER BY mtfcc) INTO detail FROM (SELECT mtfcc, count(*) c FROM _ca0539_pts WHERE src = 'target' GROUP BY 1) x;
  IF detail IS DISTINCT FROM 'X0066 15, X0069 3, X0074 5' OR (SELECT count(*) FROM _ca0539_pts WHERE src = 'lex') <> 12
     OR (SELECT count(*) FROM _ca0539_pts WHERE src = 'ward') < 1000 THEN
    RAISE EXCEPTION 'CA_0539 pre: sample is not the measured shape: target %, lex %, ward %', detail,
      (SELECT count(*) FROM _ca0539_pts WHERE src = 'lex'), (SELECT count(*) FROM _ca0539_pts WHERE src = 'ward');
  END IF;
  IF (SELECT count(*) FROM _ca0539_pts WHERE j->>'city_council' IN (SELECT geo_id FROM _ca0539_target)) = 0 THEN
    RAISE EXCEPTION 'CA_0539 pre: no sample point resolves its council to these layers; the gates below would examine nothing';
  END IF;
  IF (SELECT count(*) FROM _ca0539_prof) = 0 THEN RAISE EXCEPTION 'CA_0539 pre: no located Connected profile to check'; END IF;
END $$;

-- The change.
DO $$
DECLARE n int;
BEGIN
  UPDATE essentials.districts d SET district_type = 'COUNTY'
    FROM _ca0539_target t WHERE d.id = t.id AND d.district_type = 'LOCAL';
  GET DIAGNOSTICS n = ROW_COUNT;
  IF /*G1*/ n <> 23 THEN RAISE EXCEPTION 'CA_0539 gate 1: wrote % row(s), expected 23', n; END IF;
END $$;

-- Post-verify.
DO $$
DECLARE n int; n_pts int; n_changed int; n_null int; n_ward int; n_prof int; detail text;
BEGIN
  UPDATE _ca0539_pts SET j2 = connect.resolve_jurisdiction_at_point(lat, lng), l2 = pg_temp.ca0539_local(pt);
  UPDATE _ca0539_prof f SET j2 = r.j, l2 = r.l
    FROM (SELECT user_id, connect.resolve_user_jurisdiction(user_id) AS j, pg_temp.ca0539_local_user(user_id) AS l FROM _ca0539_prof) r
   WHERE r.user_id = f.user_id;
  SELECT count(*) INTO n_pts FROM _ca0539_pts;
  SELECT count(*) INTO n_prof FROM _ca0539_prof;

  -- (1) No LOCAL row is left on the three layers; all 23 are COUNTY.
  SELECT count(*) INTO n FROM essentials.districts d JOIN essentials.geofence_boundaries gb ON gb.geo_id = d.geo_id
   WHERE gb.mtfcc IN ('X0066', 'X0069', 'X0074') AND d.district_type = 'LOCAL';
  IF /*G1*/ (n <> 0 OR (SELECT count(*) FROM essentials.districts WHERE id IN (SELECT id FROM _ca0539_target) AND district_type = 'COUNTY') <> 23) THEN
    RAISE EXCEPTION 'CA_0539 gate 1: % LOCAL row(s) left on the three layers', n;
  END IF;

  -- (2) No point resolves its council to these layers.
  SELECT count(*), string_agg(src || ' ' || tag || ' -> ' || (j2->>'city_council'), '; ') INTO n, detail
    FROM _ca0539_pts WHERE j2->>'city_council' IN (SELECT geo_id FROM _ca0539_target);
  IF /*G2*/ n <> 0 THEN RAISE EXCEPTION 'CA_0539 gate 2: % point(s) still resolve their council to a county body: %', n, left(detail, 600); END IF;

  -- (3) Every other resolver key is unchanged at every point.
  SELECT count(*), string_agg(DISTINCT k, ', ') INTO n, detail
    FROM _ca0539_pts p, jsonb_object_keys(p.j || p.j2) k
   WHERE k NOT IN ('city_council', 'city_council_name') AND (p.j->k) IS DISTINCT FROM (p.j2->k);
  IF /*G3*/ n <> 0 THEN RAISE EXCEPTION 'CA_0539 gate 3: % value(s) changed outside the council keys: %', n, detail; END IF;

  -- (4) The council changed only where it was a county body before; every new council covers its point.
  SELECT count(*), string_agg(src || ' ' || tag || ': ' || coalesce(j->>'city_council', 'NULL') || ' -> ' || coalesce(j2->>'city_council', 'NULL'), '; ')
    INTO n, detail
    FROM _ca0539_pts
   WHERE (j->>'city_council') IS DISTINCT FROM (j2->>'city_council')
     AND coalesce(j->>'city_council', '') NOT IN (SELECT geo_id FROM _ca0539_target);
  IF /*G4*/ n <> 0 THEN RAISE EXCEPTION 'CA_0539 gate 4: % point(s) changed council without a county body before: %', n, left(detail, 600); END IF;
  SELECT count(*), string_agg(src || ' ' || tag || ' -> ' || (j2->>'city_council'), '; ') INTO n, detail
    FROM _ca0539_pts p
   WHERE (p.j->>'city_council') IS DISTINCT FROM (p.j2->>'city_council') AND p.j2->>'city_council' IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM essentials.geofence_boundaries gb JOIN essentials.districts d ON d.geo_id = gb.geo_id AND d.district_type = 'LOCAL'
                      WHERE gb.geo_id = p.j2->>'city_council' AND public.ST_Covers(gb.geometry, p.pt));
  IF /*G4*/ n <> 0 THEN RAISE EXCEPTION 'CA_0539 gate 4: % new council(s) do not cover their point: %', n, left(detail, 600); END IF;

  -- (5) The size of the change on the fixed samples equals the measurement; Lexington by name.
  SELECT string_agg(k || ' ' || c || '/' || z, ', ' ORDER BY k COLLATE "C") INTO detail
    FROM (SELECT CASE WHEN src = 'target' THEN mtfcc ELSE src END k,
                 count(*) FILTER (WHERE (j->>'city_council') IS DISTINCT FROM (j2->>'city_council')) c,
                 count(*) FILTER (WHERE (j->>'city_council') IS DISTINCT FROM (j2->>'city_council') AND j2->>'city_council' IS NULL) z
            FROM _ca0539_pts WHERE src IN ('target', 'lex') GROUP BY 1) x;
  IF /*G5*/ detail IS DISTINCT FROM 'X0066 10/10, X0069 3/0, X0074 5/5, lex 12/0' THEN
    RAISE EXCEPTION 'CA_0539 gate 5: changed/left-empty by sample: %; measured X0066 10/10, X0069 3/0, X0074 5/5, lex 12/0 (the handoff: Lexington right at all 15, Wayne 10 and Harrison 5 left empty)', detail;
  END IF;
  SELECT count(*), string_agg(tag || ' -> ' || coalesce(j2->>'city_council', 'NULL'), '; ') INTO n, detail
    FROM _ca0539_pts WHERE src = 'lex' AND (j2->>'city_council') IS DISTINCT FROM tag;
  IF /*G5*/ n <> 0 THEN RAISE EXCEPTION 'CA_0539 gate 5: % Lexington council point(s) do not name their own district: %', n, detail; END IF;
  SELECT count(*), string_agg(tag || ' -> ' || coalesce(j2->>'city_council', 'NULL'), '; ') INTO n, detail
    FROM _ca0539_pts p WHERE p.src = 'target' AND p.mtfcc = 'X0069'
     AND NOT EXISTS (SELECT 1 FROM essentials.geofence_boundaries gb WHERE gb.mtfcc = 'X0068' AND gb.geo_id = p.j2->>'city_council');
  IF /*G5*/ n <> 0 THEN RAISE EXCEPTION 'CA_0539 gate 5: % Fayette point(s) do not name a Lexington council district: %', n, detail; END IF;

  -- (6) The member page's location half: same districts (LOCAL -> COUNTY on the 23 only), same number of offices.
  SELECT count(*), string_agg(src || ' ' || tag, '; ') INTO n, detail
    FROM _ca0539_pts WHERE l2 IS DISTINCT FROM pg_temp.ca0539_expect(l);
  IF /*G6*/ n <> 0 THEN RAISE EXCEPTION 'CA_0539 gate 6: the member page''s districts changed at % point(s): %', n, left(detail, 600); END IF;
  IF (SELECT count(*) FROM _ca0539_pts WHERE l2 IS DISTINCT FROM l) <> (SELECT count(*) FROM _ca0539_pts WHERE l->'pairs' ?| ARRAY(SELECT geo_id || '|LOCAL' FROM _ca0539_target)) THEN
    RAISE EXCEPTION 'CA_0539 gate 6: the LOCAL -> COUNTY rule did not reach every point that carries a target row';
  END IF;

  -- (7) Profiles: same jurisdiction, same local districts (same rule), same number of offices. Counts only.
  SELECT count(*) INTO n FROM _ca0539_prof
   WHERE j2 IS DISTINCT FROM j OR l2 IS DISTINCT FROM pg_temp.ca0539_expect(l);
  IF /*G7*/ n <> 0 THEN RAISE EXCEPTION 'CA_0539 gate 7: % of % located profiles changed', n, n_prof; END IF;
  IF (SELECT count(*) FROM _ca0539_prof WHERE (l2->>'offices')::int < (l->>'offices')::int) <> 0 THEN
    RAISE EXCEPTION 'CA_0539 gate 7: a located profile lost an office';
  END IF;

  SELECT count(*) FILTER (WHERE (j->>'city_council') IS DISTINCT FROM (j2->>'city_council')),
         count(*) FILTER (WHERE (j->>'city_council') IS DISTINCT FROM (j2->>'city_council') AND j2->>'city_council' IS NULL),
         count(*) FILTER (WHERE src = 'ward' AND (j->>'city_council') IS DISTINCT FROM (j2->>'city_council'))
    INTO n_changed, n_null, n_ward FROM _ca0539_pts;
  RAISE NOTICE 'CA_0539: % points (% changed council, % of them left with none, % ward); target/lex %; % located profiles, offices % before, % after',
    n_pts, n_changed, n_null, n_ward,
    (SELECT string_agg(k || ' ' || c || '/' || z, ', ' ORDER BY k COLLATE "C") FROM (SELECT CASE WHEN src = 'target' THEN mtfcc ELSE src END k,
       count(*) FILTER (WHERE (j->>'city_council') IS DISTINCT FROM (j2->>'city_council')) c,
       count(*) FILTER (WHERE (j->>'city_council') IS DISTINCT FROM (j2->>'city_council') AND j2->>'city_council' IS NULL) z
       FROM _ca0539_pts WHERE src IN ('target', 'lex') GROUP BY 1) x),
    n_prof, (SELECT sum((l->>'offices')::int) FROM _ca0539_prof), (SELECT sum((l2->>'offices')::int) FROM _ca0539_prof);
END $$;

COMMIT;
