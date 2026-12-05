-- CA_0499 — Downey CA: put the District 1 and District 3 council seats on the city's 2022 district map, and drop the
-- office-less At-Large row. Created 2026-12-05 with Chris Andrews. Steward slot CA_0499. Step 5 of the council-label plan
-- agreed 2026-12-04 (guard: backend/scripts/check-council-label-ambiguity.mjs, defects list
-- backend/data/council-label-defects.json).
--
-- WHY
--   Downey's whole-city TIGER place 0619766 (G4110) carries four LOCAL rows: 'District 1', 'District 3', 'District 5' and an
--   'At-Large' row with no office. Every Downey point outside the new D2/D4 polygons is covered by all four, so
--   connect.resolve_jurisdiction_at_point names one of them by row order.
--
-- WHICH MAP EACH SEAT SITS ON (decided with Chris Andrews 2026-12-05)
--   Downey moved to five districts by the map adopted 2025-05-13 (Resolution 24-8277). Under EC 21626(b) that map first
--   applies to D2 and D4 in Nov 2026 (CA_0307 put those two seats on it: downey-council-district-2/4). The members for D1 and
--   D3 were elected in Nov 2024 under the 2022 map and serve until the Nov 2028 election, and D5 is elected city-wide until
--   then. So until 2028: D1 and D3 sit on their 2022 districts (this file), D5 stays on the whole city (correct for it).
--   ▶ Owed in 2028: move D1, D3 and D5 onto the 2025 map, and retire the two '-2022-' polygons.
--   ⚠ The two maps overlap while both are in force: 2022 D3 overlaps 2025 D2 by 715 thousand m2 (residents there have two
--     district members); 2022 D1 meets 2025 D2/D4 only at seams (< 1 thousand m2). At an overlap point both X0001 rows rank
--     first and the resolver's geo_id tie-break picks one; the NOTICE below reports which. The gate points avoid overlaps.
--
-- SOURCE (the city's own GIS; read 2026-12-05)
--   City of Downey ArcGIS Online (downeyca.maps.arcgis.com, org 6pr2WaSuWO79zliF), item 9e84d72600e94135b0293ed87111e894
--   "New Council Districts_WFL1", created 2022-05-19 (five weeks after the 2022-04-12 adoption hearing on the city's
--   "Downey Redistricting 2021" page), data last edited 2023-01-04:
--   https://services8.arcgis.com/6pr2WaSuWO79zliF/arcgis/rest/services/New_Council_Districts_WFL1/FeatureServer/2
--   queried where 1=1, outSR=4326, f=geojson, fields OBJECTID, ID, AREA, DISTRICT; 4 districts; sha256 of the file:
--   7842faf900b9d61031ec093af7e3f16c1fe510e4f125000045d40fb74ad95903
--   Only DISTRICT 1 and DISTRICT 3 are loaded.
--
-- VINTAGE — settled by measurement
--   - Second publisher: the city's demographer (NDC) embeds a "Current_Districts" layer in its 2025 redistricting web map
--     (item 8fcdc42a57024cfdb93265b54a101403). Against this layer: IoU D1 0.9976, D2 0.9973, D3 0.9968, D4 0.9979.
--     NDC's "Council-Selected Map 105" in the same web map matches our 2025 D2/D4 polygons at 0.9964 / 0.9943.
--   - The previous map (adopted 2017; the city's layer "CouncilDistricts", item 025902c536df44ba9c654c9a0c43caae, last edited
--     2018-12-14) differs: IoU against this layer D1 0.9392, D3 0.9524, D4 0.9228. The city's 2021 "Draft A" PDF shows the
--     same two moves against the dashed 2017 lines: an area near Bellflower Blvd / Stewart and Gray Rd from D4 into D1
--     ('zone A' below) and the north-east corner by Paramount Blvd from D3 into D4 ('zone B').
--   - ⚠ Disagreeing source, recorded and not followed: the LA County Registrar-Recorder precinct layer
--     (public.gis.lacounty.gov .../LACounty_Dynamic/Political_Boundaries/MapServer/34, DST_CITY='DO', 356 precincts, read
--     2026-12-05) tags 69 precincts DST_MISC1='D1' and 102 'D3'. Dissolved, they match the 2017 map (IoU 0.9946 / 0.9926),
--     not this one (0.9401 / 0.9580). The city adopted and published the 2022 map, the city states the 2022 map took
--     effect for D1/D3 at the Nov 2024 election, and NDC's copy agrees with it; the MISC1 tags look like a leftover.
--   ▶ The 'zone A' and 'zone B' gate points lie in the areas the 2022 map moved: loading the 2017 map fails them.
--
-- MEASURED 2026-12-05, before this migration
--   - 0619766 carries 4 LOCAL rows: 'At-Large' (G4110, 0 offices), 'District 1' (mtfcc NULL, 1 seated office titled
--     'Mayor Pro Tem'), 'District 3' (mtfcc NULL, 1 seated office), 'District 5' (G4110, 1 seated office). No LOCAL_EXEC row.
--   - 0 geofence rows or districts named 'downey-council-district-2022-%'. No foreign key references essentials.districts.
--   - The 2 polygons are valid and lie >= 99% inside TIGER place 0619766; the whole 4-district layer covers 99.96% of it.
--   - Of 12 Connected profiles with a point, 0 resolve their council to 0619766 or a downey-council geo_id, so no stored-name
--     refresh (CA_0479 shape) is owed.
--
-- WHAT
--   1. INSERT 2 X0001 geofence rows 'downey-council-district-2022-1' and '-2022-3' (state '06'). The year keeps the names
--      free for the 2025 map's D1/D3 in 2028.
--   2. UPDATE the D1 and D3 district rows in place: geo_id -> 'downey-council-district-2022-N', mtfcc -> 'X0001',
--      district_id -> 'N'. Each row holds one office, so moving the row moves the seat; offices, terms, races untouched.
--   3. DELETE the At-Large row (no office, no term, no race; nothing references it).
--   'District 5' stays on 0619766, now the only LOCAL label there. X0001 is already in districtQueries.ts and geoIdGuard.ts.
--   ⚠ Left as they were: ocd_id, population and census_unit_id on the moved rows (city values), office titles.
--
-- OLD VALUES (every changed or deleted row, whole, as row_to_json). To reverse:
--   UPDATE essentials.districts d SET geo_id = o.geo_id, mtfcc = o.mtfcc, district_id = o.district_id
--     FROM json_populate_record(NULL::essentials.districts, '<District 1 or 3 line>') o WHERE d.id = o.id;
--   INSERT INTO essentials.districts SELECT * FROM json_populate_record(NULL::essentials.districts, '<At-Large line>');
--   DELETE FROM essentials.geofence_boundaries WHERE geo_id LIKE 'downey-council-district-2022-_' AND mtfcc = 'X0001';
--   {"id":"22ff630a-c5d5-4b13-a4a6-88d5b35389aa","external_id":null,"ocd_id":"ocd-division/country:us/state:ca/place:downey","label":"At-Large","district_type":"LOCAL","district_id":"0","subtype":null,"state":"CA","city":null,"num_officials":1,"valid_from":null,"valid_to":null,"last_update_date":null,"mtfcc":"G4110","geo_id":"0619766","is_judicial":false,"has_unknown_boundaries":false,"retention":false,"tiger_geoid":null,"government_id":null,"population":108816,"population_source_year":2023,"official_web_url":"https://www.downeyca.org/","census_unit_id":"183829","representation_basis":"residency"}
--   {"id":"39e05679-110c-48be-be51-5434b5da6727","external_id":null,"ocd_id":"ocd-division/country:us/state:ca/place:downey","label":"District 1","district_type":"LOCAL","district_id":null,"subtype":null,"state":"CA","city":null,"num_officials":null,"valid_from":null,"valid_to":null,"last_update_date":null,"mtfcc":null,"geo_id":"0619766","is_judicial":null,"has_unknown_boundaries":null,"retention":null,"tiger_geoid":null,"government_id":null,"population":108816,"population_source_year":2023,"official_web_url":"https://www.downeyca.org/","census_unit_id":"183829","representation_basis":"residency"}
--   {"id":"8468daf6-6faa-49f2-b034-af135d008300","external_id":null,"ocd_id":"ocd-division/country:us/state:ca/place:downey","label":"District 3","district_type":"LOCAL","district_id":null,"subtype":null,"state":"CA","city":null,"num_officials":null,"valid_from":null,"valid_to":null,"last_update_date":null,"mtfcc":null,"geo_id":"0619766","is_judicial":null,"has_unknown_boundaries":null,"retention":null,"tiger_geoid":null,"government_id":null,"population":108816,"population_source_year":2023,"official_web_url":"https://www.downeyca.org/","census_unit_id":"183829","representation_basis":"residency"}
--
-- GATE
--   Pre: exactly these 4 LOCAL rows on 0619766; D1/D3 targets carry their label and one seated office; the At-Large target
--   has no office; District 5 has one seated office; no '-2022-' rows exist.
--   Geometry: 2 valid polygons, each >= 99% inside the TIGER place, overlapping each other < 0.01%; each gate point lies in
--   the expected new polygon (or in neither).
--   Post: 0619766 carries exactly one LOCAL row, 'District 5', with its old holder; each '-2022-' geo_id carries one LOCAL
--   row, its own label, held by its old holder; D2/D4 untouched; at each point the resolver's council ranking with X-CA-SPD
--   left out puts the expected geo_id/label first with no tie on rank, and the real resolver returns either it or a
--   'ca-spd-' row; every Connected profile resolves identically except city_council_name on a geo_id that still carries
--   several labels.
--   ⚠ STEP 8 IS OPEN: today the real resolver names a Central Basin MWD division as the council at every Downey point
--     (D2/D4 included), because X-CA-SPD rows are LOCAL, rank 0 and sort before 'downey-'. This file cannot fix that; it
--     makes the council layer underneath correct, so the right district shows once step 8 lands.
--   Tamper controls, one change each, each watched failing on its own gate (dry runs 2026-12-05):
--     2017 polygons loaded instead -> geometry gate ('zone A in []; zone B in [3]');
--     D1/D3 target ids swapped -> pre-check; D3 polygon omitted -> geometry gate (1 polygon);
--     At-Large row kept -> post (0619766 labels); D1/D3 geo_ids swapped after the move -> post (holders);
--     an earlier-sorting non-SPD X-layer LOCAL district over the D1 point -> ranking gate (a);
--     a profile's single-label council relabelled -> profile gate.
--     ⚠ No control reaches the real-resolver gate (b) alone: the X-layer tamper also trips it, but (a) fires first; today
--     (b) passes only through its 'ca-spd-' allowance (4 of 4 points), so it guards against any OTHER winner, nothing more.
--   ▶ This PR deletes Downey's entry from council-label-defects.json. The guard runs on master against live prod, so
--     apply this migration before merging.
--
-- APPLY (geometry-heavy; do not paste through MCP), from backend/:
--   node scripts/apply-migration-file.mjs migrations/CA_0499_downey_council_d1_d3_onto_2022_map.sql
-- AFTER APPLYING: this writes geofence_boundaries, so it bumps geofence_version (CC_0511). Warm the store:
--   ADMIN_INGEST_TOKEN=unused npx tsx --env-file=.env -e "(async()=>{const {warmGeoOverlapPairs}=await import('./src/lib/geoOverlapWarm.ts'); console.log(await warmGeoOverlapPairs()); process.exit(0)})()"
--
-- APPLIED 2026-12-05 (Chris Andrews): NOTICE as above, 12 profiles checked; warm-up swept 53, failed 0; guard PASS (3 multi-label
-- geo_ids, all listed).
--
-- IDEMPOTENT: a second run finds no 'District 1' row on 0619766 and the pre-check refuses with "already applied".

BEGIN;

CREATE TEMP TABLE _ca0499_target (id uuid PRIMARY KEY, n int NOT NULL) ON COMMIT DROP;
INSERT INTO _ca0499_target VALUES
  ('39e05679-110c-48be-be51-5434b5da6727'::uuid, 1),
  ('8468daf6-6faa-49f2-b034-af135d008300'::uuid, 3);

CREATE TEMP TABLE _ca0499_points (k text, lat float8, lng float8, n int, geo text, label text) ON COMMIT DROP;
INSERT INTO _ca0499_points VALUES
    ('interior D1', 33.918565, -118.127960, 1,    'downey-council-district-2022-1', 'District 1'),
    ('interior D3', 33.956080, -118.137237, 3,    'downey-council-district-2022-3', 'District 3'),
    ('zone A',      33.929140, -118.121920, 1,    'downey-council-district-2022-1', 'District 1'),
    ('zone B',      33.962950, -118.117320, NULL, '0619766',                        'District 5');

-- Profiles: filter first into a table, then resolve (resolve_user_jurisdiction RAISES on a profile without a point).
CREATE TEMP TABLE _ca0499_ids ON COMMIT DROP AS
SELECT user_id FROM connect.connected_profiles
 WHERE encrypted_lat IS NOT NULL AND encrypted_lng IS NOT NULL AND location_consent = true;
CREATE TEMP TABLE _ca0499_before ON COMMIT DROP AS
SELECT user_id, connect.resolve_user_jurisdiction(user_id) AS j FROM _ca0499_ids;

-- Pre-check.
DO $$
DECLARE labels text[]; n_ok int; n_al int; n_d5 int; n_new int;
BEGIN
  SELECT array_agg(label ORDER BY label) INTO labels FROM essentials.districts WHERE geo_id = '0619766' AND district_type = 'LOCAL';
  IF labels = ARRAY['District 5'] THEN RAISE EXCEPTION 'CA_0499: only District 5 left on 0619766; already applied?'; END IF;
  IF labels IS DISTINCT FROM ARRAY['At-Large', 'District 1', 'District 3', 'District 5'] THEN
    RAISE EXCEPTION 'CA_0499: unexpected LOCAL labels on 0619766: %', labels;
  END IF;

  SELECT count(*) INTO n_ok
    FROM _ca0499_target t JOIN essentials.districts d ON d.id = t.id
   WHERE d.geo_id = '0619766' AND d.district_type = 'LOCAL' AND d.label = 'District ' || t.n
     AND (SELECT count(*) FROM essentials.offices o WHERE o.district_id = d.id) = 1
     AND (SELECT count(och.politician_id) FROM essentials.offices o
            JOIN essentials.office_current_holder och ON och.office_id = o.id WHERE o.district_id = d.id) = 1;
  IF n_ok <> 2 THEN RAISE EXCEPTION 'CA_0499: only % of 2 target rows are District N on 0619766 with one seated office', n_ok; END IF;

  SELECT count(*) INTO n_al FROM essentials.districts d
   WHERE d.id = '22ff630a-c5d5-4b13-a4a6-88d5b35389aa'::uuid AND d.geo_id = '0619766' AND d.label = 'At-Large'
     AND NOT EXISTS (SELECT 1 FROM essentials.offices o WHERE o.district_id = d.id);
  IF n_al <> 1 THEN RAISE EXCEPTION 'CA_0499: the At-Large target is missing or holds an office'; END IF;

  SELECT count(och.politician_id) INTO n_d5 FROM essentials.districts d
    JOIN essentials.offices o ON o.district_id = d.id JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE d.geo_id = '0619766' AND d.district_type = 'LOCAL' AND d.label = 'District 5';
  IF n_d5 <> 1 THEN RAISE EXCEPTION 'CA_0499: District 5 on 0619766 has % seated holders (expected 1)', n_d5; END IF;

  SELECT (SELECT count(*) FROM essentials.geofence_boundaries WHERE geo_id LIKE 'downey-council-district-2022-%')
       + (SELECT count(*) FROM essentials.districts WHERE geo_id LIKE 'downey-council-district-2022-%') INTO n_new;
  IF n_new <> 0 THEN RAISE EXCEPTION 'CA_0499: % downey 2022 row(s) already exist', n_new; END IF;
END $$;

-- Holders before, by label, for every Downey council seat this file must leave seated as it was.
CREATE TEMP TABLE _ca0499_holders ON COMMIT DROP AS
SELECT d.label, och.politician_id
  FROM essentials.districts d JOIN essentials.offices o ON o.district_id = d.id
  JOIN essentials.office_current_holder och ON och.office_id = o.id
 WHERE d.district_type = 'LOCAL' AND (d.geo_id = '0619766' OR d.geo_id LIKE 'downey-council-district-%');

-- 1. Polygons.
INSERT INTO essentials.geofence_boundaries (geo_id, ocd_id, name, state, mtfcc, geometry, source, imported_at)
SELECT 'downey-council-district-2022-' || v.n, NULL, 'Downey City Council District ' || v.n || ' (2022 map)', '06', 'X0001',
       public.ST_Multi(public.ST_MakeValid(public.ST_SetSRID(public.ST_GeomFromGeoJSON(v.gj), 4326))),
       'downeyca_gis_new_council_districts_2022', now()
  FROM (VALUES
  (1, '{"type":"Polygon","coordinates":[[[-118.14572416,33.917282847],[-118.14528216,33.917883846],[-118.14482916,33.918490847],[-118.14438716,33.919084846],[-118.144343159,33.919143847],[-118.14412616,33.919433847],[-118.14380816,33.9198338470001],[-118.14312316,33.920692847],[-118.14282016,33.921080847],[-118.14251716,33.921468847],[-118.14232816,33.9216538480001],[-118.14203216,33.9219418480001],[-118.14199416,33.9219758470001],[-118.141654159,33.9222818470001],[-118.14133016,33.922652848],[-118.14127616,33.922724847],[-118.14062616,33.923584847],[-118.140176159,33.9241798470001],[-118.13998016,33.924436848],[-118.139257159,33.925383848],[-118.13874716,33.926052848],[-118.138581159,33.9263138480001],[-118.138131159,33.926973848],[-118.137674159,33.9276218480001],[-118.13724916,33.928187848],[-118.137192159,33.9282618490001],[-118.13673816,33.928857849],[-118.136125159,33.9296608490001],[-118.135676159,33.9302488490001],[-118.135643159,33.9302928490001],[-118.135540159,33.9304278490001],[-118.135506159,33.9304738490001],[-118.135335159,33.930705849],[-118.134949159,33.931225848],[-118.134282158,33.932143849],[-118.133971159,33.9325638490001],[-118.13364416,33.93300585],[-118.133354159,33.933409849],[-118.132415159,33.933117849],[-118.131785158,33.932911849],[-118.131438159,33.932779849],[-118.131342158,33.9327448490001],[-118.131154159,33.932642849],[-118.129694159,33.9318868490001],[-118.128203158,33.9311288490001],[-118.128148158,33.931097849],[-118.127713159,33.9308588490001],[-118.127602158,33.930797849],[-118.127547157,33.9307678490001],[-118.127500157,33.9307428490001],[-118.127440157,33.9308258500001],[-118.126870158,33.931569849],[-118.125474158,33.9333928500001],[-118.125228157,33.9337088500001],[-118.125045158,33.93394785],[-118.124824158,33.9342468500001],[-118.123498158,33.933544849],[-118.123126157,33.93334385],[-118.122375157,33.93293785],[-118.122360156,33.93292985],[-118.121044157,33.93219385],[-118.119922156,33.931611849],[-118.118544156,33.93088485],[-118.117243156,33.930163849],[-118.116703156,33.9298688490001],[-118.116638156,33.9298398500001],[-118.115531155,33.92924685],[-118.114402155,33.92863785],[-118.114342156,33.92860785],[-118.112904155,33.9278358500001],[-118.112282156,33.9274928500001],[-118.110989154,33.92678185],[-118.110643155,33.9265978500001],[-118.110149154,33.9263348490001],[-118.110013154,33.9262628490001],[-118.109646155,33.926067849],[-118.109626154,33.9260568490001],[-118.109692155,33.9259248500001],[-118.109970154,33.925375849],[-118.110414155,33.9244998500001],[-118.110445155,33.9244388500001],[-118.110472155,33.9243858500001],[-118.110501155,33.9243268490001],[-118.111563154,33.9222288490001],[-118.111623154,33.9220818490001],[-118.111616155,33.9219428490001],[-118.111606155,33.9217218490001],[-118.111530154,33.920127849],[-118.111352154,33.917308849],[-118.111348154,33.917164848],[-118.111346153,33.917090849],[-118.111334155,33.917091849],[-118.111332154,33.917063849],[-118.111332154,33.9170288490001],[-118.111330154,33.916981848],[-118.111323154,33.9168738480001],[-118.111252154,33.915765849],[-118.111231154,33.9154778480001],[-118.111206154,33.9152048490001],[-118.111204154,33.9151878490001],[-118.111171153,33.914904848],[-118.111127153,33.9145818480001],[-118.111093154,33.9143598480001],[-118.111064153,33.9141988480001],[-118.111023153,33.9139788480001],[-118.110985154,33.913786847],[-118.110948154,33.9136118480001],[-118.110935153,33.9135488470001],[-118.110903154,33.913400848],[-118.110844153,33.9131728480001],[-118.110781153,33.912946848],[-118.110713154,33.9127208470001],[-118.110192153,33.911154848],[-118.109915153,33.9101088480001],[-118.109911153,33.910096848],[-118.109860153,33.909819848],[-118.110193153,33.909816848],[-118.110425154,33.9098138480001],[-118.110748154,33.9098098470001],[-118.111109154,33.9098068480001],[-118.111341153,33.909799848],[-118.112314154,33.9097938470001],[-118.113428154,33.909791848],[-118.115093155,33.909798848],[-118.115964154,33.909801848],[-118.116169154,33.909807847],[-118.116339154,33.909802847],[-118.116610154,33.909799847],[-118.116655154,33.909793848],[-118.116843154,33.909795848],[-118.117869154,33.909780847],[-118.118415155,33.9097728470001],[-118.119199155,33.909761847],[-118.119908155,33.9097658480001],[-118.120491155,33.909780847],[-118.121010156,33.909799847],[-118.121511156,33.9097928470001],[-118.121715155,33.9097898470001],[-118.121912155,33.9097878470001],[-118.122234156,33.909784847],[-118.122448154,33.9097878470001],[-118.122555155,33.9097888470001],[-118.123148156,33.9097868470001],[-118.124396156,33.909778847],[-118.125043156,33.9097728470001],[-118.125372156,33.9097738470001],[-118.126765156,33.909757847],[-118.127556157,33.9097708470001],[-118.127745156,33.909775847],[-118.128511156,33.9097708470001],[-118.128738157,33.9097698470001],[-118.129731157,33.909774847],[-118.130032156,33.909782847],[-118.130621156,33.909777847],[-118.131413157,33.909771847],[-118.132367157,33.909764846],[-118.133022157,33.9097718460001],[-118.134102158,33.9097688470001],[-118.134332158,33.9097528460001],[-118.134608157,33.9097538460001],[-118.135209157,33.909689846],[-118.135919157,33.909494846],[-118.136481158,33.909327846],[-118.137175158,33.9091598470001],[-118.137787158,33.909020846],[-118.138244158,33.908967846],[-118.138586158,33.908975846],[-118.138882158,33.908996846],[-118.139151158,33.9090318460001],[-118.139605158,33.9091618460001],[-118.139937158,33.9092958460001],[-118.140281158,33.909450846],[-118.141176159,33.9098818460001],[-118.141380159,33.9099768460001],[-118.141666158,33.9101078460001],[-118.142042159,33.910275846],[-118.142416159,33.9104578450001],[-118.142444159,33.9104038460001],[-118.142484159,33.9103318460001],[-118.142630159,33.9100028450001],[-118.142706158,33.9097768460001],[-118.142819158,33.9092578460001],[-118.142860158,33.909071845],[-118.142912158,33.9086518460001],[-118.142913159,33.9085168450001],[-118.142918158,33.907965845],[-118.142914159,33.9078668450001],[-118.142881158,33.906567846],[-118.142875159,33.906312846],[-118.142870158,33.906112845],[-118.142864159,33.9059258460001],[-118.142850158,33.9054328460001],[-118.142802159,33.903801845],[-118.142748157,33.902674845],[-118.142746158,33.9024598450001],[-118.142886158,33.9024608450001],[-118.142944157,33.902471846],[-118.143051157,33.902491845],[-118.143497158,33.9026818460001],[-118.144637158,33.903209845],[-118.144852159,33.903309845],[-118.145163158,33.903461846],[-118.145298159,33.903527845],[-118.145311158,33.9036508450001],[-118.145328158,33.9037898450001],[-118.145782159,33.903795845],[-118.145886159,33.9037948440001],[-118.146250159,33.903959845],[-118.146614159,33.9041248450001],[-118.146870159,33.904241846],[-118.147034159,33.904316845],[-118.147290159,33.9044358450001],[-118.147311159,33.9044458450001],[-118.14859916,33.9050498450001],[-118.148876159,33.9051788450001],[-118.14933716,33.905392846],[-118.14948216,33.905460845],[-118.150053159,33.9057268440001],[-118.150084159,33.9057418450001],[-118.15070116,33.906028845],[-118.150753159,33.906053844],[-118.15105016,33.9061948450001],[-118.15146916,33.9063948450001],[-118.15152416,33.906426846],[-118.15163016,33.906474845],[-118.15189916,33.9066068450001],[-118.15199016,33.9066518450001],[-118.15221016,33.9067568450001],[-118.152580161,33.906927846],[-118.15320216,33.907226845],[-118.15323816,33.9072478460001],[-118.15330416,33.9072778450001],[-118.15345216,33.9073468450001],[-118.15351416,33.907375845],[-118.152441161,33.9089618460001],[-118.15212216,33.9094348450001],[-118.151913161,33.909740846],[-118.15153116,33.910304846],[-118.151365161,33.910594845],[-118.150728161,33.911542846],[-118.150697161,33.911544846],[-118.15039016,33.9119988460001],[-118.150207159,33.9122728450001],[-118.14994416,33.9126578460001],[-118.14980516,33.912861846],[-118.14972916,33.9129738460001],[-118.14971616,33.9129928460001],[-118.14941816,33.9134338470001],[-118.14928616,33.913630846],[-118.14923416,33.9137088460001],[-118.14919616,33.9136908460001],[-118.14890016,33.913549846],[-118.14881616,33.913587846],[-118.148586159,33.913704846],[-118.148448159,33.913826846],[-118.14824516,33.9140058460001],[-118.14798616,33.9143418460001],[-118.147884159,33.914472846],[-118.147755159,33.914645846],[-118.14765816,33.9147668460001],[-118.147526161,33.914939846],[-118.14738316,33.915115846],[-118.147241159,33.915292847],[-118.14707816,33.915507846],[-118.14673116,33.9159668460001],[-118.146660161,33.916082846],[-118.146189159,33.9166828470001],[-118.14572416,33.917282847]]]}'),
  (3, '{"type":"Polygon","coordinates":[[[-118.119058159,33.9649938530001],[-118.119159159,33.9649318530001],[-118.119687159,33.9646118530001],[-118.120035159,33.9643848540001],[-118.11991416,33.9642318530001],[-118.119510159,33.963745853],[-118.119471159,33.9637078530001],[-118.11896516,33.963220854],[-118.118787158,33.9630788540001],[-118.11890416,33.962976853],[-118.118962159,33.9629258530001],[-118.11905316,33.962846853],[-118.119275159,33.962657853],[-118.119501158,33.962462853],[-118.119137159,33.9620228520001],[-118.118878159,33.961737853],[-118.119312159,33.9614358530001],[-118.120076158,33.960912853],[-118.120667159,33.9604988530001],[-118.120992159,33.9602878530001],[-118.12092816,33.9602218530001],[-118.120706159,33.960031853],[-118.120394159,33.9597288530001],[-118.119695159,33.959109853],[-118.119797159,33.959010853],[-118.120388158,33.9582938520001],[-118.120740159,33.957860853],[-118.120943159,33.9576118530001],[-118.121479159,33.956953852],[-118.12165416,33.956738852],[-118.121752159,33.9566178520001],[-118.123274159,33.954783852],[-118.123297159,33.9547568520001],[-118.12367916,33.954268852],[-118.123736159,33.954202852],[-118.12412716,33.953667851],[-118.124390159,33.953328851],[-118.12459216,33.9530458520001],[-118.125033159,33.952440852],[-118.12533716,33.9520328510001],[-118.125754159,33.951438851],[-118.125959159,33.951137852],[-118.126018159,33.951051852],[-118.126258159,33.9507028510001],[-118.126547159,33.9502958510001],[-118.12658716,33.950241851],[-118.12665116,33.950154851],[-118.12706916,33.949583852],[-118.12718316,33.949431851],[-118.12746716,33.949046851],[-118.128381159,33.947761851],[-118.12846216,33.947651851],[-118.12931816,33.94649285],[-118.129454159,33.9463118510001],[-118.12980616,33.9458228500001],[-118.12991216,33.945628851],[-118.12991816,33.945609851],[-118.12999816,33.945352851],[-118.13006816,33.9450538500001],[-118.13015916,33.94466585],[-118.130242159,33.94428385],[-118.130288159,33.9440658510001],[-118.130361159,33.9438198500001],[-118.130383159,33.94374585],[-118.130499159,33.9435278500001],[-118.130651159,33.9432828500001],[-118.13075716,33.9431438500001],[-118.131129159,33.9426528500001],[-118.13178216,33.9418188500001],[-118.13244116,33.9410058500001],[-118.132919159,33.94036685],[-118.133096159,33.94015585],[-118.133129159,33.9401138490001],[-118.133159159,33.940081849],[-118.133389159,33.939806849],[-118.13360116,33.93945885],[-118.133815159,33.93910685],[-118.13390216,33.9389638500001],[-118.133928159,33.93891985],[-118.13795016,33.9411248500001],[-118.138755161,33.94164785],[-118.139882162,33.9422628500001],[-118.14067416,33.94268485],[-118.141214161,33.94297185],[-118.142887162,33.943885849],[-118.144012162,33.94448885],[-118.145635162,33.9453568490001],[-118.146857162,33.94601785],[-118.148365163,33.94685085],[-118.149022162,33.9472028500001],[-118.149134163,33.94704585],[-118.149563163,33.946442849],[-118.149676163,33.946284849],[-118.150099163,33.945697849],[-118.150613163,33.94498485],[-118.150707163,33.944851849],[-118.150829163,33.9446798490001],[-118.150987163,33.94445585],[-118.151112163,33.944279849],[-118.151246163,33.9440858500001],[-118.151345162,33.943948849],[-118.151446163,33.943806849],[-118.151740162,33.943406849],[-118.152135163,33.9428698500001],[-118.152451163,33.942440849],[-118.152737163,33.9420458490001],[-118.153347163,33.941204849],[-118.153472163,33.941026849],[-118.153596163,33.940847848],[-118.153818163,33.940531848],[-118.154039163,33.940214849],[-118.154367162,33.9403588490001],[-118.154756163,33.9405548490001],[-118.154795164,33.940574849],[-118.155116163,33.9407418480001],[-118.155159163,33.9407638480001],[-118.155304163,33.940840849],[-118.155715163,33.9410568490001],[-118.155923164,33.941164848],[-118.156140164,33.9412818480001],[-118.156247164,33.941338848],[-118.156433164,33.9414388490001],[-118.156653164,33.941556849],[-118.156901164,33.941677849],[-118.157272164,33.9418668490001],[-118.158936164,33.942740848],[-118.159650164,33.943108849],[-118.160256164,33.943435848],[-118.160891164,33.9437598480001],[-118.161068164,33.943840849],[-118.161279164,33.9439378490001],[-118.161267164,33.9439578490001],[-118.161221164,33.944024848],[-118.161183164,33.944081849],[-118.160732164,33.9447538490001],[-118.160571165,33.9449938490001],[-118.160525165,33.945060848],[-118.160475164,33.9451378480001],[-118.160314164,33.9453778480001],[-118.160229165,33.945506849],[-118.160139165,33.9456458500001],[-118.160093164,33.9457158490001],[-118.160053165,33.945793849],[-118.159993164,33.9458698490001],[-118.159835164,33.94611085],[-118.159734165,33.946265849],[-118.159623165,33.9464348490001],[-118.159531164,33.9465758480001],[-118.159427165,33.9467298490001],[-118.159312164,33.9469138490001],[-118.159287164,33.9469528490001],[-118.159200164,33.947120849],[-118.158649164,33.9481838500001],[-118.158563164,33.9483528490001],[-118.158489165,33.9484608490001],[-118.158406164,33.94858585],[-118.157886164,33.9491738500001],[-118.157223164,33.949942849],[-118.157092165,33.950092849],[-118.156451165,33.95081585],[-118.156366164,33.95092285],[-118.156265164,33.9510428500001],[-118.156967164,33.95132385],[-118.157104164,33.95137185],[-118.157702165,33.9515828500001],[-118.157973165,33.9516808490001],[-118.158077164,33.95171685],[-118.158166165,33.9517458500001],[-118.158460165,33.9518458490001],[-118.158616165,33.9518988500001],[-118.157802165,33.95256485],[-118.157282164,33.95299185],[-118.156603164,33.95354885],[-118.156436165,33.9536868490001],[-118.156275165,33.9538168500001],[-118.156235164,33.953849851],[-118.155608165,33.95436485],[-118.155319164,33.9545558500001],[-118.155076165,33.95474685],[-118.154544164,33.955220851],[-118.154353164,33.9553928500001],[-118.154287165,33.955441851],[-118.154143165,33.9555578500001],[-118.154020164,33.95564985],[-118.153892165,33.95573785],[-118.153761165,33.955821851],[-118.153626164,33.9559028510001],[-118.153488164,33.9559788500001],[-118.153347164,33.956051851],[-118.151879164,33.956840851],[-118.150485164,33.9575918510001],[-118.148321163,33.95875485],[-118.147600164,33.959142851],[-118.146223163,33.959884851],[-118.144568163,33.960775852],[-118.144469163,33.9608288520001],[-118.144415163,33.9608568510001],[-118.144363163,33.960884852],[-118.144282163,33.9609288520001],[-118.144148164,33.961000852],[-118.141965163,33.962175852],[-118.141152162,33.9626128510001],[-118.140860163,33.9627688520001],[-118.140385162,33.9630258510001],[-118.139989163,33.9632438520001],[-118.139664163,33.9634618520001],[-118.139479163,33.9636038520001],[-118.139347163,33.9637148510001],[-118.139157163,33.9638938520001],[-118.138874163,33.964203852],[-118.138589162,33.9645978520001],[-118.138364162,33.9649578520001],[-118.137775162,33.965900853],[-118.137725163,33.9659798530001],[-118.136839163,33.967396853],[-118.136770162,33.967504853],[-118.135812162,33.969037852],[-118.135684162,33.969224852],[-118.135511162,33.969441852],[-118.135371162,33.969597853],[-118.135168162,33.9697958530001],[-118.134893163,33.970025852],[-118.134716161,33.9701528530001],[-118.134532162,33.970273853],[-118.134340162,33.970385853],[-118.134165162,33.970475853],[-118.134075161,33.970520853],[-118.134006163,33.9705528530001],[-118.133937162,33.970584854],[-118.133863163,33.970616853],[-118.133793162,33.9706448530001],[-118.133722162,33.970672854],[-118.133644161,33.970701853],[-118.133579162,33.970724853],[-118.133506162,33.970748853],[-118.133433162,33.970772853],[-118.133359162,33.970794853],[-118.133285162,33.9708158540001],[-118.133211163,33.970835853],[-118.133136162,33.970855853],[-118.133061162,33.9708738530001],[-118.132985163,33.9708898530001],[-118.132909163,33.970905853],[-118.132833162,33.970920853],[-118.132757162,33.9709348540001],[-118.132680162,33.970946853],[-118.132654161,33.970950853],[-118.132603161,33.9709578530001],[-118.132542161,33.970968853],[-118.132525162,33.970968854],[-118.132448162,33.9709778530001],[-118.132370163,33.970985854],[-118.132292162,33.970992854],[-118.132214162,33.970997853],[-118.132130162,33.9710038530001],[-118.132058162,33.9710058530001],[-118.131980162,33.9710088530001],[-118.131902162,33.971009854],[-118.131824162,33.971009853],[-118.131127162,33.971004854],[-118.130594162,33.9710008540001],[-118.129464161,33.970991854],[-118.129382161,33.970990853],[-118.129230162,33.970988854],[-118.12916016,33.970988854],[-118.128977161,33.9709848530001],[-118.128753162,33.9709838530001],[-118.127285162,33.970974853],[-118.12704316,33.970969854],[-118.126921161,33.970969854],[-118.12680016,33.970971854],[-118.126678161,33.970973853],[-118.126558161,33.9709808530001],[-118.126437161,33.970987853],[-118.126316161,33.970995853],[-118.126075161,33.9710188540001],[-118.125955161,33.971032853],[-118.125835161,33.9710488530001],[-118.125716161,33.9710658540001],[-118.12559716,33.9710858540001],[-118.125475161,33.971106854],[-118.125360161,33.971129854],[-118.125330161,33.9711358530001],[-118.125243161,33.9711538540001],[-118.125126161,33.9711798540001],[-118.125009161,33.971207854],[-118.124833161,33.9712538540001],[-118.12469216,33.9712898540001],[-118.124495161,33.971345854],[-118.124301161,33.9714048540001],[-118.12410716,33.971467854],[-118.123916161,33.971533853],[-118.12381916,33.9715698530001],[-118.123726161,33.9716048540001],[-118.12353816,33.9716778540001],[-118.12335316,33.971755854],[-118.123186161,33.9718298540001],[-118.123170161,33.9718368540001],[-118.12310516,33.971866854],[-118.123090161,33.9718738540001],[-118.122990161,33.9719218540001],[-118.122951161,33.971939854],[-118.122931161,33.9719498540001],[-118.12281016,33.9720098540001],[-118.12253516,33.972153854],[-118.12234316,33.9722628540001],[-118.122155161,33.9723758540001],[-118.12199716,33.972474854],[-118.12183516,33.9725808540001],[-118.12167716,33.9726908540001],[-118.12156016,33.9727748540001],[-118.12139316,33.972901855],[-118.12129616,33.972972854],[-118.12126716,33.972944854],[-118.12122316,33.972903854],[-118.12112816,33.972813854],[-118.12044816,33.972165854],[-118.12008816,33.971782854],[-118.11910916,33.970740854],[-118.11899116,33.9706158540001],[-118.11893116,33.9705528540001],[-118.11827916,33.969836855],[-118.118142159,33.969686854],[-118.118006159,33.9695358540001],[-118.117416159,33.9688888540001],[-118.117079159,33.968514853],[-118.11692816,33.9683458540001],[-118.116637159,33.968020854],[-118.116437159,33.967796854],[-118.116003159,33.9673148540001],[-118.115793158,33.9670798540001],[-118.116347159,33.966713854],[-118.116430159,33.9666598530001],[-118.116467159,33.9666358540001],[-118.11685116,33.9663878540001],[-118.117293159,33.966101854],[-118.11769316,33.965849854],[-118.11846316,33.965363853],[-118.11866116,33.9652408530001],[-118.119058159,33.9649938530001]]]}')
  ) AS v(n, gj);

-- Geometry gate.
DO $$
DECLARE n_rows int; n_valid int; worst_inside float8; overlap float8; bad text;
BEGIN
  SELECT count(*), count(*) FILTER (WHERE public.ST_IsValid(geometry)) INTO n_rows, n_valid
    FROM essentials.geofence_boundaries WHERE geo_id LIKE 'downey-council-district-2022-_' AND mtfcc = 'X0001';
  IF n_rows <> 2 OR n_valid <> 2 THEN RAISE EXCEPTION 'CA_0499: % polygons, % valid (expected 2/2)', n_rows, n_valid; END IF;

  SELECT min(public.ST_Area(public.ST_Intersection(w.geometry, t.geometry)::public.geography) / public.ST_Area(w.geometry::public.geography))
    INTO worst_inside
    FROM essentials.geofence_boundaries w,
         (SELECT geometry FROM essentials.geofence_boundaries WHERE geo_id = '0619766' AND mtfcc = 'G4110') t
   WHERE w.geo_id LIKE 'downey-council-district-2022-_' AND w.mtfcc = 'X0001';
  SELECT public.ST_Area(public.ST_Intersection(a.geometry, b.geometry)::public.geography) / public.ST_Area(a.geometry::public.geography)
    INTO overlap
    FROM essentials.geofence_boundaries a, essentials.geofence_boundaries b
   WHERE a.geo_id = 'downey-council-district-2022-1' AND b.geo_id = 'downey-council-district-2022-3';
  IF worst_inside IS NULL OR worst_inside < 0.99 OR overlap > 0.0001 THEN
    RAISE EXCEPTION 'CA_0499: worst inside %, D1/D3 overlap % (need >= 0.99, <= 0.0001)', worst_inside, overlap;
  END IF;

  -- Vintage: each point in the expected new polygon, or in neither (the 2017 map fails zone A and zone B).
  SELECT string_agg(p.k || ' in [' || coalesce(h.ns, '') || ']', '; ') INTO bad
    FROM _ca0499_points p
    LEFT JOIN LATERAL (SELECT string_agg(replace(gb.geo_id, 'downey-council-district-2022-', ''), ',') ns, count(*) c, max(gb.geo_id) g
                         FROM essentials.geofence_boundaries gb
                        WHERE gb.geo_id LIKE 'downey-council-district-2022-_' AND gb.mtfcc = 'X0001'
                          AND public.ST_Covers(gb.geometry, public.ST_SetSRID(public.ST_MakePoint(p.lng, p.lat), 4326))) h ON true
   WHERE CASE WHEN p.n IS NULL THEN coalesce(h.c, 0) <> 0
              ELSE h.c IS DISTINCT FROM 1 OR h.g IS DISTINCT FROM 'downey-council-district-2022-' || p.n END;
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0499: points in the wrong district polygon: %', bad; END IF;
END $$;

-- 2. Move the D1 and D3 seats.
UPDATE essentials.districts d
   SET geo_id = 'downey-council-district-2022-' || t.n, mtfcc = 'X0001', district_id = t.n::text
  FROM _ca0499_target t
 WHERE d.id = t.id AND d.geo_id = '0619766';

-- 3. Delete the office-less At-Large row.
DELETE FROM essentials.districts d
 WHERE d.id = '22ff630a-c5d5-4b13-a4a6-88d5b35389aa'::uuid AND d.geo_id = '0619766' AND d.label = 'At-Large'
   AND NOT EXISTS (SELECT 1 FROM essentials.offices o WHERE o.district_id = d.id);

-- Post-verify.
DO $$
DECLARE labels text[]; n_seat int; bad text; n_checked int; n_other int; ov text; n_spd int;
BEGIN
  SELECT array_agg(label ORDER BY label) INTO labels FROM essentials.districts WHERE geo_id = '0619766' AND district_type = 'LOCAL';
  IF labels IS DISTINCT FROM ARRAY['District 5'] THEN RAISE EXCEPTION 'CA_0499: LOCAL labels left on 0619766: %', labels; END IF;

  -- Each seat, counted from the expected list (not from the rows): its geo_id carries one LOCAL label, its own, and the
  -- holder it had before.
  SELECT count(*) INTO n_seat
    FROM (VALUES ('0619766', 'District 5'), ('downey-council-district-2022-1', 'District 1'),
                 ('downey-council-district-2022-3', 'District 3'), ('downey-council-district-2', 'District 2'),
                 ('downey-council-district-4', 'District 4')) s(geo, label)
   WHERE (SELECT array_agg(d.label) FROM essentials.districts d WHERE d.geo_id = s.geo AND d.district_type = 'LOCAL') = ARRAY[s.label]
     AND (SELECT array_agg(och.politician_id ORDER BY och.politician_id) FROM essentials.districts d
            JOIN essentials.offices o ON o.district_id = d.id
            JOIN essentials.office_current_holder och ON och.office_id = o.id
           WHERE d.geo_id = s.geo AND d.district_type = 'LOCAL')
         = (SELECT array_agg(h.politician_id ORDER BY h.politician_id) FROM _ca0499_holders h WHERE h.label = s.label);
  IF n_seat <> 5 THEN RAISE EXCEPTION 'CA_0499: only % of 5 Downey seats carry one label and their old holder', n_seat; END IF;

  -- Resolver, in two parts (step 8 is open: X-CA-SPD special districts typed LOCAL rank first and win the council slot
  -- everywhere in Downey today, before and after this file, D2/D4 included).
  -- (a) The resolver's own council ranking (copied from connect.resolve_jurisdiction_at_point, CA_0473) with X-CA-SPD
  --     left out: the expected row comes first and nothing ties it on rank.
  SELECT string_agg(p.k || ' -> ' || coalesce(c.first, 'NULL') || coalesce(' tie ' || c.tie, ''), '; ') INTO bad
    FROM _ca0499_points p
    LEFT JOIN LATERAL (
      SELECT max(r.geo_id || ' / ' || r.label) FILTER (WHERE r.pos = 1) first,
             max(r.geo_id) FILTER (WHERE r.pos = 2 AND r.rnk = (SELECT min(rnk) FROM (SELECT CASE WHEN gb2.mtfcc LIKE 'X%' AND gb2.mtfcc <> 'X0062' THEN 0
                  WHEN gb2.mtfcc = 'G4110' THEN 1 WHEN gb2.mtfcc = 'X0062' THEN 2 ELSE 3 END rnk
                  FROM essentials.geofence_boundaries gb2 JOIN essentials.districts d2 ON d2.geo_id = gb2.geo_id AND d2.district_type = 'LOCAL'
                 WHERE public.ST_Covers(gb2.geometry, public.ST_SetSRID(public.ST_MakePoint(p.lng, p.lat), 4326))
                   AND (gb2.mtfcc LIKE 'X%' OR gb2.mtfcc IN ('G4040', 'G4110', 'G4120')) AND gb2.mtfcc <> 'X-CA-SPD') q)) tie
        FROM (SELECT d.geo_id, d.label,
                     CASE WHEN gb.mtfcc LIKE 'X%' AND gb.mtfcc <> 'X0062' THEN 0 WHEN gb.mtfcc = 'G4110' THEN 1
                          WHEN gb.mtfcc = 'X0062' THEN 2 ELSE 3 END rnk,
                     row_number() OVER (ORDER BY
                       CASE WHEN gb.mtfcc LIKE 'X%' AND gb.mtfcc <> 'X0062' THEN 0 WHEN gb.mtfcc = 'G4110' THEN 1
                            WHEN gb.mtfcc = 'X0062' THEN 2 ELSE 3 END,
                       CASE WHEN d.geo_id LIKE '%/place:%' THEN 0 WHEN d.geo_id LIKE '%/county:%' THEN 1 ELSE 2 END,
                       d.geo_id) pos
                FROM essentials.geofence_boundaries gb
                JOIN essentials.districts d ON d.geo_id = gb.geo_id AND d.district_type = 'LOCAL'
               WHERE public.ST_Covers(gb.geometry, public.ST_SetSRID(public.ST_MakePoint(p.lng, p.lat), 4326))
                 AND (gb.mtfcc LIKE 'X%' OR gb.mtfcc IN ('G4040', 'G4110', 'G4120')) AND gb.mtfcc <> 'X-CA-SPD') r) c ON true
   WHERE c.first IS DISTINCT FROM p.geo || ' / ' || p.label OR c.tie IS NOT NULL;
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0499: council ranking without special districts at gate points: %', bad; END IF;

  -- (b) The real resolver names the expected row, or a 'ca-spd-' special district (step 8), and nothing else.
  SELECT string_agg(p.k || ' -> ' || coalesce(r.j->>'city_council', 'NULL') || ' / ' || coalesce(r.j->>'city_council_name', 'NULL'), '; ')
    INTO bad
    FROM _ca0499_points p, LATERAL (SELECT connect.resolve_jurisdiction_at_point(p.lat, p.lng) j) r
   WHERE NOT ((r.j->>'city_council' = p.geo AND r.j->>'city_council_name' = p.label) OR r.j->>'city_council' LIKE 'ca-spd-%');
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0499: resolver at gate points: %', bad; END IF;
  SELECT count(*) FILTER (WHERE r.j->>'city_council' LIKE 'ca-spd-%') INTO n_spd
    FROM _ca0499_points p, LATERAL (SELECT connect.resolve_jurisdiction_at_point(p.lat, p.lng) j) r;

  SELECT count(*),
         count(*) FILTER (WHERE (b.j - 'city_council_name') IS DISTINCT FROM (connect.resolve_user_jurisdiction(b.user_id) - 'city_council_name')
                             OR ((SELECT count(DISTINCT d.label) FROM essentials.districts d
                                   WHERE d.district_type = 'LOCAL' AND d.geo_id = b.j->>'city_council') <= 1
                                 AND b.j->>'city_council_name' IS DISTINCT FROM connect.resolve_user_jurisdiction(b.user_id)->>'city_council_name'))
    INTO n_checked, n_other
    FROM _ca0499_before b;
  IF n_checked = 0 THEN RAISE EXCEPTION 'CA_0499: gate examined no profiles'; END IF;
  IF n_other <> 0 THEN
    RAISE EXCEPTION 'CA_0499: % of % profiles changed: %', n_other, n_checked,
      (SELECT string_agg(DISTINCT k || ' ' || coalesce(b.j->>k, 'NULL') || ' -> ' ||
                         coalesce(connect.resolve_user_jurisdiction(b.user_id)->>k, 'NULL'), '; ')
         FROM _ca0499_before b, jsonb_object_keys(b.j) k
        WHERE b.j->>k IS DISTINCT FROM connect.resolve_user_jurisdiction(b.user_id)->>k);
  END IF;

  -- Report, not a gate: which X0001 row the geo_id tie-break puts first where 2022 D3 overlaps 2025 D2.
  SELECT min(d.geo_id) INTO ov
    FROM (SELECT public.ST_PointOnSurface(public.ST_Intersection(a.geometry, b.geometry)) pt
            FROM essentials.geofence_boundaries a, essentials.geofence_boundaries b
           WHERE a.geo_id = 'downey-council-district-2022-3' AND b.geo_id = 'downey-council-district-2') x
    JOIN essentials.geofence_boundaries gb ON public.ST_Covers(gb.geometry, x.pt) AND gb.mtfcc = 'X0001'
    JOIN essentials.districts d ON d.geo_id = gb.geo_id AND d.district_type = 'LOCAL';
  RAISE NOTICE 'CA_0499: 2 polygons loaded, D1/D3 moved, At-Large deleted; 4 points rank their district first (real resolver: % of 4 still name a ca-spd district, step 8); % profiles checked; 2022-D3 x 2025-D2 overlap puts % first',
    n_spd, n_checked, ov;
END $$;

COMMIT;
