-- CA_0589_tn_legiscan_ids_by_seat_lowe_bowling.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08 (night-38-nv-pa-tn-ga).
-- APPLIED to prod 2026-12-08 under Chris's blanket overnight permission (apply-migration-file.mjs; read back: 2 seat
-- rows). Then filled from disk (legiscan-member-fill.ts --from-disk, no LegiScan query): votes 2002 0 -> 9,336, 2161
-- 0 -> 10,095 (cosponsor rows offered 463 / 529; sponsors filled 189 / 232); read back by session_id = vote-file count
-- (Lowe 5,087 / 5,290; Bowling 4,249 / 4,805). Control Lowell Russell (linked, untouched) 5,006 / 5,398 before and after.
-- Inserts only; overwrites nothing, so there are no old values to record. Rollback:
--   DELETE FROM essentials.legislative_politician_id_map WHERE id_type = 'legiscan' AND source LIKE '%(CA_0589)';
--
-- =============================================================================
-- CA_0589: LegiScan ids for 2 sitting Tennessee senators (Adam Lowe SD-1, Janice Bowling SD-16), paired by seat
-- =============================================================================
-- WHY: bill-history task 38. 24 of 132 sitting Tennessee legislators had no LegiScan id. 21 are new House members
-- seated after the 2026-11-03 election; no LegiScan file we hold lists them, so they rightly have none. One more,
-- Senator Jimmy Matlock (SD-5), is a returning member whose earlier House service (HD-21, LegiScan 7184) is only in
-- files for sessions we do not hold (2009-2020); the seat rule cannot pair him, and no held session needs him. Adam Lowe (SD-1, since 2023) and Janice Bowling (SD-16, since 2013) are listed in the
-- LegiScan people files for 2023-2024 (2002) and 2025-2026 (2161), but none of their votes were stored: both sessions
-- were last read 2026-10-08 with the October exact-first-name rule (LegiScan spells Bowling "Janince"), and are
-- unchanged since, so never re-read by the seat rule (PR #1811).
--
-- EVIDENCE (no LegiScan query; people files from local copies under .planning/research/legiscan-cache/datasets,
-- hashes for 2002 / 2161 = essentials.legiscan_dataset_state):
--   1. pairLegiscanPerson (the importer's own rule) pairs LegiScan 24390 "Adam Lowe", Sen SD-001, and LegiScan 15131
--      "Janince Bowling", Sen SD-016, with exactly these politicians in 2002 and 2161 (Bowling also in 984-1777, back to
--      2013). Each holds a trusted Open States id (seat).
--      Control: over all 10 TN files on disk (2009-2027), 613 already-linked person rows pair to the person holding the
--      id, 0 pair to someone else (27 refusals: older district numbers, chamber moves).
--   2. capitol.tn.gov/senate/members/s1.html and s16.html (read 2026-12-08): "Senator Adam Lowe", District 1;
--      "Senator Janice Bowling", District 16.
--   3. Neither LegiScan id is on any politician, and neither person holds another LegiScan id.
-- Map rows are 'seat' (the seat rule paired them; ADR 0009).
--
-- After apply: legiscan-member-fill.ts --from-disk for sessions 2002 and 2161 (LegiScan-only; no crosswalk row).
-- Disk count: 19,431 votes (Lowe 5,087 + 5,290; Bowling 4,249 + 4,805).

BEGIN;

CREATE TEMP TABLE ca0589_rows (politician_id uuid, legiscan_id text, district_type text, district_label text,
                               last_name text, legiscan_name text, files text) ON COMMIT DROP;
INSERT INTO ca0589_rows VALUES
  ('0ac16142-df41-42b7-87c5-5018bfbe4fca', '24390', 'STATE_UPPER', 'State Senate District 1', 'Lowe', 'Adam Lowe', '2002 2161'),
  ('e50369f1-10eb-467e-8604-b94675565631', '15131', 'STATE_UPPER', 'State Senate District 16', 'Bowling', 'Janince Bowling', '984 1113 1428 1610 1777 2002 2161');
DO $$
DECLARE v_bad text; v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM ca0589_rows;
  IF v_n <> 2 THEN RAISE EXCEPTION 'CA_0589 PRE: % rows staged, expected 2', v_n; END IF;

  -- The id is on no other person.
  SELECT string_agg(m.id_value || ' on ' || m.politician_id, ', ') INTO v_bad
    FROM ca0589_rows r JOIN essentials.legislative_politician_id_map m
      ON m.id_type = 'legiscan' AND m.id_value = r.legiscan_id AND m.politician_id <> r.politician_id;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0589 PRE: LegiScan id already linked to someone else: %', v_bad; END IF;

  -- The person has no other LegiScan id.
  SELECT string_agg(r.politician_id || ' holds ' || m.id_value, ', ') INTO v_bad
    FROM ca0589_rows r JOIN essentials.legislative_politician_id_map m
      ON m.id_type = 'legiscan' AND m.politician_id = r.politician_id AND m.id_value <> r.legiscan_id;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0589 PRE: politician already holds another LegiScan id: %', v_bad; END IF;

  -- The person sits in the seat LegiScan gives, and carries the family name.
  SELECT string_agg(r.legiscan_id || ' ' || r.legiscan_name, ', ') INTO v_bad
    FROM ca0589_rows r
   WHERE NOT EXISTS (
     SELECT 1 FROM essentials.office_current_holder och
       JOIN essentials.offices o ON o.id = och.office_id JOIN essentials.districts d ON d.id = o.district_id
       JOIN essentials.politicians p ON p.id = och.politician_id
      WHERE och.politician_id = r.politician_id AND d.district_type = r.district_type
        AND upper(d.state) IN ('TN', '47') AND d.label = r.district_label AND lower(p.last_name) = lower(r.last_name));
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0589 PRE: not seated in the LegiScan seat under that name: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (id, politician_id, id_type, id_value, verified_at, source, match_method)
SELECT gen_random_uuid(), r.politician_id, 'legiscan', r.legiscan_id, now(),
       'seat rule (pairLegiscanPerson) on LegiScan TN people files ' || r.files || ': ' || r.legiscan_name || ' at ' ||
       r.district_label || '; capitol.tn.gov names the same senator for the district (CA_0589)',
       'seat'
  FROM ca0589_rows r
 WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
                    WHERE m.id_type = 'legiscan' AND m.id_value = r.legiscan_id);

DO $$
DECLARE v_bad text;
BEGIN
  SELECT string_agg(r.legiscan_id, ', ') INTO v_bad FROM ca0589_rows r
   WHERE (SELECT count(*) FROM essentials.legislative_politician_id_map m
           WHERE m.id_type = 'legiscan' AND m.id_value = r.legiscan_id) <> 1
      OR NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
           WHERE m.id_type = 'legiscan' AND m.id_value = r.legiscan_id AND m.politician_id = r.politician_id
             AND m.match_method = 'seat');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0589 POST: not exactly one seat row on the right person for: %', v_bad; END IF;
  RAISE NOTICE 'CA_0589 OK: 2 Tennessee senators hold their LegiScan id (seat)';
END $$;

COMMIT;
