-- CA_0608 — U.S. House, California 34th District: vacate the seat. Our data still seats Rep. Jimmy Gomez in his
-- current term (closed ahead of time at 2027-01-02, 'term_expired'); the House Clerk lists the seat vacant from his
-- resignation on 2026-12-03. The term is closed on 2026-12-02 'resigned' and the seat flagged vacant from 2026-12-03.
-- Nobody is seated now. Angela Gonzales-Torres, who won the 2026-11-03 general, keeps her term from 2027-01-03,
-- untouched.
--
-- Task 77 of the bill-history build-out (.planning/todos/2026-12-08-bill-history-77-ca34-gomez-vacate.md), found by
-- task 67 (CA_0606 refused Gomez's id row for this reason). Slot CA_0608 reserved via
-- `npm run steward --prefix backend -- slot CA` (author: Chris Andrews). Pure DML.
--
-- ─── SOURCES, READ 2026-12-08 BY curl (no WebFetch) ─────────────────────────────────────────────────────────────
--   * House Clerk, Vacancies of the 119th Congress (clerk.house.gov/Members/ViewVacancies), Session 2:
--     "California – 34th District | Resigned December 03, 2026 | Rep. Jimmy Gomez", no successor listed.
--   * House Clerk MemberData.xml (clerk.house.gov/xml/lists/MemberData.xml, publish-date "December 3, 2026"),
--     statedistrict CA34: no member; footnote "Vacancy due to the resignation of Jimmy Gomez, December 3, 2026."
--   The two are the Clerk's own lists and agree.
--
-- ─── THE DATE: WHAT IT IS A DATE OF ─────────────────────────────────────────────────────────────────────────────
--   The Clerk dates the VACANCY, so 2026-12-03 is vacant_since (the first empty day), and vacate_office writes
--   term_end = 2026-12-02. This follows CA_0328, which dated the TX-23 and FL-20 House vacancies from the same Clerk
--   page the same way ("The Clerk's date is the date of the VACANCY, which is what vacant_since records"), so every
--   House vacancy in our data reads the Clerk's date one way. (Overnight decision 2026-12-08, recorded in the task
--   file: if the Clerk's date were instead read as his last day served, the term would end one day later.)
--
-- ─── OTHER SEATS ON THE CLERK'S LISTS ───────────────────────────────────────────────────────────────────────────
--   All 441 NATIONAL_LOWER offices compared by surname with MemberData.xml (2026-12-08). Two differ: CA-34 (this file)
--   and OK-1, where we still seat Kevin Hern (term to 2027-01-02) but the Clerk lists Mark Tedford ("Elected November
--   3, 2026, to fill the vacancy due to the resignation of Kevin Hern, November 27, 2026"; oath 2026-11-30). OK-1 is
--   left to its own file (another state). TX-23 and FL-20 are vacant on both sides (CA_0328). The comparison's
--   positive control is CA-34 itself, known stale before the scan, which it reported.
--
-- ─── CHECKED, NOT CHANGED ───────────────────────────────────────────────────────────────────────────────────────
--   Gomez (99d93781-7c5f-492c-b959-ee502ca05c29) holds one office_terms row, this one (P3). Ten politicians rows carry
--   the surname Gomez; the plan pins his id, and P2 asserts the term's holder by id and full_name.
--   His race rows: 2026-06-02 primary (advanced) and 2026-11-03 general (lost), both is_incumbent true and both dated
--   before his new last day, so incumbency does not move (the guard below checks it).
--   politicians.is_active is left true, as the 2.9 vacate files did for outgoing members.
--   ⚠ Follow-up (not here): from 2027-01-03 Gonzales-Torres resolves as holder while the office is still flagged
--   is_vacant; clear is_vacant / vacant_since on 4e1ab309-… then (the `is_vacant` trap in backend/migrations/CLAUDE.md).
--
-- ─── WHAT THIS FILE OVERWRITES (prior values, read 2026-12-08) ───────────────────────────────────────────────────
--   office 4e1ab309-a5d2-4c98-9a0d-11034f4896b2 (NATIONAL_LOWER geo_id 0634): is_vacant false, vacant_since NULL.
--   term 12a5d9ec-1e92-42a9-9bc0-96fa75d81bde, Jimmy Gomez: term_start 2017-07-11 (day), term_end 2027-01-02,
--     how_ended 'term_expired', source begins 'unitedstates/congress-legislators, fetched 2026-08-02 — start of curren…'
--     (left as is; vacate_office appends ' | vacated: <plan source>', which ends 'CA_0608').
--
-- ROLLBACK: on the term set term_end DATE '2027-01-02', how_ended 'term_expired' and strip the ' | vacated: …CA_0608'
--   suffix from source; on the office set is_vacant false, vacant_since NULL.
-- IDEMPOTENT: vacate_office is a no-op on a re-run; but P2 refuses a re-run (the term no longer ends 2027-01-02), by
--   design.
--
-- CONTROLS
--   * Seat counts: California 52 of 52 House seats held before, 51 after; the House 439 of 441 offices held before
--     (TX-23, FL-20 empty), 438 after.
--   * Drift (offices_missing_terms): read inside this file before any write and compared after; unchanged in all three
--     parts (a closed term is still a term row). 263 / 28 / 235 on 2026-12-08.
--   * Each gate's control is a rolled-back dry run with one tamper that fails on its own gate's message: listed in
--     the PR.

BEGIN;

CREATE TEMP TABLE _ca_0608_plan (office_id uuid, geo_id text, old_term_id uuid, old_pid uuid, old_name text,
  next_term_id uuid, next_pid uuid, first_empty date, how_ended text, src text) ON COMMIT DROP;
INSERT INTO _ca_0608_plan VALUES
  ('4e1ab309-a5d2-4c98-9a0d-11034f4896b2'::uuid, '0634', '12a5d9ec-1e92-42a9-9bc0-96fa75d81bde'::uuid,
   '99d93781-7c5f-492c-b959-ee502ca05c29'::uuid, 'Jimmy Gomez',
   'ac16d0ca-9149-42b9-8561-67165a199cc3'::uuid, '7b99c301-222a-4ebf-8427-c7290685e245'::uuid,
   DATE '2026-12-03', 'resigned',
   'House Clerk, Vacancies of the 119th Congress (clerk.house.gov/Members/ViewVacancies), read 2026-12-08: "California – 34th District | Resigned December 03, 2026 | Rep. Jimmy Gomez"; MemberData.xml (publish-date December 3, 2026) CA34: "Vacancy due to the resignation of Jimmy Gomez, December 3, 2026." The Clerk dates the vacancy (as CA_0328): first empty day 2026-12-03. CA_0608');

CREATE TEMP TABLE _ca_0608_drift ON COMMIT DROP AS
SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged
  FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;

-- P0-P5: the world is what the header says, before anything is written.
DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM _ca_0608_plan;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0608 P0: plan has % rows, expected 1', n; END IF;

  -- P1: the pinned office is the unflagged NATIONAL_LOWER seat for CA-34.
  SELECT count(*) INTO n
    FROM _ca_0608_plan pl
    JOIN essentials.offices o ON o.id = pl.office_id AND NOT o.is_vacant AND o.vacant_since IS NULL
    JOIN essentials.districts dd ON dd.id = o.district_id AND dd.district_type = 'NATIONAL_LOWER' AND dd.geo_id = pl.geo_id;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0608 P1: the office is not the unflagged NATIONAL_LOWER CA-34 seat the plan names'; END IF;

  -- P2: the outgoing term is Gomez's, as the header records it (start 2017-07-11, end 2027-01-02 'term_expired').
  SELECT count(*) INTO n FROM _ca_0608_plan pl JOIN essentials.office_terms ot ON ot.id = pl.old_term_id
    JOIN essentials.politicians p ON p.id = ot.politician_id
   WHERE ot.office_id = pl.office_id AND ot.politician_id = pl.old_pid AND p.full_name = pl.old_name
     AND ot.term_start::date = DATE '2017-07-11' AND ot.term_end::date = DATE '2027-01-02' AND ot.how_ended = 'term_expired';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0608 P2: the outgoing term does not match the header (holder, start, end, how_ended)'; END IF;

  -- P3: the office has exactly two terms (Gomez's and Gonzales-Torres's from 2027-01-03), and Gomez holds no other term.
  SELECT count(*) INTO n FROM _ca_0608_plan pl JOIN essentials.office_terms ot ON ot.id = pl.next_term_id
   WHERE ot.office_id = pl.office_id AND ot.politician_id = pl.next_pid AND ot.term_start::date = DATE '2027-01-03'
     AND ot.term_end IS NULL
     AND (SELECT count(*) FROM essentials.office_terms t2 WHERE t2.office_id = pl.office_id) = 2;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0608 P3a: the office''s terms are not Gomez''s and Gonzales-Torres''s from 2027-01-03 alone'; END IF;
  SELECT count(*) INTO n FROM essentials.office_terms ot JOIN _ca_0608_plan pl ON pl.old_pid = ot.politician_id
   WHERE ot.id <> pl.old_term_id;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0608 P3b: the outgoing member holds % other office_terms rows; read them first', n; END IF;

  -- P4: before, California 52 of 52 House seats held, and the House 439 offices held.
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE dd.district_type = 'NATIONAL_LOWER' AND dd.geo_id LIKE '06%' AND och.politician_id IS NOT NULL;
  IF n <> 52 THEN RAISE EXCEPTION 'CA_0608 P4a: California has % held House seats before, expected 52', n; END IF;
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE dd.district_type = 'NATIONAL_LOWER' AND och.politician_id IS NOT NULL;
  IF n <> 439 THEN RAISE EXCEPTION 'CA_0608 P4b: the House has % held offices before, expected 439', n; END IF;
END $$;

-- Everyone whose office_terms this file writes: the outgoing member.
CREATE TEMP TABLE _ca_0608_people ON COMMIT DROP AS
SELECT old_pid AS politician_id FROM _ca_0608_plan;

-- @incumbency-decision: gated — closes 1 U.S. House term (Gomez, last day 2026-12-02) and opens none; his two race rows in the last year (2026-06-02 primary, 2026-11-03 general) are dated before his last day, and the guard checks it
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
   AND rc.politician_id IN (SELECT politician_id FROM _ca_0608_people);

-- Close the term on its last day served and flag the seat vacant from the first empty day.
SELECT pl.geo_id, essentials.vacate_office(pl.office_id, pl.first_empty, pl.src, pl.how_ended) FROM _ca_0608_plan pl;

DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM _ca_0608_people;
  SELECT count(DISTINCT politician_id), count(*) INTO v_people, v_scoped FROM incumbency_before;

  -- 🔴 AN EMPTY SCOPE PASSES EVERYTHING BELOW VACUOUSLY, AND IT HAS TWO OPPOSITE CAUSES. Either
  -- nobody you touched has run recently — the common, correct case — or your plan table is not the
  -- one the scope subquery reads, in which case this gate is switched off and looks identical.
  -- Counting the PLAN separately is what tells them apart: "4 planned, 0 with a race" is the first,
  -- "0 planned" is the second. Reading `incumbency_before` alone cannot distinguish them, which is
  -- how an earlier draft of this template reported a deliberately mis-pointed plan as fine.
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

-- V1-V6: the end state.
DO $$
DECLARE n int; dr record; b record;
BEGIN
  -- V1: the office has no current holder and is flagged vacant from the planned first empty day.
  SELECT count(*) INTO n FROM _ca_0608_plan pl JOIN essentials.offices o ON o.id = pl.office_id
   WHERE o.is_vacant AND o.vacant_since::date = pl.first_empty
     AND NOT EXISTS (SELECT 1 FROM essentials.office_current_holder och WHERE och.office_id = pl.office_id AND och.politician_id IS NOT NULL);
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0608 V1: CA-34 is not empty and flagged vacant from its planned day'; END IF;

  -- V2: the outgoing term ends the day before the first empty day, 'resigned', with the slot in its source; start untouched.
  SELECT count(*) INTO n FROM _ca_0608_plan pl JOIN essentials.office_terms ot ON ot.id = pl.old_term_id
   WHERE ot.term_end::date = pl.first_empty - 1 AND ot.how_ended = pl.how_ended AND ot.term_start::date = DATE '2017-07-11'
     AND ot.source LIKE '%| vacated: %CA_0608';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0608 V2: the outgoing term does not end on its planned day with its planned reason'; END IF;

  -- V3: Gonzales-Torres's term from 2027-01-03 is untouched, and the office still has exactly two terms.
  SELECT count(*) INTO n FROM _ca_0608_plan pl JOIN essentials.office_terms ot ON ot.id = pl.next_term_id
   WHERE ot.politician_id = pl.next_pid AND ot.term_start::date = DATE '2027-01-03' AND ot.term_end IS NULL
     AND ot.source NOT LIKE '%CA_0608%'
     AND (SELECT count(*) FROM essentials.office_terms t2 WHERE t2.office_id = pl.office_id) = 2;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0608 V3: the 2027 successor term changed'; END IF;

  -- V4: California 51 held, the House 438 held.
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE dd.district_type = 'NATIONAL_LOWER' AND dd.geo_id LIKE '06%' AND och.politician_id IS NOT NULL;
  IF n <> 51 THEN RAISE EXCEPTION 'CA_0608 V4a: California has % held House seats after, expected 51', n; END IF;
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE dd.district_type = 'NATIONAL_LOWER' AND och.politician_id IS NOT NULL;
  IF n <> 438 THEN RAISE EXCEPTION 'CA_0608 V4b: the House has % held offices after, expected 438', n; END IF;

  -- V5: the outgoing member holds no current office.
  SELECT count(*) INTO n FROM _ca_0608_plan pl JOIN essentials.office_current_holder och ON och.politician_id = pl.old_pid;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0608 V5: the outgoing member still holds % current office(s)', n; END IF;

  -- V6: drift unchanged in all three parts against the reading taken in this file before the write.
  SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged INTO dr
    FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;
  SELECT * INTO b FROM _ca_0608_drift;
  IF dr.unflagged <> b.unflagged OR dr.flagged <> b.flagged OR dr.total <> b.total THEN
    RAISE EXCEPTION 'CA_0608 V6: drift % / % / % -> % / % / % (expected unchanged)', b.total, b.flagged, b.unflagged, dr.total, dr.flagged, dr.unflagged;
  END IF;

  RAISE NOTICE 'CA_0608: CA-34 vacated from 2026-12-03; California 51/52, House 438 held; drift unchanged at % / % / %', dr.total, dr.flagged, dr.unflagged;
END $$;

COMMIT;
