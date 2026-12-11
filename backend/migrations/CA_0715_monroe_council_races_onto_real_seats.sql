-- CA_0715_monroe_council_races_onto_real_seats.sql
--
-- Monroe County, Indiana: move the eight 2026 County Council races off four duplicate seat rows and onto the
-- seats the members actually hold, set those races' incumbent flags to match, then delete the duplicates (the
-- office rows, their district rows and their X-MCC-DIST boundaries). Part 1 of 3 (CA_0715, CA_0716, CA_0717);
-- plan: .planning/handoffs/handoff-2026-12-10-monroe-county-duplicates.md (workspace root).
--
-- WHY (measured 2026-12-10, read-only)
-- ------------------------------------
--   Monroe has two office rows per council district:
--     REAL       'Council - District N', chamber monroe-county-council, one dated office_terms row each (CA_0708),
--                district geo_id '181050000N', mtfcc X0001.            0 races.
--     DUPLICATE  'Monroe County Council District N', no chamber, no normalized_position_name, no term, not flagged,
--                district geo_id '18105-mcc-dN', mtfcc X-MCC-DIST.     2 races each (2026-05-05 primary, 2026-11-03 general).
--   Migration 1502 (2026-07-30) kept the duplicates as the "keepers" of a cartesian bug because the real seats were
--   not yet visible to it; CA_0124 then hung the general races on them. So every 2026 council race and its incumbent
--   never meet: all eight race_candidates rows say is_incumbent = false, and the seat pages show no race.
--   The duplicates are also the whole of two baselines, both measured on prod 2026-12-10:
--     - check:reachability DEAD_GEOGRAPHY in|COUNTY 4 = exactly the four 18105-mcc-dN districts (polygon, office,
--       no holder).
--     - essentials.offices_missing_terms: all four are in it, unflagged, inside the 235 baseline (251 / 16 / 235).
--
-- THE TWO BOUNDARY LAYERS ARE ONE MAP
-- -----------------------------------
--   X0001 '181050000N'   source monroe_county_arcgis_council_districts_2022, imported 2026-03-12. The real seats use it,
--                        and load-indiana-wayeo-council-boundaries.ts uses it as GATE 6's control (equal to the state
--                        WAYEO layer at 0.000%, CA_0217).
--   X-MCC-DIST           source monroe_county_gis (scripts/import-mcc-district-polygons.ts, phase 121), imported
--   '18105-mcc-dN'       2026-04-17.
--   Same area, same vertex count, ST_Equals after ST_SnapToGrid(1e-9), and ST_HausdorffDistance 7.1e-14 to 7.6e-14
--   degrees (float rounding between the two imports, far below a millimetre): the same geometry twice. Keep X0001.
--   The pre-flight re-measures this (< 1e-9 degrees, about 0.1 mm); nothing runs if any pair differs more.
--
-- WHAT A USER WILL SEE
-- --------------------
--   Address search: no change (the same polygons still resolve the same four members; the duplicates had no holder).
--   Seat and member pages: each member's 2026 primary and general race now sit on their own seat, marked incumbent.
--
-- WHAT IT WRITES
-- --------------
--   UPDATE essentials.races            8 rows   office_id duplicate -> real (ids in the plan table below)
--   UPDATE essentials.race_candidates  8 rows   is_incumbent false -> true (Iversen, Wiltz, Hawk, Crossley x 2 dates)
--   DELETE essentials.offices          4 rows   the duplicates
--   DELETE essentials.districts        4 rows   their districts (no inbound FK: deleted explicitly, gated on end state)
--   DELETE essentials.geofence_boundaries 4 rows  X-MCC-DIST; bumps geofence_version once (CC_0511)
--   Nothing else references them: of the 6 foreign keys into offices only races holds a row (8); a scan of every
--   district_id / office_id / geo_id column in the database found only the rows above (2026-12-10).
--
-- 🔴 PRIOR VALUES (all read 2026-12-10)
--   races.office_id:
--     bf3e2d8f-171a-4873-9377-fdb6a57d9275  ea72075a-fc57-4e68-ad68-acc5061e79f6  89227923-28e3-4808-bf2a-d1fe3bb87d97 (D1)
--     8afafa50-c574-489c-b68a-534a9fd85155  84c1c221-c90a-4324-be0d-9d5fe33146b9  7aab5c7f-e76e-4b0a-8762-d4c3c66227b7 (D2)
--     ced71487-832c-459d-888b-aed9f7af03d8  8b8f4edf-3edb-4086-aa95-b52d4b665726  baddfa3d-b890-4f27-b224-0a87db91173e (D3)
--     12c42223-c3c8-440d-9395-53da0278d6e7  a60caff6-b676-4d3c-802d-5dcc3f9e7002  1c986210-78ab-4c68-a3ba-4264fc7b7250 (D4)
--   race_candidates.is_incumbent: false on all eight rows in the race_candidate column of the plan.
--   Deleted offices (title 'Monroe County Council District N', is_vacant false, chamber_id NULL) and districts:
--     D1 office 89227923-28e3-4808-bf2a-d1fe3bb87d97  district 3ea29c47-9a47-4900-abc3-e3ecd8a15d66  geo_id 18105-mcc-d1
--     D2 office 7aab5c7f-e76e-4b0a-8762-d4c3c66227b7  district 90ade4d8-8559-4bca-a040-994db31a8d76  geo_id 18105-mcc-d2
--     D3 office baddfa3d-b890-4f27-b224-0a87db91173e  district eab37744-bb99-43de-9bcb-ceddb717345b  geo_id 18105-mcc-d3
--     D4 office 1c986210-78ab-4c68-a3ba-4264fc7b7250  district 2da756ce-976a-458d-bf1f-56fa6b5225fa  geo_id 18105-mcc-d4
--   Deleted boundaries: geo_id 18105-mcc-d1..d4, mtfcc X-MCC-DIST, source monroe_county_gis; geometry identical to
--   X0001 1810500001..04, which stay. Re-create from that geometry if ever needed.
--
-- INCUMBENCY
-- ----------
-- @incumbency-decision: no-effect — this file writes no office_terms row. Moving the races DOES change the answer
--   for their candidates, so it is gated anyway: the eight flags are set here, and the post-verify asserts every
--   candidate of the eight races agrees with office_terms (reconcile-incumbency.mjs's own expression).
--   Source for "incumbent on both 2026 dates": the CA_0708 terms, read 2026-12-10, all open-ended —
--   Iversen from 2019-11-14, Wiltz from 2019-01-01, Hawk from 1999-01-01, Crossley from 2021-12-19.
--
-- DRIFT BASELINE (docs/agent-rules/occupancy.md § Writing)
-- ---------------------------------------------------------
--   The four leave offices_missing_terms because their seat is resolved — they were second rows for four seated
--   seats, the CC_0296 case — not because a row was hidden or flagged. Gated on the delta: unflagged falls by exactly
--   4 and nothing else in the view changes. Lower the documented baseline 235 -> 231 in the same PR.
--
-- AFTER APPLYING (from backend/)
--   1. Warm the overlap store (CC_0511):
--        npx tsx --env-file=.env -e "import('./src/lib/geoOverlapWarm.ts').then(m=>m.warmGeoOverlapPairs()).then(r=>{console.log(r);process.exit(0)})"
--      (⚠ the top-level-await form in CC_0524's header fails under tsx -e: "Top-level await is currently not supported
--      with the cjs output format", and it does not load .env.)
--   2. node scripts/check-address-reachability.mjs --verbose  -> DEAD_GEOGRAPHY in|COUNTY gone; REMOVE that bucket
--      from data/address-reachability-baseline.json (removed, not lowered) with a dated _comment line.
--   3. Baseline 235 -> 231 in docs/agent-rules/occupancy.md and backend/migrations/CLAUDE.md.
--
-- STATUS: APPLIED to prod 2026-12-10 (operator approval: Chris Andrews): UPDATE 8 + 8, DELETE 4 + 4 + 4, every gate
--   passed. Read back: 8 races on Council - District 1..4 (X0001), flags true; 0 '18105-mcc%' boundaries; drift
--   251 / 16 / 235 -> 247 / 16 / 231. Overlap store warmed at geofence_version 37 (computed 53, failed 0).
--   check:reachability DEAD_GEOGRAPHY 4 -> 0; check:incumbency drift 0.
--   Dry run 2026-12-10: UPDATE 8 + 8, DELETE 4 + 4 + 4, every gate passed, unflagged 235 -> 231,
--   geofence_version 36 -> 37, ROLLED BACK. Tamper controls (one change each, each fired its own gate, all rolled back):
--   dup title -> pre (a); holder not the planned member -> pre (b); geometry tolerance 1e-15 -> pre (c);
--   one flag pre-set true -> pre (d); boundaries not deleted -> post (1); one race moved to the at-large seat -> post (2);
--   flags left false -> post (3); an unrelated office flagged vacant -> post (4); the real D1 district deleted -> post (5).
-- Apply with: node scripts/apply-migration-file.mjs migrations/CA_0715_monroe_council_races_onto_real_seats.sql
-- ROLLBACK: re-insert the 4 boundaries (copy geometry from the X0001 rows, mtfcc X-MCC-DIST, source monroe_county_gis),
--   the 4 districts and 4 offices with the ids above, point the 8 races back, set the 8 flags back to false.
-- IDEMPOTENT: every write is guarded on its pre-image; a re-run after apply matches nothing and the pre-flight
--   recognises the applied state.

BEGIN;

CREATE TEMP TABLE ca0715_seat (n int PRIMARY KEY, dup_office uuid NOT NULL, dup_district uuid NOT NULL, dup_geo text NOT NULL,
  real_office uuid NOT NULL, real_geo text NOT NULL, holder uuid NOT NULL) ON COMMIT DROP;
INSERT INTO ca0715_seat VALUES
  (1, '89227923-28e3-4808-bf2a-d1fe3bb87d97', '3ea29c47-9a47-4900-abc3-e3ecd8a15d66', '18105-mcc-d1', 'fea5f0fa-11f8-41ab-93b5-2ddd5391624d', '1810500001', '10c70231-d5a0-48c3-ac29-1480b2eaa6db'),
  (2, '7aab5c7f-e76e-4b0a-8762-d4c3c66227b7', '90ade4d8-8559-4bca-a040-994db31a8d76', '18105-mcc-d2', '6f974e36-6168-4f9a-9d45-f0035f6eadfc', '1810500002', '73855d5c-f1f3-4701-90af-997d26fbe0df'),
  (3, 'baddfa3d-b890-4f27-b224-0a87db91173e', 'eab37744-bb99-43de-9bcb-ceddb717345b', '18105-mcc-d3', 'b71fbb04-df8b-45c9-b3ee-ea9e2be25055', '1810500003', '78ab8148-5919-46b1-8de3-74d9467c3357'),
  (4, '1c986210-78ab-4c68-a3ba-4264fc7b7250', '2da756ce-976a-458d-bf1f-56fa6b5225fa', '18105-mcc-d4', '12d08f5d-d94b-4884-b7ef-beffd23c95ea', '1810500004', '30753c4d-e145-417f-8448-c2192e010a14');

CREATE TEMP TABLE ca0715_race (race_id uuid PRIMARY KEY, n int NOT NULL, race_candidate uuid NOT NULL) ON COMMIT DROP;
INSERT INTO ca0715_race VALUES
  ('bf3e2d8f-171a-4873-9377-fdb6a57d9275', 1, 'a0ba0683-07dd-4615-9fc2-3e3395599f52'),
  ('ea72075a-fc57-4e68-ad68-acc5061e79f6', 1, '6105da26-0349-4b08-b999-2c3759b0b1c2'),
  ('8afafa50-c574-489c-b68a-534a9fd85155', 2, '65173330-5977-414f-9234-94636d4f55da'),
  ('84c1c221-c90a-4324-be0d-9d5fe33146b9', 2, '667b5823-0f2f-438f-9106-01728a430027'),
  ('ced71487-832c-459d-888b-aed9f7af03d8', 3, '82e8708c-0297-495a-851e-256e58753041'),
  ('8b8f4edf-3edb-4086-aa95-b52d4b665726', 3, 'c126cf5c-5721-47fb-b360-ca71bebe8971'),
  ('12c42223-c3c8-440d-9395-53da0278d6e7', 4, '9562748b-34b5-413d-b289-a1886b7e832e'),
  ('a60caff6-b676-4d3c-802d-5dcc3f9e7002', 4, 'f02c4c1b-e9d0-4a3c-b34d-101e8549ec77');

-- Before-image of the drift view, for the delta gate.
CREATE TEMP TABLE ca0715_missing_before ON COMMIT DROP AS
SELECT m.office_id, o.is_vacant FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;

-- ── pre-flight ────────────────────────────────────────────────────────────────────────────────
DO $$
DECLARE n int; v_dups int;
BEGIN
  SELECT count(*) INTO v_dups FROM essentials.offices o JOIN ca0715_seat s ON s.dup_office = o.id;
  IF v_dups = 0 THEN
    RAISE NOTICE 'CA_0715: duplicates already gone — checking the applied state only';
    SELECT count(*) INTO n FROM essentials.races r JOIN ca0715_race p ON p.race_id = r.id JOIN ca0715_seat s ON s.n = p.n
     WHERE r.office_id = s.real_office;
    IF n <> 8 THEN RAISE EXCEPTION 'CA_0715 pre: duplicates gone but only % of 8 races on the real seats — partial state', n; END IF;
    RETURN;
  END IF;
  IF v_dups <> 4 THEN RAISE EXCEPTION 'CA_0715 pre: % of 4 duplicate offices present — partial state', v_dups; END IF;

  -- (a) each duplicate is the termless, chamberless, unflagged row on its own one-office X-MCC-DIST district
  SELECT count(*) INTO n FROM ca0715_seat s
    JOIN essentials.offices o   ON o.id = s.dup_office
    JOIN essentials.districts d ON d.id = o.district_id
   WHERE d.id = s.dup_district AND d.geo_id = s.dup_geo AND d.mtfcc = 'X-MCC-DIST'
     AND o.title = 'Monroe County Council District ' || s.n
     AND o.chamber_id IS NULL AND NOT o.is_vacant
     AND NOT EXISTS (SELECT 1 FROM essentials.office_terms t WHERE t.office_id = o.id)
     AND NOT EXISTS (SELECT 1 FROM essentials.politicians p WHERE p.office_id = o.id)
     AND (SELECT count(*) FROM essentials.offices o2 WHERE o2.district_id = d.id) = 1
     AND (SELECT count(*) FROM essentials.races r WHERE r.office_id = o.id) = 2;
  IF n <> 4 THEN RAISE EXCEPTION 'CA_0715 pre (a): % of 4 duplicates in the expected shape', n; END IF;

  -- (b) each real seat is on its X0001 district, in the council chamber, held today by the planned member, no race yet
  SELECT count(*) INTO n FROM ca0715_seat s
    JOIN essentials.offices o   ON o.id = s.real_office
    JOIN essentials.districts d ON d.id = o.district_id
    JOIN essentials.chambers c  ON c.id = o.chamber_id
   WHERE d.geo_id = s.real_geo AND d.mtfcc = 'X0001'
     AND o.title = 'Council - District ' || s.n
     AND EXISTS (SELECT 1 FROM essentials.office_current_holder h WHERE h.office_id = o.id AND h.politician_id = s.holder)
     AND NOT EXISTS (SELECT 1 FROM essentials.races r WHERE r.office_id = o.id);
  IF n <> 4 THEN RAISE EXCEPTION 'CA_0715 pre (b): % of 4 real seats in the expected shape', n; END IF;

  -- (c) the two boundaries of each pair are the same geometry (one row each)
  SELECT count(*) INTO n FROM ca0715_seat s
    JOIN essentials.geofence_boundaries a ON a.geo_id = s.real_geo AND a.mtfcc = 'X0001'
    JOIN essentials.geofence_boundaries b ON b.geo_id = s.dup_geo  AND b.mtfcc = 'X-MCC-DIST'
   WHERE ST_HausdorffDistance(a.geometry, b.geometry) < 1e-9   -- measured 7.1e-14..7.6e-14 deg: float rounding
     AND (SELECT count(*) FROM essentials.geofence_boundaries g WHERE g.geo_id = s.dup_geo) = 1;
  IF n <> 4 THEN RAISE EXCEPTION 'CA_0715 pre (c): % of 4 X-MCC-DIST boundaries are identical to their X0001 twin', n; END IF;

  -- (d) the eight races are the duplicates' races, one candidate each, the planned member, flag false
  SELECT count(*) INTO n FROM ca0715_race p
    JOIN ca0715_seat s ON s.n = p.n
    JOIN essentials.races r ON r.id = p.race_id AND r.office_id = s.dup_office
    JOIN essentials.race_candidates rc ON rc.id = p.race_candidate AND rc.race_id = r.id
   WHERE rc.politician_id = s.holder AND rc.is_incumbent = false
     AND (SELECT count(*) FROM essentials.race_candidates x WHERE x.race_id = r.id) = 1;
  IF n <> 8 THEN RAISE EXCEPTION 'CA_0715 pre (d): % of 8 races/candidates in the expected shape', n; END IF;

  -- (e) races_election_office_party_uniq (election, office, party) cannot clash: (b) asserts the real seat has no race.
  -- (f) offices_missing_terms membership is implied by (a) (termless); post (4) gates the delta on the view itself.
END $$;

-- ── writes ────────────────────────────────────────────────────────────────────────────────────
UPDATE essentials.races r
   SET office_id = s.real_office, updated_at = now()
  FROM ca0715_race p JOIN ca0715_seat s ON s.n = p.n
 WHERE r.id = p.race_id AND r.office_id = s.dup_office;

UPDATE essentials.race_candidates rc
   SET is_incumbent = true, updated_at = now()
  FROM ca0715_race p
 WHERE rc.id = p.race_candidate AND rc.is_incumbent = false;

DELETE FROM essentials.offices o USING ca0715_seat s
 WHERE o.id = s.dup_office
   AND NOT EXISTS (SELECT 1 FROM essentials.races r WHERE r.office_id = o.id)
   AND NOT EXISTS (SELECT 1 FROM essentials.office_terms t WHERE t.office_id = o.id);

DELETE FROM essentials.districts d USING ca0715_seat s
 WHERE d.id = s.dup_district
   AND NOT EXISTS (SELECT 1 FROM essentials.offices o WHERE o.district_id = d.id);

DELETE FROM essentials.geofence_boundaries g USING ca0715_seat s
 WHERE g.geo_id = s.dup_geo AND g.mtfcc = 'X-MCC-DIST'
   AND NOT EXISTS (SELECT 1 FROM essentials.districts d WHERE d.geo_id = g.geo_id);

-- ── post-verify (END STATE) ───────────────────────────────────────────────────────────────────
DO $$
DECLARE n int; v_unf_before int; v_unf_after int; v_flag_before int; v_flag_after int;
BEGIN
  -- (1) duplicates gone, all three kinds
  SELECT (SELECT count(*) FROM essentials.offices o JOIN ca0715_seat s ON s.dup_office = o.id)
       + (SELECT count(*) FROM essentials.districts d JOIN ca0715_seat s ON s.dup_district = d.id OR d.geo_id = s.dup_geo)
       + (SELECT count(*) FROM essentials.geofence_boundaries g WHERE g.mtfcc = 'X-MCC-DIST' OR g.geo_id LIKE '18105-mcc-d%')
    INTO n;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0715 post (1): % duplicate office/district/boundary rows remain', n; END IF;

  -- (2) each real seat now carries exactly its two races, and the X0001 boundary it stands on is still there
  SELECT count(*) INTO n FROM ca0715_seat s
   WHERE (SELECT count(*) FROM essentials.races r JOIN ca0715_race p ON p.race_id = r.id AND p.n = s.n
           WHERE r.office_id = s.real_office) = 2
     AND (SELECT count(*) FROM essentials.races r WHERE r.office_id = s.real_office) = 2
     AND EXISTS (SELECT 1 FROM essentials.geofence_boundaries g WHERE g.geo_id = s.real_geo AND g.mtfcc = 'X0001');
  IF n <> 4 THEN RAISE EXCEPTION 'CA_0715 post (2): % of 4 real seats carry their two races on an intact X0001 boundary', n; END IF;

  -- (3) incumbency: every candidate of the eight races agrees with office_terms, and the eight are true
  --     (expected = reconcile-incumbency.mjs computeIncumbencyDrift's expression)
  SELECT count(*) INTO n
    FROM essentials.race_candidates rc
    JOIN essentials.races     r  ON r.id  = rc.race_id
    JOIN essentials.offices   ro ON ro.id = r.office_id
    JOIN essentials.elections e  ON e.id  = r.election_id
   WHERE r.id IN (SELECT race_id FROM ca0715_race)
     AND rc.is_incumbent IS DISTINCT FROM EXISTS (
           SELECT 1 FROM essentials.office_terms t
             JOIN essentials.offices xo ON xo.id = t.office_id
            WHERE t.politician_id = rc.politician_id
              AND (t.office_id = r.office_id
                   OR (r.seats > 1 AND ro.chamber_id IS NOT NULL AND xo.chamber_id = ro.chamber_id))
              AND (t.term_start IS NULL OR t.term_start <= e.election_date)
              AND (t.term_end   IS NULL OR t.term_end   >= e.election_date));
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0715 post (3): % candidate rows of the eight races disagree with office_terms', n; END IF;
  SELECT count(*) INTO n FROM essentials.race_candidates rc JOIN ca0715_race p ON p.race_candidate = rc.id WHERE rc.is_incumbent;
  IF n <> 8 THEN RAISE EXCEPTION 'CA_0715 post (3b): % of 8 candidate rows flagged incumbent', n; END IF;

  -- (4) drift delta: unflagged falls by exactly the four duplicates; nothing else enters or leaves the view
  SELECT count(*) FILTER (WHERE NOT is_vacant), count(*) FILTER (WHERE is_vacant) INTO v_unf_before, v_flag_before FROM ca0715_missing_before;
  SELECT count(*) FILTER (WHERE NOT o.is_vacant), count(*) FILTER (WHERE o.is_vacant) INTO v_unf_after, v_flag_after
    FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;
  IF v_unf_after <> v_unf_before - 4 OR v_flag_after <> v_flag_before THEN
    RAISE EXCEPTION 'CA_0715 post (4): unflagged % -> % (expected -4), flagged % -> % (expected unchanged)',
      v_unf_before, v_unf_after, v_flag_before, v_flag_after;
  END IF;
  SELECT count(*) INTO n FROM (
    (SELECT office_id FROM ca0715_missing_before EXCEPT SELECT dup_office FROM ca0715_seat)
    EXCEPT SELECT office_id FROM essentials.offices_missing_terms) x;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0715 post (4b): % offices other than the duplicates left offices_missing_terms', n; END IF;

  -- (5) offices.district_id has no FK: nothing orphaned
  SELECT count(*) INTO n FROM essentials.offices o
   WHERE o.district_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM essentials.districts d WHERE d.id = o.district_id);
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0715 post (5): % offices orphaned', n; END IF;

  RAISE NOTICE 'CA_0715 OK: 8 races on the real seats, 8 incumbent flags set, 4 duplicate offices/districts/boundaries deleted; unflagged drift % -> %',
    v_unf_before, v_unf_after;
END $$;

COMMIT;
