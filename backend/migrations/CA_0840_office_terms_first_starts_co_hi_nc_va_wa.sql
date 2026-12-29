BEGIN;

-- =============================================================================
-- CA_0840: twenty-three local bodies in Colorado, Hawaii, North Carolina, Virginia and Washington: when each official first took the seat they hold now, who has changed, and who takes office in January 2027
-- =============================================================================
-- Created 2026-12-29 with Chris Andrews. Steward slot CA_0840 (CA_ = Chris Andrews).
-- Why: "Since" on a profile = when the person first took the office they hold now (ruling, Chris, 2026-12-28; backend/src/lib/officeSince.ts).
-- Bodies: Boulder and Colorado Springs; Boulder, El Paso, Fremont and Jefferson counties (CO); Honolulu (HI); Asheville, Durham, Buncombe and Durham counties (NC);
--   Alexandria, Falls Church, the Alexandria, Falls Church, Loudoun and Virginia Beach school boards (VA); Seattle, Redmond, Bainbridge Island, Duvall, King and Kitsap counties (WA).
--   210 officials. Evidence per person: backend/data/office-since/2026-12-29-five-states-check.json
-- 1. 50 terms with no start get one. OLD VALUES: term_start NULL, start_precision as in ca_0840_starts (rows with a NULL old_start).
-- 2. 48 starts corrected or made exact. OLD VALUES -> new:
--     Cynthia Braddock (Boulder County): 2017-01-01 year -> 2017-01-01 month
--     Jeff Martin (Boulder County): 2024-02-01 month -> 2024-02-15 day
--     Paul Weissmann (Boulder County): 2015-01-13 day -> 2015-01-01 month
--     Lauren Nelson (El Paso County): 2025-06-01 month -> 2025-06-24 day
--     Emily Russell-Kinsley (El Paso County): 2025-01-01 year -> 2025-01-01 day
--     Kevin Grantham (Fremont County): 2019-01-01 year -> 2021-01-12 day
--     Debbie Bell (Fremont County): 2011-01-01 month -> 2011-01-11 day
--     Dwayne McFall (Fremont County): 2017-01-01 year -> 2017-01-10 day
--     Justin D Grantham (Fremont County): 2019-01-01 year -> 2019-01-01 month
--     Rachel Zenzinger (Jefferson County): 2025-01-01 year -> 2025-01-01 month
--     Andy Kerr (Jefferson County): 2021-01-01 year -> 2021-01-01 month
--     Lesley Dahlkemper (Jefferson County): 2019-01-01 year -> 2019-01-08 day
--     Amanda Gonzalez (Jefferson County): 2023-01-01 year -> 2023-01-10 day
--     Jerry DiTullio (Jefferson County): 2019-01-01 year -> 2019-01-08 day
--     Amanda Edwards (Buncombe County): 2024-12-01 month -> 2024-12-02 day
--     Jennifer Horton (Buncombe County): 2024-12-01 month -> 2024-12-02 day
--     Terri Wells (Buncombe County): 2020-12-01 month -> 2024-12-02 day
--     Jean Marie Christy (Buncombe County): 2023-01-01 year -> 2023-04-01 day
--     Drew Reisinger (Buncombe County): 2012-01-01 year -> 2011-01-01 year
--     Quentin E. Miller (Buncombe County): 2018-01-01 year -> 2018-12-03 day
--     Sage Turner (Asheville): 2020-12-01 month -> 2020-12-01 day
--     Maggie Ullman (Asheville): 2022-12-01 month -> 2022-12-06 day
--     S. Antanette Mosley (Asheville): 2020-09-01 month -> 2020-09-22 day
--     Bo Hess (Asheville): 2024-12-01 month -> 2024-12-02 day
--     Sharon Felton (Virginia Beach City Public Schools): 2025-01-01 month -> 2025-01-01 day
--     Rose Dwyer (Virginia Beach City Public Schools): 2025-01-01 month -> 2025-01-01 day
--     Kathleen Brown (Virginia Beach City Public Schools): 2023-01-01 month -> 2023-01-01 day
--     Kimberly A. Melnyk (Virginia Beach City Public Schools): 2015-01-01 month -> 2023-01-01 day
--     Mark Bohenstiel (Virginia Beach City Public Schools): 2025-01-01 month -> 2025-01-01 day
--     Alveta J. Green (Virginia Beach City Public Schools): 2024-11-01 month -> 2024-11-15 day
--     Melinda Rogers (Virginia Beach City Public Schools): 2025-01-01 month -> 2025-01-01 day
--     Michael Callan (Virginia Beach City Public Schools): 2023-01-01 month -> 2023-01-01 day
--     Matt Cummings (Virginia Beach City Public Schools): 2025-01-01 month -> 2025-01-01 day
--     David Culpepper (Virginia Beach City Public Schools): 2023-01-01 month -> 2023-01-01 day
--     Carolyn D. Weems (Virginia Beach City Public Schools): 2002-07-01 month -> 2023-01-01 day
--     Wendy Jacobs (Durham County): 2012-01-01 year -> 2012-12-03 day
--     Thomas Waters (City and County of Honolulu): 2019-05-01 month -> 2019-05-08 day
--     Tyler Dos Santos-Tam (City and County of Honolulu): 2023-01-02 day -> 2022-11-29 day
--     Val Aquino Okimoto (City and County of Honolulu): 2023-01-02 day -> 2022-11-29 day
--     Eddie Lin (Seattle): 2026-01-01 day -> 2025-11-25 day
--     Rod Dembowski (King County): 2013-01-01 year -> 2013-02-11 day
--     Steffanie Fain (King County): 2026-01-01 day -> 2025-11-25 day
--     Claudia Balducci (King County): 2016-01-01 year -> 2016-01-01 month
--     Pete von Reichbauer (King County): 1994-01-01 year -> 1994-01-01 month
--     Teresa Mosqueda (King County): 2024-01-01 day -> 2024-01-09 day
--     Reagan Dunn (King County): 2005-01-01 year -> 2006-01-01 month
--     Julie Wise (King County): 2016-01-01 year -> 2016-01-01 month
--     Patti Cole-Tindall (King County): 2022-05-01 month -> 2022-05-24 day
-- 3. 4 rows ADDED for unbroken service before the first term we held (which stays; the new row ends the day before it):
--     Michael T. Dougherty (Boulder County): from 2018-03-01 (day)
--     Adam Olen (Duvall): from 2025-04-01 (day)
--     Ronn Mercer (Duvall): from 2022-01-18 (day)
--     Mike Supple (Duvall): from 2022-11-01 (day)
-- 4. 10 seats that changed hands in November and December 2026. OLD VALUES: each outgoing term had term_end NULL and how_ended NULL (term ids in ca_0840_turn).
--     Boulder: Taishya Adams -> Jill Grano, 2026-12-03 (day)
--     Buncombe County: Al Whitesides -> Anna Stearns, 2026-12-07 (day)
--     Buncombe County: Martin Moore -> Lonnie Israel, 2026-12-07 (day)
--     Buncombe County: Drew Ball -> Al Whitesides, 2026-12-07 (day)
--     Asheville: Esther E. Manheimer -> Kim Roney, 2026-12-08 (day)
--     Asheville: Sheneika Smith -> Drew Ball, 2026-12-08 (day)
--     Asheville: Kim Roney -> Jeffrey Burroughs, 2026-12-08 (day)
--     Seattle: Debora Juarez -> Nilu Jenks, 2026-11-24 (day)
--     King County: Rhonda Lewis -> Rebecca Saldaña, 2026-11-24 (day)
--     Kitsap County: Penelope Sapp -> Brandon L. Myers, 2026-11-24 (month)
-- 5. 20 people who take office in January 2027, stored now with that date as CA_0838 did: the seat changes by itself on the day. OLD VALUES as in 4.
--     Virginia Beach City Public Schools: Kimberly A. Melnyk -> Zachery C. Taylor, 2027-01-01 (day)
--     Virginia Beach City Public Schools: Michael Callan -> Antoinette D. Kahan, 2027-01-01 (day)
--     Virginia Beach City Public Schools: David Culpepper -> Natalie L. Bray, 2027-01-01 (day)
--     Virginia Beach City Public Schools: Kathleen Brown -> Betty J. Spencer, 2027-01-01 (day)
--     King County: John Wilson -> Rob Foxcurran, 2027-01-01 (day)
--     Kitsap County: Phil Cook -> Michael Simonds, 2027-01-01 (day)
--     Kitsap County: Chad M. Enright -> Joe Lombardi, 2027-01-01 (day)
--     City and County of Honolulu: Thomas Waters -> Trevor Ozawa, 2027-01-02 (day)
--     Boulder County: Paul Weissmann -> Rachel Friend, 2027-01-01 (month)
--     Boulder County: Lee Stadele -> Kayce D. W. Keane, 2027-01-12 (day)
--     El Paso County: Holly Williams -> Ryan Graham, 2027-01-12 (day)
--     El Paso County: Lauren Nelson -> Yolanda L. Avila, 2027-01-12 (day)
--     El Paso County: Mark Flutcher -> Becky Fuller, 2027-01-12 (day)
--     Fremont County: Debbie Bell -> Gregory Carlson, 2027-01-12 (day)
--     Fremont County: Allen Cooper -> Greg Owen, 2027-01-12 (day)
--     Jefferson County: Lesley Dahlkemper -> Lisa Cutter, 2027-01-12 (day)
--     Jefferson County: Amanda Gonzalez -> Nicole Hensel, 2027-01-12 (day)
--     Jefferson County: Jerry DiTullio -> Eric Proctor, 2027-01-01 (month)
--     Jefferson County: Annette Cannon -> Nick Lobello, 2027-01-12 (day)
--     Jefferson County: Scot Kersgaard -> Andy Kerr, 2027-01-12 (day)
--    Colorado: second Tuesday in January = 2027-01-12, as in 2019, 2021, 2023 and 2025; treasurers start at the beginning of the year (day not proven, so month).
--    Washington: January 1 after the election (RCW 29A.60.280). Virginia Beach: current terms end 2026-12-31. Honolulu: January 2.
-- 6. Boulder's empty council seat (Mark Wallach resigned 2026-07-23): Sam Fuqua, 2026-12-03. OLD VALUES: is_vacant true, vacant_since 2026-07-24.
-- Kitsap sheriff: Sapp's term is closed 2026-08-23. Ken Dickinson was interim sheriff from August 2026 until the election was certified; he gets no row. Myers: no oath day found, so month.
-- 7. Four re-elected Kitsap officers (Walters, Andrews, Lewis, Boissonneau) had a term ending 2026-12-31 and would have gone blank on January 1. OLD VALUE: term_end 2026-12-31, now 2030-12-31.
--    Cook and Enright (Kitsap) already ended 2026-12-31 (kept); their successors follow in 5.
-- Wells (Buncombe) moved from District 1 to 2, Weems and Melnyk (Virginia Beach) from the old seats to numbered districts first used in the 2022 election: a new number is a new seat,
--   so their starts move LATER. Whitesides moved from District 1 to 3 in December 2026.
-- Loudoun school board: 2024-01-01 and 2026-01-01 are the legal start of the term and stay; the oaths were on 2024-01-02 and 2026-01-06.
-- Saldana: her state Senate term already ends 2027-01-10 in our data and is not touched.
-- NOT DONE: Kerr's county commission seat (Jefferson District 2) and Cutter's state Senate seat fall empty about 2027-01-12: vacate on the day, not before.
--
-- ROLLBACK: delete the terms whose source starts 'CA_0840: '; set term_start / start_precision back from ca_0840_starts;
--   for ca_0840_turn set term_end and how_ended to NULL; delete the 20 new politicians (source ends '(CA_0840)'); cut every source at ' | CA_0840';
--   Boulder seat 88f4bd55-c862-4b07-84d2-80fe7acd6dae: is_vacant true, vacant_since 2026-07-24; Sapp: term_end NULL; the four Kitsap terms in 7: term_end 2026-12-31; Cook and Enright keep term_end 2026-12-31.
-- NOT RE-RUNNABLE by design: P1 refuses once the rows have moved.
-- STATUS: see the PR; applied by hand with npm run db:apply-public.
-- @profile-decision: follow-up — Sam Fuqua, Jill Grano, Anna Stearns, Lonnie Israel, Jeffrey Burroughs, Zachery C. Taylor, Antoinette D. Kahan, Natalie L. Bray, Betty J. Spencer, Trevor Ozawa, Rachel Friend, Kayce D. W. Keane, Ryan Graham, Yolanda L. Avila, Becky Fuller, Gregory Carlson, Greg Owen, Nicole Hensel, Eric Proctor, Nick Lobello; and Whitesides, Roney, Ball, Jenks, Saldaña, Myers, Foxcurran, Simonds, Lombardi, Cutter, Kerr for their new offices
-- =============================================================================

CREATE TEMP TABLE ca_0840_starts (office_id uuid, politician_id uuid, term_id uuid, full_name text, old_start date, old_precision text, old_end date,
  new_start date, new_precision text, how_started text, evidence text) ON COMMIT DROP;
INSERT INTO ca_0840_starts VALUES
  ('15b70dc1-81ac-4685-9738-f37ef98a6911', '044157cd-d118-4fe1-beb3-2197e1731546', 'df542eae-4785-4925-8ecf-6ae68f501f71', 'Lee Stadele', NULL, 'unknown', NULL, '2015-01-01', 'month', 'elected', 'assets.bouldercounty.gov/wp-content/uploads/2017/06/2014-election-primary-official-results.pdf; assets.bouldercounty.gov/wp-content/uploads/2017/06/2014-election-general-official-results.pdf'),
  ('2bf002d9-27ac-4ede-ab58-52182f008ba0', 'ede0f086-ac01-4917-86ab-d31a2ba36731', '18737b47-3fa4-4970-8bb5-35f40532d8d6', 'Stacey Seifert', NULL, 'unknown', NULL, '2007-01-01', 'month', 'elected', 'fremontcountyco.gov/node/18038; fremontcountyco.gov/assessor/past-assessors'),
  ('60b5b1f1-2dc5-4be9-bc31-c9a970e7e997', '68fe89b0-dc98-4cd7-a316-864b5ccac098', '7df17e56-1186-4a9e-a90d-d429fb01cbbe', 'Randy Keller', NULL, 'unknown', NULL, '2015-01-13', 'day', 'elected', 'fremontcountyco.gov/node/17979; fremontcountyco.gov/coroner/past-coroners'),
  ('9b998362-aed8-4296-963b-cd57fb6455ab', '5d6d011f-992a-4421-a7ab-1742d5af85fc', '3cabad4f-0b62-46e3-8c52-54ee7f0e0d0c', 'Allen Cooper', NULL, 'unknown', NULL, '2019-01-08', 'day', 'elected', 'koaa.com/news/covering-colorado/2019/01/08/county-officials-around-southern-colorado-are-sworn-in; fremontcountyco.gov/sites/default/files/elections/results/Official%20Results_0.pdf'),
  ('3d2f3cf9-8d2a-456a-8786-90f00c39db6d', '0659f08e-c369-4ddf-bc58-bbc190a3e795', 'c3e01de7-87bd-401d-b2e4-2e7ca59768fa', 'Kathy Elliott', NULL, 'unknown', NULL, '2015-01-05', 'day', 'elected', 'fremontcountyco.gov/node/17979; fremontcountyco.gov/treasurer/past-treasurers'),
  ('04c90768-1467-4dcc-9f49-ec8b928dbd20', '090c52f4-bcb2-4fcb-9368-6d6a8a213cfe', '344ae05f-bd20-43c3-9e8d-9a16a4dfb36c', 'Scot Kersgaard', NULL, 'unknown', NULL, '2019-01-08', 'day', 'elected', 'mymountaintown.com/forum/5-community-news-events-and-calendar/332588-jefferson-county-swearing-in-for-newly-elected-re-elected-off; jeffco.us/DocumentCenter/View/29487/Jefferson-County-Assessors'),
  ('928682fd-d8e2-424c-89ba-c42069a35188', '21eedc69-275a-47ff-b272-2a9a32ef6eaa', '1fb1a73f-e09e-43b7-9ade-2e1b9cf59c33', 'Annette Cannon', NULL, 'unknown', NULL, '2019-01-08', 'day', 'elected', 'mymountaintown.com/forum/5-community-news-events-and-calendar/332588-jefferson-county-swearing-in-for-newly-elected-re-elected-off; jeffco.us/DocumentCenter/View/29490/Jefferson-County-Coroners'),
  ('898f6745-2a7a-44ef-b772-8e0f5ef0ce2c', 'e68e4bc0-65b4-40f6-be8b-2a7d01df6690', '432cabd1-fbcf-4d97-96b6-4bf5714ef67c', 'Alexis King', NULL, 'unknown', NULL, '2021-01-01', 'month', 'elected', 'firstda.co/?p=399; jeffco.us/DocumentCenter/View/29484/First-Judicial-District-Attorneys'),
  ('36391c03-180e-45b0-8557-6543f3fd896c', '484726a4-3ccf-4b12-9dea-0aad1f6151a4', '77bc4225-1a19-4d33-935d-0ae1eba2b4ee', 'Regina "Reggie" Marinelli', NULL, 'unknown', NULL, '2023-01-10', 'day', 'elected', 'cbsnews.com/colorado/news/jefferson-county-sheriff-regina-marinelli-oath-office; jeffco.us/DocumentCenter/View/29492/Jefferson-County-Sheriffs'),
  ('2410106b-62c3-4ba8-8172-32f74a06a26b', '55c10e1d-a780-4b70-a731-0b1ade8bdeaa', 'f3985a2f-3ff0-41b1-a3fa-a9089d6ee299', 'Robert Hennessy', NULL, 'unknown', NULL, '2021-01-01', 'month', 'elected', 'jeffco.us/DocumentCenter/View/29485/Jefferson-County-Surveyors'),
  ('c945017d-01be-47f5-b0ed-736747a184ae', 'b40e4216-08aa-4b4f-a6e1-0ca75331d05f', '8ab31988-2ed3-4c1f-9f3b-23ef1ba6a71b', 'Michelle Rief', NULL, 'unknown', NULL, '2019-01-07', 'day', 'elected', 'm.connectionnewspapers.com/news/2019/jan/14/taking-control-alexandria; thezebra.org/2023/07/26/rief-chair-school-board/'),
  ('dd4014fb-6a69-470c-a640-a91811f9e3c2', '6025b714-c80e-4613-9da8-f5e6b66c4384', '0a1934a9-6442-47b1-915c-22c10705d40c', 'Ashley Simpson Baird', NULL, 'unknown', NULL, '2022-01-04', 'day', 'elected', 'patch.com/virginia/oldtownalexandria/new-members-sworn-alexandria-school-board; alxnow.com/2022/01/05/new-alexandria-school-board-gets-sworn-into-office-virtually/'),
  ('097071f4-2d67-4e0c-8c14-a716dbaaf3a4', '4fc3ad7a-5aa7-4394-8654-0e79c6c2f671', '4249e589-a815-48f5-9cb9-1d001595118d', 'Alexander Crider Scioscia', NULL, 'unknown', NULL, '2025-01-06', 'day', 'elected', 'thezebra.org/2025/01/06/school-board-2025/; patch.com/virginia/oldtownalexandria/new-returning-alexandria-school-board-members-welcomed-2025'),
  ('b7a3bfad-efa3-4f06-9f52-70aa2fd2153b', 'ee18fc57-9d65-4f6a-a376-035539ff3e79', '095551ca-7933-4e87-92ea-4efe5b31985d', 'Ryan Reyna', NULL, 'unknown', NULL, '2025-01-06', 'day', 'elected', 'thezebra.org/2025/01/06/school-board-2025/; patch.com/virginia/oldtownalexandria/new-returning-alexandria-school-board-members-welcomed-2025'),
  ('cc4aa9a7-ccfc-4b62-82db-6476b304c65a', '24088e84-a138-4374-9117-1e136669890e', '050f6c7f-405d-4485-9012-6a9d808d60fd', 'Donna Kenley', NULL, 'unknown', NULL, '2025-01-06', 'day', 'elected', 'thezebra.org/2025/01/06/school-board-2025/; patch.com/virginia/oldtownalexandria/new-returning-alexandria-school-board-members-welcomed-2025'),
  ('cdce5019-8d9a-4fa2-bf54-943a9be20adb', 'c81b3c02-aac0-440b-90d3-4dd33a326af3', '42c576ac-02c4-4a2a-9c75-049163a9da44', 'Kelly Carmichael Booz', NULL, 'unknown', NULL, '2022-01-04', 'day', 'elected', 'patch.com/virginia/oldtownalexandria/new-members-sworn-alexandria-school-board; alxnow.com/2022/01/05/new-alexandria-school-board-gets-sworn-into-office-virtually/'),
  ('8eca9286-394a-4a14-bd1e-4a457fce6c5a', '3ce0d684-b942-4a13-844f-720220d37de8', 'cc64944b-71b2-4c7a-89d2-3bb8b0b0dbcc', 'Tim Beaty', NULL, 'unknown', NULL, '2024-01-18', 'day', 'elected', 'alxnow.com/2024/01/19/former-teamster-and-substitute-teacher-tim-beaty-sworn-in-to-alexandria-school-board/; patch.com/virginia/oldtownalexandria/new-returning-alexandria-school-board-members-welcomed-2025'),
  ('b3bdf764-f859-48c0-a635-7a3edf2f31f7', 'd2a8a3c6-4383-4764-a009-d3c72f340d88', 'd4383e2b-4fbc-4910-b8c3-b17defc4f921', 'Abdulahi Abdalla', NULL, 'unknown', NULL, '2025-01-06', 'day', 'elected', 'thezebra.org/2025/01/06/school-board-2025/; patch.com/virginia/oldtownalexandria/new-returning-alexandria-school-board-members-welcomed-2025'),
  ('1f44563b-4a3b-45fb-808f-8e434fc5c1ca', '0cd3dd1e-34ab-4380-a476-b935d6ff1a2d', '595d32fa-4da5-4b1d-a7af-4938837a3959', 'Christopher Harris', NULL, 'unknown', NULL, '2022-01-04', 'day', 'elected', 'alxnow.com/2022/01/05/new-alexandria-school-board-gets-sworn-into-office-virtually/; alxnow.com/?p=84268'),
  ('258344e9-4943-44c2-b3fb-b8a229edb74b', 'cc96438c-0f0f-4824-98ae-8997aedfa496', '7617fb49-1763-4cd3-accf-55167e6d857e', 'Jacinta E. Greene', NULL, 'unknown', NULL, '2025-01-02', 'day', 'elected', 'm.connectionnewspapers.com/news/2025/jan/09/gaskins-makes-history-new-council-is-sworn-in; alexandriava.gov/Council'),
  ('18d5da39-14ad-40ce-a9af-27ddb17bd87c', 'edbf3aa4-b992-4ed8-85a9-7189642b517c', '1ec551a6-a800-4a01-9410-0be41bb49c41', 'Sandy Marks', NULL, 'unknown', NULL, '2026-05-12', 'day', 'elected', 'alxnow.com/2026/05/13/sandy-marks-sworn-into-alexandria-city-council-creating-historic-first-ever-female-majority/'),
  ('a2977bc9-82e3-4fac-9672-3ed9de217a8d', 'ffd87afa-bc0a-43b8-a15c-2eb3f2f83186', '76a82411-6663-4701-8e23-b76be76539c9', 'Abdel-Rahman Elnoubi', NULL, 'unknown', NULL, '2025-01-02', 'day', 'elected', 'm.connectionnewspapers.com/news/2025/jan/09/gaskins-makes-history-new-council-is-sworn-in; alexandriava.gov/Council'),
  ('71c55981-b64d-4b7f-a6e0-f50c752b8568', '5054e061-1c2b-4158-bfd7-b4ed36b544a0', '7f075e58-9e7e-4d29-a7dc-f95e1f95aaa2', 'John Chapman', NULL, 'unknown', NULL, '2013-01-02', 'day', 'elected', 'media.alexandriava.gov/archives/news/2012/12-27/68252/archive.html; m.connectionnewspapers.com/news/2013/jan/10/one-party-rule-takes-hold-alexandria-city-hall'),
  ('1849fdaa-7e89-4d24-b055-e8379e0d3750', 'ce2be866-a3aa-493b-8475-4a051bcc2461', '5ce726df-6e05-49e0-a016-a9c9a8d41fb8', 'Sarah Bagley', NULL, 'unknown', NULL, '2022-01-03', 'day', 'elected', 'alxnow.com/2022/01/04/alexandria-mayor-and-new-city-council-virtually-sworn-into-office/; alexandriava.gov/Council'),
  ('229d31cd-ee8f-415e-adca-28eeed28c3fb', 'b5ff1baa-42fa-440d-a9a5-e84ded256ac1', '668c0a6f-0056-463b-b093-6a18b85a8fb0', 'Canek Aguirre', NULL, 'unknown', NULL, '2019-01-02', 'day', 'elected', 'm.connectionnewspapers.com/news/2019/jan/14/taking-control-alexandria'),
  ('1853d973-33f4-4ffa-9293-07cd797f0318', 'c217f344-476f-4b84-90bc-6c731bfb4161', '956ca7cc-09d5-4751-9db3-fe521bc9fd89', 'Alyia Gaskins', NULL, 'unknown', NULL, '2025-01-02', 'day', 'elected', 'alxnow.com/?p=47012; alexandriava.gov/Council'),
  ('da4c849b-88fe-454a-9511-78dde44923d5', '6c768d91-13b0-4d72-b6c7-cd307450c94e', '007a1fa0-5ad4-4eb3-baf0-a385306df42d', 'Marybeth Connelly', NULL, 'unknown', NULL, '2014-01-01', 'day', 'elected', 'fcnp.com/2013/12/10/four-newly-elected-f-c-council-members-sworn-in-in-ceremony-monday-night/; fallschurchva.gov/384/City-Council'),
  ('f60a2db8-fd95-4fef-9c61-62f582d594eb', '303d160a-2d07-4bfd-b489-bd0ebc6b5b6a', '3fc57989-13f6-4e9e-bfd9-d61fed2ef226', 'Justine Underhill', NULL, 'unknown', NULL, '2024-01-01', 'month', 'elected', 'fcnp.com/2023/12/14/tarter-duncan-say-farewell-after-11-years-on-f-c-council/; fcnp.com/2024/01/11/letty-hardi-is-first-new-f-c-mayor-in-a-decade/'),
  ('8cb92697-43b1-419e-b87b-c586491f50fa', '49ea0854-0dad-4364-9889-881407357e6b', '6ae65932-f90b-45df-91b4-17e340f9a65a', 'Arthur Agin', NULL, 'unknown', NULL, '2026-01-01', 'month', 'elected', 'fcnp.com/2025/12/10/3-amazing-f-c-women-feted-for-their-service/; fallschurchindependent.com/f-c-city-council-elects-mayor-vice-mayor/'),
  ('c5334f77-ba3b-48af-9598-dba1ac1afd6f', 'dd270c74-28c5-4f73-885a-ce9cfb9d90c0', 'e67bf335-8eaa-4806-977b-566ce4b81753', 'Erin Flynn', NULL, 'unknown', NULL, '2024-01-01', 'month', 'elected', 'fcnp.com/2023/12/14/tarter-duncan-say-farewell-after-11-years-on-f-c-council/; fcnp.com/2024/01/11/letty-hardi-is-first-new-f-c-mayor-in-a-decade/'),
  ('1f62ed0d-a953-48be-9348-2905099adf51', 'a64fba6f-6d9a-4c51-81c7-688b11f3b7a1', '7e8974dd-e978-4494-a47d-df4bfa8a02e4', 'David Snyder', NULL, 'unknown', NULL, '1994-01-01', 'year', 'elected', 'fcnp.com/2010/02/16/snyder-formally-announces-candidacy-for-re-election-to-5th-fc-city-council-term/; new.patch.com/virginia/fallschurch/meet-candidate-david-f-snyder-falls-church-city-council'),
  ('f97f18f8-1cb8-49b5-94a8-ff9bc04871b9', '3b0bc7b5-c1c3-4e78-b92c-cd1e71cd3aab', '2128d351-af6e-4189-ba9a-c94e35fff0ca', 'Letty Hardi', NULL, 'unknown', NULL, '2016-01-01', 'month', 'elected', 'fcnp.com/2016/01/04/tarter-re-elected-falls-church-mayor-connolly-elected-vice-mayor; fallschurchindependent.com/f-c-city-council-elects-mayor-vice-mayor/'),
  ('d5c437ce-47f8-4346-9844-2cc7eb267350', '329c41b8-b486-4caa-ab08-0815e80e5e6d', 'e96b5078-9b92-4f7b-9ab4-554ef11c1102', 'Laura Downs', NULL, 'unknown', NULL, '2024-11-01', 'month', 'elected', 'fcnp.com/2024/11/05/downs-wins-special-fc-city-council-election/; arlnow.com/?p=340698'),
  ('76fd1a16-1593-4563-abe2-463111e9befc', '5d71aa54-9c6f-4117-ab11-aaecd02576dd', 'fa9efafe-8a23-4d07-b20e-cbeac4fc1407', 'Thomas D. Clinton', NULL, 'unknown', NULL, '2002-01-01', 'month', 'elected', 'fallschurchva.gov/COR; fcnp.com/2013/09/11/tom-clintons-very-good-year-2-major-awards-4th-term-run/'),
  ('dcdddf78-0ffb-4045-8967-617b16a99430', '0f21d668-94d3-44a7-a937-f9e5e17aa9bd', '9684ac84-7ed8-4445-bac6-5cec5299f684', 'Metin A. Cay', NULL, 'unknown', NULL, '2022-01-01', 'month', 'elected', 'patch.com/virginia/fallschurch/falls-church-election-2021-results-city-council-school-board; fcnp.com/2020/08/18/f-c-sheriff-stephen-bittle-retires-after-54-years-service'),
  ('6b071ada-0b1a-42e9-b7cf-f3464344a11f', '9330c8ba-8a56-4a20-b1c4-d914ae318a4a', 'fdc569c5-9b0f-4c4c-9600-637d4b6630f2', 'Jody Acosta', NULL, 'unknown', NULL, '2014-07-16', 'day', 'appointed', 'fcnp.com/2014/07/09/longtime-aide-jody-acosta-to-fill-in-for-kaye-seek-election/; fcnp.com/2014/07/16/acosta-sworn-in-as-f-c-treasurer/'),
  ('091fd96a-0d35-438e-ad12-f8a36502841b', '00d8394c-2579-4ea1-ab9e-7fc0342ce780', 'da239306-c697-4890-b83e-e5b237886c9d', 'Kathleen Tysse', NULL, 'unknown', NULL, '2022-01-01', 'month', 'elected', 'fcnp.com/2021/11/04/f-c-election-women-now-in-charge/; fallschurchindependent.com/f-c-c-school-board-member-sherwood-launches-re-election-bid/'),
  ('4e7b1f83-96c9-4ea1-8162-5e6f89cb4c2b', '46156127-79ab-4c99-84f7-fb395dc73451', 'f8537058-e9e5-4c16-9181-825e5cedf2fe', 'Amie Murphy', NULL, 'unknown', NULL, '2024-01-01', 'month', 'elected', 'patch.com/virginia/fallschurch/falls-church-school-board-election-results-3-candidates-3-seats; fccps.org/page/school-board'),
  ('e7d7cb8e-a73d-48be-b032-b6bba373574d', '42bf1f32-be28-4bf5-ad52-2ce20eccd799', '5e363e0d-6e28-43ba-82f9-ae8ef0a4dd7b', 'MaryKate Hughes', NULL, 'unknown', NULL, '2026-01-01', 'month', 'elected', 'fcnp.com/2025/11/04/five-elected-to-falls-church-school-board/; fccps.org/page/school-board'),
  ('27806656-0735-4180-a897-e43d13a844b2', 'c8847593-774b-464d-abc5-43131461748e', 'd11be014-caf2-46c8-9cf5-58dcd9c6bc33', 'Lori Silverman', NULL, 'unknown', NULL, '2022-01-01', 'month', 'elected', 'fcnp.com/2021/11/04/f-c-election-women-now-in-charge/; fallschurchindependent.com/f-c-c-school-board-member-sherwood-launches-re-election-bid/'),
  ('830ee213-0862-433b-9938-ff45f7a010d6', '9c35ecae-dde5-4215-a2f1-92acccaac797', '748fcab4-c7fc-4b8d-8f91-959eaf1c39fd', 'Bethany Henderson', NULL, 'unknown', NULL, '2024-01-01', 'month', 'elected', 'patch.com/virginia/fallschurch/falls-church-school-board-election-results-3-candidates-3-seats; fccps.org/page/school-board'),
  ('a6ff1ede-23bd-498e-91bb-5a4d38f975c4', 'cca3a715-541a-4190-8007-db3e1c6c8de8', '2952d0ad-8e16-4216-b529-927650f86a1e', 'Jerrod Anderson', NULL, 'unknown', NULL, '2023-01-31', 'day', 'appointed', 'fcnp.com/2023/02/02/f-c-school-board-votes-6-1-for-jerrod-anderson-to-fill-slot/; patch.com/virginia/fallschurch/falls-church-school-board-election-results-3-candidates-3-seats'),
  ('cad80f96-8bd3-42ac-a5df-a9f509913dc5', 'fb6a3f98-a16d-4713-a6a2-aebfcf8b38d1', '9f960362-181b-472f-b970-66bef0f02d7b', 'Anne Sherwood', NULL, 'unknown', NULL, '2024-11-01', 'month', 'elected', 'fallschurchindependent.com/f-c-c-school-board-member-sherwood-launches-re-election-bid/; arlnow.com/?p=340698'),
  ('21efa4f4-6a0e-4c04-b098-5522f36dbe13', 'ac207480-9d05-4680-8ea1-d7e64750dec2', 'cf25d430-3639-469f-8daa-fdc6a0b731a8', 'Kirsten Hytopoulos', NULL, 'unknown', '2027-12-31', '2020-01-07', 'day', 'elected', 'bainbridgereview.com/2020/01/10/bainbridge-councilmembers-take-the-oath-photo-gallery/; kitsap.gov/auditor/Pages/cities.aspx'),
  ('8a280bd0-95df-4386-bc2f-3c5a9dcd5eae', '0b40c9c1-1d14-48d4-8a18-07f3a409f515', 'ae7bdb8a-7942-4da1-a5a6-9d72ce8d92db', 'Brenda Fantroy-Johnson', NULL, 'unknown', '2027-12-31', '2020-12-01', 'month', 'appointed', 'kitsap.gov/auditor/Pages/cities.aspx; bainbridgereview.com/2020/12/03/north-ward-council-vacancy-down-to-two-candidates/'),
  ('66b1cc1a-b1ae-469d-8344-001f3dcbdc8f', '579f8af4-303c-4a7d-87de-6c473b07d29a', '7dd5d643-8256-46dc-b31b-2902086577e3', 'Mike Nelson', NULL, 'unknown', '2029-12-31', '2026-01-13', 'day', 'elected', 'bainbridgereview.com/2026/01/15/new-bi-councilmembers-sworn-in-moriwaki-to-serve-as-mayor/; kitsap.gov/auditor/Pages/cities.aspx'),
  ('7e38b162-a64a-48fe-95a2-1a6e33036b18', 'ae3690f0-7157-4ba9-8bc3-1e6cb9e3a6b9', '700dcd33-f8bb-4302-a4c6-0e81d2105237', 'Leslie Schneider', NULL, 'unknown', '2027-12-31', '2018-05-01', 'month', 'appointed', 'bainbridgereview.com/2018/04/24/bainbridge-council-picks-schneider-as-its-newest-council-member/; kitsap.gov/auditor/Pages/cities.aspx'),
  ('b67335f0-30cf-4d12-973a-976313ddebd5', 'b6521cfc-06f3-4897-9499-73005a8f4ecd', 'ae843125-0cb2-4e2b-afe7-307f927a89af', 'Clarence Moriwaki', NULL, 'unknown', '2029-12-31', '2022-01-01', 'month', 'elected', 'kitsap.gov/auditor/Pages/cities.aspx'),
  ('105c126e-73b6-4841-bd54-ee2554b68833', '515c527b-c1ab-4b81-82c1-bb5dfc2f1ebd', '1c9079a2-136e-46a0-bdd4-026c0daa3bac', 'Ashley Mathews', NULL, 'unknown', '2027-12-31', '2024-01-09', 'day', 'elected', 'bainbridgereview.com/2024/01/07/councilmember-wants-to-be-a-light-in-community/; bainbridgereview.com/2024/01/07/light-agenda-for-bi-council-at-1st-meeting-of-2024/'),
  ('bed08a2c-2d5e-43c9-9bc4-73118f2f493d', '6fe01c62-6a73-418c-975c-c59ea55bc61f', '9ecae47f-71a1-4314-8186-a48dc6aafeb9', 'Lara Lant', NULL, 'unknown', '2029-12-31', '2026-01-13', 'day', 'elected', 'bainbridgereview.com/2026/01/15/new-bi-councilmembers-sworn-in-moriwaki-to-serve-as-mayor/; kitsap.gov/auditor/Pages/cities.aspx'),
  ('c098ef83-5ca1-46c3-8419-3838c03b5026', 'e0cffa50-fb65-48e1-b2aa-a799e5771440', 'c961538d-1b52-466b-97c3-5b9c9ac4eb0f', 'Cynthia Braddock', '2017-01-01', 'year', NULL, '2017-01-01', 'month', 'appointed', 'bouldercounty.gov/government/elected-officials/assessor/; content.govdelivery.com/accounts/COBOULDER/bulletins/17a08bc'),
  ('e6faac1b-1ce7-423f-a269-1c438d425f17', '6ad915a4-87c7-4ff2-a874-50e4f0ff75ad', 'ff88ac15-8150-445a-bed7-593e2e751cb3', 'Jeff Martin', '2024-02-01', 'month', NULL, '2024-02-15', 'day', 'appointed', 'bouldercounty.gov/news/new-boulder-county-coroner/'),
  ('429028df-e5c8-4295-bde3-5abd4d97efa0', '946283a5-c68a-4aa6-98a8-cd29e1a4a8eb', '9c2c2223-af08-4ff0-9c34-6ff3bffbf319', 'Paul Weissmann', '2015-01-13', 'day', NULL, '2015-01-01', 'month', 'elected', 'bouldercounty.gov/government/elected-officials/treasurer/; bouldercounty.gov/news/boulder-county-commissioners-deliver-2023-state-of-the-county-address-and-outline-priorities-ahead/'),
  ('87862e6f-084e-4c14-bf3f-6b1a29249b82', '77520046-7db1-4b94-bc9f-219b020b589a', 'f8c433cd-f3bb-45f2-86f0-a9b556356504', 'Lauren Nelson', '2025-06-01', 'month', NULL, '2025-06-24', 'day', 'appointed', 'bocc.elpasoco.com/district-5-commissioner/; elpasoco.com/ceremonial-swearing-in-welcomes-commissioner-lauren-nelson-to-board-of-county-commissioners/'),
  ('3328bce5-dddb-42f1-8f0d-4b70900f4c89', 'f1ba5661-3fd4-4eab-9fda-4cb316980159', '86c32e23-5a2e-4c80-8a78-d9df26984f5c', 'Emily Russell-Kinsley', '2025-01-01', 'year', NULL, '2025-01-01', 'day', 'appointed', 'elpasoco.com/dr-emily-russell-kinsley-takes-oath-as-el-paso-county-coroner/; koaa.com/news/covering-colorado/dr-emily-russell-kinsley-sworn-in-as-new-el-paso-county-coroner-monday'),
  ('2e828e45-6f8b-4503-a09e-ec95460317d8', 'bc6296a0-66f5-47af-b466-ae00998c3c02', '7b1a312e-d6cb-40ec-a347-4544e2921054', 'Kevin Grantham', '2019-01-01', 'year', NULL, '2021-01-12', 'day', 'elected', 'fremontcountyco.gov/node/17197; fremontcountyco.gov/commissioners/past-commissioners'),
  ('2b84ecd3-a79e-4119-805e-90a16440045c', 'e974ad99-dbbd-482a-9552-20df5ea34d63', '8be29cf0-a748-4173-a5c8-2fe62de7f5b3', 'Debbie Bell', '2011-01-01', 'month', NULL, '2011-01-11', 'day', 'elected', 'fremontcountyco.gov/node/17676; fremontcountyco.gov/node/17197'),
  ('b65b324d-906f-4c20-aedb-8c0b85debbcc', 'f3c5ace7-d05f-4dd8-b97c-a84c6cf83ec6', 'd29e3036-aedf-40e0-8a96-5faa564b9cf1', 'Dwayne McFall', '2017-01-01', 'year', NULL, '2017-01-10', 'day', 'elected', 'fremontcountyco.gov/node/18121; fremontcountyco.gov/commissioners/past-commissioners'),
  ('a766477c-84c2-4bec-bc1f-358cc9f53f45', '529ea77c-486c-43bf-b809-e7d858ad7d93', 'a158c1fd-a2db-4c36-be63-3a4dc9ae65f1', 'Justin D Grantham', '2019-01-01', 'year', NULL, '2019-01-01', 'month', 'elected', 'fremontcountyclerkco.gov/; fremontcountyco.gov/sites/default/files/elections/results/Official%20Results_0.pdf'),
  ('acacb7e3-db34-49ec-814e-3fde1bb13a04', '18afb4e1-8de0-46ac-b465-4a0a77d5d8b8', '35ba8a94-b05e-4761-bb1a-c7d23e7a594c', 'Rachel Zenzinger', '2025-01-01', 'year', NULL, '2025-01-01', 'month', 'elected', 'jeffco.us/4876/Rachel-Zenzinger-District-1; jeffco.us/3858/Past-Commissioners'),
  ('1bb2a14b-ab53-49eb-b5a3-d48de6c86ba0', '2a4f8c88-c969-4b8d-b51f-b8e2479cf956', '74a0c3bd-e4e5-4d0e-8da4-5cc09ce8380d', 'Andy Kerr', '2021-01-01', 'year', NULL, '2021-01-01', 'month', 'elected', 'jeffco.us/4228/Andy-Kerr-District-2; jeffco.us/3858/Past-Commissioners'),
  ('45140865-0255-40de-8777-2523b2890f4c', '0a783864-da54-4827-b2d1-a4f47caef97c', 'f0395b15-fbc6-4a8e-826d-0b686b036bcb', 'Lesley Dahlkemper', '2019-01-01', 'year', NULL, '2019-01-08', 'day', 'elected', 'mymountaintown.com/forum/5-community-news-events-and-calendar/332588-jefferson-county-swearing-in-for-newly-elected-re-elected-off; denvergazette.com/2026/07/23/jefferson-county-to-fill-commissioner-vacancy-after-dahlkemper-tapped-for-lieutenant-governor/'),
  ('4a624769-6c8d-415d-ba34-29b420f8a8bb', '7b61bc5e-e6eb-4761-9280-1bd5be66ff0b', '7cf7f3f6-96dc-44dc-a10b-d48ba05224de', 'Amanda Gonzalez', '2023-01-01', 'year', NULL, '2023-01-10', 'day', 'elected', 'jeffco.us/m/newsflash/Archive/Item/2004?arcId=4742; jeffco.us/DocumentCenter/View/29489/Jefferson-County-Clerk-and-Recorders'),
  ('d67f8534-61b3-422b-8ade-c7c791615550', '793a01fe-ca78-4d4b-9bba-81936cbdba46', 'f565f8b1-2ba2-4b17-9c4f-9f476fff9409', 'Jerry DiTullio', '2019-01-01', 'year', NULL, '2019-01-08', 'day', 'elected', 'mymountaintown.com/forum/5-community-news-events-and-calendar/332588-jefferson-county-swearing-in-for-newly-elected-re-elected-off; jeffco.us/809/Treasurer'),
  ('9221a59b-e0a8-4b52-a91c-6a101563cb1a', '9d213c47-7dc3-4363-bf01-c44cd0467158', 'e4d87055-088b-4839-92b9-ab967f40af1a', 'Amanda Edwards', '2024-12-01', 'month', NULL, '2024-12-02', 'day', 'elected', '828newsnow.com/?p=12803; bpr.org/bpr-news/2024-12-03/last-night-at-commission-amanda-edwards-jennifer-horton-are-sworn-into-new-leadership-roles'),
  ('7c8c00cb-ef4c-4c94-aa0d-bf96948869ec', '01f6ca01-b22e-4fe1-b210-e4a4a5151b76', '098c79aa-5d6f-41d2-a34a-60cb11cc1a97', 'Jennifer Horton', '2024-12-01', 'month', NULL, '2024-12-02', 'day', 'elected', '828newsnow.com/?p=12803; bpr.org/bpr-news/2024-12-03/last-night-at-commission-amanda-edwards-jennifer-horton-are-sworn-into-new-leadership-roles'),
  ('2c897e32-fa0b-460a-b91d-2ff28b9af4cf', '17040839-338d-406e-8048-ba7b6e4a70f3', '382644ac-99b9-42f8-8bba-cd3043bc8057', 'Terri Wells', '2020-12-01', 'month', NULL, '2024-12-02', 'day', 'elected', '828newsnow.com/?p=12803; s3.amazonaws.com/dl.ncsbe.gov/ENRS/2020_11_03/results_pct_20201103.zip'),
  ('7caa0a1e-f987-42cf-8002-7118fc57cb80', '25ed8dfc-83c0-42aa-8670-473564c056be', 'f30e58d9-ca1c-4fc6-a987-9ffae0a7c9f8', 'Jean Marie Christy', '2023-01-01', 'year', NULL, '2023-04-01', 'day', 'appointed', 'buncombebar.com/jean-marie-christy-appointed-as-superior-court-clerk/; s3.amazonaws.com/dl.ncsbe.gov/ENRS/2024_11_05/results_pct_20241105.zip'),
  ('cd7532b0-605d-4af6-a997-c1bef4a11d39', '6b214d6f-a910-4b0b-a975-fda5562bbaa2', 'fd403f75-4a2a-4b02-b690-c3f864b6ee72', 'Drew Reisinger', '2012-01-01', 'year', NULL, '2011-01-01', 'year', 'appointed', 'mds.marshall.edu/asa_conference/2015/full/87/'),
  ('63fa70b0-6c1f-496c-829d-c80f7a23206b', '22d149c9-9f77-44e9-8faa-328eb909c868', '985f2477-072b-41da-b6ab-669fc6a2c013', 'Quentin E. Miller', '2018-01-01', 'year', NULL, '2018-12-03', 'day', 'elected', 'bpr.org/news/2018-12-03/miller-sworn-in-as-buncombe-county-sheriff'),
  ('394daa41-cdd1-45b4-987c-edc11a32f580', 'ba76e3fa-2450-4c48-88bd-30c4f7e1698e', '2f9b1e2e-d062-44c1-91c0-c9cdb5596c2b', 'Sage Turner', '2020-12-01', 'month', NULL, '2020-12-01', 'day', 'elected', 'ashevillenc.gov/news/historic-all-woman-city-council-to-lead-ashevilles-government/; ashevillenc.gov/government/meet-city-council/'),
  ('18df7c1a-5be2-48a7-8688-ad94d45083d2', '75a15642-c10f-4a20-a934-129774d18829', '5ebc7120-940d-4f90-9c96-db06c53590e6', 'Maggie Ullman', '2022-12-01', 'month', NULL, '2022-12-06', 'day', 'elected', 'm.wlos.com/news/local/asheville-city-council-members-sworn-in-during-special-meeting-mayor-esther-manheimer-sheneika-smith-antanet; wunc.org/2026-12-09/new-leadership-takes-the-helm-at-asheville-city-hall'),
  ('ae0f41fb-9fb1-41b6-ac02-b7b52cd8ba3f', 'd9703ad7-643d-4ce0-9961-5500eae7fdd8', '8a7b4b2b-4528-47d5-a04b-a0a10a4c2764', 'S. Antanette Mosley', '2020-09-01', 'month', NULL, '2020-09-22', 'day', 'appointed', 'council-minutes-archive.ashevillenc.gov/Minutes.2020-09-22.pdf; wunc.org/2026-12-09/new-leadership-takes-the-helm-at-asheville-city-hall'),
  ('0425d8e9-a645-46d9-838d-fdb7f88fd9fa', '62b659e4-6bd3-46b9-8fae-4d92183b9a1e', 'c945dc25-1778-4556-bd73-98d8f9e0a91d', 'Bo Hess', '2024-12-01', 'month', NULL, '2024-12-02', 'day', 'elected', 'council-minutes-archive.ashevillenc.gov/Minutes.2024-12-02.pdf; ashevillenc.gov/government/meet-city-council/'),
  ('1f2c96e7-5ade-5aad-8327-3e43bb531b05', '718007cb-41cd-5e5e-8b89-fddd6b460ef1', '5baa07f5-8a05-41b4-bbf3-67ec27f49519', 'Sharon Felton', '2025-01-01', 'month', NULL, '2025-01-01', 'day', 'elected', 's3.us-east-1.amazonaws.com/virginia-beach-departments-docs/voter/Forms-and-Documents/Guide-to-Elected-Officials.pdf; wtkr.com/news/new-faces-expected-on-virginia-beach-school-board'),
  ('25e9e823-3983-538e-809b-04d220fb838d', 'd3fd9c85-f1e7-551c-a43b-51b2d840c4e0', 'b442add0-a8a8-47da-989a-b5ade3476a12', 'Rose Dwyer', '2025-01-01', 'month', NULL, '2025-01-01', 'day', 'elected', 's3.us-east-1.amazonaws.com/virginia-beach-departments-docs/voter/Forms-and-Documents/Guide-to-Elected-Officials.pdf; olhscurrent.org/26022/news/meet-the-new-vbcps-school-board-members/'),
  ('68e6f8e4-e22e-5560-a1ef-4f3abdc585c1', '3e74e711-c6c1-5e3b-8f47-25f1f0f3fc03', 'd1bdb262-215f-4e7e-83b6-dbec9013cf05', 'Kathleen Brown', '2023-01-01', 'month', NULL, '2023-01-01', 'day', 'elected', 's3.us-east-1.amazonaws.com/virginia-beach-departments-docs/voter/Forms-and-Documents/Guide-to-Elected-Officials.pdf; whro.org/education-news/2026-11-13/virginia-beach-school-board-could-see-power-shift-in-january'),
  ('cbe70f1d-a3a9-5d61-9da0-7087a628877e', '853c008a-d5bd-5700-8728-bb8f35b73921', '1dba7e6c-f529-419e-bb40-15dad981759d', 'Kimberly A. Melnyk', '2015-01-01', 'month', NULL, '2023-01-01', 'day', 'elected', 's3.us-east-1.amazonaws.com/virginia-beach-departments-docs/voter/Forms-and-Documents/Guide-to-Elected-Officials.pdf; whro.org/education-news/2026-11-13/virginia-beach-school-board-could-see-power-shift-in-january'),
  ('f1ac3324-317a-5420-9c35-b5909a612659', 'df08ad09-9459-53a1-ad87-81406a986bd5', 'c13ae365-e67b-4792-8429-fa29e04b2f09', 'Mark Bohenstiel', '2025-01-01', 'month', NULL, '2025-01-01', 'day', 'elected', 's3.us-east-1.amazonaws.com/virginia-beach-departments-docs/voter/Forms-and-Documents/Guide-to-Elected-Officials.pdf; olhscurrent.org/26022/news/meet-the-new-vbcps-school-board-members/'),
  ('88ff343a-165f-5be3-94ba-6bd51edd1147', '31702c5f-ed24-52f2-9746-f4b13331aa03', '2484994f-7901-412d-93ee-22804e571481', 'Alveta J. Green', '2024-11-01', 'month', NULL, '2024-11-15', 'day', 'elected', 's3.us-east-1.amazonaws.com/virginia-beach-departments-docs/voter/Forms-and-Documents/Guide-to-Elected-Officials.pdf; whro.org/education-news/2026-11-13/virginia-beach-school-board-could-see-power-shift-in-january'),
  ('23661b6c-2783-5f79-a778-6f495a5d1c17', 'f47ed783-a319-5805-8016-2d909597aea1', 'ed28f3a3-33c4-47bc-a878-128d298ab69f', 'Melinda Rogers', '2025-01-01', 'month', NULL, '2025-01-01', 'day', 'elected', 's3.us-east-1.amazonaws.com/virginia-beach-departments-docs/voter/Forms-and-Documents/Guide-to-Elected-Officials.pdf; whro.org/education-news/2026-11-13/virginia-beach-school-board-could-see-power-shift-in-january'),
  ('bf72820c-2a1c-5654-86ad-dd92b7cd026e', '43c21625-3268-5580-a750-bcdd22fd6ab5', '652d4e46-875b-4be0-8477-3dfcf542f9a2', 'Michael Callan', '2023-01-01', 'month', NULL, '2023-01-01', 'day', 'elected', 's3.us-east-1.amazonaws.com/virginia-beach-departments-docs/voter/Forms-and-Documents/Guide-to-Elected-Officials.pdf; wtkr.com/news/new-faces-expected-on-virginia-beach-school-board'),
  ('0a70ec9d-68e0-5226-adca-40cd9116df75', '00e6f571-4d8b-5241-87c3-5898e0ae2e18', '9a68b487-183b-4678-ae80-24a7c305b5de', 'Matt Cummings', '2025-01-01', 'month', NULL, '2025-01-01', 'day', 'elected', 's3.us-east-1.amazonaws.com/virginia-beach-departments-docs/voter/Forms-and-Documents/Guide-to-Elected-Officials.pdf; whro.org/education-news/2026-11-13/virginia-beach-school-board-could-see-power-shift-in-january'),
  ('4b70b4b8-1e8b-5787-9185-043fb5517b0f', 'bc799057-7962-565a-b924-862385fdd535', '5218a46b-f664-464f-a57e-6b958f87aa67', 'David Culpepper', '2023-01-01', 'month', NULL, '2023-01-01', 'day', 'elected', 's3.us-east-1.amazonaws.com/virginia-beach-departments-docs/voter/Forms-and-Documents/Guide-to-Elected-Officials.pdf; wtkr.com/news/new-faces-expected-on-virginia-beach-school-board'),
  ('f8851ae2-808a-5ee3-9fad-5a7e0f7f7ab8', 'ffe07962-8735-5aa6-ae8c-2a34df0151dd', '091ca2fb-3f72-4a1a-97ae-a11e8c6f5635', 'Carolyn D. Weems', '2002-07-01', 'month', NULL, '2023-01-01', 'day', 'elected', 's3.us-east-1.amazonaws.com/virginia-beach-departments-docs/voter/Forms-and-Documents/Guide-to-Elected-Officials.pdf; whro.org/education-news/2026-11-13/virginia-beach-school-board-could-see-power-shift-in-january'),
  ('68f5adfa-3845-4564-95ef-9f7bb9ad0cc2', 'ee4556b3-69fd-4369-9138-f6ed49796b41', '38c87c94-f142-4903-90e3-97c68a609109', 'Wendy Jacobs', '2012-01-01', 'year', NULL, '2012-12-03', 'day', 'elected', 'dconc.gov/Board-of-Commissioners1/Archived-Agendas--Minutes/2012/20121203WSMinutes.pdf; dconc.gov/Board-of-Commissioners/Commissioners/Wendy-Jacobs'),
  ('afd5d974-edca-489c-9786-c9ced03f9832', '2109d801-2f06-4239-bf3f-4c7557da3c46', '720be863-e87b-432e-bdbf-44aec7bda533', 'Thomas Waters', '2019-05-01', 'month', NULL, '2019-05-08', 'day', 'elected', 'hawaiipublicradio.org/post/waters-takes-office-city-council-leadership-shifts; hawaiinewsnow.com/2026/12/03/honolulu-city-council-chair-tommy-waters-bids-farewell/'),
  ('ce100df9-82fe-47d4-9452-cefad41bc301', '16bb0f57-1951-480d-9497-e42b272e8d54', '15f403be-08e2-44c2-9818-5f26a2cf94fd', 'Tyler Dos Santos-Tam', '2023-01-02', 'day', NULL, '2022-11-29', 'day', 'elected', 'honolulucitycouncil.org/statements-inquiries/city-council-welcomes-two-new-members; honolulucitycouncil.org/statements-inquiries/honolulu-city-council-2023-inauguration'),
  ('1c465dd5-08a5-4844-ae88-e2acea18d743', '668002be-eac2-411a-97b9-ecfc5afc748d', 'c25e5b3c-e9a3-4853-aa02-fd72ff8858fb', 'Val Aquino Okimoto', '2023-01-02', 'day', NULL, '2022-11-29', 'day', 'elected', 'honolulucitycouncil.org/statements-inquiries/city-council-welcomes-two-new-members; honolulucitycouncil.org/statements-inquiries/honolulu-city-council-2023-inauguration'),
  ('b15e2934-208a-4ff6-957b-ec47a7d7b276', '9e33c647-967a-4dce-a900-ad7d066cc57f', 'a1fe70bd-01f2-45cc-bda3-506e5383df0f', 'Eddie Lin', '2026-01-01', 'day', NULL, '2025-11-25', 'day', 'elected', 'seattle.gov/city-archives/seattle-facts/city-officials/city-councilmembers/city-council-2016-present'),
  ('9ab5c50f-2af6-4019-b32b-a62930660a13', '1c6c1a17-f235-4ccb-9201-5cbc35bfbf8a', 'fd6d3d27-9be4-4d43-9ae0-dfd22d79e6be', 'Rod Dembowski', '2013-01-01', 'year', NULL, '2013-02-11', 'day', 'appointed', 'kingcounty.gov/en/legacy/council/news/2013/march/rdb_swearin; kingcounty.gov/en/legacy/council/news/2013/february/dist1appoint'),
  ('71d8b531-41fc-4ed0-b256-1702a061b0c8', '0d99bf79-7627-4a38-9725-9e569478162e', 'f3bff3f3-2b2c-44cc-9e2c-f1b121e5f6d3', 'Steffanie Fain', '2026-01-01', 'day', NULL, '2025-11-25', 'day', 'elected', 'kingcounty.gov/en/dept/council/governance-leadership/county-council/councilmembers-districts/steffanie-fain/about; kingcounty.gov/en/dept/council/governance-leadership/county-council/councilmembers-districts/steffanie-fain'),
  ('cb76caed-a5cc-4434-adf7-041f8798315e', 'cd772ac3-d63b-4767-9198-ec4f1fb36f4d', 'ebbfbacd-ab29-42f7-b37a-41e87696dfca', 'Claudia Balducci', '2016-01-01', 'year', NULL, '2016-01-01', 'month', 'elected', 'historylink.org/File/7967'),
  ('653ac073-0dbe-4a1f-ab2a-86f102949df9', '5d2c2935-5de1-4abc-b8e6-01ed595b16c0', '4e22b5df-0006-4d32-b5ca-2a8cce8b376a', 'Pete von Reichbauer', '1994-01-01', 'year', NULL, '1994-01-01', 'month', 'elected', 'historylink.org/File/7967'),
  ('e6bbb288-4260-4369-b1f7-f8ca4d0f43cf', '341e2bc1-37ef-4b18-9f64-8dae8f7e6079', 'c1fdf44a-aa88-411a-b523-e6abd0e3c222', 'Teresa Mosqueda', '2024-01-01', 'day', NULL, '2024-01-09', 'day', 'elected', 'vashonbeachcomber.com/news/mosqueda-takes-council-seat-representing-vashon/; seattle.gov/city-archives/seattle-facts/city-officials/city-councilmembers/city-council-2016-present'),
  ('0b2f8b1e-ea52-403d-8feb-32b694d21bb8', '5ed0cfd6-c7d1-4597-9855-34d7643edc6f', 'afad2426-70fc-4fbc-89be-24c44b619742', 'Reagan Dunn', '2005-01-01', 'year', NULL, '2006-01-01', 'month', 'elected', 'historylink.org/File/7967; historylink.org/File/7840'),
  ('15fabf68-160c-435a-86b9-0586d0225923', 'adf70aaa-33bd-4eeb-9084-264dcd302865', '39a83ab2-3d10-4b57-828f-39565692664b', 'Julie Wise', '2016-01-01', 'year', NULL, '2016-01-01', 'month', 'elected', 'kingcounty.gov/en/dept/elections/about-us/meet-the-director; cdn.kingcounty.gov/-/media/king-county/depts/elections/results/2026/11/final-results.pdf?rev=c7761d90b2a047428443593eba946b73&hash'),
  ('c01f0bf7-c1a8-4ad2-8c1e-11819fc91394', '2e43aca9-1b7e-4df8-8b9f-b686ecb90f03', 'b7ed340b-7074-4816-899c-498d0ca9a460', 'Patti Cole-Tindall', '2022-05-01', 'month', NULL, '2022-05-24', 'day', 'appointed', 'bellevuereporter.com/?p=49367; kingcounty.gov/en/dept/sheriff/about-king-county/about-sheriff-office/about-leadership-team/patti-cole-tindall');

CREATE TEMP TABLE ca_0840_early (office_id uuid, politician_id uuid, term_id uuid, full_name text, cur_start date, cur_precision text, cur_end date,
  first_start date, first_precision text, how_started text, evidence text) ON COMMIT DROP;
INSERT INTO ca_0840_early VALUES
  ('7b3d3c05-d0e9-4a9f-82fb-eea7ae50a50c', 'e1fd61f5-bb8e-434e-bbf3-118b814bf80a', 'edf82b37-9c60-4de1-8d18-6473b7ee5746', 'Michael T. Dougherty', '2019-01-08', 'day', NULL, '2018-03-01', 'day', 'appointed', 'coloradopolitics.com/2018/02/22/michael-dougherty-appointed-to-replace-stan-garnett-as-boulder-district-attorney/; bouldercounty.gov/district-attorney/'),
  ('2411376d-de80-4653-8bcc-dae72780d963', '72663bb1-7b11-42ba-a75a-748e4edc1c96', '2464a996-44ba-4653-9710-a1e8a5140e75', 'Adam Olen', '2026-01-01', 'day', NULL, '2025-04-01', 'day', 'appointed', 'duvallwa.gov/AgendaCenter/ViewFile/Minutes/_04012025-1265; duvallwa.gov/Directory.aspx?EID=163'),
  ('8d518cdb-76e5-4ffa-8872-c1a9cd8f6d0e', '1b29e084-8849-4731-98bf-dd97706ea320', 'c448f255-8df2-4336-babc-3f347fb7a4af', 'Ronn Mercer', '2024-01-01', 'day', NULL, '2022-01-18', 'day', 'appointed', 'duvallwa.gov/AgendaCenter/ViewFile/Minutes/_01182022-965; duvallwa.gov/AgendaCenter/ViewFile/Minutes/_12052023-1155'),
  ('0e3f8c36-0ab5-49f3-b09b-74450112b5c3', 'ad0e32d8-1b8c-4bc2-856f-e2323b942ec4', '41edb386-841c-4b22-ad5c-f46592f723a8', 'Mike Supple', '2024-01-01', 'day', NULL, '2022-11-01', 'day', 'appointed', 'duvallwa.gov/AgendaCenter/ViewFile/Minutes/_11012022-1053; duvallwa.gov/Directory.aspx?EID=130');

-- future: takes office in January 2027. known: the person is already in our data.
CREATE TEMP TABLE ca_0840_turn (office_id uuid, term_id uuid, old_pid uuid, old_name text, new_pid uuid, new_name text, first_name text, last_name text,
  start_date date, prec text, future boolean, known boolean, how text, src text) ON COMMIT DROP;
INSERT INTO ca_0840_turn VALUES
  ('22dea71b-e47a-48b6-a1b0-f0070b07bb36', '0a067faa-a25b-4763-9796-9a36675504bd', 'a30a7ec8-f5fc-4c60-b55f-e3319088a3c0', 'Taishya Adams', 'fcd868c5-691b-5759-ab78-7c163f630417', 'Jill Grano', 'Jill', 'Grano', '2026-12-03', 'day', false, false, 'elected', 'boulderreportinglab.org/2026/12/06/boulder-explores-rental-limits-as-concerns-grow-over-student-housing-on-university-hill/; bouldercolorado.primegov.com/Public/CompiledDocument?compileOutputType=1&meetingTemplateId=1088'),
  ('b799b307-a04b-4f1b-8b94-2dca78af1d20', '65aac209-a9a7-4abf-80d2-ff99d1752892', '40fe7f82-f23a-4f89-9d41-f57ae09472df', 'Al Whitesides', '629dfcd6-2ee4-5a91-8040-26243d0d6f9b', 'Anna Stearns', 'Anna', 'Stearns', '2026-12-07', 'day', false, false, 'elected', 'wunc.org/2026-11-03/cooper-ager-and-roney-are-some-of-the-victors-in-the-2026-midterm-election-read-the-results-here; bpr.org/politics-government/2026-11-18/drug-overdoses-are-down-in-buncombe-and-commissioners-hammer-out-what-they-need-from-raleig'),
  ('57d63124-5dd4-45a7-9a46-888be0801748', 'd8ce6e7c-be2a-4958-9ab1-cf82fe72bdba', 'f54011e6-e7ed-4677-b0cd-b6c830c9b060', 'Martin Moore', '68393703-ffa3-5ce7-becb-6e3d31877254', 'Lonnie Israel', 'Lonnie', 'Israel', '2026-12-07', 'day', false, false, 'elected', 'wunc.org/2026-11-03/cooper-ager-and-roney-are-some-of-the-victors-in-the-2026-midterm-election-read-the-results-here; bpr.org/politics-government/2026-11-18/drug-overdoses-are-down-in-buncombe-and-commissioners-hammer-out-what-they-need-from-raleig'),
  ('d943b873-0d9b-406f-ad22-ce4d0a421b5c', '9e3387db-3d57-4aed-aec9-2e1495f1fe3a', 'aee79a53-a820-43a5-83e2-0f9036e7271b', 'Drew Ball', '40fe7f82-f23a-4f89-9d41-f57ae09472df', 'Al Whitesides', 'Al', 'Whitesides', '2026-12-07', 'day', false, true, 'elected', 'wunc.org/2026-11-03/cooper-ager-and-roney-are-some-of-the-victors-in-the-2026-midterm-election-read-the-results-here; 828newsnow.com/?p=12803'),
  ('cbbbb784-0495-474e-bd4a-205349389838', 'aa17f918-034b-4e91-892b-bb3c3f5e93af', '2d6dfc75-7fef-4c68-9f14-e2078471a012', 'Esther E. Manheimer', 'b098dcd4-55e3-4e74-95b1-1f28c3b479c9', 'Kim Roney', 'Kim', 'Roney', '2026-12-08', 'day', false, true, 'elected', 'wlos.com/news/local/story/kim-roney-sworn-in-new-asheville-mayor-jeffrey-burroughs-fill-vacant-city-council-seat-government-north-; wunc.org/2026-12-09/new-leadership-takes-the-helm-at-asheville-city-hall'),
  ('5bb74c5a-028e-4c69-8406-a772b23f2c30', '25822515-7ef9-4217-bb73-5ed499849c82', 'b1c0297d-82b5-4a05-be99-14332e8712fa', 'Sheneika Smith', 'aee79a53-a820-43a5-83e2-0f9036e7271b', 'Drew Ball', 'Drew', 'Ball', '2026-12-08', 'day', false, true, 'elected', 'wunc.org/2026-12-09/new-leadership-takes-the-helm-at-asheville-city-hall; wlos.com/news/local/story/kim-roney-sworn-in-new-asheville-mayor-jeffrey-burroughs-fill-vacant-city-council-seat-government-north-'),
  ('54529c53-ab23-4283-94ca-ac210d11e1ca', 'ce9fd3a6-9b07-4779-bd20-61f4d22d9998', 'b098dcd4-55e3-4e74-95b1-1f28c3b479c9', 'Kim Roney', '859f01bc-56df-5176-aabc-2ea9eb002f38', 'Jeffrey Burroughs', 'Jeffrey', 'Burroughs', '2026-12-08', 'day', false, false, 'appointed', 'wunc.org/2026-12-09/new-leadership-takes-the-helm-at-asheville-city-hall; wlos.com/news/local/story/kim-roney-sworn-in-new-asheville-mayor-jeffrey-burroughs-fill-vacant-city-council-seat-government-north-'),
  ('9133c6e3-95c6-4387-8d22-946420ca7ea2', 'a865f928-2f95-4485-9002-98f1dae7e90a', 'b510823d-e54b-40a5-92c0-09a6636359d5', 'Debora Juarez', 'ccbeffa6-9257-49dd-830f-2f7f8c03e696', 'Nilu Jenks', 'Nilu', 'Jenks', '2026-11-24', 'day', false, true, 'elected', 'content.govdelivery.com/accounts/WASEATTLE/bulletins/434b71e; seattle.gov/city-archives/seattle-facts/city-officials/city-councilmembers/city-council-2016-present'),
  ('8e276922-2c3a-4e08-9756-c7cae3735cda', '08f756a2-8585-4b4c-b959-6475516f6388', '84286288-6160-4fd9-9c67-6c00d7fc533a', 'Rhonda Lewis', '4218b4c2-d642-431e-a279-5aff5100379f', 'Rebecca Saldaña', 'Rebecca', 'Saldaña', '2026-11-24', 'day', false, true, 'elected', 'kingcounty.gov/en/dept/council/governance-leadership/county-council/councilmembers-districts/rebecca-saldana; kingcounty.gov/en/dept/council/governance-leadership/county-council/newsroom/2026/11-24-saldana-sworn-in-release'),
  ('2314ba12-903a-4492-addf-9d7f9e4a2b75', '5f4225ee-4934-48a9-ba15-90d935d2543e', 'b9fe1fa9-9d4b-4301-8e43-763951034d64', 'Penelope Sapp', '01119ca2-d252-4c9d-8052-57164ace14b8', 'Brandon L. Myers', 'Brandon', 'Myers', '2026-11-24', 'month', false, true, 'elected', 'kitsap.gov/sheriff/Pages/Admin-Department.aspx; content.govdelivery.com/accounts/WAKITSAP/bulletins/4257247'),
  ('cbe70f1d-a3a9-5d61-9da0-7087a628877e', '1dba7e6c-f529-419e-bb40-15dad981759d', '853c008a-d5bd-5700-8728-bb8f35b73921', 'Kimberly A. Melnyk', '246f3695-2c48-5ff6-b83f-22c994e8fb64', 'Zachery C. Taylor', 'Zachery', 'Taylor', '2027-01-01', 'day', true, false, 'elected', 'whro.org/education-news/2026-11-13/virginia-beach-school-board-could-see-power-shift-in-january'),
  ('bf72820c-2a1c-5654-86ad-dd92b7cd026e', '652d4e46-875b-4be0-8477-3dfcf542f9a2', '43c21625-3268-5580-a750-bcdd22fd6ab5', 'Michael Callan', '78d74e63-5016-5f77-ba0b-44e62e3f7336', 'Antoinette D. Kahan', 'Antoinette', 'Kahan', '2027-01-01', 'day', true, false, 'elected', 'whro.org/education-news/2026-11-13/virginia-beach-school-board-could-see-power-shift-in-january'),
  ('4b70b4b8-1e8b-5787-9185-043fb5517b0f', '5218a46b-f664-464f-a57e-6b958f87aa67', 'bc799057-7962-565a-b924-862385fdd535', 'David Culpepper', '5335678e-fd46-5bb8-befb-97d49190360d', 'Natalie L. Bray', 'Natalie', 'Bray', '2027-01-01', 'day', true, false, 'elected', 'whro.org/education-news/2026-11-13/virginia-beach-school-board-could-see-power-shift-in-january'),
  ('68e6f8e4-e22e-5560-a1ef-4f3abdc585c1', 'd1bdb262-215f-4e7e-83b6-dbec9013cf05', '3e74e711-c6c1-5e3b-8f47-25f1f0f3fc03', 'Kathleen Brown', '452ee525-18f9-5450-bc28-bcbc9b3edbeb', 'Betty J. Spencer', 'Betty', 'Spencer', '2027-01-01', 'day', true, false, 'elected', 'whro.org/education-news/2026-11-13/virginia-beach-school-board-could-see-power-shift-in-january'),
  ('68d585bc-3a3b-4eb7-81cc-18ec87070be8', '59456837-e08d-410e-afb3-a0ee32ac65e0', '42f94e0e-1a15-45e7-ab46-572a9ea0a013', 'John Wilson', 'c7600e80-1113-466d-86fa-d68196e03683', 'Rob Foxcurran', 'Rob', 'Foxcurran', '2027-01-01', 'day', true, true, 'elected', 'cdn.kingcounty.gov/-/media/king-county/depts/elections/results/2026/11/final-results.pdf?rev=c7761d90b2a047428443593eba946b73&hash'),
  ('599ca292-e89a-4063-a31d-b4dae533edab', '27303d79-5be1-4908-b42d-ece480042ca0', '4033e7e1-c019-4a2c-ac42-b70ba25d867d', 'Phil Cook', '5368de18-32c9-4b03-8c10-034514bad2db', 'Michael Simonds', 'Michael', 'Simonds', '2027-01-01', 'day', true, true, 'elected', 'kitsap.gov/auditor/Documents/Results.html; kitsap.gov/auditor/Pages/Elected_Officials.aspx'),
  ('d1bdf4ca-de12-41fe-a966-930ba714ec0a', '49d3c4d0-515d-4e8a-a323-3852e48e9657', '490d55e2-c134-4a01-9c0a-8b45b2d7b8c5', 'Chad M. Enright', '76e6aa72-b87c-4e0a-b1ba-1873e1bec7b8', 'Joe Lombardi', 'Joe', 'Lombardi', '2027-01-01', 'day', true, true, 'elected', 'kitsap.gov/auditor/Documents/Results.html; kitsap.gov/auditor/Pages/Elected_Officials.aspx'),
  ('afd5d974-edca-489c-9786-c9ced03f9832', '720be863-e87b-432e-bdbf-44aec7bda533', '2109d801-2f06-4239-bf3f-4c7557da3c46', 'Thomas Waters', 'a38d7c72-aead-52c5-a4cb-c9178940d3a6', 'Trevor Ozawa', 'Trevor', 'Ozawa', '2027-01-02', 'day', true, false, 'elected', 'elections.hawaii.gov/wp-content/results/2026%20General/cch.pdf; hawaiinewsnow.com/2026/12/03/honolulu-city-council-chair-tommy-waters-bids-farewell/'),
  ('429028df-e5c8-4295-bde3-5abd4d97efa0', '9c2c2223-af08-4ff0-9c34-6ff3bffbf319', '946283a5-c68a-4aa6-98a8-cd29e1a4a8eb', 'Paul Weissmann', '4578198a-0940-5d28-8ab3-ad2126f9e8e2', 'Rachel Friend', 'Rachel', 'Friend', '2027-01-01', 'month', true, false, 'elected', 'electionresults.bouldercounty.gov/; bouldercounty.gov/news/boulder-county-commissioners-deliver-2023-state-of-the-county-address-and-outline-priorities-ahead/'),
  ('15b70dc1-81ac-4685-9738-f37ef98a6911', 'df542eae-4785-4925-8ecf-6ae68f501f71', '044157cd-d118-4fe1-beb3-2197e1731546', 'Lee Stadele', 'b6fa1fe2-8081-5985-a95d-9928ff6b5ec5', 'Kayce D. W. Keane', 'Kayce', 'Keane', '2027-01-12', 'day', true, false, 'elected', 'electionresults.bouldercounty.gov/'),
  ('844f76a9-d826-49cc-85d8-0d77a8ef5ec5', 'f1a00ae5-f1c3-486e-86f9-f43762b93880', '74620561-b07e-41a3-9d98-54d067007755', 'Holly Williams', '46f23fa8-f28d-509b-a32d-8501330aafa1', 'Ryan Graham', 'Ryan', 'Graham', '2027-01-12', 'day', true, false, 'elected', 'epc-assets.elpasoco.com/wp-content/uploads/sites/5/Final-Official-2026-General-Results-Accessible.pdf'),
  ('87862e6f-084e-4c14-bf3f-6b1a29249b82', 'f8c433cd-f3bb-45f2-86f0-a9b556356504', '77520046-7db1-4b94-bc9f-219b020b589a', 'Lauren Nelson', 'abb19a18-bf69-56d9-9427-4fba93ea75dd', 'Yolanda L. Avila', 'Yolanda', 'Avila', '2027-01-12', 'day', true, false, 'elected', 'epc-assets.elpasoco.com/wp-content/uploads/sites/5/Final-Official-2026-General-Results-Accessible.pdf; gazette.com/2021/04/20/colorado-springs-city-council-elects-new-president/'),
  ('51ceae8e-80df-4805-8a3b-3a15bd4e2a03', '44ecbbc4-c2b4-4240-9eef-df8b0f08f252', '7dafa5d4-0c51-4635-9b84-8c39486f72c9', 'Mark Flutcher', 'c82809d9-e6ed-509b-987b-1a1546cf70fa', 'Becky Fuller', 'Becky', 'Fuller', '2027-01-12', 'day', true, false, 'elected', 'epc-assets.elpasoco.com/wp-content/uploads/sites/5/Final-Official-2026-General-Results-Accessible.pdf'),
  ('2b84ecd3-a79e-4119-805e-90a16440045c', '8be29cf0-a748-4173-a5c8-2fe62de7f5b3', 'e974ad99-dbbd-482a-9552-20df5ea34d63', 'Debbie Bell', 'a757cfd0-343f-5b79-b985-1db28d07c22d', 'Gregory Carlson', 'Gregory', 'Carlson', '2027-01-12', 'day', true, false, 'elected', 'sos.state.co.us/pubs/elections/Results/ENR/files/Fremont.pdf'),
  ('9b998362-aed8-4296-963b-cd57fb6455ab', '3cabad4f-0b62-46e3-8c52-54ee7f0e0d0c', '5d6d011f-992a-4421-a7ab-1742d5af85fc', 'Allen Cooper', 'a4bf7c8d-c768-561d-8091-f31f22112192', 'Greg Owen', 'Greg', 'Owen', '2027-01-12', 'day', true, false, 'elected', 'sos.state.co.us/pubs/elections/Results/ENR/files/Fremont.pdf'),
  ('45140865-0255-40de-8777-2523b2890f4c', 'f0395b15-fbc6-4a8e-826d-0b686b036bcb', '0a783864-da54-4827-b2d1-a4f47caef97c', 'Lesley Dahlkemper', '1b919f48-974f-4cd4-a264-a4498b8abfbc', 'Lisa Cutter', 'Lisa', 'Cutter', '2027-01-12', 'day', true, true, 'elected', 'jeffco.us/m/newsflash/Home/Detail/2686'),
  ('4a624769-6c8d-415d-ba34-29b420f8a8bb', '7cf7f3f6-96dc-44dc-a10b-d48ba05224de', '7b61bc5e-e6eb-4761-9280-1bd5be66ff0b', 'Amanda Gonzalez', 'c707d367-811a-5b70-b9fb-6f1259c07ad0', 'Nicole Hensel', 'Nicole', 'Hensel', '2027-01-12', 'day', true, false, 'elected', 'jeffco.us/m/newsflash/Home/Detail/2686'),
  ('d67f8534-61b3-422b-8ade-c7c791615550', 'f565f8b1-2ba2-4b17-9c4f-9f476fff9409', '793a01fe-ca78-4d4b-9bba-81936cbdba46', 'Jerry DiTullio', '7e498e89-afba-57a8-bf75-67bca3bd34f7', 'Eric Proctor', 'Eric', 'Proctor', '2027-01-01', 'month', true, false, 'elected', 'jeffco.us/m/newsflash/Home/Detail/2686'),
  ('928682fd-d8e2-424c-89ba-c42069a35188', '1fb1a73f-e09e-43b7-9ade-2e1b9cf59c33', '21eedc69-275a-47ff-b272-2a9a32ef6eaa', 'Annette Cannon', '301cfa68-415e-5bd6-a20a-d5f009e9d000', 'Nick Lobello', 'Nick', 'Lobello', '2027-01-12', 'day', true, false, 'elected', 'jeffco.us/m/newsflash/Home/Detail/2686'),
  ('04c90768-1467-4dcc-9f49-ec8b928dbd20', '344ae05f-bd20-43c3-9e8d-9a16a4dfb36c', '090c52f4-bcb2-4fcb-9368-6d6a8a213cfe', 'Scot Kersgaard', '2a4f8c88-c969-4b8d-b51f-b8e2479cf956', 'Andy Kerr', 'Andy', 'Kerr', '2027-01-12', 'day', true, true, 'elected', 'jeffco.us/m/newsflash/Home/Detail/2686; jeffco.us/DocumentCenter/View/59754/StatementOfVotesCastRPT_FinalRedacted-PDF');

CREATE TEMP TABLE ca_0840_people ON COMMIT DROP AS
SELECT politician_id FROM ca_0840_starts UNION SELECT politician_id FROM ca_0840_early UNION SELECT old_pid FROM ca_0840_turn UNION SELECT new_pid FROM ca_0840_turn UNION SELECT '8990b585-ed2b-575f-a3c5-ebb4b12ff5ed'::uuid;

-- P1: every row is the one the plan was built on.
DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM (SELECT * FROM ca_0840_starts UNION ALL SELECT * FROM ca_0840_early) pl
    JOIN essentials.office_terms t ON t.id = pl.term_id AND t.office_id = pl.office_id AND t.politician_id = pl.politician_id
         AND t.term_start IS NOT DISTINCT FROM pl.old_start AND t.start_precision = pl.old_precision AND t.term_end IS NOT DISTINCT FROM pl.old_end
    JOIN essentials.politicians p ON p.id = pl.politician_id AND p.full_name = pl.full_name;
  IF n <> 102 THEN RAISE EXCEPTION 'CA_0840 P1: % of 102 terms are as planned', n; END IF;
  SELECT count(*) INTO n FROM ca_0840_early pl
   WHERE EXISTS (SELECT 1 FROM essentials.office_terms e WHERE e.office_id = pl.office_id AND e.politician_id = pl.politician_id AND e.id <> pl.term_id
                  AND (e.term_start IS NULL OR e.term_start < pl.cur_start) AND (e.term_end IS NULL OR e.term_end >= pl.cur_start - 60));
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0840 P1: % people already have service just before the planned row', n; END IF;
  SELECT count(*) INTO n FROM ca_0840_turn pl JOIN essentials.office_terms t ON t.id = pl.term_id AND t.office_id = pl.office_id AND t.politician_id = pl.old_pid AND (t.term_end IS NULL OR t.term_end = pl.start_date - 1)
    JOIN essentials.politicians p ON p.id = pl.old_pid AND p.full_name = pl.old_name JOIN essentials.offices o ON o.id = pl.office_id AND NOT o.is_vacant;
  IF n <> 30 THEN RAISE EXCEPTION 'CA_0840 P1: % of 30 changing seats are as planned', n; END IF;
  SELECT count(*) INTO n FROM ca_0840_turn pl JOIN essentials.politicians p ON p.id = pl.new_pid AND p.full_name = pl.new_name WHERE pl.known;
  IF n <> 11 THEN RAISE EXCEPTION 'CA_0840 P1: % of 11 known people are found', n; END IF;
  SELECT count(*) INTO n FROM ca_0840_turn pl JOIN essentials.politicians p ON p.id = pl.new_pid OR lower(p.full_name) = lower(pl.new_name) WHERE NOT pl.known;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0840 P1: % of the newcomers are already here', n; END IF;
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.office_terms t ON t.office_id = o.id AND t.term_end = '2026-07-23' WHERE o.id = '88f4bd55-c862-4b07-84d2-80fe7acd6dae' AND o.is_vacant;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0840 P1: the Boulder seat is not empty as planned'; END IF;
  IF EXISTS (SELECT 1 FROM essentials.politicians WHERE lower(full_name) = 'sam fuqua') THEN RAISE EXCEPTION 'CA_0840 P1: Sam Fuqua is already here'; END IF;
END $$;

INSERT INTO essentials.politicians (id, full_name, first_name, last_name, is_active, source)
SELECT new_pid, new_name, first_name, last_name, true, src || ' (CA_0840)' FROM ca_0840_turn WHERE NOT known
UNION ALL SELECT '8990b585-ed2b-575f-a3c5-ebb4b12ff5ed'::uuid, 'Sam Fuqua', 'Sam', 'Fuqua', true, 'boulderreportinglab.org/2026/12/06/boulder-explores-rental-limits-as-concerns-grow-over-student-housing-on-university-hill/; bouldercolorado.primegov.com/Public/CompiledDocument?compileOutputType=1&meetingTemplateId=1088' || ' (CA_0840)';

-- @incumbency-decision: gated — dates starts, adds past service and changes 30 seats; the guard compares every race row of all these people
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
   AND rc.politician_id IN (SELECT politician_id FROM ca_0840_people);

UPDATE essentials.office_terms t
   SET term_start = pl.new_start, start_precision = pl.new_precision,
       source = t.source || ' | CA_0840: start was ' || coalesce(pl.old_start::text || ' (' || pl.old_precision || ')', 'NULL') || '; ' || pl.evidence
  FROM ca_0840_starts pl WHERE t.id = pl.term_id;

INSERT INTO essentials.office_terms (office_id, politician_id, term_start, term_end, start_precision, how_started, how_ended, source)
SELECT office_id, politician_id, first_start, cur_start - 1, first_precision, how_started, 'term_expired', 'CA_0840: ' || evidence FROM ca_0840_early;

UPDATE essentials.office_terms t SET source = t.source || ' | CA_0840: succeeded by ' || pl.new_name || ', ' || pl.src FROM ca_0840_turn pl WHERE t.id = pl.term_id;
-- Sapp stopped acting when the interim sheriff came in, three months before Myers.
UPDATE essentials.office_terms SET term_end = '2026-08-23' WHERE id = '5f4225ee-4934-48a9-ba15-90d935d2543e' AND term_end IS NULL;
UPDATE essentials.office_terms SET term_end = '2030-12-31', source = source || ' | CA_0840: re-elected 2026-11-03, end was 2026-12-31; www.kitsap.gov/auditor/Documents/Results.html'
 WHERE id IN ('a67cda72-4763-4ea7-8877-8d898b57f41f', '2a21088e-3617-4d81-ae19-c73f3ed2c29c', '3115fc71-48d5-4360-8774-0c672f808d55', '511b7d4a-5f5d-4fdc-b352-51b5553132d2') AND term_end = '2026-12-31';
SELECT essentials.seat_officeholder('88f4bd55-c862-4b07-84d2-80fe7acd6dae', '8990b585-ed2b-575f-a3c5-ebb4b12ff5ed', '2026-12-03', 'CA_0840: ' || 'boulderreportinglab.org/2026/12/06/boulder-explores-rental-limits-as-concerns-grow-over-student-housing-on-university-hill/; bouldercolorado.primegov.com/Public/CompiledDocument?compileOutputType=1&meetingTemplateId=1088', 'elected', 'day');
UPDATE essentials.offices SET is_vacant = false, vacant_since = NULL WHERE id = '88f4bd55-c862-4b07-84d2-80fe7acd6dae';
SELECT essentials.seat_officeholder(office_id, new_pid, start_date, 'CA_0840: ' || src, how, prec) FROM ca_0840_turn;

DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM ca_0840_people;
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




-- P2: everything landed, and each seat has the holder and start we mean, today and after the January handovers.
DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM ca_0840_starts pl JOIN essentials.office_terms t ON t.id = pl.term_id AND t.term_start = pl.new_start AND t.start_precision = pl.new_precision;
  IF n <> 98 THEN RAISE EXCEPTION 'CA_0840 P2: % of 98 starts are set', n; END IF;
  SELECT count(*) INTO n FROM ca_0840_early pl JOIN essentials.office_terms e ON e.office_id = pl.office_id AND e.politician_id = pl.politician_id
     AND e.term_start = pl.first_start AND e.term_end = pl.cur_start - 1 AND e.source LIKE 'CA_0840: %';
  IF n <> 4 THEN RAISE EXCEPTION 'CA_0840 P2: % of 4 earlier rows are in place', n; END IF;
  SELECT count(*) INTO n FROM (SELECT * FROM ca_0840_starts UNION ALL SELECT * FROM ca_0840_early) pl
    JOIN essentials.office_current_holder och ON och.office_id = pl.office_id AND och.politician_id = pl.politician_id;
  IF n <> 102 THEN RAISE EXCEPTION 'CA_0840 P2: % of 102 staying officials still hold their seat', n; END IF;
  SELECT count(*) INTO n FROM ca_0840_turn pl JOIN essentials.office_current_holder och ON och.office_id = pl.office_id AND och.politician_id = CASE WHEN pl.future THEN pl.old_pid ELSE pl.new_pid END;
  IF n <> 30 THEN RAISE EXCEPTION 'CA_0840 P2: % of 30 changing seats show the right person today', n; END IF;
  SELECT count(*) INTO n FROM ca_0840_turn pl JOIN essentials.office_holders_as_of('2027-01-15') h ON h.office_id = pl.office_id AND h.politician_id = pl.new_pid;
  IF n <> 30 THEN RAISE EXCEPTION 'CA_0840 P2: % of 30 newcomers hold their seat on 2027-01-15', n; END IF;
  SELECT count(*) INTO n FROM essentials.office_current_holder och JOIN essentials.offices o ON o.id = och.office_id AND NOT o.is_vacant WHERE o.id = '88f4bd55-c862-4b07-84d2-80fe7acd6dae' AND och.politician_id = '8990b585-ed2b-575f-a3c5-ebb4b12ff5ed';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0840 P2: Sam Fuqua does not hold the Boulder seat'; END IF;
  SELECT count(*) INTO n FROM essentials.office_holders_as_of('2027-01-15') h JOIN essentials.office_terms t ON t.office_id = h.office_id AND t.politician_id = h.politician_id WHERE t.id IN ('a67cda72-4763-4ea7-8877-8d898b57f41f', '2a21088e-3617-4d81-ae19-c73f3ed2c29c', '3115fc71-48d5-4360-8774-0c672f808d55', '511b7d4a-5f5d-4fdc-b352-51b5553132d2') AND t.term_end = '2030-12-31';
  IF n <> 4 THEN RAISE EXCEPTION 'CA_0840 P2: % of 4 re-elected Kitsap officers stay', n; END IF;
  SELECT count(*) INTO n FROM essentials.office_terms WHERE id = '5f4225ee-4934-48a9-ba15-90d935d2543e' AND term_end = '2026-08-23';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0840 P2: the acting sheriff term did not close on 2026-08-23'; END IF;
END $$;

COMMIT;
