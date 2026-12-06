-- CA_0540 — Florida: re-seat the 48 legislative seats our seating still shows held by members who left at the
-- 2026-11-03 general election, and seat the 4 House seats we show empty.
--
-- Task 2.9 of the bill-history build-out (.planning/todos/2026-12-05-bill-history-26-p2-9-reseat-stale-legislators.md).
-- The 2.2 service-history check (CA_0503, batch 4) found 48 Florida members OFF-ROSTER and 4 House seats empty in our
-- data while the Legislature lists a member. All 52 seats are fixed here. Senate 39 is vacant at the Legislature too,
-- and we already show it vacant; this file leaves it as it is (see below).
--
-- WHY THE DATES ARE 2026-11-03 (LAST DAY) AND 2026-11-04 (FIRST DAY)
--   Fla. Const. art. III, sec. 15(d): "Members of the legislature shall take office upon election." (read 2026-12-06,
--   www.flsenate.gov/Laws/Constitution). The general election was 2026-11-03.
--   The Legislature's own records date the change the same way in every term: the House's 2024-2026 roster
--   (LegislativeTermId=91) ends each member's service on 11/03/26 and the 2026-2028 roster (LegislativeTermId=92) starts
--   all 120 members on 11/04/26 (2022: 11/09/22; 2024: 11/06/24, each the day after election day). The Senate's
--   2024-2026 list ends Ed Hooper "Resigned 11/3/2026" and the Minority Leader's role on 11/3/2026. We already use this
--   convention: 19 open FL terms start 2024-11-06. So each outgoing term ends 2026-11-03 and each new term starts
--   2026-11-04, the Legislature's own dates.
--
-- WHO SITS — SOURCES, READ 2026-12-06
--   House: the 2026 - 2028 roster, www.flhouse.gov/Sections/Representatives/representatives.aspx?LegislativeTermId=92
--   ("2026 - 2028 ( Speaker Garrison )", 120 cards, districts 1-120, every member "11/04/26 - 11/07/28"), and each
--   member's details.aspx page. Senate: www.flsenate.gov/Senators/2026-2028 (40 rows; District 39 "Vacant") and each
--   senator's /Senators/2026-2028/S<d> page. Read by pages_fl in backend/scripts/legislative-service-check-years.py
--   (fresh cache, 2026-12-06) and compared with our holder of every seat, by surname AND given name (with nicknames):
--   106 agree, 48 name another person, 4 House seats are empty on our side, Senate 39 is vacant on both. The 48 are
--   exactly the batch-4 OFF-ROSTER list, seat for seat. Every outgoing House member's last term-91 entry ends 11/03/26
--   (none left early; Holley H51 and Gregory H87 arrived by special election 2026-03-24). Three pairs share a given
--   name and differ in surname (H35 Booth/Gray, H60 Cross/Polega-Quigley, H102 Gottlieb/Friend): each incoming member
--   carries a new House MemberId (5093, 5107, 5099) that is in no earlier roster, so none is a renamed member.
--
-- CHAMBER-MOVERS: PROVED FROM THE LEGISLATURE'S OWN RECORDS, NOT THE NAME
--   Four new senators are our sitting House members. We reuse their rows; the outgoing House term closes when its
--   successor is seated (House seats are seated before Senate seats below). For each:
--     * our row holds the House seat, and the House roster for 2024-2026 lists that seat's member under one MemberId,
--       serving to 11/03/26; that MemberId is not in the 2026-2028 House;
--     * the MemberId's service across the House rosters spans exactly the years the senator's own Senate page prints
--       under "Legislative Service" ("House of Representatives, <years>");
--     * the House photo (FileStores/Web/Imaging/Member/<MemberId>.jpg) and the Senate photo show the same person
--       (opened and compared by eye), and the biographies agree where both print one (Buchanan: spouse Lea, children
--       Lexington, Caroline, Jesse; Melo: born Naples, real-estate broker; Gantt: Miami attorney, University of Florida).
--   S16 Fentrice Driskell  = our H67 row c1e25722-c32b-4e01-a158-d3ac78533deb; House MemberId 4745 (2018-2026); Senate photo 5638
--   S22 James Buchanan     = our H74 row 54684c30-9330-493f-af1a-57b993d5b5e9; House MemberId 4731 (2018-2026); Senate photo 5632
--   S28 Lauren Uhlich Melo = our H82 row c831c480-8a74-491b-9a30-0342c84f1d8e; House MemberId 4784 (2020-2026); Senate photo 5634
--   S34 Ashley Viola Gantt = our H109 row 8da5c265-03bd-491d-8587-14b831425747; House MemberId 4897 (2022-2026); Senate photo 5636
--   Their names on our rows are left as they are.
--
-- SENATE 21: ED HOOPER RESIGNED 11/3/2026; CHRIS NOCCO
--   Senate 21 (odd district) was not on the regular 2026 ballot. The Senate's 2024-2026 list shows Hooper "Resigned
--   11/3/2026"; the 2026-2028 S21 page names Chris Nocco, "Elected to the Senate in 2026", for the rest of the term.
--   Hooper's term closes 2026-11-03 with how_ended 'resigned'; every other outgoing term closes 'term_expired'.
--
-- THE 4 EMPTY HOUSE SEATS (fill rows: no outgoing term)
--   We hold no term on these offices; each is flagged vacant from the day after its member's resignation, which the
--   House's 2024-2026 roster dates: H55 Kevin M. Steele resigned 08/05/26; H78 Jenna Persons-Mulicka 05/20/26; H113
--   Vicki L. Lopez 11/18/25; H116 Daniel Perez 08/21/26. Each new member starts 11/04/26 like every other (no special
--   election filled them earlier). The outgoing members' own terms are history and are not written here. Drift: total
--   and flagged each fall by 4; UNFLAGGED is unchanged.
--
-- SENATE 39 STAYS VACANT (NOT CHANGED HERE)
--   Bryan Avila resigned 2026-08-25 (Senate 2024-2026 list: "Resigned 8/25/2026"). The 2026-2028 list and the S39 page
--   say "Vacant". Second source: CBS Miami, "DeSantis sets date for Florida Senate District 39 special election..."
--   (cbsnews.com/miami/news/florida-gov-ron-desantis-special-election-distric-39-bryan-avila/, read 2026-12-06): "The
--   seat has been vacant since Aug. 25"; special primary Jan. 26, special general April 6, 2027. We already show it
--   vacant from 2026-08-26 with no term; gate P5/V8 checks it stays exactly so.
--
-- THE SEATS (office -> outgoing member -> incoming member)
--   lower-2    409a003e-33b6-4dbd-bfc0-b7ca49231b57  Robert Alexander "Alex" Andrade    -> Jon Fay
--   lower-6    76166e13-5a4e-4a0f-b773-22554a1b7f24  Philip Wayne "Griff" Griffitts, Jr -> Tricia E. Berry
--   lower-10   c9ac6f09-e707-4a15-b887-6e19a3f4ec64  Robert Charles "Chuck" Brannan, II -> Marshall Rawson
--   lower-12   ae5fb533-316d-4b05-bae1-af09cca7b377  Wyman Duggan                       -> Terrance Freeman
--   lower-13   45e5a317-4edb-4564-8217-4d361210e927  Angela "Angie" Nixon               -> Audrey Gibson
--   lower-21   e1a49c8a-6d0e-44b4-b124-da5f4a63a8f1  Yvonne Hayes Hinson                -> Jacquelyn Randall
--   lower-22   a21ef5b3-c51b-4449-89ef-558ec6a8ff71  Chad Johnson                       -> Amy Trask
--   lower-31   59190e4b-cfea-46fa-9776-85c2fd24ccee  Tyler I. Sirois                    -> Matt Woodside
--   lower-33   23e93d9f-c4b3-46bf-8a7b-e26510695948  Monique Miller                     -> Dan McDow
--   lower-35   657eeea0-8b55-4f63-b333-997b09371ebf  Erika Booth                        -> Eric Gray
--   lower-36   2ff2ee02-0ef1-4d85-9ca7-328e6359efa8  Rachel Saunders Plakon             -> Darryl Block
--   lower-37   a17306e5-9577-404c-97e4-c51419c39097  Susan Plasencia                    -> Jane Aman
--   lower-38   15e401ed-aaa1-4470-9144-c74783c5981b  David Smith                        -> Nik Dean
--   lower-39   2847b9d1-d9ce-42d2-a820-68c8e3b7258a  Douglas Michael "Doug" Bankson     -> Jarod Fox
--   lower-42   0b17a1b4-9678-455d-8d3f-9dbe16e0106d  Anna V. Eskamani                   -> Felipe Sousa Lazaballet
--   lower-43   3c57b4ec-4dd5-46ec-802b-4ed14f734c78  Johanna López                      -> Samuel Vilchez Santiago
--   lower-47   b30f1df7-8ff7-49a5-ae35-932882c3e768  Paula A. Stark                     -> Anthony Nieves
--   lower-51   47c5c7fc-41e5-4e3f-81b7-fd72af1291ae  Hilary Holley                      -> Octavio Hernandez
--   lower-53   d9ce20ec-fd74-44d0-9d6f-da128d1b9e3d  Jeff Holcomb                       -> Brian Hawkins
--   lower-55   a31f94b2-b190-4168-af08-84773e2dbbd9  (empty since 2026-08-06)           -> Walter Price
--   lower-60   d60d5c9a-5f16-435d-8254-264b20762671  Lindsay Cross                      -> Lindsay Polega-Quigley
--   lower-62   c3d5aad5-e02f-4656-b154-faad9a9184bc  Michele K. Rayner                  -> Kyandra Darling
--   lower-63   d1cee7d9-5a78-420c-bba7-719c014e50f8  Dianne "Ms Dee" Hart-Lowman        -> Jacqueline Coffie-Leeks
--   lower-64   f578d932-90ca-4308-a6a9-e2d1a40ebe21  Susan L. Valdés                    -> Luis Salazar
--   lower-67   6ef3dfab-59e4-4424-a7a4-4e4c22f4eb80  Fentrice Driskell                  -> Luis Viera
--   lower-68   e86105df-82d6-4cd4-b6fb-44356c523b98  Lawrence McClure                   -> Ryan Gill
--   lower-69   9280add8-161b-4030-88d0-fdd593813a51  Daniel Antonio "Danny" Alvarez     -> Ashley Elizabeth Herrmann
--   lower-71   a31883ec-244e-47ba-adf7-9e4e851c0b5d  William Cloud "Will" Robinson, Jr. -> Jordan G. Varnadore
--   lower-74   d3b2755d-ed4b-46cf-8d52-30e7e50968dd  James Buchanan                     -> Nick Pachota
--   lower-78   3aed4d67-e142-4bea-9d36-cbc38c85f86e  (empty since 2026-05-21)           -> Susan Frantz
--   lower-82   d876340e-692e-4d49-8960-13c41cde5a25  Lauren Melo                        -> Liesa Priddy
--   lower-85   19cca48d-00fc-4d91-9806-4b12ce758dba  Tobin Rogers "Toby" Overdorf       -> Anthony Bonna
--   lower-87   a0f331ad-c908-4fcf-9695-2b037ef5158a  Emily Gregory                      -> Jon Maples
--   lower-93   43e022ac-77b0-416f-8c8d-b06bd45361d7  Anne Gerwig                        -> August Mangeney
--   lower-94   cc532698-dd19-4cf5-aea0-1bed673d10d7  Meg Weinberger                     -> Elizabeth Holmes
--   lower-100  75541a1c-c940-4734-984e-9b34f59f50f8  Chip LaMarca                       -> Michael Terence Ferguson
--   lower-101  97e6eeae-288e-405f-8a7c-29e6624635f8  Hillary Cassel                     -> Todd Delmay
--   lower-102  a36382b8-dc15-4aa3-bb2c-b0b16a917758  Michael "Mike" Gottlieb            -> Mike Friend
--   lower-106  5770d8cf-73e3-42be-ac4b-4b72ebaef5ef  Fabián Basabe                      -> Lucia Baez-Geller
--   lower-108  184c7c9e-b658-4131-8634-e5823fe66708  Dotie Joseph                       -> Daphne D. Campbell
--   lower-109  4114a66b-09a9-4a78-a494-e11f62daaa47  Ashley Viola Gantt                 -> James Bush III
--   lower-113  4e8f32ce-4af0-48bd-b1e7-4108bc4d6a50  (empty since 2025-11-19)           -> Gloria Romero Roses
--   lower-116  3576e61f-ba9d-4dab-bf61-3660b1b57597  (empty since 2026-08-22)           -> Ashley Perez-Biliskov
--   upper-8    dba02f57-9924-4de0-ae4b-8e6cbf9e6496  Tom A. Wright                      -> Jake Johansson
--   upper-10   c602fe86-02e6-40fe-aa53-081880779a27  Jason Brodeur                      -> John Lowndes
--   upper-16   db5d8d71-d983-4be6-bb3c-a5be710ac8c3  Darryl Ervin Rouson                -> Fentrice Driskell  [mover, from lower-67]
--   upper-21   0a9541e4-d340-4f23-9d03-90f684d303ba  Ed Hooper                          -> Chris Nocco
--   upper-22   a589d967-d274-4a7c-8cd2-fa9f1d02f6e4  Joe Gruters                        -> James Buchanan  [mover, from lower-74]
--   upper-26   ed3ef07e-a4d2-44f3-9c3e-4bc78722803c  Lori Berman                        -> David Silvers
--   upper-28   29840f77-ce32-4505-8f92-0f45655495be  Kathleen Passidomo                 -> Lauren Uhlich Melo  [mover, from lower-82]
--   upper-30   9cc8c720-b6e5-4d73-a06f-a177a16ca884  Tina Scott Polsky                  -> Lauren Book
--   upper-34   3cee0cda-6810-44d1-81a0-13ba130cfa25  Shevrin D. "Shev" Jones            -> Ashley Viola Gantt  [mover, from lower-109]
--
-- PEOPLE
--   48 new politician rows and 4 reused rows (the movers). No incoming first+last name is on any other row,
--   active or not (checked 2026-12-06 on the guard's key and on a looser prefix match; the movers are the only hits,
--   which is that search's positive control). Three are returning former members we never held: Audrey Gibson (H13;
--   House MemberId 4263, 1998-2006), Daphne D. Campbell (H108; 4522, 2010-2016), James Bush III (H109; 4011). Lauren
--   Book (S30) served in the Senate 2016-2024 (Senate id 5189) and is not in our data either. Names are stored as the
--   Legislature prints them ("Last, Given"), titles dropped ("Dr."), suffix kept in the full name (James Bush III).
--   ⚠ Open States still lists the pre-election members, so the new members have no Open States id yet; their
--   service rows are a follow-up 2.2 run (re-run FL 2.2 after this applies).
--   None of the 48 outgoing members holds any other current office in our data (checked; control: the same query
--   without the "other office" filter returns their 48 FL seats).
--
-- WHAT THIS FILE OVERWRITES
--   The 48 outgoing terms below, each read 2026-12-06 with term_end NULL and how_ended NULL. Each becomes term_end
--   2026-11-03, how_ended 'term_expired' (Hooper: 'resigned'), and gets " | closed CA_0540: ..." appended to its source,
--   so `source LIKE '%| closed CA_0540: term ended%'` finds every row this file closed.
--   lower-2    term dcee4eba-394b-4e6e-a0cd-c562f1cc4ca4  Robert Alexander "Alex" Andrade    term_start 2018-01-01 (year)
--   lower-6    term 22ab5d94-bc0e-4408-9be5-62267d23e0f3  Philip Wayne "Griff" Griffitts, Jr term_start 2022-01-01 (year)
--   lower-10   term f7472254-ecbb-4663-9a96-e5323cc489f5  Robert Charles "Chuck" Brannan, II term_start 2018-01-01 (year)
--   lower-12   term c0a96fe4-6fa2-4af2-8578-c336afbced2c  Wyman Duggan                       term_start 2018-01-01 (year)
--   lower-13   term c6c0d95f-458e-4a58-b594-37b62abc5d73  Angela "Angie" Nixon               term_start 2024-11-06 (day)
--   lower-21   term ad78fb1a-810e-430c-b76e-28f4000cc59b  Yvonne Hayes Hinson                term_start 2020-01-01 (year)
--   lower-22   term 788438e0-307e-45c4-810c-a549fc17eb73  Chad Johnson                       term_start 2024-01-01 (year)
--   lower-31   term 4767862d-7041-40db-a76f-032499b35cf3  Tyler I. Sirois                    term_start 2018-01-01 (year)
--   lower-33   term 25b2d3e5-69cf-475a-96f8-3852cbb5ef6f  Monique Miller                     term_start 2024-01-01 (year)
--   lower-35   term f425fe94-1553-4d06-a11e-e4e4d38ce4c4  Erika Booth                        term_start 2024-11-06 (day)
--   lower-36   term f13bc109-4836-4507-9cb1-bb5e8151661a  Rachel Saunders Plakon             term_start 2022-01-01 (year)
--   lower-37   term 8d4139c2-ee99-44eb-b11f-1b2b73880cd9  Susan Plasencia                    term_start 2022-01-01 (year)
--   lower-38   term 9f8ef6f8-64d9-4882-9410-7142cc902a87  David Smith                        term_start 2018-01-01 (year)
--   lower-39   term 92039f5c-6bb7-441b-b54e-3350cc0597c5  Douglas Michael "Doug" Bankson     term_start 2022-01-01 (year)
--   lower-42   term 7956b16e-8783-4828-bab4-55c430470f6c  Anna V. Eskamani                   term_start 2018-01-01 (year)
--   lower-43   term 687ef720-45bc-4a9b-a00f-faba4826e12e  Johanna López                      term_start 2022-01-01 (year)
--   lower-47   term 93d6dd06-1578-4f1c-be57-2a4d5d5a16af  Paula A. Stark                     term_start 2022-01-01 (year)
--   lower-51   term baef4284-9be4-40fa-aeec-c75f67694a88  Hilary Holley                      term_start 2026-03-24 (day)
--   lower-53   term fdd6c622-f68c-499e-8ead-c5d483874509  Jeff Holcomb                       term_start 2022-01-01 (year)
--   lower-60   term 2a1b1062-5c7b-47e9-9414-755ead629b5a  Lindsay Cross                      term_start 2022-01-01 (year)
--   lower-62   term 2b92f032-015f-40be-8a41-4186d993336b  Michele K. Rayner                  term_start 2024-11-06 (day)
--   lower-63   term 2b166bf1-da1d-4e84-895b-bfa6b1b72a42  Dianne "Ms Dee" Hart-Lowman        term_start 2018-01-01 (year)
--   lower-64   term 1dd6c861-f5eb-406d-bc8e-9705e03c33e7  Susan L. Valdés                    term_start 2018-01-01 (year)
--   lower-67   term e4f044e0-c276-4461-b43a-5369e56f98a2  Fentrice Driskell                  term_start 2018-01-01 (year)
--   lower-68   term 6e6fc668-c5b6-474b-810c-5ddfba54b0d9  Lawrence McClure                   term_start 2017-12-19 (day)
--   lower-69   term 47a2f270-1851-40e8-90e5-b0b37cde4a76  Daniel Antonio "Danny" Alvarez     term_start 2022-01-01 (year)
--   lower-71   term 657eefe8-4180-4f87-b537-813bc7d1312c  William Cloud "Will" Robinson, Jr. term_start 2018-01-01 (year)
--   lower-74   term 458f8bc7-e551-4bf1-bad1-0349b8847284  James Buchanan                     term_start 2018-01-01 (year)
--   lower-82   term 955e3be8-52a8-4813-9ba6-f14abaf2ad47  Lauren Melo                        term_start 2020-01-01 (year)
--   lower-85   term 68d0c1b9-255b-4bc4-8331-00399dba5e52  Tobin Rogers "Toby" Overdorf       term_start 2018-01-01 (year)
--   lower-87   term a7942f2d-a431-4135-b971-e8973bae31df  Emily Gregory                      term_start 2026-03-24 (day)
--   lower-93   term fb5685c8-0fed-47c7-84eb-718f709d5acf  Anne Gerwig                        term_start 2024-11-06 (day)
--   lower-94   term b79139f3-f515-49ba-889a-c123591b4e2e  Meg Weinberger                     term_start 2024-11-06 (day)
--   lower-100  term 056befbb-c4cd-4e57-bda0-a59b629ea05a  Chip LaMarca                       term_start 2018-01-01 (year)
--   lower-101  term f135d9b0-c4eb-4df2-adc5-c2b8d600a168  Hillary Cassel                     term_start 2024-11-06 (day)
--   lower-102  term f48e87c2-c9d4-4ed2-aecf-d0bf3ddee978  Michael "Mike" Gottlieb            term_start 2018-01-01 (year)
--   lower-106  term c830f2c0-cbb9-4807-9651-586dde72b8cc  Fabián Basabe                      term_start 2022-01-01 (year)
--   lower-108  term f620bdc8-b7b6-41a2-a3ef-da9fa924fc68  Dotie Joseph                       term_start 2018-01-01 (year)
--   lower-109  term cd4e6cec-6e39-47fd-9efd-207bd981d066  Ashley Viola Gantt                 term_start 2024-11-06 (day)
--   upper-8    term 2105a75b-c901-40fe-9588-872bc98dadc3  Tom A. Wright                      term_start 2018-01-01 (year)
--   upper-10   term d75be949-651d-42c9-a7ff-5b523e4396a1  Jason Brodeur                      term_start 2020-01-01 (year)
--   upper-16   term 7e2c4ee4-b3c8-4506-a09e-f4ac076b96eb  Darryl Ervin Rouson                term_start 2016-01-01 (year)
--   upper-21   term 03260192-b791-4b0b-9a2b-241ab22258f4  Ed Hooper                          term_start 2018-01-01 (year)
--   upper-22   term d2ff3779-795b-40b5-a72f-19f1e8c962a0  Joe Gruters                        term_start 2018-01-01 (year)
--   upper-26   term c792d01b-6981-4f50-8897-0b2b9a908b77  Lori Berman                        term_start 2018-04-10 (day)
--   upper-28   term 96a6d2af-f405-46ba-81a3-1121ca8c1016  Kathleen Passidomo                 term_start 2016-01-01 (year)
--   upper-30   term 8ed54fce-d585-475a-a02e-a8f90f7ee0ac  Tina Scott Polsky                  term_start 2020-01-01 (year)
--   upper-34   term 0675aa1b-b5a0-4d20-b6c4-c6e1d97e38ae  Shevrin D. "Shev" Jones            term_start 2020-01-01 (year)
--   The 4 fill offices' rows:
--   lower-55   a31f94b2-b190-4168-af08-84773e2dbbd9  is_vacant true -> false, vacant_since 2026-08-06 -> NULL
--   lower-78   3aed4d67-e142-4bea-9d36-cbc38c85f86e  is_vacant true -> false, vacant_since 2026-05-21 -> NULL
--   lower-113  4e8f32ce-4af0-48bd-b1e7-4108bc4d6a50  is_vacant true -> false, vacant_since 2025-11-19 -> NULL
--   lower-116  3576e61f-ba9d-4dab-bf61-3660b1b57597  is_vacant true -> false, vacant_since 2026-08-22 -> NULL
--
-- CONTROLS
--   * The seat count after: Senate 39 held + S39 vacant, House 120 held; nobody in two seats.
--     Before: Senate 39 held, House 116 held.
--   * Three seats checked by hand on the Legislature's pages: H67 Luis Viera, S16 Fentrice Driskell (mover), H113
--     Gloria Romero Roses (fill).
--   * Drift (offices_missing_terms): unflagged unchanged; flagged and total down by 4.
--   * 19 controls, each a rolled-back dry run with one tamper, each failing on its own gate's message: P1, P2
--     (outgoing term; a fill seat's vacancy date), P3 (an unplanned namesake; a mover row swapped for another outgoing
--     member), P4 (a non-plan senator's term ended), P5 (a term on Senate 39), V1, V2 (Hooper's 'resigned'), V3, V4,
--     V5 (an outgoing member re-seated; a mover given a second seat), V6 (drift; vacancy flag), V7, V8 (a second term
--     on a fill seat; Senate 39's vacancy date), and the incumbency guard (its 1 race row's stored flag flipped after
--     the snapshot). Not reached on their own: P1's plan-row count, P4's House half (same shape as the Senate half),
--     and P5's "not in the plan" check (the plan table's office ids are fixed in this file).
--     A first V8 Senate 39 tamper (a closed term on S39) fired V6 instead, because it also took S39 off the
--     missing-terms list; the tamper was changed to the vacancy date alone.
--   * The incumbency guard's scope holds 1 race row: Shevrin D. "Shev" Jones, 2026-11-03 general, Congressional
--     District 24 (is_incumbent false). This file does not touch that seat; the guard checks the row stays as it was.

BEGIN;

CREATE TEMP TABLE _ca_0540_plan (
  office_id uuid PRIMARY KEY, seat text, district_type text, label text, title text,
  old_term_id uuid, old_pid uuid, old_name text, old_start date,
  new_pid uuid NOT NULL, new_full text, new_first text, new_last text,
  is_new boolean NOT NULL, mover_from text, is_fill boolean NOT NULL, fill_vacant_since date,
  term_start date NOT NULL, how_started text, close_on date, how_ended text, src text NOT NULL,
  CHECK (is_fill = (old_term_id IS NULL) AND is_fill = (close_on IS NULL) AND is_fill = (old_pid IS NULL)
         AND is_fill = (how_ended IS NULL) AND is_fill = (fill_vacant_since IS NOT NULL)),
  CHECK (is_new = (mover_from IS NULL))
) ON COMMIT DROP;
INSERT INTO _ca_0540_plan VALUES
  ('409a003e-33b6-4dbd-bfc0-b7ca49231b57'::uuid, 'lower-2', 'STATE_LOWER', 'State House District 2', 'Representative', 'dcee4eba-394b-4e6e-a0cd-c562f1cc4ca4'::uuid, '4695be3f-52c2-4483-9ca7-8b150e444802'::uuid, 'Robert Alexander "Alex" Andrade', DATE '2018-01-01', 'ccb5e1a1-b0b6-59c7-bae1-675fa8cc4968'::uuid, 'Jon Fay', 'Jon', 'Fay', true, NULL, false, NULL, DATE '2026-11-04', 'elected', DATE '2026-11-03', 'term_expired',
   'Florida House of Representatives, 2026 - 2028 roster (www.flhouse.gov/Sections/Representatives/representatives.aspx?LegislativeTermId=92) and member page details.aspx?MemberId=5076&LegislativeTermId=92, read 2026-12-06: "Fay, Jon", District 2, MemberId 5076, service "11/04/26 - 11/07/28". Fla. Const. art. III, sec. 15(d): "Members of the legislature shall take office upon election." The House dates the 2026-2028 term from 11/04/26 and ends the 2024-2026 term on 11/03/26. CA_0540'),
  ('76166e13-5a4e-4a0f-b773-22554a1b7f24'::uuid, 'lower-6', 'STATE_LOWER', 'State House District 6', 'Representative', '22ab5d94-bc0e-4408-9be5-62267d23e0f3'::uuid, '679e1990-8733-49a7-8524-96b438a509c4'::uuid, 'Philip Wayne "Griff" Griffitts, Jr.', DATE '2022-01-01', '05c131e2-2203-543a-a2c8-209798fa480c'::uuid, 'Tricia E. Berry', 'Tricia', 'Berry', true, NULL, false, NULL, DATE '2026-11-04', 'elected', DATE '2026-11-03', 'term_expired',
   'Florida House of Representatives, 2026 - 2028 roster (www.flhouse.gov/Sections/Representatives/representatives.aspx?LegislativeTermId=92) and member page details.aspx?MemberId=5081&LegislativeTermId=92, read 2026-12-06: "Berry, Tricia E.", District 6, MemberId 5081, service "11/04/26 - 11/07/28". Fla. Const. art. III, sec. 15(d): "Members of the legislature shall take office upon election." The House dates the 2026-2028 term from 11/04/26 and ends the 2024-2026 term on 11/03/26. CA_0540'),
  ('c9ac6f09-e707-4a15-b887-6e19a3f4ec64'::uuid, 'lower-10', 'STATE_LOWER', 'State House District 10', 'Representative', 'f7472254-ecbb-4663-9a96-e5323cc489f5'::uuid, 'b6112569-5c2a-47e4-9538-7e2f960e93db'::uuid, 'Robert Charles "Chuck" Brannan, III', DATE '2018-01-01', '8d700d83-3068-58c3-ba85-0a7fd9e76244'::uuid, 'Marshall Rawson', 'Marshall', 'Rawson', true, NULL, false, NULL, DATE '2026-11-04', 'elected', DATE '2026-11-03', 'term_expired',
   'Florida House of Representatives, 2026 - 2028 roster (www.flhouse.gov/Sections/Representatives/representatives.aspx?LegislativeTermId=92) and member page details.aspx?MemberId=5089&LegislativeTermId=92, read 2026-12-06: "Rawson, Marshall", District 10, MemberId 5089, service "11/04/26 - 11/07/28". Fla. Const. art. III, sec. 15(d): "Members of the legislature shall take office upon election." The House dates the 2026-2028 term from 11/04/26 and ends the 2024-2026 term on 11/03/26. CA_0540'),
  ('ae5fb533-316d-4b05-bae1-af09cca7b377'::uuid, 'lower-12', 'STATE_LOWER', 'State House District 12', 'Representative', 'c0a96fe4-6fa2-4af2-8578-c336afbced2c'::uuid, '2f00dc22-d140-4121-b2d6-10b20e13bcb4'::uuid, 'Wyman Duggan', DATE '2018-01-01', 'ef1346c1-1d9d-5ec9-9767-5057f397eed7'::uuid, 'Terrance Freeman', 'Terrance', 'Freeman', true, NULL, false, NULL, DATE '2026-11-04', 'elected', DATE '2026-11-03', 'term_expired',
   'Florida House of Representatives, 2026 - 2028 roster (www.flhouse.gov/Sections/Representatives/representatives.aspx?LegislativeTermId=92) and member page details.aspx?MemberId=5083&LegislativeTermId=92, read 2026-12-06: "Freeman, Terrance", District 12, MemberId 5083, service "11/04/26 - 11/07/28". Fla. Const. art. III, sec. 15(d): "Members of the legislature shall take office upon election." The House dates the 2026-2028 term from 11/04/26 and ends the 2024-2026 term on 11/03/26. CA_0540'),
  ('45e5a317-4edb-4564-8217-4d361210e927'::uuid, 'lower-13', 'STATE_LOWER', 'State House District 13', 'Representative', 'c6c0d95f-458e-4a58-b594-37b62abc5d73'::uuid, '27e67fa0-83e9-441c-8bfa-cef994b74eeb'::uuid, 'Angela "Angie" Nixon', DATE '2024-11-06', '0884556c-515d-5009-bbcc-49f733b16f10'::uuid, 'Audrey Gibson', 'Audrey', 'Gibson', true, NULL, false, NULL, DATE '2026-11-04', 'elected', DATE '2026-11-03', 'term_expired',
   'Florida House of Representatives, 2026 - 2028 roster (www.flhouse.gov/Sections/Representatives/representatives.aspx?LegislativeTermId=92) and member page details.aspx?MemberId=4263&LegislativeTermId=92, read 2026-12-06: "Gibson, Audrey", District 13, MemberId 4263, service "11/04/26 - 11/07/28". Fla. Const. art. III, sec. 15(d): "Members of the legislature shall take office upon election." The House dates the 2026-2028 term from 11/04/26 and ends the 2024-2026 term on 11/03/26. CA_0540'),
  ('e1a49c8a-6d0e-44b4-b124-da5f4a63a8f1'::uuid, 'lower-21', 'STATE_LOWER', 'State House District 21', 'Representative', 'ad78fb1a-810e-430c-b76e-28f4000cc59b'::uuid, '56f2cd8a-a3e5-40de-89df-24872eea9ba6'::uuid, 'Yvonne Hayes Hinson', DATE '2020-01-01', 'fcf536f5-3262-5495-ba6b-9f699babfcaa'::uuid, 'Jacquelyn Randall', 'Jacquelyn', 'Randall', true, NULL, false, NULL, DATE '2026-11-04', 'elected', DATE '2026-11-03', 'term_expired',
   'Florida House of Representatives, 2026 - 2028 roster (www.flhouse.gov/Sections/Representatives/representatives.aspx?LegislativeTermId=92) and member page details.aspx?MemberId=5088&LegislativeTermId=92, read 2026-12-06: "Randall, Jacquelyn", District 21, MemberId 5088, service "11/04/26 - 11/07/28". Fla. Const. art. III, sec. 15(d): "Members of the legislature shall take office upon election." The House dates the 2026-2028 term from 11/04/26 and ends the 2024-2026 term on 11/03/26. CA_0540'),
  ('a21ef5b3-c51b-4449-89ef-558ec6a8ff71'::uuid, 'lower-22', 'STATE_LOWER', 'State House District 22', 'Representative', '788438e0-307e-45c4-810c-a549fc17eb73'::uuid, 'a8bee347-1d60-4a5a-ab94-d8fdd9a4ed3b'::uuid, 'Chad Johnson', DATE '2024-01-01', '74640141-c654-579d-8ae0-6936c1a646d6'::uuid, 'Amy Trask', 'Amy', 'Trask', true, NULL, false, NULL, DATE '2026-11-04', 'elected', DATE '2026-11-03', 'term_expired',
   'Florida House of Representatives, 2026 - 2028 roster (www.flhouse.gov/Sections/Representatives/representatives.aspx?LegislativeTermId=92) and member page details.aspx?MemberId=5090&LegislativeTermId=92, read 2026-12-06: "Trask, Amy", District 22, MemberId 5090, service "11/04/26 - 11/07/28". Fla. Const. art. III, sec. 15(d): "Members of the legislature shall take office upon election." The House dates the 2026-2028 term from 11/04/26 and ends the 2024-2026 term on 11/03/26. CA_0540'),
  ('59190e4b-cfea-46fa-9776-85c2fd24ccee'::uuid, 'lower-31', 'STATE_LOWER', 'State House District 31', 'Representative', '4767862d-7041-40db-a76f-032499b35cf3'::uuid, '937bc5a2-b2d7-4a16-ba4b-543cf9fb0054'::uuid, 'Tyler I. Sirois', DATE '2018-01-01', 'aba06ffe-9e69-549d-8171-971d1037cfde'::uuid, 'Matt Woodside', 'Matt', 'Woodside', true, NULL, false, NULL, DATE '2026-11-04', 'elected', DATE '2026-11-03', 'term_expired',
   'Florida House of Representatives, 2026 - 2028 roster (www.flhouse.gov/Sections/Representatives/representatives.aspx?LegislativeTermId=92) and member page details.aspx?MemberId=5087&LegislativeTermId=92, read 2026-12-06: "Woodside, Matt", District 31, MemberId 5087, service "11/04/26 - 11/07/28". Fla. Const. art. III, sec. 15(d): "Members of the legislature shall take office upon election." The House dates the 2026-2028 term from 11/04/26 and ends the 2024-2026 term on 11/03/26. CA_0540'),
  ('23e93d9f-c4b3-46bf-8a7b-e26510695948'::uuid, 'lower-33', 'STATE_LOWER', 'State House District 33', 'Representative', '25b2d3e5-69cf-475a-96f8-3852cbb5ef6f'::uuid, '3c122e54-4d8c-4658-ae3e-b5a409eb6ad2'::uuid, 'Monique Miller', DATE '2024-01-01', 'b2e3445e-02eb-5b62-bc43-093aba6880e1'::uuid, 'Dan McDow', 'Dan', 'McDow', true, NULL, false, NULL, DATE '2026-11-04', 'elected', DATE '2026-11-03', 'term_expired',
   'Florida House of Representatives, 2026 - 2028 roster (www.flhouse.gov/Sections/Representatives/representatives.aspx?LegislativeTermId=92) and member page details.aspx?MemberId=5120&LegislativeTermId=92, read 2026-12-06: "McDow, Dan", District 33, MemberId 5120, service "11/04/26 - 11/07/28". Fla. Const. art. III, sec. 15(d): "Members of the legislature shall take office upon election." The House dates the 2026-2028 term from 11/04/26 and ends the 2024-2026 term on 11/03/26. CA_0540'),
  ('657eeea0-8b55-4f63-b333-997b09371ebf'::uuid, 'lower-35', 'STATE_LOWER', 'State House District 35', 'Representative', 'f425fe94-1553-4d06-a11e-e4e4d38ce4c4'::uuid, 'a588c2d3-dace-49f3-8487-d2ac32284468'::uuid, 'Erika Booth', DATE '2024-11-06', '592afe31-a188-5c33-9cfc-d61e6a6a6e01'::uuid, 'Eric Gray', 'Eric', 'Gray', true, NULL, false, NULL, DATE '2026-11-04', 'elected', DATE '2026-11-03', 'term_expired',
   'Florida House of Representatives, 2026 - 2028 roster (www.flhouse.gov/Sections/Representatives/representatives.aspx?LegislativeTermId=92) and member page details.aspx?MemberId=5093&LegislativeTermId=92, read 2026-12-06: "Gray, Eric", District 35, MemberId 5093, service "11/04/26 - 11/07/28". Fla. Const. art. III, sec. 15(d): "Members of the legislature shall take office upon election." The House dates the 2026-2028 term from 11/04/26 and ends the 2024-2026 term on 11/03/26. CA_0540'),
  ('2ff2ee02-0ef1-4d85-9ca7-328e6359efa8'::uuid, 'lower-36', 'STATE_LOWER', 'State House District 36', 'Representative', 'f13bc109-4836-4507-9cb1-bb5e8151661a'::uuid, '9cf797b4-6efc-4825-838e-dfb91839cd28'::uuid, 'Rachel Saunders Plakon', DATE '2022-01-01', '7934d817-4547-543b-b2c6-d64ea6802974'::uuid, 'Darryl Block', 'Darryl', 'Block', true, NULL, false, NULL, DATE '2026-11-04', 'elected', DATE '2026-11-03', 'term_expired',
   'Florida House of Representatives, 2026 - 2028 roster (www.flhouse.gov/Sections/Representatives/representatives.aspx?LegislativeTermId=92) and member page details.aspx?MemberId=5095&LegislativeTermId=92, read 2026-12-06: "Block, Darryl", District 36, MemberId 5095, service "11/04/26 - 11/07/28". Fla. Const. art. III, sec. 15(d): "Members of the legislature shall take office upon election." The House dates the 2026-2028 term from 11/04/26 and ends the 2024-2026 term on 11/03/26. CA_0540'),
  ('a17306e5-9577-404c-97e4-c51419c39097'::uuid, 'lower-37', 'STATE_LOWER', 'State House District 37', 'Representative', '8d4139c2-ee99-44eb-b11f-1b2b73880cd9'::uuid, '7d36930b-2ffe-403a-aa97-20f2a73db3db'::uuid, 'Susan Plasencia', DATE '2022-01-01', '24cf941d-964e-54d7-8cbf-a928faf2071f'::uuid, 'Jane Aman', 'Jane', 'Aman', true, NULL, false, NULL, DATE '2026-11-04', 'elected', DATE '2026-11-03', 'term_expired',
   'Florida House of Representatives, 2026 - 2028 roster (www.flhouse.gov/Sections/Representatives/representatives.aspx?LegislativeTermId=92) and member page details.aspx?MemberId=5097&LegislativeTermId=92, read 2026-12-06: "Aman, Dr. Jane", District 37, MemberId 5097, service "11/04/26 - 11/07/28". Fla. Const. art. III, sec. 15(d): "Members of the legislature shall take office upon election." The House dates the 2026-2028 term from 11/04/26 and ends the 2024-2026 term on 11/03/26. CA_0540'),
  ('15e401ed-aaa1-4470-9144-c74783c5981b'::uuid, 'lower-38', 'STATE_LOWER', 'State House District 38', 'Representative', '9f8ef6f8-64d9-4882-9410-7142cc902a87'::uuid, '09edb264-bc08-4947-bc58-487b72474dcb'::uuid, 'David Smith', DATE '2018-01-01', 'f6dabace-a344-53ba-a2d3-a5c3d9cf5f3c'::uuid, 'Nik Dean', 'Nik', 'Dean', true, NULL, false, NULL, DATE '2026-11-04', 'elected', DATE '2026-11-03', 'term_expired',
   'Florida House of Representatives, 2026 - 2028 roster (www.flhouse.gov/Sections/Representatives/representatives.aspx?LegislativeTermId=92) and member page details.aspx?MemberId=5104&LegislativeTermId=92, read 2026-12-06: "Dean, Nik", District 38, MemberId 5104, service "11/04/26 - 11/07/28". Fla. Const. art. III, sec. 15(d): "Members of the legislature shall take office upon election." The House dates the 2026-2028 term from 11/04/26 and ends the 2024-2026 term on 11/03/26. CA_0540'),
  ('2847b9d1-d9ce-42d2-a820-68c8e3b7258a'::uuid, 'lower-39', 'STATE_LOWER', 'State House District 39', 'Representative', '92039f5c-6bb7-441b-b54e-3350cc0597c5'::uuid, 'fd19a616-33c1-4029-8153-25678b34af6b'::uuid, 'Douglas Michael "Doug" Bankson', DATE '2022-01-01', 'f9c6cb5e-87a6-5c61-bc18-6fd9562184b1'::uuid, 'Jarod Fox', 'Jarod', 'Fox', true, NULL, false, NULL, DATE '2026-11-04', 'elected', DATE '2026-11-03', 'term_expired',
   'Florida House of Representatives, 2026 - 2028 roster (www.flhouse.gov/Sections/Representatives/representatives.aspx?LegislativeTermId=92) and member page details.aspx?MemberId=5106&LegislativeTermId=92, read 2026-12-06: "Fox, Jarod", District 39, MemberId 5106, service "11/04/26 - 11/07/28". Fla. Const. art. III, sec. 15(d): "Members of the legislature shall take office upon election." The House dates the 2026-2028 term from 11/04/26 and ends the 2024-2026 term on 11/03/26. CA_0540'),
  ('0b17a1b4-9678-455d-8d3f-9dbe16e0106d'::uuid, 'lower-42', 'STATE_LOWER', 'State House District 42', 'Representative', '7956b16e-8783-4828-bab4-55c430470f6c'::uuid, '24293096-f120-4914-ab83-d6670ad3efcd'::uuid, 'Anna V. Eskamani', DATE '2018-01-01', '5c606d45-84fd-5d61-a5fb-4d49f577d17d'::uuid, 'Felipe Sousa Lazaballet', 'Felipe', 'Sousa Lazaballet', true, NULL, false, NULL, DATE '2026-11-04', 'elected', DATE '2026-11-03', 'term_expired',
   'Florida House of Representatives, 2026 - 2028 roster (www.flhouse.gov/Sections/Representatives/representatives.aspx?LegislativeTermId=92) and member page details.aspx?MemberId=5119&LegislativeTermId=92, read 2026-12-06: "Sousa Lazaballet, Felipe", District 42, MemberId 5119, service "11/04/26 - 11/07/28". Fla. Const. art. III, sec. 15(d): "Members of the legislature shall take office upon election." The House dates the 2026-2028 term from 11/04/26 and ends the 2024-2026 term on 11/03/26. CA_0540'),
  ('3c57b4ec-4dd5-46ec-802b-4ed14f734c78'::uuid, 'lower-43', 'STATE_LOWER', 'State House District 43', 'Representative', '687ef720-45bc-4a9b-a00f-faba4826e12e'::uuid, '03e7ab40-a2d6-42c0-a888-a8df7f8e9b1e'::uuid, 'Johanna López', DATE '2022-01-01', '9e113606-c5ba-53b4-ae5b-12cbb12d5bac'::uuid, 'Samuel Vilchez Santiago', 'Samuel', 'Vilchez Santiago', true, NULL, false, NULL, DATE '2026-11-04', 'elected', DATE '2026-11-03', 'term_expired',
   'Florida House of Representatives, 2026 - 2028 roster (www.flhouse.gov/Sections/Representatives/representatives.aspx?LegislativeTermId=92) and member page details.aspx?MemberId=5109&LegislativeTermId=92, read 2026-12-06: "Vilchez Santiago, Samuel", District 43, MemberId 5109, service "11/04/26 - 11/07/28". Fla. Const. art. III, sec. 15(d): "Members of the legislature shall take office upon election." The House dates the 2026-2028 term from 11/04/26 and ends the 2024-2026 term on 11/03/26. CA_0540'),
  ('b30f1df7-8ff7-49a5-ae35-932882c3e768'::uuid, 'lower-47', 'STATE_LOWER', 'State House District 47', 'Representative', '93d6dd06-1578-4f1c-be57-2a4d5d5a16af'::uuid, '13274ce4-cdef-425a-bee7-ae38696d3357'::uuid, 'Paula A. Stark', DATE '2022-01-01', 'd58769f1-c6ac-5e63-ba4c-5c8f9b926fa5'::uuid, 'Anthony Nieves', 'Anthony', 'Nieves', true, NULL, false, NULL, DATE '2026-11-04', 'elected', DATE '2026-11-03', 'term_expired',
   'Florida House of Representatives, 2026 - 2028 roster (www.flhouse.gov/Sections/Representatives/representatives.aspx?LegislativeTermId=92) and member page details.aspx?MemberId=5085&LegislativeTermId=92, read 2026-12-06: "Nieves, Anthony", District 47, MemberId 5085, service "11/04/26 - 11/07/28". Fla. Const. art. III, sec. 15(d): "Members of the legislature shall take office upon election." The House dates the 2026-2028 term from 11/04/26 and ends the 2024-2026 term on 11/03/26. CA_0540'),
  ('47c5c7fc-41e5-4e3f-81b7-fd72af1291ae'::uuid, 'lower-51', 'STATE_LOWER', 'State House District 51', 'Representative', 'baef4284-9be4-40fa-aeec-c75f67694a88'::uuid, 'c405be6d-a612-4c4c-aea7-eab38d7f6904'::uuid, 'Hilary Holley', DATE '2026-03-24', '76c17f87-37d4-543e-9457-59d1b8829418'::uuid, 'Octavio Hernandez', 'Octavio', 'Hernandez', true, NULL, false, NULL, DATE '2026-11-04', 'elected', DATE '2026-11-03', 'term_expired',
   'Florida House of Representatives, 2026 - 2028 roster (www.flhouse.gov/Sections/Representatives/representatives.aspx?LegislativeTermId=92) and member page details.aspx?MemberId=5110&LegislativeTermId=92, read 2026-12-06: "Hernandez, Octavio", District 51, MemberId 5110, service "11/04/26 - 11/07/28". Fla. Const. art. III, sec. 15(d): "Members of the legislature shall take office upon election." The House dates the 2026-2028 term from 11/04/26 and ends the 2024-2026 term on 11/03/26. CA_0540'),
  ('d9ce20ec-fd74-44d0-9d6f-da128d1b9e3d'::uuid, 'lower-53', 'STATE_LOWER', 'State House District 53', 'Representative', 'fdd6c622-f68c-499e-8ead-c5d483874509'::uuid, 'bbc6796c-09f3-47dd-b0d6-28e107155ce1'::uuid, 'Jeff Holcomb', DATE '2022-01-01', '511a2e86-200d-54c3-877a-6a5b441f2a8f'::uuid, 'Brian Hawkins', 'Brian', 'Hawkins', true, NULL, false, NULL, DATE '2026-11-04', 'elected', DATE '2026-11-03', 'term_expired',
   'Florida House of Representatives, 2026 - 2028 roster (www.flhouse.gov/Sections/Representatives/representatives.aspx?LegislativeTermId=92) and member page details.aspx?MemberId=5108&LegislativeTermId=92, read 2026-12-06: "Hawkins, Brian", District 53, MemberId 5108, service "11/04/26 - 11/07/28". Fla. Const. art. III, sec. 15(d): "Members of the legislature shall take office upon election." The House dates the 2026-2028 term from 11/04/26 and ends the 2024-2026 term on 11/03/26. CA_0540'),
  ('a31f94b2-b190-4168-af08-84773e2dbbd9'::uuid, 'lower-55', 'STATE_LOWER', 'State House District 55', 'Representative', NULL, NULL, NULL, NULL, 'fb9f36e7-cbf1-5b05-a4e2-d758937647e8'::uuid, 'Walter Price', 'Walter', 'Price', true, NULL, true, DATE '2026-08-06', DATE '2026-11-04', 'elected', NULL, NULL,
   'Florida House of Representatives, 2026 - 2028 roster (www.flhouse.gov/Sections/Representatives/representatives.aspx?LegislativeTermId=92) and member page details.aspx?MemberId=5075&LegislativeTermId=92, read 2026-12-06: "Price, Walter", District 55, MemberId 5075, service "11/04/26 - 11/07/28". Fla. Const. art. III, sec. 15(d): "Members of the legislature shall take office upon election." The House dates the 2026-2028 term from 11/04/26 and ends the 2024-2026 term on 11/03/26. CA_0540'),
  ('d60d5c9a-5f16-435d-8254-264b20762671'::uuid, 'lower-60', 'STATE_LOWER', 'State House District 60', 'Representative', '2a1b1062-5c7b-47e9-9414-755ead629b5a'::uuid, '39c06c67-6518-4473-9f9f-d48a10b40fdd'::uuid, 'Lindsay Cross', DATE '2022-01-01', '3768ce2f-c566-5642-bf00-9b01937c6076'::uuid, 'Lindsay Polega-Quigley', 'Lindsay', 'Polega-Quigley', true, NULL, false, NULL, DATE '2026-11-04', 'elected', DATE '2026-11-03', 'term_expired',
   'Florida House of Representatives, 2026 - 2028 roster (www.flhouse.gov/Sections/Representatives/representatives.aspx?LegislativeTermId=92) and member page details.aspx?MemberId=5107&LegislativeTermId=92, read 2026-12-06: "Polega-Quigley, Lindsay", District 60, MemberId 5107, service "11/04/26 - 11/07/28". Fla. Const. art. III, sec. 15(d): "Members of the legislature shall take office upon election." The House dates the 2026-2028 term from 11/04/26 and ends the 2024-2026 term on 11/03/26. CA_0540'),
  ('c3d5aad5-e02f-4656-b154-faad9a9184bc'::uuid, 'lower-62', 'STATE_LOWER', 'State House District 62', 'Representative', '2b92f032-015f-40be-8a41-4186d993336b'::uuid, 'd89e41dc-7008-407a-a89c-398550a1691a'::uuid, 'Michele K. Rayner', DATE '2024-11-06', '3312895f-9cf7-5c59-8056-aeca28a783e9'::uuid, 'Kyandra Darling', 'Kyandra', 'Darling', true, NULL, false, NULL, DATE '2026-11-04', 'elected', DATE '2026-11-03', 'term_expired',
   'Florida House of Representatives, 2026 - 2028 roster (www.flhouse.gov/Sections/Representatives/representatives.aspx?LegislativeTermId=92) and member page details.aspx?MemberId=5084&LegislativeTermId=92, read 2026-12-06: "Darling, Kyandra", District 62, MemberId 5084, service "11/04/26 - 11/07/28". Fla. Const. art. III, sec. 15(d): "Members of the legislature shall take office upon election." The House dates the 2026-2028 term from 11/04/26 and ends the 2024-2026 term on 11/03/26. CA_0540'),
  ('d1cee7d9-5a78-420c-bba7-719c014e50f8'::uuid, 'lower-63', 'STATE_LOWER', 'State House District 63', 'Representative', '2b166bf1-da1d-4e84-895b-bfa6b1b72a42'::uuid, 'aa064415-4979-4472-884d-0086dd47d80e'::uuid, 'Dianne "Ms Dee" Hart-Lowman', DATE '2018-01-01', 'c6076f14-5719-594e-b28e-e0bd020da16f'::uuid, 'Jacqueline Coffie-Leeks', 'Jacqueline', 'Coffie-Leeks', true, NULL, false, NULL, DATE '2026-11-04', 'elected', DATE '2026-11-03', 'term_expired',
   'Florida House of Representatives, 2026 - 2028 roster (www.flhouse.gov/Sections/Representatives/representatives.aspx?LegislativeTermId=92) and member page details.aspx?MemberId=5082&LegislativeTermId=92, read 2026-12-06: "Coffie-Leeks, Jacqueline", District 63, MemberId 5082, service "11/04/26 - 11/07/28". Fla. Const. art. III, sec. 15(d): "Members of the legislature shall take office upon election." The House dates the 2026-2028 term from 11/04/26 and ends the 2024-2026 term on 11/03/26. CA_0540'),
  ('f578d932-90ca-4308-a6a9-e2d1a40ebe21'::uuid, 'lower-64', 'STATE_LOWER', 'State House District 64', 'Representative', '1dd6c861-f5eb-406d-bc8e-9705e03c33e7'::uuid, '5d552dfc-c52d-45ec-8988-73152ebaf403'::uuid, 'Susan L. Valdés', DATE '2018-01-01', 'fdffcdd0-5a98-5ac0-a348-d90900e6fe1c'::uuid, 'Luis Salazar', 'Luis', 'Salazar', true, NULL, false, NULL, DATE '2026-11-04', 'elected', DATE '2026-11-03', 'term_expired',
   'Florida House of Representatives, 2026 - 2028 roster (www.flhouse.gov/Sections/Representatives/representatives.aspx?LegislativeTermId=92) and member page details.aspx?MemberId=5073&LegislativeTermId=92, read 2026-12-06: "Salazar, Luis", District 64, MemberId 5073, service "11/04/26 - 11/07/28". Fla. Const. art. III, sec. 15(d): "Members of the legislature shall take office upon election." The House dates the 2026-2028 term from 11/04/26 and ends the 2024-2026 term on 11/03/26. CA_0540'),
  ('6ef3dfab-59e4-4424-a7a4-4e4c22f4eb80'::uuid, 'lower-67', 'STATE_LOWER', 'State House District 67', 'Representative', 'e4f044e0-c276-4461-b43a-5369e56f98a2'::uuid, 'c1e25722-c32b-4e01-a158-d3ac78533deb'::uuid, 'Fentrice Driskell', DATE '2018-01-01', '8639e6e6-cc8e-575c-a5fa-b727bb8ac464'::uuid, 'Luis Viera', 'Luis', 'Viera', true, NULL, false, NULL, DATE '2026-11-04', 'elected', DATE '2026-11-03', 'term_expired',
   'Florida House of Representatives, 2026 - 2028 roster (www.flhouse.gov/Sections/Representatives/representatives.aspx?LegislativeTermId=92) and member page details.aspx?MemberId=5074&LegislativeTermId=92, read 2026-12-06: "Viera, Luis", District 67, MemberId 5074, service "11/04/26 - 11/07/28". Fla. Const. art. III, sec. 15(d): "Members of the legislature shall take office upon election." The House dates the 2026-2028 term from 11/04/26 and ends the 2024-2026 term on 11/03/26. CA_0540'),
  ('e86105df-82d6-4cd4-b6fb-44356c523b98'::uuid, 'lower-68', 'STATE_LOWER', 'State House District 68', 'Representative', '6e6fc668-c5b6-474b-810c-5ddfba54b0d9'::uuid, '1842c30e-2c39-4b96-af26-fb58c83b53f6'::uuid, 'Lawrence McClure', DATE '2017-12-19', 'bc19cc1b-8ca5-5f1b-9307-27cf013b719d'::uuid, 'Ryan Gill', 'Ryan', 'Gill', true, NULL, false, NULL, DATE '2026-11-04', 'elected', DATE '2026-11-03', 'term_expired',
   'Florida House of Representatives, 2026 - 2028 roster (www.flhouse.gov/Sections/Representatives/representatives.aspx?LegislativeTermId=92) and member page details.aspx?MemberId=5077&LegislativeTermId=92, read 2026-12-06: "Gill, Ryan", District 68, MemberId 5077, service "11/04/26 - 11/07/28". Fla. Const. art. III, sec. 15(d): "Members of the legislature shall take office upon election." The House dates the 2026-2028 term from 11/04/26 and ends the 2024-2026 term on 11/03/26. CA_0540'),
  ('9280add8-161b-4030-88d0-fdd593813a51'::uuid, 'lower-69', 'STATE_LOWER', 'State House District 69', 'Representative', '47a2f270-1851-40e8-90e5-b0b37cde4a76'::uuid, '9bfbf4ca-07c0-41e1-b9ba-aaa9972d83a2'::uuid, 'Daniel Antonio "Danny" Alvarez', DATE '2022-01-01', '79436aba-f8a0-5aa1-a24e-3a7c12f078e4'::uuid, 'Ashley Elizabeth Herrmann', 'Ashley', 'Herrmann', true, NULL, false, NULL, DATE '2026-11-04', 'elected', DATE '2026-11-03', 'term_expired',
   'Florida House of Representatives, 2026 - 2028 roster (www.flhouse.gov/Sections/Representatives/representatives.aspx?LegislativeTermId=92) and member page details.aspx?MemberId=5100&LegislativeTermId=92, read 2026-12-06: "Herrmann, Ashley Elizabeth", District 69, MemberId 5100, service "11/04/26 - 11/07/28". Fla. Const. art. III, sec. 15(d): "Members of the legislature shall take office upon election." The House dates the 2026-2028 term from 11/04/26 and ends the 2024-2026 term on 11/03/26. CA_0540'),
  ('a31883ec-244e-47ba-adf7-9e4e851c0b5d'::uuid, 'lower-71', 'STATE_LOWER', 'State House District 71', 'Representative', '657eefe8-4180-4f87-b537-813bc7d1312c'::uuid, '98bf23d2-2e74-4877-9a14-f992bd5523a6'::uuid, 'William Cloud "Will" Robinson, Jr.', DATE '2018-01-01', 'aa82a1c2-781b-5691-85fa-1eb0ad73859b'::uuid, 'Jordan G. Varnadore', 'Jordan', 'Varnadore', true, NULL, false, NULL, DATE '2026-11-04', 'elected', DATE '2026-11-03', 'term_expired',
   'Florida House of Representatives, 2026 - 2028 roster (www.flhouse.gov/Sections/Representatives/representatives.aspx?LegislativeTermId=92) and member page details.aspx?MemberId=5078&LegislativeTermId=92, read 2026-12-06: "Varnadore, Jordan G.", District 71, MemberId 5078, service "11/04/26 - 11/07/28". Fla. Const. art. III, sec. 15(d): "Members of the legislature shall take office upon election." The House dates the 2026-2028 term from 11/04/26 and ends the 2024-2026 term on 11/03/26. CA_0540'),
  ('d3b2755d-ed4b-46cf-8d52-30e7e50968dd'::uuid, 'lower-74', 'STATE_LOWER', 'State House District 74', 'Representative', '458f8bc7-e551-4bf1-bad1-0349b8847284'::uuid, '54684c30-9330-493f-af1a-57b993d5b5e9'::uuid, 'James Buchanan', DATE '2018-01-01', 'd3bd1e23-91de-50f6-b5f9-e89599ca3979'::uuid, 'Nick Pachota', 'Nick', 'Pachota', true, NULL, false, NULL, DATE '2026-11-04', 'elected', DATE '2026-11-03', 'term_expired',
   'Florida House of Representatives, 2026 - 2028 roster (www.flhouse.gov/Sections/Representatives/representatives.aspx?LegislativeTermId=92) and member page details.aspx?MemberId=5079&LegislativeTermId=92, read 2026-12-06: "Pachota, Nick", District 74, MemberId 5079, service "11/04/26 - 11/07/28". Fla. Const. art. III, sec. 15(d): "Members of the legislature shall take office upon election." The House dates the 2026-2028 term from 11/04/26 and ends the 2024-2026 term on 11/03/26. CA_0540'),
  ('3aed4d67-e142-4bea-9d36-cbc38c85f86e'::uuid, 'lower-78', 'STATE_LOWER', 'State House District 78', 'Representative', NULL, NULL, NULL, NULL, 'c07df2de-139c-50b1-bd05-b1c091eaa2f2'::uuid, 'Susan Frantz', 'Susan', 'Frantz', true, NULL, true, DATE '2026-05-21', DATE '2026-11-04', 'elected', NULL, NULL,
   'Florida House of Representatives, 2026 - 2028 roster (www.flhouse.gov/Sections/Representatives/representatives.aspx?LegislativeTermId=92) and member page details.aspx?MemberId=5080&LegislativeTermId=92, read 2026-12-06: "Frantz, Susan", District 78, MemberId 5080, service "11/04/26 - 11/07/28". Fla. Const. art. III, sec. 15(d): "Members of the legislature shall take office upon election." The House dates the 2026-2028 term from 11/04/26 and ends the 2024-2026 term on 11/03/26. CA_0540'),
  ('d876340e-692e-4d49-8960-13c41cde5a25'::uuid, 'lower-82', 'STATE_LOWER', 'State House District 82', 'Representative', '955e3be8-52a8-4813-9ba6-f14abaf2ad47'::uuid, 'c831c480-8a74-491b-9a30-0342c84f1d8e'::uuid, 'Lauren Melo', DATE '2020-01-01', '571708e7-e99e-556f-ba76-1259e924d686'::uuid, 'Liesa Priddy', 'Liesa', 'Priddy', true, NULL, false, NULL, DATE '2026-11-04', 'elected', DATE '2026-11-03', 'term_expired',
   'Florida House of Representatives, 2026 - 2028 roster (www.flhouse.gov/Sections/Representatives/representatives.aspx?LegislativeTermId=92) and member page details.aspx?MemberId=5091&LegislativeTermId=92, read 2026-12-06: "Priddy, Liesa", District 82, MemberId 5091, service "11/04/26 - 11/07/28". Fla. Const. art. III, sec. 15(d): "Members of the legislature shall take office upon election." The House dates the 2026-2028 term from 11/04/26 and ends the 2024-2026 term on 11/03/26. CA_0540'),
  ('19cca48d-00fc-4d91-9806-4b12ce758dba'::uuid, 'lower-85', 'STATE_LOWER', 'State House District 85', 'Representative', '68d0c1b9-255b-4bc4-8331-00399dba5e52'::uuid, '6de37c78-a6f2-49be-b46f-66e12cac451a'::uuid, 'Tobin Rogers "Toby" Overdorf', DATE '2018-01-01', 'd8e04f97-9a7a-56e8-868f-c9f3a13d7845'::uuid, 'Anthony Bonna', 'Anthony', 'Bonna', true, NULL, false, NULL, DATE '2026-11-04', 'elected', DATE '2026-11-03', 'term_expired',
   'Florida House of Representatives, 2026 - 2028 roster (www.flhouse.gov/Sections/Representatives/representatives.aspx?LegislativeTermId=92) and member page details.aspx?MemberId=5092&LegislativeTermId=92, read 2026-12-06: "Bonna, Anthony", District 85, MemberId 5092, service "11/04/26 - 11/07/28". Fla. Const. art. III, sec. 15(d): "Members of the legislature shall take office upon election." The House dates the 2026-2028 term from 11/04/26 and ends the 2024-2026 term on 11/03/26. CA_0540'),
  ('a0f331ad-c908-4fcf-9695-2b037ef5158a'::uuid, 'lower-87', 'STATE_LOWER', 'State House District 87', 'Representative', 'a7942f2d-a431-4135-b971-e8973bae31df'::uuid, '87a39657-b256-4bc8-b6e6-30ad2e299d76'::uuid, 'Emily Gregory', DATE '2026-03-24', 'b578dccc-0f72-59ca-8754-c6d31c062643'::uuid, 'Jon Maples', 'Jon', 'Maples', true, NULL, false, NULL, DATE '2026-11-04', 'elected', DATE '2026-11-03', 'term_expired',
   'Florida House of Representatives, 2026 - 2028 roster (www.flhouse.gov/Sections/Representatives/representatives.aspx?LegislativeTermId=92) and member page details.aspx?MemberId=5094&LegislativeTermId=92, read 2026-12-06: "Maples, Jon", District 87, MemberId 5094, service "11/04/26 - 11/07/28". Fla. Const. art. III, sec. 15(d): "Members of the legislature shall take office upon election." The House dates the 2026-2028 term from 11/04/26 and ends the 2024-2026 term on 11/03/26. CA_0540'),
  ('43e022ac-77b0-416f-8c8d-b06bd45361d7'::uuid, 'lower-93', 'STATE_LOWER', 'State House District 93', 'Representative', 'fb5685c8-0fed-47c7-84eb-718f709d5acf'::uuid, '5b2d3842-4184-4302-90d3-31f127bfbf3b'::uuid, 'Anne Gerwig', DATE '2024-11-06', '5b8db7e2-ff08-5121-b15c-805c8a864290'::uuid, 'August Mangeney', 'August', 'Mangeney', true, NULL, false, NULL, DATE '2026-11-04', 'elected', DATE '2026-11-03', 'term_expired',
   'Florida House of Representatives, 2026 - 2028 roster (www.flhouse.gov/Sections/Representatives/representatives.aspx?LegislativeTermId=92) and member page details.aspx?MemberId=5096&LegislativeTermId=92, read 2026-12-06: "Mangeney, August", District 93, MemberId 5096, service "11/04/26 - 11/07/28". Fla. Const. art. III, sec. 15(d): "Members of the legislature shall take office upon election." The House dates the 2026-2028 term from 11/04/26 and ends the 2024-2026 term on 11/03/26. CA_0540'),
  ('cc532698-dd19-4cf5-aea0-1bed673d10d7'::uuid, 'lower-94', 'STATE_LOWER', 'State House District 94', 'Representative', 'b79139f3-f515-49ba-889a-c123591b4e2e'::uuid, '7780f9d8-53b8-4568-8e7a-abd8c3370ac2'::uuid, 'Meg Weinberger', DATE '2024-11-06', '55ce7cff-4ae5-52f6-a725-28c7ef7bd502'::uuid, 'Elizabeth Holmes', 'Elizabeth', 'Holmes', true, NULL, false, NULL, DATE '2026-11-04', 'elected', DATE '2026-11-03', 'term_expired',
   'Florida House of Representatives, 2026 - 2028 roster (www.flhouse.gov/Sections/Representatives/representatives.aspx?LegislativeTermId=92) and member page details.aspx?MemberId=5101&LegislativeTermId=92, read 2026-12-06: "Holmes, Elizabeth", District 94, MemberId 5101, service "11/04/26 - 11/07/28". Fla. Const. art. III, sec. 15(d): "Members of the legislature shall take office upon election." The House dates the 2026-2028 term from 11/04/26 and ends the 2024-2026 term on 11/03/26. CA_0540'),
  ('75541a1c-c940-4734-984e-9b34f59f50f8'::uuid, 'lower-100', 'STATE_LOWER', 'State House District 100', 'Representative', '056befbb-c4cd-4e57-bda0-a59b629ea05a'::uuid, 'e29d25b8-ca5a-467a-87c9-21b842a289ae'::uuid, 'Chip LaMarca', DATE '2018-01-01', '2bed2861-0313-5f96-a046-f494c68eeffe'::uuid, 'Michael Terence Ferguson', 'Michael', 'Ferguson', true, NULL, false, NULL, DATE '2026-11-04', 'elected', DATE '2026-11-03', 'term_expired',
   'Florida House of Representatives, 2026 - 2028 roster (www.flhouse.gov/Sections/Representatives/representatives.aspx?LegislativeTermId=92) and member page details.aspx?MemberId=5103&LegislativeTermId=92, read 2026-12-06: "Ferguson, Michael Terence", District 100, MemberId 5103, service "11/04/26 - 11/07/28". Fla. Const. art. III, sec. 15(d): "Members of the legislature shall take office upon election." The House dates the 2026-2028 term from 11/04/26 and ends the 2024-2026 term on 11/03/26. CA_0540'),
  ('97e6eeae-288e-405f-8a7c-29e6624635f8'::uuid, 'lower-101', 'STATE_LOWER', 'State House District 101', 'Representative', 'f135d9b0-c4eb-4df2-adc5-c2b8d600a168'::uuid, '963f0af8-db65-40f3-905e-13cfc1bb01e8'::uuid, 'Hillary Cassel', DATE '2024-11-06', '38c5db7d-2f62-52b3-b94c-32371a27453b'::uuid, 'Todd Delmay', 'Todd', 'Delmay', true, NULL, false, NULL, DATE '2026-11-04', 'elected', DATE '2026-11-03', 'term_expired',
   'Florida House of Representatives, 2026 - 2028 roster (www.flhouse.gov/Sections/Representatives/representatives.aspx?LegislativeTermId=92) and member page details.aspx?MemberId=5102&LegislativeTermId=92, read 2026-12-06: "Delmay, Todd", District 101, MemberId 5102, service "11/04/26 - 11/07/28". Fla. Const. art. III, sec. 15(d): "Members of the legislature shall take office upon election." The House dates the 2026-2028 term from 11/04/26 and ends the 2024-2026 term on 11/03/26. CA_0540'),
  ('a36382b8-dc15-4aa3-bb2c-b0b16a917758'::uuid, 'lower-102', 'STATE_LOWER', 'State House District 102', 'Representative', 'f48e87c2-c9d4-4ed2-aecf-d0bf3ddee978'::uuid, '130eca48-e5c4-4839-a154-ed07103d7988'::uuid, 'Michael "Mike" Gottlieb', DATE '2018-01-01', '029c0257-e2df-5875-88f7-4a623075cc38'::uuid, 'Mike Friend', 'Mike', 'Friend', true, NULL, false, NULL, DATE '2026-11-04', 'elected', DATE '2026-11-03', 'term_expired',
   'Florida House of Representatives, 2026 - 2028 roster (www.flhouse.gov/Sections/Representatives/representatives.aspx?LegislativeTermId=92) and member page details.aspx?MemberId=5099&LegislativeTermId=92, read 2026-12-06: "Friend, Mike", District 102, MemberId 5099, service "11/04/26 - 11/07/28". Fla. Const. art. III, sec. 15(d): "Members of the legislature shall take office upon election." The House dates the 2026-2028 term from 11/04/26 and ends the 2024-2026 term on 11/03/26. CA_0540'),
  ('5770d8cf-73e3-42be-ac4b-4b72ebaef5ef'::uuid, 'lower-106', 'STATE_LOWER', 'State House District 106', 'Representative', 'c830f2c0-cbb9-4807-9651-586dde72b8cc'::uuid, 'c5ac64a3-d03d-49b0-a3f6-228acb3085d7'::uuid, 'Fabián Basabe', DATE '2022-01-01', '94cf320c-7a06-5763-80a0-382bfd2fe45d'::uuid, 'Lucia Baez-Geller', 'Lucia', 'Baez-Geller', true, NULL, false, NULL, DATE '2026-11-04', 'elected', DATE '2026-11-03', 'term_expired',
   'Florida House of Representatives, 2026 - 2028 roster (www.flhouse.gov/Sections/Representatives/representatives.aspx?LegislativeTermId=92) and member page details.aspx?MemberId=5098&LegislativeTermId=92, read 2026-12-06: "Baez-Geller, Lucia", District 106, MemberId 5098, service "11/04/26 - 11/07/28". Fla. Const. art. III, sec. 15(d): "Members of the legislature shall take office upon election." The House dates the 2026-2028 term from 11/04/26 and ends the 2024-2026 term on 11/03/26. CA_0540'),
  ('184c7c9e-b658-4131-8634-e5823fe66708'::uuid, 'lower-108', 'STATE_LOWER', 'State House District 108', 'Representative', 'f620bdc8-b7b6-41a2-a3ef-da9fa924fc68'::uuid, 'aa573206-cf30-4782-8243-a930919c851d'::uuid, 'Dotie Joseph', DATE '2018-01-01', '8afa684f-24de-56b0-9e08-9195ed27aada'::uuid, 'Daphne D. Campbell', 'Daphne', 'Campbell', true, NULL, false, NULL, DATE '2026-11-04', 'elected', DATE '2026-11-03', 'term_expired',
   'Florida House of Representatives, 2026 - 2028 roster (www.flhouse.gov/Sections/Representatives/representatives.aspx?LegislativeTermId=92) and member page details.aspx?MemberId=4522&LegislativeTermId=92, read 2026-12-06: "Campbell, Daphne D.", District 108, MemberId 4522, service "11/04/26 - 11/07/28". Fla. Const. art. III, sec. 15(d): "Members of the legislature shall take office upon election." The House dates the 2026-2028 term from 11/04/26 and ends the 2024-2026 term on 11/03/26. CA_0540'),
  ('4114a66b-09a9-4a78-a494-e11f62daaa47'::uuid, 'lower-109', 'STATE_LOWER', 'State House District 109', 'Representative', 'cd4e6cec-6e39-47fd-9efd-207bd981d066'::uuid, '8da5c265-03bd-491d-8587-14b831425747'::uuid, 'Ashley Viola Gantt', DATE '2024-11-06', 'aa8457ce-f1d8-5e75-8c15-a40e178e573e'::uuid, 'James Bush III', 'James', 'Bush', true, NULL, false, NULL, DATE '2026-11-04', 'elected', DATE '2026-11-03', 'term_expired',
   'Florida House of Representatives, 2026 - 2028 roster (www.flhouse.gov/Sections/Representatives/representatives.aspx?LegislativeTermId=92) and member page details.aspx?MemberId=4011&LegislativeTermId=92, read 2026-12-06: "Bush III, Dr. James", District 109, MemberId 4011, service "11/04/26 - 11/07/28". Fla. Const. art. III, sec. 15(d): "Members of the legislature shall take office upon election." The House dates the 2026-2028 term from 11/04/26 and ends the 2024-2026 term on 11/03/26. CA_0540'),
  ('4e8f32ce-4af0-48bd-b1e7-4108bc4d6a50'::uuid, 'lower-113', 'STATE_LOWER', 'State House District 113', 'Representative', NULL, NULL, NULL, NULL, '7b982238-a480-5296-b1a2-b96181ec9a22'::uuid, 'Gloria Romero Roses', 'Gloria', 'Romero Roses', true, NULL, true, DATE '2025-11-19', DATE '2026-11-04', 'elected', NULL, NULL,
   'Florida House of Representatives, 2026 - 2028 roster (www.flhouse.gov/Sections/Representatives/representatives.aspx?LegislativeTermId=92) and member page details.aspx?MemberId=5105&LegislativeTermId=92, read 2026-12-06: "Romero Roses, Gloria", District 113, MemberId 5105, service "11/04/26 - 11/07/28". Fla. Const. art. III, sec. 15(d): "Members of the legislature shall take office upon election." The House dates the 2026-2028 term from 11/04/26 and ends the 2024-2026 term on 11/03/26. CA_0540'),
  ('3576e61f-ba9d-4dab-bf61-3660b1b57597'::uuid, 'lower-116', 'STATE_LOWER', 'State House District 116', 'Representative', NULL, NULL, NULL, NULL, 'd7adfa54-2dd1-5b47-9658-c5a6cfff0e01'::uuid, 'Ashley Perez-Biliskov', 'Ashley', 'Perez-Biliskov', true, NULL, true, DATE '2026-08-22', DATE '2026-11-04', 'elected', NULL, NULL,
   'Florida House of Representatives, 2026 - 2028 roster (www.flhouse.gov/Sections/Representatives/representatives.aspx?LegislativeTermId=92) and member page details.aspx?MemberId=5086&LegislativeTermId=92, read 2026-12-06: "Perez-Biliskov, Ashley", District 116, MemberId 5086, service "11/04/26 - 11/07/28". Fla. Const. art. III, sec. 15(d): "Members of the legislature shall take office upon election." The House dates the 2026-2028 term from 11/04/26 and ends the 2024-2026 term on 11/03/26. CA_0540'),
  ('dba02f57-9924-4de0-ae4b-8e6cbf9e6496'::uuid, 'upper-8', 'STATE_UPPER', 'State Senate District 8', 'Senator', '2105a75b-c901-40fe-9588-872bc98dadc3'::uuid, '95ff6d76-ad35-4597-9868-22ee1cfd0775'::uuid, 'Tom A. Wright', DATE '2018-01-01', 'e1cc0c96-2662-5461-81ce-a3604263c8e8'::uuid, 'Jake Johansson', 'Jake', 'Johansson', true, NULL, false, NULL, DATE '2026-11-04', 'elected', DATE '2026-11-03', 'term_expired',
   'The Florida Senate, 2026-2028 Senators (www.flsenate.gov/Senators/2026-2028) and www.flsenate.gov/Senators/2026-2028/S8 (photo s08_5635.jpg), read 2026-12-06: "Johansson, Jake", District 8, "Elected to the Senate in 2026". Fla. Const. art. III, sec. 15(d): "Members of the legislature shall take office upon election." The Senate ends the 2024-2026 roles on 11/3/2026 (2024-2026 Senators list); the House dates the new term from 11/04/26. CA_0540'),
  ('c602fe86-02e6-40fe-aa53-081880779a27'::uuid, 'upper-10', 'STATE_UPPER', 'State Senate District 10', 'Senator', 'd75be949-651d-42c9-a7ff-5b523e4396a1'::uuid, 'e468c0cc-c0b5-40eb-b206-bd644d341137'::uuid, 'Jason Brodeur', DATE '2020-01-01', '8ac1110e-31ff-578c-ace1-dc1c93c80d64'::uuid, 'John Lowndes', 'John', 'Lowndes', true, NULL, false, NULL, DATE '2026-11-04', 'elected', DATE '2026-11-03', 'term_expired',
   'The Florida Senate, 2026-2028 Senators (www.flsenate.gov/Senators/2026-2028) and www.flsenate.gov/Senators/2026-2028/S10 (photo s10_5637.jpg), read 2026-12-06: "Lowndes, John", District 10, "Elected to the Senate in 2026". Fla. Const. art. III, sec. 15(d): "Members of the legislature shall take office upon election." The Senate ends the 2024-2026 roles on 11/3/2026 (2024-2026 Senators list); the House dates the new term from 11/04/26. CA_0540'),
  ('db5d8d71-d983-4be6-bb3c-a5be710ac8c3'::uuid, 'upper-16', 'STATE_UPPER', 'State Senate District 16', 'Senator', '7e2c4ee4-b3c8-4506-a09e-f4ac076b96eb'::uuid, '4865aa8c-9633-4076-bf9f-0fc46a10a3a4'::uuid, 'Darryl Ervin Rouson', DATE '2016-01-01', 'c1e25722-c32b-4e01-a158-d3ac78533deb'::uuid, 'Fentrice Driskell', 'Fentrice', 'Driskell', false, 'lower-67', false, NULL, DATE '2026-11-04', 'elected', DATE '2026-11-03', 'term_expired',
   'The Florida Senate, 2026-2028 Senators (www.flsenate.gov/Senators/2026-2028) and www.flsenate.gov/Senators/2026-2028/S16 (photo s16_5638.jpg), read 2026-12-06: "Driskell, Fentrice", District 16, "Elected to the Senate in 2026". Fla. Const. art. III, sec. 15(d): "Members of the legislature shall take office upon election." The Senate ends the 2024-2026 roles on 11/3/2026 (2024-2026 Senators list); the House dates the new term from 11/04/26. CA_0540 Same person as our House 67 member: House MemberId 4745 held that seat through 11/03/26 (term 91) and is not in the 2026-2028 House; its House service 2018-2026 equals the Senate page''s "House of Representatives, 2018-2026"; the two chambers'' photos show the same person.'),
  ('0a9541e4-d340-4f23-9d03-90f684d303ba'::uuid, 'upper-21', 'STATE_UPPER', 'State Senate District 21', 'Senator', '03260192-b791-4b0b-9a2b-241ab22258f4'::uuid, '050b0376-a153-4aa2-9c8d-f2e357163f6e'::uuid, 'Ed Hooper', DATE '2018-01-01', '0f1b1d0d-8621-50b0-8527-005a44f5950e'::uuid, 'Chris Nocco', 'Chris', 'Nocco', true, NULL, false, NULL, DATE '2026-11-04', 'elected', DATE '2026-11-03', 'resigned',
   'The Florida Senate, 2026-2028 Senators (www.flsenate.gov/Senators/2026-2028) and www.flsenate.gov/Senators/2026-2028/S21 (photo s21_5631.jpg), read 2026-12-06: "Nocco, Chris", District 21, "Elected to the Senate in 2026". Fla. Const. art. III, sec. 15(d): "Members of the legislature shall take office upon election." The Senate ends the 2024-2026 roles on 11/3/2026 (2024-2026 Senators list); the House dates the new term from 11/04/26. CA_0540 Ed Hooper: "Resigned 11/3/2026" (2024-2026 Senators list). Senate 21 was not on the regular 2026 ballot (odd district); Nocco was elected to the rest of the term.'),
  ('a589d967-d274-4a7c-8cd2-fa9f1d02f6e4'::uuid, 'upper-22', 'STATE_UPPER', 'State Senate District 22', 'Senator', 'd2ff3779-795b-40b5-a72f-19f1e8c962a0'::uuid, '8fdbeb73-19d0-470e-b7ed-5b4b3bef1995'::uuid, 'Joe Gruters', DATE '2018-01-01', '54684c30-9330-493f-af1a-57b993d5b5e9'::uuid, 'James Buchanan', 'James', 'Buchanan', false, 'lower-74', false, NULL, DATE '2026-11-04', 'elected', DATE '2026-11-03', 'term_expired',
   'The Florida Senate, 2026-2028 Senators (www.flsenate.gov/Senators/2026-2028) and www.flsenate.gov/Senators/2026-2028/S22 (photo s22_5632.jpg), read 2026-12-06: "Buchanan, James", District 22, "Elected to the Senate in 2026". Fla. Const. art. III, sec. 15(d): "Members of the legislature shall take office upon election." The Senate ends the 2024-2026 roles on 11/3/2026 (2024-2026 Senators list); the House dates the new term from 11/04/26. CA_0540 Same person as our House 74 member: House MemberId 4731 held that seat through 11/03/26 (term 91) and is not in the 2026-2028 House; its House service 2018-2026 equals the Senate page''s "House of Representatives, 2018-2026"; the two chambers'' photos show the same person.'),
  ('ed3ef07e-a4d2-44f3-9c3e-4bc78722803c'::uuid, 'upper-26', 'STATE_UPPER', 'State Senate District 26', 'Senator', 'c792d01b-6981-4f50-8897-0b2b9a908b77'::uuid, 'daafe458-8c11-40b0-9382-22b22747b7e2'::uuid, 'Lori Berman', DATE '2018-04-10', '34b3870e-e941-5be7-b8bc-a93e2afae16a'::uuid, 'David Silvers', 'David', 'Silvers', true, NULL, false, NULL, DATE '2026-11-04', 'elected', DATE '2026-11-03', 'term_expired',
   'The Florida Senate, 2026-2028 Senators (www.flsenate.gov/Senators/2026-2028) and www.flsenate.gov/Senators/2026-2028/S26 (photo s26_5633.jpg), read 2026-12-06: "Silvers, David", District 26, "Elected to the Senate in 2026". Fla. Const. art. III, sec. 15(d): "Members of the legislature shall take office upon election." The Senate ends the 2024-2026 roles on 11/3/2026 (2024-2026 Senators list); the House dates the new term from 11/04/26. CA_0540'),
  ('29840f77-ce32-4505-8f92-0f45655495be'::uuid, 'upper-28', 'STATE_UPPER', 'State Senate District 28', 'Senator', '96a6d2af-f405-46ba-81a3-1121ca8c1016'::uuid, 'f0f31104-17d9-484b-895e-22703f0d80a2'::uuid, 'Kathleen Passidomo', DATE '2016-01-01', 'c831c480-8a74-491b-9a30-0342c84f1d8e'::uuid, 'Lauren Uhlich Melo', 'Lauren', 'Melo', false, 'lower-82', false, NULL, DATE '2026-11-04', 'elected', DATE '2026-11-03', 'term_expired',
   'The Florida Senate, 2026-2028 Senators (www.flsenate.gov/Senators/2026-2028) and www.flsenate.gov/Senators/2026-2028/S28 (photo s28_5634.jpg), read 2026-12-06: "Melo, Lauren  Uhlich", District 28, "Elected to the Senate in 2026". Fla. Const. art. III, sec. 15(d): "Members of the legislature shall take office upon election." The Senate ends the 2024-2026 roles on 11/3/2026 (2024-2026 Senators list); the House dates the new term from 11/04/26. CA_0540 Same person as our House 82 member: House MemberId 4784 held that seat through 11/03/26 (term 91) and is not in the 2026-2028 House; its House service 2020-2026 equals the Senate page''s "House of Representatives, 2020-2026"; the two chambers'' photos show the same person.'),
  ('9cc8c720-b6e5-4d73-a06f-a177a16ca884'::uuid, 'upper-30', 'STATE_UPPER', 'State Senate District 30', 'Senator', '8ed54fce-d585-475a-a02e-a8f90f7ee0ac'::uuid, '69578e2e-7ec6-4321-ad0c-c16ba1d29641'::uuid, 'Tina Scott Polsky', DATE '2020-01-01', '0fcf4e26-04f1-5057-9dc8-51a42fa3c6c2'::uuid, 'Lauren Book', 'Lauren', 'Book', true, NULL, false, NULL, DATE '2026-11-04', 'elected', DATE '2026-11-03', 'term_expired',
   'The Florida Senate, 2026-2028 Senators (www.flsenate.gov/Senators/2026-2028) and www.flsenate.gov/Senators/2026-2028/S30 (photo s30_5189.jpg), read 2026-12-06: "Book, Lauren", District 30, "Elected to the Senate in 2026". Fla. Const. art. III, sec. 15(d): "Members of the legislature shall take office upon election." The Senate ends the 2024-2026 roles on 11/3/2026 (2024-2026 Senators list); the House dates the new term from 11/04/26. CA_0540'),
  ('3cee0cda-6810-44d1-81a0-13ba130cfa25'::uuid, 'upper-34', 'STATE_UPPER', 'State Senate District 34', 'Senator', '0675aa1b-b5a0-4d20-b6c4-c6e1d97e38ae'::uuid, 'cd892637-c28b-472a-878e-f2fdf1b98935'::uuid, 'Shevrin D. "Shev" Jones', DATE '2020-01-01', '8da5c265-03bd-491d-8587-14b831425747'::uuid, 'Ashley Viola Gantt', 'Ashley', 'Gantt', false, 'lower-109', false, NULL, DATE '2026-11-04', 'elected', DATE '2026-11-03', 'term_expired',
   'The Florida Senate, 2026-2028 Senators (www.flsenate.gov/Senators/2026-2028) and www.flsenate.gov/Senators/2026-2028/S34 (photo s34_5636.jpg), read 2026-12-06: "Gantt, Ashley  Viola", District 34, "Elected to the Senate in 2026". Fla. Const. art. III, sec. 15(d): "Members of the legislature shall take office upon election." The Senate ends the 2024-2026 roles on 11/3/2026 (2024-2026 Senators list); the House dates the new term from 11/04/26. CA_0540 Same person as our House 109 member: House MemberId 4897 held that seat through 11/03/26 (term 91) and is not in the 2026-2028 House; its House service 2022-2026 equals the Senate page''s "House of Representatives, 2022-2026"; the two chambers'' photos show the same person.');

CREATE TEMP TABLE _ca_0540_drift ON COMMIT DROP AS
SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged
  FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;

-- P1-P5: the world is what the header says, before anything is written.
DO $$
DECLARE n int; bad text;
BEGIN
  SELECT count(*) INTO n FROM _ca_0540_plan;
  IF n <> 52 THEN RAISE EXCEPTION 'CA_0540 P1: plan has % rows, expected 52', n; END IF;

  -- P1: every pinned office is the seat the plan names.
  SELECT count(*) INTO n
    FROM _ca_0540_plan pl
    JOIN essentials.offices o ON o.id = pl.office_id AND upper(o.representing_state) = 'FL' AND o.title = pl.title
    JOIN essentials.districts dd ON dd.id = o.district_id AND dd.district_type = pl.district_type AND dd.label = pl.label;
  IF n <> 52 THEN RAISE EXCEPTION 'CA_0540 P1: only % of 52 offices are the FL seats the plan names', n; END IF;

  -- P2: each outgoing term is open, held by the outgoing member, with the start the header records, and is the
  -- office's only open term; no term on the office starts on or after the day the outgoing term closes.
  SELECT count(*) INTO n FROM _ca_0540_plan pl JOIN essentials.office_terms ot ON ot.id = pl.old_term_id
   WHERE NOT pl.is_fill AND ot.office_id = pl.office_id AND ot.politician_id = pl.old_pid AND ot.term_end IS NULL
     AND ot.term_start IS NOT DISTINCT FROM pl.old_start
     AND (SELECT count(*) FROM essentials.office_terms o2t WHERE o2t.office_id = pl.office_id AND o2t.term_end IS NULL) = 1
     AND NOT EXISTS (SELECT 1 FROM essentials.office_terms o3t WHERE o3t.office_id = pl.office_id AND o3t.term_start >= pl.close_on);
  IF n <> 48 THEN
    SELECT string_agg(pl.seat || ' ' || pl.old_name, ', ') INTO bad FROM _ca_0540_plan pl
     WHERE NOT pl.is_fill AND NOT EXISTS (SELECT 1 FROM essentials.office_terms ot WHERE ot.id = pl.old_term_id AND ot.office_id = pl.office_id
                         AND ot.politician_id = pl.old_pid AND ot.term_end IS NULL AND ot.term_start IS NOT DISTINCT FROM pl.old_start);
    RAISE EXCEPTION 'CA_0540 P2: only % of 48 outgoing terms match the header (seat, member, open, start; or another term on the office): %', n, coalesce(bad, '(each term matches; another open or later term exists on its office)');
  END IF;
  -- P2 (fill): each of the 4 empty House seats has no term at all, is flagged vacant from the date the header gives,
  -- and is in offices_missing_terms.
  SELECT count(*) INTO n FROM _ca_0540_plan pl JOIN essentials.offices o ON o.id = pl.office_id
   WHERE pl.is_fill AND o.is_vacant AND o.vacant_since::date = pl.fill_vacant_since
     AND NOT EXISTS (SELECT 1 FROM essentials.office_terms ot WHERE ot.office_id = pl.office_id)
     AND EXISTS (SELECT 1 FROM essentials.offices_missing_terms m WHERE m.office_id = pl.office_id);
  IF n <> 4 THEN RAISE EXCEPTION 'CA_0540 P2: only % of 4 empty House seats are the empty, flagged, termless seats the header describes', n; END IF;

  -- P3: new people are new: uuid unused, and no active namesake on the guard's key.
  SELECT count(*) INTO n FROM _ca_0540_plan pl
   WHERE pl.is_new AND NOT EXISTS (SELECT 1 FROM essentials.politicians p WHERE p.id = pl.new_pid)
     AND NOT EXISTS (SELECT 1 FROM essentials.politicians p WHERE p.is_active
                       AND lower(btrim(p.first_name)) = lower(pl.new_first) AND lower(btrim(p.last_name)) = lower(pl.new_last));
  IF n <> 48 THEN RAISE EXCEPTION 'CA_0540 P3: only % of 48 new people are unused uuids with no active namesake', n; END IF;
  -- P3 (movers): each reused row is active, carries the planned surname, is the outgoing holder of the House seat the
  -- plan names (mover_from), and holds nothing else open on the day its Senate term starts.
  SELECT count(*) INTO n FROM _ca_0540_plan pl JOIN essentials.politicians p ON p.id = pl.new_pid
   WHERE NOT pl.is_new AND p.is_active AND lower(btrim(p.last_name)) = lower(pl.new_last)
     AND EXISTS (SELECT 1 FROM _ca_0540_plan pr WHERE pr.seat = pl.mover_from AND pr.old_pid = pl.new_pid AND pr.district_type = 'STATE_LOWER')
     AND (SELECT count(*) FROM essentials.office_terms ot WHERE ot.politician_id = pl.new_pid
            AND (ot.term_end IS NULL OR ot.term_end >= pl.term_start)) = 1;
  IF n <> 4 THEN RAISE EXCEPTION 'CA_0540 P3: only % of 4 chamber-movers are the outgoing holder of their planned House seat and hold nothing else', n; END IF;

  -- P4: before, the Senate has every seat but 39 held, and the House every seat but the 4 fill seats.
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'FL' AND dd.district_type = 'STATE_UPPER' AND och.politician_id IS NOT NULL;
  IF n <> 39 THEN RAISE EXCEPTION 'CA_0540 P4: FL Senate has % held seats before, expected 39', n; END IF;
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'FL' AND dd.district_type = 'STATE_LOWER' AND och.politician_id IS NOT NULL;
  IF n <> 116 THEN RAISE EXCEPTION 'CA_0540 P4: FL House has % held seats before, expected 116', n; END IF;

  -- P5: Senate 39 is vacant from 2026-08-26 with no term (Avila resigned 2026-08-25), and is not in the plan.
  SELECT count(*) INTO n FROM essentials.offices o
   WHERE o.id = (SELECT o.id FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
            WHERE upper(o.representing_state) = 'FL' AND dd.district_type = 'STATE_UPPER' AND dd.label = 'State Senate District 39') AND o.is_vacant AND o.vacant_since::date = DATE '2026-08-26'
     AND NOT EXISTS (SELECT 1 FROM essentials.office_terms ot WHERE ot.office_id = o.id);
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0540 P5: Senate 39 is not the termless seat vacant since 2026-08-26 the header describes (% rows)', n; END IF;
  IF EXISTS (SELECT 1 FROM _ca_0540_plan WHERE office_id = (SELECT o.id FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
            WHERE upper(o.representing_state) = 'FL' AND dd.district_type = 'STATE_UPPER' AND dd.label = 'State Senate District 39')) THEN RAISE EXCEPTION 'CA_0540 P5: Senate 39 is in the plan'; END IF;
END $$;

-- Everyone whose office_terms this file writes: the outgoing and the incoming members.
CREATE TEMP TABLE _ca_0540_people ON COMMIT DROP AS
SELECT old_pid AS politician_id FROM _ca_0540_plan WHERE old_pid IS NOT NULL UNION SELECT new_pid FROM _ca_0540_plan;

-- @incumbency-decision: gated — closes 48 outgoing FL legislators' terms on 2026-11-03 (election day, so a term still covers that day's races) and opens 52 terms from 2026-11-04; the guard checks no race row in scope changes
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
   AND rc.politician_id IN (SELECT politician_id FROM _ca_0540_people);

INSERT INTO essentials.politicians (id, full_name, first_name, last_name, is_active, source, data_source)
SELECT new_pid, new_full, new_first, new_last, true, src, 'manual' FROM _ca_0540_plan WHERE is_new ORDER BY seat;

-- House seats first ('lower-' sorts before 'upper-'): a mover's House term is closed by its successor before the
-- mover is seated in the Senate.
SELECT pl.seat, essentials.seat_officeholder(pl.office_id, pl.new_pid, pl.term_start, pl.src, pl.how_started, 'day', coalesce(pl.how_ended, 'term_expired'))
  FROM _ca_0540_plan pl ORDER BY pl.district_type = 'STATE_UPPER', pl.seat;

-- seat_officeholder writes nothing to the row it closes: mark it, so the closure is recoverable by slot.
UPDATE essentials.office_terms ot
   SET source = coalesce(ot.source, '') || ' | closed CA_0540: term ended ' || pl.close_on || ' (' || pl.how_ended || '); '
                || pl.new_full || ' holds the seat from ' || pl.term_start || ' (' || pl.how_started || ')'
  FROM _ca_0540_plan pl
 WHERE NOT pl.is_fill AND ot.id = pl.old_term_id AND coalesce(ot.source, '') NOT LIKE '%| closed CA_0540: term ended%';

UPDATE essentials.offices SET is_vacant = false, vacant_since = NULL
 WHERE id IN (SELECT office_id FROM _ca_0540_plan) AND (is_vacant OR vacant_since IS NOT NULL);

DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM _ca_0540_people;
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
  SELECT count(*) INTO n FROM _ca_0540_plan pl
   WHERE (SELECT array_agg(och.politician_id) FROM essentials.office_current_holder och WHERE och.office_id = pl.office_id) = ARRAY[pl.new_pid]
     AND (SELECT och.term_start FROM essentials.office_current_holder och WHERE och.office_id = pl.office_id) = pl.term_start;
  IF n <> 52 THEN
    SELECT string_agg(pl.seat, ', ') INTO bad FROM _ca_0540_plan pl
     WHERE (SELECT array_agg(och.politician_id) FROM essentials.office_current_holder och WHERE och.office_id = pl.office_id) IS DISTINCT FROM ARRAY[pl.new_pid];
    RAISE EXCEPTION 'CA_0540 V1: only % of 52 offices name their incoming member from the planned day (wrong: %)', n, bad;
  END IF;

  -- V2: every outgoing term ends on 2026-11-03 with its planned how_ended and the slot in its source.
  SELECT count(*) INTO n FROM _ca_0540_plan pl JOIN essentials.office_terms ot ON ot.id = pl.old_term_id
   WHERE NOT pl.is_fill AND ot.term_end = pl.close_on AND ot.how_ended = pl.how_ended
     AND ot.source LIKE '%| closed CA_0540: term ended%';
  IF n <> 48 THEN RAISE EXCEPTION 'CA_0540 V2: only % of 48 outgoing terms end on their planned day with their planned reason', n; END IF;

  -- V3: exactly 52 terms carry the plan source, each with the planned start and how_started.
  SELECT count(*) INTO n FROM essentials.office_terms ot JOIN _ca_0540_plan pl ON pl.office_id = ot.office_id
   WHERE ot.source = pl.src AND ot.politician_id = pl.new_pid AND ot.term_start = pl.term_start
     AND ot.how_started = pl.how_started AND ot.term_end IS NULL AND ot.start_precision = 'day';
  IF n <> 52 THEN RAISE EXCEPTION 'CA_0540 V3: % new terms match the plan, expected 52', n; END IF;

  -- V4: both chambers whole after (Senate 39 apart), and nobody holds two seats in them.
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'FL' AND dd.district_type IN ('STATE_UPPER', 'STATE_LOWER') AND och.politician_id IS NOT NULL;
  IF n <> 159 THEN RAISE EXCEPTION 'CA_0540 V4: FL Legislature has % held seats after, expected 159', n; END IF;
  SELECT count(DISTINCT och.politician_id) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'FL' AND dd.district_type IN ('STATE_UPPER', 'STATE_LOWER');
  IF n <> 159 THEN RAISE EXCEPTION 'CA_0540 V4: % distinct people hold the 159 held FL seats: someone holds two', n; END IF;

  -- V5: no outgoing member who did not move still holds any current seat; each mover holds exactly one, its Senate seat.
  SELECT count(*) INTO n FROM _ca_0540_plan pl JOIN essentials.office_current_holder och ON och.politician_id = pl.old_pid
   WHERE NOT EXISTS (SELECT 1 FROM _ca_0540_plan pm WHERE pm.new_pid = pl.old_pid);
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0540 V5: % outgoing members still hold a current seat', n; END IF;
  SELECT count(*) INTO n FROM _ca_0540_plan pl JOIN essentials.office_current_holder och ON och.politician_id = pl.new_pid AND och.office_id = pl.office_id
   WHERE NOT pl.is_new AND (SELECT count(*) FROM essentials.office_current_holder ch2 WHERE ch2.politician_id = pl.new_pid) = 1;
  IF n <> 4 THEN RAISE EXCEPTION 'CA_0540 V5: only % of 4 chamber-movers hold exactly their Senate seat', n; END IF;

  -- V6: drift: unflagged unchanged; flagged down by exactly the 4 filled seats; no plan office flagged vacant.
  SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged INTO dr
    FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;
  SELECT * INTO b FROM _ca_0540_drift;
  IF dr.unflagged <> b.unflagged OR dr.flagged <> b.flagged - 4 THEN
    RAISE EXCEPTION 'CA_0540 V6: drift % / % / % -> % / % / % (expected unflagged unchanged, flagged -4)', b.total, b.flagged, b.unflagged, dr.total, dr.flagged, dr.unflagged;
  END IF;
  SELECT count(*) INTO n FROM essentials.offices WHERE id IN (SELECT office_id FROM _ca_0540_plan) AND (is_vacant OR vacant_since IS NOT NULL);
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0540 V6: % plan offices still flagged vacant', n; END IF;

  -- V7: 48 new people exist, active, named as planned.
  SELECT count(*) INTO n FROM _ca_0540_plan pl JOIN essentials.politicians p ON p.id = pl.new_pid
   WHERE pl.is_new AND p.is_active AND p.full_name = pl.new_full AND p.first_name = pl.new_first AND p.last_name = pl.new_last;
  IF n <> 48 THEN RAISE EXCEPTION 'CA_0540 V7: % of 48 new people exist as planned', n; END IF;

  -- V8: each fill seat holds exactly one term (its new member's), so nothing covers its empty days; Senate 39 is
  -- still the termless seat vacant since 2026-08-26.
  SELECT count(*) INTO n FROM _ca_0540_plan pl WHERE pl.is_fill
     AND (SELECT count(*) FROM essentials.office_terms ot WHERE ot.office_id = pl.office_id) = 1;
  IF n <> 4 THEN RAISE EXCEPTION 'CA_0540 V8: only % of 4 fill seats hold exactly one term', n; END IF;
  SELECT count(*) INTO n FROM essentials.offices o
   WHERE o.id = (SELECT o.id FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
            WHERE upper(o.representing_state) = 'FL' AND dd.district_type = 'STATE_UPPER' AND dd.label = 'State Senate District 39') AND o.is_vacant AND o.vacant_since::date = DATE '2026-08-26'
     AND NOT EXISTS (SELECT 1 FROM essentials.office_terms ot WHERE ot.office_id = o.id);
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0540 V8: Senate 39 is no longer the termless seat vacant since 2026-08-26'; END IF;

  RAISE NOTICE 'CA_0540: 48 FL seats re-seated (4 chamber-movers) and 4 empty House seats filled (48 new people); Senate 39 + House 120 held, Senate 39 vacant; drift unflagged unchanged at %', dr.unflagged;
END $$;

COMMIT;
