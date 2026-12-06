-- CA_0526 — Hawaii: re-seat the 9 legislative seats our seating still shows held by members who left on 2026-11-03.
--
-- Task 2.9 of the bill-history build-out (.planning/todos/2026-12-05-bill-history-26-p2-9-reseat-stale-legislators.md).
-- The 2.2 service-history check (CA_0513, PR #1835) compared our seating with the Legislature's own lists and found
-- 10 Hawaii members OFF-ROSTER. This file fixes 9 of them. The 10th is not stale (see "Senate 23" below).
--
-- WHY THE DATE IS 2026-11-03
--   Hawaii legislators' terms begin on the day of the general election (Haw. Const. art. III, sec. 4), so the members
--   elected on 2026-11-03 (the Thirty-Fourth Legislature, 2027-2028) hold office now. Each outgoing term ends
--   2026-11-02; each new term starts 2026-11-03. Two seats were settled at the primary (Sayama S10, Turbin H21: "deemed
--   elected at the primary"); their terms still begin on general-election day, the same clause.
--
-- WHO SITS — SOURCES, READ 2026-12-05
--   1. Hawaii Office of Elections, 2026 General and Primary final summaries
--      (elections.hawaii.gov/wp-content/results/2026%20General/summary.txt, .../2026%20Primary/summary.txt).
--   2. The Legislature's Thirty-Fourth Legislature (2027-2028) Leadership and Committee Assignments lists:
--      Senate (data.capitol.hawaii.gov/docs/Senate_Leadership_Committee_Assignments.pdf, "Updated 11/18/26") and House
--      (data.capitol.hawaii.gov/docs/HouseLeadershipCommitteeAssignments.pdf). Every new member below is on them, and
--      the name written here is the one these lists print.
--   The Legislature's per-year member lists (data.capitol.hawaii.gov/legislature/legislators.aspx) still show the 2026
--   session on 2026-12-05, so they cannot name the new members yet.
--
-- SENATE 23 IS NOT STALE: BRENTON AWA STILL SITS
--   The 2.2 check flagged Awa because the Senate's 11/18 committee list has 24 senators and no one for District 23.
--   Awa ran for U.S. House District II (lost: "(R) AWA, Brenton" in the general summary) but his Senate seat was not on
--   the 2026 ballot and he did not resign it. He left the Republican Party on 2026-11-06 "to continue his term in the
--   Senate as an independent", "leaves the 25-member Senate with 22 Democrats, two Republicans and one independent"
--   (Honolulu Star-Advertiser, 2026-11-12, staradvertiser.com/2026/11/12/hawaii-news/awa-leaves-gop-to-serve-as-independent/;
--   also Hawaii Public Radio 2026-11-09). So his term stays open and this file does not touch Senate 23.
--   ⚠ The committee list is a list of committee members, not a roster: an independent with no assignment yet is absent
--   from it. Read it as "who is on committees", never as "who holds a seat".
--
-- THE SEATS (office -> outgoing member -> incoming member)
--   upper-13   415f3442-0d81-4e6d-adfe-0ce6bc9aad28  Karl Rhoads                -> Tricia M.K.L. Nakamatsu
--   upper-20   4c7309bc-37bf-422a-aa84-9a74e99e41d7  Kurt Fevella               -> Bob McDermott
--   upper-10   8c62785d-74a5-4799-bfad-9a21a4fea48f  Les Ihara Jr.              -> Jackson D. Sayama  (moved from lower-21)
--   lower-26   e199e36e-1c52-444f-b522-fc884f2f09cf  Della Au Belatti           -> Ian M. Ross
--   lower-32   f9da8759-b9f7-4c93-9476-f60f720c86c4  Garner M. Shimizu          -> Micah P.K. Aiu
--   lower-18   bcbcb0cd-ae5e-4856-8eac-5e5508b86f8c  Joe Gedeon                 -> James Wataru
--   lower-21   15815afa-1c34-4fae-bb6f-c81eebcd9639  Jackson D. Sayama          -> Derek Turbin
--   lower-39   2b0fc3e4-220d-471f-adef-4ddfeb3faae6  Elijah Pierick             -> Corey Rosenlee
--   lower-14   3171e438-a11e-4073-9237-c897eaee2935  Elle Cochran               -> Pā‘ele Kiakona
--
-- PEOPLE
--   8 new politician rows (none of these names is on any active row: checked 2026-12-05, and the
--   politician_name_duplicate_guard trigger would refuse a collision). Two are returning members with earlier service
--   (McDermott, House 1997-1998 and 2013-2022; Aiu) whom we never held.
--   1 existing row reused: Jackson D. Sayama moves from House 21 to Senate 10. Same person: the Legislature's lists
--   carry one "Sayama, Jackson D." (House member id 120, 2021-2026) and the Senate list names "Sayama, Jackson D.";
--   no other Sayama has sat. His House 21 term is closed by Derek Turbin's seating, his Senate term opened here.
--   ⚠ Open States (openstates/people @ dc7154ac, 2026-12-04, still the newest commit on 2026-12-05) has none of the 8
--   new people. Task 2.9b's proposal will report them unmatched until Open States adds them.
--
-- WHAT THIS FILE OVERWRITES
--   The 9 outgoing terms below, each read 2026-12-05 with term_end NULL, how_ended NULL, term_start NULL
--   (start_precision 'unknown'). Each becomes term_end 2026-11-02, how_ended 'term_expired', and gets
--   " | closed CA_0526: ..." appended to its source, so `source LIKE '%CA_0526%'` finds every row this file wrote.
--   term 0de0fce1-a6a2-43d5-95c2-4f5649a42faf  Karl Rhoads                term_start NULL (unknown)
--   term c98b399a-6715-4543-a715-1699c96e7f93  Kurt Fevella               term_start NULL (unknown)
--   term 976d3782-8c74-4624-9be3-83d9058d6be2  Les Ihara Jr.              term_start NULL (unknown)
--   term a79e59f7-7109-4a26-84c2-6c3b9bba5ba1  Della Au Belatti           term_start NULL (unknown)
--   term d0ba564a-7c57-4057-b541-1d209c9c7937  Garner M. Shimizu          term_start NULL (unknown)
--   term f85f0e90-d10d-4ae7-9cf4-e53a31fc43ed  Joe Gedeon                 term_start NULL (unknown)
--   term 8f5d1e78-507d-4964-b519-56a58df61f55  Jackson D. Sayama          term_start NULL (unknown)
--   term 8ab4ca4d-efaf-4a94-96a7-091b689782f7  Elijah Pierick             term_start NULL (unknown)
--   term 604f0b86-4f02-4cc2-a097-e5fa82582f27  Elle Cochran               term_start NULL (unknown)
--
-- CONTROLS
--   * The seat count still equals the chamber size (Senate 25, House 51), every seat held, nobody in two seats.
--   * Three seats checked by hand against the sources above: S10 Sayama (primary winner, on the Senate list),
--     S13 Nakamatsu (general winner, Assistant Majority Whip on the Senate list), H14 Kiakona (Green Party general
--     winner, on the House list).
--   * Drift (offices_missing_terms) is unchanged: every office here already had a term.
--   * Gates P1-P4 and V1-V8 were each watched failing in a rolled-back dry run, one tamper at a time, each on its own
--     message (13 controls, run on CA_0527; CA_0526, CA_0527 and CA_0528 are generated from one template and differ
--     only in their data and CA_0527's V8). The incumbency guard is UNTESTED here: none of the people touched has a
--     2026 race row (its NOTICE reports 0), so it has nothing to read. Recorded as untested, not as passing.

BEGIN;

CREATE TEMP TABLE _ca_0526_plan (
  office_id uuid PRIMARY KEY, seat text, district_type text, label text, title text,
  old_term_id uuid NOT NULL, old_pid uuid NOT NULL, old_name text, old_start date,
  new_pid uuid NOT NULL, new_full text, new_first text, new_last text, is_new boolean,
  term_start date NOT NULL, how_started text, close_on date NOT NULL, explicit_close boolean,
  src text NOT NULL, close_src text
) ON COMMIT DROP;
INSERT INTO _ca_0526_plan VALUES
  ('415f3442-0d81-4e6d-adfe-0ce6bc9aad28'::uuid, 'upper-13', 'STATE_UPPER', 'State Senate District 13', 'Senator', '0de0fce1-a6a2-43d5-95c2-4f5649a42faf'::uuid, '65c3a270-d006-4455-8d7b-1da09d5442eb'::uuid, 'Karl Rhoads', NULL, '44a8f7f3-03e9-5dbe-9d41-85c98f76499f'::uuid, 'Tricia M.K.L. Nakamatsu', 'Tricia', 'Nakamatsu', true, DATE '2026-11-03', 'elected', DATE '2026-11-02', false,
   'Hawaii Office of Elections 2026 results (elections.hawaii.gov/wp-content/results/2026%20General|Primary/summary.txt) and the Legislature''s Thirty-Fourth Legislature (2027-2028) Leadership and Committee Assignments (data.capitol.hawaii.gov/docs/Senate_Leadership_Committee_Assignments.pdf), read 2026-12-05: won the 2026 general ((D) NAKAMATSU, Tricia Kwai Lin 9795 votes) and is on the 34th Legislature list; listed as "Tricia M.K.L. Nakamatsu". Term begins on general-election day 2026-11-03 (Haw. Const. art. III, sec. 4). CA_0526',
   NULL),
  ('4c7309bc-37bf-422a-aa84-9a74e99e41d7'::uuid, 'upper-20', 'STATE_UPPER', 'State Senate District 20', 'Senator', 'c98b399a-6715-4543-a715-1699c96e7f93'::uuid, '93bf0012-973c-451b-be74-e54419a09991'::uuid, 'Kurt Fevella', NULL, 'bc16a641-0cb4-599a-b3ef-66feee7f3ba9'::uuid, 'Bob McDermott', 'Bob', 'McDermott', true, DATE '2026-11-03', 'elected', DATE '2026-11-02', false,
   'Hawaii Office of Elections 2026 results (elections.hawaii.gov/wp-content/results/2026%20General|Primary/summary.txt) and the Legislature''s Thirty-Fourth Legislature (2027-2028) Leadership and Committee Assignments (data.capitol.hawaii.gov/docs/Senate_Leadership_Committee_Assignments.pdf), read 2026-12-05: won the 2026 general ((R) MCDERMOTT, Bob 6523 votes) and is on the 34th Legislature list; listed as "Bob McDermott". Term begins on general-election day 2026-11-03 (Haw. Const. art. III, sec. 4). CA_0526',
   NULL),
  ('8c62785d-74a5-4799-bfad-9a21a4fea48f'::uuid, 'upper-10', 'STATE_UPPER', 'State Senate District 10', 'Senator', '976d3782-8c74-4624-9be3-83d9058d6be2'::uuid, '56062ee2-5d4e-4905-84fd-015f8a52e2f4'::uuid, 'Les Ihara Jr.', NULL, 'd39cb33d-e229-41a8-8d4b-d55f98a1e000'::uuid, 'Jackson D. Sayama', 'Jackson', 'Sayama', false, DATE '2026-11-03', 'elected', DATE '2026-11-02', false,
   'Hawaii Office of Elections 2026 results (elections.hawaii.gov/wp-content/results/2026%20General|Primary/summary.txt) and the Legislature''s Thirty-Fourth Legislature (2027-2028) Leadership and Committee Assignments (data.capitol.hawaii.gov/docs/Senate_Leadership_Committee_Assignments.pdf), read 2026-12-05: won the 2026 primary (SAYAMA, Jackson D. 6505 votes) and is on the 34th Legislature list; listed as "Jackson D. Sayama". Term begins on general-election day 2026-11-03 (Haw. Const. art. III, sec. 4). CA_0526',
   NULL),
  ('e199e36e-1c52-444f-b522-fc884f2f09cf'::uuid, 'lower-26', 'STATE_LOWER', 'State House District 26', 'Representative', 'a79e59f7-7109-4a26-84c2-6c3b9bba5ba1'::uuid, '7fb0c498-7788-4dd2-b56b-142ddc84c39f'::uuid, 'Della Au Belatti', NULL, '31deb169-0c74-546e-90cd-247087bd1e2d'::uuid, 'Ian M. Ross', 'Ian', 'Ross', true, DATE '2026-11-03', 'elected', DATE '2026-11-02', false,
   'Hawaii Office of Elections 2026 results (elections.hawaii.gov/wp-content/results/2026%20General|Primary/summary.txt) and the Legislature''s Thirty-Fourth Legislature (2027-2028) Leadership and Committee Assignments (data.capitol.hawaii.gov/docs/HouseLeadershipCommitteeAssignments.pdf), read 2026-12-05: won the 2026 general ((D) ROSS, Ian M.A. 5248 votes) and is on the 34th Legislature list; listed as "Ian M. Ross". Term begins on general-election day 2026-11-03 (Haw. Const. art. III, sec. 4). CA_0526',
   NULL),
  ('f9da8759-b9f7-4c93-9476-f60f720c86c4'::uuid, 'lower-32', 'STATE_LOWER', 'State House District 32', 'Representative', 'd0ba564a-7c57-4057-b541-1d209c9c7937'::uuid, '546545ab-339e-42f5-be0c-c89d031e4ac4'::uuid, 'Garner M. Shimizu', NULL, '0c97b78f-a2fb-5543-bf19-99f5d24d4a62'::uuid, 'Micah P.K. Aiu', 'Micah', 'Aiu', true, DATE '2026-11-03', 'elected', DATE '2026-11-02', false,
   'Hawaii Office of Elections 2026 results (elections.hawaii.gov/wp-content/results/2026%20General|Primary/summary.txt) and the Legislature''s Thirty-Fourth Legislature (2027-2028) Leadership and Committee Assignments (data.capitol.hawaii.gov/docs/HouseLeadershipCommitteeAssignments.pdf), read 2026-12-05: won the 2026 general ((D) AIU, Micah Pookela Kim 3472 votes) and is on the 34th Legislature list; listed as "Micah P.K. Aiu". Term begins on general-election day 2026-11-03 (Haw. Const. art. III, sec. 4). CA_0526',
   NULL),
  ('bcbcb0cd-ae5e-4856-8eac-5e5508b86f8c'::uuid, 'lower-18', 'STATE_LOWER', 'State House District 18', 'Representative', 'f85f0e90-d10d-4ae7-9cf4-e53a31fc43ed'::uuid, 'd1d49b32-5e18-49ad-be8a-f83ed0bb9796'::uuid, 'Joe Gedeon', NULL, '2d99fcbc-8ce8-5273-960c-5a6e4f071c02'::uuid, 'James Wataru', 'James', 'Wataru', true, DATE '2026-11-03', 'elected', DATE '2026-11-02', false,
   'Hawaii Office of Elections 2026 results (elections.hawaii.gov/wp-content/results/2026%20General|Primary/summary.txt) and the Legislature''s Thirty-Fourth Legislature (2027-2028) Leadership and Committee Assignments (data.capitol.hawaii.gov/docs/HouseLeadershipCommitteeAssignments.pdf), read 2026-12-05: won the 2026 general ((D) WATARU, James (Jamie) 5841 votes) and is on the 34th Legislature list; listed as "James Wataru". Term begins on general-election day 2026-11-03 (Haw. Const. art. III, sec. 4). CA_0526',
   NULL),
  ('15815afa-1c34-4fae-bb6f-c81eebcd9639'::uuid, 'lower-21', 'STATE_LOWER', 'State House District 21', 'Representative', '8f5d1e78-507d-4964-b519-56a58df61f55'::uuid, 'd39cb33d-e229-41a8-8d4b-d55f98a1e000'::uuid, 'Jackson D. Sayama', NULL, 'cce4f011-9af7-54f8-8fa2-97ba0e09fd74'::uuid, 'Derek Turbin', 'Derek', 'Turbin', true, DATE '2026-11-03', 'elected', DATE '2026-11-02', false,
   'Hawaii Office of Elections 2026 results (elections.hawaii.gov/wp-content/results/2026%20General|Primary/summary.txt) and the Legislature''s Thirty-Fourth Legislature (2027-2028) Leadership and Committee Assignments (data.capitol.hawaii.gov/docs/HouseLeadershipCommitteeAssignments.pdf), read 2026-12-05: won the 2026 primary (TURBIN, Derek 2638 votes) and is on the 34th Legislature list; listed as "Derek Turbin". Term begins on general-election day 2026-11-03 (Haw. Const. art. III, sec. 4). CA_0526',
   NULL),
  ('2b0fc3e4-220d-471f-adef-4ddfeb3faae6'::uuid, 'lower-39', 'STATE_LOWER', 'State House District 39', 'Representative', '8ab4ca4d-efaf-4a94-96a7-091b689782f7'::uuid, '0f2082b3-f502-4a95-95b2-a23baceadf92'::uuid, 'Elijah Pierick', NULL, '8dbffbe4-f716-5081-8b0a-1ad8ca7c3eeb'::uuid, 'Corey Rosenlee', 'Corey', 'Rosenlee', true, DATE '2026-11-03', 'elected', DATE '2026-11-02', false,
   'Hawaii Office of Elections 2026 results (elections.hawaii.gov/wp-content/results/2026%20General|Primary/summary.txt) and the Legislature''s Thirty-Fourth Legislature (2027-2028) Leadership and Committee Assignments (data.capitol.hawaii.gov/docs/HouseLeadershipCommitteeAssignments.pdf), read 2026-12-05: won the 2026 general ((D) ROSENLEE, Corey 4560 votes) and is on the 34th Legislature list; listed as "Corey Rosenlee". Term begins on general-election day 2026-11-03 (Haw. Const. art. III, sec. 4). CA_0526',
   NULL),
  ('3171e438-a11e-4073-9237-c897eaee2935'::uuid, 'lower-14', 'STATE_LOWER', 'State House District 14', 'Representative', '604f0b86-4f02-4cc2-a097-e5fa82582f27'::uuid, '64339380-b761-4bc8-b1f8-10838924a1d9'::uuid, 'Elle Cochran', NULL, '53eac1f3-33d3-5019-85ee-fecdcea376c5'::uuid, 'Pā‘ele Kiakona', 'Pā‘ele', 'Kiakona', true, DATE '2026-11-03', 'elected', DATE '2026-11-02', false,
   'Hawaii Office of Elections 2026 results (elections.hawaii.gov/wp-content/results/2026%20General|Primary/summary.txt) and the Legislature''s Thirty-Fourth Legislature (2027-2028) Leadership and Committee Assignments (data.capitol.hawaii.gov/docs/HouseLeadershipCommitteeAssignments.pdf), read 2026-12-05: won the 2026 general ((G) KIAKONA, Pa''ele 3025 votes) and is on the 34th Legislature list; listed as "Pā‘ele Kiakona". Term begins on general-election day 2026-11-03 (Haw. Const. art. III, sec. 4). CA_0526',
   NULL);

CREATE TEMP TABLE _ca_0526_drift ON COMMIT DROP AS
SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged
  FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;

-- P1-P4: the world is what the header says, before anything is written.
DO $$
DECLARE n int; bad text;
BEGIN
  SELECT count(*) INTO n FROM _ca_0526_plan;
  IF n <> 9 THEN RAISE EXCEPTION 'CA_0526 P1: plan has % rows, expected 9', n; END IF;

  -- P1: every pinned office is the seat the plan names.
  SELECT count(*), string_agg(pl.seat, ', ') FILTER (WHERE o.id IS NULL) INTO n, bad
    FROM _ca_0526_plan pl
    LEFT JOIN essentials.offices o ON o.id = pl.office_id AND upper(o.representing_state) = 'HI' AND o.title = pl.title
    LEFT JOIN essentials.districts dd ON dd.id = o.district_id AND dd.district_type = pl.district_type AND dd.label = pl.label
   WHERE dd.id IS NOT NULL;
  IF n <> 9 THEN RAISE EXCEPTION 'CA_0526 P1: only % of 9 offices are the HI seats the plan names', n; END IF;

  -- P2: each outgoing term is open, held by the outgoing member, with the start the header records, and is the
  -- office's only open term; no term on the office starts on or after the day the outgoing term closes.
  SELECT count(*) INTO n FROM _ca_0526_plan pl JOIN essentials.office_terms ot ON ot.id = pl.old_term_id
   WHERE ot.office_id = pl.office_id AND ot.politician_id = pl.old_pid AND ot.term_end IS NULL
     AND ot.term_start IS NOT DISTINCT FROM pl.old_start
     AND (SELECT count(*) FROM essentials.office_terms o2t WHERE o2t.office_id = pl.office_id AND o2t.term_end IS NULL) = 1
     AND NOT EXISTS (SELECT 1 FROM essentials.office_terms o3t WHERE o3t.office_id = pl.office_id AND o3t.term_start >= pl.close_on);
  IF n <> 9 THEN
    SELECT string_agg(pl.seat || ' ' || pl.old_name, ', ') INTO bad FROM _ca_0526_plan pl
     WHERE NOT EXISTS (SELECT 1 FROM essentials.office_terms ot WHERE ot.id = pl.old_term_id AND ot.office_id = pl.office_id
                         AND ot.politician_id = pl.old_pid AND ot.term_end IS NULL AND ot.term_start IS NOT DISTINCT FROM pl.old_start);
    RAISE EXCEPTION 'CA_0526 P2: only % of 9 outgoing terms match the header (seat, member, open, start; or another term on the office): %', n, coalesce(bad, '(each term matches; another open or later term exists on its office)');
  END IF;

  -- P3: new people are new (uuid unused, no active namesake); reused people are the outgoing holder of another
  -- seat in this plan, and hold nothing else.
  SELECT count(*) INTO n FROM _ca_0526_plan pl
   WHERE pl.is_new AND NOT EXISTS (SELECT 1 FROM essentials.politicians p WHERE p.id = pl.new_pid)
     AND NOT EXISTS (SELECT 1 FROM essentials.politicians p WHERE p.is_active
                       AND lower(btrim(p.first_name)) = lower(pl.new_first) AND lower(btrim(p.last_name)) = lower(pl.new_last));
  IF n <> 8 THEN RAISE EXCEPTION 'CA_0526 P3: only % of 8 new people are unused uuids with no active namesake', n; END IF;
  SELECT count(*) INTO n FROM _ca_0526_plan pl
   WHERE NOT pl.is_new
     AND EXISTS (SELECT 1 FROM _ca_0526_plan pr WHERE pr.old_pid = pl.new_pid AND pr.office_id <> pl.office_id)
     AND (SELECT count(*) FROM essentials.office_terms ot WHERE ot.politician_id = pl.new_pid
            AND (ot.term_end IS NULL OR ot.term_end >= pl.term_start)) = 1;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0526 P3: only % of 1 chamber-movers are the outgoing holder of another plan seat and hold nothing else', n; END IF;

  -- P4: both chambers are whole before: every seat an office, every office held.
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'HI' AND dd.district_type = 'STATE_UPPER' AND och.politician_id IS NOT NULL;
  IF n <> 25 THEN RAISE EXCEPTION 'CA_0526 P4: HI Senate has % held seats before, expected 25', n; END IF;
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'HI' AND dd.district_type = 'STATE_LOWER' AND och.politician_id IS NOT NULL;
  IF n <> 51 THEN RAISE EXCEPTION 'CA_0526 P4: HI House has % held seats before, expected 51', n; END IF;
END $$;

-- Everyone whose office_terms this file writes: the outgoing and the incoming members.
CREATE TEMP TABLE _ca_0526_people ON COMMIT DROP AS
SELECT old_pid AS politician_id FROM _ca_0526_plan UNION SELECT new_pid FROM _ca_0526_plan;

-- @incumbency-decision: gated — closes 9 outgoing HI legislators' terms and opens 9 new ones; HI has no 2026 legislative race rows, so the scope is expected empty and the NOTICE says so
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
   AND rc.politician_id IN (SELECT politician_id FROM _ca_0526_people);

INSERT INTO essentials.politicians (id, full_name, first_name, last_name, is_active, source, data_source)
SELECT new_pid, new_full, new_first, new_last, true, src, 'manual' FROM _ca_0526_plan WHERE is_new ORDER BY seat;

SELECT pl.seat, essentials.seat_officeholder(pl.office_id, pl.new_pid, pl.term_start, pl.src, pl.how_started, 'day', 'term_expired')
  FROM _ca_0526_plan pl ORDER BY pl.seat;

-- seat_officeholder writes nothing to the row it closes: mark it, so the closure is recoverable by slot.
UPDATE essentials.office_terms ot
   SET source = coalesce(ot.source, '') || ' | closed CA_0526: term ended ' || pl.close_on || '; ' || pl.new_full
                || ' holds the seat from ' || pl.term_start || ' (' || pl.how_started || ')'
  FROM _ca_0526_plan pl
 WHERE ot.id = pl.old_term_id AND coalesce(ot.source, '') NOT LIKE '%| closed CA_0526: term ended%';

UPDATE essentials.offices SET is_vacant = false, vacant_since = NULL
 WHERE id IN (SELECT office_id FROM _ca_0526_plan) AND (is_vacant OR vacant_since IS NOT NULL);

DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM _ca_0526_people;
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
  -- V1: every plan office has exactly one current holder: the incoming member, from the planned day.
  SELECT count(*) INTO n FROM _ca_0526_plan pl
   WHERE (SELECT array_agg(och.politician_id) FROM essentials.office_current_holder och WHERE och.office_id = pl.office_id) = ARRAY[pl.new_pid]
     AND (SELECT och.term_start FROM essentials.office_current_holder och WHERE och.office_id = pl.office_id) = pl.term_start;
  IF n <> 9 THEN
    SELECT string_agg(pl.seat, ', ') INTO bad FROM _ca_0526_plan pl
     WHERE (SELECT array_agg(och.politician_id) FROM essentials.office_current_holder och WHERE och.office_id = pl.office_id) IS DISTINCT FROM ARRAY[pl.new_pid];
    RAISE EXCEPTION 'CA_0526 V1: only % of 9 offices name their incoming member from the planned day (wrong: %)', n, bad;
  END IF;

  -- V2: every outgoing term ends on its planned day, with how_ended set and the slot in its source.
  SELECT count(*) INTO n FROM _ca_0526_plan pl JOIN essentials.office_terms ot ON ot.id = pl.old_term_id
   WHERE ot.term_end = pl.close_on AND ot.how_ended = CASE WHEN pl.explicit_close THEN 'resigned' ELSE 'term_expired' END
     AND ot.source LIKE '%| closed CA_0526: term ended%';
  IF n <> 9 THEN RAISE EXCEPTION 'CA_0526 V2: only % of 9 outgoing terms end on their planned day', n; END IF;

  -- V3: exactly 9 terms carry the slot as their own source, each with the planned start and how_started.
  SELECT count(*) INTO n FROM essentials.office_terms ot JOIN _ca_0526_plan pl ON pl.office_id = ot.office_id
   WHERE ot.source = pl.src AND ot.politician_id = pl.new_pid AND ot.term_start = pl.term_start
     AND ot.how_started = pl.how_started AND ot.term_end IS NULL AND ot.start_precision = 'day';
  IF n <> 9 THEN RAISE EXCEPTION 'CA_0526 V3: % new terms match the plan, expected 9', n; END IF;

  -- V4: both chambers whole after, and nobody holds two seats in them.
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'HI' AND dd.district_type IN ('STATE_UPPER', 'STATE_LOWER') AND och.politician_id IS NOT NULL;
  IF n <> 76 THEN RAISE EXCEPTION 'CA_0526 V4: HI Legislature has % held seats after, expected 76', n; END IF;
  SELECT count(DISTINCT och.politician_id) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'HI' AND dd.district_type IN ('STATE_UPPER', 'STATE_LOWER');
  IF n <> 76 THEN RAISE EXCEPTION 'CA_0526 V4: % distinct people hold the 76 HI seats: someone holds two', n; END IF;

  -- V5: no outgoing member who did not move still holds any current seat; each mover holds exactly one.
  SELECT count(*) INTO n FROM _ca_0526_plan pl JOIN essentials.office_current_holder och ON och.politician_id = pl.old_pid
   WHERE NOT EXISTS (SELECT 1 FROM _ca_0526_plan pm WHERE pm.new_pid = pl.old_pid);
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0526 V5: % outgoing members still hold a current seat', n; END IF;
  SELECT count(*) INTO n FROM _ca_0526_plan pl JOIN essentials.office_current_holder och ON och.politician_id = pl.new_pid
   WHERE NOT pl.is_new;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0526 V5: chamber-movers hold % current seats, expected 1', n; END IF;

  -- V6: drift is unchanged (every office here already had a term), and no plan office is flagged vacant.
  SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged INTO dr
    FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;
  SELECT * INTO b FROM _ca_0526_drift;
  IF dr.unflagged <> b.unflagged OR dr.flagged <> b.flagged THEN
    RAISE EXCEPTION 'CA_0526 V6: drift % / % / % -> % / % / % (expected unchanged)', b.total, b.flagged, b.unflagged, dr.total, dr.flagged, dr.unflagged;
  END IF;
  SELECT count(*) INTO n FROM essentials.offices WHERE id IN (SELECT office_id FROM _ca_0526_plan) AND (is_vacant OR vacant_since IS NOT NULL);
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0526 V6: % plan offices still flagged vacant', n; END IF;

  -- V7: 8 new people exist, active, named as planned.
  SELECT count(*) INTO n FROM _ca_0526_plan pl JOIN essentials.politicians p ON p.id = pl.new_pid
   WHERE pl.is_new AND p.is_active AND p.full_name = pl.new_full AND p.first_name = pl.new_first AND p.last_name = pl.new_last;
  IF n <> 8 THEN RAISE EXCEPTION 'CA_0526 V7: % of 8 new people exist as planned', n; END IF;

  RAISE NOTICE 'CA_0526: 9 HI seats re-seated (8 new people, 1 chamber-movers); Senate 25 + House 51 all held; drift unchanged at % unflagged', dr.unflagged;
END $$;

COMMIT;
