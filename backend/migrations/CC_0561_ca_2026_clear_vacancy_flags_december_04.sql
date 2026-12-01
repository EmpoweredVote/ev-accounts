-- CC_0561 — clear `is_vacant` on the two offices whose terms begin 2026-12-04.
--
--     Altadena Library District - Trustee Area 3        Stephanie A. Capps
--     Three Valleys Municipal Water District - Div. 3   Monica Aleman Gibbs
--
-- Both were seated by `CC_0559` from Los Angeles's certified count. Both are **the only office
-- in their district**, which is exactly why the flag cannot be cleared a day early.
--
-- 🔴🔴 DO NOT APPLY THIS FILE BEFORE 2026-12-04. It refuses, and the refusal is the point:
--    `seat_officeholder` writes `office_terms` and NEVER touches `essentials.offices`, so a seat
--    reads HELD and VACANT at once between the write and the handover. Clearing the flag while
--    the seat is still empty makes its district read `offices > 0 AND active_holders = 0 AND
--    vacant_offices = 0` — verbatim `DEAD_GEOGRAPHY` in a MASTER-ONLY gate, which fails the next
--    person's pull request and names an innocent author. That is the `CC_0434` incident.
--
-- ⚠ P3 does not compare today with a literal. It asks whether each seat is **actually held**,
--   which is the fact the gate cares about — a date in a file is a claim, and the term rows are
--   the evidence. Same interlock as `CC_0480` (2026-12-07) and `CC_0486` (2027-01-06).
--
-- This file writes ONE COLUMN on TWO ROWS. It seats nobody, deletes nothing, and leaves
-- `vacant_since` alone: that column records when the seat fell empty, which stays true.
--
-- @incumbency-decision: no-effect — `is_vacant` is a cached boolean on `essentials.offices` and
-- `isIncumbentSql()` reads `office_terms` against the election date. No term and no date moves.

BEGIN;

CREATE TEMP TABLE cc0561_sel ON COMMIT DROP AS
SELECT o.id AS office_id, d.label AS seat, o.is_vacant, o.vacant_since, o.district_id
  FROM essentials.offices o
  JOIN essentials.districts d ON d.id = o.district_id
 WHERE o.is_vacant
   AND EXISTS (SELECT 1 FROM essentials.office_terms t
                WHERE t.office_id = o.id AND t.term_start = DATE '2026-12-04');

CREATE TEMP TABLE cc0561_before ON COMMIT DROP AS
SELECT (SELECT count(*) FROM essentials.offices WHERE is_vacant) AS vacant_all,
       (SELECT count(*) FROM essentials.offices)                 AS offices,
       (SELECT count(*) FROM essentials.office_terms)            AS terms_all;

DO $cc0561$
DECLARE n bigint; d text; v_seat record;
BEGIN
  -- P1 — the selection is derived, so it is pinned by count AND digest. A seat flagged by
  -- somebody else between writing and applying would widen it silently.
  SELECT count(*) INTO n FROM cc0561_sel;
  IF n <> 2 THEN
    RAISE EXCEPTION 'CC_0561 P1: % flagged office(s) carry a term starting 2026-12-04, expected 2', n;
  END IF;
  SELECT md5(string_agg(office_id::text, E'\n' ORDER BY office_id::text)) INTO d FROM cc0561_sel;
  IF d <> '1561b15e6aaa0a00c4a045ee09531dad' THEN
    RAISE EXCEPTION 'CC_0561 P1: selection digest is %, expected 1561b15e6aaa0a00c4a045ee09531dad', d;
  END IF;

  -- P2 — this file has not already run. 🔴 ASKED BEFORE P3, because on a second run the flags
  -- are already down, the selection is empty and every later gate would pass vacuously.
  -- 🔴🔴 IT RE-READS `essentials.offices`, NOT THE SNAPSHOT, AND A CONTROL IS WHY.
  -- The selection table captures `is_vacant` as a VALUE when it is built. Asking the snapshot
  -- whether a flag is still up answers with what was true a few statements ago, so a flag
  -- lowered between then and now reads as still raised — and control B, which cleared one
  -- before the run, came back DRY RUN OK through every gate in this file.
  SELECT count(*) INTO n FROM cc0561_sel s
    JOIN essentials.offices o ON o.id = s.office_id
   WHERE NOT o.is_vacant;
  IF n <> 0 THEN
    RAISE EXCEPTION 'CC_0561 P2: % of the 2 seats is already unflagged — read the row before writing over it', n;
  END IF;

  -- P3 — 🔴🔴 THE INTERLOCK, AND THE REASON THIS FILE IS DATED. Each seat must ALREADY be held
  -- today. Before 2026-12-04 it is not, and this file must refuse.
  FOR v_seat IN SELECT * FROM cc0561_sel LOOP
    SELECT count(*) INTO n FROM essentials.office_terms t
     WHERE t.office_id = v_seat.office_id
       AND t.term_start IS NOT NULL AND t.term_start <= CURRENT_DATE
       AND (t.term_end IS NULL OR t.term_end >= CURRENT_DATE);
    IF n <> 1 THEN
      RAISE EXCEPTION 'CC_0561 P3: % has % term(s) covering today (%), expected exactly 1. '
                      '🔴 DO NOT APPLY BEFORE 2026-12-04 — that is the day CC_0559''s terms '
                      'begin. Clearing is_vacant while the seat is empty makes the district '
                      'read offices > 0, active_holders = 0, vacant_offices = 0, which is '
                      'DEAD_GEOGRAPHY in a master-only gate.', v_seat.seat, n, CURRENT_DATE;
    END IF;
  END LOOP;

  -- P4 — the term covering today is the one this file expects. A seat filled by an appointment
  -- in the meantime is a different fact, and this file is not the place to absorb it.
  SELECT count(*) INTO n FROM essentials.office_terms t
    JOIN cc0561_sel s ON s.office_id = t.office_id
   WHERE t.term_start = DATE '2026-12-04' AND t.source LIKE '%CC_0559%';
  IF n <> 2 THEN
    RAISE EXCEPTION 'CC_0561 P4: % of the 2 seats is held under a CC_0559 term for 2026-12-04', n;
  END IF;

  -- P5 — 🔴 NO OTHER DATED FILE'S SEATS MAY LEAK IN. Six further flagged offices carry a future
  -- term and each belongs to its own dated file — AD 3 and SD 10 on 2026-12-07 (CC_0480), two
  -- Massachusetts districts on 2027-01-06 (CC_0486), TX-23 and FL-20 on 2027-01-03 (CC_0455).
  -- Clearing one of those here would be the very mistake this file exists to avoid.
  SELECT count(*) INTO n FROM cc0561_sel s
   WHERE EXISTS (SELECT 1 FROM essentials.office_terms t
                  WHERE t.office_id = s.office_id AND t.term_start > DATE '2026-12-04');
  IF n <> 0 THEN
    RAISE EXCEPTION 'CC_0561 P5: % selected office(s) also carry a term after 2026-12-04 — another file owns them', n;
  END IF;

  RAISE NOTICE 'CC_0561 pre-flight OK — 2 seats, both held today';
END
$cc0561$;

UPDATE essentials.offices o
   SET is_vacant = false
  FROM cc0561_sel s
 WHERE o.id = s.office_id;

DO $cc0561v$
DECLARE n bigint; b record; v_seat record;
BEGIN
  SELECT * INTO b FROM cc0561_before;

  -- V1 — both flags are down.
  SELECT count(*) INTO n FROM essentials.offices o JOIN cc0561_sel s ON s.office_id = o.id
   WHERE o.is_vacant;
  IF n <> 0 THEN
    RAISE EXCEPTION 'CC_0561 V1: % of the 2 seats is still flagged', n;
  END IF;

  -- V2 — repo-wide, exactly two flags moved and nothing else did.
  SELECT count(*) INTO n FROM essentials.offices WHERE is_vacant;
  IF n <> b.vacant_all - 2 THEN
    RAISE EXCEPTION 'CC_0561 V2: flagged offices went % -> %, expected a delta of -2', b.vacant_all, n;
  END IF;
  SELECT count(*) INTO n FROM essentials.offices;
  IF n <> b.offices THEN
    RAISE EXCEPTION 'CC_0561 V2: offices moved from % to % — this file changes one column', b.offices, n;
  END IF;
  SELECT count(*) INTO n FROM essentials.office_terms;
  IF n <> b.terms_all THEN
    RAISE EXCEPTION 'CC_0561 V2: office_terms moved from % to % — this file seats nobody', b.terms_all, n;
  END IF;

  -- V3 — ⚠ `vacant_since` was NOT blanked. It records when the seat fell empty, which is still
  -- true and is the only trace of how long it stood empty.
  SELECT count(*) INTO n FROM essentials.offices o JOIN cc0561_sel s ON s.office_id = o.id
   WHERE o.vacant_since IS DISTINCT FROM s.vacant_since;
  IF n <> 0 THEN
    RAISE EXCEPTION 'CC_0561 V3: % row(s) had vacant_since changed', n;
  END IF;

  -- V4 — 🔴🔴 THE GATE'S OWN PREDICATE, RECOMPUTED PER DISTRICT. `offices > 0 AND
  -- active_holders = 0 AND vacant_offices = 0` is DEAD_GEOGRAPHY; after this file each district
  -- must have an active holder, so the shape cannot arise.
  FOR v_seat IN SELECT * FROM cc0561_sel LOOP
    SELECT count(*) INTO n
      FROM essentials.offices o
      JOIN essentials.office_terms t ON t.office_id = o.id
     WHERE o.district_id = v_seat.district_id
       AND t.term_start IS NOT NULL AND t.term_start <= CURRENT_DATE
       AND (t.term_end IS NULL OR t.term_end >= CURRENT_DATE);
    IF n < 1 THEN
      RAISE EXCEPTION 'CC_0561 V4: % has no active holder, so its district now reads DEAD_GEOGRAPHY', v_seat.seat;
    END IF;
  END LOOP;

  RAISE NOTICE 'CC_0561 OK — 2 vacancy flags cleared on the day the terms began';
END
$cc0561v$;

COMMIT;
