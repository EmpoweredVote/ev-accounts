-- 1961_culver_city_term_ends_2030.sql
--
-- Close the two open term_ends that migration 1955 deliberately left NULL: Freddy Puza's
-- second term and Jeannine Wisnosky Stehlin's first both run to 2030-12-09.
--
-- WHY NOW. 1955 wrote both terms with `term_end NULL` and said why, in its own words:
--
--     "⚖ THE TWO NEW TERMS END NULL ON PURPOSE. Culver City has not published an end date for
--      terms beginning 2026-12-14 [...] NULL is 'serving, end not yet published' [...] ▶ Re-read
--      those pages after the 2026-12-14 reorganization and close them then."
--
-- The reorganization happened 2026-12-14 at 7:00 PM (Legistar event 6003, matter 27-578). The
-- member pages were re-read on 2026-12-16 and NOW CARRY THE DATE. This file is that follow-up
-- and nothing more: it writes two dates and touches no other column, row or seat.
--
-- RECORD BASIS — each member's own page at culvercity.gov, read 2026-12-16:
--   Puza     1st term 12/12/2022 - 12/14/2026 ; 2nd term 12/14/2026 - 12/09/2030
--   Stehlin  1st term 12/14/2026 - 12/9/2030
-- The city writes Stehlin's as "12/9/2030" and Puza's as "12/09/2030"; same date, and both are
-- the city's own strings, quoted here unnormalised so a later reader can match them on the page.
--
-- ⚖ THIS IS A PUBLISHED DATE, NOT A PROJECTED ONE. The standing ruling is that cycle-derived end
--   dates are DISPLAYED as projections and NOT STORED as facts. That ruling does not bite here:
--   2030-12-09 is not computed from a cycle rule, it is printed on the city's own member pages.
--   (For reference the cycle rule would also give the second Monday of December 2030, which IS
--   2030-12-09 — they agree, but the published string is what is being recorded.)
--
-- ⚖ NO DAY-BEFORE ADJUSTMENT HERE, AND THAT IS NOT AN INCONSISTENCY. 1955 closed OUTGOING terms
--   one day early (O'Brien and Puza-1 at 2026-12-13 rather than the city's stated 2026-12-14)
--   because `office_terms_no_overlap` excludes on `daterange(term_start, term_end, '[]')` —
--   inclusive at both ends — and a successor row already started on 12-14. There is no successor
--   row in 2030 and none can be written until that election is certified, so there is nothing to
--   overlap and the city's literal date is written as published. This matches how 1955 wrote the
--   2028 ends for McMorrin, Vera and Fish (2028-12-11, the city's own string, not 12-10).
--
-- ⚠ WHAT THIS CHANGES IN BEHAVIOUR. Both seats were unbounded, which matches
--   `current_office_holders` FOREVER — the shape 1955's header calls out as "a seat that can
--   never turn over". After this file they expire 2030-12-09 and read vacant from 2030-12-10
--   unless the 2030 result is seated. That is the system working as designed, and it is the
--   same visible-gap-on-a-known-date trade 1955 made for the other three seats.
--
-- ⚠ THE VIEW IS NULL-TOLERANT ON BOTH ENDS, so these two rows were SERVING before this file and
--   keep serving after it. Re-read from pg_get_viewdef, production, 2026-12-16:
--     current_office_holders : (term_start IS NULL OR term_start <= CURRENT_DATE)
--                          AND (term_end   IS NULL OR term_end   >= CURRENT_DATE)
--   Do not quote the bare `term_start <= CURRENT_DATE AND term_end >= CURRENT_DATE` form; it
--   inverts the meaning of a NULL end and made an earlier header say the opposite of the truth.
--
-- ⚠ THE DATABASE RUNS UTC. CURRENT_DATE on this server turns at 4pm/5pm Pacific the day before.
--   It does not matter to this file — both dates are four years out and no guard here compares
--   against CURRENT_DATE — but it is why the apply timestamp may read as the following day.
--
-- 🔴 NOT IN THIS FILE: the Mayor and Vice Mayor chosen at the same meeting (Mayor Bryan "Bubba"
--   Fish, Vice Mayor Yasmine-Imani McMorrin, both for calendar 2027). Culver City's mayoralty is
--   a one-year title the council confers on itself, not a seat, and `essentials.offices` has no
--   dated place to put it — `role_canonical` is not selected by any essentials route, so writing
--   it there would change nothing a visitor sees. That is an open modelling decision, not data
--   entry, and it is deliberately kept out of this migration.
--
-- ROLLBACK (restores the exact pre-image measured below):
--
--   BEGIN;
--   UPDATE essentials.office_terms SET term_end = NULL
--    WHERE id IN ('358c28d2-9102-4cc9-b5ef-94d3ff2ad78c',
--                 'b534930e-4bf1-4bcb-a12f-836bcad83d50');
--   COMMIT;
--
-- ── INCUMBENCY ──────────────────────────────────────────────────────────────────
--
-- @incumbency-decision: no-effect — the two politicians this file touches hold TWO race rows in
--   essentials.race_candidates in total, both for the 2026-11-03 Culver City City Council race,
--   and this write cannot reach either of them.
--
--   Measured read-only against production on 2026-12-16, so a reviewer can re-run it:
--
--     race rows for both people, ALL TIME (no 1-year window) ........ 2
--       Freddy Puza               2026-11-03   is_incumbent = true
--       Jeannine W. Stehlin       2026-11-03   is_incumbent = false
--     rows that agreed before this write and contradict it after .... 0
--
--   🔑 WHY IT CANNOT BITE, STATED AS COVERAGE RATHER THAN AS A TALLY. The gate's real concern is
--     a term covering FEWER election days after a write than before. Both rows start 2026-12-14.
--     Adding an end of 2030-12-09 removes coverage of dates AFTER 2030-12-09 and of nothing else.
--     The only election days in scope are 2026-11-03, which these terms never covered (it precedes
--     term_start), so the covered set over the race rows that exist is UNCHANGED — not merely
--     unchanged in effect, but unreachable by construction.
--
--   ⚠ This is the STRONG form of no-effect, unlike 1955 on the same city, which claimed it while
--     taking five rows from unbounded to bounded and rested on the scope being empty. Nothing
--     here depends on scope emptiness, so the standing warning attached to 1955 — that McMorrin's
--     and Vera's is_incumbent must be recomputed from their real first terms (both 2020-12-14) if
--     a 2024 or 2022 Culver City race is ever backfilled — is NOT weakened or discharged by this
--     file. It still stands, and this file touches neither of them.
--
--   Verify with the predicate from computeIncumbencyDrift in
--   backend/scripts/reconcile-incumbency.mjs, scoped to the two politician ids declared below.

BEGIN;

DO $$
DECLARE
  t_puza     uuid := '358c28d2-9102-4cc9-b5ef-94d3ff2ad78c';  -- office_terms row, Puza 2nd term
  t_stehlin  uuid := 'b534930e-4bf1-4bcb-a12f-836bcad83d50';  -- office_terms row, Stehlin 1st term
  p_puza     uuid := '1bb7df04-db6e-447f-b358-3f12526eb32e';
  p_stehlin  uuid := '9cacca58-d29a-42ef-92a1-027af917fcf7';
  v_gov      uuid := '1c63e980-8558-40e4-ba2e-a68e8a30ed6c';
  v_end      date := DATE '2030-12-09';
  n int;
BEGIN
  -- P1 — both rows exist, belong to the people named, sit on Culver City council seats,
  --      start on the handover date, and are STILL OPEN. If any of that has moved since
  --      2026-12-16 this file must not run.
  SELECT count(*) INTO n
    FROM essentials.office_terms ot
    JOIN essentials.offices  o ON o.id = ot.office_id
    JOIN essentials.chambers c ON c.id = o.chamber_id
   WHERE ot.id IN (t_puza, t_stehlin)
     AND c.government_id = v_gov
     AND ot.term_start = DATE '2026-12-14'
     AND ot.term_end IS NULL
     AND ((ot.id = t_puza AND ot.politician_id = p_puza)
       OR (ot.id = t_stehlin AND ot.politician_id = p_stehlin));
  IF n <> 2 THEN
    RAISE EXCEPTION 'P1 FAILED: expected 2 open Culver City terms starting 2026-12-14 held by the '
                    'named people, found %. Re-measure before re-running.', n;
  END IF;

  -- P2 — nothing else on this government is open-ended, so "close the open terms" is exactly
  --      these two rows and this file is not silently leaving a third behind.
  SELECT count(*) INTO n
    FROM essentials.office_terms ot
    JOIN essentials.offices  o ON o.id = ot.office_id
    JOIN essentials.chambers c ON c.id = o.chamber_id
   WHERE c.government_id = v_gov AND ot.term_end IS NULL;
  IF n <> 2 THEN
    RAISE EXCEPTION 'P2 FAILED: expected exactly 2 open-ended Culver City terms, found %.', n;
  END IF;

  -- ── THE WRITE ─────────────────────────────────────────────────────────────────
  UPDATE essentials.office_terms
     SET term_end = v_end
   WHERE id IN (t_puza, t_stehlin)
     AND term_end IS NULL;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 2 THEN
    RAISE EXCEPTION 'WRITE FAILED: expected to close 2 terms, closed %.', n;
  END IF;

  -- G1 — both rows now carry the published date, and nothing else about them moved.
  SELECT count(*) INTO n
    FROM essentials.office_terms
   WHERE id IN (t_puza, t_stehlin)
     AND term_start = DATE '2026-12-14'
     AND term_end = v_end;
  IF n <> 2 THEN
    RAISE EXCEPTION 'G1 FAILED: expected 2 terms ending 2030-12-09, found %.', n;
  END IF;

  -- G2 — THE SEAT MATH IS UNCHANGED. The whole point of the null-tolerant view is that these
  --      two were already serving; if this file drops Culver City below 5 serving members it has
  --      done the opposite of its job.
  SELECT count(*) INTO n
    FROM essentials.current_office_holders coh
    JOIN essentials.offices  o ON o.id = coh.office_id
    JOIN essentials.chambers c ON c.id = o.chamber_id
   WHERE c.government_id = v_gov;
  IF n <> 5 THEN
    RAISE EXCEPTION 'G2 FAILED: expected 5 serving Culver City members after the write, found %.', n;
  END IF;

  -- G3 — no overlap was created. Belt and braces: office_terms_no_overlap would already have
  --      raised, but this states the invariant in the file so a reader need not go find it.
  SELECT count(*) INTO n
    FROM essentials.office_terms a
    JOIN essentials.office_terms b
      ON a.office_id = b.office_id AND a.id < b.id
     AND daterange(a.term_start, a.term_end, '[]') && daterange(b.term_start, b.term_end, '[]')
    JOIN essentials.offices  o ON o.id = a.office_id
    JOIN essentials.chambers c ON c.id = o.chamber_id
   WHERE c.government_id = v_gov;
  IF n <> 0 THEN
    RAISE EXCEPTION 'G3 FAILED: % overlapping Culver City term pair(s) after the write.', n;
  END IF;

  RAISE NOTICE '1961 OK: Puza and Wisnosky Stehlin closed at 2030-12-09; 5 of 5 still serving.';
END $$;

COMMIT;
