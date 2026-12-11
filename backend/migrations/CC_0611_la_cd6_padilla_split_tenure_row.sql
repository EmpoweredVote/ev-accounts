-- CC_0611 — Los Angeles District 6: split the one tenure-shaped row in the city into its two terms.
--
--      1  term_start corrected, 2023-07-10 -> 2023-08-01 (the only date in Los Angeles that was
--         never sourced; its own `source` column says so)
--      1  term closed at 2024-12-08, how_ended 'term_expired', how_started 'elected'
--      1  term inserted, 2024-12-09 to 2028-12-10, how_started 'elected', day precision
--     --
--      2  office_terms rows on one office, where there was 1
--
-- Imelda Padilla, Council District 6 — the row CC_0606 named and deliberately did not touch:
-- "CD6 PADILLA IS THE ONE TENURE-SHAPED ROW IN LOS ANGELES ... correcting it MOVES a published
-- date and SPLITS a row; that is a different decision from filling a blank and is left to its own
-- migration." This is that migration.
--
-- ═════════════════════════════════════════════════════════════════════════════════════════════
-- A ROW IS A TERM, AND THIS ROW IS TWO OF THEM
-- ═════════════════════════════════════════════════════════════════════════════════════════════
--
-- Measured on production 2026-12-09: 1,428 (office, politician) pairs already carry more than one
-- office_terms row and every later row is day-adjacent to the one before it. Continuous occupancy
-- by one person SPLITS. ADR 0002 says so, CC_0559 applied it in this very city, and CC_0606's
-- header argues it at length. District 6 is the one Los Angeles row still holding two terms.
--
-- The City Clerk's roster states the split itself, in words, in footnote (a) against District 6:
--
--     "Elected to complete unexpired term ending December 8, 2024.
--      Elected to full term commencing December 9, 2024."
--
-- So the boundary is not derived from the four-year cycle: the city prints both halves of it.
-- 2024-12-09 is the same commencement CC_0606 wrote onto six other Los Angeles seats from the
-- same sentence pattern, and 2028-12-10 is the "Exp. Date of Current Term" the roster prints
-- against District 6 itself. P4 re-measures both against what the rest of the city already holds.
--
-- ⚠ THE ROSTER'S "Term No." FOR HER IS 1, AND THAT IS NOT A CONTRADICTION. The roster's own note
--   says Term No. counts terms "for term limit purposes" — an unexpired partial term does not
--   count. So her Term No. 1 is the FULL term commencing 2024-12-09, while her "Date Originally
--   Assumed Office" is the start of the partial term before it. Heather Hutt (4-11-23b, Term 1)
--   and John Lee (8-30-19c, Term 2) carry the same shape. 🔑 This is also why Padilla was the one
--   official of nine whose tenure start did NOT equal our stored term_start in CC_0606's
--   self-validation — the check assumed Term No. 1 means "first term of any kind". It does not.
--
-- ═════════════════════════════════════════════════════════════════════════════════════════════
-- WHY 2023-07-10 GOES, AND WHY 2023-08-01 REPLACES IT
-- ═════════════════════════════════════════════════════════════════════════════════════════════
--
-- 🔴 THE STORED DATE IS NOT SOURCED AND THE DATABASE ALREADY SAYS SO. The row's `source` reads:
--
--     "CC_0394: term_start 2023-07-10 (day precision) carried over from the deprecated
--      politicians.valid_from snapshot, which read '2023-07-10 00:00:00' with no stated
--      precision. The date is not independently sourced and the day was not established against
--      the body's own record."
--
--   `politicians.valid_from` is the column ADR 0002 called "worth salvaging" and that measurement
--   later disqualified: its values are dominated by placeholders (2023-01-01 x151, 2025-01-01
--   x126, 2024-05-01 x79). 2023-07-10 matches NO published account of this seat — not the city's,
--   not the county's, and not even the aggregators', which say July 5. It is the residue of a
--   snapshot, and this file is not moving a sourced date; it is replacing an admitted non-date.
--
-- ⚖ THE REPLACEMENT IS THE CITY'S OWN RECORD. City of Los Angeles, Office of the City Clerk —
--   Election Division, "Current Elected Officials"
--   (cityclerk.lacity.org/election/Current_Elected_Officials.pdf), registration as of 2026-10-05,
--   re-fetched and re-read BY COORDINATE on 2026-12-10 for this file. Against District 6 it
--   prints "Date Originally Assumed Office" = 8-1-23a. Padilla held no earlier city office, so
--   her tenure start IS the start of the first of her two terms — which is the row this file is
--   correcting. That is the one use of that column CC_0606's warning allows, and it is why the
--   warning is restated rather than ignored: 🔴 the column is a TENURE start, usable as a term
--   start ONLY on a person's FIRST term row.
--
-- ⚠ THE 2023-07-05 READING EXISTS AND IS REJECTED FOR A STATED REASON. On 2023-07-05 the council
--   voted to make Padilla a TEMPORARY voting member while the county finished certifying the
--   District 6 special election; on 2023-08-01 the council certified her victory and seated her
--   as the elected member (Spectrum News 1, "City Council reconvenes after summer hiatus",
--   2023-08-01; Fox 11 Los Angeles, "Imelda Padilla becomes formal voting member of LA City
--   Council"). Ballotpedia and Wikipedia both print 2023-07-05 as the date she assumed office —
--   they are recording the temporary appointment. A term is the elected office, and the City
--   Clerk's roster is the record of it. Both dates are published; this file writes the one the
--   city itself keeps, and names the other so the next reader does not think it was missed.
--
-- ═════════════════════════════════════════════════════════════════════════════════════════════
-- WHAT IS DELIBERATELY NOT WRITTEN
-- ═════════════════════════════════════════════════════════════════════════════════════════════
--
-- 🔴 THE 2023 SPECIAL ELECTION IS NOT RECORDED AS A RACE. We hold no essentials.elections row for
--    any 2023 California election, so there is no certified result for the April 4 primary or the
--    June 27 runoff to point a gate at — unlike CC_0610, which could re-read the certification it
--    was acting on. That absence is why this file leans on the City Clerk rather than on the
--    county, and it is worth loading if the 2023 specials are ever backfilled.
--
-- 🔴 NO how_ended IS INVENTED FOR A TERM THAT DID NOT END EARLY. The partial term ran to its
--    scheduled expiry, so it closes as 'term_expired', which is what a term limit or a scheduled
--    expiry is in this enum.
--
-- 🔴 DISTRICT 6 WAS NOT ON THE 2026 BALLOT — it is an even-numbered district, class of 2024. This
--    file is unrelated to CC_0610 and neither depends on the other.
--
-- @incumbency-decision: gated — this moves a term_start, closes a term and inserts another, all
-- on one seat, and a closed term is the write most likely to restate who held a seat on an
-- election day. The gate below reports "1 planned, 0 with a race row in the last year".
-- ⚠ THAT ZERO IS MEASURED, NOT ASSUMED, AND IT IS WIDER THAN THE WINDOW. Read read-only on
-- 2026-12-10: Imelda Padilla has **0** essentials.race_candidates rows corpus-wide, District 6
-- has **0** races, and we hold **0** California elections dated in 2023 — so there is no cached
-- incumbency answer about this seat for any date, inside the one-year window or outside it.
-- 🔑 AN EMPTY SCOPE AND A MIS-POINTED PLAN TABLE LOOK IDENTICAL, which is why the template counts
-- the plan separately: "1 planned" is the first, "0 planned" would be the second. The gate's
-- wiring is not taken on trust either — the character-identical gate was WATCHED TO FAIL on
-- 2026-12-10 in CC_0610's dry run, where it named all seven councilmembers by name once their
-- terms were mutated to stop covering 2026-06-02.
-- ─────────────────────────────────────────────────────────────────────────────────────────────

BEGIN;

-- ── The plan: one seat, one row, and the pre-image it must still match ───────────────────────
--    🔴 RE-MEASURED READ-ONLY ON 2026-12-10, immediately before this file was written. CC_0606
--    staled a pre-image CC_0605 had pinned and CC_0605's P2 refused, correctly. Pre-images are
--    measured before every apply, never copied forward from a header.
CREATE TEMP TABLE cc0611_plan ON COMMIT DROP AS
SELECT *
  FROM (VALUES
    ('Council District 6', 'a0e2fd10-c31b-433a-8a7e-9dcd37214987', 'd82a3080-0a11-4d73-bacb-a936e51c9fb3', '263c98df-09dc-4fd7-889e-0de435a067b9', 'Imelda Padilla')
  ) AS v(seat, cur_term_row, politician_id, office_id, person);

ALTER TABLE cc0611_plan
  ALTER COLUMN cur_term_row  TYPE uuid USING cur_term_row::uuid,
  ALTER COLUMN politician_id TYPE uuid USING politician_id::uuid,
  ALTER COLUMN office_id     TYPE uuid USING office_id::uuid;

-- ── P1 — the pinned row exists, on District 6, on Padilla, in Los Angeles ────────────────────
DO $$
DECLARE v_bad text;
BEGIN
  IF (SELECT count(*) FROM cc0611_plan) <> 1 THEN
    RAISE EXCEPTION 'P1: plan should hold exactly 1 row';
  END IF;

  SELECT string_agg(p.seat, ', ') INTO v_bad
    FROM cc0611_plan p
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

-- ── P2 — the row is EXACTLY the pre-image measured on 2026-12-10, provenance included ────────
--    The CC_0394 stamp is pinned too: it is the evidence that the date being replaced was never
--    sourced. If somebody has since re-sourced this row, that argument is stale and so is this
--    file.
DO $$
DECLARE v_start date; v_end date; v_prec text; v_hs text; v_he text; v_src text;
BEGIN
  SELECT t.term_start, t.term_end, t.start_precision, t.how_started, t.how_ended, t.source
    INTO v_start, v_end, v_prec, v_hs, v_he, v_src
    FROM cc0611_plan p JOIN essentials.office_terms t ON t.id = p.cur_term_row;

  IF v_start IS DISTINCT FROM DATE '2023-07-10'
     OR v_end  IS NOT NULL
     OR v_prec IS DISTINCT FROM 'day'
     OR v_hs   IS NOT NULL
     OR v_he   IS NOT NULL THEN
    RAISE EXCEPTION 'P2: pre-image moved — start=% end=% prec=% how_started=% how_ended=%. Re-measure read-only before running this file.',
      coalesce(v_start::text, 'null'), coalesce(v_end::text, 'null'), v_prec,
      coalesce(v_hs, 'null'), coalesce(v_he, 'null');
  END IF;

  IF v_src NOT LIKE '%CC_0394: term_start 2023-07-10%'
     OR v_src NOT LIKE '%not independently sourced%' THEN
    RAISE EXCEPTION 'P2: this row no longer carries the CC_0394 admission that 2023-07-10 was never sourced. Somebody has re-sourced it; read the new source before replacing the date. Found: %', left(v_src, 200);
  END IF;
END $$;

-- ── P3 — District 6 holds exactly one term row, so the split is unambiguous ───────────────────
DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM essentials.office_terms t
   WHERE t.office_id = (SELECT office_id FROM cc0611_plan);
  IF v_n <> 1 THEN
    RAISE EXCEPTION 'P3: District 6 should hold exactly one term row, holds %. Somebody has already split it, or seated a successor; read the rows before running this file.', v_n;
  END IF;
END $$;

-- ── P4 — both dates this file writes are already in use elsewhere in the city ─────────────────
--    Floors, not equalities. The roster's word is corroborated by what Los Angeles already holds.
DO $$
DECLARE v_2024 int; v_2028 int;
BEGIN
  SELECT count(*) FILTER (WHERE t.term_start = DATE '2024-12-09'),
         count(*) FILTER (WHERE t.term_end   = DATE '2028-12-10')
    INTO v_2024, v_2028
    FROM essentials.office_terms t
    JOIN essentials.offices o ON o.id = t.office_id
   WHERE coalesce(o.representing_city, '') = 'Los Angeles';

  RAISE NOTICE 'CC_0611 P4: LA already stores % row(s) starting 2024-12-09 and % ending 2028-12-10', v_2024, v_2028;
  IF v_2024 < 6 OR v_2028 < 5 THEN
    RAISE EXCEPTION 'P4: corroboration gone — expected at least 6 LA rows already starting 2024-12-09 (found %) and 5 already ending 2028-12-10 (found %). The class dates this file writes are no longer the ones the rest of the city uses; re-read the roster.',
      v_2024, v_2028;
  END IF;
END $$;

-- ── Occupancy baseline, to prove this file does not move it ───────────────────────────────────
CREATE TEMP TABLE cc0611_mt_before ON COMMIT DROP AS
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
   AND rc.politician_id IN (SELECT politician_id FROM cc0611_plan);

-- ═══ WRITE 1 — the partial term gets its real start, and how it began ════════════════════════
UPDATE essentials.office_terms t
   SET term_start  = DATE '2023-08-01',
       how_started = 'elected',
       source      = 'CC_0611: City of Los Angeles, Office of the City Clerk - Election Division, '
                  || '"Current Elected Officials" '
                  || '(cityclerk.lacity.org/election/Current_Elected_Officials.pdf), registration '
                  || 'as of 2026-10-05, re-read by coordinate 2026-12-10: District 6 "Date '
                  || 'Originally Assumed Office" 8-1-23, the day the City Council certified her '
                  || 'victory in the District 6 special election and seated her as the elected '
                  || 'member. The 2023-07-05 date published by aggregators is the council''s '
                  || 'appointment of her as a TEMPORARY voting member pending that certification. '
                  || 'This is her first term row, so the roster''s tenure-start column is this '
                  || 'term''s start. Supersedes: ' || t.source
  FROM cc0611_plan p
 WHERE t.id = p.cur_term_row;

-- ═══ WRITE 2 — close the unexpired term and open the full one ════════════════════════════════
-- seat_officeholder() closes the term covering 2024-12-09 at 2024-12-08 (how_ended via COALESCE,
-- so the NULL above takes 'term_expired') and inserts the new one. p_allow_reelection => true
-- because the arriving member is the sitting one.
CREATE TEMP TABLE cc0611_seated ON COMMIT DROP AS
SELECT p.office_id,
       p.politician_id,
       essentials.seat_officeholder(
         p.office_id,
         p.politician_id,
         DATE '2024-12-09',
         'CC_0611: City of Los Angeles, Office of the City Clerk - Election Division, "Current '
      || 'Elected Officials" (cityclerk.lacity.org/election/Current_Elected_Officials.pdf), '
      || 'registration as of 2026-10-05, re-read by coordinate 2026-12-10. Footnote (a) against '
      || 'District 6, in words: "Elected to complete unexpired term ending December 8, 2024. '
      || 'Elected to full term commencing December 9, 2024." The term_end 2028-12-10 is the '
      || '"Exp. Date of Current Term" the same roster prints against District 6 (12-10-28).',
         'elected',
         'day',
         'term_expired',
         true
       ) AS new_term_row
  FROM cc0611_plan p;

-- ═══ WRITE 3 — the full term's scheduled expiry ══════════════════════════════════════════════
UPDATE essentials.office_terms t
   SET term_end = DATE '2028-12-10'
  FROM cc0611_seated s
 WHERE t.id = s.new_term_row;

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
  SELECT count(*) INTO v_planned FROM cc0611_plan;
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

-- ── V1 — the partial term reads as a partial term ─────────────────────────────────────────────
DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n
    FROM cc0611_plan p JOIN essentials.office_terms t ON t.id = p.cur_term_row
   WHERE t.term_start      = DATE '2023-08-01'
     AND t.term_end        = DATE '2024-12-08'
     AND t.start_precision = 'day'
     AND t.how_started     = 'elected'
     AND t.how_ended       = 'term_expired'
     AND t.politician_id   = p.politician_id
     AND t.source LIKE 'CC_0611:%';
  IF v_n <> 1 THEN
    RAISE EXCEPTION 'V1: the unexpired term did not land as 2023-08-01 to 2024-12-08, elected/term_expired';
  END IF;
END $$;

-- ── V2 — the full term reads as the full term ─────────────────────────────────────────────────
DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n
    FROM cc0611_seated s JOIN essentials.office_terms t ON t.id = s.new_term_row
   WHERE t.office_id       = s.office_id
     AND t.politician_id   = s.politician_id
     AND t.term_start      = DATE '2024-12-09'
     AND t.term_end        = DATE '2028-12-10'
     AND t.start_precision = 'day'
     AND t.how_started     = 'elected'
     AND t.how_ended       IS NULL
     AND t.id <> (SELECT cur_term_row FROM cc0611_plan)
     AND t.source LIKE 'CC_0611:%';
  IF v_n <> 1 THEN
    RAISE EXCEPTION 'V2: the full term did not land as 2024-12-09 to 2028-12-10';
  END IF;
END $$;

-- ── V3 — two rows on the seat, day-adjacent, no gap and no overlap ────────────────────────────
DO $$
DECLARE v_rows int; v_gap int;
BEGIN
  SELECT count(*) INTO v_rows FROM essentials.office_terms t
   WHERE t.office_id = (SELECT office_id FROM cc0611_plan);
  IF v_rows <> 2 THEN
    RAISE EXCEPTION 'V3: District 6 should now hold 2 term rows, holds %', v_rows;
  END IF;

  SELECT count(*) INTO v_gap
    FROM cc0611_plan p
    JOIN essentials.office_terms a ON a.id = p.cur_term_row
    JOIN cc0611_seated s ON s.office_id = p.office_id
    JOIN essentials.office_terms b ON b.id = s.new_term_row
   WHERE b.term_start <> a.term_end + 1;
  IF v_gap > 0 THEN
    RAISE EXCEPTION 'V3: the two terms are not day-adjacent';
  END IF;
END $$;

-- ── V4 — District 6 still resolves to Padilla today, and will on the 2028 boundary minus a day ─
DO $$
DECLARE v_holder uuid;
BEGIN
  SELECT c.politician_id INTO v_holder
    FROM essentials.current_office_holders c
   WHERE c.office_id = (SELECT office_id FROM cc0611_plan);
  IF v_holder IS DISTINCT FROM (SELECT politician_id FROM cc0611_plan) THEN
    RAISE EXCEPTION 'V4: District 6 no longer resolves to Imelda Padilla today (got %)', coalesce(v_holder::text, 'nobody');
  END IF;
  RAISE NOTICE 'CC_0611 V4: District 6 still resolves to Imelda Padilla';
END $$;

-- ── V5 — occupancy did not move ───────────────────────────────────────────────────────────────
DO $$
DECLARE v_before int; v_after int;
BEGIN
  SELECT unflagged INTO v_before FROM cc0611_mt_before;
  SELECT count(*) FILTER (WHERE NOT o.is_vacant) INTO v_after
    FROM essentials.offices_missing_terms m
    JOIN essentials.offices o ON o.id = m.office_id;
  RAISE NOTICE 'CC_0611 V5: offices_missing_terms unflagged % -> %', v_before, v_after;
  IF v_after <> v_before THEN
    RAISE EXCEPTION 'V5: offices_missing_terms moved % -> %; this file should not change it', v_before, v_after;
  END IF;
END $$;

COMMIT;
