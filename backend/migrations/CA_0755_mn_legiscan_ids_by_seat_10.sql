-- CA_0755_mn_legiscan_ids_by_seat_10.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-18 UTC.
-- APPLIED to prod 2026-12-18 (npm run db:apply-public; gate passed: 10 rows, 8 seat + 2 manual). Dry run first; seven
-- tampered copies watched failing at the intended guard (wrong surname; wrong LRL id; wrong House term; id held by
-- another; person holds another id; 9 rows staged; rows written as 'name' -> POST). Logs: 54-mn/controls/.
-- Fill then applied: legiscan-member-fill.ts --from-disk, sessions 1986 + 2151, these ten people (no LegiScan query).
-- 1986: votes 0 -> 6,470, cosponsor rows offered 1,704, primary sponsor set on 737 bills that had none.
-- 2151: votes 0 -> 1,461, cosponsor rows offered 1,225, primary sponsor set on 583 bills that had none.
-- Read back by politician_id, equal to the plan for each person (54-mn/votes-before.txt, votes-after.txt).
-- OLD VALUES: the 1,320 bills' sponsor was NULL before (the fill sets a primary sponsor only where none is held).
--
-- =============================================================================
-- CA_0755: LegiScan ids for 10 Minnesota legislators (2023-2026), paired by seat
-- =============================================================================
-- WHY: bill-history task 54 (.planning/todos/bill-history-parked/2026-12-08-bill-history-54-mn-1986-legiscan-fills.md)
-- and the Minnesota part of task 38. Minnesota 2023-2024 (LegiScan 1986) and 2025-2026 (LegiScan 2151) are held by
-- LegiScan only (session crosswalk). None of these ten people holds a LegiScan id, so the database holds NONE of their
-- votes in either session (read 2026-12-18 by politician_id: 0 rows in 1986 and 2151 for all ten). Task 54 named five
-- (Her and the four House members of task 38); the seat rule run below found the other five: the four sitting senators
-- task 38 counted but had not named (Bahr, Dibble, McEwen, Kunesh), and Joe Schomacker, a member in our database
-- (House 21A, 2023-2026) whose record should be complete (Chris's run-2 ruling, 2026-12-09).
-- Why the importer missed them: it last read 1986 and 2151 on 2026-10-08, when it paired a new LegiScan person by exact
-- first name ("Calvin K." is not "Cal", "D. Scott" is not "David"); neither session has changed since, so the seat
-- rule (PR #1811) never ran on them. Same cause as CA_0578 (Utah).
--
-- EVIDENCE (no LegiScan query; the datasets were downloaded from legiscan.com on 2026-12-16 and are on disk at
-- .planning/research/legiscan-cache/datasets/MN-1986 and MN-2151; their hashes e11ce889... and 844c8ac0... equal
-- essentials.legiscan_dataset_state for 1986 and 2151, so these are the files the sessions were loaded from):
--   1. pairLegiscanPerson (the importer's own rule, src/lib/legiscanSeatCheck.ts) over BOTH people files pairs the
--      eight 'seat' rows below with exactly this politician (LegiScan seat = a seat the politician holds or held, family
--      name agrees, given name agrees, politician holds a trusted Open States id). Control: all 355 people-file rows
--      that already hold a LegiScan id pair to the person holding it; 0 pair to someone else; 0 refused.
--      Run: .planning/research/bill-history/54-mn/pair.mts, every row printed in pair-1986-2151.tsv.
--   2. The seat rule REFUSES two, and they are linked here by hand ('manual'):
--      - Kaohly Her (LegiScan 20446, Rep HD-064A in both files): we hold no House 64A seat for her (she is now Mayor
--        of Saint Paul), so the rule has no seat to compare. LRL 15532 "Kaohly Vang Her": House 2019-2022 and
--        2023-2025, District 64A. Her trusted Open States id (CA_0584) is the House 64A record.
--      - Liish Kozlowski (LegiScan 23666 "Alicia Kozlowski", Rep HD-008B in both files): the rule refuses "Alicia"
--        against our "Liish". LRL 15595 "Liish Kozlowski": House 2023-Present, District 8B; the LRL photo caption of
--        2024-05-18 (93rd Legislature) names her "Rep. Alicia "Liish" Kozlowski". Our mn-lrl row for her is 15595.
--   3. The Minnesota Legislative Reference Library record (www.lrl.mn.gov/legdb/fulldetail?ID=<n>, the Legislature's
--      own record; fetched with curl 2026-12-18, pages saved in .planning/research/bill-history/54-mn/pages/) gives the
--      same chamber and district for 2023 on, and the given name LegiScan uses:
--        Heintzeman LRL 15435 Joshua "Josh"     House 2023-Present (6B)    = LegiScan 16548 Joshua Heintzeman HD-006B
--        Pérez-Vega LRL 15574 María Isa         House 2023-2026 (65B)      = LegiScan 23671 Maria Perez-Vega HD-065B
--        Rehm       LRL 15622 Lucille "Lucy"    House 2023-Present (48B)   = LegiScan 23673 Lucille Rehm HD-048B
--        Bahr       LRL 15455 Calvin K. "Cal"   Senate 2023-Present (31)   = LegiScan 18507 Cal Bahr SD-031
--        Dibble     LRL 10142 D. Scott "Scott"  Senate 2023-Present (61)   = LegiScan 6436 David Dibble SD-061
--        McEwen     LRL 15537 Jennifer A "Jen"  Senate 2023-Present (08)   = LegiScan 22210 Jen McEwen SD-008
--        Kunesh     LRL 15466 Mary K. Kunesh    Senate 2023-Present (39)   = LegiScan 18397 Mary Kunesh-Podein SD-039
--        Schomacker LRL 15367 Joe Schomacker    House 2023-2026 (21A)      = LegiScan 10861 Joe Schomacker HD-021A
--      Each served the seat for all of 2023 on, so no same-surname predecessor can hold the LegiScan record. The only
--      other Heintzeman, Keri (Sen SD-006, LegiScan 26466, her own name row), is a different LegiScan person.
--   4. No id below is on any politician (any match_method), and none of the ten holds another LegiScan id (gate).
--
-- WHAT THIS DOES: inserts 10 'legiscan' rows (8 'seat', 2 'manual'). Overwrites nothing, so no old values to record.
-- Idempotent: a re-run writes 0 rows and the gates pass.
-- After apply: legiscan-member-fill.ts --from-disk, sessions 1986 and 2151, these ten LegiScan people.
-- Reversible: delete these 10 map rows, and the fill's rows in 1986/2151 by politician_id.

BEGIN;

-- proof_kind: 'lrl' = the politician holds this mn-lrl id; 'os' = holds this trusted openstates id;
-- 'term' = holds an office_terms row at this district label.
CREATE TEMP TABLE ca0755_rows (politician_id uuid, legiscan_id text, match_method text, last_name text,
                               legiscan_name text, legiscan_seat text, proof_kind text, proof_value text) ON COMMIT DROP;
INSERT INTO ca0755_rows VALUES
  ('0bfc2626-fbf0-44cc-bd0d-ffcd10b12d44', '16548', 'seat',   'Heintzeman', 'Joshua Heintzeman',  'HD-006B', 'lrl',  '15435'),
  ('2b1b89f8-5692-4acf-b437-e8f1ae677b13', '23671', 'seat',   'Pérez-Vega', 'Maria Perez-Vega',   'HD-065B', 'lrl',  '15574'),
  ('f409650c-fed4-467a-9ecd-000de3c99487', '23673', 'seat',   'Rehm',       'Lucille Rehm',       'HD-048B', 'lrl',  '15622'),
  ('aa1104a3-2bf0-4fa5-81e4-00b3c95f649f', '18507', 'seat',   'Bahr',       'Cal Bahr',           'SD-031',  'lrl',  '15455'),
  ('22d35adf-72f2-4b26-b151-579f53c8f2c8', '6436',  'seat',   'Dibble',     'David Dibble',       'SD-061',  'lrl',  '10142'),
  ('a3656b66-f796-4b26-a29e-2b9d7c1c064e', '22210', 'seat',   'McEwen',     'Jen McEwen',         'SD-008',  'lrl',  '15537'),
  ('bb07b87a-b92b-426d-af32-9d505ff3bb7a', '18397', 'seat',   'Kunesh',     'Mary Kunesh-Podein', 'SD-039',  'lrl',  '15466'),
  ('7850edc8-1a57-4b64-a3a3-1f064c3efe5f', '10861', 'seat',   'Schomacker', 'Joe Schomacker',     'HD-021A', 'term', 'State House District 21A'),
  ('b6759469-327d-46fe-9064-0c1ec40bec63', '23666', 'manual', 'Kozlowski',  'Alicia Kozlowski',   'HD-008B', 'lrl',  '15595'),
  ('644b3ee9-31fd-4210-b2bc-54b47d6e9a19', '20446', 'manual', 'Her',        'Kaohly Her',         'HD-064A', 'os',   'ocd-person/92da7ead-83b1-4d16-9acd-c403152fa0b0');

DO $$
DECLARE v_bad text; v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM ca0755_rows;
  IF v_n <> 10 THEN RAISE EXCEPTION 'CA_0755 PRE: % rows staged, expected 10', v_n; END IF;

  -- Each uuid is the named person.
  SELECT string_agg(r.politician_id || ' ' || r.last_name, ', ') INTO v_bad
    FROM ca0755_rows r LEFT JOIN essentials.politicians p ON p.id = r.politician_id
   WHERE p.id IS NULL OR p.last_name IS DISTINCT FROM r.last_name;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0755 PRE: uuid is not the named person: %', v_bad; END IF;

  -- Each person carries the record the evidence names (LRL id, Open States id, or the 2023-2026 House term).
  SELECT string_agg(r.legiscan_id || ' ' || r.legiscan_name || ' (' || r.proof_kind || ' ' || r.proof_value || ')', ', ')
    INTO v_bad FROM ca0755_rows r
   WHERE NOT CASE r.proof_kind
     WHEN 'lrl' THEN EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
                              WHERE m.politician_id = r.politician_id AND m.id_type = 'mn-lrl' AND m.id_value = r.proof_value)
     WHEN 'os' THEN EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
                             WHERE m.politician_id = r.politician_id AND m.id_type = 'openstates'
                               AND m.id_value = r.proof_value AND m.match_method <> 'name')
     WHEN 'term' THEN EXISTS (SELECT 1 FROM essentials.office_terms t JOIN essentials.offices o ON o.id = t.office_id
                               JOIN essentials.districts d ON d.id = o.district_id
                              WHERE t.politician_id = r.politician_id AND d.label = r.proof_value
                                AND upper(d.state) IN ('MN', '27') AND d.district_type = 'STATE_LOWER')
     ELSE false END;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0755 PRE: person does not carry the cited record: %', v_bad; END IF;

  -- The id is on no other person.
  SELECT string_agg(m.id_value || ' on ' || m.politician_id, ', ') INTO v_bad
    FROM ca0755_rows r JOIN essentials.legislative_politician_id_map m
      ON m.id_type = 'legiscan' AND m.id_value = r.legiscan_id AND m.politician_id <> r.politician_id;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0755 PRE: LegiScan id already linked to someone else: %', v_bad; END IF;

  -- The person has no other LegiScan id.
  SELECT string_agg(r.politician_id || ' holds ' || m.id_value, ', ') INTO v_bad
    FROM ca0755_rows r JOIN essentials.legislative_politician_id_map m
      ON m.id_type = 'legiscan' AND m.politician_id = r.politician_id AND m.id_value <> r.legiscan_id;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0755 PRE: politician already holds another LegiScan id: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (id, politician_id, id_type, id_value, verified_at, source, match_method)
SELECT gen_random_uuid(), r.politician_id, 'legiscan', r.legiscan_id, now(),
       CASE r.match_method
         WHEN 'seat' THEN 'seat rule (pairLegiscanPerson) on LegiScan MN 1986 + 2151 people files: '
         ELSE 'by hand (the seat rule refuses: ' ||
              CASE WHEN r.legiscan_id = '20446' THEN 'no House 64A seat held for her' ELSE 'given name Alicia vs Liish' END ||
              ') on LegiScan MN 1986 + 2151 people files: ' END
       || r.legiscan_name || ' ' || r.legiscan_seat || '; ' ||
       CASE r.legiscan_id
         WHEN '10861' THEN 'www.lrl.mn.gov/legdb/fulldetail?ID=15367'
         WHEN '20446' THEN 'www.lrl.mn.gov/legdb/fulldetail?ID=15532'
         ELSE 'www.lrl.mn.gov/legdb/fulldetail?ID=' || r.proof_value END
       || ' (read 2026-12-18) gives the same chamber and district from 2023 (CA_0755)',
       r.match_method
  FROM ca0755_rows r
 WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
                    WHERE m.id_type = 'legiscan' AND m.id_value = r.legiscan_id);

DO $$
DECLARE v_bad text;
BEGIN
  SELECT string_agg(r.legiscan_id, ', ') INTO v_bad FROM ca0755_rows r
   WHERE (SELECT count(*) FROM essentials.legislative_politician_id_map m
           WHERE m.id_type = 'legiscan' AND m.id_value = r.legiscan_id) <> 1
      OR NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
           WHERE m.id_type = 'legiscan' AND m.id_value = r.legiscan_id AND m.politician_id = r.politician_id
             AND m.match_method = r.match_method);
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0755 POST: not exactly one trusted row on the right person for: %', v_bad; END IF;
  RAISE NOTICE 'CA_0755 OK: 10 Minnesota legislators hold their LegiScan id (8 seat, 2 manual)';
END $$;

COMMIT;
