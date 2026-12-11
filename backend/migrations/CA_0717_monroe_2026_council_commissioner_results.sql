-- CA_0717_monroe_2026_council_commissioner_results.sql
--
-- Monroe County, Indiana: record the 2026 primary and general results for County Council Districts 1-4 and County
-- Commissioner District 1 (11 race_candidates rows), and correct the "Matha Hawk" spelling on her primary row.
-- Part 3 of 3 (CA_0715, CA_0716, CA_0717). Independent of the other two: it touches no office, race or person row,
-- and its incumbency gate holds whether or not CA_0715 has been applied.
--
-- SOURCE: Monroe County's own election-results data (ArcGIS Online org nYfGJ9xFTKW6VPqW, the data behind the county
-- clerk's results dashboards linked from secure.in.gov/counties/monroe/.../election-results-and-turnout-dashboards/),
-- summed by contest and choice over every precinct row, read 2026-12-10:
--   General 2026-11-03  MidtermGeneralElectionVoteTotals2026 (table, last edited 2026-11-16 14:09 UTC, after the
--                       county's 2026-11-13 provisional-ballot reconciliation). Every row still carries the label
--                       "Partially Reporting"; the precinct-joined layer
--                       Join_Features_to_MonroeCountyGeneralElection2026_Precincts_inner_view gives identical totals.
--   Primary 2026-05-05  Precinct_and_Primary_Election_Data_2026_view (last edited 2026-05-19).
--
--   Contest (county's title)                    Choice                  Votes   Opponents on that ballot
--   PRIMARY  COUNTY COMMISSIONER DISTRICT 1 DEM  TRENT DECKARD            7,418   David G. Henry 5,009
--   PRIMARY  COUNTY COUNCIL DISTRICT 1 DEM       PETER JAMES IVERSEN      2,107   none
--   PRIMARY  COUNTY COUNCIL DISTRICT 2 DEM       KATE WILTZ               3,791   none
--   PRIMARY  COUNTY COUNCIL DISTRICT 3 REP       MARTHA (MARTY) HAWK      1,455   none
--   PRIMARY  COUNTY COUNCIL DISTRICT 4 DEM       JENNIFER CROSSLEY        2,459   none
--   GENERAL  COUNTY COMMISSIONER, DISTRICT 1     TRENT DECKARD           31,122   none
--   GENERAL  COUNTY COUNCIL, DISTRICT 1..4       Iversen 6,068 · Wiltz 10,156 · Hawk 7,208 · Crossley 6,885, each unopposed
--   The primary layer has no candidate for any council district on the other party's ballot. Election-night figures
--   (B Square Bulletin, 2026-05-05 8:35 p.m.: Deckard 7,409, Henry 5,006) predate the provisional count; the county's
--   later figures are used. Indiana Daily Student 2026-11-04 independently reports all five general races uncontested.
--
-- CERTAINTY: 'called', not 'certified'. No certified canvass is published: the county results page links only
--   dashboards, the election board's news page carries no certification notice, and every news source is labelled
--   unofficial. Every race but the Commissioner primary was uncontested, and that one was won by 2,409 votes.
--
-- 🔴 PRIOR VALUES (read 2026-12-10): on all 11 rows result, result_source, result_recorded_at and result_certainty
--   were NULL. Row 82e8708c-0297-495a-851e-256e58753041 had full_name 'Matha Hawk', first_name 'Matha'.
--   is_incumbent is not written here (CA_0715 sets the 8 council rows; Deckard and Henry stay false — the seat's
--   holder on both dates is Elizabeth L Jones).
--
-- @incumbency-decision: no-effect — writes no office_terms row and no is_incumbent value. The post-verify still asserts
--   all 11 rows agree with office_terms (reconcile-incumbency.mjs's expression).
--
-- STATUS: APPLIED to prod 2026-12-10 after CA_0715 and CA_0716 (operator approval: Chris Andrews): UPDATE 11 + 1,
--   every gate passed; read back 11 rows with result and 'called'; check:incumbency drift 0.
--   Dry run 2026-12-10 (before CA_0715): UPDATE 11 + 1, every gate passed, ROLLED BACK. Tamper controls (one
--   change each, each fired its own gate): wrong politician id -> pre (a); an extra candidate in a race -> pre (b); one vote
--   count mistyped in the plan -> post (1b) (post (1) alone missed it: it reads the plan it checks, so (1b) re-types the
--   county figures); Henry also 'won' -> post (2); spelling update skipped -> post (3); a flag drifted -> post (4).
-- Apply with: node scripts/apply-migration-file.mjs migrations/CA_0717_monroe_2026_council_commissioner_results.sql
-- ROLLBACK: set result, result_source, result_recorded_at, result_certainty to NULL on the 11 ids below; restore the
--   'Matha' spelling on 82e8708c.
-- IDEMPOTENT: every write is guarded on result IS NULL / the old spelling; a re-run changes nothing.

BEGIN;

CREATE TEMP TABLE ca0717 (rc uuid PRIMARY KEY, race uuid NOT NULL, politician uuid NOT NULL, stored_name text NOT NULL,
  result text NOT NULL, votes int NOT NULL, source text NOT NULL) ON COMMIT DROP;
INSERT INTO ca0717 VALUES
  -- 2026-05-05 primary
  ('dec30a93-46c2-46c3-9ef0-5a30cb06d724', '0b5ae739-aa3a-4bfd-b1bf-57cc1c380fd9', 'db4e6911-9dbb-430e-831c-08be094fd637', 'Trent Deckard',       'won',  7418, 'primary'),
  ('de61aace-e298-4636-afa8-4bff80f3aecf', '0b5ae739-aa3a-4bfd-b1bf-57cc1c380fd9', '0be7d42f-9363-40ad-bbc5-733c862f4395', 'David G. Henry',      'lost', 5009, 'primary'),
  ('a0ba0683-07dd-4615-9fc2-3e3395599f52', 'bf3e2d8f-171a-4873-9377-fdb6a57d9275', '10c70231-d5a0-48c3-ac29-1480b2eaa6db', 'Peter James Iversen', 'won',  2107, 'primary'),
  ('65173330-5977-414f-9234-94636d4f55da', '8afafa50-c574-489c-b68a-534a9fd85155', '73855d5c-f1f3-4701-90af-997d26fbe0df', 'Kate Wiltz',          'won',  3791, 'primary'),
  ('82e8708c-0297-495a-851e-256e58753041', 'ced71487-832c-459d-888b-aed9f7af03d8', '78ab8148-5919-46b1-8de3-74d9467c3357', 'Matha Hawk',          'won',  1455, 'primary'),
  ('9562748b-34b5-413d-b289-a1886b7e832e', '12c42223-c3c8-440d-9395-53da0278d6e7', '30753c4d-e145-417f-8448-c2192e010a14', 'Jennifer Crossley',   'won',  2459, 'primary'),
  -- 2026-11-03 general
  ('4ee77ae9-6119-40b0-95aa-d9277a8ecefc', '379f5c99-8fe1-44f9-a2d1-92d30926dc4a', 'db4e6911-9dbb-430e-831c-08be094fd637', 'Trent Deckard',       'won', 31122, 'general'),
  ('6105da26-0349-4b08-b999-2c3759b0b1c2', 'ea72075a-fc57-4e68-ad68-acc5061e79f6', '10c70231-d5a0-48c3-ac29-1480b2eaa6db', 'Peter James Iversen', 'won',  6068, 'general'),
  ('667b5823-0f2f-438f-9106-01728a430027', '84c1c221-c90a-4324-be0d-9d5fe33146b9', '73855d5c-f1f3-4701-90af-997d26fbe0df', 'Kate Wiltz',          'won', 10156, 'general'),
  ('c126cf5c-5721-47fb-b360-ca71bebe8971', '8b8f4edf-3edb-4086-aa95-b52d4b665726', '78ab8148-5919-46b1-8de3-74d9467c3357', 'Martha Hawk',         'won',  7208, 'general'),
  ('f02c4c1b-e9d0-4a3c-b34d-101e8549ec77', 'a60caff6-b676-4d3c-802d-5dcc3f9e7002', '30753c4d-e145-417f-8448-c2192e010a14', 'Jennifer Crossley',   'won',  6885, 'general');

-- ── pre-flight ────────────────────────────────────────────────────────────────────────────────
DO $$
DECLARE n int;
BEGIN
  IF (SELECT count(*) FROM essentials.race_candidates rc JOIN ca0717 p ON p.rc = rc.id WHERE rc.result IS NOT NULL) = 11 THEN
    RAISE NOTICE 'CA_0717: results already recorded'; RETURN;
  END IF;

  -- (a) each row is the planned candidate, in the planned race, of the planned election, with no result yet
  SELECT count(*) INTO n FROM ca0717 p
    JOIN essentials.race_candidates rc ON rc.id = p.rc AND rc.race_id = p.race AND rc.politician_id = p.politician
    JOIN essentials.races r ON r.id = rc.race_id
    JOIN essentials.elections e ON e.id = r.election_id
   WHERE rc.full_name = p.stored_name AND rc.result IS NULL AND rc.result_certainty IS NULL AND rc.result_source IS NULL
     AND e.election_date = CASE p.source WHEN 'primary' THEN DATE '2026-05-05' ELSE DATE '2026-11-03' END
     AND rc.candidate_status = 'active';
  IF n <> 11 THEN RAISE EXCEPTION 'CA_0717 pre (a): % of 11 rows in the expected shape', n; END IF;

  -- (b) the races hold no other candidate: every race is the planned field and nothing else
  SELECT count(*) INTO n FROM essentials.race_candidates rc
   WHERE rc.race_id IN (SELECT race FROM ca0717) AND rc.id NOT IN (SELECT rc FROM ca0717);
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0717 pre (b): % unplanned candidates in these races', n; END IF;
END $$;

-- ── writes ────────────────────────────────────────────────────────────────────────────────────
UPDATE essentials.race_candidates rc
   SET result = p.result,
       result_certainty = 'called',
       result_recorded_at = now(),
       result_source = CASE p.source
         WHEN 'primary' THEN
           format('Monroe County, Indiana official results data for the 2026-05-05 primary (ArcGIS layer Precinct_and_Primary_Election_Data_2026_view, org nYfGJ9xFTKW6VPqW, last edited 2026-05-19, read 2026-12-10): %s %s votes%s. Called, not certified: no certified canvass is published.',
                  CASE WHEN p.stored_name IN ('Martha Hawk', 'Matha Hawk') THEN 'Martha (Marty) Hawk' ELSE p.stored_name END,
                  to_char(p.votes, 'FM999,999'),
                  CASE WHEN p.race = '0b5ae739-aa3a-4bfd-b1bf-57cc1c380fd9'::uuid
                       THEN ' (Deckard 7,418, Henry 5,009)' ELSE ', unopposed' END)
         ELSE
           format('Monroe County, Indiana official results data for the 2026-11-03 general (ArcGIS table MidtermGeneralElectionVoteTotals2026, org nYfGJ9xFTKW6VPqW, last edited 2026-11-16 after the provisional-ballot count, rows still labelled "Partially Reporting", read 2026-12-10): %s %s votes, unopposed. Called, not certified: no certified canvass is published.',
                  CASE WHEN p.stored_name IN ('Martha Hawk', 'Matha Hawk') THEN 'Martha (Marty) Hawk' ELSE p.stored_name END,
                  to_char(p.votes, 'FM999,999'))
       END,
       updated_at = now()
  FROM ca0717 p
 WHERE rc.id = p.rc AND rc.result IS NULL;

UPDATE essentials.race_candidates
   SET full_name = 'Martha Hawk', first_name = 'Martha', updated_at = now()
 WHERE id = '82e8708c-0297-495a-851e-256e58753041' AND full_name = 'Matha Hawk' AND first_name = 'Matha';

-- ── post-verify (END STATE) ───────────────────────────────────────────────────────────────────
DO $$
DECLARE n int;
BEGIN
  -- (1) every row carries its planned result, 'called', a source naming the county layer and its vote count
  SELECT count(*) INTO n FROM ca0717 p JOIN essentials.race_candidates rc ON rc.id = p.rc
   WHERE rc.result = p.result AND rc.result_certainty = 'called' AND rc.result_recorded_at IS NOT NULL
     AND rc.result_source LIKE 'Monroe County, Indiana official results data for the 2026-%'
     AND position(to_char(p.votes, 'FM999,999') || ' votes' IN rc.result_source) > 0;
  IF n <> 11 THEN RAISE EXCEPTION 'CA_0717 post (1): % of 11 rows carry the planned result and source', n; END IF;
  -- (1b) independent of the plan table: the county's figures, typed again from the source, against what was written
  SELECT count(*) INTO n FROM (VALUES
      ('dec30a93-46c2-46c3-9ef0-5a30cb06d724'::uuid, 'won',  '7,418'), ('de61aace-e298-4636-afa8-4bff80f3aecf'::uuid, 'lost', '5,009'),
      ('a0ba0683-07dd-4615-9fc2-3e3395599f52'::uuid, 'won',  '2,107'), ('65173330-5977-414f-9234-94636d4f55da'::uuid, 'won',  '3,791'),
      ('82e8708c-0297-495a-851e-256e58753041'::uuid, 'won',  '1,455'), ('9562748b-34b5-413d-b289-a1886b7e832e'::uuid, 'won',  '2,459'),
      ('4ee77ae9-6119-40b0-95aa-d9277a8ecefc'::uuid, 'won', '31,122'), ('6105da26-0349-4b08-b999-2c3759b0b1c2'::uuid, 'won',  '6,068'),
      ('667b5823-0f2f-438f-9106-01728a430027'::uuid, 'won', '10,156'), ('c126cf5c-5721-47fb-b360-ca71bebe8971'::uuid, 'won',  '7,208'),
      ('f02c4c1b-e9d0-4a3c-b34d-101e8549ec77'::uuid, 'won',  '6,885')) v(id, res, votes)
    JOIN essentials.race_candidates rc ON rc.id = v.id
   WHERE rc.result = v.res AND position(' ' || v.votes || ' votes' IN rc.result_source) > 0;
  IF n <> 11 THEN RAISE EXCEPTION 'CA_0717 post (1b): % of 11 rows match the county figures typed independently', n; END IF;

  -- (2) each race has exactly one winner
  SELECT count(*) INTO n FROM (SELECT DISTINCT race FROM ca0717) x
   WHERE (SELECT count(*) FROM essentials.race_candidates rc WHERE rc.race_id = x.race AND rc.result = 'won') = 1;
  IF n <> 10 THEN RAISE EXCEPTION 'CA_0717 post (2): % of 10 races have exactly one winner', n; END IF;

  -- (3) the spelling is fixed and no 'Matha' remains on these rows
  SELECT count(*) INTO n FROM essentials.race_candidates rc JOIN ca0717 p ON p.rc = rc.id
   WHERE rc.full_name LIKE 'Matha%' OR rc.first_name = 'Matha' OR rc.result_source LIKE '%Matha%';
  IF n <> 0 OR NOT EXISTS (SELECT 1 FROM essentials.race_candidates
                           WHERE id = '82e8708c-0297-495a-851e-256e58753041' AND full_name = 'Martha Hawk' AND first_name = 'Martha') THEN
    RAISE EXCEPTION 'CA_0717 post (3): Matha spelling not corrected';
  END IF;

  -- (4) incumbency: all 11 rows agree with office_terms (reconcile-incumbency.mjs computeIncumbencyDrift's expression)
  SELECT count(*) INTO n
    FROM essentials.race_candidates rc
    JOIN essentials.races     r  ON r.id  = rc.race_id
    JOIN essentials.offices   ro ON ro.id = r.office_id
    JOIN essentials.elections e  ON e.id  = r.election_id
   WHERE rc.id IN (SELECT rc FROM ca0717)
     AND rc.is_incumbent IS DISTINCT FROM EXISTS (
           SELECT 1 FROM essentials.office_terms t
             JOIN essentials.offices xo ON xo.id = t.office_id
            WHERE t.politician_id = rc.politician_id
              AND (t.office_id = r.office_id
                   OR (r.seats > 1 AND ro.chamber_id IS NOT NULL AND xo.chamber_id = ro.chamber_id))
              AND (t.term_start IS NULL OR t.term_start <= e.election_date)
              AND (t.term_end   IS NULL OR t.term_end   >= e.election_date));
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0717 post (4): % of the 11 rows disagree with office_terms on is_incumbent', n; END IF;

  RAISE NOTICE 'CA_0717 OK: 11 results recorded (called), Martha Hawk spelling fixed, incumbency consistent';
END $$;

COMMIT;
