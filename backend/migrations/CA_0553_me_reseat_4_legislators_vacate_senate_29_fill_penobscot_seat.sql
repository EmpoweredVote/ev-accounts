-- CA_0553 — Maine: re-seat 4 legislative seats our seating still shows held by members who left when the 133rd
-- Legislature's terms began (Senate 18, House 86, House 96, the Passamaquoddy tribal seat), mark Senate 29 vacant (Anne
-- Carney left it on 2026-12-02 to become Attorney General), and seat the Penobscot Nation's tribal representative in a
-- seat that had been empty since 2015.
--
-- Task 2.9 of the bill-history build-out (.planning/todos/2026-12-05-bill-history-26-p2-9-reseat-stale-legislators.md).
-- CA_0487 (the 2.2 service-history check, batch 3) named five stale Maine seats: Bennett S18 (now Elizabeth Bosworth),
-- Carney S29 (vacant), Olsen H86 (Abigail Geer), Lajoie H96 (Kerryl Clement), Dana (Passamaquoddy seat; Rena Newell).
-- All five are fixed here. A fresh read of the whole Legislature added a sixth: the Penobscot seat (below).
-- CC_0475 seated the other 183 House and Senate winners from 2026-12-01; it left out S18, H86 and H96 (races with no
-- recorded result) and the tribal seats (chosen by their Nations, not at the general election).
--
-- DATES
--   Senate 18, House 86, House 96: outgoing last day 2026-11-30, new term from 2026-12-01. Me. Const. art. IV, pt. First,
--   sec. 2: Representatives "hold their office 2 years from the day next preceding the first Wednesday in December
--   following the general election"; pt. Second, sec. 1: Senators serve "for the same term as Representatives" (Revisor of
--   Statutes' PDF of the constitution, legislature.maine.gov/doc/10674, read 2026-12-06). The first Wednesday of December
--   2026 is the 2nd, so terms began Tuesday 2026-12-01: the date CC_0473/CC_0475 used for the other 183 seats. The
--   Legislature's own pages print no term date; the 2026-12-03 note in CA_0487 ("sat on 2026-12-03") is the day of that
--   read, not a term date. The Legislature convened and took the oath on 2026-12-02 (art. IV, pt. Third, sec. 1).
--   Tribal seats (Passamaquoddy, Penobscot): new term from 2026-12-02, outgoing last day 2026-12-01. The constitution's
--   date covers the 151 members only. 3 MRSA sec. 1 (legislature.maine.gov/statutes/3/title3sec1.html, read 2026-12-06)
--   has each Nation certify its "Representative-elect ... to the Legislature" on or before the day before the Legislature
--   meets; they take their seats when it convenes. The Bangor Daily News ("In a first, all 4 Wabanaki Nations seat
--   representatives in Maine Legislature", published 2026-12-03) reports all four tribal representatives taking "the
--   oath of office Wednesday", i.e. 2026-12-02. ⚠ A judgment call: using 2026-12-01 for them too would also be defensible;
--   the oath day is the one a source prints for them.
--   Senate 29: Carney's term (from 2026-12-01, seated by CC_0475) ends 2026-12-02; first vacant day 2026-12-03. Maine
--   Morning Star / States Newsroom, 2026-12-02, "Race is on to replace newly minted Attorney General Carney in Maine
--   Senate": she "was formally elected by the Maine Legislature as attorney general Wednesday ... a move that will require
--   a special election to replace her in the Legislature. Minutes after Carney's swearing in, ...". Me. Const. art. IX,
--   sec. 2: no person holding the office of Attorney General "shall be a member of the Legislature". The Legislature
--   prints no resignation date. how_ended 'resigned' follows CA_0527 (ID 9A, a member who left for an incompatible office).
--   Two independent sources show the seat empty: the Senate's own "133rd Maine Senators" index ("Vacant Seat (District
--   29)") and District29 page ("Vacant Senate District 29"), and the States Newsroom report above.
--
-- WHO SITS — SOURCES, READ 2026-12-06 (fresh fetch, every page asserted on its content)
--   House: legislature.maine.gov/house/house/MemberProfiles/List?legislature=133 (155 rows: districts 1-151 once each,
--   and four tribal members). Senate: legislature.maine.gov/senate/senators/9536 ("133rd Maine Senators") and each
--   district page legislature.maine.gov/District1..35. Our holder of every one of the 189 offices (151 House, 35 Senate,
--   3 tribal) compared on surname AND given name (with nicknames): 179 agree outright; 3 more agree on initials or a
--   nickname (H71 Jack/John Ducharme, profile 1434, House 130-133; H75 H. Scott Landry, 1374; H104 R. Melissa Winslow,
--   3171); the 6 seats in this file differ; and H85 is left out (below).
--
-- THE SEATS
--   upper-18                    70f52b08-6c7d-4bfc-85bd-108a2daeb7a0  Rick Bennett             -> Elizabeth D. Bosworth  from 2026-12-01
--   lower-86                    f9a2e2f6-5edf-449b-bfc6-d6f0606a3619  Rolf Olsen               -> Abigail Geer           from 2026-12-01  (House profile 3164)
--   lower-96                    3a404d70-a259-495e-9e1d-35ded187931a  Michel Lajoie            -> Kerryl Clement         from 2026-12-01  (House profile 3168)
--   tribal-Passamaquoddy Tribe  2b25ddfe-4ab5-4ac7-bc89-6a260b42aebc  Aaron M. Dana            -> Rena Newell            from 2026-12-02  (House profile 1193)
--   upper-29                    3750b707-2d42-4c26-b9e0-1b1e64c06867  Anne M. Carney           -> VACANT from 2026-12-03
--   tribal-Penobscot Nation     82d545f5-bdfd-4fc3-9161-b4e2fddd32ac  (empty since 2015-05-27) -> Jim Sappier            from 2026-12-02  (House profile 3193)
--
-- LEFT OUT, AND WHY
--   * House 85: we show Adrienne Paul (seated by CC_0475 as the AP winner; CC_0474 created her row from the Secretary of
--     State's filing list); the House lists "Adrienne Volpe" (profile 3163: Standish, House District 85, House 133 only,
--     "Spouse: Scott Volpe"). Same seat, same first name, the only winner; most likely one person under two surnames, not
--     stale seating. Not changed here: a name correction is a separate, sourced act.
--   * The Mi'kmaq Nation: the House lists a fourth tribal member, Anthony Bouchard (profile 3194, "Non-Voting Tribal
--     Member - Mi'kmaq Nation", House 133; BDN 2026-12-03 reports his oath on 2026-12-02). We have no office for that
--     seat (PL 2025 c. 705 created it from the 133rd Legislature; ROSTERS.md R12 records it as a follow-up). Creating a
--     membership district and office is a different change; it is left for that follow-up.
--   * The State's Attorney General seat still shows Aaron M. Frey. Not a legislative seat; not touched here.
--
-- PEOPLE
--   5 new politician rows (Bosworth, Geer, Clement, Newell, Sappier), named as the Legislature prints them. None exists
--   already: checked 2026-12-06 on the name guard's key (lower(first_name), lower(last_name)), on a three-letter prefix,
--   nickname and full-name match, and on surname alone (Bosworth, Geer, Clement, Newell, Sappier, Bouchard, Volpe); the
--   only rows found are other people (Mark Clement, Utah; Kenneth, Lyndsay and Shawn Newell, Texas and Utah; a Geer
--   campaign committee). Positive control: the same query finds Rick Bennett and Aaron M. Dana. No chamber-movers:
--   Bosworth's Senate page says "Senate 133"; Geer, Clement and Sappier "House: 133"; Newell "House: 129, 130, 133"
--   (no row for her earlier service exists). Bosworth, Geer and Clement are on 2026 race rows with no politician_id;
--   those rows are not linked here (results are the results programme's act, as CC_0475 says).
--   No outgoing member holds any other current office in our data (control: the same query without the "other office"
--   filter returns their 5 Maine seats, Carney's two Senate 29 terms among them).
--   No open PR and no migration on master after CC_0475 names any of the six offices (grep of migrations/ and of the five
--   open PR diffs, 2026-12-06); P5 checks that no Maine legislative term starts on or after 2026-12-02.
--
-- WHAT THIS FILE OVERWRITES
--   The 5 outgoing terms below, read 2026-12-06:
--   upper-18                    term 9d830f6f-f2fd-4af7-8a87-9674217711da  Rick Bennett     term_start NULL (unknown), term_end NULL, how_ended NULL
--   lower-86                    term b87f7514-e1d8-400f-9679-042cefe6f041  Rolf Olsen       term_start NULL (unknown), term_end NULL, how_ended NULL
--   lower-96                    term ca53879e-1c99-490f-ab11-51932eda1af0  Michel Lajoie    term_start NULL (unknown), term_end NULL, how_ended NULL
--   tribal-Passamaquoddy Tribe  term ba17200a-c892-4239-9fe9-caf761088a1c  Aaron M. Dana    term_start 2022-01-01 (year), term_end NULL, how_ended NULL
--   upper-29                    term 5edef9b7-f515-45ac-8148-db1937fb957c  Anne M. Carney   term_start 2026-12-01 (day), term_end NULL, how_ended NULL
--   Four become term_end 2026-11-30 (tribal: 2026-12-01) 'term_expired'; Carney's becomes term_end 2026-12-02 'resigned'.
--   Each gets " | closed CA_0553: ..." appended to its source (Carney's gets vacate_office's " | vacated: ..." suffix).
--   Office rows: Senate 29 (3750b707-2d42-4c26-b9e0-1b1e64c06867) was is_vacant false, vacant_since NULL; it becomes true,
--   2026-12-03. Penobscot (82d545f5-bdfd-4fc3-9161-b4e2fddd32ac) was is_vacant true, vacant_since 2015-05-27, no term, in
--   offices_missing_terms; it becomes false, NULL. Its representation_note was:
--     "A seat reserved for the Penobscot Nation in the Maine House of Representatives. Its holder is chosen by the Nation, not elected by residents of a geographic district, and may introduce bills, serve on committees and vote in committee, but not on the House floor. The seat is currently empty: the Penobscot Nation withdrew its representative on 26 May 2015, and on 20 June 2016 stated that it was formally vacating the seat in favour of naming an ambassador to the state and federal governments. The Nation may fill it again at any time — the Passamaquoddy Tribe withdrew on the same day in 2015 and returned in 2022. This does not replace the district representative for anyone; it is additional representation for tribal members."
--   and becomes:
--     "A seat reserved for the Penobscot Nation in the Maine House of Representatives. Its holder is chosen by the Nation, not elected by residents of a geographic district, and may introduce bills, serve on committees and vote in committee, but not on the House floor. The Penobscot Nation withdrew its representative on 26 May 2015, and on 20 June 2016 stated that it was formally vacating the seat in favour of naming an ambassador; it filled the seat again when its representative took the oath with the 133rd Legislature on 2 December 2026. This does not replace the district representative for anyone; it is additional representation for tribal members."
--
-- ROLLBACK: delete the 5 terms whose source ends 'CA_0553' and the 5 politicians whose source ends 'CA_0553'; on the 4 swapped
--   terms set term_end NULL, how_ended NULL and strip the ' | closed CA_0553: ...' suffix; on Carney's 2026-12-01 term set
--   term_end NULL, how_ended NULL and strip ' | vacated: ...'; restore both office rows and the note above.
--
-- CONTROLS
--   * Seat counts: before, Senate 35, House 151 district seats and 2 tribal seats held; after, Senate 34, House 151 and
--     tribal 3; 188 distinct people after (nobody in two seats).
--   * Drift (offices_missing_terms): total and flagged each fall by 1 (the Penobscot seat leaves it), unflagged unchanged.
--   * Three seats checked by hand on the Legislature's pages: S18 Elizabeth D. Bosworth (legislature.maine.gov/District18:
--     "Sen. Elizabeth D. Bosworth (D-Oxford) Senate District 18", "Senate 133"; our Rick Bennett leaves), H96 Kerryl Clement
--     (house/MemberProfiles/Details/3168: "House District 96", "House: 133"; our Michel Lajoie leaves), the Penobscot seat
--     (Details/3193: "Non-Voting Tribal Member - Penobscot Nation", "Jim Sappier", "House: 133"). And S29 (District29:
--     "Vacant Senate District 29").
--   * 20 controls, each a rolled-back dry run with one tamper (asserted present before the run), each failing on its own
--     gate's message: P1 (an office title; the Penobscot vacant_since), P2 (Dana's recorded start), P3 (an active namesake
--     on the guard's key), P4 (a Senate seat emptied; a tribal seat emptied), P5 (a Maine seat already holding a term from
--     2026-12-02), V1 (Geer's new term removed; someone seated in Senate 29), V2 (Dana's how_ended), V3 (a new term's
--     precision; an extra term on the Penobscot seat), V4 (a Senate seat emptied after; someone in two seats), V5 (an
--     outgoing member re-seated), V6 (drift; Senate 29's vacant_since), V7 (a new person's name), V8 (the Penobscot note),
--     and the incumbency guard (Carney's race row flipped after the snapshot). Not reached on their own: P1's plan-row
--     count, P4's and V4's House-district halves and V4's tribal half (same shapes as the halves that are).
--   * The incumbency guard's scope holds 3 race rows (2026-11-03: Carney S29 and Olsen H86, incumbent; Bennett for Governor; the incoming members'
--     race rows carry no politician_id). This file changes none of them.

BEGIN;

CREATE TEMP TABLE _ca_0553_plan (
  kind text NOT NULL CHECK (kind IN ('swap', 'vacate', 'fill')), office_id uuid PRIMARY KEY, seat text, district_type text, label text,
  title text, n_terms_before int NOT NULL, was_vacant boolean NOT NULL, was_vacant_since date,
  old_term_id uuid, old_pid uuid, old_name text, old_start date,
  new_pid uuid, new_full text, new_first text, new_last text,
  term_start date, start_precision text, how_started text, close_on date, how_ended text, vacant_from date,
  src text NOT NULL,
  CHECK ((kind = 'fill') = (old_term_id IS NULL)),
  CHECK ((kind = 'vacate') = (new_pid IS NULL)),
  CHECK (kind <> 'swap' OR close_on = term_start - 1),
  CHECK (kind <> 'vacate' OR vacant_from = close_on + 1)
) ON COMMIT DROP;
INSERT INTO _ca_0553_plan VALUES
  ('swap', '70f52b08-6c7d-4bfc-85bd-108a2daeb7a0'::uuid, 'upper-18', 'STATE_UPPER', 'State Senate District 18', 'Senator', 1, false, NULL, '9d830f6f-f2fd-4af7-8a87-9674217711da'::uuid, 'e73bd689-240f-492a-bf01-f7be307367f8'::uuid, 'Rick Bennett', NULL, '5cbaa699-7d21-55b2-bf68-79a5ff3062c1'::uuid, 'Elizabeth D. Bosworth', 'Elizabeth', 'Bosworth', DATE '2026-12-01', 'day', 'elected', DATE '2026-11-30', 'term_expired', NULL,
   'Maine Senate, "133rd Maine Senators" index (legislature.maine.gov/senate/senators/9536) and district page legislature.maine.gov/District18, read 2026-12-06: "Sen. Elizabeth D. Bosworth (D-Oxford) Senate District 18", Legislative Service "Senate 133". Winner of the 2026-11-03 general election (race_candidates a154c416-aa87-47d4-82d7-2663e4efa55d, AP candidate 174161; no result recorded there). Me. Const. art. IV, pt. First, sec. 2: Representatives "hold their office 2 years from the day next preceding the first Wednesday in December following the general election"; pt. Second, sec. 1: Senators are elected "for the same term as Representatives" (Revisor of Statutes, legislature.maine.gov/doc/10674, read 2026-12-06). The first Wednesday of December 2026 is the 2nd, so the 133rd Legislature''s terms began 2026-12-01 (the date CC_0475 used for the other 183 seats). CA_0553'),
  ('swap', 'f9a2e2f6-5edf-449b-bfc6-d6f0606a3619'::uuid, 'lower-86', 'STATE_LOWER', 'State House District 86', 'Representative', 1, false, NULL, 'b87f7514-e1d8-400f-9679-042cefe6f041'::uuid, '775d8ed7-0f01-43e0-b7c3-cd7b7f80f9c2'::uuid, 'Rolf Olsen', NULL, '6899bb77-e851-57ab-9a9c-3b7479502619'::uuid, 'Abigail Geer', 'Abigail', 'Geer', DATE '2026-12-01', 'day', 'elected', DATE '2026-11-30', 'term_expired', NULL,
   'Maine House member list for the 133rd Legislature (legislature.maine.gov/house/house/MemberProfiles/List?legislature=133) and member profile legislature.maine.gov/house/house/MemberProfiles/Details/3164, read 2026-12-06: "Abigail Geer", House District 86, Legislative Service "House: 133" (first session). Winner of the 2026-11-03 general election over Rolf A. Olsen Jr. (race_candidates ada63506-6088-445e-92f1-f49acda10331, AP candidate 174263; no result recorded there). Me. Const. art. IV, pt. First, sec. 2: Representatives "hold their office 2 years from the day next preceding the first Wednesday in December following the general election"; pt. Second, sec. 1: Senators are elected "for the same term as Representatives" (Revisor of Statutes, legislature.maine.gov/doc/10674, read 2026-12-06). The first Wednesday of December 2026 is the 2nd, so the 133rd Legislature''s terms began 2026-12-01 (the date CC_0475 used for the other 183 seats). CA_0553'),
  ('swap', '3a404d70-a259-495e-9e1d-35ded187931a'::uuid, 'lower-96', 'STATE_LOWER', 'State House District 96', 'Representative', 1, false, NULL, 'ca53879e-1c99-490f-ab11-51932eda1af0'::uuid, '1e8bac4b-6d4d-4425-8628-bdfdddf46058'::uuid, 'Michel Lajoie', NULL, '4ef9bb0c-8070-566d-8e84-950d3a7ff92c'::uuid, 'Kerryl Clement', 'Kerryl', 'Clement', DATE '2026-12-01', 'day', 'elected', DATE '2026-11-30', 'term_expired', NULL,
   'Maine House member list for the 133rd Legislature (legislature.maine.gov/house/house/MemberProfiles/List?legislature=133) and member profile legislature.maine.gov/house/house/MemberProfiles/Details/3168, read 2026-12-06: "Kerryl Clement", House District 96, Legislative Service "House: 133" (first session). Winner of the 2026-11-03 general election (race_candidates 65836d91-134c-4253-8951-f181a2b05b9e, AP candidate 162222; no result recorded there); Michel Lajoie was not on that ballot. Me. Const. art. IV, pt. First, sec. 2: Representatives "hold their office 2 years from the day next preceding the first Wednesday in December following the general election"; pt. Second, sec. 1: Senators are elected "for the same term as Representatives" (Revisor of Statutes, legislature.maine.gov/doc/10674, read 2026-12-06). The first Wednesday of December 2026 is the 2nd, so the 133rd Legislature''s terms began 2026-12-01 (the date CC_0475 used for the other 183 seats). CA_0553'),
  ('swap', '2b25ddfe-4ab5-4ac7-bc89-6a260b42aebc'::uuid, 'tribal-Passamaquoddy Tribe', 'STATE_LOWER', 'Non-Voting Tribal Member - Passamaquoddy Tribe', 'Tribal Representative', 1, false, NULL, 'ba17200a-c892-4239-9fe9-caf761088a1c'::uuid, 'ed5db0ed-0341-4036-836e-de3788aa3098'::uuid, 'Aaron M. Dana', DATE '2022-01-01', 'a1e71528-368e-59e0-ba13-9d48b253c460'::uuid, 'Rena Newell', 'Rena', 'Newell', DATE '2026-12-02', 'day', 'elected', DATE '2026-12-01', 'term_expired', NULL,
   'Maine House member list for the 133rd Legislature (legislature.maine.gov/house/house/MemberProfiles/List?legislature=133, residence "the Passamaquoddy Tribe") and member profile legislature.maine.gov/house/house/MemberProfiles/Details/1193, read 2026-12-06: "Rena Newell", "Non-Voting Tribal Member - Passamaquoddy Tribe", Legislative Service "House: 129, 130, 133". Aaron M. Dana is not on the 133rd list. Tribal representatives are not among the 151 members the constitution dates; 3 MRSA sec. 1 has each Nation certify its "Representative-elect ... to the Legislature" on or before the day before the Legislature meets, and they take their seats when it convenes. The 133rd Legislature convened Wednesday 2026-12-02 (Me. Const. art. IV, pt. Third, sec. 1), and the Bangor Daily News ("In a first, all 4 Wabanaki Nations seat representatives in Maine Legislature", 2026-12-03) reports Rena Newell, Brian Reynolds, James Sappier Jr. and Anthony Bouchard taking "the oath of office Wednesday". So the tribal term starts 2026-12-02. CA_0553'),
  ('vacate', '3750b707-2d42-4c26-b9e0-1b1e64c06867'::uuid, 'upper-29', 'STATE_UPPER', 'State Senate District 29', 'Senator', 2, false, NULL, '5edef9b7-f515-45ac-8148-db1937fb957c'::uuid, '0b0e2f33-d54b-486b-abe8-70c30b7c33eb'::uuid, 'Anne M. Carney', DATE '2026-12-01', NULL, NULL, NULL, NULL, NULL, NULL, NULL, DATE '2026-12-02', 'resigned', DATE '2026-12-03',
   'Anne M. Carney left Senate District 29 on 2026-12-02, the day the 133rd Legislature convened and elected her Attorney General: Maine Morning Star / States Newsroom, "Race is on to replace newly minted Attorney General Carney in Maine Senate" (Kaitlyn Budion, Lauren McCauley, Dec 02, 2026): "Carney ... was formally elected by the Maine Legislature as attorney general Wednesday ... a move that will require a special election to replace her in the Legislature. Minutes after Carney''s swearing in, ...". Me. Const. art. IX, sec. 2: no person holding the office of Attorney General "shall be a member of the Legislature". The Senate shows the seat empty: "133rd Maine Senators" index (legislature.maine.gov/senate/senators/9536) lists "Vacant Seat (District 29)", and legislature.maine.gov/District29 names "Vacant Senate District 29", read 2026-12-06. Last day held 2026-12-02 (she was sworn as a senator that morning and held the seat until she took the incompatible office); first vacant day 2026-12-03. The Legislature prints no resignation date; how_ended ''resigned'' follows CA_0527 (ID 9A, a member who left for an incompatible office). CA_0553'),
  ('fill', '82d545f5-bdfd-4fc3-9161-b4e2fddd32ac'::uuid, 'tribal-Penobscot Nation', 'STATE_LOWER', 'Non-Voting Tribal Member - Penobscot Nation', 'Tribal Representative', 0, true, DATE '2015-05-27', NULL, NULL, NULL, NULL, '15aae740-a2c5-5a38-ba59-476247450946'::uuid, 'Jim Sappier', 'Jim', 'Sappier', DATE '2026-12-02', 'day', 'elected', NULL, NULL, NULL,
   'Maine House member list for the 133rd Legislature (legislature.maine.gov/house/house/MemberProfiles/List?legislature=133, residence "the Penobscot Nation") and member profile legislature.maine.gov/house/house/MemberProfiles/Details/3193, read 2026-12-06: "Jim Sappier", "Non-Voting Tribal Member - Penobscot Nation", Legislative Service "House: 133", e-mail james.sappier@legislature.maine.gov. Second source: Bangor Daily News, 2026-12-03: "Penobscot Nation Tribal Rep. James Sappier Jr. ... take the oath of office Wednesday"; "Jim Sappier Jr. will be the Penobscot Nation''s first representative in the Legislature in over a decade"; "elected to the position this summer after a tribal referendum on whether to fill the seat". The seat was empty from 2015-05-27 (CC_0294). Tribal representatives are not among the 151 members the constitution dates; 3 MRSA sec. 1 has each Nation certify its "Representative-elect ... to the Legislature" on or before the day before the Legislature meets, and they take their seats when it convenes. The 133rd Legislature convened Wednesday 2026-12-02 (Me. Const. art. IV, pt. Third, sec. 1), and the Bangor Daily News ("In a first, all 4 Wabanaki Nations seat representatives in Maine Legislature", 2026-12-03) reports Rena Newell, Brian Reynolds, James Sappier Jr. and Anthony Bouchard taking "the oath of office Wednesday". So the tribal term starts 2026-12-02. CA_0553');

CREATE TEMP TABLE _ca_0553_drift ON COMMIT DROP AS
SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged
  FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;

-- P1-P5: the world is what the header says, before anything is written.
DO $$
DECLARE n int; bad text;
BEGIN
  SELECT count(*) INTO n FROM _ca_0553_plan;
  IF n <> 6 THEN RAISE EXCEPTION 'CA_0553 P1: plan has % rows, expected 6', n; END IF;

  -- P1: every pinned office is the seat the plan names, with the vacancy flag and term count the header records.
  SELECT count(*) INTO n
    FROM _ca_0553_plan pl
    JOIN essentials.offices o ON o.id = pl.office_id AND upper(o.representing_state) = 'ME' AND o.title = pl.title
         AND o.is_vacant = pl.was_vacant AND o.vacant_since IS NOT DISTINCT FROM pl.was_vacant_since
    JOIN essentials.districts dd ON dd.id = o.district_id AND dd.district_type = pl.district_type AND dd.label = pl.label
   WHERE (SELECT count(*) FROM essentials.office_terms x WHERE x.office_id = pl.office_id) = pl.n_terms_before;
  IF n <> 6 THEN RAISE EXCEPTION 'CA_0553 P1: only % of 6 offices are the ME seats the plan names (title, label, vacancy flag, term count)', n; END IF;

  -- P2: each outgoing term is open, held by the outgoing member, with the start the header records.
  SELECT count(*) INTO n FROM _ca_0553_plan pl JOIN essentials.office_terms ot ON ot.id = pl.old_term_id
   WHERE ot.office_id = pl.office_id AND ot.politician_id = pl.old_pid AND ot.term_end IS NULL AND ot.how_ended IS NULL
     AND ot.term_start IS NOT DISTINCT FROM pl.old_start;
  IF n <> 5 THEN
    SELECT string_agg(pl.seat || ' ' || pl.old_name, ', ') INTO bad FROM _ca_0553_plan pl WHERE pl.old_term_id IS NOT NULL
       AND NOT EXISTS (SELECT 1 FROM essentials.office_terms ot WHERE ot.id = pl.old_term_id AND ot.office_id = pl.office_id
                         AND ot.politician_id = pl.old_pid AND ot.term_end IS NULL AND ot.term_start IS NOT DISTINCT FROM pl.old_start);
    RAISE EXCEPTION 'CA_0553 P2: only % of 5 outgoing terms match the header (seat, member, open, start): %', n, bad;
  END IF;

  -- P3: new people are new: uuid unused, and no active namesake on the guard's key.
  SELECT count(*) INTO n FROM _ca_0553_plan pl
   WHERE pl.new_pid IS NOT NULL AND NOT EXISTS (SELECT 1 FROM essentials.politicians p WHERE p.id = pl.new_pid)
     AND NOT EXISTS (SELECT 1 FROM essentials.politicians p WHERE p.is_active
                       AND lower(btrim(p.first_name)) = lower(pl.new_first) AND lower(btrim(p.last_name)) = lower(pl.new_last));
  IF n <> 5 THEN RAISE EXCEPTION 'CA_0553 P3: only % of 5 new people are unused uuids with no active namesake', n; END IF;

  -- P4: before, the Senate (35) and the House's 151 district seats are fully held; 2 of the 3 tribal seats are held.
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'ME' AND dd.district_type = 'STATE_UPPER' AND och.politician_id IS NOT NULL;
  IF n <> 35 THEN RAISE EXCEPTION 'CA_0553 P4: ME Senate has % held seats before, expected 35', n; END IF;
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'ME' AND dd.district_type = 'STATE_LOWER' AND o.title = 'Representative' AND och.politician_id IS NOT NULL;
  IF n <> 151 THEN RAISE EXCEPTION 'CA_0553 P4: ME House has % held district seats before, expected 151', n; END IF;
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'ME' AND dd.district_type = 'STATE_LOWER' AND o.title = 'Tribal Representative' AND och.politician_id IS NOT NULL;
  IF n <> 2 THEN RAISE EXCEPTION 'CA_0553 P4: ME has % held tribal seats before, expected 2', n; END IF;

  -- P5: nobody has re-seated a Maine legislative seat since the Legislature convened (no term starts on or after 2026-12-02).
  SELECT count(*) INTO n FROM essentials.office_terms ot JOIN essentials.offices o ON o.id = ot.office_id
    JOIN essentials.districts dd ON dd.id = o.district_id
   WHERE upper(o.representing_state) = 'ME' AND dd.district_type IN ('STATE_UPPER', 'STATE_LOWER') AND ot.term_start >= DATE '2026-12-02';
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0553 P5: % ME legislative terms already start on or after 2026-12-02: another change re-seated a seat', n; END IF;
END $$;

-- Everyone whose office_terms this file writes: the outgoing and the incoming members.
CREATE TEMP TABLE _ca_0553_people ON COMMIT DROP AS
SELECT old_pid AS politician_id FROM _ca_0553_plan WHERE old_pid IS NOT NULL UNION SELECT new_pid FROM _ca_0553_plan WHERE new_pid IS NOT NULL;

-- @incumbency-decision: gated — closes 5 outgoing ME legislative terms on 2026-11-30, 2026-12-01 or 2026-12-02 (each still covers the 2026-11-03 races) and opens 5 terms from 2026-12-01 or 2026-12-02; the guard checks no race row in scope changes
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
   AND rc.politician_id IN (SELECT politician_id FROM _ca_0553_people);

INSERT INTO essentials.politicians (id, full_name, first_name, last_name, is_active, source, data_source)
SELECT new_pid, new_full, new_first, new_last, true, src, 'manual' FROM _ca_0553_plan WHERE new_pid IS NOT NULL ORDER BY seat;

-- Swaps: seat_officeholder closes each outgoing term the day before the new one starts. No seat sat empty between the two.
-- Fill: the Penobscot seat has no term at all, so the helper finds no predecessor and only inserts.
SELECT pl.seat, essentials.seat_officeholder(pl.office_id, pl.new_pid, pl.term_start, pl.src, pl.how_started, pl.start_precision, pl.how_ended)
  FROM _ca_0553_plan pl WHERE pl.kind IN ('swap', 'fill') ORDER BY pl.seat;

-- seat_officeholder writes nothing to the row it closes: mark it, so the closure is recoverable by slot.
UPDATE essentials.office_terms ot
   SET source = coalesce(ot.source, '') || ' | closed CA_0553: term ended ' || pl.close_on || ' (' || pl.how_ended || '); '
                || pl.new_full || ' holds the seat from ' || pl.term_start || ' (' || pl.how_started || ')'
  FROM _ca_0553_plan pl
 WHERE pl.kind = 'swap' AND ot.id = pl.old_term_id AND coalesce(ot.source, '') NOT LIKE '%| closed CA_0553: term ended%';

-- Senate 29: vacate_office closes Carney's term at vacant_from - 1 (2026-12-02) and flags the seat vacant from 2026-12-03.
SELECT pl.seat, essentials.vacate_office(pl.office_id, pl.vacant_from, pl.src, pl.how_ended) FROM _ca_0553_plan pl WHERE pl.kind = 'vacate';

-- seat_officeholder does not clear is_vacant: clear it on the Penobscot seat, and say in its note that it is held again.
UPDATE essentials.offices o SET is_vacant = false, vacant_since = NULL FROM _ca_0553_plan pl WHERE pl.kind = 'fill' AND o.id = pl.office_id;
UPDATE essentials.offices o
   SET representation_note = 'A seat reserved for the Penobscot Nation in the Maine House of Representatives. Its holder is chosen by the Nation, not elected by residents of a geographic district, and may introduce bills, serve on committees and vote in committee, but not on the House floor. The Penobscot Nation withdrew its representative on 26 May 2015, and on 20 June 2016 stated that it was formally vacating the seat in favour of naming an ambassador; it filled the seat again when its representative took the oath with the 133rd Legislature on 2 December 2026. This does not replace the district representative for anyone; it is additional representation for tribal members.'
  FROM _ca_0553_plan pl
 WHERE pl.kind = 'fill' AND o.id = pl.office_id AND o.representation_note = 'A seat reserved for the Penobscot Nation in the Maine House of Representatives. Its holder is chosen by the Nation, not elected by residents of a geographic district, and may introduce bills, serve on committees and vote in committee, but not on the House floor. The seat is currently empty: the Penobscot Nation withdrew its representative on 26 May 2015, and on 20 June 2016 stated that it was formally vacating the seat in favour of naming an ambassador to the state and federal governments. The Nation may fill it again at any time — the Passamaquoddy Tribe withdrew on the same day in 2015 and returned in 2022. This does not replace the district representative for anyone; it is additional representation for tribal members.';

DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM _ca_0553_people;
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
  -- V1: every seated office has exactly one current holder: the incoming member, from the planned day; Senate 29 has none.
  SELECT count(*) INTO n FROM _ca_0553_plan pl
   WHERE pl.kind <> 'vacate'
     AND (SELECT array_agg(och.politician_id) FROM essentials.office_current_holder och WHERE och.office_id = pl.office_id) = ARRAY[pl.new_pid]
     AND (SELECT och.term_start FROM essentials.office_current_holder och WHERE och.office_id = pl.office_id) = pl.term_start;
  IF n <> 5 THEN
    SELECT string_agg(pl.seat, ', ') INTO bad FROM _ca_0553_plan pl WHERE pl.kind <> 'vacate'
       AND (SELECT array_agg(och.politician_id) FROM essentials.office_current_holder och WHERE och.office_id = pl.office_id) IS DISTINCT FROM ARRAY[pl.new_pid];
    RAISE EXCEPTION 'CA_0553 V1: only % of 5 offices name their incoming member from the planned day (wrong: %)', n, bad;
  END IF;
  SELECT count(*) INTO n FROM _ca_0553_plan pl JOIN essentials.office_current_holder och ON och.office_id = pl.office_id
   WHERE pl.kind = 'vacate' AND och.politician_id IS NOT NULL;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0553 V1: Senate 29 still has a current holder'; END IF;

  -- V2: every outgoing term ends on its planned day with its planned how_ended and the slot (or vacate_office's mark) in its source.
  SELECT count(*) INTO n FROM _ca_0553_plan pl JOIN essentials.office_terms ot ON ot.id = pl.old_term_id
   WHERE ot.term_end = pl.close_on AND ot.how_ended = pl.how_ended
     AND ot.source LIKE CASE pl.kind WHEN 'swap' THEN '%| closed CA_0553: term ended%' ELSE '%| vacated: %CA_0553' END;
  IF n <> 5 THEN RAISE EXCEPTION 'CA_0553 V2: only % of 5 outgoing terms end on their planned day with their planned reason', n; END IF;

  -- V3: exactly 5 terms carry the plan source, with the planned start, precision and how_started; each office holds
  -- one term more than before (Senate 29: the same number).
  SELECT count(*) INTO n FROM essentials.office_terms ot JOIN _ca_0553_plan pl ON pl.office_id = ot.office_id
   WHERE ot.source = pl.src AND ot.politician_id = pl.new_pid AND ot.term_start = pl.term_start
     AND ot.how_started = pl.how_started AND ot.term_end IS NULL AND ot.start_precision = pl.start_precision;
  IF n <> 5 THEN RAISE EXCEPTION 'CA_0553 V3: % new terms match the plan, expected 5', n; END IF;
  SELECT count(*) INTO n FROM _ca_0553_plan pl
   WHERE (SELECT count(*) FROM essentials.office_terms x WHERE x.office_id = pl.office_id) = pl.n_terms_before + CASE WHEN pl.kind = 'vacate' THEN 0 ELSE 1 END;
  IF n <> 6 THEN RAISE EXCEPTION 'CA_0553 V3: only % of 6 offices hold the planned number of terms', n; END IF;

  -- V4: Senate 34 (29 empty), House 151, tribal 3 after; nobody holds two seats.
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'ME' AND dd.district_type = 'STATE_UPPER' AND och.politician_id IS NOT NULL;
  IF n <> 34 THEN RAISE EXCEPTION 'CA_0553 V4: ME Senate has % held seats after, expected 34', n; END IF;
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'ME' AND dd.district_type = 'STATE_LOWER' AND o.title = 'Representative' AND och.politician_id IS NOT NULL;
  IF n <> 151 THEN RAISE EXCEPTION 'CA_0553 V4: ME House has % held district seats after, expected 151', n; END IF;
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'ME' AND dd.district_type = 'STATE_LOWER' AND o.title = 'Tribal Representative' AND och.politician_id IS NOT NULL;
  IF n <> 3 THEN RAISE EXCEPTION 'CA_0553 V4: ME has % held tribal seats after, expected 3', n; END IF;
  SELECT count(DISTINCT och.politician_id) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'ME' AND dd.district_type IN ('STATE_UPPER', 'STATE_LOWER');
  IF n <> 188 THEN RAISE EXCEPTION 'CA_0553 V4: % distinct people hold the 188 held ME seats: someone holds two', n; END IF;

  -- V5: no outgoing member still holds any current seat.
  SELECT count(*) INTO n FROM _ca_0553_plan pl JOIN essentials.office_current_holder och ON och.politician_id = pl.old_pid;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0553 V5: % outgoing members still hold a current seat', n; END IF;

  -- V6: drift: total and flagged each fall by 1 (the Penobscot seat leaves offices_missing_terms), unflagged unchanged;
  -- the vacancy flags are as planned.
  SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged INTO dr
    FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;
  SELECT * INTO b FROM _ca_0553_drift;
  IF dr.unflagged <> b.unflagged OR dr.flagged <> b.flagged - 1 OR dr.total <> b.total - 1 THEN
    RAISE EXCEPTION 'CA_0553 V6: drift % / % / % -> % / % / % (expected total and flagged down 1, unflagged unchanged)', b.total, b.flagged, b.unflagged, dr.total, dr.flagged, dr.unflagged;
  END IF;
  SELECT count(*) INTO n FROM _ca_0553_plan pl JOIN essentials.offices o ON o.id = pl.office_id
   WHERE CASE WHEN pl.kind = 'vacate' THEN o.is_vacant AND o.vacant_since = pl.vacant_from ELSE NOT o.is_vacant AND o.vacant_since IS NULL END;
  IF n <> 6 THEN RAISE EXCEPTION 'CA_0553 V6: only % of 6 plan offices carry their planned vacancy flag', n; END IF;

  -- V7: 5 new people exist, active, named as planned.
  SELECT count(*) INTO n FROM _ca_0553_plan pl JOIN essentials.politicians p ON p.id = pl.new_pid
   WHERE p.is_active AND p.full_name = pl.new_full AND p.first_name = pl.new_first AND p.last_name = pl.new_last;
  IF n <> 5 THEN RAISE EXCEPTION 'CA_0553 V7: % of 5 new people exist as planned', n; END IF;

  -- V8: the Penobscot seat's note no longer says it is empty, and says when it was filled.
  SELECT count(*) INTO n FROM _ca_0553_plan pl JOIN essentials.offices o ON o.id = pl.office_id
   WHERE pl.kind = 'fill' AND o.representation_note = 'A seat reserved for the Penobscot Nation in the Maine House of Representatives. Its holder is chosen by the Nation, not elected by residents of a geographic district, and may introduce bills, serve on committees and vote in committee, but not on the House floor. The Penobscot Nation withdrew its representative on 26 May 2015, and on 20 June 2016 stated that it was formally vacating the seat in favour of naming an ambassador; it filled the seat again when its representative took the oath with the 133rd Legislature on 2 December 2026. This does not replace the district representative for anyone; it is additional representation for tribal members.';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0553 V8: the Penobscot seat''s representation_note is not the planned text'; END IF;

  RAISE NOTICE 'CA_0553: 4 ME seats re-seated, Senate 29 vacant from 2026-12-03, Penobscot seat filled (5 new people); Senate 34 + House 151 + tribal 3 held; drift % / % / %', dr.total, dr.flagged, dr.unflagged;
END $$;

COMMIT;
