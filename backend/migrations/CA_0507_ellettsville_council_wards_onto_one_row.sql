-- CA_0507 — Ellettsville IN: put the five town council ward offices on one town-wide district row; delete the three
-- per-ward rows. Created 2026-12-05 with Chris Andrews. Steward slot CA_0507. Step 5 of the council-label plan agreed
-- 2026-12-04 (guard: backend/scripts/check-council-label-ambiguity.mjs, defects list backend/data/council-label-defects.json).
--
-- WHY
--   The whole-town TIGER place 1820800 (G4110) carries four LOCAL rows: 'District 1', 'District 2', 'District 3' (one
--   ward office each, Wards 1-3) and 'Ellettsville' (Wards 4 and 5). connect.resolve_jurisdiction_at_point names one of the
--   four by row order, so a member's council label is a guess.
--
-- THE SEATS ARE ELECTED TOWN-WIDE (decided with Chris Andrews 2026-12-05: one row, no ward map)
--   The defects entry assumed a ward map was needed. Measured instead: every Ellettsville voter votes for every ward seat,
--   and the ward only fixes where a candidate must live.
--   - Monroe County's 2023 primary precinct report (Precinct Results, run 2023-05-03; copy at
--     https://bsquarebulletin.com/wp-content/uploads/2023/05/Precinct-Results-5-3-2023-12-27-42-PM.pdf) puts TOWN COUNCIL
--     WARD 1, WARD 2 and WARD 3, ELLETTSVILLE on the ballot of EACH of the town's precincts (Richland 1, 2 and 8). In
--     Richland 1 the same Republican ballots cast 62 / 64 / 68 votes for Wards 1 / 2 / 3, against 81 for Clerk/Treasurer.
--     Countywide the three ward races drew 174 / 179 / 180. A ward-only election could not put all three wards on every
--     precinct's ballot with near-equal counts.
--   - So every resident is represented by all five members. A ward polygon per seat (Monroe County GIS publishes one:
--     gis.co.monroe.in.us .../Ellettsville_Wards/FeatureServer/0) would tell each resident they have one councillor. It is
--     NOT loaded.
--
-- MEASURED 2026-12-05, before this migration
--   - 1820800 LOCAL rows: District 1/2/3 (one office each, 'Ellettsville Town Council - Ward N', each seated, 0 races) and
--     'Ellettsville' (district_id 'election-place-ellettsville': 'Ellettsville Town Council Ward 4' and 'Ward 5', neither
--     seated, 2 races each, 2026 primary + general). LOCAL_EXEC: the Clerk/Treasurer (CA_0470), untouched here.
--   - No foreign key references essentials.districts; no other table holds these district ids.
--   - Of 12 Connected profiles with a point, none is expected to change: the only change a profile can see is the label on
--     1820800, which carries several labels today (allowed by the profile gate below).
--
-- WHAT
--   1. UPDATE the three Ward 1-3 offices: district_id -> the 'Ellettsville' row. Titles, terms and races untouched.
--   2. UPDATE the 'Ellettsville' row: ocd_id NULL -> 'ocd-division/country:us/state:in/place:ellettsville' (the town's OCD id, which the three deleted rows carried).
--   3. DELETE the three per-ward rows, then office-less.
--   'Ellettsville' becomes the only LOCAL label on 1820800 and holds all five ward offices.
--   ⚠ Left as they were: office titles ('- Ward 1' vs 'Ward 4'), and Wards 4/5 have no seated holder (the 2026 winners take
--     office 2027-01-01; the current members are not recorded) - a seating gap, not a label one. It is what keeps
--     DEAD_GEOGRAPHY in|LOCAL at 1 today; after this file the row holds seated offices too.
--
-- OLD VALUES (every changed or deleted district row, whole, as row_to_json). The three moved offices' old district_id is
-- the id of the District N row below (Ward N). To reverse:
--   INSERT INTO essentials.districts SELECT * FROM json_populate_record(NULL::essentials.districts, '<District N line>');
--   UPDATE essentials.offices SET district_id = '<District N id>' WHERE id = '<Ward N office id>';   -- ids below
--   UPDATE essentials.districts SET ocd_id = NULL WHERE id = 'cdd8f0ed-f579-4c5c-b65b-3a4398c6137a';
--   Ward offices: 1 4811f04a-acc0-4345-85a7-5dce621025be, 2 c309930d-b795-45e8-9db0-2e6deabbebd3, 3 2494f42e-e58f-4411-8553-171788be9dc1, 4 7616b007-4e0d-4617-a80f-037ad30fc55a, 5 adccb33f-579b-4378-975a-c6762fd47eb0.
--   {"id":"cb4a8f62-4710-4dbf-9932-c1222f80c515","external_id":251693,"ocd_id":"ocd-division/country:us/state:in/place:ellettsville","label":"District 1","district_type":"LOCAL","district_id":"1","subtype":"Ward","state":"IN","city":"","num_officials":0,"valid_from":"","valid_to":"","last_update_date":"","mtfcc":"G4110","geo_id":"1820800","is_judicial":false,"has_unknown_boundaries":true,"retention":false,"tiger_geoid":null,"government_id":null,"population":null,"population_source_year":null,"official_web_url":null,"census_unit_id":null,"representation_basis":"residency"}
--   {"id":"f7a427b4-1a0f-4bb3-b025-c9d708d7994a","external_id":251694,"ocd_id":"ocd-division/country:us/state:in/place:ellettsville","label":"District 2","district_type":"LOCAL","district_id":"2","subtype":"Ward","state":"IN","city":"","num_officials":0,"valid_from":"","valid_to":"","last_update_date":"","mtfcc":"G4110","geo_id":"1820800","is_judicial":false,"has_unknown_boundaries":true,"retention":false,"tiger_geoid":null,"government_id":null,"population":null,"population_source_year":null,"official_web_url":null,"census_unit_id":null,"representation_basis":"residency"}
--   {"id":"4aa7193d-3cad-4263-b7dd-6f2aff0c97c6","external_id":251695,"ocd_id":"ocd-division/country:us/state:in/place:ellettsville","label":"District 3","district_type":"LOCAL","district_id":"3","subtype":"Ward","state":"IN","city":"","num_officials":0,"valid_from":"","valid_to":"","last_update_date":"","mtfcc":"G4110","geo_id":"1820800","is_judicial":false,"has_unknown_boundaries":true,"retention":false,"tiger_geoid":null,"government_id":null,"population":null,"population_source_year":null,"official_web_url":null,"census_unit_id":null,"representation_basis":"residency"}
--   {"id":"cdd8f0ed-f579-4c5c-b65b-3a4398c6137a","external_id":null,"ocd_id":null,"label":"Ellettsville","district_type":"LOCAL","district_id":"election-place-ellettsville","subtype":null,"state":"IN","city":null,"num_officials":null,"valid_from":null,"valid_to":null,"last_update_date":null,"mtfcc":"G4110","geo_id":"1820800","is_judicial":null,"has_unknown_boundaries":null,"retention":null,"tiger_geoid":null,"government_id":null,"population":null,"population_source_year":null,"official_web_url":null,"census_unit_id":null,"representation_basis":"residency"}
--
-- GATE
--   Pre: exactly these 4 LOCAL labels on 1820800; each District N row holds one office, Ward N, seated; the kept row holds
--   Wards 4 and 5 and no other office.
--   Post: 1820800 carries one LOCAL label, 'Ellettsville', on the kept row, which holds exactly the five ward offices; each
--   office keeps its holder and its races; the Clerk/Treasurer row keeps its one office; the resolver at an interior point
--   and at the town hall returns 1820800 / 'Ellettsville'; every Connected profile resolves identically except
--   city_council_name on a geo_id that still carries several labels.
--   Tamper controls, one change each, each watched failing on its own gate (dry runs 2026-12-05):
--     kept id pointed at District 1 -> pre-check; Ward 3 not moved -> post labels (District 3 survives);
--     Ward 1 put on the LOCAL_EXEC row -> post offices (4 of 5); Ward 2's terms removed -> post holders;
--     a Ward 4 race moved to Ward 1 -> post races; an X-layer LOCAL district over the town hall -> resolver;
--     a profile's single-label council relabelled -> profile gate.
--   ▶ This PR deletes Ellettsville's entry from council-label-defects.json. The guard runs on master against live prod, so
--     apply this migration before merging.
--
-- APPLY, from backend/:
--   node scripts/apply-migration-file.mjs migrations/CA_0507_ellettsville_council_wards_onto_one_row.sql
--   No geofence row is written, so geofence_version does not move and no warm-up is owed.
--
-- APPLIED 2026-12-05 (Chris Andrews): NOTICE as above, 12 profiles checked; council-label guard PASS (2 multi-label
-- geo_ids, both listed); check:reachability DEAD_GEOGRAPHY 8 -> 6 (in|LOCAL and fl|LOCAL removed from the baseline).
--
-- IDEMPOTENT: a second run finds 'Ellettsville' as the only label and the pre-check refuses with "already applied".

BEGIN;

CREATE TEMP TABLE _ca0507_points (k text, lat float8, lng float8) ON COMMIT DROP;
INSERT INTO _ca0507_points
SELECT 'interior', public.ST_Y(pt), public.ST_X(pt)
  FROM (SELECT public.ST_PointOnSurface(geometry) pt FROM essentials.geofence_boundaries WHERE geo_id = '1820800' AND mtfcc = 'G4110') x;
INSERT INTO _ca0507_points VALUES ('town hall', 39.233950, -86.629670);

CREATE TEMP TABLE _ca0507_ids ON COMMIT DROP AS
SELECT user_id FROM connect.connected_profiles
 WHERE encrypted_lat IS NOT NULL AND encrypted_lng IS NOT NULL AND location_consent = true;
CREATE TEMP TABLE _ca0507_before ON COMMIT DROP AS
SELECT user_id, connect.resolve_user_jurisdiction(user_id) AS j FROM _ca0507_ids;

CREATE TEMP TABLE _ca0507_offices (n int, office_id uuid, old_district uuid) ON COMMIT DROP;
INSERT INTO _ca0507_offices VALUES
  (1, '4811f04a-acc0-4345-85a7-5dce621025be'::uuid, 'cb4a8f62-4710-4dbf-9932-c1222f80c515'::uuid), (2, 'c309930d-b795-45e8-9db0-2e6deabbebd3'::uuid, 'f7a427b4-1a0f-4bb3-b025-c9d708d7994a'::uuid), (3, '2494f42e-e58f-4411-8553-171788be9dc1'::uuid, '4aa7193d-3cad-4263-b7dd-6f2aff0c97c6'::uuid),
  (4, '7616b007-4e0d-4617-a80f-037ad30fc55a'::uuid, 'cdd8f0ed-f579-4c5c-b65b-3a4398c6137a'::uuid), (5, 'adccb33f-579b-4378-975a-c6762fd47eb0'::uuid, 'cdd8f0ed-f579-4c5c-b65b-3a4398c6137a'::uuid);

-- Pre-check.
DO $$
DECLARE labels text[]; n_ok int; n_keep int;
BEGIN
  SELECT array_agg(label ORDER BY label) INTO labels FROM essentials.districts WHERE geo_id = '1820800' AND district_type = 'LOCAL';
  IF labels = ARRAY['Ellettsville'] THEN RAISE EXCEPTION 'CA_0507: only Ellettsville left on 1820800; already applied?'; END IF;
  IF labels IS DISTINCT FROM ARRAY['District 1', 'District 2', 'District 3', 'Ellettsville'] THEN
    RAISE EXCEPTION 'CA_0507: unexpected LOCAL labels on 1820800: %', labels;
  END IF;

  SELECT count(*) INTO n_ok FROM _ca0507_offices t JOIN essentials.districts d ON d.id = t.old_district
   WHERE t.n <= 3 AND d.geo_id = '1820800' AND d.district_type = 'LOCAL' AND d.label = 'District ' || t.n
     AND (SELECT array_agg(o.id) FROM essentials.offices o WHERE o.district_id = d.id) = ARRAY[t.office_id]
     AND (SELECT count(och.politician_id) FROM essentials.office_current_holder och WHERE och.office_id = t.office_id) = 1;
  IF n_ok <> 3 THEN RAISE EXCEPTION 'CA_0507: only % of 3 District N rows hold their one seated Ward N office', n_ok; END IF;

  SELECT count(*) INTO n_keep FROM essentials.districts d
   WHERE d.id = 'cdd8f0ed-f579-4c5c-b65b-3a4398c6137a'::uuid AND d.geo_id = '1820800' AND d.district_type = 'LOCAL' AND d.label = 'Ellettsville'
     AND (SELECT array_agg(o.id ORDER BY o.id) FROM essentials.offices o WHERE o.district_id = d.id)
         = (SELECT array_agg(office_id ORDER BY office_id) FROM _ca0507_offices WHERE n IN (4, 5));
  IF n_keep <> 1 THEN RAISE EXCEPTION 'CA_0507: the kept row is not Ellettsville on 1820800 holding exactly Wards 4 and 5'; END IF;
END $$;

CREATE TEMP TABLE _ca0507_snap ON COMMIT DROP AS
SELECT t.n, t.office_id,
       (SELECT array_agg(och.politician_id ORDER BY och.politician_id) FROM essentials.office_current_holder och WHERE och.office_id = t.office_id) holders,
       (SELECT array_agg(r.id ORDER BY r.id) FROM essentials.races r WHERE r.office_id = t.office_id) races
  FROM _ca0507_offices t;
CREATE TEMP TABLE _ca0507_exec ON COMMIT DROP AS
SELECT d.id, (SELECT array_agg(o.id) FROM essentials.offices o WHERE o.district_id = d.id) offices
  FROM essentials.districts d WHERE d.geo_id = '1820800' AND d.district_type = 'LOCAL_EXEC';

-- 1. Move the Ward 1-3 offices onto the town-wide row.
UPDATE essentials.offices SET district_id = 'cdd8f0ed-f579-4c5c-b65b-3a4398c6137a'::uuid WHERE id = '4811f04a-acc0-4345-85a7-5dce621025be'::uuid AND district_id = 'cb4a8f62-4710-4dbf-9932-c1222f80c515'::uuid;
UPDATE essentials.offices SET district_id = 'cdd8f0ed-f579-4c5c-b65b-3a4398c6137a'::uuid WHERE id = 'c309930d-b795-45e8-9db0-2e6deabbebd3'::uuid AND district_id = 'f7a427b4-1a0f-4bb3-b025-c9d708d7994a'::uuid;
UPDATE essentials.offices SET district_id = 'cdd8f0ed-f579-4c5c-b65b-3a4398c6137a'::uuid WHERE id = '2494f42e-e58f-4411-8553-171788be9dc1'::uuid AND district_id = '4aa7193d-3cad-4263-b7dd-6f2aff0c97c6'::uuid;

-- 2. The kept row takes the town's OCD id.
UPDATE essentials.districts SET ocd_id = 'ocd-division/country:us/state:in/place:ellettsville'
 WHERE id = 'cdd8f0ed-f579-4c5c-b65b-3a4398c6137a'::uuid AND ocd_id IS NULL;

-- 3. Delete the per-ward rows, now office-less.
DELETE FROM essentials.districts d
 WHERE d.id IN ('cb4a8f62-4710-4dbf-9932-c1222f80c515'::uuid, 'f7a427b4-1a0f-4bb3-b025-c9d708d7994a'::uuid, '4aa7193d-3cad-4263-b7dd-6f2aff0c97c6'::uuid) AND d.geo_id = '1820800'
   AND NOT EXISTS (SELECT 1 FROM essentials.offices o WHERE o.district_id = d.id);

-- Post-verify.
DO $$
DECLARE labels text[]; n_off int; n_hold int; n_race int; n_exec int; bad text; n_checked int; n_other int;
BEGIN
  SELECT array_agg(label ORDER BY label) INTO labels FROM essentials.districts WHERE geo_id = '1820800' AND district_type = 'LOCAL';
  IF labels IS DISTINCT FROM ARRAY['Ellettsville'] THEN RAISE EXCEPTION 'CA_0507: LOCAL labels left on 1820800: %', labels; END IF;

  SELECT count(*) INTO n_off FROM _ca0507_offices t JOIN essentials.offices o ON o.id = t.office_id
   WHERE o.district_id = 'cdd8f0ed-f579-4c5c-b65b-3a4398c6137a'::uuid;
  IF n_off <> 5 OR (SELECT count(*) FROM essentials.offices WHERE district_id = 'cdd8f0ed-f579-4c5c-b65b-3a4398c6137a'::uuid) <> 5 THEN
    RAISE EXCEPTION 'CA_0507: the town-wide row holds % of the 5 ward offices', n_off;
  END IF;

  SELECT count(*) FILTER (WHERE s.holders IS NOT DISTINCT FROM
           (SELECT array_agg(och.politician_id ORDER BY och.politician_id) FROM essentials.office_current_holder och WHERE och.office_id = s.office_id)),
         count(*) FILTER (WHERE s.races IS NOT DISTINCT FROM
           (SELECT array_agg(r.id ORDER BY r.id) FROM essentials.races r WHERE r.office_id = s.office_id))
    INTO n_hold, n_race FROM _ca0507_snap s;
  IF n_hold <> 5 THEN RAISE EXCEPTION 'CA_0507: only % of 5 ward offices keep their holder', n_hold; END IF;
  IF n_race <> 5 THEN RAISE EXCEPTION 'CA_0507: only % of 5 ward offices keep their races', n_race; END IF;

  SELECT count(*) INTO n_exec FROM _ca0507_exec e
   WHERE e.offices IS NOT DISTINCT FROM (SELECT array_agg(o.id) FROM essentials.offices o WHERE o.district_id = e.id);
  IF n_exec <> 1 OR (SELECT count(*) FROM _ca0507_exec) <> 1 THEN RAISE EXCEPTION 'CA_0507: the Clerk/Treasurer row changed'; END IF;

  SELECT string_agg(p.k || ' -> ' || coalesce(r.j->>'city_council', 'NULL') || ' / ' || coalesce(r.j->>'city_council_name', 'NULL'), '; ')
    INTO bad
    FROM _ca0507_points p, LATERAL (SELECT connect.resolve_jurisdiction_at_point(p.lat, p.lng) j) r
   WHERE r.j->>'city_council' IS DISTINCT FROM '1820800' OR r.j->>'city_council_name' IS DISTINCT FROM 'Ellettsville';
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0507: resolver at gate points: %', bad; END IF;

  SELECT count(*),
         count(*) FILTER (WHERE (b.j - 'city_council_name') IS DISTINCT FROM (connect.resolve_user_jurisdiction(b.user_id) - 'city_council_name')
                             OR ((SELECT count(DISTINCT d.label) FROM essentials.districts d
                                   WHERE d.district_type = 'LOCAL' AND d.geo_id = b.j->>'city_council') <= 1
                                 AND b.j->>'city_council_name' IS DISTINCT FROM connect.resolve_user_jurisdiction(b.user_id)->>'city_council_name'))
    INTO n_checked, n_other
    FROM _ca0507_before b;
  IF n_checked = 0 THEN RAISE EXCEPTION 'CA_0507: gate examined no profiles'; END IF;
  IF n_other <> 0 THEN
    RAISE EXCEPTION 'CA_0507: % of % profiles changed: %', n_other, n_checked,
      (SELECT string_agg(DISTINCT k || ' ' || coalesce(b.j->>k, 'NULL') || ' -> ' ||
                         coalesce(connect.resolve_user_jurisdiction(b.user_id)->>k, 'NULL'), '; ')
         FROM _ca0507_before b, jsonb_object_keys(b.j) k
        WHERE b.j->>k IS DISTINCT FROM connect.resolve_user_jurisdiction(b.user_id)->>k);
  END IF;

  RAISE NOTICE 'CA_0507: 5 ward offices on one town-wide row, 3 rows deleted, 2 points resolve Ellettsville; % profiles checked', n_checked;
END $$;

COMMIT;
