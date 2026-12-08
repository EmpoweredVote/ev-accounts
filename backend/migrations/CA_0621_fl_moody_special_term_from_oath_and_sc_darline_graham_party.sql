-- CA_0621_fl_moody_special_term_from_oath_and_sc_darline_graham_party.sql
--
-- Slot CA_0621 reserved via `npm run steward --prefix backend -- slot CA` (author: Chris Andrews).
-- No migration runner exists; this file records SQL applied by hand.
--
-- Bill-history task 86, items 2 and 3 (follow-ups of task 83 / CA_0615). Two unrelated one-row fixes,
-- each read against an official record with curl (raw files in .planning/research/bill-history/86/raw/
-- and .planning/research/bill-history/83b/raw/SC/ of the root checkout; WebFetch not used for any name or date).
--
-- ===========================================================================================
-- 1. FLORIDA — Ashley Moody's elected term starts at her oath, 2026-11-30, not 2027-01-03
-- ===========================================================================================
-- CC_0340 seated every 2026 U.S. Senate winner at 2027-01-03 (essentials.office_swearing_in, 20th
-- Amendment §1). That is right for a six-year term and wrong for a SPECIAL election: the 2026 Florida
-- race filled the rest of Marco Rubio's term, and its winner takes the seat when the Senate receives the
-- certificate and swears her in, not when the new Congress convenes.
--
-- EVIDENCE (Congressional Record, govinfo.gov, read 2026-12-08):
--   * CREC-2026-11-30 Senate section, pages S5854–55 (raw/crec-2026-11-30-senate.pdf):
--     "STATE OF FLORIDA / CERTIFICATE OF ELECTION FOR UNEXPIRED TERM ... on the 3rd day of November, 2026,
--     Ashley Moody was duly chosen by the qualified electors of the State of Florida as Senator for the
--     unexpired term ending at noon on the 3rd day of January, 2029, to fill the vacancy ... caused by the
--     resignation of Marco Rubio", signed by Governor DeSantis and Secretary of State Byrd on 2026-11-17;
--     then "ADMINISTRATION OF OATH OF OFFICE ... The Senator-elect, ASHLEY MOODY, escorted by Mr. Rubio and
--     Mr. SCOTT of Florida, advanced to the desk of the Vice President; the oath prescribed by law was
--     administered to her".
--   * Daily Digest for Monday, November 30, 2026 (raw/digest/2026-11-30.pdf): "Swearing In of Senator
--     Moody: The Chair laid before the Senate the certificate of election of Senator Ashley Moody, of the
--     State of Florida, and the oath of office was then administered".
--   So her appointment ends on 2026-11-29 and her elected term begins on 2026-11-30. She sat without a
--   break; the seat was never empty.
--
-- OLD VALUES (full rows: .planning/research/bill-history/86/oldvalues.out, read 2026-12-08):
--   office 0cd42c43-f72d-474c-87d7-e2682fd95e46 (Senator, FL), politician f6c97c43-41e3-45ae-bdaa-c339f2e6ed4d
--   term 6d0710c7-fd42-4242-8f16-d418238c4ead (appointment): term_start 2025-01-21, term_end 2027-01-02,
--        how_ended 'term_expired'. NEW: term_end 2026-11-29 (how_ended kept: the appointment expired by law
--        when the special election filled the seat). Source text kept; ' | …CA_0621…' appended.
--   term 6330df44-26c1-4201-b850-abbac7f2ea63 (elected):      term_start 2027-01-03 ('day'), term_end NULL,
--        how_started 'elected', source '2026-11-03 general election; winner recorded in race_candidates and
--        verified against AP''s own feed 2026-11-18; term begins 2027-01-03 per essentials.office_swearing_in
--        (20th Amendment §1). CC_0340'. NEW: term_start 2026-11-30; old source kept, ' | …CA_0621…' appended.
--   term_end of the elected term is left NULL (the certificate says it ends at noon 2029-01-03; no other
--   current Senate term carries an end either).
--
-- NOT DONE HERE:
--   * OHIO (Sherrod Brown, special for the rest of JD Vance's term; Jon Husted appointed). Same defect, but
--     state:oh is claimed by another session tonight, and Brown had NOT been sworn as of the last Senate
--     floor log read (Monday 2026-12-07); senate.gov's member list (senators_cfm.xml, read 2026-12-08)
--     still lists Husted for Ohio. Brown's real start is a date that has not happened yet.
--   * OKLAHOMA (Kevin Hern). The same 2026-11-30 record swears him in under a certificate for the unexpired
--     term ending 2027-01-03; his stored Senate term starts 2027-01-03 and Alan Armstrong's ends 2027-01-02.
--     Outside this task's scope (task 86 item 1 owns Oklahoma); left for a follow-up.
--
-- ===========================================================================================
-- 2. SOUTH CAROLINA — Darline Graham's party: Republican
-- ===========================================================================================
-- CA_0325 inserted her with "No party, by design" (party NULL). Every other 2026 U.S. Senate candidate
-- carries one, and the state's own record names her as the Republican nominee. Party is stored on
-- essentials.politicians (never on race_candidates), so that is the row written.
-- EVIDENCE:
--   * SC State Election Commission, 2026 Statewide General, Clarity 127300 v386661 summary.json, contest
--     "U.S.  Senate": "CH" : [ "REP Darline Graham", ... ], "P" : [ "REP", ... ]; the Commission certified the
--     results on 2026-11-11 (raw files: .planning/research/bill-history/83b/raw/SC/).
--   * senate.gov senators_cfm.xml, read 2026-12-08: "Graham (R-SC)", first_name Darline, party R
--     (raw/www.senate.gov_general_contact_information_senators_cfm.xml).
-- OLD VALUES: politician a82fec1e-3b94-4f7f-8931-fafb9787def3: party NULL/empty, party_short_name NULL/empty.
-- NEW: party 'Republican', party_short_name 'R' (the form Lindsey Graham's row and 350 others use).
--
-- Nothing else is written. Offices, race_candidates, is_vacant: untouched. Drift cannot move (the office
-- keeps both its terms); the post-verify asserts the delta is 0.
-- =============================================================================================

BEGIN;

-- Pre-flight: each row is where this file expects it, in its OLD state or (on a re-run) its NEW state.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM essentials.office_terms
                  WHERE id = '6d0710c7-fd42-4242-8f16-d418238c4ead'
                    AND office_id = '0cd42c43-f72d-474c-87d7-e2682fd95e46'
                    AND politician_id = 'f6c97c43-41e3-45ae-bdaa-c339f2e6ed4d'
                    AND term_start = DATE '2025-01-21'
                    AND term_end IN (DATE '2027-01-02', DATE '2026-11-29')) THEN
    RAISE EXCEPTION 'CA_0621: pre-flight — Moody''s appointment term 6d0710c7 is not where expected';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM essentials.office_terms
                  WHERE id = '6330df44-26c1-4201-b850-abbac7f2ea63'
                    AND office_id = '0cd42c43-f72d-474c-87d7-e2682fd95e46'
                    AND politician_id = 'f6c97c43-41e3-45ae-bdaa-c339f2e6ed4d'
                    AND term_start IN (DATE '2027-01-03', DATE '2026-11-30')
                    AND term_end IS NULL AND how_started = 'elected') THEN
    RAISE EXCEPTION 'CA_0621: pre-flight — Moody''s elected term 6330df44 is not where expected';
  END IF;
  IF EXISTS (SELECT 1 FROM essentials.office_terms
              WHERE office_id = '0cd42c43-f72d-474c-87d7-e2682fd95e46'
                AND id NOT IN ('6d0710c7-fd42-4242-8f16-d418238c4ead', '6330df44-26c1-4201-b850-abbac7f2ea63')
                AND (term_end IS NULL OR term_end >= DATE '2025-01-21')) THEN
    RAISE EXCEPTION 'CA_0621: pre-flight — the FL seat holds another term since 2025; reconcile first';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM essentials.politicians
                  WHERE id = 'a82fec1e-3b94-4f7f-8931-fafb9787def3' AND full_name = 'Darline Graham'
                    AND (NULLIF(btrim(coalesce(party, '')), '') IS NULL OR party = 'Republican')) THEN
    RAISE EXCEPTION 'CA_0621: pre-flight — Darline Graham''s row is missing or carries an unexpected party';
  END IF;
END $$;

CREATE TEMP TABLE ca0621_drift_before ON COMMIT DROP AS
SELECT count(*) FILTER (WHERE NOT o.is_vacant) AS unflagged, count(*) AS total
  FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;

CREATE TEMP TABLE ca0621_plan ON COMMIT DROP AS
SELECT 'f6c97c43-41e3-45ae-bdaa-c339f2e6ed4d'::uuid AS politician_id;

-- @incumbency-decision: gated — moves Ashley Moody's appointment/elected boundary on the FL Class III seat from 2027-01-02/03 to 2026-11-29/30; same person both sides, so no election day changes holder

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
   AND rc.politician_id IN (SELECT politician_id FROM ca0621_plan);

-- 1a. Shorten the appointment first (the seat's EXCLUDE constraint refuses an overlap mid-way).
UPDATE essentials.office_terms
   SET term_end = DATE '2026-11-29',
       source   = source || ' | term_end corrected 2027-01-02 -> 2026-11-29 by CA_0621: the appointment ended when the 2026-11-03 special election (unexpired term to 2029-01-03) filled the seat; Moody sworn in under her certificate of election 2026-11-30 (Congressional Record S5854–55)'
 WHERE id = '6d0710c7-fd42-4242-8f16-d418238c4ead' AND term_end = DATE '2027-01-02';

-- 1b. Start the elected term at the oath.
UPDATE essentials.office_terms
   SET term_start = DATE '2026-11-30',
       source     = source || ' | term_start corrected 2027-01-03 -> 2026-11-30 by CA_0621: special election for the unexpired term ending 2029-01-03 (FL Certificate of Election for Unexpired Term, 2026-11-17); oath administered in the Senate 2026-11-30 (Congressional Record S5854–55; Daily Digest 2026-11-30)'
 WHERE id = '6330df44-26c1-4201-b850-abbac7f2ea63' AND term_start = DATE '2027-01-03';

-- 2. Darline Graham's party.
UPDATE essentials.politicians
   SET party = 'Republican', party_short_name = 'R'
 WHERE id = 'a82fec1e-3b94-4f7f-8931-fafb9787def3'
   AND NULLIF(btrim(coalesce(party, '')), '') IS NULL;

-- Incumbency guard, block B (template: migrations/_templates/office_terms_incumbency_guard.sql).
DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM ca0621_plan;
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

-- Post-verify.
DO $$
DECLARE
  v int;
  v_unflagged_before int;
  v_unflagged_after  int;
BEGIN
  -- The two Moody terms meet with no gap and no overlap: appointment to 2026-11-29, elected from 2026-11-30.
  SELECT count(*) INTO v
    FROM essentials.office_terms a
    JOIN essentials.office_terms b ON b.office_id = a.office_id AND b.politician_id = a.politician_id
   WHERE a.id = '6d0710c7-fd42-4242-8f16-d418238c4ead' AND a.term_end = DATE '2026-11-29'
     AND b.id = '6330df44-26c1-4201-b850-abbac7f2ea63' AND b.term_start = DATE '2026-11-30'
     AND b.term_start = a.term_end + 1 AND b.term_end IS NULL;
  IF v <> 1 THEN RAISE EXCEPTION 'CA_0621: Moody''s terms do not meet at 2026-11-29 / 2026-11-30'; END IF;

  -- Exactly one current holder of the FL seat, and it is the elected term (today is after the oath).
  SELECT count(*) INTO v FROM essentials.office_current_holder
   WHERE office_id = '0cd42c43-f72d-474c-87d7-e2682fd95e46';
  IF v <> 1 THEN RAISE EXCEPTION 'CA_0621: the FL seat has % current-holder rows, expected 1', v; END IF;
  SELECT count(*) INTO v FROM essentials.office_current_holder
   WHERE office_id = '0cd42c43-f72d-474c-87d7-e2682fd95e46'
     AND politician_id = 'f6c97c43-41e3-45ae-bdaa-c339f2e6ed4d'
     AND term_start = DATE '2026-11-30' AND how_started = 'elected';
  IF v <> 1 THEN RAISE EXCEPTION 'CA_0621: Moody''s elected term is not the current holder of the FL seat'; END IF;
  SELECT count(*) INTO v FROM essentials.office_current_holder
   WHERE politician_id = 'f6c97c43-41e3-45ae-bdaa-c339f2e6ed4d';
  IF v <> 1 THEN RAISE EXCEPTION 'CA_0621: Moody holds % current seats, expected 1', v; END IF;

  -- History answers the day before and the day of the oath correctly (same person, different term).
  SELECT count(*) INTO v FROM essentials.office_terms
   WHERE office_id = '0cd42c43-f72d-474c-87d7-e2682fd95e46'
     AND (term_start IS NULL OR term_start <= DATE '2026-11-29') AND (term_end IS NULL OR term_end >= DATE '2026-11-29');
  IF v <> 1 THEN RAISE EXCEPTION 'CA_0621: % FL terms cover 2026-11-29, expected 1', v; END IF;

  -- Darline Graham carries the party the state record names.
  SELECT count(*) INTO v FROM essentials.politicians
   WHERE id = 'a82fec1e-3b94-4f7f-8931-fafb9787def3' AND party = 'Republican' AND party_short_name = 'R';
  IF v <> 1 THEN RAISE EXCEPTION 'CA_0621: Darline Graham''s party is not Republican / R'; END IF;

  -- Drift: unflagged must not rise.
  SELECT unflagged INTO v_unflagged_before FROM ca0621_drift_before;
  SELECT count(*) FILTER (WHERE NOT o.is_vacant) INTO v_unflagged_after
    FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;
  IF v_unflagged_after > v_unflagged_before THEN
    RAISE EXCEPTION 'CA_0621: unflagged drift rose % -> %', v_unflagged_before, v_unflagged_after;
  END IF;

  RAISE NOTICE 'CA_0621 OK: Moody appointment to 2026-11-29, elected from 2026-11-30, one current holder; Darline Graham Republican; unflagged drift % -> %',
    v_unflagged_before, v_unflagged_after;
END $$;

COMMIT;
