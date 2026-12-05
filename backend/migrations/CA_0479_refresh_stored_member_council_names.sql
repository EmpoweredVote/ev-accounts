-- CA_0479 — refresh two Connected members' stored city council after the council-label fixes.
-- Created 2026-12-05 with Chris Andrews. Steward slot CA_0479. Follows CA_0469-CA_0473 (council-label plan).
--
-- WHY
--   The profile page shows connect.connected_profiles.city_council_district_name, which is written only when a member
--   sets their location (connectLocation.ts). The data and resolver fixes therefore reach a member's profile only on
--   their next location update. Measured 2026-12-05 after CA_0473: 3 of 12 stored council values differ from a fresh
--   connect.resolve_user_jurisdiction:
--     1809711512 'District 1' (a Center Township board row)  -> 1809700013 'District 13' (Indianapolis City-County Council)
--     NULL NULL                                              -> sf-supervisor-district-9 'District 9'
--     ocd-division/.../county:los_angeles/council_district:2 'District 2' -> ca-spd-west-basin-mwd-div-2 (a water district)
--   The third is LEFT ALONE on purpose (Chris Andrews, 2026-12-05): the fresh answer is the X-CA-SPD special-district
--   defect (plan step 8), and writing it would make that profile worse.
--
-- WHAT
--   For each Connected profile whose fresh council differs from the stored one AND whose fresh council is not an
--   X-CA-SPD special district, write the fresh city_council_geo_id and city_council_district_name. Nothing else.
--   inform.account_jurisdictions (basic accounts) is not touched: it stores districts, not a point, so it cannot be
--   re-resolved, and 0 of its rows hold any geo_id these fixes changed.
--
-- OLD VALUES
--   The two pairs above, first and second line. Member ids are deliberately NOT written into the repo. To reverse:
--   UPDATE connect.connected_profiles SET city_council_geo_id = '1809711512', city_council_district_name = 'District 1'
--    WHERE city_council_geo_id = '1809700013';  and  ... SET city_council_geo_id = NULL, city_council_district_name = NULL
--    WHERE city_council_geo_id = 'sf-supervisor-district-9';  The pre-check asserts each new geo_id is held by no other
--   stored profile, so each reversal names exactly one row at apply time (later location updates can change that).
--
-- GATE
--   Pre: exactly 2 targets; each new geo_id carries exactly one LOCAL label (so the stored name is not a random pick)
--   and no other stored profile holds it; exactly 1 profile is skipped as a special district.
--   Post: both targets equal a fresh resolution; every other profile's stored council columns are byte-identical to
--   before; row count unchanged.
--   ⚠ The resolver RAISES for a member with no location on file, and Postgres evaluated it before the location filter
--   twice (a LATERAL in the snapshot; a predicate on the profile pushed below the join in the post-check). Both now
--   resolve from a temp table of filtered ids. Tamper controls, each watched failing on its own gate: special district
--   not excluded (target count 3), a wrong name written (post match), another profile touched (others), the new geo_id
--   pre-held by another profile (shared), a second LOCAL label on 1809700013 (single label).
--
-- IDEMPOTENT: a second run finds 0 targets and refuses (already applied).

BEGIN;

-- Filter first, resolve second: the resolver raises for a member with no location, and a LATERAL call was evaluated
-- before the WHERE (first dry run). A temp table fixes the order.
CREATE TEMP TABLE _ca0479_fresh ON COMMIT DROP AS
SELECT p.user_id, p.city_council_geo_id AS old_geo, p.city_council_district_name AS old_name,
       NULL::text AS new_geo, NULL::text AS new_name
  FROM connect.connected_profiles p
 WHERE p.encrypted_lat IS NOT NULL AND p.encrypted_lng IS NOT NULL AND p.location_consent = true;
UPDATE _ca0479_fresh f SET new_geo = r.j->>'city_council', new_name = r.j->>'city_council_name'
  FROM (SELECT user_id, connect.resolve_user_jurisdiction(user_id) AS j FROM _ca0479_fresh) r
 WHERE r.user_id = f.user_id;

CREATE TEMP TABLE _ca0479_target ON COMMIT DROP AS
SELECT * FROM _ca0479_fresh
 WHERE (old_geo IS DISTINCT FROM new_geo OR old_name IS DISTINCT FROM new_name)
   AND coalesce(new_geo, '') NOT LIKE 'ca-spd-%';

CREATE TEMP TABLE _ca0479_others ON COMMIT DROP AS
SELECT user_id, city_council_geo_id, city_council_district_name
  FROM connect.connected_profiles WHERE user_id NOT IN (SELECT user_id FROM _ca0479_target);

DO $$
DECLARE n_target int; n_skipped int; n_multi int; n_shared int;
BEGIN
  SELECT count(*) INTO n_target FROM _ca0479_target;
  IF n_target = 0 THEN RAISE EXCEPTION 'CA_0479: no stale stored council; already applied?'; END IF;
  IF n_target <> 2 THEN RAISE EXCEPTION 'CA_0479: expected 2 targets, found %; re-measure', n_target; END IF;
  SELECT count(*) INTO n_skipped FROM _ca0479_fresh
   WHERE (old_geo IS DISTINCT FROM new_geo OR old_name IS DISTINCT FROM new_name) AND new_geo LIKE 'ca-spd-%';
  IF n_skipped <> 1 THEN RAISE EXCEPTION 'CA_0479: expected 1 special-district profile left alone, found %', n_skipped; END IF;
  SELECT count(*) INTO n_multi FROM _ca0479_target t
   WHERE (SELECT count(DISTINCT d.label) FROM essentials.districts d WHERE d.district_type = 'LOCAL' AND d.geo_id = t.new_geo) <> 1;
  IF n_multi <> 0 THEN RAISE EXCEPTION 'CA_0479: % target(s) would store a council geo_id that does not carry exactly one label', n_multi; END IF;
  SELECT count(*) INTO n_shared FROM _ca0479_target t
   WHERE EXISTS (SELECT 1 FROM connect.connected_profiles p WHERE p.city_council_geo_id = t.new_geo AND p.user_id <> t.user_id);
  IF n_shared <> 0 THEN RAISE EXCEPTION 'CA_0479: % new geo_id(s) already held by another profile; header reversal would be ambiguous', n_shared; END IF;
END $$;

UPDATE connect.connected_profiles p
   SET city_council_geo_id = t.new_geo, city_council_district_name = t.new_name
  FROM _ca0479_target t
 WHERE p.user_id = t.user_id;

DO $$
DECLARE n_match int; n_others_changed int; n_rows int;
BEGIN
  -- Resolve the targets only. A predicate on p alone is pushed down to every profile, and the resolver raises for one
  -- with no location (second dry run), so the fresh answer is read from the target list first.
  CREATE TEMP TABLE _ca0479_after ON COMMIT DROP AS
  SELECT user_id, connect.resolve_user_jurisdiction(user_id) AS j FROM _ca0479_target;
  SELECT count(*) INTO n_match FROM _ca0479_after a JOIN connect.connected_profiles p USING (user_id)
   WHERE p.city_council_geo_id IS NOT DISTINCT FROM (a.j->>'city_council')
     AND p.city_council_district_name IS NOT DISTINCT FROM (a.j->>'city_council_name');
  IF n_match <> 2 THEN RAISE EXCEPTION 'CA_0479: only % of 2 targets now equal a fresh resolution', n_match; END IF;
  SELECT count(*) INTO n_others_changed FROM _ca0479_others o JOIN connect.connected_profiles p USING (user_id)
   WHERE (p.city_council_geo_id, p.city_council_district_name) IS DISTINCT FROM (o.city_council_geo_id, o.city_council_district_name);
  IF n_others_changed <> 0 THEN RAISE EXCEPTION 'CA_0479: % other profile(s) changed', n_others_changed; END IF;
  SELECT count(*) INTO n_rows FROM connect.connected_profiles;
  IF n_rows <> (SELECT count(*) FROM _ca0479_others) + 2 THEN RAISE EXCEPTION 'CA_0479: row count moved'; END IF;
  RAISE NOTICE 'CA_0479: 2 stored council values refreshed; 1 special-district profile left alone; % others unchanged',
    (SELECT count(*) FROM _ca0479_others);
END $$;

COMMIT;
