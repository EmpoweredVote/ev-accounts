BEGIN;

-- =============================================================================
-- CA_0838: 16 California cities and towns and 23 counties: when each official first took the seat they hold now, who has changed, and who takes office in January 2027
-- =============================================================================
-- Created 2026-12-29 with Chris Andrews. Steward slot CA_0838 (CA_ = Chris Andrews).
-- Why: "Since" on a profile = when the person first took the office they hold now (ruling, Chris, 2026-12-28; backend/src/lib/officeSince.ts).
-- SOURCE for most dates: California's yearly city and county election reports 1995-2025 (elections.cdn.sos.ca.gov). They mark who was already sitting, so the first win by
--   somebody not marked is the first start. City elections in even years are dated December, county ones the next January, others by the year. The rest were read one by one.
--   Evidence per person: backend/data/office-since/2026-12-29-ca-cities-counties-check.json
-- 1. 112 terms with no start get one. OLD VALUES: term_start NULL, start_precision as in ca_0838_starts (rows with a NULL old_start).
-- 2. 13 starts corrected or made exact. OLD VALUES -> new:
--     George Casey (San Jose): 2025-01-01 day -> 2024-12-01 month
--     Michael Hazelton (Indian Wells): 2026-12-03 month -> 2026-12-17 day
--     Rob Zwemmer (Indian Wells): 2026-12-03 month -> 2026-12-17 day
--     Diana Becton (Contra Costa County): 2017-09-17 day -> 2017-09-18 day
--     Janine Harris (Solano County): 2025-02-01 month -> 2025-03-01 day
--     Krishna A. Abrams (Solano County): 2014-01-01 year -> 2014-08-01 month
--     Robert J. Foucrault (San Mateo County): 2002-01-01 year -> 2002-06-04 day
--     Xochitl Marina Camacho (Monterey County): 2022-12-31 day -> 2022-12-30 day
--     Oscar J. Garcia (Fresno County): 2016-01-01 year -> 2016-10-01 month
--     Summer Stephan (San Diego County): 2017-07-07 day -> 2017-07-08 day
--     Jeffery S. Burgh (Ventura County): 2014-01-01 year -> 2014-07-15 day
--     Erik Nasarenko (Ventura County): 2021-01-01 year -> 2021-01-26 day
--     Andrew C. Sisk (Placer County): 2012-01-01 year -> 2012-05-01 month
--    Two of them (Indian Wells) follow a member whose last day moves with it. OLD VALUES term_end:
--     Dana Reed: 2026-12-02 -> 2026-12-16 (term 15de4720-83b2-4cfd-93e0-8a27a922d412)
--     Bruce Whitman: 2026-12-02 -> 2026-12-16 (term 97282dfc-d3a4-4a63-8d50-61879270c799)
-- 3. 1 row ADDED for unbroken service before the first term we held (which stays; the new row ends the day before it):
--     Matthew R. Maynard (Placer County): from 2022-01-01 (day)
-- 4. 6 seats that changed hands. OLD VALUES: each outgoing term had term_end NULL and how_ended NULL (term ids in ca_0838_turn). At-large pairings are arbitrary.
--     Berkeley: Rashi Kesarwani -> Daria Wrubel, 2026-12-01 (month)
--     Berkeley: Cecilia Lunaparra -> Syrak Micael, 2026-12-01 (month)
--     La Palma: Janet Keo Conklin -> Mary Paningsoro, 2026-12-08 (day)
--     Santa Cruz: Fred Keeley -> Ryan Coonerty, 2026-12-08 (day)
--     Town of Corte Madera: Pat Ravasio -> David C. Bell, 2026-12-08 (day)
--     Town of Corte Madera: Rosa Thomas -> Ava Fruin, 2026-12-08 (day)
-- 5. 19 winners of 2026 who take office in January 2027, stored now with that date as CC_0412 did: the seat changes by itself on the day. County officers and supervisors: noon on the
--    first Monday after January 1 (Gov. Code 24200) = 2027-01-04; San Francisco 2027-01-08; San Jose 2027-01-01. OLD VALUES: term_end NULL, how_ended NULL.
--     San Jose: Pam Foley -> Genny Altwer, 2027-01-01
--     San Francisco: Rafael Mandelman -> Gary McCoy, 2027-01-08
--     San Francisco: Shamann Walton -> Theo Ellington, 2027-01-08
--     Marin County: Eric Lucan -> Magali Limeta, 2027-01-04
--     Contra Costa County: Gus Kramer -> Vince Robb, 2027-01-04
--     Contra Costa County: Joanne M. Bohren -> Peter Karumbi, 2027-01-04
--     Sonoma County: Erick Roeser -> Amanda Ruch, 2027-01-04
--     Solano County: Charles A. Lomeli -> Denise Dix, 2027-01-04
--     San Mateo County: Mark Church -> David Canepa, 2027-01-04
--     Kern County: Jordan Kaufman -> Chase Nunneley, 2027-01-04
--     Stanislaus County: Don H. Gaekle -> Matt N. Reavill, 2027-01-04
--     Stanislaus County: Donna Riley -> Dolores Sarenana, 2027-01-04
--     San Bernardino County: Ensen Mason -> Ryan Hutchison, 2027-01-04
--     San Bernardino County: Theodore Alejandre -> Cali Binks, 2027-01-04
--     Santa Barbara County: Joseph E. Holland -> Melinda Greene, 2027-01-04
--     Santa Barbara County: Betsy M. Schaffer -> Kyle Slattery, 2027-01-04
--     Santa Barbara County: Harry E. Hagen -> Kimberly A. Tesoro, 2027-01-04
--     Ventura County: Jeffery S. Burgh -> Michelle K. Yamaguchi, 2027-01-04
--     Ventura County: Sue Horgan -> Marilou Tan, 2027-01-04
--    Ensen Mason contested Hutchison's election; a judge ruled against Mason in September 2026 (sbsun.com 2026-09-04).
-- 6. Two council seats we never had: Andrew H. Kim (La Palma) and Tanya Doby (Los Alamitos). Both councils have five members; we held four.
-- NOT DONE: Larry McCurtain (Kern sheriff, appointed 2026-11-17 for when Donny Youngblood retires, about 2027-01-07): no source gives the day.
--   Marni von Wilpert (San Diego District 5) leaves for Congress 2027-01-03; the seat is then empty until the 2027-03-30 special election.
-- Rule: at-large to a numbered seat, or a new seat number, is a new seat, dated from the change (as CC_0143, CA_0830, CA_0832, CA_0835).
-- Not established: see "not_established" in the evidence file.
--
-- ROLLBACK: delete the terms whose source starts 'CA_0838: ' and the offices in ca_0838_seat; set term_start / start_precision back from ca_0838_starts and the two term_ends above;
--   for ca_0838_turn set term_end and how_ended to NULL; delete the 27 new politicians (source ends '(CA_0838)'); cut every source at ' | CA_0838'.
-- NOT RE-RUNNABLE by design: P1 refuses once the rows have moved.
-- STATUS: see the PR; applied by hand with npm run db:apply-public.
-- @profile-decision: follow-up — Daria Wrubel, Syrak Micael, Mary Paningsoro, Ryan Coonerty, David C. Bell, Ava Fruin, Genny Altwer, Gary McCoy, Theo Ellington, Magali Limeta, Vince Robb, Peter Karumbi, Amanda Ruch, Denise Dix, David Canepa, Chase Nunneley, Matt N. Reavill, Dolores Sarenana, Ryan Hutchison, Cali Binks, Melinda Greene, Kyle Slattery, Kimberly A. Tesoro, Michelle K. Yamaguchi, Marilou Tan, Andrew H. Kim, Tanya Doby
-- @duplicate-pair: 010f42d6-62f1-5bfe-b7c4-e3c20861457a|e4a6ffc5-4cb7-41f8-9f28-b9bbf6da642a
-- @duplicate-pair: 010f42d6-62f1-5bfe-b7c4-e3c20861457a|7f6c4fa3-192b-4abf-885b-2006c43a3fc9
-- =============================================================================

CREATE TEMP TABLE ca_0838_starts (office_id uuid, politician_id uuid, term_id uuid, full_name text, old_start date, old_precision text, old_end date,
  new_start date, new_precision text, how_started text, evidence text) ON COMMIT DROP;
INSERT INTO ca_0838_starts VALUES
  ('8a2a16b4-6d21-486e-8a39-4dc9a0b8a3c5', 'f0a54f0a-c1e5-457a-97af-8c2c9e1adf1a', '62a7a246-3dbc-4bd7-b6d3-75559911f472', 'Joaquín Torres', NULL, 'unknown', NULL, '2021-02-09', 'day', 'appointed', 'sf.gov/news-joaquin-torres-sworn-in-as-san-franciscos-assessor-recorder'),
  ('4f87856e-f940-42c6-a987-d1c0f0329a8c', 'f3f21e38-d8e6-41d2-9d74-0360a5f679b9', 'c4f141dc-58f7-4317-8f43-694988bf0ce1', 'Connie Chan', NULL, 'unknown', NULL, '2021-01-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2020/county.pdf (won the 2020-11-03 election, not marked as a sitting member)'),
  ('23ef8e6a-150b-4881-bd57-251947a90346', 'eab7b830-c831-45f9-bca8-11b079f42680', 'd294dd6d-71a4-48ae-ba4a-a2d9f60a34a6', 'Shamann Walton', NULL, 'unknown', NULL, '2019-01-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2018/county.pdf (won the 2018-11-06 election, not marked as a sitting member)'),
  ('ae306e7a-0067-46f1-9e9b-a8b3bd25e849', '8f59c9fd-03f9-4652-bc4a-418bd8764a1f', '36ae65ff-8dc3-4f50-bf09-b43b6a23b2ee', 'Chyanne Chen', NULL, 'unknown', NULL, '2025-01-08', 'day', 'elected', 'sf.gov/about-district-11; sfplgic.blogspot.com/2025/02/new-faces-at-city-hall-january-8-2025_0305474333.html'),
  ('b6f26682-beaf-4f01-9bbb-fbd149bb15ca', '54e564e7-4788-4913-b75e-95382896d509', 'eb38f722-79eb-46d3-82d9-667d3f6244cc', 'Stephen Sherrill', NULL, 'unknown', NULL, '2024-12-18', 'day', 'appointed', 'sf.gov/about-district-2; sf.gov/news--mayor-breed-appoints-stephen-sherrill-serve-san-francisco-board-supervisors'),
  ('885f5b60-a93e-4a29-8954-958e9c36dc9b', 'd1a320a9-39e9-4152-85a0-11cab602fdc9', 'b440afe7-3ef4-4d38-b80a-049a8ba5bc85', 'Danny Sauter', NULL, 'unknown', NULL, '2025-01-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2024/county.pdf (won the 2024-11-05 election, not marked as a sitting member)'),
  ('12fc295d-3d88-4a27-a48e-300e9dee76f6', '6273727a-26e0-495d-9fda-f827b88029b3', 'aa827b34-3039-4129-9ec0-e42fd6af4b12', 'Alan Wong', NULL, 'unknown', NULL, '2025-12-01', 'day', 'appointed', 'sf.gov/news-mayor-lurie-appoints-alan-wong-as-district-4-supervisor; kalw.org/bay-area-news/2025-12-01/alan-wong-sworn-in-a-san-franciscos-new-district-4-supervisor'),
  ('3e33997a-a602-4801-97a2-411149fa19e8', 'd3c5004c-9ca0-444e-96d9-107d4315abcb', '483d54f0-5c91-44b4-866e-03f2503555f8', 'Bilal Mahmood', NULL, 'unknown', NULL, '2025-01-08', 'day', 'elected', 'sf.gov/about-district-5; sfplgic.blogspot.com/2025/02/new-faces-at-city-hall-january-8-2025_0305474333.html'),
  ('b98a3c29-3d06-45bd-88b2-b04f4f179a83', '68845df3-7103-45d9-8429-7ef51ee6ada3', '1ff91c1a-3a4b-4b26-80e1-b9b23bbc810a', 'Matt Dorsey', NULL, 'unknown', NULL, '2022-05-09', 'day', 'appointed', 'cbsnews.com/sanfrancisco/news/former-sfpd-spokesman-matt-dorsey-san-francisco-supervisor-haney/; sf.gov/about-district-6'),
  ('fe4d3f64-4474-490e-a1c4-bf74ec8a3cac', '72621ac9-bcdb-4ea3-aeec-1b1f50c9f996', '94cecdd6-b171-4f1e-94f7-15c9a22d4ec5', 'Myrna Melgar', NULL, 'unknown', NULL, '2021-01-08', 'day', 'elected', 'inglesidelight.com/i-will-be-the-bridge-builder-melgar-sworn-in-as-district-7-supervisor/; sf.gov/about-district-7'),
  ('e5556653-1e19-47e8-a8c9-4184dfc157f1', 'd2596e4d-f491-449e-b112-40be13418112', 'ce4e6918-12d6-4ace-983d-119bd02d9710', 'Rafael Mandelman', NULL, 'unknown', NULL, '2018-07-11', 'day', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2018/county.pdf (won the 2018-06-05 election, not marked as a sitting member)'),
  ('e176737f-b85b-4135-87ff-bd4b74136b1e', '02f88a57-ccf5-4fe1-a693-7fc949321fb1', '39e9fc34-8994-43e3-9e07-94dffcc01756', 'Jackie Fielder', NULL, 'unknown', NULL, '2025-01-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2024/county.pdf (won the 2024-11-05 election, not marked as a sitting member)'),
  ('3845dc42-d4f1-4137-8119-da65ff942f3e', 'f82edba8-5f6b-4c00-af78-b782426f05a2', '19d6f771-fc73-46ba-b9ad-18f9789e4f43', 'Carmen Chu', NULL, 'unknown', NULL, '2021-02-02', 'day', 'appointed', 'sf.gov/profile--carmen-chu; sf.gov/news-joaquin-torres-sworn-in-as-san-franciscos-assessor-recorder'),
  ('dfb35acb-41eb-4018-92a5-d3e9bd31bfbc', '86c12b33-cb76-41da-bdf0-6b58a0cbbed6', '7e1df225-5571-48bf-9545-abb6a90ebaf2', 'David Chiu', NULL, 'unknown', NULL, '2021-11-01', 'day', 'appointed', 'sf.gov/news-david-chiu-sworn-in-as-san-francisco-city-attorney'),
  ('4a03f628-f50a-4cf5-861c-a95d4e318142', 'c3627dfd-6f20-40e8-b9af-55c4af048d92', '3eb154ca-ce45-4b62-bde9-0fd39b0482b5', 'Greg Wagner', NULL, 'unknown', NULL, '2024-03-01', 'day', 'appointed', 'sf.gov/news/mayor-breed-swears-greg-wagner-next-city-controller-san-francisco; sf.gov/profile--greg-wagner'),
  ('5bbcdadd-a349-4a0a-b0d1-401486e807fe', '969f1ca4-4766-44fd-8638-ef813b1835e7', '9a42560c-d7ff-4155-be13-9a55db3c3a01', 'Brooke Jenkins', NULL, 'unknown', NULL, '2022-07-08', 'day', 'appointed', 'sfdistrictattorney.org/about-us/; sf.gov/news--brooke-jenkins-sworn-san-francisco-district-attorney'),
  ('3b62eba9-e942-439d-8ac2-65257c1d9927', '708db738-2bf1-4a6f-b8a5-7ac23d171b33', '64164006-c090-4b75-a4f6-1c24315521fd', 'Daniel Lurie', NULL, 'unknown', NULL, '2025-01-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2024/county.pdf (won the 2024-11-05 election, not marked as a sitting member)'),
  ('a4b404a9-a15d-4340-b563-37b2c9ed1065', 'aa35ed62-a5a7-47fd-99d3-0ceb3336e405', '65ed3cfe-b5b6-4325-83c6-a332f059ef45', 'Manohar Raju', NULL, 'unknown', NULL, '2019-04-25', 'day', 'appointed', 'law.com/therecorder/2019/04/25/scenes-from-sf-public-defender-mano-rajus-swearing-in-ceremony/; kqed.org/news/11732158/s-f-mayor-breed-appoints-manohar-raju-as-successor-to-late-public-defender-jeff-adachi'),
  ('9bc504b9-c7ba-401b-8726-cbea53898613', 'c1a5fe0a-5c9a-490d-9d2d-71bd8b3f22d1', 'fb33f6f6-f9df-453a-a007-4ce96ede5a84', 'Paul Miyamoto', NULL, 'unknown', NULL, '2020-01-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2019/county.pdf (won the 2019-11-05 election, not marked as a sitting member)'),
  ('43ffb87d-0cf1-4206-ba17-8f550d551843', '94035c6d-d6b2-4223-bdeb-e93e2ec26198', '674cb6ff-3210-4284-89de-83da907c2802', 'José Cisneros', NULL, 'unknown', NULL, '2004-09-01', 'month', 'appointed', 'josecisneros.com/cisneros_bio.html; calbar.ca.gov/about-us/who-we-are/board-trustees/roster/jose-cisneros'),
  ('8ff119d1-c9f9-4ce4-a24f-c898df6bfaf0', '3342ae40-cc86-43e5-8581-3237b6aa8f08', '24e8cde1-917d-4407-9202-53983fbd4ba4', 'Jenny Wong', NULL, 'unknown', NULL, '2018-12-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2018/city.pdf (won the 2018-11-06 election, not marked as a sitting member)'),
  ('94538f56-c92c-4d03-9862-a8042c6e9802', 'd2013613-769f-4374-809e-a018dbc1e683', '34ccf15d-c51d-499a-b673-9f93cec21311', 'Rashi Kesarwani', NULL, 'unknown', NULL, '2018-12-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2018/city.pdf (won the 2018-11-06 election, not marked as a sitting member)'),
  ('767cb69d-f1d8-4a6a-ae8b-978643717f0c', 'bcdb549a-48bf-400f-9d23-c93e2e71007c', '940ceb7f-446c-4968-b702-ce9486a7de86', 'Terry Taplin', NULL, 'unknown', NULL, '2020-12-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2020/city.pdf (won the 2020-11-03 election, not marked as a sitting member)'),
  ('48293c4b-a56e-4735-8ff7-3d6c778043cb', 'eaab41f8-71c8-47db-bd0b-62da46b5607b', '906ff968-584c-4174-bfc2-dd931e8f8ade', 'Ben Bartlett', NULL, 'unknown', NULL, '2016-12-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2016/city-report-2016.pdf (won the 2016-11-08 election, not marked as a sitting member)'),
  ('536b2586-0673-4f74-980b-31327d291e07', '9f9a35a9-0226-45f0-9fd8-ef46163f7245', 'e0322081-b567-4694-9c34-c52b6e4f6a8f', 'Igor Tregub', NULL, 'unknown', NULL, '2024-06-01', 'month', 'elected', 'berkeleyside.org/2024/06/20/final-results-confirm-igor-tregub-wins-berkeley-district-4-council-seat; berkeleyca.gov/sites/default/files/city-council-meetings/2024-06-25%20Annotated%20Agenda%20-%20Council.pdf'),
  ('6d52789f-7ffa-412b-94bb-c2dd4fc06b7d', '8cc1c412-fe14-4bc6-b1e2-02d95997fd47', 'eec381af-9a84-45a8-ad82-97c5f1015629', 'Shoshana O''Keefe', NULL, 'unknown', NULL, '2024-12-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2024/city.pdf (won the 2024-11-05 election, not marked as a sitting member)'),
  ('5de50d73-902d-4b17-aee4-df5f38c2df5f', '424eb63b-9976-4059-8049-365c09719cc6', '61aa1490-4744-4092-8fb2-8642d0082b2b', 'Brent Blackaby', NULL, 'unknown', NULL, '2024-12-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2024/city.pdf (won the 2024-11-05 election, not marked as a sitting member)'),
  ('2742f64b-e2eb-4faf-b90f-858f87ff95db', '116aace8-9440-498b-bf1d-ebb196727c85', '06b7e384-9155-4183-bd63-3966bd5e0706', 'Cecilia Lunaparra', NULL, 'unknown', NULL, '2024-04-29', 'day', 'elected', 'berkeleyside.org/2024/04/30/cecilia-lunaparra-sworn-in-as-berkeleys-first-latina-city-council-member; kalw.org/bay-area-news/2024-04-29/cal-undergrad-elected-to-berkeley-city-council'),
  ('48c22f10-aae0-4071-a0d2-3bef0c43a0f9', '7833be90-c693-40b8-a309-61ee77b4ba03', 'ec9962a5-fb75-4a20-8081-b7f605d5dab0', 'Mark Humbert', NULL, 'unknown', NULL, '2022-12-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2022/city.pdf (won the 2022-11-08 election, not marked as a sitting member)'),
  ('2e694db1-4adb-4fb5-ad13-6861d965e68b', '965de422-660e-4e24-9fe6-717cc0313403', 'c2fab404-e0d2-4201-b017-fcfa43fa87a0', 'Adena Ishii', NULL, 'unknown', NULL, '2024-12-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2024/city.pdf (won the 2024-11-05 election, not marked as a sitting member)'),
  ('fd275372-1f46-4627-b9bb-b3d91710f3cb', '6f8a1527-f8a4-4a2a-8270-9f0e1863826f', '67f4c472-3b23-461a-b29a-72ec7bc1157d', 'Lisa Kaplan', NULL, 'unknown', NULL, '2022-12-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2022/city.pdf (won the 2022-11-08 election, not marked as a sitting member)'),
  ('96723826-c637-43e5-b7ef-2be70f8f081c', '8bb3b17a-334b-48e2-987a-090024c793b8', 'ad9cd6b2-e601-4906-81ca-b9a6ac3cb57d', 'Roger Dickinson', NULL, 'unknown', NULL, '2024-12-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2024/city.pdf (won the 2024-11-05 election, not marked as a sitting member)'),
  ('cd2668e9-dd6b-4adc-889b-131f854f4a02', 'cf2c7616-eb16-4830-be50-6d6096de44dd', 'bd55c24d-ec95-47fd-b8e2-ad0d681d1015', 'Karina Talamantes', NULL, 'unknown', NULL, '2022-12-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2022/city.pdf (won the 2022-11-08 election, not marked as a sitting member)'),
  ('c27491b4-9aa4-4c51-9d87-2371d2c4638f', '659de81d-ba74-4adf-98a2-dcb64de0f134', '1787c37a-5595-41a1-b956-9de50684b460', 'Phil Pluckebaum', NULL, 'unknown', NULL, '2024-12-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2024/city.pdf (won the 2024-03-05 election, not marked as a sitting member)'),
  ('be2dded3-3a19-4f93-ad7a-e983ce646dbe', '10758208-c20b-4729-8cea-4340caf8243c', '336a01c4-1775-495b-b46b-62d0051ab696', 'Caity Maple', NULL, 'unknown', NULL, '2022-12-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2022/city.pdf (won the 2022-11-08 election, not marked as a sitting member)'),
  ('b8abb79a-f521-40a5-a36e-895a6ace9f03', '3b3b6525-7a40-4d01-a1cb-3270ed166919', 'f9af5a4c-4883-4e0c-a55a-bef270170a56', 'Eric Guerra', NULL, 'unknown', NULL, '2015-04-01', 'month', 'elected', 'sacramentocityexpress.com/2015/04/15/swearing-in-ceremony-for-incoming-district-six-council-member/; cityofsacramento.gov/mayor-council/district-6/biography'),
  ('3f78aca2-b8f7-456d-8c3a-a3904841f947', 'f20601e0-0728-4c33-803c-28c88e170286', 'aadcdbf6-215c-453f-ada3-fded6edf0dd3', 'Rick Jennings II', NULL, 'unknown', NULL, '2014-12-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2014/city-report-2014.pdf (won the 2014-06-03 election, not marked as a sitting member)'),
  ('5785bfff-1053-4ce6-99d0-7f56e260aac6', 'ff0dc6f0-f5c8-4266-b70a-3fcc183da5c7', '08aeb4cd-3973-44a4-9aa8-14784ac39761', 'Mai Vang', NULL, 'unknown', NULL, '2020-12-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2020/city.pdf (won the 2020-11-03 election, not marked as a sitting member)'),
  ('02c2b0de-c112-4557-8bd2-1322f10080fb', 'b89b09f0-6a9f-46e5-9193-8a9de99867b0', '9a310f49-6aec-485a-9016-7d93cd74c7c4', 'Kevin McCarty', NULL, 'unknown', NULL, '2024-12-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2024/city.pdf (won the 2024-11-05 election, not marked as a sitting member)'),
  ('fafcefe8-1140-4ec0-83fe-824b1bce081f', '0d81c306-514e-455c-988e-b0d04f7e0897', 'ab1e7fc8-d48e-49c6-a181-3ad8c993768a', 'Heather Ferbert', NULL, 'unknown', NULL, '2024-12-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2024/city.pdf (won the 2024-03-05 election, not marked as a sitting member)'),
  ('0e28248b-1b3d-4d49-8665-2bb197a71cf7', '1e93b635-3706-4268-91e2-97abae0c54a0', '45ae5386-a4fb-4bcc-bcec-4ef08c2fb375', 'Joe LaCava', NULL, 'unknown', NULL, '2020-12-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2020/city.pdf (won the 2020-11-03 election, not marked as a sitting member)'),
  ('d1356f75-93c2-4557-91f9-7304d6cacd70', 'f86591f9-4341-4e3a-a9cb-f284887ccf74', 'f1f2d87a-9b47-4a04-99d3-ae9c83aecaf8', 'Stephen Whitburn', NULL, 'unknown', NULL, '2020-12-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2020/city.pdf (won the 2020-11-03 election, not marked as a sitting member)'),
  ('5aeb7f35-5db2-4589-9044-c6d8f0a656c4', 'c3f1fad4-46cd-4f2f-8723-d7a3f99dca65', 'ff200b79-f243-4747-9ddc-5cd1baf02116', 'Marni von Wilpert', NULL, 'unknown', NULL, '2020-12-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2020/city.pdf (won the 2020-11-03 election, not marked as a sitting member)'),
  ('f8367afe-9881-478c-9c10-1c958aa9808a', '3fb56c85-f8b7-4732-88e1-f79b56750428', 'a044b75c-9d3b-4bfc-8e31-2c1329d2ef2c', 'Kent Lee', NULL, 'unknown', NULL, '2022-12-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2022/city.pdf (won the 2022-11-08 election, not marked as a sitting member)'),
  ('3682f718-c92e-45bb-a180-43ba7a64d197', '84ba4a09-a90f-4ad4-9fa3-995961bd839c', '5b807c02-ee28-4b67-a852-3e9e2250cd87', 'Raul Campillo', NULL, 'unknown', NULL, '2020-12-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2020/city.pdf (won the 2020-11-03 election, not marked as a sitting member)'),
  ('e009e081-3237-4375-9592-985aad04a1cf', 'dc3d8a98-07ce-4797-bc84-957a72fd854f', '783a4431-32c0-4a1f-8ec4-bd20845329d8', 'Sean Elo-Rivera', NULL, 'unknown', NULL, '2020-12-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2020/city.pdf (won the 2020-11-03 election, not marked as a sitting member)'),
  ('da3dcf70-4847-464c-8612-ca6b4d886c04', 'a975b943-f3e0-492a-bd26-9f5993a5c094', '53bedfe2-a23d-4529-8064-f253b1ec25a0', 'Todd Gloria', NULL, 'unknown', NULL, '2020-12-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2020/city.pdf (won the 2020-11-03 election, not marked as a sitting member)'),
  ('2562ce54-2ee2-4d84-9c14-461546122a70', '4adead28-7a33-4c8c-80b6-c1d3211e6082', 'aed9226d-5711-49de-b5f5-8b31a7a1df5b', 'Yadira Perez', NULL, 'unknown', NULL, '2024-12-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2024/city.pdf (won the 2024-11-05 election, not marked as a sitting member)'),
  ('7206b34c-1ab2-448c-81fd-a2a1a8eb5302', '171263cc-12f0-4151-be88-7ce4da1d9048', 'ed0486ad-ad66-4e02-8758-ef585df5ec9a', 'Denise Delgado', NULL, 'unknown', NULL, '2020-12-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2020/city.pdf (won the 2020-11-03 election, not marked as a sitting member)'),
  ('1837bc7f-d323-48f7-9203-2a32f8814672', 'b8030f58-9d58-434f-8efd-897302c6f244', 'dfb5ce5f-2598-4d5a-8d73-8a8e6e11d166', 'Mayra Perez', NULL, 'unknown', NULL, '2024-12-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2024/city.pdf (won the 2024-11-05 election, not marked as a sitting member)'),
  ('93525728-0d48-4cd2-9509-111e06be022c', '73d6844b-850d-43c7-ae74-2eb274fb83ad', 'ad26054f-33c8-4067-9a8e-f98bd7c794bb', 'Frank Figueroa', NULL, 'unknown', NULL, '2026-04-22', 'day', 'appointed', 'kesq.com/news/2026/04/22/frank-figueroa-appointed-new-coachella-mayor/; kesq.com/news/2026/12/09/coachella-swears-in-mayor-new-councilmembers/'),
  ('0c9df71b-4edd-4e30-8431-525fa95af1c2', '669e5a51-68b9-4f18-a81d-12d433f9e443', 'a3da4386-e40a-45b5-ae0f-181fcbb9bd91', 'Brian M. Penna', NULL, 'unknown', NULL, '2024-12-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2024/city.pdf (won the 2024-11-05 election, not marked as a sitting member)'),
  ('f0b8e96a-70bb-4a74-8307-2c422bac08f9', '9539b162-ee7f-4b3a-aa2b-69e87c0f348b', 'e8758c88-5f50-4760-9873-7fa331b08f8e', 'Toper Taylor', NULL, 'unknown', NULL, '2024-12-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2024/city.pdf (won the 2024-11-05 election, not marked as a sitting member)'),
  ('7577fcde-9919-4446-ac47-4b3093a0e688', '5780646e-5522-4bd3-8c73-3a753ec49307', '0d33f53c-e784-4d64-b6a2-5b0cf72d91e3', 'Greg Sanders', NULL, 'unknown', NULL, '2020-12-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2020/city.pdf (won the 2020-11-03 election, not marked as a sitting member)'),
  ('a2e2e5d1-853c-4fdb-8588-a9bcb0fa625a', 'f4f88028-b420-4279-be23-47de511ef541', '6d64809a-767f-4be4-bdb5-84b90998b31e', 'Cynthia Hernandez', NULL, 'unknown', NULL, '2004-12-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/city_report_2004.pdf'),
  ('9f370ee6-26df-4b89-8147-2080739488eb', '13bc36a0-3984-4ba1-9a2f-d4791bfa2ca2', '0af3caa2-cf81-4bdf-8f2d-bcae4fc958af', 'Glenn Miller', NULL, 'unknown', NULL, '2020-12-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2020/city.pdf (won this district on 2020-11-03; council before in another seat (won 2008-11-04))'),
  ('a49b3d1e-7eb4-4689-822f-5ae7c097a401', 'f13b83e3-e086-479a-b6e4-9ad63f89f308', '53a394c6-71d1-45d2-a838-5f4f3eb720ee', 'Benjamin Guitron IV', NULL, 'unknown', NULL, '2024-12-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2024/city.pdf (won the 2024-11-05 election, not marked as a sitting member)'),
  ('bfac3399-9d7e-4696-863b-57debc3d7b4c', 'dea49bf0-12b4-40b7-a48c-a3eda018ef04', '34229f5e-126f-4488-b87c-78c1b18fa372', 'Elaine Holmes', NULL, 'unknown', NULL, '2018-12-01', 'month', 'elected', 'ukenreport.com/elaine-holmes-to-seek-re-election-in-indio/; kesq.com/news/2026/12/02/indio-swears-in-new-mayor-councilmember-interim-city-manager-named-oscar-ortiz-says-goodbye/'),
  ('b90e27c9-9094-424d-b358-5c4c8934fb89', '86fe2b91-d1fa-4c65-8d75-90f181624fe4', 'afc193f2-0af8-43fb-8824-e6277d66c593', 'Waymond Fermon', NULL, 'unknown', NULL, '2018-12-12', 'day', 'elected', 'kesq.com/news/2018/12/13/indio-city-councilmembers-sworn-in-as-recount-looms/; yahoo.com/news/indio-city-council-fermon-ortiz-065247194.html'),
  ('bc270f01-1084-41c5-abba-f4474d273898', '8098a198-d452-4e68-ab0f-b2c9ddc3d3f8', '5b38c21d-b8c2-44c0-ac35-f4e491718413', 'John Peña', NULL, 'unknown', NULL, '2014-12-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2014/city-report-2014.pdf (won the 2014-11-04 election, not marked as a sitting member)'),
  ('de3ff0f8-e731-4683-a7a9-5dc967c355cf', 'bda43e19-e04a-47ae-b057-224927e55ad0', '447de754-b58d-41c2-8d21-c7b4dfb62821', 'Kathleen Fitzpatrick', NULL, 'unknown', NULL, '2016-12-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2016/city-report-2016.pdf (won the 2016-11-08 election, not marked as a sitting member)'),
  ('a9b446e5-c388-42dd-bcb6-4e709c82e273', '1f3fffda-43d7-405f-8913-56ea9b0b0bbd', '8fcf084d-1fa6-4a79-a45d-8cd511c9aa3f', 'Deborah McGarrey', NULL, 'unknown', NULL, '2022-12-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2022/city.pdf (won the 2022-11-08 election, not marked as a sitting member)'),
  ('39d074d1-559b-464b-80f7-52af9400bb2e', '41208252-af67-4abf-bb02-7ca00f34221c', '29d5ac56-62ee-42eb-9d79-26a44d3072ea', 'Steve Sanchez', NULL, 'unknown', NULL, '2016-12-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2016/city-report-2016.pdf (won the 2016-11-08 election, not marked as a sitting member)'),
  ('b1f88e15-f727-4710-a82e-406ca829c071', 'ac2c538d-62f2-44fe-9522-04b0ba67471a', '6c1ee3ad-9cf4-4326-9c51-207a126b2315', 'Linda Evans', NULL, 'unknown', NULL, '2014-12-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2014/city-report-2014.pdf (won the 2014-11-04 election, not marked as a sitting member)'),
  ('abd54af0-1f1e-4fc0-a684-6e6e14d858a0', 'be9feaa4-bfeb-404f-b721-14bc4648287a', '1baf2c18-5dbd-4c32-ae9e-191e6ac76c4d', 'Karina Moreno', NULL, 'unknown', NULL, '2020-12-01', 'month', 'elected', 'kesq.com/news/2026/12/10/palm-desert-swears-in-mayor-new-councilmember-jan-harnik-says-goodbye-after-16-years/; yahoo.com/news/karina-quintanilla-becomes-first-latina-194548798.html'),
  ('f37f0be4-11f5-417d-8d7a-3efdb3e60fe3', '1fc652aa-4fdd-4ab5-8ab9-cfbaabc21784', 'a3bf7a9f-7b51-4145-981f-76bf45ca6e40', 'Joe Pradetto', NULL, 'unknown', NULL, '2024-12-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2024/city.pdf (won the 2024-11-05 election, not marked as a sitting member)'),
  ('fd5a77d8-d9e6-4105-a547-ffead2f771e6', '6b90bb1b-10f0-42ba-a9ff-be8e601585fe', '4460fdf6-b5c8-49ed-a577-8e02b8eaedd2', 'Gina Nestande', NULL, 'unknown', NULL, '2024-12-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2024/city.pdf (won this district on 2024-11-05; council before in another seat (won 2016-11-08))'),
  ('eb77475f-2a5a-4f66-9bb8-c42159ad8999', '13979c8e-df26-4d07-918e-e064fce6dc53', '3f2b2121-ddb6-4951-a202-a9483cbf00e2', 'Grace Elena Garner', NULL, 'unknown', NULL, '2019-12-04', 'day', 'elected', 'thepalmspringspost.com/garner-seeks-re-election-with-focus-on-affordable-housing-infrastructure-youth-programs/; kesq.com/news/2019/12/04/palm-springs-swears-in-new-historic-council-mayor-moon-and-j-r-roberts-step-aside/'),
  ('f1d2ce77-4a9f-444b-923a-e7b82fb8cd30', 'befbbea4-9e33-4f37-9745-c7184e824d48', '400c9f22-774b-42ec-9cb5-194b099ad7b2', 'Jeffrey Bernstein', NULL, 'unknown', NULL, '2022-12-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2022/city.pdf (won the 2022-11-08 election, not marked as a sitting member)'),
  ('a263faf3-0aea-4fea-8795-a2884fbbe644', '24ba9d44-a972-4125-b370-380b457a226c', '9b4f6208-9334-47d0-b23a-1459f3bc8421', 'Ron deHarte', NULL, 'unknown', NULL, '2022-12-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2022/city.pdf (won the 2022-11-08 election, not marked as a sitting member)'),
  ('2f2a8f98-0946-4db7-9fd0-ed46be2e6c2d', 'd76aaa6c-b6a1-42f4-8b12-67cd523c4cf7', '0d6420bf-68ea-40b1-b389-cdf162202dcc', 'Naomi Soto', NULL, 'unknown', NULL, '2024-12-12', 'day', 'elected', 'thepalmspringspost.com/dec-13-daily-briefing-new-councilmembers-mayor-in-place-drive-thru-discussion-coming-and-more/; thepalmspringspost.com/palm-springs-welcomes-new-mayor-councilmembers-during-mostly-ceremonial-meeting/'),
  ('d36c6e2a-90c7-4117-80e6-0bccd3a5a983', '59c2f45b-5369-4db0-936b-df94a57527c9', 'edc71252-9348-4489-a2bf-35d6ea08a5dd', 'David H. Ready', NULL, 'unknown', NULL, '2024-12-12', 'day', 'elected', 'thepalmspringspost.com/dec-13-daily-briefing-new-councilmembers-mayor-in-place-drive-thru-discussion-coming-and-more/; thepalmspringspost.com/palm-springs-welcomes-new-mayor-councilmembers-during-mostly-ceremonial-meeting/'),
  ('4304fdc3-d292-47bb-94d8-058ec8e0164d', '83d57d34-d294-4d5e-9793-d26dd8fa6d17', 'cbf5c40e-e6ba-4e0f-abb4-5bd0c5ad5f1a', 'Debbie S. Baker', NULL, 'unknown', NULL, '2020-12-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2020/city.pdf (won the 2020-11-03 election, not marked as a sitting member)'),
  ('32746b12-a950-413b-9771-c3567ec221c2', 'eba94628-3dc2-49d8-b6c5-3a95ceab0616', 'b64193e6-c724-4ea9-a7a0-20a9584e6267', 'Janet Keo Conklin', NULL, 'unknown', NULL, '2022-12-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2022/city.pdf (won the 2022-11-08 election, not marked as a sitting member)'),
  ('af8f1e0c-1b7b-4132-a776-e34b4eeb41fc', 'bc8c4739-bde4-45aa-83c8-76d7aa4568aa', 'ca8dbd5e-99c7-45c3-b8d2-61589ef818f5', 'Vikesh P. Patel', NULL, 'unknown', NULL, '2024-12-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2024/city.pdf (won the 2024-11-05 election, not marked as a sitting member)'),
  ('bb912dfa-9a65-48aa-a722-5d73ea5a22f2', '113c6970-ff3f-4608-94e8-200615f72523', '0bd4f93c-d30b-4bdf-93af-7b94c49c8268', 'Mark I. Waldman', NULL, 'unknown', NULL, '2020-12-01', 'month', 'elected', 'cityoflapalma.org/717; lapalmaca.api.civicclerk.com/v1/Meetings/GetMeetingFileStream(fileId=428,plainText=false)'),
  ('27f7b18a-081b-4de3-9490-3d726f248abe', '71f9120b-9376-4970-a04f-96ba991e0c15', '311a1749-2834-4928-b4d8-3fb1498cc6ad', 'Gary Loe', NULL, 'unknown', NULL, '2024-12-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2024/city.pdf (won the 2024-11-05 election, not marked as a sitting member)'),
  ('105e6ee0-b610-4f25-a39b-45b94aead33e', '9ca53692-35ab-4445-80b0-241e3f6f2e2c', '8b17498f-d8ec-4766-a6d9-cf8fad5aa464', 'Jordan Nefulda', NULL, 'unknown', NULL, '2020-12-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2020/city.pdf (won the 2020-11-03 election, not marked as a sitting member)'),
  ('1ff97ab7-2666-4ef0-a408-c5d3b12b9128', 'd4b76944-76ed-4e7b-9c9f-40ebc29e2d9e', '592539d2-3dc9-470b-bffc-711bf60cf193', 'Emily Hibard', NULL, 'unknown', NULL, '2022-12-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2022/city.pdf (won the 2022-11-08 election, not marked as a sitting member)'),
  ('0dde1434-3cdf-4551-a731-a84bd5fa90f6', 'cadc340d-eac3-4ebc-b402-42fdca5487f0', '373944b8-fe5e-414e-bcd1-29f61ff323cc', 'Shelley Hasselbrink', NULL, 'unknown', NULL, '2014-01-01', 'year', 'appointed', 'cityoflosalamitos.org/165/City-Council; cityoflosalamitos.org/320/Shelley-Hasselbrink'),
  ('68f935ef-2487-444e-95d9-11bbc26986da', 'aed33347-502f-4f6e-a06d-88eaf7e2b51d', '5a20b425-0840-42fe-8ec1-6e571e99a9ec', 'Gabriela Trigueiro', NULL, 'unknown', NULL, '2024-12-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2024/city.pdf (won the 2024-03-05 election, not marked as a sitting member)'),
  ('e38746fd-2076-438f-8d27-f4b5365d0382', 'a3207507-0c9e-4521-addf-4c5bc4309ae4', '85e4a446-bbb6-445d-ac97-41da7e22f30c', 'Sonja Brunner', NULL, 'unknown', NULL, '2024-12-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2024/city.pdf (won this district on 2024-03-05; council before in another seat (won 2020-11-03))'),
  ('75f6d49f-93f9-47a5-9b0d-065e95538311', '4de575bc-b1e8-4070-be67-9ed81bdc5dcc', '4668bdaf-0dc9-4f45-b0f7-0b98daad341e', 'Shebreh Kalantari-Johnson', NULL, 'unknown', NULL, '2024-12-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2024/city.pdf (won this district on 2024-03-05; council before in another seat (won 2020-11-03))'),
  ('9688d905-a251-4861-8f57-1fa306c3ece9', '03dd26d8-a7f9-4baf-a85b-4fd05705bd9a', '6c7a7d7a-dfb1-4d7f-9339-4f64d27fd712', 'Scott Newsome', NULL, 'unknown', NULL, '2022-12-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2022/city.pdf (won the 2022-11-08 election, not marked as a sitting member)'),
  ('457f292d-c2b5-4bab-8823-95b588f7c3e1', '5b0d6a4a-5b5c-4e08-a07c-6664621346f1', 'fc0f9be0-c731-428f-8b5a-1c5438e9d693', 'Susie O''Hara', NULL, 'unknown', NULL, '2024-12-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2024/city.pdf (won the 2024-03-05 election, not marked as a sitting member)'),
  ('113b9483-1108-4bc0-aebe-da08cdff779c', '6e245bd4-e600-4e47-bed9-939837de6bcf', 'caac676b-7189-4c98-9de5-560212b59834', 'Renee Golder', NULL, 'unknown', NULL, '2022-12-13', 'day', 'elected', 'goodtimes.sc/?p=84595; votescount.santacruzcountyca.gov/Home/Publicofficialsroster/ElectedOfficialsofSantaCruzCounty/City/santacruz.aspx'),
  ('1b17729f-1712-477a-8734-b86fae7cfed1', 'c665903d-81aa-4b8e-a149-caaa8406b731', '70aa26e7-2003-40ac-8b7d-76c847cc0b71', 'Fred Keeley', NULL, 'unknown', NULL, '2022-12-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2022/city.pdf (won the 2022-11-08 election, not marked as a sitting member)'),
  ('0ed9e3a1-a703-481e-b0ad-e16f61be9752', '7b815105-5e41-4fbf-8b1c-4d678b9f831e', 'c1b70f1d-d4aa-4f3e-bc9c-96003c5755f0', 'Eli Beckman', NULL, 'day', NULL, '2018-01-01', 'year', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2018/city.pdf (won the 2018-06-05 election, not marked as a sitting member)'),
  ('b1602c6d-41ec-4b0b-9430-cb6b3a99799d', '5da15d98-0c68-4f8c-8292-12e16e3330ae', '87e043c1-251f-4ae4-a672-a6afab3ad396', 'Pat Ravasio', NULL, 'day', NULL, '2022-12-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2022/city.pdf (won the 2022-11-08 election, not marked as a sitting member)'),
  ('06a45cc3-03dd-4405-8446-690b63653e2d', 'aee1d939-2321-40fc-a95d-3cf539cc8b92', '1624f255-42ce-46b0-80e4-cf53d1593b0d', 'James Andrews', NULL, 'day', NULL, '2024-12-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2024/city.pdf (won the 2024-11-05 election, not marked as a sitting member; an earlier spell began with the November 2015 election)'),
  ('4c55f6f5-233e-4d56-9096-8b04cbf2040a', '214a3c94-8616-4479-ae4a-16daca0154ec', 'aa3db652-999b-4a63-a89b-18b0ddefc605', 'Fred Casissa', NULL, 'day', NULL, '2020-01-01', 'year', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2020/city.pdf (won the 2020-03-03 election, not marked as a sitting member)'),
  ('e4dd6fe5-9937-47ae-b78d-8e40445b6850', 'fa0fb994-05bc-465c-8b40-4f97446f3677', '54b711f0-572a-496a-8739-5bd1ab16c3e9', 'Rosa Thomas', NULL, 'day', NULL, '2022-12-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2022/city.pdf (won the 2022-11-08 election, not marked as a sitting member)'),
  ('1f024dd5-e1b5-4ce8-966d-6d4817fd3125', 'fecd31b9-fc2e-4d90-80f2-15ac89fb0eff', '319cad99-04ac-4a3b-a893-492b67cef762', 'Teresa Keng', NULL, 'unknown', NULL, '2018-12-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2018/city.pdf (won the 2018-11-06 election, not marked as a sitting member)'),
  ('1f268583-38d8-42ee-ab97-cd5a7b7504f2', '28839e39-6db1-4253-94a4-94ae234c241e', '8bfbd885-1499-4df6-8500-f8253bb6a433', 'Desrie Campbell', NULL, 'unknown', NULL, '2022-12-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2022/city.pdf (won the 2022-11-08 election, not marked as a sitting member)'),
  ('b052e3ca-bcb3-441c-9852-c3db1a174e5c', 'f886f6da-d08f-4294-81bc-faf4a1eaad4d', 'd6adf6ca-ccae-4b54-bb97-85129be1260f', 'Kathy Kimberlin', NULL, 'unknown', NULL, '2024-09-10', 'day', 'appointed', 'tricityvoice.com/fremont-appoints-new-city-council-member/; localnewsmatters.org/2024/09/13/fremont-city-appoints-longtime-community-leader-as-new-councilmember-for-district-3/'),
  ('927d0010-10af-4f35-b85e-9b27748a7c4f', 'd6d492b6-cbaf-4398-9301-4fbd10da571f', 'bf36c00c-71e8-4e52-897e-dfffa8c4cd14', 'Yajing Zhang', NULL, 'unknown', NULL, '2024-12-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2024/city.pdf (won the 2024-11-05 election, not marked as a sitting member)'),
  ('c3783769-6707-4817-ab9f-3940612861f3', '42e95c4c-4e02-4d60-805c-6a3d857dd95a', '09387733-3c74-402d-9355-3f38cd1184ce', 'Raymond Liu', NULL, 'unknown', NULL, '2024-12-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2024/city.pdf (won the 2024-11-05 election, not marked as a sitting member)'),
  ('b4e978fc-33df-40b9-a21b-acfa265c7841', '71124b00-549d-460c-8f84-41a01d99e037', '893f63f3-4e0e-4574-825b-39e43e35e644', 'Raj Salwan', NULL, 'unknown', NULL, '2024-12-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2024/city.pdf (won the 2024-11-05 election, not marked as a sitting member)'),
  ('9022de1f-da50-4239-8139-f161e1ffdc6d', 'd040db4f-f52e-45bb-abd6-d8f56fe5391d', '565eb592-80a1-45f4-b61e-b8af4725afbd', 'Brian Colbert', NULL, 'day', NULL, '2025-01-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2024/county.pdf (won the 2024-11-05 election, not marked as a sitting member)'),
  ('2fdfbcfa-8a11-4cbf-b0c0-76b8e219a616', '459a1300-b0a5-40fe-9540-52e36636a105', '6b063515-c40e-4531-adc4-484d5d0758ee', 'Stephanie Moulton-Peters', NULL, 'day', NULL, '2021-01-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2020/county.pdf (won the 2020-03-03 election, not marked as a sitting member)'),
  ('b55545b6-88aa-4a30-a906-96a7c2bb8792', '8a295e2d-2fb6-456b-b745-defec52e8a49', 'e1355255-6941-49a2-ba66-b2b9fb69fb94', 'Dennis Rodoni', NULL, 'day', NULL, '2017-01-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2016/county2016.pdf (won the 2016-11-08 election, not marked as a sitting member)'),
  ('46f273ba-1863-4504-933f-206b66c5858b', '27335378-1ca6-4502-8e8f-37d9c1d4b71e', '4732e0dd-b216-4a02-af9d-054eda604548', 'Eric Lucan', NULL, 'day', NULL, '2023-01-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2022/county.pdf (won the 2022-06-07 election, not marked as a sitting member)'),
  ('e1fc5552-4d52-4320-b067-6ac0ec137dfd', 'cc9cc326-1243-45a0-b12e-1e0c931a699e', '562cc90f-6475-4b35-8ed0-3135f58c5dee', 'Manu Koenig', NULL, 'unknown', NULL, '2021-01-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2020/county.pdf (won the 2020-11-03 election, not marked as a sitting member)'),
  ('f3b376dd-96f0-4468-bd21-4c11d4f6c970', 'c71f0305-1f62-4c35-83e4-c5be511f07c8', 'd784f89e-1a37-4039-b276-234ee198f80c', 'Kimberly De Serpa', NULL, 'unknown', NULL, '2025-01-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2024/county.pdf (won the 2024-11-05 election, not marked as a sitting member)'),
  ('d507772c-29a3-45b4-a59f-9a6c8c5a9117', 'f7b12c73-3e09-4f77-9ca6-6fd1573e5099', 'beaf587b-9c08-49a2-b501-33a0e2746d02', 'Justin Cummings', NULL, 'unknown', NULL, '2023-01-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2022/county.pdf (won the 2022-11-08 election, not marked as a sitting member)'),
  ('b452f44b-5fea-4015-9fe5-f79b963cc0e4', '9f8418f4-e1c3-4b26-86fd-917c63737be7', '006e2a9f-5598-4acf-b3e8-28140997c6bc', 'Felipe Hernandez', NULL, 'unknown', '2027-01-03', '2023-01-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2022/county.pdf (won the 2022-11-08 election, not marked as a sitting member)'),
  ('7be50653-15ab-4028-a2be-0dccee9fab23', '8241ccc9-a905-4655-ab46-7d7e87baae42', '446af3bc-7b36-4f12-8a74-254a85b1718a', 'Monica Martinez', NULL, 'unknown', NULL, '2025-01-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2024/county.pdf (won the 2024-11-05 election, not marked as a sitting member)'),
  ('a6cb1d9a-fd50-4e9e-ba15-df6a5465a233', 'ea521b54-7b19-459a-9993-4ce70a84d592', '604286bb-ba98-409e-ba15-b1df14546f88', 'Jose Medina', NULL, 'unknown', NULL, '2025-01-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2024/county.pdf (won the 2024-11-05 election, not marked as a sitting member)'),
  ('8616f40c-b831-4b17-879c-0f900f9a72ec', '9c4ae0c3-81fe-4034-8f64-e5cd6f815f6f', 'dbb6b15e-9915-4b3a-89d3-01260b1a76d6', 'Karen Spiegel', NULL, 'unknown', NULL, '2019-01-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2018/county.pdf (won the 2018-11-06 election, not marked as a sitting member)'),
  ('7d1a5665-a9ac-438a-b6aa-7bbb0fbff1f4', '8770fed4-7595-46e2-9103-246f3904a96b', '652b699b-8de7-4bc7-972a-eaa97bf848d6', 'Chuck Washington', NULL, 'unknown', NULL, '2015-03-10', 'day', 'appointed', 'patch.com/california/palmdesert/countys-new-supervisor-takes-his-seat; kvcrnews.org/post/former-temecula-mayor-chuck-washington-joins-rivco-board-supervisors'),
  ('fb685697-7990-4aa2-87bd-6d3138c90c2a', 'c986a6af-f09f-4934-83ed-1d9cd26a84f1', '4b576d2d-7225-4ab7-873a-2da892cd127b', 'V. Manuel "Manny" Perez', NULL, 'unknown', NULL, '2017-05-12', 'day', 'appointed', 'kesq.com/news/2017/05/12/manuel-perez-sworn-in-as-county-supervisor/; mynewsla.com/?p=338183'),
  ('f2b9e6ef-fa0b-44b4-a939-ae4057d0deb4', '26d3fdd0-7fd3-4e41-bd1c-88fb6e2dabae', 'e197531f-8f3c-4f13-8713-6ab81fa2813e', 'Dr. Yxstian Gutierrez', NULL, 'unknown', NULL, '2023-01-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2022/county.pdf (won the 2022-11-08 election, not marked as a sitting member)'),
  ('bb19fedd-f3ac-4ba0-bf43-a09bf51f72ef', 'f0d4ce8b-4ed7-45ec-b08e-439dded83313', '3f090bdb-1ef4-447b-968e-72fc9fb183cc', 'George Casey', '2025-01-01', 'day', NULL, '2024-12-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2024/city.pdf (won the 2024-11-05 election, not marked as a sitting member)'),
  ('36507dae-d75c-4d95-a625-5cc99755ba87', '528923f2-fc62-4c1c-b853-d6a098cc2005', '94a699cf-4e2d-4d8e-8a61-a2fc334b8cfc', 'Michael Hazelton', '2026-12-03', 'month', NULL, '2026-12-17', 'day', 'elected', 'indianwellsca.gov/Council%20Meeting%20Agenda-December%2017,%202026.pdf?t=202612121803290; indianwellsca.gov/city_government/city_council/council_member_michael_hazelton.php'),
  ('4555a224-c5b3-41f2-90aa-94ae5a0bae08', 'ed890863-8e45-4f8d-907f-54ade496ce58', '697c7958-40b7-40a8-b600-1521edf14919', 'Rob Zwemmer', '2026-12-03', 'month', NULL, '2026-12-17', 'day', 'elected', 'indianwellsca.gov/Council%20Meeting%20Agenda-December%2017,%202026.pdf?t=202612121803290; indianwellsca.gov/city_government/city_council/council_member_rob_zwemmer.php'),
  ('df5781ce-8a16-4f53-bc63-b6cd58858f4d', 'ada8113d-a6c1-48c6-8a97-ee8f53ff350a', 'a97f62c9-6aa8-4c1b-94af-722552e9eb47', 'Diana Becton', '2017-09-17', 'day', NULL, '2017-09-18', 'day', 'appointed', 'contracostaherald.com/?p=3352; richmondconfidential.org/2017/09/12/contra-costa-county-supervisors-choose-new-da-in-close-vote/'),
  ('3f0e0a2b-b23e-43ac-95df-e8eec9cc21a3', '97918b92-2125-48ae-921e-d01ff98ae35f', 'bc5c19df-d212-4465-87b3-6d65f2c33872', 'Janine Harris', '2025-02-01', 'month', NULL, '2025-03-01', 'day', 'appointed', 'solanocounty.com/depts/auditor/divisions/admin/controller.asp'),
  ('f79ddfeb-05c6-4786-8c43-952207f62c26', '3378b398-1320-4f67-b57a-d4236d2ca42e', '3c2df980-33d2-4e27-a133-cae71449bae6', 'Krishna A. Abrams', '2014-01-01', 'year', NULL, '2014-08-01', 'month', 'appointed', 'patch.com/california/benicia/solano-county-supes-appoint-krishna-abrams-district-attorney; patch.com/california/dixon/solano-co-supes-consider-appointing-da-elect-replace-resigning-du-bain'),
  ('18f62cb6-1207-4ff3-91b9-ecf83d99397b', '7881928f-40cf-4fd5-aa87-f66813a7e8ba', '98c285ab-85b2-4ca8-979e-4d7cd2e56769', 'Robert J. Foucrault', '2002-01-01', 'year', NULL, '2002-06-04', 'day', 'appointed', 'sanmateocounty.legistar1.com/sanmateocounty/attachments/058bd302-0241-42b2-879b-eba8398a5469.pdf'),
  ('d7155663-e70a-4d40-9aba-df35c55e08b1', '60e37ec8-cb67-4d81-b4a2-1f68159e16d1', '7fc829a0-589c-4b79-ada6-081d7fad0984', 'Xochitl Marina Camacho', '2022-12-31', 'day', NULL, '2022-12-30', 'day', 'appointed', 'legistar.granicus.com/Monterey/attachments/35d94506-313c-4799-96d1-30fb29df90cd.pdf; legistar.granicus.com/Monterey/attachments/abbddb3f-20c9-4f02-9ba2-8b8a47f62fcb.pdf'),
  ('431571fa-efff-4059-8ed1-63bc7db49de2', '6858ea31-1d54-4524-8450-68ef3dfa0d32', '909c3078-4768-4dde-8d68-73d59a52c885', 'Oscar J. Garcia', '2016-01-01', 'year', NULL, '2016-10-01', 'month', 'appointed', 'sierrawave.net/controller-malia-m-cohen-announces-appointments/; ballotpedia.org/Oscar_Garcia_(California)'),
  ('ce71c3b5-af5d-442a-a2fa-bfb2d8c9ea45', '4377517a-9030-4e9a-bb57-703c6e300834', '343eb2d2-1fc9-474f-be1f-ad0d7fe10d10', 'Summer Stephan', '2017-07-07', 'day', NULL, '2017-07-08', 'day', 'appointed', 'sandiegocounty.gov/content/dam/sdc/auditor/audit/fy1718/Transition_Audit_DA_Dumanis_to_Stephan.pdf; kpbs.org/news/2017/jun/20/san-diego-interim-district-attorney'),
  ('6494ed65-133f-4c88-b510-81ff34e25547', '64b286cd-0c7a-4095-93be-408600588a65', '31a2bd04-ca71-42d0-8024-72942d28e1ea', 'Jeffery S. Burgh', '2014-01-01', 'year', NULL, '2014-07-15', 'day', 'appointed', 'vcportal.venturacounty.gov/auditor/docs/financial-reports/Comprehensive%20Annual%20Financial%20Reports-2014/Listing%20of%20Princip; boe.ca.gov/proptaxes/countycontacts.htm'),
  ('008c21cf-6ac6-45b1-9a3d-ab88b0e7ced0', 'a83f21a4-9ff6-420f-b6ef-16a5422e1397', 'c1c3d36d-a728-43d4-84ac-871f493c3a3d', 'Erik Nasarenko', '2021-01-01', 'year', NULL, '2021-01-26', 'day', 'appointed', 'pacbiztimes.com/2021/01/29/our-view-ventura-county-enters-the-post-totten-era/; da.venturacounty.gov/'),
  ('d24fd57d-8e5f-4b9b-b838-3a019c07b2e0', '1115f169-c094-4538-a1f4-2e775b6c5174', 'e95bc90f-0982-4c45-a413-1307d53a6479', 'Andrew C. Sisk', '2012-01-01', 'year', NULL, '2012-05-01', 'month', 'appointed', 'sco.ca.gov/Files-ARD-Local/andrew_c_sisk.pdf; boe.ca.gov/proptaxes/countycontacts.htm');

CREATE TEMP TABLE ca_0838_early (office_id uuid, politician_id uuid, term_id uuid, full_name text, cur_start date, cur_precision text, cur_end date,
  first_start date, first_precision text, how_started text, evidence text) ON COMMIT DROP;
INSERT INTO ca_0838_early VALUES
  ('60556551-3678-4e6b-bdd8-f782b3168a14', '4c103ea1-ec1a-44d9-a124-56f2762ef419', 'e171407a-d110-4688-82d2-5a97a0ff012c', 'Matthew R. Maynard', '2023-01-01', 'month', NULL, '2022-01-01', 'day', 'appointed', 'yubanet.com/regional/matthew-maynard-appointed-to-replace-retiring-placer-county-assessor-kristen-spears/; placercountyelections.gov/Uploads/documents/06072022/can_watch/Statements/Assessor_combined.pdf');

CREATE TEMP TABLE ca_0838_ends (term_id uuid, full_name text, old_end date, new_end date) ON COMMIT DROP;
INSERT INTO ca_0838_ends VALUES
  ('15de4720-83b2-4cfd-93e0-8a27a922d412', 'Dana Reed', '2026-12-02', '2026-12-16'),
  ('97282dfc-d3a4-4a63-8d50-61879270c799', 'Bruce Whitman', '2026-12-02', '2026-12-16');

-- future: takes office in January 2027
CREATE TEMP TABLE ca_0838_turn (office_id uuid, term_id uuid, old_pid uuid, old_name text, new_pid uuid, new_name text, first_name text, last_name text,
  start_date date, prec text, future boolean, src text) ON COMMIT DROP;
INSERT INTO ca_0838_turn VALUES
  ('94538f56-c92c-4d03-9862-a8042c6e9802', '34ccf15d-c51d-499a-b673-9f93cec21311', 'd2013613-769f-4374-809e-a018dbc1e683', 'Rashi Kesarwani', 'c92ff71e-c4f6-5669-9b41-f819b7ea76a3', 'Daria Wrubel', 'Daria', 'Wrubel', '2026-12-01', 'month', false, 'berkeleyca.gov/your-government/city-council/council-roster; activistdiarybykellyhammargren.substack.com/p/how-did-we-fare-at-the-last-berkeley'),
  ('2742f64b-e2eb-4faf-b90f-858f87ff95db', '06b7e384-9155-4183-bd63-3966bd5e0706', '116aace8-9440-498b-bf1d-ebb196727c85', 'Cecilia Lunaparra', '7ab06c06-30a1-568b-b790-17a6ec9bc257', 'Syrak Micael', 'Syrak', 'Micael', '2026-12-01', 'month', false, 'berkeleyca.gov/your-government/city-council/council-roster; activistdiarybykellyhammargren.substack.com/p/how-did-we-fare-at-the-last-berkeley'),
  ('32746b12-a950-413b-9771-c3567ec221c2', 'b64193e6-c724-4ea9-a7a0-20a9584e6267', 'eba94628-3dc2-49d8-b6c5-3a95ceab0616', 'Janet Keo Conklin', '09211259-27b7-5fb4-b051-63c082f976ab', 'Mary Paningsoro', 'Mary', 'Paningsoro', '2026-12-08', 'day', false, 'lapalmaca.api.civicclerk.com/v1/Meetings/GetMeetingFileStream(fileId=428,plainText=false); cityoflapalma.org/66/City-Council'),
  ('1b17729f-1712-477a-8734-b86fae7cfed1', '70aa26e7-2003-40ac-8b7d-76c847cc0b71', 'c665903d-81aa-4b8e-a149-caaa8406b731', 'Fred Keeley', '226c30c6-00f4-5f4f-ab6a-8d2972b9aa51', 'Ryan Coonerty', 'Ryan', 'Coonerty', '2026-12-08', 'day', false, 'localnewsmatters.org/2026/12/11/changing-of-the-guard-santa-cruz-welcomes-new-mayor-as-keeley-ends-40-year-career; votescount.santacruzcountyca.gov/Home/Publicofficialsroster/ElectedOfficialsofSantaCruzCounty/City/santacruz.aspx'),
  ('b1602c6d-41ec-4b0b-9430-cb6b3a99799d', '87e043c1-251f-4ae4-a672-a6afab3ad396', '5da15d98-0c68-4f8c-8292-12e16e3330ae', 'Pat Ravasio', '638a715a-1d14-580c-a9c1-46878763698b', 'David C. Bell', 'David', 'Bell', '2026-12-08', 'day', false, 'marinij.com/2026/12/17/editorial-corte-madera-continues-to-grapple-with-brown-act/; kqed.org/elections/results/marin'),
  ('e4dd6fe5-9937-47ae-b78d-8e40445b6850', '54b711f0-572a-496a-8739-5bd1ab16c3e9', 'fa0fb994-05bc-465c-8b40-4f97446f3677', 'Rosa Thomas', '3a089bdc-810a-538b-ba1b-5f37b0689316', 'Ava Fruin', 'Ava', 'Fruin', '2026-12-08', 'day', false, 'marinij.com/2026/12/17/editorial-corte-madera-continues-to-grapple-with-brown-act/; kqed.org/elections/results/marin'),
  ('bae5cfdc-e1a3-4335-b53f-ce314a6ac8d9', '72503e49-3421-4f76-b917-d9e927e188c5', '3c9b607b-5dd6-43ab-ac4f-cab553adb7ab', 'Pam Foley', '8d36c32f-b341-50bd-a209-0175257f7d17', 'Genny Altwer', 'Genny', 'Altwer', '2027-01-01', 'day', true, 'mercurynews.com/2026/12/04/genny-altwer-newest-san-jose-city-councilmember/; nbcbayarea.com/news/local/santa-clara-county-november-2026-election-results/4164795/'),
  ('e5556653-1e19-47e8-a8c9-4184dfc157f1', 'ce4e6918-12d6-4ace-983d-119bd02d9710', 'd2596e4d-f491-449e-b112-40be13418112', 'Rafael Mandelman', 'd7b1450b-6aee-51a7-9b5a-c152c3146ed2', 'Gary McCoy', 'Gary', 'McCoy', '2027-01-08', 'day', true, 'media.api.sf.gov/documents/bag_120826_261308_item52.pdf; sf.gov/about-district-8'),
  ('23ef8e6a-150b-4881-bd57-251947a90346', 'd294dd6d-71a4-48ae-ba4a-a2d9f60a34a6', 'eab7b830-c831-45f9-bca8-11b079f42680', 'Shamann Walton', 'd3ef363d-8da0-5dcc-9478-7df683224241', 'Theo Ellington', 'Theo', 'Ellington', '2027-01-08', 'day', true, 'media.api.sf.gov/documents/bag_120826_261308_item52.pdf; sf.gov/about-district-10'),
  ('46f273ba-1863-4504-933f-206b66c5858b', '4732e0dd-b216-4a02-af9d-054eda604548', '27335378-1ca6-4502-8e8f-37d9c1d4b71e', 'Eric Lucan', '40cf81e9-a539-5f81-b6df-482580748316', 'Magali Limeta', 'Magali', 'Limeta', '2027-01-04', 'day', true, 'localnewsmatters.org/2026/07/22/marin-county-district-5-recount-ends-limeta-winner/'),
  ('6148d914-27e1-4f40-a429-f39f78b5a0e5', '1b50b54e-8652-4351-8984-a768bb5db71b', '28ca7ad7-2909-4972-ba7f-c74f38b2d211', 'Gus Kramer', '01a518a1-9c9e-5cad-af65-7af8e9b98da4', 'Vince Robb', 'Vince', 'Robb', '2027-01-04', 'day', true, 'contracostavote.gov/wp-content/uploads/ElectionSummaryReportRPT-47.pdf; richmondside.org/2026/06/29/contra-costa-county-assessor-fbi-investigation/'),
  ('c86ed58c-e708-40b7-8d09-52d581b8650a', '259d893d-ed39-4686-9e96-14121de36b5e', '4b438630-a0ec-4099-8595-eb1727c51303', 'Joanne M. Bohren', '2bbfb47e-846e-50a1-a2ed-76b6ea924c4b', 'Peter Karumbi', 'Peter', 'Karumbi', '2027-01-04', 'day', true, 'contracostavote.gov/wp-content/uploads/ElectionSummaryReportRPT-47.pdf'),
  ('e499b2b3-5a42-4c0c-ab94-055ddd835fdf', 'f5fb9cd1-39cc-4987-98d2-32b237e425d2', 'cf21d448-357f-4656-8894-756a921ab618', 'Erick Roeser', '17171202-86b7-5c3c-b2ee-d07404ccc883', 'Amanda Ruch', 'Amanda', 'Ruch', '2027-01-04', 'day', true, 'results.enr.clarityelections.com/CA/Sonoma/126199/376443/json/en/summary.json; sonomacounty.gov/administrative-support-and-fiscal-services/registrar-of-voters/elections/june-2-2026-statewide-direct-primary-ele'),
  ('e726eb5c-7aad-4c28-a4d1-6053b5d56aab', 'c6e004dc-9adf-4704-93dc-b7b33dcc93e6', 'e59e0ab1-ec08-48f4-9fb6-e7aebbfbc579', 'Charles A. Lomeli', '62875809-6301-532b-baa7-54f5adb7834f', 'Denise Dix', 'Denise', 'Dix', '2027-01-04', 'day', true, 'content.solanocounty.gov/sites/default/files/2026-06/Summary_Results_Report_with_Certification-_SIGNED-6-30-2026_10-59-17_AM.pdf'),
  ('a97c06e2-270d-47e0-a024-ccc709de0240', '0cd78f62-b657-4a5b-975c-ae90cd50750a', 'f67b361f-b0fa-4fe0-b2dc-2b2ca7e8338d', 'Mark Church', '853704d6-ae93-513e-ba9f-0f53f3d3d695', 'David Canepa', 'David', 'Canepa', '2027-01-04', 'day', true, 'smcacre.gov/system/files/2026-06/51_ElectionSummaryReportFINAL.pdf'),
  ('6ad7dd07-ae98-471a-a40b-bb430e5ae107', 'c444ecaa-8cfe-45c8-919b-16bbafe1ad8b', '28aa5a8a-c1f2-4478-8a25-0170156d8e34', 'Jordan Kaufman', '18c2fc02-6329-5d3f-a2ef-cd8c2b831a57', 'Chase Nunneley', 'Chase', 'Nunneley', '2027-01-04', 'day', true, 'criticalreport.substack.com/p/2026-ca-county-elections; turnto23.com/news/in-your-neighborhood/bakersfield/kern-county-treasurer-jordan-kaufman-wont-seek-re-election-backs-assistant-to-t'),
  ('71c1c9e9-7990-462a-9571-fa70306fca15', '547bbf70-881d-4909-a839-82687f24b8b3', '49f40a86-612a-4b0c-bdbd-d3d540668c0e', 'Don H. Gaekle', '17b6ac97-3301-5ea6-834b-bce96eb0fe3d', 'Matt N. Reavill', 'Matt', 'Reavill', '2027-01-04', 'day', true, 'stanvote.gov/past-results/06-02-2026-results.htm; cerescourier.com/news/local/assessor-gaekle-to-retire-at-years-end/'),
  ('78cc5e7e-d27b-4d83-8fee-9ac6c1393560', '72dfe8ec-4049-4de7-b756-08cd24e8ac8d', 'dec16dc8-f0a9-467e-8855-04f92e55716f', 'Donna Riley', 'b360dd9c-2f06-578b-a435-70eec34c4802', 'Dolores Sarenana', 'Dolores', 'Sarenana', '2027-01-04', 'day', true, 'stanvote.gov/past-results/06-02-2026-results.htm'),
  ('c61b564d-7069-4419-bb18-b40cf45dd278', '5eb451d1-15dc-41ef-a181-972015e08aea', 'd1a4d631-24b7-49b6-b298-391acbb9a1c3', 'Ensen Mason', 'cb4a0de7-9f8a-5d07-a225-e474bf5cffe6', 'Ryan Hutchison', 'Ryan', 'Hutchison', '2027-01-04', 'day', true, 'results.rov.sbcounty.gov/Results/20260602/; sbsun.com/2026/09/04/judge-rules-against-ensen-mason-clears-way-for-ryan-hutchison-to-serve-as-san-bernardino-county-auditor/'),
  ('9043ef50-eb2d-4e10-97b3-b6ef780147e3', 'd56b156d-84ab-4bb2-b644-a7085b731b01', 'b2ed5db8-27f5-4a6b-93de-97af50fb2c65', 'Theodore Alejandre', '5caebf09-cf61-5a67-834b-65575c8782fc', 'Cali Binks', 'Cali', 'Binks', '2027-01-04', 'day', true, 'uploads.rov.sbcounty.gov/ROV/News/2026/1103/Certification_ElectionResults.pdf; iecn.com/county-superintendent-ted-alejandre-state-of-education'),
  ('9f37514a-bc19-4585-bffc-f0720bb2cf2d', '49f9af2a-6a91-419b-8b6a-d2d91ae08ce5', 'd683354b-0dcd-4116-ab3b-cc1fef246e6f', 'Joseph E. Holland', '53121bb4-16d3-571a-89bc-b40db27c5380', 'Melinda Greene', 'Melinda', 'Greene', '2027-01-04', 'day', true, 'content.civicplus.com/api/assets/86c280f3-70cb-43bf-979e-2eec96298ecf; noozhawk.com/santa-barbara-county-certifies-results-of-june-election/'),
  ('b7f1540f-768d-4aa9-8cf2-f56886bf32e5', 'f5207260-b0d5-45c6-b62f-0bb6f099f5dc', 'b4191edc-25fb-4545-9bec-66e460a4adfd', 'Betsy M. Schaffer', 'c6091bf2-3b7d-5900-ab63-49889fbb100c', 'Kyle Slattery', 'Kyle', 'Slattery', '2027-01-04', 'day', true, 'content.civicplus.com/api/assets/86c280f3-70cb-43bf-979e-2eec96298ecf; noozhawk.com/santa-barbara-county-certifies-results-of-june-election/'),
  ('6bee72b6-7108-4484-b65e-1b229da4368d', '86656212-b6ff-4ca4-a90e-2bead65bfd45', '525ff0d2-b4a7-4010-82ee-5f88e7d07832', 'Harry E. Hagen', 'cbaf593a-5af0-53d7-878b-0285f53c7a10', 'Kimberly A. Tesoro', 'Kimberly', 'Tesoro', '2027-01-04', 'day', true, 'content.civicplus.com/api/assets/86c280f3-70cb-43bf-979e-2eec96298ecf'),
  ('6494ed65-133f-4c88-b510-81ff34e25547', '31a2bd04-ca71-42d0-8024-72942d28e1ea', '64b286cd-0c7a-4095-93be-408600588a65', 'Jeffery S. Burgh', 'f9a88716-0594-5bfd-aa86-029848ea489a', 'Michelle K. Yamaguchi', 'Michelle', 'Yamaguchi', '2027-01-04', 'day', true, 'ojaivalleynews.com/news/county/state-primary-election-results-for-ventura-county/article_ec20a22a-15f7-41f1-b44c-8147f2fded32.html; clerkrecorder.venturacounty.gov/wp-content/uploads/2026/04/cfmcfmr009_nominationlist_04-28-2026.pdf'),
  ('f1e9870e-45c7-4d9a-99ab-9e775ac44eb1', 'ff6c778c-485d-4f5c-a2ed-b083ae25859c', 'beb653c6-224d-4f7a-9e0a-252a9ec33a2e', 'Sue Horgan', '01f835fa-d0e4-5ac1-ae74-7a4ce93f2772', 'Marilou Tan', 'Marilou', 'Tan', '2027-01-04', 'day', true, 'venturacounty.gov/ttc/organization-assist-treasuretax-collector/');

CREATE TEMP TABLE ca_0838_seat (city text, office_id uuid, chamber_id uuid, district_id uuid, new_pid uuid, new_name text, first_name text, last_name text,
  start_date date, how_started text, src text) ON COMMIT DROP;
INSERT INTO ca_0838_seat VALUES
  ('La Palma', '5f5cfc65-8882-5284-8cc4-b4f19cf688d0', 'cd7f5468-cabe-416d-b8db-54c7b83a4923', 'fc7d8d2f-da3d-48cb-9955-1f27e82bcfc3', '010f42d6-62f1-5bfe-b7c4-e3c20861457a', 'Andrew H. Kim', 'Andrew', 'Kim', '2026-12-08', 'elected', 'lapalmaca.api.civicclerk.com/v1/Meetings/GetMeetingFileStream(fileId=428,plainText=false); cityoflapalma.org/66/City-Council'),
  ('Los Alamitos', '563d8376-1766-5ecf-9433-2ee47bba117e', '0a0af4c0-a8fc-43f8-b12e-1e1ba18a480b', '92991707-4fa1-437f-8916-ae6f073441fe', '9123099e-3119-551c-8053-5f9790a4d679', 'Tanya Doby', 'Tanya', 'Doby', '2020-01-14', 'appointed', 'losal360.com/tanya-doby-appointed-to-los-alamitos-city-council/; cityoflosalamitos.org/321/Tanya-Doby');

CREATE TEMP TABLE ca_0838_people ON COMMIT DROP AS
SELECT politician_id FROM ca_0838_starts UNION SELECT politician_id FROM ca_0838_early UNION SELECT old_pid FROM ca_0838_turn UNION SELECT new_pid FROM ca_0838_turn
UNION SELECT new_pid FROM ca_0838_seat UNION SELECT politician_id FROM essentials.office_terms WHERE id IN (SELECT term_id FROM ca_0838_ends);

-- P1: every row is the one the plan was built on.
DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM (SELECT * FROM ca_0838_starts UNION ALL SELECT * FROM ca_0838_early) pl
    JOIN essentials.office_terms t ON t.id = pl.term_id AND t.office_id = pl.office_id AND t.politician_id = pl.politician_id
         AND t.term_start IS NOT DISTINCT FROM pl.old_start AND t.start_precision = pl.old_precision AND t.term_end IS NOT DISTINCT FROM pl.old_end
    JOIN essentials.politicians p ON p.id = pl.politician_id AND p.full_name = pl.full_name;
  IF n <> 126 THEN RAISE EXCEPTION 'CA_0838 P1: % of 126 terms are as planned', n; END IF;
  SELECT count(*) INTO n FROM ca_0838_early pl
   WHERE EXISTS (SELECT 1 FROM essentials.office_terms e WHERE e.office_id = pl.office_id AND e.politician_id = pl.politician_id AND e.id <> pl.term_id
                  AND (e.term_start IS NULL OR e.term_start < pl.cur_start) AND (e.term_end IS NULL OR e.term_end >= pl.cur_start - 60));
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0838 P1: % people already have service just before the planned row', n; END IF;
  SELECT count(*) INTO n FROM ca_0838_ends pl JOIN essentials.office_terms t ON t.id = pl.term_id AND t.term_end = pl.old_end
    JOIN essentials.politicians p ON p.id = t.politician_id AND p.full_name = pl.full_name;
  IF n <> 2 THEN RAISE EXCEPTION 'CA_0838 P1: % of 2 outgoing terms are as planned', n; END IF;
  SELECT count(*) INTO n FROM ca_0838_turn pl JOIN essentials.office_terms t ON t.id = pl.term_id AND t.office_id = pl.office_id AND t.politician_id = pl.old_pid AND t.term_end IS NULL
    JOIN essentials.politicians p ON p.id = pl.old_pid AND p.full_name = pl.old_name JOIN essentials.offices o ON o.id = pl.office_id AND NOT o.is_vacant;
  IF n <> 25 THEN RAISE EXCEPTION 'CA_0838 P1: % of 25 changing seats are as planned', n; END IF;
  SELECT count(*) INTO n FROM (SELECT new_pid, new_name FROM ca_0838_turn UNION ALL SELECT new_pid, new_name FROM ca_0838_seat) x
    JOIN essentials.politicians p ON p.id = x.new_pid OR lower(p.full_name) = lower(x.new_name);
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0838 P1: % of the newcomers are already here', n; END IF;
  SELECT count(*) INTO n FROM ca_0838_seat s JOIN essentials.chambers ch ON ch.id = s.chamber_id JOIN essentials.governments g ON g.id = ch.government_id AND g.name = 'City of ' || s.city || ', California, US'
    JOIN essentials.districts d ON d.id = s.district_id AND d.label = 'At-Large'
   WHERE (SELECT count(*) FROM essentials.offices o WHERE o.chamber_id = s.chamber_id AND o.title IN ('Council Member', 'Mayor')) = 4;
  IF n <> 2 THEN RAISE EXCEPTION 'CA_0838 P1: % of 2 councils have four seats', n; END IF;
END $$;

CREATE TEMP TABLE ca_0838_new ON COMMIT DROP AS SELECT new_pid, new_name, first_name, last_name, src FROM ca_0838_turn UNION ALL SELECT new_pid, new_name, first_name, last_name, src FROM ca_0838_seat;
INSERT INTO essentials.politicians (id, full_name, first_name, last_name, is_active, source)
SELECT new_pid, new_name, first_name, last_name, true, src || ' (CA_0838)' FROM ca_0838_new WHERE new_pid <> '010f42d6-62f1-5bfe-b7c4-e3c20861457a';
-- Andrew H. Kim (La Palma) is neither Judge Andrew C. Kim nor the 2026 Los Angeles mayoral candidate Andrew K. Kim: see @duplicate-pair above
SET LOCAL essentials.allow_duplicate_name = 'on';
INSERT INTO essentials.politicians (id, full_name, first_name, last_name, is_active, source)
SELECT new_pid, new_name, first_name, last_name, true, src || ' (CA_0838)' FROM ca_0838_new WHERE new_pid = '010f42d6-62f1-5bfe-b7c4-e3c20861457a';
SET LOCAL essentials.allow_duplicate_name = 'off';

-- @incumbency-decision: gated — dates starts, adds past service, changes 25 seats and adds two; the guard compares every race row of all these people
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
   AND rc.politician_id IN (SELECT politician_id FROM ca_0838_people);

UPDATE essentials.office_terms t
   SET term_start = pl.new_start, start_precision = pl.new_precision,
       source = t.source || ' | CA_0838: start was ' || coalesce(pl.old_start::text || ' (' || pl.old_precision || ')', 'NULL') || '; ' || pl.evidence
  FROM ca_0838_starts pl WHERE t.id = pl.term_id;
UPDATE essentials.office_terms t SET term_end = pl.new_end, source = t.source || ' | CA_0838: last day was ' || pl.old_end || '; the successor took the oath on the 17th'
  FROM ca_0838_ends pl WHERE t.id = pl.term_id;

INSERT INTO essentials.office_terms (office_id, politician_id, term_start, term_end, start_precision, how_started, how_ended, source)
SELECT office_id, politician_id, first_start, cur_start - 1, first_precision, how_started, 'term_expired', 'CA_0838: ' || evidence FROM ca_0838_early;

UPDATE essentials.office_terms t SET source = t.source || ' | CA_0838: succeeded by ' || pl.new_name || ', ' || pl.src FROM ca_0838_turn pl WHERE t.id = pl.term_id;
SELECT essentials.seat_officeholder(office_id, new_pid, start_date, 'CA_0838: ' || src, 'elected', prec) FROM ca_0838_turn;

INSERT INTO essentials.offices (id, chamber_id, district_id, title, representing_state, seats, normalized_position_name, is_appointed_position, is_vacant, faces_retention_vote, voting_powers)
SELECT office_id, chamber_id, district_id, 'Council Member', 'CA', 1, 'Council Member', false, false, false, 'full' FROM ca_0838_seat;
SELECT essentials.seat_officeholder(office_id, new_pid, start_date, 'CA_0838: ' || src, how_started, 'day') FROM ca_0838_seat;

DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM ca_0838_people;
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
  SELECT count(*) INTO n FROM ca_0838_starts pl JOIN essentials.office_terms t ON t.id = pl.term_id AND t.term_start = pl.new_start AND t.start_precision = pl.new_precision;
  IF n <> 125 THEN RAISE EXCEPTION 'CA_0838 P2: % of 125 starts are set', n; END IF;
  SELECT count(*) INTO n FROM ca_0838_early pl JOIN essentials.office_terms e ON e.office_id = pl.office_id AND e.politician_id = pl.politician_id
     AND e.term_start = pl.first_start AND e.term_end = pl.cur_start - 1 AND e.source LIKE 'CA_0838: %';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0838 P2: % of 1 earlier rows are in place', n; END IF;
  SELECT count(*) INTO n FROM (SELECT * FROM ca_0838_starts UNION ALL SELECT * FROM ca_0838_early) pl
    JOIN essentials.office_current_holder och ON och.office_id = pl.office_id AND och.politician_id = pl.politician_id;
  IF n <> 120 THEN RAISE EXCEPTION 'CA_0838 P2: % of 120 staying officials still hold their seat', n; END IF;
  SELECT count(*) INTO n FROM ca_0838_turn pl JOIN essentials.office_current_holder och ON och.office_id = pl.office_id AND och.politician_id = CASE WHEN pl.future THEN pl.old_pid ELSE pl.new_pid END;
  IF n <> 25 THEN RAISE EXCEPTION 'CA_0838 P2: % of 25 changing seats show the right person today', n; END IF;
  SELECT count(*) INTO n FROM ca_0838_turn pl JOIN essentials.office_holders_as_of('2027-01-08') h ON h.office_id = pl.office_id AND h.politician_id = pl.new_pid;
  IF n <> 25 THEN RAISE EXCEPTION 'CA_0838 P2: % of 25 newcomers hold their seat on 2027-01-08', n; END IF;
  SELECT count(*) INTO n FROM ca_0838_seat s JOIN essentials.office_current_holder h ON h.office_id = s.office_id AND h.politician_id = s.new_pid AND h.term_start = s.start_date;
  IF n <> 2 THEN RAISE EXCEPTION 'CA_0838 P2: % of 2 new seats are held', n; END IF;
END $$;

COMMIT;
