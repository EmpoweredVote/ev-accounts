-- CA_0595_nc_legiscan_id_tillett.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08 (night-38-rest).
-- APPLIED to prod 2026-12-08 under Chris's blanket overnight permission (apply-migration-file.mjs; 1 manual row). Then
-- filled from disk (legiscan-member-fill.ts --from-disk, LEGISCAN_API_KEY blanked, no LegiScan query): votes 2189 0 -> 5,
-- 2274 0 -> 3 (no sponsorships). Dry run = disk count exactly; read back by session_id + politician_id = the vote files
-- (5 / 3; control 11848, linked and untouched, 809 / 5 before and after).
-- Inserts only; overwrites nothing, so there are no old values to record. Rollback:
--   DELETE FROM essentials.legislative_politician_id_map WHERE id_type = 'legiscan' AND source LIKE '%(CA_0595)';
--
-- =============================================================================
-- CA_0595: LegiScan id for Senator Jerry Tillett (NC SD-1), linked by hand (manual)
-- =============================================================================
-- WHY: bill-history task 38. Jerry Tillett is the only one of 170 sitting North Carolina legislators with no LegiScan id.
-- He was appointed to Senate District 1 on 2026-09-03 (succeeding Bobby Hanig). LegiScan lists him as "Jerry Tillett",
-- Sen SD-001, id 26686, in the 2025-2026 (2189) and 2026 (2274) people files, with 5 votes in 2189 (2026-11-17); none is
-- stored.
--
-- WHY MANUAL, NOT SEAT: the seat rule (pairLegiscanPerson) refuses him for one reason only, "Jerry Tillett has no trusted
-- Open States id yet": his politician row is new (2026-12-06 re-seat) and Open States has not caught up. Same case and
-- same remedy as Freddie Powell Sims (GA, CA_0590): the link rests on the seat and the legislature's own page.
--
-- EVIDENCE (no LegiScan query; people files from our legiscan-datasets bucket copies NC/2189/b1187772….zip and
-- NC/2274/86abf049….zip, hashes = essentials.legiscan_dataset_state):
--   1. LegiScan 26686 "Jerry Tillett", Sen SD-001, in 2189 and 2274; our row is seated in State Senate District 1 from
--      2026-09-03, the day ncleg.gov gives. Control: over the held files (2032, 2189, 2274), 476 already-linked person
--      rows pair by seat to the person holding the id, 0 to someone else, 3 refused (Hanig and Hunt at old seats).
--   2. ncleg.gov member page https://www.ncleg.gov/Members/Biography/S/1003 (fetched 2026-12-08): "Senator Jerry
--      Tillett", 2025-2026 Session, Republican - District 1, "Appointed 9/3/26".
--   3. 26686 is on no politician, and Tillett holds no other LegiScan id. His predecessor Bobby Hanig holds 20513.
--
-- After apply: legiscan-member-fill.ts --from-disk for sessions 2189 and 2274 (LegiScan-only; no crosswalk row).

BEGIN;

CREATE TEMP TABLE ca_0595_rows (politician_id uuid, legiscan_id text, district_type text, district_label text,
                               surname text, legiscan_name text, files text, match_method text) ON COMMIT DROP;
INSERT INTO ca_0595_rows VALUES
  ('93ed8c6c-3a06-58be-8e40-feef25404a53', '26686', 'STATE_UPPER', 'State Senate District 1', 'Tillett', 'Jerry Tillett', '2189 2274', 'manual');
DO $$
DECLARE v_bad text; v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM ca_0595_rows;
  IF v_n <> 1 THEN RAISE EXCEPTION 'CA_0595 PRE: % rows staged, expected 1', v_n; END IF;
  SELECT count(*) INTO v_n FROM ca_0595_rows WHERE match_method NOT IN ('seat', 'manual');
  IF v_n <> 0 THEN RAISE EXCEPTION 'CA_0595 PRE: % rows staged with a method other than seat or manual', v_n; END IF;

  -- The id is on no other person.
  SELECT string_agg(m.id_value || ' on ' || m.politician_id, ', ') INTO v_bad
    FROM ca_0595_rows r JOIN essentials.legislative_politician_id_map m
      ON m.id_type = 'legiscan' AND m.id_value = r.legiscan_id AND m.politician_id <> r.politician_id;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0595 PRE: LegiScan id already linked to someone else: %', v_bad; END IF;

  -- The person has no other LegiScan id.
  SELECT string_agg(r.politician_id || ' holds ' || m.id_value, ', ') INTO v_bad
    FROM ca_0595_rows r JOIN essentials.legislative_politician_id_map m
      ON m.id_type = 'legiscan' AND m.politician_id = r.politician_id AND m.id_value <> r.legiscan_id;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0595 PRE: politician already holds another LegiScan id: %', v_bad; END IF;

  -- The person sits in the seat LegiScan gives, under that family name.
  SELECT string_agg(r.legiscan_id || ' ' || r.legiscan_name, ', ') INTO v_bad
    FROM ca_0595_rows r
   WHERE NOT EXISTS (
     SELECT 1 FROM essentials.office_current_holder och
       JOIN essentials.offices o ON o.id = och.office_id JOIN essentials.districts d ON d.id = o.district_id
       JOIN essentials.politicians p ON p.id = och.politician_id
      WHERE och.politician_id = r.politician_id AND d.district_type = r.district_type
        AND upper(d.state) IN ('NC', '37') AND d.label = r.district_label
        AND p.last_name = r.surname);
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0595 PRE: not seated in the LegiScan seat under that name: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (id, politician_id, id_type, id_value, verified_at, source, match_method)
SELECT gen_random_uuid(), r.politician_id, 'legiscan', r.legiscan_id, now(),
       CASE r.match_method WHEN 'seat' THEN 'seat rule (pairLegiscanPerson) on LegiScan NC people files '
            ELSE 'LegiScan NC people files ' END || r.files || ': ' || r.legiscan_name || ' at ' ||
       r.district_label || '; the legislature''s own member page names the same member for the district (CA_0595)',
       r.match_method
  FROM ca_0595_rows r
 WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
                    WHERE m.id_type = 'legiscan' AND m.id_value = r.legiscan_id);

DO $$
DECLARE v_bad text;
BEGIN
  SELECT string_agg(r.legiscan_id, ', ') INTO v_bad FROM ca_0595_rows r
   WHERE (SELECT count(*) FROM essentials.legislative_politician_id_map m
           WHERE m.id_type = 'legiscan' AND m.id_value = r.legiscan_id) <> 1
      OR NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
           WHERE m.id_type = 'legiscan' AND m.id_value = r.legiscan_id AND m.politician_id = r.politician_id
             AND m.match_method = r.match_method);
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0595 POST: not exactly one row, on the right person, with the staged method, for: %', v_bad; END IF;
  RAISE NOTICE 'CA_0595 OK: 1 NC legislators hold their LegiScan id';
END $$;

COMMIT;
