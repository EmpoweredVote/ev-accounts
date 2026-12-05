-- CA_0472 — delete Cambridge's two legacy district rows (state '25', no mtfcc, no offices).
-- Created 2026-12-04 with Chris Andrews. Steward slot CA_0472. Step 7 of the council-label plan agreed 2026-12-04
-- (guard: backend/scripts/check-council-label-ambiguity.mjs, defects list backend/data/council-label-defects.json).
--
-- WHY
--   connect.resolve_jurisdiction_at_point picks a member's city council with ORDER BY ..., d.geo_id LIMIT 1 over LOCAL
--   districts. Cambridge's geo_id 2511000 carries two LOCAL labels: 'Cambridge' (the real row, G4110/MA, all 10 council
--   offices) and 'At-Large' (a legacy row with state '25' and no mtfcc). Measured 2026-12-04: six resolutions of the
--   same interior point of Cambridge named the council 'At-Large' five times and 'Cambridge' once.
--   Both legacy rows date from before migration 167, which created the G4110/MA row and moved every Cambridge office
--   onto it because the legacy rows (mtfcc empty, state '25') never matched the geofence. Migration 576 later split the
--   School Committee onto its own SCHOOL row. The two legacy rows were left behind, empty.
--   body-completeness-baseline.json already carries them as '25|LOCAL' 1 and '25|SCHOOL' 1 and says: "Fixing those two
--   rows should REMOVE both buckets, not lower them." This file does that, in the same PR.
--
-- MEASURED 2026-12-04, before this migration
--   - geo_id 2511000 holds four rows: Cambridge (LOCAL, G4110, MA, 10 offices, 10 seated), Cambridge School District
--     (SCHOOL, G4110, MA, 7 offices, 7 seated), and the two below (0 offices each).
--   - 0 references to either row from essentials.offices, the three _retired_ca02xx_offices tables,
--     essentials.district_seat_group, essentials.districts.district_id or inform.politicians.district_id.
--     essentials.districts has no inbound foreign key.
--   - 0 Connected profiles and 0 basic accounts store 2511000 as their city council.
--   - The resolver returns school_district NULL in Cambridge, so the SCHOOL row reaches no member; it goes because it is
--     the same dead load and the baseline note names it.
--
-- WHAT
--   DELETE the two rows by id. Nothing else changes.
--
-- OLD VALUES (each deleted row, whole, as row_to_json). To reverse exactly:
--   INSERT INTO essentials.districts SELECT * FROM json_populate_record(NULL::essentials.districts, '<one line below>');
--   {"id":"45278242-e318-4628-8de2-a8e06d3b612e","external_id":null,"ocd_id":null,"label":"At-Large","district_type":"LOCAL","district_id":null,"subtype":null,"state":"25","city":null,"num_officials":null,"valid_from":null,"valid_to":null,"last_update_date":null,"mtfcc":null,"geo_id":"2511000","is_judicial":null,"has_unknown_boundaries":null,"retention":null,"tiger_geoid":null,"government_id":null,"population":null,"population_source_year":null,"official_web_url":null,"census_unit_id":null,"representation_basis":"residency"}
--   {"id":"67d9775b-1034-4d0b-bdd6-14ebe6c94606","external_id":null,"ocd_id":null,"label":"Cambridge School Committee","district_type":"SCHOOL","district_id":null,"subtype":null,"state":"25","city":null,"num_officials":null,"valid_from":null,"valid_to":null,"last_update_date":null,"mtfcc":null,"geo_id":"2511000","is_judicial":null,"has_unknown_boundaries":null,"retention":null,"tiger_geoid":null,"government_id":null,"population":null,"population_source_year":null,"official_web_url":null,"census_unit_id":null,"representation_basis":"residency"}
--
-- GATE
--   Pre: refuse unless both rows exist with exactly this shape, are unreferenced, and the two real rows hold their offices.
--   Post: both rows are gone; 2511000 carries exactly one LOCAL label ('Cambridge') and one SCHOOL label; the real rows
--   still hold 10 and 7 offices; an interior point of Cambridge resolves city_council 2511000 named 'Cambridge'; and
--   every Connected profile resolves the same as before (city_council_name may differ only where its geo_id still
--   carries several LOCAL labels, the known LIMIT 1 instability on geo_ids this file does not touch).
--   🔴 THE LABEL GATE IS THE ONLY GATE THAT SEES THIS DEFECT. The first draft called the resolver 5 times at the
--   Cambridge point and required 'Cambridge' 5 of 5. Tamper T3 (At-Large row left in place, survivor and label gates
--   off) PASSED it: inside one transaction the resolver returns the same answer every call, so 5 calls are one sample,
--   and that sample happened to be 'Cambridge'. The point check is kept as one call that proves no other layer takes
--   Cambridge's council slot; it cannot prove the slot is unambiguous. T3 re-run with only the survivor gate off fails
--   on the label gate.
--   Tamper controls, each watched failing: a politician pointing at the At-Large row (pre-check), the At-Large row left
--   undeleted (survivor gate), the same with the survivor gate off (label gate), a member's single-label council row
--   deleted (profile gate, named 'city_council 180586000006 -> 1805860').
--
-- IDEMPOTENT: a second run finds 0 rows and the pre-check refuses with a clear message (already applied).

BEGIN;

CREATE TEMP TABLE _ca0472_target ON COMMIT DROP AS
SELECT d.id, d.geo_id, d.label, d.district_type
  FROM essentials.districts d
 WHERE d.id IN ('45278242-e318-4628-8de2-a8e06d3b612e', '67d9775b-1034-4d0b-bdd6-14ebe6c94606');

CREATE TEMP TABLE _ca0472_before ON COMMIT DROP AS
SELECT user_id, connect.resolve_user_jurisdiction(user_id) AS j
  FROM connect.connected_profiles
 WHERE encrypted_lat IS NOT NULL AND encrypted_lng IS NOT NULL AND location_consent = true;

CREATE TEMP TABLE _ca0472_point ON COMMIT DROP AS
SELECT public.ST_Y(public.ST_PointOnSurface(gb.geometry)) AS lat,
       public.ST_X(public.ST_PointOnSurface(gb.geometry)) AS lng
  FROM essentials.geofence_boundaries gb
 WHERE gb.mtfcc = 'G4110' AND gb.geo_id = '2511000';

-- Pre-check.
DO $$
DECLARE
  n_target int; n_shape int; n_offices int; n_retired int; n_dsg int; n_dd int; n_pols int; n_stored int;
  n_council_offices int; n_school_offices int; n_point int;
BEGIN
  SELECT count(*) INTO n_target FROM _ca0472_target;
  IF n_target = 0 THEN RAISE EXCEPTION 'CA_0472: no target rows; already applied?'; END IF;
  IF n_target <> 2 THEN RAISE EXCEPTION 'CA_0472: expected 2 target rows, found %', n_target; END IF;

  SELECT count(*) INTO n_shape FROM essentials.districts d JOIN _ca0472_target t ON t.id = d.id
   WHERE d.geo_id = '2511000' AND d.state = '25' AND d.mtfcc IS NULL
     AND ((d.label = 'At-Large' AND d.district_type = 'LOCAL')
       OR (d.label = 'Cambridge School Committee' AND d.district_type = 'SCHOOL'));
  IF n_shape <> 2 THEN RAISE EXCEPTION 'CA_0472: only % of 2 target rows have the measured shape; re-measure', n_shape; END IF;

  SELECT count(*) INTO n_offices FROM essentials.offices o JOIN _ca0472_target t ON t.id = o.district_id;
  SELECT (SELECT count(*) FROM essentials._retired_ca0206_offices o JOIN _ca0472_target t ON t.id = o.district_id)
       + (SELECT count(*) FROM essentials._retired_ca0286_offices o JOIN _ca0472_target t ON t.id = o.district_id)
       + (SELECT count(*) FROM essentials._retired_ca0287_offices o JOIN _ca0472_target t ON t.id = o.district_id)
    INTO n_retired;
  SELECT count(*) INTO n_dsg FROM essentials.district_seat_group g JOIN _ca0472_target t ON t.id = g.district_id;
  SELECT count(*) INTO n_dd FROM essentials.districts d JOIN _ca0472_target t ON d.district_id = t.id::text;
  SELECT count(*) INTO n_pols FROM inform.politicians p JOIN _ca0472_target t ON p.district_id = t.id::text;
  SELECT (SELECT count(*) FROM connect.connected_profiles WHERE city_council_geo_id = '2511000')
       + (SELECT count(*) FROM inform.account_jurisdictions WHERE city_council_geo_id = '2511000')
    INTO n_stored;
  IF n_offices + n_retired + n_dsg + n_dd + n_pols + n_stored <> 0 THEN
    RAISE EXCEPTION 'CA_0472: target rows are referenced (offices %, retired %, seat groups %, districts %, politicians %, stored profiles %)',
      n_offices, n_retired, n_dsg, n_dd, n_pols, n_stored;
  END IF;

  SELECT count(*) INTO n_council_offices FROM essentials.offices o JOIN essentials.districts d ON d.id = o.district_id
   WHERE d.geo_id = '2511000' AND d.mtfcc = 'G4110' AND d.state = 'MA' AND d.district_type = 'LOCAL' AND d.label = 'Cambridge';
  SELECT count(*) INTO n_school_offices FROM essentials.offices o JOIN essentials.districts d ON d.id = o.district_id
   WHERE d.geo_id = '2511000' AND d.mtfcc = 'G4110' AND d.state = 'MA' AND d.district_type = 'SCHOOL';
  IF n_council_offices <> 10 OR n_school_offices <> 7 THEN
    RAISE EXCEPTION 'CA_0472: real rows hold % council and % school offices, expected 10 and 7', n_council_offices, n_school_offices;
  END IF;

  SELECT count(*) INTO n_point FROM _ca0472_point;
  IF n_point <> 1 THEN RAISE EXCEPTION 'CA_0472: expected 1 Cambridge G4110 boundary, found %', n_point; END IF;
END $$;

DELETE FROM essentials.districts d USING _ca0472_target t WHERE d.id = t.id;

-- Post-verify.
DO $$
DECLARE
  n_left int; local_labels text[]; school_labels text[]; n_council_offices int; n_school_offices int;
  n_checked int; n_changed int; j jsonb;
BEGIN
  SELECT count(*) INTO n_left FROM essentials.districts d JOIN _ca0472_target t ON t.id = d.id;
  IF n_left <> 0 THEN RAISE EXCEPTION 'CA_0472: % target row(s) survived the delete', n_left; END IF;

  SELECT array_agg(DISTINCT label) INTO local_labels FROM essentials.districts WHERE geo_id = '2511000' AND district_type = 'LOCAL';
  IF local_labels IS DISTINCT FROM ARRAY['Cambridge'] THEN
    RAISE EXCEPTION 'CA_0472: 2511000 LOCAL labels are %, expected {Cambridge}', local_labels;
  END IF;
  SELECT array_agg(DISTINCT label) INTO school_labels FROM essentials.districts WHERE geo_id = '2511000' AND district_type = 'SCHOOL';
  IF school_labels IS DISTINCT FROM ARRAY['Cambridge School District'] THEN
    RAISE EXCEPTION 'CA_0472: 2511000 SCHOOL labels are %, expected {Cambridge School District}', school_labels;
  END IF;

  SELECT count(*) INTO n_council_offices FROM essentials.offices o JOIN essentials.districts d ON d.id = o.district_id
   WHERE d.geo_id = '2511000' AND d.district_type = 'LOCAL';
  SELECT count(*) INTO n_school_offices FROM essentials.offices o JOIN essentials.districts d ON d.id = o.district_id
   WHERE d.geo_id = '2511000' AND d.district_type = 'SCHOOL';
  IF n_council_offices <> 10 OR n_school_offices <> 7 THEN
    RAISE EXCEPTION 'CA_0472: after delete % council and % school offices, expected 10 and 7', n_council_offices, n_school_offices;
  END IF;

  -- One call: proves no other layer takes Cambridge's council slot. Repeat calls in one transaction are not new
  -- samples (see GATE), so the label gate above, not this, is what proves the name can no longer change.
  SELECT connect.resolve_jurisdiction_at_point(p.lat, p.lng) INTO j FROM _ca0472_point p;
  IF j->>'city_council' IS DISTINCT FROM '2511000' OR j->>'city_council_name' IS DISTINCT FROM 'Cambridge' THEN
    RAISE EXCEPTION 'CA_0472: Cambridge interior point resolves its council to % %', j->>'city_council', j->>'city_council_name';
  END IF;

  SELECT count(*),
         count(*) FILTER (WHERE (b.j - 'city_council_name') IS DISTINCT FROM (connect.resolve_user_jurisdiction(b.user_id) - 'city_council_name')
                             OR ((SELECT count(DISTINCT d.label) FROM essentials.districts d
                                   WHERE d.district_type = 'LOCAL' AND d.geo_id = b.j->>'city_council') <= 1
                                 AND b.j->>'city_council_name' IS DISTINCT FROM connect.resolve_user_jurisdiction(b.user_id)->>'city_council_name'))
    INTO n_checked, n_changed
    FROM _ca0472_before b;
  IF n_checked = 0 THEN RAISE EXCEPTION 'CA_0472: gate examined no profiles'; END IF;
  IF n_changed <> 0 THEN
    RAISE EXCEPTION 'CA_0472: % of % profiles resolve differently after the delete: %', n_changed, n_checked,
      (SELECT string_agg(DISTINCT k || ' ' || coalesce(b.j->>k, 'NULL') || ' -> ' ||
                         coalesce(connect.resolve_user_jurisdiction(b.user_id)->>k, 'NULL'), '; ')
         FROM _ca0472_before b, jsonb_object_keys(b.j) k
        WHERE b.j->>k IS DISTINCT FROM connect.resolve_user_jurisdiction(b.user_id)->>k);
  END IF;

  RAISE NOTICE 'CA_0472: 2 rows deleted; Cambridge resolves to ''Cambridge''; % profiles unchanged', n_checked;
END $$;

COMMIT;
