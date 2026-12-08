-- CA_0588_in_legiscan_id_by_seat_carrasco.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08 (night-38-in).
-- APPLIED to prod 2026-12-08 under Chris's blanket overnight permission (apply-migration-file.mjs; read back: 1 seat
-- row). Then filled from disk (legiscan-member-fill.ts --from-disk, no LegiScan query): votes 2143 0 -> 489, 2234
-- 0 -> 301 (cosponsor rows offered 56 / 42; sponsors filled 10 / 7); read back by session_id = vote-file count.
-- Inserts only; overwrites nothing, so there are no old values to record. Rollback:
--   DELETE FROM essentials.legislative_politician_id_map WHERE id_type = 'legiscan' AND source LIKE '%(CA_0588)';
--
-- =============================================================================
-- CA_0588: LegiScan id for 1 sitting Indiana legislator (Cyndi Carrasco, SD-36), paired by seat
-- =============================================================================
-- WHY: bill-history task 38. 36 of 150 sitting Indiana legislators had no LegiScan id. 35 are new members seated after
-- the 2026-11-03 election; no LegiScan file we hold lists them (one more, Kerry Forestal SD-31, is not Dan Forestal,
-- the former HD-100 member), so they rightly have none. Cyndi Carrasco (Senator, SD-36, in office since 2023) is listed
-- in the LegiScan people files for 2024 (2106), 2025 (2143) and 2026 (2234). Her 2024 votes are held through Open
-- States (that session is Open States'), but none of her 2025 / 2026 votes were stored: 2143 and 2234 were last read
-- 2026-10-07, before the seat rule (PR #1811), and are unchanged since, so never re-read.
--
-- EVIDENCE (no LegiScan query; people files from local copies under .planning/research/legiscan-cache/datasets,
-- hashes for 2143 / 2234 = essentials.legiscan_dataset_state):
--   1. pairLegiscanPerson (the importer's own rule) pairs LegiScan 25021 "Cyndi Carrasco", Sen SD-036, with exactly this
--      politician in all three files. She holds a trusted Open States id (seat).
--      Control: over all 16 IN files on disk (2011-2026), 1,109 already-linked person rows pair to the person holding
--      the id, 0 pair to someone else (453 refusals: older district numbers, and former members whose Open States id
--      is not trusted yet).
--   2. indianasenaterepublicans.com/carrasco (read 2026-12-08): "Cyndi Carrasco ... State Senator - District 36,
--      Elected 2023". (iga.in.gov is a script-only page and could not be read without a browser.)
--   3. LegiScan 25021 is on no politician, and she holds no other LegiScan id.
-- Map row is 'seat' (the seat rule paired it; ADR 0009).
--
-- After apply: legiscan-member-fill.ts --from-disk for sessions 2143 and 2234 (LegiScan-only). Disk count: 790 votes.

BEGIN;

CREATE TEMP TABLE ca0588_rows (politician_id uuid, legiscan_id text, district_type text, district_label text,
                               last_name text, legiscan_name text, files text) ON COMMIT DROP;
INSERT INTO ca0588_rows VALUES
  ('326c5247-950b-407d-a10b-1116c49098f0', '25021', 'STATE_UPPER', 'State Senate District 36', 'Carrasco', 'Cyndi Carrasco', '2106 2143 2234');
DO $$
DECLARE v_bad text; v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM ca0588_rows;
  IF v_n <> 1 THEN RAISE EXCEPTION 'CA_0588 PRE: % rows staged, expected 1', v_n; END IF;

  -- The id is on no other person.
  SELECT string_agg(m.id_value || ' on ' || m.politician_id, ', ') INTO v_bad
    FROM ca0588_rows r JOIN essentials.legislative_politician_id_map m
      ON m.id_type = 'legiscan' AND m.id_value = r.legiscan_id AND m.politician_id <> r.politician_id;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0588 PRE: LegiScan id already linked to someone else: %', v_bad; END IF;

  -- The person has no other LegiScan id.
  SELECT string_agg(r.politician_id || ' holds ' || m.id_value, ', ') INTO v_bad
    FROM ca0588_rows r JOIN essentials.legislative_politician_id_map m
      ON m.id_type = 'legiscan' AND m.politician_id = r.politician_id AND m.id_value <> r.legiscan_id;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0588 PRE: politician already holds another LegiScan id: %', v_bad; END IF;

  -- The person sits in the seat LegiScan gives, and carries the family name.
  SELECT string_agg(r.legiscan_id || ' ' || r.legiscan_name, ', ') INTO v_bad
    FROM ca0588_rows r
   WHERE NOT EXISTS (
     SELECT 1 FROM essentials.office_current_holder och
       JOIN essentials.offices o ON o.id = och.office_id JOIN essentials.districts d ON d.id = o.district_id
       JOIN essentials.politicians p ON p.id = och.politician_id
      WHERE och.politician_id = r.politician_id AND d.district_type = r.district_type
        AND upper(d.state) IN ('IN', '18') AND d.label = r.district_label AND lower(p.last_name) = lower(r.last_name));
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0588 PRE: not seated in the LegiScan seat under that name: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (id, politician_id, id_type, id_value, verified_at, source, match_method)
SELECT gen_random_uuid(), r.politician_id, 'legiscan', r.legiscan_id, now(),
       'seat rule (pairLegiscanPerson) on LegiScan IN people files ' || r.files || ': ' || r.legiscan_name || ' at ' ||
       r.district_label || '; the Indiana Senate Majority Caucus page names her State Senator, District 36 (CA_0588)',
       'seat'
  FROM ca0588_rows r
 WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
                    WHERE m.id_type = 'legiscan' AND m.id_value = r.legiscan_id);

DO $$
DECLARE v_bad text;
BEGIN
  SELECT string_agg(r.legiscan_id, ', ') INTO v_bad FROM ca0588_rows r
   WHERE (SELECT count(*) FROM essentials.legislative_politician_id_map m
           WHERE m.id_type = 'legiscan' AND m.id_value = r.legiscan_id) <> 1
      OR NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
           WHERE m.id_type = 'legiscan' AND m.id_value = r.legiscan_id AND m.politician_id = r.politician_id
             AND m.match_method = 'seat');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0588 POST: not exactly one seat row on the right person for: %', v_bad; END IF;
  RAISE NOTICE 'CA_0588 OK: 1 Indiana legislator holds her LegiScan id (seat)';
END $$;

COMMIT;
