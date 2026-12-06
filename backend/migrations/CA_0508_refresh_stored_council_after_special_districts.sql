-- CA_0508 — refresh the one Connected member's stored city council after CA_0500 (special districts never fill it).
-- Created 2026-12-05 with Chris Andrews. Steward slot CA_0508. Step 8 of the council-label plan; follows CA_0500.
-- 🔴 APPLY ONLY AFTER CA_0500. The pre-check refuses otherwise.
--
-- WHY
--   The profile page shows connect.connected_profiles.city_council_district_name, written only when a member sets their
--   location (connectLocation.ts), so a resolver fix reaches a member only on their next location update. CA_0479 left
--   this member alone because their fresh council was then a water district (ca-spd-west-basin-mwd-div-2). After CA_0500
--   it is their city's own council ward. Measured 2026-12-05 in a chained dry run (CA_0500 then this check): 1 of 12
--   stored council values differs from a fresh connect.resolve_user_jurisdiction, and it is this one.
--
-- WHAT
--   For that profile, write the fresh city_council_geo_id and city_council_district_name. Nothing else. The name shown
--   stays 'District 2'; the geo_id moves from a stale Los Angeles County row to the Inglewood council ward.
--   inform.account_jurisdictions (basic accounts) is not touched: 0 of its rows hold a special district.
--
-- OLD VALUES
--   city_council_geo_id 'ocd-division/country:us/state:ca/county:los_angeles/council_district:2',
--   city_council_district_name 'District 2'. Member ids are deliberately NOT written into the repo. To reverse:
--   UPDATE connect.connected_profiles SET city_council_geo_id = 'ocd-division/country:us/state:ca/county:los_angeles/council_district:2'
--    WHERE city_council_geo_id = 'inglewood-council-district-2';  The pre-check asserts no other stored profile holds the
--   new geo_id, so the reversal names exactly one row at apply time (later location updates can change that).
--
-- GATE
--   Pre: CA_0500 is live (the resolver excludes X-CA-SPD); exactly 1 stale profile, and its old geo_id is the one above
--   and its new geo_id is inglewood-council-district-2 (the discriminating fields, not just a count); the new geo_id
--   carries exactly one LOCAL label and is held by no other stored profile.
--   Post: the target equals a fresh resolution; every other profile's stored council columns are byte-identical to
--   before; row count unchanged.
--   Tamper controls, each run chained after CA_0500 and watched failing on its own gate: the expected old geo_id changed
--   (measured one); a second profile made stale (count); a second LOCAL label on the new geo_id (single label); another
--   profile pre-set to the new geo_id, count check off (shared); the UPDATE's user_id join dropped (others, 12 changed);
--   a wrong name written (match); the file run a second time in a fresh session (already applied?). Run alone, before
--   CA_0500, it refuses (CA_0500 is not applied).
--
-- IDEMPOTENT: a second run finds 0 stale profiles and refuses (already applied).

BEGIN;

-- Filter first, resolve second: the resolver raises for a member with no location (CA_0479).
CREATE TEMP TABLE _ca0508_fresh ON COMMIT DROP AS
SELECT p.user_id, p.city_council_geo_id AS old_geo, p.city_council_district_name AS old_name,
       NULL::text AS new_geo, NULL::text AS new_name
  FROM connect.connected_profiles p
 WHERE p.encrypted_lat IS NOT NULL AND p.encrypted_lng IS NOT NULL AND p.location_consent = true;
UPDATE _ca0508_fresh f SET new_geo = r.j->>'city_council', new_name = r.j->>'city_council_name'
  FROM (SELECT user_id, connect.resolve_user_jurisdiction(user_id) AS j FROM _ca0508_fresh) r
 WHERE r.user_id = f.user_id;

CREATE TEMP TABLE _ca0508_target ON COMMIT DROP AS
SELECT * FROM _ca0508_fresh WHERE old_geo IS DISTINCT FROM new_geo OR old_name IS DISTINCT FROM new_name;

CREATE TEMP TABLE _ca0508_others ON COMMIT DROP AS
SELECT user_id, city_council_geo_id, city_council_district_name
  FROM connect.connected_profiles WHERE user_id NOT IN (SELECT user_id FROM _ca0508_target);

DO $$
DECLARE n int; detail text;
BEGIN
  IF position('X-CA-SPD' IN (SELECT prosrc FROM pg_proc
       WHERE oid = 'connect.resolve_jurisdiction_at_point(double precision,double precision)'::regprocedure)) = 0 THEN
    RAISE EXCEPTION 'CA_0508: CA_0500 is not applied (the resolver does not exclude X-CA-SPD); apply it first';
  END IF;
  SELECT count(*), string_agg(coalesce(old_geo, 'NULL') || ' -> ' || coalesce(new_geo, 'NULL'), '; ') INTO n, detail FROM _ca0508_target;
  IF n = 0 THEN RAISE EXCEPTION 'CA_0508: no stale stored council; already applied?'; END IF;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0508: expected 1 stale profile, found %: %; re-measure', n, detail; END IF;
  IF NOT EXISTS (SELECT 1 FROM _ca0508_target
                  WHERE old_geo = 'ocd-division/country:us/state:ca/county:los_angeles/council_district:2'
                    AND new_geo = 'inglewood-council-district-2') THEN
    RAISE EXCEPTION 'CA_0508: the stale profile is not the measured one: %', detail;
  END IF;
  IF (SELECT count(DISTINCT d.label) FROM essentials.districts d
       WHERE d.district_type = 'LOCAL' AND d.geo_id = 'inglewood-council-district-2') <> 1 THEN
    RAISE EXCEPTION 'CA_0508: inglewood-council-district-2 does not carry exactly one LOCAL label';
  END IF;
  IF EXISTS (SELECT 1 FROM connect.connected_profiles p JOIN _ca0508_target t ON p.city_council_geo_id = t.new_geo AND p.user_id <> t.user_id) THEN
    RAISE EXCEPTION 'CA_0508: the new geo_id is already held by another profile; header reversal would be ambiguous';
  END IF;
END $$;

UPDATE connect.connected_profiles p
   SET city_council_geo_id = t.new_geo, city_council_district_name = t.new_name
  FROM _ca0508_target t
 WHERE p.user_id = t.user_id;

DO $$
DECLARE n_match int; n_others_changed int; n_rows int;
BEGIN
  -- Resolve the target only (a predicate on p alone is pushed down to every profile; CA_0479).
  CREATE TEMP TABLE _ca0508_after ON COMMIT DROP AS
  SELECT user_id, connect.resolve_user_jurisdiction(user_id) AS j FROM _ca0508_target;
  SELECT count(*) INTO n_match FROM _ca0508_after a JOIN connect.connected_profiles p USING (user_id)
   WHERE p.city_council_geo_id IS NOT DISTINCT FROM (a.j->>'city_council')
     AND p.city_council_district_name IS NOT DISTINCT FROM (a.j->>'city_council_name')
     AND p.city_council_geo_id = 'inglewood-council-district-2';
  IF n_match <> 1 THEN RAISE EXCEPTION 'CA_0508: the target does not equal a fresh resolution'; END IF;
  SELECT count(*) INTO n_others_changed FROM _ca0508_others o JOIN connect.connected_profiles p USING (user_id)
   WHERE (p.city_council_geo_id, p.city_council_district_name) IS DISTINCT FROM (o.city_council_geo_id, o.city_council_district_name);
  IF n_others_changed <> 0 THEN RAISE EXCEPTION 'CA_0508: % other profile(s) changed', n_others_changed; END IF;
  SELECT count(*) INTO n_rows FROM connect.connected_profiles;
  IF n_rows <> (SELECT count(*) FROM _ca0508_others) + 1 THEN RAISE EXCEPTION 'CA_0508: row count moved'; END IF;
  RAISE NOTICE 'CA_0508: 1 stored council value refreshed; % others unchanged', (SELECT count(*) FROM _ca0508_others);
END $$;

COMMIT;
