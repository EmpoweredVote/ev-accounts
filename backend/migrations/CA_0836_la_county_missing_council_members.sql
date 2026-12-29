BEGIN;

-- =============================================================================
-- CA_0836: the council members we never showed in 24 Los Angeles County cities
-- =============================================================================
-- Created 2026-12-29 with Chris Andrews. Steward slot CA_0836 (CA_ = Chris Andrews). Apply after CA_0835.
-- Why: the 2025 California roster import left one member out of each of these councils (first seen in CA_0165 and CA_0769). Each has five members; we held four
--   (Hidden Hills three). This adds 25 seats on the same council and at-large district as their colleagues, and seats the member with the day they first joined.
--     Bell: Monica Arroyo, since 2020-01-01 (year)
--     Cudahy: Cynthia Gonzalez, since 2022-12-01 (month)
--     La Habra Heights: Carol Engelhardt, since 2022-12-01 (month)
--     San Fernando: Mary Solorio, since 2022-12-12 (day)
--     Sierra Madre: Kristine Lowe, since 2022-12-13 (day)
--     Paramount: Brenda Olmos, since 2019-07-01 (month)
--     San Dimas: Eric Nakano, since 2022-07-01 (month)
--     Agoura Hills: Jeremy Wolf, since 2022-12-14 (day)
--     Avalon: Lisa Lavelle, since 2020-04-07 (day)
--     Bradbury: Elizabeth Bruny, since 2018-06-19 (day)
--     La Puente: Charlie Klinakis, since 2018-12-01 (month)
--     Signal Hill: Tina L. Hansen, since 1994-04-01 (month)
--     Baldwin Park: Danny Damian, since 2020-12-02 (day)
--     Calabasas: Ed Albrecht, since 2022-12-01 (month)
--     Cerritos: Lynda Provido Johnson, since 2022-04-27 (day)
--     La Canada Flintridge: Kim Bowman, since 2022-01-01 (year)
--     Rolling Hills Estates: Frank V. Zerunyan, since 2003-01-01 (year)
--     Covina: Hector Delgado, since 2022-07-05 (day)
--     Hidden Hills: Esther Hahn, since 2026-12-07 (day)
--     Hidden Hills: David ZeBrack, since 2026-12-07 (day)
--     Temple City: William Man, since 2024-03-01 (month)
--     Vernon: Melissa Ybarra, since 2015-01-01 (year)
--     Lakewood: Cassandra Chase, since 2022-01-01 (year)
--     Industry: Michael Greubel, since 2020-08-13 (day)
--     Westlake Village: Susan McSweeney, since 2001-12-04 (day)
-- Evidence: "missing_members" in backend/data/office-since/2026-12-29-la-county-cities-check.json
-- Some of these cities now elect by district (Bradbury, Covina, Lakewood, San Dimas) while our rows are at-large: follow-up, not changed here.
-- OVERWRITES: race_candidates 75ef606e-695b-46d1-ad29-911b52f302a3 (Cynthia Gonzalez, Cudahy City Council, 2026-11-03) is_incumbent false -> true. She was on the
--   council from December 2022 and was its mayor when she ran (calonews.com, voter guide for Cudahy).
-- ROLLBACK: delete the 25 offices listed in ca_0836_seat (their terms go with them) and the 24 new politicians (is_new).
-- STATUS: see the PR; applied by hand with npm run db:apply-public.
-- @profile-decision: follow-up — Monica Arroyo (Bell), Cynthia Gonzalez (Cudahy), Carol Engelhardt (La Habra Heights), Mary Solorio (San Fernando), Kristine Lowe (Sierra Madre), Brenda Olmos (Paramount), Eric Nakano (San Dimas), Jeremy Wolf (Agoura Hills), Lisa Lavelle (Avalon), Elizabeth Bruny (Bradbury), Charlie Klinakis (La Puente), Tina L. Hansen (Signal Hill), Danny Damian (Baldwin Park), Ed Albrecht (Calabasas), Lynda Provido Johnson (Cerritos), Kim Bowman (La Canada Flintridge), Frank V. Zerunyan (Rolling Hills Estates), Hector Delgado (Covina), Esther Hahn (Hidden Hills), David ZeBrack (Hidden Hills), William Man (Temple City), Melissa Ybarra (Vernon), Cassandra Chase (Lakewood), Michael Greubel (Industry), Susan McSweeney (Westlake Village)
-- @duplicate-pair: 77343ceb-ee93-4c1c-8c0d-83dc27bd9f8b|89471531-b070-5e1c-a764-afbb7fc29f36
-- =============================================================================

CREATE TEMP TABLE ca_0836_seat (city text, office_id uuid, chamber_id uuid, district_id uuid, new_pid uuid, new_name text, first_name text, last_name text,
  start_date date, prec text, how_started text, src text, is_new boolean, held int) ON COMMIT DROP;
INSERT INTO ca_0836_seat VALUES
  ('Bell', 'ad6cc06d-8eb9-5671-ab59-fe0a1d83e899', 'c90ed176-4acd-4895-8061-6047c84f1294', 'cfb4cef2-cab1-4573-98c8-447f9ec17052', 'b806ac2b-d98f-5b65-b3b2-0070c407a47f', 'Monica Arroyo', 'Monica', 'Arroyo', '2020-01-01', 'year', 'elected', 'file.lacounty.gov/SDSInter/ceo/legi/1219246_ROSTEROFCITYOFFICIALS.pdf; results.lavote.gov/text-results/4316 -- first won 2020-03-03 (state city election report 2020)', true, '4'),
  ('Cudahy', '7e355958-14cb-5f5f-9352-e6ee021504dd', 'df65bc97-76bc-4c41-8e6f-d4f219d21b55', '5ee67da8-230e-4f95-9050-96e95e09a982', 'ee2c6f21-9cea-4754-9783-badb958a6025', 'Cynthia Gonzalez', 'Cynthia', 'Gonzalez', '2022-12-01', 'month', 'elected', 'results.lavote.gov/text-results/4300; calonews.com/communities/cudahy/here-s-what-s-on-the-ballot-for-the-city-of-cudahy/article_e39f1c1d-8c24-433f-aed4-76c5d267f64b.ht', false, '4'),
  ('La Habra Heights', 'ac995711-d961-51ad-87c5-ef91ba2ecedb', '3915621b-3e7e-450f-8838-65d5e78b9971', 'c374faef-a2c2-452e-b48c-1e8434f60cc8', '936a1e3f-6a65-53c1-8a7c-2cc9775e7cc1', 'Carol Engelhardt', 'Carol', 'Engelhardt', '2022-12-01', 'month', 'appointed', 'lavote.gov/docs/rrcc/election-info/11082022_final-list-of-candidates-not-appearing-on-the-ballot.pdf; lhhcity.org/155', true, '4'),
  ('San Fernando', '620b9d2b-25cb-5f96-b016-6f52d4ad16fb', '860970b0-262a-4c53-b860-6714cf05eff5', 'ab2b1daa-f0ff-454d-a1d2-333bd788ebbe', 'cebfd291-e418-5f22-838c-1a04a8221ce5', 'Mary Solorio', 'Mary', 'Solorio', '2022-12-12', 'day', 'elected', 'sanfernandosun.com/2022/12/14/san-fernando-city-council-votes-twice-for-mayor-after-first-choice-refused-position/; sanfernandosun.com/2026/07/08/newly-elected-and-re-elected-san-fernando-councilmembers-sworn-in-this-week/', true, '4'),
  ('Sierra Madre', '06d1e8cf-4586-5f8d-a568-c60d535c7bb6', '953800d0-61a0-431e-9af9-1f6cb3d1b8fa', '7dd0e520-b8cd-4627-8cd8-249ec0f25d57', '7c42c49d-9668-5631-b089-aa70e1c319a4', 'Kristine Lowe', 'Kristine', 'Lowe', '2022-12-13', 'day', 'elected', 'sierramadreca.gov/media/mi3gqnxu/meeting-minutes-12-13-22.pdf; sierramadreca.gov/leadership-transparency/city-council-and-elected-officials/mayor-and-council/council-member-lowe/', true, '4'),
  ('Paramount', 'e6542c74-cc58-5014-9c0e-b75096e5ab03', '67553eae-1531-4557-a32f-6424865bf1f9', '222a83bc-e49a-4cae-bb0e-00ecf07f8f7a', '50bf36d7-2220-56a3-b9db-e97b0de79efa', 'Brenda Olmos', 'Brenda', 'Olmos', '2019-07-01', 'month', 'appointed', 'paramountcity.gov/government/city-council/bios/; paramountjournal.org/?p=1103', true, '4'),
  ('San Dimas', 'a32d4291-1a01-50ff-9d6f-e3999cd986d8', '57e5e0dc-7bc6-40e3-8ccb-974462e9e3c4', 'de203dff-a624-46b1-b7fd-0a641af174f9', '1565447c-6458-5f83-a434-ed3a133aa01e', 'Eric Nakano', 'Eric', 'Nakano', '2022-07-01', 'month', 'elected', 'sandimasca.gov/city_council/eric_nakano.php; sandimasca.gov/city_council/index.php', true, '4'),
  ('Agoura Hills', 'ba14315b-3eda-5a84-a13d-6a996d094b83', '4b116706-4a7d-4b0d-b372-c844b43aa268', '40206900-d0fe-47e8-8bc6-9d06ac1f1f56', '2ffd0cef-cb14-5c0c-9b0f-d5df28e77ded', 'Jeremy Wolf', 'Jeremy', 'Wolf', '2022-12-14', 'day', 'elected', 'patch.com/california/agourahills/let-s-get-work-chris-anstead-elected-mayor-jeremy-wolf-sworn; agourahillscity.gov/business_detail_T4_R516.php', true, '4'),
  ('Avalon', 'a5eca9c4-5922-50e2-a769-39e230aa075c', '8e4b3936-dfec-48e4-a92f-ece1e4513065', '033a5c51-6aa8-4230-b4be-9667a9f2501d', '25c99651-2cae-54e9-a90b-53da365b6b23', 'Lisa Lavelle', 'Lisa', 'Lavelle', '2020-04-07', 'day', 'elected', 'thelog.com/catalina-connection/mayor-three-recently-elected-avalon-city-council-members-sworn-in/; thecatalinaislander.com/2026-city-council-candidates-named/', true, '4'),
  ('Bradbury', '4bcf0308-b7c0-5724-89e6-d3ca15dfe6b0', '264f4336-afb3-4360-a2d7-47abe6506494', 'c7a5b4a3-a1ea-4619-90ea-12e6ffda75a0', 'f0edf33c-f3a0-561e-9361-c3b5e3424406', 'Elizabeth Bruny', 'Elizabeth', 'Bruny', '2018-06-19', 'day', 'elected', 'bradburyca.gov/Document_center/Agenda%20&%20Minutes/City%20Council/2018/Minutes/June_2018_CC_Minutes.pdf?t=202105051240100; bradburyca.gov/government/city_council/index.php', true, '4'),
  ('La Puente', 'd398629b-42aa-5875-851f-ce2d32f31f30', 'd0a51dfc-d21c-47ec-9220-6e1dc84444f6', '74f9f27b-f794-4328-a848-3bea29173543', 'e8d57d5f-439d-55e2-83f0-a47141d6946c', 'Charlie Klinakis', 'Charlie', 'Klinakis', '2018-12-01', 'month', 'elected', 'lapuente.org/city-documents/elections-voters-information/Resolution-No.-12-5004-Reciting-the-Fact-of-the-Election.pdf; lapuente.org/charlie-klinakis-city-council-profile/ -- won 2012, lost April 2016 by six votes, won again 2018-11-06 (state city election reports)', true, '4'),
  ('Signal Hill', '3c01a77e-73d5-5a03-9979-c584bcd4423e', '88b77540-b4f0-4fe9-b20d-e5030a6dfeb9', 'a80d023d-e3ca-4625-9e3d-d8dcfa4cc5d7', '59fe2e37-8b17-5c39-a714-dfcc2adebd03', 'Tina L. Hansen', 'Tina', 'Hansen', '1994-04-01', 'month', 'elected', 'cityofsignalhill.org/DocumentCenter/View/20869/Updated-Members-of-the-SH-City-Council-121125; cityofsignalhill.org/75/City-Council', true, '4'),
  ('Baldwin Park', 'e1a8817d-520b-54c7-a654-0778297e3f4c', '4f11e228-3ffa-4269-a40e-ba6d740af834', '9c139041-45de-465c-9417-3d658dc36dbb', 'f0dfdd60-21b3-5d61-83c0-00de540e2f5c', 'Danny Damian', 'Danny', 'Damian', '2020-12-02', 'day', 'elected', 'baldwinparkca.api.civicclerk.com/v1/Meetings/GetMeetingFileStream(fileId=1390,plainText=false); baldwinpark.com/m/directory/employee?eid=77', true, '4'),
  ('Calabasas', 'b2a8b0ca-fc14-5073-9123-20abc570ee63', 'e7c10b57-b206-4210-a038-92d88a87659b', '3cb53bad-7338-42fc-a676-6cec002580f1', 'db2688c7-56e7-5776-b5b7-932ecd6dd4b3', 'Ed Albrecht', 'Ed', 'Albrecht', '2022-12-01', 'month', 'elected', 'theacorn.com/articles/albrecht-to-lead-calabasas-council/; ceo.lacounty.gov/wp-content/uploads/2023/01/City-Officials-Roster_012023-1.pdf', true, '4'),
  ('Cerritos', 'e9e7a040-89ac-54f2-b85e-9059cf14091a', 'a190661f-5d4f-4536-ae17-75f1950e2ac3', 'cfe5804d-57ea-4699-b961-5f0206dcb28c', '98f120cf-f8ee-5922-a6b1-7c5ce8195ec9', 'Lynda Provido Johnson', 'Lynda', 'Johnson', '2022-04-27', 'day', 'elected', 'cerritos.gov/city-government/city-council/mayor-and-councilmembers/lynda-provido-johnson-mayor/; cerritos.gov/city-government/history-of-cerritos/dairy-valleycerritos-city-councilmembers-historical-list/', true, '4'),
  ('La Canada Flintridge', 'e8559a9a-269c-5bf8-8500-1bfc8a00e520', '358254fa-a10d-48f2-a673-85a114d790d1', '6c9c0b23-88c0-49aa-b9bc-493b35e82e04', '2dc98976-3265-5bce-ac73-8ee195d2b037', 'Kim Bowman', 'Kim', 'Bowman', '2022-01-01', 'year', 'elected', 'outlooknewspapers.com/lacanadaoutlook/bowman-brings-fresh-perspective-to-la-ca-ada-flintridge-city-council-as-mayor/article_8ad33a; outlooknewspapers.com/lacanadaoutlook/la-ca-ada-flintridge-bids-farewell-to-councilmember-eich/article_d0963532-d05e-443a-8d3e-1', true, '4'),
  ('Rolling Hills Estates', 'fed6a9a3-8640-5dae-80e9-4f669e828a9e', '14d34fd0-6f19-47fd-9fa7-b7ffb5e4ff87', 'e6606600-9950-4996-afdd-30502b9434ba', 'e2b23c7b-1299-5928-bc68-2d582a903ee0', 'Frank V. Zerunyan', 'Frank', 'Zerunyan', '2003-01-01', 'year', 'unknown', 'pvsunsetrotary.org/stories/frank-zerunyan-(city-councilman-rolling-hills-estates); patch.com/california/palosverdes/ground-broken-new-nature-center-south-bay-peninsula-area', true, '4'),
  ('Covina', '92cfcabe-3cfa-5aad-8d7f-996c6ce0dcda', '5ac8b524-1605-4d8d-bb0c-a565c77edf5e', '9121b44d-a035-4fe6-94c6-f7871d1fdc18', '89471531-b070-5e1c-a764-afbb7fc29f36', 'Hector Delgado', 'Hector', 'Delgado', '2022-07-05', 'day', 'elected', 'sac.media/2022/07/08/covina-inaugurates-new-council-member-clerk-and-treasurer/; file.lacounty.gov/SDSInter/ceo/legi/1214145_ROSTEROFCITYOFFICIALS_Updated7-29-2026_.pdf', true, '4'),
  ('Hidden Hills', '978574bf-b3ba-52ad-b91c-021acc60ec71', '57edcb80-1bca-47f9-992d-9f21bea595cf', '9a687a71-0cb3-41f7-8144-884c45c7bc11', '2f410905-f0fc-5e71-aeb4-74866e8ff776', 'Esther Hahn', 'Esther', 'Hahn', '2026-12-07', 'day', 'appointed', 'hiddenhills.gov/2026/12/18/reorganization-ceremony-2026/; hiddenhills.gov/wp-content/uploads/Resolution-1064.pdf', true, '3'),
  ('Hidden Hills', '75316c47-cef3-5b74-83df-9c1631ceb511', '57edcb80-1bca-47f9-992d-9f21bea595cf', '9a687a71-0cb3-41f7-8144-884c45c7bc11', '68e82147-2d33-58a3-a3dc-0181e209b54d', 'David ZeBrack', 'David', 'ZeBrack', '2026-12-07', 'day', 'appointed', 'hiddenhills.gov/2026/12/18/reorganization-ceremony-2026/; hiddenhills.gov/wp-content/uploads/Resolution-1064.pdf', true, '3'),
  ('Temple City', 'b5d7752c-fbb9-5580-987d-df783cd30ae0', '2f700008-90c1-4fcd-af05-9fdcab0d343d', '36db3362-0ef8-491a-af7a-89afb942ef76', '447a3ce0-be8d-54f9-8b7f-5f395be3f186', 'William Man', 'William', 'Man', '2024-03-01', 'month', 'elected', 'templecityca.gov/942/Mayor-William-Man; file.lacounty.gov/SDSInter/ceo/legi/1214145_ROSTEROFCITYOFFICIALS_Updated7-29-2026_.pdf', true, '4'),
  ('Vernon', 'c1163cbc-9df3-59a0-a934-33aa7800352d', '9a7da7c3-e68d-4936-80cf-9083fe97acff', '6d0b25af-ea49-48db-8a34-fd7d0d5318c1', '784e9a75-629b-55b7-8ea9-870649889e41', 'Melissa Ybarra', 'Melissa', 'Ybarra', '2015-01-01', 'year', 'elected', 'vernonchamber.org/news/detail-view/news/leticia-lopez-becomes-new-vernon-mayor/?tx_news_pi1%5Bcontroller%5D=News&tx_news_pi1%5Bact; file.lacounty.gov/SDSInter/ceo/legi/1214145_ROSTEROFCITYOFFICIALS_Updated7-29-2026_.pdf', true, '4'),
  ('Lakewood', '52e8d0a4-6b8c-50e7-bc7f-a4b41e2e5a6c', 'd883bec9-d608-4b4d-9f05-157e90fb0333', '2cd4a739-853a-41e8-9948-9845a47b1101', '4c213396-84d6-51b7-91c1-bcf6a4994d26', 'Cassandra Chase', 'Cassandra', 'Chase', '2022-01-01', 'year', 'elected', 'hahn.lacounty.gov/for-black-history-month-hahn-honors-freedom-rider-and-first-black-mayor-of-lakewood/; file.lacounty.gov/SDSInter/ceo/legi/1214145_ROSTEROFCITYOFFICIALS_Updated7-29-2026_.pdf', true, '4'),
  ('Industry', '508761e9-fe92-5a44-95d6-429ca51411ac', '5bcd9a15-8e41-4f98-af30-b73bf4c7a16a', '09dbc287-2653-4ec0-a02a-ad7adea7381d', '718d3f79-16b5-5ca9-9d16-04e828a17fc6', 'Michael Greubel', 'Michael', 'Greubel', '2020-08-13', 'day', 'elected', 'cityofindustry.org/AgendaCenter/ViewFile/Minutes/_08132020-425; cityofindustry.org/216/City-Council', true, '4'),
  ('Westlake Village', '3636be88-e755-521e-8097-7cf8ca83be2a', '7506818c-fcaf-4965-abc3-322c0530336e', '3ed08609-9a67-4da7-a5d3-351d9fdfb34b', '7304c254-685f-52c6-980b-d3cf961bc0a9', 'Susan McSweeney', 'Susan', 'McSweeney', '2001-12-04', 'day', 'elected', 'wlv.org/143/Susan-McSweeney; wlv.org/132/City-Council', true, '4');
CREATE TEMP TABLE ca_0836_people ON COMMIT DROP AS SELECT new_pid AS politician_id FROM ca_0836_seat;

DO $$
DECLARE bad text;
BEGIN
  SELECT string_agg(s.city || ' ' || s.new_name, '; ') INTO bad FROM ca_0836_seat s
   WHERE NOT EXISTS (SELECT 1 FROM essentials.chambers ch JOIN essentials.governments g ON g.id = ch.government_id JOIN essentials.districts d ON d.id = s.district_id AND d.label = 'At-Large'
                      WHERE ch.id = s.chamber_id AND g.name = 'City of ' || s.city || ', California, US')
      OR s.held::bigint <> (SELECT count(*) FROM essentials.offices o WHERE o.chamber_id = s.chamber_id AND o.title IN ('Council Member', 'Mayor'))
      OR EXISTS (SELECT 1 FROM essentials.offices o JOIN essentials.office_current_holder h ON h.office_id = o.id JOIN essentials.politicians p ON p.id = h.politician_id
                  WHERE o.chamber_id = s.chamber_id AND lower(p.last_name) = lower(s.last_name) AND left(lower(p.first_name), 1) = left(lower(s.first_name), 1))
      OR CASE WHEN s.is_new THEN EXISTS (SELECT 1 FROM essentials.politicians p WHERE p.id = s.new_pid OR (lower(p.full_name) = lower(s.new_name) AND p.id <> '77343ceb-ee93-4c1c-8c0d-83dc27bd9f8b'))
              ELSE NOT EXISTS (SELECT 1 FROM essentials.politicians p WHERE p.id = s.new_pid AND p.full_name = s.new_name AND p.is_active) END;
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0836 P1: not as planned: %', bad; END IF;
END $$;

INSERT INTO essentials.politicians (id, full_name, first_name, last_name, is_active, source)
SELECT new_pid, new_name, first_name, last_name, true, src || ' (CA_0836)' FROM ca_0836_seat WHERE is_new AND new_name <> ALL (ARRAY['Monica Rodriguez', 'Hector Delgado']);
-- same name, different person: see @duplicate-pair above
SET LOCAL essentials.allow_duplicate_name = 'on';
INSERT INTO essentials.politicians (id, full_name, first_name, last_name, is_active, source)
SELECT new_pid, new_name, first_name, last_name, true, src || ' (CA_0836)' FROM ca_0836_seat WHERE is_new AND new_name = ANY (ARRAY['Monica Rodriguez', 'Hector Delgado']);
SET LOCAL essentials.allow_duplicate_name = 'off';

-- @incumbency-decision: gated — adds 25 current terms; the guard compares every race row of these people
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
   AND rc.politician_id IN (SELECT politician_id FROM ca_0836_people);

INSERT INTO essentials.offices (id, chamber_id, district_id, title, representing_state, seats, normalized_position_name, is_appointed_position, is_vacant, faces_retention_vote, voting_powers)
SELECT office_id, chamber_id, district_id, 'Council Member', 'CA', 1, 'Council Member', false, false, false, 'full' FROM ca_0836_seat;
SELECT essentials.seat_officeholder(office_id, new_pid, start_date, 'CA_0836: ' || src, how_started, prec) FROM ca_0836_seat;

UPDATE essentials.race_candidates SET is_incumbent = true
 WHERE id = '75ef606e-695b-46d1-ad29-911b52f302a3' AND politician_id = 'ee2c6f21-9cea-4754-9783-badb958a6025' AND is_incumbent IS FALSE;

DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM ca_0836_people;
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



DO $$
DECLARE n int; bad text;
BEGIN
  SELECT count(*) INTO n FROM ca_0836_seat s JOIN essentials.office_current_holder h ON h.office_id = s.office_id AND h.politician_id = s.new_pid AND h.term_start = s.start_date;
  IF n <> 25 THEN RAISE EXCEPTION 'CA_0836 P2: % of 25 members are seated', n; END IF;
  -- five seats per council, no more
  SELECT string_agg(x.city || ' ' || x.c, '; ') INTO bad FROM (SELECT s.city, count(DISTINCT o.id) c FROM ca_0836_seat s JOIN essentials.offices o ON o.chamber_id = s.chamber_id AND o.title IN ('Council Member', 'Mayor') GROUP BY 1) x WHERE x.c <> 5;
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0836 P2: councils without five seats: %', bad; END IF;
END $$;

COMMIT;
