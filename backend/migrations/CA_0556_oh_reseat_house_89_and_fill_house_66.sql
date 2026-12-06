-- CA_0556 — Ohio: re-seat House 89 (D. J. Swearingen resigned effective 2026-10-04; the House elected Caleb Stidham
-- effective 2026-11-10) and fill House 66 (empty since Sharon A. Ray resigned effective 2026-09-14; the House elected
-- Sean M. Hutson effective 2026-09-30).
--
-- Task 2.9 of the bill-history build-out (.planning/todos/2026-12-05-bill-history-26-p2-9-reseat-stale-legislators.md).
-- The 2.2 service-history check (CA_0483) found one Ohio member OFF-ROSTER: Swearingen, House 89. The whole-chamber
-- re-read below found one more seat the list could not name, because no member of ours sits in it: House 66, which we
-- show empty and the House fills. Both are fixed here.
--
-- WHO SITS — SOURCES, READ 2026-12-06
--   The Ohio General Assembly's Legislative Information System, member list for the 136th GA
--   (search-prod.lis.state.oh.us/api/v2/general_assembly_136/legislators/?format=json; 142 rows: members, members marked
--   active=false who left, and vacant-seat placeholders), and the chambers' own directories (www.ohiohouse.gov/members/
--   directory, 99 cards; www.ohiosenate.gov/senators, 33 cards). The two agree on every seat. Fresh fetch, compared with
--   our holder of every one of the 132 seats on surname AND given name (with nicknames and initials): 129 agree,
--   House 89 names another person (Caleb Stidham, lpid rep_stidham_caleb_1, member_id 3054; Swearingen's row
--   rep_swearingen_douglas_1 is active=false), House 66 is empty on our side and held on theirs (Sean M. Hutson, lpid
--   rep_hutson_sean_1, member_id 3053; Ray's row is gone from the list), and Senate 13 is empty on both sides (the LIS
--   row for the seat is the placeholder sen_district_13; sen_manning_nathan_1 is active=false; the Senate directory card
--   reads "Vacant"). Senate 13 is left as is and pinned (P5, V8): Nathan H. Manning left for the Ninth District Court of
--   Appeals; CC_0298 dated the vacancy (vacant_since 2026-08-04).
--
-- THE DATES — FROM THE HOUSE'S OWN RESOLUTIONS
--   Ohio Const. art. II, sec. 11 fills a House vacancy by election by the House members of the departed member's party.
--   The House prints each election as a resolution, "As Adopted by the House", each naming the resignation date and the
--   effective date of the election:
--   * H. R. No. 563 (136th GA; search-prod.lis.state.oh.us/api/v2/general_assembly_136/legislation/hr563/01_AH/pdf/):
--     "D.J. Swearingen of the 89th House District, has resigned as a member of the House of Representatives of the 136th
--     General Assembly effective October 4, 2026" ... "Caleb Stidham, Republican, ... is hereby elected, effective
--     November 10, 2026, ... to fill the vacancy created by the unexpired portion of the term of said D.J. Swearingen
--     ending on December 31, 2026".
--   * H. R. No. 544 (hr544/01_AH/pdf/): "Sharon A. Ray of the 66th House District, has resigned ... effective
--     September 14, 2026" ... "Sean M. Hutson, Republican, ... is hereby elected, effective September 30, 2026".
--   A resignation's effective date is read as the member's last day served (the same reading as TX CA_0551 and MO
--   CA_0554). That reading reproduces our House 66 data: vacant_since 2026-09-15 = Ray's 2026-09-14 + 1 (CC_0298).
--   So: Swearingen's term ends 2026-10-04 ('resigned'); House 89 sat empty 2026-10-05 to 2026-11-09; Stidham holds it
--   from 2026-11-10 ('appointed', day precision). Hutson holds House 66 from 2026-09-30 ('appointed', day precision).
--   The House's own press releases agree: "Caleb Stidham Appointed as State Representative for the 89th House District",
--   November 10, 2026 ("The Ohio House of Representatives today appointed Caleb Stidham (R-Sandusky)"; quotes him on
--   being "sworn in"); "Sean Hutson Appointed as State Representative for the 66th House District", October 1, 2026
--   ("on Wednesday appointed Sean Hutson (R-Wadsworth)"; 2026-09-30 was a Wednesday). No source disagrees.
--   Because House 89 sat empty between the two members, the outgoing term is closed explicitly first; seat_officeholder
--   would otherwise close it on 2026-11-09 and publish Swearingen as sitting through the gap.
--   Both new terms run to 2026-12-31 (the unexpired term). term_end is left NULL, as for every other sitting Ohio
--   member; the 2027 members-elect take office in January 2027 and are not seated here.
--
-- SECOND SOURCE FOR THE CHANGES
--   House 89: Sandusky Register, "Swearingen takes Trump administration job", 2026-10-01 ("He ends his role as local
--   state rep. this week"; body behind a paywall, headline and summary read); News 5 Cleveland, "GOP lawmaker DJ
--   Swearingen drops out of Ohio House race" (federal role). House 66: the House directory card and member page
--   (ohiohouse.gov/members/sean-m-hutson) as well as the LIS list.
--
-- PEOPLE
--   2 new politician rows. No active row has either name on the name guard's key (lower(first_name), lower(last_name)):
--   ('caleb','stidham') and ('sean','hutson') both return none (checked 2026-12-06). The looser match (last name
--   'stid%' or 'huts%', or the name anywhere in full_name) returns other people only: Gary Stidham (Tennessee House 2,
--   seated by CA_0533), Debra A Hutson and Ronald H Hutson (Monroe County IN, Bean Blossom Township), and two inactive
--   campaign-committee rows. Stidham was Erie County Treasurer until his appointment (House release); no row of ours
--   names him in that or any office.
--   Swearingen holds no other current office in our data: his one term is House 89 (control: the same query without the
--   other-office filter returns that term). He left for a U.S. Department of Justice role (Sandusky Register), which is
--   not an office we carry. Sharon A. Ray has no term in our data (House 66 holds none); nothing here creates one.
--   No race row exists for House 66, House 89 or Senate 13, or for Swearingen, so the incumbency guard's scope is empty
--   (its plan count is 3 people, 0 with a race row).
--   No open PR and no migration on master names any of the three offices (grep of migrations/ and of the 4 open PR
--   diffs, 2026-12-06), and P5 checks that no Ohio legislative term starts on or after 2026-09-30 before this runs.
--
-- WHAT THIS FILE OVERWRITES
--   * office_terms baf190f2-72e8-4d1e-8e62-454871f80da7 (House 89, D. J. Swearingen), read 2026-12-06: term_start NULL
--     (unknown), term_end NULL, how_ended NULL. Becomes term_end 2026-10-04, how_ended 'resigned', with
--     " | closed CA_0556: ..." appended to its source.
--   * offices f2e79df7-a73d-4990-808f-e96c6c28b04a (House 66), read 2026-12-06: is_vacant true, vacant_since
--     2026-09-15, no office_terms row (in offices_missing_terms). Becomes is_vacant false, vacant_since NULL.
--   House 89 is unflagged (is_vacant false, vacant_since NULL) before and after.
--
-- DRIFT (offices_missing_terms, total / flagged / unflagged): 267 / 32 / 235 read 2026-12-06. House 66 leaves the
--   flagged bucket, so this file moves it to total - 1 / flagged - 1 / unflagged unchanged. V6 compares with the values
--   read inside this transaction before any write, not with these numbers.
--
-- ROLLBACK: delete the 2 terms whose source ends 'CA_0556' and the 2 politicians whose source ends 'CA_0556'; on term
--   baf190f2-... set term_end NULL, how_ended NULL and strip the ' | closed CA_0556: ...' suffix; on office
--   f2e79df7-... set is_vacant true, vacant_since 2026-09-15.
--
-- CONTROLS
--   * Seat counts: House 98 held before and 99 after; Senate 32 held before and after (Senate 13 vacant); 131 distinct
--     people after.
--   * Seats checked by hand on the Legislature's pages: House 89 (ohiohouse.gov/members/caleb-stidham: "Representative
--     Caleb Stidham - District 89"), House 66 (ohiohouse.gov/members/sean-m-hutson: "Representative Sean M. Hutson -
--     District 66"), Senate 13 (ohiosenate.gov/senators: the District 13 card reads "Vacant").
--   * 23 controls, each a rolled-back dry run with one tamper, each failing on its own gate's message: P1 (plan count;
--     an office title), P2 (Swearingen's recorded start; a term planted on House 66), P3 (an active namesake; another
--     term for Swearingen), P4 (a House seat emptied; a Senate seat emptied), P5 (an OH term from 2026-10-01; Senate 13's
--     date moved), the incumbency guard (plan emptied; a race row moved onto House 89 for Swearingen on 2026-11-03), V1
--     (Stidham's start), V2 (Swearingen's how_ended), V3 (Hutson's precision), V4 (House count; Senate count; one person
--     in two seats), V5 (Swearingen seated elsewhere), V6 (drift; House 66's vacancy date left), V7 (a new person's
--     name), V8 (Senate 13 changed). Tool: .planning/research/bill-history/2-9/oh/controls_oh.py.

BEGIN;

CREATE TEMP TABLE _ca_0556_plan (
  office_id uuid PRIMARY KEY, seat text NOT NULL, label text NOT NULL, title text NOT NULL,
  is_fill boolean NOT NULL, old_term_id uuid, old_pid uuid, old_name text, close_on date,
  new_pid uuid NOT NULL, new_full text NOT NULL, new_first text NOT NULL, new_last text NOT NULL,
  term_start date NOT NULL, src text NOT NULL,
  CHECK (is_fill = (old_term_id IS NULL) AND is_fill = (old_pid IS NULL) AND is_fill = (close_on IS NULL)),
  CHECK (close_on IS NULL OR close_on < term_start - 1)
) ON COMMIT DROP;
INSERT INTO _ca_0556_plan VALUES
  ('54b843b1-1ecf-4fc0-a34a-2c5a5020e5f5'::uuid, 'lower-89', 'State House District 89', 'Representative', false,
   'baf190f2-72e8-4d1e-8e62-454871f80da7'::uuid, '02656871-02da-4743-8dc0-57198298a805'::uuid, 'D. J. Swearingen', DATE '2026-10-04',
   '0eec4999-8e16-4afb-b302-d680581d63fc'::uuid, 'Caleb Stidham', 'Caleb', 'Stidham', DATE '2026-11-10',
   'Ohio House of Representatives, H. R. No. 563 (136th General Assembly), As Adopted by the House (search-prod.lis.state.oh.us/api/v2/general_assembly_136/legislation/hr563/01_AH/pdf/), read 2026-12-06: D.J. Swearingen "has resigned as a member of the House of Representatives of the 136th General Assembly effective October 4, 2026"; "Caleb Stidham, Republican, ... is hereby elected, effective November 10, 2026, pursuant to Section 11 of Article II of the Ohio Constitution, as a member of the House of Representatives from the 89th House District". Member page www.ohiohouse.gov/members/caleb-stidham ("Representative Caleb Stidham - District 89") and LIS member list (rep_stidham_caleb_1, member_id 3054). House release 2026-11-10: "The Ohio House of Representatives today appointed Caleb Stidham (R-Sandusky)". CA_0556'),
  ('f2e79df7-a73d-4990-808f-e96c6c28b04a'::uuid, 'lower-66', 'State House District 66', 'Representative', true,
   NULL, NULL, NULL, NULL,
   '32ee4a54-84b2-4003-bf4d-b627f32a35e5'::uuid, 'Sean M. Hutson', 'Sean', 'Hutson', DATE '2026-09-30',
   'Ohio House of Representatives, H. R. No. 544 (136th General Assembly), As Adopted by the House (search-prod.lis.state.oh.us/api/v2/general_assembly_136/legislation/hr544/01_AH/pdf/), read 2026-12-06: Sharon A. Ray "has resigned as a member of the House of Representatives of the 136th General Assembly effective September 14, 2026"; "Sean M. Hutson, Republican, ... is hereby elected, effective September 30, 2026, pursuant to Section 11 of Article II of the Ohio Constitution, as a member of the House of Representatives from the 66th House District". Member page www.ohiohouse.gov/members/sean-m-hutson ("Representative Sean M. Hutson - District 66") and LIS member list (rep_hutson_sean_1, member_id 3053). House release 2026-10-01: "The Ohio House of Representatives on Wednesday appointed Sean Hutson (R-Wadsworth)". CA_0556');

CREATE TEMP TABLE _ca_0556_drift ON COMMIT DROP AS
SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged
  FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;

-- P1-P5: the world is what the header says, before anything is written.
DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM _ca_0556_plan;
  IF n <> 2 THEN RAISE EXCEPTION 'CA_0556 P1: plan has % rows, expected 2', n; END IF;

  -- P1: each pinned office is the Ohio House seat the plan names; House 89 unflagged, House 66 flagged since 2026-09-15.
  SELECT count(*) INTO n
    FROM _ca_0556_plan pl
    JOIN essentials.offices o ON o.id = pl.office_id AND upper(o.representing_state) = 'OH' AND o.title = pl.title
    JOIN essentials.districts dd ON dd.id = o.district_id AND dd.district_type = 'STATE_LOWER' AND dd.label = pl.label
   WHERE (NOT pl.is_fill AND NOT o.is_vacant AND o.vacant_since IS NULL)
      OR (pl.is_fill AND o.is_vacant AND o.vacant_since::date = DATE '2026-09-15');
  IF n <> 2 THEN RAISE EXCEPTION 'CA_0556 P1: only % of 2 offices are the OH House seats the plan names, with the vacancy flags the header records', n; END IF;

  -- P2 (re-seat): Swearingen's term is open, his, with no start, and is House 89's only term.
  SELECT count(*) INTO n FROM _ca_0556_plan pl JOIN essentials.office_terms ot ON ot.id = pl.old_term_id
   WHERE NOT pl.is_fill AND ot.office_id = pl.office_id AND ot.politician_id = pl.old_pid AND ot.term_end IS NULL
     AND ot.how_ended IS NULL AND ot.term_start IS NULL
     AND (SELECT count(*) FROM essentials.office_terms o2t WHERE o2t.office_id = pl.office_id) = 1;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0556 P2: House 89''s outgoing term is not as the header records (Swearingen, open, no start, the only term)'; END IF;
  -- P2 (fill): House 66 has no term at all and is in offices_missing_terms.
  SELECT count(*) INTO n FROM _ca_0556_plan pl
   WHERE pl.is_fill AND NOT EXISTS (SELECT 1 FROM essentials.office_terms ot WHERE ot.office_id = pl.office_id)
     AND EXISTS (SELECT 1 FROM essentials.offices_missing_terms m WHERE m.office_id = pl.office_id);
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0556 P2: House 66 is not the empty, termless seat the header records'; END IF;

  -- P3: new people are new: uuid unused, and no active namesake on the guard's key.
  SELECT count(*) INTO n FROM _ca_0556_plan pl
   WHERE NOT EXISTS (SELECT 1 FROM essentials.politicians p WHERE p.id = pl.new_pid)
     AND NOT EXISTS (SELECT 1 FROM essentials.politicians p WHERE p.is_active
                       AND lower(btrim(p.first_name)) = lower(pl.new_first) AND lower(btrim(p.last_name)) = lower(pl.new_last));
  IF n <> 2 THEN RAISE EXCEPTION 'CA_0556 P3: only % of 2 new people are unused uuids with no active namesake', n; END IF;
  -- P3 (outgoing): Swearingen holds no term other than House 89.
  SELECT count(*) INTO n FROM _ca_0556_plan pl JOIN essentials.office_terms ot ON ot.politician_id = pl.old_pid
   WHERE NOT pl.is_fill AND ot.id <> pl.old_term_id;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0556 P3: the outgoing member holds % other term(s); the header says none', n; END IF;

  -- P4: before, the House holds 98 seats (all but 66) and the Senate 32 (all but 13).
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'OH' AND dd.district_type = 'STATE_LOWER' AND och.politician_id IS NOT NULL;
  IF n <> 98 THEN RAISE EXCEPTION 'CA_0556 P4: OH House has % held seats before, expected 98', n; END IF;
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'OH' AND dd.district_type = 'STATE_UPPER' AND och.politician_id IS NOT NULL;
  IF n <> 32 THEN RAISE EXCEPTION 'CA_0556 P4: OH Senate has % held seats before, expected 32', n; END IF;

  -- P5: nobody has re-seated an Ohio legislative seat since 2026-09-30, and Senate 13 is the vacancy the header records.
  SELECT count(*) INTO n FROM essentials.office_terms ot JOIN essentials.offices o ON o.id = ot.office_id
    JOIN essentials.districts dd ON dd.id = o.district_id
   WHERE upper(o.representing_state) = 'OH' AND dd.district_type IN ('STATE_UPPER', 'STATE_LOWER') AND ot.term_start >= DATE '2026-09-30';
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0556 P5: % OH legislative terms already start on or after 2026-09-30: another change re-seated a seat', n; END IF;
  SELECT count(*) INTO n FROM essentials.offices o
   WHERE o.id = 'd98b176d-3fe5-4535-9003-e20a547b3897'::uuid AND o.is_vacant AND o.vacant_since::date = DATE '2026-08-04'
     AND NOT EXISTS (SELECT 1 FROM essentials.office_terms ot WHERE ot.office_id = o.id);
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0556 P5: Senate 13 is not the termless vacancy since 2026-08-04 the header records'; END IF;
END $$;

-- Everyone whose office_terms this file writes: the outgoing and the incoming members.
CREATE TEMP TABLE _ca_0556_people ON COMMIT DROP AS
SELECT old_pid AS politician_id FROM _ca_0556_plan WHERE old_pid IS NOT NULL UNION SELECT new_pid FROM _ca_0556_plan;

-- @incumbency-decision: gated — closes Swearingen's House 89 term on 2026-10-04 and opens House 89 (2026-11-10) and House 66 (2026-09-30) terms; no race row exists for these seats or people today, and the guard checks none in scope changes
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
   AND rc.politician_id IN (SELECT politician_id FROM _ca_0556_people);

INSERT INTO essentials.politicians (id, full_name, first_name, last_name, is_active, source, data_source)
SELECT new_pid, new_full, new_first, new_last, true, src, 'manual' FROM _ca_0556_plan ORDER BY seat;

-- House 89 sat empty 2026-10-05 to 2026-11-09: close Swearingen's term on his last day first, so seat_officeholder finds
-- no open predecessor and only inserts.
UPDATE essentials.office_terms ot
   SET term_end = pl.close_on, how_ended = 'resigned',
       source = coalesce(ot.source, '') || ' | closed CA_0556: resigned effective ' || pl.close_on
                || ' (H. R. No. 563); seat empty from ' || (pl.close_on + 1) || '; ' || pl.new_full || ' holds it from ' || pl.term_start || ' (appointed)'
  FROM _ca_0556_plan pl
 WHERE NOT pl.is_fill AND ot.id = pl.old_term_id AND ot.term_end IS NULL;

SELECT pl.seat, essentials.seat_officeholder(pl.office_id, pl.new_pid, pl.term_start, pl.src, 'appointed', 'day', 'resigned')
  FROM _ca_0556_plan pl ORDER BY pl.seat;

-- seat_officeholder does not clear is_vacant: House 66 is held again.
UPDATE essentials.offices o SET is_vacant = false, vacant_since = NULL
  FROM _ca_0556_plan pl WHERE pl.is_fill AND o.id = pl.office_id;

DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM _ca_0556_people;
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
DECLARE n int; bad text; dr record; b record;
BEGIN
  -- V1: each plan office has exactly one current holder: the incoming member, from the planned day.
  SELECT count(*) INTO n FROM _ca_0556_plan pl
   WHERE (SELECT array_agg(och.politician_id) FROM essentials.office_current_holder och WHERE och.office_id = pl.office_id) = ARRAY[pl.new_pid]
     AND (SELECT och.term_start FROM essentials.office_current_holder och WHERE och.office_id = pl.office_id) = pl.term_start;
  IF n <> 2 THEN
    SELECT string_agg(pl.seat, ', ') INTO bad FROM _ca_0556_plan pl
     WHERE (SELECT array_agg(och.politician_id) FROM essentials.office_current_holder och WHERE och.office_id = pl.office_id) IS DISTINCT FROM ARRAY[pl.new_pid];
    RAISE EXCEPTION 'CA_0556 V1: only % of 2 offices name their incoming member from the planned day (wrong: %)', n, bad;
  END IF;

  -- V2: Swearingen's term ends 2026-10-04, 'resigned', with the slot in its source.
  SELECT count(*) INTO n FROM _ca_0556_plan pl JOIN essentials.office_terms ot ON ot.id = pl.old_term_id
   WHERE ot.term_end = pl.close_on AND ot.how_ended = 'resigned' AND ot.source LIKE '%| closed CA_0556: resigned effective%';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0556 V2: House 89''s outgoing term does not end 2026-10-04 (resigned)'; END IF;

  -- V3: exactly 2 terms carry the plan source, each with the planned start, day precision and 'appointed'; House 89 holds
  -- two terms (outgoing, incoming), House 66 one.
  SELECT count(*) INTO n FROM essentials.office_terms ot JOIN _ca_0556_plan pl ON pl.office_id = ot.office_id
   WHERE ot.source = pl.src AND ot.politician_id = pl.new_pid AND ot.term_start = pl.term_start
     AND ot.how_started = 'appointed' AND ot.term_end IS NULL AND ot.start_precision = 'day'
     AND (SELECT count(*) FROM essentials.office_terms o2t WHERE o2t.office_id = pl.office_id) = CASE WHEN pl.is_fill THEN 1 ELSE 2 END;
  IF n <> 2 THEN RAISE EXCEPTION 'CA_0556 V3: % new terms match the plan, expected 2', n; END IF;

  -- V4: the House is whole after (99), the Senate unchanged (32), and nobody holds two seats.
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'OH' AND dd.district_type = 'STATE_LOWER' AND och.politician_id IS NOT NULL;
  IF n <> 99 THEN RAISE EXCEPTION 'CA_0556 V4: OH House has % held seats after, expected 99', n; END IF;
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'OH' AND dd.district_type = 'STATE_UPPER' AND och.politician_id IS NOT NULL;
  IF n <> 32 THEN RAISE EXCEPTION 'CA_0556 V4: OH Senate has % held seats after, expected 32', n; END IF;
  SELECT count(DISTINCT och.politician_id) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'OH' AND dd.district_type IN ('STATE_UPPER', 'STATE_LOWER');
  IF n <> 131 THEN RAISE EXCEPTION 'CA_0556 V4: % distinct people hold the 131 held OH seats: someone holds two', n; END IF;

  -- V5: Swearingen holds no current seat.
  SELECT count(*) INTO n FROM _ca_0556_plan pl JOIN essentials.office_current_holder och ON och.politician_id = pl.old_pid;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0556 V5: the outgoing member still holds % current seat(s)', n; END IF;

  -- V6: drift moves by exactly House 66 leaving the flagged bucket (compared with the values read in this transaction
  -- before any write); no plan office is flagged vacant.
  SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged INTO dr
    FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;
  SELECT * INTO b FROM _ca_0556_drift;
  IF dr.unflagged <> b.unflagged OR dr.flagged <> b.flagged - 1 OR dr.total <> b.total - 1 THEN
    RAISE EXCEPTION 'CA_0556 V6: drift % / % / % -> % / % / % (expected total and flagged down by 1, unflagged unchanged)', b.total, b.flagged, b.unflagged, dr.total, dr.flagged, dr.unflagged;
  END IF;
  SELECT count(*) INTO n FROM essentials.offices WHERE id IN (SELECT office_id FROM _ca_0556_plan) AND (is_vacant OR vacant_since IS NOT NULL);
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0556 V6: % plan offices still flagged vacant', n; END IF;

  -- V7: 2 new people exist, active, named as planned.
  SELECT count(*) INTO n FROM _ca_0556_plan pl JOIN essentials.politicians p ON p.id = pl.new_pid
   WHERE p.is_active AND p.full_name = pl.new_full AND p.first_name = pl.new_first AND p.last_name = pl.new_last;
  IF n <> 2 THEN RAISE EXCEPTION 'CA_0556 V7: % of 2 new people exist as planned', n; END IF;

  -- V8: Senate 13 untouched: still flagged vacant since 2026-08-04, no term.
  SELECT count(*) INTO n FROM essentials.offices o
   WHERE o.id = 'd98b176d-3fe5-4535-9003-e20a547b3897'::uuid AND o.is_vacant AND o.vacant_since::date = DATE '2026-08-04'
     AND NOT EXISTS (SELECT 1 FROM essentials.office_terms ot WHERE ot.office_id = o.id);
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0556 V8: Senate 13 is no longer the termless vacancy since 2026-08-04'; END IF;

  RAISE NOTICE 'CA_0556: OH House 89 re-seated (Stidham from 2026-11-10) and House 66 filled (Hutson from 2026-09-30); House 99 + Senate 32 held; drift % / % / % -> % / % / %', b.total, b.flagged, b.unflagged, dr.total, dr.flagged, dr.unflagged;
END $$;

COMMIT;
