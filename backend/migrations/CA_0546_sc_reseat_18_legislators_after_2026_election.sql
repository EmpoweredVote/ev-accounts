-- CA_0546 — South Carolina: re-seat the 18 legislative seats our seating still shows held by members who left
-- (17 House seats after the 2026-11-03 general election; Senate 15 after Wes Climer's resignation).
--
-- Task 2.9 of the bill-history build-out (.planning/todos/2026-12-05-bill-history-26-p2-9-reseat-stale-legislators.md).
-- The 2.2 service-history check (CA_0481) found 19 South Carolina members OFF-ROSTER. House 14 (Rankin -> Shealy) is
-- the 19th: CA_0544 (PR #1858, applied to prod 2026-12-06) already re-seated it, so this file LEAVES HOUSE 14 OUT and
-- gate P5/V8 checks that CA_0544's seating is there and untouched. The other 18 are fixed here.
--
-- WHY THE HOUSE DATES ARE 2026-11-08 (LAST DAY) AND 2026-11-09 (FIRST DAY)
--   S.C. Const. art. III, sec. 10 (www.scstatehouse.gov/scconstitution/A03.pdf, read 2026-12-06): "The terms of office of
--   the Senators and Representatives chosen at a general election shall begin on the Monday following such election."
--   The general election was Tuesday 2026-11-03, so the 2027-2028 House term began Monday 2026-11-09 and each outgoing
--   member's last day was Sunday 2026-11-08. CA_0544 used the same dates for House 14.
--   The Legislature prints no date of its own to compare: its session-127 lists and every new member's page show
--   the session only (no "Service In Public Office" line), and the newest House and Senate Journals it has posted are
--   from 2026-08-25 (journal search, read 2026-12-06). So the constitution's date is the only date, and nothing disagrees.
--   how_ended is 'term_expired' for all 17 House members: their terms ran out; why each did not return (retired, lost a
--   primary) is not read here. (CA_0544 wrote 'defeated' for Rankin from news of his primary.)
--
-- SENATE 15: WES CLIMER RESIGNED EFFECTIVE 2026-11-03; JAMES BURNS ELECTED THE SAME DAY
--   The Senate was not on the 2026 ballot (four-year terms, elected 2024), so Senate 15 is a resignation, not an election.
--   Climer ran for Congress (District 5) and resigned from the Senate by irrevocable letter under S.C. Code sec. 8-1-145
--   ("a written irrevocable resignation from that office which is effective on a specific date"), effective 2026-11-03,
--   so the special election fell on general-election day. Sources: WRHI, "Senator Wes Climer Formalizes Senate
--   Resignation Ahead of Congressional Bid" (wrhi.com/2026/06/...-213619, June 2026: letter to Senate President Thomas
--   Alexander, effective November 3, 2026); the Legislature now files his page (member.php?code=0356818139) under
--   "Former Officers of the Senate" (it prints "Senate District 5" there, an error on that page: home county York; the
--   session-127 list seats Tom Corbin in District 5 and James Burns in District 15, York County). The Senate Journal
--   does not print the letter (2026 journals searched for "Climer" and "resignation", read 2026-12-06).
--   Burns won the special election (WRHI 2026-11 election-night report; multistate.us SC Senate 15 special: Burns 53.7%).
--   Sec. 8-1-145(C): "The newly elected official may not take office until the vacancy actually occurs." The day Burns
--   took office is published nowhere we can read (his page shows session 127 only; no journal after 2026-08-25). On
--   Chris Andrews's ruling (2026-12-06): Climer's term closes 2026-11-03 'resigned', and Burns's term starts 2026-11-04,
--   the first day the law allows, with start_precision 'month' because the exact day is unknown.
--   Climer's future term in Congressional District 5 (from 2027-01-03, already in our data) is not touched.
--
-- WHO SITS — SOURCES, READ 2026-12-06
--   House: www.scstatehouse.gov/member.php?chamber=H (newest session, "127 (2027 - 2028)", 124 members, districts
--   1-124, none vacant). Senate: member.php?chamber=S (46 members, districts 1-46, none vacant). Each member's
--   member.php?code=<code> page. Read by pages_sc in backend/scripts/legislative-service-check-years.py (fresh cache,
--   all 170 pages) and compared with our holder of every seat, by surname AND given name (with nicknames): 152 agree
--   (House 31 Henderson-Myers agrees by hand; the "Ph.D." suffix defeated the surname test), 18 name another person,
--   none is empty on either side. The 18 plus House 14 are exactly CA_0481's 19 OFF-ROSTER rows, seat for seat (same
--   seat, same outgoing member, same incoming member, same member code).
--   House 98: Greg Ford was "Elected Jan. 6, 2026, to fulfill the unexpired term of Christopher J. Murphy, resigned"
--   (his page, member.php?code=0605681746); we hold Ford from 2026-01-13, and his term closes like the others.
--   No incoming member is a chamber-mover: each new page lists session 127 only, in its own chamber.
--
-- THE SEATS (office -> outgoing member -> incoming member, with the Legislature's member code)
--   lower-4    9427d950-135c-4fd5-bdd3-c60db6f90a31  David R. Hiott                 -> Clay C. Counts             code 0415056768
--   lower-12   8c3bba91-0706-445a-ad73-a8241304c7ed  Daniel Gibson                  -> Jumelle T Brooks           code 0244034062
--   lower-52   0033735e-8b3c-4254-8c28-4ead73e73752  Jermaine L. Johnson, Sr.       -> Malcolm Taylor             code 1811647510
--   lower-57   32e81731-06c9-45b2-b6cc-4f351caff985  Lucas Atkinson                 -> Cynthia O. Ford            code 0590340838
--   lower-64   69baa7c3-446d-4cec-97e9-02233cf2d116  Fawn M. Pedalino               -> Michele Demery             code 0472585170
--   lower-66   d468c74a-cc96-4172-b31e-de77bfb58c67  Jackie R. Terribile            -> Heather Hart               code 0772727181
--   lower-86   0b75aeb6-4bda-4ec1-ba90-f8262aac0122  Bill Taylor                    -> Tommy Paradise             code 1443696560
--   lower-89   48fa6f23-8471-42cc-9e9f-76f4fd9bbc95  Micajah P. "Micah" Caskey IV   -> Joseph "Joe" Madge         code 1128693047
--   lower-92   541e2b07-2c01-47e9-9240-027551c6ef5a  Brandon L. Cox                 -> Byron D. Walters           code 1893181592
--   lower-96   a3af6204-a647-4d58-b04d-dc1d849e20ed  Donald Ryan McCabe, Jr.        -> Hunter N. Hackett          code 0733735708
--   lower-98   0260763b-229f-486d-8ad3-3df49c244159  Greg Ford                      -> Sonja Ogletree Satani      code 1427272557
--   lower-99   e083d6fc-d3c8-40f8-999e-9670a1828452  Marvin "Mark" Smith            -> Jarrod K. Brooks           code 0230113609
--   lower-102  9bf4b220-ce15-4968-8604-d9975d14f384  Harriet A. Holman              -> Sidney M. "Montez" Aiken   code 0006818182
--   lower-115  e53b8832-76de-47c0-9d72-c1575a144860  Elizabeth "Spencer" Wetmore    -> Nick Uricchio              code 1856817960
--   lower-116  af50d449-9f09-40c4-9c85-d782168bafa8  James E. Teeple                -> Clay Middleton             code 0811789675
--   lower-121  15d313dd-ca47-400c-94e2-359d16cd2fe4  Michael F. Rivers, Sr.         -> Shannon N. DeLoach         code 0467329489
--   lower-122  98547689-f51e-44e4-8b42-8e72bb7f1576  William "Bill" Hager           -> Korey L. Williams          code 1940340676
--   upper-15   e1288aa2-0f6a-4ed5-a110-c7aeaa861b07  Wes Climer                     -> James Burns                code 0230113610
--
-- PEOPLE
--   18 new politician rows. Names are stored as the Legislature prints them, nickname included (our older SC rows
--   carry theirs the same way); first_name is the first given name, last_name the surname.
--   No incoming first+last name is on any other row, active or not, except one (checked 2026-12-06 on the guard's key
--   (lower(first_name), lower(last_name)) and on a looser three-letter prefix and nickname match):
--   🔴 SENATE 15 JAMES BURNS IS A NAMESAKE OF OUR SITTING HOUSE 17 MEMBER. Our active row
--   9e65a60c-4016-44f5-a830-c8562f08a7ac "James Mikell "Mike" Burns" (first_name James) holds House 17 today. They are
--   different people on the Legislature's own records: both sit in session 127 at once, under different member codes
--   (House 17: 0257954515, Greenville County, House sessions 120-127, born June 9, 1952 in Columbia, businessman;
--   Senate 15: 0230113610, York County, Senate session 127 only, born March 29, 1983, car dealer, Rock Hill School Board
--   trustee 2020-2026), and the two member photos (images/members/current/<code>.jpg) show two different men (opened
--   and compared). The name guard is switched off for that one insert, and gate P3 allows the namesake only if it is
--   that row, still holding House 17.
--   ⚠ Open States does not list the new members yet; their service rows are a follow-up 2.2 run.
--   None of the 18 outgoing members holds any other current office in our data (checked; control: the same query
--   without the "other office" filter returns their 18 SC seats, plus Climer's future Congressional term).
--
-- WHAT THIS FILE OVERWRITES
--   The 18 outgoing terms below, each read 2026-12-06 with term_end NULL and how_ended NULL. Each becomes term_end
--   2026-11-08 'term_expired' (Senate 15: 2026-11-03 'resigned'), and gets " | closed CA_0546: ..." appended to its source,
--   so `source LIKE '%| closed CA_0546: term ended%'` finds every row this file closed. No office row changes (none of
--   the 18 is flagged vacant; is_vacant false and vacant_since NULL on all 18, read 2026-12-06).
--   lower-4    term 8be9c01d-7eec-48a5-bc2c-d8926510afd1  David R. Hiott                 term_start NULL (unknown)
--   lower-12   term 0b875458-c87f-49d5-82d0-0ee80f3b96f8  Daniel Gibson                  term_start NULL (unknown)
--   lower-52   term c919faa5-731d-473d-aaec-3ce435bfda7f  Jermaine L. Johnson, Sr.       term_start NULL (unknown)
--   lower-57   term ddcc1fc2-0ccc-4435-b6b8-ccb8051b86f5  Lucas Atkinson                 term_start NULL (unknown)
--   lower-64   term 2743fb89-9c9c-4a53-9157-1bbb6b402b83  Fawn M. Pedalino               term_start NULL (unknown)
--   lower-66   term 9efb6b40-fb26-4c83-a1cd-2a66e2ce6679  Jackie R. Terribile            term_start NULL (unknown)
--   lower-86   term 910f74de-9940-46d0-9c40-5a7a695c9ba1  Bill Taylor                    term_start NULL (unknown)
--   lower-89   term 6bd0d237-d9f2-47c4-850e-e356051d7fdf  Micajah P. "Micah" Caskey IV   term_start NULL (unknown)
--   lower-92   term 09efba95-9115-4bd1-9975-4e609b7aee6e  Brandon L. Cox                 term_start NULL (unknown)
--   lower-96   term c8ef4078-6790-4298-8a7f-f791af88cef6  Donald Ryan McCabe, Jr.        term_start NULL (unknown)
--   lower-98   term d156b33b-e186-4575-a75b-a2090c56f30f  Greg Ford                      term_start 2026-01-13 (day)
--   lower-99   term e2b21d7f-e20f-4b5d-ae6e-86eee0c58f4f  Marvin "Mark" Smith            term_start NULL (unknown)
--   lower-102  term 58c07481-97c7-4906-ae10-88058e358265  Harriet A. Holman              term_start NULL (unknown)
--   lower-115  term 8aed5576-f1f4-4db1-9deb-54af2b7b4ca4  Elizabeth "Spencer" Wetmore    term_start 2020-09-15 (day)
--   lower-116  term c295988c-2862-4b5e-90a7-855a9013b9ac  James E. Teeple                term_start NULL (unknown)
--   lower-121  term cfaae35c-d586-4546-812d-ccfcbfd10ff9  Michael F. Rivers, Sr.         term_start NULL (unknown)
--   lower-122  term 71c2fceb-8444-4927-b7ed-01c42b15e04f  William "Bill" Hager           term_start NULL (unknown)
--   upper-15   term 696b0fd0-c0d3-4752-8ddd-0d06380c835a  Wes Climer                     term_start NULL (unknown)
--
-- STATUS: APPLIED to prod 2026-12-06 (scripts/apply-migration-file.mjs, on Chris Andrews's yes); every gate passed.
--   Post-apply re-read of both live rosters: 170/170 seats match the Legislature (House 31 by hand: "Ph.D." only).
--
-- ROLLBACK: delete the 18 terms whose source ends 'CA_0546' and the 18 politicians whose source ends 'CA_0546'; on the 18
--   closed terms set term_end NULL, how_ended NULL and strip the ' | closed CA_0546: ...' suffix from source.
--
-- CONTROLS
--   * Seat counts: Senate 46 and House 124 held before and after; 170 distinct people after (nobody in two seats).
--   * Three seats checked by hand on the Legislature's pages: H96 Hunter N. Hackett, H98 Sonja Ogletree Satani, S15
--     James Burns.
--   * Drift (offices_missing_terms): unchanged (no SC legislative office is in it before or after).
--   * 17 controls, each a rolled-back dry run with one tamper, each failing on its own gate's message: P1, P2 (Ford's
--     recorded start), P3 (an unplanned namesake; the House 17 namesake no longer sitting), P4 (a Senate seat emptied),
--     P5 (Shealy's start moved), V1, V2 (Climer's 'resigned'), V3 (Burns's 'month'), V4 (someone in two seats), V5 (an
--     outgoing member re-seated), V6 (drift; a vacancy flag), V7, V8 (House 14's Rankin end; the House 17 namesake given
--     a second seat), and the incumbency guard (Climer's race row flipped after the snapshot). Not reached on their own:
--     P1's plan-row count, P4's House half and V4's held-seat count (same shapes as the halves that are), and P5's "not
--     in the plan" check (the plan's office ids are fixed in this file). A first V8 namesake tamper picked its outside
--     office by a subquery that ran twice and chose a different office the second time (an overlap error, not V8); it
--     was fixed to pin the office first.
--   * The incumbency guard's scope holds 2 race rows, both 2026-11-03 SC general, is_incumbent false: Wes Climer (U.S.
--     Representative District 5) and Jermaine L. Johnson, Sr. (Governor). This file does not touch those offices.

BEGIN;

CREATE TEMP TABLE _ca_0546_plan (
  office_id uuid PRIMARY KEY, seat text, district_type text, label text, title text,
  old_term_id uuid NOT NULL, old_pid uuid NOT NULL, old_name text, old_start date,
  new_pid uuid NOT NULL, new_full text, new_first text, new_last text, namesake_ok uuid,
  term_start date NOT NULL, start_precision text NOT NULL, how_started text, close_on date NOT NULL, how_ended text NOT NULL,
  src text NOT NULL,
  CHECK (close_on = term_start - 1)
) ON COMMIT DROP;
INSERT INTO _ca_0546_plan VALUES
  ('9427d950-135c-4fd5-bdd3-c60db6f90a31'::uuid, 'lower-4', 'STATE_LOWER', 'State House District 4', 'Representative', '8be9c01d-7eec-48a5-bc2c-d8926510afd1'::uuid, '632234ec-2b47-47f4-9070-c0d7d00e139a'::uuid, 'David R. Hiott', NULL, '348cf307-b837-5e5d-8d16-1feb71bb8eb6'::uuid, 'Clay C. Counts', 'Clay', 'Counts', NULL, DATE '2026-11-09', 'day', 'elected', DATE '2026-11-08', 'term_expired',
   'South Carolina Legislature, House member list www.scstatehouse.gov/member.php?chamber=H (session 127, 2027-2028) and member page https://www.scstatehouse.gov/member.php?code=0415056768, read 2026-12-06: "Representative Clay C. Counts", District 4, session 127 only. S.C. Const. art. III, sec. 10: "The terms of office of the Senators and Representatives chosen at a general election shall begin on the Monday following such election." The general election was Tuesday 2026-11-03, so the term began Monday 2026-11-09 (the Legislature publishes no date of its own: its member pages list session 127 only). CA_0546'),
  ('8c3bba91-0706-445a-ad73-a8241304c7ed'::uuid, 'lower-12', 'STATE_LOWER', 'State House District 12', 'Representative', '0b875458-c87f-49d5-82d0-0ee80f3b96f8'::uuid, '55fa23b3-d0fd-4fd7-b9da-6272b6cb62a3'::uuid, 'Daniel Gibson', NULL, 'd6872795-3615-58a0-8869-3606e90d85ba'::uuid, 'Jumelle T Brooks', 'Jumelle', 'Brooks', NULL, DATE '2026-11-09', 'day', 'elected', DATE '2026-11-08', 'term_expired',
   'South Carolina Legislature, House member list www.scstatehouse.gov/member.php?chamber=H (session 127, 2027-2028) and member page https://www.scstatehouse.gov/member.php?code=0244034062, read 2026-12-06: "Representative Jumelle T Brooks", District 12, session 127 only. S.C. Const. art. III, sec. 10: "The terms of office of the Senators and Representatives chosen at a general election shall begin on the Monday following such election." The general election was Tuesday 2026-11-03, so the term began Monday 2026-11-09 (the Legislature publishes no date of its own: its member pages list session 127 only). CA_0546'),
  ('0033735e-8b3c-4254-8c28-4ead73e73752'::uuid, 'lower-52', 'STATE_LOWER', 'State House District 52', 'Representative', 'c919faa5-731d-473d-aaec-3ce435bfda7f'::uuid, '5a642c1c-8754-49c5-ac1c-eff925a6cc43'::uuid, 'Jermaine L. Johnson, Sr.', NULL, '16b1fe3d-40e5-5dab-9d4b-8fdce9628676'::uuid, 'Malcolm Taylor', 'Malcolm', 'Taylor', NULL, DATE '2026-11-09', 'day', 'elected', DATE '2026-11-08', 'term_expired',
   'South Carolina Legislature, House member list www.scstatehouse.gov/member.php?chamber=H (session 127, 2027-2028) and member page https://www.scstatehouse.gov/member.php?code=1811647510, read 2026-12-06: "Representative Malcolm Taylor", District 52, session 127 only. S.C. Const. art. III, sec. 10: "The terms of office of the Senators and Representatives chosen at a general election shall begin on the Monday following such election." The general election was Tuesday 2026-11-03, so the term began Monday 2026-11-09 (the Legislature publishes no date of its own: its member pages list session 127 only). CA_0546'),
  ('32e81731-06c9-45b2-b6cc-4f351caff985'::uuid, 'lower-57', 'STATE_LOWER', 'State House District 57', 'Representative', 'ddcc1fc2-0ccc-4435-b6b8-ccb8051b86f5'::uuid, 'e3449327-3875-4654-8670-b1db689916d2'::uuid, 'Lucas Atkinson', NULL, '1e736c31-045c-551e-a3fc-0ca5fb07d1a7'::uuid, 'Cynthia O. Ford', 'Cynthia', 'Ford', NULL, DATE '2026-11-09', 'day', 'elected', DATE '2026-11-08', 'term_expired',
   'South Carolina Legislature, House member list www.scstatehouse.gov/member.php?chamber=H (session 127, 2027-2028) and member page https://www.scstatehouse.gov/member.php?code=0590340838, read 2026-12-06: "Representative Cynthia O. Ford", District 57, session 127 only. S.C. Const. art. III, sec. 10: "The terms of office of the Senators and Representatives chosen at a general election shall begin on the Monday following such election." The general election was Tuesday 2026-11-03, so the term began Monday 2026-11-09 (the Legislature publishes no date of its own: its member pages list session 127 only). CA_0546'),
  ('69baa7c3-446d-4cec-97e9-02233cf2d116'::uuid, 'lower-64', 'STATE_LOWER', 'State House District 64', 'Representative', '2743fb89-9c9c-4a53-9157-1bbb6b402b83'::uuid, '0dad40ff-06f3-445d-a2fa-6b25fe16f017'::uuid, 'Fawn M. Pedalino', NULL, '0b340610-4ec0-5ce8-a930-445154251eda'::uuid, 'Michele Demery', 'Michele', 'Demery', NULL, DATE '2026-11-09', 'day', 'elected', DATE '2026-11-08', 'term_expired',
   'South Carolina Legislature, House member list www.scstatehouse.gov/member.php?chamber=H (session 127, 2027-2028) and member page https://www.scstatehouse.gov/member.php?code=0472585170, read 2026-12-06: "Representative Michele Demery", District 64, session 127 only. S.C. Const. art. III, sec. 10: "The terms of office of the Senators and Representatives chosen at a general election shall begin on the Monday following such election." The general election was Tuesday 2026-11-03, so the term began Monday 2026-11-09 (the Legislature publishes no date of its own: its member pages list session 127 only). CA_0546'),
  ('d468c74a-cc96-4172-b31e-de77bfb58c67'::uuid, 'lower-66', 'STATE_LOWER', 'State House District 66', 'Representative', '9efb6b40-fb26-4c83-a1cd-2a66e2ce6679'::uuid, 'ff5aa24f-c1da-4bad-93ad-34c7b9275b9b'::uuid, 'Jackie R. Terribile', NULL, '77fc9292-25a4-52d7-acbd-dec60eb63b87'::uuid, 'Heather Hart', 'Heather', 'Hart', NULL, DATE '2026-11-09', 'day', 'elected', DATE '2026-11-08', 'term_expired',
   'South Carolina Legislature, House member list www.scstatehouse.gov/member.php?chamber=H (session 127, 2027-2028) and member page https://www.scstatehouse.gov/member.php?code=0772727181, read 2026-12-06: "Representative Heather Hart", District 66, session 127 only. S.C. Const. art. III, sec. 10: "The terms of office of the Senators and Representatives chosen at a general election shall begin on the Monday following such election." The general election was Tuesday 2026-11-03, so the term began Monday 2026-11-09 (the Legislature publishes no date of its own: its member pages list session 127 only). CA_0546'),
  ('0b75aeb6-4bda-4ec1-ba90-f8262aac0122'::uuid, 'lower-86', 'STATE_LOWER', 'State House District 86', 'Representative', '910f74de-9940-46d0-9c40-5a7a695c9ba1'::uuid, 'faa9a73c-e06c-45ef-8961-3c407f6025e1'::uuid, 'Bill Taylor', NULL, '51046a25-bf08-58d9-83d0-d3b2dbaeeee6'::uuid, 'Tommy Paradise', 'Tommy', 'Paradise', NULL, DATE '2026-11-09', 'day', 'elected', DATE '2026-11-08', 'term_expired',
   'South Carolina Legislature, House member list www.scstatehouse.gov/member.php?chamber=H (session 127, 2027-2028) and member page https://www.scstatehouse.gov/member.php?code=1443696560, read 2026-12-06: "Representative Tommy Paradise", District 86, session 127 only. S.C. Const. art. III, sec. 10: "The terms of office of the Senators and Representatives chosen at a general election shall begin on the Monday following such election." The general election was Tuesday 2026-11-03, so the term began Monday 2026-11-09 (the Legislature publishes no date of its own: its member pages list session 127 only). CA_0546'),
  ('48fa6f23-8471-42cc-9e9f-76f4fd9bbc95'::uuid, 'lower-89', 'STATE_LOWER', 'State House District 89', 'Representative', '6bd0d237-d9f2-47c4-850e-e356051d7fdf'::uuid, '8f3a9f16-8c37-4b1b-aedb-f6dc094b5834'::uuid, 'Micajah P. "Micah" Caskey IV', NULL, '76f60a22-7fee-59e3-acab-bf372f5a201a'::uuid, 'Joseph "Joe" Madge', 'Joseph', 'Madge', NULL, DATE '2026-11-09', 'day', 'elected', DATE '2026-11-08', 'term_expired',
   'South Carolina Legislature, House member list www.scstatehouse.gov/member.php?chamber=H (session 127, 2027-2028) and member page https://www.scstatehouse.gov/member.php?code=1128693047, read 2026-12-06: "Representative Joseph "Joe" Madge", District 89, session 127 only. S.C. Const. art. III, sec. 10: "The terms of office of the Senators and Representatives chosen at a general election shall begin on the Monday following such election." The general election was Tuesday 2026-11-03, so the term began Monday 2026-11-09 (the Legislature publishes no date of its own: its member pages list session 127 only). CA_0546'),
  ('541e2b07-2c01-47e9-9240-027551c6ef5a'::uuid, 'lower-92', 'STATE_LOWER', 'State House District 92', 'Representative', '09efba95-9115-4bd1-9975-4e609b7aee6e'::uuid, '85f86ddc-0a6e-4284-acc6-e30a9ecc035e'::uuid, 'Brandon L. Cox', NULL, 'd96fee3c-c3d2-5f61-97d0-948640ffae04'::uuid, 'Byron D. Walters', 'Byron', 'Walters', NULL, DATE '2026-11-09', 'day', 'elected', DATE '2026-11-08', 'term_expired',
   'South Carolina Legislature, House member list www.scstatehouse.gov/member.php?chamber=H (session 127, 2027-2028) and member page https://www.scstatehouse.gov/member.php?code=1893181592, read 2026-12-06: "Representative Byron D. Walters", District 92, session 127 only. S.C. Const. art. III, sec. 10: "The terms of office of the Senators and Representatives chosen at a general election shall begin on the Monday following such election." The general election was Tuesday 2026-11-03, so the term began Monday 2026-11-09 (the Legislature publishes no date of its own: its member pages list session 127 only). CA_0546'),
  ('a3af6204-a647-4d58-b04d-dc1d849e20ed'::uuid, 'lower-96', 'STATE_LOWER', 'State House District 96', 'Representative', 'c8ef4078-6790-4298-8a7f-f791af88cef6'::uuid, '1262cf37-df1d-49d4-b2c6-a6a1dde6b459'::uuid, 'Donald Ryan McCabe, Jr.', NULL, '2f4dad86-7790-510a-8cdf-be314146e3d1'::uuid, 'Hunter N. Hackett', 'Hunter', 'Hackett', NULL, DATE '2026-11-09', 'day', 'elected', DATE '2026-11-08', 'term_expired',
   'South Carolina Legislature, House member list www.scstatehouse.gov/member.php?chamber=H (session 127, 2027-2028) and member page https://www.scstatehouse.gov/member.php?code=0733735708, read 2026-12-06: "Representative Hunter N. Hackett", District 96, session 127 only. S.C. Const. art. III, sec. 10: "The terms of office of the Senators and Representatives chosen at a general election shall begin on the Monday following such election." The general election was Tuesday 2026-11-03, so the term began Monday 2026-11-09 (the Legislature publishes no date of its own: its member pages list session 127 only). CA_0546'),
  ('0260763b-229f-486d-8ad3-3df49c244159'::uuid, 'lower-98', 'STATE_LOWER', 'State House District 98', 'Representative', 'd156b33b-e186-4575-a75b-a2090c56f30f'::uuid, 'dc568bc3-6336-4600-96bf-37335506d317'::uuid, 'Greg Ford', DATE '2026-01-13', '9359f42c-95e8-5f7d-88de-a22e6b4f1ec2'::uuid, 'Sonja Ogletree Satani', 'Sonja', 'Satani', NULL, DATE '2026-11-09', 'day', 'elected', DATE '2026-11-08', 'term_expired',
   'South Carolina Legislature, House member list www.scstatehouse.gov/member.php?chamber=H (session 127, 2027-2028) and member page https://www.scstatehouse.gov/member.php?code=1427272557, read 2026-12-06: "Representative Sonja Ogletree Satani", District 98, session 127 only. S.C. Const. art. III, sec. 10: "The terms of office of the Senators and Representatives chosen at a general election shall begin on the Monday following such election." The general election was Tuesday 2026-11-03, so the term began Monday 2026-11-09 (the Legislature publishes no date of its own: its member pages list session 127 only). CA_0546'),
  ('e083d6fc-d3c8-40f8-999e-9670a1828452'::uuid, 'lower-99', 'STATE_LOWER', 'State House District 99', 'Representative', 'e2b21d7f-e20f-4b5d-ae6e-86eee0c58f4f'::uuid, '7e803da0-9570-4d7d-bb5b-21de6ebbe8df'::uuid, 'Marvin "Mark" Smith', NULL, 'ee755546-ede3-53c6-8ec7-32c040c3d7fb'::uuid, 'Jarrod K. Brooks', 'Jarrod', 'Brooks', NULL, DATE '2026-11-09', 'day', 'elected', DATE '2026-11-08', 'term_expired',
   'South Carolina Legislature, House member list www.scstatehouse.gov/member.php?chamber=H (session 127, 2027-2028) and member page https://www.scstatehouse.gov/member.php?code=0230113609, read 2026-12-06: "Representative Jarrod K. Brooks", District 99, session 127 only. S.C. Const. art. III, sec. 10: "The terms of office of the Senators and Representatives chosen at a general election shall begin on the Monday following such election." The general election was Tuesday 2026-11-03, so the term began Monday 2026-11-09 (the Legislature publishes no date of its own: its member pages list session 127 only). CA_0546'),
  ('9bf4b220-ce15-4968-8604-d9975d14f384'::uuid, 'lower-102', 'STATE_LOWER', 'State House District 102', 'Representative', '58c07481-97c7-4906-ae10-88058e358265'::uuid, '6cc38710-9b03-446a-86e8-3d72e7cf54d1'::uuid, 'Harriet A. Holman', NULL, '41d30eb3-5f0c-5d1b-92e1-c1ffc2be695f'::uuid, 'Sidney M. "Montez" Aiken', 'Sidney', 'Aiken', NULL, DATE '2026-11-09', 'day', 'elected', DATE '2026-11-08', 'term_expired',
   'South Carolina Legislature, House member list www.scstatehouse.gov/member.php?chamber=H (session 127, 2027-2028) and member page https://www.scstatehouse.gov/member.php?code=0006818182, read 2026-12-06: "Representative Sidney M. "Montez" Aiken", District 102, session 127 only. S.C. Const. art. III, sec. 10: "The terms of office of the Senators and Representatives chosen at a general election shall begin on the Monday following such election." The general election was Tuesday 2026-11-03, so the term began Monday 2026-11-09 (the Legislature publishes no date of its own: its member pages list session 127 only). CA_0546'),
  ('e53b8832-76de-47c0-9d72-c1575a144860'::uuid, 'lower-115', 'STATE_LOWER', 'State House District 115', 'Representative', '8aed5576-f1f4-4db1-9deb-54af2b7b4ca4'::uuid, '0cfb167c-8558-4502-86d3-2246d116a5b3'::uuid, 'Elizabeth "Spencer" Wetmore', DATE '2020-09-15', '22709360-e294-5fd4-ba59-1010d4ec86ce'::uuid, 'Nick Uricchio', 'Nick', 'Uricchio', NULL, DATE '2026-11-09', 'day', 'elected', DATE '2026-11-08', 'term_expired',
   'South Carolina Legislature, House member list www.scstatehouse.gov/member.php?chamber=H (session 127, 2027-2028) and member page https://www.scstatehouse.gov/member.php?code=1856817960, read 2026-12-06: "Representative Nick Uricchio", District 115, session 127 only. S.C. Const. art. III, sec. 10: "The terms of office of the Senators and Representatives chosen at a general election shall begin on the Monday following such election." The general election was Tuesday 2026-11-03, so the term began Monday 2026-11-09 (the Legislature publishes no date of its own: its member pages list session 127 only). CA_0546'),
  ('af50d449-9f09-40c4-9c85-d782168bafa8'::uuid, 'lower-116', 'STATE_LOWER', 'State House District 116', 'Representative', 'c295988c-2862-4b5e-90a7-855a9013b9ac'::uuid, '71830da6-b1a2-495f-b976-86ac8ebdcc26'::uuid, 'James E. Teeple', NULL, '25fe43f7-1ca8-5268-8219-a99be17e811f'::uuid, 'Clay Middleton', 'Clay', 'Middleton', NULL, DATE '2026-11-09', 'day', 'elected', DATE '2026-11-08', 'term_expired',
   'South Carolina Legislature, House member list www.scstatehouse.gov/member.php?chamber=H (session 127, 2027-2028) and member page https://www.scstatehouse.gov/member.php?code=0811789675, read 2026-12-06: "Representative Clay Middleton", District 116, session 127 only. S.C. Const. art. III, sec. 10: "The terms of office of the Senators and Representatives chosen at a general election shall begin on the Monday following such election." The general election was Tuesday 2026-11-03, so the term began Monday 2026-11-09 (the Legislature publishes no date of its own: its member pages list session 127 only). CA_0546'),
  ('15d313dd-ca47-400c-94e2-359d16cd2fe4'::uuid, 'lower-121', 'STATE_LOWER', 'State House District 121', 'Representative', 'cfaae35c-d586-4546-812d-ccfcbfd10ff9'::uuid, 'a63d516b-228a-441f-bf4a-7f8bf468f168'::uuid, 'Michael F. Rivers, Sr.', NULL, '96f7587d-e5d7-5e55-9aec-2808e96e6814'::uuid, 'Shannon N. DeLoach', 'Shannon', 'DeLoach', NULL, DATE '2026-11-09', 'day', 'elected', DATE '2026-11-08', 'term_expired',
   'South Carolina Legislature, House member list www.scstatehouse.gov/member.php?chamber=H (session 127, 2027-2028) and member page https://www.scstatehouse.gov/member.php?code=0467329489, read 2026-12-06: "Representative Shannon N. DeLoach", District 121, session 127 only. S.C. Const. art. III, sec. 10: "The terms of office of the Senators and Representatives chosen at a general election shall begin on the Monday following such election." The general election was Tuesday 2026-11-03, so the term began Monday 2026-11-09 (the Legislature publishes no date of its own: its member pages list session 127 only). CA_0546'),
  ('98547689-f51e-44e4-8b42-8e72bb7f1576'::uuid, 'lower-122', 'STATE_LOWER', 'State House District 122', 'Representative', '71c2fceb-8444-4927-b7ed-01c42b15e04f'::uuid, '71486dd0-1208-4e3f-a0c7-9447de5165eb'::uuid, 'William "Bill" Hager', NULL, 'f90b07ec-d0de-5104-a633-60042f0bbac4'::uuid, 'Korey L. Williams', 'Korey', 'Williams', NULL, DATE '2026-11-09', 'day', 'elected', DATE '2026-11-08', 'term_expired',
   'South Carolina Legislature, House member list www.scstatehouse.gov/member.php?chamber=H (session 127, 2027-2028) and member page https://www.scstatehouse.gov/member.php?code=1940340676, read 2026-12-06: "Representative Korey L. Williams", District 122, session 127 only. S.C. Const. art. III, sec. 10: "The terms of office of the Senators and Representatives chosen at a general election shall begin on the Monday following such election." The general election was Tuesday 2026-11-03, so the term began Monday 2026-11-09 (the Legislature publishes no date of its own: its member pages list session 127 only). CA_0546'),
  ('e1288aa2-0f6a-4ed5-a110-c7aeaa861b07'::uuid, 'upper-15', 'STATE_UPPER', 'State Senate District 15', 'Senator', '696b0fd0-c0d3-4752-8ddd-0d06380c835a'::uuid, '4c07dfea-0219-410e-a1f8-baf079c012d4'::uuid, 'Wes Climer', NULL, '8b253307-7d21-5a64-8660-ebf104ed0d95'::uuid, 'James Burns', 'James', 'Burns', '9e65a60c-4016-44f5-a830-c8562f08a7ac'::uuid, DATE '2026-11-04', 'month', 'elected', DATE '2026-11-03', 'resigned',
   'South Carolina Legislature, Senate member list www.scstatehouse.gov/member.php?chamber=S (session 127, 2027-2028) and member page https://www.scstatehouse.gov/member.php?code=0230113610, read 2026-12-06: "Senator James Burns", District 15, York County, session 127 only. Elected 2026-11-03 at a special election for the rest of Wes Climer''s term (to 2028); Climer resigned effective 2026-11-03 under S.C. Code sec. 8-1-145 (irrevocable resignation on a future date), and sec. 8-1-145(C) bars the successor from taking office "until the vacancy actually occurs". The day he took office is not published: term_start is the first day the law allows, at month precision. CA_0546');

CREATE TEMP TABLE _ca_0546_drift ON COMMIT DROP AS
SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged
  FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;

-- P1-P5: the world is what the header says, before anything is written.
DO $$
DECLARE n int; bad text;
BEGIN
  SELECT count(*) INTO n FROM _ca_0546_plan;
  IF n <> 18 THEN RAISE EXCEPTION 'CA_0546 P1: plan has % rows, expected 18', n; END IF;

  -- P1: every pinned office is the seat the plan names, and none is flagged vacant.
  SELECT count(*) INTO n
    FROM _ca_0546_plan pl
    JOIN essentials.offices o ON o.id = pl.office_id AND upper(o.representing_state) = 'SC' AND o.title = pl.title
         AND NOT o.is_vacant AND o.vacant_since IS NULL
    JOIN essentials.districts dd ON dd.id = o.district_id AND dd.district_type = pl.district_type AND dd.label = pl.label;
  IF n <> 18 THEN RAISE EXCEPTION 'CA_0546 P1: only % of 18 offices are the unflagged SC seats the plan names', n; END IF;

  -- P2: each outgoing term is open, held by the outgoing member, with the start the header records, and is the
  -- office's only term.
  SELECT count(*) INTO n FROM _ca_0546_plan pl JOIN essentials.office_terms ot ON ot.id = pl.old_term_id
   WHERE ot.office_id = pl.office_id AND ot.politician_id = pl.old_pid AND ot.term_end IS NULL AND ot.how_ended IS NULL
     AND ot.term_start IS NOT DISTINCT FROM pl.old_start
     AND (SELECT count(*) FROM essentials.office_terms o2t WHERE o2t.office_id = pl.office_id) = 1;
  IF n <> 18 THEN
    SELECT string_agg(pl.seat || ' ' || pl.old_name, ', ') INTO bad FROM _ca_0546_plan pl
     WHERE NOT EXISTS (SELECT 1 FROM essentials.office_terms ot WHERE ot.id = pl.old_term_id AND ot.office_id = pl.office_id
                         AND ot.politician_id = pl.old_pid AND ot.term_end IS NULL AND ot.term_start IS NOT DISTINCT FROM pl.old_start);
    RAISE EXCEPTION 'CA_0546 P2: only % of 18 outgoing terms match the header (seat, member, open, start; or another term on the office): %', n, coalesce(bad, '(each term matches; another term exists on its office)');
  END IF;

  -- P3: new people are new: uuid unused, and no active namesake on the guard's key, except the one the plan names
  -- (Senate 15 James Burns / our House 17 James Mikell "Mike" Burns), which must be that row, still holding House 17.
  SELECT count(*) INTO n FROM _ca_0546_plan pl
   WHERE NOT EXISTS (SELECT 1 FROM essentials.politicians p WHERE p.id = pl.new_pid)
     AND NOT EXISTS (SELECT 1 FROM essentials.politicians p WHERE p.is_active
                       AND lower(btrim(p.first_name)) = lower(pl.new_first) AND lower(btrim(p.last_name)) = lower(pl.new_last)
                       AND p.id IS DISTINCT FROM pl.namesake_ok);
  IF n <> 18 THEN RAISE EXCEPTION 'CA_0546 P3: only % of 18 new people are unused uuids with no unplanned active namesake', n; END IF;
  SELECT count(*) INTO n FROM _ca_0546_plan pl JOIN essentials.politicians p ON p.id = pl.namesake_ok
    JOIN essentials.office_current_holder och ON och.politician_id = p.id
    JOIN essentials.offices o ON o.id = och.office_id JOIN essentials.districts dd ON dd.id = o.district_id
   WHERE p.is_active AND lower(btrim(p.first_name)) = lower(pl.new_first) AND lower(btrim(p.last_name)) = lower(pl.new_last)
     AND upper(o.representing_state) = 'SC' AND dd.district_type = 'STATE_LOWER' AND dd.label = 'State House District 17';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0546 P3: the Senate 15 namesake is not the active James Burns holding House 17 (% rows)', n; END IF;

  -- P4: before, both chambers are fully held.
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'SC' AND dd.district_type = 'STATE_UPPER' AND och.politician_id IS NOT NULL;
  IF n <> 46 THEN RAISE EXCEPTION 'CA_0546 P4: SC Senate has % held seats before, expected 46', n; END IF;
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'SC' AND dd.district_type = 'STATE_LOWER' AND och.politician_id IS NOT NULL;
  IF n <> 124 THEN RAISE EXCEPTION 'CA_0546 P4: SC House has % held seats before, expected 124', n; END IF;

  -- P5: House 14 is CA_0544's seating (Rankin closed 2026-11-08, Shealy from 2026-11-09, two terms), and not in the plan.
  SELECT count(*) INTO n FROM essentials.office_current_holder och
   WHERE och.office_id = '8814e962-52cc-4d47-b6c0-3f2875469b4f'::uuid AND och.politician_id = '0dab6e97-d3e5-4214-b1a3-0606a14b1bb9'::uuid AND och.term_start = DATE '2026-11-09'
     AND (SELECT count(*) FROM essentials.office_terms ot WHERE ot.office_id = '8814e962-52cc-4d47-b6c0-3f2875469b4f'::uuid) = 2
     AND EXISTS (SELECT 1 FROM essentials.office_terms ot WHERE ot.id = '9d09343b-8476-4795-b676-ef2a5aeae8f5'::uuid
                   AND ot.office_id = '8814e962-52cc-4d47-b6c0-3f2875469b4f'::uuid AND ot.term_end = DATE '2026-11-08');
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0546 P5: House 14 is not the CA_0544 seating the header describes (% rows)', n; END IF;
  IF EXISTS (SELECT 1 FROM _ca_0546_plan WHERE office_id = '8814e962-52cc-4d47-b6c0-3f2875469b4f'::uuid) THEN RAISE EXCEPTION 'CA_0546 P5: House 14 is in the plan'; END IF;
END $$;

-- Everyone whose office_terms this file writes: the outgoing and the incoming members.
CREATE TEMP TABLE _ca_0546_people ON COMMIT DROP AS
SELECT old_pid AS politician_id FROM _ca_0546_plan UNION SELECT new_pid FROM _ca_0546_plan;

-- @incumbency-decision: gated — closes 17 outgoing SC House terms on 2026-11-08 and Climer's Senate term on 2026-11-03 (so each still covers the 2026-11-03 races) and opens 18 terms from 2026-11-09 (Senate 15: 2026-11-04); the guard checks no race row in scope changes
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
   AND rc.politician_id IN (SELECT politician_id FROM _ca_0546_people);

INSERT INTO essentials.politicians (id, full_name, first_name, last_name, is_active, source, data_source)
SELECT new_pid, new_full, new_first, new_last, true, src, 'manual' FROM _ca_0546_plan WHERE namesake_ok IS NULL ORDER BY seat;

-- Senate 15 only: a different person from our sitting House 17 namesake (see header). The guard is off for this one statement.
SET LOCAL essentials.allow_duplicate_name = 'on';
INSERT INTO essentials.politicians (id, full_name, first_name, last_name, is_active, source, data_source)
SELECT new_pid, new_full, new_first, new_last, true, src, 'manual' FROM _ca_0546_plan WHERE namesake_ok IS NOT NULL;
SET LOCAL essentials.allow_duplicate_name = 'off';

-- seat_officeholder closes each outgoing term the day before the new one starts (2026-11-08; Senate 15: 2026-11-03),
-- with the planned how_ended. No seat sat empty between the two, so the helper's close is the right one.
SELECT pl.seat, essentials.seat_officeholder(pl.office_id, pl.new_pid, pl.term_start, pl.src, pl.how_started, pl.start_precision, pl.how_ended)
  FROM _ca_0546_plan pl ORDER BY pl.seat;

-- seat_officeholder writes nothing to the row it closes: mark it, so the closure is recoverable by slot.
UPDATE essentials.office_terms ot
   SET source = coalesce(ot.source, '') || ' | closed CA_0546: term ended ' || pl.close_on || ' (' || pl.how_ended || '); '
                || pl.new_full || ' holds the seat from ' || pl.term_start || ' (' || pl.how_started || ')'
  FROM _ca_0546_plan pl
 WHERE ot.id = pl.old_term_id AND coalesce(ot.source, '') NOT LIKE '%| closed CA_0546: term ended%';

DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM _ca_0546_people;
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
  SELECT count(*) INTO n FROM _ca_0546_plan pl
   WHERE (SELECT array_agg(och.politician_id) FROM essentials.office_current_holder och WHERE och.office_id = pl.office_id) = ARRAY[pl.new_pid]
     AND (SELECT och.term_start FROM essentials.office_current_holder och WHERE och.office_id = pl.office_id) = pl.term_start;
  IF n <> 18 THEN
    SELECT string_agg(pl.seat, ', ') INTO bad FROM _ca_0546_plan pl
     WHERE (SELECT array_agg(och.politician_id) FROM essentials.office_current_holder och WHERE och.office_id = pl.office_id) IS DISTINCT FROM ARRAY[pl.new_pid];
    RAISE EXCEPTION 'CA_0546 V1: only % of 18 offices name their incoming member from the planned day (wrong: %)', n, bad;
  END IF;

  -- V2: every outgoing term ends on its planned day with its planned how_ended and the slot in its source.
  SELECT count(*) INTO n FROM _ca_0546_plan pl JOIN essentials.office_terms ot ON ot.id = pl.old_term_id
   WHERE ot.term_end = pl.close_on AND ot.how_ended = pl.how_ended AND ot.source LIKE '%| closed CA_0546: term ended%';
  IF n <> 18 THEN RAISE EXCEPTION 'CA_0546 V2: only % of 18 outgoing terms end on their planned day with their planned reason', n; END IF;

  -- V3: exactly 18 terms carry the plan source, each with the planned start, precision and how_started; each office
  -- holds exactly two terms (outgoing, incoming).
  SELECT count(*) INTO n FROM essentials.office_terms ot JOIN _ca_0546_plan pl ON pl.office_id = ot.office_id
   WHERE ot.source = pl.src AND ot.politician_id = pl.new_pid AND ot.term_start = pl.term_start
     AND ot.how_started = pl.how_started AND ot.term_end IS NULL AND ot.start_precision = pl.start_precision
     AND (SELECT count(*) FROM essentials.office_terms o2t WHERE o2t.office_id = pl.office_id) = 2;
  IF n <> 18 THEN RAISE EXCEPTION 'CA_0546 V3: % new terms match the plan, expected 18', n; END IF;

  -- V4: both chambers whole after, and nobody holds two seats in them.
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'SC' AND dd.district_type IN ('STATE_UPPER', 'STATE_LOWER') AND och.politician_id IS NOT NULL;
  IF n <> 170 THEN RAISE EXCEPTION 'CA_0546 V4: SC Legislature has % held seats after, expected 170', n; END IF;
  SELECT count(DISTINCT och.politician_id) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'SC' AND dd.district_type IN ('STATE_UPPER', 'STATE_LOWER');
  IF n <> 170 THEN RAISE EXCEPTION 'CA_0546 V4: % distinct people hold the 170 SC seats: someone holds two', n; END IF;

  -- V5: no outgoing member still holds any current seat.
  SELECT count(*) INTO n FROM _ca_0546_plan pl JOIN essentials.office_current_holder och ON och.politician_id = pl.old_pid;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0546 V5: % outgoing members still hold a current seat', n; END IF;

  -- V6: drift unchanged in all three parts; no plan office flagged vacant.
  SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged INTO dr
    FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;
  SELECT * INTO b FROM _ca_0546_drift;
  IF dr.unflagged <> b.unflagged OR dr.flagged <> b.flagged OR dr.total <> b.total THEN
    RAISE EXCEPTION 'CA_0546 V6: drift % / % / % -> % / % / % (expected unchanged)', b.total, b.flagged, b.unflagged, dr.total, dr.flagged, dr.unflagged;
  END IF;
  SELECT count(*) INTO n FROM essentials.offices WHERE id IN (SELECT office_id FROM _ca_0546_plan) AND (is_vacant OR vacant_since IS NOT NULL);
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0546 V6: % plan offices flagged vacant', n; END IF;

  -- V7: 18 new people exist, active, named as planned.
  SELECT count(*) INTO n FROM _ca_0546_plan pl JOIN essentials.politicians p ON p.id = pl.new_pid
   WHERE p.is_active AND p.full_name = pl.new_full AND p.first_name = pl.new_first AND p.last_name = pl.new_last;
  IF n <> 18 THEN RAISE EXCEPTION 'CA_0546 V7: % of 18 new people exist as planned', n; END IF;

  -- V8: House 14 is still exactly CA_0544's seating, and the House 17 namesake still holds House 17 alone.
  SELECT count(*) INTO n FROM essentials.office_current_holder och
   WHERE och.office_id = '8814e962-52cc-4d47-b6c0-3f2875469b4f'::uuid AND och.politician_id = '0dab6e97-d3e5-4214-b1a3-0606a14b1bb9'::uuid AND och.term_start = DATE '2026-11-09'
     AND (SELECT count(*) FROM essentials.office_terms ot WHERE ot.office_id = '8814e962-52cc-4d47-b6c0-3f2875469b4f'::uuid) = 2
     AND EXISTS (SELECT 1 FROM essentials.office_terms ot WHERE ot.id = '9d09343b-8476-4795-b676-ef2a5aeae8f5'::uuid
                   AND ot.office_id = '8814e962-52cc-4d47-b6c0-3f2875469b4f'::uuid AND ot.term_end = DATE '2026-11-08');
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0546 V8: House 14 is no longer the CA_0544 seating'; END IF;
  SELECT count(*) INTO n FROM _ca_0546_plan pl JOIN essentials.office_current_holder och ON och.politician_id = pl.namesake_ok
    JOIN essentials.offices o ON o.id = och.office_id JOIN essentials.districts dd ON dd.id = o.district_id
   WHERE dd.label = 'State House District 17' AND upper(o.representing_state) = 'SC'
     AND (SELECT count(*) FROM essentials.office_current_holder c2 WHERE c2.politician_id = pl.namesake_ok) = 1;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0546 V8: the House 17 namesake no longer holds exactly House 17 (% rows)', n; END IF;

  RAISE NOTICE 'CA_0546: 18 SC seats re-seated (17 House, 1 Senate; 18 new people); Senate 46 + House 124 held; drift unchanged at % / % / %', dr.total, dr.flagged, dr.unflagged;
END $$;

COMMIT;
