-- CA_0601_oh_former_member_swearingen_legiscan_id_by_seat.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08 (night-53-55-58).
-- APPLIED to prod 2026-12-08 under Chris's blanket overnight permission (apply-migration-file.mjs; read back: 1 seat row).
-- Then filled from disk (legiscan-member-fill.ts --from-disk, no LegiScan query): Swearingen votes 2190 0 -> 348
-- (cosponsor rows offered 18, sponsors filled 15); read back by session_id + politician_id = the vote-file count.
-- Inserts only; overwrites nothing, so there are no old values to record. Rollback:
--   DELETE FROM essentials.legislative_politician_id_map WHERE id_type = 'legiscan' AND source LIKE '%(CA_0601)';
--   then delete the filled rows of these people by politician_id in the sessions named below.
--
-- =============================================================================
-- CA_0601: LegiScan id for former Ohio Representative D. J. Swearingen, paired by seat
-- =============================================================================
-- WHY: bill-history task 58 (OH addition), from task 38 OH. D. J. Swearingen (HD-89, resigned effective 2026-10-04)
-- served in the held 2025-2026 session (2190) but holds no LegiScan row, so none of his 2190 votes were stored. His
-- 2023-2024 votes (OH 135, session 2033, openstates+legiscan) are already held through his Open States id (328).
-- The seat rule reads every dated term (loadSeatCandidates) and pairs him in 2190.
-- 🔴 NAMESAKE: Rob Swearingen (Wisconsin Assembly District 34, LegiScan 14585) is another person; he is the namesake
-- tamper below.
--
-- HELD: each person below has a politician row with a dated term in the seat LegiScan gives (ADR 0010 § 5: a person we
-- hold gets their votes through a trusted id; a person with no politician row is skipped).
--
-- EVIDENCE (no LegiScan query; people file from our legiscan-datasets bucket copy OH/2190/7889c285....zip, hash =
-- essentials.legiscan_dataset_state):
--   1. pairLegiscanPerson pairs LegiScan 21384 "D. J. Swearingen" (first Douglas, nickname D. J.), Rep HD-089, with this
--      politician: seat held (dated office_terms row to 2026-10-04), names agree, trusted Open States id (CA_0569).
--      Control over 2190: 127 already-linked person rows pair to the person holding the id, 0 to someone else, 4 refused.
--   2. H. R. No. 563 (136th GA, PDF from search-prod.lis.state.oh.us, curl 2026-12-08, saved in
--      .planning/research/bill-history/58-former/web/oh-hr563.pdf): Swearingen of the 89th House District resigned
--      effective 2026-10-04; Caleb Stidham elected to the vacancy from 2026-11-10.
--   3. His LegiScan votes run 2025-01-06 to 2026-09-30, inside our dated term. 21384 is on no politician; he holds no
--      other LegiScan id.
-- Map rows are 'seat' (ADR 0009).
--
-- GATES: PRE — 1 row(s) staged; each person held the LegiScan seat under that family name on the first and the last
-- date LegiScan records a vote by them; the id is on no other person; the person holds no other LegiScan id; the person holds a trusted Open States id.
-- POST — exactly one 'seat' row per id, on the right person.
--
-- After apply: legiscan-member-fill.ts --from-disk for session 2190 (LegiScan-only; 2033 is not touched).

BEGIN;

CREATE TEMP TABLE ca_0601_rows (politician_id uuid, legiscan_id text, district_type text, district_label text,
                               last_name text, legiscan_name text, files text, first_vote date, last_vote date,
                               src text) ON COMMIT DROP;
INSERT INTO ca_0601_rows VALUES
  ('02656871-02da-4743-8dc0-57198298a805', '21384', 'STATE_LOWER', 'State House District 89', 'Swearingen', 'D. J. Swearingen', '2190', DATE '2025-01-06', DATE '2026-09-30', 'legislature.ohio.gov/legislation/136/hr563 (H. R. No. 563, As Adopted, read 2026-12-08): "D.J. Swearingen of the 89th House District, has resigned as a member of the House of Representatives of the 136th General Assembly effective October 4, 2026"');

DO $$
DECLARE v_bad text; v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM ca_0601_rows;
  IF v_n <> 1 THEN RAISE EXCEPTION 'CA_0601 PRE: % rows staged, expected 1', v_n; END IF;

  -- The person held the LegiScan seat, under that family name, on the first and the last date LegiScan has a vote by
  -- them (a dated term, current or closed: these are former members).
  SELECT string_agg(r.legiscan_id || ' ' || r.legiscan_name, ', ') INTO v_bad
    FROM ca_0601_rows r
   WHERE NOT EXISTS (
     SELECT 1 FROM essentials.office_terms ot
       JOIN essentials.offices o ON o.id = ot.office_id JOIN essentials.districts d ON d.id = o.district_id
       JOIN essentials.politicians p ON p.id = ot.politician_id
      WHERE ot.politician_id = r.politician_id AND d.district_type = r.district_type
        AND upper(d.state) IN ('OH', '39') AND d.label = r.district_label AND lower(p.last_name) = lower(r.last_name)
        AND (ot.term_start IS NULL OR ot.term_start::date <= r.first_vote)
        AND (ot.term_end IS NULL OR ot.term_end::date >= r.last_vote));
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0601 PRE: did not hold the LegiScan seat under that name across the vote dates: %', v_bad; END IF;

  -- The id is on no other person.
  SELECT string_agg(m.id_value || ' on ' || m.politician_id, ', ') INTO v_bad
    FROM ca_0601_rows r JOIN essentials.legislative_politician_id_map m
      ON m.id_type = 'legiscan' AND m.id_value = r.legiscan_id AND m.politician_id <> r.politician_id;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0601 PRE: LegiScan id already linked to someone else: %', v_bad; END IF;

  -- The person has no other LegiScan id.
  SELECT string_agg(r.politician_id || ' holds ' || m.id_value, ', ') INTO v_bad
    FROM ca_0601_rows r JOIN essentials.legislative_politician_id_map m
      ON m.id_type = 'legiscan' AND m.politician_id = r.politician_id AND m.id_value <> r.legiscan_id;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0601 PRE: politician already holds another LegiScan id: %', v_bad; END IF;

  -- The seat rule's own condition: the person holds a trusted Open States id.
  SELECT string_agg(r.legiscan_id, ', ') INTO v_bad FROM ca_0601_rows r
   WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
                      WHERE m.politician_id = r.politician_id AND m.id_type = 'openstates'
                        AND m.match_method IN ('seat', 'id_crosswalk', 'manual'));
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0601 PRE: no trusted Open States id: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (id, politician_id, id_type, id_value, verified_at, source, match_method)
SELECT gen_random_uuid(), r.politician_id, 'legiscan', r.legiscan_id, now(),
       'seat rule (pairLegiscanPerson) on LegiScan OH people files ' || r.files || ': ' || r.legiscan_name || ' at ' ||
       r.district_label || '; ' || r.src || ' (CA_0601)',
       'seat'
  FROM ca_0601_rows r
 WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
                    WHERE m.id_type = 'legiscan' AND m.id_value = r.legiscan_id);

DO $$
DECLARE v_bad text;
BEGIN
  SELECT string_agg(r.legiscan_id, ', ') INTO v_bad FROM ca_0601_rows r
   WHERE (SELECT count(*) FROM essentials.legislative_politician_id_map m
           WHERE m.id_type = 'legiscan' AND m.id_value = r.legiscan_id) <> 1
      OR NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
           WHERE m.id_type = 'legiscan' AND m.id_value = r.legiscan_id AND m.politician_id = r.politician_id
             AND m.match_method = 'seat' AND m.source LIKE '%(CA_0601)');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0601 POST: not exactly one seat row on the right person for: %', v_bad; END IF;
  RAISE NOTICE 'CA_0601 OK: 1 former OH legislator(s) hold their LegiScan id (seat)';
END $$;

COMMIT;
