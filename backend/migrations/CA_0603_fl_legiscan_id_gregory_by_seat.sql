-- CA_0603_fl_legiscan_id_gregory_by_seat.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08 (night-56).
-- APPLIED to prod 2026-12-08 under Chris's blanket overnight permission (apply-migration-file.mjs; 1 seat row).
-- Then the six FL special sessions were loaded from disk (legiscan-disk-import.ts --apply, no LegiScan query); her votes
-- read back by session_id + politician_id = the vote files: 2259 1, 2260 27, 2266 6.
-- Inserts only; overwrites nothing, so there are no old values to record. Rollback:
--   DELETE FROM essentials.legislative_politician_id_map WHERE id_type = 'legiscan' AND source LIKE '%(CA_0603)';
--   then delete her rows in the FL special sessions 2259 / 2260 / 2266 by session_id + politician_id.
--
-- =============================================================================
-- CA_0603: LegiScan id for one former Florida representative (Emily Gregory, HD-87), paired by seat
-- =============================================================================
-- WHY: bill-history task 56 (.planning/todos/2026-12-08-bill-history-56-fl-special-sessions-2025-2026.md), from tasks
-- 38 FL and 55. Emily Gregory won HD-87 in a special election and served 2026-03-24 to 2026-11-03. Her only LegiScan
-- votes are in the 2026 special sessions 2259 / 2260 / 2266, which task 56 loads from the LegiScan datasets on disk
-- (legiscan-disk-import.ts). That loader attaches people only through a trusted id-map row and never writes one, so
-- this row goes in BEFORE the load and her votes come in with it.
--
-- HELD: politician 87a39657-b256-4bc8-b6e6-30ad2e299d76 has a dated term in State House District 87
-- (2026-03-24 .. 2026-11-03; the seat is now Jon Maples's).
--
-- EVIDENCE (no LegiScan query; people files from local copies under .planning/research/legiscan-cache/datasets, hashes
-- = LegiScan's hash.md5 = the saved dataset list _lists/FL.json; no legiscan_dataset_state row exists for these
-- specials, which the weekly job never loads):
--   1. pairLegiscanPerson (the importer's own rule, src/lib/legiscanSeatCheck.ts), run by the disk loader's dry run over
--      2259 / 2260 / 2266, pairs LegiScan 26650 "Emily Gregory" (Rep HD-087) with exactly this politician: LegiScan seat
--      = a seat she held (dated office_terms row), family name agrees, she holds a seat-matched Open States id.
--   2. The House's own member list for the 2024-2026 term (flhouse.gov representatives.aspx?LegislativeTermId=91, curl
--      2026-12-08, saved in .planning/research/bill-history/56-fl-specials/web/fl-house-t91.html): "Gregory, Emily",
--      District: 87, 03/24/26 - 11/03/26 (MemberId=5069).
--   3. Her LegiScan votes (2026-04-29 .. 2026-06-02, 34 roll calls) fall inside that term. The id is on no politician,
--      and she holds no other LegiScan id.
-- Map row is 'seat' (ADR 0009).
--
-- GATES: PRE — 1 row staged; she held the LegiScan seat under that family name on the first and the last date LegiScan
-- records a vote by her; the id is on no other person; she holds no other LegiScan id; she holds a trusted Open States id.
-- POST — exactly one 'seat' row for the id, on the right person.

BEGIN;

CREATE TEMP TABLE ca_0603_rows (politician_id uuid, legiscan_id text, district_type text, district_label text,
                               last_name text, legiscan_name text, files text, first_vote date, last_vote date,
                               src text) ON COMMIT DROP;
INSERT INTO ca_0603_rows VALUES
  ('87a39657-b256-4bc8-b6e6-30ad2e299d76', '26650', 'STATE_LOWER', 'State House District 87', 'Gregory', 'Emily Gregory', '2259 2260 2266', DATE '2026-04-29', DATE '2026-06-02', 'flhouse.gov representatives.aspx?LegislativeTermId=91 (read 2026-12-08): Gregory, Emily, District: 87, 03/24/26 - 11/03/26');

DO $$
DECLARE v_bad text; v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM ca_0603_rows;
  IF v_n <> 1 THEN RAISE EXCEPTION 'CA_0603 PRE: % rows staged, expected 1', v_n; END IF;

  -- The person held the LegiScan seat, under that family name, on the first and the last date LegiScan has a vote by
  -- them (a dated term, current or closed: she is a former member).
  SELECT string_agg(r.legiscan_id || ' ' || r.legiscan_name, ', ') INTO v_bad
    FROM ca_0603_rows r
   WHERE NOT EXISTS (
     SELECT 1 FROM essentials.office_terms ot
       JOIN essentials.offices o ON o.id = ot.office_id JOIN essentials.districts d ON d.id = o.district_id
       JOIN essentials.politicians p ON p.id = ot.politician_id
      WHERE ot.politician_id = r.politician_id AND d.district_type = r.district_type
        AND upper(d.state) IN ('FL', '12') AND d.label = r.district_label AND lower(p.last_name) = lower(r.last_name)
        AND (ot.term_start IS NULL OR ot.term_start::date <= r.first_vote)
        AND (ot.term_end IS NULL OR ot.term_end::date >= r.last_vote));
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0603 PRE: did not hold the LegiScan seat under that name across the vote dates: %', v_bad; END IF;

  -- The id is on no other person.
  SELECT string_agg(m.id_value || ' on ' || m.politician_id, ', ') INTO v_bad
    FROM ca_0603_rows r JOIN essentials.legislative_politician_id_map m
      ON m.id_type = 'legiscan' AND m.id_value = r.legiscan_id AND m.politician_id <> r.politician_id;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0603 PRE: LegiScan id already linked to someone else: %', v_bad; END IF;

  -- The person has no other LegiScan id.
  SELECT string_agg(r.politician_id || ' holds ' || m.id_value, ', ') INTO v_bad
    FROM ca_0603_rows r JOIN essentials.legislative_politician_id_map m
      ON m.id_type = 'legiscan' AND m.politician_id = r.politician_id AND m.id_value <> r.legiscan_id;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0603 PRE: politician already holds another LegiScan id: %', v_bad; END IF;

  -- The seat rule's own condition: the person holds a trusted Open States id.
  SELECT string_agg(r.legiscan_id, ', ') INTO v_bad FROM ca_0603_rows r
   WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
                      WHERE m.politician_id = r.politician_id AND m.id_type = 'openstates'
                        AND m.match_method IN ('seat', 'id_crosswalk', 'manual'));
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0603 PRE: no trusted Open States id: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (id, politician_id, id_type, id_value, verified_at, source, match_method)
SELECT gen_random_uuid(), r.politician_id, 'legiscan', r.legiscan_id, now(),
       'seat rule (pairLegiscanPerson) on LegiScan FL people files ' || r.files || ': ' || r.legiscan_name || ' at ' ||
       r.district_label || '; ' || r.src || ' (CA_0603)',
       'seat'
  FROM ca_0603_rows r
 WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
                    WHERE m.id_type = 'legiscan' AND m.id_value = r.legiscan_id);

DO $$
DECLARE v_bad text;
BEGIN
  SELECT string_agg(r.legiscan_id, ', ') INTO v_bad FROM ca_0603_rows r
   WHERE (SELECT count(*) FROM essentials.legislative_politician_id_map m
           WHERE m.id_type = 'legiscan' AND m.id_value = r.legiscan_id) <> 1
      OR NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
           WHERE m.id_type = 'legiscan' AND m.id_value = r.legiscan_id AND m.politician_id = r.politician_id
             AND m.match_method = 'seat' AND m.source LIKE '%(CA_0603)');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0603 POST: not exactly one seat row on the right person for: %', v_bad; END IF;
  RAISE NOTICE 'CA_0603 OK: 1 former FL legislator holds her LegiScan id (seat)';
END $$;

COMMIT;
