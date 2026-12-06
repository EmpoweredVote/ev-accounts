-- CA_0557 — North Carolina Senate District 1: close Bobby Hanig's term (resigned 2026-08-24) and seat Jerry Tillett
-- (appointed 2026-09-03). The seat sat empty for the 9 days between.
--
-- Task 2.9 of the bill-history build-out (.planning/todos/2026-12-05-bill-history-26-p2-9-reseat-stale-legislators.md).
-- The 2.2 service-history check (CA_0504) found one North Carolina member OFF-ROSTER: Bobby Hanig, Senate 1.
--
-- WHO SITS — SOURCES, READ 2026-12-06
--   The General Assembly's member lists for the 2025-2026 session (www.ncleg.gov/Members/MemberList/S and /H; fresh
--   fetch 2026-12-06, the same card reader as pages_nc in backend/scripts/legislative-service-check-years.py). Every
--   seat of both chambers (Senate 50, House 120) was compared with our holder on surname AND a given name: 169 agree
--   (5 of them only after the name suffixes "MD", "PhD", "III", "Jr." are read; the strings are identical), and this
--   one does not. Today's stale list equals the task row seat for seat: Senate 1 only. The other 8 resigned or
--   deceased cards on the lists (Brockman H60, Clampitt H119, John H40, Lowery H47, Stevens H90, Everitt S18, Meyer
--   S23, Newton S34) are already closed in our data: their successors, all marked "Appointed", are our holders, with
--   the same start dates the Legislature prints.
--
-- THE DATES
--   Hanig's last day: 2026-08-24. The Legislature prints "Resigned 8/24/26" on his card and on his member page
--   (www.ncleg.gov/Members/Biography/S/435). Second, independent source: WRAL, 2026-08-24 ("Coastal Republican resigns
--   from North Carolina Senate": his letter to Senate leader Phil Berger was sent that Monday morning, and he posted
--   "This morning at 9 AM I will be officially retired from the North Carolina General Assembly"). So he held the seat
--   for part of 2026-08-24; that day is written as his last, as the Legislature dates it (the same reading as TX in
--   CA_0551), how_ended 'resigned'. The seat was empty from 2026-08-25.
--   Tillett's first day: 2026-09-03, how_started 'appointed'. The Legislature prints "Appointed 9/3/26" on his card and
--   on his member page (www.ncleg.gov/Members/Biography/S/1003: "Senator Jerry Tillett (Rep) ... 2025-2026 Session
--   Republican - District 1 Appointed 9/3/26", Terms in Senate: + (0 in House)). Ballotpedia's North Carolina State
--   Senate District 1 page agrees ("Incumbent Jerry R. Tillett, Assumed office: September 3, 2026"). No oath date is
--   published separately; the two sources do not differ.
--   🔴 This file closes Hanig's term itself BEFORE seating Tillett. seat_officeholder would otherwise close it at
--   2026-09-02 and publish Hanig as sitting through the 9 empty days (the ID 9A Shirts case, CA_0527). The empty days
--   are a gap between two terms; no vacancy flag is set, because the seat is held today (V5 checks the gap).
--   Tillett's term stays open. N.C. Const. art. II, sec. 9 (www.ncleg.gov/Laws/Constitution/Article2): "The term of
--   office of Senators and Representatives shall commence on the first day of January next after their election."
--   Tillett was the Republican nominee and won the seat on 2026-11-03 (Ballotpedia: 52.1% over Melissa Zehner;
--   WRAL 2026-08-24 already names the two candidates), so he holds it on into the term that begins 2027-01-01. That
--   later term is not written here: it has not started, and no member-elect is seated before it does.
--
-- THE SEAT (office -> outgoing member -> incoming member)
--   upper-1  45be1ab2-e78f-495e-a47e-696b00b4b991  Bobby Hanig (to 2026-08-24, resigned)
--                                                  -> Jerry Tillett (from 2026-09-03, appointed)  NCGA member id 1003
--
-- PEOPLE
--   1 new politician row: Jerry Tillett (93ed8c6c-3a06-58be-8e40-feef25404a53, a uuid5 of
--   "ev-accounts/CA_0557/upper-1/Jerry Tillett"), named as the Legislature prints him. No row in our data matches him on
--   the name guard's key (lower(first_name), lower(last_name)) = ('jerry', 'tillett'), nor on a looser match (last_name
--   LIKE 'tillet%' or full_name LIKE '%tillet%', any is_active), and no race_candidates row names him (checked
--   2026-12-06; controls: the same politician query returns Thom Tillis with his U.S. Senate term, and the race query
--   returns rows for last_name LIKE 'smith%'). Ballotpedia describes him as a retired Superior Court judge (District
--   1); we hold no row for that judge either, so there is no namesake to separate and no existing row to reuse.
--   ⚠ Open States does not list him yet; his service row is a follow-up NC 2.2 run.
--   Hanig holds no other office in our data: his only office_terms row is this seat (the same query returns Thom
--   Tillis's U.S. Senate term as its control), and no race_candidates row names him (he lost the 2026-03-03 U.S. House
--   NC-1 primary, which we did not load). No open PR (4 open on 2026-12-06; none touches backend/migrations/) and no
--   migration on master changes this office or either person (grep: CA_0005 seated Hanig, CA_0474 records his LegiScan
--   id, CA_0504 left him out of service rows). P5 checks that no NC legislative term starts on or after 2026-08-25
--   before this file runs.
--
-- WHAT THIS FILE OVERWRITES
--   One term, read 2026-12-06: fa1757fb-5d3d-403d-9b50-aae3e1f1da81, Bobby Hanig, Senate 1, term_start 2025-01-01
--   (day), how_started 'elected', term_end NULL, how_ended NULL. It becomes term_end 2026-08-24, how_ended 'resigned',
--   and gets " | closed CA_0557: ..." appended to its source, so `source LIKE '%| closed CA_0557:%'` finds it.
--   No office row changes: Senate 1 is is_vacant false, vacant_since NULL before and after, and no NC legislative
--   office is in offices_missing_terms (read 2026-12-06).
--
-- ROLLBACK: delete the term whose source ends 'CA_0557' and the politician whose source ends 'CA_0557'; on term
--   fa1757fb-5d3d-403d-9b50-aae3e1f1da81 set term_end NULL, how_ended NULL and strip the ' | closed CA_0557: ...' suffix.
--
-- CONTROLS
--   * Seat counts: Senate 50 and House 120 held before and after; 170 distinct people after.
--   * The seat checked by hand on the Legislature's pages: S1 Jerry Tillett (Biography/S/1003, above; portrait
--     /Members/MemberImage/S/1003). Our Bobby Hanig leaves (Biography/S/435: "Resigned 8/24/26").
--   * Drift (offices_missing_terms) is read inside this file before any write and must be unchanged after (V6).
--   * Every gate and every half of each two-chamber count has its own control (a rolled-back dry run with one tamper
--     that fails on that gate's own message); the list is in the PR.

BEGIN;

CREATE TEMP TABLE _ca_0557_plan (
  office_id uuid PRIMARY KEY, seat text, district_type text, label text, title text,
  old_term_id uuid NOT NULL, old_pid uuid NOT NULL, old_name text, old_start date,
  new_pid uuid NOT NULL, new_full text, new_first text, new_last text,
  term_start date NOT NULL, start_precision text NOT NULL, how_started text NOT NULL,
  close_on date NOT NULL, how_ended text NOT NULL, src text NOT NULL,
  CHECK (close_on < term_start - 1)
) ON COMMIT DROP;
INSERT INTO _ca_0557_plan VALUES
  ('45be1ab2-e78f-495e-a47e-696b00b4b991'::uuid, 'upper-1', 'STATE_UPPER', 'State Senate District 1', 'Senator',
   'fa1757fb-5d3d-403d-9b50-aae3e1f1da81'::uuid, 'd62af528-f02c-4da3-abdf-d302404c6ec5'::uuid, 'Bobby Hanig', DATE '2025-01-01',
   '93ed8c6c-3a06-58be-8e40-feef25404a53'::uuid, 'Jerry Tillett', 'Jerry', 'Tillett',
   DATE '2026-09-03', 'day', 'appointed', DATE '2026-08-24', 'resigned',
   'North Carolina General Assembly, Senate member list www.ncleg.gov/Members/MemberList/S (2025-2026 session) and member page https://www.ncleg.gov/Members/Biography/S/1003 (NCGA id 1003), read 2026-12-06: "Senator Jerry Tillett (Rep)", District 1, "Appointed 9/3/26", succeeding Bobby Hanig ("Resigned 8/24/26", Biography/S/435). Ballotpedia, North Carolina State Senate District 1: "Assumed office: September 3, 2026". CA_0557');

CREATE TEMP TABLE _ca_0557_drift ON COMMIT DROP AS
SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged
  FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;

-- P1-P5: the world is what the header says, before anything is written.
DO $$
DECLARE n int;
BEGIN
  -- P1: the pinned office is NC Senate District 1, unflagged, and has a term (not in offices_missing_terms).
  SELECT count(*) INTO n
    FROM _ca_0557_plan pl
    JOIN essentials.offices o ON o.id = pl.office_id AND upper(o.representing_state) = 'NC' AND o.title = pl.title
         AND NOT o.is_vacant AND o.vacant_since IS NULL
    JOIN essentials.districts dd ON dd.id = o.district_id AND dd.district_type = pl.district_type AND dd.label = pl.label
   WHERE NOT EXISTS (SELECT 1 FROM essentials.offices_missing_terms m WHERE m.office_id = pl.office_id);
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0557 P1: the plan office is not the unflagged NC Senate District 1 seat the plan names (% of 1)', n; END IF;

  -- P2: Hanig's term is open, his, with the start the header records, and is the office's only term.
  SELECT count(*) INTO n FROM _ca_0557_plan pl JOIN essentials.office_terms ot ON ot.id = pl.old_term_id
   WHERE ot.office_id = pl.office_id AND ot.politician_id = pl.old_pid AND ot.term_end IS NULL AND ot.how_ended IS NULL
     AND ot.term_start IS NOT DISTINCT FROM pl.old_start
     AND (SELECT count(*) FROM essentials.office_terms o2t WHERE o2t.office_id = pl.office_id) = 1;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0557 P2: the outgoing term does not match the header (Hanig, Senate 1, open, from 2025-01-01, the only term)'; END IF;

  -- P3: the new person is new: uuid unused, and no active row on the name guard's key.
  SELECT count(*) INTO n FROM _ca_0557_plan pl
   WHERE NOT EXISTS (SELECT 1 FROM essentials.politicians p WHERE p.id = pl.new_pid)
     AND NOT EXISTS (SELECT 1 FROM essentials.politicians p WHERE p.is_active
                       AND lower(btrim(p.first_name)) = lower(pl.new_first) AND lower(btrim(p.last_name)) = lower(pl.new_last));
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0557 P3: Jerry Tillett is not a new person (uuid used, or an active namesake exists)'; END IF;

  -- P4: before, both chambers are fully held (each half its own gate).
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'NC' AND dd.district_type = 'STATE_UPPER' AND och.politician_id IS NOT NULL;
  IF n <> 50 THEN RAISE EXCEPTION 'CA_0557 P4 Senate: NC Senate has % held seats before, expected 50', n; END IF;
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'NC' AND dd.district_type = 'STATE_LOWER' AND och.politician_id IS NOT NULL;
  IF n <> 120 THEN RAISE EXCEPTION 'CA_0557 P4 House: NC House has % held seats before, expected 120', n; END IF;

  -- P5: no other change has already re-seated an NC legislative seat after Hanig left (no term starts on or after 2026-08-25).
  SELECT count(*) INTO n FROM essentials.office_terms ot JOIN essentials.offices o ON o.id = ot.office_id
    JOIN essentials.districts dd ON dd.id = o.district_id
   WHERE upper(o.representing_state) = 'NC' AND dd.district_type IN ('STATE_UPPER', 'STATE_LOWER') AND ot.term_start >= DATE '2026-08-25';
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0557 P5: % NC legislative terms already start on or after 2026-08-25: another change re-seated a seat', n; END IF;
END $$;

-- Everyone whose office_terms this file writes: the outgoing and the incoming member.
CREATE TEMP TABLE _ca_0557_people ON COMMIT DROP AS
SELECT old_pid AS politician_id FROM _ca_0557_plan UNION SELECT new_pid FROM _ca_0557_plan;

-- @incumbency-decision: gated — closes Hanig's NC Senate 1 term on 2026-08-24 and opens Tillett's from 2026-09-03; neither has a race row today, and the guard checks no race row in scope changes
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
   AND rc.politician_id IN (SELECT politician_id FROM _ca_0557_people);

INSERT INTO essentials.politicians (id, full_name, first_name, last_name, is_active, source, data_source)
SELECT new_pid, new_full, new_first, new_last, true, src, 'manual' FROM _ca_0557_plan;

-- Close Hanig's term on his own last day FIRST: the seat was empty 2026-08-25..2026-09-02. seat_officeholder then finds
-- no term covering 2026-09-03 and only inserts.
UPDATE essentials.office_terms ot
   SET term_end = pl.close_on, how_ended = pl.how_ended,
       source = coalesce(ot.source, '') || ' | closed CA_0557: resigned, last day ' || pl.close_on
                || ' (ncleg.gov "Resigned 8/24/26"; WRAL 2026-08-24); seat empty until ' || pl.new_full
                || ' was appointed ' || pl.term_start
  FROM _ca_0557_plan pl
 WHERE ot.id = pl.old_term_id AND ot.term_end IS NULL AND coalesce(ot.source, '') NOT LIKE '%| closed CA_0557:%';

SELECT pl.seat, essentials.seat_officeholder(pl.office_id, pl.new_pid, pl.term_start, pl.src, pl.how_started, pl.start_precision)
  FROM _ca_0557_plan pl;

DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM _ca_0557_people;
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

-- V1-V7: the end state.
DO $$
DECLARE n int; dr record; b record;
BEGIN
  -- V1: the office has exactly one current holder: Tillett, from 2026-09-03.
  SELECT count(*) INTO n FROM _ca_0557_plan pl
   WHERE (SELECT array_agg(och.politician_id) FROM essentials.office_current_holder och WHERE och.office_id = pl.office_id) = ARRAY[pl.new_pid]
     AND (SELECT och.term_start FROM essentials.office_current_holder och WHERE och.office_id = pl.office_id) = pl.term_start;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0557 V1: Senate 1 does not name Jerry Tillett as its one current holder from 2026-09-03'; END IF;

  -- V2: Hanig's term ends 2026-08-24, 'resigned', with the slot in its source.
  SELECT count(*) INTO n FROM _ca_0557_plan pl JOIN essentials.office_terms ot ON ot.id = pl.old_term_id
   WHERE ot.term_end = pl.close_on AND ot.how_ended = pl.how_ended AND ot.term_start = pl.old_start
     AND ot.source LIKE '%| closed CA_0557: resigned%';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0557 V2: Hanig''s term does not end 2026-08-24 (resigned) with the CA_0557 mark'; END IF;

  -- V3: the new term is the planned one (source, start, precision, how_started, open), and the office holds exactly two terms.
  SELECT count(*) INTO n FROM essentials.office_terms ot JOIN _ca_0557_plan pl ON pl.office_id = ot.office_id
   WHERE ot.source = pl.src AND ot.politician_id = pl.new_pid AND ot.term_start = pl.term_start
     AND ot.how_started = pl.how_started AND ot.term_end IS NULL AND ot.start_precision = pl.start_precision
     AND (SELECT count(*) FROM essentials.office_terms o2t WHERE o2t.office_id = pl.office_id) = 2;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0557 V3: % new terms match the plan, expected 1 (and two terms on the office)', n; END IF;

  -- V4: both chambers whole after (each half its own gate), and nobody holds two seats in them.
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'NC' AND dd.district_type = 'STATE_UPPER' AND och.politician_id IS NOT NULL;
  IF n <> 50 THEN RAISE EXCEPTION 'CA_0557 V4 Senate: NC Senate has % held seats after, expected 50', n; END IF;
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'NC' AND dd.district_type = 'STATE_LOWER' AND och.politician_id IS NOT NULL;
  IF n <> 120 THEN RAISE EXCEPTION 'CA_0557 V4 House: NC House has % held seats after, expected 120', n; END IF;
  SELECT count(DISTINCT och.politician_id) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'NC' AND dd.district_type IN ('STATE_UPPER', 'STATE_LOWER');
  IF n <> 170 THEN RAISE EXCEPTION 'CA_0557 V4 distinct: % distinct people hold the 170 NC seats: someone holds two', n; END IF;

  -- V5: Hanig holds no current seat and exactly one term; the 9 empty days show no holder on Senate 1, and the days on
  -- each side show the right one.
  SELECT count(*) INTO n FROM _ca_0557_plan pl JOIN essentials.office_current_holder och ON och.politician_id = pl.old_pid;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0557 V5: Hanig still holds % current seat(s)', n; END IF;
  SELECT count(*) INTO n FROM _ca_0557_plan pl
   WHERE (SELECT count(*) FROM essentials.office_terms ot WHERE ot.politician_id = pl.old_pid) = 1
     AND NOT EXISTS (SELECT 1 FROM essentials.office_terms ot WHERE ot.office_id = pl.office_id
                       AND (ot.term_start IS NULL OR ot.term_start <= DATE '2026-09-02')
                       AND (ot.term_end IS NULL OR ot.term_end >= DATE '2026-08-25'))
     AND EXISTS (SELECT 1 FROM essentials.office_holders_as_of(DATE '2026-08-24') h WHERE h.office_id = pl.office_id AND h.politician_id = pl.old_pid)
     AND EXISTS (SELECT 1 FROM essentials.office_holders_as_of(DATE '2026-09-03') h WHERE h.office_id = pl.office_id AND h.politician_id = pl.new_pid);
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0557 V5 gap: Senate 1 does not show Hanig to 2026-08-24, no one 2026-08-25..09-02, Tillett from 2026-09-03 (or Hanig has another term)'; END IF;

  -- V6: drift unchanged in all three parts against the reading taken inside this file before the writes; the office
  -- is not flagged vacant.
  SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged INTO dr
    FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;
  SELECT * INTO b FROM _ca_0557_drift;
  IF dr.unflagged <> b.unflagged OR dr.flagged <> b.flagged OR dr.total <> b.total THEN
    RAISE EXCEPTION 'CA_0557 V6 drift: % / % / % -> % / % / % (expected unchanged)', b.total, b.flagged, b.unflagged, dr.total, dr.flagged, dr.unflagged;
  END IF;
  SELECT count(*) INTO n FROM essentials.offices WHERE id IN (SELECT office_id FROM _ca_0557_plan) AND (is_vacant OR vacant_since IS NOT NULL);
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0557 V6 flag: Senate 1 is flagged vacant'; END IF;

  -- V7: the new person exists, active, named as planned.
  SELECT count(*) INTO n FROM _ca_0557_plan pl JOIN essentials.politicians p ON p.id = pl.new_pid
   WHERE p.is_active AND p.full_name = pl.new_full AND p.first_name = pl.new_first AND p.last_name = pl.new_last;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0557 V7: Jerry Tillett does not exist as planned'; END IF;

  RAISE NOTICE 'CA_0557: NC Senate 1 re-seated (Hanig to 2026-08-24, empty 2026-08-25..09-02, Tillett from 2026-09-03); Senate 50 + House 120 held; drift unchanged at % / % / %', dr.total, dr.flagged, dr.unflagged;
END $$;

COMMIT;
