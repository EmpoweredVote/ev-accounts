-- 1955_culver_city_term_dates_and_2026_transition.sql
--
-- Give all five Culver City council seats REAL term dates, and pre-load the 2026-12-14
-- handover so it arrives on its own date.
--
-- WHY. All five Culver City terms were `term_start NULL, term_end NULL` — the unbounded
-- daterange — carried in by the ADR-0002 phase-2 backfill (migration 1459). An unbounded term
-- matches `current_office_holders` FOREVER, so the seat can never turn over by itself and every
-- handover becomes manual, day-of work. That does not scale: measured 2026-12-14, the
-- 2026-11-03 transition covers 2,303 seats and 399 of them still had no winner recorded at all,
-- 359 of those local.
--
-- 🔑 THE HANDOVER NEEDS NO DAY-OF ACTION. Both serving views split on CURRENT_DATE, read from
--    production 2026-12-14:
--      current_office_holders : (term_start IS NULL OR term_start <= CURRENT_DATE)
--                           AND (term_end   IS NULL OR term_end   >= CURRENT_DATE)
--      office_next_term       : term_start >  CURRENT_DATE AND politician_id IS NOT NULL
--
--    ⚠ THE VIEW IS NULL-TOLERANT ON BOTH ENDS, and an earlier draft of this header wrote it
--      as a bare `term_start <= CURRENT_DATE AND term_end >= CURRENT_DATE`. That paraphrase
--      is wrong in the one way that matters here: this file writes the two new terms with
--      `term_end NULL` ON PURPOSE, and under the bare form a NULL end would COMPARE NULL and
--      drop the row, so Puza and Stehlin would not serve at all. Definitions re-read from
--      pg_get_viewdef on production 2026-12-15 (UTC), immediately before the apply.
--    So a term written with a future `term_start` shows as the INCOMING member until its date,
--    then becomes the holder at midnight. Nothing fires; the calendar advances. This is the same
--    shape as LA CC_0605/CC_0456. It means a transition can and should be written as soon as the
--    result is certified — here, 2026-11-27 — rather than on the day.
--
-- 🔴 THE CLOSE IS THE DAY BEFORE, NOT THE SAME DAY. `office_terms_no_overlap` excludes on
--    `daterange(term_start, term_end, '[]')` — INCLUSIVE at both ends. Culver City's own pages
--    use a same-day convention (McMorrin's 1st term ends 12/09/2024 and her 2nd begins
--    12/09/2024; O'Brien's and Puza's first terms are published as ending 12/14/2026, the day
--    their successors are installed). Written literally that overlaps by one day and the
--    constraint rejects it. So outgoing terms close at 2026-12-13, matching the house convention
--    already used for LA (Bass closes 12-13, Raman starts 12-14). The city's stated end date is
--    recorded here so the one-day difference is not mistaken for a sourcing error later.
--
-- RECORD BASIS — each member's own page at culvercity.gov, read 2026-12-14:
--   McMorrin  2nd term 12/09/2024 - 12/11/2028   (1st 12/14/2020 - 12/09/2024)
--   Vera      2nd term 12/09/2024 - 12/11/2028   (1st 12/14/2020 - 12/09/2024)
--   Fish      1st term 12/09/2024 - 12/11/2028
--   O'Brien   1st term 12/12/2022 - 12/14/2026
--   Puza      1st term 12/12/2022 - 12/14/2026
-- and for the two seats filled on 2026-11-03, the certified county result recorded by
-- migration 1953: Puza re-elected, Jeannine Wisnosky Stehlin elected.
--
-- ⚖ ONLY THE CURRENT TERM IS WRITTEN PER SEAT. The historical first terms of McMorrin and Vera
--   are deliberately NOT inserted: the city publishes them with same-day handovers that the
--   exclusion constraint forbids, and back-filling history is not what this file is for.
--
-- ⚖ THE TWO NEW TERMS END NULL ON PURPOSE. Culver City has not published an end date for terms
--   beginning 2026-12-14; the 2030 installation date is not yet fixed. NULL is "serving, end not
--   yet published" — it is not a claim of an unbounded term, and it is the honest value until the
--   member pages carry the date. ▶ Re-read those pages after the 2026-12-14 reorganization and
--   close them then.
--
-- ⚖ PUZA GETS A SECOND ROW, NOT AN EXTENDED ONE. A row is a TERM. He was re-elected, so the
--   2022 term expires and a new one begins. Same person, same office — essentials #312 already
--   tells a re-election apart from an arrival BY THE PERSON, so this will not render a
--   "takes office" note for him.
--
-- 🔴 ALREADY APPLIED, BY HAND. The `db migration` workflow (.github/workflows/db-migration.yml)
--    is what normally slots, rehearses and applies a migration. It was NOT used here, and could
--    not have been: it is disabled, and GitHub blocks its `pull_request_target` trigger on public
--    repositories by default. This file was run against production on 2026-12-15T03:0x UTC
--    (2026-12-14, ~19:05 PST — after the 7pm reorganization) as `postgres` over
--    mcp__supabase-local__execute_sql. The write is live and verified: 7 term rows across the
--    5 seats, 5 serving, O'Brien out, Stehlin in, confirmed through current_office_holders AND
--    through the served payload of POST /essentials/browse/by-government-list for geo_id 0617568.
--
-- ⚠ IT IS NOT IDEMPOTENT AND MUST NOT BE RE-APPLIED. P1 asserts all five term rows are still
--   unbounded, so a second apply aborts with "expected 5 unbounded term rows to date, found 0".
--   That abort is the guard working as designed, not a defect in this file.
--
-- ⚠ NOTE ON THE DATE. The file was written to be future-dated and land on its own date, but it
--   was held and applied AFTER 2026-12-14 had already begun on the server (the database runs
--   UTC; 7pm PST is 03:00 the next day). So the handover did not wait for a calendar tick — it
--   went live the moment this committed. The seat math is identical either way; only the timing
--   differs from the design described above.
--
-- Rollback (restores the pre-image exactly):
--   BEGIN;
--   DELETE FROM essentials.office_terms
--    WHERE term_start = DATE '2026-12-14'
--      AND office_id IN ('9a803b4b-e5ef-4491-9472-46276e137a2b',
--                        '16de8901-993a-4b2b-bbfa-8eaaf7b6ab0e');
--   UPDATE essentials.office_terms
--      SET term_start = NULL, term_end = NULL, how_started = NULL, how_ended = NULL,
--          start_precision = NULL, source = NULL
--    WHERE office_id IN ('9a803b4b-e5ef-4491-9472-46276e137a2b',
--                        'b70b6ff5-097e-45fa-88c0-ed92c06e95e1',
--                        '729f178e-92c8-4fea-a069-4223df8f677e',
--                        '16de8901-993a-4b2b-bbfa-8eaaf7b6ab0e',
--                        'c4c7cc9e-5a01-48a6-a713-b3dd800a35cf');
--   COMMIT;
--
-- ── INCUMBENCY ──────────────────────────────────────────────────────────────────
--
-- @incumbency-decision: no-effect — the six politicians this file touches hold TWO race rows in
--   essentials.race_candidates in total, both for the 2026-11-03 Culver City City Council race,
--   and neither one moves.
--
-- ⚠ THIS IS THE WEAKER OF THE TWO DISPOSITIONS AND THE CLAIM IS NOT FREE — so here is what was
--   measured, read-only against production on 2026-12-15 (UTC), so a reviewer can re-run it.
--   `_templates/office_terms_incumbency_guard.sql` sanctions `no-effect` in two shapes, and this
--   write is STRICTLY NEITHER: the five rows went from UNBOUNDED to bounded, so they cover
--   FEWER election days than before — the single most common way CC_0394 went red. The claim
--   rests instead on the scope being empty of anything that could move:
--
--     race rows for all 6 people, ALL TIME (no 1-year window) ....... 2
--       Freddy Puza      2026-11-03  stored=true   expected=true   → agrees
--       J. W. Stehlin    2026-11-03  stored=false  expected=false  → agrees
--     rows that agreed before this write and contradict it after ... 0
--
--   🔑 AND THE NON-OBVIOUS HALF. McMorrin and Vera were RE-ELECTED in 2024, and this file
--     writes their term as starting 2024-12-09 — textbook "latest term's start written as the
--     start of the whole tenure", which is precisely what the template warns produces a false
--     non-incumbent. It cannot bite HERE only because essentials holds NO 2024 and NO 2022
--     Culver City race row at all; the 2026 general is the only one in the database. ▶ IF A
--     2024 OR 2022 CULVER CITY RACE IS EVER BACKFILLED, McMorrin's and Vera's is_incumbent
--     ANSWERS MUST BE SET FROM THEIR REAL FIRST TERMS (both 2020-12-14), NOT FROM THESE ROWS.
--     Their first terms are deliberately not inserted here — see the ⚖ note above.
--
--   Verify with the predicate from computeIncumbencyDrift in
--   backend/scripts/reconcile-incumbency.mjs, scoped to the six politician ids declared below.

BEGIN;

DO $$
DECLARE
  v_gov      uuid := '1c63e980-8558-40e4-ba2e-a68e8a30ed6c';
  o_puza     uuid := '9a803b4b-e5ef-4491-9472-46276e137a2b';
  o_fish     uuid := 'b70b6ff5-097e-45fa-88c0-ed92c06e95e1';
  o_mcmorrin uuid := '729f178e-92c8-4fea-a069-4223df8f677e';
  o_obrien   uuid := '16de8901-993a-4b2b-bbfa-8eaaf7b6ab0e';
  o_vera     uuid := 'c4c7cc9e-5a01-48a6-a713-b3dd800a35cf';
  p_puza     uuid := '1bb7df04-db6e-447f-b358-3f12526eb32e';
  p_fish     uuid := '6ed5080f-e7cf-493b-9424-80dcbc8d54d0';
  p_mcmorrin uuid := '1408cd55-dccb-40fa-9296-049af125ec6f';
  p_obrien   uuid := 'a2e727ea-2115-455c-a623-5b69a7336224';
  p_vera     uuid := '435a4b18-6db9-451f-9379-a62898337825';
  p_stehlin  uuid := '9cacca58-d29a-42ef-92a1-027af917fcf7';
  v_src      text := 'Term dates from each member''s own page at culvercity.gov, read 2026-12-14. '
                  || 'The 2026-12-14 handover rests on the LA County RR/CC certified result for the '
                  || '2026-11-03 General Election recorded by migration 1953 (Puza re-elected; '
                  || 'Jeannine Wisnosky Stehlin elected). Outgoing terms close 2026-12-13 rather than '
                  || 'the city''s stated 2026-12-14 because office_terms_no_overlap is inclusive at '
                  || 'both ends; same convention as LA CC_0456/CC_0605. Written by migration 1955.';
  n int;
BEGIN
  -- P1 — the five offices are this government's council seats, and each has exactly one
  -- unbounded term row held by the person this file names.
  SELECT count(*) INTO n
    FROM essentials.offices o JOIN essentials.chambers c ON c.id = o.chamber_id
   WHERE c.government_id = v_gov;
  IF n <> 5 THEN
    RAISE EXCEPTION '1955 P1: expected 5 Culver City council offices, found %', n;
  END IF;

  SELECT count(*) INTO n FROM essentials.office_terms ot
   WHERE ot.office_id IN (o_puza, o_fish, o_mcmorrin, o_obrien, o_vera)
     AND ot.term_start IS NULL AND ot.term_end IS NULL;
  IF n <> 5 THEN
    RAISE EXCEPTION '1955 P1: expected 5 unbounded term rows to date, found % — someone has already written dates here', n;
  END IF;

  IF (SELECT count(*) FROM essentials.office_terms ot
       WHERE (ot.office_id, ot.politician_id) IN
             ((o_puza,p_puza),(o_fish,p_fish),(o_mcmorrin,p_mcmorrin),(o_obrien,p_obrien),(o_vera,p_vera))) <> 5 THEN
    RAISE EXCEPTION '1955 P1: the office-to-person pairing is not what this file was written against';
  END IF;

  -- P2 — the handover rests on a recorded, certified result, not on this file's say-so.
  IF (SELECT count(*) FROM essentials.race_candidates rc
        JOIN essentials.races r ON r.id = rc.race_id
        JOIN essentials.elections e ON e.id = r.election_id
       WHERE r.position_name = 'Culver City City Council'
         AND e.election_date = DATE '2026-11-03'
         AND rc.result = 'won' AND rc.result_certainty = 'certified'
         AND rc.politician_id IN (p_puza, p_stehlin)) <> 2 THEN
    RAISE EXCEPTION '1955 P2: Puza and Stehlin are not both recorded as certified winners — run 1953 first';
  END IF;

  -- P3 — Stehlin exists and holds no term anywhere yet.
  IF NOT EXISTS (SELECT 1 FROM essentials.politicians WHERE id = p_stehlin AND full_name = 'Jeannine Wisnosky Stehlin') THEN
    RAISE EXCEPTION '1955 P3: Stehlin politician row missing or renamed';
  END IF;
  IF EXISTS (SELECT 1 FROM essentials.office_terms WHERE politician_id = p_stehlin) THEN
    RAISE EXCEPTION '1955 P3: Stehlin already holds a term row';
  END IF;

  -- ── CONTINUING SEATS — elected 2024, serving to 2028. No visible change today. ──
  UPDATE essentials.office_terms SET
    term_start = DATE '2024-12-09', term_end = DATE '2028-12-11',
    how_started = 'elected', start_precision = 'day', source = v_src
  WHERE office_id = o_mcmorrin AND politician_id = p_mcmorrin;

  UPDATE essentials.office_terms SET
    term_start = DATE '2024-12-09', term_end = DATE '2028-12-11',
    how_started = 'elected', start_precision = 'day', source = v_src
  WHERE office_id = o_vera AND politician_id = p_vera;

  UPDATE essentials.office_terms SET
    term_start = DATE '2024-12-09', term_end = DATE '2028-12-11',
    how_started = 'elected', start_precision = 'day', source = v_src
  WHERE office_id = o_fish AND politician_id = p_fish;

  -- ── CLOSE THE TWO 2022 TERMS FIRST. The inserts below would collide otherwise. ──
  UPDATE essentials.office_terms SET
    term_start = DATE '2022-12-12', term_end = DATE '2026-12-13',
    how_started = 'elected', how_ended = 'term_expired', start_precision = 'day', source = v_src
  WHERE office_id = o_obrien AND politician_id = p_obrien;

  UPDATE essentials.office_terms SET
    term_start = DATE '2022-12-12', term_end = DATE '2026-12-13',
    how_started = 'elected', how_ended = 'term_expired', start_precision = 'day', source = v_src
  WHERE office_id = o_puza AND politician_id = p_puza;

  -- ── THE HANDOVER. term_end NULL: serving, end not yet published. ──
  INSERT INTO essentials.office_terms (office_id, politician_id, term_start, term_end, how_started, start_precision, source)
  VALUES (o_puza, p_puza, DATE '2026-12-14', NULL, 'elected', 'day', v_src);

  INSERT INTO essentials.office_terms (office_id, politician_id, term_start, term_end, how_started, start_precision, source)
  VALUES (o_obrien, p_stehlin, DATE '2026-12-14', NULL, 'elected', 'day', v_src);

  -- P4 — POST-IMAGE, read back inside the transaction.
  SELECT count(*) INTO n FROM essentials.office_terms ot
   WHERE ot.office_id IN (o_puza, o_fish, o_mcmorrin, o_obrien, o_vera)
     AND ot.term_start IS NULL;
  IF n <> 0 THEN
    RAISE EXCEPTION '1955 P4: % term row(s) still have no start date', n;
  END IF;

  SELECT count(*) INTO n FROM essentials.office_terms ot
   WHERE ot.office_id IN (o_puza, o_fish, o_mcmorrin, o_obrien, o_vera);
  IF n <> 7 THEN
    RAISE EXCEPTION '1955 P4: expected 7 term rows across the 5 seats, found %', n;
  END IF;

  -- P5 — THE SEAT MATH ON EACH SIDE OF THE DATE. This is the whole point of the file, so it is
  -- asserted rather than assumed: five holders before and after, O'Brien out, Stehlin in.
  SELECT count(*) INTO n FROM essentials.office_terms ot
   WHERE ot.office_id IN (o_puza, o_fish, o_mcmorrin, o_obrien, o_vera)
     AND (ot.term_start IS NULL OR ot.term_start <= DATE '2026-12-13')
     AND (ot.term_end   IS NULL OR ot.term_end   >= DATE '2026-12-13');
  IF n <> 5 THEN
    RAISE EXCEPTION '1955 P5: on 2026-12-13 the council has % holders, expected 5', n;
  END IF;

  SELECT count(*) INTO n FROM essentials.office_terms ot
   WHERE ot.office_id IN (o_puza, o_fish, o_mcmorrin, o_obrien, o_vera)
     AND (ot.term_start IS NULL OR ot.term_start <= DATE '2026-12-14')
     AND (ot.term_end   IS NULL OR ot.term_end   >= DATE '2026-12-14');
  IF n <> 5 THEN
    RAISE EXCEPTION '1955 P5: on 2026-12-14 the council has % holders, expected 5', n;
  END IF;

  IF EXISTS (SELECT 1 FROM essentials.office_terms ot
              WHERE ot.politician_id = p_obrien
                AND (ot.term_end IS NULL OR ot.term_end >= DATE '2026-12-14')) THEN
    RAISE EXCEPTION '1955 P5: O''Brien still holds a seat on 2026-12-14';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM essentials.office_terms ot
                  WHERE ot.politician_id = p_stehlin
                    AND ot.term_start <= DATE '2026-12-14'
                    AND (ot.term_end IS NULL OR ot.term_end >= DATE '2026-12-14')) THEN
    RAISE EXCEPTION '1955 P5: Stehlin does not hold a seat on 2026-12-14';
  END IF;

  -- P6 — nobody holds two Culver City seats at once on either date. There is NO constraint
  -- between offices, so over-occupancy has to be noticed rather than caught.
  SELECT count(*) INTO n FROM (
    SELECT ot.politician_id FROM essentials.office_terms ot
     WHERE ot.office_id IN (o_puza, o_fish, o_mcmorrin, o_obrien, o_vera)
       AND (ot.term_start IS NULL OR ot.term_start <= DATE '2026-12-14')
       AND (ot.term_end   IS NULL OR ot.term_end   >= DATE '2026-12-14')
     GROUP BY ot.politician_id HAVING count(*) > 1) x;
  IF n <> 0 THEN
    RAISE EXCEPTION '1955 P6: % person(s) hold two Culver City seats on 2026-12-14', n;
  END IF;

  RAISE NOTICE '1955 OK: 5 seats dated; O''Brien closes 2026-12-13, Puza re-seated and Stehlin seated 2026-12-14';
END $$;

COMMIT;
