-- CC_0610 — Los Angeles: the seven seats re-elected on 2026-06-02 get their NEXT term.
--
--      7  current terms closed at 2026-12-13 (how_ended 'term_expired')
--      7  next terms opened at 2026-12-14, same person, how_started 'elected', term_end NULL
--     --
--     14  office_terms rows touched, across 7 offices
--
--  City Controller  Kenneth Mejia      · Council District 1   Eunisses Hernandez
--  Council District 5   Katy Yaroslavsky   · Council District 7   Monica Rodriguez
--  Council District 11  Traci Park         · Council District 13  Hugo Soto-Martinez
--  Council District 15  Tim McOsker
--
-- This is the pass CC_0606's header owes, in the shape that header specifies: close AND open in
-- ONE file, from LA County RR/CC certified results, the CC_0558/CC_0559 standard.
--
-- ═════════════════════════════════════════════════════════════════════════════════════════════
-- WHY IT CANNOT BE HALF-DONE, AND WHY IT IS DATED
-- ═════════════════════════════════════════════════════════════════════════════════════════════
--
-- Every one of these seven terms expires 2026-12-13. Write that term_end alone and all seven fall
-- out of essentials.current_office_holders on 2026-12-14 — SEVEN FALSE VACANT CARDS on a city
-- whose council is fully seated. CC_0606 withheld the date for exactly that reason and said so.
--
-- 🔴 THE OPPOSITE ERROR IS ALREADY RUNNING. Leave the rows as they are and all seven read as
-- open-ended, so from 2026-12-14 the site serves each of these people as the holder of a term
-- that ended — right person, but on a term the City Clerk says is over, and with no record that
-- they were re-elected. Stale was the safer of the two errors while only one half could be
-- written. Both halves are written here, so neither error survives this file.
--
-- ⚠ APPLY THIS BEFORE 2026-12-14. Applied on or after that date it still produces the correct
--    end state — the gates do not depend on today's date except where noted — but between
--    2026-12-14 and the apply, the stale reading above is live.
--
-- ═════════════════════════════════════════════════════════════════════════════════════════════
-- THE SOURCES — A WIN AND A BOUNDARY, AND THEY ARE TWO DIFFERENT DOCUMENTS
-- ═════════════════════════════════════════════════════════════════════════════════════════════
--
-- 1. WHO. Los Angeles County Registrar-Recorder/County Clerk, certified results for the June 2
--    2026 primary (results.lavote.gov/text-results/4338, certified 2026-06-26). Los Angeles city
--    offices are nominated at the primary and ELECTED OUTRIGHT there on a majority; all seven of
--    these incumbents took more than 50%, so their November runoff was cancelled.
--    🔑 WE ALREADY HOLD THAT CERTIFICATION. It is in essentials.race_candidates — result 'won',
--    result_certainty 'certified', result_source naming the RR/CC page above — loaded when the
--    primary was processed. P3 below does not take this paragraph's word for it: it re-reads
--    those rows at apply time and refuses if any one of the seven is not a certified win.
--    ⚖ This is the CC_0558/CC_0559 standard and not Ballotpedia, which reported the same seven
--    outcomes. A secondary aggregator is not good enough to seat.
--
-- 2. WHEN. City of Los Angeles, Office of the City Clerk — Election Division, "Current Elected
--    Officials" (cityclerk.lacity.org/election/Current_Elected_Officials.pdf), registration as of
--    2026-10-05. Re-fetched and re-read BY COORDINATE on 2026-12-10 for this file — the columns
--    scramble under `pdftotext -layout` and the naive text looks plausible and is wrong. Against
--    every one of these seven seats it prints "Exp. Date of Current Term" = 12-13-26:
--
--        Controller  Kenneth Mejia          12-12-22  Term 1  12-13-26
--        1           Eunisses Hernandez     12-12-22  Term 1  12-13-26
--        5           Katy Young Yaroslavsky 12-12-22  Term 1  12-13-26
--        7           Monica Rodriguez        7-1-17   Term 2  12-13-26
--        11          Traci Park             12-12-22  Term 1  12-13-26
--        13          Hugo Soto-Martinez     12-12-22  Term 1  12-13-26
--        15          Tim McOsker            12-12-22  Term 1  12-13-26
--
--    The next term commences the following day, 2026-12-14. That is not a cycle calculation
--    either: FOUR Los Angeles seats from this same election ALREADY carry term_start 2026-12-14
--    in our data — Mayor (Raman), City Attorney (Roy), District 3 (Girvan), District 9 (Ugarte),
--    seated by CC_0456 and CC_0559 — and FIVE already carry term_end 2026-12-13. P4 re-measures
--    both floors rather than trusting this paragraph.
--
-- ═════════════════════════════════════════════════════════════════════════════════════════════
-- WHAT IS DELIBERATELY NOT WRITTEN
-- ═════════════════════════════════════════════════════════════════════════════════════════════
--
-- 🔴 THE NEW TERMS' term_end IS LEFT NULL, ON PURPOSE. The roster prints the expiry of the
--    CURRENT term and no further; 2030-12-09 is derivable from the four-year cycle and is printed
--    nowhere we have read. An open-ended term is what "still seated, end not sourced" looks like
--    in this schema, and it is what every other correctly-seated LA row carries. Deriving the
--    date would be the CC_0394 mistake — a formula written into a column that reads as sourced.
--
-- 🔴 how_started IS NOT BACKFILLED ONTO THE SEVEN OLD ROWS. They carry NULL today. This file
--    closes those terms; it did not source how they began, and V1 asserts their term_start and
--    start_precision are untouched.
--
-- 🔴 NOTHING HERE TOUCHES DISTRICT 6. Imelda Padilla's row is the one tenure-shaped row in Los
--    Angeles and District 6 was not on the 2026 ballot. CC_0611 rules on it.
--
-- @incumbency-decision: gated — this closes seven open-ended terms at 2026-12-13 and opens seven
-- at 2026-12-14, and all seven people ran in the 2026-06-02 primary, which the reconciler can
-- still see. Closing an open-ended term is the write most likely to restate who held a seat on an
-- election day, so the delta below is what proves none of these seven answers moves: 2026-12-13
-- is AFTER 2026-06-02, so each old term still covers its own election day, and each new term
-- begins after it and adds nothing. The gate measures that rather than asserting it.
-- ─────────────────────────────────────────────────────────────────────────────────────────────

BEGIN;

-- ── The plan: the seven seats, the term row being closed, and the pre-image it must still match ──
--    🔴 RE-MEASURED READ-ONLY ON 2026-12-10, IMMEDIATELY BEFORE THIS FILE WAS WRITTEN. CC_0606
--    moved values on a row CC_0605 had pinned, and CC_0605's P2 refused — correctly. When two
--    migrations touch one row the second one's recorded pre-image goes stale, so a pre-image is
--    measured before every apply, not copied from a header.
CREATE TEMP TABLE cc0610_plan ON COMMIT DROP AS
SELECT *
  FROM (VALUES
    -- seat                  current term row                        politician                              office                                  person
    ('City Controller',      '861382f4-f4b1-4391-b7db-c5f609163d28', '590fd6ec-3194-43af-97fc-25490490c565', 'e5435b0e-c7a7-4c93-9b4f-cc647db0b9f6', 'Kenneth Mejia'),
    ('Council District 1',   'a1f12e39-6595-43b8-acf7-cff281bdea68', '317698c6-2ae7-4f7f-ab39-bb3811ed50f3', 'ad02de6a-a6f2-4b6b-818a-7fcbb5ee37d4', 'Eunisses Hernandez'),
    ('Council District 5',   'f7568793-2a50-40ee-b995-8cc6f2ed36e1', '10678016-146d-4543-941c-00414b4c4ad2', '1af0d762-496b-4b66-aebb-2ef0f59495e1', 'Katy Yaroslavsky'),
    ('Council District 7',   '354782e9-c95b-4254-9c48-c089fc06e6a8', '7c0d3bdd-a363-4d97-93a9-67034c6a0ead', '70edfab4-5272-4e24-a2f4-df66375346b8', 'Monica Rodriguez'),
    ('Council District 11',  '88691e99-f10b-4f71-ad53-e19d336afab7', 'd0977350-df68-4cfe-822e-816ba13f9213', 'a84b067d-836d-4146-bd45-917a8eac5adf', 'Traci Park'),
    ('Council District 13',  'bcf14f27-c450-496b-a805-f1cf64b6fe78', '6c795b3b-d59d-4667-b79e-8a2e27e0c283', '52b25f66-6c16-4fb5-9e07-1de6a00886b3', 'Hugo Soto-Martinez'),
    ('Council District 15',  '09de9b06-e96f-4f89-adc7-c21231926cf7', '5cf02835-9024-4a00-80f7-bc2dcc3165df', '675c4b0e-22e1-42b2-af8b-e76450603001', 'Tim McOsker')
  ) AS v(seat, cur_term_row, politician_id, office_id, person);

ALTER TABLE cc0610_plan
  ALTER COLUMN cur_term_row  TYPE uuid USING cur_term_row::uuid,
  ALTER COLUMN politician_id TYPE uuid USING politician_id::uuid,
  ALTER COLUMN office_id     TYPE uuid USING office_id::uuid;

-- ── P1 — every pinned row exists, on the named Los Angeles office and person ──────────────────
DO $$
DECLARE v_n int; v_bad text;
BEGIN
  SELECT count(*) INTO v_n FROM cc0610_plan;
  IF v_n <> 7 THEN
    RAISE EXCEPTION 'P1: plan should hold 7 rows, holds %', v_n;
  END IF;

  SELECT string_agg(p.seat, ', ' ORDER BY p.seat) INTO v_bad
    FROM cc0610_plan p
    LEFT JOIN essentials.office_terms t ON t.id = p.cur_term_row
    LEFT JOIN essentials.offices      f ON f.id = p.office_id
   WHERE t.id IS NULL
      OR t.office_id     IS DISTINCT FROM p.office_id
      OR t.politician_id IS DISTINCT FROM p.politician_id
      OR coalesce(f.representing_city, '') IS DISTINCT FROM 'Los Angeles';
  IF v_bad IS NOT NULL THEN
    RAISE EXCEPTION 'P1: pinned term row missing, or not on the named LA office/person: %', v_bad;
  END IF;
END $$;

-- ── P2 — each row is EXACTLY the pre-image measured on 2026-12-10 ─────────────────────────────
--    All seven: term_start 2022-12-12, term_end NULL, start_precision 'day', how_ended NULL.
--    If any of that has moved, somebody else has been here and this file must not run blind.
DO $$
DECLARE v_bad text;
BEGIN
  SELECT string_agg(format('%s (start=%s end=%s prec=%s how_ended=%s)', p.seat,
                           coalesce(t.term_start::text, 'null'),
                           coalesce(t.term_end::text, 'null'),
                           t.start_precision,
                           coalesce(t.how_ended, 'null')), E'\n  ' ORDER BY p.seat)
    INTO v_bad
    FROM cc0610_plan p
    JOIN essentials.office_terms t ON t.id = p.cur_term_row
   WHERE t.term_start      IS DISTINCT FROM DATE '2022-12-12'
      OR t.term_end        IS NOT NULL
      OR t.start_precision IS DISTINCT FROM 'day'
      OR t.how_ended       IS NOT NULL;
  IF v_bad IS NOT NULL THEN
    RAISE EXCEPTION E'P2: pre-image moved on:\n  %\nRe-measure read-only before running this file.', v_bad;
  END IF;
END $$;

-- ── P3 — THE SOURCING GATE: each of the seven is a CERTIFIED win of this seat's 2026-06-02 race ─
--    This is what makes the file a record of an election rather than of a calendar. It reads the
--    certification we already hold, on the race for THIS office at THAT election, for THIS person.
DO $$
DECLARE v_n int; v_bad text;
BEGIN
  SELECT count(*), string_agg(p.seat, ', ' ORDER BY p.seat)
    INTO v_n, v_bad
    FROM cc0610_plan p
   WHERE NOT EXISTS (
     SELECT 1
       FROM essentials.race_candidates rc
       JOIN essentials.races     r ON r.id = rc.race_id
       JOIN essentials.elections e ON e.id = r.election_id
      WHERE rc.politician_id  = p.politician_id
        AND r.office_id       = p.office_id
        AND e.election_date   = DATE '2026-06-02'
        AND rc.result         = 'won'
        AND rc.result_certainty = 'certified'
        AND rc.result_source ILIKE '%RR/CC certified results, June 2 2026 primary%');
  IF v_n > 0 THEN
    RAISE EXCEPTION 'P3: % seat(s) have NO certified 2026-06-02 win on record for the person this file re-seats: %. Do not open a term the certification does not support.', v_n, v_bad;
  END IF;
  RAISE NOTICE 'CC_0610 P3: all 7 seats carry a certified 2026-06-02 win for the person being re-seated';
END $$;

-- ── P4 — both dates are corroborated inside our own data, not by this header alone ────────────
--    Floors, not equalities: an unrelated insert must not fail the gate, but the corroboration
--    cannot silently fall to zero either, which is the failure that would matter.
DO $$
DECLARE v_start int; v_end int;
BEGIN
  SELECT count(*) FILTER (WHERE t.term_start = DATE '2026-12-14'),
         count(*) FILTER (WHERE t.term_end   = DATE '2026-12-13')
    INTO v_start, v_end
    FROM essentials.office_terms t
    JOIN essentials.offices o ON o.id = t.office_id
   WHERE coalesce(o.representing_city, '') = 'Los Angeles';

  RAISE NOTICE 'CC_0610 P4: LA already stores % row(s) starting 2026-12-14 and % ending 2026-12-13', v_start, v_end;
  IF v_start < 4 OR v_end < 4 THEN
    RAISE EXCEPTION 'P4: corroboration gone — expected at least 4 LA rows already starting 2026-12-14 (found %) and 4 already ending 2026-12-13 (found %). The handover date this file uses is no longer the one the rest of the city uses; re-read the roster.',
      v_start, v_end;
  END IF;
END $$;

-- ── P5 — each of the seven offices holds exactly ONE term row, and nothing after it ───────────
--    seat_officeholder() closes the term COVERING the new start date. If one of these offices had
--    acquired a second row, or a successor row, that choice would stop being unambiguous.
DO $$
DECLARE v_bad text;
BEGIN
  SELECT string_agg(format('%s (%s row(s))', p.seat, c.n), ', ' ORDER BY p.seat) INTO v_bad
    FROM cc0610_plan p
    JOIN LATERAL (SELECT count(*) AS n FROM essentials.office_terms t WHERE t.office_id = p.office_id) c ON true
   WHERE c.n <> 1;
  IF v_bad IS NOT NULL THEN
    RAISE EXCEPTION 'P5: expected exactly one term row per seat; found %', v_bad;
  END IF;
END $$;

-- ── Occupancy baseline, to prove this file does not move it ───────────────────────────────────
CREATE TEMP TABLE cc0610_mt_before ON COMMIT DROP AS
SELECT count(*) FILTER (WHERE NOT o.is_vacant) AS unflagged
  FROM essentials.offices_missing_terms m
  JOIN essentials.offices o ON o.id = m.office_id;

-- ═══ BLOCK A — incumbency snapshot, before any write to office_terms ══════════════════════════
CREATE TEMP TABLE incumbency_before ON COMMIT DROP AS
SELECT rc.id              AS race_candidate_id,
       rc.politician_id,
       rc.is_incumbent    AS stored,
       EXISTS (SELECT 1 FROM essentials.office_terms t
                 JOIN essentials.offices o2 ON o2.id = t.office_id
                WHERE t.politician_id = rc.politician_id
                  AND (t.office_id = r.office_id
                       OR (r.seats > 1 AND ro.chamber_id IS NOT NULL AND o2.chamber_id = ro.chamber_id))
                  AND (t.term_start IS NULL OR t.term_start <= e.election_date)
                  AND (t.term_end   IS NULL OR t.term_end   >= e.election_date)
              )            AS expected
  FROM essentials.race_candidates rc
  JOIN essentials.races     r  ON r.id  = rc.race_id
  JOIN essentials.offices   ro ON ro.id = r.office_id
  JOIN essentials.elections e  ON e.id  = r.election_id
 WHERE e.election_date >= CURRENT_DATE - INTERVAL '1 year'
   AND rc.politician_id IS NOT NULL
   AND rc.politician_id IN (SELECT politician_id FROM cc0610_plan);

-- ═══ THE WRITE ════════════════════════════════════════════════════════════════════════════════
-- essentials.seat_officeholder() does BOTH halves in one call: it closes the term covering
-- 2026-12-14 at 2026-12-13 (how_ended via COALESCE, so the NULL these rows carry takes
-- 'term_expired'), then inserts the new term. p_allow_reelection => true because the arriving
-- person IS the sitting member — without it the function RAISEs rather than silently no-op'ing,
-- which is the behaviour CC_0338 added for exactly this case.
CREATE TEMP TABLE cc0610_seated ON COMMIT DROP AS
SELECT p.seat,
       p.office_id,
       p.politician_id,
       essentials.seat_officeholder(
         p.office_id,
         p.politician_id,
         DATE '2026-12-14',
         'CC_0610: LA County RR/CC certified results, June 2 2026 primary '
      || '(results.lavote.gov/text-results/4338, certified 2026-06-26) - elected outright with '
      || 'more than 50%, November runoff cancelled. Term commences 2026-12-14, the day after the '
      || 'expiry printed for this seat (12-13-26) by the City of Los Angeles, Office of the City '
      || 'Clerk - Election Division, "Current Elected Officials" '
      || '(cityclerk.lacity.org/election/Current_Elected_Officials.pdf), registration as of '
      || '2026-10-05, re-read by coordinate 2026-12-10.',
         'elected',
         'day',
         'term_expired',
         true
       ) AS new_term_row
  FROM cc0610_plan p;

-- ═══ BLOCK B — incumbency delta ═══════════════════════════════════════════════════════════════
DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM cc0610_plan;
  SELECT count(DISTINCT politician_id), count(*) INTO v_people, v_scoped FROM incumbency_before;

  IF v_planned = 0 THEN
    RAISE EXCEPTION 'incumbency guard: the plan table is EMPTY, so this gate asserted nothing. '
      'Point it at the politicians whose office_terms rows this migration writes.';
  END IF;
  RAISE NOTICE 'incumbency guard: % person/people planned, % with a race row in the last year (% row(s))',
    v_planned, v_people, v_scoped;

  WITH after_state AS (
    SELECT rc.id              AS race_candidate_id,
           rc.is_incumbent    AS stored,
           EXISTS (SELECT 1 FROM essentials.office_terms t
                     JOIN essentials.offices o2 ON o2.id = t.office_id
                    WHERE t.politician_id = rc.politician_id
                      AND (t.office_id = r.office_id
                           OR (r.seats > 1 AND ro.chamber_id IS NOT NULL AND o2.chamber_id = ro.chamber_id))
                      AND (t.term_start IS NULL OR t.term_start <= e.election_date)
                      AND (t.term_end   IS NULL OR t.term_end   >= e.election_date)
                  )            AS expected
      FROM essentials.race_candidates rc
      JOIN essentials.races     r  ON r.id  = rc.race_id
      JOIN essentials.offices   ro ON ro.id = r.office_id
      JOIN essentials.elections e  ON e.id  = r.election_id
     WHERE rc.id IN (SELECT race_candidate_id FROM incumbency_before)
  ),
  cmp AS (
    SELECT b.race_candidate_id,
           b.politician_id,
           a.stored,
           a.expected,
           (b.stored IS DISTINCT FROM b.expected) AS drifted_before,
           (a.stored IS DISTINCT FROM a.expected) AS drifted_after
      FROM incumbency_before b
      JOIN after_state a USING (race_candidate_id)
  )
  SELECT count(*) FILTER (WHERE NOT c.drifted_before AND c.drifted_after),
         count(*) FILTER (WHERE c.drifted_before AND NOT c.drifted_after),
         string_agg(
           format('    %s — race_candidate %s says is_incumbent=%s, office_terms now say %s',
                  coalesce(p.full_name, '(unnamed)'), c.race_candidate_id, c.stored, c.expected),
           E'\n' ORDER BY coalesce(p.full_name, ''))
           FILTER (WHERE NOT c.drifted_before AND c.drifted_after)
    INTO v_created, v_repaired, v_detail
    FROM cmp c
    LEFT JOIN essentials.politicians p ON p.id = c.politician_id;

  IF v_repaired > 0 THEN
    RAISE NOTICE 'incumbency guard: % race row(s) that drifted BEFORE this migration now agree with office_terms', v_repaired;
  END IF;

  IF v_created > 0 THEN
    RAISE EXCEPTION E'incumbency guard: % race row(s) agreed with essentials.office_terms before this migration and contradict it now.\n%\n\nThis is what `check:incumbency` will say on the NEXT push to master, under somebody else''s name. Settle it here.\n  • Newcomer — the date is right and the race row is wrong. Set race_candidates.is_incumbent = false IN THIS MIGRATION.\n  • Re-elected — the race row is right and the DATE is wrong: you have written their latest term''s start as the start of their whole tenure. Leave term_start NULL, or write the real first term.\nThe two look identical from the predicate. Read the person. See CC_0396''s header for the worked split of seven such rows.',
      v_created, coalesce(v_detail, '    (no detail)');
  END IF;
END $$;

-- ── V1 — the seven old terms closed, and NOTHING else about them moved ────────────────────────
DO $$
DECLARE v_closed int; v_bad text;
BEGIN
  SELECT count(*) INTO v_closed
    FROM cc0610_plan p JOIN essentials.office_terms t ON t.id = p.cur_term_row
   WHERE t.term_end = DATE '2026-12-13' AND t.how_ended = 'term_expired';
  IF v_closed <> 7 THEN
    RAISE EXCEPTION 'V1: expected 7 terms closed at 2026-12-13 with how_ended term_expired, got %', v_closed;
  END IF;

  SELECT string_agg(p.seat, ', ' ORDER BY p.seat) INTO v_bad
    FROM cc0610_plan p JOIN essentials.office_terms t ON t.id = p.cur_term_row
   WHERE t.term_start IS DISTINCT FROM DATE '2022-12-12'
      OR t.start_precision IS DISTINCT FROM 'day'
      OR t.politician_id IS DISTINCT FROM p.politician_id;
  IF v_bad IS NOT NULL THEN
    RAISE EXCEPTION 'V1: this file moved a start date or a person it does not own, on: %', v_bad;
  END IF;
END $$;

-- ── V2 — seven NEW terms, correct in every column, and exactly seven ──────────────────────────
DO $$
DECLARE v_new int; v_rows int;
BEGIN
  SELECT count(*) INTO v_new
    FROM cc0610_seated s JOIN essentials.office_terms t ON t.id = s.new_term_row
   WHERE t.office_id       = s.office_id
     AND t.politician_id   = s.politician_id
     AND t.term_start      = DATE '2026-12-14'
     AND t.term_end        IS NULL
     AND t.start_precision = 'day'
     AND t.how_started     = 'elected'
     AND t.how_ended       IS NULL
     AND t.source LIKE 'CC_0610:%'
     AND t.id <> (SELECT cur_term_row FROM cc0610_plan p WHERE p.office_id = s.office_id);
  IF v_new <> 7 THEN
    RAISE EXCEPTION 'V2: expected 7 new open-ended terms starting 2026-12-14, got %', v_new;
  END IF;

  -- Two rows per seat and no more: the one closed and the one opened.
  SELECT count(*) INTO v_rows
    FROM essentials.office_terms t
   WHERE t.office_id IN (SELECT office_id FROM cc0610_plan);
  IF v_rows <> 14 THEN
    RAISE EXCEPTION 'V2: the seven seats should now hold 14 term rows in total, they hold %', v_rows;
  END IF;
END $$;

-- ── V3 — NOBODY IS EMPTIED, TODAY OR ON HANDOVER DAY ──────────────────────────────────────────
--    The whole point of the file. current_office_holders answers for today; the 2026-12-14 half
--    is spelled out because that view reads CURRENT_DATE and cannot be asked about a future day.
DO $$
DECLARE v_today int; v_handover int;
BEGIN
  SELECT count(*) INTO v_today
    FROM cc0610_plan p
   WHERE NOT EXISTS (SELECT 1 FROM essentials.current_office_holders c WHERE c.office_id = p.office_id);
  IF v_today > 0 THEN
    RAISE EXCEPTION 'V3: % of the seven seats resolve to NO current holder today', v_today;
  END IF;

  SELECT count(*) INTO v_handover
    FROM cc0610_plan p
   WHERE NOT EXISTS (
     SELECT 1 FROM essentials.office_terms t
      WHERE t.office_id = p.office_id
        AND t.politician_id IS NOT NULL
        AND (t.term_start IS NULL OR t.term_start <= DATE '2026-12-14')
        AND (t.term_end   IS NULL OR t.term_end   >= DATE '2026-12-14'));
  IF v_handover > 0 THEN
    RAISE EXCEPTION 'V3: % of the seven seats would be EMPTY on 2026-12-14 — that is the false-vacancy this file exists to prevent', v_handover;
  END IF;
  RAISE NOTICE 'CC_0610 V3: all 7 seats hold a member today AND on 2026-12-14';
END $$;

-- ── V4 — the two terms of each seat are day-adjacent, with no gap and no overlap ───────────────
DO $$
DECLARE v_bad text;
BEGIN
  SELECT string_agg(p.seat, ', ' ORDER BY p.seat) INTO v_bad
    FROM cc0610_plan p
    JOIN essentials.office_terms a ON a.id = p.cur_term_row
    JOIN cc0610_seated s ON s.office_id = p.office_id
    JOIN essentials.office_terms b ON b.id = s.new_term_row
   WHERE b.term_start <> a.term_end + 1;
  IF v_bad IS NOT NULL THEN
    RAISE EXCEPTION 'V4: term boundary is not day-adjacent on: %', v_bad;
  END IF;
END $$;

-- ── V5 — occupancy did not move ───────────────────────────────────────────────────────────────
DO $$
DECLARE v_before int; v_after int;
BEGIN
  SELECT unflagged INTO v_before FROM cc0610_mt_before;
  SELECT count(*) FILTER (WHERE NOT o.is_vacant) INTO v_after
    FROM essentials.offices_missing_terms m
    JOIN essentials.offices o ON o.id = m.office_id;
  RAISE NOTICE 'CC_0610 V5: offices_missing_terms unflagged % -> %', v_before, v_after;
  IF v_after <> v_before THEN
    RAISE EXCEPTION 'V5: offices_missing_terms moved % -> %; this file should not change it', v_before, v_after;
  END IF;
END $$;

-- ── V6 — no Los Angeles seat was flagged vacant by this file ──────────────────────────────────
DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n
    FROM essentials.offices o
   WHERE o.id IN (SELECT office_id FROM cc0610_plan)
     AND o.is_vacant;
  IF v_n > 0 THEN
    RAISE EXCEPTION 'V6: % of the seven offices reads is_vacant; this file seats members, it vacates nothing', v_n;
  END IF;
END $$;

COMMIT;
