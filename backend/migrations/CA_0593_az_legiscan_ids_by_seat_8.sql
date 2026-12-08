-- CA_0593_az_legiscan_ids_by_seat_8.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08 (night-38-rest).
-- APPLIED to prod 2026-12-08 under Chris's blanket overnight permission (apply-migration-file.mjs; 8 seat rows). Then
-- filled from disk (legiscan-member-fill.ts --from-disk, LEGISCAN_API_KEY blanked, no LegiScan query): votes 2155 0 -> 8,567,
-- 2235 0 -> 8,566 (cosponsor rows offered 300 / 209; sponsors filled 207 / 233). Dry run = disk count exactly; read back by
-- session_id + politician_id = an independent count of the vote files (16 person-sessions, 0 mismatches; control Justin
-- Olson, linked and untouched, 1,051 / 1,088 before and after).
-- Inserts only; overwrites nothing, so there are no old values to record. Rollback:
--   DELETE FROM essentials.legislative_politician_id_map WHERE id_type = 'legiscan' AND source LIKE '%(CA_0593)';
--
-- =============================================================================
-- CA_0593: LegiScan ids for 8 sitting Arizona legislators, paired by seat
-- =============================================================================
-- WHY: bill-history task 38. 8 of 90 sitting Arizona legislators had no LegiScan id, and none of the 8 had a stored vote
-- in 2025 (2155) or 2026 (2235). All 8 are listed in both LegiScan people files (about 17,200 votes between them). Cause:
-- both sessions were last read 2026-10-07, before the seat rule, and are unchanged since, so never re-read. The October
-- name rule missed nicknames, initials and accents ("Javan" / J.D. Mesnard, "Thomas" / T.J. Shope, "Vince" / Venden,
-- "Denise" / Mitzi, "Tim" / Timothy, "Pena" / Peña, "Quang Nguyen" / Quang H).
--
-- EVIDENCE (no LegiScan query; people files from local copies under .planning/research/legiscan-cache/datasets, hashes
-- for 2155 / 2235 = essentials.legiscan_dataset_state):
--   1. pairLegiscanPerson (the importer's own rule, with the task 63 initials fix) pairs each row with exactly this
--      politician in every file listed per row. Each holds a trusted Open States id (seat). Control: over the held files
--      (2155, 2235, 2286), 197 already-linked person rows pair to the person holding the id, 0 to someone else, 0 refused;
--      over all 20 AZ files on disk (2009-2027), 554 same, 0 someone else, 15 refused (old district numbers).
--   2. The Legislature's member roster (azleg.gov/MemberRoster/?body=S and ?body=H, fetched 2026-12-08) names each of the
--      8 for the same chamber and district.
--   3. No LegiScan id here is on any politician, and none of the 8 holds another LegiScan id.
--
-- After apply: legiscan-member-fill.ts --from-disk for sessions 2155 and 2235 (LegiScan-only; no crosswalk row).

BEGIN;

CREATE TEMP TABLE ca_0593_rows (politician_id uuid, legiscan_id text, district_type text, district_label text,
                               surname text, legiscan_name text, files text, match_method text) ON COMMIT DROP;
INSERT INTO ca_0593_rows VALUES
  ('7ab7c163-bfac-4a95-8b94-22d1a4395522', '11744', 'STATE_UPPER', 'State Senate District 10', 'Farnsworth', 'David Farnsworth', '2010 2110 2155 2235', 'seat'),
  ('feecd8fc-b007-450a-8779-8e6f68e80dd6', '18569', 'STATE_UPPER', 'State Senate District 12', 'Epstein', 'Denise Epstein', '1398 1517 1545 1623 1717 1794 1840 1947 2010 2110 2155 2235', 'seat'),
  ('09ae25a4-9244-455a-960a-b95223bb52d8', '10696', 'STATE_UPPER', 'State Senate District 13', 'Mesnard', 'Javan Mesnard', '992 1042 1067 1102 1118 1185 1188 1398 1517 1545 1623 1717 1794 1840 1947 2010 2110 2155 2235', 'seat'),
  ('81b3d4cc-c502-4fbc-bd75-97773c39b2f5', '24251', 'STATE_LOWER', 'State House District 23', 'Peña', 'Michele Pena', '2010 2110 2155 2235', 'seat'),
  ('9cc152b6-c83b-4501-9e1a-2ab50e1db6a7', '22291', 'STATE_LOWER', 'State House District 1', 'Nguyen', 'Quang Nguyen', '1794 1840 1947 2010 2110 2155 2235', 'seat'),
  ('8bbf9f70-adee-4801-ab19-7b78f9e70aa1', '14709', 'STATE_UPPER', 'State Senate District 16', 'Shope', 'Thomas Shope', '992 1042 1067 1102 1118 1185 1188 1398 1517 1545 1623 1717 1794 1840 1947 2010 2110 2155 2235', 'seat'),
  ('ebef00e8-7722-4e9b-b5dc-ef95a41a9a40', '19572', 'STATE_UPPER', 'State Senate District 25', 'Dunn', 'Tim Dunn', '1517 1623 1717 1794 1840 1947 2010 2110 2155 2235', 'seat'),
  ('c2ee942d-72dc-4e50-8b78-dfe0a6ce8f93', '16652', 'STATE_UPPER', 'State Senate District 17', 'Leach', 'Vince Leach', '1118 1185 1188 1398 1517 1545 1623 1717 1794 1840 1947 2155 2235', 'seat');
DO $$
DECLARE v_bad text; v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM ca_0593_rows;
  IF v_n <> 8 THEN RAISE EXCEPTION 'CA_0593 PRE: % rows staged, expected 8', v_n; END IF;
  SELECT count(*) INTO v_n FROM ca_0593_rows WHERE match_method NOT IN ('seat', 'manual');
  IF v_n <> 0 THEN RAISE EXCEPTION 'CA_0593 PRE: % rows staged with a method other than seat or manual', v_n; END IF;

  -- The id is on no other person.
  SELECT string_agg(m.id_value || ' on ' || m.politician_id, ', ') INTO v_bad
    FROM ca_0593_rows r JOIN essentials.legislative_politician_id_map m
      ON m.id_type = 'legiscan' AND m.id_value = r.legiscan_id AND m.politician_id <> r.politician_id;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0593 PRE: LegiScan id already linked to someone else: %', v_bad; END IF;

  -- The person has no other LegiScan id.
  SELECT string_agg(r.politician_id || ' holds ' || m.id_value, ', ') INTO v_bad
    FROM ca_0593_rows r JOIN essentials.legislative_politician_id_map m
      ON m.id_type = 'legiscan' AND m.politician_id = r.politician_id AND m.id_value <> r.legiscan_id;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0593 PRE: politician already holds another LegiScan id: %', v_bad; END IF;

  -- The person sits in the seat LegiScan gives, under that family name.
  SELECT string_agg(r.legiscan_id || ' ' || r.legiscan_name, ', ') INTO v_bad
    FROM ca_0593_rows r
   WHERE NOT EXISTS (
     SELECT 1 FROM essentials.office_current_holder och
       JOIN essentials.offices o ON o.id = och.office_id JOIN essentials.districts d ON d.id = o.district_id
       JOIN essentials.politicians p ON p.id = och.politician_id
      WHERE och.politician_id = r.politician_id AND d.district_type = r.district_type
        AND upper(d.state) IN ('AZ', '04') AND d.label = r.district_label
        AND p.last_name = r.surname);
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0593 PRE: not seated in the LegiScan seat under that name: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (id, politician_id, id_type, id_value, verified_at, source, match_method)
SELECT gen_random_uuid(), r.politician_id, 'legiscan', r.legiscan_id, now(),
       CASE r.match_method WHEN 'seat' THEN 'seat rule (pairLegiscanPerson) on LegiScan AZ people files '
            ELSE 'LegiScan AZ people files ' END || r.files || ': ' || r.legiscan_name || ' at ' ||
       r.district_label || '; the legislature''s own member page names the same member for the district (CA_0593)',
       r.match_method
  FROM ca_0593_rows r
 WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
                    WHERE m.id_type = 'legiscan' AND m.id_value = r.legiscan_id);

DO $$
DECLARE v_bad text;
BEGIN
  SELECT string_agg(r.legiscan_id, ', ') INTO v_bad FROM ca_0593_rows r
   WHERE (SELECT count(*) FROM essentials.legislative_politician_id_map m
           WHERE m.id_type = 'legiscan' AND m.id_value = r.legiscan_id) <> 1
      OR NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
           WHERE m.id_type = 'legiscan' AND m.id_value = r.legiscan_id AND m.politician_id = r.politician_id
             AND m.match_method = r.match_method);
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0593 POST: not exactly one row, on the right person, with the staged method, for: %', v_bad; END IF;
  RAISE NOTICE 'CA_0593 OK: 8 AZ legislators hold their LegiScan id';
END $$;

COMMIT;
