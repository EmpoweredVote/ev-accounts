-- CA_0555 — Utah: vacate House District 16. Our seating still shows Trevor Lee, who resigned 2026-09-28. No successor
-- sits: the Davis County Republican Party chose not to name an interim replacement, so the seat stays empty until the
-- 2026 winner takes office on 2027-01-01. The seat is closed and flagged vacant; nobody is seated.
--
-- Task 2.9 of the bill-history build-out (.planning/todos/2026-12-05-bill-history-26-p2-9-reseat-stale-legislators.md).
-- The 2.2 service-history check (CA_0476, backend/data/legislative-service/2026-12-05-UT-check.json) found Lee
-- OFF-ROSTER: "Trevor Lee left the House on 2026-09-28 (Open States; Utah's member list no longer names him)".
-- Slot CA_0555 reserved via `npm run steward --prefix backend -- slot CA` (author: Chris Andrews). Pure DML.
--
-- ─── WHO SITS: THE LEGISLATURE'S OWN LIST, RE-READ 2026-12-06 ─────────────────────────────────────────────────────
--   le.utah.gov/data/legislators.json (the current member list; the reader pages_ut in
--   backend/scripts/legislative-service-check-years.py; house.utleg.gov/house-members renders the same file), fresh
--   cache, read 2026-12-06: 103 members, House 74 + Senate 29, one per district, House District 16 ABSENT (no card;
--   every other district 1-75 and 1-29 present once). Every one of the other 103 seats matches our holder on surname
--   AND given name (positive control: in a copy of the list, "Snider, Bryan" on H5, "Smith, Todd" on S8 and
--   "Jones, Alan" on H60 came back SURNAME-ONLY, GIVEN-ONLY and STALE). So today's stale list equals CA_0476's list
--   seat for seat: House 16, no new departure, none already fixed.
--   ⚠ The year roster (le.utah.gov/asp/roster/roster.asp?year=2026) still prints "Lee, Trevor" for 16: it is the roster
--   taken at the 2026 session (pages_ut reads it for history only), not a list of who sits now.
--   ⚠ Members-elect of the 2026-11-03 election take office 2027-01-01 (Utah Const. art. VI, sec. 3) and are NOT seated
--   here. Other UT seats already carry their 2027-01-01 terms; House 16 carries none (no race row exists on it).
--
-- ─── THE DATE: WHAT IT IS A DATE OF, AND THE SECOND SOURCE ─────────────────────────────────────────────────────
--   vacant_since is the first EMPTY day (departure + 1); vacate_office(office, first_empty_day) writes
--   term_end = first_empty_day - 1, the last day served.
--   Source (the Legislature's own): Utah House of Representatives press release, "For Immediate Release September 28,
--   2026", house.utleg.gov/wp-content/uploads/Lee-Resignation.pdf, read 2026-12-06: "Today, Rep. Trevor Lee notified
--   Speaker Mike Schultz of his resignation from the Utah House of Representatives, effective immediately." and "Rep.
--   Lee has represented House District 16 in Davis County since January 2023." Read as his last day served
--   2026-09-28 (the same reading as TX CA_0551); first empty day 2026-09-29. Open States also ends him 2026-09-28
--   (CA_0476); the sources agree.
--   Second source (independent) that the seat is still empty: KSL, 2026-10-07, "Davis County GOP won't fill former
--   Rep. Trevor Lee's seat before the general election": the party "opted not to hold a special convention and let
--   Lee's seat remain vacant until the winner of the election is sworn in early next year". KUTV, 2026-09-28, repeats
--   the resignation "effective immediately". A news search (2026-12-06) found no later convention or appointment by
--   the Governor, and the Legislature's list today has no member for 16, which agrees.
--   how_ended 'resigned'.
--
-- ─── CHECKED, NOT CHANGED ───────────────────────────────────────────────────────────────────────────────────────
--   No incoming member, so no namesake search for a successor and no chamber-mover exists. Lee's own name: one
--   politicians row (lower(first_name), lower(last_name)) = ('trevor', 'lee'), and none on the looser surname 'lee' +
--   given 'trev%' match.
--   Other offices of Lee in our data: none. His only office_terms row is this seat (positive control: the same query
--   returns Andy Barr's three terms, two of them current). He has no race_candidates row.
--   No open PR and no migration on master or on any origin branch names this office, term or person, except
--   CA_0413 (a gun-policy answer; not a seat) and CA_0476 (the 2.2 check). P1-P3 pin the seat as read.
--   politicians.is_active is left true (as every 2.9 state has done for outgoing members).
--   ⚠ Follow-up (not here): House 16 has no 2027 term and no 2026 race in our data. The 2026 winner (news: Bob
--   Stevenson, R) is not seated for 2027-01-01 the way the other UT seats are.
--
-- ─── WHAT THIS FILE OVERWRITES (prior values, read 2026-12-06) ───────────────────────────────────────────────────
--   office b4c4a8a3-71da-4c69-8499-2843087f993d (State House District 16, "State Representative District 16"):
--     is_vacant false, vacant_since NULL; not in offices_missing_terms.
--   term 8d00e01c-0b01-4b10-9e95-2c06b93d0571, Trevor Lee (50ed5ba3-8c72-46f8-8369-91d7734908a6): term_start NULL,
--     start_precision 'unknown', how_started NULL, term_end NULL, how_ended NULL, source 'backfill from
--     essentials.offices.politician_id (ADR 0002 phase 2, migration 1459)' (left as is; vacate_office appends).
--   vacate_office() sets term_end and how_ended and appends ' | vacated: <plan source>' (the plan source ends
--   'CA_0555'); it sets is_vacant true and vacant_since.
--
-- ROLLBACK: on the term set term_end NULL, how_ended NULL and strip the ' | vacated: …CA_0555' suffix from source;
--   on the office set is_vacant false, vacant_since NULL.
-- IDEMPOTENT: vacate_office is a no-op on a re-run; but P2 refuses a re-run (the term is no longer open), by design.
--
-- CONTROLS
--   * Seat counts: Senate 29 of 29 and House 75 of 75 held before; Senate 29 and House 74 after; distinct people =
--     held seats after (103).
--   * The seat checked by hand on the Legislature's pages (legislators.json has no District 16 card; the House press
--     release); neighbours H15 Ariel Defay (DEFAYA) and H17 Stewart E. Barlow (BARLOSE) read as seated, as the
--     reader's positive control.
--   * Drift (offices_missing_terms): read inside this file before any write and compared after; unchanged in all three
--     parts (a closed term is still a term row).
--   * Controls, each a rolled-back dry run with one tamper that fails on its own gate's message: listed in the PR.

BEGIN;

CREATE TEMP TABLE _ca_0555_plan (seat text, office_id uuid, district_type text, label text, title text, old_term_id uuid,
  old_pid uuid, old_name text, first_empty date, how_ended text, src text) ON COMMIT DROP;
INSERT INTO _ca_0555_plan VALUES
  ('lower-16', 'b4c4a8a3-71da-4c69-8499-2843087f993d'::uuid, 'STATE_LOWER', 'State House District 16',
   'State Representative District 16',
   '8d00e01c-0b01-4b10-9e95-2c06b93d0571'::uuid, '50ed5ba3-8c72-46f8-8369-91d7734908a6'::uuid, 'Trevor Lee',
   DATE '2026-09-29', 'resigned',
   'Utah House of Representatives press release, September 28, 2026 (house.utleg.gov/wp-content/uploads/Lee-Resignation.pdf), read 2026-12-06: "Today, Rep. Trevor Lee notified Speaker Mike Schultz of his resignation from the Utah House of Representatives, effective immediately." Last day 2026-09-28. The Legislature''s member list le.utah.gov/data/legislators.json, read 2026-12-06, has no member for House District 16. Seat left empty until the 2026 winner takes office 2027-01-01 (KSL 2026-10-07: the Davis County Republican Party chose not to hold a special convention). CA_0555');

CREATE TEMP TABLE _ca_0555_drift ON COMMIT DROP AS
SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged
  FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;

-- P1-P4: the world is what the header says, before anything is written.
DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM _ca_0555_plan;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0555 P0: plan has % rows, expected 1', n; END IF;

  -- P1: the pinned office is the UT seat the plan names, and it is not flagged vacant.
  SELECT count(*) INTO n
    FROM _ca_0555_plan pl
    JOIN essentials.offices o ON o.id = pl.office_id AND upper(o.representing_state) = 'UT' AND o.title = pl.title
         AND NOT o.is_vacant AND o.vacant_since IS NULL
    JOIN essentials.districts dd ON dd.id = o.district_id AND dd.district_type = pl.district_type AND dd.label = pl.label;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0555 P1: the office is not the unflagged UT House 16 seat the plan names'; END IF;

  -- P2: the outgoing term is open, held by Lee, with the undated start the header records, and is the office's only
  -- term (so nobody has re-seated or vacated it since the snapshot, and no 2027 term has been added).
  SELECT count(*) INTO n FROM _ca_0555_plan pl JOIN essentials.office_terms ot ON ot.id = pl.old_term_id
   WHERE ot.office_id = pl.office_id AND ot.politician_id = pl.old_pid AND ot.term_end IS NULL AND ot.how_ended IS NULL
     AND ot.term_start IS NULL AND ot.start_precision = 'unknown'
     AND (SELECT count(*) FROM essentials.office_terms o2t WHERE o2t.office_id = pl.office_id) = 1;
  IF n <> 1 THEN
    RAISE EXCEPTION 'CA_0555 P2: the outgoing term does not match the header (seat, member, open, undated start, the office''s only term)';
  END IF;

  -- P3: Lee holds no other term anywhere (the header's "other offices: none").
  SELECT count(*) INTO n FROM essentials.office_terms ot JOIN _ca_0555_plan pl ON pl.old_pid = ot.politician_id
   WHERE ot.id <> pl.old_term_id;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0555 P3: the outgoing member holds % other office_terms rows; read them before vacating', n; END IF;

  -- P4: before, Senate 29 of 29 held and House 75 of 75 held, as read 2026-12-06.
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'UT' AND dd.district_type = 'STATE_UPPER' AND och.politician_id IS NOT NULL;
  IF n <> 29 THEN RAISE EXCEPTION 'CA_0555 P4a: UT Senate has % held seats before, expected 29', n; END IF;
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'UT' AND dd.district_type = 'STATE_LOWER' AND och.politician_id IS NOT NULL;
  IF n <> 75 THEN RAISE EXCEPTION 'CA_0555 P4b: UT House has % held seats before, expected 75', n; END IF;
END $$;

-- Everyone whose office_terms this file writes: the outgoing member.
CREATE TEMP TABLE _ca_0555_people ON COMMIT DROP AS
SELECT old_pid AS politician_id FROM _ca_0555_plan;

-- @incumbency-decision: gated — closes 1 UT legislative term (Lee, last day 2026-09-28) and opens none; Lee has no race row, and the guard checks every race row of his in the last year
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
   AND rc.politician_id IN (SELECT politician_id FROM _ca_0555_people);

-- Close the term on its last day served and flag the seat vacant from the first empty day.
SELECT pl.seat, essentials.vacate_office(pl.office_id, pl.first_empty, pl.src, pl.how_ended)
  FROM _ca_0555_plan pl ORDER BY pl.seat;

DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM _ca_0555_people;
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

-- V1-V5: the end state.
DO $$
DECLARE n int; dr record; b record;
BEGIN
  -- V1: the office has no current holder and is flagged vacant from the planned first empty day.
  SELECT count(*) INTO n FROM _ca_0555_plan pl JOIN essentials.offices o ON o.id = pl.office_id
   WHERE o.is_vacant AND o.vacant_since = pl.first_empty
     AND NOT EXISTS (SELECT 1 FROM essentials.office_current_holder och WHERE och.office_id = pl.office_id AND och.politician_id IS NOT NULL);
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0555 V1: House 16 is not empty and flagged vacant from its planned day'; END IF;

  -- V2: the outgoing term ends the day before the first empty day, with the planned how_ended and the slot in its
  -- source; its start is untouched (still NULL); it is still the office's only term (nothing was seated).
  SELECT count(*) INTO n FROM _ca_0555_plan pl JOIN essentials.office_terms ot ON ot.id = pl.old_term_id
   WHERE ot.term_end = pl.first_empty - 1 AND ot.how_ended = pl.how_ended AND ot.term_start IS NULL
     AND ot.source LIKE '%| vacated: %CA_0555'
     AND (SELECT count(*) FROM essentials.office_terms o2t WHERE o2t.office_id = pl.office_id) = 1;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0555 V2: the outgoing term does not end on its planned day with its planned reason'; END IF;

  -- V3: the chambers after: Senate 29 and House 74 held, and nobody holds two seats in them.
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'UT' AND dd.district_type = 'STATE_UPPER' AND och.politician_id IS NOT NULL;
  IF n <> 29 THEN RAISE EXCEPTION 'CA_0555 V3a: UT Senate has % held seats after, expected 29', n; END IF;
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'UT' AND dd.district_type = 'STATE_LOWER' AND och.politician_id IS NOT NULL;
  IF n <> 74 THEN RAISE EXCEPTION 'CA_0555 V3b: UT House has % held seats after, expected 74', n; END IF;
  SELECT count(DISTINCT och.politician_id) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'UT' AND dd.district_type IN ('STATE_UPPER', 'STATE_LOWER');
  IF n <> 103 THEN RAISE EXCEPTION 'CA_0555 V3c: % distinct people hold the 103 held UT seats: someone holds two', n; END IF;

  -- V4: the outgoing member holds no current office.
  SELECT count(*) INTO n FROM _ca_0555_plan pl JOIN essentials.office_current_holder och ON och.politician_id = pl.old_pid;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0555 V4: the outgoing member still holds % current office(s)', n; END IF;

  -- V5: drift unchanged in all three parts against the reading taken in this file before the write (a closed term is
  -- still a term row, so the office does not join offices_missing_terms). No hard-coded number: other states apply
  -- between the dry run and the apply.
  SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged INTO dr
    FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;
  SELECT * INTO b FROM _ca_0555_drift;
  IF dr.unflagged <> b.unflagged OR dr.flagged <> b.flagged OR dr.total <> b.total THEN
    RAISE EXCEPTION 'CA_0555 V5: drift % / % / % -> % / % / % (expected unchanged)', b.total, b.flagged, b.unflagged, dr.total, dr.flagged, dr.unflagged;
  END IF;

  RAISE NOTICE 'CA_0555: UT House 16 vacated from 2026-09-29; Senate 29/29 + House 74/75 held; drift unchanged at % / % / %', dr.total, dr.flagged, dr.unflagged;
END $$;

COMMIT;
