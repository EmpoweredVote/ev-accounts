-- CA_0552 — Mississippi: vacate the 4 legislative seats our seating still shows held by members who have left
-- (Senate 33 Jeff Tate, Senate 34 Juan Barnett, House 70 Bo Brown, House 77 Price Wallace). No successor sits in any of
-- the four yet, so each seat is closed and flagged vacant; nobody is seated.
--
-- Task 2.9 of the bill-history build-out (.planning/todos/2026-12-05-bill-history-26-p2-9-reseat-stale-legislators.md).
-- The 2.2 service-history check (CA_0478, backend/data/legislative-service/2026-12-05-MS-check.json) found these four
-- members OFF-ROSTER: the Legislature's 2026 member gallery shows no member for any of the four seats.
-- Slot CA_0552 reserved via `npm run steward --prefix backend -- slot CA` (author: Chris Andrews). Pure DML.
-- ✅ APPLIED to prod 2026-12-06 (approval: Chris Andrews, all dates as proposed) with scripts/apply-migration-file.mjs; every gate passed; drift 268 / 33 / 235.
--
-- ─── WHO SITS: THE LEGISLATURE'S OWN ROSTER, RE-READ 2026-12-06 ──────────────────────────────────────────────────
--   www.legislature.ms.gov/member/?fiscalyear=26&chamber=H and &chamber=S (the 2026 session gallery; the reader
--   pages_ms in backend/scripts/legislative-service-check-years.py), fresh cache, read 2026-12-06: 120 House cards and
--   51 Senate seat cards (plus the President of the Senate). Missing: House 70 and 77, Senate 33 and 34. Every other
--   seat of the 174 matches our holder on surname AND given name (3 suffix/nickname spellings of the same people:
--   H8 Lamar, H28 Harris, H97 Mims). So today's stale list equals CA_0478's list seat for seat.
--   🔴 The fiscalyear=27 gallery (July 2026 to June 2027) still prints all four, Wallace and Brown included, who died in
--   June 2026 (the Governor's writs below). It is stale and is not used. The member files
--   (billstatus.ls.state.ms.us/members/{senate/tate,senate/barnett,house/brown,house/wallace}.xml) still read
--   "<STRETCH>...-present"; they are stale too. The 2026 gallery is the only Legislature roster that reflects the
--   departures. The Legislature prints no departure date for any of the four (not in session since the 2026 regular
--   session; no journal or member page names one).
--
-- ─── EACH SEAT: WHAT THE DATE IS A DATE OF, AND THE SECOND SOURCE ────────────────────────────────────────────────
--   vacant_since is the first EMPTY day (departure + 1); vacate_office(office, first_empty_day) writes
--   term_end = first_empty_day - 1, the last day served.
--   House 77, Price Wallace: died 2026-06-03. Source: Governor Tate Reeves, Writ of Election to the Election
--     Commissioners of Rankin and Simpson Counties, 2026-06-24 (mcusercontent.com/.../Writs_of_Election_for_Districts_
--     77_and_70.pdf, linked from governorreeves.ms.gov/governor-tate-reeves-sets-two-special-elections/, read as an
--     image 2026-12-06): "A vacancy exists in District 77 of the Mississippi House of Representatives due to the death
--     of James Price Wallace on June 3, 2026." Second source: Mississippi Free Press (governor sets House special
--     elections after two representatives die): "his unexpected death on June 3". term_end 2026-06-03 'died',
--     vacant_since 2026-06-04.
--   House 70, Bo Brown: died 2026-06-08. Source: the same writ (Hinds County): "due to the death of William R. ("Bo")
--     Brown on June 8, 2026." Second source: Mississippi Free Press, same article: "Brown, a Democrat who died on
--     June 8". term_end 2026-06-08 'died', vacant_since 2026-06-09.
--     Both special elections were held 2026-11-03 with a runoff 2026-12-01 (the writs). News reports Melissa Sullivan
--     won the House 77 runoff and House 70 too close to call on 2026-12-02; neither winner is on the Legislature's
--     roster, so both seats stay vacant here. Seat them when the Legislature lists them.
--   Senate 34, Juan Barnett: resigned effective immediately, announced by Lt. Gov. Delbert Hosemann on Monday
--     2026-08-31. Source: WLBT/WLOX, "Mississippi senator resigns effective immediately", published 2026-09-01 7:02 AM:
--     "A Mississippi state senator has resigned effective immediately, according to Lt. Governor Delbert Hosemann, who
--     made the announcement on Monday. Senator Juan Barnett submitted his resignation". Second sources: Mississippi Free
--     Press 2026-09-29 and Magnolia Tribune / SuperTalk 2026-09-28 (Governor sets the District 34 special election for
--     2026-12-22, runoff 2027-01-19); WDAM 2026-09-29: "the late-August resignation". Open States @dc7154ac also ends
--     him 2026-08-31. (Magnolia Tribune says "earlier this month" in a September article; the dated WLBT report of the
--     presiding officer's announcement is used.) No Legislature date exists. term_end 2026-08-31 'resigned',
--     vacant_since 2026-09-01.
--   Senate 33, Jeff Tate: left the Senate to become Lauderdale County Circuit Clerk. 🔴 NO DATE IS PUBLISHED: MONTH
--     PRECISION. He won the 2026-11-03 special election for circuit clerk as "State Sen. Jeff Tate" (WTOK, 2026-11-03
--     10:20 PM); WTOK 2026-11-05 reports State Rep. Billy Adam Calvert's candidacy for Senate District 33; WTOK
--     2026-11-22: "It's now been over a week since former state senator Jeff Tate took office as Lauderdale County's
--     new circuit clerk." So he left between 2026-11-04 and 2026-11-14. No resignation letter, oath date or writ for
--     Senate 33 was found (Governor's newsroom, Lt. Governor's news, county site, WTOK sitemaps 2026-11-05..30, all read
--     2026-12-06). term_end is written as 2026-11-14, the latest day the sources allow, how_ended 'unknown' (whether he
--     resigned or the seat was vacated by his taking the county office is not published); vacant_since 2026-11-15.
--     office_terms has no end-precision column, so the precision ('month: November 2026') is in the term's source.
--     ⚠ Judgment call for the desk: the day is a bound, not a fact.
--
-- ─── CHECKED, NOT CHANGED ───────────────────────────────────────────────────────────────────────────────────────
--   No incoming members, so no namesake search was needed for a successor and no chamber-mover exists.
--   Other offices of the four in our data: none. Every office_terms row of the four politicians is their one MS seat
--   (positive control: the same query returns Andy Barr's three terms). Tate's new office (Lauderdale County Circuit
--   Clerk) is not in our data (the two MS 'Circuit Clerk' offices are other counties); adding it is out of scope.
--   No race_candidates row for the four, and no race on any of the four offices from 2026 (so the incumbency guard's
--   scope is empty; it runs anyway).
--   No open PR and no migration on master names any of the four offices, terms or people, except CA_0474 (a LegiScan id
--   for Tate; not a seat). P1-P3 pin the seats as read.
--   politicians.is_active is left true for all four (as every 2.9 state has done for outgoing members).
--
-- ─── WHAT THIS FILE OVERWRITES (prior values, read 2026-12-06) ───────────────────────────────────────────────────
--   offices: all four is_vacant false, vacant_since NULL; none is in offices_missing_terms.
--   upper-33  office 7bfae6b8-3dd1-404a-bcfa-e3302f33405f  term 64dbe5d7-d2d9-4345-acf6-6606195d82f1  Jeff Tate     (6dc6d0e9-e26e-4376-b15e-ea831745f065)
--   upper-34  office 849d0464-04b3-407b-b8fc-6cfeab562b82  term 3b698f17-197b-425b-8850-e20bcac041d4  Juan Barnett  (f54fcea9-0805-4d0f-af21-9e41ed7a9457)
--   lower-70  office 7df06c10-12c4-4025-891b-1d03f8454d41  term 51ddb77f-2728-4bf5-bc73-c296babcdfaf  Bo Brown      (6f48d12a-06d5-41f7-ac6f-a2f8155c67cc)
--   lower-77  office f39fc60e-cdad-4a2a-88df-e118d913533f  term 5ef8d4cd-a819-496e-8b16-c8edaa36ea1b  Price Wallace (67753258-80d1-4dbf-8f00-519caccc21a9)
--   Each term: term_start NULL, start_precision 'unknown', term_end NULL, how_ended NULL, how_started NULL, and the same
--   source, verbatim: 'Mississippi Legislature member pages, https://billstatus.ls.state.ms.us/members/ — each seat
--   read from the member’s OWN page, whose <DISTRICT> element is the only place the Legislature publishes a seat number
--   (the roster list documents carry names only). Read 2026-09-28. The list documents ss_membs.xml and hr_membs.xml
--   were last modified 2025-07-01 and 2025-10-14, BOTH BEFORE the court-ordered special elections of 2025-11-04, so
--   their membership and their vacancy markers are stale; eight seats were resolved from the members’ own pages
--   instead, each requiring both that the list holder’s page predates the specials and that Open States names a
--   different surname there and that person nowhere in the chamber. (MS-2)'.
--   vacate_office() sets term_end and how_ended and appends ' | vacated: <plan source>' (each plan source ends
--   'CA_0552'); it sets is_vacant true and vacant_since.
--
-- ROLLBACK: on the four terms set term_end NULL, how_ended NULL and strip the ' | vacated: …CA_0552' suffix from source;
--   on the four offices set is_vacant false, vacant_since NULL.
-- IDEMPOTENT: vacate_office is a no-op on a re-run; but P2 refuses a re-run (the terms are no longer open), by design.
--
-- CONTROLS
--   * Seat counts: Senate 52 and House 122 held before; 50 and 120 after; distinct people = held seats after.
--   * Every seat checked by hand on the Legislature's 2026 gallery (no card for S33, S34, H70, H77; H33 and H34 cards
--     present as the grep's positive control).
--   * Drift (offices_missing_terms): unchanged in all three parts (a closed term still counts as a term row).
--   * Controls, each a rolled-back dry run with one tamper that fails on its own gate's message: listed in the PR.

BEGIN;

CREATE TEMP TABLE _ca_0552_plan (seat text, office_id uuid, district_type text, label text, title text, old_term_id uuid,
  old_pid uuid, old_name text, first_empty date, how_ended text, src text) ON COMMIT DROP;
INSERT INTO _ca_0552_plan VALUES
  ('upper-33', '7bfae6b8-3dd1-404a-bcfa-e3302f33405f'::uuid, 'STATE_UPPER', 'State Senate District 33', 'Senator',
   '64dbe5d7-d2d9-4345-acf6-6606195d82f1'::uuid, '6dc6d0e9-e26e-4376-b15e-ea831745f065'::uuid, 'Jeff Tate', DATE '2026-11-15', 'unknown',
   'Mississippi Legislature 2026 member gallery www.legislature.ms.gov/member/?fiscalyear=26&chamber=S, read 2026-12-06: no member for Senate District 33. Tate left the Senate to become Lauderdale County Circuit Clerk; no departure date is published (month precision: November 2026). He won the 2026-11-03 circuit clerk special election as "State Sen. Jeff Tate" (WTOK 2026-11-03); WTOK 2026-11-22: "It''s now been over a week since former state senator Jeff Tate took office as Lauderdale County''s new circuit clerk." Last day written as 2026-11-14, the latest the sources allow. CA_0552'),
  ('upper-34', '849d0464-04b3-407b-b8fc-6cfeab562b82'::uuid, 'STATE_UPPER', 'State Senate District 34', 'Senator',
   '3b698f17-197b-425b-8850-e20bcac041d4'::uuid, 'f54fcea9-0805-4d0f-af21-9e41ed7a9457'::uuid, 'Juan Barnett', DATE '2026-09-01', 'resigned',
   'Mississippi Legislature 2026 member gallery www.legislature.ms.gov/member/?fiscalyear=26&chamber=S, read 2026-12-06: no member for Senate District 34. Barnett resigned effective immediately, announced by Lt. Gov. Delbert Hosemann on Monday 2026-08-31 (WLBT, "Mississippi senator resigns effective immediately", 2026-09-01); Governor set the special election for 2026-12-22 (Mississippi Free Press 2026-09-29; Magnolia Tribune 2026-09-28). The Legislature prints no date. CA_0552'),
  ('lower-70', '7df06c10-12c4-4025-891b-1d03f8454d41'::uuid, 'STATE_LOWER', 'State House District 70', 'Representative',
   '51ddb77f-2728-4bf5-bc73-c296babcdfaf'::uuid, '6f48d12a-06d5-41f7-ac6f-a2f8155c67cc'::uuid, 'Bo Brown', DATE '2026-06-09', 'died',
   'Mississippi Legislature 2026 member gallery www.legislature.ms.gov/member/?fiscalyear=26&chamber=H, read 2026-12-06: no member for House District 70. Governor Tate Reeves, Writ of Election (Hinds County), 2026-06-24: "A vacancy exists in District 70 of the Mississippi House of Representatives due to the death of William R. ("Bo") Brown on June 8, 2026." Mississippi Free Press: "died on June 8". Special election 2026-11-03, runoff 2026-12-01; no winner on the Legislature''s roster yet. CA_0552'),
  ('lower-77', 'f39fc60e-cdad-4a2a-88df-e118d913533f'::uuid, 'STATE_LOWER', 'State House District 77', 'Representative',
   '5ef8d4cd-a819-496e-8b16-c8edaa36ea1b'::uuid, '67753258-80d1-4dbf-8f00-519caccc21a9'::uuid, 'Price Wallace', DATE '2026-06-04', 'died',
   'Mississippi Legislature 2026 member gallery www.legislature.ms.gov/member/?fiscalyear=26&chamber=H, read 2026-12-06: no member for House District 77. Governor Tate Reeves, Writ of Election (Rankin and Simpson Counties), 2026-06-24: "A vacancy exists in District 77 of the Mississippi House of Representatives due to the death of James Price Wallace on June 3, 2026." Mississippi Free Press: "his unexpected death on June 3". Special election 2026-11-03, runoff 2026-12-01; no winner on the Legislature''s roster yet. CA_0552');

CREATE TEMP TABLE _ca_0552_drift ON COMMIT DROP AS
SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged
  FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;

-- P1-P4: the world is what the header says, before anything is written.
DO $$
DECLARE n int; bad text;
BEGIN
  SELECT count(*) INTO n FROM _ca_0552_plan;
  IF n <> 4 THEN RAISE EXCEPTION 'CA_0552 P1: plan has % rows, expected 4', n; END IF;

  -- P1: every pinned office is the MS seat the plan names, and none is flagged vacant.
  SELECT count(*) INTO n
    FROM _ca_0552_plan pl
    JOIN essentials.offices o ON o.id = pl.office_id AND upper(o.representing_state) = 'MS' AND o.title = pl.title
         AND NOT o.is_vacant AND o.vacant_since IS NULL
    JOIN essentials.districts dd ON dd.id = o.district_id AND dd.district_type = pl.district_type AND dd.label = pl.label;
  IF n <> 4 THEN RAISE EXCEPTION 'CA_0552 P1: only % of 4 offices are the unflagged MS seats the plan names', n; END IF;

  -- P2: each outgoing term is open, held by the outgoing member, start unknown as the header records, and is the
  -- office's only term (so nobody has re-seated or vacated it since the snapshot).
  SELECT count(*) INTO n FROM _ca_0552_plan pl JOIN essentials.office_terms ot ON ot.id = pl.old_term_id
   WHERE ot.office_id = pl.office_id AND ot.politician_id = pl.old_pid AND ot.term_end IS NULL AND ot.how_ended IS NULL
     AND ot.term_start IS NULL AND ot.start_precision = 'unknown'
     AND (SELECT count(*) FROM essentials.office_terms o2t WHERE o2t.office_id = pl.office_id) = 1;
  IF n <> 4 THEN
    SELECT string_agg(pl.seat || ' ' || pl.old_name, ', ') INTO bad FROM _ca_0552_plan pl
     WHERE NOT EXISTS (SELECT 1 FROM essentials.office_terms ot WHERE ot.id = pl.old_term_id AND ot.office_id = pl.office_id
                         AND ot.politician_id = pl.old_pid AND ot.term_end IS NULL AND ot.term_start IS NULL);
    RAISE EXCEPTION 'CA_0552 P2: only % of 4 outgoing terms match the header (seat, member, open, start; or another term on the office): %', n, coalesce(bad, '(each term matches; another term exists on its office)');
  END IF;

  -- P3: the outgoing members hold no other term anywhere (the header's "other offices: none").
  SELECT count(*) INTO n FROM essentials.office_terms ot JOIN _ca_0552_plan pl ON pl.old_pid = ot.politician_id
   WHERE ot.id <> pl.old_term_id;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0552 P3: the outgoing members hold % other office_terms rows; read them before vacating', n; END IF;

  -- P4: before, both chambers are fully held.
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'MS' AND dd.district_type = 'STATE_UPPER' AND och.politician_id IS NOT NULL;
  IF n <> 52 THEN RAISE EXCEPTION 'CA_0552 P4: MS Senate has % held seats before, expected 52', n; END IF;
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'MS' AND dd.district_type = 'STATE_LOWER' AND och.politician_id IS NOT NULL;
  IF n <> 122 THEN RAISE EXCEPTION 'CA_0552 P4: MS House has % held seats before, expected 122', n; END IF;
END $$;

-- Everyone whose office_terms this file writes: the four outgoing members.
CREATE TEMP TABLE _ca_0552_people ON COMMIT DROP AS
SELECT old_pid AS politician_id FROM _ca_0552_plan;

-- @incumbency-decision: gated — closes 4 MS legislative terms (deaths 2026-06-03/08, resignation 2026-08-31, Tate by 2026-11-14) and opens none; none of the four has a race row, and the guard checks none in scope changes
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
   AND rc.politician_id IN (SELECT politician_id FROM _ca_0552_people);

-- Close each term on its last day served and flag the seat vacant from the first empty day.
SELECT pl.seat, essentials.vacate_office(pl.office_id, pl.first_empty, pl.src, pl.how_ended)
  FROM _ca_0552_plan pl ORDER BY pl.seat;

DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM _ca_0552_people;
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
  SELECT count(*) INTO n FROM _ca_0552_plan pl JOIN essentials.offices o ON o.id = pl.office_id
   WHERE o.is_vacant AND o.vacant_since = pl.first_empty
     AND NOT EXISTS (SELECT 1 FROM essentials.office_current_holder och WHERE och.office_id = pl.office_id AND och.politician_id IS NOT NULL);
  IF n <> 4 THEN
    SELECT string_agg(pl.seat, ', ') INTO bad FROM _ca_0552_plan pl JOIN essentials.offices o ON o.id = pl.office_id
     WHERE NOT (o.is_vacant AND o.vacant_since = pl.first_empty)
        OR EXISTS (SELECT 1 FROM essentials.office_current_holder och WHERE och.office_id = pl.office_id AND och.politician_id IS NOT NULL);
    RAISE EXCEPTION 'CA_0552 V1: only % of 4 offices are empty and flagged vacant from their planned day (wrong: %)', n, bad;
  END IF;

  -- V2: every outgoing term ends the day before its first empty day, with its planned how_ended and the slot in its
  -- source; it is still the office's only term (nothing was seated).
  SELECT count(*) INTO n FROM _ca_0552_plan pl JOIN essentials.office_terms ot ON ot.id = pl.old_term_id
   WHERE ot.term_end = pl.first_empty - 1 AND ot.how_ended = pl.how_ended AND ot.term_start IS NULL
     AND ot.source LIKE '%| vacated: %CA_0552'
     AND (SELECT count(*) FROM essentials.office_terms o2t WHERE o2t.office_id = pl.office_id) = 1;
  IF n <> 4 THEN RAISE EXCEPTION 'CA_0552 V2: only % of 4 outgoing terms end on their planned day with their planned reason', n; END IF;

  -- V3: the chambers after: Senate 50 and House 120 held, and nobody holds two seats in them.
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'MS' AND dd.district_type = 'STATE_UPPER' AND och.politician_id IS NOT NULL;
  IF n <> 50 THEN RAISE EXCEPTION 'CA_0552 V3: MS Senate has % held seats after, expected 50', n; END IF;
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'MS' AND dd.district_type = 'STATE_LOWER' AND och.politician_id IS NOT NULL;
  IF n <> 120 THEN RAISE EXCEPTION 'CA_0552 V3: MS House has % held seats after, expected 120', n; END IF;
  SELECT count(DISTINCT och.politician_id) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'MS' AND dd.district_type IN ('STATE_UPPER', 'STATE_LOWER');
  IF n <> 170 THEN RAISE EXCEPTION 'CA_0552 V3: % distinct people hold the 170 held MS seats: someone holds two', n; END IF;

  -- V4: no outgoing member holds any current office.
  SELECT count(*) INTO n FROM _ca_0552_plan pl JOIN essentials.office_current_holder och ON och.politician_id = pl.old_pid;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0552 V4: % outgoing members still hold a current office', n; END IF;

  -- V5: drift unchanged in all three parts (a closed term is still a term row, so no office joins offices_missing_terms).
  SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged INTO dr
    FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;
  SELECT * INTO b FROM _ca_0552_drift;
  IF dr.unflagged <> b.unflagged OR dr.flagged <> b.flagged OR dr.total <> b.total THEN
    RAISE EXCEPTION 'CA_0552 V5: drift % / % / % -> % / % / % (expected unchanged)', b.total, b.flagged, b.unflagged, dr.total, dr.flagged, dr.unflagged;
  END IF;

  RAISE NOTICE 'CA_0552: 4 MS seats vacated (Senate 33, 34; House 70, 77); Senate 50/52 + House 120/122 held; drift unchanged at % / % / %', dr.total, dr.flagged, dr.unflagged;
END $$;

COMMIT;
