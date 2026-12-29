BEGIN;

-- =============================================================================
-- CA_0832: 31 city and county bodies (CA, TX, MA, MS): when each officer first took the seat they hold now, and 15 seats that changed hands
-- =============================================================================
-- Created 2026-12-28 with Chris Andrews. Steward slot CA_0832 (CA_ = Chris Andrews).
-- Why: "Since" on a profile = when the person first took the office they hold now (ruling, Chris, 2026-12-28; backend/src/lib/officeSince.ts).
--   These dates came from the deprecated politicians.valid_from column (CC_0394) with no source of their own, or were missing.
-- 1. 99 terms with no start get one. OLD VALUES: term_start NULL, start_precision 'unknown'.
-- 2. 63 starts corrected or made exact. OLD VALUES -> new:
--     Nikki Perez (City of Burbank): 2022-12-01 month -> 2022-12-19 day
--     Tamala Takahashi (City of Burbank): 2022-12-01 month -> 2022-12-19 day
--     Daniel Brotman (City of Glendale): 2020-03-17 day -> 2020-03-31 day
--     Vartan Gharpetian (City of Glendale): 2024-04-05 day -> 2024-04-16 day
--     Elen Asatryan (City of Glendale): 2022-06-21 day -> 2022-07-12 day
--     Ardy Kassakhian (City of Glendale): 2020-03-17 day -> 2020-03-31 day
--     Rick Cole (City of Pasadena): 2024-12-10 day -> 2024-12-09 day
--     Butch Twining (City of Huntington Beach): 2024-12-09 day -> 2024-12-03 day
--     Chad Williams (City of Huntington Beach): 2024-12-09 day -> 2024-12-03 day
--     Andrew Gruel (City of Huntington Beach): 2025-03-20 day -> 2025-03-18 day
--     Don Kennedy (City of Huntington Beach): 2024-12-09 day -> 2024-12-03 day
--     Eric Ohlsen (City of Palmdale): 2022-12-09 day -> 2022-12-21 day
--     Vicente Sarmiento (Orange County): 2023-01-01 year -> 2023-01-02 day
--     Katrina Foley (Orange County): 2023-01-01 year -> 2023-01-03 day
--     Yi-An Huang (City of Cambridge): 2022-01-01 year -> 2022-09-06 day
--     David Shoemaker (City of Biloxi): 2024-03-01 month -> 2024-03-19 day
--     Michael Schaeffer (City of Allen): 2024-05-01 month -> 2024-05-14 day
--     Tommy Baril (City of Allen): 2023-05-01 month -> 2023-05-23 day
--     Amy Gnadt (City of Allen): 2025-05-01 month -> 2025-05-13 day
--     Bob Kehr (City of Plano): 2025-05-01 month -> 2025-05-12 day
--     Rick Horne (City of Plano): 2023-05-01 month -> 2023-05-16 day
--     Chris Krupa Downs (City of Plano): 2025-05-01 month -> 2025-05-12 day
--     Steve Lavine (City of Plano): 2025-05-01 month -> 2025-05-12 day
--     Vidal Quintanilla (City of Plano): 2025-05-01 month -> 2025-05-12 day
--     Amir Omar (City of Richardson): 2025-05-01 month -> 2025-05-12 day
--     Ann Anderson (City of Frisco): 2026-02-01 month -> 2026-03-03 day
--     Burt Thakur (City of Frisco): 2025-01-01 year -> 2025-07-01 day
--     Jared Elad (City of Frisco): 2025-06-01 month -> 2025-07-01 day
--     Brittany Colberg (City of Frisco): 2026-05-01 month -> 2026-05-19 day
--     Derrick Conley (City of Longview): 2024-05-01 month -> 2024-05-23 day
--     Shannon Moore (City of Longview): 2024-05-01 month -> 2024-05-23 day
--     Jody Berryhill (City of Longview): 2025-05-01 month -> 2025-05-22 day
--     Sidney Allen (City of Longview): 2025-05-01 month -> 2025-05-22 day
--     Kristen Ishihara (City of Longview): 2024-05-01 month -> 2024-05-23 day
--     Ernest Lynch (City of McKinney): 2025-06-01 month -> 2025-06-17 day
--     Michael Jones (City of McKinney): 2023-05-01 month -> 2023-05-16 day
--     Patrick Cloutier (City of McKinney): 2023-05-01 month -> 2023-05-16 day
--     Bill Cox (City of McKinney): 2025-06-01 month -> 2025-06-17 day
--     Debbie Ison (City of Murphy): 2026-05-01 month -> 2026-05-19 day
--     Kevin Kelley (City of Murphy): 2026-05-01 month -> 2026-05-19 day
--     Jessica Walden (City of Anna): 2026-05-01 month -> 2026-05-26 day
--     Pete Cain (City of Anna): 2024-05-01 month -> 2024-05-28 day
--     Eddie Cawlfield (City of Celina): 2024-05-01 month -> 2024-05-14 day
--     Shea Scott (City of Celina): 2026-05-01 month -> 2026-05-12 day
--     Shane Lambert (City of Celina): 2026-05-01 month -> 2026-05-12 day
--     Ryan Tubbs (City of Celina): 2023-05-01 month -> 2023-05-16 day
--     Preston Taylor (City of Melissa): 2024-05-01 month -> 2024-05-14 day
--     Doug Charles (Town of Prosper): 2026-05-01 month -> 2026-05-12 day
--     Muhanad "G" Hijazen (City of Lowry Crossing): 2026-05-01 month -> 2026-05-12 day
--     John Hubbard (Town of Fairview): 2025-01-01 year -> 2025-05-06 day
--     Kristen Bewley (City of Saint Paul): 2026-06-01 month -> 2026-05-11 day
--     J.T. Trevino (City of Saint Paul): 2026-06-01 month -> 2026-05-11 day
--     Jonathan Underhill (City of Lucas): 2026-05-01 month -> 2026-05-21 day
--     Chris Bierman (City of Lucas): 2024-05-01 month -> 2024-05-16 day
--     Neil Peterson (City of Lucas): 2024-05-01 month -> 2024-05-16 day
--     Dusty Kuykendall (City of Lucas): 2024-05-01 month -> 2024-05-16 day
--     Russell Chandler (City of Farmersville): 2024-10-01 month -> 2024-10-21 day
--     Tonya Fox (City of Farmersville): 2025-01-01 year -> 2025-03-17 day
--     Craig Overstreet (City of Farmersville): 2024-05-01 month -> 2024-05-14 day
--     Jason Turney (City of Josephine): 2024-05-01 month -> 2021-11-08 day
--     Amanda Wilson (City of Nevada): 2025-01-01 year -> 2025-05-06 day
--     Derrick Little (City of Nevada): 2025-01-01 year -> 2025-05-06 day
--     Marla Johnston (City of Weston): 2024-11-01 month -> 2024-11-12 day
--    Also a past term: Andrea Alarcón (Palmdale District 5) 2022-12-09 day -> 2022-12-21 day.
-- 3. 1 row(s) ADDED for unbroken service before a newer term:
--     Donald P. Wagner (Orange County): from 2019-03-27 (day); current row 2025-01-01 unchanged
-- 4. 15 seats changed hands. OLD VALUES: each outgoing term had term_end NULL, how_ended NULL.
--     Burbank: Tamala Takahashi -> Mike Van Gorder, 2026-12-14
--     Burbank: Zizette Mullins -> Nolan Southerland, 2026-12-14
--     Huntington Beach: Gracey Van Der Mark -> Ben Davis, 2026-12-01
--     Richardson: Dan Barrios -> Daniel Burdette, 2026-09-28
--     Lavon: Mike Shepard -> Sean Harrison, 2026-11-17
--     Lavon: Travis Jacob -> James Wallington, 2026-11-17
--     Lavon: Lindsey Hedge -> Sheila Jolivette, 2026-11-17
--     Weston: Jeff Metzger -> Tanner Bragg, 2026-11-17
--     Weston: Mike Hill -> John McManus, 2026-11-17
--     Lowry Crossing: Scott Pitchure -> Derek Stephens, 2026-11-17
--     Lowry Crossing: Agur Rios -> Cynthia Sandlin, 2026-11-17
--     Lowry Crossing: Ollie Simpson -> Donna Outland, 2026-11-17
--     Josephine: Alex Esquivel -> John Caserotti, 2026-11-04
--     Josephine: Gary Chappell -> Lloyd D. Brown, 2026-11-04
--     Josephine: Jason Turney -> Gary Chappell, 2026-11-04
--    Josephine: the county's final official results elect Chappell mayor and Brown to Place 5; the state directory has the two swapped.
-- 5. Burbank's council picks its own mayor, so the label sits on the seat (rule: CA_0771). OLD offices.title -> new:
--     70e56076 (Takahashi, now Van Gorder) 'Mayor' -> 'Council Member'; 9969febe (Mullins, now Southerland) 'Vice Mayor' -> 'Council Member';
--     1294961c (Konstantine Anthony) 'Council Member' -> 'Council Member (Mayor)'; f205911b (Nikki Perez) 'Council Member' -> 'Council Member (Vice Mayor)'.
--    These labels expire in December 2027.
-- 6. 10 race rows of 2026 called a newcomer the incumbent. OLD VALUE: race_candidates.is_incumbent true -> false. Each was sworn in after that election
--    and a different person held the seat before: Alek Bartrosouf 7234d555, Ann Anderson cd7f21c9, Brittany Colberg afeea8ab, Debbie Ison 19349bd3, Doug Charles c9de9c17, Greg Pierson 03a8a4c7, Jessica Walden 0f3b7e3b, Kevin Kelley 7f60ec84, Shane Lambert d1aee510, Shea Scott 639d5095.
-- Rule for a changed seat number, or at-large to a numbered district: that is a new seat, dated from the change (as CC_0143 and CA_0830).
-- Not established, left alone: see "not established" in the evidence file. Evidence: backend/data/office-since/2026-12-28-ca-tx-cities-check.json.
--
-- ROLLBACK: delete the terms whose source starts 'CA_0832: '; delete the politicians whose source ends '(CA_0832)'; on the 15 outgoing terms set
--   term_end and how_ended to NULL; set term_start / start_precision back to the old values in ca_0832_starts (and Alarcón's); cut every source at
--   ' | CA_0832'; restore the four titles above; set is_incumbent back to true on the 10 race rows.
-- NOT RE-RUNNABLE by design: P1 refuses once the rows have moved.
-- STATUS: see the PR; applied by hand with npm run db:apply-public.
-- @profile-decision: follow-up — Mike Van Gorder, Nolan Southerland, Ben Davis, Daniel Burdette, Sean Harrison, James Wallington, Sheila Jolivette, Tanner Bragg, John McManus, Derek Stephens, Cynthia Sandlin, Donna Outland, John Caserotti, Lloyd D. Brown
-- @duplicate-pair: none — Ben Davis (Huntington Beach, CA) and Ben Davis (Minnesota state representative, 32a1f6b7-ced6-4417-8074-cb37faca7659) are in different states
-- =============================================================================

CREATE TEMP TABLE ca_0832_starts (office_id uuid, politician_id uuid, term_id uuid, full_name text, old_start date, old_precision text,
  new_start date, new_precision text, evidence text) ON COMMIT DROP;
INSERT INTO ca_0832_starts VALUES
  ('58f1acf6-6744-4462-a7ae-b4e47fdbd43c', 'aec84b9f-5dad-4acf-a775-4f62a4e741d1', 'b466e696-aa68-4f9f-a5f2-17a1cf3500c7', 'Kimberley Clark', NULL, 'unknown', '2022-12-19', 'day', 'myburbank.com/?p=118891; myburbank.com/?p=118891'),
  ('1294961c-40db-47ed-8caf-9a721073d902', '6c4c7919-3e7f-41fa-8b1b-1c8b421fe4a7', '0a16b519-0321-46cb-aa3f-584bb11c7a04', 'Konstantine Anthony', NULL, 'unknown', '2020-12-14', 'day', 'burbankca.gov/newsroom/-/newsdetail/20124/burbank-city-council-elects-vice-mayor-bob-frutos-mayor; burbankca.gov/newsroom/-/newsdetail/20124/city-council-elects-councilmember-konstantine-anthony-as-burbank-s-n'),
  ('9969febe-0fe8-4a66-af5e-49eea7367390', 'f933bd87-d397-4ef1-873b-57559b629000', 'dfa0f189-f4ce-4275-b627-d4b443430684', 'Zizette Mullins', NULL, 'unknown', '2022-12-19', 'day', 'myburbank.com/?p=118891; myburbank.com/?p=118891'),
  ('da4ebba9-806c-4b84-ac44-3bbebc3f976d', '0bf0c706-c02f-41dd-815c-8823de6ce2a6', 'e2f9fe3b-7266-4de6-a5e1-a3ef4a8be4f0', 'Krystle Ang Palmer', NULL, 'unknown', '2019-08-13', 'day', 'burbankca.gov/krystle-ang-palmer; burbankca.gov/krystle-ang-palmer'),
  ('c6f4e77d-8a24-4bd2-b9c2-ba2dd13679ae', '66cd60ba-a8b5-495f-9be5-b2360e1041a8', '6aa179c2-8a7b-4d9c-8efc-6372559346ec', 'Alek Bartrosouf', NULL, 'unknown', '2026-06-30', 'day', 'glendaleca.gov/Home/Components/News/News/9623/16; glendaleca.gov/Home/Components/News/News/9623/16'),
  ('0c357b48-7f12-42ec-a9c6-c9d5b06b154f', 'f7826942-64bb-41bf-9588-407a2bc11e31', 'd85f61b5-ccc0-4762-815c-8c83bbda721e', 'Tyron Hampton', NULL, 'unknown', '2015-05-04', 'day', 'ww2.cityofpasadena.net/2015%20Agendas/Aug_17_15/MIN%20CC%20MAY%204%202015.pdf; ww2.cityofpasadena.net/2015%20Agendas/Aug_17_15/MIN%20CC%20MAY%204%202015.pdf'),
  ('e3617ff5-4a83-4bbb-8fe8-eaff01d877b1', '59b781ad-22f8-46c9-b536-e19971e47fc1', '035e391d-86fa-4249-aaaf-a262c672ac6a', 'Justin Jones', NULL, 'unknown', '2022-09-29', 'day', 'ww2.cityofpasadena.net/2022%20Agendas/CC%20MINUTES/2022%2009%2029%20CC%20MIN%20SP.pdf; ww2.cityofpasadena.net/2022%20Agendas/CC%20MINUTES/2022%2009%2029%20CC%20MIN%20SP.pdf'),
  ('0bc62efd-0d23-467f-93bc-17c05136dc91', '39426238-e6c2-47d3-bc54-93b8559c9f6b', 'bfe0c323-e4fc-401e-aa8d-2ce6e64a462b', 'Gene Masuda', NULL, 'unknown', '2011-05-02', 'day', 'ww2.cityofpasadena.net/2011%20agendas/Minutes%202011/20110502SP.pdf; cityofpasadena.net/district4/'),
  ('7bdb4f77-18c6-472a-bb68-704a7d1d0b3a', '07147263-4b98-415e-828d-70b5916946a9', 'a1ce4719-c5cb-428e-a17e-ac1b875a9571', 'Jess Rivas', NULL, 'unknown', '2021-02-04', 'day', 'ww2.cityofpasadena.net/2021%20Agendas/Feb_22_21/CC%20MIN%20FEB%204%202021.pdf; cityofpasadena.net/district5/'),
  ('f2cb13dd-1842-4e5a-933a-7366717c97b8', 'e2ce84d2-ee0b-4851-b1d8-168a2f54a82b', '6ad392ab-8fc8-410d-9626-cc5eee25b652', 'Steve Madison', NULL, 'unknown', '1999-01-01', 'year', 'cityofpasadena.net/district6/; cityofpasadena.net/district6/'),
  ('fc5e372a-5a42-4e0f-aebe-2e8f10db190b', '447ef220-cb9e-4ade-aba8-9dea87ed9931', '4b4ddf23-1984-4b52-8e53-cccfac6502dd', 'Victor M. Gordo', NULL, 'unknown', '2020-12-07', 'day', 'ww2.cityofpasadena.net/2021%20Agendas/Jan_25_21/CC%20MIN%20DEC%207%202020.pdf; pasadenanow.com/main/?p=490053'),
  ('198661de-2850-46a1-954e-ef502122a40c', '475b846d-bce8-43e0-bac8-bd65d58d9c46', '264ae19d-4f55-42cf-9cc9-d9b9ac56d87f', 'Austin Bishop', NULL, 'unknown', '2016-01-01', 'year', 'cityofpalmdaleca.gov/306/Mayor-Pro-Tem-Austin-Bishop; results.lavote.gov/text-results/3496'),
  ('2e584cbd-f6e9-4213-8a7d-0ed319ad6c55', '6e5d3005-07e5-4c57-a3e0-033a2b17bbdc', '520c7222-27c5-40e2-9faf-8d442a313901', 'Richard J. Loa', NULL, 'unknown', '2018-12-11', 'day', 'cityofpalmdaleca.gov/518/Councilmember-Richard-J-Loa; cityofpalmdaleca.gov/CivicAlerts.aspx?AID=1545&ARC=2218'),
  ('5ca39492-9c7e-47e1-b8be-af7741677576', '362f1ec5-20aa-4e7a-a00d-7f626ae70138', '7c52d976-1f90-4e48-998c-13cf4a66d134', 'Laura Bettencourt', NULL, 'unknown', '2016-01-01', 'year', 'cityofpalmdaleca.gov/305/Councilmember-Laura-Bettencourt; results.lavote.gov/text-results/3496'),
  ('aa2ac2d7-60bb-4320-a17c-064635eeba56', '434cd9b0-ce80-42fd-b71d-f221349e33f5', '9cbea3f3-e455-4062-929a-79d83079e05a', 'Jason Gibbs', NULL, 'unknown', '2024-12-10', 'day', 'santaclarita.gov/city-council/blog/2024/12/11/december-10-2024/; signalscv.com/2024/12/and-with-that-im-out-smyth-bids-adieu-to-city-council-ayala-sworn-in'),
  ('0542b22b-61e1-4a3d-be3c-104a33252d21', '9ac3ac10-0177-40fd-8887-72d90ed396ed', '0315358b-c083-4050-b9ff-a766904d6f0d', 'Asam Sheikh', NULL, 'unknown', '2022-07-12', 'day', 'torrance.granicus.com/AgendaViewer.php?view_id=8&clip_id=13968; torrance.granicus.com/AgendaViewer.php?view_id=8&clip_id=13968'),
  ('76d1633d-63ec-4363-8eaf-2f85ef32ad9d', '4197ba7e-fcae-4111-bd81-615bb1527677', '2da49509-d404-4842-8c42-1de092174e04', 'Doug Chaffee', NULL, 'unknown', '2019-01-07', 'day', 'board.oc.gov/about-board; voiceofoc.org/2019/01/first-democrat-in-12-years-joins-oc-supervisors/'),
  ('fd399703-ce64-4249-8c9d-6d2304ae51bb', 'cc61015f-dba2-4f52-9f1f-832ef23f6595', 'cd252be0-5b25-4080-8123-3b416c716e2e', 'Sumbul Siddiqui', NULL, 'unknown', '2018-01-01', 'day', 'cambridgeday.com/2018/01/01/new-years-inauguration-of-city-councillors-includes-fast-election-of-mayor-mcgover; cambridgema.gov/departments/citycouncil/members/sumbulsiddiqui'),
  ('670fe3bd-7c55-4102-b573-3015393965c6', 'd2358e54-6860-4382-8c8d-95a3dabea874', '18d857bf-824a-46b3-821b-ccffb6b58724', 'Burhan Azeem', NULL, 'unknown', '2022-01-03', 'day', 'cambridgeday.com/2022/01/03/city-councillors-hold-chilly-outdoor-inaugural-quickly-reelecting-siddiqui-and-mal; cambridgema.gov/departments/citycouncil/members/burhanazeem'),
  ('2ed4e3df-3551-4c0e-90bf-48733dc38548', 'a8f48816-2ebc-4ae4-9667-a12d4c18f5ec', 'a9b3ee8a-7e30-414f-a24e-aed547e7e18c', 'Marc C. McGovern', NULL, 'unknown', '2014-01-06', 'day', 'cambridgeday.com/2016/01/04/newly-inaugurated-city-council-moves-fast-elects-mayor-and-vice-mayor-unanimously/; cambridgeday.com/2014/01/06/maher-is-mayor-after-three-twisty-ballots-simmons-had-to-back-out-twice-update/'),
  ('6aaf22a0-fa2e-4402-8fc9-5c9a6554ae35', 'eeaaf186-3dc4-4ae3-b28f-6a0a0d54c585', 'dd1798d0-5c02-4a4b-babe-531c4727b94e', 'Patricia M. Nolan', NULL, 'unknown', '2020-01-06', 'day', 'cambridgeday.com/2020/01/06/siddiqui-is-named-mayor-mallon-vice-mayor-during-latest-fast-election-at-council-i; cambridgema.gov/departments/citycouncil/members/patricianolan'),
  ('10772452-d228-4e57-9527-93c48bc2ecde', '00565708-5520-418d-afec-58a295d0d8ec', '1f10807d-77af-4974-b1b2-990170ea38f7', 'E. Denise Simmons', NULL, 'unknown', '2002-01-07', 'day', 'omeka.cambridgema.gov/files/original/4a25b81bf8784b41939ba70ec19be83f12d2e478.pdf; cambridgeday.com/2014/01/06/city-council-takes-seats-with-three-fewer-women-but-first-muslim-latino-members/'),
  ('05d01dd6-7fe5-42b8-a317-030fc463e478', 'ad060f52-145c-41e3-8bd1-c454ac1ed46c', '2b3a4ab3-4e5b-408b-a645-b5322f2c19e9', 'Jivan Sobrinho-Wheeler', NULL, 'unknown', '2024-01-01', 'day', 'cambridgeday.com/2024/01/01/simmons-and-mcgovern-return-as-mayoral-team-after-cambridge-inaugural-is-disrupted; cambridgeday.com/2022/01/03/city-councillors-hold-chilly-outdoor-inaugural-quickly-reelecting-siddiqui-and-mal'),
  ('667780f2-1d99-4a35-a59e-6a33bddb5967', 'e44fdba7-5fd0-43c2-a125-c999b0a0bb97', '6e456a29-f348-4d54-bb74-14de8dc605c3', 'Catherine Zusy', NULL, 'unknown', '2024-09-01', 'month', 'cambridgema.gov/departments/citycouncil/members/catherinezusy; cambridgeday.com/2024/09/19/zusy-is-elected-to-cambridges-city-council-filling-surprise-vacancy-for-a-monday-s'),
  ('528ed78d-0247-4f11-a3aa-c4c283e429db', '7dafe688-b8ef-4b49-b6ab-fce66e443fa0', '2f7edff3-3c1f-4b1f-b853-0dadfeded2ad', 'David Weinstein', NULL, 'unknown', '2020-01-21', 'day', 'cambridgeday.com/2020/01/31/at-its-full-membership-after-election-recount-school-committee-supports-race-equit; cambridgema.gov/departments/electioncommission/news/2020/01/vacancyrecountresults'),
  ('2494e524-d9ba-493f-a8eb-49f203d3f75c', '03e962a0-559e-4ec3-9e41-9a8a933467b2', '2156ba67-71ef-4b25-86e9-4a6eec73cea1', 'Richard Harding, Jr.', NULL, 'unknown', '2024-01-01', 'day', 'cambridgeday.com/2024/01/01/school-committee-has-a-small-inaugural-event-praising-involvement-but-few-attend-t; portal.cpsd.us/school_committee/admin/minutes/441_2024-01-01.pdf'),
  ('0837f7bd-0055-4a70-a5f6-1e41c4c81b24', '1567f33d-dfad-4680-b516-905ff3abdced', '650eb755-fc0d-4401-9532-a0855df528b3', 'Elizabeth Hudson', NULL, 'unknown', '2024-01-01', 'day', 'cambridgeday.com/2024/01/01/school-committee-has-a-small-inaugural-event-praising-involvement-but-few-attend-t; cambridgeday.com/2024/01/01/school-committee-has-a-small-inaugural-event-praising-involvement-but-few-attend-t'),
  ('8f335409-4356-4f2c-bd84-10b556fb205b', '8626a6f8-88c9-456e-b484-499ac8849441', 'abf511e2-33ef-41fb-99eb-118813dd71a1', 'Ken Cook', NULL, 'unknown', '2024-06-25', 'day', 'publicrecords.cityofallen.org/WebLink/DocView.aspx?id=898409&dbid=0&repo=Allen; localprofile.com/community/city-of-allen-welcomes-new-council-members-9151352'),
  ('688c0516-4989-473c-9413-148a9826c38f', 'f72c8a0c-61dd-4a86-a205-171e331fcaee', 'a18157e1-baaf-4d68-a25c-b1cf503cb0a1', 'Carl Clemencich', NULL, 'unknown', '2024-06-25', 'day', 'publicrecords.cityofallen.org/WebLink/DocView.aspx?id=898409&dbid=0&repo=Allen; publicrecords.cityofallen.org/WebLink/DocView.aspx?id=11748&dbid=0&repo=Allen'),
  ('ee6389b2-b613-413e-a67d-19c781f88e00', '0c983f9c-b510-4c70-a6b3-dc328b68b1f5', 'f2ef449a-846e-4137-bf44-09c17343dd63', 'Ben Trahan', NULL, 'unknown', '2022-05-24', 'day', 'publicrecords.cityofallen.org/WebLink/DocView.aspx?id=339675&dbid=0&repo=Allen; publicrecords.cityofallen.org/WebLink/DocView.aspx?id=1017942&dbid=0&repo=Allen'),
  ('accd6a5f-decf-490c-a9b1-fa91a51fcb72', 'd6bf8d34-5a59-419a-8ed7-9c9b4d865799', 'ea4f99eb-8ded-45d1-b69e-db727c4b0dee', 'Maria Tu', NULL, 'unknown', '2019-05-13', 'day', 'starlocalmedia.com/planocourier/tu-makes-history/article_502a5534-764f-11e9-95e6-d36a425b3d6c.html; dallasexpress.com/wp-content/uploads/2023/06/Agenda_2023_5_22_Meeting3409.pdf'),
  ('525cf2ee-0948-45a3-be43-76f888b1d5af', '5584e869-4a54-4a68-a3c8-c14db45a71c5', '16de6d7b-e979-47a1-8c31-19dd02d75bae', 'John B. Muns', NULL, 'unknown', '2021-05-10', 'day', 'plano.gov/mayor-john-b-muns; communityimpact.com/dallas-fort-worth/plano/city-county/2021/05/10/john-muns-sworn-in-as-planos-newest-mayor'),
  ('9661a2ae-e884-4ef5-9fa1-82533a1f4cac', '6b512b29-d3c1-4709-829f-df78664ffee1', 'ca0f4cd9-cd4d-4e1f-aefc-0dcf72a6ec11', 'Curtis Dorian', NULL, 'unknown', '2023-05-15', 'day', 'richardsontoday.com/may-6-election-votes-canvassed-new-mayor-council-sworn-in/; richardsontoday.com/may-6-election-votes-canvassed-new-mayor-council-sworn-in/'),
  ('1c671f05-4e55-47d4-bb54-d7b69cfd6b82', 'd85ff139-293d-49ac-a7a9-3b6681040e98', '2b96fb76-484e-4a19-bded-05aa5f34851f', 'Jennifer Justice', NULL, 'unknown', '2021-05-10', 'day', 'richardsontoday.com/newly-elected-city-council-members-installed-outgoing-members-recognized/; swagit-attachments.granicus.com/archive/agendas/186723/original/20210510CityCouncilMeeting.pdf'),
  ('b438c2a6-c425-492d-8ae1-139eccb5d476', 'e8c863a7-d116-480e-a81f-47d26f45e264', 'fbce97a3-7ae5-4a94-9625-e7b1ebb69ab8', 'Dan Barrios', NULL, 'unknown', '2023-05-15', 'day', 'richardsontoday.com/may-6-election-votes-canvassed-new-mayor-council-sworn-in/; richardsontoday.com/may-6-election-votes-canvassed-new-mayor-council-sworn-in/'),
  ('43aa75c2-22a6-4cfb-bf35-d276c3acf017', 'ccd0e6c7-f77c-45d7-bfae-d43125b8133d', 'c7140df9-d39d-4256-a999-edf11e2c0cb6', 'Joe Corcoran', NULL, 'unknown', '2021-05-10', 'day', 'richardsontoday.com/newly-elected-city-council-members-installed-outgoing-members-recognized/; swagit-attachments.granicus.com/archive/agendas/186723/original/20210510CityCouncilMeeting.pdf'),
  ('bbcd76db-30ab-42f6-a7e6-09bbc985d671', 'b0ebf2ca-f1f7-4809-b8eb-94a384dab164', '0b1668c3-fe12-42b2-a58e-be7d5ac1a3d2', 'Ken Hutchenrider', NULL, 'unknown', '2019-05-13', 'day', 'richardsontoday.com/city-council-members-take-oath-of-office-runoff-ballot-determined/; richardsontoday.com/city-council-members-take-oath-of-office-runoff-ballot-determined/'),
  ('9b896f5d-b26c-4ec9-bf5b-b9eee5377543', '9f93ae55-9228-478d-84a9-971cf4686649', '244a13f5-77dd-478b-8538-e110a7ddba9d', 'Arefin Shamsul', NULL, 'unknown', '2021-06-14', 'day', 'richardsontoday.com/new-place-6-city-council-member-sworn-in/; richardsontx.new.swagit.com/videos/256578'),
  ('76aaceb3-441e-4b1f-a031-ae2ac46c1fd9', '5b346b19-d6ee-47e2-acbf-5780ca423264', '36b8cb6d-50ec-49b6-9fbe-31082afc033a', 'Angelia Pelham', NULL, 'unknown', '2021-06-15', 'day', 'communityimpact.com/dallas-fort-worth/frisco/city-county/2021/06/15/angelia-pelham-sworn-in-as-newest-frisco-c; friscotexas.gov/1731/Angelia-Pelham-Deputy-Mayor-Pro-Tem'),
  ('d42e62f2-082c-4b04-a126-b964c94b68a0', '76c3fa35-a286-4fa1-b6da-40300d91f33e', '38507ad3-63ac-4b95-bdc8-91bb4a086dd7', 'Laura Rummel', NULL, 'unknown', '2022-04-19', 'day', 'communityimpact.com/frisco/city-county/qa-get-to-know-the-newest-frisco-city-council-members/; communityimpact.com/dallas-fort-worth/frisco/government/2026/05/21/colberg-rummel-sworn-in-as-frisco-city-coun'),
  ('71b88137-e3ac-4adc-be26-cfbd085b9505', '94957758-20db-4590-8cc9-ce54c24e2449', '67e8e624-ffb0-4702-8e21-aaac935368f6', 'John Nustad', NULL, 'unknown', '2023-05-25', 'day', 'longviewtexas.gov/AgendaCenter/ViewFile/Minutes/_05252023-1690; longviewtexas.gov/2205/District-4---John-Nustad'),
  ('1062082b-2975-41c7-9f7f-2c4d4d42dc8d', 'bcdbeae4-04c9-4ea1-8942-bac3ce1a8723', '1133ac28-a892-487c-b68b-58b7c57ddfb4', 'Justin Beller', NULL, 'unknown', '2021-05-18', 'day', 'communityimpact.com/dallas-fort-worth/mckinney/government/2021/07/08/meet-mckinneys-newest-city-council-member; communityimpact.com/dallas-fort-worth/mckinney/government/2021/07/08/meet-mckinneys-newest-city-council-member'),
  ('ae41a319-39a6-4e5b-9499-f268b4ff714a', '23ba75d2-6eed-4b71-9669-78ab3bb82e98', '58d67221-1061-4a70-b1dd-fbb18110a146', 'Geré Feltus', NULL, 'unknown', '2021-05-18', 'day', 'communityimpact.com/dallas-fort-worth/mckinney/government/2021/07/08/meet-mckinneys-newest-city-council-member; communityimpact.com/dallas-fort-worth/mckinney/government/2021/07/08/meet-mckinneys-newest-city-council-member'),
  ('ce58d875-c2a2-4fc9-b367-1ff2eba98a06', '6ee726c1-79af-4fef-abb8-fa7f4208ae14', 'd3ef6f15-cde4-409a-ac3c-335fea1e42c3', 'Rick Franklin', NULL, 'unknown', '2019-06-01', 'month', 'starlocalmedia.com/mckinneycouriergazette/news/rogers-voted-mckinney-s-new-mayor-pro-tem/article_3cb44bf4-8ba8; communityimpact.com/mckinney/government/mckinney-city-council-calls-may-2027-special-election-for-recall/'),
  ('ba334d58-eca0-4013-a4b9-7c584068993f', '094da72b-3f17-4ce8-9c2a-747acd125086', '2d83ad5e-960e-470a-91fb-14997dc3985f', 'Elizabeth Abraham', NULL, 'unknown', '2019-05-21', 'day', 'murphytx.org/DocumentCenter/View/5298/NR---Council-elections-create-board-vacancies; murphytx.civicweb.net/portal/members.aspx?id=29'),
  ('7a793262-b3de-4de0-a055-c5c746897f97', 'bcd556db-a139-4b87-8887-a1bad73726ea', '8c2b4358-66dd-4e43-85e1-161300e96287', 'Scott Smith', NULL, 'unknown', '2023-11-15', 'day', 'murphytx.civicweb.net/document/249610/City%20Council%20-%2015%20Nov%202023%20-%20Minutes%20(1).pdf?handle=D48E; murphytx.civicweb.net/portal/members.aspx?id=29'),
  ('378e183d-635d-4c6e-9e1d-dad4c5bf9f71', '965000e5-54b5-40d4-9bae-6f70519536db', '6bdfb540-86d7-4f3d-890f-5002f0f73699', 'Ken Oltmann', NULL, 'unknown', '2019-05-21', 'day', 'murphytx.org/DocumentCenter/View/5298/NR---Council-elections-create-board-vacancies; murphytx.civicweb.net/portal/members.aspx?id=29'),
  ('cabf59c5-4e5f-4258-935f-5e10b5942178', 'c0bf5333-e271-46db-a5f8-84ced3177b6b', '23ddd37f-e65a-4f21-9618-956e941e4699', 'Jené Butler', NULL, 'unknown', '2019-05-21', 'day', 'murphytx.org/DocumentCenter/View/5298/NR---Council-elections-create-board-vacancies; murphytx.civicweb.net/portal/members.aspx?id=29'),
  ('424a72a4-af32-4c3b-bc09-eac3c0dc8133', 'e8841ac4-bcae-4783-b24a-e6fb82f46da7', 'c7898178-763a-4fc9-9a43-d5f90868533f', 'Scott Bradley', NULL, 'unknown', '2017-05-16', 'day', 'murphytx.new.swagit.com/videos/73217; murphytx.civicweb.net/portal/members.aspx?id=29'),
  ('aeab12b8-daf0-4df9-8d07-7afad7dc8d3a', '38ba3e31-8b1d-4038-9c5a-e5b16c06aa8d', 'bd2f1fb8-fad1-4949-abc3-68609f5eb088', 'Kevin Toten', NULL, 'unknown', '2018-06-26', 'day', 'publicdocs.annatexas.gov/WebLink/DocView.aspx?id=8955&dbid=0&repo=CityofAnna; publicdocs.annatexas.gov/WebLink/DocView.aspx?id=91374&dbid=0&repo=CityofAnna'),
  ('f9af8b04-278d-404c-925e-8e1830f0c972', '94d3e41c-60b6-4803-b937-1877aeae84df', '7171dd0a-8464-40e3-8a1b-90a0e9f6cb43', 'Nathan Bryan', NULL, 'unknown', '2025-06-24', 'day', 'publicdocs.annatexas.gov/WebLink/DocView.aspx?id=106833&dbid=0&repo=CityofAnna; annatexas.gov/319'),
  ('48abb779-8aa3-49e7-a67e-16bc69e01932', '6a08be1a-2535-487c-a17c-f2f38263d504', 'f60a0120-0ea4-4547-852b-5587e91c0e1a', 'Kelly Patterson-Herndon', NULL, 'unknown', '2024-06-25', 'day', 'publicdocs.annatexas.gov/WebLink/DocView.aspx?id=92815&dbid=0&repo=CityofAnna; annatexas.gov/1562/Kelly-Patterson-Herndon'),
  ('343c8a50-dbdc-447d-b812-0a6dd5d400c0', '3842838e-2015-4136-95d2-97f4f20366b1', 'ef2fe745-f524-4fa3-af99-432a4de30480', 'Elden Baker', NULL, 'unknown', '2023-05-23', 'day', 'publicdocs.annatexas.gov/WebLink/DocView.aspx?id=38354&dbid=0&repo=CityofAnna; collincountytx.gov/docs/default-source/elections/results-archive/may-6-2023-combined-accumulated-totals-offici'),
  ('2c975781-464a-4609-88ca-2ced4ff454b6', 'f920ca1a-8263-4662-aa21-1f5964dfa61d', 'f1840326-580f-4e0a-92d9-5e4b3ee625fb', 'Manny Singh', NULL, 'unknown', '2025-05-27', 'day', 'publicdocs.annatexas.gov/WebLink/DocView.aspx?id=106830&dbid=0&repo=CityofAnna; annatexas.gov/319'),
  ('284fd538-51ff-411e-84fa-9b7f9ae1df43', '7395cbed-4d2b-42f4-aeff-04b7427b0bc0', 'a6b44c1f-0ce8-4c5b-bba6-0b2275c9b459', 'Philip Ferguson', NULL, 'unknown', '2022-06-14', 'day', 'celinatx.api.civicclerk.com/v1/Meetings/GetMeetingFileStream(fileId=441,plainText=false); communityimpact.com/prosper-celina/election/qa-meet-the-candidates-for-celina-city-council-place-1/'),
  ('2824b853-9399-4990-9fd9-4d58bf74eadb', 'c36e6f78-4828-49cd-9010-988c8a7c7be4', '46a805c4-3dba-4c35-a6b3-eecf225537ec', 'Andy Hopkins', NULL, 'unknown', '2015-06-09', 'day', 'celinatx.api.civicclerk.com/v1/Meetings/GetMeetingFileStream(fileId=458,plainText=false); celinatx.api.civicclerk.com/v1/Meetings/GetMeetingFileStream(fileId=477,plainText=false)'),
  ('adce239d-3116-471d-a13d-666158953d19', 'b167c501-2c43-48b3-8922-e00e060985b3', 'b6b4abf9-711a-4a24-8009-cf6115e58086', 'Brandon Grumbles', NULL, 'unknown', '2024-01-09', 'day', 'celinatx.api.civicclerk.com/v1/Meetings/GetMeetingFileStream(fileId=1737,plainText=false); communityimpact.com/prosper-celina/government/brandon-grumbles-sworn-into-celina-city-council/'),
  ('01654d5c-5216-411c-9c18-a94eb6f236e9', 'af2697d7-f766-4ddd-8b61-65e5d0c2df70', '529e31c1-ae16-441b-afc5-d2c84ce49be2', 'Rendell Hendrickson', NULL, 'unknown', '2023-04-11', 'day', 'cityofmelissa.com/AgendaCenter/ViewFile/Minutes/_04112023-282; cityofmelissa.com/AgendaCenter/ViewFile/Minutes/_02142023-272'),
  ('3a766fe3-3726-4b45-b1d2-d22f0d03cecb', '30680496-7464-495c-a9bc-eb44cc6b84b8', 'cf793d45-5fb7-4f66-9501-11cb79499d2f', 'Dana Conklin', NULL, 'unknown', '2021-05-11', 'day', 'cityofmelissa.com/AgendaCenter/ViewFile/Minutes/_05112021-159; cityofmelissa.com/AgendaCenter/ViewFile/Minutes/_05142024-353'),
  ('79797999-794a-420a-bf78-43ce6b9b1bfe', '12d3560f-3b07-4fe7-b8c4-c2466c13e7eb', 'c7283331-0f87-42b2-888d-d6c8943bc81a', 'Joseph Armstrong', NULL, 'unknown', '2022-05-17', 'day', 'cityofmelissa.com/AgendaCenter/ViewFile/Minutes/_05172022-226; cityofmelissa.com/AgendaCenter/ViewFile/Minutes/_05132025-423'),
  ('94ed474a-ac9f-49ef-beb8-d2147e2f71c3', 'c5d9869d-6e7b-448d-bb48-43c2cd795d9a', 'c8cd8d2b-cca0-4719-b72e-a27ff95c4436', 'Craig Ackerman', NULL, 'unknown', '2017-05-01', 'month', 'collincountytx.gov/docs/default-source/elections/results-archive/may-6-2017-combined-election-day-and-early-ba; cityofmelissa.com/government/mayor_and_city_council/index.html'),
  ('64a64f26-3524-468d-b991-994e4243a1f8', 'b3602d0c-9af7-4baf-a96c-a15be063c272', '92b4d5b1-fa1a-4c08-8296-f375afe1a443', 'Sean Lehr', NULL, 'unknown', '2022-05-17', 'day', 'cityofmelissa.com/AgendaCenter/ViewFile/Minutes/_05172022-226; cityofmelissa.com/AgendaCenter/ViewFile/Minutes/_05142024-353'),
  ('237c79c6-4b5d-496c-877b-37eda578c2c5', 'b8d0cef2-3787-4074-9d85-81a9d27aaef8', '3d663b5f-43d6-4fa9-95c9-f2f3020e71ff', 'Jay Northcut', NULL, 'unknown', '2022-05-17', 'day', 'cityofmelissa.com/AgendaCenter/ViewFile/Minutes/_05172022-226; cityofmelissa.com/AgendaCenter/ViewFile/Minutes/_05132025-423'),
  ('34fd32d4-c369-4687-af3a-9acfc52f66cb', 'e89206d9-e960-472f-8402-691dc498355e', '1d269377-e33b-4a95-badc-77914d2390f3', 'Marcus E. Ray', NULL, 'unknown', '2019-05-14', 'day', 'prosper-tx.municodemeetings.com/sites/prosper-tx.municodemeetings.com/files/fileattachments/town_council/meeti; prospertx.gov/directory.aspx?eid=64'),
  ('4bb58777-8c73-49d0-aaeb-2b95dc6ab76b', 'e4e763ca-14f6-4e19-98e7-6ab2d2c972bf', '0df9db63-bd50-4434-8c99-951a3f88e221', 'Craig Andres', NULL, 'unknown', '2018-06-26', 'day', 'prosper-tx.municodemeetings.com/sites/prosper-tx.municodemeetings.com/files/fileattachments/town_council/meeti; prospertx.gov/directory.aspx?eid=65'),
  ('5925b2fe-a484-4882-ac66-bb2cb2661ec8', '3631dd31-cb1a-46e1-ae2d-da54ea911411', '2215f0f6-e7d5-4936-bddd-046be289c8f3', 'Amy Bartley', NULL, 'unknown', '2020-11-24', 'day', 'mccmeetings.blob.core.usgovcloudapi.net/prospertx-pubu/MEET-Minutes-9534fb90fb5b4eb08ecabc10c0ac3b85.pdf; prospertx.gov/directory.aspx?eid=66'),
  ('72277990-811e-4c43-a243-b81bec756dfb', '0b5356c6-178b-4898-afd9-9883d2bce114', '7c3cefcf-aafc-482c-8f59-4d21674f8c84', 'Chris Kern', NULL, 'unknown', '2022-05-24', 'day', 'mccmeetings.blob.core.usgovcloudapi.net/prospertx-pubu/MEET-Minutes-262833a9a11647c6a125d021a47fc473.pdf; prospertx.gov/directory.aspx?eid=67'),
  ('6c65c59d-c255-4f65-95e6-270a407f7e34', 'd65e3760-95f3-4ad5-ba29-be01a76ae23b', '9d5e6510-a070-44b9-a9c6-265fc18e6d6c', 'David F. Bristol', NULL, 'unknown', '2022-05-24', 'day', 'mccmeetings.blob.core.usgovcloudapi.net/prospertx-pubu/MEET-Minutes-262833a9a11647c6a125d021a47fc473.pdf; prospertx.gov/directory.aspx?eid=63'),
  ('2577126a-7112-4492-b194-ce47ab4cff09', 'e84f56af-ad73-4bec-8e4c-efccb8854cb1', '4ff8fbad-dae7-4667-8809-fbc932f03b4b', 'Scott Pitchure', NULL, 'unknown', '2023-11-14', 'day', 'lowrycrossingtexas.org/Document%20Center/Operations/Meeting%20Minutes/City%20Of%20Council/2024/CC%20Minutes%20; collincountytx.gov/docs/default-source/elections/election-results/november-3-2026---general-and-special-electi'),
  ('aa6c9cd0-26a3-40ec-b64d-8612cbcb6319', 'c765ca48-4960-42c9-bf31-a4e074227e14', '50f9b8be-52b9-4615-93b7-c00b9e4b0a5d', 'Eusebio "Joe" Trujillo III', NULL, 'unknown', '2022-08-09', 'day', 'lowrycrossingtexas.org/CCMinutes%208%209%2022.pdf; lowrycrossingtexas.org/operations/city_council.php'),
  ('e7aee556-f447-440b-ac70-5b5709c6cdd4', '40c5dd28-4613-4b2e-b51f-5fd2ee8d515c', '2794505c-ca84-490f-aa80-03d394fcfe78', 'Chris Madrid', NULL, 'unknown', '2022-11-15', 'day', 'lowrycrossingtexas.org/CC%20Minutes%2011%2015%2022.pdf; lowrycrossingtexas.org/CC%20Minutes%2011%2012%2024.pdf?t=202501070943270'),
  ('7c19b71c-66f2-41b6-a7fb-9f36a855ec00', 'fed8ee0b-440d-4562-a521-0f897324ab78', 'dea21e55-bcd2-4a31-8a7d-449d7213e933', 'Cindy Cash', NULL, 'unknown', '2016-11-01', 'month', 'lowrycrossingtexas.org/operations/city-council/cindy-cash/; lowrycrossingtexas.org/operations/city-council/'),
  ('e4869893-4517-4713-b9e3-67acf81715af', 'dceb965b-63c6-47cb-ba59-f25ff91b05b5', '9a45ca9b-01ef-4b97-acc0-f7e8e5cb6b09', 'Ollie Simpson', NULL, 'unknown', '2026-05-12', 'day', 'lowrycrossingtexas.org/CC%20Minutes%205%2012%2026.pdf?t=202607081700110; collincountytx.gov/docs/default-source/elections/election-results/november-3-2026---general-and-special-electi'),
  ('be557887-7a92-458c-9330-759ffcc2ffd5', '9e2aa590-23e2-4217-84b7-418ba9dc1414', 'd78a9108-e685-42af-ac5c-1bee2a10a5bc', 'Rich Connelly', NULL, 'unknown', '2021-06-01', 'day', 'fairviewtx.api.civicclerk.com/v1/Meetings/GetMeetingFileStream(fileId=473,plainText=false); fairviewtexas.org/government/mayor-town-council/'),
  ('482c8767-ca2d-4c81-a1b5-a11126e1d5a1', '9e80fff4-8b89-4c38-b33e-a1a0fff7e080', 'b49ccd58-fb4c-4135-9925-8d1278a63e50', 'Lakia Works', NULL, 'unknown', '2025-06-10', 'day', 'fairviewtx.api.civicclerk.com/v1/Meetings/GetMeetingFileStream(fileId=1977,plainText=false); fairviewtx.api.civicclerk.com/v1/Meetings/GetMeetingFileStream(fileId=1895,plainText=false)'),
  ('df365965-c49c-4a81-ab1a-1d18bb4c876b', '4fd0877c-447d-4950-911d-d73b9b9b1ad1', '50a49f92-9237-4f68-973a-f1e978adb855', 'Greg Pierson', NULL, 'unknown', '2026-05-11', 'day', 'stpaultexas.us/Minutes_5.11.26_Approved.pdf?t=202606101025140; stpaultexas.us/Minutes_5.11.26_Approved.pdf?t=202606101025140'),
  ('9742c991-f78d-4b69-a5d8-18b82acc0bb5', '94252f68-40d6-4e82-8f10-1015a85fa403', '40149015-398e-4aef-bc05-5f39530868c6', 'Coleman Strickland', NULL, 'unknown', '2023-05-23', 'day', 'farmersvilletx.com/media/4706; farmersvilletimes.com/2023/06/01/strickland-wagner-sworn-into-office/'),
  ('111dd419-7a98-4334-a5f2-8d60f8405c06', 'fae40714-a182-4e37-9bac-1afe754b4561', 'b8e7f971-5c31-4ace-9ed1-0bac1c5f69fb', 'Kristi Mondy', NULL, 'unknown', '2025-06-16', 'day', 'farmersvilletx.com/media/7956; farmersvilletx.com/media/8171'),
  ('c7513574-09fe-4fb2-a4f7-9ed3dc66dcdf', '5712d682-ffd5-4e6d-afa8-9707613fd838', 'be4677bf-374a-4204-b744-6ce5e32e1ee5', 'Mike Henry', NULL, 'unknown', '2020-05-12', 'day', 'farmersvilletimes.com/2020/05/21/new-mayor-councilmembers-take-oaths/; farmersvilletimes.com/2024/05/23/new-city-leadership-installed-at-council-meeting/'),
  ('da046a78-1f1b-4786-a82c-7d64f6c89a10', 'c5411e93-3b1c-42e3-a0c8-00491804cada', '4ceb9d95-7895-4a30-9988-436b1c28b1ac', 'April Aurand', NULL, 'unknown', '2025-11-01', 'month', 'collincountytx.gov/docs/default-source/elections/results-archive/november-4-2025-summary-results-report-offici; txdirectory.com/online/person/?id=27781'),
  ('87cf0184-60b7-40ee-ba84-77d5f91c28e4', 'b6bf2154-78d1-4d12-8881-5f83640beee2', '3d353b2d-dfc5-49cb-bb2c-927fd07b1205', 'Jane Ridgway', NULL, 'unknown', '2025-11-01', 'month', 'collincountytx.gov/docs/default-source/elections/results-archive/november-4-2025-summary-results-report-offici; txdirectory.com/online/person/?id=59932'),
  ('e89d4850-cf94-4570-bd7a-153d724d8561', 'f90a82e8-24db-433c-a8dd-6b5098f0a20e', 'd62d68ed-1c71-4720-92a3-639efe279e51', 'Pam Sardo', NULL, 'unknown', '2025-11-01', 'month', 'collincountytx.gov/docs/default-source/elections/results-archive/november-4-2025-summary-results-report-offici; txdirectory.com/online/person/?id=59933'),
  ('407d2503-9b3c-49e7-9d58-e9fdcaf59738', 'e8df1e64-e5c3-4417-bccd-fb176be11f39', '8e558152-ff59-4cec-942c-9deb7a661d62', 'Mike Shepard', NULL, 'unknown', '2023-11-07', 'day', 'lavontx.gov/wp-content/uploads/Public-Documents/City%20Council%20Minutes/2023-11-7-CC-Minutes.pdf; lavontx.gov/wp-content/uploads/Public-Documents/City%20Council%20Minutes/2026-11-17%20CC%20Meeting%20Minutes.p'),
  ('28554ff1-2756-46e7-9f43-a08c6347f48f', 'f4ee71a6-8a14-4727-aa39-716fae402f60', 'a5fc81b0-223b-4bcc-b06c-3e0cc880c562', 'Mike Cook', NULL, 'unknown', '2017-11-07', 'day', 'lavontx.gov/wp-content/uploads/Public-Documents/City%20Council%20Minutes/2017-11-07%20Regular%20City%20Council; lavontx.gov/wp-content/uploads/Public-Documents/City%20Council%20Minutes/2017-11-07%20Regular%20City%20Council'),
  ('fa199d5e-6670-4142-ba8d-15221978dc18', 'd53f9122-face-4b22-a5b1-66ca6dc49997', 'fa46e928-703f-4b51-93b9-ee1bfa128f8f', 'Travis Jacob', NULL, 'unknown', '2024-11-19', 'day', 'lavontx.gov/wp-content/uploads/Public-Documents/City%20Council%20Minutes/2024-11-19-Meeting-Minutes.pdf; lavontx.gov/wp-content/uploads/Public-Documents/City%20Council%20Minutes/2024-11-19-Meeting-Minutes.pdf'),
  ('6c523b1b-9af8-413f-8fbd-134e0ae98b6e', '0997e0f6-24ed-4d7e-964a-bd1069479352', '7e467a97-4f38-4e4b-b257-1cd3d7acef4b', 'Lindsey Hedge', NULL, 'unknown', '2022-12-06', 'day', 'lavontx.gov/wp-content/uploads/Public-Documents/City%20Council%20Minutes/2022-12-06-Meeting-Minutes.pdf; lavontx.gov/wp-content/uploads/Public-Documents/City%20Council%20Minutes/2026-11-17%20CC%20Meeting%20Minutes.p'),
  ('c16c7e01-4a36-481f-8e16-cc65a16e6bca', '3ae0e255-7dca-486d-abbf-f8d2ebd5e7be', '2727a867-01a8-4653-b10c-9cdad734509a', 'Vicki Sanson', NULL, 'unknown', '2018-06-19', 'day', 'lavontx.gov/wp-content/uploads/Public-Documents/City%20Council%20Minutes/2018-06-19%20Regular%20City%20Council; lavontx.gov/wp-content/uploads/Public-Documents/City%20Council%20Minutes/2018-06-19%20Regular%20City%20Council'),
  ('30404700-5946-4e12-9e73-888f3db27154', 'f138261a-4e0b-4c53-b30a-18e30b76e614', 'fecf9980-c018-4bc8-8a8b-a7e81e13071f', 'Mike Laye', NULL, 'unknown', '2021-05-11', 'day', 'cityofnevadatx.org/Documents/Government/Agendas%20and%20Minutes/2021/Minutes/05%2011%2021%20Council%20SPECIAL.; cityofnevadatx.org/Documents/Government/Agendas%20and%20Minutes/2026/Minutes/2026.05.14%20CITY%20COUNCIL%20Q2%'),
  ('315220d2-a6b4-4b39-92c7-9127e501e96e', '988e1851-7b35-4bce-81ff-955412f8670b', 'f8e0b730-72f0-4ea5-82af-397a3da7fbdb', 'Paul Baker', NULL, 'unknown', '2025-06-03', 'day', 'cityofnevadatx.org/Documents/Government/Agendas%20and%20Minutes/2025/Minutes/2025.06.03%20CITY%20COUNCIL%20MEE; cityofnevadatx.org/Documents/Government/Agendas%20and%20Minutes/2025/Minutes/2025.06.03%20CITY%20COUNCIL%20MEE'),
  ('b25f5995-55a1-42b3-8633-d4d442425dae', '6c1dc476-507b-43a8-9061-bdaf9eafec58', '723d227d-fc84-4124-8c46-87aff3ade4c1', 'Clayton Laughter', NULL, 'unknown', '2023-05-16', 'day', 'cityofnevadatx.org/Documents/Government/Agendas%20and%20Minutes/2023/Minutes/051623-Minutes.pdf?t=202508121454; cityofnevadatx.org/Documents/Government/Agendas%20and%20Minutes/2025/Minutes/City%20Coouncil%20Meeting%20Minut'),
  ('7f672eac-dfa6-431b-815b-c28b8de2696e', '47a5349c-ea03-4fcf-8719-948c259a3753', '5c8ff32b-9966-4311-be27-27ae931d58dd', 'Donald Deering', NULL, 'unknown', '2025-03-04', 'day', 'cityofnevadatx.org/Documents/Government/Agendas%20and%20Minutes/2025/Minutes/CC%20Meeting%20Minutes%203.4.25%2; cityofnevadatx.org/Documents/Government/Agendas%20and%20Minutes/2025/Minutes/CC%20Meeting%20Minutes%203.4.25%2'),
  ('1b85f314-aafb-49fe-8e41-85dafdd77ad9', '1c178f04-87e5-4b27-9793-3afbff6e7ae5', 'a3c76bd2-f8bc-4436-8d9c-076c0398bc2f', 'Ryan Neal', NULL, 'unknown', '2018-05-01', 'month', 'co.grayson.tx.us/upload/page/0187/docs/2018_canvass_reports_1.pdf; cityofvanalstyne.us/api/public/mwjsPeople?tn=cityofvanalstyneus&et=l0AgPkSItNcvWdDLBwlf%2fg%3d%3d&pi=EMxrvQM%2'),
  ('cddbb0f8-7f51-4a2f-815e-da1cc712970a', 'a710f944-a299-4ffd-9c4f-b110474b0560', '2b342a08-b4b0-46c7-9092-c74fb9712ec7', 'Marla Butler', NULL, 'unknown', '2018-05-01', 'month', 'co.grayson.tx.us/upload/page/0187/docs/2018_canvass_reports_1.pdf; cityofvanalstyne.civicweb.net/document/5395'),
  ('c3dd7364-c195-4eec-ae09-5a49a3e55c96', 'c09ee8f2-1bd1-4ff9-92e9-f35a1de2735d', '472b0a63-6881-4ffd-8c03-d30170fd23c8', 'Dusty Williams', NULL, 'unknown', '2022-05-17', 'day', 'cityofvanalstyne.civicweb.net/document/5395; cityofvanalstyne.us/api/public/mwjsPeople?tn=cityofvanalstyneus&et=l0AgPkSItNcvWdDLBwlf%2fg%3d%3d&pi=EMxrvQM%2'),
  ('1e769bdc-b1c3-41a9-805a-9e72ab61733d', '84bd50df-a548-49b4-8c9e-19fcfa59ff90', '41ef8eeb-cc6f-40e1-a2d5-8128fb545760', 'Katrina Arsenault', NULL, 'unknown', '2019-01-01', 'year', 'cityofvanalstyne.us/api/public/mwjsPeople?tn=cityofvanalstyneus&et=l0AgPkSItNcvWdDLBwlf%2fg%3d%3d&pi=EMxrvQM%2'),
  ('36b21fe7-aba9-4e9b-a992-609b926b82a8', '4e7bc81e-1b24-4113-a839-3d87a2637df1', 'd3966bf5-408e-44fd-8075-f16b3f8af2a1', 'Jim Atchison', NULL, 'unknown', '2020-06-23', 'day', 'cityofvanalstyne.civicweb.net/portal/members.aspx?id=10'),
  ('05277b79-a9cc-4cc6-913a-0628f1e712c3', '34d011da-2352-4d91-b3f2-b3970ccbaefd', '05c8ecb4-972f-46bc-b3fb-fc57057d0e75', 'Patti Harrington', NULL, 'unknown', '2025-08-12', 'day', 'westontexas.com/upload/page/0044/docs/Minutes%20-%208.12.25%20-%20Corrected.pdf'),
  ('688a84b3-ddb1-47e8-b3c2-b7fd284684c4', 'bd1727af-4222-448a-839c-8fc79e8abdb9', 'cefab288-b916-434e-a5b3-6a2f8e903d53', 'Jeff Metzger', NULL, 'unknown', '2022-01-01', 'year', 'election.lab.ufl.edu/data-downloads/localelections/TX/Dallas-Fort%20Worth-Arlington%20MSA/Weston%2C%20City%20o; westontexas.com/upload/common/Minutes/2023%20Minutes/Minutes_2023-01-02_SCM.pdf'),
  ('701ecc14-646d-4609-b089-e1e338ce63fb', 'de080c23-2e85-4b08-b7f7-780bebcde9b8', '46a63173-c9f7-496a-b319-787df9bbf6cf', 'Mike Hill', NULL, 'unknown', '2020-11-10', 'day', 'westontexas.com/upload/common/Minutes/2020%20Minutes/Minutes%202020-11-10.pdf; westontexas.com/upload/common/Minutes/2020%20Minutes/Minutes%202020-11-10.pdf'),
  ('f205911b-a255-42c4-aaf7-0b3a6588c4a8', '96f91743-def6-436c-9537-a4b836c1b3eb', '199b453f-b01f-493a-b5a8-f5d02e79e1fc', 'Nikki Perez', '2022-12-01', 'month', '2022-12-19', 'day', 'myburbank.com/?p=118891; myburbank.com/?p=118891'),
  ('70e56076-e283-4e3e-88f0-9551ba6109f9', 'ea6f7109-6067-4a48-bbdf-2a8b9cffe05f', '72b4718d-603b-4d4e-84fb-43150c06d8f8', 'Tamala Takahashi', '2022-12-01', 'month', '2022-12-19', 'day', 'myburbank.com/?p=118891; myburbank.com/?p=118891'),
  ('0b17284a-a65f-4821-bf05-00476da671ea', '9db24324-3d82-4c2b-8404-078a53708447', '87c578c9-6f65-4377-a233-f1e976c876ea', 'Daniel Brotman', '2020-03-17', 'day', '2020-03-31', 'day', 'crescentavalleyweekly.com/?p=112758; crescentavalleyweekly.com/?p=112758'),
  ('c728231c-35fd-4a89-98a3-1d21ec0ffe78', 'a223d51d-7077-4d9d-98b0-bcfafabbbc71', 'b32a8869-6313-4dee-a568-5b710112333e', 'Vartan Gharpetian', '2024-04-05', 'day', '2024-04-16', 'day', 'crescentavalleyweekly.com/?p=138263; crescentavalleyweekly.com/?p=138263'),
  ('615de18c-2e85-4667-96c3-2b4c1527c31a', '84eebb94-9163-40ec-8cc2-1391a00e636e', '25885140-6f3c-41b1-a446-346adeb93ab8', 'Elen Asatryan', '2022-06-21', 'day', '2022-07-12', 'day', 'mirrorspectator.com/2022/07/17/final-glendale-june-2022-municipal-election-results-tallied/; crescentavalleyweekly.com/?p=127021'),
  ('b1c10c09-a6ba-4623-aae4-28a08ffca09c', '9b2e0e78-91b0-4e8a-882c-7660da792004', 'd7079c79-e1d7-4b42-a021-09352c9bf704', 'Ardy Kassakhian', '2020-03-17', 'day', '2020-03-31', 'day', 'crescentavalleyweekly.com/?p=112758; crescentavalleyweekly.com/?p=112758'),
  ('7ab2730c-01b3-4cd6-881f-98a1ce550b7f', '9f07a6d3-ecce-4105-be1d-23fb69d288c8', '9048f0d1-5f16-49a2-8fc2-599c0b596134', 'Rick Cole', '2024-12-10', 'day', '2024-12-09', 'day', 'ww2.cityofpasadena.net/2024%20Agendas/CC%20MINUTES/2024%2012%2009%20CC%20MIN.pdf; ww2.cityofpasadena.net/2024%20Agendas/CC%20MINUTES/2024%2012%2009%20CC%20MIN.pdf'),
  ('d770ebd4-9e51-487d-b79c-a50ab3265bb7', 'f75231e6-b6e4-4b1b-8ce5-d275c3f4bb7f', 'a80bfd66-1beb-42de-9c30-231f2ab96b52', 'Butch Twining', '2024-12-09', 'day', '2024-12-03', 'day', 'webapi.legistar.com/v1/huntingtonbeach/bodies/138/officerecords; webapi.legistar.com/v1/huntingtonbeach/events/3544/eventitems?AgendaNote=1&MinutesNote=1'),
  ('ab4bafe5-2b49-48ac-a57d-07e9751d3a1d', '86ceb1d5-b225-4a1b-9eb0-bb708532eea8', '01300579-fcbb-4cd4-95d5-618fa506e98d', 'Chad Williams', '2024-12-09', 'day', '2024-12-03', 'day', 'webapi.legistar.com/v1/huntingtonbeach/bodies/138/officerecords; webapi.legistar.com/v1/huntingtonbeach/events/3544/eventitems?AgendaNote=1&MinutesNote=1'),
  ('2c3cbe2e-860c-4ed4-8043-2d654ce60d26', '7dff1af1-993e-4d8f-8901-e4f96b93f11d', '13fe33f3-9173-4568-8841-20ef2aa4fafe', 'Andrew Gruel', '2025-03-20', 'day', '2025-03-18', 'day', 'webapi.legistar.com/v1/huntingtonbeach/events/3684/eventitems?AgendaNote=1&MinutesNote=1; webapi.legistar.com/v1/huntingtonbeach/events/3684/eventitems?AgendaNote=1&MinutesNote=1'),
  ('7f98d644-6af8-4ee5-a7e8-1a506eba1887', '01f9f586-aac2-4c17-8f1c-faf031f7de29', '5908da1f-d07a-4aef-a7a3-7b87f5394c09', 'Don Kennedy', '2024-12-09', 'day', '2024-12-03', 'day', 'webapi.legistar.com/v1/huntingtonbeach/bodies/138/officerecords; webapi.legistar.com/v1/huntingtonbeach/events/3544/eventitems?AgendaNote=1&MinutesNote=1'),
  ('a67a975e-9743-435b-a44c-1badb47866c3', 'e024113e-ab16-4af6-aa75-d6ce89690a19', 'ee617d8a-5a6c-4277-9014-dbfad943949f', 'Eric Ohlsen', '2022-12-09', 'day', '2022-12-21', 'day', 'palmdale.granicus.com/DocumentViewer.php?file=palmdale_0ea8b31ed6f7b544f5ca570c32f307c0.pdf&view=1; avpress.com/news/bettencourt-wins-draw-becomes-mayor/article_f1bed0dc-8271-11ed-90ae-6fd6163f46b1.html'),
  ('b8e92fa2-4d5e-432a-b547-0f3c6bcf94cc', '840c78ce-1a3e-4455-b987-9024b8af739e', '6a9c2691-4842-4a25-af48-97511facfbef', 'Vicente Sarmiento', '2023-01-01', 'year', '2023-01-02', 'day', 'board.oc.gov/about-board; fullertonobserver.com/2026/12/11/orange-county-who-won-in-2026-2/'),
  ('008f88fb-5835-46b7-816c-9e446767b0e2', '928e3dc2-a725-4fa9-bca4-aa08574dc5ff', '35647819-60ca-4def-ae00-1a4858c80fe2', 'Katrina Foley', '2023-01-01', 'year', '2023-01-03', 'day', 'board.oc.gov/about-board; board.oc.gov/about-board'),
  ('3962b268-7da8-43bf-a842-327b30d66f5a', 'af870d90-718a-4d0c-a267-8436e84720ba', '8f04b7b7-67b4-411f-9d8b-62f48b282629', 'Yi-An Huang', '2022-01-01', 'year', '2022-09-06', 'day', 'cambridgema.gov/news/2022/09/yianhuangtakesthehelmascambridgecitymanager; cambridgema.gov/departments/citycouncil/members'),
  ('3dc3ff6f-1311-493b-a9a8-f4628ea66cb1', 'c8e9d222-4ce0-49ec-9d9a-c4ab48f090da', '937de9c1-64ac-4ae5-bd14-d848f0c7e52e', 'David Shoemaker', '2024-03-01', 'month', '2024-03-19', 'day', 'wxxv25.com/ward-7-councilman-david-shoemaker-sworn-in-at-biloxi-city-hall/; biloxi.ms.us/departments/city-council/'),
  ('4cf710dc-ed92-4d0b-add9-932b2e9a820a', 'c7a0ecf6-b416-474b-9647-a25e404f4bc4', 'ab7cdd64-bad9-4a3a-8c62-7d0f293c72a3', 'Michael Schaeffer', '2024-05-01', 'month', '2024-05-14', 'day', 'publicrecords.cityofallen.org/WebLink/DocView.aspx?id=883191&dbid=0&repo=Allen; txdirectory.com/online/person/?id=67984&office=4091'),
  ('56070326-4c8a-441a-9628-faf0e7282c3f', '3b15d821-fc1e-4e7b-bda0-13a669a77a27', '00444222-8399-4965-9ff0-f61cb6950aa2', 'Tommy Baril', '2023-05-01', 'month', '2023-05-23', 'day', 'publicrecords.cityofallen.org/WebLink/DocView.aspx?id=758680&dbid=0&repo=Allen; cityofallen.org/business_detail_T4_R78.php'),
  ('307103c0-7233-4133-96ff-63e4032927e9', 'b0a9801c-7f9d-4d7b-99f5-09360cf69c08', 'c24c1264-449c-4797-8822-997207bbf784', 'Amy Gnadt', '2025-05-01', 'month', '2025-05-13', 'day', 'publicrecords.cityofallen.org/WebLink/DocView.aspx?id=1017942&dbid=0&repo=Allen; cityofallen.org/business_detail_T4_R83.php'),
  ('a01562f5-a20b-4e9f-a105-92c95fab8715', 'de037c5c-9c00-40c5-ade2-3d322b4a0349', 'f11945d0-f9f9-4fc0-bda0-d7458dc0062a', 'Bob Kehr', '2025-05-01', 'month', '2025-05-12', 'day', 'planotx.new.swagit.com/videos/342373; planotx.new.swagit.com/videos/342373'),
  ('712e365e-ab99-4350-851c-6143047d23a7', 'bc4a88d7-2f56-48fd-85db-fa1fd4f8547e', 'fa52956b-a7c5-4178-a421-18faadb4cd97', 'Rick Horne', '2023-05-01', 'month', '2023-05-16', 'day', 'dallasexpress.com/wp-content/uploads/2023/06/Agenda_2023_5_22_Meeting3409.pdf; dallasexpress.com/wp-content/uploads/2023/06/Agenda_2023_5_22_Meeting3409.pdf'),
  ('1fb8f0ef-6b21-411c-9f35-7e0b5af66dd5', '127b8e69-3900-438c-8361-2cfe24b6c6cf', '2c41543d-af0d-476a-b065-53beba5b2a21', 'Chris Krupa Downs', '2025-05-01', 'month', '2025-05-12', 'day', 'planotx.new.swagit.com/videos/342373; planotx.new.swagit.com/videos/342373'),
  ('06c6d9e0-b102-41c1-9360-65a05f402174', 'ecef0481-27c7-4955-b822-83d64c7ef63f', '28d18e6b-d6bc-4ad6-a5d6-6e914f879892', 'Steve Lavine', '2025-05-01', 'month', '2025-05-12', 'day', 'planotx.new.swagit.com/videos/342373; planotx.new.swagit.com/videos/342373'),
  ('3d0439b1-84a4-4808-be15-a10f8cb5a319', '5de5cc59-9cbc-4b09-b7a4-88a45d1b1b7f', 'd22f0c2e-ca61-4097-a07a-fe94458d6d92', 'Vidal Quintanilla', '2025-05-01', 'month', '2025-05-12', 'day', 'planotx.new.swagit.com/videos/342373; planotx.new.swagit.com/videos/342373'),
  ('2982cf86-d7ea-4da9-9c69-228a9af2f4d9', 'e9b9877d-c4dc-482e-b52a-cd015a4a6850', '8d641a11-2982-42cb-a9f8-3a7d84fd6117', 'Amir Omar', '2025-05-01', 'month', '2025-05-12', 'day', 'communityimpact.com/dallas-fort-worth/richardson/election/2025/05/13/richardson-city-council-canvas-election-r; richardsontx.new.swagit.com/videos/342422'),
  ('e7485bc9-e209-4694-a8fc-758b58c897e2', 'da010ea4-257d-4582-98cb-ee90063aa31d', 'c85cddb9-add9-4078-88d1-6ebf03d6616a', 'Ann Anderson', '2026-02-01', 'month', '2026-03-03', 'day', 'friscotexas.gov/m/newsflash/Home/Detail/2592; starlocalmedia.com/friscoenterprise/news/frisco-bids-farewell-to-john-keating-swears-in-ann-anderson/article_e'),
  ('0243c6d9-dc3d-4e26-8167-e6ad5c336b06', 'c11bf372-8190-4b45-b80a-cbd0fb2ba401', '4c573a49-4274-4b00-986e-3a7c062b11e4', 'Burt Thakur', '2025-01-01', 'year', '2025-07-01', 'day', 'starlocalmedia.com/friscoenterprise/news/burt-thakur-jared-elad-sworn-into-frisco-city-council/article_9159f8d; friscotexas.gov/1969/Burt-Thakur-Place-2'),
  ('85ae7c52-e119-40cd-9738-7f8b1e1b3d72', '5d8acfc7-5643-418b-a474-3d87898f4e17', '85d3b0aa-4b23-4061-b31e-394309d4f295', 'Jared Elad', '2025-06-01', 'month', '2025-07-01', 'day', 'starlocalmedia.com/friscoenterprise/news/burt-thakur-jared-elad-sworn-into-frisco-city-council/article_9159f8d; friscotexas.gov/1970/Jared-Elad-Place-4'),
  ('8f89f8bb-b2d6-4887-a7af-de437a990b9c', 'ddcb2d35-0f94-4956-ab65-ae56a900ac11', '1e151a77-fe72-4025-a5b0-fb0b272c3c47', 'Brittany Colberg', '2026-05-01', 'month', '2026-05-19', 'day', 'communityimpact.com/dallas-fort-worth/frisco/government/2026/05/21/colberg-rummel-sworn-in-as-frisco-city-coun; friscotexas.gov/2049/Brittany-Colberg-Place-6'),
  ('6b82581b-b806-44fe-b692-ccf7bf99ceb6', 'c723b079-c7db-4376-b8d3-72ac896fefe2', '091ec5bd-36d5-41c3-b0aa-06bfa17ca14c', 'Derrick Conley', '2024-05-01', 'month', '2024-05-23', 'day', 'longviewtexas.gov/AgendaCenter/ViewFile/Minutes/_05232024-1872; longviewtexas.gov/2201/District-1---Derrick-Conley'),
  ('3d0371e0-dece-4108-b5cb-888f4b019a42', 'd55159ff-7c27-4313-b464-722f653fd7b7', '3f0d755e-3f6f-40ed-9a64-f12b1c9eacb1', 'Shannon Moore', '2024-05-01', 'month', '2024-05-23', 'day', 'longviewtexas.gov/AgendaCenter/ViewFile/Minutes/_05232024-1872; longviewtexas.gov/2203/District-2---Shannon-Moore'),
  ('a9f9901c-7c28-4830-bea3-f674762472ce', 'feb872f2-cd11-42bc-8a83-22e12dbc6207', '2b172f0a-2283-4c0c-9c00-99688bc3298d', 'Jody Berryhill', '2025-05-01', 'month', '2025-05-22', 'day', 'longviewtexas.gov/AgendaCenter/ViewFile/Minutes/_05222025-2061; longviewtexas.gov/2206/District-5---Jody-Berryhill'),
  ('5bcb111f-39fd-4f71-9cf7-c6d25aa42230', '2baab241-b3c5-48e9-b9a6-fd29b7b77beb', '2a21c732-49f5-4e96-9a89-ddb804b9df2b', 'Sidney Allen', '2025-05-01', 'month', '2025-05-22', 'day', 'longviewtexas.gov/AgendaCenter/ViewFile/Minutes/_05222025-2061; longviewtexas.gov/2207/District-6---Sidney-Allen'),
  ('c36d64f2-7d20-43eb-a42d-9cb16c0c5cbd', '5e24851a-2f6f-4c2a-ba41-20b5c1dca1d0', '99f1e825-5ddf-49e7-a404-e6171099a5a8', 'Kristen Ishihara', '2024-05-01', 'month', '2024-05-23', 'day', 'longviewtexas.gov/AgendaCenter/ViewFile/Minutes/_05232024-1872; longviewtexas.gov/Mayor'),
  ('36f80689-7cea-4e71-8466-7b12aabc859c', 'c3e2d7a6-8096-4e91-9ee0-3cca445af72e', '96bb4cd9-0182-4ea1-bd4d-4b37902f1a21', 'Ernest Lynch', '2025-06-01', 'month', '2025-06-17', 'day', 'communityimpact.com/dallas-fort-worth/mckinney/election/2025/06/18/bill-cox-ernest-lynch-sworn-into-mckinney-c; tx3dnews.com/mckinney-mayor-cox-lynch-swearing-in-2025'),
  ('e810df94-d368-451a-9e40-1e0cc0cf3ba1', '09dbafc2-9252-40e4-9a1c-afda5b069f2e', '44ceed14-5c55-4f74-af36-34e5deea7471', 'Michael Jones', '2023-05-01', 'month', '2023-05-16', 'day', 'communityimpact.com/mckinney/city-county/qa-get-to-know-michael-jones-new-mckinney-city-council-member/; communityimpact.com/mckinney/government/mckinney-city-council-calls-may-2027-special-election-for-recall/'),
  ('23908592-8071-4c4d-8bca-0800995f3951', '27578980-2e6c-4639-879a-70b510566d0f', 'bbc8b5a1-832b-4298-8538-e8485efcf71b', 'Patrick Cloutier', '2023-05-01', 'month', '2023-05-16', 'day', 'communityimpact.com/mckinney/government/mckinney-city-council-calls-may-2027-special-election-for-recall/; mckinneytx.new.swagit.com/videos/230316/transcript'),
  ('8d4fccad-f10e-4fb7-b778-5ebc2d29b84d', '1c31b159-d4c1-4756-ba81-a247dbf0af8f', '5d336d2a-1107-47a9-9f21-d28106504f3d', 'Bill Cox', '2025-06-01', 'month', '2025-06-17', 'day', 'communityimpact.com/dallas-fort-worth/mckinney/election/2025/06/18/bill-cox-ernest-lynch-sworn-into-mckinney-c; tx3dnews.com/mckinney-mayor-cox-lynch-swearing-in-2025'),
  ('cd6919fe-2792-433e-8a3e-44f56878b89e', 'bb9bed2f-cf0c-4997-9676-e5314ee1d7e0', '3037dd4c-527a-4cce-a502-921060216d9b', 'Debbie Ison', '2026-05-01', 'month', '2026-05-19', 'day', 'murphymonitor.com/2026/05/28/new-councilmembers-sworn-in-for-3-year-terms/; murphymonitor.com/2026/05/07/council-changes-coming-to-city-hall/'),
  ('d7109e9a-8147-4935-a160-7e2af7b2b2b9', '4220560f-5c74-4c92-9a35-e2a7cecb69da', 'a5129017-dea4-41d3-b73c-4f7c8eb59132', 'Kevin Kelley', '2026-05-01', 'month', '2026-05-19', 'day', 'murphymonitor.com/2026/05/28/new-councilmembers-sworn-in-for-3-year-terms/; murphymonitor.com/2026/05/07/council-changes-coming-to-city-hall/'),
  ('b013077b-e63c-4d07-8f06-7982cd9777e4', 'c84d87b3-aa64-4f73-aed8-2eb5f113a016', '1558a180-dbce-4739-bd0c-65edfbbc1465', 'Jessica Walden', '2026-05-01', 'month', '2026-05-26', 'day', 'publicdocs.annatexas.gov/WebLink/DocView.aspx?id=113019&dbid=0&repo=CityofAnna; annatexas.gov/319'),
  ('c8eb1b2f-5f32-4b35-b4e8-e5443dd934f3', 'd9710a3e-4679-44a5-8bfe-ddbb7b376ab5', '389e25c2-5a8d-40a7-9168-69e371eafb01', 'Pete Cain', '2024-05-01', 'month', '2024-05-28', 'day', 'publicdocs.annatexas.gov/WebLink/DocView.aspx?id=91374&dbid=0&repo=CityofAnna; annatexas.gov/319'),
  ('1b027ad1-3452-4fac-9298-eacc7183fa81', '780b7f22-755a-4a92-8bd3-78978edbc564', 'a25bc35b-de31-478b-af56-4ce6a024a6a5', 'Eddie Cawlfield', '2024-05-01', 'month', '2024-05-14', 'day', 'celinatx.api.civicclerk.com/v1/Meetings/GetMeetingFileStream(fileId=1791,plainText=false); communityimpact.com/prosper-celina/government/meet-eddie-cawlfield-celinas-new-council-member/'),
  ('98ca5ec3-7f1a-42c4-8a02-56d32b68ceb4', '91128e4f-94f6-4119-8087-4449ee16964a', '515429c0-8d3d-4d05-843a-a5fcb5af1242', 'Shea Scott', '2026-05-01', 'month', '2026-05-12', 'day', 'celinatx.api.civicclerk.com/v1/Meetings/GetMeetingFileStream(fileId=4477,plainText=false); communityimpact.com/prosper-celina/election/fewer-than-2000-cast-votes-in-celina-local-election-in-may/'),
  ('09ece103-8350-4e35-861b-118c2b02d985', '2e8dc841-f8ea-42f0-b6a4-08e9c779a20e', '866fa729-d3b0-40d6-ba79-fc422514260a', 'Shane Lambert', '2026-05-01', 'month', '2026-05-12', 'day', 'celinatx.api.civicclerk.com/v1/Meetings/GetMeetingFileStream(fileId=4477,plainText=false); communityimpact.com/dallas-fort-worth/prosper-celina/election/2026/05/02/final-scott-lambert-win-respective-ce'),
  ('f3264377-124c-440d-b650-c67db1e2f2e9', 'cb9d6924-77d1-49c9-ab3d-778b0201e623', '75bc3305-27d4-4011-8613-d074ce9a94f1', 'Ryan Tubbs', '2023-05-01', 'month', '2023-05-16', 'day', 'celinatx.api.civicclerk.com/v1/Meetings/GetMeetingFileStream(fileId=1858,plainText=false); collincountytx.gov/docs/default-source/elections/results-archive/may-2-2026---joint-election---summary-report-'),
  ('5812dfc0-b917-4822-8309-e1f4caa29203', '3e377dbe-2c37-41ed-a65d-664de75318ae', '2ed6df64-5bd8-45ef-a951-90be7227abb1', 'Preston Taylor', '2024-05-01', 'month', '2024-05-14', 'day', 'cityofmelissa.com/AgendaCenter/ViewFile/Minutes/_05142024-353; cityofmelissa.com/202/City-Council'),
  ('2b5e76a8-4152-4f97-a918-a18c99ddf478', '48500428-3421-4298-b618-613696ca644c', '0b04d288-8298-47f1-9294-506e552753e3', 'Doug Charles', '2026-05-01', 'month', '2026-05-12', 'day', 'mccmeetings.blob.core.usgovcloudapi.net/prospertx-pubu/MEET-Minutes-ad0c3372c32c4ceeacef3ebd0621cdd9.pdf'),
  ('85447790-30ab-4ff4-88d8-1c13517c1f77', '254acced-9f14-4d55-bf13-18697a7c2f86', '8a1649ac-df2d-403f-9b0c-6c717e50b548', 'Muhanad "G" Hijazen', '2026-05-01', 'month', '2026-05-12', 'day', 'lowrycrossingtexas.org/CC%20Minutes%205%2012%2026.pdf?t=202607081700110; lowrycrossingtexas.org/operations/city_council.php'),
  ('267d1f51-56e3-41cc-9a5e-176f1f340992', '72b80f6a-82b3-4872-a10f-e95e2cd3f90f', '2b1b1b7b-f0ee-4cf3-9736-3dadddde2178', 'John Hubbard', '2025-01-01', 'year', '2025-05-06', 'day', 'fairviewtx.api.civicclerk.com/v1/Meetings/GetMeetingFileStream(fileId=1894,plainText=false); fairviewtexas.org/government/mayor-town-council/'),
  ('c682ec86-1fff-4944-ad7b-57673040b4d0', '008565fa-5704-4bba-aaf6-a5d94ee3a875', 'ecfc7c52-50c1-4287-992d-00dd90181fb1', 'Kristen Bewley', '2026-06-01', 'month', '2026-05-11', 'day', 'stpaultexas.us/Minutes_5.11.26_Approved.pdf?t=202606101025140; stpaultexas.us/Minutes_5.11.26_Approved.pdf?t=202606101025140'),
  ('d7210d6b-f970-4b73-b6d9-d6a49f0a3d3b', '8dd71c1c-dea7-4fd9-bc52-39d4002ff537', '0d628a2b-21c5-459e-99bf-a5107ba4047b', 'J.T. Trevino', '2026-06-01', 'month', '2026-05-11', 'day', 'stpaultexas.us/Minutes_5.11.26_Approved.pdf?t=202606101025140; stpaultexas.us/Minutes_5.11.26_Approved.pdf?t=202606101025140'),
  ('00590b6f-f920-48d1-9532-43458c787fe5', '4ad7d4e3-c0d2-4b7a-bc32-a8b3f41551a0', 'a293520c-9781-4885-8445-08f6dc434940', 'Jonathan Underhill', '2026-05-01', 'month', '2026-05-21', 'day', 'lucastx.api.civicclerk.com/v1/Meetings/GetMeetingFileStream(fileId=5304,plainText=false); lucastexas.us/164/City-Council'),
  ('92bbf35f-adab-4625-9675-87588f820c0e', 'ada1526e-32a3-47b2-9535-c4988e8db633', '9ac3b20f-7f9e-4f0b-91a4-5fdbef5828ba', 'Chris Bierman', '2024-05-01', 'month', '2024-05-16', 'day', 'lucastx.api.civicclerk.com/v1/Meetings/GetMeetingFileStream(fileId=2699,plainText=false); lucastexas.us/164/City-Council'),
  ('d05cb87c-d0f2-47ac-9296-674bf0d6d0ab', '72c0de8c-38b0-4470-a0d0-9d7a71986be0', '80514421-c374-4861-860b-227619dabc3c', 'Neil Peterson', '2024-05-01', 'month', '2024-05-16', 'day', 'lucastx.api.civicclerk.com/v1/Meetings/GetMeetingFileStream(fileId=2699,plainText=false); lucastx.api.civicclerk.com/v1/Meetings/GetMeetingFileStream(fileId=2422,plainText=false)'),
  ('fefff28e-d958-4ddd-b783-45bb914d60e9', '0ea8bc33-1629-41b4-8ae9-da74c3e2b44c', '34daff38-4c34-4190-8dbd-c730cbda9856', 'Dusty Kuykendall', '2024-05-01', 'month', '2024-05-16', 'day', 'lucastx.api.civicclerk.com/v1/Meetings/GetMeetingFileStream(fileId=2699,plainText=false); lucastx.api.civicclerk.com/v1/Meetings/GetMeetingFileStream(fileId=2533,plainText=false)'),
  ('40b4f6c8-42aa-4d65-ac30-61baa6419f58', 'eb6c2d0f-ea9f-420c-81bb-eb3d6287214d', '626369de-e3db-412a-8a4b-1185775f07fd', 'Russell Chandler', '2024-10-01', 'month', '2024-10-21', 'day', 'farmersvilletimes.com/2024/10/24/council-hears-trail-annexation-concerns-at-meeting/; farmersvilletimes.com/2025/06/12/council-seats-filled-through-appointments-election/'),
  ('3fd884e3-c8eb-41e3-87b1-37c6c4fb067c', 'eab3bbe2-4103-49a2-a0bf-d45acc9d54e0', 'bdbc839d-9be9-46fc-97d8-f9fc205f9626', 'Tonya Fox', '2025-01-01', 'year', '2025-03-17', 'day', 'farmersvilletx.com/media/7401; farmersvilletx.com/media/8401'),
  ('686b1f24-6df9-46d2-83f5-7b5a9ff1eac0', 'e7f04a34-b8e7-4978-87d6-60ece59ced92', '0c591e33-5f0b-43e9-89d3-a18d4bbf1557', 'Craig Overstreet', '2024-05-01', 'month', '2024-05-14', 'day', 'farmersvilletimes.com/2024/05/23/new-city-leadership-installed-at-council-meeting/; farmersvilletx.com/media/4481'),
  ('1f9d9d3c-75f3-4b5e-8b76-2cc5241505ed', 'f3eb38f1-a044-4c75-82c8-80750f40543e', '83019843-5a3b-4b97-a47b-c33839238014', 'Jason Turney', '2024-05-01', 'month', '2021-11-08', 'day', 'cityofjosephinetx.com/pdf/Agendas_Minutes/Minutes---November-8--2021-Regular-Meeting-and-Public-Hearing.pdf; collincountytx.gov/docs/default-source/elections/election-results/november-3-2026---general-and-special-electi'),
  ('fb7c96e9-6d05-4e7c-b033-d43adcfa425b', 'c41886b8-f4ad-4f06-a579-5140c8951c91', 'b6f17064-858c-4214-b1f5-41e46c4d4141', 'Amanda Wilson', '2025-01-01', 'year', '2025-05-06', 'day', 'cityofnevadatx.org/Documents/Government/Agendas%20and%20Minutes/2025/Minutes/City%20Coouncil%20Meeting%20Minut'),
  ('5b126c08-7bc4-408b-b989-8ad76e9ca710', '51c0d0db-b3e6-4e71-960e-4809ad680e25', '321dabae-36e0-4083-80e9-aec6a55b8c6a', 'Derrick Little', '2025-01-01', 'year', '2025-05-06', 'day', 'cityofnevadatx.org/Documents/Government/Agendas%20and%20Minutes/2025/Minutes/City%20Coouncil%20Meeting%20Minut'),
  ('93c204ca-9a24-4027-8952-811ca792a088', 'bf89cead-3e7b-4f03-b5be-040c45aa7d07', 'a928c8ff-5c4d-4e91-8ed3-1008ecfb2d97', 'Marla Johnston', '2024-11-01', 'month', '2024-11-12', 'day', 'westontexas.com/upload/common/Minutes/2024%20Minutes/Minutes%20-%202024-11-12%20-%20Regular%20Council%20Meetin; westontexas.com/upload/common/Minutes/2024%20Minutes/Minutes%20-%202024-11-12%20-%20Regular%20Council%20Meetin');

CREATE TEMP TABLE ca_0832_early (office_id uuid, politician_id uuid, term_id uuid, full_name text, cur_start date, cur_precision text,
  first_start date, first_precision text, how_started text, evidence text) ON COMMIT DROP;
INSERT INTO ca_0832_early VALUES
  ('417eab95-63d3-4c6e-8528-70b43dce1f8f', 'c09bed40-e329-45a5-a5f1-5293e038cc66', '542f68e7-3698-44af-a7bf-095153d434ed', 'Donald P. Wagner', '2025-01-01', 'year', '2019-03-27', 'day', 'elected', 'board.oc.gov/about-board; board.oc.gov/about-board');

CREATE TEMP TABLE ca_0832_turn (office_id uuid, old_term_id uuid, old_pid uuid, old_name text, last_day date, how_ended text, new_pid uuid,
  new_name text, first_name text, last_name text, is_new boolean, start_date date, start_precision text, how_started text, start_src text) ON COMMIT DROP;
INSERT INTO ca_0832_turn VALUES
  ('70e56076-e283-4e3e-88f0-9551ba6109f9', '72b4718d-603b-4d4e-84fb-43150c06d8f8', 'ea6f7109-6067-4a48-bbdf-2a8b9cffe05f', 'Tamala Takahashi', '2026-12-13', 'term_expired', 'a11eeab0-7de2-4358-b7e9-a26fe686ca42', 'Mike Van Gorder', 'Mike', 'Van Gorder', false, '2026-12-14', 'day', 'elected', 'sworn in 2026-12-14 (burbankca.gov newsroom, council reorganization, archived 2026-12-16)'),
  ('9969febe-0fe8-4a66-af5e-49eea7367390', 'dfa0f189-f4ce-4275-b627-d4b443430684', 'f933bd87-d397-4ef1-873b-57559b629000', 'Zizette Mullins', '2026-12-13', 'term_expired', 'f2ad45d6-3fc4-4fa9-9809-14812e0f569b', 'Nolan Southerland', 'Nolan', 'Southerland', false, '2026-12-14', 'day', 'elected', 'sworn in 2026-12-14 (burbankca.gov newsroom, council reorganization, archived 2026-12-16)'),
  ('d1af66bf-9f79-4478-a913-a35014977eca', '8ad74f82-d858-4169-a77e-a0a899b02c90', 'a5595064-ce36-4b12-8eca-a2d796759d53', 'Gracey Van Der Mark', '2026-11-30', 'term_expired', '76194e34-e14f-5638-9724-c2d4a4f2fde5', 'Ben Davis', 'Ben', 'Davis', true, '2026-12-01', 'day', 'elected', 'council member from 2026-12-01 (webapi.legistar.com/v1/huntingtonbeach, body 138); sworn in with McKeon, Burns and Gruel (patch.com, Huntington Beach has new mayor)'),
  ('b438c2a6-c425-492d-8ae1-139eccb5d476', 'fbce97a3-7ae5-4a94-9625-e7b1ebb69ab8', 'e8c863a7-d116-480e-a81f-47d26f45e264', 'Dan Barrios', '2026-09-27', 'resigned', '1b955561-04b2-5cc2-8106-fbd0727fbd3f', 'Daniel Burdette', 'Daniel', 'Burdette', true, '2026-09-28', 'day', 'appointed', 'appointed and sworn in 2026-09-28 for the term to May 2027 (richardsontoday.com/daniel-burdette-sworn-in-as-new-place-3-councilmember/); Barrios sat until that meeting'),
  ('407d2503-9b3c-49e7-9d58-e9fdcaf59738', '8e558152-ff59-4cec-942c-9deb7a661d62', 'e8df1e64-e5c3-4417-bccd-fb176be11f39', 'Mike Shepard', '2026-11-16', 'defeated', '54ef347c-3778-5ab0-a263-f5b8979e0a14', 'Sean Harrison', 'Sean', 'Harrison', true, '2026-11-17', 'day', 'elected', 'sworn in 2026-11-17 (lavontx.gov, council minutes 2026-11-17)'),
  ('fa199d5e-6670-4142-ba8d-15221978dc18', 'fa46e928-703f-4b51-93b9-ee1bfa128f8f', 'd53f9122-face-4b22-a5b1-66ca6dc49997', 'Travis Jacob', '2026-11-16', 'term_expired', '6d64b2ae-a9c8-53a1-8363-7176016e75e2', 'James Wallington', 'James', 'Wallington', true, '2026-11-17', 'day', 'elected', 'sworn in 2026-11-17 (lavontx.gov, council minutes 2026-11-17)'),
  ('6c523b1b-9af8-413f-8fbd-134e0ae98b6e', '7e467a97-4f38-4e4b-b257-1cd3d7acef4b', '0997e0f6-24ed-4d7e-964a-bd1069479352', 'Lindsey Hedge', '2026-11-16', 'defeated', '64decfa7-d6ce-598e-b00f-a720c5b26b0c', 'Sheila Jolivette', 'Sheila', 'Jolivette', true, '2026-11-17', 'day', 'elected', 'sworn in 2026-11-17 (lavontx.gov, council minutes 2026-11-17)'),
  ('688a84b3-ddb1-47e8-b3c2-b7fd284684c4', 'cefab288-b916-434e-a5b3-6a2f8e903d53', 'bd1727af-4222-448a-839c-8fc79e8abdb9', 'Jeff Metzger', '2026-11-16', 'term_expired', 'cdbb246b-6fc6-5f1e-bf94-f9e71360743b', 'Tanner Bragg', 'Tanner', 'Bragg', true, '2026-11-17', 'day', 'elected', 'sworn in 2026-11-17 (westontexas.com, council minutes 2026-11-17); Weston elects aldermen at large, our place numbers are only labels'),
  ('701ecc14-646d-4609-b089-e1e338ce63fb', '46a63173-c9f7-496a-b319-787df9bbf6cf', 'de080c23-2e85-4b08-b7f7-780bebcde9b8', 'Mike Hill', '2026-11-16', 'defeated', 'dc513584-04dc-5d1e-ab09-07bcafba406c', 'John McManus', 'John', 'McManus', true, '2026-11-17', 'day', 'elected', 'sworn in 2026-11-17 (westontexas.com, council minutes 2026-11-17); Weston elects aldermen at large, our place numbers are only labels'),
  ('2577126a-7112-4492-b194-ce47ab4cff09', '4ff8fbad-dae7-4667-8809-fbc932f03b4b', 'e84f56af-ad73-4bec-8e4c-efccb8854cb1', 'Scott Pitchure', '2026-11-16', 'term_expired', '3fbd9542-07fe-5c5d-a0de-edf7cafed52c', 'Derek Stephens', 'Derek', 'Stephens', true, '2026-11-17', 'year', 'elected', 'Ward 1, elected 2026-11-03, canvassed 2026-11-17, on the city council page (lowrycrossingtexas.org/operations/city_council.php, read 2026-12-28); oath day not found, so year precision from the canvass day'),
  ('374b1efc-d769-4d2e-967e-14e3347b8dca', 'c19befb2-1589-43e4-b353-c22f86f12f34', '38bb0d46-b34d-48f3-b7d3-797b19a379ae', 'Agur Rios', '2026-11-16', 'term_expired', '5dce0428-f23d-5832-a08e-e67b4310b442', 'Cynthia Sandlin', 'Cynthia', 'Sandlin', true, '2026-11-17', 'year', 'elected', 'Ward 2, elected 2026-11-03, canvassed 2026-11-17, on the city council page (lowrycrossingtexas.org/operations/city_council.php, read 2026-12-28); oath day not found, so year precision from the canvass day'),
  ('e4869893-4517-4713-b9e3-67acf81715af', '9a45ca9b-01ef-4b97-acc0-f7e8e5cb6b09', 'dceb965b-63c6-47cb-ba59-f25ff91b05b5', 'Ollie Simpson', '2026-11-16', 'defeated', '34fd30dc-1298-590a-a2c9-b0f1a755e7b8', 'Donna Outland', 'Donna', 'Outland', true, '2026-11-17', 'year', 'elected', 'Ward 4, elected 2026-11-03, canvassed 2026-11-17, on the city council page (lowrycrossingtexas.org/operations/city_council.php, read 2026-12-28); oath day not found, so year precision from the canvass day'),
  ('3f79b64b-e96a-42ef-bc50-2c29bbd0a16a', '171c5f13-e8e9-455f-92b0-4e66e954540e', '215618d2-17ac-4946-a511-c0e9a95164b6', 'Alex Esquivel', '2026-11-03', 'defeated', '393027b8-0d17-54d7-bffc-85ea0d498da4', 'John Caserotti', 'John', 'Caserotti', true, '2026-11-04', 'month', 'elected', 'Place 3, elected 2026-11-03 (Collin County final official results); oath day not found, so month precision from the day after the election; the state directory gives 11-2026'),
  ('dd8b9f0c-c290-4caf-8512-5a5820982b48', '1d3c07ce-abfc-48b2-aca9-637f6807863e', 'b48179c3-8e73-47a8-9e05-f9a8a24d4ab7', 'Gary Chappell', '2026-11-03', 'term_expired', 'c94b9047-2a6e-55c8-9bb0-306d1ea19509', 'Lloyd D. Brown', 'Lloyd', 'Brown', true, '2026-11-04', 'month', 'elected', 'Place 5, elected 2026-11-03 (Collin County final official results); oath day not found, so month precision from the day after the election; the state directory gives 11-2026'),
  ('1f9d9d3c-75f3-4b5e-8b76-2cc5241505ed', '83019843-5a3b-4b97-a47b-c33839238014', 'f3eb38f1-a044-4c75-82c8-80750f40543e', 'Jason Turney', '2026-11-03', 'term_expired', 'b48179c3-8e73-47a8-9e05-f9a8a24d4ab7', 'Gary Chappell', 'Gary', 'Chappell', false, '2026-11-04', 'month', 'elected', 'Mayor, elected 2026-11-03 (Collin County final official results); oath day not found, so month precision from the day after the election; the state directory gives 11-2026');

CREATE TEMP TABLE ca_0832_titles (office_id uuid, old_title text, new_title text) ON COMMIT DROP;
INSERT INTO ca_0832_titles VALUES
  ('70e56076-e283-4e3e-88f0-9551ba6109f9', 'Mayor', 'Council Member'),
  ('9969febe-0fe8-4a66-af5e-49eea7367390', 'Vice Mayor', 'Council Member'),
  ('1294961c-40db-47ed-8caf-9a721073d902', 'Council Member', 'Council Member (Mayor)'),
  ('f205911b-a255-42c4-aaf7-0b3a6588c4a8', 'Council Member', 'Council Member (Vice Mayor)');

CREATE TEMP TABLE ca_0832_people ON COMMIT DROP AS
SELECT politician_id FROM ca_0832_starts UNION SELECT politician_id FROM ca_0832_early
UNION SELECT old_pid FROM ca_0832_turn UNION SELECT new_pid FROM ca_0832_turn;

-- P1: every row is the one the plan was built on.
DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM ca_0832_starts pl
    JOIN essentials.office_terms t ON t.id = pl.term_id AND t.office_id = pl.office_id AND t.politician_id = pl.politician_id
         AND t.term_start IS NOT DISTINCT FROM pl.old_start AND t.start_precision = pl.old_precision AND t.term_end IS NULL
    JOIN essentials.politicians p ON p.id = pl.politician_id AND p.full_name = pl.full_name;
  IF n <> 162 THEN RAISE EXCEPTION 'CA_0832 P1: % of 162 starts are as planned', n; END IF;
  SELECT count(*) INTO n FROM ca_0832_early pl
    JOIN essentials.office_terms t ON t.id = pl.term_id AND t.office_id = pl.office_id AND t.politician_id = pl.politician_id
         AND t.term_start = pl.cur_start AND t.start_precision = pl.cur_precision AND t.term_end IS NULL
    JOIN essentials.politicians p ON p.id = pl.politician_id AND p.full_name = pl.full_name
   WHERE NOT EXISTS (SELECT 1 FROM essentials.office_terms e WHERE e.office_id = pl.office_id AND e.id <> pl.term_id);
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0832 P1: % of 1 earlier-service seats are as planned', n; END IF;
  SELECT count(*) INTO n FROM ca_0832_turn pl
    JOIN essentials.offices o ON o.id = pl.office_id AND NOT o.is_vacant AND o.vacant_since IS NULL
    JOIN essentials.office_terms t ON t.id = pl.old_term_id AND t.office_id = pl.office_id AND t.politician_id = pl.old_pid AND t.term_end IS NULL
    JOIN essentials.politicians p ON p.id = pl.old_pid AND p.full_name = pl.old_name
    LEFT JOIN essentials.politicians np ON np.id = pl.new_pid
   WHERE (pl.is_new AND np.id IS NULL) OR (NOT pl.is_new AND np.full_name = pl.new_name);
  IF n <> 15 THEN RAISE EXCEPTION 'CA_0832 P1: % of 15 seats are held as the header records', n; END IF;
  SELECT count(*) INTO n FROM ca_0832_titles x JOIN essentials.offices o ON o.id = x.office_id AND o.title = x.old_title;
  IF n <> 4 THEN RAISE EXCEPTION 'CA_0832 P1: % of 4 Burbank titles are as the header records', n; END IF;
END $$;

INSERT INTO essentials.politicians (id, full_name, first_name, last_name, is_active, source)
SELECT new_pid, new_name, first_name, last_name, true, start_src || ' (CA_0832)' FROM ca_0832_turn WHERE is_new AND new_name <> 'Ben Davis';
-- Two different people: the Huntington Beach council member and the Minnesota state representative of the same name.
SET LOCAL essentials.allow_duplicate_name = 'on';
INSERT INTO essentials.politicians (id, full_name, first_name, last_name, is_active, source)
SELECT new_pid, new_name, first_name, last_name, true, start_src || ' (CA_0832)' FROM ca_0832_turn WHERE new_name = 'Ben Davis';
SET LOCAL essentials.allow_duplicate_name = 'off';

-- @incumbency-decision: gated — dates starts, adds past service, moves 15 seats and clears 10 newcomers' incumbent marks; the guard compares every race row of all these people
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
   AND rc.politician_id IN (SELECT politician_id FROM ca_0832_people);


UPDATE essentials.office_terms t
   SET term_start = pl.new_start, start_precision = pl.new_precision,
       source = t.source || ' | CA_0832: start was ' || coalesce(pl.old_start::text || ' (' || pl.old_precision || ')', 'NULL') || '; ' || pl.evidence
  FROM ca_0832_starts pl WHERE t.id = pl.term_id;

DO $$
DECLARE n int;
BEGIN
  UPDATE essentials.office_terms SET term_start = '2022-12-21', source = source || ' | CA_0832: start was 2022-12-09 (day); sworn in 2022-12-21 (palmdale.granicus.com council minutes 2022-12-21)'
   WHERE id = '9f61b1fe-b0bc-44de-acd1-26443d96e727' AND term_start = '2022-12-09' AND term_end = '2026-11-30';
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0832: the Alarcón term is not as the header records'; END IF;
END $$;

INSERT INTO essentials.office_terms (office_id, politician_id, term_start, term_end, start_precision, how_started, how_ended, source)
SELECT office_id, politician_id, first_start, cur_start - 1, first_precision, how_started, 'term_expired', 'CA_0832: ' || evidence FROM ca_0832_early;

UPDATE essentials.office_terms t
   SET term_end = pl.last_day, how_ended = pl.how_ended, source = t.source || ' | CA_0832: succeeded by ' || pl.new_name || ', ' || pl.start_src
  FROM ca_0832_turn pl WHERE t.id = pl.old_term_id;

SELECT essentials.seat_officeholder(pl.office_id, pl.new_pid, pl.start_date, 'CA_0832: ' || pl.start_src, pl.how_started, pl.start_precision)
  FROM ca_0832_turn pl;

UPDATE essentials.offices o SET title = x.new_title FROM ca_0832_titles x WHERE o.id = x.office_id;

DO $$
DECLARE n int;
BEGIN
  UPDATE essentials.race_candidates rc SET is_incumbent = false
    FROM (VALUES
      ('7234d555-d0cf-4f12-98d2-f55adfb00ece'::uuid, 'Alek Bartrosouf'),
      ('cd7f21c9-8e25-4203-9e51-0f9aa8ebb4b7'::uuid, 'Ann Anderson'),
      ('afeea8ab-f33a-4b3c-8367-9da43ab7ee18'::uuid, 'Brittany Colberg'),
      ('19349bd3-579a-440e-81eb-fd1178c99e6e'::uuid, 'Debbie Ison'),
      ('c9de9c17-bf4a-45d4-84ca-aa1473ae7915'::uuid, 'Doug Charles'),
      ('03a8a4c7-de8a-48a2-8104-00ef833ab4bf'::uuid, 'Greg Pierson'),
      ('0f3b7e3b-86fe-4191-a1b0-3bb656933a42'::uuid, 'Jessica Walden'),
      ('7f60ec84-2590-42de-abdf-61c1703ba8e5'::uuid, 'Kevin Kelley'),
      ('d1aee510-8e06-49de-b115-77daf5d6e167'::uuid, 'Shane Lambert'),
      ('639d5095-2068-4d5d-aa16-17731097fd08'::uuid, 'Shea Scott')) v(id, full_name), essentials.politicians p
   WHERE rc.id = v.id AND p.id = rc.politician_id AND p.full_name = v.full_name AND rc.is_incumbent;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 10 THEN RAISE EXCEPTION 'CA_0832: % of 10 newcomer race rows corrected', n; END IF;
END $$;

DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM ca_0832_people;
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


-- P2: everything landed, and each seat has the holder and start we mean.
DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM ca_0832_starts pl JOIN essentials.office_terms t ON t.id = pl.term_id AND t.term_start = pl.new_start AND t.start_precision = pl.new_precision;
  IF n <> 162 THEN RAISE EXCEPTION 'CA_0832 P2: % of 162 starts are set', n; END IF;
  SELECT count(*) INTO n FROM ca_0832_starts pl JOIN essentials.office_current_holder och ON och.office_id = pl.office_id AND och.politician_id = pl.politician_id
   WHERE NOT EXISTS (SELECT 1 FROM ca_0832_turn x WHERE x.old_term_id = pl.term_id);
  IF n <> 151 THEN RAISE EXCEPTION 'CA_0832 P2: % staying officers still hold their seat', n; END IF;
  SELECT count(*) INTO n FROM ca_0832_early pl JOIN essentials.office_terms e ON e.office_id = pl.office_id AND e.politician_id = pl.politician_id
     AND e.term_start = pl.first_start AND e.term_end = pl.cur_start - 1 AND e.source LIKE 'CA_0832: %';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0832 P2: % of 1 earlier rows are in place', n; END IF;
  SELECT count(*) INTO n FROM ca_0832_turn pl
    JOIN essentials.office_current_holder och ON och.office_id = pl.office_id AND och.politician_id = pl.new_pid AND och.term_start = pl.start_date
    JOIN essentials.office_terms t ON t.id = pl.old_term_id AND t.term_end = pl.last_day AND t.how_ended = pl.how_ended;
  IF n <> 15 THEN RAISE EXCEPTION 'CA_0832 P2: % of 15 seats have their new holder', n; END IF;
  SELECT count(*) INTO n FROM ca_0832_titles x JOIN essentials.offices o ON o.id = x.office_id AND o.title = x.new_title;
  IF n <> 4 THEN RAISE EXCEPTION 'CA_0832 P2: % of 4 Burbank titles are set', n; END IF;
END $$;

COMMIT;
