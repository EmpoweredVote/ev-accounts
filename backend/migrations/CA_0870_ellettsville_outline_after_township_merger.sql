-- CA_0870: Ellettsville, Indiana (place 1820800): the town's outline grows to take in the former Richland Township.
--
-- WHY. Richland Township (Monroe County) merged into the Town of Ellettsville on 2027-01-01. Our outline was the old
-- town, 5.2 square miles, so an address in the rest of the former township did not return the town council or the
-- clerk-treasurer, although its voters now elect both.
--
-- SOURCE. Final plan of reorganization, June 2026, approved by the voters on 2026-11-03 (a scan, read 2026-12-31):
--   https://ellettsvillerichlandinfo.org/wp-content/uploads/2026/06/Reorg-Plan-Final-6.22.2026-DLGF.pdf
--   * "the entirety of Richland Township be consolidated into the current town of Ellettsville", effective 2027-01-01.
--   * Town District: property "within the current corporate boundaries of the Old Town". Rural District: property
--     "outside the current Town boundaries but within the unincorporated portions of Richland" Township.
--   * "Members of the Town Council of the newly Reorganized Town shall be elected by all of the voters of the newly
--     Reorganized Town."
--   * Its Exhibit B (the map) is not in the published file, so the shape is BUILT here, not copied from a map.
--
-- THE SHAPE: old town + (Richland Township - Bloomington). Bloomington's 0.16 sq mi inside the township is incorporated,
-- so it is in neither district, and the plan says the reorganized town cannot levy the township tax there. The old
-- town's 0.44 sq mi in Bean Blossom Township stays. Result: 35.72 sq mi, two parts, one hole (an island of Bloomington).
--
-- OVERWRITTEN VALUE: geofence_boundaries (G4110, 1820800) geometry, md5 of its EWKB
--   8749df17301af7005247b7685a05edb6, saved whole in
--   backend/data/ellettsville-reorganization-2027/old-outline-1820800.ewkb.hex; source was 'census_tiger_2024'.
--
-- SIDE EFFECTS, both intended:
--   * The trigger log_boundary_change logs the change, so basic accounts in the box around the old and new outline are
--     asked to enter their address again (CA_0369). A line did move, so the log is NOT silenced.
--   * geofence_version is bumped: run warmGeoOverlapPairs() after the apply (CC_0511).
--
-- NOT CHANGED: the Richland Township outline and its ended offices (they hold past terms and races); the council's five
--   ward seats, which the plan renames to districts; gazetteer_places, which keeps the Census figures.
--
-- ROLLBACK: UPDATE essentials.geofence_boundaries SET geometry = extensions.ST_GeomFromEWKB(decode('<the saved file>', 'hex')),
--   source = 'census_tiger_2024' WHERE geo_id = '1820800' AND mtfcc = 'G4110';

BEGIN;

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM essentials.geofence_boundaries
   WHERE (geo_id = '1820800'    AND mtfcc = 'G4110' AND md5(extensions.ST_AsEWKB(geometry)) = '8749df17301af7005247b7685a05edb6' AND source = 'census_tiger_2024')
      OR (geo_id = '1810564152' AND mtfcc = 'G4040' AND md5(extensions.ST_AsEWKB(geometry)) = 'd79cdea7301b76e3bf942bac65cbf1fe')
      OR (geo_id = '1805860'    AND mtfcc = 'G4110' AND md5(extensions.ST_AsEWKB(geometry)) = '69a856090d1012bbfeb8d431dc9bb123');
  IF n <> 3 THEN RAISE EXCEPTION 'CA_0870 P1: % of 3 outlines are as measured on 2026-12-31', n; END IF;
END $$;

UPDATE essentials.geofence_boundaries town
   SET geometry = extensions.ST_Multi(extensions.ST_Union(town.geometry, extensions.ST_Difference(twp.geometry, blm.geometry))),
       source = 'census_tiger_2024 town + Richland Township less Bloomington (reorganization 2027-01-01, CA_0870)'
  FROM essentials.geofence_boundaries twp, essentials.geofence_boundaries blm
 WHERE town.geo_id = '1820800'   AND town.mtfcc = 'G4110'
   AND twp.geo_id = '1810564152' AND twp.mtfcc = 'G4040'
   AND blm.geo_id = '1805860'    AND blm.mtfcc = 'G4110';

DO $$
DECLARE g extensions.geometry; a numeric; n int;
BEGIN
  SELECT geometry INTO STRICT g FROM essentials.geofence_boundaries WHERE geo_id = '1820800' AND mtfcc = 'G4110';
  a := extensions.ST_Area(g::extensions.geography) / 2589988;
  IF NOT extensions.ST_IsValid(g) OR extensions.ST_SRID(g) <> 4326 OR extensions.ST_NumGeometries(g) <> 2 THEN
    RAISE EXCEPTION 'CA_0870 V1: the outline is invalid, or not two parts in SRID 4326'; END IF;
  IF a NOT BETWEEN 35.70 AND 35.74 THEN RAISE EXCEPTION 'CA_0870 V2: area is % sq mi, expected 35.72', a; END IF;
  -- V3: points, as (name, lon, lat, inside). Rural township, old town, the old town's north piece; then two Bloomington
  -- points inside the township and one in Bean Blossom Township, which must stay out.
  SELECT count(*) INTO n FROM (VALUES (-86.62875, 39.21233, true), (-86.624086, 39.232289, true), (-86.62725, 39.2651, true),
      (-86.5750, 39.1683, false), (-86.5845, 39.1729, false), (-86.6400, 39.3000, false)) AS v(lon, lat, inside)
   WHERE extensions.ST_Covers(g, extensions.ST_SetSRID(extensions.ST_MakePoint(v.lon, v.lat), 4326)) = v.inside;
  IF n <> 6 THEN RAISE EXCEPTION 'CA_0870 V3: % of 6 test points fall on the expected side', n; END IF;
  SELECT count(*) INTO n FROM essentials.boundary_changes WHERE geo_id = '1820800' AND mtfcc = 'G4110' AND kind = 'update';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0870 V4: % change rows logged, expected 1', n; END IF;
END $$;

COMMIT;
