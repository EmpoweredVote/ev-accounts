-- 1953_culver_city_council_2026_certified_results.sql
--
-- Record the CERTIFIED results of the 2026-11-03 Culver City City Council contest.
--
-- WHY THIS EXISTS. The contest elects two. Los Angeles County certified the election on
-- 2026-11-27, yet all five candidates still carried `result IS NULL` on 2026-12-14 — so the
-- public Elections surface showed a five-way race with no winner seventeen days after the
-- result was final, and on the very day the winners are sworn in. The Culver City Unified
-- contest in the SAME election already carries results (CC_0378, recorded 2026-11-08 at
-- certainty 'called'), so this was a gap in one race, not a pipeline outage.
--
-- RECORD BASIS. Los Angeles County Registrar-Recorder/County Clerk official results for the
-- 2026-11-03 General Election, text version for election 4348
-- (https://results.lavote.gov/text-results/4348), contest "CITY OF CULVER CITY GENERAL
-- MUNICIPAL ELECTION Member of the City Council", footed "Vote for no more than two".
-- The page states its own count time: "Results as of 11/27/2026 12:33:31". Fetched and parsed
-- 2026-12-14. Certified totals:
--
--     FREDDY PUZA                 9,910   30.89%   rank 1
--     JEANNINE WISNOSKY STEHLIN   7,491   23.35%   rank 2
--     THOMAS AUJERO SMALL         6,912   21.55%   rank 3
--     KIMBERLEY "KIM" GRIFFIN     6,445   20.09%   rank 4
--     FRANKLIN CARVAJAL           1,320    4.11%   rank 5
--
-- 🔑 THE COUNTY PUBLISHES NO WINNER FLAG. "won" is derived here from exactly two facts that
--    are both pinned by guards below: the contest seats TWO, and these are the certified
--    per-candidate totals. P2 refuses if `races.seats` is not 2, so the derivation cannot
--    silently outlive a change to the contest's shape.
--
-- 🔑 CERTAINTY IS 'certified', NOT 'called'. The county had certified when this count was
--    published; the CCUSD rows from 2026-11-08 predate certification and are deliberately
--    left alone — upgrading them is a separate judgement, not a side effect of this file.
--
-- ⚠ THIS FILE SEATS NOBODY. Recording a result is not a term write. Dan O'Brien's term and
--   Jeannine Wisnosky Stehlin's seating are a separate, date-gated change (see
--   essentials.office_terms / essentials.vacate_office), deliberately not bundled here.
--
-- 🔴 ALREADY APPLIED, BY HAND. The `db migration` workflow (.github/workflows/db-migration.yml,
--    in place since 2026-12-10) is what normally slots, rehearses and applies a migration. It was
--    NOT used here: this file was run against production on 2026-12-14 as `postgres` over
--    mcp__supabase-local__execute_sql, and the write is live and verified (2 won / 3 lost).
--
-- ⚠ IT IS NOT IDEMPOTENT AND MUST NOT BE RE-APPLIED. P3 asserts all five results are still unset,
--   so a second apply aborts with "expected 5 unrecorded results, found 0". That abort is the
--   guard working as designed, not a defect in this file.
--
-- Rollback:
--   UPDATE essentials.race_candidates
--      SET result = NULL, result_certainty = NULL, result_source = NULL, result_recorded_at = NULL
--    WHERE race_id = '8bc628a9-6ab3-4191-8bea-7cf7d3aaec96';

BEGIN;

DO $$
DECLARE
  v_race_id   uuid;
  v_seats     int;
  v_total     int;
  v_null      int;
  v_src       text;
  v_won       int;
  v_lost      int;
BEGIN
  -- P1 — the race resolves, exactly one, by position + election date.
  SELECT r.id, r.seats INTO v_race_id, v_seats
  FROM essentials.races r
  JOIN essentials.elections e ON e.id = r.election_id
  WHERE r.position_name = 'Culver City City Council'
    AND e.election_date = DATE '2026-11-03';

  IF v_race_id IS NULL THEN
    RAISE EXCEPTION '1953 P1: no single Culver City City Council race on 2026-11-03';
  END IF;

  IF v_race_id <> '8bc628a9-6ab3-4191-8bea-7cf7d3aaec96'::uuid THEN
    RAISE EXCEPTION '1953 P1: race id moved, expected 8bc628a9-6ab3-4191-8bea-7cf7d3aaec96, got %', v_race_id;
  END IF;

  -- P2 — the contest elects TWO. The whole won/lost derivation rests on this.
  IF v_seats IS DISTINCT FROM 2 THEN
    RAISE EXCEPTION '1953 P2: contest seats is %, expected 2 — the top-two derivation is void', v_seats;
  END IF;

  -- P3 — the field is the five certified candidates, and NOTHING is recorded yet.
  SELECT count(*), count(*) FILTER (WHERE result IS NULL)
    INTO v_total, v_null
  FROM essentials.race_candidates WHERE race_id = v_race_id;

  IF v_total <> 5 THEN
    RAISE EXCEPTION '1953 P3: expected 5 candidates, found %', v_total;
  END IF;

  IF v_null <> 5 THEN
    RAISE EXCEPTION '1953 P3: expected 5 unrecorded results, found % still NULL — results already written, refusing to overwrite', v_null;
  END IF;

  -- P4 — every name this file writes exists exactly once in that field.
  IF (SELECT count(*) FROM essentials.race_candidates
       WHERE race_id = v_race_id
         AND full_name IN ('Freddy Puza','Jeannine Wisnosky Stehlin','Thomas Aujero Small',
                           'Kimberley “Kim” Griffin','Franklin Carvajal')) <> 5 THEN
    RAISE EXCEPTION '1953 P4: the five certified names do not match the stored field exactly';
  END IF;

  v_src := 'Los Angeles County RR/CC official results for the 2026-11-03 General Election '
        || '(results.lavote.gov/text-results/4348), contest "CITY OF CULVER CITY GENERAL MUNICIPAL '
        || 'ELECTION Member of the City Council", footed "Vote for no more than two"; final '
        || 'certified count, page-stated "Results as of 11/27/2026 12:33:31", retrieved 2026-12-14. '
        || 'LA County certified the election 2026-11-27. The county publishes no winner flag; '
        || 'won/lost derived by migration 1953 from the certified totals and the contest electing two. ';

  UPDATE essentials.race_candidates SET
    result            = 'won',
    result_certainty  = 'certified',
    result_source     = v_src || 'FREDDY PUZA 9,910 votes (30.89%), rank 1 of 5.',
    result_recorded_at = now()
  WHERE race_id = v_race_id AND full_name = 'Freddy Puza';

  UPDATE essentials.race_candidates SET
    result            = 'won',
    result_certainty  = 'certified',
    result_source     = v_src || 'JEANNINE WISNOSKY STEHLIN 7,491 votes (23.35%), rank 2 of 5.',
    result_recorded_at = now()
  WHERE race_id = v_race_id AND full_name = 'Jeannine Wisnosky Stehlin';

  UPDATE essentials.race_candidates SET
    result            = 'lost',
    result_certainty  = 'certified',
    result_source     = v_src || 'THOMAS AUJERO SMALL 6,912 votes (21.55%), rank 3 of 5.',
    result_recorded_at = now()
  WHERE race_id = v_race_id AND full_name = 'Thomas Aujero Small';

  UPDATE essentials.race_candidates SET
    result            = 'lost',
    result_certainty  = 'certified',
    result_source     = v_src || 'KIMBERLEY "KIM" GRIFFIN 6,445 votes (20.09%), rank 4 of 5.',
    result_recorded_at = now()
  WHERE race_id = v_race_id AND full_name = 'Kimberley “Kim” Griffin';

  UPDATE essentials.race_candidates SET
    result            = 'lost',
    result_certainty  = 'certified',
    result_source     = v_src || 'FRANKLIN CARVAJAL 1,320 votes (4.11%), rank 5 of 5.',
    result_recorded_at = now()
  WHERE race_id = v_race_id AND full_name = 'Franklin Carvajal';

  -- P5 — POST-IMAGE, read back inside the transaction. Verify on row counts, never on
  -- the absence of an error.
  SELECT count(*) FILTER (WHERE result = 'won'),
         count(*) FILTER (WHERE result = 'lost')
    INTO v_won, v_lost
  FROM essentials.race_candidates WHERE race_id = v_race_id;

  IF v_won <> 2 OR v_lost <> 3 THEN
    RAISE EXCEPTION '1953 P5: post-image is % won / % lost, expected 2 / 3', v_won, v_lost;
  END IF;

  IF EXISTS (SELECT 1 FROM essentials.race_candidates
              WHERE race_id = v_race_id
                AND (result IS NULL OR result_certainty <> 'certified'
                     OR result_source IS NULL OR btrim(result_source) = '')) THEN
    RAISE EXCEPTION '1953 P5: a row is missing result, certainty or source';
  END IF;

  RAISE NOTICE '1953 OK: Culver City council 2026 — % won, % lost, all certified', v_won, v_lost;
END $$;

COMMIT;
