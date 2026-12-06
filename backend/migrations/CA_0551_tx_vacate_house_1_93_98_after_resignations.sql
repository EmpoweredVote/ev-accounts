-- CA_0551 — Texas: vacate House 1, 93 and 98. All three members resigned before their terms ran out, and the
-- Texas House lists all three seats with no member. Our seating still showed the members who left.
--
-- Task 2.9 of the bill-history build-out (.planning/todos/2026-12-05-bill-history-26-p2-9-reseat-stale-legislators.md).
-- The 2.2 service-history check (CA_0485) found these three Texas members OFF-ROSTER: Gary VanDeaver (House 1),
-- Nate Schatzline (House 93), Giovanni Capriglione (House 98). No successor sits in any of the three seats, so each is
-- vacated (essentials.vacate_office), not re-seated.
--
-- THE DATES ARE THE LEGISLATURE'S
--   The Texas Legislative Reference Library (the Legislature's library) prints each member's terms of service and footnotes
--   the resignation letter. Its range ends on the member's last day, the same reading as 1712_tx_sd22_birdwell_vacancy.sql
--   (Birdwell, Senate 22: range "Jan 10, 2023 - May 26, 2026", term_end 2026-05-26, vacant_since 2026-05-27).
--   vacate_office takes the FIRST VACANT day (last day + 1) and writes term_end = last day itself.
--   * House 1, VanDeaver (memberID=5767): "Jan 14, 2025 - Sep 21, 2026"; footnote "Gary VanDeaver resignation letter dated
--     9/17/2026, effective 9/21/2026." Last day 2026-09-21; vacant from 2026-09-22.
--   * House 93, Schatzline (memberID=5895): "Jan 14, 2025 - Jul 3, 2026"; footnote "Nate Schatzline, letter to Governor Greg
--     Abbott, resigning the position of Texas State Representative, District 93, effective July 3, 2026." Last day
--     2026-07-03; vacant from 2026-07-04.
--     ⚠ Open States ends his House role on 2026-07-29 (CA_0485 header). The Legislature's own date (July 3, from the
--     letter) is used; Open States' later date is not a date the Legislature prints.
--   * House 98, Capriglione (memberID=5750): "Jan 14, 2025 - Nov 19, 2026"; footnote "Giovanni Capriglione resignation
--     letter dated 11/13/2026, effective 11/19/2026 at 5:00 p.m." He served part of 11/19, so it is his last day; vacant
--     from 2026-11-20.
--   ⚠ "effective <date>" is read as the last day served, because the Library's own service range ends on that date (and
--   Capriglione's "at 5:00 p.m." can only mean he still held the seat that day). If the desk reads it as the first vacant
--   day instead, every date here moves one day earlier.
--   how_ended is 'resigned' for all three.
--
-- WHO SITS — SOURCES, READ 2026-12-06 (fresh fetch, no cache reused)
--   House: house.texas.gov/members (the page embeds all 150 seats as JSON; a vacant seat is "District N", active 0).
--   Senate: senate.texas.gov/members.php (a vacant seat shows "Constituent Services*"). These are the lists the 2.2 reader
--   (pages_tx in backend/scripts/legislative-service-check-years.py) reads. Every one of the 181 seats was compared with our
--   holder on surname AND given name (with nicknames): 174 agree; 3 differ only in how the name is written and are the same
--   members (House 41 "R.D. 'Bobby' Guerra" = our Robert Guerra, House 43 "J. M. Lozano" = our Jose Manuel Lozano, House 136
--   "John H. Bucy lll" = our John Bucy III; each was matched by Open States id in CA_0485 and the Library shows each
--   serving to 2027-01-12); Senate 22 is empty on both sides (Birdwell; vacated by 1712, untouched here, pinned by V7);
--   and 3 are empty on the House list and held in ours: exactly CA_0485's three OFF-ROSTER rows, seat for seat.
--   Each seat's own House page names no member: house.texas.gov/members/<code> is titled "Rep. District 1" (code 2540),
--   "Rep. District 93" (4355), "Rep. District 98" (2345). Control: a held seat's page (4670) is titled "Rep. Money, Brent".
--
-- SECOND SOURCE FOR EACH VACANCY (not the Legislature)
--   * House 1: Texas Association of School Boards press release, 2026-09-22, "TASB Board of Directors Names Gary VanDeaver as
--     Executive Director": he "recently stepped down from his legislative seat"; starts at TASB on Oct. 1.
--   * House 93: FOX 4 Dallas-Fort Worth, 2026-12-04, "Democrat who won Texas House District 93 ruled ineligible to serve over
--     past felony conviction": Ericka Lomick won the 2026-11-03 special election for the rest of Schatzline's term (the
--     Governor's proclamation of 8/20/2026, footnoted on the Library page), and the Secretary of State ruled her ineligible on
--     2026-12-04 after the Texas Supreme Court upheld his power to do so. Nobody has taken the seat. CBS News Texas
--     (Nov. 2026) reports the same dispute. ⚠ Whether the seat is filled before January is open; re-read the House list then.
--   * House 98: Houston Chronicle, 2026-11-16, "Scandal-plagued Texas lawmaker quits 54 days early for data center work": in a
--     letter to voters on Nov. 13 he said he would be "quitting officially on November 19".
--
-- THE SEATS
--   lower-1   office d972db9a-dbb4-4edc-a18b-261b0131a359  Gary VanDeaver        LRL 5767  last day 2026-09-21  vacant from 2026-09-22
--   lower-93  office 74bf4cbe-d104-40a7-a287-0701d6387bfd  Nate Schatzline       LRL 5895  last day 2026-07-03  vacant from 2026-07-04
--   lower-98  office 4b024f4f-18fe-4dbe-b4fc-76fad118cf3c  Giovanni Capriglione  LRL 5750  last day 2026-11-19  vacant from 2026-11-20
--
-- OTHER CHECKS (2026-12-06)
--   * None of the three holds any other office in our data, current or past: each has exactly one office_terms row, the plan
--     seat (control: the same query on PA's Tom Jones returns his two terms, House 98 and Senate 36).
--   * None of the three has a race_candidates row, so the incumbency guard's scope is empty (the plan is not: 3 people).
--   * No open PR and no migration on master writes any of the three offices or terms (grep of migrations/ and of the diffs of
--     the 5 open PRs). P2 refuses if any term was changed or added since the read.
--   * No incoming people: no namesake question arises.
--   * The 2027 winners of these seats take office 2027-01-12 (the 90th Legislature); that is a later re-seat, not this file.
--
-- WHAT THIS FILE OVERWRITES (each read 2026-12-06)
--   lower-1   term 92f9083c-e0bb-44e6-94e3-269bc0a24056  Gary VanDeaver        term_start NULL (unknown), term_end NULL, how_ended NULL,
--             source 'backfill from essentials.offices.politician_id (ADR 0002 phase 2, migration 1459)';
--             office d972db9a-dbb4-4edc-a18b-261b0131a359: is_vacant false, vacant_since NULL
--   lower-93  term 3d6539cd-29fe-4da6-933c-459df3d5cd27  Nate Schatzline       term_start NULL (unknown), term_end NULL, how_ended NULL,
--             source 'backfill from essentials.offices.politician_id (ADR 0002 phase 2, migration 1459)';
--             office 74bf4cbe-d104-40a7-a287-0701d6387bfd: is_vacant false, vacant_since NULL
--   lower-98  term f4f839fa-ee3d-47dc-a51d-cbcf8a0f12cb  Giovanni Capriglione  term_start NULL (unknown), term_end NULL, how_ended NULL,
--             source 'backfill from essentials.offices.politician_id (ADR 0002 phase 2, migration 1459)';
--             office 4b024f4f-18fe-4dbe-b4fc-76fad118cf3c: is_vacant false, vacant_since NULL
--   Each term becomes term_end = last day, how_ended 'resigned', and vacate_office appends " | vacated: CA_0551: ..." to its
--   source, so `source LIKE '%| vacated: CA_0551:%'` finds every row this file closed. Each office becomes is_vacant true,
--   vacant_since = first vacant day. No row is inserted or deleted.
--
-- ROLLBACK: on the 3 terms whose source contains '| vacated: CA_0551:' set term_end NULL, how_ended NULL and strip the
--   ' | vacated: CA_0551: ...' suffix; on their 3 offices set is_vacant false, vacant_since NULL.
--
-- STATUS: APPLIED to prod 2026-12-06 (scripts/apply-migration-file.mjs): drift unchanged at 268 / 33 / 235. Re-compare the
--   same day (fresh fetch of both lists): 181/181 seats agree (174 by name, 3 written differently, 4 vacant on both sides).
--
-- CONTROLS
--   * Seat counts: before, Senate 30 of 31 held (22 vacant) and House 150 of 150; after, Senate 30 and House 147; 177 distinct
--     people after (nobody in two seats).
--   * Every seat changed here (all three) checked by hand on the Legislature's pages: House 1, 93 and 98, each on three pages read 2026-12-06:
--     the House list JSON (member_name "District 1" / "District 93" / "District 98", active 0), the seat's own page
--     (house.texas.gov/members/2540, /4355, /2345, titled "Rep. District N"), and the Library page of the member who left
--     (memberIDs 5767, 5895, 5750: service ends Sep 21, Jul 3, Nov 19, 2026, with the resignation footnote).
--   * Drift (offices_missing_terms): unchanged (the three offices keep their one term).
--   * Gate controls: each gate broken on purpose, one change per tamper, the tamper asserted present in the file, dry-run
--     (rolled back), and each failed on its OWN message (controls_tx.py, 2026-12-06):
--     P1 office title          plan title 'Senator' on House 1        -> "P1: only 2 of 3 offices are the unflagged TX seats"
--     P2 term already dated    House 93 term_start set 2025-01-14     -> "P2: only 2 of 3 outgoing terms match ... lower-93"
--     P2 member holds another  extra 1999 term for VanDeaver          -> "P2: only 2 of 3 outgoing terms match ... another term"
--     P3 Senate count          Senate 1 term closed first             -> "P3: TX Senate has 29 held seats before, expected 30"
--     P3 House count           House 2 term closed first              -> "P3: TX House has 149 held seats before, expected 150"
--     V1 still held            VanDeaver re-seated in House 1         -> "V1: 1 plan offices still have a current holder (lower-1)"
--     V2 how_ended             House 98 term set 'term_expired'       -> "V2: only 2 of 3 outgoing terms end on the planned last day"
--     V3 vacant_since          House 98 vacant_since 2026-11-19       -> "V3: only 2 of 3 plan offices are flagged vacant"
--     V4 Senate count          Senate 1 term closed after             -> "V4: TX Senate has 29 held seats after, expected 30"
--     V4 House count           House 2 term closed after              -> "V4: TX House has 146 held seats after, expected 147"
--     V4 two seats             House 3's member put in House 2        -> "V4: 176 distinct people hold the 177 held TX seats"
--     V5 outgoing elsewhere    VanDeaver seated in a CA office        -> "V5: 1 outgoing members still hold a current seat"
--     V6 drift                 a CA missing-terms office flagged      -> "V6: drift 268 / 33 / 235 -> 268 / 34 / 234"
--     V7 Senate 22             S22 vacant_since 2026-05-28            -> "V7: Senate 22 is not as 1712 left it"
--     incumbency guard         planted 2026-11-03 House 1 race row,   -> "incumbency guard: 1 race row(s) agreed ... contradict it now"
--                              VanDeaver is_incumbent true

BEGIN;

CREATE TEMP TABLE _ca_0551_plan (
  office_id uuid PRIMARY KEY, seat text, district_type text, label text, title text,
  old_term_id uuid NOT NULL, old_pid uuid NOT NULL, old_name text,
  last_day date NOT NULL, first_vacant date NOT NULL, how_ended text NOT NULL, src text NOT NULL,
  CHECK (first_vacant = last_day + 1)
) ON COMMIT DROP;
INSERT INTO _ca_0551_plan VALUES
  ('d972db9a-dbb4-4edc-a18b-261b0131a359'::uuid, 'lower-1', 'STATE_LOWER', 'TX House District 1', 'Representative', '92f9083c-e0bb-44e6-94e3-269bc0a24056'::uuid, '0f8b9952-c966-415a-bb5a-35a95430e80b'::uuid, 'Gary VanDeaver', DATE '2026-09-21', DATE '2026-09-22', 'resigned',
   'CA_0551: resigned; last day 2026-09-21, seat vacant from 2026-09-22. Texas Legislative Reference Library, lrl.texas.gov/legeLeaders/members/memberDisplay.cfm?memberID=5767, read 2026-12-06: Terms of Service "Jan 14, 2025 - Sep 21, 2026, House District 1", footnote "Gary VanDeaver resignation letter dated 9/17/2026, effective 9/21/2026." The Texas House lists the seat with no member: house.texas.gov/members (member_name "District 1", active 0) and house.texas.gov/members/2540 ("Rep. District 1"), read 2026-12-06. Second source: Texas Association of School Boards press release "TASB Board of Directors Names Gary VanDeaver as Executive Director", 2026-09-22 (www.tasb.org/news-insights/press-releases/tasb-names-gary-vandeaver-as-executive-director): he "recently stepped down from his legislative seat" and begins at TASB on Oct. 1.'),
  ('74bf4cbe-d104-40a7-a287-0701d6387bfd'::uuid, 'lower-93', 'STATE_LOWER', 'TX House District 93', 'Representative', '3d6539cd-29fe-4da6-933c-459df3d5cd27'::uuid, '14694bb4-489f-4223-9961-d899b51146a7'::uuid, 'Nate Schatzline', DATE '2026-07-03', DATE '2026-07-04', 'resigned',
   'CA_0551: resigned; last day 2026-07-03, seat vacant from 2026-07-04. Texas Legislative Reference Library, lrl.texas.gov/legeLeaders/members/memberDisplay.cfm?memberID=5895, read 2026-12-06: Terms of Service "Jan 14, 2025 - Jul 3, 2026, House District 93", footnote "Nate Schatzline, letter to Governor Greg Abbott, resigning the position of Texas State Representative, District 93, effective July 3, 2026." The Texas House lists the seat with no member: house.texas.gov/members (member_name "District 93", active 0) and house.texas.gov/members/4355 ("Rep. District 93"), read 2026-12-06. Second source: FOX 4 Dallas-Fort Worth, 2026-12-04, "Democrat who won Texas House District 93 ruled ineligible to serve over past felony conviction" (www.fox4news.com/news/texas-house-district-93-winner-ruled-ineligible-serve-over-past-felony-conviction): the Secretary of State ruled the 2026-11-03 special-election winner, Ericka Lomick, ineligible on 2026-12-04, so nobody has taken the seat. The LRL page also footnotes the Governor''s proclamation of 8/20/2026 ordering that special election "to serve out unexpired term of Nate Schatzline".'),
  ('4b024f4f-18fe-4dbe-b4fc-76fad118cf3c'::uuid, 'lower-98', 'STATE_LOWER', 'TX House District 98', 'Representative', 'f4f839fa-ee3d-47dc-a51d-cbcf8a0f12cb'::uuid, 'b652c0bb-1dc5-4043-8a2e-9e12ea034dc8'::uuid, 'Giovanni Capriglione', DATE '2026-11-19', DATE '2026-11-20', 'resigned',
   'CA_0551: resigned; last day 2026-11-19, seat vacant from 2026-11-20. Texas Legislative Reference Library, lrl.texas.gov/legeLeaders/members/memberDisplay.cfm?memberID=5750, read 2026-12-06: Terms of Service "Jan 14, 2025 - Nov 19, 2026, House District 98", footnote "Giovanni Capriglione resignation letter dated 11/13/2026, effective 11/19/2026 at 5:00 p.m." The Texas House lists the seat with no member: house.texas.gov/members (member_name "District 98", active 0) and house.texas.gov/members/2345 ("Rep. District 98"), read 2026-12-06. Second source: Houston Chronicle, 2026-11-16, "Scandal-plagued Texas lawmaker quits 54 days early for data center work" (www.chron.com/news/article/texas-rep-quits-early-data-centers-22533308.php): in a letter to voters on Nov. 13 he said he would be quitting officially on November 19.');

CREATE TEMP TABLE _ca_0551_drift ON COMMIT DROP AS
SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged
  FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;

-- P1-P3: the world is what the header says, before anything is written.
DO $$
DECLARE n int; bad text;
BEGIN
  SELECT count(*) INTO n FROM _ca_0551_plan;
  IF n <> 3 THEN RAISE EXCEPTION 'CA_0551 P1: plan has % rows, expected 3', n; END IF;

  -- P1: every pinned office is the seat the plan names, and none is flagged vacant yet.
  SELECT count(*) INTO n
    FROM _ca_0551_plan pl
    JOIN essentials.offices o ON o.id = pl.office_id AND upper(o.representing_state) = 'TX' AND o.title = pl.title
         AND NOT o.is_vacant AND o.vacant_since IS NULL
    JOIN essentials.districts dd ON dd.id = o.district_id AND dd.district_type = pl.district_type AND dd.label = pl.label;
  IF n <> 3 THEN RAISE EXCEPTION 'CA_0551 P1: only % of 3 offices are the unflagged TX seats the plan names', n; END IF;

  -- P2: each outgoing term is open, held by the outgoing member, undated (as the header records), and is the office's
  -- only term; the member holds no other term anywhere.
  SELECT count(*) INTO n FROM _ca_0551_plan pl JOIN essentials.office_terms ot ON ot.id = pl.old_term_id
   WHERE ot.office_id = pl.office_id AND ot.politician_id = pl.old_pid AND ot.term_end IS NULL AND ot.how_ended IS NULL
     AND ot.term_start IS NULL
     AND (SELECT count(*) FROM essentials.office_terms o2t WHERE o2t.office_id = pl.office_id) = 1
     AND (SELECT count(*) FROM essentials.office_terms mt WHERE mt.politician_id = pl.old_pid) = 1;
  IF n <> 3 THEN
    SELECT string_agg(pl.seat || ' ' || pl.old_name, ', ') INTO bad FROM _ca_0551_plan pl
     WHERE NOT EXISTS (SELECT 1 FROM essentials.office_terms ot WHERE ot.id = pl.old_term_id AND ot.office_id = pl.office_id
                         AND ot.politician_id = pl.old_pid AND ot.term_end IS NULL AND ot.term_start IS NULL);
    RAISE EXCEPTION 'CA_0551 P2: only % of 3 outgoing terms match the header (seat, member, open, undated; or another term on the office or the member): %', n, coalesce(bad, '(each term matches; another term exists)');
  END IF;

  -- P3: before, the Senate has 30 held seats (22 vacant) and the House all 150.
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'TX' AND dd.district_type = 'STATE_UPPER' AND och.politician_id IS NOT NULL;
  IF n <> 30 THEN RAISE EXCEPTION 'CA_0551 P3: TX Senate has % held seats before, expected 30', n; END IF;
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'TX' AND dd.district_type = 'STATE_LOWER' AND och.politician_id IS NOT NULL;
  IF n <> 150 THEN RAISE EXCEPTION 'CA_0551 P3: TX House has % held seats before, expected 150', n; END IF;
END $$;

-- Everyone whose office_terms this file writes: the three outgoing members.
CREATE TEMP TABLE _ca_0551_people ON COMMIT DROP AS
SELECT old_pid AS politician_id FROM _ca_0551_plan;

-- @incumbency-decision: gated — closes 3 TX House terms on the members' last days (2026-07-03, 2026-09-21, 2026-11-19) and flags the seats vacant; none of the three has a race row, and the guard checks no race row in scope changes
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
   AND rc.politician_id IN (SELECT politician_id FROM _ca_0551_people);

-- vacate_office closes the open term at first_vacant - 1 (= last_day), sets how_ended, appends ' | vacated: <src>'
-- to the term's source, and sets is_vacant / vacant_since on the office.
SELECT pl.seat, essentials.vacate_office(pl.office_id, pl.first_vacant, pl.src, pl.how_ended)
  FROM _ca_0551_plan pl ORDER BY pl.seat;

DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM _ca_0551_people;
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
DECLARE n int; bad text; dr record; b record;
BEGIN
  -- V1: no plan office has a current holder.
  SELECT count(och.politician_id) INTO n FROM _ca_0551_plan pl JOIN essentials.office_current_holder och ON och.office_id = pl.office_id;
  IF n <> 0 THEN
    SELECT string_agg(pl.seat, ', ') INTO bad FROM _ca_0551_plan pl JOIN essentials.office_current_holder och ON och.office_id = pl.office_id
     WHERE och.politician_id IS NOT NULL;
    RAISE EXCEPTION 'CA_0551 V1: % plan offices still have a current holder (%)', n, bad;
  END IF;

  -- V2: every outgoing term ends on the member's last day, 'resigned', with the slot in its source, and the office still
  -- holds exactly that one term.
  SELECT count(*) INTO n FROM _ca_0551_plan pl JOIN essentials.office_terms ot ON ot.id = pl.old_term_id
   WHERE ot.term_end = pl.last_day AND ot.how_ended = pl.how_ended AND ot.politician_id = pl.old_pid
     AND ot.source LIKE '%| vacated: CA_0551:%'
     AND (SELECT count(*) FROM essentials.office_terms o2t WHERE o2t.office_id = pl.office_id) = 1;
  IF n <> 3 THEN RAISE EXCEPTION 'CA_0551 V2: only % of 3 outgoing terms end on the planned last day as resigned', n; END IF;

  -- V3: every plan office is flagged vacant from the first vacant day.
  SELECT count(*) INTO n FROM _ca_0551_plan pl JOIN essentials.offices o ON o.id = pl.office_id
   WHERE o.is_vacant AND o.vacant_since::date = pl.first_vacant;
  IF n <> 3 THEN RAISE EXCEPTION 'CA_0551 V3: only % of 3 plan offices are flagged vacant from the planned day', n; END IF;

  -- V4: chamber counts after, and nobody holds two seats.
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'TX' AND dd.district_type = 'STATE_UPPER' AND och.politician_id IS NOT NULL;
  IF n <> 30 THEN RAISE EXCEPTION 'CA_0551 V4: TX Senate has % held seats after, expected 30', n; END IF;
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'TX' AND dd.district_type = 'STATE_LOWER' AND och.politician_id IS NOT NULL;
  IF n <> 147 THEN RAISE EXCEPTION 'CA_0551 V4: TX House has % held seats after, expected 147', n; END IF;
  SELECT count(DISTINCT och.politician_id) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'TX' AND dd.district_type IN ('STATE_UPPER', 'STATE_LOWER');
  IF n <> 177 THEN RAISE EXCEPTION 'CA_0551 V4: % distinct people hold the 177 held TX seats: someone holds two', n; END IF;

  -- V5: no outgoing member holds any current seat anywhere.
  SELECT count(*) INTO n FROM _ca_0551_plan pl JOIN essentials.office_current_holder och ON och.politician_id = pl.old_pid;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0551 V5: % outgoing members still hold a current seat', n; END IF;

  -- V6: drift unchanged in all three parts.
  SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged INTO dr
    FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;
  SELECT * INTO b FROM _ca_0551_drift;
  IF dr.unflagged <> b.unflagged OR dr.flagged <> b.flagged OR dr.total <> b.total THEN
    RAISE EXCEPTION 'CA_0551 V6: drift % / % / % -> % / % / % (expected unchanged)', b.total, b.flagged, b.unflagged, dr.total, dr.flagged, dr.unflagged;
  END IF;

  -- V7: Senate 22 (vacated by 1712) is untouched: Birdwell's one term ends 2026-05-26, the seat vacant from 2026-05-27.
  SELECT count(*) INTO n FROM essentials.office_terms ot JOIN essentials.offices o ON o.id = ot.office_id
   WHERE ot.id = 'a3605718-17bd-4b6b-a7ae-0220e14bf531'::uuid AND ot.office_id = 'ddd89781-d31c-442a-bd51-8aaebf178006'::uuid AND ot.politician_id = '7de0d70b-81ba-484c-aa82-43dfb4dadd0a'::uuid
     AND ot.term_end = DATE '2026-05-26' AND o.is_vacant AND o.vacant_since::date = DATE '2026-05-27'
     AND (SELECT count(*) FROM essentials.office_terms x WHERE x.office_id = 'ddd89781-d31c-442a-bd51-8aaebf178006'::uuid) = 1;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0551 V7: Senate 22 is not as 1712 left it (Birdwell to 2026-05-26, vacant from 2026-05-27)'; END IF;

  RAISE NOTICE 'CA_0551: 3 TX House seats vacated (1, 93, 98); Senate 30 + House 147 held; drift unchanged at % / % / %', dr.total, dr.flagged, dr.unflagged;
END $$;

COMMIT;
