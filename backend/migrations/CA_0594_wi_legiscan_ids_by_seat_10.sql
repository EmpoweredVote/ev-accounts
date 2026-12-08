-- CA_0594_wi_legiscan_ids_by_seat_10.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08 (night-38-rest).
-- APPLIED to prod 2026-12-08 under Chris's blanket overnight permission (apply-migration-file.mjs; 10 seat rows). Then
-- filled from disk (legiscan-member-fill.ts --from-disk, LEGISCAN_API_KEY blanked, no LegiScan query): votes 2039 0 -> 2,038,
-- 2197 0 -> 2,912 (cosponsor rows offered 3,258 / 4,203; sponsors filled 178 / 238). Dry run = disk count exactly; read back
-- by session_id + politician_id = an independent count of the vote files (18 person-sessions, 0 mismatches; control Van
-- Wanggaard, linked and untouched, 291 / 271 before and after).
-- Inserts only; overwrites nothing, so there are no old values to record. Rollback:
--   DELETE FROM essentials.legislative_politician_id_map WHERE id_type = 'legiscan' AND source LIKE '%(CA_0594)';
--
-- =============================================================================
-- CA_0594: LegiScan ids for 10 sitting Wisconsin legislators, paired by seat
-- =============================================================================
-- WHY: bill-history task 38. 10 of 132 sitting Wisconsin legislators had no LegiScan id, and none of the 10 had a stored
-- vote in 2023-2024 (2039) or 2025-2026 (2197). The 2197 people file lists all 10; the 2039 file lists 8 (Prado and
-- Miresse took their seats in 2025). About 5,100 votes between them. Both sessions were last read 2026-10-08 and are
-- unchanged since, so the seat rule never ran on these people. Among them: the Senate President (Felzkowski).
--
-- EVIDENCE (no LegiScan query; people files from local copies under .planning/research/legiscan-cache/datasets, hashes
-- for 2039 / 2197 = essentials.legiscan_dataset_state):
--   1. pairLegiscanPerson (the importer's own rule, with the task 63 initials fix) pairs each row with exactly this
--      politician in every file listed per row. Each holds a trusted Open States id (seat). Control: over the held files,
--      211 already-linked person rows pair to the person holding the id, 0 to someone else, 1 refused (LaTonya Johnson,
--      listed at her old seat); over all 19 WI files on disk (2009-2027), 990 same, 0 someone else, 26 refused.
--   2. The Legislature's member lists (docs.legis.wisconsin.gov/2025/legislators/assembly and /senate, fetched
--      2026-12-08) name each of the 10 for the same chamber and district ("Anderson, Clinton", "Miresse, Vincent").
--   3. No LegiScan id here is on any politician, and none of the 10 holds another LegiScan id.
--
-- After apply: legiscan-member-fill.ts --from-disk for sessions 2039 and 2197 (LegiScan-only; no crosswalk row).

BEGIN;

CREATE TEMP TABLE ca_0594_rows (politician_id uuid, legiscan_id text, district_type text, district_label text,
                               surname text, legiscan_name text, files text, match_method text) ON COMMIT DROP;
INSERT INTO ca_0594_rows VALUES
  ('d677bfee-6bc5-4ad1-bb6a-fb6e5b6fe284', '12276', 'STATE_UPPER', 'State Senate District 1', 'Jacque', 'Andre Jacque', '1655 1821 1829 2039 2101 2197 2264', 'seat'),
  ('ad36a437-2193-4725-806b-d9d678579f00', '23583', 'STATE_LOWER', 'Assembly District 45', 'Anderson', 'Clinton Anderson', '2039 2101 2197 2264', 'seat'),
  ('3736286a-44fb-42ad-8cd0-bcb6a4b985ea', '21987', 'STATE_LOWER', 'Assembly District 23', 'Andraca', 'Deb Andraca', '1821 1829 2039 2101 2197 2264', 'seat'),
  ('9931d562-9502-474b-bb10-911134b2c0f0', '16062', 'STATE_LOWER', 'Assembly District 21', 'Rodriguez', 'Jessie Rodriguez', '1023 1069 1095 1153 1432 1453 1467 1546 1556 1655 1737 1821 1829 2039 2101 2197 2264', 'seat'),
  ('74f9f4da-7fa4-4b49-899f-ab6ebf7ca1e0', '20179', 'STATE_LOWER', 'Assembly District 91', 'Emerson', 'Jodi Emerson', '1655 1737 1821 1829 2039 2101 2197 2264', 'seat'),
  ('7fdcb712-d201-49d4-9d2b-c28bfa780702', '21984', 'STATE_UPPER', 'State Senate District 28', 'Bradley', 'Julian Bradley', '1821 1829 2039 2101 2197 2264', 'seat'),
  ('d36c9fc0-3aef-4cb7-8e0f-e8d7a4f5576b', '15092', 'STATE_UPPER', 'State Senate District 12', 'Felzkowski', 'Mary Felzkowski', '1023 1052 1069 1095 1153 1432 1453 1467 1546 1655 1737 1821 1829 2039 2101 2197 2264', 'seat'),
  ('ea15032b-96a6-4135-bf29-a7e60a2c7153', '26093', 'STATE_LOWER', 'Assembly District 9', 'Prado', 'Pricilla Prado', '2197 2264', 'seat'),
  ('125031ca-566f-4f10-a25d-80e3a7866da4', '21996', 'STATE_LOWER', 'Assembly District 17', 'Moore Omokunde', 'Supreme Omokunde', '1821 1829 2039 2101 2197 2264', 'seat'),
  ('7c0b6fe8-da1a-45d8-8732-a411915c0d32', '26090', 'STATE_LOWER', 'Assembly District 71', 'Miresse', 'Vinnie Miresse', '2197 2264', 'seat');
DO $$
DECLARE v_bad text; v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM ca_0594_rows;
  IF v_n <> 10 THEN RAISE EXCEPTION 'CA_0594 PRE: % rows staged, expected 10', v_n; END IF;
  SELECT count(*) INTO v_n FROM ca_0594_rows WHERE match_method NOT IN ('seat', 'manual');
  IF v_n <> 0 THEN RAISE EXCEPTION 'CA_0594 PRE: % rows staged with a method other than seat or manual', v_n; END IF;

  -- The id is on no other person.
  SELECT string_agg(m.id_value || ' on ' || m.politician_id, ', ') INTO v_bad
    FROM ca_0594_rows r JOIN essentials.legislative_politician_id_map m
      ON m.id_type = 'legiscan' AND m.id_value = r.legiscan_id AND m.politician_id <> r.politician_id;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0594 PRE: LegiScan id already linked to someone else: %', v_bad; END IF;

  -- The person has no other LegiScan id.
  SELECT string_agg(r.politician_id || ' holds ' || m.id_value, ', ') INTO v_bad
    FROM ca_0594_rows r JOIN essentials.legislative_politician_id_map m
      ON m.id_type = 'legiscan' AND m.politician_id = r.politician_id AND m.id_value <> r.legiscan_id;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0594 PRE: politician already holds another LegiScan id: %', v_bad; END IF;

  -- The person sits in the seat LegiScan gives, under that family name.
  SELECT string_agg(r.legiscan_id || ' ' || r.legiscan_name, ', ') INTO v_bad
    FROM ca_0594_rows r
   WHERE NOT EXISTS (
     SELECT 1 FROM essentials.office_current_holder och
       JOIN essentials.offices o ON o.id = och.office_id JOIN essentials.districts d ON d.id = o.district_id
       JOIN essentials.politicians p ON p.id = och.politician_id
      WHERE och.politician_id = r.politician_id AND d.district_type = r.district_type
        AND upper(d.state) IN ('WI', '55') AND d.label = r.district_label
        AND p.last_name = r.surname);
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0594 PRE: not seated in the LegiScan seat under that name: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (id, politician_id, id_type, id_value, verified_at, source, match_method)
SELECT gen_random_uuid(), r.politician_id, 'legiscan', r.legiscan_id, now(),
       CASE r.match_method WHEN 'seat' THEN 'seat rule (pairLegiscanPerson) on LegiScan WI people files '
            ELSE 'LegiScan WI people files ' END || r.files || ': ' || r.legiscan_name || ' at ' ||
       r.district_label || '; the legislature''s own member page names the same member for the district (CA_0594)',
       r.match_method
  FROM ca_0594_rows r
 WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
                    WHERE m.id_type = 'legiscan' AND m.id_value = r.legiscan_id);

DO $$
DECLARE v_bad text;
BEGIN
  SELECT string_agg(r.legiscan_id, ', ') INTO v_bad FROM ca_0594_rows r
   WHERE (SELECT count(*) FROM essentials.legislative_politician_id_map m
           WHERE m.id_type = 'legiscan' AND m.id_value = r.legiscan_id) <> 1
      OR NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
           WHERE m.id_type = 'legiscan' AND m.id_value = r.legiscan_id AND m.politician_id = r.politician_id
             AND m.match_method = r.match_method);
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0594 POST: not exactly one row, on the right person, with the staged method, for: %', v_bad; END IF;
  RAISE NOTICE 'CA_0594 OK: 10 WI legislators hold their LegiScan id';
END $$;

COMMIT;
