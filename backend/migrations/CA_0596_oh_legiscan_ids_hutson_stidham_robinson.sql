-- CA_0596_oh_legiscan_ids_hutson_stidham_robinson.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08 (night-38-rest).
-- APPLIED to prod 2026-12-08 under Chris's blanket overnight permission (apply-migration-file.mjs; 2 manual rows, 1 upgrade).
-- Then filled from disk (legiscan-member-fill.ts --from-disk, LEGISCAN_API_KEY blanked, no LegiScan query): votes 2190
-- 0 -> 120 (Hutson 58, Stidham 62; cosponsor rows offered 15; sponsors filled 1). Dry run = disk count exactly; read back by
-- session_id + politician_id = the vote files. Robinson already held all 383 of his 2190 votes (= the vote file); control
-- 10994, linked and untouched, 317 before and after.
-- Inserts 2 rows and upgrades 1. OLD VALUES of the upgraded row (essentials.legislative_politician_id_map
-- id 926a059b-761e-40f5-82b5-9debb6b4801a, politician dba42b9c-10a8-4c4c-9c44-8e02c1ce9eab Phillip M. Robinson, Jr.,
-- legiscan 20327): match_method 'name', source 'legiscan-state-people', verified_at 2026-11-08T14:07:36.372Z.
-- Rollback:
--   DELETE FROM essentials.legislative_politician_id_map WHERE id_type = 'legiscan' AND id_value IN ('26685', '26730')
--     AND source LIKE '%(CA_0596)';
--   UPDATE essentials.legislative_politician_id_map SET match_method = 'name', source = 'legiscan-state-people',
--     verified_at = '2026-11-08T14:07:36.372Z' WHERE id = '926a059b-761e-40f5-82b5-9debb6b4801a';
--
-- =============================================================================
-- CA_0596: LegiScan ids for Ohio Reps Sean Hutson (HD-66) and Caleb Stidham (HD-89), linked by hand (manual);
--          Phillip M. Robinson, Jr. (HD-19): name row upgraded to seat
-- =============================================================================
-- WHY: bill-history task 38. Hutson and Stidham are the 2 of 131 sitting Ohio legislators with no LegiScan id. Both were
-- appointed by House resolution (Hutson 2026-09-30 after Sharon Ray, H.R. 544; Stidham 2026-11-10 after D.J.
-- Swearingen, H.R. 563). LegiScan's 2025-2026 people file (2190) lists them (26685 "Sean Hutson", Rep HD-066; 26730
-- "Caleb Stidham", Rep HD-089), with 58 and 62 votes from their first days; none is stored.
-- Robinson held only an untrusted `name` row (task 38's "OH 1"); the seat rule pairs it in 2190.
--
-- WHY MANUAL, NOT SEAT (Hutson, Stidham): the seat rule refuses each for one reason only, "has no trusted Open States id
-- yet": their rows are new (2026-12-06 re-seat). Same case and remedy as Freddie Powell Sims (GA, CA_0590).
--
-- EVIDENCE (no LegiScan query; people file from our legiscan-datasets bucket copy OH/2190/7889c285….zip, hash =
-- essentials.legiscan_dataset_state):
--   1. LegiScan seats and names as above; our rows are seated in the same districts from the dates the resolutions give,
--      and LegiScan's first votes for them fall on or after those dates (Hutson 2026-09-30, Stidham 2026-11-10).
--      Control: over 2190, 127 already-linked person rows pair by seat to the person holding the id, 0 to someone else,
--      2 refused (Erika White, two Whites at HD-41; Patton listed at an old seat).
--   2. ohiohouse.gov member pages (fetched 2026-12-08): "Representative Sean M. Hutson - District 66", "Representative
--      Caleb Stidham - District 89", "Representative Phillip M. Robinson, Jr. - District 19".
--   3. 26685 and 26730 are on no politician; neither person holds another LegiScan id. Predecessors: Swearingen holds no
--      LegiScan row (his 21384 is unlinked; see task 38 notes), Ray is a different id.
--
-- After apply: legiscan-member-fill.ts --from-disk for session 2190 (LegiScan-only; OH 135 / 2033 is
-- openstates+legiscan and not touched).

BEGIN;

CREATE TEMP TABLE ca_0596_rows (politician_id uuid, legiscan_id text, district_type text, district_label text,
                               surname text, legiscan_name text, files text, match_method text) ON COMMIT DROP;
INSERT INTO ca_0596_rows VALUES
  ('32ee4a54-84b2-4003-bf4d-b627f32a35e5', '26685', 'STATE_LOWER', 'State House District 66', 'Hutson', 'Sean Hutson', '2190', 'manual'),
  ('0eec4999-8e16-4afb-b302-d680581d63fc', '26730', 'STATE_LOWER', 'State House District 89', 'Stidham', 'Caleb Stidham', '2190', 'manual');
DO $$
DECLARE v_bad text; v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM ca_0596_rows;
  IF v_n <> 2 THEN RAISE EXCEPTION 'CA_0596 PRE: % rows staged, expected 2', v_n; END IF;
  SELECT count(*) INTO v_n FROM ca_0596_rows WHERE match_method NOT IN ('seat', 'manual');
  IF v_n <> 0 THEN RAISE EXCEPTION 'CA_0596 PRE: % rows staged with a method other than seat or manual', v_n; END IF;

  -- The id is on no other person.
  SELECT string_agg(m.id_value || ' on ' || m.politician_id, ', ') INTO v_bad
    FROM ca_0596_rows r JOIN essentials.legislative_politician_id_map m
      ON m.id_type = 'legiscan' AND m.id_value = r.legiscan_id AND m.politician_id <> r.politician_id;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0596 PRE: LegiScan id already linked to someone else: %', v_bad; END IF;

  -- The person has no other LegiScan id.
  SELECT string_agg(r.politician_id || ' holds ' || m.id_value, ', ') INTO v_bad
    FROM ca_0596_rows r JOIN essentials.legislative_politician_id_map m
      ON m.id_type = 'legiscan' AND m.politician_id = r.politician_id AND m.id_value <> r.legiscan_id;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0596 PRE: politician already holds another LegiScan id: %', v_bad; END IF;

  -- The person sits in the seat LegiScan gives, under that family name.
  SELECT string_agg(r.legiscan_id || ' ' || r.legiscan_name, ', ') INTO v_bad
    FROM ca_0596_rows r
   WHERE NOT EXISTS (
     SELECT 1 FROM essentials.office_current_holder och
       JOIN essentials.offices o ON o.id = och.office_id JOIN essentials.districts d ON d.id = o.district_id
       JOIN essentials.politicians p ON p.id = och.politician_id
      WHERE och.politician_id = r.politician_id AND d.district_type = r.district_type
        AND upper(d.state) IN ('OH', '39') AND d.label = r.district_label
        AND p.last_name = r.surname);
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0596 PRE: not seated in the LegiScan seat under that name: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (id, politician_id, id_type, id_value, verified_at, source, match_method)
SELECT gen_random_uuid(), r.politician_id, 'legiscan', r.legiscan_id, now(),
       CASE r.match_method WHEN 'seat' THEN 'seat rule (pairLegiscanPerson) on LegiScan OH people files '
            ELSE 'LegiScan OH people files ' END || r.files || ': ' || r.legiscan_name || ' at ' ||
       r.district_label || '; the legislature''s own member page names the same member for the district (CA_0596)',
       r.match_method
  FROM ca_0596_rows r
 WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
                    WHERE m.id_type = 'legiscan' AND m.id_value = r.legiscan_id);

-- Upgrade Phillip M. Robinson, Jr.'s untrusted `name` row to `seat` (old values recorded in the header).
DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map m
   WHERE m.id = '926a059b-761e-40f5-82b5-9debb6b4801a' AND m.id_type = 'legiscan' AND m.id_value = '20327'
     AND m.politician_id = 'dba42b9c-10a8-4c4c-9c44-8e02c1ce9eab' AND m.match_method IN ('name', 'seat');
  IF v_n <> 1 THEN RAISE EXCEPTION 'CA_0596 PRE: Robinson''s LegiScan 20327 row is not the recorded one (found %)', v_n; END IF;
  SELECT count(*) INTO v_n FROM essentials.office_current_holder och
    JOIN essentials.offices o ON o.id = och.office_id JOIN essentials.districts d ON d.id = o.district_id
    JOIN essentials.politicians p ON p.id = och.politician_id
   WHERE och.politician_id = 'dba42b9c-10a8-4c4c-9c44-8e02c1ce9eab' AND d.district_type = 'STATE_LOWER'
     AND upper(d.state) IN ('OH', '39') AND d.label = 'State House District 19' AND p.last_name = 'Robinson';
  IF v_n <> 1 THEN RAISE EXCEPTION 'CA_0596 PRE: Robinson is not seated in State House District 19'; END IF;
END $$;

UPDATE essentials.legislative_politician_id_map
   SET match_method = 'seat', verified_at = now(),
       source = 'seat rule (pairLegiscanPerson) on LegiScan OH people file 2190: Phillip Robinson at Rep HD-019; '
             || 'ohiohouse.gov names Phillip M. Robinson, Jr. for District 19; upgraded from name (CA_0596)'
 WHERE id = '926a059b-761e-40f5-82b5-9debb6b4801a' AND match_method = 'name';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map
                  WHERE id = '926a059b-761e-40f5-82b5-9debb6b4801a' AND match_method = 'seat'
                    AND politician_id = 'dba42b9c-10a8-4c4c-9c44-8e02c1ce9eab' AND id_value = '20327')
  THEN RAISE EXCEPTION 'CA_0596 POST: Robinson''s row is not seat'; END IF;
END $$;

DO $$
DECLARE v_bad text;
BEGIN
  SELECT string_agg(r.legiscan_id, ', ') INTO v_bad FROM ca_0596_rows r
   WHERE (SELECT count(*) FROM essentials.legislative_politician_id_map m
           WHERE m.id_type = 'legiscan' AND m.id_value = r.legiscan_id) <> 1
      OR NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
           WHERE m.id_type = 'legiscan' AND m.id_value = r.legiscan_id AND m.politician_id = r.politician_id
             AND m.match_method = r.match_method);
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0596 POST: not exactly one row, on the right person, with the staged method, for: %', v_bad; END IF;
  RAISE NOTICE 'CA_0596 OK: 2 OH legislators hold their LegiScan id';
END $$;

COMMIT;
