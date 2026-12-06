-- CA_0558 — Massachusetts: vacate House 16th Middlesex, which our seating still shows held by Rodney M. Elliott.
-- He resigned effective 2026-08-01 (his last day); the Legislature lists the seat "Vacant". No successor sits until the 195th General
-- Court: the 2026-11-03 winner, Lorena G. Betts, is already recorded from 2027-01-06 (CC_0482) and is left as is.
--
-- Task 2.9 of the bill-history build-out (.planning/todos/2026-12-05-bill-history-26-p2-9-reseat-stale-legislators.md).
-- The 2.2 service-history check (CA_0488, backend/data/legislative-service/2026-12-05-MA-check.json) found Elliott
-- OFF-ROSTER: "Rodney M. Elliott left the 16th Middlesex seat on 2026-08-12 (Open States); the Legislature's member
-- list shows it vacant". Slot CA_0558 reserved via `npm run steward --prefix backend -- slot CA` (author: Chris Andrews).
-- Pure DML.
--
-- ─── WHO SITS: THE LEGISLATURE'S OWN LISTS, RE-READ 2026-12-06 ───────────────────────────────────────────────────
--   malegislature.gov/Legislators/Members/House and /Senate ("The 194th General Court"; the reader pages_ma in
--   backend/scripts/legislative-service-check-years.py), fresh cache, read 2026-12-06: House 160 rows, Senate 40 rows,
--   one per district, every member row with a Legislators/Profile/<code> link. Vacant: House 1st Franklin,
--   16th Middlesex, 17th Middlesex. Every other seat (197) matches our current holder on surname AND given name
--   (Cindy = Cynthia Friedman, Fourth Middlesex, code CFF0). Positive control: swapping the House 2nd and 8th Middlesex
--   rows and marking Senate Third Middlesex vacant in a copy of the list made the comparison flag all three.
--   1st Franklin and 17th Middlesex are already vacant in our data (vacant_since 2026-01-20 and 2026-03-19). So
--   today's stale list equals the task row seat for seat: 16th Middlesex only; no new departure, none already fixed.
--   ⚠ Massachusetts's 2026 winners take office in January 2027 (the 195th General Court; our office_terms rows
--   start 2027-01-06). They are not seated here, and their rows are not touched.
--
-- ─── THE DATE: WHAT IT IS A DATE OF, AND THE SOURCES ─────────────────────────────────────────────────────────────
--   vacant_since is the first EMPTY day; vacate_office(office, first_empty_day) writes term_end = first_empty_day - 1.
--   The Legislature's own date: Journal of the House, Thursday, July 9, 2026 (uncorrected proof), p. 2,
--   malegislature.gov/Journal/House/194/hj07092026.pdf (read 2026-12-06 from the Internet Archive copy of
--   2026-08-08, web.archive.org/web/20260808102407/…, because malegislature.gov's journal pages returned HTTP 500 or
--   timed out that day), "Resignation of Representative Elliott of Lowell": "Please accept this letter as my formal
--   resignation from my position as a Member of the House of Representatives, effective August 1, 2026."
--   Read as his LAST DAY SERVED, by Chris's ruling (2026-12-06), the same reading as TX (CA_0551) and OH (CA_0556):
--   term_end 2026-08-01 'resigned', vacant_since 2026-08-02. (The other reading, first day out, would give
--   2026-07-31 / 2026-08-01; the letter itself does not settle it.)
--   Sources that differ: Open States ends his role 2026-08-12 (the date CA_0488 quotes); Wikipedia's infobox gives
--   "January 4, 2023 – August 1, 2026". The Legislature's date is used; Open States' date has no source of its own
--   that we could find, and Wikipedia's agrees with the letter to the day (it does not say whether Aug 1 was served).
--   The Legislature's profile page Legislators/Profile/RME1 reads "Served 2023 - 2026"; the API record
--   GeneralCourts/194/LegislativeMembers/RME1 still lists him with District "16th Middlesex" (a 194th-court record,
--   which keeps members who left mid-term).
--   Second, independent source for the vacancy: InsideLowell, 2026-04-27 ("Rep. Elliott Goes Back to School"): he took
--   a post as Assistant Director of Finance at the Collegiate Charter School of Lowell from July 1 and would step down
--   if the State Ethics Commission did not let him serve unpaid, leaving "the seat vacant through the end of the year".
--   Wikipedia's 16th Middlesex district page and its House navbox list the seat "Vacant". (No news report of the
--   resignation itself was found.)
--
-- ─── CHECKED, NOT CHANGED ───────────────────────────────────────────────────────────────────────────────────────
--   No incoming member, so no namesake search or chamber-mover question arises. Lorena G. Betts (550b73be-…) holds the
--   seat from 2027-01-06 in our data (CC_0482); V6 pins that row unchanged.
--   Other offices of Elliott in our data: none; race rows: none (positive control: the same query returns Andy Barr's
--   three terms, two current). His new post is not an office in our data.
--   No open PR and no migration on master or any origin branch names this office, term or person in a seating sense:
--   CC_0413 / CC_0482 (the 2026 race and Betts' 2027 term), CA_0474 (a LegiScan id), CA_0488 (service rows),
--   488 / 1533 (stances, bills). P1-P3 pin the seat as read.
--   politicians.is_active is left true (as every 2.9 state has done for outgoing members).
--
-- ─── WHAT THIS FILE OVERWRITES (prior values, read 2026-12-06) ───────────────────────────────────────────────────
--   office d58c7412-efc9-45f1-bc9f-ffb2b1f463e4 'Representative, 16th Middlesex District': is_vacant false,
--     vacant_since NULL; not in offices_missing_terms.
--   term e3f305c1-2a8c-4d29-8313-b1f9550192f7, Rodney M. Elliott (751464b8-069c-4a7e-b21b-06d36c338060):
--     term_start NULL, start_precision 'unknown', how_started NULL, term_end 2027-01-05, how_ended 'term_expired',
--     source 'backfill from essentials.offices.politician_id (ADR 0002 phase 2, migration 1459)'.
--   vacate_office() sets term_end 2026-08-01 and how_ended 'resigned', appends ' | vacated: <plan source>' (ending
--   'CA_0558'), and sets is_vacant true, vacant_since 2026-08-02.
--
-- ROLLBACK: on term e3f305c1-… set term_end '2027-01-05', how_ended 'term_expired' and strip the ' | vacated: …CA_0558'
--   suffix from source; on office d58c7412-… set is_vacant false, vacant_since NULL.
-- IDEMPOTENT: vacate_office is a no-op on a re-run; but P2 refuses a re-run (the term no longer ends 2027-01-05).
--
-- CONTROLS
--   * Seat counts: House 158 of 160 held before (1st Franklin and 17th Middlesex vacant), 157 after; Senate 40 of 40
--     before and after; distinct people = held seats after (197).
--   * The seat and two neighbours checked by hand on the Legislature's lists.
--   * Drift (offices_missing_terms): read inside this file before any write, and required unchanged in all three parts.
--   * Controls, each a rolled-back dry run with one tamper that fails on its own gate's message: listed in the PR.

BEGIN;

CREATE TEMP TABLE _ca_0558_plan (seat text, office_id uuid, district_type text, label text, title text, old_term_id uuid,
  old_pid uuid, old_name text, old_end date, first_empty date, how_ended text, next_term_id uuid, next_pid uuid,
  next_start date, src text) ON COMMIT DROP;
INSERT INTO _ca_0558_plan VALUES
  ('lower-16th-middlesex', 'd58c7412-efc9-45f1-bc9f-ffb2b1f463e4'::uuid, 'STATE_LOWER', '16th Middlesex District',
   'Representative, 16th Middlesex District',
   'e3f305c1-2a8c-4d29-8313-b1f9550192f7'::uuid, '751464b8-069c-4a7e-b21b-06d36c338060'::uuid, 'Rodney M. Elliott',
   DATE '2027-01-05', DATE '2026-08-02', 'resigned',
   'a33998d3-b981-428a-a206-83617ffb7d98'::uuid, '550b73be-a04f-436e-8822-d4e37cd16dda'::uuid, DATE '2027-01-06',
   'Journal of the House (Massachusetts), Thursday, July 9, 2026, p. 2, malegislature.gov/Journal/House/194/hj07092026.pdf (Internet Archive copy 20260808102407, read 2026-12-06), "Resignation of Representative Elliott of Lowell": "my formal resignation from my position as a Member of the House of Representatives, effective August 1, 2026." Read as his last day served (2026-08-01; Chris''s ruling, as TX CA_0551 and OH CA_0556). The Legislature''s member list (194th General Court, read 2026-12-06) shows 16th Middlesex "Vacant". Open States ends him 2026-08-12; the Legislature''s date is used. CA_0558');

CREATE TEMP TABLE _ca_0558_drift ON COMMIT DROP AS
SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged
  FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;

-- P1-P4: the world is what the header says, before anything is written.
DO $$
DECLARE n int; bad text;
BEGIN
  SELECT count(*) INTO n FROM _ca_0558_plan;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0558 P1: plan has % rows, expected 1', n; END IF;

  -- P1: the pinned office is the MA seat the plan names, and it is not flagged vacant.
  SELECT count(*) INTO n
    FROM _ca_0558_plan pl
    JOIN essentials.offices o ON o.id = pl.office_id AND upper(o.representing_state) = 'MA' AND o.title = pl.title
         AND NOT o.is_vacant AND o.vacant_since IS NULL
    JOIN essentials.districts dd ON dd.id = o.district_id AND dd.district_type = pl.district_type AND dd.label = pl.label;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0558 P1: only % of 1 offices are the unflagged MA seat the plan names', n; END IF;

  -- P2: the outgoing term is held by Elliott, ending 2027-01-05 'term_expired' with no start (as the header records),
  -- and Betts' 2027 term is on the office as recorded. No third term can exist: Elliott's NULL-start term and Betts'
  -- open-ended one cover every day, and office_terms_no_overlap refuses any other row on the office.
  SELECT count(*) INTO n FROM _ca_0558_plan pl JOIN essentials.office_terms ot ON ot.id = pl.old_term_id
   WHERE ot.office_id = pl.office_id AND ot.politician_id = pl.old_pid AND ot.term_start IS NULL
     AND ot.term_end = pl.old_end AND ot.how_ended = 'term_expired'
     AND EXISTS (SELECT 1 FROM essentials.office_terms nt WHERE nt.id = pl.next_term_id AND nt.office_id = pl.office_id
                   AND nt.politician_id = pl.next_pid AND nt.term_start = pl.next_start AND nt.term_end IS NULL);
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0558 P2: only % of 1 outgoing terms match the header (member, no start, ends 2027-01-05 term_expired; Betts'' 2027 term present)', n; END IF;

  -- P3: the outgoing member holds no other term anywhere (the header's "other offices: none").
  SELECT count(*) INTO n FROM essentials.office_terms ot JOIN _ca_0558_plan pl ON pl.old_pid = ot.politician_id
   WHERE ot.id <> pl.old_term_id;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0558 P3: the outgoing member holds % other office_terms rows; read them before vacating', n; END IF;

  -- P4: before, Senate 40 of 40 held and House 158 of 160 held (1st Franklin, 17th Middlesex vacant), as read 2026-12-06.
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'MA' AND dd.district_type = 'STATE_UPPER' AND och.politician_id IS NOT NULL;
  IF n <> 40 THEN RAISE EXCEPTION 'CA_0558 P4: MA Senate has % held seats before, expected 40', n; END IF;
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'MA' AND dd.district_type = 'STATE_LOWER' AND och.politician_id IS NOT NULL;
  IF n <> 158 THEN RAISE EXCEPTION 'CA_0558 P4: MA House has % held seats before, expected 158', n; END IF;
END $$;

-- Everyone whose office_terms this file writes: the one outgoing member.
CREATE TEMP TABLE _ca_0558_people ON COMMIT DROP AS
SELECT old_pid AS politician_id FROM _ca_0558_plan;

-- @incumbency-decision: gated — closes 1 MA House term (Rodney M. Elliott, last day 2026-08-01; was recorded as running to 2027-01-05) and opens none; the guard checks every race row of his in the last year (none on 2026-12-06)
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
   AND rc.politician_id IN (SELECT politician_id FROM _ca_0558_people);

-- Close each term on its last day served and flag the seat vacant from the first empty day.
SELECT pl.seat, essentials.vacate_office(pl.office_id, pl.first_empty, pl.src, pl.how_ended)
  FROM _ca_0558_plan pl ORDER BY pl.seat;

DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM _ca_0558_people;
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
DECLARE n int; bad text; dr record; b record;
BEGIN
  -- V1: the office has no current holder and is flagged vacant from the planned first empty day.
  SELECT count(*) INTO n FROM _ca_0558_plan pl JOIN essentials.offices o ON o.id = pl.office_id
   WHERE o.is_vacant AND o.vacant_since = pl.first_empty
     AND NOT EXISTS (SELECT 1 FROM essentials.office_current_holder och WHERE och.office_id = pl.office_id AND och.politician_id IS NOT NULL);
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0558 V1: only % of 1 offices are empty and flagged vacant from their planned day', n; END IF;

  -- V2: the outgoing term ends the day before the first empty day, 'resigned', with the slot in its source; its
  -- start is still NULL.
  SELECT count(*) INTO n FROM _ca_0558_plan pl JOIN essentials.office_terms ot ON ot.id = pl.old_term_id
   WHERE ot.term_end = pl.first_empty - 1 AND ot.how_ended = pl.how_ended AND ot.term_start IS NULL
     AND ot.politician_id = pl.old_pid AND ot.source LIKE '%| vacated: %CA_0558';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0558 V2: only % of 1 outgoing terms end on their planned day with their planned reason', n; END IF;

  -- V3: the chambers after: Senate 40 and House 157 held, and nobody holds two seats in them.
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'MA' AND dd.district_type = 'STATE_UPPER' AND och.politician_id IS NOT NULL;
  IF n <> 40 THEN RAISE EXCEPTION 'CA_0558 V3: MA Senate has % held seats after, expected 40', n; END IF;
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'MA' AND dd.district_type = 'STATE_LOWER' AND och.politician_id IS NOT NULL;
  IF n <> 157 THEN RAISE EXCEPTION 'CA_0558 V3: MA House has % held seats after, expected 157', n; END IF;
  SELECT count(DISTINCT och.politician_id) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'MA' AND dd.district_type IN ('STATE_UPPER', 'STATE_LOWER');
  IF n <> 197 THEN RAISE EXCEPTION 'CA_0558 V3: % distinct people hold the 197 held MA seats: someone holds two', n; END IF;

  -- V4: the outgoing member holds no current office.
  SELECT count(*) INTO n FROM _ca_0558_plan pl JOIN essentials.office_current_holder och ON och.politician_id = pl.old_pid;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0558 V4: % outgoing members still hold a current office', n; END IF;

  -- V5: drift unchanged in all three parts, against the drift read in this file before the writes.
  SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged INTO dr
    FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;
  SELECT * INTO b FROM _ca_0558_drift;
  IF dr.unflagged <> b.unflagged OR dr.flagged <> b.flagged OR dr.total <> b.total THEN
    RAISE EXCEPTION 'CA_0558 V5: drift % / % / % -> % / % / % (expected unchanged)', b.total, b.flagged, b.unflagged, dr.total, dr.flagged, dr.unflagged;
  END IF;

  -- V6: the 2027 winner's term is untouched (Betts from 2027-01-06, open).
  SELECT count(*) INTO n FROM _ca_0558_plan pl JOIN essentials.office_terms nt ON nt.id = pl.next_term_id
   WHERE nt.office_id = pl.office_id AND nt.politician_id = pl.next_pid AND nt.term_start = pl.next_start
     AND nt.term_end IS NULL AND nt.how_ended IS NULL;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0558 V6: the 2027 winner''s term on the seat changed'; END IF;

  RAISE NOTICE 'CA_0558: MA House 16th Middlesex vacated from 2026-08-02; Senate 40/40 + House 157/160 held; drift unchanged at % / % / %', dr.total, dr.flagged, dr.unflagged;
END $$;

COMMIT;
