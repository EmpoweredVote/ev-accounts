-- CA_0560 — Nevada: vacate Senate District 6. Our seating still shows Nicole J. Cannizzaro, who resigned from the
-- Senate effective 2026-11-20 to become Attorney General (she won the 2026-11-03 race; that office starts in January
-- 2027). No successor sits: the Clark County Board of Commissioners appoints one, and has not yet. The term is closed and
-- the seat flagged vacant; nobody is seated.
--
-- Task 2.9 of the bill-history build-out (.planning/todos/2026-12-05-bill-history-26-p2-9-reseat-stale-legislators.md).
-- The 2.2 service-history check (CA_0516, backend/data/legislative-service/2026-12-05-NV-check.json) found Cannizzaro
-- OFF-ROSTER: "Cannizzaro resigned from Senate 6 on 2026-11-20 (the Legislature's Current list)".
-- Slot CA_0560 reserved via `npm run steward --prefix backend -- slot CA` (author: Chris Andrews). Pure DML.
--
-- ─── WHO SITS: THE LEGISLATURE'S OWN LISTS, RE-READ 2026-12-06 ────────────────────────────────────────────────────
--   www.leg.state.nv.us/App/Legislator/A/Senate/Current and /Assembly/Current (the reader pages_nv in
--   backend/scripts/legislative-service-check-years.py), fresh cache, read 2026-12-06: Senate 21 rows and Assembly 42
--   rows, one per district, no district missing. Each Current list is identical, name for name, to the 84th (2027)
--   session list, so the 2026 winners already sit: Nevada terms run "from the day next after their election" (Nev.
--   Const. art. 4 § 3(1) for the Assembly, § 4(1) for the Senate), 2026-11-04. Those were seated by CC_0467 (and AD 22
--   by CC_0567); this file does not touch them.
--   Two seats read "Vacant": Senate 6 (this file) and Assembly 3. Every other seat (61) matches our holder on surname AND
--   given name, except Assembly 7, where the list prints "Miller, C.H." and we hold "Cameron Miller": the same man (the
--   81st (2021) list prints "Miller, Cameron (C.H.)" for District 7; his page reads "Nevada Assembly, 2021-2023 and
--   2027"). Positive control for the comparison: in a copy of the list, "Nguyen, Duy" on S3, "Smith, Brittney M." on A5,
--   "Jones, Alan" on A10 and "Vacant" on A37 came back SURNAME-ONLY, GIVEN-ONLY, STALE and THEIRS-EMPTY.
--   So today's stale list equals CA_0516's list seat for seat: Senate 6. No new departure.
--   ⚠ Assembly 3 is ALREADY vacant in our data (CC_0567: Torres-Fossett resigned 2026-11-16, vacant from 2026-11-17),
--   and is left out. The Clark County Commission appointed Natalia Jordan on 2026-12-01 (The Nevada Independent), but
--   the Legislature's list and member page still read "Vacant" on 2026-12-06, so she is not seated. P5 pins the seat.
--
-- ─── THE DATE: WHAT IT IS A DATE OF, AND THE SECOND SOURCE ─────────────────────────────────────────────────────
--   vacant_since is the first EMPTY day (departure + 1); vacate_office(office, first_empty_day) writes
--   term_end = first_empty_day - 1, the last day served.
--   Source (the Legislature's own): the Senate Current list, District 6 row "Vacant", with the remark "Senator Nicole
--   Cannizzaro resigned from the Senate on November 20th, 2026."; the member page Senate/Current/6: "This seat is
--   vacant". The Legislature prints no time of day or "effective" wording.
--   Second source (independent): FOX5 Las Vegas, 2026-11-17, "Two Nevada legislators announce resignations following
--   midterm elections": she "shared on social media a letter to Gov. Lombardo resigning from the Nevada Senate effective
--   Friday, Nov. 20" (the letter posted on X by @Nicole4Nevada on 2026-11-17). KSNV News 3, 2026-11-17, agrees
--   ("effective Nov. 20"). The two sources agree on the date. Read as her last day served 2026-11-20 (desk ruling
--   2026-12-06: "effective <date>" is the last day served); first empty day 2026-11-21. how_ended 'resigned'.
--   The seat is still empty: KSNV and The Nevada Independent (both 2026-11-25) report Senate Democrats recommended
--   Assm. Shea Backus for it; the Independent: "The Clark County Commission is expected to make the formal appointment
--   at its next meeting." The Nevada Independent 2026-12-01
--   (Jordan's appointment to AD 3) says Backus's appointment "is expected to take place at an upcoming meeting". A news
--   search 2026-12-06 found no appointment, and the Legislature still lists Backus in Assembly 37 and no one in Senate 6.
--   Senate 6 had no 2026 race (Cannizzaro's term runs to 2028), so it stays empty until an appointee takes the seat.
--
-- ─── CHECKED, NOT CHANGED ───────────────────────────────────────────────────────────────────────────────────────
--   No incoming member, so no namesake search for a successor and no chamber-mover. Cannizzaro's own name: one
--   politicians row on (lower(first_name), lower(last_name)) and on the looser surname 'cannizz%' match.
--   Other offices of Cannizzaro in our data: none. Her only office_terms row is this seat (positive control: the same
--   query returns Andy Barr's three terms, two of them current). Her one race row: 2026-11-03 NV Attorney General
--   (race b5cfa5be-0eda-452b-b9e4-99b75f090ee1), result 'won', is_incumbent false; untouched.
--   No open PR, and no migration on master or any origin branch, changes this office, term or person. CC_0467 and
--   CC_0567 name Senate 6 in prose only (both left it for later). P1-P3 pin the seat as read.
--   politicians.is_active is left true (as every 2.9 state has done for outgoing members).
--   ⚠ Follow-ups (not here): (1) seat the Senate 6 appointee (likely Backus) when the Legislature lists her, and if
--   it is Backus, vacate Assembly 37 the same day; (2) seat Natalia Jordan in Assembly 3 when the Legislature lists
--   her; (3) the Attorney General office still holds only Aaron Ford's undated term: Cannizzaro's term from January
--   2027 is not written.
--
-- ─── WHAT THIS FILE OVERWRITES (prior values, read 2026-12-06) ───────────────────────────────────────────────────
--   office 94954360-dbc5-415d-b91e-7e50e003d2ad (State Senate District 6, "State Senator"):
--     is_vacant false, vacant_since NULL; not in offices_missing_terms.
--   term 06e57190-5479-432e-823f-3404cab54b5e, Nicole J. Cannizzaro (94b171c0-e3b1-4c15-bc6c-27035a0dc831):
--     term_start NULL, start_precision 'unknown', how_started NULL, term_end NULL, how_ended NULL, source 'backfill from
--     essentials.offices.politician_id (ADR 0002 phase 2, migration 1459)' (left as is; vacate_office appends).
--   vacate_office() sets term_end and how_ended and appends ' | vacated: <plan source>' (the plan source ends
--   'CA_0560'); it sets is_vacant true and vacant_since.
--
-- ROLLBACK: on the term set term_end NULL, how_ended NULL and strip the ' | vacated: …CA_0560' suffix from source;
--   on the office set is_vacant false, vacant_since NULL.
-- IDEMPOTENT: vacate_office is a no-op on a re-run; but P2 refuses a re-run (the term is no longer open), by design.
--
-- CONTROLS
--   * Seat counts: Senate 21 of 21 and Assembly 41 of 42 held before; Senate 20 and Assembly 41 after; distinct
--     people = held seats after (61).
--   * Seats checked by hand on the Legislature's member pages, 2026-12-06: Senate 6 "This seat is vacant"; Senate 5
--     Carrie Ann Buck, Senate 7 Roberta Lange and Assembly 37 Shea M. Backus seated, as we hold them.
--   * Drift (offices_missing_terms): read inside this file before any write and compared after; unchanged in all three
--     parts (a closed term is still a term row).
--   * Controls, each a rolled-back dry run with one tamper that fails on its own gate's message: listed in the PR.

BEGIN;

CREATE TEMP TABLE _ca_0560_plan (seat text, office_id uuid, district_type text, label text, title text, old_term_id uuid,
  old_pid uuid, old_name text, first_empty date, how_ended text, src text) ON COMMIT DROP;
INSERT INTO _ca_0560_plan VALUES
  ('upper-6', '94954360-dbc5-415d-b91e-7e50e003d2ad'::uuid, 'STATE_UPPER', 'State Senate District 6', 'State Senator',
   '06e57190-5479-432e-823f-3404cab54b5e'::uuid, '94b171c0-e3b1-4c15-bc6c-27035a0dc831'::uuid, 'Nicole J. Cannizzaro',
   DATE '2026-11-21', 'resigned',
   'Nevada Legislature, Senate member list www.leg.state.nv.us/App/Legislator/A/Senate/Current, read 2026-12-06: District 6 "Vacant", remark "Senator Nicole Cannizzaro resigned from the Senate on November 20th, 2026."; member page Senate/Current/6: "This seat is vacant". Her letter to Gov. Lombardo resigned effective Friday, Nov. 20 (FOX5 Las Vegas 2026-11-17; KSNV 2026-11-17). Read as her last day served 2026-11-20 (desk ruling 2026-12-06); first empty day 2026-11-21. No appointee sits yet (Senate Democrats recommended Assm. Shea Backus 2026-11-25; the Clark County Commission had not appointed by 2026-12-01, The Nevada Independent). CA_0560');

CREATE TEMP TABLE _ca_0560_drift ON COMMIT DROP AS
SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged
  FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;

-- P1-P5: the world is what the header says, before anything is written.
DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM _ca_0560_plan;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0560 P0: plan has % rows, expected 1', n; END IF;

  -- P1: the pinned office is the NV seat the plan names, and it is not flagged vacant.
  SELECT count(*) INTO n
    FROM _ca_0560_plan pl
    JOIN essentials.offices o ON o.id = pl.office_id AND upper(o.representing_state) = 'NV' AND o.title = pl.title
         AND NOT o.is_vacant AND o.vacant_since IS NULL
    JOIN essentials.districts dd ON dd.id = o.district_id AND dd.district_type = pl.district_type AND dd.label = pl.label;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0560 P1: the office is not the unflagged NV Senate 6 seat the plan names'; END IF;

  -- P2: the outgoing term is open, held by Cannizzaro, with the undated start the header records, and is the office's only
  -- term (so nobody has re-seated or vacated it since the snapshot, and no successor term has been added).
  SELECT count(*) INTO n FROM _ca_0560_plan pl JOIN essentials.office_terms ot ON ot.id = pl.old_term_id
   WHERE ot.office_id = pl.office_id AND ot.politician_id = pl.old_pid AND ot.term_end IS NULL AND ot.how_ended IS NULL
     AND ot.term_start IS NULL AND ot.start_precision = 'unknown'
     AND (SELECT count(*) FROM essentials.office_terms o2t WHERE o2t.office_id = pl.office_id) = 1;
  IF n <> 1 THEN
    RAISE EXCEPTION 'CA_0560 P2: the outgoing term does not match the header (seat, member, open, undated start, the office''s only term)';
  END IF;

  -- P3: Cannizzaro holds no other term anywhere (her Attorney General term from January 2027 is not written yet) (the header's "other offices: none").
  SELECT count(*) INTO n FROM essentials.office_terms ot JOIN _ca_0560_plan pl ON pl.old_pid = ot.politician_id
   WHERE ot.id <> pl.old_term_id;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0560 P3: the outgoing member holds % other office_terms rows; read them before vacating', n; END IF;

  -- P4: before, Senate 21 of 21 held and Assembly 41 of 42 held (District 3 vacant since 2026-11-17, CC_0567), as read 2026-12-06.
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'NV' AND dd.district_type = 'STATE_UPPER' AND och.politician_id IS NOT NULL;
  IF n <> 21 THEN RAISE EXCEPTION 'CA_0560 P4a: NV Senate has % held seats before, expected 21', n; END IF;
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'NV' AND dd.district_type = 'STATE_LOWER' AND och.politician_id IS NOT NULL;
  IF n <> 41 THEN RAISE EXCEPTION 'CA_0560 P4b: NV Assembly has % held seats before, expected 41', n; END IF;

  -- P5: Assembly District 3 is left out and pinned as CC_0567 left it: flagged vacant from 2026-11-17, no holder, and
  -- Torres-Fossett's last term ends 2026-11-16 'resigned'. Natalia Jordan (appointed 2026-12-01) is not on the
  -- Legislature's list yet; if another file seats her before this one applies, re-read this file's counts.
  SELECT count(*) INTO n FROM essentials.offices o
   WHERE o.id = '55d9dd70-bea2-48e4-87df-98efd96b8946'::uuid AND o.is_vacant AND o.vacant_since = DATE '2026-11-17'
     AND NOT EXISTS (SELECT 1 FROM essentials.office_current_holder och WHERE och.office_id = o.id AND och.politician_id IS NOT NULL)
     AND EXISTS (SELECT 1 FROM essentials.office_terms ot WHERE ot.id = 'a3dd735e-07c6-4b5f-992c-5ef65ce6a4eb'::uuid
                  AND ot.office_id = o.id AND ot.term_end = DATE '2026-11-16' AND ot.how_ended = 'resigned')
     AND NOT EXISTS (SELECT 1 FROM essentials.office_terms ot WHERE ot.office_id = o.id AND (ot.term_end IS NULL OR ot.term_end > DATE '2026-11-16'));
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0560 P5: Assembly District 3 is no longer as CC_0567 left it (vacant from 2026-11-17, no later term)'; END IF;
END $$;

-- Everyone whose office_terms this file writes: the outgoing member.
CREATE TEMP TABLE _ca_0560_people ON COMMIT DROP AS
SELECT old_pid AS politician_id FROM _ca_0560_plan;

-- @incumbency-decision: gated — closes 1 NV legislative term (Cannizzaro, last day 2026-11-20) and opens none; her one race row in the last year (2026-11-03 Attorney General, won) is on another office and its election day is before her last day, and the guard checks it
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
   AND rc.politician_id IN (SELECT politician_id FROM _ca_0560_people);

-- Close the term on its last day served and flag the seat vacant from the first empty day.
SELECT pl.seat, essentials.vacate_office(pl.office_id, pl.first_empty, pl.src, pl.how_ended)
  FROM _ca_0560_plan pl ORDER BY pl.seat;

DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM _ca_0560_people;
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
  SELECT count(*) INTO n FROM _ca_0560_plan pl JOIN essentials.offices o ON o.id = pl.office_id
   WHERE o.is_vacant AND o.vacant_since = pl.first_empty
     AND NOT EXISTS (SELECT 1 FROM essentials.office_current_holder och WHERE och.office_id = pl.office_id AND och.politician_id IS NOT NULL);
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0560 V1: Senate 6 is not empty and flagged vacant from its planned day'; END IF;

  -- V2: the outgoing term ends the day before the first empty day, with the planned how_ended and the slot in its
  -- source; its start is untouched (still NULL); it is still the office's only term (nothing was seated).
  SELECT count(*) INTO n FROM _ca_0560_plan pl JOIN essentials.office_terms ot ON ot.id = pl.old_term_id
   WHERE ot.term_end = pl.first_empty - 1 AND ot.how_ended = pl.how_ended AND ot.term_start IS NULL
     AND ot.source LIKE '%| vacated: %CA_0560'
     AND (SELECT count(*) FROM essentials.office_terms o2t WHERE o2t.office_id = pl.office_id) = 1;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0560 V2: the outgoing term does not end on its planned day with its planned reason'; END IF;

  -- V3: the chambers after: Senate 20 and Assembly 41 held, and nobody holds two seats in them.
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'NV' AND dd.district_type = 'STATE_UPPER' AND och.politician_id IS NOT NULL;
  IF n <> 20 THEN RAISE EXCEPTION 'CA_0560 V3a: NV Senate has % held seats after, expected 20', n; END IF;
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'NV' AND dd.district_type = 'STATE_LOWER' AND och.politician_id IS NOT NULL;
  IF n <> 41 THEN RAISE EXCEPTION 'CA_0560 V3b: NV Assembly has % held seats after, expected 41', n; END IF;
  SELECT count(DISTINCT och.politician_id) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'NV' AND dd.district_type IN ('STATE_UPPER', 'STATE_LOWER');
  IF n <> 61 THEN RAISE EXCEPTION 'CA_0560 V3c: % distinct people hold the 61 held NV seats: someone holds two', n; END IF;

  -- V4: the outgoing member holds no current office.
  SELECT count(*) INTO n FROM _ca_0560_plan pl JOIN essentials.office_current_holder och ON och.politician_id = pl.old_pid;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0560 V4: the outgoing member still holds % current office(s)', n; END IF;

  -- V5: drift unchanged in all three parts against the reading taken in this file before the write (a closed term is
  -- still a term row, so the office does not join offices_missing_terms). No hard-coded number: other states apply
  -- between the dry run and the apply.
  SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged INTO dr
    FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;
  SELECT * INTO b FROM _ca_0560_drift;
  IF dr.unflagged <> b.unflagged OR dr.flagged <> b.flagged OR dr.total <> b.total THEN
    RAISE EXCEPTION 'CA_0560 V5: drift % / % / % -> % / % / % (expected unchanged)', b.total, b.flagged, b.unflagged, dr.total, dr.flagged, dr.unflagged;
  END IF;

  RAISE NOTICE 'CA_0560: NV Senate 6 vacated from 2026-11-21; Senate 20/21 + Assembly 41/42 held; drift unchanged at % / % / %', dr.total, dr.flagged, dr.unflagged;
END $$;

COMMIT;
