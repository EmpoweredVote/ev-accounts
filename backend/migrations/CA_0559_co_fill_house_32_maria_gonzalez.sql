-- CA_0559 — Colorado: fill House 32 (empty since Manny Rutinel resigned 2026-09-04; Governor Polis appointed Maria
-- Gonzalez, effective 2026-10-09).
--
-- Task 2.9 of the bill-history build-out (.planning/todos/2026-12-05-bill-history-26-p2-9-reseat-stale-legislators.md).
-- The 2.2 service-history check (CA_0512) found no Colorado member OFF-ROSTER, and one seat we show empty that the
-- Legislature fills: House 32. This file fills it. Nobody of ours sits in the seat, so no term is closed.
--
-- WHO SITS — SOURCES, READ 2026-12-06
--   The Colorado General Assembly's legislator list for the 2026 Regular Session, 75th General Assembly
--   (leg.colorado.gov/legislators?sess=2026a; the undated leg.colorado.gov/legislators serves the same list), parsed with
--   the row pattern of pages_co in backend/scripts/legislative-service-check-years.py. 102 rows: 100 sitting rows, one
--   per seat (65 House, 35 Senate), and 2 rows with a note, which are not sitting: "Representative Rutinel resigned
--   9/4/26" (House 32) and "Senator Michaelson Jenet resigned as of 2/13/26" (Senate 21, whose successor we already seat).
--   Fresh fetch, compared with our current holder of every one of the 100 seats (date containment today, so the nine
--   2027-01-11 members-elect are not read as sitting) on surname AND given name: 99 agree, and House 32 is empty on our
--   side and held on theirs (Maria Gonzalez, leg.colorado.gov/legislators/maria-gonzalez: "Representative Maria Gonzalez
--   PARTY Democrat Representing Counties: Adams District: 32"). The task list's row for Colorado is the same one seat.
--
-- THE DATES
--   Out: Rutinel's last day is 2026-09-04. The Legislature prints "Representative Rutinel resigned 9/4/26" on his member
--   page and on the 2026 list. Colorado Politics reported it the same day ("on Friday resigned", 2026-09-04, a Friday).
--   Two later Colorado Politics stories (2026-09-16, 2026-10-09) say he resigned "on Sept. 7"; the Legislature's date is
--   used. Read as his last day served (Chris's ruling, 2026-12-06), the seat is vacant from 2026-09-05, which is what
--   CA_0291 already wrote (his term ends 2026-09-04, 'resigned'; vacant_since 2026-09-05). Nothing about him changes.
--   In: 2026-10-09. The Legislature prints no start date for Gonzalez (her member page and the 2026 list give none; the
--   2026 term-limit list predates her; the General Assembly was not in session, so no journal records an oath). The
--   appointing authority's date is used: the Governor's release "Governor Polis Appoints Maria Gonzalez to Fill House
--   District 32 Vacancy", Friday, October 9, 2026 (governorsoffice.colorado.gov/news/governor-polis-appoints-maria-
--   gonzalez-fill-house-district-32-vacancy): "Today, Governor Polis appointed Maria Gonzalez to represent House District
--   32. This appointment is effective immediately and fills a vacancy created by the resignation of Manny Rutinel."
--   Ballotpedia agrees ("She assumed office on October 9, 2026"). Why the Governor and not a vacancy committee: the state
--   Democratic Party declined to convene one (chair Shad Murib, 2026-09-08), and under C.R.S. 1-12-203 the Governor
--   appoints within five days when no selection is certified within 30 days (the release says so). No oath date is
--   published; 2026-10-09 is written at day precision because the release makes the appointment effective that day.
--   how_started 'appointed'. term_end is left NULL, as for the 91 Colorado seats with no 2027 successor recorded; she
--   serves until the 76th General Assembly convenes on 2027-01-11 (release; Colorado Politics). The 2026 winner for
--   House 32 is not seated (members-elect take office in January 2027; we hold no House 32 race).
--
-- SECOND SOURCE FOR THE CHANGE
--   The Governor's release above (the appointing authority, independent of the Legislature's roster), Colorado Politics /
--   Denver Gazette "Gov. Jared Polis appoints replacement for Manny Rutinel's House seat" (2026-10-09), and CBS Colorado
--   (2026-10-10: "On Friday, Polis announced that Maria Gonzalez ... will take the seat Rutinel vacated").
--
-- PEOPLE
--   1 new politician row. No row has the name guard's key (lower(first_name), lower(last_name)) ('maria','gonzalez'),
--   or its accented forms, active or not (checked 2026-12-06; the same query returns Mary Gonzalez, TX House 75, when
--   that key is asked, as a control). The looser match (first name 'mar%' and last name 'gonz%', or 'maria ... gonzalez'
--   in full_name) returns other people only: Mark Gonzalez (California Assembly 54), Mary Gonzalez (Texas House 75),
--   Marially González (Puerto Rico Senate 5), Marcos C. Gonzales Jr. (no office). Each holds a seat in another state or
--   none; none is a Colorado legislator. Gonzalez is new to the Legislature, so there is no chamber-mover to reuse.
--   Rutinel holds no current office in our data (office_current_holder has no row for him; control: the same read
--   returns Rebecca Keltie's House 16 seat). His only other term is U.S. House CO-08 from 2027-01-03 (he won the
--   2026-11-03 race), which this file does not touch (V5 pins it). The duplicate inactive Rutinel row (04ff7894-...,
--   merged by CA_0291) holds no term.
--   The incumbency guard's scope is Gonzalez alone (1 planned, 0 with a race row). Rutinel's term is not written here.
--   No open PR (4 open, none with a migration) and no migration on master changes House 32 after CA_0291; P5 checks that no
--   Colorado legislative term starts from 2026-09-05 up to the 2027 handover before this runs.
--
-- WHAT THIS FILE OVERWRITES
--   * offices 5285c397-4694-4c6d-b8d6-8fc7566ddc91 (House 32), read 2026-12-06: is_vacant true, vacant_since 2026-09-05,
--     one office_terms row (Rutinel, 2023-10-13 to 2026-09-04, resigned), not in offices_missing_terms. Becomes
--     is_vacant false, vacant_since NULL.
--   No term is changed.
--
-- DRIFT (offices_missing_terms, total / flagged / unflagged): 266 / 31 / 235 read 2026-12-06. House 32 has a term row, so it
--   is not in that view, and this file leaves all three numbers unchanged. V6 compares with the values read inside this
--   transaction before any write, not with these numbers.
--
-- STATUS: APPLIED to production 2026-12-06 (apply-migration-file.mjs, after merging master: GA's CA_0561 had moved drift
--   to 265 / 30 / 235; the apply read 265 / 30 / 235 -> 265 / 30 / 235). Re-read of the Legislature after: 100/100 seats match.
--
-- ROLLBACK: delete the 1 term and the 1 politician whose source ends 'CA_0559'; on office 5285c397-... set
--   is_vacant true, vacant_since 2026-09-05.
--
-- CONTROLS
--   * Seat counts: House 64 held before and 65 after; Senate 35 held before and after; 100 distinct people after.
--   * Seats checked by hand on the Legislature's member pages: House 32 (maria-gonzalez: "Representative Maria Gonzalez
--     ... District: 32"), House 16 (rebecca-keltie: "Representative Rebecca Keltie ... District: 16"; our holder until
--     2027-01-10), Senate 9 (lynda-zamora-wilson: "Senator Lynda Zamora Wilson ... District: 9"; our holder until
--     2027-01-10).
--   * 22 controls, each a rolled-back dry run with one tamper, each failing on its own gate's message: P1 (plan emptied;
--     the office title), P2 (a second term planted on House 32), P3 (an inactive, accented namesake "María González"), P4
--     (a House seat emptied; a Senate seat emptied), P5 (a CO seat re-seated from 2026-10-01; the pinned set's date
--     moved), the incumbency guard (plan emptied; a race row for Gonzalez moved onto House 32 on 2026-11-03, which needs
--     the politicians INSERT moved above the guard's snapshot because of the foreign key), V1 (Gonzalez's start), V2
--     (Rutinel's how_ended), V3 (Gonzalez's precision), V4 (House count; Senate count; one person in two seats), V5
--     (Rutinel seated elsewhere; his U.S. House start moved), V6 (drift; House 32's vacancy date left), V7 (the new
--     person's name), V8 (a member-elect term's source). Tool: .planning/research/bill-history/2-9/co/controls_co.py.

BEGIN;

CREATE TEMP TABLE _ca_0559_plan (
  office_id uuid PRIMARY KEY, seat text NOT NULL, label text NOT NULL, title text NOT NULL,
  prev_term_id uuid NOT NULL, prev_pid uuid NOT NULL, prev_end date NOT NULL, vacant_since date NOT NULL,
  new_pid uuid NOT NULL, new_full text NOT NULL, new_first text NOT NULL, new_last text NOT NULL,
  term_start date NOT NULL, src text NOT NULL,
  CHECK (vacant_since = prev_end + 1 AND term_start > vacant_since)
) ON COMMIT DROP;
INSERT INTO _ca_0559_plan VALUES
  ('5285c397-4694-4c6d-b8d6-8fc7566ddc91'::uuid, 'lower-32', 'State House District 32', 'State Representative',
   '3243414b-a035-42b0-b556-4916644ae4f8'::uuid, 'b06a3665-412e-427a-a762-8220a293d5d0'::uuid, DATE '2026-09-04', DATE '2026-09-05',
   '1305521f-d5f7-4c90-b0c3-0c3b3a9416b1'::uuid, 'Maria Gonzalez', 'Maria', 'Gonzalez', DATE '2026-10-09',
   'Office of the Governor of Colorado, "Governor Polis Appoints Maria Gonzalez to Fill House District 32 Vacancy", Friday, October 9, 2026 (governorsoffice.colorado.gov/news/governor-polis-appoints-maria-gonzalez-fill-house-district-32-vacancy), read 2026-12-06: "Today, Governor Polis appointed Maria Gonzalez to represent House District 32. This appointment is effective immediately and fills a vacancy created by the resignation of Manny Rutinel." (C.R.S. 1-12-203: the vacancy committee certified no selection within 30 days.) Seat: Colorado General Assembly, leg.colorado.gov/legislators?sess=2026a and leg.colorado.gov/legislators/maria-gonzalez ("Representative Maria Gonzalez ... District: 32"); the Legislature prints no start date. Ballotpedia: "She assumed office on October 9, 2026". Serves until the 76th General Assembly convenes 2027-01-11. CA_0559');

CREATE TEMP TABLE _ca_0559_drift ON COMMIT DROP AS
SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged
  FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;

-- The nine 2027-01-11 members-elect terms (CC_0517) and Rutinel's U.S. House term, as they stand before: V5 and V8
-- compare with these.
CREATE TEMP TABLE _ca_0559_pinned ON COMMIT DROP AS
SELECT ot.id, ot.office_id, ot.politician_id, ot.term_start, ot.term_end, ot.how_ended, md5(coalesce(ot.source, '')) src_md5
  FROM essentials.office_terms ot JOIN essentials.offices o ON o.id = ot.office_id JOIN essentials.districts dd ON dd.id = o.district_id
 WHERE (upper(o.representing_state) = 'CO' AND dd.district_type IN ('STATE_UPPER', 'STATE_LOWER') AND ot.term_start >= DATE '2027-01-01')
    OR ot.politician_id = 'b06a3665-412e-427a-a762-8220a293d5d0'::uuid;

-- P1-P5: the world is what the header says, before anything is written.
DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM _ca_0559_plan;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0559 P1: plan has % rows, expected 1', n; END IF;

  -- P1: the pinned office is Colorado House 32, flagged vacant since 2026-09-05.
  SELECT count(*) INTO n
    FROM _ca_0559_plan pl
    JOIN essentials.offices o ON o.id = pl.office_id AND upper(o.representing_state) = 'CO' AND o.title = pl.title
    JOIN essentials.districts dd ON dd.id = o.district_id AND dd.district_type = 'STATE_LOWER' AND dd.label = pl.label
   WHERE o.is_vacant AND o.vacant_since::date = pl.vacant_since;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0559 P1: the plan office is not CO House 32 flagged vacant since 2026-09-05'; END IF;

  -- P2: House 32's only term is Rutinel's, closed 2026-09-04 ('resigned'); nothing open; not in offices_missing_terms.
  SELECT count(*) INTO n FROM _ca_0559_plan pl JOIN essentials.office_terms ot ON ot.id = pl.prev_term_id
   WHERE ot.office_id = pl.office_id AND ot.politician_id = pl.prev_pid AND ot.term_end = pl.prev_end AND ot.how_ended = 'resigned'
     AND (SELECT count(*) FROM essentials.office_terms o2t WHERE o2t.office_id = pl.office_id) = 1
     AND NOT EXISTS (SELECT 1 FROM essentials.offices_missing_terms m WHERE m.office_id = pl.office_id);
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0559 P2: House 32 is not the seat the header records (one term: Rutinel, ended 2026-09-04, resigned)'; END IF;

  -- P3: the new person is new: uuid unused, and no row (active or not) on the guard's key, accents included.
  SELECT count(*) INTO n FROM _ca_0559_plan pl
   WHERE NOT EXISTS (SELECT 1 FROM essentials.politicians p WHERE p.id = pl.new_pid)
     AND NOT EXISTS (SELECT 1 FROM essentials.politicians p
                      WHERE translate(lower(btrim(p.first_name)), 'áéíóú', 'aeiou') = lower(pl.new_first)
                        AND translate(lower(btrim(p.last_name)), 'áéíóú', 'aeiou') = lower(pl.new_last));
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0559 P3: the new person is not an unused uuid with no namesake on the guard key'; END IF;

  -- P4: before, the House holds 64 seats (all but 32) and the Senate all 35.
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'CO' AND dd.district_type = 'STATE_LOWER' AND och.politician_id IS NOT NULL;
  IF n <> 64 THEN RAISE EXCEPTION 'CA_0559 P4: CO House has % held seats before, expected 64', n; END IF;
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'CO' AND dd.district_type = 'STATE_UPPER' AND och.politician_id IS NOT NULL;
  IF n <> 35 THEN RAISE EXCEPTION 'CA_0559 P4: CO Senate has % held seats before, expected 35', n; END IF;

  -- P5: nobody has seated a Colorado legislative seat from 2026-09-05 up to the 2027 handover, and the pinned set is
  -- the nine members-elect plus Rutinel's two terms.
  SELECT count(*) INTO n FROM essentials.office_terms ot JOIN essentials.offices o ON o.id = ot.office_id
    JOIN essentials.districts dd ON dd.id = o.district_id
   WHERE upper(o.representing_state) = 'CO' AND dd.district_type IN ('STATE_UPPER', 'STATE_LOWER')
     AND ot.term_start >= DATE '2026-09-05' AND ot.term_start < DATE '2027-01-01';
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0559 P5: % CO legislative terms start between 2026-09-05 and 2027-01-01: another change seated a seat', n; END IF;
  SELECT count(*) INTO n FROM _ca_0559_pinned;
  IF n <> 11 THEN RAISE EXCEPTION 'CA_0559 P5: % pinned terms, expected 11 (nine 2027-01-11 members-elect, Rutinel House 32 and CO-08)', n; END IF;
END $$;

-- Everyone whose office_terms this file writes: the incoming member only (no outgoing term is written).
CREATE TEMP TABLE _ca_0559_people ON COMMIT DROP AS
SELECT new_pid AS politician_id FROM _ca_0559_plan;

-- @incumbency-decision: gated — opens House 32 for Maria Gonzalez from 2026-10-09 (new person, no race row); no outgoing term is written, and the guard checks none in scope changes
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
   AND rc.politician_id IN (SELECT politician_id FROM _ca_0559_people);

INSERT INTO essentials.politicians (id, full_name, first_name, last_name, is_active, source, data_source)
SELECT new_pid, new_full, new_first, new_last, true, src, 'manual' FROM _ca_0559_plan ORDER BY seat;

-- Rutinel's term already ends 2026-09-04, before 2026-10-09, so seat_officeholder finds no predecessor and only inserts.
SELECT pl.seat, essentials.seat_officeholder(pl.office_id, pl.new_pid, pl.term_start, pl.src, 'appointed', 'day', 'resigned')
  FROM _ca_0559_plan pl ORDER BY pl.seat;

-- seat_officeholder does not clear is_vacant: House 32 is held again.
UPDATE essentials.offices o SET is_vacant = false, vacant_since = NULL
  FROM _ca_0559_plan pl WHERE o.id = pl.office_id;

DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM _ca_0559_people;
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

-- V1-V8: the end state.
DO $$
DECLARE n int; dr record; b record;
BEGIN
  -- V1: House 32 has exactly one current holder: Gonzalez, from 2026-10-09.
  SELECT count(*) INTO n FROM _ca_0559_plan pl
   WHERE (SELECT array_agg(och.politician_id) FROM essentials.office_current_holder och WHERE och.office_id = pl.office_id) = ARRAY[pl.new_pid]
     AND (SELECT och.term_start FROM essentials.office_current_holder och WHERE och.office_id = pl.office_id) = pl.term_start;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0559 V1: House 32 does not name Maria Gonzalez as its one current holder from 2026-10-09'; END IF;

  -- V2: Rutinel's House 32 term is untouched (ends 2026-09-04, 'resigned', same source).
  SELECT count(*) INTO n FROM _ca_0559_plan pl JOIN essentials.office_terms ot ON ot.id = pl.prev_term_id
    JOIN _ca_0559_pinned pn ON pn.id = ot.id
   WHERE ot.term_end = pl.prev_end AND ot.how_ended = 'resigned' AND md5(coalesce(ot.source, '')) = pn.src_md5;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0559 V2: Rutinel''s House 32 term changed (expected end 2026-09-04, resigned, source unchanged)'; END IF;

  -- V3: exactly 1 term carries the plan source: Gonzalez, planned start, day precision, 'appointed', open; House 32
  -- holds two terms (Rutinel's, Gonzalez's).
  SELECT count(*) INTO n FROM essentials.office_terms ot JOIN _ca_0559_plan pl ON pl.office_id = ot.office_id
   WHERE ot.source = pl.src AND ot.politician_id = pl.new_pid AND ot.term_start = pl.term_start
     AND ot.how_started = 'appointed' AND ot.term_end IS NULL AND ot.start_precision = 'day'
     AND (SELECT count(*) FROM essentials.office_terms o2t WHERE o2t.office_id = pl.office_id) = 2;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0559 V3: % new terms match the plan, expected 1', n; END IF;

  -- V4: the House is whole after (65), the Senate unchanged (35), and nobody holds two seats.
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'CO' AND dd.district_type = 'STATE_LOWER' AND och.politician_id IS NOT NULL;
  IF n <> 65 THEN RAISE EXCEPTION 'CA_0559 V4: CO House has % held seats after, expected 65', n; END IF;
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'CO' AND dd.district_type = 'STATE_UPPER' AND och.politician_id IS NOT NULL;
  IF n <> 35 THEN RAISE EXCEPTION 'CA_0559 V4: CO Senate has % held seats after, expected 35', n; END IF;
  SELECT count(DISTINCT och.politician_id) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'CO' AND dd.district_type IN ('STATE_UPPER', 'STATE_LOWER');
  IF n <> 100 THEN RAISE EXCEPTION 'CA_0559 V4: % distinct people hold the 100 CO seats: someone holds two', n; END IF;

  -- V5: Rutinel holds no current seat, and his U.S. House term from 2027-01-03 is untouched.
  SELECT count(*) INTO n FROM _ca_0559_plan pl JOIN essentials.office_current_holder och ON och.politician_id = pl.prev_pid;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0559 V5: Rutinel holds % current seat(s); the header says none', n; END IF;
  SELECT count(*) INTO n FROM _ca_0559_pinned pn JOIN essentials.office_terms ot ON ot.id = pn.id
   WHERE pn.politician_id = 'b06a3665-412e-427a-a762-8220a293d5d0'::uuid AND pn.office_id <> '5285c397-4694-4c6d-b8d6-8fc7566ddc91'::uuid
     AND ot.term_start = DATE '2027-01-03' AND ot.term_start = pn.term_start AND ot.term_end IS NOT DISTINCT FROM pn.term_end
     AND ot.politician_id = pn.politician_id;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0559 V5: Rutinel''s U.S. House term from 2027-01-03 changed'; END IF;

  -- V6: drift unchanged (compared with the values read in this transaction before any write); House 32 not flagged.
  SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged INTO dr
    FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;
  SELECT * INTO b FROM _ca_0559_drift;
  IF dr.unflagged <> b.unflagged OR dr.flagged <> b.flagged OR dr.total <> b.total THEN
    RAISE EXCEPTION 'CA_0559 V6: drift % / % / % -> % / % / % (expected unchanged)', b.total, b.flagged, b.unflagged, dr.total, dr.flagged, dr.unflagged;
  END IF;
  SELECT count(*) INTO n FROM essentials.offices WHERE id IN (SELECT office_id FROM _ca_0559_plan) AND (is_vacant OR vacant_since IS NOT NULL);
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0559 V6: House 32 is still flagged vacant'; END IF;

  -- V7: the new person exists, active, named as planned.
  SELECT count(*) INTO n FROM _ca_0559_plan pl JOIN essentials.politicians p ON p.id = pl.new_pid
   WHERE p.is_active AND p.full_name = pl.new_full AND p.first_name = pl.new_first AND p.last_name = pl.new_last;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0559 V7: Maria Gonzalez does not exist as planned'; END IF;

  -- V8: the nine 2027-01-11 members-elect terms are untouched.
  SELECT count(*) INTO n FROM _ca_0559_pinned pn JOIN essentials.office_terms ot ON ot.id = pn.id
   WHERE pn.term_start >= DATE '2027-01-01' AND pn.politician_id <> 'b06a3665-412e-427a-a762-8220a293d5d0'::uuid
     AND ot.office_id = pn.office_id AND ot.politician_id = pn.politician_id AND ot.term_start = pn.term_start
     AND ot.term_end IS NOT DISTINCT FROM pn.term_end AND md5(coalesce(ot.source, '')) = pn.src_md5;
  IF n <> 9 THEN RAISE EXCEPTION 'CA_0559 V8: only % of the 9 CO members-elect terms (2027-01-11) are unchanged', n; END IF;

  RAISE NOTICE 'CA_0559: CO House 32 filled (Maria Gonzalez from 2026-10-09); House 65 + Senate 35 held; drift % / % / % -> % / % / %', b.total, b.flagged, b.unflagged, dr.total, dr.flagged, dr.unflagged;
END $$;

COMMIT;
