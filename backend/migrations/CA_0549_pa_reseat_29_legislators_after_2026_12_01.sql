-- CA_0549 — Pennsylvania: re-seat the 29 legislative seats our seating still shows held by members whose terms
-- ended 2026-11-30 (24 House, 5 Senate), after the 2026-11-03 general election.
--
-- Task 2.9 of the bill-history build-out (.planning/todos/2026-12-05-bill-history-26-p2-9-reseat-stale-legislators.md).
-- The 2.2 service-history check (CA_0484) found 29 Pennsylvania members OFF-ROSTER (27 with a named successor, Senate 36
-- Malone -> Tom Jones counted among them, plus House 195 left unclear). All 29 are fixed here, House 195 included.
--
-- WHY THE DATES ARE 2026-11-30 (LAST DAY) AND 2026-12-01 (FIRST DAY)
--   Pa. Const. art. II, sec. 2 (www.legis.state.pa.us/WU01/LI/LI/CT/HTM/00/00.002..HTM, read 2026-12-06): "Members of the
--   General Assembly shall be chosen at the general election every second year. Their term of service shall begin on the
--   first day of December next after their election." The general election was 2026-11-03, so the 2027-2028 terms began
--   2026-12-01 and each outgoing member's last day was 2026-11-30. Senators serve four years (art. II, sec. 3); all five
--   Senate seats here are even-numbered, on the 2026 ballot.
--   What the Legislature itself prints: no term date on its lists or member pages. Its lists for SessYr=2027 already hold
--   the new members (marked "Representative-elect" / "Senator-elect" until they take the oath at the January
--   organisation; the mark is not a term date), and its own records act from 2026-12-01: co-sponsorship memos on
--   member pages dated "Circulated Date: 12/01/2026" are signed "Rep. Sierra McNeil", "Rep. Madelyn G. Alvarino",
--   "Rep. Brad Chambers", "Rep. Sara Agerton"; and the House Archives already list each outgoing House member's
--   sessions as ending in 2026. Nothing the Legislature prints disagrees with the constitution's date, so it is used.
--   how_ended is 'term_expired' for all 29 (their terms ran out; why each did not return is not read here).
--
-- WHO SITS — SOURCES, READ 2026-12-06
--   House: www.palegis.us/house/members?SessYr=2027 (203 seats, 204 cards: House 195 has two, see below). Senate:
--   www.palegis.us/senate/members?SessYr=2027 (50 seats, 50 cards). Each card carries the seat (data-district) and the
--   member's palegis id (/members/bio/<id>/...). Fresh fetch of both lists (and of the 2025-2026 lists), compared with our
--   holder of every one of the 253 seats on surname AND given name (with nicknames): 224 agree, 29 name another person, none
--   is empty on either side. The 29 are exactly CA_0484's 29 OFF-ROSTER rows, seat for seat (same seat, same outgoing member,
--   same incoming palegis id). The 2025-2026 lists show each of the 29 outgoing members as the last holder of the seat, and
--   the House Archives biography of each of the 24 outgoing House members lists sessions through 2026 with no resignation
--   or death, so no seat sat empty before 2026-12-01.
--   Every incoming palegis id but one (1957, Tom Jones) is absent from the 2025-2026 lists (ids 2068-2095: new members).
--
-- HOUSE 195: KEITH S. HARRIS -> SIERRA McNEIL (settled by hand)
--   The 2027 list prints two cards for District 195: Keith S. Harris (palegis 2020; no "elect" mark, no contact link) and
--   Sierra McNeil (palegis 2073, "Representative-elect"). Harris's card is a leftover: his member page (house/members/bio/
--   2020/rep-k-harris) now forwards to the House Archives, whose biography (member-biography?ID=9792) gives House 195 for
--   sessions 2024, 2025 and 2026 only ("Special Election on September 17, 2024; Sworn-In, September 30, 2024 ...; reelected
--   to the House for the 2025 term"). McNeil beat Harris in the 2026-05-19 Democratic primary (AP call reported by abc27,
--   "Sierra McNeil defeats incumbent Keith Harris in Pennsylvania House District 195 Democratic primary"; Decision Desk HQ
--   about 54% McNeil, 27% Harris) and had no opponent on the November ballot (branch.vote 2026 general, PA House 195:
--   McNeil unopposed). McNeil's own page holds co-sponsorship memos dated 12/01/2026 signed "Rep. Sierra McNeil".
--   ⚠ The certified November count for District 195 was not read: the Department of State's returns site needs a browser
--   to load its figures. The seat is settled by the House's own records above, not by the count.
--
-- SENATE 36: A CHAMBER-MOVER, PROVED FROM THE LEGISLATURE'S OWN RECORDS, NOT THE NAME
--   Our House 98 member Tom Jones (row 9d2c3de9-040f-4c49-b10e-bb7596f4cf37) is the incoming Senate 36 member. Proof:
--   * palegis id 1957 is the House 98 card on the 2025-2026 House list and the Senate 36 card on the 2027-2028 Senate list;
--   * House Archives member-biography?ID=9555, "JONES, Thomas M., a Representative from Lancaster and Lebanon Counties",
--     House 98, sessions 2023-2026: Lancaster Catholic High School 1992, landscaping business, police commissioner of the
--     Susquehanna Regional Police Department, director of the Maytown/East Donegal Township Fire Department, East Donegal
--     Township supervisor. The Senate page (senate/members/bio/1957/sen-jones) gives the same school, business and offices
--     and says he served as "state representative";
--   * the two photos (House Archives HistBios/images/9555.jpg and palegis members/300/1957.jpg) were opened and compared:
--     the same portrait of the same man.
--   So his row is reused: House 98's re-seating closes his House term on 2026-11-30, and he is seated in Senate 36 from
--   2026-12-01. House seats are seated first so that order holds.
--
-- THE SEATS (office -> outgoing member -> incoming member, with the palegis id)
--   lower-12   6fd0798a-2d99-4aa7-ba0f-5b3d4388234c  Brandon Dukes            -> Scott R. Timko            palegis 2076
--   lower-13   1d73a8da-90dc-425d-9791-4941b3fcf5ae  John A. Lawrence         -> Madelyn G. Alvarino       palegis 2087
--   lower-18   d43a7b75-9408-4f5b-b9d0-0c440559a235  Kathleen C. Tomlinson    -> Bryan Allen               palegis 2080
--   lower-22   31c2c0b4-b6fb-4647-a069-9edf8351b158  Ana Tiburcio             -> Ce-Ce Gerlach             palegis 2075
--   lower-41   e7a4cbe0-f253-485f-b303-05aa4fbc8a1b  Brett R. Miller          -> Brad Chambers             palegis 2084
--   lower-44   7a9d108b-d887-4961-ab7b-52e9b898c54e  Valerie S. Gaydos        -> Hadley B. Haas            palegis 2089
--   lower-45   c62e2307-298d-426e-af0b-7797d7a0b076  Anita Astorino Kulik     -> Brittany M. Bloam         palegis 2081
--   lower-50   2a52b96c-c9a2-4cd3-9098-43bb061ea581  Bud Cook                 -> Ben Humble                palegis 2068
--   lower-88   f772d23d-f9ea-4ec6-bc8f-1bba1e1c568b  Sheryl M. Delozier       -> Sara Agerton              palegis 2071
--   lower-98   168b58fe-9018-4dfe-81da-22d23ebf7295  Tom Jones                -> Nicky Woods               palegis 2078
--   lower-100  e8ebb1f1-35b6-47d8-ae90-f8f7f2efa237  Bryan Cutler             -> Dave Nissley              palegis 2070
--   lower-121  59e24e81-6ada-461d-b90d-2fd83d24aa9f  Eddie Day Pashinski      -> Jessica McClay            palegis 2077
--   lower-130  e43a900e-bb4e-40dc-ae65-30e9e76eba7f  David M. Maloney         -> Melissa G. Brewer         palegis 2069
--   lower-131  beba05d8-cfd5-4414-b55b-bf63ff4f74be  Milou Mackenzie          -> Meriam H. Sabih           palegis 2091
--   lower-137  d7514da3-a054-4b1f-9a83-288de3bda7ad  Joe Emrick               -> Jeff Warren               palegis 2086
--   lower-142  9aaac2b6-44b3-4283-a5a6-772960489f33  Joe Hogan                -> Kristin Egan              palegis 2090
--   lower-143  ad38f20a-9748-4753-89b8-0be4fbe4b453  Shelby Labs              -> Tim Hayes                 palegis 2074
--   lower-147  863ac90e-b94a-4064-95fc-ada31e72d1be  Donna Scheuren           -> Margaret Burke            palegis 2082
--   lower-148  7fce1179-7e6d-4db2-88c3-015bea0ead7a  Mary Jo Daley            -> Megan Griffin-Shelley     palegis 2072
--   lower-160  09b42712-4e57-4aa9-beac-a7655e78459d  Craig Williams           -> Elizabeth R. Moro         palegis 2083
--   lower-166  cedd0041-ac88-427b-916e-dea4dac11585  Greg Vitali              -> Judy Trombetta            palegis 2085
--   lower-187  f72e208e-7204-44ae-9d1b-c70e7cb55479  Gary W. Day              -> Rachel Cuevas             palegis 2079
--   lower-195  dacb9562-1278-46a8-a716-7420183aeabf  Keith S. Harris          -> Sierra McNeil             palegis 2073
--   lower-200  4a1d5ec1-3db8-4271-9fd7-dc9f8df8ecdb  Chris Rabb               -> Christopher M. Johnson    palegis 2088
--   upper-6    8031ab25-b16d-4c65-9670-f9a933251ce7  Frank A. Farry           -> Eileen Hartnett Albillar  palegis 2092
--   upper-16   48218171-d8f0-4840-b236-e9c01a2a94d4  Jarrett Coleman          -> Mark Pinsley              palegis 2095
--   upper-24   237dbe26-2083-4716-be4a-09db24468db5  Tracy Pennycuick         -> Christopher Thomas        palegis 2094
--   upper-36   4df16988-3a18-429f-a4e2-c6ef5ee0946c  James Andrew Malone      -> Tom Jones                 palegis 1957  [mover, from lower-98]
--   upper-40   b55c025d-0157-41c3-b7b0-fd88d5542668  Rosemary M. Brown        -> Brian Wrightson           palegis 2093
--
-- PEOPLE
--   28 new politician rows and 1 reused row (Tom Jones). Names are stored as the Legislature prints them on the card;
--   first_name and last_name come from the card's data-name ("Last First Middle"), so Eileen Hartnett Albillar has
--   last_name Albillar, as the Legislature sorts her.
--   No incoming first+last name is on any active row except Tom Jones, the mover (checked 2026-12-06 on the guard's key
--   (lower(first_name), lower(last_name)) and on a looser three-letter prefix, nickname and full-name match). The loose
--   matches are other people: Bryan Allender (Indiana District 1), Chris Johnson (Mississippi Senate 44), Chris Johnson
--   (a Louisiana congressional candidate, no seat), and inactive rows (campaign committees, Bradley Chambers, Christian
--   Thomas of El Segundo).
--   ⚠ Open States does not list the new members yet; their service rows are a follow-up 2.2 run.
--   None of the 29 outgoing members holds any other current office in our data (checked; control: the same query without
--   the "other office" filter returns their 29 PA seats, plus Chris Rabb's future U.S. House term (PA-3, from 2027-01-03),
--   which this file does not touch and V8 pins).
--   No open PR and no migration on master names any of the 29 offices (grep of migrations/ and of open PR diffs, 2026-12-06),
--   and P5 checks that no PA legislative term starting on or after 2026-12-01 exists before this file runs.
--
-- WHAT THIS FILE OVERWRITES
--   The 29 outgoing terms below, each read 2026-12-06 with term_end NULL and how_ended NULL. Each becomes term_end
--   2026-11-30 'term_expired' and gets " | closed CA_0549: ..." appended to its source, so
--   `source LIKE '%| closed CA_0549: term ended%'` finds every row this file closed. No office row changes (none of the 29 is
--   flagged vacant; is_vacant false and vacant_since NULL on all 29, and no PA legislative office is in
--   offices_missing_terms, read 2026-12-06).
--   lower-12   term f4ab5c9b-1e39-4622-9223-99521e13c8c9  Brandon Dukes            term_start 2026-09-08 (day)
--   lower-13   term e82d66c7-edb6-4c6a-93cd-dd014d0ae8d3  John A. Lawrence         term_start NULL (unknown)
--   lower-18   term e5954194-90cb-48c7-b911-dd24e12bd8de  Kathleen C. Tomlinson    term_start NULL (unknown)
--   lower-22   term 3e49c096-4aa9-49f4-bda4-b572de3c44fe  Ana Tiburcio             term_start NULL (unknown)
--   lower-41   term 0ff468fd-565f-4e22-8d29-7c2fa593c4e6  Brett R. Miller          term_start NULL (unknown)
--   lower-44   term 4864b00a-05b7-4c97-a405-dfa445e585f5  Valerie S. Gaydos        term_start NULL (unknown)
--   lower-45   term 98f2e52b-1a8c-4589-af3d-d35059e3e656  Anita Astorino Kulik     term_start NULL (unknown)
--   lower-50   term 2037180b-30cf-4c84-8ce3-e67bbf4e78b1  Bud Cook                 term_start NULL (unknown)
--   lower-88   term e51cef54-401d-4680-aa7c-f9ab786a13e0  Sheryl M. Delozier       term_start NULL (unknown)
--   lower-98   term 828b2072-fb16-449b-b19a-f4348ccbb64a  Tom Jones                term_start NULL (unknown)
--   lower-100  term 68432da5-e84b-4292-9357-0ed80dc8bd18  Bryan Cutler             term_start NULL (unknown)
--   lower-121  term 9490c7c8-70ad-4d1f-b78e-6c907049b351  Eddie Day Pashinski      term_start NULL (unknown)
--   lower-130  term 5c30dc16-700a-4ed0-ae74-6ff57c7ae4ad  David M. Maloney         term_start NULL (unknown)
--   lower-131  term 1a09d90d-f1ff-4ba7-bf3a-b1550b61349c  Milou Mackenzie          term_start NULL (unknown)
--   lower-137  term bf3f75ce-aa9c-4627-b37c-9eb8b9facd1d  Joe Emrick               term_start NULL (unknown)
--   lower-142  term ee77f04d-03ca-4abb-8639-8d269da7dff1  Joe Hogan                term_start NULL (unknown)
--   lower-143  term 41f26494-13e7-4fbb-abbd-c3fec56e35a0  Shelby Labs              term_start NULL (unknown)
--   lower-147  term 9650b15b-986e-40dd-9160-3c2b73a70db5  Donna Scheuren           term_start NULL (unknown)
--   lower-148  term 11733459-d9af-4b60-a64d-e08da1d8f69b  Mary Jo Daley            term_start NULL (unknown)
--   lower-160  term 2c0e35f4-708b-4813-85cb-4373df3fc301  Craig Williams           term_start NULL (unknown)
--   lower-166  term 7205d509-6c92-40f0-a013-1f91f8c0e31a  Greg Vitali              term_start NULL (unknown)
--   lower-187  term c6c3c7b7-b211-40da-96bf-9cd4e9b47ad7  Gary W. Day              term_start NULL (unknown)
--   lower-195  term e6a9c24a-6a53-43db-9362-46d1ffbd2068  Keith S. Harris          term_start NULL (unknown)
--   lower-200  term 2584d518-bfd9-47b1-898c-910a99a26af3  Chris Rabb               term_start NULL (unknown)
--   upper-6    term 9cf4ef64-521e-4a24-afa9-b5d2e3bfb8d7  Frank A. Farry           term_start NULL (unknown)
--   upper-16   term 5b1c933e-0128-4e1b-878b-73d9f7d782f4  Jarrett Coleman          term_start NULL (unknown)
--   upper-24   term 55ea55eb-928e-43e2-97b1-46665bb1ccb4  Tracy Pennycuick         term_start NULL (unknown)
--   upper-36   term 21ba3190-3cd1-4c5f-b898-00e4d046176b  James Andrew Malone      term_start NULL (unknown)
--   upper-40   term 029e27c2-e9bd-4335-81a8-23334b2560c7  Rosemary M. Brown        term_start NULL (unknown)
--
-- ROLLBACK: delete the 29 terms whose source ends 'CA_0549' (Tom Jones's Senate 36 term among them) and the 28 politicians
--   whose source ends 'CA_0549'; on the 29 closed terms set term_end NULL, how_ended NULL and strip the ' | closed CA_0549: ...'
--   suffix from source.
--
-- CONTROLS
--   * Seat counts: Senate 50 and House 203 held before and after; 253 distinct people after (nobody in two seats).
--   * Three seats checked by hand on the Legislature's pages: H200 Christopher M. Johnson
--     (house/members/bio/2088: "Representative-elect House District 200"; our Chris Rabb leaves), H195 Sierra McNeil
--     (bio/2073: "Representative-elect House District 195"), S36 Tom Jones (senate/members/bio/1957: "Senator-elect Senate
--     District 36", the mover).
--   * Drift (offices_missing_terms): unchanged (no PA legislative office is in it before or after).
--   * 18 controls, each a rolled-back dry run with one tamper, each failing on its own gate's message: P1 (an office title),
--     P2 (Dukes's recorded start), P3 (an unplanned active namesake; the mover given another open term), P4 (a Senate seat
--     emptied), P5 (a PA seat already holding a term from 2026-12-02), V1, V2 (Farry's how_ended), V3 (a new term's
--     precision), V4 (someone in two seats), V5 (an outgoing member re-seated; the mover given a second seat), V6 (drift;
--     a vacancy flag), V7, V8 (a third term for the mover; Rabb's U.S. House start moved), and the incumbency guard (Rabb's
--     race row flipped after the snapshot). Not reached on their own: P1's plan-row count, P4's House half and V4's
--     held-seat count (same shapes as the halves that are).
--   * The incumbency guard's scope holds 1 race row: Chris Rabb, U.S. Representative District 3, 2026-11-03 PA general,
--     is_incumbent false. This file does not touch that office.

BEGIN;

CREATE TEMP TABLE _ca_0549_plan (
  office_id uuid PRIMARY KEY, seat text, district_type text, label text, title text,
  old_term_id uuid NOT NULL, old_pid uuid NOT NULL, old_name text, old_start date,
  new_pid uuid NOT NULL, new_full text, new_first text, new_last text,
  is_new boolean NOT NULL, mover_from text,
  term_start date NOT NULL, start_precision text NOT NULL, how_started text, close_on date NOT NULL, how_ended text NOT NULL,
  src text NOT NULL,
  CHECK (close_on = term_start - 1),
  CHECK (is_new = (mover_from IS NULL))
) ON COMMIT DROP;
INSERT INTO _ca_0549_plan VALUES
  ('6fd0798a-2d99-4aa7-ba0f-5b3d4388234c'::uuid, 'lower-12', 'STATE_LOWER', 'State House District 12', 'Representative', 'f4ab5c9b-1e39-4622-9223-99521e13c8c9'::uuid, 'fcd9177a-b1ad-4a4f-9267-56a85b9ba7ff'::uuid, 'Brandon Dukes', DATE '2026-09-08', 'f4b15198-88d8-5254-b5c9-8c3d6f422c97'::uuid, 'Scott R. Timko', 'Scott', 'Timko', true, NULL, DATE '2026-12-01', 'day', 'elected', DATE '2026-11-30', 'term_expired',
   'Pennsylvania General Assembly, House member list www.palegis.us/house/members?SessYr=2027 (2027-2028 session) and member page https://www.palegis.us/house/members/bio/2076/rep-timko (palegis id 2076), read 2026-12-06: "Scott R. Timko", Representative-elect, House District 12. Pa. Const. art. II, sec. 2: members'' "term of service shall begin on the first day of December next after their election." The general election was 2026-11-03, so the term began 2026-12-01. CA_0549'),
  ('1d73a8da-90dc-425d-9791-4941b3fcf5ae'::uuid, 'lower-13', 'STATE_LOWER', 'State House District 13', 'Representative', 'e82d66c7-edb6-4c6a-93cd-dd014d0ae8d3'::uuid, '90d13e44-eff6-47b2-829f-043935ec7f49'::uuid, 'John A. Lawrence', NULL, '450cbb5f-ee78-50d6-869a-5eff2574b60b'::uuid, 'Madelyn G. Alvarino', 'Madelyn', 'Alvarino', true, NULL, DATE '2026-12-01', 'day', 'elected', DATE '2026-11-30', 'term_expired',
   'Pennsylvania General Assembly, House member list www.palegis.us/house/members?SessYr=2027 (2027-2028 session) and member page https://www.palegis.us/house/members/bio/2087/rep-alvarino (palegis id 2087), read 2026-12-06: "Madelyn G. Alvarino", Representative-elect, House District 13. Pa. Const. art. II, sec. 2: members'' "term of service shall begin on the first day of December next after their election." The general election was 2026-11-03, so the term began 2026-12-01. CA_0549'),
  ('d43a7b75-9408-4f5b-b9d0-0c440559a235'::uuid, 'lower-18', 'STATE_LOWER', 'State House District 18', 'Representative', 'e5954194-90cb-48c7-b911-dd24e12bd8de'::uuid, 'e96f1aeb-b347-438c-8214-df74a5f62721'::uuid, 'Kathleen C. Tomlinson', NULL, '3951f2ba-ede0-5d9a-9922-c2e0d519ab63'::uuid, 'Bryan Allen', 'Bryan', 'Allen', true, NULL, DATE '2026-12-01', 'day', 'elected', DATE '2026-11-30', 'term_expired',
   'Pennsylvania General Assembly, House member list www.palegis.us/house/members?SessYr=2027 (2027-2028 session) and member page https://www.palegis.us/house/members/bio/2080/rep-allen (palegis id 2080), read 2026-12-06: "Bryan Allen", Representative-elect, House District 18. Pa. Const. art. II, sec. 2: members'' "term of service shall begin on the first day of December next after their election." The general election was 2026-11-03, so the term began 2026-12-01. CA_0549'),
  ('31c2c0b4-b6fb-4647-a069-9edf8351b158'::uuid, 'lower-22', 'STATE_LOWER', 'State House District 22', 'Representative', '3e49c096-4aa9-49f4-bda4-b572de3c44fe'::uuid, 'fefa9dc8-040d-4e7e-9fcf-97ff1c1bb557'::uuid, 'Ana Tiburcio', NULL, 'b100b17f-cc70-5cab-bb53-3181ab56146b'::uuid, 'Ce-Ce Gerlach', 'Ce-Ce', 'Gerlach', true, NULL, DATE '2026-12-01', 'day', 'elected', DATE '2026-11-30', 'term_expired',
   'Pennsylvania General Assembly, House member list www.palegis.us/house/members?SessYr=2027 (2027-2028 session) and member page https://www.palegis.us/house/members/bio/2075/rep-gerlach (palegis id 2075), read 2026-12-06: "Ce-Ce Gerlach", Representative-elect, House District 22. Pa. Const. art. II, sec. 2: members'' "term of service shall begin on the first day of December next after their election." The general election was 2026-11-03, so the term began 2026-12-01. CA_0549'),
  ('e7a4cbe0-f253-485f-b303-05aa4fbc8a1b'::uuid, 'lower-41', 'STATE_LOWER', 'State House District 41', 'Representative', '0ff468fd-565f-4e22-8d29-7c2fa593c4e6'::uuid, '540458fd-aede-402a-8f27-0518b632acdc'::uuid, 'Brett R. Miller', NULL, 'fb2c4c3e-5384-5455-8798-768156558b68'::uuid, 'Brad Chambers', 'Brad', 'Chambers', true, NULL, DATE '2026-12-01', 'day', 'elected', DATE '2026-11-30', 'term_expired',
   'Pennsylvania General Assembly, House member list www.palegis.us/house/members?SessYr=2027 (2027-2028 session) and member page https://www.palegis.us/house/members/bio/2084/rep-chambers (palegis id 2084), read 2026-12-06: "Brad Chambers", Representative-elect, House District 41. Pa. Const. art. II, sec. 2: members'' "term of service shall begin on the first day of December next after their election." The general election was 2026-11-03, so the term began 2026-12-01. CA_0549'),
  ('7a9d108b-d887-4961-ab7b-52e9b898c54e'::uuid, 'lower-44', 'STATE_LOWER', 'State House District 44', 'Representative', '4864b00a-05b7-4c97-a405-dfa445e585f5'::uuid, '766e8991-702d-4031-900c-1cd0c935c901'::uuid, 'Valerie S. Gaydos', NULL, '2fe2b8ba-1ea3-5a60-92f6-4c8534c1d77d'::uuid, 'Hadley B. Haas', 'Hadley', 'Haas', true, NULL, DATE '2026-12-01', 'day', 'elected', DATE '2026-11-30', 'term_expired',
   'Pennsylvania General Assembly, House member list www.palegis.us/house/members?SessYr=2027 (2027-2028 session) and member page https://www.palegis.us/house/members/bio/2089/rep-haas (palegis id 2089), read 2026-12-06: "Hadley B. Haas", Representative-elect, House District 44. Pa. Const. art. II, sec. 2: members'' "term of service shall begin on the first day of December next after their election." The general election was 2026-11-03, so the term began 2026-12-01. CA_0549'),
  ('c62e2307-298d-426e-af0b-7797d7a0b076'::uuid, 'lower-45', 'STATE_LOWER', 'State House District 45', 'Representative', '98f2e52b-1a8c-4589-af3d-d35059e3e656'::uuid, 'e55585b3-cc7c-4fab-820b-869a1df763e2'::uuid, 'Anita Astorino Kulik', NULL, 'a9e1385c-5281-5305-a04a-e3224ff44b13'::uuid, 'Brittany M. Bloam', 'Brittany', 'Bloam', true, NULL, DATE '2026-12-01', 'day', 'elected', DATE '2026-11-30', 'term_expired',
   'Pennsylvania General Assembly, House member list www.palegis.us/house/members?SessYr=2027 (2027-2028 session) and member page https://www.palegis.us/house/members/bio/2081/rep-bloam (palegis id 2081), read 2026-12-06: "Brittany M. Bloam", Representative-elect, House District 45. Pa. Const. art. II, sec. 2: members'' "term of service shall begin on the first day of December next after their election." The general election was 2026-11-03, so the term began 2026-12-01. CA_0549'),
  ('2a52b96c-c9a2-4cd3-9098-43bb061ea581'::uuid, 'lower-50', 'STATE_LOWER', 'State House District 50', 'Representative', '2037180b-30cf-4c84-8ce3-e67bbf4e78b1'::uuid, '44be1280-e396-4640-86a4-0a3acff14d9e'::uuid, 'Bud Cook', NULL, '7cc6057a-08f0-5dad-a9c2-c81cca9f9e4a'::uuid, 'Ben Humble', 'Ben', 'Humble', true, NULL, DATE '2026-12-01', 'day', 'elected', DATE '2026-11-30', 'term_expired',
   'Pennsylvania General Assembly, House member list www.palegis.us/house/members?SessYr=2027 (2027-2028 session) and member page https://www.palegis.us/house/members/bio/2068/rep-humble (palegis id 2068), read 2026-12-06: "Ben Humble", Representative-elect, House District 50. Pa. Const. art. II, sec. 2: members'' "term of service shall begin on the first day of December next after their election." The general election was 2026-11-03, so the term began 2026-12-01. CA_0549'),
  ('f772d23d-f9ea-4ec6-bc8f-1bba1e1c568b'::uuid, 'lower-88', 'STATE_LOWER', 'State House District 88', 'Representative', 'e51cef54-401d-4680-aa7c-f9ab786a13e0'::uuid, '78d7c1ff-7dc1-42c4-9051-f331c15ac7b1'::uuid, 'Sheryl M. Delozier', NULL, '125429a1-751f-5c56-8fd0-51f70ecca001'::uuid, 'Sara Agerton', 'Sara', 'Agerton', true, NULL, DATE '2026-12-01', 'day', 'elected', DATE '2026-11-30', 'term_expired',
   'Pennsylvania General Assembly, House member list www.palegis.us/house/members?SessYr=2027 (2027-2028 session) and member page https://www.palegis.us/house/members/bio/2071/rep-agerton (palegis id 2071), read 2026-12-06: "Sara Agerton", Representative-elect, House District 88. Pa. Const. art. II, sec. 2: members'' "term of service shall begin on the first day of December next after their election." The general election was 2026-11-03, so the term began 2026-12-01. CA_0549'),
  ('168b58fe-9018-4dfe-81da-22d23ebf7295'::uuid, 'lower-98', 'STATE_LOWER', 'State House District 98', 'Representative', '828b2072-fb16-449b-b19a-f4348ccbb64a'::uuid, '9d2c3de9-040f-4c49-b10e-bb7596f4cf37'::uuid, 'Tom Jones', NULL, '2f948232-670e-5ffb-beac-372f7b1a9d89'::uuid, 'Nicky Woods', 'Nicky', 'Woods', true, NULL, DATE '2026-12-01', 'day', 'elected', DATE '2026-11-30', 'term_expired',
   'Pennsylvania General Assembly, House member list www.palegis.us/house/members?SessYr=2027 (2027-2028 session) and member page https://www.palegis.us/house/members/bio/2078/rep-woods (palegis id 2078), read 2026-12-06: "Nicky Woods", Representative-elect, House District 98. Pa. Const. art. II, sec. 2: members'' "term of service shall begin on the first day of December next after their election." The general election was 2026-11-03, so the term began 2026-12-01. CA_0549'),
  ('e8ebb1f1-35b6-47d8-ae90-f8f7f2efa237'::uuid, 'lower-100', 'STATE_LOWER', 'State House District 100', 'Representative', '68432da5-e84b-4292-9357-0ed80dc8bd18'::uuid, '500e23d3-1d65-43cd-8be8-bbd63c300665'::uuid, 'Bryan Cutler', NULL, '07dc74ca-98b1-5170-a251-41574831da8d'::uuid, 'Dave Nissley', 'Dave', 'Nissley', true, NULL, DATE '2026-12-01', 'day', 'elected', DATE '2026-11-30', 'term_expired',
   'Pennsylvania General Assembly, House member list www.palegis.us/house/members?SessYr=2027 (2027-2028 session) and member page https://www.palegis.us/house/members/bio/2070/rep-nissley (palegis id 2070), read 2026-12-06: "Dave Nissley", Representative-elect, House District 100. Pa. Const. art. II, sec. 2: members'' "term of service shall begin on the first day of December next after their election." The general election was 2026-11-03, so the term began 2026-12-01. CA_0549'),
  ('59e24e81-6ada-461d-b90d-2fd83d24aa9f'::uuid, 'lower-121', 'STATE_LOWER', 'State House District 121', 'Representative', '9490c7c8-70ad-4d1f-b78e-6c907049b351'::uuid, 'bd8edff9-0d2b-4d20-9fbf-329c1d1d2316'::uuid, 'Eddie Day Pashinski', NULL, '5e7a7084-f1dc-5331-a99c-5c8fa84957c7'::uuid, 'Jessica McClay', 'Jessica', 'McClay', true, NULL, DATE '2026-12-01', 'day', 'elected', DATE '2026-11-30', 'term_expired',
   'Pennsylvania General Assembly, House member list www.palegis.us/house/members?SessYr=2027 (2027-2028 session) and member page https://www.palegis.us/house/members/bio/2077/rep-mcclay (palegis id 2077), read 2026-12-06: "Jessica McClay", Representative-elect, House District 121. Pa. Const. art. II, sec. 2: members'' "term of service shall begin on the first day of December next after their election." The general election was 2026-11-03, so the term began 2026-12-01. CA_0549'),
  ('e43a900e-bb4e-40dc-ae65-30e9e76eba7f'::uuid, 'lower-130', 'STATE_LOWER', 'State House District 130', 'Representative', '5c30dc16-700a-4ed0-ae74-6ff57c7ae4ad'::uuid, '4898bc23-98b0-4fc5-963b-2c174eba519f'::uuid, 'David M. Maloney', NULL, '8578a035-f27c-5351-a6e3-450a51580ec5'::uuid, 'Melissa G. Brewer', 'Melissa', 'Brewer', true, NULL, DATE '2026-12-01', 'day', 'elected', DATE '2026-11-30', 'term_expired',
   'Pennsylvania General Assembly, House member list www.palegis.us/house/members?SessYr=2027 (2027-2028 session) and member page https://www.palegis.us/house/members/bio/2069/rep-brewer (palegis id 2069), read 2026-12-06: "Melissa G. Brewer", Representative-elect, House District 130. Pa. Const. art. II, sec. 2: members'' "term of service shall begin on the first day of December next after their election." The general election was 2026-11-03, so the term began 2026-12-01. CA_0549'),
  ('beba05d8-cfd5-4414-b55b-bf63ff4f74be'::uuid, 'lower-131', 'STATE_LOWER', 'State House District 131', 'Representative', '1a09d90d-f1ff-4ba7-bf3a-b1550b61349c'::uuid, 'e04459c0-6a92-4275-a1aa-51b19be0e2fe'::uuid, 'Milou Mackenzie', NULL, 'e1b4a190-aefe-54d5-9a22-c1220d65c41c'::uuid, 'Meriam H. Sabih', 'Meriam', 'Sabih', true, NULL, DATE '2026-12-01', 'day', 'elected', DATE '2026-11-30', 'term_expired',
   'Pennsylvania General Assembly, House member list www.palegis.us/house/members?SessYr=2027 (2027-2028 session) and member page https://www.palegis.us/house/members/bio/2091/rep-sabih (palegis id 2091), read 2026-12-06: "Meriam H. Sabih", Representative-elect, House District 131. Pa. Const. art. II, sec. 2: members'' "term of service shall begin on the first day of December next after their election." The general election was 2026-11-03, so the term began 2026-12-01. CA_0549'),
  ('d7514da3-a054-4b1f-9a83-288de3bda7ad'::uuid, 'lower-137', 'STATE_LOWER', 'State House District 137', 'Representative', 'bf3f75ce-aa9c-4627-b37c-9eb8b9facd1d'::uuid, 'a8cd5c6f-ca28-4c4d-b5e1-1555c9dc65f1'::uuid, 'Joe Emrick', NULL, 'e94e052a-8676-53fd-904c-e8c66e383196'::uuid, 'Jeff Warren', 'Jeff', 'Warren', true, NULL, DATE '2026-12-01', 'day', 'elected', DATE '2026-11-30', 'term_expired',
   'Pennsylvania General Assembly, House member list www.palegis.us/house/members?SessYr=2027 (2027-2028 session) and member page https://www.palegis.us/house/members/bio/2086/rep-j-warren (palegis id 2086), read 2026-12-06: "Jeff Warren", Representative-elect, House District 137. Pa. Const. art. II, sec. 2: members'' "term of service shall begin on the first day of December next after their election." The general election was 2026-11-03, so the term began 2026-12-01. CA_0549'),
  ('9aaac2b6-44b3-4283-a5a6-772960489f33'::uuid, 'lower-142', 'STATE_LOWER', 'State House District 142', 'Representative', 'ee77f04d-03ca-4abb-8639-8d269da7dff1'::uuid, '0187c103-4961-4d98-be44-46f49aa7e71a'::uuid, 'Joe Hogan', NULL, 'd1ab418f-99e0-5cbb-8965-829b33c2e54c'::uuid, 'Kristin Egan', 'Kristin', 'Egan', true, NULL, DATE '2026-12-01', 'day', 'elected', DATE '2026-11-30', 'term_expired',
   'Pennsylvania General Assembly, House member list www.palegis.us/house/members?SessYr=2027 (2027-2028 session) and member page https://www.palegis.us/house/members/bio/2090/rep-egan (palegis id 2090), read 2026-12-06: "Kristin Egan", Representative-elect, House District 142. Pa. Const. art. II, sec. 2: members'' "term of service shall begin on the first day of December next after their election." The general election was 2026-11-03, so the term began 2026-12-01. CA_0549'),
  ('ad38f20a-9748-4753-89b8-0be4fbe4b453'::uuid, 'lower-143', 'STATE_LOWER', 'State House District 143', 'Representative', '41f26494-13e7-4fbb-abbd-c3fec56e35a0'::uuid, '1f36df7c-8496-41c3-bacd-a8f8b211b7f8'::uuid, 'Shelby Labs', NULL, 'ed69a568-2e66-536d-8741-22304f347055'::uuid, 'Tim Hayes', 'Tim', 'Hayes', true, NULL, DATE '2026-12-01', 'day', 'elected', DATE '2026-11-30', 'term_expired',
   'Pennsylvania General Assembly, House member list www.palegis.us/house/members?SessYr=2027 (2027-2028 session) and member page https://www.palegis.us/house/members/bio/2074/rep-hayes (palegis id 2074), read 2026-12-06: "Tim Hayes", Representative-elect, House District 143. Pa. Const. art. II, sec. 2: members'' "term of service shall begin on the first day of December next after their election." The general election was 2026-11-03, so the term began 2026-12-01. CA_0549'),
  ('863ac90e-b94a-4064-95fc-ada31e72d1be'::uuid, 'lower-147', 'STATE_LOWER', 'State House District 147', 'Representative', '9650b15b-986e-40dd-9160-3c2b73a70db5'::uuid, '922cf921-d333-4a8d-94b6-5f062e83c971'::uuid, 'Donna Scheuren', NULL, '86dba51e-957f-56e6-83ff-16e0679f7fc7'::uuid, 'Margaret Burke', 'Margaret', 'Burke', true, NULL, DATE '2026-12-01', 'day', 'elected', DATE '2026-11-30', 'term_expired',
   'Pennsylvania General Assembly, House member list www.palegis.us/house/members?SessYr=2027 (2027-2028 session) and member page https://www.palegis.us/house/members/bio/2082/rep-burke (palegis id 2082), read 2026-12-06: "Margaret Burke", Representative-elect, House District 147. Pa. Const. art. II, sec. 2: members'' "term of service shall begin on the first day of December next after their election." The general election was 2026-11-03, so the term began 2026-12-01. CA_0549'),
  ('7fce1179-7e6d-4db2-88c3-015bea0ead7a'::uuid, 'lower-148', 'STATE_LOWER', 'State House District 148', 'Representative', '11733459-d9af-4b60-a64d-e08da1d8f69b'::uuid, '6aebb023-6299-4074-b33b-b40bb113741c'::uuid, 'Mary Jo Daley', NULL, '354e4c10-44c5-5620-bbf4-57a4ded51b26'::uuid, 'Megan Griffin-Shelley', 'Megan', 'Griffin-Shelley', true, NULL, DATE '2026-12-01', 'day', 'elected', DATE '2026-11-30', 'term_expired',
   'Pennsylvania General Assembly, House member list www.palegis.us/house/members?SessYr=2027 (2027-2028 session) and member page https://www.palegis.us/house/members/bio/2072/rep-griffin-shelley (palegis id 2072), read 2026-12-06: "Megan Griffin-Shelley", Representative-elect, House District 148. Pa. Const. art. II, sec. 2: members'' "term of service shall begin on the first day of December next after their election." The general election was 2026-11-03, so the term began 2026-12-01. CA_0549'),
  ('09b42712-4e57-4aa9-beac-a7655e78459d'::uuid, 'lower-160', 'STATE_LOWER', 'State House District 160', 'Representative', '2c0e35f4-708b-4813-85cb-4373df3fc301'::uuid, '9b25cb45-ccd3-4d8d-bb74-c149ebf56753'::uuid, 'Craig Williams', NULL, 'd088838a-ee28-5323-a9dc-0469e2261b53'::uuid, 'Elizabeth R. Moro', 'Elizabeth', 'Moro', true, NULL, DATE '2026-12-01', 'day', 'elected', DATE '2026-11-30', 'term_expired',
   'Pennsylvania General Assembly, House member list www.palegis.us/house/members?SessYr=2027 (2027-2028 session) and member page https://www.palegis.us/house/members/bio/2083/rep-moro (palegis id 2083), read 2026-12-06: "Elizabeth R. Moro", Representative-elect, House District 160. Pa. Const. art. II, sec. 2: members'' "term of service shall begin on the first day of December next after their election." The general election was 2026-11-03, so the term began 2026-12-01. CA_0549'),
  ('cedd0041-ac88-427b-916e-dea4dac11585'::uuid, 'lower-166', 'STATE_LOWER', 'State House District 166', 'Representative', '7205d509-6c92-40f0-a013-1f91f8c0e31a'::uuid, 'fe5460c1-8496-4659-865d-7d689c95de5c'::uuid, 'Greg Vitali', NULL, 'efb8449e-b260-5e33-8d4c-4c3d55677f2e'::uuid, 'Judy Trombetta', 'Judy', 'Trombetta', true, NULL, DATE '2026-12-01', 'day', 'elected', DATE '2026-11-30', 'term_expired',
   'Pennsylvania General Assembly, House member list www.palegis.us/house/members?SessYr=2027 (2027-2028 session) and member page https://www.palegis.us/house/members/bio/2085/rep-trombetta (palegis id 2085), read 2026-12-06: "Judy Trombetta", Representative-elect, House District 166. Pa. Const. art. II, sec. 2: members'' "term of service shall begin on the first day of December next after their election." The general election was 2026-11-03, so the term began 2026-12-01. CA_0549'),
  ('f72e208e-7204-44ae-9d1b-c70e7cb55479'::uuid, 'lower-187', 'STATE_LOWER', 'State House District 187', 'Representative', 'c6c3c7b7-b211-40da-96bf-9cd4e9b47ad7'::uuid, 'd65a5753-38a7-47e5-9bc7-b280e0771283'::uuid, 'Gary W. Day', NULL, '42ee0eb0-d613-5316-a41d-d64624b5fd29'::uuid, 'Rachel Cuevas', 'Rachel', 'Cuevas', true, NULL, DATE '2026-12-01', 'day', 'elected', DATE '2026-11-30', 'term_expired',
   'Pennsylvania General Assembly, House member list www.palegis.us/house/members?SessYr=2027 (2027-2028 session) and member page https://www.palegis.us/house/members/bio/2079/rep-cuevas (palegis id 2079), read 2026-12-06: "Rachel Cuevas", Representative-elect, House District 187. Pa. Const. art. II, sec. 2: members'' "term of service shall begin on the first day of December next after their election." The general election was 2026-11-03, so the term began 2026-12-01. CA_0549'),
  ('dacb9562-1278-46a8-a716-7420183aeabf'::uuid, 'lower-195', 'STATE_LOWER', 'State House District 195', 'Representative', 'e6a9c24a-6a53-43db-9362-46d1ffbd2068'::uuid, 'ac6d40eb-e42b-4aff-a172-38e4b8354b6d'::uuid, 'Keith S. Harris', NULL, '61381908-b935-563c-8d7e-e6b4ed9b8d9f'::uuid, 'Sierra McNeil', 'Sierra', 'McNeil', true, NULL, DATE '2026-12-01', 'day', 'elected', DATE '2026-11-30', 'term_expired',
   'Pennsylvania General Assembly, House member list www.palegis.us/house/members?SessYr=2027 (2027-2028 session) and member page https://www.palegis.us/house/members/bio/2073/rep-s-mcneil (palegis id 2073), read 2026-12-06: "Sierra McNeil", Representative-elect, House District 195. Pa. Const. art. II, sec. 2: members'' "term of service shall begin on the first day of December next after their election." The general election was 2026-11-03, so the term began 2026-12-01. Keith S. Harris (palegis id 2020) lost the 2026-05-19 Democratic primary to McNeil and was not on the November ballot; his palegis page now forwards to the House Archives (member-biography?ID=9792: House 195, sessions 2024-2026). The 2027 list still prints a card for him, with no contact link and no member page. CA_0549'),
  ('4a1d5ec1-3db8-4271-9fd7-dc9f8df8ecdb'::uuid, 'lower-200', 'STATE_LOWER', 'State House District 200', 'Representative', '2584d518-bfd9-47b1-898c-910a99a26af3'::uuid, '013bf70b-627c-4699-b11d-67924e6916a2'::uuid, 'Chris Rabb', NULL, 'b5314d6f-81bd-5c20-af01-599788f0326c'::uuid, 'Christopher M. Johnson', 'Christopher', 'Johnson', true, NULL, DATE '2026-12-01', 'day', 'elected', DATE '2026-11-30', 'term_expired',
   'Pennsylvania General Assembly, House member list www.palegis.us/house/members?SessYr=2027 (2027-2028 session) and member page https://www.palegis.us/house/members/bio/2088/rep-johnson (palegis id 2088), read 2026-12-06: "Christopher M. Johnson", Representative-elect, House District 200. Pa. Const. art. II, sec. 2: members'' "term of service shall begin on the first day of December next after their election." The general election was 2026-11-03, so the term began 2026-12-01. CA_0549'),
  ('8031ab25-b16d-4c65-9670-f9a933251ce7'::uuid, 'upper-6', 'STATE_UPPER', 'State Senate District 6', 'Senator', '9cf4ef64-521e-4a24-afa9-b5d2e3bfb8d7'::uuid, '0ffdcdb0-a5f4-44c6-93e3-30c797b3bfce'::uuid, 'Frank A. Farry', NULL, '59913e3d-e2fe-53bd-892f-241903245f03'::uuid, 'Eileen Hartnett Albillar', 'Eileen', 'Albillar', true, NULL, DATE '2026-12-01', 'day', 'elected', DATE '2026-11-30', 'term_expired',
   'Pennsylvania General Assembly, Senate member list www.palegis.us/senate/members?SessYr=2027 (2027-2028 session) and member page https://www.palegis.us/senate/members/bio/2092/sen-albillar (palegis id 2092), read 2026-12-06: "Eileen Hartnett Albillar", Senator-elect, Senate District 6. Pa. Const. art. II, sec. 2: members'' "term of service shall begin on the first day of December next after their election." The general election was 2026-11-03, so the term began 2026-12-01. CA_0549'),
  ('48218171-d8f0-4840-b236-e9c01a2a94d4'::uuid, 'upper-16', 'STATE_UPPER', 'State Senate District 16', 'Senator', '5b1c933e-0128-4e1b-878b-73d9f7d782f4'::uuid, 'cf295204-81d6-4268-9362-242799ff5d96'::uuid, 'Jarrett Coleman', NULL, 'f5cbf6b3-cdb5-5bec-81dd-864a3a1b9366'::uuid, 'Mark Pinsley', 'Mark', 'Pinsley', true, NULL, DATE '2026-12-01', 'day', 'elected', DATE '2026-11-30', 'term_expired',
   'Pennsylvania General Assembly, Senate member list www.palegis.us/senate/members?SessYr=2027 (2027-2028 session) and member page https://www.palegis.us/senate/members/bio/2095/sen-pinsley (palegis id 2095), read 2026-12-06: "Mark Pinsley", Senator-elect, Senate District 16. Pa. Const. art. II, sec. 2: members'' "term of service shall begin on the first day of December next after their election." The general election was 2026-11-03, so the term began 2026-12-01. CA_0549'),
  ('237dbe26-2083-4716-be4a-09db24468db5'::uuid, 'upper-24', 'STATE_UPPER', 'State Senate District 24', 'Senator', '55ea55eb-928e-43e2-97b1-46665bb1ccb4'::uuid, 'ce4c2b39-8000-475c-87ef-0c914809cb1a'::uuid, 'Tracy Pennycuick', NULL, '652e13e3-28c6-59a3-83cb-54ec4abc0d05'::uuid, 'Christopher Thomas', 'Christopher', 'Thomas', true, NULL, DATE '2026-12-01', 'day', 'elected', DATE '2026-11-30', 'term_expired',
   'Pennsylvania General Assembly, Senate member list www.palegis.us/senate/members?SessYr=2027 (2027-2028 session) and member page https://www.palegis.us/senate/members/bio/2094/sen-thomas (palegis id 2094), read 2026-12-06: "Christopher Thomas", Senator-elect, Senate District 24. Pa. Const. art. II, sec. 2: members'' "term of service shall begin on the first day of December next after their election." The general election was 2026-11-03, so the term began 2026-12-01. CA_0549'),
  ('4df16988-3a18-429f-a4e2-c6ef5ee0946c'::uuid, 'upper-36', 'STATE_UPPER', 'State Senate District 36', 'Senator', '21ba3190-3cd1-4c5f-b898-00e4d046176b'::uuid, 'd92b1dfa-8d0d-4157-9e13-2ce0c2687150'::uuid, 'James Andrew Malone', NULL, '9d2c3de9-040f-4c49-b10e-bb7596f4cf37'::uuid, 'Tom Jones', 'Tom', 'Jones', false, 'lower-98', DATE '2026-12-01', 'day', 'elected', DATE '2026-11-30', 'term_expired',
   'Pennsylvania General Assembly, Senate member list www.palegis.us/senate/members?SessYr=2027 (2027-2028 session) and member page https://www.palegis.us/senate/members/bio/1957/sen-jones (palegis id 1957), read 2026-12-06: "Tom Jones", Senator-elect, Senate District 36. Pa. Const. art. II, sec. 2: members'' "term of service shall begin on the first day of December next after their election." The general election was 2026-11-03, so the term began 2026-12-01. Same person as our House 98 member Tom Jones: palegis id 1957 is the House 98 card on the 2025-2026 House list and the Senate 36 card on the 2027-2028 Senate list; House Archives member-biography?ID=9555 (Thomas M. Jones, House 98, sessions 2023-2026) and the Senate page give the same school (Lancaster Catholic, 1992), business and township offices; the two photos are the same portrait. CA_0549'),
  ('b55c025d-0157-41c3-b7b0-fd88d5542668'::uuid, 'upper-40', 'STATE_UPPER', 'State Senate District 40', 'Senator', '029e27c2-e9bd-4335-81a8-23334b2560c7'::uuid, '7eed0b57-d81b-4711-a327-6230ed3e48e8'::uuid, 'Rosemary M. Brown', NULL, '7b1ae36d-a6c9-54d3-b404-48d9a2946897'::uuid, 'Brian Wrightson', 'Brian', 'Wrightson', true, NULL, DATE '2026-12-01', 'day', 'elected', DATE '2026-11-30', 'term_expired',
   'Pennsylvania General Assembly, Senate member list www.palegis.us/senate/members?SessYr=2027 (2027-2028 session) and member page https://www.palegis.us/senate/members/bio/2093/sen-wrightson (palegis id 2093), read 2026-12-06: "Brian Wrightson", Senator-elect, Senate District 40. Pa. Const. art. II, sec. 2: members'' "term of service shall begin on the first day of December next after their election." The general election was 2026-11-03, so the term began 2026-12-01. CA_0549');

CREATE TEMP TABLE _ca_0549_drift ON COMMIT DROP AS
SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged
  FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;

-- P1-P5: the world is what the header says, before anything is written.
DO $$
DECLARE n int; bad text;
BEGIN
  SELECT count(*) INTO n FROM _ca_0549_plan;
  IF n <> 29 THEN RAISE EXCEPTION 'CA_0549 P1: plan has % rows, expected 29', n; END IF;

  -- P1: every pinned office is the seat the plan names, and none is flagged vacant.
  SELECT count(*) INTO n
    FROM _ca_0549_plan pl
    JOIN essentials.offices o ON o.id = pl.office_id AND upper(o.representing_state) = 'PA' AND o.title = pl.title
         AND NOT o.is_vacant AND o.vacant_since IS NULL
    JOIN essentials.districts dd ON dd.id = o.district_id AND dd.district_type = pl.district_type AND dd.label = pl.label;
  IF n <> 29 THEN RAISE EXCEPTION 'CA_0549 P1: only % of 29 offices are the unflagged PA seats the plan names', n; END IF;

  -- P2: each outgoing term is open, held by the outgoing member, with the start the header records, and is the
  -- office's only term.
  SELECT count(*) INTO n FROM _ca_0549_plan pl JOIN essentials.office_terms ot ON ot.id = pl.old_term_id
   WHERE ot.office_id = pl.office_id AND ot.politician_id = pl.old_pid AND ot.term_end IS NULL AND ot.how_ended IS NULL
     AND ot.term_start IS NOT DISTINCT FROM pl.old_start
     AND (SELECT count(*) FROM essentials.office_terms o2t WHERE o2t.office_id = pl.office_id) = 1;
  IF n <> 29 THEN
    SELECT string_agg(pl.seat || ' ' || pl.old_name, ', ') INTO bad FROM _ca_0549_plan pl
     WHERE NOT EXISTS (SELECT 1 FROM essentials.office_terms ot WHERE ot.id = pl.old_term_id AND ot.office_id = pl.office_id
                         AND ot.politician_id = pl.old_pid AND ot.term_end IS NULL AND ot.term_start IS NOT DISTINCT FROM pl.old_start);
    RAISE EXCEPTION 'CA_0549 P2: only % of 29 outgoing terms match the header (seat, member, open, start; or another term on the office): %', n, coalesce(bad, '(each term matches; another term exists on its office)');
  END IF;

  -- P3: new people are new: uuid unused, and no active namesake on the guard's key.
  SELECT count(*) INTO n FROM _ca_0549_plan pl
   WHERE pl.is_new AND NOT EXISTS (SELECT 1 FROM essentials.politicians p WHERE p.id = pl.new_pid)
     AND NOT EXISTS (SELECT 1 FROM essentials.politicians p WHERE p.is_active
                       AND lower(btrim(p.first_name)) = lower(pl.new_first) AND lower(btrim(p.last_name)) = lower(pl.new_last));
  IF n <> 28 THEN RAISE EXCEPTION 'CA_0549 P3: only % of 28 new people are unused uuids with no active namesake', n; END IF;
  -- P3 (mover): the reused row is active, carries the planned name, is the outgoing holder of the House seat the plan
  -- names (mover_from), and holds nothing else open on the day its Senate term starts.
  SELECT count(*) INTO n FROM _ca_0549_plan pl JOIN essentials.politicians p ON p.id = pl.new_pid
   WHERE NOT pl.is_new AND p.is_active AND lower(btrim(p.first_name)) = lower(pl.new_first) AND lower(btrim(p.last_name)) = lower(pl.new_last)
     AND EXISTS (SELECT 1 FROM _ca_0549_plan pr WHERE pr.seat = pl.mover_from AND pr.old_pid = pl.new_pid AND pr.district_type = 'STATE_LOWER')
     AND (SELECT count(*) FROM essentials.office_terms ot WHERE ot.politician_id = pl.new_pid
            AND (ot.term_end IS NULL OR ot.term_end >= pl.term_start)) = 1;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0549 P3: only % of 1 chamber-movers are the outgoing holder of their planned House seat and hold nothing else', n; END IF;

  -- P4: before, both chambers are fully held.
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'PA' AND dd.district_type = 'STATE_UPPER' AND och.politician_id IS NOT NULL;
  IF n <> 50 THEN RAISE EXCEPTION 'CA_0549 P4: PA Senate has % held seats before, expected 50', n; END IF;
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'PA' AND dd.district_type = 'STATE_LOWER' AND och.politician_id IS NOT NULL;
  IF n <> 203 THEN RAISE EXCEPTION 'CA_0549 P4: PA House has % held seats before, expected 203', n; END IF;

  -- P5: nobody has re-seated any PA legislative seat for the new term yet (no term on one starts on or after 2026-12-01).
  SELECT count(*) INTO n FROM essentials.office_terms ot JOIN essentials.offices o ON o.id = ot.office_id
    JOIN essentials.districts dd ON dd.id = o.district_id
   WHERE upper(o.representing_state) = 'PA' AND dd.district_type IN ('STATE_UPPER', 'STATE_LOWER') AND ot.term_start >= DATE '2026-12-01';
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0549 P5: % PA legislative terms already start on or after 2026-12-01: another change re-seated a seat', n; END IF;
END $$;

-- Everyone whose office_terms this file writes: the outgoing and the incoming members.
CREATE TEMP TABLE _ca_0549_people ON COMMIT DROP AS
SELECT old_pid AS politician_id FROM _ca_0549_plan UNION SELECT new_pid FROM _ca_0549_plan;

-- @incumbency-decision: gated — closes 29 outgoing PA legislative terms on 2026-11-30 (so each still covers the 2026-11-03 races) and opens 29 terms from 2026-12-01; the guard checks no race row in scope changes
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
   AND rc.politician_id IN (SELECT politician_id FROM _ca_0549_people);

INSERT INTO essentials.politicians (id, full_name, first_name, last_name, is_active, source, data_source)
SELECT new_pid, new_full, new_first, new_last, true, src, 'manual' FROM _ca_0549_plan WHERE is_new ORDER BY seat;

-- seat_officeholder closes each outgoing term the day before the new one starts (2026-11-30). No seat sat empty between
-- the two, so the helper's close is the right one. House seats first ('lower-' sorts before 'upper-'): Tom Jones's
-- House 98 term is closed by his successor before he is seated in Senate 36.
SELECT pl.seat, essentials.seat_officeholder(pl.office_id, pl.new_pid, pl.term_start, pl.src, pl.how_started, pl.start_precision, pl.how_ended)
  FROM _ca_0549_plan pl ORDER BY pl.district_type = 'STATE_UPPER', pl.seat;

-- seat_officeholder writes nothing to the row it closes: mark it, so the closure is recoverable by slot.
UPDATE essentials.office_terms ot
   SET source = coalesce(ot.source, '') || ' | closed CA_0549: term ended ' || pl.close_on || ' (' || pl.how_ended || '); '
                || pl.new_full || ' holds the seat from ' || pl.term_start || ' (' || pl.how_started || ')'
  FROM _ca_0549_plan pl
 WHERE ot.id = pl.old_term_id AND coalesce(ot.source, '') NOT LIKE '%| closed CA_0549: term ended%';

DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM _ca_0549_people;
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
  -- V1: every plan office has exactly one current holder: the incoming member, from the planned day.
  SELECT count(*) INTO n FROM _ca_0549_plan pl
   WHERE (SELECT array_agg(och.politician_id) FROM essentials.office_current_holder och WHERE och.office_id = pl.office_id) = ARRAY[pl.new_pid]
     AND (SELECT och.term_start FROM essentials.office_current_holder och WHERE och.office_id = pl.office_id) = pl.term_start;
  IF n <> 29 THEN
    SELECT string_agg(pl.seat, ', ') INTO bad FROM _ca_0549_plan pl
     WHERE (SELECT array_agg(och.politician_id) FROM essentials.office_current_holder och WHERE och.office_id = pl.office_id) IS DISTINCT FROM ARRAY[pl.new_pid];
    RAISE EXCEPTION 'CA_0549 V1: only % of 29 offices name their incoming member from the planned day (wrong: %)', n, bad;
  END IF;

  -- V2: every outgoing term ends on its planned day with its planned how_ended and the slot in its source.
  SELECT count(*) INTO n FROM _ca_0549_plan pl JOIN essentials.office_terms ot ON ot.id = pl.old_term_id
   WHERE ot.term_end = pl.close_on AND ot.how_ended = pl.how_ended AND ot.source LIKE '%| closed CA_0549: term ended%';
  IF n <> 29 THEN RAISE EXCEPTION 'CA_0549 V2: only % of 29 outgoing terms end on their planned day with their planned reason', n; END IF;

  -- V3: exactly 29 terms carry the plan source, each with the planned start, precision and how_started; each office
  -- holds exactly two terms (outgoing, incoming).
  SELECT count(*) INTO n FROM essentials.office_terms ot JOIN _ca_0549_plan pl ON pl.office_id = ot.office_id
   WHERE ot.source = pl.src AND ot.politician_id = pl.new_pid AND ot.term_start = pl.term_start
     AND ot.how_started = pl.how_started AND ot.term_end IS NULL AND ot.start_precision = pl.start_precision
     AND (SELECT count(*) FROM essentials.office_terms o2t WHERE o2t.office_id = pl.office_id) = 2;
  IF n <> 29 THEN RAISE EXCEPTION 'CA_0549 V3: % new terms match the plan, expected 29', n; END IF;

  -- V4: both chambers whole after, and nobody holds two seats in them.
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'PA' AND dd.district_type IN ('STATE_UPPER', 'STATE_LOWER') AND och.politician_id IS NOT NULL;
  IF n <> 253 THEN RAISE EXCEPTION 'CA_0549 V4: PA Legislature has % held seats after, expected 253', n; END IF;
  SELECT count(DISTINCT och.politician_id) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'PA' AND dd.district_type IN ('STATE_UPPER', 'STATE_LOWER');
  IF n <> 253 THEN RAISE EXCEPTION 'CA_0549 V4: % distinct people hold the 253 PA seats: someone holds two', n; END IF;

  -- V5: no outgoing member who did not move still holds any current seat; the mover holds exactly one, its Senate seat.
  SELECT count(*) INTO n FROM _ca_0549_plan pl JOIN essentials.office_current_holder och ON och.politician_id = pl.old_pid
   WHERE NOT EXISTS (SELECT 1 FROM _ca_0549_plan pm WHERE pm.new_pid = pl.old_pid);
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0549 V5: % outgoing members still hold a current seat', n; END IF;
  SELECT count(*) INTO n FROM _ca_0549_plan pl JOIN essentials.office_current_holder och ON och.politician_id = pl.new_pid AND och.office_id = pl.office_id
   WHERE NOT pl.is_new AND (SELECT count(*) FROM essentials.office_current_holder ch2 WHERE ch2.politician_id = pl.new_pid) = 1;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0549 V5: only % of 1 chamber-movers hold exactly their Senate seat', n; END IF;

  -- V6: drift unchanged in all three parts; no plan office flagged vacant.
  SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged INTO dr
    FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;
  SELECT * INTO b FROM _ca_0549_drift;
  IF dr.unflagged <> b.unflagged OR dr.flagged <> b.flagged OR dr.total <> b.total THEN
    RAISE EXCEPTION 'CA_0549 V6: drift % / % / % -> % / % / % (expected unchanged)', b.total, b.flagged, b.unflagged, dr.total, dr.flagged, dr.unflagged;
  END IF;
  SELECT count(*) INTO n FROM essentials.offices WHERE id IN (SELECT office_id FROM _ca_0549_plan) AND (is_vacant OR vacant_since IS NOT NULL);
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0549 V6: % plan offices flagged vacant', n; END IF;

  -- V7: 28 new people exist, active, named as planned.
  SELECT count(*) INTO n FROM _ca_0549_plan pl JOIN essentials.politicians p ON p.id = pl.new_pid
   WHERE pl.is_new AND p.is_active AND p.full_name = pl.new_full AND p.first_name = pl.new_first AND p.last_name = pl.new_last;
  IF n <> 28 THEN RAISE EXCEPTION 'CA_0549 V7: % of 28 new people exist as planned', n; END IF;

  -- V8: Tom Jones has exactly two terms (House 98 to 2026-11-30, Senate 36 from 2026-12-01), and Chris Rabb's future
  -- U.S. House term is untouched (one open term from 2027-01-03 besides the closed House 200 term).
  SELECT count(*) INTO n FROM essentials.office_terms ot
   WHERE ot.politician_id = '9d2c3de9-040f-4c49-b10e-bb7596f4cf37'::uuid
     AND ((ot.office_id = '168b58fe-9018-4dfe-81da-22d23ebf7295'::uuid AND ot.term_end = DATE '2026-11-30')
       OR (ot.office_id = '4df16988-3a18-429f-a4e2-c6ef5ee0946c'::uuid AND ot.term_start = DATE '2026-12-01' AND ot.term_end IS NULL))
     AND (SELECT count(*) FROM essentials.office_terms x WHERE x.politician_id = '9d2c3de9-040f-4c49-b10e-bb7596f4cf37'::uuid) = 2;
  IF n <> 2 THEN RAISE EXCEPTION 'CA_0549 V8: Tom Jones does not hold exactly House 98 to 2026-11-30 and Senate 36 from 2026-12-01 (% rows)', n; END IF;
  SELECT count(*) INTO n FROM essentials.office_terms ot
   WHERE ot.id = 'b83dd965-6fc9-4423-a305-fbe01d7b949a'::uuid AND ot.politician_id = '013bf70b-627c-4699-b11d-67924e6916a2'::uuid AND ot.term_start = DATE '2027-01-03' AND ot.term_end IS NULL
     AND (SELECT count(*) FROM essentials.office_terms x WHERE x.politician_id = '013bf70b-627c-4699-b11d-67924e6916a2'::uuid) = 2;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0549 V8: Chris Rabb''s future U.S. House term is not as the header records'; END IF;

  RAISE NOTICE 'CA_0549: 29 PA seats re-seated (24 House, 5 Senate; 28 new people, 1 chamber-mover); Senate 50 + House 203 held; drift unchanged at % / % / %', dr.total, dr.flagged, dr.unflagged;
END $$;

COMMIT;
