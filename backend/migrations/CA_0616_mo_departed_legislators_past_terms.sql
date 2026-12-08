-- CA_0616 — Missouri: the past terms of the nine legislators who left the nine seats that are vacant today (House 29, 95,
-- 99, 110, 114, 149, 159, 160 and Senate 10), with each one's Open States and LegiScan ids, paired by seat. Every seat
-- stays vacant, as it is today. Two vacancy dates are corrected from the House Journal and the Governor (below).
--
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08 (night-76).
-- STATUS: APPLIED to prod 2026-12-08 under Chris's blanket overnight permission (scripts/apply-migration-file.mjs; drift
--   263 / 28 / 235 -> 254 / 19 / 235). Then votes filled from disk, no LegiScan query: legiscan-member-fill.ts
--   --from-disk --sessions 2169, all nine: votes 0 -> 2,483 (222 / 250 / 335 x6 / 1, equal to their vote-file entries),
--   21 cosponsor rows offered, 165 primary sponsors filled. 2239 (2026): the local disk copy's hash (1ba5bf09…) is not
--   the one the weekly job loaded, so the job's own copy was read from our bucket (legiscan-datasets/MO/2239/
--   98350267063ca6d292085b244d4b07c5.zip, no LegiScan query) and filled --from-disk for Fitzwater, Deaton, Mackey and
--   Crossley only: votes 0 -> 1,405 (193 / 404 / 404 / 404), 13 cosponsor rows offered, 68 sponsors filled. NOT Brown
--   (LegiScan 23316 carries Chris Brown's 2026 votes; see below). Read back by politician_id: equal to the vote files.
--   Task 87 (2026-12-08): the 404 votes 23316 carries in 2239 are Rep. Chris Brown's (HD-016; House Journals); they were
--   filled on him through backend/data/bill-history/legiscan-session-person-routes.tsv (PR #2005), which also makes the
--   weekly job route them to him. This file's 23316 row stays: it is right for Donnie Brown in 2169.
-- Task: bill-history task 76 (.planning/todos/2026-12-08-bill-history-76-vacancy-without-departed-term.md), a follow-up of
-- task 73 (CA_0605, FL SD-39), which listed these nine seats among the offices with no office_terms row.
--
-- WHAT WAS WRONG, AND WHAT WAS NOT
--   The nine seats were NOT hidden from voters. Each is flagged vacant and dated (CC_0298), so each sits in the FLAGGED
--   bucket of offices_missing_terms (a declared vacancy, not drift) and address search shows it as vacant, which is true
--   today. What was missing is their history: no politician row exists for any of the nine members who left, so
--   office_holders_as_of() answered "nobody" for 2023-2026 and the LegiScan seat rule refused their votes in the two MO
--   sessions we hold (2169 = 2025, 2239 = 2026).
--
-- WHO HOLDS THE SEATS TODAY — the chambers' own rosters, curl 2026-12-08 (saved in .planning/research/bill-history/76/web/)
--   * House: house.mo.gov/MemberDetails.aspx?year=2026&code=R&district=NNN for 029 095 099 110 114 149 159 160 each read
--     "Vacant" (103rd General Assembly). ⚠ The House's default grid (MemberGridCluster.aspx) is already the 2027
--     members-elect list (links "year=2027"); those members take office in January 2027 (Mo. Const. art. III, sec. 12,
--     as CA_0554 read it) and are NOT seated here.
--   * Senate: www.senate.mo.gov/senators/ lists "Vacant District 10" (and "Vacant District 18", CA_0554, not touched).
--
-- WHO LEFT, AND WHEN — each date is the member's LAST DAY SERVED; vacant_since is the next day (the first empty day)
--   PRIMARY: the Journal of the Missouri House (documents.house.mo.gov/billtracking/bills<NNN>/jrnpdf/jrnNNN.pdf):
--   * HD-95  Michael O'Donnell. bills251 jrn002 (Jan 9 2025), letter: "effective Wednesday, January 15th, 2025" (appointed
--            Commissioner of Securities). He is in the roll calls of jrn006 (Wednesday Jan 15 2025, "VACANCIES: 000");
--            jrn008 (Jan 21) has "VACANCIES: 001". Last day 2025-01-15; vacant from 2025-01-16 (as stored).
--   * HD-160 Ben Baker. bills251 jrn064 (May 5 2025): "effective on Sunday, May 4, 2025, at 11:59 p.m." (USDA Rural
--            Development). Last day 2025-05-04; vacant from 2025-05-05 (as stored).
--   * HD-149 Donnie Brown. bills251 jrn074 (veto session, Sept 10 2025) and bills254 jrn001 (Sept 3 2025), letter of
--            August 21, 2025: "effective on Sunday, August 31, 2025, at 11:59 p.m." (MoDOT district engineer). Last day
--            2025-08-31; vacant from 2025-09-01. 🔴 STORED vacant_since 2025-08-22 IS WRONG: CC_0298 took Ballotpedia's
--            "date of vacancy" 2025-08-21, which is the LETTER's date, not its effective date. Corrected here.
--   * HD-110 Justin Sparks. bills261 jrn001 (Jan 7 2026): "I hereby resign the office of State Representative effective
--            Monday, November 24th, 2025 at 8:00am" (Department of Homeland Security). He held the seat for part of
--            2025-11-24, so the term ends 2025-11-24 (daterange is by whole day) and vacant_since stays 2025-11-25 (as
--            stored). Decision recorded in the task file.
--   * HD-159 Dirk Deaton. bills261 jrn073 (veto session, Sept 16 2026): "effective Sunday, August 9, 2026, at 11:59
--            p.m." Last day 2026-08-09; vacant from 2026-08-10 (as stored).
--   * HD-99  Ian Mackey. bills261 jrn073: "effective at 11:59 p.m., August 31, 2026". Last day 2026-08-31; vacant from
--            2026-09-01 (as stored).
--   * HD-29  Aaron Crossley. bills261 jrn073: "effective at 11:59 p.m. on August 31, 2026, as state representative for the
--            29th House District". Last day 2026-08-31; vacant from 2026-09-01 (as stored).
--   * HD-114 Ken Waller, DIED. Governor Kehoe's release of August 29, 2025 (governor.mo.gov/press-releases/archive/
--            governor-kehoe-orders-flags-fly-half-staff-honor-state-representative, curl 2026-12-08): "On August 24,
--            Representative Waller, 63, passed away in his residence after suffering a medical emergency." The House
--            held "a moment of remembrance in honor of Representative Ken Waller" (bills254 jrn005). Last day 2025-08-24;
--            vacant from 2025-08-25. 🔴 STORED vacant_since 2025-08-24 IS ONE DAY EARLY (Ballotpedia 2025-08-23 + 1).
--            Corrected here.
--   * SD-10  Travis Fitzwater. www.senate.mo.gov/senators/PastSenators?id=269 (curl 2026-12-08): "Senator Fitzwater
--            resigned his seat on 05-15-2026", "Years of Service: 2023-2026". Read as his last day, as CC_0298 and CA_0554
--            did; his last LegiScan vote is 2026-05-15. Vacant from 2026-05-16 (as stored).
--
-- THE START DATE: 2023-01-04 for all nine, on CC_0177's MO convention (every MO legislative term carries 2023-01-04 or
--   2025-01-08: the first day the 2022 district plan had officeholders). Each of the eight House members is certified
--   for his district in the House Journal, 102nd General Assembly, FIRST DAY, WEDNESDAY, JANUARY 4, 2023 (bills231
--   jrn001: "29th Aaron Crossley", "95th Michael A. O'Donnell", "99th Ian Mackey", "110th Justin Sparks", "114th Ken
--   Waller", "149th Donnie Brown", "159th Dirk Deaton", "160th Ben Baker"), and again on 2025-01-08 (bills251 jrn001),
--   so the service is continuous: one term per person. Fitzwater: Senate 2023-2026 (his Senate page). Earlier service in
--   pre-2022 districts (O'Donnell, Mackey HD-87, Deaton, Baker since 2019; Fitzwater HD-49) is a different district and is
--   not written. 'day' precision, how_started 'elected'.
--
-- HOW IT IS WRITTEN: the helpers. seat_officeholder(office, person, 2023-01-04) — each office holds no term, so nothing is
--   closed — then vacate_office(office, first_empty_day, …) closes it at first_empty_day - 1. vacate_office keeps the
--   stored vacant_since (COALESCE), so the two corrections are an explicit UPDATE after it.
--
-- PEOPLE: all nine are new, and no duplicate is created (read 2026-12-08).
--   Searched by name (first-name prefix + last name, and full_name pattern) and by id: no row for any of the nine.
--   Namesakes found and NOT used: "Justin Sparks" f96cca60-f8f7-585b-9976-a498ab16ec50 is the Boone County, Indiana
--   Coroner (his one term), not the Missouri representative; "Mike Sparks" is a Tennessee representative; Chris Brown
--   (MO HD-16, LegiScan 22386), Ben Brown, Ken Brown, Doug Baker, Jennifer Crossley, John Deaton are other people.
--   None of the 18 ids below is on any politician (id map, read 2026-12-08). Written is_active = true (as CA_0605,
--   CA_0567, CA_0564 wrote outgoing members); names as the House / Senate print them; no party, no external_id.
--
-- THE IDS, PAIRED BY SEAT (ADR 0009: a secondary id by seat, never by name alone)
--   Open States (people @ dc7154ac, data/mo/retired/): each person's role is lower (upper for Fitzwater) in exactly the
--   district written here, from 2023-01-04 (2019-01-09 for the members first elected in 2018). Their end_dates are
--   Open States' retirement-scrape dates (2025-02-03 … 2026-09-09), not departures: the Journal dates above are used.
--   LegiScan (local dataset copies, no LegiScan query: .planning/research/legiscan-cache/datasets/MO-2169, MO-2239):
--   each person's file names the same chamber and district; every vote of theirs in 2169 falls inside the term written
--   here (V7 checks the first and last).
--   🔴 LEGISCAN 23316 (Donnie Brown) CARRIES CHRIS BROWN'S 2026 VOTES. In MO-2239 (2026), 23316 appears on all 404 House
--   roll calls (2026-02-03 … 2026-05-15) and 22386 (Chris Brown, HD-16, who sits) on none; in 2169 both appear on all
--   335. Donnie Brown left on 2025-08-31. So the id is linked here (his 2025 votes are his), but his votes are filled for
--   2169 ONLY, never 2239. Reported to Chris as a follow-up (Chris Brown's 2026 votes are probably missing).
--
-- WHAT THIS FILE OVERWRITES (old values, read 2026-12-08)
--   offices.vacant_since, House 149 (d235998c-e374-4ee2-94f1-225155b0807c): 2025-08-22 00:00+00 -> 2025-09-01.
--   offices.vacant_since, House 114 (098cea75-1ca5-4e14-84c8-eb180f12113b): 2025-08-24 00:00+00 -> 2025-08-25.
--   Nothing else: the other seven keep is_vacant = true and their vacant_since (V4 asserts each). Descriptions are NULL
--   before and after. Added: 9 politicians, 9 office_terms, 18 legislative_politician_id_map rows.
--
-- DRIFT (offices_missing_terms, total / flagged / unflagged): 263 / 28 / 235 read 2026-12-08. The nine offices leave the
--   view because each now holds a (closed) term: expected 254 / 19 / 235. UNFLAGGED does not move. V5 compares with the
--   values read inside this transaction before any write.
--
-- OTHER MIGRATIONS NAMING THESE OFFICES: CC_0298 (wrote the vacancy dates) only (grep of migrations/, 2026-12-08).
--
-- ROLLBACK (in this order):
--   delete the filled votes and sponsor rows by politician_id (the nine ids below) in sessions 2169 and 2239, then
--   DELETE FROM essentials.legislative_politician_id_map WHERE source LIKE '%(CA_0616)';
--   DELETE FROM essentials.office_terms WHERE politician_id IN (<the nine pids below>);
--   DELETE FROM essentials.politicians WHERE id IN (<the nine pids below>);
--   UPDATE essentials.offices SET vacant_since = '2025-08-22 00:00+00' WHERE id = 'd235998c-e374-4ee2-94f1-225155b0807c';
--   UPDATE essentials.offices SET vacant_since = '2025-08-24 00:00+00' WHERE id = '098cea75-1ca5-4e14-84c8-eb180f12113b';
--
-- AFTER APPLY: legiscan-member-fill.ts --from-disk for 2169 (all nine) and 2239 (Fitzwater, Deaton, Mackey, Crossley —
--   NOT Brown).
--
-- CONTROLS: each a rolled-back dry run with one tamper, watched failing on its own gate's message; list in the task file.

BEGIN;

CREATE TEMP TABLE _ca_0616 (
  pid uuid PRIMARY KEY, office_id uuid NOT NULL UNIQUE, dtype text NOT NULL, label text NOT NULL, geo_id text NOT NULL,
  full_name text NOT NULL, first_name text NOT NULL, last_name text NOT NULL,
  first_vacant date NOT NULL, how_ended text NOT NULL, old_vacant date NOT NULL,
  legiscan_id text NOT NULL, openstates_id text NOT NULL, first_vote date NOT NULL, last_vote date NOT NULL,
  vac_src text NOT NULL
) ON COMMIT DROP;
INSERT INTO _ca_0616 VALUES
  ('2f19e3ee-ed5e-4b32-916f-3b27578a4812', 'fbb76a0d-118c-472a-8c47-44a92ad4106c', 'STATE_LOWER', 'State House District 95', '29095',
   'Michael O''Donnell', 'Michael', 'O''Donnell', DATE '2025-01-16', 'resigned', DATE '2025-01-16',
   '20716', 'ocd-person/538f6002-cdea-4972-9f8e-50effc9fb84f', DATE '2025-01-14', DATE '2025-01-14',
   'Journal of the Missouri House, 103rd GA, bills251 jrn002 (2025-01-09): letter "effective Wednesday, January 15th, 2025"; in the roll calls of jrn006 (2025-01-15). Last day 2025-01-15. CA_0616'),
  ('cd063f5b-a9a6-4588-a602-a79892723373', 'b02f28d3-2ebb-47d7-8e2a-a46f9208d4ed', 'STATE_LOWER', 'State House District 160', '29160',
   'Ben Baker', 'Ben', 'Baker', DATE '2025-05-05', 'resigned', DATE '2025-05-05',
   '19920', 'ocd-person/77aeecd6-a8b9-446f-b361-88b07026555c', DATE '2025-01-14', DATE '2025-05-01',
   'Journal of the Missouri House, 103rd GA, bills251 jrn064 (2025-05-05): "effective on Sunday, May 4, 2025, at 11:59 p.m." Last day 2025-05-04. CA_0616'),
  ('a625f249-b668-43dd-ac58-5322c38a3502', 'd235998c-e374-4ee2-94f1-225155b0807c', 'STATE_LOWER', 'State House District 149', '29149',
   'Donnie Brown', 'Donnie', 'Brown', DATE '2025-09-01', 'resigned', DATE '2025-08-22',
   '23316', 'ocd-person/0cb45c52-5b3d-4bfb-a65c-41fd9462e548', DATE '2025-01-14', DATE '2025-05-15',
   'Journal of the Missouri House, 103rd GA, bills251 jrn074 (2025-09-10) and bills254 jrn001 (2025-09-03): letter of 2025-08-21 "effective on Sunday, August 31, 2025, at 11:59 p.m." Last day 2025-08-31. CA_0616'),
  ('86399bd1-1e67-43cc-b093-6cfc0ec103e2', '098cea75-1ca5-4e14-84c8-eb180f12113b', 'STATE_LOWER', 'State House District 114', '29114',
   'Ken Waller', 'Ken', 'Waller', DATE '2025-08-25', 'died', DATE '2025-08-24',
   '24149', 'ocd-person/f7a04349-8ead-478a-880e-8d87aa5e3192', DATE '2025-01-14', DATE '2025-05-15',
   'Office of Governor Mike Kehoe, release 2025-08-29 (governor.mo.gov/press-releases/archive/governor-kehoe-orders-flags-fly-half-staff-honor-state-representative): "On August 24, Representative Waller, 63, passed away". Last day 2025-08-24. CA_0616'),
  ('aed4ae1c-e5b4-4275-8ae2-3a6e9487ef6e', '00fd7ce7-8c65-41df-8195-4d4beaec6ff9', 'STATE_LOWER', 'State House District 110', '29110',
   'Justin Sparks', 'Justin', 'Sparks', DATE '2025-11-25', 'resigned', DATE '2025-11-25',
   '23197', 'ocd-person/3d236739-37ea-4cdb-8f3b-513b12a47d16', DATE '2025-01-14', DATE '2025-05-15',
   'Journal of the Missouri House, 103rd GA, bills261 jrn001 (2026-01-07): "I hereby resign the office of State Representative effective Monday, November 24th, 2025 at 8:00am". Held part of 2025-11-24, so the term ends that day. CA_0616'),
  ('43844702-19b8-4984-8ccc-c2b9e728e5cd', '3ba25074-8a38-4575-a7ba-7b57655bf30c', 'STATE_LOWER', 'State House District 159', '29159',
   'Dirk Deaton', 'Dirk', 'Deaton', DATE '2026-08-10', 'resigned', DATE '2026-08-10',
   '20705', 'ocd-person/914b9a95-6dd2-4d1d-8dc4-eed597b02e53', DATE '2025-01-14', DATE '2026-05-15',
   'Journal of the Missouri House, 103rd GA, bills261 jrn073 (2026-09-16): "effective Sunday, August 9, 2026, at 11:59 p.m." Last day 2026-08-09. CA_0616'),
  ('1adf6ea3-c0f1-4868-bede-48b3f154515f', 'cb68712d-a0fe-40ee-9633-d4a70e871af6', 'STATE_LOWER', 'State House District 99', '29099',
   'Ian Mackey', 'Ian', 'Mackey', DATE '2026-09-01', 'resigned', DATE '2026-09-01',
   '20714', 'ocd-person/b93bdb73-001b-43ed-a436-99ad2efe4937', DATE '2025-01-14', DATE '2026-05-15',
   'Journal of the Missouri House, 103rd GA, bills261 jrn073 (2026-09-16): "effective at 11:59 p.m., August 31, 2026". Last day 2026-08-31. CA_0616'),
  ('bad16930-9485-4c6f-a0a2-291fe0a8679c', '5453d70c-f2ed-4457-a7ad-161572ab0f31', 'STATE_LOWER', 'State House District 29', '29029',
   'Aaron Crossley', 'Aaron', 'Crossley', DATE '2026-09-01', 'resigned', DATE '2026-09-01',
   '23194', 'ocd-person/ba6eb394-0402-49ba-9917-c5618d8a1589', DATE '2025-01-14', DATE '2026-05-15',
   'Journal of the Missouri House, 103rd GA, bills261 jrn073 (2026-09-16): "effective at 11:59 p.m. on August 31, 2026, as state representative for the 29th House District". Last day 2026-08-31. CA_0616'),
  ('1caf465b-72b0-476b-a4c1-8f9824695e58', '428ad552-a2ab-4288-9d8f-155d82a832d6', 'STATE_UPPER', 'State Senate District 10', '29010',
   'Travis Fitzwater', 'Travis', 'Fitzwater', DATE '2026-05-16', 'resigned', DATE '2026-05-16',
   '17512', 'ocd-person/0889a1d5-7416-4391-b235-6c7772dc5ce2', DATE '2025-01-09', DATE '2026-05-15',
   'Missouri Senate, www.senate.mo.gov/senators/PastSenators?id=269 (read 2026-12-08): "Senator Fitzwater resigned his seat on 05-15-2026" (last day). CA_0616');

CREATE TEMP TABLE _ca_0616_src ON COMMIT DROP AS SELECT
  'Missouri General Assembly. Certified for this district in the first-day Journals of the 102nd GA (Wednesday, January 4, 2023; documents.house.mo.gov/billtracking/bills231/jrnpdf/jrn001.pdf) and the 103rd GA (Wednesday, January 8, 2025; bills251 jrn001); Senate: www.senate.mo.gov/senators/PastSenators?id=269, Years of Service 2023-2026. Occupancy start on CC_0177''s convention (2023-01-04, the first day the 2022 district plan had officeholders). One continuous term. CA_0616'::text AS src;

CREATE TEMP TABLE _ca_0616_drift ON COMMIT DROP AS
SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged
  FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;

-- P1-P5: the world is what the header says, before anything is written.
DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM _ca_0616;
  IF n <> 9 THEN RAISE EXCEPTION 'CA_0616 P0: % planned rows, expected 9', n; END IF;

  -- P1: each pinned office is the MO seat named in its row.
  SELECT count(*) INTO n FROM _ca_0616 a
    JOIN essentials.offices o ON o.id = a.office_id AND upper(o.representing_state) = 'MO'
     AND o.title = CASE a.dtype WHEN 'STATE_UPPER' THEN 'Senator' ELSE 'Representative' END
    JOIN essentials.districts dd ON dd.id = o.district_id AND dd.district_type = a.dtype AND dd.label = a.label AND dd.geo_id = a.geo_id;
  IF n <> 9 THEN RAISE EXCEPTION 'CA_0616 P1: % of 9 pinned offices are the MO seats the plan names', n; END IF;

  -- P2: each seat holds no term and is flagged vacant from the stored date the header records.
  SELECT count(*) INTO n FROM _ca_0616 a JOIN essentials.offices o ON o.id = a.office_id
   WHERE o.is_vacant AND o.vacant_since::date = a.old_vacant
     AND NOT EXISTS (SELECT 1 FROM essentials.office_terms ot WHERE ot.office_id = o.id);
  IF n <> 9 THEN RAISE EXCEPTION 'CA_0616 P2: % of 9 seats are as the header records (no term; flagged vacant from the stored date)', n; END IF;

  -- P3: all nine are new: uuid unused, and no row with the same first-name prefix and last name (the one known namesake,
  -- the Boone County IN coroner Justin Sparks, is excluded by id and checked to be that coroner).
  SELECT count(*) INTO n FROM _ca_0616 a
   WHERE EXISTS (SELECT 1 FROM essentials.politicians p WHERE p.id = a.pid)
      OR EXISTS (SELECT 1 FROM essentials.politicians p
                  WHERE p.id <> 'f96cca60-f8f7-585b-9976-a498ab16ec50'
                    AND ((lower(btrim(p.last_name)) = lower(a.last_name) AND lower(btrim(p.first_name)) LIKE lower(left(a.first_name, 3)) || '%')
                         OR p.full_name ILIKE '%' || a.first_name || '%' || replace(a.last_name, '''', '_') || '%'));
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0616 P3: % of the nine are not new (uuid used, or a row with that name exists)', n; END IF;
  SELECT count(*) INTO n FROM essentials.office_terms t JOIN essentials.offices o ON o.id = t.office_id
   WHERE t.politician_id = 'f96cca60-f8f7-585b-9976-a498ab16ec50' AND (upper(o.representing_state) <> 'IN' OR o.title <> 'Coroner');
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0616 P3: the namesake Justin Sparks f96cca60 holds a seat other than the Indiana coroner'; END IF;

  -- P4: none of the 18 ids is on any politician.
  SELECT count(*) INTO n FROM _ca_0616 a JOIN essentials.legislative_politician_id_map m
      ON (m.id_type = 'legiscan' AND m.id_value = a.legiscan_id) OR (m.id_type = 'openstates' AND m.id_value = a.openstates_id);
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0616 P4: % of the 18 ids are already on a politician', n; END IF;

  -- P5: before, the MO House has 154 held seats and the Senate 32.
  SELECT count(och.politician_id) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'MO' AND dd.district_type = 'STATE_LOWER';
  IF n <> 154 THEN RAISE EXCEPTION 'CA_0616 P5: MO House has % held seats before, expected 154', n; END IF;
  SELECT count(och.politician_id) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'MO' AND dd.district_type = 'STATE_UPPER';
  IF n <> 32 THEN RAISE EXCEPTION 'CA_0616 P5: MO Senate has % held seats before, expected 32', n; END IF;
END $$;

-- Everyone whose office_terms this file writes: the nine.
CREATE TEMP TABLE _ca_0616_people ON COMMIT DROP AS SELECT pid AS politician_id FROM _ca_0616;

-- @incumbency-decision: gated — writes one closed MO legislative term each for nine new people with no race row; the guard checks none in scope changes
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
   AND rc.politician_id IN (SELECT politician_id FROM _ca_0616_people);

-- The people. The name guard is lifted for one row only: Justin Sparks of Missouri is a DIFFERENT person from the Boone
-- County, Indiana coroner Justin Sparks (f96cca60; P3 checks that row holds only the Indiana coroner seat).
INSERT INTO essentials.politicians (id, full_name, first_name, last_name, is_active, source, data_source)
SELECT a.pid, a.full_name, a.first_name, a.last_name, true, s.src, 'manual' FROM _ca_0616 a CROSS JOIN _ca_0616_src s
 WHERE a.full_name <> 'Justin Sparks'
ON CONFLICT (id) DO NOTHING;   -- P3 has already refused a used uuid; V6 checks the rows
SET LOCAL essentials.allow_duplicate_name = 'on';
INSERT INTO essentials.politicians (id, full_name, first_name, last_name, is_active, source, data_source)
SELECT a.pid, a.full_name, a.first_name, a.last_name, true, s.src, 'manual' FROM _ca_0616 a CROSS JOIN _ca_0616_src s
 WHERE a.full_name = 'Justin Sparks'
ON CONFLICT (id) DO NOTHING;
SET LOCAL essentials.allow_duplicate_name = 'off';

-- The terms: seat from 2023-01-04 (no predecessor on any of these offices, so nothing is closed), then vacate.
SELECT essentials.seat_officeholder(a.office_id, a.pid, DATE '2023-01-04', s.src, 'elected', 'day') FROM _ca_0616 a CROSS JOIN _ca_0616_src s;
SELECT essentials.vacate_office(a.office_id, a.first_vacant, a.vac_src, a.how_ended) FROM _ca_0616 a;

-- The two corrected vacancy dates (old values in the header): vacate_office keeps a stored vacant_since.
UPDATE essentials.offices o SET vacant_since = a.first_vacant
  FROM _ca_0616 a WHERE o.id = a.office_id AND a.old_vacant <> a.first_vacant;

-- The ids, by seat.
INSERT INTO essentials.legislative_politician_id_map (id, politician_id, id_type, id_value, verified_at, source, match_method)
SELECT gen_random_uuid(), a.pid, 'openstates', a.openstates_id, now(),
       format('seat: Open States people @dc7154ac data/mo/retired: %s, %s district %s from 2023-01-04 (Open States end dates are scrape dates); MO House Journals / Senate page (read 2026-12-08) name him in this district 2023-%s (CA_0616)',
              a.full_name, CASE a.dtype WHEN 'STATE_UPPER' THEN 'upper' ELSE 'lower' END, ltrim(right(a.geo_id, 3), '0'), extract(year FROM a.first_vacant - 1)),
       'seat'
  FROM _ca_0616 a
 WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m WHERE m.id_type = 'openstates' AND m.id_value = a.openstates_id);
INSERT INTO essentials.legislative_politician_id_map (id, politician_id, id_type, id_value, verified_at, source, match_method)
SELECT gen_random_uuid(), a.pid, 'legiscan', a.legiscan_id, now(),
       format('seat: LegiScan MO people files 2169 (and 2239 where present): %s, %s %s-%s; his MO term 2023-01-04..%s holds his 2169 votes %s..%s (CA_0616)',
              a.full_name, CASE a.dtype WHEN 'STATE_UPPER' THEN 'Sen' ELSE 'Rep' END, CASE a.dtype WHEN 'STATE_UPPER' THEN 'SD' ELSE 'HD' END,
              right(a.geo_id, 3), a.first_vacant - 1, a.first_vote, a.last_vote),
       'seat'
  FROM _ca_0616 a
 WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m WHERE m.id_type = 'legiscan' AND m.id_value = a.legiscan_id);

DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM _ca_0616_people;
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

-- V1-V7: the end state. V1 (history) runs before V2 (shape), so a tamper on the dates reaches the history check first.
DO $$
DECLARE n int; dr record; b record; r record;
BEGIN
  FOR r IN SELECT * FROM _ca_0616 LOOP
    -- V1: today the seat has no holder and the person holds no seat; history names him on 2023-01-04 (first day) and on
    -- his last day; nobody on 2023-01-03 or on the first empty day.
    SELECT count(och.politician_id) INTO n FROM essentials.office_current_holder och WHERE och.office_id = r.office_id;
    IF n <> 0 THEN RAISE EXCEPTION 'CA_0616 V1: % has % current holder(s); it is vacant', r.label, n; END IF;
    SELECT count(*) INTO n FROM essentials.office_current_holder och WHERE och.politician_id = r.pid;
    IF n <> 0 THEN RAISE EXCEPTION 'CA_0616 V1: % holds % current seat(s)', r.full_name, n; END IF;
    SELECT count(*) INTO n FROM essentials.office_holders_as_of(DATE '2023-01-04') h WHERE h.office_id = r.office_id AND h.politician_id = r.pid;
    IF n <> 1 THEN RAISE EXCEPTION 'CA_0616 V1: office_holders_as_of(2023-01-04) does not name % for %', r.full_name, r.label; END IF;
    SELECT count(*) INTO n FROM essentials.office_holders_as_of(r.first_vacant - 1) h WHERE h.office_id = r.office_id AND h.politician_id = r.pid;
    IF n <> 1 THEN RAISE EXCEPTION 'CA_0616 V1: office_holders_as_of(%) does not name % for % on his last day', r.first_vacant - 1, r.full_name, r.label; END IF;
    SELECT count(*) INTO n FROM essentials.office_holders_as_of(DATE '2023-01-03') h WHERE h.office_id = r.office_id AND h.politician_id IS NOT NULL;
    IF n <> 0 THEN RAISE EXCEPTION 'CA_0616 V1: office_holders_as_of(2023-01-03) names % holder(s) for %; the 2022-plan seat begins 2023-01-04', n, r.label; END IF;
    SELECT count(*) INTO n FROM essentials.office_holders_as_of(r.first_vacant) h WHERE h.office_id = r.office_id AND h.politician_id IS NOT NULL;
    IF n <> 0 THEN RAISE EXCEPTION 'CA_0616 V1: office_holders_as_of(%) names % holder(s) for %; it is empty from that day', r.first_vacant, n, r.label; END IF;

    -- V2: the seat holds exactly one term, his, 2023-01-04 to first_vacant - 1 (day, elected, how_ended); he has no other.
    SELECT count(*) INTO n FROM essentials.office_terms ot CROSS JOIN _ca_0616_src s
     WHERE ot.politician_id = r.pid AND ot.office_id = r.office_id AND ot.term_start = DATE '2023-01-04'
       AND ot.term_end = r.first_vacant - 1 AND ot.start_precision = 'day' AND ot.how_started = 'elected'
       AND ot.how_ended = r.how_ended AND ot.source = s.src || ' | vacated: ' || r.vac_src;
    IF n <> 1 THEN RAISE EXCEPTION 'CA_0616 V2: %''s % term is not 2023-01-04 to % (day, elected, %) as planned', r.full_name, r.label, r.first_vacant - 1, r.how_ended; END IF;
    SELECT count(*) INTO n FROM essentials.office_terms ot WHERE ot.office_id = r.office_id;
    IF n <> 1 THEN RAISE EXCEPTION 'CA_0616 V2: % holds % term rows, expected 1', r.label, n; END IF;
    SELECT count(*) INTO n FROM essentials.office_terms ot WHERE ot.politician_id = r.pid;
    IF n <> 1 THEN RAISE EXCEPTION 'CA_0616 V2: % has % term rows, expected 1', r.full_name, n; END IF;

    -- V4: the seat is flagged vacant from the first empty day (two of them corrected here, seven unchanged).
    SELECT count(*) INTO n FROM essentials.offices o WHERE o.id = r.office_id AND o.is_vacant AND o.vacant_since::date = r.first_vacant
       AND o.description IS NULL;
    IF n <> 1 THEN RAISE EXCEPTION 'CA_0616 V4: % is not flagged vacant from %', r.label, r.first_vacant; END IF;

    -- V6: the person exists as planned; exactly one 'seat' row for each of his two ids, both on him, and no other id rows.
    SELECT count(*) INTO n FROM essentials.politicians p
     WHERE p.id = r.pid AND p.is_active AND p.full_name = r.full_name AND p.first_name = r.first_name AND p.last_name = r.last_name;
    IF n <> 1 THEN RAISE EXCEPTION 'CA_0616 V6: % does not exist as planned', r.full_name; END IF;
    SELECT count(*) INTO n FROM essentials.legislative_politician_id_map m
     WHERE m.politician_id = r.pid OR (m.id_type = 'legiscan' AND m.id_value = r.legiscan_id) OR (m.id_type = 'openstates' AND m.id_value = r.openstates_id);
    IF n <> 2 THEN RAISE EXCEPTION 'CA_0616 V6: % id rows touch % or his ids, expected exactly 2', n, r.full_name; END IF;
    SELECT count(*) INTO n FROM essentials.legislative_politician_id_map m
     WHERE m.politician_id = r.pid AND m.match_method = 'seat' AND m.source LIKE '%(CA_0616)'
       AND ((m.id_type = 'legiscan' AND m.id_value = r.legiscan_id) OR (m.id_type = 'openstates' AND m.id_value = r.openstates_id));
    IF n <> 2 THEN RAISE EXCEPTION 'CA_0616 V6: % does not carry his two ids as seat rows', r.full_name; END IF;

    -- V7: the seat rule's dates: his term covers the first and last votes LegiScan records for him in 2169/2239.
    SELECT count(*) INTO n FROM essentials.office_terms ot
     WHERE ot.politician_id = r.pid AND ot.office_id = r.office_id AND ot.term_start <= r.first_vote AND ot.term_end >= r.last_vote;
    IF n <> 1 THEN RAISE EXCEPTION 'CA_0616 V7: %''s term does not cover his LegiScan votes (% .. %)', r.full_name, r.first_vote, r.last_vote; END IF;
  END LOOP;

  -- V3: MO House still 154 held, Senate 32.
  SELECT count(och.politician_id) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'MO' AND dd.district_type = 'STATE_LOWER';
  IF n <> 154 THEN RAISE EXCEPTION 'CA_0616 V3: MO House has % held seats after, expected 154', n; END IF;
  SELECT count(och.politician_id) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'MO' AND dd.district_type = 'STATE_UPPER';
  IF n <> 32 THEN RAISE EXCEPTION 'CA_0616 V3: MO Senate has % held seats after, expected 32', n; END IF;

  -- V5: drift — the nine offices leave the flagged bucket; UNFLAGGED unchanged (values read in this transaction first).
  SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged INTO dr
    FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;
  SELECT * INTO b FROM _ca_0616_drift;
  IF dr.total <> b.total - 9 OR dr.flagged <> b.flagged - 9 OR dr.unflagged <> b.unflagged THEN
    RAISE EXCEPTION 'CA_0616 V5: drift % / % / % -> % / % / % (expected total and flagged -9, unflagged unchanged)', b.total, b.flagged, b.unflagged, dr.total, dr.flagged, dr.unflagged;
  END IF;

  RAISE NOTICE 'CA_0616: MO 9 departed legislators 2023-01-04..departure + Open States/LegiScan ids (seat); 9 seats vacant; House 154 / Senate 32 held; drift % / % / % -> % / % / %', b.total, b.flagged, b.unflagged, dr.total, dr.flagged, dr.unflagged;
END $$;

COMMIT;
