-- CA_0585_fl_legiscan_ids_by_seat_8.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-07 (night-38-fl).
-- APPLIED to prod 2026-12-07 under Chris's blanket overnight permission (apply-migration-file.mjs; read back: 8 seat
-- rows, 8 people, 8 ids). Then filled from disk (legiscan-member-fill.ts --from-disk, no LegiScan query): votes
-- 2135 0 -> 4,000, 2220 0 -> 3,601, 2267 0 (no roll calls); read back by session_id per person = vote-file count.
-- Inserts only; overwrites nothing, so there are no old values to record. Rollback:
--   DELETE FROM essentials.legislative_politician_id_map WHERE id_type = 'legiscan' AND source LIKE '%(CA_0585)';
--
-- =============================================================================
-- CA_0585: LegiScan ids for 8 sitting Florida legislators, paired by seat
-- =============================================================================
-- WHY: bill-history task 38. 56 of 159 sitting Florida legislators had no LegiScan id. 48 of them are new members
-- (terms began 2026-11-03, re-seated by task 2.9 on 2026-12-06) or returning members whose earlier service is only
-- in sessions we do not hold (2017-2022); no held people file lists them, so they rightly have none. These 8 do
-- appear in LegiScan people files we hold. Six served through 2025-2026 (sessions 2135, 2220), so none of their
-- votes in those sessions were stored; two (Nathan SD-14, Scott HD-52) won special elections after the 2026 regular
-- session and appear only in the 2026 special-session files 2259 / 2260 / 2266 (not loaded into the database).
-- Why the importer missed the six: it last read 2135 and 2220 on 2026-10-07, before the seat rule (PR #1811);
-- neither session has changed since, so an unchanged session was never re-read. Four have a LegiScan name that the
-- old exact-first-name rule could not match (Alejandro/Alex Rizo, Demi Busatta Cabrera, Mackenson/Mack Bernard,
-- Randy/Randall Maggard; LegiScan first_name "T." for Patt Maney, "Nicola" for Nick DiCeglie).
--
-- EVIDENCE (no LegiScan query; people files from local copies under .planning/research/legiscan-cache/datasets,
-- hashes for 2135 / 2220 / 2267 = essentials.legiscan_dataset_state):
--   1. pairLegiscanPerson (the importer's own rule, src/lib/legiscanSeatCheck.ts) pairs each LegiScan person below
--      with exactly this politician in every FL people file that lists them: LegiScan seat = a seat the politician
--      holds, family name agrees, given name agrees, politician holds a trusted Open States id.
--      Control: over all 23 FL files on disk, 1,799 person-rows already linked pair to the person holding the id,
--      0 pair to someone else (225 refusals are pre-2022 district numbers or later chamber moves).
--   2. Florida's own member lists (flsenate.gov/Senators, flhouse.gov representatives list, read 2026-12-07): the
--      same chamber + district is held by the same name. LegiScan's record for each seat carries the same surname,
--      so no same-surname predecessor is involved.
--   3. No id below is on any politician (any match_method), and none of the 8 holds another LegiScan id.
-- Map rows are 'seat' (the seat rule paired them; ADR 0009).
--
-- After apply: legiscan-member-fill.ts --from-disk for sessions 2135 and 2220 (and 2267) — LegiScan-only sessions.

BEGIN;

CREATE TEMP TABLE ca0585_rows (politician_id uuid, legiscan_id text, district_type text, district_label text,
                               last_name text, legiscan_name text, files text) ON COMMIT DROP;
INSERT INTO ca0585_rows VALUES
  ('99f2bf7f-e5be-40d9-acf8-0ca1002a1d2f', '21782', 'STATE_LOWER', 'State House District 112', 'Rizo', 'Alejandro Rizo', '2135 2220 2259 2260 2266'),
  ('178f4afd-2890-43e0-9c60-8f57eaacbabf', '22527', 'STATE_LOWER', 'State House District 114', 'Busatta', 'Demi Busatta Cabrera', '2135 2220 2259 2260 2266'),
  ('760df7aa-12b9-4834-9d20-c5706e9d5e36', '1622', 'STATE_UPPER', 'State Senate District 24', 'Bernard', 'Mackenson Bernard', '2135 2220 2259 2260 2266 2267'),
  ('6778d422-b972-4be4-bf88-6e39292e328d', '21025', 'STATE_UPPER', 'State Senate District 18', 'DiCeglie', 'Nick DiCeglie', '2135 2220 2259 2260 2266 2267'),
  ('e9e01352-463f-4c0f-9ab6-6f53a2b968c0', '22559', 'STATE_LOWER', 'State House District 4', 'Maney', 'Patt Maney', '2135 2220 2259 2260 2266'),
  ('277e6919-bcdf-43c6-9d28-79e6551e68a6', '21380', 'STATE_LOWER', 'State House District 54', 'Maggard', 'Randy Maggard', '2135 2220 2259 2260 2266'),
  ('045afe13-b918-4e47-bb51-35dd8d34b6a1', '26653', 'STATE_UPPER', 'State Senate District 14', 'Nathan', 'Brian Nathan', '2259 2260 2266'),
  ('41e4c33f-2794-435a-ad5f-04a8138981bc', '26652', 'STATE_LOWER', 'State House District 52', 'Scott', 'Samantha Scott', '2259 2260 2266');

DO $$
DECLARE v_bad text; v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM ca0585_rows;
  IF v_n <> 8 THEN RAISE EXCEPTION 'CA_0585 PRE: % rows staged, expected 8', v_n; END IF;

  -- The id is on no other person.
  SELECT string_agg(m.id_value || ' on ' || m.politician_id, ', ') INTO v_bad
    FROM ca0585_rows r JOIN essentials.legislative_politician_id_map m
      ON m.id_type = 'legiscan' AND m.id_value = r.legiscan_id AND m.politician_id <> r.politician_id;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0585 PRE: LegiScan id already linked to someone else: %', v_bad; END IF;

  -- The person has no other LegiScan id.
  SELECT string_agg(r.politician_id || ' holds ' || m.id_value, ', ') INTO v_bad
    FROM ca0585_rows r JOIN essentials.legislative_politician_id_map m
      ON m.id_type = 'legiscan' AND m.politician_id = r.politician_id AND m.id_value <> r.legiscan_id;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0585 PRE: politician already holds another LegiScan id: %', v_bad; END IF;

  -- The person sits in the seat LegiScan gives, and carries the family name.
  SELECT string_agg(r.legiscan_id || ' ' || r.legiscan_name, ', ') INTO v_bad
    FROM ca0585_rows r
   WHERE NOT EXISTS (
     SELECT 1 FROM essentials.office_current_holder och
       JOIN essentials.offices o ON o.id = och.office_id JOIN essentials.districts d ON d.id = o.district_id
       JOIN essentials.politicians p ON p.id = och.politician_id
      WHERE och.politician_id = r.politician_id AND d.district_type = r.district_type
        AND upper(d.state) IN ('FL', '12') AND d.label = r.district_label AND lower(p.last_name) = lower(r.last_name));
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0585 PRE: not seated in the LegiScan seat under that name: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (id, politician_id, id_type, id_value, verified_at, source, match_method)
SELECT gen_random_uuid(), r.politician_id, 'legiscan', r.legiscan_id, now(),
       'seat rule (pairLegiscanPerson) on LegiScan FL people files ' || r.files || ': ' || r.legiscan_name || ' at ' ||
       r.district_label || '; flsenate.gov / flhouse.gov list the same name in the seat (CA_0585)',
       'seat'
  FROM ca0585_rows r
 WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
                    WHERE m.id_type = 'legiscan' AND m.id_value = r.legiscan_id);

DO $$
DECLARE v_bad text;
BEGIN
  SELECT string_agg(r.legiscan_id, ', ') INTO v_bad FROM ca0585_rows r
   WHERE (SELECT count(*) FROM essentials.legislative_politician_id_map m
           WHERE m.id_type = 'legiscan' AND m.id_value = r.legiscan_id) <> 1
      OR NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
           WHERE m.id_type = 'legiscan' AND m.id_value = r.legiscan_id AND m.politician_id = r.politician_id
             AND m.match_method = 'seat');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0585 POST: not exactly one seat row on the right person for: %', v_bad; END IF;
  RAISE NOTICE 'CA_0585 OK: 8 Florida legislators hold their LegiScan id (seat)';
END $$;

COMMIT;
