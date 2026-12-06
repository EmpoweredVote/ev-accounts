-- CA_0554 — Missouri: vacate the 2 legislative seats our seating still shows held by members who have left
-- (Senate 18 Cindy O'Laughlin, House 142 Jeff Knight). No successor sits in either seat yet, so each seat is closed and
-- flagged vacant; nobody is seated.
--
-- Task 2.9 of the bill-history build-out (.planning/todos/2026-12-05-bill-history-26-p2-9-reseat-stale-legislators.md).
-- The 2.2 service-history check (CA_0482, backend/data/legislative-service/2026-12-05-MO-check.json) found these two
-- members OFF-ROSTER: "MO House 142: 2026 roster shows [None]", "MO Senate 18: index shows [None]".
-- Slot CA_0554 reserved via `npm run steward --prefix backend -- slot CA` (author: Chris Andrews). Pure DML.
--
-- ─── WHO SITS: THE LEGISLATURE'S OWN ROSTER, RE-READ 2026-12-06 ──────────────────────────────────────────────────
--   House: house.mo.gov/MemberGridCluster.aspx?year=2026&code=R (the 2026 roster, the reader pages_mo in
--   backend/scripts/legislative-service-check-years.py), fresh cache, read 2026-12-06: 163 rows, one per district, every
--   member link "MemberDetails.aspx?year=2026&...". Senate: www.senate.mo.gov/senators/index, read 2026-12-06: "One
--   Hundred Third General Assembly", 34 cards, one per district. Vacant: House 29, 95, 99, 110, 114, 142, 149, 159, 160
--   and Senate 10, 18. Every other seat (186) matches our holder on surname AND given name (positive control: swapping
--   the House 1/2 names and putting O'Laughlin on Senate 5 in a copy of the roster made the comparison report all
--   three STALE). The nine vacancies other than 142 and S18 are already vacant in our data (CC_0298). So today's stale
--   list equals CA_0482's list seat for seat: Senate 18 and House 142, no new departure, none already fixed.
--   ⚠ The House's default roster (no year) is already the 2027 members-elect list (House 142: "Representative-Elect
--   Jeff Brown", "104th General Assembly"); those members take office in January 2027 (Mo. Const. art. III, sec. 12)
--   and are NOT seated here. The Senate site shows no members-elect yet.
--
-- ─── EACH SEAT: WHAT THE DATE IS A DATE OF, AND THE SECOND SOURCE ────────────────────────────────────────────────
--   vacant_since is the first EMPTY day (departure + 1); vacate_office(office, first_empty_day) writes
--   term_end = first_empty_day - 1, the last day served.
--   Senate 18, Cindy O'Laughlin: resigned 2026-11-30. Source: the Missouri Senate's own archived member page,
--     www.senate.mo.gov/senators/PastSenators?id=21, read 2026-12-06: "Please note that this is an archived page.
--     Senator O'Laughlin resigned her seat on 11-30-2026." (Years of Service: 2019-2023, 2023-2026.) The Senate's
--     vacant-seat page Senators/VacantSenator?district=18 reads "Vacant District 18"; her live page Member?id=21 now
--     returns HTTP 500 (record gone). The same "resigned his seat on" wording on PastSenators?id=269 (Fitzwater, S10)
--     was read as his LAST DAY by CC_0298, so the first empty day is 2026-12-01.
--     Second source (independent): she left to become interim Commissioner of Education. ABC17 News, 2026-11-20:
--     "O'Laughlin, who has served her final term in the state legislature, will take over as commissioner on Dec. 1,
--     according to a DESE news release"; St. Louis Public Radio, 2026-11-20 (the State Board of Education's 6-1 vote).
--     The two agree: last day in the Senate 2026-11-30, new post 2026-12-01. term_end 2026-11-30 'resigned',
--     vacant_since 2026-12-01.
--   House 142, Jeff Knight: 🔴 NO DEPARTURE DATE IS PUBLISHED, AND THE WINDOW IS MORE THAN A MONTH.
--     The House's 2026 roster row for 142 reads "Vacant" with no party, and its 2026 member page
--     (MemberDetails.aspx?year=2026&code=R&district=142, read 2026-12-06) reads "District Vacant District 142" with
--     "No legislation found" under Sponsored Bills. The House prints no resignation, death or appointment date: the
--     last House Journal is the veto session (jrn073, 2026-09-16), the House newsroom has no item, and the Ballotpedia
--     2026 vacancy table (read 2026-12-06) does not list him. Bounds:
--       • still sitting on 2026-11-01: the Internet Archive's copies of the House's own member page,
--         web.archive.org/web/20261026063055 and /20261101191058 (MemberDetails.aspx?district=142), read
--         "103rd General Assembly, 2nd Regular Session Representative Jeff Knight District 142 Republican";
--       • gone by 2026-12-05: the CA_0482 run read the House's 2026 roster on 2026-12-05 and found 142 "Vacant".
--     So he left between 2026-11-02 and 2026-12-04. term_end is written as 2026-12-04, the latest day the sources
--     allow, how_ended 'unknown' (whether he resigned, died or took another office is not published); vacant_since
--     2026-12-05. office_terms has no end-precision column, so the bound is stated in the term's source.
--     ⚠ Second source: NONE FOUND. The House roster grid and the House member page are two pages of one publisher.
--     News search (Missouri Independent, Missouri Times, KY3, Ozarks First, Lebanon/Laclede outlets) found no report
--     of his leaving; the Laclede County Clerk's officials page still lists him (undated, stale). He was not a
--     chamber-mover: he did not make the 2026 ballot for Senate 16 (Ballotpedia), and the Senate's 16 card is Justin
--     Brown. Judgment call for the desk: the chamber's own roster outranks every aggregator, so the seat is vacated.
--
-- ─── CHECKED, NOT CHANGED ───────────────────────────────────────────────────────────────────────────────────────
--   No incoming members, so no namesake search was needed for a successor and no chamber-mover exists.
--   Other offices of the two in our data: none. Every office_terms row of the two politicians is their one MO seat
--   (positive control: the same query returns Andy Barr's three terms, two of them current). O'Laughlin's new post
--   (Missouri Commissioner of Education) is not in our data (no MO education office exists); adding it is out of scope.
--   No open PR and no migration on master or on any origin branch names either office, term or person, except CA_0474
--   (a LegiScan id for each person; not a seat). P1-P3 pin the seats as read.
--   politicians.is_active is left true for both (as every 2.9 state has done for outgoing members).
--
-- ─── WHAT THIS FILE OVERWRITES (prior values, read 2026-12-06) ───────────────────────────────────────────────────
--   offices: both is_vacant false, vacant_since NULL; neither is in offices_missing_terms.
--   upper-18   office af451426-1431-4c2e-87e3-77163f2503dd  term 1e8b15b3-ddae-4269-b805-1ffc7261562c  Cindy O'Laughlin (f54a8664-6455-4440-a178-4bf3a01448fe)
--   lower-142  office 773a88f8-b8b2-4a81-a6dc-8be76bb2f789  term f4868bdc-c198-497d-8624-8f1e76bda38f  Jeff Knight      (8419f4d5-ec66-45b2-9e0c-9fbf90a8724a)
--   Each term: term_start 2023-01-04, start_precision 'day', how_started 'elected', term_end NULL, how_ended NULL, source
--   beginning 'Missouri General Assembly. Membership from each chamber''s own roster, read 2026-09-28 -
--   house.mo.gov/MemberGridCluster.aspx?filter=compact&year=2026&code=R with' (CC_0177; left as is, vacate_office appends).
--   vacate_office() sets term_end and how_ended and appends ' | vacated: <plan source>' (each plan source ends
--   'CA_0554'); it sets is_vacant true and vacant_since.
--
-- ROLLBACK: on the two terms set term_end NULL, how_ended NULL and strip the ' | vacated: …CA_0554' suffix from source;
--   on the two offices set is_vacant false, vacant_since NULL.
-- IDEMPOTENT: vacate_office is a no-op on a re-run; but P2 refuses a re-run (the terms are no longer open), by design.
--
-- CONTROLS
--   * Seat counts: Senate 33 and House 155 held before (S10 and eight House seats already vacant); 32 and 154 after;
--     distinct people = held seats after (186).
--   * Both seats checked by hand on the Legislature's pages (House roster row and 2026 member page; Senate index card and
--     vacant-seat page); neighbours H141 and S17 read as seated, as the grep's positive control.
--   * Drift (offices_missing_terms): unchanged in all three parts (a closed term still counts as a term row).
--   * Controls, each a rolled-back dry run with one tamper that fails on its own gate's message: listed in the PR.

BEGIN;

CREATE TEMP TABLE _ca_0554_plan (seat text, office_id uuid, district_type text, label text, title text, old_term_id uuid,
  old_pid uuid, old_name text, old_start date, first_empty date, how_ended text, src text) ON COMMIT DROP;
INSERT INTO _ca_0554_plan VALUES
  ('upper-18', 'af451426-1431-4c2e-87e3-77163f2503dd'::uuid, 'STATE_UPPER', 'State Senate District 18', 'Senator',
   '1e8b15b3-ddae-4269-b805-1ffc7261562c'::uuid, 'f54a8664-6455-4440-a178-4bf3a01448fe'::uuid, 'Cindy O''Laughlin',
   DATE '2023-01-04', DATE '2026-12-01', 'resigned',
   'Missouri Senate, archived member page www.senate.mo.gov/senators/PastSenators?id=21, read 2026-12-06: "Senator O''Laughlin resigned her seat on 11-30-2026." The Senate index (103rd General Assembly) and Senators/VacantSenator?district=18 read "Vacant District 18". She became interim Commissioner of Education from 2026-12-01 (ABC17 News 2026-11-20, citing a DESE news release; St. Louis Public Radio 2026-11-20). Last day 2026-11-30. CA_0554'),
  ('lower-142', '773a88f8-b8b2-4a81-a6dc-8be76bb2f789'::uuid, 'STATE_LOWER', 'State House District 142', 'Representative',
   'f4868bdc-c198-497d-8624-8f1e76bda38f'::uuid, '8419f4d5-ec66-45b2-9e0c-9fbf90a8724a'::uuid, 'Jeff Knight',
   DATE '2023-01-04', DATE '2026-12-05', 'unknown',
   'Missouri House 2026 roster house.mo.gov/MemberGridCluster.aspx?year=2026&code=R and member page MemberDetails.aspx?year=2026&code=R&district=142, read 2026-12-06: "Vacant", District 142. No departure date or reason is published. The House''s own member page still named Knight on 2026-11-01 (Internet Archive copies 20261026063055 and 20261101191058); the House roster read "Vacant" on 2026-12-05 (CA_0482 run). He left between 2026-11-02 and 2026-12-04; last day written as 2026-12-04, the latest the sources allow. No second source found. CA_0554');

CREATE TEMP TABLE _ca_0554_drift ON COMMIT DROP AS
SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged
  FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;

-- P1-P4: the world is what the header says, before anything is written.
DO $$
DECLARE n int; bad text;
BEGIN
  SELECT count(*) INTO n FROM _ca_0554_plan;
  IF n <> 2 THEN RAISE EXCEPTION 'CA_0554 P1: plan has % rows, expected 2', n; END IF;

  -- P1: every pinned office is the MO seat the plan names, and none is flagged vacant.
  SELECT count(*) INTO n
    FROM _ca_0554_plan pl
    JOIN essentials.offices o ON o.id = pl.office_id AND upper(o.representing_state) = 'MO' AND o.title = pl.title
         AND NOT o.is_vacant AND o.vacant_since IS NULL
    JOIN essentials.districts dd ON dd.id = o.district_id AND dd.district_type = pl.district_type AND dd.label = pl.label;
  IF n <> 2 THEN RAISE EXCEPTION 'CA_0554 P1: only % of 2 offices are the unflagged MO seats the plan names', n; END IF;

  -- P2: each outgoing term is open, held by the outgoing member, with the start the header records, and is the
  -- office's only term (so nobody has re-seated or vacated it since the snapshot).
  SELECT count(*) INTO n FROM _ca_0554_plan pl JOIN essentials.office_terms ot ON ot.id = pl.old_term_id
   WHERE ot.office_id = pl.office_id AND ot.politician_id = pl.old_pid AND ot.term_end IS NULL AND ot.how_ended IS NULL
     AND ot.term_start = pl.old_start AND ot.start_precision = 'day'
     AND (SELECT count(*) FROM essentials.office_terms o2t WHERE o2t.office_id = pl.office_id) = 1;
  IF n <> 2 THEN
    SELECT string_agg(pl.seat || ' ' || pl.old_name, ', ') INTO bad FROM _ca_0554_plan pl
     WHERE NOT EXISTS (SELECT 1 FROM essentials.office_terms ot WHERE ot.id = pl.old_term_id AND ot.office_id = pl.office_id
                         AND ot.politician_id = pl.old_pid AND ot.term_end IS NULL AND ot.term_start = pl.old_start);
    RAISE EXCEPTION 'CA_0554 P2: only % of 2 outgoing terms match the header (seat, member, open, start; or another term on the office): %', n, coalesce(bad, '(each term matches; another term exists on its office)');
  END IF;

  -- P3: the outgoing members hold no other term anywhere (the header's "other offices: none").
  SELECT count(*) INTO n FROM essentials.office_terms ot JOIN _ca_0554_plan pl ON pl.old_pid = ot.politician_id
   WHERE ot.id <> pl.old_term_id;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0554 P3: the outgoing members hold % other office_terms rows; read them before vacating', n; END IF;

  -- P4: before, Senate 33 of 34 held (S10 vacant) and House 155 of 163 held (eight vacant), as read 2026-12-06.
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'MO' AND dd.district_type = 'STATE_UPPER' AND och.politician_id IS NOT NULL;
  IF n <> 33 THEN RAISE EXCEPTION 'CA_0554 P4: MO Senate has % held seats before, expected 33', n; END IF;
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'MO' AND dd.district_type = 'STATE_LOWER' AND och.politician_id IS NOT NULL;
  IF n <> 155 THEN RAISE EXCEPTION 'CA_0554 P4: MO House has % held seats before, expected 155', n; END IF;
END $$;

-- Everyone whose office_terms this file writes: the two outgoing members.
CREATE TEMP TABLE _ca_0554_people ON COMMIT DROP AS
SELECT old_pid AS politician_id FROM _ca_0554_plan;

-- @incumbency-decision: gated — closes 2 MO legislative terms (O'Laughlin 2026-11-30, Knight by 2026-12-04), both after election day 2026-11-03, and opens none; the guard checks every race row of the two in the last year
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
   AND rc.politician_id IN (SELECT politician_id FROM _ca_0554_people);

-- Close each term on its last day served and flag the seat vacant from the first empty day.
SELECT pl.seat, essentials.vacate_office(pl.office_id, pl.first_empty, pl.src, pl.how_ended)
  FROM _ca_0554_plan pl ORDER BY pl.seat;

DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM _ca_0554_people;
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
DECLARE n int; bad text; dr record; b record;
BEGIN
  -- V1: every plan office has no current holder, is flagged vacant, from the planned first empty day.
  SELECT count(*) INTO n FROM _ca_0554_plan pl JOIN essentials.offices o ON o.id = pl.office_id
   WHERE o.is_vacant AND o.vacant_since = pl.first_empty
     AND NOT EXISTS (SELECT 1 FROM essentials.office_current_holder och WHERE och.office_id = pl.office_id AND och.politician_id IS NOT NULL);
  IF n <> 2 THEN
    SELECT string_agg(pl.seat, ', ') INTO bad FROM _ca_0554_plan pl JOIN essentials.offices o ON o.id = pl.office_id
     WHERE NOT (o.is_vacant AND o.vacant_since = pl.first_empty)
        OR EXISTS (SELECT 1 FROM essentials.office_current_holder och WHERE och.office_id = pl.office_id AND och.politician_id IS NOT NULL);
    RAISE EXCEPTION 'CA_0554 V1: only % of 2 offices are empty and flagged vacant from their planned day (wrong: %)', n, bad;
  END IF;

  -- V2: every outgoing term ends the day before its first empty day, with its planned how_ended and the slot in its
  -- source; its start is untouched; it is still the office's only term (nothing was seated).
  SELECT count(*) INTO n FROM _ca_0554_plan pl JOIN essentials.office_terms ot ON ot.id = pl.old_term_id
   WHERE ot.term_end = pl.first_empty - 1 AND ot.how_ended = pl.how_ended AND ot.term_start = pl.old_start
     AND ot.source LIKE '%| vacated: %CA_0554'
     AND (SELECT count(*) FROM essentials.office_terms o2t WHERE o2t.office_id = pl.office_id) = 1;
  IF n <> 2 THEN RAISE EXCEPTION 'CA_0554 V2: only % of 2 outgoing terms end on their planned day with their planned reason', n; END IF;

  -- V3: the chambers after: Senate 32 and House 154 held, and nobody holds two seats in them.
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'MO' AND dd.district_type = 'STATE_UPPER' AND och.politician_id IS NOT NULL;
  IF n <> 32 THEN RAISE EXCEPTION 'CA_0554 V3: MO Senate has % held seats after, expected 32', n; END IF;
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'MO' AND dd.district_type = 'STATE_LOWER' AND och.politician_id IS NOT NULL;
  IF n <> 154 THEN RAISE EXCEPTION 'CA_0554 V3: MO House has % held seats after, expected 154', n; END IF;
  SELECT count(DISTINCT och.politician_id) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'MO' AND dd.district_type IN ('STATE_UPPER', 'STATE_LOWER');
  IF n <> 186 THEN RAISE EXCEPTION 'CA_0554 V3: % distinct people hold the 186 held MO seats: someone holds two', n; END IF;

  -- V4: no outgoing member holds any current office.
  SELECT count(*) INTO n FROM _ca_0554_plan pl JOIN essentials.office_current_holder och ON och.politician_id = pl.old_pid;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0554 V4: % outgoing members still hold a current office', n; END IF;

  -- V5: drift unchanged in all three parts (a closed term is still a term row, so no office joins offices_missing_terms).
  SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged INTO dr
    FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;
  SELECT * INTO b FROM _ca_0554_drift;
  IF dr.unflagged <> b.unflagged OR dr.flagged <> b.flagged OR dr.total <> b.total THEN
    RAISE EXCEPTION 'CA_0554 V5: drift % / % / % -> % / % / % (expected unchanged)', b.total, b.flagged, b.unflagged, dr.total, dr.flagged, dr.unflagged;
  END IF;

  RAISE NOTICE 'CA_0554: 2 MO seats vacated (Senate 18, House 142); Senate 32/34 + House 154/163 held; drift unchanged at % / % / %', dr.total, dr.flagged, dr.unflagged;
END $$;

COMMIT;
