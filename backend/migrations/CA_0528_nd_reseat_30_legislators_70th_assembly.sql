-- CA_0528 — North Dakota: re-seat the 30 legislative seats our seating still shows held by members of the 69th
-- Assembly who left when the 70th sat on 2026-12-01.
--
-- Task 2.9 of the bill-history build-out (.planning/todos/2026-12-05-bill-history-26-p2-9-reseat-stale-legislators.md).
-- The 2.2 service-history check (CA_0519, PR #1838) found 30 North Dakota members OFF-ROSTER. All 30 are fixed here.
--
-- WHY THE DATE IS 2026-12-01
--   N.D. Const. art. IV, sec. 7: "The terms of members of the legislative assembly begin on the first day of December
--   following their election." Each outgoing term ends 2026-11-30; each new term starts 2026-12-01.
--
-- WHO SITS — SOURCE, READ 2026-12-05
--   The Legislative Council's 70th Assembly "Members by District" page
--   (www.ndlegis.gov/assembly/70-2027/regular/members/members-by-district; the site marks it "2027-28 (70th)
--   (Current)"), 141 cards. Every seat (47 + 94) was compared with our holder by surname plus a given name: 111 agree,
--   these 30 do not. Each new member's biography is cited per seat below.
--
-- ⚠ A HOUSE DISTRICT HAS TWO MEMBERS AND OUR TWO OFFICES CARRY NO SEAT LETTER. In Districts 3, 7, 11, 41 and 43
--   both members changed. Which new member takes which of the two office rows is arbitrary: the offices are identical
--   (same district, same title), and the pairing below is the order the comparison met them.
--
-- THE SEATS (office -> outgoing member -> incoming member)
--   lower-1    c2dc5519-e413-4cd7-9362-6e2c952bb154  Patrick R. Hatlestad       -> Laurie Garbel
--   lower-3    b02f8066-c881-41a9-96cd-169f2b31ea26  Lori VanWinkle             -> Blaine DesLauriers
--   lower-3    7ccc1f22-272f-4685-acb6-c15066c623d1  Jeff Hoverson              -> Timothy Mihalick
--   lower-5    18164fe4-65fe-43e0-bc3a-eb2ba4f42edc  Jay Fisher                 -> Roger Brabandt
--   lower-7    7417f0a8-6eac-4035-b402-89f21cc78d6d  Matthew Heilman            -> Steve Sauter
--   lower-7    3da3cf7f-c3c4-4a6d-a8b4-2416f336e334  Jason Dockter              -> Greg Vetter
--   lower-9    65f303c5-1cff-41cd-b32e-cfabdf37beb6  Jayme Davis                -> Duane Poitra
--   lower-11   0d5ad048-4342-4904-8e23-f6a7ba46908c  Adam Goldwyn               -> Anastassiya Andrianova
--   lower-11   ce3e99bd-32cd-4196-9dd3-f80b7f91936a  Gretchen Dobervich         -> Doug Sharbono
--   lower-15   8b332987-a068-46b3-b6c0-2d0d6bb9ebf7  Donna Henderson            -> Corry G. Kenner
--   lower-17   11a153ca-2635-4518-b850-f64e722030b5  Landon Bahl                -> Reed M. Johnson
--   lower-21   cd1dcd38-3e0e-4cf0-a184-52fb0ad32bbf  Mary Schneider             -> Laura Dronen
--   lower-23   d03c1524-100d-4b4d-bdb8-bde4c2f865ee  Nico Rios                  -> Corey A. Johnson
--   lower-25   ed96815d-a081-4987-886b-15110cf2a72e  Kathy Skroch               -> Terry Goerger
--   lower-26   5874aefe-4ce2-4549-b556-1efb5bc2fe3d  Kelby Timmons              -> Brent Schwan
--   lower-27   6789fce7-2ce7-41ff-b77d-1a6705c7df8a  TJ Brown                   -> Shawn Kessel
--   lower-29   f3a149b5-5a43-4acc-aa36-0b5b2004104a  Don Vigesaa                -> Kevin Wolsky
--   lower-33   bfc37717-8891-4cd7-8351-ee96b2bf5851  Bill Tveit                 -> Mike Heger
--   lower-37   1c1d86d3-03f2-4126-b17e-5582db7a60af  Mike Lefor                 -> Kylan Klauzer
--   lower-41   3abf9091-0591-4d49-bd05-fd0232c27fa4  Jorin Johnson              -> Stacy Heidenreich
--   lower-41   b1f353f6-e08f-45e4-9088-195ad32ff8c4  Karen Grindberg            -> Chris Tiongson
--   lower-42   d85c31d2-4c05-4a33-8f3f-a1f41e44d0f6  Dustin McNally             -> Nicole Derenne
--   lower-43   e2cfbae3-e08b-4180-aaf5-a3ca6fb46bde  Eric J. Murphy             -> Lukas Arthur Maughan
--   lower-43   e87340ea-b6e3-462e-be2a-c02486609faf  Zachary Ista               -> Tyler York
--   lower-47   a894fc2a-1804-4ffa-8e18-c503a97134e5  Lawrence R. Klemin         -> Jon Lee
--   upper-5    1aa8ba6a-680e-4ed4-959d-efe3801afda0  Randy A. Burckhard         -> Jay Fisher  (moved from lower-5)
--   upper-9    b20a5107-42c6-4122-8186-7fffac940eb0  Richard Marcellais         -> Jayme Davis  (moved from lower-9)
--   upper-15   1cace4d0-6bff-43f3-94d8-9270b5a61b80  Kent Weston                -> Kristin Kenner
--   upper-21   b465332f-e1e1-47ba-83a4-9b29bedf0855  Kathy Hogan                -> Mary Schneider  (moved from lower-21)
--   upper-43   b1f46c89-86aa-4683-ba10-2155190ae2d8  Jeff Barta                 -> Mary Adams
--
-- PEOPLE
--   27 new politician rows (none of these first+last names is on any active row: checked 2026-12-05, and the
--   politician_name_duplicate_guard trigger would refuse a collision). Not to be confused with sitting namesakes of
--   another first name: Steve Vetter (House 18) is not Greg Vetter; Greg Kessel (Senate 39) is not Shawn Kessel;
--   Corry G. Kenner (House 15) and Kristin Kenner (Senate 15) are two people.
--   3 existing rows reused, members who moved from the House to the Senate: Jay Fisher (H5 -> S5), Jayme Davis
--   (H9 -> S9), Mary Schneider (H21 -> S21). Same people: each biography (ndlegis.gov/biography/jay-fisher,
--   /jayme-davis, /mary-schneider) lists the 70th Assembly in the Senate and the 69th in the House for the same
--   district. Their House terms are closed by their House successors' seating.
--   ⚠ Open States (openstates/people @ dc7154ac, 2026-12-04, still the newest commit on 2026-12-05) has no
--   70th-Assembly members. Task 2.9b's proposal will report the 27 unmatched until Open States adds them.
--
-- WHAT THIS FILE OVERWRITES
--   The 30 outgoing terms below, each read 2026-12-05 with term_end NULL and how_ended NULL. Each becomes term_end
--   2026-11-30, how_ended 'term_expired', and gets " | closed CA_0528: ..." appended to its source, so
--   `source LIKE '%CA_0528%'` finds every row this file wrote.
--   term ebb68437-0b67-41c0-a4c6-c19b5cfde0e0  Patrick R. Hatlestad       term_start NULL (unknown)
--   term b6eb58e7-aa74-4a83-8c8a-b6e380d61df4  Lori VanWinkle             term_start NULL (unknown)
--   term 5cec7bd3-012f-473a-a316-65437161db1b  Jeff Hoverson              term_start NULL (unknown)
--   term 2f689afe-9d73-4ae8-8ac3-6c35eb79eca0  Jay Fisher                 term_start NULL (unknown)
--   term 9e0361df-8129-484a-b987-f0b73a940741  Matthew Heilman            term_start NULL (unknown)
--   term 98aa5a30-a728-4c47-a2aa-40863e177cfc  Jason Dockter              term_start NULL (unknown)
--   term 95bcd716-c4cd-45cf-9c55-42f34eb5661d  Jayme Davis                term_start NULL (unknown)
--   term d25603fe-b06c-4056-925e-7de63fa05719  Adam Goldwyn               term_start 2026-06-01 (day)
--   term 3a78b224-0993-4f35-b5a8-329247923b2d  Gretchen Dobervich         term_start NULL (unknown)
--   term 0e0e2707-c18c-4c2a-a692-13bc1b03c078  Donna Henderson            term_start NULL (unknown)
--   term d3fc98be-5983-4dcb-a707-e62b0b2aa161  Landon Bahl                term_start NULL (unknown)
--   term 6f3875db-d303-45e7-8155-03cefb4f6fed  Mary Schneider             term_start NULL (unknown)
--   term b7b32bdf-4ab0-4c15-b7bc-1bba39f77f29  Nico Rios                  term_start NULL (unknown)
--   term 24831926-6c39-437b-a809-2897dbdf37ce  Kathy Skroch               term_start 2025-09-10 (day)
--   term 5c805b1a-3542-44c2-896c-102df0d23d9a  Kelby Timmons              term_start 2025-05-29 (day)
--   term 2a33e33c-7c0e-4a81-a68a-3b732c0b7cef  TJ Brown                   term_start 2025-03-10 (day)
--   term 8973fd8f-7de9-42bc-a38c-efef6f9a5ba7  Don Vigesaa                term_start NULL (unknown)
--   term 4a6a2d7d-68ca-429a-9efd-05d34173a35a  Bill Tveit                 term_start NULL (unknown)
--   term 7c1897a2-6d69-4ef3-8b13-b7a1e60cb606  Mike Lefor                 term_start NULL (unknown)
--   term ac458324-5e35-4479-b14b-91787517669b  Jorin Johnson              term_start NULL (unknown)
--   term 6113aece-57ba-4a02-9cd8-5c9fb789e3d5  Karen Grindberg            term_start 2024-12-01 (day)
--   term ca8ca928-4105-416c-b76c-859595f8816a  Dustin McNally             term_start 2025-09-19 (day)
--   term dc0a873a-1a62-422a-8fbe-4a2cf039edc4  Eric J. Murphy             term_start NULL (unknown)
--   term a75f3e9a-5d35-4887-9b7c-f9218f457b59  Zachary Ista               term_start NULL (unknown)
--   term 5348b4d4-b972-448c-8173-f1bbcc39950a  Lawrence R. Klemin         term_start NULL (unknown)
--   term 03d77005-f9ca-4df0-ab98-5453b6194cce  Randy A. Burckhard         term_start NULL (unknown)
--   term 3b73695a-520f-4a6f-a999-d90d27522ebc  Richard Marcellais         term_start NULL (unknown)
--   term 015d1d6a-1d98-4571-8398-546d08954bc9  Kent Weston                term_start NULL (unknown)
--   term d994da0d-6972-4c12-b9e0-e2087c67777e  Kathy Hogan                term_start NULL (unknown)
--   term ad145285-d53b-4a8a-ac1c-a1bf49bc191d  Jeff Barta                 term_start NULL (unknown)
--
-- CONTROLS
--   * The seat count still equals the chamber size (Senate 47, House 94), every seat held, nobody in two seats.
--   * Three seats checked by hand on the member's biography: H1 Laurie Garbel, H43 Tyler York, S15 Kristin Kenner.
--   * Drift (offices_missing_terms) is unchanged: every office here already had a term.
--   * Gates P1-P4 and V1-V8 were each watched failing in a rolled-back dry run, one tamper at a time, each on its own
--     message (13 controls, run on CA_0527; CA_0526, CA_0527 and CA_0528 are generated from one template and differ
--     only in their data and CA_0527's V8). The incumbency guard is UNTESTED here: none of the people touched has a
--     2026 race row (its NOTICE reports 0), so it has nothing to read. Recorded as untested, not as passing.

BEGIN;

CREATE TEMP TABLE _ca_0528_plan (
  office_id uuid PRIMARY KEY, seat text, district_type text, label text, title text,
  old_term_id uuid NOT NULL, old_pid uuid NOT NULL, old_name text, old_start date,
  new_pid uuid NOT NULL, new_full text, new_first text, new_last text, is_new boolean,
  term_start date NOT NULL, how_started text, close_on date NOT NULL, explicit_close boolean,
  src text NOT NULL, close_src text
) ON COMMIT DROP;
INSERT INTO _ca_0528_plan VALUES
  ('c2dc5519-e413-4cd7-9362-6e2c952bb154'::uuid, 'lower-1', 'STATE_LOWER', 'State House District 1', 'Representative', 'ebb68437-0b67-41c0-a4c6-c19b5cfde0e0'::uuid, '86cc5bea-73ac-4a86-9a0e-7206328d61a7'::uuid, 'Patrick R. Hatlestad', NULL, '4d15b339-6e34-51f2-a71d-c4ab720d51e6'::uuid, 'Laurie Garbel', 'Laurie', 'Garbel', true, DATE '2026-12-01', 'elected', DATE '2026-11-30', false,
   'North Dakota Legislative Branch, 70th Legislative Assembly (2027-28, marked Current) Members by District (www.ndlegis.gov/assembly/70-2027/regular/members/members-by-district) and biography https://www.ndlegis.gov/biography/laurie-garbel, read 2026-12-05: "Laurie Garbel", Representative, District 1. Term began 2026-12-01 (N.D. Const. art. IV, sec. 7). CA_0528',
   NULL),
  ('b02f8066-c881-41a9-96cd-169f2b31ea26'::uuid, 'lower-3', 'STATE_LOWER', 'State House District 3', 'Representative', 'b6eb58e7-aa74-4a83-8c8a-b6e380d61df4'::uuid, '2b81b8c9-b4ef-41a4-a5ba-9c116e9e8b4d'::uuid, 'Lori VanWinkle', NULL, '6c1487ed-91c0-5fae-bb62-625ef679b1d6'::uuid, 'Blaine DesLauriers', 'Blaine', 'DesLauriers', true, DATE '2026-12-01', 'elected', DATE '2026-11-30', false,
   'North Dakota Legislative Branch, 70th Legislative Assembly (2027-28, marked Current) Members by District (www.ndlegis.gov/assembly/70-2027/regular/members/members-by-district) and biography https://www.ndlegis.gov/biography/blaine-deslauriers, read 2026-12-05: "Blaine DesLauriers", Representative, District 3. Term began 2026-12-01 (N.D. Const. art. IV, sec. 7). CA_0528',
   NULL),
  ('7ccc1f22-272f-4685-acb6-c15066c623d1'::uuid, 'lower-3', 'STATE_LOWER', 'State House District 3', 'Representative', '5cec7bd3-012f-473a-a316-65437161db1b'::uuid, '88560feb-df0b-41d0-9844-49aa5093430f'::uuid, 'Jeff Hoverson', NULL, '1504ccf5-b888-593b-957d-22d03a1e46c4'::uuid, 'Timothy Mihalick', 'Timothy', 'Mihalick', true, DATE '2026-12-01', 'elected', DATE '2026-11-30', false,
   'North Dakota Legislative Branch, 70th Legislative Assembly (2027-28, marked Current) Members by District (www.ndlegis.gov/assembly/70-2027/regular/members/members-by-district) and biography https://www.ndlegis.gov/biography/timothy-mihalick, read 2026-12-05: "Timothy Mihalick", Representative, District 3. Term began 2026-12-01 (N.D. Const. art. IV, sec. 7). CA_0528',
   NULL),
  ('18164fe4-65fe-43e0-bc3a-eb2ba4f42edc'::uuid, 'lower-5', 'STATE_LOWER', 'State House District 5', 'Representative', '2f689afe-9d73-4ae8-8ac3-6c35eb79eca0'::uuid, 'bad72bec-b05e-4aab-91d3-85ebb023c7bb'::uuid, 'Jay Fisher', NULL, 'd022a889-8d86-5d74-9930-6f8f6197fabd'::uuid, 'Roger Brabandt', 'Roger', 'Brabandt', true, DATE '2026-12-01', 'elected', DATE '2026-11-30', false,
   'North Dakota Legislative Branch, 70th Legislative Assembly (2027-28, marked Current) Members by District (www.ndlegis.gov/assembly/70-2027/regular/members/members-by-district) and biography https://www.ndlegis.gov/biography/roger-brabandt, read 2026-12-05: "Roger Brabandt", Representative, District 5. Term began 2026-12-01 (N.D. Const. art. IV, sec. 7). CA_0528',
   NULL),
  ('7417f0a8-6eac-4035-b402-89f21cc78d6d'::uuid, 'lower-7', 'STATE_LOWER', 'State House District 7', 'Representative', '9e0361df-8129-484a-b987-f0b73a940741'::uuid, '9358a317-c7da-43a9-8c45-1a4fc66c02ab'::uuid, 'Matthew Heilman', NULL, '89d33c3d-1054-5108-a1cd-16975a4b7032'::uuid, 'Steve Sauter', 'Steve', 'Sauter', true, DATE '2026-12-01', 'elected', DATE '2026-11-30', false,
   'North Dakota Legislative Branch, 70th Legislative Assembly (2027-28, marked Current) Members by District (www.ndlegis.gov/assembly/70-2027/regular/members/members-by-district) and biography https://www.ndlegis.gov/biography/steve-sauter, read 2026-12-05: "Steve Sauter", Representative, District 7. Term began 2026-12-01 (N.D. Const. art. IV, sec. 7). CA_0528',
   NULL),
  ('3da3cf7f-c3c4-4a6d-a8b4-2416f336e334'::uuid, 'lower-7', 'STATE_LOWER', 'State House District 7', 'Representative', '98aa5a30-a728-4c47-a2aa-40863e177cfc'::uuid, '478592de-9cfd-4a7a-9d72-1c1421ff51c9'::uuid, 'Jason Dockter', NULL, '5bb5d331-0830-5606-8cd2-02d4be75a4ad'::uuid, 'Greg Vetter', 'Greg', 'Vetter', true, DATE '2026-12-01', 'elected', DATE '2026-11-30', false,
   'North Dakota Legislative Branch, 70th Legislative Assembly (2027-28, marked Current) Members by District (www.ndlegis.gov/assembly/70-2027/regular/members/members-by-district) and biography https://www.ndlegis.gov/biography/greg-vetter, read 2026-12-05: "Greg Vetter", Representative, District 7. Term began 2026-12-01 (N.D. Const. art. IV, sec. 7). CA_0528',
   NULL),
  ('65f303c5-1cff-41cd-b32e-cfabdf37beb6'::uuid, 'lower-9', 'STATE_LOWER', 'State House District 9', 'Representative', '95bcd716-c4cd-45cf-9c55-42f34eb5661d'::uuid, '1112a57d-99c7-45cf-8976-45f67f96d1a2'::uuid, 'Jayme Davis', NULL, 'b27ab421-12e8-532d-a60b-e644010fed87'::uuid, 'Duane Poitra', 'Duane', 'Poitra', true, DATE '2026-12-01', 'elected', DATE '2026-11-30', false,
   'North Dakota Legislative Branch, 70th Legislative Assembly (2027-28, marked Current) Members by District (www.ndlegis.gov/assembly/70-2027/regular/members/members-by-district) and biography https://www.ndlegis.gov/biography/duane-poitra, read 2026-12-05: "Duane Poitra", Representative, District 9. Term began 2026-12-01 (N.D. Const. art. IV, sec. 7). CA_0528',
   NULL),
  ('0d5ad048-4342-4904-8e23-f6a7ba46908c'::uuid, 'lower-11', 'STATE_LOWER', 'State House District 11', 'Representative', 'd25603fe-b06c-4056-925e-7de63fa05719'::uuid, 'bea09fa5-7ace-4cce-8845-c3721ca56ca4'::uuid, 'Adam Goldwyn', DATE '2026-06-01', 'ac141507-823e-5948-a320-c9c3ed864a82'::uuid, 'Anastassiya Andrianova', 'Anastassiya', 'Andrianova', true, DATE '2026-12-01', 'elected', DATE '2026-11-30', false,
   'North Dakota Legislative Branch, 70th Legislative Assembly (2027-28, marked Current) Members by District (www.ndlegis.gov/assembly/70-2027/regular/members/members-by-district) and biography https://www.ndlegis.gov/biography/anastassiya-andrianova, read 2026-12-05: "Anastassiya Andrianova", Representative, District 11. Term began 2026-12-01 (N.D. Const. art. IV, sec. 7). CA_0528',
   NULL),
  ('ce3e99bd-32cd-4196-9dd3-f80b7f91936a'::uuid, 'lower-11', 'STATE_LOWER', 'State House District 11', 'Representative', '3a78b224-0993-4f35-b5a8-329247923b2d'::uuid, 'ba55ea6f-f70b-4970-a9e5-65ee463a3c46'::uuid, 'Gretchen Dobervich', NULL, '2e72ad9e-f775-547b-a1fc-84ec5d03441a'::uuid, 'Doug Sharbono', 'Doug', 'Sharbono', true, DATE '2026-12-01', 'elected', DATE '2026-11-30', false,
   'North Dakota Legislative Branch, 70th Legislative Assembly (2027-28, marked Current) Members by District (www.ndlegis.gov/assembly/70-2027/regular/members/members-by-district) and biography https://www.ndlegis.gov/biography/doug-sharbono, read 2026-12-05: "Doug Sharbono", Representative, District 11. Term began 2026-12-01 (N.D. Const. art. IV, sec. 7). CA_0528',
   NULL),
  ('8b332987-a068-46b3-b6c0-2d0d6bb9ebf7'::uuid, 'lower-15', 'STATE_LOWER', 'State House District 15', 'Representative', '0e0e2707-c18c-4c2a-a692-13bc1b03c078'::uuid, 'fdee7811-bea2-4feb-bb29-580cf27af483'::uuid, 'Donna Henderson', NULL, '8743d980-0699-5bd9-93ee-1d93e83b51a8'::uuid, 'Corry G. Kenner', 'Corry', 'Kenner', true, DATE '2026-12-01', 'elected', DATE '2026-11-30', false,
   'North Dakota Legislative Branch, 70th Legislative Assembly (2027-28, marked Current) Members by District (www.ndlegis.gov/assembly/70-2027/regular/members/members-by-district) and biography https://www.ndlegis.gov/biography/corry-g-kenner, read 2026-12-05: "Corry G. Kenner", Representative, District 15. Term began 2026-12-01 (N.D. Const. art. IV, sec. 7). CA_0528',
   NULL),
  ('11a153ca-2635-4518-b850-f64e722030b5'::uuid, 'lower-17', 'STATE_LOWER', 'State House District 17', 'Representative', 'd3fc98be-5983-4dcb-a707-e62b0b2aa161'::uuid, '7b7444f1-5246-48db-986e-d69d213eb601'::uuid, 'Landon Bahl', NULL, '1e3e8c44-a608-5eb9-9c25-8f75449e951b'::uuid, 'Reed M. Johnson', 'Reed', 'Johnson', true, DATE '2026-12-01', 'elected', DATE '2026-11-30', false,
   'North Dakota Legislative Branch, 70th Legislative Assembly (2027-28, marked Current) Members by District (www.ndlegis.gov/assembly/70-2027/regular/members/members-by-district) and biography https://www.ndlegis.gov/biography/reed-m-johnson, read 2026-12-05: "Reed M. Johnson", Representative, District 17. Term began 2026-12-01 (N.D. Const. art. IV, sec. 7). CA_0528',
   NULL),
  ('cd1dcd38-3e0e-4cf0-a184-52fb0ad32bbf'::uuid, 'lower-21', 'STATE_LOWER', 'State House District 21', 'Representative', '6f3875db-d303-45e7-8155-03cefb4f6fed'::uuid, 'f688caa7-8ae7-420f-b7f2-333125752ea9'::uuid, 'Mary Schneider', NULL, 'fdaa15ef-e8c5-5666-8449-bacceea296df'::uuid, 'Laura Dronen', 'Laura', 'Dronen', true, DATE '2026-12-01', 'elected', DATE '2026-11-30', false,
   'North Dakota Legislative Branch, 70th Legislative Assembly (2027-28, marked Current) Members by District (www.ndlegis.gov/assembly/70-2027/regular/members/members-by-district) and biography https://www.ndlegis.gov/biography/laura-dronen, read 2026-12-05: "Laura Dronen", Representative, District 21. Term began 2026-12-01 (N.D. Const. art. IV, sec. 7). CA_0528',
   NULL),
  ('d03c1524-100d-4b4d-bdb8-bde4c2f865ee'::uuid, 'lower-23', 'STATE_LOWER', 'State House District 23', 'Representative', 'b7b32bdf-4ab0-4c15-b7bc-1bba39f77f29'::uuid, 'fe355029-2280-48be-a79e-bf2e2e815479'::uuid, 'Nico Rios', NULL, '851347cc-2568-5de3-bc65-7274c03351f2'::uuid, 'Corey A. Johnson', 'Corey', 'Johnson', true, DATE '2026-12-01', 'elected', DATE '2026-11-30', false,
   'North Dakota Legislative Branch, 70th Legislative Assembly (2027-28, marked Current) Members by District (www.ndlegis.gov/assembly/70-2027/regular/members/members-by-district) and biography https://www.ndlegis.gov/biography/corey-a-johnson, read 2026-12-05: "Corey A. Johnson", Representative, District 23. Term began 2026-12-01 (N.D. Const. art. IV, sec. 7). CA_0528',
   NULL),
  ('ed96815d-a081-4987-886b-15110cf2a72e'::uuid, 'lower-25', 'STATE_LOWER', 'State House District 25', 'Representative', '24831926-6c39-437b-a809-2897dbdf37ce'::uuid, '05c730ee-4acd-4597-98f7-fee2924580b0'::uuid, 'Kathy Skroch', DATE '2025-09-10', 'a172ab5c-32ca-5466-b035-c9e4ed4e35f4'::uuid, 'Terry Goerger', 'Terry', 'Goerger', true, DATE '2026-12-01', 'elected', DATE '2026-11-30', false,
   'North Dakota Legislative Branch, 70th Legislative Assembly (2027-28, marked Current) Members by District (www.ndlegis.gov/assembly/70-2027/regular/members/members-by-district) and biography https://www.ndlegis.gov/biography/terry-goerger, read 2026-12-05: "Terry Goerger", Representative, District 25. Term began 2026-12-01 (N.D. Const. art. IV, sec. 7). CA_0528',
   NULL),
  ('5874aefe-4ce2-4549-b556-1efb5bc2fe3d'::uuid, 'lower-26', 'STATE_LOWER', 'State House District 26', 'Representative', '5c805b1a-3542-44c2-896c-102df0d23d9a'::uuid, 'e1f58d0a-fe67-418a-9124-45488e980d4e'::uuid, 'Kelby Timmons', DATE '2025-05-29', 'eb5adb0e-6248-5f2a-ad62-471df9f5a9fe'::uuid, 'Brent Schwan', 'Brent', 'Schwan', true, DATE '2026-12-01', 'elected', DATE '2026-11-30', false,
   'North Dakota Legislative Branch, 70th Legislative Assembly (2027-28, marked Current) Members by District (www.ndlegis.gov/assembly/70-2027/regular/members/members-by-district) and biography https://www.ndlegis.gov/biography/brent-schwan, read 2026-12-05: "Brent Schwan", Representative, District 26. Term began 2026-12-01 (N.D. Const. art. IV, sec. 7). CA_0528',
   NULL),
  ('6789fce7-2ce7-41ff-b77d-1a6705c7df8a'::uuid, 'lower-27', 'STATE_LOWER', 'State House District 27', 'Representative', '2a33e33c-7c0e-4a81-a68a-3b732c0b7cef'::uuid, 'f8f57255-a220-45d6-b9b9-1871160555b7'::uuid, 'TJ Brown', DATE '2025-03-10', '73ed623a-b1a9-58ee-93a0-15fe5878a523'::uuid, 'Shawn Kessel', 'Shawn', 'Kessel', true, DATE '2026-12-01', 'elected', DATE '2026-11-30', false,
   'North Dakota Legislative Branch, 70th Legislative Assembly (2027-28, marked Current) Members by District (www.ndlegis.gov/assembly/70-2027/regular/members/members-by-district) and biography https://www.ndlegis.gov/biography/shawn-kessel, read 2026-12-05: "Shawn Kessel", Representative, District 27. Term began 2026-12-01 (N.D. Const. art. IV, sec. 7). CA_0528',
   NULL),
  ('f3a149b5-5a43-4acc-aa36-0b5b2004104a'::uuid, 'lower-29', 'STATE_LOWER', 'State House District 29', 'Representative', '8973fd8f-7de9-42bc-a38c-efef6f9a5ba7'::uuid, 'c836649f-de3a-4c64-83d2-30e1a9b00a3b'::uuid, 'Don Vigesaa', NULL, '047cdaa8-5080-5c26-87bf-aaee6b40734d'::uuid, 'Kevin Wolsky', 'Kevin', 'Wolsky', true, DATE '2026-12-01', 'elected', DATE '2026-11-30', false,
   'North Dakota Legislative Branch, 70th Legislative Assembly (2027-28, marked Current) Members by District (www.ndlegis.gov/assembly/70-2027/regular/members/members-by-district) and biography https://www.ndlegis.gov/biography/kevin-wolsky, read 2026-12-05: "Kevin Wolsky", Representative, District 29. Term began 2026-12-01 (N.D. Const. art. IV, sec. 7). CA_0528',
   NULL),
  ('bfc37717-8891-4cd7-8351-ee96b2bf5851'::uuid, 'lower-33', 'STATE_LOWER', 'State House District 33', 'Representative', '4a6a2d7d-68ca-429a-9efd-05d34173a35a'::uuid, '3e49ac71-3483-4577-8fb3-bc6005142bb8'::uuid, 'Bill Tveit', NULL, 'e8c2611c-d6cf-5bb4-80eb-50e98bd12415'::uuid, 'Mike Heger', 'Mike', 'Heger', true, DATE '2026-12-01', 'elected', DATE '2026-11-30', false,
   'North Dakota Legislative Branch, 70th Legislative Assembly (2027-28, marked Current) Members by District (www.ndlegis.gov/assembly/70-2027/regular/members/members-by-district) and biography https://www.ndlegis.gov/biography/mike-heger, read 2026-12-05: "Mike Heger", Representative, District 33. Term began 2026-12-01 (N.D. Const. art. IV, sec. 7). CA_0528',
   NULL),
  ('1c1d86d3-03f2-4126-b17e-5582db7a60af'::uuid, 'lower-37', 'STATE_LOWER', 'State House District 37', 'Representative', '7c1897a2-6d69-4ef3-8b13-b7a1e60cb606'::uuid, '09834609-b681-45f1-b1da-5021a7570cdf'::uuid, 'Mike Lefor', NULL, 'a99ebeed-b4cc-59bf-9b79-7cab4630805e'::uuid, 'Kylan Klauzer', 'Kylan', 'Klauzer', true, DATE '2026-12-01', 'elected', DATE '2026-11-30', false,
   'North Dakota Legislative Branch, 70th Legislative Assembly (2027-28, marked Current) Members by District (www.ndlegis.gov/assembly/70-2027/regular/members/members-by-district) and biography https://www.ndlegis.gov/biography/kylan-klauzer, read 2026-12-05: "Kylan Klauzer", Representative, District 37. Term began 2026-12-01 (N.D. Const. art. IV, sec. 7). CA_0528',
   NULL),
  ('3abf9091-0591-4d49-bd05-fd0232c27fa4'::uuid, 'lower-41', 'STATE_LOWER', 'State House District 41', 'Representative', 'ac458324-5e35-4479-b14b-91787517669b'::uuid, '1c10f03d-4954-4abc-b82e-423c27a64a19'::uuid, 'Jorin Johnson', NULL, '2c360688-133c-542b-94b9-774c347b074c'::uuid, 'Stacy Heidenreich', 'Stacy', 'Heidenreich', true, DATE '2026-12-01', 'elected', DATE '2026-11-30', false,
   'North Dakota Legislative Branch, 70th Legislative Assembly (2027-28, marked Current) Members by District (www.ndlegis.gov/assembly/70-2027/regular/members/members-by-district) and biography https://www.ndlegis.gov/biography/stacy-heidenreich, read 2026-12-05: "Stacy Heidenreich", Representative, District 41. Term began 2026-12-01 (N.D. Const. art. IV, sec. 7). CA_0528',
   NULL),
  ('b1f353f6-e08f-45e4-9088-195ad32ff8c4'::uuid, 'lower-41', 'STATE_LOWER', 'State House District 41', 'Representative', '6113aece-57ba-4a02-9cd8-5c9fb789e3d5'::uuid, 'fd1ae162-e149-46cb-a130-04691aa96d55'::uuid, 'Karen Grindberg', DATE '2024-12-01', '8ad12e35-94dd-5d8e-9784-1a58bf5147f6'::uuid, 'Chris Tiongson', 'Chris', 'Tiongson', true, DATE '2026-12-01', 'elected', DATE '2026-11-30', false,
   'North Dakota Legislative Branch, 70th Legislative Assembly (2027-28, marked Current) Members by District (www.ndlegis.gov/assembly/70-2027/regular/members/members-by-district) and biography https://www.ndlegis.gov/biography/chris-tiongson, read 2026-12-05: "Chris Tiongson", Representative, District 41. Term began 2026-12-01 (N.D. Const. art. IV, sec. 7). CA_0528',
   NULL),
  ('d85c31d2-4c05-4a33-8f3f-a1f41e44d0f6'::uuid, 'lower-42', 'STATE_LOWER', 'State House District 42', 'Representative', 'ca8ca928-4105-416c-b76c-859595f8816a'::uuid, '17bcf60f-f225-4072-8de8-1f78fce39628'::uuid, 'Dustin McNally', DATE '2025-09-19', '1d9d846d-eefa-56ec-ad2d-9325f57083fb'::uuid, 'Nicole Derenne', 'Nicole', 'Derenne', true, DATE '2026-12-01', 'elected', DATE '2026-11-30', false,
   'North Dakota Legislative Branch, 70th Legislative Assembly (2027-28, marked Current) Members by District (www.ndlegis.gov/assembly/70-2027/regular/members/members-by-district) and biography https://www.ndlegis.gov/biography/nicole-derenne, read 2026-12-05: "Nicole Derenne", Representative, District 42. Term began 2026-12-01 (N.D. Const. art. IV, sec. 7). CA_0528',
   NULL),
  ('e2cfbae3-e08b-4180-aaf5-a3ca6fb46bde'::uuid, 'lower-43', 'STATE_LOWER', 'State House District 43', 'Representative', 'dc0a873a-1a62-422a-8fbe-4a2cf039edc4'::uuid, 'd2691890-ddc6-487c-86a9-1b7ddceb2359'::uuid, 'Eric J. Murphy', NULL, 'cc6f2f1a-ddf1-5b4f-bf30-9c6f7242d2d9'::uuid, 'Lukas Arthur Maughan', 'Lukas', 'Maughan', true, DATE '2026-12-01', 'elected', DATE '2026-11-30', false,
   'North Dakota Legislative Branch, 70th Legislative Assembly (2027-28, marked Current) Members by District (www.ndlegis.gov/assembly/70-2027/regular/members/members-by-district) and biography https://www.ndlegis.gov/biography/lukas-arthur-maughan, read 2026-12-05: "Lukas Arthur Maughan", Representative, District 43. Term began 2026-12-01 (N.D. Const. art. IV, sec. 7). CA_0528',
   NULL),
  ('e87340ea-b6e3-462e-be2a-c02486609faf'::uuid, 'lower-43', 'STATE_LOWER', 'State House District 43', 'Representative', 'a75f3e9a-5d35-4887-9b7c-f9218f457b59'::uuid, 'd40a4086-a3a8-463c-8fa5-83d0def86d44'::uuid, 'Zachary Ista', NULL, '9593e006-87a3-5c5c-98da-69bcf849da94'::uuid, 'Tyler York', 'Tyler', 'York', true, DATE '2026-12-01', 'elected', DATE '2026-11-30', false,
   'North Dakota Legislative Branch, 70th Legislative Assembly (2027-28, marked Current) Members by District (www.ndlegis.gov/assembly/70-2027/regular/members/members-by-district) and biography https://www.ndlegis.gov/biography/tyler-york, read 2026-12-05: "Tyler York", Representative, District 43. Term began 2026-12-01 (N.D. Const. art. IV, sec. 7). CA_0528',
   NULL),
  ('a894fc2a-1804-4ffa-8e18-c503a97134e5'::uuid, 'lower-47', 'STATE_LOWER', 'State House District 47', 'Representative', '5348b4d4-b972-448c-8173-f1bbcc39950a'::uuid, 'ecf68fbf-2bff-494b-a119-e05d22dc874e'::uuid, 'Lawrence R. Klemin', NULL, '15690411-9bb3-5b68-aeb1-8d5a8a743541'::uuid, 'Jon Lee', 'Jon', 'Lee', true, DATE '2026-12-01', 'elected', DATE '2026-11-30', false,
   'North Dakota Legislative Branch, 70th Legislative Assembly (2027-28, marked Current) Members by District (www.ndlegis.gov/assembly/70-2027/regular/members/members-by-district) and biography https://www.ndlegis.gov/biography/jon-lee, read 2026-12-05: "Jon Lee", Representative, District 47. Term began 2026-12-01 (N.D. Const. art. IV, sec. 7). CA_0528',
   NULL),
  ('1aa8ba6a-680e-4ed4-959d-efe3801afda0'::uuid, 'upper-5', 'STATE_UPPER', 'State Senate District 5', 'Senator', '03d77005-f9ca-4df0-ab98-5453b6194cce'::uuid, 'bdda4ce8-9bf9-41ad-a2fc-6440f05fe31c'::uuid, 'Randy A. Burckhard', NULL, 'bad72bec-b05e-4aab-91d3-85ebb023c7bb'::uuid, 'Jay Fisher', 'Jay', 'Fisher', false, DATE '2026-12-01', 'elected', DATE '2026-11-30', false,
   'North Dakota Legislative Branch, 70th Legislative Assembly (2027-28, marked Current) Members by District (www.ndlegis.gov/assembly/70-2027/regular/members/members-by-district) and biography https://www.ndlegis.gov/biography/jay-fisher, read 2026-12-05: "Jay Fisher", Senator, District 5. Term began 2026-12-01 (N.D. Const. art. IV, sec. 7). CA_0528',
   NULL),
  ('b20a5107-42c6-4122-8186-7fffac940eb0'::uuid, 'upper-9', 'STATE_UPPER', 'State Senate District 9', 'Senator', '3b73695a-520f-4a6f-a999-d90d27522ebc'::uuid, 'd9ae942b-9797-450e-b381-b43c31f2495e'::uuid, 'Richard Marcellais', NULL, '1112a57d-99c7-45cf-8976-45f67f96d1a2'::uuid, 'Jayme Davis', 'Jayme', 'Davis', false, DATE '2026-12-01', 'elected', DATE '2026-11-30', false,
   'North Dakota Legislative Branch, 70th Legislative Assembly (2027-28, marked Current) Members by District (www.ndlegis.gov/assembly/70-2027/regular/members/members-by-district) and biography https://www.ndlegis.gov/biography/jayme-davis, read 2026-12-05: "Jayme Davis", Senator, District 9. Term began 2026-12-01 (N.D. Const. art. IV, sec. 7). CA_0528',
   NULL),
  ('1cace4d0-6bff-43f3-94d8-9270b5a61b80'::uuid, 'upper-15', 'STATE_UPPER', 'State Senate District 15', 'Senator', '015d1d6a-1d98-4571-8398-546d08954bc9'::uuid, '3ec3ae96-475b-478f-ae1c-0c59610b85ff'::uuid, 'Kent Weston', NULL, '2b0de354-5cdc-5b23-a88a-7fb42bc91fed'::uuid, 'Kristin Kenner', 'Kristin', 'Kenner', true, DATE '2026-12-01', 'elected', DATE '2026-11-30', false,
   'North Dakota Legislative Branch, 70th Legislative Assembly (2027-28, marked Current) Members by District (www.ndlegis.gov/assembly/70-2027/regular/members/members-by-district) and biography https://www.ndlegis.gov/biography/kristin-kenner, read 2026-12-05: "Kristin Kenner", Senator, District 15. Term began 2026-12-01 (N.D. Const. art. IV, sec. 7). CA_0528',
   NULL),
  ('b465332f-e1e1-47ba-83a4-9b29bedf0855'::uuid, 'upper-21', 'STATE_UPPER', 'State Senate District 21', 'Senator', 'd994da0d-6972-4c12-b9e0-e2087c67777e'::uuid, 'c3d3194d-204c-43fa-a3d3-c167db41039d'::uuid, 'Kathy Hogan', NULL, 'f688caa7-8ae7-420f-b7f2-333125752ea9'::uuid, 'Mary Schneider', 'Mary', 'Schneider', false, DATE '2026-12-01', 'elected', DATE '2026-11-30', false,
   'North Dakota Legislative Branch, 70th Legislative Assembly (2027-28, marked Current) Members by District (www.ndlegis.gov/assembly/70-2027/regular/members/members-by-district) and biography https://www.ndlegis.gov/biography/mary-schneider, read 2026-12-05: "Mary Schneider", Senator, District 21. Term began 2026-12-01 (N.D. Const. art. IV, sec. 7). CA_0528',
   NULL),
  ('b1f46c89-86aa-4683-ba10-2155190ae2d8'::uuid, 'upper-43', 'STATE_UPPER', 'State Senate District 43', 'Senator', 'ad145285-d53b-4a8a-ac1c-a1bf49bc191d'::uuid, 'dd2eb5e7-443a-4ca5-bfe1-953e1d0af73e'::uuid, 'Jeff Barta', NULL, '8978e14e-118e-5a24-ae39-712bc2ce58ba'::uuid, 'Mary Adams', 'Mary', 'Adams', true, DATE '2026-12-01', 'elected', DATE '2026-11-30', false,
   'North Dakota Legislative Branch, 70th Legislative Assembly (2027-28, marked Current) Members by District (www.ndlegis.gov/assembly/70-2027/regular/members/members-by-district) and biography https://www.ndlegis.gov/biography/mary-adams, read 2026-12-05: "Mary Adams", Senator, District 43. Term began 2026-12-01 (N.D. Const. art. IV, sec. 7). CA_0528',
   NULL);

CREATE TEMP TABLE _ca_0528_drift ON COMMIT DROP AS
SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged
  FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;

-- P1-P4: the world is what the header says, before anything is written.
DO $$
DECLARE n int; bad text;
BEGIN
  SELECT count(*) INTO n FROM _ca_0528_plan;
  IF n <> 30 THEN RAISE EXCEPTION 'CA_0528 P1: plan has % rows, expected 30', n; END IF;

  -- P1: every pinned office is the seat the plan names.
  SELECT count(*), string_agg(pl.seat, ', ') FILTER (WHERE o.id IS NULL) INTO n, bad
    FROM _ca_0528_plan pl
    LEFT JOIN essentials.offices o ON o.id = pl.office_id AND upper(o.representing_state) = 'ND' AND o.title = pl.title
    LEFT JOIN essentials.districts dd ON dd.id = o.district_id AND dd.district_type = pl.district_type AND dd.label = pl.label
   WHERE dd.id IS NOT NULL;
  IF n <> 30 THEN RAISE EXCEPTION 'CA_0528 P1: only % of 30 offices are the ND seats the plan names', n; END IF;

  -- P2: each outgoing term is open, held by the outgoing member, with the start the header records, and is the
  -- office's only open term; no term on the office starts on or after the day the outgoing term closes.
  SELECT count(*) INTO n FROM _ca_0528_plan pl JOIN essentials.office_terms ot ON ot.id = pl.old_term_id
   WHERE ot.office_id = pl.office_id AND ot.politician_id = pl.old_pid AND ot.term_end IS NULL
     AND ot.term_start IS NOT DISTINCT FROM pl.old_start
     AND (SELECT count(*) FROM essentials.office_terms o2t WHERE o2t.office_id = pl.office_id AND o2t.term_end IS NULL) = 1
     AND NOT EXISTS (SELECT 1 FROM essentials.office_terms o3t WHERE o3t.office_id = pl.office_id AND o3t.term_start >= pl.close_on);
  IF n <> 30 THEN
    SELECT string_agg(pl.seat || ' ' || pl.old_name, ', ') INTO bad FROM _ca_0528_plan pl
     WHERE NOT EXISTS (SELECT 1 FROM essentials.office_terms ot WHERE ot.id = pl.old_term_id AND ot.office_id = pl.office_id
                         AND ot.politician_id = pl.old_pid AND ot.term_end IS NULL AND ot.term_start IS NOT DISTINCT FROM pl.old_start);
    RAISE EXCEPTION 'CA_0528 P2: only % of 30 outgoing terms match the header (seat, member, open, start; or another term on the office): %', n, coalesce(bad, '(each term matches; another open or later term exists on its office)');
  END IF;

  -- P3: new people are new (uuid unused, no active namesake); reused people are the outgoing holder of another
  -- seat in this plan, and hold nothing else.
  SELECT count(*) INTO n FROM _ca_0528_plan pl
   WHERE pl.is_new AND NOT EXISTS (SELECT 1 FROM essentials.politicians p WHERE p.id = pl.new_pid)
     AND NOT EXISTS (SELECT 1 FROM essentials.politicians p WHERE p.is_active
                       AND lower(btrim(p.first_name)) = lower(pl.new_first) AND lower(btrim(p.last_name)) = lower(pl.new_last));
  IF n <> 27 THEN RAISE EXCEPTION 'CA_0528 P3: only % of 27 new people are unused uuids with no active namesake', n; END IF;
  SELECT count(*) INTO n FROM _ca_0528_plan pl
   WHERE NOT pl.is_new
     AND EXISTS (SELECT 1 FROM _ca_0528_plan pr WHERE pr.old_pid = pl.new_pid AND pr.office_id <> pl.office_id)
     AND (SELECT count(*) FROM essentials.office_terms ot WHERE ot.politician_id = pl.new_pid
            AND (ot.term_end IS NULL OR ot.term_end >= pl.term_start)) = 1;
  IF n <> 3 THEN RAISE EXCEPTION 'CA_0528 P3: only % of 3 chamber-movers are the outgoing holder of another plan seat and hold nothing else', n; END IF;

  -- P4: both chambers are whole before: every seat an office, every office held.
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'ND' AND dd.district_type = 'STATE_UPPER' AND och.politician_id IS NOT NULL;
  IF n <> 47 THEN RAISE EXCEPTION 'CA_0528 P4: ND Senate has % held seats before, expected 47', n; END IF;
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'ND' AND dd.district_type = 'STATE_LOWER' AND och.politician_id IS NOT NULL;
  IF n <> 94 THEN RAISE EXCEPTION 'CA_0528 P4: ND House has % held seats before, expected 94', n; END IF;
END $$;

-- Everyone whose office_terms this file writes: the outgoing and the incoming members.
CREATE TEMP TABLE _ca_0528_people ON COMMIT DROP AS
SELECT old_pid AS politician_id FROM _ca_0528_plan UNION SELECT new_pid FROM _ca_0528_plan;

-- @incumbency-decision: gated — closes 30 outgoing ND legislators' terms and opens 30 new ones; ND has no 2026 legislative race rows, so the scope is expected empty and the NOTICE says so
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
   AND rc.politician_id IN (SELECT politician_id FROM _ca_0528_people);

INSERT INTO essentials.politicians (id, full_name, first_name, last_name, is_active, source, data_source)
SELECT new_pid, new_full, new_first, new_last, true, src, 'manual' FROM _ca_0528_plan WHERE is_new ORDER BY seat;

SELECT pl.seat, essentials.seat_officeholder(pl.office_id, pl.new_pid, pl.term_start, pl.src, pl.how_started, 'day', 'term_expired')
  FROM _ca_0528_plan pl ORDER BY pl.seat;

-- seat_officeholder writes nothing to the row it closes: mark it, so the closure is recoverable by slot.
UPDATE essentials.office_terms ot
   SET source = coalesce(ot.source, '') || ' | closed CA_0528: term ended ' || pl.close_on || '; ' || pl.new_full
                || ' holds the seat from ' || pl.term_start || ' (' || pl.how_started || ')'
  FROM _ca_0528_plan pl
 WHERE ot.id = pl.old_term_id AND coalesce(ot.source, '') NOT LIKE '%| closed CA_0528: term ended%';

UPDATE essentials.offices SET is_vacant = false, vacant_since = NULL
 WHERE id IN (SELECT office_id FROM _ca_0528_plan) AND (is_vacant OR vacant_since IS NOT NULL);

DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM _ca_0528_people;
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
  SELECT count(*) INTO n FROM _ca_0528_plan pl
   WHERE (SELECT array_agg(och.politician_id) FROM essentials.office_current_holder och WHERE och.office_id = pl.office_id) = ARRAY[pl.new_pid]
     AND (SELECT och.term_start FROM essentials.office_current_holder och WHERE och.office_id = pl.office_id) = pl.term_start;
  IF n <> 30 THEN
    SELECT string_agg(pl.seat, ', ') INTO bad FROM _ca_0528_plan pl
     WHERE (SELECT array_agg(och.politician_id) FROM essentials.office_current_holder och WHERE och.office_id = pl.office_id) IS DISTINCT FROM ARRAY[pl.new_pid];
    RAISE EXCEPTION 'CA_0528 V1: only % of 30 offices name their incoming member from the planned day (wrong: %)', n, bad;
  END IF;

  -- V2: every outgoing term ends on its planned day, with how_ended set and the slot in its source.
  SELECT count(*) INTO n FROM _ca_0528_plan pl JOIN essentials.office_terms ot ON ot.id = pl.old_term_id
   WHERE ot.term_end = pl.close_on AND ot.how_ended = CASE WHEN pl.explicit_close THEN 'resigned' ELSE 'term_expired' END
     AND ot.source LIKE '%| closed CA_0528: term ended%';
  IF n <> 30 THEN RAISE EXCEPTION 'CA_0528 V2: only % of 30 outgoing terms end on their planned day', n; END IF;

  -- V3: exactly 30 terms carry the slot as their own source, each with the planned start and how_started.
  SELECT count(*) INTO n FROM essentials.office_terms ot JOIN _ca_0528_plan pl ON pl.office_id = ot.office_id
   WHERE ot.source = pl.src AND ot.politician_id = pl.new_pid AND ot.term_start = pl.term_start
     AND ot.how_started = pl.how_started AND ot.term_end IS NULL AND ot.start_precision = 'day';
  IF n <> 30 THEN RAISE EXCEPTION 'CA_0528 V3: % new terms match the plan, expected 30', n; END IF;

  -- V4: both chambers whole after, and nobody holds two seats in them.
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'ND' AND dd.district_type IN ('STATE_UPPER', 'STATE_LOWER') AND och.politician_id IS NOT NULL;
  IF n <> 141 THEN RAISE EXCEPTION 'CA_0528 V4: ND Legislature has % held seats after, expected 141', n; END IF;
  SELECT count(DISTINCT och.politician_id) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'ND' AND dd.district_type IN ('STATE_UPPER', 'STATE_LOWER');
  IF n <> 141 THEN RAISE EXCEPTION 'CA_0528 V4: % distinct people hold the 141 ND seats: someone holds two', n; END IF;

  -- V5: no outgoing member who did not move still holds any current seat; each mover holds exactly one.
  SELECT count(*) INTO n FROM _ca_0528_plan pl JOIN essentials.office_current_holder och ON och.politician_id = pl.old_pid
   WHERE NOT EXISTS (SELECT 1 FROM _ca_0528_plan pm WHERE pm.new_pid = pl.old_pid);
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0528 V5: % outgoing members still hold a current seat', n; END IF;
  SELECT count(*) INTO n FROM _ca_0528_plan pl JOIN essentials.office_current_holder och ON och.politician_id = pl.new_pid
   WHERE NOT pl.is_new;
  IF n <> 3 THEN RAISE EXCEPTION 'CA_0528 V5: chamber-movers hold % current seats, expected 3', n; END IF;

  -- V6: drift is unchanged (every office here already had a term), and no plan office is flagged vacant.
  SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged INTO dr
    FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;
  SELECT * INTO b FROM _ca_0528_drift;
  IF dr.unflagged <> b.unflagged OR dr.flagged <> b.flagged THEN
    RAISE EXCEPTION 'CA_0528 V6: drift % / % / % -> % / % / % (expected unchanged)', b.total, b.flagged, b.unflagged, dr.total, dr.flagged, dr.unflagged;
  END IF;
  SELECT count(*) INTO n FROM essentials.offices WHERE id IN (SELECT office_id FROM _ca_0528_plan) AND (is_vacant OR vacant_since IS NOT NULL);
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0528 V6: % plan offices still flagged vacant', n; END IF;

  -- V7: 27 new people exist, active, named as planned.
  SELECT count(*) INTO n FROM _ca_0528_plan pl JOIN essentials.politicians p ON p.id = pl.new_pid
   WHERE pl.is_new AND p.is_active AND p.full_name = pl.new_full AND p.first_name = pl.new_first AND p.last_name = pl.new_last;
  IF n <> 27 THEN RAISE EXCEPTION 'CA_0528 V7: % of 27 new people exist as planned', n; END IF;

  RAISE NOTICE 'CA_0528: 30 ND seats re-seated (27 new people, 3 chamber-movers); Senate 47 + House 94 all held; drift unchanged at % unflagged', dr.unflagged;
END $$;

COMMIT;
