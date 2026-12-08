-- CA_0612 — U.S. House, Oklahoma 1st District: close Rep. Kevin Hern's term (resigned 2026-11-27) and seat
-- Rep. Mark Tedford from his oath on 2026-11-30 for the rest of the 119th Congress. Our data still seats Hern to
-- 2027-01-02. Tedford's own term from 2027-01-03 (CC_0453, the 2026-11-03 general) is left untouched. Tedford's
-- House bioguide id (T000493) goes into the id map by seat.
--
-- Task 79 of the bill-history build-out (.planning/todos/2026-12-08-bill-history-79-ok1-hern-tedford.md), found by
-- task 77 (CA_0608 compared every House seat with the Clerk's list). Slot CA_0612 reserved via
-- `npm run steward --prefix backend -- slot CA` (author: Chris Andrews). Pure DML.
--
-- ─── SOURCES, READ 2026-12-08 BY curl (no WebFetch; copies in .planning/research/bill-history/79/evidence/) ────────
--   * House Clerk MemberData.xml (clerk.house.gov/xml/lists/MemberData.xml, publish-date "December 3, 2026"),
--     statedistrict OK01: official-name "Mark Tedford", bioguideID T000493, elected-date 20261103, sworn-date 20261130;
--     footnote "Elected November 3, 2026, to fill the vacancy due to the resignation of Kevin Hern, November 27, 2026.";
--     predecessor Hern (memindex H001082), pred-vacate-date 20261127.
--   * House Clerk, Vacancies of the 119th Congress (clerk.house.gov/Members/ViewVacancies), Session 2:
--     "Oklahoma – 1st District | Resigned November 27, 2026 | Rep. Kevin Hern | Rep. Mark Tedford | Oath of Office on
--     November 30, 2026". The two lists are the Clerk's own and agree.
--
-- ─── THE DATES: WHAT EACH IS A DATE OF ──────────────────────────────────────────────────────────────────────────
--   * The Clerk dates the VACANCY (pred-vacate-date), so 2026-11-27 is the first empty day and Hern's term ends
--     2026-11-26 — the reading CA_0608 (CA-34) and CA_0328 (TX-23, FL-20) used for the same Clerk lists.
--   * Tedford's oath, 2026-11-30, is his term_start (the day he took the seat; "elected" 2026-11-03 is not a start).
--     His term for the rest of the 119th Congress ends 2027-01-02, the day before his own 2027 term — the shape
--     Aisha Wahab (CA-14, CA_0294) and Everton Blair Jr. (GA-13, CA_0326) hold.
--   * The seat was empty 2026-11-27 .. 2026-11-29. vacate_office flags it; the flag is cleared in this file because
--     Tedford sits now (the `is_vacant` trap: seat_officeholder never clears it). The gap is recorded by the two
--     terms' dates, not by vacant_since.
--
-- ─── WHY NOT seat_officeholder ──────────────────────────────────────────────────────────────────────────────────
--   seat_officeholder inserts an open-ended term (term_end NULL), which overlaps Tedford's own 2027 term, and
--   office_terms_no_overlap refuses it. The term is a bounded INSERT instead. Hern's term is closed explicitly first
--   with vacate_office, so nothing closes it at "start - 1" (2026-11-29) across the vacancy.
--
-- ─── CHECKED, NOT CHANGED ───────────────────────────────────────────────────────────────────────────────────────
--   * Tedford already has a politician row (8078ab81-0f7b-4ea1-80d4-127a6e4c6013, external_id -400144, "Mark
--     Tedford"); no new row. It had no bioguide row in the id map, and nobody holds T000493.
--   * Hern (96e589b9-d04a-4749-bf9f-9b66eaea5083) holds three terms: this House term; the U.S. Senate seat from
--     2027-01-03 (f6f61cb0, office 68c01d20, untouched); and an undated term on office d177c5c9 "Candidate for U.S.
--     Senate — Oklahoma" (term 4837fefc, NULL/NULL, 'unknown', from the ADR 0002 phase 2 backfill, migration 1459). That
--     last one is a candidacy placeholder, not a seat; it is read and left as it is (follow-up in the task file: it
--     shows as a current holding with is_placeholder_occupancy = false). The gates assert it did not move.
--   * Race rows: Tedford's 2026-11-03 OK-1 general is dated before his new term_start, so incumbency does not move for
--     him; Hern's races are for the Senate seat. The guard below checks both.
--
-- ─── WHAT THIS FILE OVERWRITES (prior values, read 2026-12-08) ───────────────────────────────────────────────────
--   term b9052130-b627-487b-8006-866e7880659c, Kevin Hern, office 9f7dc1b8 (NATIONAL_LOWER geo_id 4001): term_start
--     2018-11-13 (day), term_end 2027-01-02, how_ended 'term_expired', source 'unitedstates/congress-legislators,
--     fetched 2026-08-02 — start of current unbroken rep service (bioguide H001082); migration 1536'. vacate_office
--     sets term_end 2026-11-26, how_ended 'resigned' and appends ' | vacated: <plan source>' (which ends 'CA_0612').
--   office 9f7dc1b8-eb5c-457f-8b2f-31fb13a33248: is_vacant false, vacant_since NULL (set and cleared again here).
--
-- ROLLBACK: delete the term this file inserts (Tedford, office 9f7dc1b8, term_start 2026-11-30) and the id-map row
--   (bioguide T000493, Tedford); on Hern's term set term_end DATE '2027-01-02', how_ended 'term_expired' and strip the
--   ' | vacated: …CA_0612' suffix from source.
-- IDEMPOTENT: no. P2 refuses a re-run (Hern's term no longer ends 2027-01-02), by design.
--
-- CONTROLS
--   * Seat counts: Oklahoma 5 of 5 House seats held before and after (Hern's seat now Tedford's).
--   * Drift (offices_missing_terms): read inside this file before any write and compared after; unchanged in all
--     three parts. 263 / 28 / 235 on 2026-12-08.
--   * Each gate's control is a rolled-back dry run with one tamper that fails on its own gate's message: listed in
--     the PR.

BEGIN;

CREATE TEMP TABLE _ca_0612_plan (office_id uuid, geo_id text, old_term_id uuid, old_pid uuid, old_name text,
  next_term_id uuid, new_pid uuid, new_name text, first_empty date, new_start date, new_end date, bioguide text,
  placeholder_term_id uuid, src text) ON COMMIT DROP;
INSERT INTO _ca_0612_plan VALUES
  ('9f7dc1b8-eb5c-457f-8b2f-31fb13a33248'::uuid, '4001', 'b9052130-b627-487b-8006-866e7880659c'::uuid,
   '96e589b9-d04a-4749-bf9f-9b66eaea5083'::uuid, 'Kevin Hern',
   'ae3547cd-b80d-4494-9629-342779bc8d91'::uuid, '8078ab81-0f7b-4ea1-80d4-127a6e4c6013'::uuid, 'Mark Tedford',
   DATE '2026-11-27', DATE '2026-11-30', DATE '2027-01-02', 'T000493',
   '4837fefc-aacd-4286-a2e9-7bfc9b3ab03f'::uuid,
   'House Clerk MemberData.xml (publish-date December 3, 2026), OK01: Mark Tedford (bioguide T000493), elected 2026-11-03 "to fill the vacancy due to the resignation of Kevin Hern, November 27, 2026", sworn 2026-11-30; Vacancies of the 119th Congress, read 2026-12-08: "Oklahoma – 1st District | Resigned November 27, 2026 | Rep. Kevin Hern | Rep. Mark Tedford | Oath of Office on November 30, 2026". The Clerk dates the vacancy (as CA_0608): first empty day 2026-11-27. CA_0612');

CREATE TEMP TABLE _ca_0612_drift ON COMMIT DROP AS
SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged
  FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;

CREATE TEMP TABLE _ca_0612_placeholder ON COMMIT DROP AS
SELECT t.* FROM essentials.office_terms t JOIN _ca_0612_plan p ON t.id = p.placeholder_term_id;

CREATE TEMP TABLE _ca_0612_ok_before ON COMMIT DROP AS
SELECT count(och.politician_id) held, count(*) seats
  FROM essentials.offices o JOIN essentials.districts d ON d.id = o.district_id
  LEFT JOIN essentials.office_current_holder och ON och.office_id = o.id
 WHERE d.district_type = 'NATIONAL_LOWER' AND d.state = 'OK';

-- P0-P6: the world is what the header says, before anything is written.
DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM _ca_0612_plan;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0612 P0: plan has % rows, expected 1', n; END IF;

  -- P1: the office is OK-1 on NATIONAL_LOWER and not flagged vacant.
  SELECT count(*) INTO n FROM _ca_0612_plan p JOIN essentials.offices o ON o.id = p.office_id
    JOIN essentials.districts d ON d.id = o.district_id
   WHERE d.district_type = 'NATIONAL_LOWER' AND d.geo_id = p.geo_id AND d.state = 'OK'
     AND NOT o.is_vacant AND o.vacant_since IS NULL;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0612 P1: office is not an unflagged NATIONAL_LOWER OK %', '4001'; END IF;

  -- P2: Hern's term is the one the header describes (holder by id AND name, dates, how_ended).
  SELECT count(*) INTO n FROM _ca_0612_plan p JOIN essentials.office_terms t ON t.id = p.old_term_id
    JOIN essentials.politicians pol ON pol.id = t.politician_id
   WHERE t.office_id = p.office_id AND t.politician_id = p.old_pid AND pol.full_name = p.old_name
     AND t.term_start = DATE '2018-11-13' AND t.term_end = DATE '2027-01-02' AND t.how_ended = 'term_expired';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0612 P2: Hern''s term b9052130 is not 2018-11-13 .. 2027-01-02 term_expired (already run?)'; END IF;

  -- P3: Tedford's own 2027 term is there, open-ended, and he is the person named.
  SELECT count(*) INTO n FROM _ca_0612_plan p JOIN essentials.office_terms t ON t.id = p.next_term_id
    JOIN essentials.politicians pol ON pol.id = t.politician_id
   WHERE t.office_id = p.office_id AND t.politician_id = p.new_pid AND pol.full_name = p.new_name
     AND t.term_start = DATE '2027-01-03' AND t.term_end IS NULL;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0612 P3: Tedford''s 2027 term ae3547cd is not as expected'; END IF;

  -- P4: the office holds exactly those two terms.
  SELECT count(*) INTO n FROM essentials.office_terms t JOIN _ca_0612_plan p ON t.office_id = p.office_id;
  IF n <> 2 THEN RAISE EXCEPTION 'CA_0612 P4: office 9f7dc1b8 has % terms, expected 2', n; END IF;

  -- P5: Tedford holds no other term covering any day of the new one, on any office.
  SELECT count(*) INTO n FROM essentials.office_terms t JOIN _ca_0612_plan p ON t.politician_id = p.new_pid
   WHERE t.id <> p.next_term_id
     AND daterange(t.term_start, t.term_end, '[]') && daterange(p.new_start, p.new_end, '[]');
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0612 P5: Tedford already holds % term(s) overlapping 2026-11-30 .. 2027-01-02', n; END IF;

  -- P6: T000493 is held by nobody, and Tedford holds no other bioguide id.
  SELECT count(*) INTO n FROM essentials.legislative_politician_id_map m, _ca_0612_plan p
   WHERE m.id_type = 'bioguide' AND (m.id_value = p.bioguide OR m.politician_id = p.new_pid);
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0612 P6: % bioguide id-map row(s) already name T000493 or Tedford', n; END IF;
END $$;

-- @incumbency-decision: gated — closes Kevin Hern's OK-1 House term on 2026-11-26 and opens Mark Tedford's 2026-11-30 .. 2027-01-02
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
   AND rc.politician_id IN (SELECT old_pid FROM _ca_0612_plan UNION SELECT new_pid FROM _ca_0612_plan);

-- 1. Close Hern's term on the day before the vacancy (flags the seat vacant from 2026-11-27).
SELECT essentials.vacate_office(p.office_id, p.first_empty, p.src, 'resigned') FROM _ca_0612_plan p;

-- 2. Tedford from his oath to the end of the 119th Congress (bounded; seat_officeholder would overlap his 2027 term).
INSERT INTO essentials.office_terms (office_id, politician_id, term_start, start_precision, how_started, term_end, how_ended, source)
SELECT p.office_id, p.new_pid, p.new_start, 'day', 'elected', p.new_end, 'term_expired', p.src
  FROM _ca_0612_plan p
 WHERE NOT EXISTS (SELECT 1 FROM essentials.office_terms t
                    WHERE t.office_id = p.office_id AND t.politician_id = p.new_pid AND t.term_start = p.new_start);

-- 3. He sits now: clear the flag vacate_office set.
UPDATE essentials.offices o SET is_vacant = false, vacant_since = NULL
  FROM _ca_0612_plan p
 WHERE o.id = p.office_id AND (o.is_vacant OR o.vacant_since IS NOT NULL);

-- 4. His House bioguide id, by seat (the Clerk's OK01 row names him and this office is now his).
INSERT INTO essentials.legislative_politician_id_map (politician_id, id_type, id_value, source, match_method, verified_at)
SELECT p.new_pid, 'bioguide', p.bioguide,
       'House Clerk MemberData.xml (publish-date December 3, 2026), OK01: Mark Tedford, bioguideID T000493, sworn 2026-11-30; seat agrees (CA_0612)',
       'seat', now()
  FROM _ca_0612_plan p
 WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
                    WHERE m.politician_id = p.new_pid AND m.id_type = 'bioguide' AND m.id_value = p.bioguide);

DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) * 2 INTO v_planned FROM _ca_0612_plan;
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

-- G1-G9: the end state.
DO $$
DECLARE n int; d_before record; d_after record; ok_after record; ok_before record;
BEGIN
  -- G1: Hern's term ends 2026-11-26, resigned, and its source carries this file's plan source.
  SELECT count(*) INTO n FROM _ca_0612_plan p JOIN essentials.office_terms t ON t.id = p.old_term_id
   WHERE t.politician_id = p.old_pid AND t.term_start = DATE '2018-11-13' AND t.term_end = p.first_empty - 1
     AND t.how_ended = 'resigned' AND t.source LIKE 'unitedstates/congress-legislators, fetched 2026-08-02%| vacated: House Clerk MemberData.xml%CA_0612';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0612 G1: Hern''s term is not closed 2026-11-26 resigned with this file''s source'; END IF;

  -- G2: Tedford's new term is exactly as planned.
  SELECT count(*) INTO n FROM _ca_0612_plan p JOIN essentials.office_terms t ON t.office_id = p.office_id
   WHERE t.politician_id = p.new_pid AND t.term_start = p.new_start AND t.term_end = p.new_end
     AND t.start_precision = 'day' AND t.how_started = 'elected' AND t.how_ended = 'term_expired' AND t.source = p.src;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0612 G2: Tedford''s 2026-11-30 .. 2027-01-02 term is not as planned (found %)', n; END IF;

  -- G3: his 2027 term is untouched, and the office now holds three terms.
  SELECT count(*) INTO n FROM _ca_0612_plan p JOIN essentials.office_terms t ON t.id = p.next_term_id
   WHERE t.politician_id = p.new_pid AND t.term_start = DATE '2027-01-03' AND t.term_end IS NULL;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0612 G3: Tedford''s 2027 term moved'; END IF;
  SELECT count(*) INTO n FROM essentials.office_terms t JOIN _ca_0612_plan p ON t.office_id = p.office_id;
  IF n <> 3 THEN RAISE EXCEPTION 'CA_0612 G3: office 9f7dc1b8 has % terms, expected 3', n; END IF;

  -- G4: Tedford is the current holder of OK-1 (one row), and the seat is not flagged vacant.
  SELECT count(*) INTO n FROM essentials.office_current_holder och JOIN _ca_0612_plan p ON och.office_id = p.office_id
   WHERE och.politician_id = p.new_pid;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0612 G4: Tedford is not the current OK-1 holder (found %)', n; END IF;
  SELECT count(*) INTO n FROM essentials.office_current_holder och JOIN _ca_0612_plan p ON och.office_id = p.office_id;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0612 G4: OK-1 resolves % current rows, expected 1', n; END IF;
  SELECT count(*) INTO n FROM essentials.offices o JOIN _ca_0612_plan p ON o.id = p.office_id
   WHERE o.is_vacant OR o.vacant_since IS NOT NULL;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0612 G4: OK-1 is still flagged vacant'; END IF;

  -- G5: history reads right on each side of the gap: Hern on 11-26, nobody on 11-28, Tedford on 11-30.
  SELECT count(*) INTO n FROM essentials.office_holders_as_of(DATE '2026-11-26') h JOIN _ca_0612_plan p ON h.office_id = p.office_id AND h.politician_id = p.old_pid;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0612 G5: Hern does not hold OK-1 on 2026-11-26'; END IF;
  SELECT count(h.politician_id) INTO n FROM essentials.office_holders_as_of(DATE '2026-11-28') h JOIN _ca_0612_plan p ON h.office_id = p.office_id;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0612 G5: someone holds OK-1 on 2026-11-28 (the vacancy)'; END IF;
  SELECT count(*) INTO n FROM essentials.office_holders_as_of(DATE '2026-11-30') h JOIN _ca_0612_plan p ON h.office_id = p.office_id AND h.politician_id = p.new_pid;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0612 G5: Tedford does not hold OK-1 on 2026-11-30'; END IF;

  -- G6: Hern's candidacy placeholder term did not move, and Hern holds no current House seat.
  SELECT count(*) INTO n FROM essentials.office_terms t JOIN _ca_0612_placeholder b ON b.id = t.id
   WHERE t.office_id = b.office_id AND t.politician_id = b.politician_id AND t.term_start IS NOT DISTINCT FROM b.term_start
     AND t.term_end IS NOT DISTINCT FROM b.term_end AND t.source = b.source AND t.how_ended IS NOT DISTINCT FROM b.how_ended;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0612 G6: Hern''s placeholder term 4837fefc changed'; END IF;
  SELECT count(*) INTO n FROM essentials.office_current_holder och JOIN essentials.offices o ON o.id = och.office_id
    JOIN essentials.districts d ON d.id = o.district_id JOIN _ca_0612_plan p ON och.politician_id = p.old_pid
   WHERE d.district_type = 'NATIONAL_LOWER';
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0612 G6: Hern still holds % current House seat(s)', n; END IF;

  -- G7: the bioguide row is there once, for Tedford, by seat.
  SELECT count(*) INTO n FROM essentials.legislative_politician_id_map m JOIN _ca_0612_plan p
    ON m.id_type = 'bioguide' AND m.id_value = p.bioguide
   WHERE m.politician_id = p.new_pid AND m.match_method = 'seat';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0612 G7: expected one bioguide T000493 row for Tedford by seat, found %', n; END IF;

  -- G8: drift unchanged in all three parts (a closed term is still a term row; no office gained or lost one).
  SELECT * INTO d_before FROM _ca_0612_drift;
  SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged
    INTO d_after FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;
  IF d_after.total <> d_before.total OR d_after.flagged <> d_before.flagged OR d_after.unflagged <> d_before.unflagged THEN
    RAISE EXCEPTION 'CA_0612 G8: drift moved: % / % / % -> % / % / %', d_before.total, d_before.flagged, d_before.unflagged,
      d_after.total, d_after.flagged, d_after.unflagged;
  END IF;

  -- G9: Oklahoma's House seats: 5 of 5 held before and after.
  SELECT * INTO ok_before FROM _ca_0612_ok_before;
  SELECT count(och.politician_id) held, count(*) seats INTO ok_after
    FROM essentials.offices o JOIN essentials.districts d ON d.id = o.district_id
    LEFT JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE d.district_type = 'NATIONAL_LOWER' AND d.state = 'OK';
  IF ok_before.held <> 5 OR ok_before.seats <> 5 OR ok_after.held <> 5 OR ok_after.seats <> 5 THEN
    RAISE EXCEPTION 'CA_0612 G9: Oklahoma House seats held % of % before, % of % after (expected 5 of 5)',
      ok_before.held, ok_before.seats, ok_after.held, ok_after.seats;
  END IF;
END $$;

COMMIT;
