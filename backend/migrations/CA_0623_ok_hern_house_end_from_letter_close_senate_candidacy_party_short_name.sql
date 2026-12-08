-- CA_0623 — Kevin Hern (Oklahoma), three loose ends from bill-history task 88:
--   1. his U.S. House term (OK-1) ends 2026-11-27, the last day his resignation letter says he served, not 2026-11-26;
--   2. his "Candidate for U.S. Senate — Oklahoma" placeholder term closes at election day 2026-11-03 as a winner;
--   3. his empty party_short_name becomes 'R', matching his party 'Republican'.
--
-- Slot CA_0623 reserved via `npm run steward --prefix backend -- slot CA` (author: Chris Andrews). Pure DML, one
-- transaction. Task file: .planning/todos/2026-12-08-bill-history-88-ok-senate-hern-and-swearing-in.md (follow-ups).
-- Evidence and controls: .planning/research/bill-history/88/hern/ (root checkout).
--
-- ─── SOURCE: Congressional Record, Senate, 2026-11-30 (S5854–55) ──────────────────────────────────────────────────
--   CREC-2026-11-30-senate.pdf from govinfo.gov, sha256 090b945d3fcb8b8d0ba21d968c1cdcbd3cb40bcc8cdbfe576117568879a08db6
--   (the copy tasks 86 and 88 fetched; .planning/research/bill-history/88/raw/). Read twice, by two text extractions
--   (pdftotext -layout, which interleaves the columns, and pdftotext reading order, which does not); both give:
--   * LETTER OF RESIGNATION, Hern to the Oklahoma Secretary of State, Washington, DC, October 30, 2026: "I hereby
--     submit my irrevocable resignation from the office of Representative in Congress for Oklahoma's First
--     Congressional District, effective November 27, 2026 at 11:59 p.m. Central Time."
--   * EXECUTIVE DEPARTMENT CERTIFICATE OF ELECTION FOR UNEXPIRED TERM: "on the 3rd day of November 2026, Kevin Hern
--     was duly chosen by the qualified electors of the State of Oklahoma a Senator for the unexpired term ending at
--     noon on the 3rd day of January 2027", signed by Governor Stitt "this 12th day of November ... 2026".
--
-- ─── 1. THE HOUSE END DATE: WHAT EACH DATE IS A DATE OF ───────────────────────────────────────────────────────────
--   CA_0612 read the House Clerk's "Resigned November 27, 2026" (MemberData pred-vacate-date 20261127) as the first
--   EMPTY day, and so ended the term 2026-11-26. The letter settles what the Clerk's date is a date of: the resignation
--   took effect at 11:59 p.m. Central on 2026-11-27, so Hern served all of 2026-11-27 but one minute. The Clerk's date
--   is his LAST day. term_end = 2026-11-27 (inclusive). The seat is empty 2026-11-28 and 2026-11-29; Mark Tedford's
--   term (49452135, from his oath) starts 2026-11-30 and is untouched. The office stays unflagged (Tedford sits now),
--   so the gap is recorded by the two terms' dates, as CA_0612 recorded it.
--   NOT CHANGED, listed for a follow-up: CA_0608 (Gomez, CA-34) and CA_0328 (TX-23, FL-20) used the same Clerk-date
--   reading. Gomez's letter is not in this Senate Record (no "Gomez" in the text), so it is not checked here.
--
-- ─── 2. THE CANDIDACY PLACEHOLDER (CA_0615's pattern) ─────────────────────────────────────────────────────────────
--   CA_0615 left Hern's row open because the Oklahoma results page needed a login. The Governor's certificate of
--   election for the unexpired term, printed in the Record above, is the state's own certification that he won the
--   race (CA_0622 holds his unexpired and six-year terms as one row). As in CA_0615 for a winner: term_end 2026-11-03 (election day,
--   inclusive), how_ended NULL (office_terms_how_ended_check has no word for a candidacy that succeeded), term_start
--   left NULL / 'unknown', and the note names the Senate term that follows: f6f61cb0 (office 68c01d20, from the oath
--   2026-11-30, CA_0622). Not via vacate_office: a candidacy placeholder is not a seat. The office keeps its one (now
--   closed) term, so offices_missing_terms does not move. The office has no races.
--
-- ─── 3. party_short_name ──────────────────────────────────────────────────────────────────────────────────────────
--   Convention read 2026-12-08: of politicians with party 'Republican', 351 carry 'R' and 1,011 carry NULL; of current
--   Republican U.S. Senators, 52 carry 'R' and 6 carry NULL (Hern among them). Hern becomes 'R'.
--
-- ─── WHAT THIS FILE OVERWRITES (prior values, read 2026-12-08; full rows in 88/hern/oldvalues.out) ───────────────
--   office_terms b9052130-b627-487b-8006-866e7880659c (Hern, office 9f7dc1b8, OK-1 House): term_start 2018-11-13,
--     term_end 2026-11-26, how_ended 'resigned', source ending '... first empty day 2026-11-27. CA_0612'.
--     New: term_end 2026-11-27; source gets ' | term_end corrected 2026-11-26 -> 2026-11-27 by CA_0623: ...' appended
--     (the old source is the text before that marker).
--   office_terms 4837fefc-aacd-4286-a2e9-7bfc9b3ab03f (Hern, office d177c5c9 "Candidate for U.S. Senate — Oklahoma"):
--     term_start NULL, start_precision 'unknown', term_end NULL, how_started NULL, how_ended NULL, source exactly
--     'backfill from essentials.offices.politician_id (ADR 0002 phase 2, migration 1459)'.
--     New: term_end 2026-11-03; how_ended NULL; source gets ' | candidacy closed by CA_0623 on 2026-12-08: ...'.
--   politicians 96e589b9-d04a-4749-bf9f-9b66eaea5083 (Kevin Hern, external_id -40001): party 'Republican',
--     party_short_name NULL. New: party_short_name 'R'.
--
-- ROLLBACK: on b9052130 set term_end DATE '2026-11-26' and strip the ' | term_end corrected ... CA_0623 ...' suffix; on
--   4837fefc set term_end NULL and strip the ' | candidacy closed by CA_0623 ...' suffix; on Hern set party_short_name NULL.
-- IDEMPOTENT: yes. Each write is guarded on its old value; a re-run writes 0 rows and every gate still passes.
--
-- CONTROLS (rolled-back dry runs, each with one tamper, each watched failing on its own gate; listed in the PR):
--   drift (offices_missing_terms) read inside this file before any write and compared after, all three parts.

BEGIN;

CREATE TEMP TABLE _ca_0623_plan (politician_id uuid, house_term uuid, house_office uuid, tedford_term uuid,
  tedford_pid uuid, cand_term uuid, cand_office uuid, senate_term uuid, senate_office uuid) ON COMMIT DROP;
INSERT INTO _ca_0623_plan VALUES
  ('96e589b9-d04a-4749-bf9f-9b66eaea5083', 'b9052130-b627-487b-8006-866e7880659c', '9f7dc1b8-eb5c-457f-8b2f-31fb13a33248',
   '49452135-4250-44e7-9c5c-e0fcf16fb6a6', '8078ab81-0f7b-4ea1-80d4-127a6e4c6013',
   '4837fefc-aacd-4286-a2e9-7bfc9b3ab03f', 'd177c5c9-a443-40ae-8f39-1aeb4116f879',
   'f6f61cb0-2c1d-437c-9ad4-8645aefee720', '68c01d20-17f3-424a-936e-02107dd79fe8');

CREATE TEMP TABLE _ca_0623_drift ON COMMIT DROP AS
SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged
  FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;

-- P1-P6: the world is what the header says (old values, or this file's own values on a re-run).
DO $$
DECLARE n int;
BEGIN
  -- P1: the House term is Hern's on OK-1, 2018-11-13 .. 2026-11-26 resigned from CA_0612 (or already 11-27 by CA_0623).
  SELECT count(*) INTO n FROM _ca_0623_plan p JOIN essentials.office_terms t ON t.id = p.house_term
    JOIN essentials.politicians pol ON pol.id = t.politician_id
   WHERE t.office_id = p.house_office AND pol.id = p.politician_id AND pol.full_name = 'Kevin Hern'
     AND t.term_start = DATE '2018-11-13' AND t.how_ended = 'resigned'
     AND (   (t.term_end = DATE '2026-11-26' AND t.source LIKE '%CA_0612' AND t.source NOT LIKE '%CA_0623%')
          OR (t.term_end = DATE '2026-11-27' AND t.source LIKE '%term_end corrected 2026-11-26 -> 2026-11-27 by CA_0623%'));
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0623 P1: Hern''s House term b9052130 is not 2018-11-13 .. 2026-11-26 resigned (CA_0612)'; END IF;

  -- P2: the OK-1 office holds exactly three terms: Hern's, Tedford's 2026-11-30 .. 2027-01-02, and Tedford's 2027 term.
  SELECT count(*) INTO n FROM essentials.office_terms t JOIN _ca_0623_plan p ON t.office_id = p.house_office;
  IF n <> 3 THEN RAISE EXCEPTION 'CA_0623 P2: office 9f7dc1b8 has % terms, expected 3', n; END IF;
  SELECT count(*) INTO n FROM _ca_0623_plan p JOIN essentials.office_terms t ON t.id = p.tedford_term
   WHERE t.office_id = p.house_office AND t.politician_id = p.tedford_pid
     AND t.term_start = DATE '2026-11-30' AND t.term_end = DATE '2027-01-02';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0623 P2: Tedford''s term 49452135 is not 2026-11-30 .. 2027-01-02'; END IF;

  -- P3: the placeholder is Hern's only term on "Candidate for U.S. Senate — Oklahoma", open and undated (or closed by us).
  SELECT count(*) INTO n FROM _ca_0623_plan p JOIN essentials.office_terms t ON t.id = p.cand_term
    JOIN essentials.offices o ON o.id = t.office_id
   WHERE t.office_id = p.cand_office AND t.politician_id = p.politician_id
     AND o.title = 'Candidate for U.S. Senate — Oklahoma'
     AND t.term_start IS NULL AND t.start_precision = 'unknown' AND t.how_started IS NULL AND t.how_ended IS NULL
     AND (   (t.term_end IS NULL
              AND t.source = 'backfill from essentials.offices.politician_id (ADR 0002 phase 2, migration 1459)')
          OR (t.term_end = DATE '2026-11-03' AND t.source LIKE '%candidacy closed by CA_0623%'));
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0623 P3: placeholder term 4837fefc is not the open migration-1459 backfill row'; END IF;
  SELECT count(*) INTO n FROM essentials.office_terms t JOIN _ca_0623_plan p ON t.office_id = p.cand_office;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0623 P3: office d177c5c9 has % terms, expected 1', n; END IF;

  -- P4: the Senate term that follows the candidacy is Hern's, from the oath 2026-11-30, open-ended (CA_0622).
  SELECT count(*) INTO n FROM _ca_0623_plan p JOIN essentials.office_terms t ON t.id = p.senate_term
   WHERE t.office_id = p.senate_office AND t.politician_id = p.politician_id
     AND t.term_start = DATE '2026-11-30' AND t.term_end IS NULL;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0623 P4: Hern''s Senate term f6f61cb0 is not 2026-11-30 .. open'; END IF;

  -- P5: Hern is a Republican whose party_short_name is NULL (or already 'R').
  SELECT count(*) INTO n FROM _ca_0623_plan p JOIN essentials.politicians pol ON pol.id = p.politician_id
   WHERE pol.full_name = 'Kevin Hern' AND pol.external_id = '-40001' AND pol.party = 'Republican'
     AND (pol.party_short_name IS NULL OR pol.party_short_name = 'R');
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0623 P5: Kevin Hern is not party Republican with party_short_name NULL'; END IF;

  -- P6: the convention: 'R' is what Republican rows carry when the field is set.
  SELECT count(*) INTO n FROM essentials.politicians WHERE party = 'Republican' AND party_short_name = 'R';
  IF n < 300 THEN RAISE EXCEPTION 'CA_0623 P6: only % Republican rows carry R; convention not as read', n; END IF;
END $$;

-- ▼▼ office_terms incumbency guard, BLOCK A ▼▼
-- @incumbency-decision: gated — moves Kevin Hern's OK-1 House term_end 2026-11-26 -> 2026-11-27 and closes his OK Senate candidacy placeholder at 2026-11-03
CREATE TEMP TABLE _ca_0623_people ON COMMIT DROP AS SELECT politician_id FROM _ca_0623_plan;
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
   AND rc.politician_id IN (SELECT politician_id FROM _ca_0623_people);
-- ▲▲ END OF BLOCK A ▲▲

-- 1. House term ends on the last day served (guarded on the old value: a re-run writes 0 rows).
UPDATE essentials.office_terms t
   SET term_end = DATE '2026-11-27',
       source   = t.source || ' | term_end corrected 2026-11-26 -> 2026-11-27 by CA_0623: Hern''s resignation letter (Congressional Record 2026-11-30, S5854) is "effective November 27, 2026 at 11:59 p.m. Central Time", so the Clerk''s "Resigned November 27, 2026" is his last day served; seat empty 2026-11-28 .. 2026-11-29'
  FROM _ca_0623_plan p
 WHERE t.id = p.house_term AND t.term_end = DATE '2026-11-26';

-- 2. Candidacy placeholder closes at election day as a winner (CA_0615's pattern).
UPDATE essentials.office_terms t
   SET term_end  = DATE '2026-11-03',
       how_ended = NULL,
       source    = t.source || ' | candidacy closed by CA_0623 on 2026-12-08: won the 2026-11-03 special election for the unexpired term ending 2027-01-03 (Oklahoma Executive Department Certificate of Election for Unexpired Term, signed 2026-11-12, printed in the Congressional Record 2026-11-30, S5854–55); his U.S. Senate term f6f61cb0 follows from his oath 2026-11-30 (CA_0622)'
  FROM _ca_0623_plan p
 WHERE t.id = p.cand_term AND t.term_end IS NULL;

-- 3. party_short_name.
UPDATE essentials.politicians pol
   SET party_short_name = 'R'
  FROM _ca_0623_plan p
 WHERE pol.id = p.politician_id AND pol.party_short_name IS NULL;

-- ▼▼ office_terms incumbency guard, BLOCK B ▼▼
DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM _ca_0623_people;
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
-- ▲▲ END OF BLOCK B ▲▲

-- POST: the end state, read back through the occupancy helpers.
DO $$
DECLARE n int; who uuid; d record;
BEGIN
  -- G1: Hern holds OK-1 through 2026-11-27 and not after; nobody on 11-28 or 11-29; Tedford from 11-30.
  SELECT count(*), max(h.politician_id::text)::uuid INTO n, who
    FROM essentials.office_holders_as_of(DATE '2026-11-27') h JOIN _ca_0623_plan p ON h.office_id = p.house_office;
  IF n <> 1 OR who IS DISTINCT FROM '96e589b9-d04a-4749-bf9f-9b66eaea5083'::uuid THEN
    RAISE EXCEPTION 'CA_0623 G1: on 2026-11-27 OK-1 is held by % row(s), holder %, expected Hern alone', n, who;
  END IF;
  FOR d IN SELECT DATE '2026-11-28' AS day UNION ALL SELECT DATE '2026-11-29' LOOP
    SELECT count(h.politician_id) INTO n
      FROM essentials.office_holders_as_of(d.day) h JOIN _ca_0623_plan p ON h.office_id = p.house_office;
    IF n <> 0 THEN RAISE EXCEPTION 'CA_0623 G1: on % OK-1 has % holder(s), expected a vacancy', d.day, n; END IF;
  END LOOP;
  SELECT count(*), max(h.politician_id::text)::uuid INTO n, who
    FROM essentials.office_holders_as_of(DATE '2026-11-30') h JOIN _ca_0623_plan p ON h.office_id = p.house_office;
  IF n <> 1 OR who IS DISTINCT FROM '8078ab81-0f7b-4ea1-80d4-127a6e4c6013'::uuid THEN
    RAISE EXCEPTION 'CA_0623 G1: on 2026-11-30 OK-1 is held by % row(s), holder %, expected Tedford alone', n, who;
  END IF;

  -- G2: today OK-1 has exactly one current holder, Tedford, and the office is unflagged.
  SELECT count(och.politician_id), max(och.politician_id::text)::uuid INTO n, who
    FROM essentials.office_current_holder och JOIN _ca_0623_plan p ON och.office_id = p.house_office;
  IF n <> 1 OR who IS DISTINCT FROM '8078ab81-0f7b-4ea1-80d4-127a6e4c6013'::uuid THEN
    RAISE EXCEPTION 'CA_0623 G2: OK-1 has % current holder(s) (%), expected Tedford alone', n, who;
  END IF;
  SELECT count(*) INTO n FROM essentials.offices o JOIN _ca_0623_plan p ON o.id = p.house_office
   WHERE NOT o.is_vacant AND o.vacant_since IS NULL;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0623 G2: office 9f7dc1b8 is flagged vacant'; END IF;

  -- G3: today Hern holds exactly one current seat, the Senate (no longer the candidacy placeholder).
  SELECT count(*), max(och.office_id::text)::uuid INTO n, who
    FROM essentials.office_current_holder och JOIN _ca_0623_plan p ON och.politician_id = p.politician_id;
  IF n <> 1 OR who IS DISTINCT FROM '68c01d20-17f3-424a-936e-02107dd79fe8'::uuid THEN
    RAISE EXCEPTION 'CA_0623 G3: Hern currently holds % office(s) (%), expected the Senate seat alone', n, who;
  END IF;

  -- G4: the House term reads 2026-11-27 resigned; the placeholder reads 2026-11-03 with no end reason.
  SELECT count(*) INTO n FROM essentials.office_terms t JOIN _ca_0623_plan p ON t.id = p.house_term
   WHERE t.term_end = DATE '2026-11-27' AND t.how_ended = 'resigned' AND t.term_start = DATE '2018-11-13';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0623 G4: House term b9052130 does not end 2026-11-27 resigned'; END IF;
  SELECT count(*) INTO n FROM essentials.office_terms t JOIN _ca_0623_plan p ON t.id = p.cand_term
   WHERE t.term_end = DATE '2026-11-03' AND t.how_ended IS NULL AND t.term_start IS NULL
     AND t.source LIKE '%candidacy closed by CA_0623%f6f61cb0%';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0623 G4: placeholder 4837fefc is not closed 2026-11-03 naming f6f61cb0'; END IF;

  -- G5: party_short_name.
  SELECT count(*) INTO n FROM essentials.politicians pol JOIN _ca_0623_plan p ON pol.id = p.politician_id
   WHERE pol.party = 'Republican' AND pol.party_short_name = 'R';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0623 G5: Hern''s party_short_name is not R'; END IF;

  -- G6: drift unchanged in all three parts (baseline 235 unflagged is never moved).
  SELECT count(*) INTO n
    FROM (SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged,
                 count(*) FILTER (WHERE NOT o.is_vacant) unflagged
            FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id) a,
         _ca_0623_drift b
   WHERE a.total = b.total AND a.flagged = b.flagged AND a.unflagged = b.unflagged AND a.unflagged <= 235;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0623 G6: drift moved or unflagged is above 235'; END IF;

  SELECT unflagged INTO n FROM _ca_0623_drift;
  RAISE NOTICE 'CA_0623 OK: Hern House term to 2026-11-27, OK-1 empty 11-28..11-29, Tedford from 11-30; candidacy closed 2026-11-03; party_short_name R; unflagged drift % -> %', n, n;
END $$;

COMMIT;
