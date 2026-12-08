-- CA_0622_ok_hern_senate_term_from_oath_and_special_swearing_in_dates.sql
--
-- Slot CA_0622 reserved via `npm run steward --prefix backend -- slot CA` (author: Chris Andrews).
-- No migration runner exists; this file records SQL applied by hand.
--
-- Bill-history task 88, items 1 and 2 (follow-up of task 86 / CA_0621). Evidence read with curl from govinfo.gov
-- (raw files in .planning/research/bill-history/88/raw/ of the root checkout; WebFetch not used for any name or date).
--
-- ===========================================================================================
-- 1. OKLAHOMA — Kevin Hern's Senate term starts at his oath, 2026-11-30, not 2027-01-03
-- ===========================================================================================
-- CC_0340 seated every 2026 U.S. Senate winner at 2027-01-03 (essentials.office_swearing_in, 20th Amendment
-- §1). Oklahoma's 2026 race also filled the rest of Markwayne Mullin's term, so its winner took the seat when
-- the Senate received the certificate for the unexpired term and swore him in.
--
-- EVIDENCE (Congressional Record, https://www.govinfo.gov/content/pkg/CREC-2026-11-30/pdf/CREC-2026-11-30-senate.pdf,
-- fetched 2026-12-08, sha256 090b945d…08db6, byte-identical to task 86's copy; and the Daily Digest
-- https://www.govinfo.gov/content/pkg/CREC-2026-11-30/pdf/CREC-2026-11-30-dailydigest.pdf):
--   * S5854–55, "CERTIFICATES OF ELECTION ... two certificates of election to fill unexpired terms caused by the
--     resignation of Markwayne Mullin of Oklahoma and Marco Rubio of Florida"; "STATE OF OKLAHOMA ... CERTIFICATE
--     OF ELECTION FOR UNEXPIRED TERM ... on the 3rd day of November 2026, Kevin Hern was duly chosen by the
--     qualified electors of the State of Oklahoma a Senator for the unexpired term ending at noon on the 3rd day
--     of January 2027", signed by Governor Stitt and Secretary of State Lepak on 2026-11-12;
--   * "ADMINISTRATION OF OATH OF OFFICE ... The Senator-elect, KEVIN HERN, escorted by Mr. LANKFORD, advanced to
--     the desk of the Vice President; the oath prescribed by law was administered to him by the Vice President";
--   * Daily Digest, Monday, November 30, 2026: "Swearing In of Senator Hern: The Chair laid before the Senate the
--     certificate of election of Senator-elect Kevin Hern, of the State of Oklahoma, and the oath of office was
--     then administered ... Pages S5854–55".
--   So Alan Armstrong's appointment ends on 2026-11-29 and Hern holds the seat from 2026-11-30. Hern also won the
--   regular six-year term on the same ballot (one race row, a1e0d014); it follows on 2027-01-03 with no break, so
--   one open-ended term row covers both.
--
-- OLD VALUES (full rows: .planning/research/bill-history/88/oldvalues.out, read 2026-12-08):
--   office 68c01d20-17f3-424a-936e-02107dd79fe8 (Senator, OK)
--   term cbf31e17-c411-4e2b-9fdc-0936fb767392, Alan Armstrong abbe5ec0-94fb-4230-bc7c-4b890e4e6387:
--        term_start 2026-03-24, term_end 2027-01-02, how_ended 'term_expired', source 'unitedstates/congress-legislators,
--        fetched 2026-08-02 — start of current unbroken sen service (bioguide A000383); migration 1536'.
--        NEW: term_end 2026-11-29 (how_ended kept: the appointment ended by law when the special election filled the
--        seat). Old source kept, ' | …CA_0622…' appended.
--   term f6f61cb0-2c1d-437c-9ad4-8645aefee720, Kevin Hern 96e589b9-d04a-4749-bf9f-9b66eaea5083:
--        term_start 2027-01-03 ('day'), term_end NULL, how_started 'elected', source '2026-11-03 general election;
--        winner recorded in race_candidates and verified against AP''s own feed 2026-11-18; term begins 2027-01-03
--        per essentials.office_swearing_in (20th Amendment §1). CC_0340'.
--        NEW: term_start 2026-11-30. Old source kept, ' | …CA_0622…' appended.
--
-- ===========================================================================================
-- 2. office_swearing_in — the FL and OK Senate rows for 2026-11-03 say 2026-11-30
-- ===========================================================================================
-- CC_0348 dated all 470 federal offices 2027-01-03 under rule us-const-amend-xx-1; the rule had no special-election
-- case, so the two seats filled for an unexpired term carried the wrong commencement. Florida's terms were fixed by
-- CA_0621 but its swearing-in row was not. Both rows now read 2026-11-30 under the new rule
-- us-senate-special-unexpired-term-oath (scripts/lib/federal-swearing-in.mjs, US_SENATE_SPECIAL_RULE, with a test that
-- refuses 3 January for a special election). basis 'published' (the date is read from the Record, not computed).
-- OLD VALUES, identical on both rows (FL office 0cd42c43-f72d-474c-87d7-e2682fd95e46, OK office
-- 68c01d20-17f3-424a-936e-02107dd79fe8; election_date 2026-11-03; read 2026-12-08, .planning/research/bill-history/88/q1.out):
--   swearing_in_date 2027-01-03, window_end_date NULL, basis 'statute', rule_id 'us-const-amend-xx-1',
--   authority 'U.S. Const. amend. XX, § 1 — the terms of Senators and Representatives end at noon on the 3d day of
--   January, and the terms of their successors then begin',
--   source 'https://constitution.congress.gov/constitution/amendment-20/ (read 2026-11-04)',
--   notes '3 January 2027 is a Sunday and the date does NOT move: § 1 names a day of the month, not a weekday. What moves is a different event — amend. XX § 2 lets Congress appoint another day to assemble, and members take the oath when their chamber convenes, after their terms have already begun. This column holds the commencement.',
--   updated_at 2026-11-04 23:35:36.591722+00.
--
-- NOT DONE HERE:
--   * OHIO (d85572a3, Brown / Husted b9f892a8 / Brown 743b0cfb): Brown is not sworn yet; its row stays 2027-01-03 until
--     the oath (task 88 item 3).
--   * Hern's "Candidate for U.S. Senate — Oklahoma" placeholder term 4837fefc is still open (task 86 item 1 owns it).
--   * Hern's House term b9052130 ends 2026-11-26 (CA_0612); his resignation letter in the same Record says "effective
--     November 27, 2026 at 11:59 p.m. Central Time". Left for a check, not changed here.
--
-- Nothing else is written. Offices, race_candidates, is_vacant: untouched. Drift cannot move (the OK seat keeps both
-- its terms); the post-verify asserts unflagged does not rise.
-- =============================================================================================

BEGIN;

-- Pre-flight: each row is where this file expects it, in its OLD state or (on a re-run) its NEW state.
DO $$
DECLARE v int;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM essentials.office_terms
                  WHERE id = 'cbf31e17-c411-4e2b-9fdc-0936fb767392'
                    AND office_id = '68c01d20-17f3-424a-936e-02107dd79fe8'
                    AND politician_id = 'abbe5ec0-94fb-4230-bc7c-4b890e4e6387'
                    AND term_start = DATE '2026-03-24'
                    AND term_end IN (DATE '2027-01-02', DATE '2026-11-29')) THEN
    RAISE EXCEPTION 'CA_0622: pre-flight — Armstrong''s term cbf31e17 is not where expected';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM essentials.office_terms
                  WHERE id = 'f6f61cb0-2c1d-437c-9ad4-8645aefee720'
                    AND office_id = '68c01d20-17f3-424a-936e-02107dd79fe8'
                    AND politician_id = '96e589b9-d04a-4749-bf9f-9b66eaea5083'
                    AND term_start IN (DATE '2027-01-03', DATE '2026-11-30')
                    AND term_end IS NULL AND how_started = 'elected') THEN
    RAISE EXCEPTION 'CA_0622: pre-flight — Hern''s Senate term f6f61cb0 is not where expected';
  END IF;
  IF EXISTS (SELECT 1 FROM essentials.office_terms
              WHERE office_id = '68c01d20-17f3-424a-936e-02107dd79fe8'
                AND id NOT IN ('cbf31e17-c411-4e2b-9fdc-0936fb767392', 'f6f61cb0-2c1d-437c-9ad4-8645aefee720')
                AND (term_end IS NULL OR term_end >= DATE '2026-03-24')) THEN
    RAISE EXCEPTION 'CA_0622: pre-flight — the OK seat holds another term since 2026-03-24; reconcile first';
  END IF;
  SELECT count(*) INTO v FROM essentials.office_swearing_in s
    JOIN essentials.offices o ON o.id = s.office_id JOIN essentials.districts d ON d.id = o.district_id
   WHERE s.office_id IN ('0cd42c43-f72d-474c-87d7-e2682fd95e46', '68c01d20-17f3-424a-936e-02107dd79fe8')
     AND s.election_date = DATE '2026-11-03' AND d.district_type = 'NATIONAL_UPPER' AND d.state IN ('FL', 'OK')
     AND ((s.swearing_in_date = DATE '2027-01-03' AND s.rule_id = 'us-const-amend-xx-1' AND s.basis = 'statute')
       OR (s.swearing_in_date = DATE '2026-11-30' AND s.rule_id = 'us-senate-special-unexpired-term-oath'));
  IF v <> 2 THEN
    RAISE EXCEPTION 'CA_0622: pre-flight — expected the FL and OK Senate swearing-in rows in old or new state, found %', v;
  END IF;
END $$;

CREATE TEMP TABLE ca0622_drift_before ON COMMIT DROP AS
SELECT count(*) FILTER (WHERE NOT o.is_vacant) AS unflagged, count(*) AS total
  FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;

CREATE TEMP TABLE ca0622_plan ON COMMIT DROP AS
SELECT unnest(ARRAY['96e589b9-d04a-4749-bf9f-9b66eaea5083', 'abbe5ec0-94fb-4230-bc7c-4b890e4e6387'])::uuid AS politician_id;

-- @incumbency-decision: gated — moves the OK Senate handover from Armstrong to Hern from 2027-01-02/03 to 2026-11-29/30; both dates fall after the 2026-11-03 election, so no election day changes holder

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
   AND rc.politician_id IN (SELECT politician_id FROM ca0622_plan);

-- 1a. Shorten Armstrong's appointment first (the seat's EXCLUDE constraint refuses an overlap mid-way).
UPDATE essentials.office_terms
   SET term_end = DATE '2026-11-29',
       source   = source || ' | term_end corrected 2027-01-02 -> 2026-11-29 by CA_0622: the appointment ended when the 2026-11-03 special election (unexpired term to 2027-01-03) filled the seat; Kevin Hern sworn in under his certificate of election 2026-11-30 (Congressional Record S5854–55)'
 WHERE id = 'cbf31e17-c411-4e2b-9fdc-0936fb767392' AND term_end = DATE '2027-01-02';

-- 1b. Start Hern's term at the oath.
UPDATE essentials.office_terms
   SET term_start = DATE '2026-11-30',
       source     = source || ' | term_start corrected 2027-01-03 -> 2026-11-30 by CA_0622: special election for the unexpired term ending 2027-01-03 (OK Certificate of Election for Unexpired Term, 2026-11-12), regular six-year term follows 2027-01-03 without a break; oath administered in the Senate 2026-11-30 (Congressional Record S5854–55; Daily Digest 2026-11-30)'
 WHERE id = 'f6f61cb0-2c1d-437c-9ad4-8645aefee720' AND term_start = DATE '2027-01-03';

-- 2. The FL and OK Senate swearing-in rows.
UPDATE essentials.office_swearing_in s
   SET swearing_in_date = DATE '2026-11-30',
       basis            = 'published',
       rule_id          = 'us-senate-special-unexpired-term-oath',
       authority        = 'Special election to an unexpired term: the winner takes the seat when the Senate receives the certificate of election for the unexpired term and administers the oath (certificate forms: Senate Manual, S. Doc. No. 118-1, Rule II, 3); amend. XX § 1 dates only regular terms',
       source           = 'Congressional Record, 2026-11-30, Senate S5854–55 (certificates of election for unexpired terms; administration of oath) and Daily Digest 2026-11-30 — https://www.govinfo.gov/content/pkg/CREC-2026-11-30/pdf/CREC-2026-11-30-senate.pdf (read 2026-12-08)',
       notes            = CASE s.office_id
                            WHEN '0cd42c43-f72d-474c-87d7-e2682fd95e46' THEN
                              'Florida 2026 was a special election for the rest of Marco Rubio''s term (to 2029-01-03). Ashley Moody was sworn in 2026-11-30. Corrected by CA_0622 from 2027-01-03 (rule us-const-amend-xx-1, CC_0348).'
                            ELSE
                              'Oklahoma 2026 elected Kevin Hern both to the rest of Markwayne Mullin''s term (to 2027-01-03) and to the six-year term from 2027-01-03. He took the seat at the oath, 2026-11-30; the six-year term follows without a break. Corrected by CA_0622 from 2027-01-03 (rule us-const-amend-xx-1, CC_0348).'
                          END,
       updated_at       = now()
 WHERE s.office_id IN ('0cd42c43-f72d-474c-87d7-e2682fd95e46', '68c01d20-17f3-424a-936e-02107dd79fe8')
   AND s.election_date = DATE '2026-11-03'
   AND s.swearing_in_date = DATE '2027-01-03'
   AND s.rule_id = 'us-const-amend-xx-1';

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
  SELECT count(*) INTO v_planned FROM ca0622_plan;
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
  -- Armstrong to 2026-11-29, Hern from 2026-11-30: no gap, no overlap.
  SELECT count(*) INTO v
    FROM essentials.office_terms a
    JOIN essentials.office_terms b ON b.office_id = a.office_id
   WHERE a.id = 'cbf31e17-c411-4e2b-9fdc-0936fb767392' AND a.term_end = DATE '2026-11-29'
     AND b.id = 'f6f61cb0-2c1d-437c-9ad4-8645aefee720' AND b.term_start = DATE '2026-11-30'
     AND b.term_start = a.term_end + 1 AND b.term_end IS NULL;
  IF v <> 1 THEN RAISE EXCEPTION 'CA_0622: the OK terms do not meet at 2026-11-29 / 2026-11-30'; END IF;

  -- Exactly one current holder of the OK seat, and it is Hern (today is after the oath).
  SELECT count(*) INTO v FROM essentials.office_current_holder
   WHERE office_id = '68c01d20-17f3-424a-936e-02107dd79fe8';
  IF v <> 1 THEN RAISE EXCEPTION 'CA_0622: the OK seat has % current-holder rows, expected 1', v; END IF;
  SELECT count(*) INTO v FROM essentials.office_current_holder
   WHERE office_id = '68c01d20-17f3-424a-936e-02107dd79fe8'
     AND politician_id = '96e589b9-d04a-4749-bf9f-9b66eaea5083'
     AND term_start = DATE '2026-11-30';
  IF v <> 1 THEN RAISE EXCEPTION 'CA_0622: Hern is not the current holder of the OK seat'; END IF;
  -- Armstrong holds no current seat any more.
  SELECT count(*) INTO v FROM essentials.office_current_holder
   WHERE politician_id = 'abbe5ec0-94fb-4230-bc7c-4b890e4e6387';
  IF v <> 0 THEN RAISE EXCEPTION 'CA_0622: Armstrong still holds % current seat(s)', v; END IF;

  -- History: Armstrong on the day before the oath, Hern on the day of it.
  SELECT count(*) INTO v FROM essentials.office_terms
   WHERE office_id = '68c01d20-17f3-424a-936e-02107dd79fe8'
     AND politician_id = 'abbe5ec0-94fb-4230-bc7c-4b890e4e6387'
     AND (term_start IS NULL OR term_start <= DATE '2026-11-29') AND (term_end IS NULL OR term_end >= DATE '2026-11-29');
  IF v <> 1 THEN RAISE EXCEPTION 'CA_0622: Armstrong does not hold the OK seat on 2026-11-29'; END IF;
  SELECT count(*) INTO v FROM essentials.office_terms
   WHERE office_id = '68c01d20-17f3-424a-936e-02107dd79fe8'
     AND (term_start IS NULL OR term_start <= DATE '2026-11-30') AND (term_end IS NULL OR term_end >= DATE '2026-11-30')
     AND politician_id = '96e589b9-d04a-4749-bf9f-9b66eaea5083';
  IF v <> 1 THEN RAISE EXCEPTION 'CA_0622: Hern does not hold the OK seat on 2026-11-30'; END IF;

  -- The swearing-in rows agree with the stored term starts (FL: Moody 6330df44 from CA_0621; OK: Hern).
  SELECT count(*) INTO v FROM essentials.office_swearing_in s
    JOIN essentials.office_terms t ON t.office_id = s.office_id
   WHERE s.election_date = DATE '2026-11-03' AND s.swearing_in_date = DATE '2026-11-30'
     AND s.rule_id = 'us-senate-special-unexpired-term-oath' AND s.basis = 'published'
     AND t.term_start = s.swearing_in_date
     AND t.id IN ('6330df44-26c1-4201-b850-abbac7f2ea63', 'f6f61cb0-2c1d-437c-9ad4-8645aefee720');
  IF v <> 2 THEN RAISE EXCEPTION 'CA_0622: % of 2 special-election swearing-in rows match their term start', v; END IF;

  -- Nothing else moved off the 20th Amendment rule: 468 federal rows remain on it, Ohio's among them (its
  -- winner, Brown, is not sworn yet, so its row must stay at 2027-01-03 until the oath).
  SELECT count(*) INTO v FROM essentials.office_swearing_in
   WHERE rule_id = 'us-const-amend-xx-1' AND swearing_in_date = DATE '2027-01-03';
  IF v <> 468 THEN
    RAISE EXCEPTION 'CA_0622: % rows remain on us-const-amend-xx-1 at 2027-01-03, expected 468 (did the Ohio row move?)', v;
  END IF;

  -- Drift: unflagged must not rise.
  SELECT unflagged INTO v_unflagged_before FROM ca0622_drift_before;
  SELECT count(*) FILTER (WHERE NOT o.is_vacant) INTO v_unflagged_after
    FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;
  IF v_unflagged_after > v_unflagged_before THEN
    RAISE EXCEPTION 'CA_0622: unflagged drift rose % -> %', v_unflagged_before, v_unflagged_after;
  END IF;

  RAISE NOTICE 'CA_0622 OK: Armstrong to 2026-11-29, Hern from 2026-11-30, one current holder; FL+OK swearing-in rows 2026-11-30; unflagged drift % -> %',
    v_unflagged_before, v_unflagged_after;
END $$;

COMMIT;
