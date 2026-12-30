BEGIN;

-- =============================================================================
-- CA_0846: fourteen Nevada and Arizona local bodies and the statewide officers of both states: when each official first took the seat they hold now, who has changed since the 2026 elections, and who takes office in January 2027
-- =============================================================================
-- Created 2026-12-29 with Chris Andrews. Steward slot CA_0846 (CA_ = Chris Andrews).
-- Why: "Since" on a profile = when the person first took the office they hold now (ruling, Chris, 2026-12-28; backend/src/lib/officeSince.ts).
-- Bodies: Tucson, South Tucson, Pima County, Marana, Oro Valley, Sahuarita; Las Vegas, North Las Vegas, Henderson, Boulder City, Reno, Clark County and its school district, Washoe County;
--   plus the 15 statewide officers of Arizona and Nevada who had no start. 111 officials. Evidence per person: backend/data/office-since/2026-12-29-nv-az-check.json
-- 1. 103 terms with no start get one. OLD VALUES: term_start NULL, start_precision unknown.
-- 2. 11 seats have a new holder today. OLD VALUES: each outgoing term had term_end NULL and how_ended NULL, is_vacant false.
--    Reno Municipal Court Department 1 was flagged vacant (vacant_since NULL, no term) and carried a description saying the seat has no judge; both are cleared. OLD description:
--    Reno Municipal Court has four elected departments, and this one has no judge. The court's own roster lists Department 1 as vacant. Empowered Vote has not established the date the seat became empty, so none is shown. The department was on the ballot on 3 November 2026 and the count was not certified when this record was written.
--     Reno, Council Member, Ward 4: Meghan Ebert -> Eddie Gomez (2026-11-13)
--     City of Reno, Municipal Court Judge, Department 1: empty seat -> Angela Gianoli (2026-11-13)
--     Las Vegas, Council Member, Ward 2: Kara Kelley -> Shannon Nordstrom (2026-12-02)
--     North Las Vegas, Mayor: Pamela Goynes-Brown -> Daniele Monroe-Moreno (2026-12-01)
--     North Las Vegas, Council Member, Ward 3: Scott Black -> Ida Zeiler (2026-12-01)
--     Oro Valley, Council Member (Vice Mayor): Melanie Barrett -> Rhonda Piña (2026-11-04)
--     Oro Valley, Mayor: Joseph "Joe" Winfield -> Melanie Barrett (2026-11-04)
--     Oro Valley, Council Member: Joyce Jones-Ivey -> Rosa Dailey (2026-11-04)
--     Oro Valley, Council Member: Josh Nicolson -> Matt Wood (2026-11-04)
--     Marana, Council Member: Patti Comerford -> Jackie McGuire (2026-11-17)
--     South Tucson, Council Member: Brian Flagg -> Lourdes Escalante (2026-12-22)
-- 3. 10 people who take office in January 2027 on the day the law gives, stored now with that date as CA_0838 did: the seat changes by itself on the day.
--     Washoe County, Commissioner, District 2: Michael Clark -> Marie Rodriguez (2027-01-04)
--     Washoe County, Commissioner, District 5: Jeanne Herman -> Brian Wadsworth (2027-01-04)
--     State of Arizona, State Mine Inspector: Les Presmyk -> Brian Matlock (2027-01-04)
--     State of Arizona, Commissioner: Kevin Thompson -> Jonathon Hill (2027-01-04)
--     State of Arizona, Commissioner: Nick Myers -> Clara Pratte (2027-01-04)
--     State of Nevada, Governor: Joe Lombardo -> Aaron Ford (2027-01-04)
--     State of Nevada, Lieutenant Governor: Stavros Anthony -> Sandra Jauregui (2027-01-04)
--     State of Nevada, Controller: Andy Matthews -> Michael MacDougall (2027-01-04)
--     State of Nevada, Treasurer: Zach Conine -> Tya Mathis-Coleman (2027-01-04)
--     Clark County, Commissioner (District F): Justin Jones -> Minja Yan (2027-01-04)
--    Statewide winners rest on news calls and our race record; neither state's certified canvass could be read (both sites refused).
--    Arizona Corporation Commission: CC_0498 refused this race because nobody had said which two of the five leave. They are Kevin Thompson and Nick Myers (terms from January 2023); Lopez, Walden and Marquez Peterson were sworn in on 2025-01-06.
--    At-large seats have no numbers in these bodies: which newcomer follows which outgoing member is our pairing.
--    Titles: the vice mayor is now Elizabeth Robb in Oro Valley (orovalleyaz.gov elected officials page) and Dulce Jimenez in South Tucson (tucsonspotlight.org, 2026-12-22 meeting).
--    'Council Member (Vice Mayor)' moves from the Barrett (now Pina) seat to the Robb seat, and from the Brown-Dominguez seat to the Jimenez seat; without this the newcomer Pina would show as vice mayor.
--    OLD VALUES: 0eb06500-aef5-4897-9944-4ca01dcc425f was Council Member (Vice Mayor); db51ab2e-93d8-49cd-b2e9-f418b0975ced was Council Member; 9510aa0a-921a-4e6f-b595-b1b4d532b484 was Council Member (Vice Mayor); 4fc1fd5a-2fd4-4828-a491-1625d46ce5b2 was Council Member.
-- 4. race_candidates.is_incumbent corrected: none.
-- NOT SEATED, see "recheck" in the evidence file: Jennifer Atlas (Henderson Ward III, for Carrie Cox: takes office at the first regular council meeting of January 2027, day not printed on a page we could read).
-- Not established, still blank: Shelly T. O'Neill (Reno).
-- Rules used: Reno redrew five wards and an at-large seat into six wards in 2024, so Taylor, Reese and Anderson count from 2024-11-15; Martinez (Ward 3) kept his number.
--   North Las Vegas terms begin on the charter's day, 2026-12-01; the oath ceremony was 2026-12-02. A month or year is stored where no day was read.
--
-- ROLLBACK: delete the terms whose source starts 'CA_0846: '; set term_start NULL and start_precision 'unknown' for ca_0846_starts; for the outgoing people set term_end and how_ended to NULL;
--   delete the 12 new politicians (source ends '(CA_0846)'); cut every source at ' | CA_0846'; restore the Department 1 vacancy flag and description.
-- NOT RE-RUNNABLE by design: P1 refuses once the rows have moved.
-- STATUS: see the PR; applied by hand with npm run db:apply-public.
-- @profile-decision: follow-up — Eddie Gomez, Angela Gianoli, Shannon Nordstrom, Ida Zeiler, Rhonda Piña, Rosa Dailey, Matt Wood, Jackie McGuire, Lourdes Escalante, Marie Rodriguez, Brian Wadsworth, Minja Yan; and Daniele Monroe-Moreno, Melanie Barrett, Brian Matlock, Jonathon Hill, Clara Pratte, Aaron Ford, Sandra Jauregui, Michael MacDougall, Tya Mathis-Coleman for their new offices
-- =============================================================================

CREATE TEMP TABLE ca_0846_starts (office_id uuid, politician_id uuid, term_id uuid, full_name text, old_start date, old_precision text, old_end date,
  new_start date, new_precision text, how_started text, evidence text) ON COMMIT DROP;
INSERT INTO ca_0846_starts VALUES
  ('c8089646-bc27-4013-a324-dca27510d228', '1ce510bf-2eed-4335-83a8-54fa2079b8a3', 'd51209c1-8db1-49ca-8c50-6b1138e30907', 'Paul Diaz', NULL, 'unknown', NULL, '2018-04-02', 'day', 'elected', 'oldcms.pima.gov/UserFiles/Servers/Server_6/File/Government/elections/pdfs/Election%20Results/City%20of%20South%20Tucson%20March%20; tucson.com/news/local/article_2a54124e-6bf4-53ee-91af-8f0444daf02e.html'),
  ('3bd0e033-313f-41dd-914c-ed550b707278', 'aec8b558-0a8b-4ee1-bc26-1cb9369f6ed5', 'ed839990-20bf-46d3-986d-c8e1275a0e3c', 'Cesar Aguirre', NULL, 'unknown', NULL, '2022-01-01', 'year', 'elected', 'peoplesworld.org/article/a-big-victory-in-a-small-arizona-city/; content.civicplus.com/api/assets/az-pimacounty/70fc90b2-b396-40b1-acde-c378fa585295'),
  ('1f856023-54dd-4e93-848b-7445ab7823c3', '932bed88-cb72-4611-8394-05f6f476d307', '34240f1d-e3f8-49be-8d93-36405701e70c', 'Brian Flagg', NULL, 'unknown', NULL, '2022-01-01', 'year', 'elected', 'tucsonspotlight.org/8-candidates-vie-for-3-south-tucson-council-seats/; tucsonspotlight.org/south-tucson-city-council-fills-seat-city-manager-resigns/'),
  ('4fc1fd5a-2fd4-4828-a491-1625d46ce5b2', '0a258242-d8c2-43ca-89ae-b891db3e21d8', '19d25eda-84b0-41f7-b08c-8fa1582aec7a', 'Dulce Jimenez', NULL, 'unknown', NULL, '2024-11-19', 'day', 'elected', 'tucsonspotlight.org/new-south-tucson-city-council/; pima.gov/asset/191e3965-6d77-4c09-b768-304d107ed0e2'),
  ('19d8992a-4e93-408f-8b30-65f5837c6807', 'a6888435-018b-448c-8272-163a330fd5e3', '5621e532-fd72-4261-8f49-24e1ebe365b5', 'Pablo Robles', NULL, 'unknown', NULL, '2024-11-19', 'day', 'elected', 'tucsonspotlight.org/new-south-tucson-city-council/; pima.gov/asset/191e3965-6d77-4c09-b768-304d107ed0e2'),
  ('7c1e6fd1-4011-4fb6-859a-8f9bf09d8f5f', '94fd53ed-f05a-4e65-a600-0fb5076f2109', 'ea5e3ef3-1725-432d-9b13-685862b4e2c8', 'Roxanna Valenzuela', NULL, 'unknown', NULL, '2022-01-01', 'year', 'elected', 'tucsonspotlight.org/8-candidates-vie-for-3-south-tucson-council-seats/; peoplesworld.org/article/a-big-victory-in-a-small-arizona-city/'),
  ('9510aa0a-921a-4e6f-b595-b1b4d532b484', 'cbee242a-e992-46e6-a7ea-5aad11816c50', '8e306935-3f91-405b-9ef3-c2fbd73ba9bf', 'Melissa Brown-Dominguez', NULL, 'unknown', NULL, '2024-11-19', 'day', 'elected', 'tucsonspotlight.org/new-south-tucson-city-council/; pima.gov/asset/191e3965-6d77-4c09-b768-304d107ed0e2'),
  ('63d01b37-8130-4a5a-b147-c83415708fba', '4c8cda02-3918-4593-b225-b22651b194d0', 'de5059ea-3297-443a-b128-4151dd2ed543', 'Lane Santa Cruz', NULL, 'unknown', NULL, '2019-12-02', 'day', 'elected', 'tucson.com/news/local/article_8e47ce89-8376-5a7d-a692-ff8f47833d81.html; tucson.com/news/local/govt-and-politics/article_a6396582-56d0-11ec-a4ad-e71a7ecfa13a.html'),
  ('24edfea4-eeb0-4a23-8dc0-9fd783b96b75', '29c8d055-b661-4940-a052-20eece394d6f', 'd029af1d-01f6-43d9-ac07-c9f992c7d82f', 'Paul Cunningham', NULL, 'unknown', NULL, '2010-05-11', 'day', 'appointed', 'tucsonaz.gov/Government/Mayor-Council-and-City-Manager/City-Council-Wards/Ward-2/Paul-Cunninghams-Bio; blogforarizona.net/paul-cunningham-appointed-to-ward-2-tucson-city-council-seat/'),
  ('5e7a8e68-01ab-4d93-b2c3-4fa643b67998', '3265b939-5585-4edc-a524-2841c7fe6f3d', '02caac61-e2af-4923-8ff8-b3d1a44649ea', 'Kevin Dahl', NULL, 'unknown', NULL, '2021-12-06', 'day', 'elected', 'tucsonaz.gov/Government/Mayor-Council-and-City-Manager/City-Council-Wards/Ward-3; tucson.com/news/local/govt-and-politics/article_a6396582-56d0-11ec-a4ad-e71a7ecfa13a.html'),
  ('73626620-2f8c-4c4f-afcd-4a33bb45d4a7', 'a289a080-4a6c-4a46-8772-84c02c2d4903', 'c68ab456-3dbf-4f31-863f-e17f36ff0393', 'Nikki Lee', NULL, 'unknown', NULL, '2019-12-02', 'day', 'elected', 'tucson.com/news/local/article_8e47ce89-8376-5a7d-a692-ff8f47833d81.html'),
  ('9aea88cb-89a6-45ab-85b3-bc22e5cd154c', '01feb7ad-df57-42bd-9533-073a9edf8c52', '0377a5bd-32d9-4128-b138-07718227ff4c', 'Selina Barajas', NULL, 'unknown', NULL, '2025-12-02', 'day', 'elected', 'tucsonspotlight.org/tucson-city-council-marks-historic-shift-in-representation/'),
  ('5224b44a-f55a-47da-86e6-5a95ebc79565', 'bf1901df-040d-4005-86e9-ef3e975295b7', 'da65b648-6276-4217-b265-01a4d2c70d71', 'Miranda Schubert', NULL, 'unknown', NULL, '2025-12-02', 'day', 'elected', 'tucsonspotlight.org/tucson-city-council-marks-historic-shift-in-representation/'),
  ('1ffda701-1dcc-44ef-a8d9-c9e270f67432', '27e6aaca-8af5-4ec5-a30b-ac4aa19d2df5', '86eec7b6-72da-4261-9eeb-8ff32323f351', 'Regina Romero', NULL, 'unknown', NULL, '2019-12-02', 'day', 'elected', 'tucson.com/news/local/article_8e47ce89-8376-5a7d-a692-ff8f47833d81.html; tucsonaz.gov/Government/Mayor-Council-and-City-Manager/Mayor-Regina-Romero'),
  ('431075f9-6f06-4e22-8c57-51e445b9ae15', 'b33f37df-5537-4eee-bb5b-b401a135bc1b', 'f73923b5-e03a-4064-99ba-8ae8824d3cef', 'Rex Scott', NULL, 'unknown', NULL, '2021-01-01', 'month', 'elected', 'content.govdelivery.com/accounts/AZPIMA/bulletins/2b39946; content.civicplus.com/api/assets/ebab1fcc-4638-4f44-9ab1-ff7078b6fae9'),
  ('75de1921-dab6-41cc-bbb4-a4483c20e378', 'be550e00-b04c-4717-99bc-75bd4e8d6608', '9bc6304a-aa13-4398-9c67-a610d7977a1a', 'Dr. Matt Heinz', NULL, 'unknown', NULL, '2021-01-01', 'month', 'elected', 'content.govdelivery.com/accounts/AZPIMA/bulletins/2b39946; tucson.com/news/local/government-politics/article_2aa72615-3f63-439f-93c9-1cf1eda27eae.html'),
  ('b4b8f033-e071-42d8-b4f1-b0dcbd0f869b', 'f928a8f0-07fc-47c4-98b2-9801e6adf3dd', 'f44b6078-f7ee-4ab9-8dc5-fb8ed91cece2', 'Jennifer Allen', NULL, 'unknown', NULL, '2025-01-01', 'month', 'elected', 'tucson.com/news/local/government-politics/article_2aa72615-3f63-439f-93c9-1cf1eda27eae.html; content.civicplus.com/api/assets/ebab1fcc-4638-4f44-9ab1-ff7078b6fae9'),
  ('0f11acb1-d287-4cc4-9a84-0d35034fac97', '41c2b862-78c8-4a27-96c5-50dcdb3a254e', '2ac24681-1e5a-4fc5-a3d3-ec85328538c7', 'Steve Christy', NULL, 'unknown', NULL, '2017-01-01', 'month', 'elected', 'tucsonspotlight.org/christy-eyes-third-term/; thevailvoice.com/district-4-updates-2/'),
  ('989f9280-8e39-4160-8c5d-d1fbdcf6cfb8', '0e4bebcf-76b4-49df-9197-c114e84d3bd1', 'e8480952-c3e5-4d74-be75-56fa459b631b', 'Andrés Cano', NULL, 'unknown', NULL, '2025-04-15', 'day', 'appointed', 'tucson.com/news/local/government-politics/article_18fd2963-c63c-4f68-ae8d-eb8bc2411485.html; azluminaria.org/2025/04/15/supervisors-appoint-andres-cano-to-represent-pima-countys-district-5/'),
  ('f9484c19-c117-4d41-9a92-895e0879dd5d', 'e974aae0-fd87-4bf7-91dc-6935533a80ba', 'c3bb1723-c64b-44a3-bebc-797978ef236a', 'Teri Murphy', NULL, 'unknown', NULL, '2025-02-25', 'day', 'appointed', 'maranaaz.gov/Newsroom-Entries/2025/Marana-Welcomes-Newly-Appointed-Council-Member-Teri-Murphy'),
  ('e79d1e53-2c85-4d34-98bc-b7017497dc2e', '84e71183-dc0c-46de-8b28-d99c41dc8579', 'cccd1f9f-e02a-4b36-a60a-049a479c02be', 'Herb Kai', NULL, 'unknown', NULL, '1993-01-01', 'year', 'unknown', 'maranaaz.gov/files/assets/cityofmarana/v/1/council/documents/counciltermsfrom1977-2015.pdf'),
  ('45bf5933-cde0-41c4-aebb-7dbf8819b358', 'd2690186-3c41-455f-b2c4-a94cb8eb5ff5', '4105fa57-3656-4d44-8c48-02f5ce8d76cc', 'John Officer', NULL, 'unknown', NULL, '2018-04-17', 'day', 'appointed', 'kold.com/story/38023979/john-officer-appointed-marana-town-councilmember/'),
  ('bf62dddc-8d0a-4970-b7fd-9219605a8d5e', 'cb526b61-89e2-4c0f-b60c-f359e7193192', '30292c9b-4403-41a7-b6cc-92bb741c86b6', 'Patrick Cavanaugh', NULL, 'unknown', NULL, '2024-11-06', 'day', 'elected', 'maranaaz.gov/Newsroom-Entries/2024/Swearing-In-Ceremony-for-Mayor-and-Councilmembers'),
  ('627a64ac-b2b5-4c8e-9912-22ff0756b7f8', 'ad923125-6ce2-44ea-ac1d-a8eb701bff01', '271fb55a-620c-488b-9a89-72568ef5dfb6', 'Patti Comerford', NULL, 'unknown', NULL, '2001-06-01', 'month', 'unknown', 'maranaaz.gov/files/assets/cityofmarana/v/1/council/documents/counciltermsfrom1977-2015.pdf; destinyhosted.com/marandocs/2026/CSPEC/20261102_3222/3220_11_02_2026%20Special%20Council%20Meeting%20Summary%20Minutes.pdf'),
  ('4d222964-16fb-4063-9aae-12625654e4f3', '4a9bf58b-fd95-4010-81fa-481e1561633d', 'e9c19840-85cf-486c-ba16-a4bcc37dc4ff', 'Roxanne Ziegler', NULL, 'unknown', NULL, '2007-05-01', 'month', 'elected', 'maranaaz.gov/files/assets/cityofmarana/v/1/council/documents/counciltermsfrom1977-2015.pdf; maranaaz.gov/Council/Council-Bios/Vice-Mayor-Roxanne-Ziegler'),
  ('ac3daf57-c50a-4056-af79-acdda23551df', '3b09d8a3-641f-43f9-b3cc-0ce695b54aef', 'dc5d4d1b-45a4-430f-b690-51bdbd5a4c82', 'Jon Post', NULL, 'unknown', NULL, '2025-01-07', 'day', 'appointed', 'maranaaz.gov/Newsroom-Entries/2025/Jon-Post-Appointed-as-Mayor-of-Marana-Roxanne-Ziegler-Named-Vice-Mayor; maranaaz.gov/Council/Council-Bios/Mayor-Jon-Post'),
  ('7277723c-2841-4e51-b827-94a8e055f38b', 'd9d52a86-359c-45b0-a2c6-297e67c0e669', 'd1072b23-f4a7-4a5e-88eb-581b70bc844d', 'Joyce Jones-Ivey', NULL, 'unknown', NULL, '2018-11-07', 'day', 'elected', 'destinyhosted.com/agenda_publish.cfm?id=67682&mt=ALL&get_month=11&get_year=2018&dsp=ag&seq=299; letorovalleyexcel.blogspot.com/2018/11/new-council-faces-huge-challenges.html'),
  ('db51ab2e-93d8-49cd-b2e9-f418b0975ced', '3bb254c4-0335-4377-b4ae-1313453c8ae9', '076a3add-bc1f-4906-a223-cf63a051e07a', 'Elizabeth Robb', NULL, 'unknown', NULL, '2024-11-06', 'day', 'elected', 'destinyhosted.com/agenda_publish.cfm?id=67682&mt=ALL&get_month=11&get_year=2024&dsp=min&seq=927'),
  ('51669c28-a44d-4770-8dc4-d599f57fa58f', 'aeb4c75b-e4a9-4e94-a7f6-b1d58707d84c', '1583bb5f-5e75-4a4b-9782-7f1f80659924', 'Mary Murphy', NULL, 'unknown', NULL, '2024-11-06', 'day', 'elected', 'destinyhosted.com/agenda_publish.cfm?id=67682&mt=ALL&get_month=11&get_year=2024&dsp=min&seq=927'),
  ('b2c027d6-b6e4-40ab-9029-aed52c354d11', '4e1a2e41-9e27-42db-8b47-00f697266987', '661317a2-a147-434f-8e23-e24224bb7dbb', 'Dr. Harry "Mo" Greene II', NULL, 'unknown', NULL, '2020-11-04', 'day', 'elected', 'destinyhosted.com/agenda_publish.cfm?id=67682&mt=ALL&get_month=11&get_year=2020&dsp=min&seq=510; destinyhosted.com/agenda_publish.cfm?id=67682&mt=ALL&get_month=11&get_year=2024&dsp=min&seq=927'),
  ('7f423665-d191-4c88-83f7-d81f40759e30', '889fe40e-425a-44cc-864f-b191d7c226ae', 'dac062c9-9bfb-40f8-82dc-1e829546b839', 'Josh Nicolson', NULL, 'unknown', NULL, '2018-11-07', 'day', 'elected', 'destinyhosted.com/agenda_publish.cfm?id=67682&mt=ALL&get_month=11&get_year=2018&dsp=ag&seq=299; letorovalleyexcel.blogspot.com/2018/11/new-council-faces-huge-challenges.html'),
  ('0eb06500-aef5-4897-9944-4ca01dcc425f', 'c33b6be0-1192-4483-9343-28084a0f947d', 'bfbbb306-d511-447f-92c8-f8b14e402bd8', 'Melanie Barrett', NULL, 'unknown', NULL, '2018-11-07', 'day', 'elected', 'destinyhosted.com/agenda_publish.cfm?id=67682&mt=ALL&get_month=11&get_year=2018&dsp=ag&seq=299; letorovalleyexcel.blogspot.com/2018/11/new-council-faces-huge-challenges.html'),
  ('b3c8f75c-e8f9-4097-ab14-5790e380f9df', 'd3009d53-a6f0-4ea0-b41d-658ce62e3753', '9b1c471e-3989-480d-9bca-96cd67e9f706', 'Joseph "Joe" Winfield', NULL, 'unknown', NULL, '2018-11-07', 'day', 'elected', 'destinyhosted.com/agenda_publish.cfm?id=67682&mt=ALL&get_month=11&get_year=2018&dsp=ag&seq=299; letorovalleyexcel.blogspot.com/2018/11/new-council-faces-huge-challenges.html'),
  ('b84fc740-1ebe-4625-8709-2aad4f3c824f', '9f846d00-9bcd-43cd-b57f-628d031d531c', '8378b05d-828a-4d3d-a118-a605dfc67906', 'Steven Gillespie', NULL, 'unknown', NULL, '2022-01-01', 'year', 'appointed', 'sahuaritaaz.gov/m/directory/employee?eid=324'),
  ('10e78a80-bac8-4991-87fd-002651ae7e73', 'b9ea3ef0-d4cf-4231-956d-376b6e626ae4', '3932e3b4-cb4d-4f3e-a1f4-754b290bf9e2', 'Diane Priolo', NULL, 'unknown', NULL, '2022-06-01', 'month', 'appointed', 'sahuaritaaz.gov/274/Town-Council'),
  ('65d04184-c9cd-4431-9709-45ce0096de34', '866f1db3-4614-4d4f-a68b-96a2b7767091', 'e037d2ff-ee15-4c12-88e1-cafd76756f0a', 'Kim Lisk', NULL, 'unknown', NULL, '2024-11-18', 'day', 'elected', 'sahuaritaaz.gov/274/Town-Council'),
  ('9bc231e4-d24a-4796-a32d-af63f6da88e3', 'bbfcbd5f-ff32-40d4-af9f-f5c755869571', 'b3ed86ee-9a9f-4ef7-9dd4-7a1708061227', 'Edgar Lytle', NULL, 'unknown', NULL, '2024-11-18', 'day', 'elected', 'sahuaritaaz.gov/274/Town-Council'),
  ('19bcd89d-1386-4e0f-854b-65208b5fe3c5', 'c2553fba-f62f-4d58-8a9e-c183f9e8f15d', '0b54e6ed-3e04-4cf4-8082-46dad8f92df0', 'Deborah Morales', NULL, 'unknown', NULL, '2020-08-24', 'day', 'appointed', 'sahuaritaaz.gov/DocumentCenter/View/4003/History-Sahuarita-Town-Council-; scenicsantaritas.org/incumbent-morales-leads-murphy-as-hundal-wins-third-town-council-seat/'),
  ('fdc06a34-27a6-4260-8a00-be5f7b5139ad', 'f32cba1e-d672-440a-9a18-41a312119f40', 'dfc780c5-4a67-4856-b36c-9abd3dcc98cb', 'Tom Murphy', NULL, 'unknown', NULL, '2013-06-01', 'month', 'elected', 'sahuaritaaz.gov/DocumentCenter/View/4003/History-Sahuarita-Town-Council-; scenicsantaritas.org/incumbent-morales-leads-murphy-as-hundal-wins-third-town-council-seat/'),
  ('13516c7c-60f6-4f60-8489-614da9572731', '49226ba0-9a4f-4269-8415-eac2395fe696', '8de558b2-90e0-4fcc-b018-d1232dee802b', 'Cokie Booth', NULL, 'unknown', NULL, '2022-11-29', 'day', 'elected', 'bouldercityreview.com/news/new-council-seated-72438/; bouldercityreview.com/news/final-election-results-released-132126/'),
  ('f70f8a5a-ab6d-4b41-9782-80c90dea7cce', 'd593c322-4c04-409a-9da4-c77294b1772d', 'c91860db-ffdd-4652-8c4d-d55ef6d0bf51', 'Denise E. Ashurst', NULL, 'unknown', NULL, '2024-12-10', 'day', 'elected', 'bouldercityreview.com/news/ashurst-ready-to-take-seat-on-council-89793'),
  ('9689f7c9-2be9-40ff-8059-a4a534a8ac59', '59d2cdfd-ca4a-4a1b-9a62-1e00ec79b549', 'eb60af67-447c-44f2-929b-a05402d55cd7', 'Steve Walton', NULL, 'unknown', NULL, '2022-11-29', 'day', 'elected', 'bouldercityreview.com/news/new-council-seated-72438/; bouldercityreview.com/news/final-election-results-released-132126/'),
  ('7ed97872-4919-4dfa-8364-a027dfe71743', 'd604777b-9e3a-4f3b-b1a3-3ee965177788', '8358f02a-9877-43fa-b6e8-4507684d79a4', 'Sherri Jorgensen', NULL, 'unknown', NULL, '2021-07-13', 'day', 'elected', 'bouldercityreview.com/news/fox-jorgensen-sworn-into-council-65840; bouldercityreview.com/news/ashurst-ready-to-take-seat-on-council-89793'),
  ('00dd1f82-602e-4a27-8080-f584a2365bda', 'df1a6a02-6248-41df-8274-b589f6770aee', '847297d8-67f9-4014-a099-ae3a359f0921', 'Joe Hardy', NULL, 'unknown', NULL, '2022-11-29', 'day', 'elected', 'bouldercityreview.com/news/new-council-seated-72438/; bcnv.org/DocumentCenter/View/13527/Boulder-City-Mayoral-History'),
  ('33e39912-b4a5-4ced-8021-91be3c9ffe75', '99d43f01-4b07-471f-bacf-e89d2a1c36b2', '37bb59c6-a8b0-451b-ab18-3129b1e54ae3', 'Jim Seebock', NULL, 'unknown', NULL, '2023-04-18', 'day', 'elected', 'fox5vegas.com/2023/04/13/jim-seebock-wins-henderson-ward-1-city-council-seat/; news3lv.com/news/local/henderson-welcomes-larson-as-ward-ii-councilwoman-joins-reelected-city-officials'),
  ('625a6158-71ef-49e7-9701-9d1028814fa0', 'e0d8ef1b-26b6-4e3d-add7-0ff35bc9a486', '3ed97cbd-5fbd-41e3-be00-45bdba05ae00', 'Monica Larson', NULL, 'unknown', NULL, '2025-01-07', 'day', 'elected', 'news3lv.com/news/local/henderson-welcomes-larson-as-ward-ii-councilwoman-joins-reelected-city-officials'),
  ('c7cdd6d8-bb08-4246-93ec-2bff699214c5', '64f92bb3-0d32-44bf-bbb6-2191060a93f7', '1b8fea8d-b841-4927-b749-e579afe3105c', 'Carrie Cox', NULL, 'unknown', NULL, '2023-01-01', 'month', 'elected', 'thenevadaindependent.com/article/meet-the-council-candidates-running-in-hendersons-most-watched-local-government-race; leg.state.nv.us/CityCharters/CtyHCC.html'),
  ('eb10482d-6311-43ee-a383-c05611032b89', '50682ef1-360a-4597-9e1a-eaf43c50673d', '0f2e6366-0737-41b3-8a7e-8f88a3cbc766', 'Dan H. Stewart', NULL, 'unknown', NULL, '2017-01-01', 'month', 'appointed', 'nevadarepublicanclub.com/wp-content/uploads/2019/02/Dan-Stewart-1-8-19-bio.pdf; news3lv.com/news/local/henderson-welcomes-larson-as-ward-ii-councilwoman-joins-reelected-city-officials'),
  ('94ab9206-50a8-4d56-8f42-f5dcd3cf3ab3', '494202b1-2cf0-4780-b164-7ae84a1c5185', 'a706ba96-6aa1-4b73-a19f-f30af84281ea', 'Michelle Romero', NULL, 'unknown', NULL, '2023-01-03', 'day', 'elected', '1sthendersonguide.com/community-resources/elected-officials/; lvgea.org/?p=833'),
  ('2fae1eab-af57-499a-84d8-c124dc216ac6', '169596c9-1ece-4a8a-b601-ce87af369a33', '44ebb86e-1d3a-48a6-9f95-a809b56b92bd', 'Brian Knudsen', NULL, 'unknown', NULL, '2019-07-03', 'day', 'elected', 'lasvegassun.com/news/2019/jul/03/diverse-new-members-sworn-in-to-las-vegas-city-cou/; lasvegasnevada.gov/Government/Mayor-City-Council/Ward-1'),
  ('f8935814-c6db-4ff4-b8a8-d7d20c87e076', '1c488168-519f-4119-bce6-ae848a6d3001', '030d8d70-fb58-4bbe-b689-7aeeb88c0620', 'Kara Kelley', NULL, 'unknown', NULL, '2025-09-01', 'month', 'appointed', 'fox5vegas.com/2025/09/30/las-vegas-city-councilwoman-be-sworn/; lasvegasnevada.gov/Government/Mayor-City-Council/Ward-2'),
  ('633ce97a-2c95-4a02-ac27-695ed7d2af5a', '168705cc-2899-4432-b062-cb8583ac99e6', '10675abb-35c6-480c-8943-f225a49d6344', 'Olivia Diaz', NULL, 'unknown', NULL, '2019-07-03', 'day', 'elected', 'lasvegassun.com/news/2019/jul/03/diverse-new-members-sworn-in-to-las-vegas-city-cou/; lasvegasnevada.gov/Government/Mayor-City-Council/Ward-3'),
  ('4cfaba9c-2832-4c40-959a-52cd9683fa79', '91544dd2-07c7-4885-943f-f431836ddecf', '82064717-0afd-4fb9-a20a-f49923a1fc59', 'Francis Allen-Palenske', NULL, 'unknown', NULL, '2022-12-07', 'day', 'elected', 'lasvegassun.com/news/2022/dec/07/new-las-vegas-city-council-members-sworn-in/; lasvegasnevada.gov/Government/Mayor-City-Council/Ward-4'),
  ('3d3d4f47-7b14-496b-92ca-1b38e7bac6ba', '6f433371-e691-41ed-9f0e-580626e0cb32', 'c319b0f4-82ca-46d1-963e-6dfec9823d80', 'Shondra Summers-Armstrong', NULL, 'unknown', NULL, '2024-12-04', 'day', 'elected', 'lasvegasnevada.gov/Government/Mayor-City-Council/Ward-5; ktnv.com/news/i-pledge-to-devote-my-life-former-congresswoman-shelley-berkley-sworn-in-as-las-vegas-mayor'),
  ('372beb34-0e8c-42a8-ac41-24144bae9f64', '0a0ea0c6-ed7b-4e84-833d-f6a04d3350e9', 'ef6d1c20-7a79-49cf-9d57-bbe1c3d6dacd', 'Nancy E. Brune', NULL, 'unknown', NULL, '2022-12-07', 'day', 'elected', 'lasvegassun.com/news/2022/dec/07/new-las-vegas-city-council-members-sworn-in/; lasvegasnevada.gov/News/Blog/Detail/december-7-city-council'),
  ('1aef9109-8e4c-49b3-b626-8af76714aca5', '2568b40c-a517-4eaa-b0da-eb946f9b6df9', '477734ff-2296-487c-8e6f-72b8090e44eb', 'Shelley Berkley', NULL, 'unknown', NULL, '2024-12-04', 'day', 'elected', 'ktnv.com/news/i-pledge-to-devote-my-life-former-congresswoman-shelley-berkley-sworn-in-as-las-vegas-mayor; lasvegasnevada.gov/Government/Mayor-City-Council/Ward-5'),
  ('d37f9c94-a8a3-473a-8ee4-c6e896f91116', 'cefd942b-7c4f-4d7b-9726-95d8c5a42c9f', '2cf4d63f-07f0-4950-87f3-789b2c63bec2', 'Ruth Garcia-Anderson', NULL, 'unknown', NULL, '2022-12-14', 'day', 'appointed', 'vegasbusinessdigest.com/ruth-garcia-anderson-selected-to-represent-ward-2-on-city-of-north-las-vegas-city-council/'),
  ('27d0b351-d03e-473c-a5ac-23048c776a3b', '80a3329f-c338-4991-afb3-b1670996ef7b', '7f8de24d-01b1-42eb-87ef-3b4521aaa10a', 'Scott Black', NULL, 'unknown', NULL, '2017-07-01', 'month', 'elected', 'credasnv.org/government-affairs-report-july-2017/; thenevadaindependent.com/article/north-las-vegas-is-on-the-rebound-but-who-will-lead-it-next'),
  ('18f6d2a3-e32d-4dc5-9215-3a45f72bf0a8', '806dbfb2-3e81-4d76-bd04-085bc523b76a', '2695fa53-68fe-4be1-8fb5-9f2cfdf301fa', 'Richard Cherchio', NULL, 'unknown', NULL, '2015-01-01', 'year', 'elected', 'lasvegassun.com/news/2015/apr/07/voter-turnout-low-so-far-especially-north-las-vega/'),
  ('90266627-7563-4be4-b0e1-a916d576cd60', 'bc59a9f6-e308-4c1c-af96-0aebb8ac72c6', 'a1cb996b-9cc6-4a5d-b58d-89bc64d75b93', 'Pamela Goynes-Brown', NULL, 'unknown', NULL, '2022-12-01', 'day', 'elected', 'vegasbusinessdigest.com/ruth-garcia-anderson-selected-to-represent-ward-2-on-city-of-north-las-vegas-city-council/; thenevadaindependent.com/article/north-las-vegas-is-on-the-rebound-but-who-will-lead-it-next'),
  ('1b84cb0e-55a5-421f-901e-336c8021a56a', '6555ccfe-68cc-422c-92a2-0f0cb2195354', '3e6759a4-23dc-402c-bc51-a1d36ea13829', 'Ramona Esparza-Stoffregan', NULL, 'unknown', NULL, '2024-01-02', 'day', 'appointed', 'thenevadaindependent.com/article/nonvoting-trustees-take-their-seats-on-the-clark-county-school-board; ccsd.net/page/board-of-school-trustees'),
  ('02a7d268-dc53-44c2-a3ea-fd1546d43ff5', '78a3929a-0fd8-4754-bfad-a39327dd1800', '6173f01b-3c0f-40cd-98fc-560f5a2ff1b8', 'Adam Johnson', NULL, 'unknown', NULL, '2024-01-02', 'day', 'appointed', 'thenevadaindependent.com/article/nonvoting-trustees-take-their-seats-on-the-clark-county-school-board; ccsd.net/page/board-of-school-trustees'),
  ('44cc2176-39e7-44d9-ad59-715ac4098acd', '59c8b352-1ffb-44fc-89c2-68627ade8a8c', '9b220b92-8c0f-4c4e-9ca4-b78d88930070', 'Isaac E. Barrón', NULL, 'unknown', NULL, '2024-08-08', 'day', 'appointed', 'thenevadannews.com/local/juramenta-isaac-barron-como-miembro-sin-derecho-a-voto-de-la-junta-escolar/; lasvegassun.com/news/2024/jul/20/north-las-vegas-councilman-approved-to-join-ccsd-s/'),
  ('6ff2e42d-77b9-4891-877e-0a9307f92874', '02b359b3-b7f4-4168-b2a4-edfc3d7b97d0', '983e093e-adf8-44b7-8c8f-774cd3f27e0d', 'Lisa Satory', NULL, 'unknown', NULL, '2024-01-02', 'day', 'appointed', 'thenevadaindependent.com/article/nonvoting-trustees-take-their-seats-on-the-clark-county-school-board; ccsd.net/page/board-of-school-trustees'),
  ('e0c06605-3c46-46a2-829f-73eaa3f23ce1', '76b03835-5935-4aa5-a407-e9e05f2a06e9', '4b3178ed-da73-4b9b-9df0-9380909d3f78', 'Emily Stevens', NULL, 'unknown', NULL, '2025-01-06', 'day', 'elected', 'ktnv.com/news/new-ccsd-trustees-are-sworn-in-take-oaths-of-office-at-special-board-meeting; lasvegassun.com/news/2026/jan/09/new-leadership-slate-set-for-clark-county-school-b/'),
  ('5f8bb747-08ff-4c8f-b820-2b4e139092cb', '96ba9a30-bf00-4d6e-aebb-7a6cac741d39', '7cc44878-edbf-4770-b16f-bbe8f88a71c4', 'Lydia Dominguez', NULL, 'unknown', NULL, '2025-01-06', 'day', 'elected', 'ktnv.com/news/new-ccsd-trustees-are-sworn-in-take-oaths-of-office-at-special-board-meeting; clarkcountynv.gov/assets/documents/government/departments/elections/elected-cands-2024.pdf'),
  ('b70679b5-e543-427d-b570-cbf1c79782a3', 'c984a8d5-0a03-41ae-b85d-d8455829859e', 'b3b13604-ce9c-41b3-8c80-d1138b1137ee', 'Tameka Henry', NULL, 'unknown', NULL, '2025-01-06', 'day', 'elected', 'ktnv.com/news/new-ccsd-trustees-are-sworn-in-take-oaths-of-office-at-special-board-meeting; clarkcountynv.gov/assets/documents/government/departments/elections/elected-cands-2024.pdf'),
  ('e24820ca-c519-4961-89da-d8fa7f7a2c0c', 'e59931c3-7474-41f9-a4a9-bf9ea7317830', '56f90db4-6950-4397-8bff-6310d12aebb1', 'Brenda Zamora', NULL, 'unknown', NULL, '2023-01-03', 'day', 'elected', 'thenevadaindependent.com/article/new-trustees-sworn-in-as-clark-washoe-schools-face-safety-staffing-challenges'),
  ('a5b5d1a2-b224-4871-842a-c1f69f730883', 'df815b44-10fb-43d1-b329-7730bd08a3d0', '7fbdd893-2845-42ff-9839-5f9a11867856', 'Lorena Biassotti', NULL, 'unknown', NULL, '2025-01-06', 'day', 'elected', 'ktnv.com/news/new-ccsd-trustees-are-sworn-in-take-oaths-of-office-at-special-board-meeting; clarkcountynv.gov/assets/documents/government/departments/elections/elected-cands-2024.pdf'),
  ('ac1c7b5d-d430-42c4-b329-42ccce428075', '97a70e4a-8f53-4816-bc4d-15d5d0ce3a14', 'bcd33e0f-c105-4a96-aa07-b7c79e31a4ff', 'Irene Bustamante Adams', NULL, 'unknown', NULL, '2023-01-03', 'day', 'elected', 'thenevadaindependent.com/article/new-trustees-sworn-in-as-clark-washoe-schools-face-safety-staffing-challenges'),
  ('ce4d597c-ee7e-4115-879e-658b0bc228e5', '9ba19701-6b5f-413e-8d7e-99b98824d25f', 'db8316f0-89a6-4cc8-bc25-3faefe253965', 'Linda P. Cavazos', NULL, 'unknown', NULL, '2017-08-17', 'day', 'appointed', 'lasvegassun.com/news/2017/aug/17/former-teacher-linda-cavazos-fills-vacancy-on-ccsd/; thenevadaindependent.com/article/new-trustees-sworn-in-as-clark-washoe-schools-face-safety-staffing-challenges'),
  ('84921a4f-4a58-4b7d-8a0a-b5b53a9b9d70', '033cf882-aa31-4f1f-b9e0-3b601da1703a', '5793ee22-3048-4cd4-908a-b8a84e041408', 'Michael Naft', NULL, 'unknown', NULL, '2019-01-01', 'month', 'appointed', 'clarkcountynv.gov/government/board_of_county_commissioners/district_a/biography; news3lv.com/news/local/michael-naft-to-replace-sisolakon-county-commission'),
  ('b107598c-1593-4169-ae6f-293285acdfe8', '61cac872-e8f3-4396-aacd-cf1be6509a92', '206d5371-29d8-4f39-8394-6ea02c336842', 'Marilyn Kirkpatrick', NULL, 'unknown', NULL, '2015-09-01', 'day', 'appointed', 'lasvegassun.com/news/2015/sep/01/marilyn-kirkpatrick-sworn-newest-clark-county-comm/; clarkcountynv.gov/government/board_of_county_commissioners/district_b/biography'),
  ('04ed0ae4-ab3c-4ed4-b98e-0631a6b1da7d', 'ef0d7745-8530-4588-aab5-80f6ba175725', '8ac03af2-6500-4b94-a754-1a2079de8731', 'April Becker', NULL, 'unknown', NULL, '2025-01-06', 'day', 'elected', 'content.govdelivery.com/accounts/NVCLARK/bulletins/3d5136b; clarkcountynv.gov/government/board_of_county_commissioners/district_c/biography'),
  ('93d4101e-792c-481e-8d33-2a92f5017d9c', '6cdeb125-85fa-4e9c-80d3-7528a890fd0b', 'ef3136d2-d219-4a1b-bdb5-14b9ffc3e0f0', 'William McCurdy II', NULL, 'unknown', NULL, '2021-01-04', 'day', 'elected', 'clarkcountynv.gov/government/board_of_county_commissioners/district_d/biography'),
  ('c67b5586-4a98-412a-967a-ed238b2efbdc', '5ffa5251-9255-44ef-a5d5-8e158f29c6e5', '7faff4db-9b97-4654-bc6f-a679da88548f', 'Tick Segerblom', NULL, 'unknown', NULL, '2019-01-07', 'day', 'elected', 'clarkcountynv.gov/government/board_of_county_commissioners/district_e/biography; knpr.org/headline/2019-01/new-commission-members-sworn-kirkpatrick-named-chairwoman'),
  ('d427df62-8fc2-4568-b880-886a009ff6f8', '8b40944d-30a6-42f4-b4d0-bfa9427e36a6', '00ca5662-0750-4432-8343-00f06c31394a', 'Justin Jones', NULL, 'unknown', NULL, '2019-01-07', 'day', 'elected', 'knpr.org/headline/2019-01/new-commission-members-sworn-kirkpatrick-named-chairwoman; clarkcountynv.gov/government/board_of_county_commissioners/district_f/biography'),
  ('82decc73-94bb-453f-aa24-4d8b90d95daa', 'b9411246-f74d-4502-9f6b-ed5facc37fa6', 'bc1224ec-c5df-421e-a3f3-9c2705d42194', 'James B. Gibson', NULL, 'unknown', NULL, '2017-06-30', 'day', 'appointed', 'lasvegassun.com/news/2017/jun/30/gibson-former-henderson-mayor-appointed-to-county/; knpr.org/headline/2019-01/new-commission-members-sworn-kirkpatrick-named-chairwoman'),
  ('9ec4f140-d964-4e08-a731-20909fbd2189', '02361709-f67d-4c6c-85e8-ffb932a4e875', '3960ad1e-6178-4df0-b28b-081963d32277', 'Kathleen Taylor', NULL, 'unknown', NULL, '2024-11-15', 'day', 'elected', 'washoecounty.gov/voters/electeds/index.php; thenevadaindependent.com/article/reno-city-council-to-welcome-new-representative-after-ward-structure-revamped'),
  ('e765a4a7-38b8-4097-964b-6dc87d3112a5', '3b08075b-3c09-4b80-a5a8-ff440cc02bb2', 'acf49fb0-319c-42e1-958c-dab1a8850dbe', 'Miguel Martinez', NULL, 'unknown', NULL, '2022-10-26', 'day', 'appointed', '2news.com/news/miguel-martinez-selected-to-represent-ward-3-on-reno-city-council/article_511aa4de-55f9-11ed-8190-33b7d0d3160a.html; thenevadaindependent.com/article/reno-city-council-appoints-miguel-martinez-to-open-ward-3-seat'),
  ('55d3ff84-7838-40b1-8961-95806a801f36', '70b3acdc-21cc-46fe-8eea-a0a706e53f8d', 'fd96dcfb-26e6-44a1-8241-7fa4c4d7c47c', 'Meghan Ebert', NULL, 'unknown', NULL, '2022-11-18', 'day', 'elected', 'washoecounty.gov/voters/electeds/index.php; washoecounty.gov/voters/results/resultsfiles/2022generalresults.pdf'),
  ('4afaa0ca-7eae-415d-ae69-3e48717faa7c', '2a2704f1-7fba-4771-95d6-b3070c6ab9ae', '49f8c3eb-0f5e-41ce-9d82-922a69eea5fb', 'Devon Reese', NULL, 'unknown', NULL, '2024-11-15', 'day', 'elected', 'washoecounty.gov/voters/electeds/index.php; thenevadaindependent.com/article/reno-city-council-to-welcome-new-representative-after-ward-structure-revamped'),
  ('ca41b587-f17b-4ebf-9be4-8c268f068f4c', '54dc92eb-6d11-490e-9bea-ee1b84fda6e0', 'e6c12a79-223c-4354-bf02-0945a7a89d6c', 'Brandi Anderson', NULL, 'unknown', NULL, '2024-11-15', 'day', 'elected', 'washoecounty.gov/voters/electeds/index.php; mynews4.com/news/local/meet-reno-and-sparks-new-city-councilmembers'),
  ('71a7f484-006d-4c5b-a0df-39fca4108197', 'c9b50b40-47b2-44a1-9b5e-35b8f4b86292', '82993b10-67e9-4140-ada1-3f98d09e2723', 'Alexis Hill', NULL, 'unknown', NULL, '2021-01-04', 'day', 'elected', 'washoelife.washoecounty.gov/washoe-county/washoe-county-commissioners-and-trustees-take-oath-of-office/; washoecounty.gov/voters/results/resultsfiles/2020generalresults.pdf'),
  ('d0f0695c-b3dc-41b5-a457-aa4ad564e1a0', '7974b759-3f51-4448-9807-341291fd4bb2', '4b8f4f21-7a71-4bcb-b322-18d031cc40af', 'Michael Clark', NULL, 'unknown', NULL, '2023-01-03', 'day', 'elected', 'washoecounty.gov/bcc/board_committees/2023/clerk_minutes/2023-01-03%20SPECIAL%20F.pdf'),
  ('c188806c-2868-480d-aed6-5dd65bdfa0a4', 'a6181593-21dc-4924-9169-4dc20a3fcc95', '4d4b8d3a-54d2-4b5c-b96d-ccd5ec8a82b5', 'Mariluz Garcia', NULL, 'unknown', NULL, '2023-01-03', 'day', 'elected', 'washoecounty.gov/bcc/board_committees/2023/clerk_minutes/2023-01-03%20SPECIAL%20F.pdf'),
  ('04528daf-15d3-4e34-b6e7-854a26cf59bf', '43b6d15e-5a5b-4ebb-b5a4-b3002a1f5d6b', '2e74028e-411f-4cfd-9aa0-fdb7360c7e10', 'Clara Andriola', NULL, 'unknown', NULL, '2023-04-11', 'day', 'appointed', 'washoecounty.gov/bcc/board_committees/2023/clerk_minutes/2023-04-11%20F.pdf; washoelife.washoecounty.gov/?p=11150'),
  ('60aec1a2-ed71-40df-a6e5-c59246e2f04e', '7f2d8d43-0c24-482c-98d9-dfa173b71d0f', 'abc6d1b1-b4fe-464f-b934-c360f9454fac', 'Jeanne Herman', NULL, 'unknown', NULL, '2015-01-05', 'day', 'elected', 'washoelife.washoecounty.gov/washoe-county/board-of-county-commissioners/three-washoe-county-commissioners-take-the-oath-of-office/; washoelife.washoecounty.gov/?p=11150'),
  ('2214a2e6-e96b-4055-8d58-471a55e89922', 'e947c3c1-41f5-48d8-b105-5a0c39aa21ae', 'f8d0fa51-18ae-4d94-8a88-00c32b9981c4', 'Kris Mayes', NULL, 'unknown', '2027-01-03', '2023-01-02', 'day', 'elected', 'azgovernor.gov/node/6004; azfamily.com/2023/01/02/katie-hobbs-take-oath-office-monday-arizona-governor/?outputType=amp'),
  ('c1f6279e-4e21-4889-a6ba-618f7833b90f', '5561c7ea-d6f5-4b49-9ed9-f61f19ab5b43', 'a364594f-9545-4d61-9c76-02438c782f95', 'René Lopez', NULL, 'unknown', NULL, '2025-01-06', 'day', 'elected', 'azcc.gov/news/home/2025/01/07/three-acc-commissioners-sworn-into-office--elect-commissioner-thompson-as-new-chairman'),
  ('a1af9a2f-bfb6-4f6a-a0f7-74789bcc06e9', '760f51b2-657e-43b8-9340-038e06b4d9a5', 'f3f5cf1d-927f-4a66-baaa-8b6dcb4434c4', 'Kevin Thompson', NULL, 'unknown', NULL, '2023-01-03', 'day', 'elected', 'azcc.gov/kevin-thompson/biography; azcourts.gov/Portals/0/22/admorder/Orders22/2022-173.pdf'),
  ('df3b3cd8-0c29-4668-9d11-76ed59b2b606', 'd468e390-4d5f-4337-a9e6-ba8c04f9e061', '6df3e022-d924-444a-822a-679ec8f78411', 'Rachel Walden', NULL, 'unknown', NULL, '2025-01-06', 'day', 'elected', 'azcc.gov/news/home/2025/01/07/three-acc-commissioners-sworn-into-office--elect-commissioner-thompson-as-new-chairman'),
  ('686d5bbc-4170-4925-910e-a47368ac3cf3', 'ff600e1c-b748-484f-9607-9c3c300724ec', '26575408-699e-48c1-bb98-3be016407564', 'Lea Márquez Peterson', NULL, 'unknown', NULL, '2019-05-30', 'day', 'appointed', 'azchamber.com/blog/2019/arizona-chamber-of-commerce-industry-congratulates-lea-marquez-peterson-on-appointment-to-arizona-corporat; azcc.gov/lmarquezpeterson/biography'),
  ('6e883147-c214-49b5-828b-e2ee2d813c72', '9170233d-a01b-4fd0-bd68-6c961948ab79', '5d6ee86b-3752-4fef-8915-cfa1ddf7ad6f', 'Nick Myers', NULL, 'unknown', NULL, '2023-01-03', 'day', 'elected', 'azcc.gov/nick-myers/biography; azcourts.gov/Portals/0/22/admorder/Orders22/2022-173.pdf'),
  ('520719e6-cb1e-46a2-a99d-b83cc4d16d38', '352876f0-02b4-4eba-b979-c99079ab368a', '0b39bbb3-9bbe-403e-823a-bbe6e4a0c672', 'Adrian Fontes', NULL, 'unknown', '2027-01-03', '2023-01-02', 'day', 'elected', 'azgovernor.gov/node/6004; azfamily.com/2023/01/02/katie-hobbs-take-oath-office-monday-arizona-governor/?outputType=amp'),
  ('73481f59-8969-4734-bd69-cdf6d97df7a3', '8bcdaf44-f392-410d-83c3-7597a52a8140', 'b47a8301-ac6d-4126-bbe8-91187ed47e08', 'Les Presmyk', NULL, 'unknown', NULL, '2025-10-01', 'month', 'appointed', 'kjzz.org/elections/2026-03-16/arizona-is-poised-to-have-a-mine-inspector-race-for-the-first-time-in-8-years; azgovernor.gov/office-arizona-governor/news/2025/09/governor-katie-hobbs-appoints-les-presmyk-serve-state-mine'),
  ('ba26bb00-515a-4445-8cc5-b24f28107663', 'f8c46490-a465-4ec3-a442-1b7f9ea6886c', 'a83fb32a-5989-4b28-b31c-29586c2bbb1a', 'Tom Horne', NULL, 'unknown', '2027-01-03', '2023-01-02', 'day', 'elected', 'azgovernor.gov/node/6004; azfamily.com/2023/01/02/katie-hobbs-take-oath-office-monday-arizona-governor/?outputType=amp'),
  ('21f57932-e817-42a2-a5d6-55430990adfc', 'ad8c25f3-538c-48f3-b8db-1d72d7d6d4ca', '4bc72285-7155-48a5-ac5d-53a19d34117a', 'Kimberly Yee', NULL, 'unknown', '2027-01-03', '2019-01-07', 'day', 'elected', 'kjzz.org/2019-01-08/content-745833-arizona-elected-officials-take-office-official-inauguration-ceremony; azfamily.com/2023/01/02/katie-hobbs-take-oath-office-monday-arizona-governor/?outputType=amp'),
  ('aa567011-134a-4c60-b075-e66de9b9934f', 'b71cb940-9a37-4935-8340-bf878c0ad288', '1493c1f0-4a87-4bb2-b877-6857f3dcf483', 'Aaron Ford', NULL, 'unknown', '2027-01-03', '2019-01-07', 'day', 'elected', 'thenevadaindependent.com/article/sisolak-takes-nevadas-helm-as-first-democratic-governor-in-two-decades-promises-to-follow-in-sand'),
  ('b51ce8ca-8b22-4ceb-a546-f726e1fa9d36', '07a8598f-666f-4ac5-b6ee-09cb9f815783', '6d212d5c-4817-4516-89e9-d46bbf8fd9e9', 'Andy Matthews', NULL, 'unknown', NULL, '2023-01-02', 'day', 'elected', 'controller.nv.gov/controller-info/; lasvegassun.com/news/2023/jan/02/joe-lombardo-sworn-in-as-nevadas-31st-governor/'),
  ('ce3eb591-8fe8-4df2-9a41-314414a1266b', '1997a34f-1aba-4832-be59-37a8074fc26a', 'b981a3be-b028-4eb6-947f-9993be1bc0e4', 'Stavros Anthony', NULL, 'unknown', NULL, '2023-01-02', 'day', 'elected', 'lasvegassun.com/news/2023/jan/02/joe-lombardo-sworn-in-as-nevadas-31st-governor/; clarkcountynv.gov/government/departments/elections/all_elected_officials/state'),
  ('3ff32b65-b1c3-45b0-8211-d3b72da1a4a7', 'dbf13dfe-703f-420a-8073-5ac2b564d80c', 'e98776a2-ead1-4554-b01b-1108bc27f80d', 'Cisco Aguilar', NULL, 'unknown', NULL, '2023-01-02', 'day', 'elected', 'lasvegassun.com/news/2023/jan/02/joe-lombardo-sworn-in-as-nevadas-31st-governor/; clarkcountynv.gov/government/departments/elections/all_elected_officials/state'),
  ('aceaab9f-d5db-40ec-905a-76ce637738e9', '0e1c737b-223a-4008-8389-1307c00567e9', 'a86c8c81-ab3a-47f8-adc3-106b24b516cc', 'Zach Conine', NULL, 'unknown', NULL, '2019-01-07', 'day', 'elected', 'thenevadaindependent.com/article/sisolak-takes-nevadas-helm-as-first-democratic-governor-in-two-decades-promises-to-follow-in-sand; lasvegassun.com/news/2023/jan/02/joe-lombardo-sworn-in-as-nevadas-31st-governor/');

-- old_name NULL: a seat nobody has held yet. future: takes office in January 2027. known: the person is already in our data.
CREATE TEMP TABLE ca_0846_turn (office_id uuid, title text, old_name text, new_pid uuid, new_name text, first_name text, last_name text,
  start_date date, prec text, future boolean, known boolean, how text, src text) ON COMMIT DROP;
INSERT INTO ca_0846_turn VALUES
  ('55d3ff84-7838-40b1-8961-95806a801f36', 'Council Member, Ward 4', 'Meghan Ebert', 'e686e1cd-045d-51c8-b655-fff26fce8021', 'Eddie Gomez', 'Eddie', 'Gomez', '2026-11-13', 'day', false, false, 'elected', 'nevadasagebrush.com/2026/11/14/incoming-reno-city-officials-sworn-in/; washoecounty.gov/voters/results/datafiles/Washoe2026GENERALSummaryFinal.pdf'),
  ('c5ef0097-14dc-4bef-b4f8-2367b163f752', 'Municipal Court Judge, Department 1', NULL, '24620d27-ba92-5186-aa27-b5b16d250366', 'Angela Gianoli', 'Angela', 'Gianoli', '2026-11-13', 'day', false, false, 'elected', 'nevadasagebrush.com/2026/11/14/incoming-reno-city-officials-sworn-in/; washoecounty.gov/voters/results/datafiles/Washoe2026GENERALSummaryFinal.pdf'),
  ('f8935814-c6db-4ff4-b8a8-d7d20c87e076', 'Council Member, Ward 2', 'Kara Kelley', 'dccacd31-bd85-5ae9-9573-19711af46560', 'Shannon Nordstrom', 'Shannon', 'Nordstrom', '2026-12-02', 'day', false, false, 'elected', 'lasvegasnevada.gov/Government/Mayor-City-Council/Ward-2; content.govdelivery.com/accounts/NVLASVEGAS/bulletins/4349e56'),
  ('90266627-7563-4be4-b0e1-a916d576cd60', 'Mayor', 'Pamela Goynes-Brown', '690253bf-2c57-443b-a6b2-8c769e0885a3', 'Daniele Monroe-Moreno', 'Daniele', 'Monroe-Moreno', '2026-12-01', 'day', false, true, 'elected', 'gsmglobalnews.com/article/d20261202-nlvswear1.html; leg.state.nv.us/CityCharters/CtyNLVCC.html'),
  ('27d0b351-d03e-473c-a5ac-23048c776a3b', 'Council Member, Ward 3', 'Scott Black', '96d79113-3929-5ac6-a233-31cec52bed77', 'Ida Zeiler', 'Ida', 'Zeiler', '2026-12-01', 'day', false, false, 'elected', 'gsmglobalnews.com/article/d20261202-nlvswear1.html; leg.state.nv.us/CityCharters/CtyNLVCC.html'),
  ('0eb06500-aef5-4897-9944-4ca01dcc425f', 'Council Member (Vice Mayor)', 'Melanie Barrett', '8774b3a1-0dc6-5375-984a-797f686b2624', 'Rhonda Piña', 'Rhonda', 'Piña', '2026-11-04', 'day', false, false, 'elected', 'destinyhosted.com/agenda_publish.cfm?id=67682&mt=ALL&get_month=11&get_year=2026&dsp=min&seq=1139'),
  ('b3c8f75c-e8f9-4097-ab14-5790e380f9df', 'Mayor', 'Joseph "Joe" Winfield', 'c33b6be0-1192-4483-9343-28084a0f947d', 'Melanie Barrett', 'Melanie', 'Barrett', '2026-11-04', 'day', false, true, 'elected', 'destinyhosted.com/agenda_publish.cfm?id=67682&mt=ALL&get_month=11&get_year=2026&dsp=min&seq=1139'),
  ('7277723c-2841-4e51-b827-94a8e055f38b', 'Council Member', 'Joyce Jones-Ivey', '82749a42-eb3f-529e-8b7a-770e0e8f8ee7', 'Rosa Dailey', 'Rosa', 'Dailey', '2026-11-04', 'day', false, false, 'elected', 'destinyhosted.com/agenda_publish.cfm?id=67682&mt=ALL&get_month=11&get_year=2026&dsp=min&seq=1139'),
  ('7f423665-d191-4c88-83f7-d81f40759e30', 'Council Member', 'Josh Nicolson', '609d042f-ded4-55dd-b390-534b8f4895c2', 'Matt Wood', 'Matt', 'Wood', '2026-11-04', 'day', false, false, 'elected', 'destinyhosted.com/agenda_publish.cfm?id=67682&mt=ALL&get_month=11&get_year=2026&dsp=min&seq=1139'),
  ('627a64ac-b2b5-4c8e-9912-22ff0756b7f8', 'Council Member', 'Patti Comerford', 'c90f0e2e-a21e-5689-933d-8512ec983393', 'Jackie McGuire', 'Jackie', 'McGuire', '2026-11-17', 'day', false, false, 'elected', 'destinyhosted.com/marandocs/2026/CCREG/20261117_3226/3224_3224_11_17_2026%20Regular%20Council%20Meeting%20Summary%20Minutes.pdf.pd'),
  ('1f856023-54dd-4e93-848b-7445ab7823c3', 'Council Member', 'Brian Flagg', '7b92eb46-51c3-5062-a5af-3755611c2a68', 'Lourdes Escalante', 'Lourdes', 'Escalante', '2026-12-22', 'day', false, false, 'appointed', 'tucsonspotlight.org/south-tucson-city-council-fills-seat-city-manager-resigns/; itomjiawaireports.substack.com/p/a-christmas-gift-for-south-tucson'),
  ('d0f0695c-b3dc-41b5-a457-aa4ad564e1a0', 'Commissioner, District 2', 'Michael Clark', '86f802d2-9024-5388-b75f-8d25c9419be9', 'Marie Rodriguez', 'Marie', 'Rodriguez', '2027-01-04', 'day', true, false, 'elected', 'washoecounty.gov/voters/results/datafiles/Washoe2026GENERALSummaryFinal.pdf; washoelife.washoecounty.gov/washoe-county/board-of-county-commissioners-certifies-results-of-2026-general-election/'),
  ('60aec1a2-ed71-40df-a6e5-c59246e2f04e', 'Commissioner, District 5', 'Jeanne Herman', 'b0c9cb4c-8f04-5aa8-b987-f21e716342ca', 'Brian Wadsworth', 'Brian', 'Wadsworth', '2027-01-04', 'day', true, false, 'elected', 'washoecounty.gov/voters/results/datafiles/Washoe2026GENERALSummaryFinal.pdf; washoelife.washoecounty.gov/washoe-county/board-of-county-commissioners-certifies-results-of-2026-general-election/'),
  ('73481f59-8969-4734-bd69-cdf6d97df7a3', 'State Mine Inspector', 'Les Presmyk', '3df1c103-5357-49e9-b8c7-771dbac2d90f', 'Brian Matlock', 'Brian', 'Matlock', '2027-01-04', 'day', true, true, 'elected', 'kjzz.org/elections/2026-11-09/the-office-of-arizona-mine-inspector-flipped-it-hasnt-been-held-by-a-democrat-in-50-years; azfamily.com/2026/11/20/arizona-mine-inspector-elect-brian-matlock-prepares-oversee-safety-industry-grows/'),
  ('a1af9a2f-bfb6-4f6a-a0f7-74789bcc06e9', 'Commissioner', 'Kevin Thompson', '7463c5db-bb25-45fb-a764-6b8f29072c8b', 'Jonathon Hill', 'Jonathon', 'Hill', '2027-01-04', 'day', true, true, 'elected', 'kjzz.org/elections/2026-11-06/democrats-jonathon-hill-and-clara-pratte-win-seats-on-arizona-corporation-commission-elex; azleg.gov/const/15/1.htm'),
  ('6e883147-c214-49b5-828b-e2ee2d813c72', 'Commissioner', 'Nick Myers', '64f80fdd-c79f-4384-9e6c-9b94cef2b847', 'Clara Pratte', 'Clara', 'Pratte', '2027-01-04', 'day', true, true, 'elected', 'kjzz.org/elections/2026-11-06/democrats-jonathon-hill-and-clara-pratte-win-seats-on-arizona-corporation-commission-elex; azleg.gov/const/15/1.htm'),
  ('425a0261-31c2-46a4-be88-1bd0f7003730', 'Governor', 'Joe Lombardo', 'b71cb940-9a37-4935-8340-bf878c0ad288', 'Aaron Ford', 'Aaron', 'Ford', '2027-01-04', 'day', true, true, 'elected', 'thenevadaindependent.com/article/nevada-democrats-lead-governors-race-sweep-other-statewide-offices-in-historic-night; clarkcountynv.gov/government/departments/elections/all_elected_officials/state'),
  ('ce3eb591-8fe8-4df2-9a41-314414a1266b', 'Lieutenant Governor', 'Stavros Anthony', '8f397d8b-57a2-4055-88a2-78db14f45b20', 'Sandra Jauregui', 'Sandra', 'Jauregui', '2027-01-04', 'day', true, true, 'elected', 'thenevadaindependent.com/article/nevada-democrats-lead-governors-race-sweep-other-statewide-offices-in-historic-night; news3lv.com/newsletter-daily/democrats-win-nevada-down-ballot-races-lieutenant-governor-attorney-general-secretary-state-politics-'),
  ('b51ce8ca-8b22-4ceb-a546-f726e1fa9d36', 'Controller', 'Andy Matthews', '236f2fd1-a916-4c41-b2b0-d4092cfadfcc', 'Michael MacDougall', 'Michael', 'MacDougall', '2027-01-04', 'day', true, true, 'elected', 'news3lv.com/newsletter-daily/democrats-win-nevada-down-ballot-races-lieutenant-governor-attorney-general-secretary-state-politics-; clarkcountynv.gov/government/departments/elections/all_elected_officials/state'),
  ('aceaab9f-d5db-40ec-905a-76ce637738e9', 'Treasurer', 'Zach Conine', '36fe52a5-359f-4ca0-a2ea-f96fbc6c9c15', 'Tya Mathis-Coleman', 'Tya', 'Mathis-Coleman', '2027-01-04', 'day', true, true, 'elected', 'thenevadaindependent.com/article/nevada-democrats-lead-governors-race-sweep-other-statewide-offices-in-historic-night; news3lv.com/newsletter-daily/democrats-win-nevada-down-ballot-races-lieutenant-governor-attorney-general-secretary-state-politics-'),
  ('d427df62-8fc2-4568-b880-886a009ff6f8', 'Commissioner (District F)', 'Justin Jones', '31f3dd6d-93e6-59f1-a9d6-ca96e78dfbf2', 'Minja Yan', 'Minja', 'Yan', '2027-01-04', 'day', true, false, 'elected', 'clarkcountynv.gov/adobe/assets/urn:aaid:aem:06aa55c1-531a-4118-a1fa-52d805b1cd91/original/as/Elected-Cands-2026.pdf; leg.state.nv.us/nrs/nrs-244.html');

CREATE TEMP TABLE ca_0846_people ON COMMIT DROP AS
SELECT politician_id FROM ca_0846_starts UNION SELECT new_pid FROM ca_0846_turn;

-- P1: every row is the one the plan was built on.
DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM ca_0846_starts pl
    JOIN essentials.office_terms t ON t.id = pl.term_id AND t.office_id = pl.office_id AND t.politician_id = pl.politician_id
         AND t.term_start IS NOT DISTINCT FROM pl.old_start AND t.start_precision = pl.old_precision AND t.term_end IS NOT DISTINCT FROM pl.old_end
    JOIN essentials.politicians p ON p.id = pl.politician_id AND p.full_name = pl.full_name;
  IF n <> 103 THEN RAISE EXCEPTION 'CA_0846 P1: % of 103 terms are as planned', n; END IF;
  SELECT count(*) INTO n FROM ca_0846_turn pl JOIN essentials.offices o ON o.id = pl.office_id AND o.title = pl.title;
  IF n <> 21 THEN RAISE EXCEPTION 'CA_0846 P1: % of 21 seats have the planned title', n; END IF;
  SELECT count(*) INTO n FROM ca_0846_turn pl JOIN essentials.office_current_holder och ON och.office_id = pl.office_id JOIN essentials.politicians p ON p.id = och.politician_id AND p.full_name = pl.old_name;
  IF n <> 20 THEN RAISE EXCEPTION 'CA_0846 P1: % of 20 changing seats have the planned holder', n; END IF;
  SELECT count(*) INTO n FROM ca_0846_turn pl JOIN essentials.offices o ON o.id = pl.office_id AND o.is_vacant LEFT JOIN essentials.office_terms t ON t.office_id = o.id WHERE pl.old_name IS NULL AND t.id IS NULL;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0846 P1: % of 1 empty seats are flagged and have no term', n; END IF;
  SELECT count(*) INTO n FROM ca_0846_turn pl JOIN essentials.politicians p ON p.id = pl.new_pid AND p.full_name = pl.new_name WHERE pl.known;
  IF n <> 9 THEN RAISE EXCEPTION 'CA_0846 P1: % of 9 known people are found', n; END IF;
  SELECT count(*) INTO n FROM ca_0846_turn pl JOIN essentials.politicians p ON p.id = pl.new_pid OR lower(p.full_name) = lower(pl.new_name) WHERE NOT pl.known;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0846 P1: % of the newcomers are already here', n; END IF;
END $$;

INSERT INTO essentials.politicians (id, full_name, first_name, last_name, is_active, source)
SELECT new_pid, new_name, first_name, last_name, true, src || ' (CA_0846)' FROM ca_0846_turn WHERE NOT known;

-- @incumbency-decision: gated — dates starts and changes 21 seats; the guard compares every race row of all these people, after the corrections below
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
   AND rc.politician_id IN (SELECT politician_id FROM ca_0846_people);

UPDATE essentials.office_terms t
   SET term_start = pl.new_start, start_precision = pl.new_precision,
       source = t.source || ' | CA_0846: start was ' || coalesce(pl.old_start::text, 'NULL') || '; ' || pl.evidence
  FROM ca_0846_starts pl WHERE t.id = pl.term_id;

UPDATE essentials.office_terms t SET source = t.source || ' | CA_0846: succeeded by ' || pl.new_name || ', ' || pl.src
  FROM ca_0846_turn pl JOIN essentials.politicians p ON p.full_name = pl.old_name
 WHERE t.office_id = pl.office_id AND t.politician_id = p.id;

SELECT essentials.seat_officeholder(office_id, new_pid, start_date, 'CA_0846: ' || src, how, prec) FROM ca_0846_turn WHERE NOT future;
UPDATE essentials.offices SET is_vacant = false, vacant_since = NULL WHERE id IN (SELECT office_id FROM ca_0846_turn WHERE NOT future);
UPDATE essentials.offices o SET title = v.new_title FROM (VALUES ('0eb06500-aef5-4897-9944-4ca01dcc425f'::uuid, 'Council Member (Vice Mayor)', 'Council Member'), ('db51ab2e-93d8-49cd-b2e9-f418b0975ced'::uuid, 'Council Member', 'Council Member (Vice Mayor)'), ('9510aa0a-921a-4e6f-b595-b1b4d532b484'::uuid, 'Council Member (Vice Mayor)', 'Council Member'), ('4fc1fd5a-2fd4-4828-a491-1625d46ce5b2'::uuid, 'Council Member', 'Council Member (Vice Mayor)')) v(id, old_title, new_title) WHERE o.id = v.id AND o.title = v.old_title;
UPDATE essentials.offices SET description = NULL WHERE id = 'c5ef0097-14dc-4bef-b4f8-2367b163f752' AND description LIKE 'Reno Municipal Court has four elected departments, and this one has no judge.%';
SELECT essentials.seat_officeholder(office_id, new_pid, start_date, 'CA_0846: ' || src, how, prec) FROM ca_0846_turn WHERE future;

DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM ca_0846_people;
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

-- P2: everything landed, and each seat has the holder and start we mean, today and after January 12.
DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM ca_0846_starts pl JOIN essentials.office_terms t ON t.id = pl.term_id AND t.term_start = pl.new_start AND t.start_precision = pl.new_precision;
  IF n <> 103 THEN RAISE EXCEPTION 'CA_0846 P2: % of 103 starts are set', n; END IF;
  SELECT count(*) INTO n FROM ca_0846_starts pl JOIN essentials.office_current_holder och ON och.office_id = pl.office_id AND och.politician_id = pl.politician_id;
  IF n <> 93 THEN RAISE EXCEPTION 'CA_0846 P2: % of 93 staying officials still hold their seat', n; END IF;
  SELECT count(*) INTO n FROM ca_0846_turn pl JOIN essentials.office_current_holder och ON och.office_id = pl.office_id AND och.politician_id = pl.new_pid JOIN essentials.offices o ON o.id = pl.office_id AND NOT o.is_vacant WHERE NOT pl.future;
  IF n <> 11 THEN RAISE EXCEPTION 'CA_0846 P2: % of 11 newcomers hold their seat today, unflagged', n; END IF;
  SELECT count(*) INTO n FROM ca_0846_turn pl JOIN essentials.office_current_holder och ON och.office_id = pl.office_id AND och.politician_id = pl.new_pid WHERE pl.future;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0846 P2: % January winners already show as holders', n; END IF;
  SELECT count(*) INTO n FROM ca_0846_turn pl JOIN essentials.office_current_holder och ON och.office_id = pl.office_id AND och.politician_id IS NOT NULL WHERE pl.future;
  IF n <> 10 THEN RAISE EXCEPTION 'CA_0846 P2: % of 10 January seats have a holder today', n; END IF;
  SELECT count(*) INTO n FROM ca_0846_turn pl JOIN essentials.office_holders_as_of('2027-01-13') h ON h.office_id = pl.office_id AND h.politician_id = pl.new_pid
   WHERE pl.future OR NOT EXISTS (SELECT 1 FROM ca_0846_turn e WHERE e.office_id = pl.office_id AND e.future);
  IF n <> 21 THEN RAISE EXCEPTION 'CA_0846 P2: % of 21 seats have the right person on 2027-01-13', n; END IF;
  SELECT count(*) INTO n FROM essentials.offices o JOIN (VALUES ('0eb06500-aef5-4897-9944-4ca01dcc425f'::uuid, 'Council Member (Vice Mayor)', 'Council Member'), ('db51ab2e-93d8-49cd-b2e9-f418b0975ced'::uuid, 'Council Member', 'Council Member (Vice Mayor)'), ('9510aa0a-921a-4e6f-b595-b1b4d532b484'::uuid, 'Council Member (Vice Mayor)', 'Council Member'), ('4fc1fd5a-2fd4-4828-a491-1625d46ce5b2'::uuid, 'Council Member', 'Council Member (Vice Mayor)')) v(id, old_title, new_title) ON o.id = v.id AND o.title = v.new_title;
  IF n <> 4 THEN RAISE EXCEPTION 'CA_0846 P2: % of 4 vice mayor titles moved', n; END IF;
  SELECT count(*) INTO n FROM essentials.offices WHERE id = 'c5ef0097-14dc-4bef-b4f8-2367b163f752' AND description IS NULL AND NOT is_vacant;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0846 P2: Reno Department 1 still says it is empty'; END IF;
END $$;

COMMIT;
