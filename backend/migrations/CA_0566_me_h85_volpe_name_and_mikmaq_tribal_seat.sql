-- CA_0566 — Maine: correct the House District 85 member's surname (Adrienne Paul -> Adrienne Volpe), and create the
-- Mi'kmaq Nation's tribal House seat, which exists from the 133rd Legislature, seating Anthony Bouchard from 2026-12-02.
--
-- Task 2.9 follow-ups, items A1 and A2 (.planning/todos/2026-12-06-bill-history-2-9-followups.md). Both were left out
-- of CA_0553 (PR #1879) on purpose and named in its header. Item A3 (Attorney General) is NOT in this file: Anne Carney
-- is Attorney General-elect and is not yet sworn, so it waits for the January 2027 list. Senate 29 was re-checked and
-- left as it is. Both are explained under "LEFT OUT" below.
--
-- ─── 1. HOUSE DISTRICT 85: ONE PERSON, TWO SURNAMES ─────────────────────────────────────────────────────────────────
-- We show "Adrienne Paul" (politician 3182dde3-dcd7-41be-a120-be3301e17359, created by CC_0474, seated from 2026-12-01 by
-- CC_0475). The House lists "Adrienne Volpe" for the same seat. Read 2026-12-06, every page asserted on its content:
--   * House member list, 133rd Legislature (legislature.maine.gov/house/house/MemberProfiles/List?legislature=133, 155
--     rows): "Adrienne Volpe State Representative R 85 Standish". No Adrienne Paul on the list. (The only Paul is Reagan
--     Paul, R, House 37, Winterport: a different seat and person; not touched.)
--   * House member profile legislature.maine.gov/house/house/MemberProfiles/Details/3163: "Adrienne Volpe", "Party:
--     Republican", "District: House District 85", "Residence: Standish", Legislative Service "House: 133 1 session",
--     "Occupation: Childcare Owner and Director", "Spouse: Scott Volpe", e-mail adrienne.volpe@legislature.maine.gov.
--   * House Clerk's own "Members Apparently Elected, 133rd Legislature" (Internet Archive copy of
--     legislature.maine.gov/house/Documents/ApparentWinners, "Last Updated: November 27, 2026 - 4:06 PM", from Robert
--     Hunt, Clerk of the House): "85 Adrienne Paul Republican Standish New". The live page is now disabled.
--   * The Legislature's "Orientation for Newly Elected Members" roster (legislature.maine.gov/doc/12790, Group B,
--     2026-11-19): "Adrienne Paul, Representative-Elect".
--   * Secretary of State, "2026 General Candidate List - FINAL" (and the primary list): office SR, district 85, party R,
--     "Paul", "Adrienne", residence "Standish". Secretary of State tabulation "Representative to the Legislature - FINAL":
--     district 85, "Paul, Adrienne" (Republican) 2,384, "Welch, Paul Harris" (Democratic) 2,167.
--   * AP (race 20261103ME20776, candidate 174261, as recorded on race_candidates 2e7e9d85-8b04-40b2-a0e4-d99d60ffb421):
--     Adrienne Paul won.
--   * BallotReady (ballotready.org/people/adrienne-paul): "Pollywogs to Speckled Frogs Childcare and Preschool, Owner
--     (2005 - Present)". Its candidate portrait and the House's portrait (Repository/MemberProfiles/..._VOLPE.jpg) are
--     consistent with one woman (same long straight blonde hair and features); the House image is 152x202, so the photo
--     is supporting evidence only.
--   Why one person: the same office (the House Clerk) lists Adrienne Paul as the apparent winner of District 85 on
--   2026-11-27 and Adrienne Volpe as District 85's member on 2026-12-01; same seat, same first name, same party (R), same
--   town (Standish), same status (new member: "New" / "1 session"), same occupation (childcare owner), and the House's
--   155-row list has no one else for 85 and no Adrienne Paul anywhere. Only one Republican ran in District 85. No source
--   found states the name change itself (a marriage is the likely reason: "Spouse: Scott Volpe"); this file does not
--   claim one.
--   The change: last_name and full_name become Volpe; "Adrienne Paul" goes into alternate_names (the field for a name a
--   member held earlier, read by the roll-call evidence code); a " | renamed CA_0566: ..." note is appended to source.
--   The race_candidates row keeps "Adrienne Paul": that is the name printed on the ballot, and it is a fact about the
--   ballot. party stays NULL (CC_0474 set it NULL on purpose; party on a person is a different decision, not a name fix).
--
-- ─── 2. THE MI'KMAQ NATION'S TRIBAL SEAT ────────────────────────────────────────────────────────────────────────────
-- 3 MRSA sec. 1 (legislature.maine.gov/statutes/3/title3sec1.html, read 2026-12-06): "Beginning with the 133rd
-- Legislature, the Tribal Clerk of the Mi'kmaq Nation shall, on or before the day preceding the meeting of the
-- Legislature, furnish to the Clerk of the preceding House of Representatives a certification, under the seal of the
-- Nation, of the name and residence of the Representative-elect of the Mi'kmaq Nation to the Legislature." [PL 2025,
-- c. 705, Pt. A, sec. 1 (AMD).] 3 MRSA sec. 2 pays "beginning with the First Regular Session of the 133rd Legislature,
-- the member of the Mi'kmaq Nation" as it pays the other three tribal members.
--   ⚠ CC_0294 and ROSTERS.md R12 cite this as "PL 2026 c. 705"; the Revisor's history line says PL 2025, c. 705.
-- Who sits: House member profile legislature.maine.gov/house/house/MemberProfiles/Details/3194, read 2026-12-06:
--   "Anthony Bouchard", "Tribal Representative", "Party: Tribal Member", "District: Non-Voting Tribal Member - Mi'kmaq
--   Nation", "Residence: the Mi'kmaq Nation", Legislative Service "House: 133 1 session"; the 155-row House list shows
--   "Anthony Bouchard Tribal Representative T the Mi'kmaq Nation". Second source: Bangor Daily News, "In a first, all 4
--   Wabanaki Nations seat representatives in Maine Legislature" (2026-12-03): "Mi'kmaq Nation Tribal Rep. Anthony
--   Bouchard take[s] the oath of office Wednesday"; "Anthony Bouchard was sworn in as the first Mi'kmaq tribal
--   representative". The 133rd Legislature convened Wednesday 2026-12-02.
-- Start date 2026-12-02, day precision, how_started 'elected' (the statute's "Representative-elect"): the oath day,
--   the same ruling and the same reading CA_0553 used for the Passamaquoddy and Penobscot members (Chris's ruling:
--   tribal members start on their oath day).
-- The seat is built exactly as migration 1718 built the other three (ADR 0003): a district in the ME House chamber's
--   state with district_type STATE_LOWER, representation_basis 'membership', has_unknown_boundaries true and NO geo_id
--   (enrollment cannot be read from an address, so the seat can never be assigned by address search;
--   check-address-reachability.mjs's membershipGeometryInvariant() fails if it ever gets one); an office in the Maine
--   House of Representatives (chamber 5820521b-cd21-4bf1-9296-fd848230d542), title 'Tribal Representative',
--   representing_state 'ME', voting_powers 'committee_only', is_appointed_position false, and a representation_note in
--   the same words as the other three. party NULL on the person (1718: not a partisan seat). No portrait: maine.gov
--   reserves its photographs (ROSTERS.md R13).
-- New rows only, in existing essentials tables (districts, offices, politicians, office_terms), which already carry their
--   grants and RLS. Nothing is created in public; no table or view is created at all.
--
-- ─── PEOPLE AND NAMESAKES (checked 2026-12-06) ─────────────────────────────────────────────────────────────────────
--   Guard key (lower(first_name), lower(last_name)): ('adrienne','volpe') and ('anthony','bouchard') match no row.
--   Looser search (first name prefix 'adrien', last names Volpe%, Paul, Bouchard): Adrienne Benavidez (CO S21), Adrienne
--   White Carden (GA S7), Adrienne A. Jones (MD), Adrienne Konigar-Macklin (inactive), Michael Bouchard (2026 race row
--   only, no term) — all other people. Positive control: the same query found our Adrienne Paul, Anne M. Carney and
--   Aaron M. Frey. Bouchard is not a mover: "House: 133 1 session".
--
-- ─── LEFT OUT, AND WHY ──────────────────────────────────────────────────────────────────────────────────────────────
--   * Item A3, the Attorney General (office 9c73cf3a-4186-404b-9f34-eae9c0b32308; one term, Aaron M. Frey, undated and
--     open). Its premise ("Carney sworn 2026-12-02") does not hold. The Legislature ELECTED Anne Carney on 2026-12-02,
--     but every source read says Frey still holds the office: WMTW (2026-12-03) "Bellows, Carney and Perry will be
--     sworn in on Jan. 6"; Bangor Daily News (2026-12-03) Carney "will succeed outgoing Attorney General Aaron Frey next
--     month"; WABI (2026-12-02) "Carney will replace Attorney General Aaron Frey, who will reach his term limit at the
--     end of 2026"; the Attorney General's own site (maine.gov/ag, read 2026-12-06) still names "Maine Attorney General
--     Aaron M. Frey" and posts a 12/02/2026 statement as Attorney General. The Senate's own Advance Journal and Calendar
--     for 2026-12-02 (legislature.maine.gov/uploads/visual_edit/s-20261202.pdf, S.O. 5) calls the convention to elect
--     "an Attorney General for the political years 2027 and 2028", so her term is a 2027 one; but the only source for
--     the day, 2027-01-06, is news, and no official record of an oath was found. Left for the January 2027 list (desk
--     ruling, 2026-12-06): write Frey's end and Carney's start when an official oath record exists.
--   * Senate 29 (office 3750b707-2d42-4c26-b9e0-1b1e64c06867), re-checked here and left as CA_0553 wrote it (Carney's
--     133rd term 2026-12-01..2026-12-02 'resigned'; vacant from 2026-12-03). CA_0553's stated reason ("sworn as Attorney
--     General 2026-12-02") does not hold (above). Maine Newsroom (2026-12-01) reports Carney "told me that she would
--     decline the oath" as senator "to speed up the process of replacing her"; if so she never took the 133rd seat and
--     the honest shape is no 133rd term and the seat vacant from 2026-12-01. But that is one reporter's account of an
--     intention, given the day before. The official record does not settle it: the Senate's Advance Journal for
--     2026-12-02 lists her among the 35 certified Senators-elect who "take and subscribe to the oaths of office" (a
--     plan, not a record); the Senate's index ("1 Vacant Seat") and District29 page ("Vacant Senate District 29") show
--     the seat empty without saying since when or why; no 133rd Senate Record is posted (legislature.maine.gov/senate/
--     senate-record/9413 lists the 132nd and earlier), and no Governor's special-election order was found. Not changed.
--   * No open PR and no migration on master after CA_0553 names any office or person in this file (grep of migrations/
--     for the H85 office and person ids, Mi'kmaq, Bouchard and Volpe; gh pr list, 2026-12-06).
--
-- ─── WHAT THIS FILE OVERWRITES ──────────────────────────────────────────────────────────────────────────────────────
--   essentials.politicians 3182dde3-dcd7-41be-a120-be3301e17359, read 2026-12-06:
--     full_name 'Adrienne Paul', first_name 'Adrienne', last_name 'Paul', alternate_names '{}', party NULL,
--     external_id NULL, full_name_manual_override false; source (kept, a suffix is appended):
--     'Winner of the 2026-11-03 general election for State House District 85, Maine. Identity and district corroborated
--     against two Maine sources rather than AP alone: ... Created by CC_0474; NOT seated here.'
--   becomes full_name 'Adrienne Volpe', last_name 'Volpe', alternate_names '{Adrienne Paul}'.
--   Nothing else is overwritten: the rest of the file only inserts.
--
-- ROLLBACK: on 3182dde3-... set full_name 'Adrienne Paul', last_name 'Paul', alternate_names '{}' and strip the
--   ' | renamed CA_0566: ...' suffix from source; delete the office_terms row on office bf1a52a4-06a3-4e51-828f-6445968a80ec,
--   then the office bf1a52a4-..., the district ed6d2c4b-4e13-4258-aca8-94f7d4a193e7 and the politician
--   0a7b6815-1de1-45ac-947f-be209e5cb30f.
--
-- CONTROLS: see the PR. Each gate below was broken once on purpose in a rolled-back dry run (one change per tamper,
--   asserted present before the run) and failed on its own message.

BEGIN;

CREATE TEMP TABLE _ca_0566_k ON COMMIT DROP AS
SELECT '5c538a8f-60c5-462e-b4af-482bf3cada60'::uuid AS h85_office,
       '3182dde3-dcd7-41be-a120-be3301e17359'::uuid AS h85_pid,
       '2e7e9d85-8b04-40b2-a0e4-d99d60ffb421'::uuid AS h85_race_cand,
       '5820521b-cd21-4bf1-9296-fd848230d542'::uuid AS me_house,
       'ed6d2c4b-4e13-4258-aca8-94f7d4a193e7'::uuid AS mk_district,
       'bf1a52a4-06a3-4e51-828f-6445968a80ec'::uuid AS mk_office,
       '0a7b6815-1de1-45ac-947f-be209e5cb30f'::uuid AS mk_pid,
       'Non-Voting Tribal Member - Mi''kmaq Nation'::text AS mk_label,
       DATE '2026-12-02' AS mk_start,
       'A seat reserved for the Mi''kmaq Nation in the Maine House of Representatives. Its holder is chosen by the Nation, not elected by residents of a geographic district, and may introduce bills, serve on committees and vote in committee, but not on the House floor. The seat was created by law (Public Law 2025, chapter 705) beginning with the 133rd Legislature, and was first filled when the Nation''s representative took the oath on 2 December 2026. This does not replace the district representative for anyone; it is additional representation for tribal members.'::text AS mk_note,
       'Maine House member profile legislature.maine.gov/house/house/MemberProfiles/Details/3194, read 2026-12-06: "Anthony Bouchard", "Tribal Representative", "District: Non-Voting Tribal Member - Mi''kmaq Nation", "Residence: the Mi''kmaq Nation", Legislative Service "House: 133 1 session"; the 133rd Legislature member list (legislature.maine.gov/house/house/MemberProfiles/List?legislature=133) shows "Anthony Bouchard Tribal Representative T the Mi''kmaq Nation". The seat exists from the 133rd Legislature: 3 MRSA sec. 1 ("Beginning with the 133rd Legislature, the Tribal Clerk of the Mi''kmaq Nation shall ... furnish ... a certification ... of the name and residence of the Representative-elect of the Mi''kmaq Nation to the Legislature", PL 2025, c. 705, Pt. A, sec. 1), read 2026-12-06. Second source: Bangor Daily News ("In a first, all 4 Wabanaki Nations seat representatives in Maine Legislature", 2026-12-03): "Anthony Bouchard was sworn in as the first Mi''kmaq tribal representative", taking "the oath of office Wednesday", i.e. 2026-12-02, the day the 133rd Legislature convened. Tribal members start on their oath day (as CA_0553). CA_0566'::text AS mk_src,
       ' | renamed CA_0566: last name Paul -> Volpe. The House lists this member as "Adrienne Volpe" (member list for the 133rd Legislature and profile legislature.maine.gov/house/house/MemberProfiles/Details/3163: House District 85, Republican, Standish, "House: 133 1 session", "Spouse: Scott Volpe"), read 2026-12-06; the House Clerk''s "Members Apparently Elected" list of 2026-11-27 and the Secretary of State''s candidate list and tabulation name the same District 85 Republican winner from Standish "Adrienne Paul". One person; "Adrienne Paul" kept in alternate_names.'::text AS rename_note;

CREATE TEMP TABLE _ca_0566_drift ON COMMIT DROP AS
SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged
  FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;

-- P1-P5: the world is what the header says, before anything is written.
DO $$
DECLARE n int; k record;
BEGIN
  SELECT * INTO k FROM _ca_0566_k;

  -- P1: House District 85 is held from 2026-12-01 by the row named Adrienne Paul, with the values the header records.
  SELECT count(*) INTO n
    FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
    JOIN essentials.politicians p ON p.id = och.politician_id
   WHERE o.id = k.h85_office AND upper(o.representing_state) = 'ME' AND dd.label = 'State House District 85'
     AND o.title = 'Representative' AND NOT o.is_vacant AND och.term_start = DATE '2026-12-01'
     AND p.id = k.h85_pid AND p.full_name = 'Adrienne Paul' AND p.first_name = 'Adrienne' AND p.last_name = 'Paul'
     AND p.alternate_names = '{}'::text[] AND p.is_active AND p.party IS NULL;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0566 P1: House District 85 is not held from 2026-12-01 by the Adrienne Paul row the header records'; END IF;

  -- P2: the new names are unused on the name guard's key (no active Adrienne Volpe; no active Anthony Bouchard), and the
  -- old key (adrienne, paul) names only our row.
  SELECT count(*) INTO n FROM essentials.politicians p WHERE p.is_active
     AND ((lower(btrim(p.first_name)) = 'adrienne' AND lower(btrim(p.last_name)) = 'volpe')
       OR (lower(btrim(p.first_name)) = 'anthony'  AND lower(btrim(p.last_name)) = 'bouchard'));
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0566 P2: % active row(s) already carry the name Adrienne Volpe or Anthony Bouchard', n; END IF;
  SELECT count(*) INTO n FROM essentials.politicians p
   WHERE lower(btrim(p.first_name)) = 'adrienne' AND lower(btrim(p.last_name)) = 'paul' AND p.id <> k.h85_pid;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0566 P2: % other row(s) named Adrienne Paul exist', n; END IF;

  -- P3: no Mi'kmaq seat exists yet; Maine has exactly the 3 membership seats migration 1718 built, all held, none with a
  -- geo_id; the ME House chamber holds 154 offices.
  SELECT count(*) INTO n FROM essentials.districts d
   WHERE d.label ILIKE '%mi_kmaq%' OR d.id = k.mk_district;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0566 P3: a Mi''kmaq district already exists (% rows)', n; END IF;
  SELECT count(*) INTO n FROM essentials.offices o
   WHERE o.representation_note ILIKE '%mi_kmaq%' OR o.id = k.mk_office;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0566 P3: a Mi''kmaq office already exists (% rows)', n; END IF;
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts d ON d.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE o.chamber_id = k.me_house AND d.representation_basis = 'membership' AND d.geo_id IS NULL
     AND o.voting_powers = 'committee_only' AND och.politician_id IS NOT NULL;
  IF n <> 3 THEN RAISE EXCEPTION 'CA_0566 P3: ME House has % held membership seats before, expected 3', n; END IF;
  SELECT count(*) INTO n FROM essentials.offices o WHERE o.chamber_id = k.me_house;
  IF n <> 154 THEN RAISE EXCEPTION 'CA_0566 P3: ME House chamber has % offices before, expected 154', n; END IF;

  -- P4: the new person's uuid is unused.
  SELECT count(*) INTO n FROM essentials.politicians p WHERE p.id = k.mk_pid;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0566 P4: politician id % is already used', k.mk_pid; END IF;

  -- P5: the two offices this file deliberately leaves alone are as the header says. Senate 29: vacant from 2026-12-03,
  -- Carney's 133rd term 2026-12-01..2026-12-02 'resigned' (CA_0553). Attorney General: one open term, Aaron M. Frey.
  SELECT count(*) INTO n
    FROM essentials.offices o JOIN essentials.office_terms ot ON ot.office_id = o.id
   WHERE o.id = '3750b707-2d42-4c26-b9e0-1b1e64c06867'::uuid AND o.is_vacant AND o.vacant_since::date = DATE '2026-12-03'
     AND ot.id = '5edef9b7-f515-45ac-8148-db1937fb957c'::uuid AND ot.politician_id = '0b0e2f33-d54b-486b-abe8-70c30b7c33eb'::uuid
     AND ot.term_start = DATE '2026-12-01' AND ot.term_end = DATE '2026-12-02' AND ot.how_ended = 'resigned'
     AND NOT EXISTS (SELECT 1 FROM essentials.office_current_holder och WHERE och.office_id = o.id AND och.politician_id IS NOT NULL);
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0566 P5: Senate 29 is not as CA_0553 left it (vacant from 2026-12-03, Carney 2026-12-01..2026-12-02 resigned)'; END IF;
  SELECT count(*) INTO n
    FROM essentials.office_terms ot
   WHERE ot.office_id = '9c73cf3a-4186-404b-9f34-eae9c0b32308'::uuid;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0566 P5: the Attorney General office holds % terms, expected 1 (Frey)', n; END IF;
  SELECT count(*) INTO n
    FROM essentials.office_current_holder och
   WHERE och.office_id = '9c73cf3a-4186-404b-9f34-eae9c0b32308'::uuid AND och.politician_id = 'ab5f50b9-ba9d-4a6a-9f3e-1ff966395fe0'::uuid;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0566 P5: the Attorney General office is not held by Aaron M. Frey'; END IF;
END $$;

-- @incumbency-decision: gated — opens 1 term from 2026-12-02 for a new person (Anthony Bouchard) on a new office, and renames 1 person without touching any term; the guard checks no race row in scope changes
CREATE TEMP TABLE _ca_0566_people ON COMMIT DROP AS
SELECT mk_pid AS politician_id FROM _ca_0566_k UNION SELECT h85_pid FROM _ca_0566_k;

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
   AND rc.politician_id IN (SELECT politician_id FROM _ca_0566_people);

-- 1. House District 85: the surname.
UPDATE essentials.politicians p
   SET full_name = 'Adrienne Volpe', last_name = 'Volpe', alternate_names = ARRAY['Adrienne Paul']::text[],
       source = coalesce(p.source, '') || k.rename_note
  FROM _ca_0566_k k
 WHERE p.id = k.h85_pid AND p.full_name = 'Adrienne Paul' AND p.last_name = 'Paul';

-- 2. The Mi'kmaq Nation's seat: district, office, person, term (the shape migration 1718 gave the other three).
INSERT INTO essentials.districts (id, label, district_type, state, representation_basis, has_unknown_boundaries)
SELECT mk_district, mk_label, 'STATE_LOWER', 'me', 'membership', true FROM _ca_0566_k;

INSERT INTO essentials.offices (id, district_id, chamber_id, title, representing_state, voting_powers, representation_note,
                                is_appointed_position, is_vacant)
SELECT mk_office, mk_district, me_house, 'Tribal Representative', 'ME', 'committee_only', mk_note, false, false FROM _ca_0566_k;

INSERT INTO essentials.politicians (id, full_name, first_name, last_name, is_active, source, data_source)
SELECT mk_pid, 'Anthony Bouchard', 'Anthony', 'Bouchard', true, mk_src, 'manual' FROM _ca_0566_k;

-- A new office has no predecessor, so seat_officeholder only inserts. The office was created is_vacant = false.
SELECT essentials.seat_officeholder(k.mk_office, k.mk_pid, k.mk_start, k.mk_src, 'elected', 'day') FROM _ca_0566_k k;

DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM _ca_0566_people;
  SELECT count(DISTINCT politician_id), count(*) INTO v_people, v_scoped FROM incumbency_before;

  -- 🔴 AN EMPTY SCOPE PASSES EVERYTHING BELOW VACUOUSLY, AND IT HAS TWO OPPOSITE CAUSES. Either
  -- nobody you touched has run recently — the common, correct case — or your plan table is not the
  -- one the scope subquery reads, in which case this gate is switched off and looks identical.
  -- Counting the PLAN separately is what tells them apart.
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
DECLARE n int; k record; dr record; b record;
BEGIN
  SELECT * INTO k FROM _ca_0566_k;

  -- V1: House District 85 is held from 2026-12-01 by the same row, now named Adrienne Volpe, with Adrienne Paul kept
  -- as an alternate name and the rename marked in its source; the ballot row keeps the ballot name.
  SELECT count(*) INTO n
    FROM essentials.office_current_holder och JOIN essentials.politicians p ON p.id = och.politician_id
   WHERE och.office_id = k.h85_office AND och.term_start = DATE '2026-12-01' AND p.id = k.h85_pid
     AND p.full_name = 'Adrienne Volpe' AND p.first_name = 'Adrienne' AND p.last_name = 'Volpe'
     AND p.alternate_names = ARRAY['Adrienne Paul']::text[] AND p.is_active AND p.party IS NULL
     AND p.source LIKE '%| renamed CA_0566: last name Paul -> Volpe.%';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0566 V1: House District 85 is not held by the renamed row (Adrienne Volpe, alternate Adrienne Paul, marked)'; END IF;
  SELECT count(*) INTO n FROM essentials.race_candidates rc
   WHERE rc.id = k.h85_race_cand AND rc.full_name = 'Adrienne Paul' AND rc.politician_id = k.h85_pid;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0566 V1: the District 85 ballot row no longer reads Adrienne Paul'; END IF;

  -- V2: the Mi'kmaq seat is built like the other three: membership district with no geo_id, committee_only office in
  -- the ME House with the planned note, not flagged vacant.
  SELECT count(*) INTO n
    FROM essentials.offices o JOIN essentials.districts d ON d.id = o.district_id
   WHERE o.id = k.mk_office AND d.id = k.mk_district AND d.label = k.mk_label AND d.district_type = 'STATE_LOWER'
     AND d.state = 'me' AND d.representation_basis = 'membership' AND d.geo_id IS NULL AND d.has_unknown_boundaries
     AND o.chamber_id = k.me_house AND o.title = 'Tribal Representative' AND o.representing_state = 'ME'
     AND o.voting_powers = 'committee_only' AND o.representation_note = k.mk_note AND NOT o.is_appointed_position
     AND NOT o.is_vacant AND o.vacant_since IS NULL;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0566 V2: the Mi''kmaq seat is not the planned membership district and committee_only office'; END IF;

  -- V3: its one term: Anthony Bouchard from 2026-12-02, day precision, elected, open, with the planned source.
  SELECT count(*) INTO n FROM essentials.office_terms ot WHERE ot.office_id = k.mk_office;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0566 V3: the Mi''kmaq seat holds % terms, expected 1', n; END IF;
  SELECT count(*) INTO n
    FROM essentials.office_current_holder och JOIN essentials.office_terms ot ON ot.office_id = och.office_id
    JOIN essentials.politicians p ON p.id = ot.politician_id
   WHERE och.office_id = k.mk_office AND och.politician_id = k.mk_pid AND ot.term_start = k.mk_start
     AND ot.start_precision = 'day' AND ot.how_started = 'elected' AND ot.term_end IS NULL AND ot.source = k.mk_src
     AND p.full_name = 'Anthony Bouchard' AND p.first_name = 'Anthony' AND p.last_name = 'Bouchard' AND p.is_active
     AND p.party IS NULL;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0566 V3: the Mi''kmaq seat does not resolve to Anthony Bouchard from 2026-12-02 as planned'; END IF;

  -- V4: Maine after: 4 held membership seats, none with a geo_id; 155 ME House offices; Senate 34, House 151 district
  -- seats and 4 tribal seats held; nobody in two seats.
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts d ON d.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE o.chamber_id = k.me_house AND d.representation_basis = 'membership' AND d.geo_id IS NULL
     AND o.voting_powers = 'committee_only' AND och.politician_id IS NOT NULL;
  IF n <> 4 THEN RAISE EXCEPTION 'CA_0566 V4: ME House has % held membership seats after, expected 4', n; END IF;
  SELECT count(*) INTO n FROM essentials.districts d WHERE d.representation_basis <> 'residency' AND d.geo_id IS NOT NULL;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0566 V4: % membership district(s) carry a geo_id', n; END IF;
  SELECT count(*) INTO n FROM essentials.offices o WHERE o.chamber_id = k.me_house;
  IF n <> 155 THEN RAISE EXCEPTION 'CA_0566 V4: ME House chamber has % offices after, expected 155', n; END IF;
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'ME' AND dd.district_type = 'STATE_UPPER' AND och.politician_id IS NOT NULL;
  IF n <> 34 THEN RAISE EXCEPTION 'CA_0566 V4: ME Senate has % held seats after, expected 34', n; END IF;
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'ME' AND dd.district_type = 'STATE_LOWER' AND o.title = 'Representative' AND och.politician_id IS NOT NULL;
  IF n <> 151 THEN RAISE EXCEPTION 'CA_0566 V4: ME House has % held district seats after, expected 151', n; END IF;
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'ME' AND dd.district_type = 'STATE_LOWER' AND o.title = 'Tribal Representative' AND och.politician_id IS NOT NULL;
  IF n <> 4 THEN RAISE EXCEPTION 'CA_0566 V4: ME has % held tribal seats after, expected 4', n; END IF;
  SELECT count(DISTINCT och.politician_id) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'ME' AND dd.district_type IN ('STATE_UPPER', 'STATE_LOWER');
  IF n <> 189 THEN RAISE EXCEPTION 'CA_0566 V4: % distinct people hold the 189 held ME seats: someone holds two', n; END IF;

  -- V5: every non-residency seat carries its explanation (1718's rule, which no CHECK can express across tables).
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts d ON d.id = o.district_id
   WHERE d.representation_basis <> 'residency' AND (o.representation_note IS NULL OR length(o.representation_note) < 80);
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0566 V5: % non-residency seat(s) lack a representation_note', n; END IF;

  -- V6: drift unchanged (the new office has a term, so it never enters offices_missing_terms).
  SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged INTO dr
    FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;
  SELECT * INTO b FROM _ca_0566_drift;
  IF dr.total <> b.total OR dr.flagged <> b.flagged OR dr.unflagged <> b.unflagged THEN
    RAISE EXCEPTION 'CA_0566 V6: drift % / % / % -> % / % / % (expected unchanged)', b.total, b.flagged, b.unflagged, dr.total, dr.flagged, dr.unflagged;
  END IF;

  RAISE NOTICE 'CA_0566: House 85 renamed Adrienne Volpe; Mi''kmaq seat created, Anthony Bouchard from 2026-12-02; ME Senate 34 + House 151 + tribal 4 held; drift % / % / %', dr.total, dr.flagged, dr.unflagged;
END $$;

COMMIT;
