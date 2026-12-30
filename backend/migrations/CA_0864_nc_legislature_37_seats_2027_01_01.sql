-- CA_0864 — North Carolina General Assembly: the 37 seats that change hands on 2027-01-01 (33 House, 4 Senate).
--
-- APPLIED to production 2026-12-30. Seats change by date; nobody on screen moves when this runs.
--
-- WHO WON: the State Board of Elections' results file (s3.amazonaws.com/dl.ncsbe.gov/ENRS/2026_11_03/results_pct_20261103.zip, posted
--   2026-11-30), all 170 districts summed by precinct and compared with our holder of each seat: 132 name the person we show, 38 another.
--   37 are here. Senate 4 is CA_0865, because that seat is flagged vacant. Second source: Wikipedia's 2026 House and Senate pages.
--   House 20 was decided by 78 votes; the recount (22,154 to 22,076) confirmed it and the loser conceded (WECT, ncpoliticalnews.com).
-- WHEN: N.C. Const. art. II, sec. 9: terms "shall commence on the first day of January next after their election". Every NC term we hold starts
--   on a January 1. Members take the oath when the session convenes on 2027-01-13; the term, not the oath, is what we store.
-- 🔴 AN ELECTION RESULT IS NOT PROOF OF WHO SERVES. The Legislature's member list still shows 2025-2026. ▶ Compare all 170 after 2027-01-13.
-- NOT CHANGED: the re-elected members keep their open terms. No race rows are written (that gap is on the data-errors list as DE-98).
--
-- NAMESAKES: Sam Page (Rockingham County sheriff) is not the St. Louis County executive; Patricia Smith is not the Wood Village, Oregon councilor.
-- @duplicate-pair: 456cd663-5d9b-45dc-b417-03177701f758|5642d9ce-9838-5949-b651-c224e2c895b7
-- @duplicate-pair: 2411c25a-4141-4b5b-9e36-3b137430dec3|63a01c05-b22a-5915-99dd-5bb9bd37ac00
-- @profile-decision: follow-up — all 37 need a photo and office contacts, once the Legislature publishes their member pages
-- @incumbency-decision: no-effect — old terms close on 2026-12-31 and new ones start 2027-01-01, both after the 2026-11-03 election; we hold no race for these seats (P3)
--
-- SEATS (outgoing -> incoming). OLD VALUES: every outgoing term had term_end NULL and how_ended NULL (P1).
--   H5   Bill Ward                -> Sam Davis III          52.93%  term e66bb143-67cc-4606-aeba-5cc1932c6a48
--   H7   Matthew Winslow          -> Mark Speed             51.62%  term e1c30fcf-e643-4685-8478-0268ae5f3ec0
--   H9   Timothy Reeder, MD       -> Claire Kempner         50.3%  term 83261ac9-17c0-482f-aa14-fc081b0582f1
--   H20  Ted Davis, Jr.           -> Tim Merrick            50.09%  term ae209bfd-f473-4028-b652-a76732f79616
--   H22  William D. Brisson       -> Wellie Jackson         100.0%  term 4683aa27-112a-4e06-a638-01c8ae293bc5
--   H23  Shelly Willingham        -> Patricia Smith         61.55%  term 0d00e5b4-f43f-445d-848a-5c68680f6c3a
--   H25  Allen Chesser            -> Lorenza M. Wilkins     52.76%  term f99423c6-b035-4926-a301-09e13bc2de51
--   H26  Donna McDowell White     -> L'Bertrice Solomon     53.03%  term 06547666-8337-4bc5-b850-5cc31522a07c
--   H35  Mike Schietzelt          -> Evonne S. Hopkins      54.96%  term 22f8bbf6-95ad-4bb1-80ec-a48131e0fc13
--   H37  Erin Paré                -> Winn Decker            54.74%  term 11da2159-28bf-4730-b4d8-4c1b06dc9ca3
--   H43  Diane Wheatley           -> Janene Ackles          52.15%  term 3c6535b5-cc97-48b3-82c4-a84a3e17b827
--   H51  John Sauls               -> April Montgomery       50.75%  term ef3db387-ad03-43b1-9fc1-24efac60e0ad
--   H55  Mark Brody               -> Clancy Baucom          55.66%  term 3d6e738d-d9d4-4524-a456-35ead815a9df
--   H59  Jerry "Alan" Branson     -> Elma Hairston          51.88%  term 4a77464c-9d6a-4dbb-8f22-bcdbd5a2b82b
--   H62  John M. Blust            -> Shelly Headen          50.32%  term ac7283f8-d98e-4da3-aebf-4892773aab51
--   H63  Stephen M. Ross          -> Ian Baltutis           50.44%  term ca8d4e7d-2caf-46cd-9213-ae03e6239d13
--   H64  Dennis Riddell           -> LeVon Barnes           52.82%  term aa492330-5602-4109-8f50-eb4cbbc5d855
--   H65  A. Reece Pyrtle, Jr.     -> Seth Woodall           63.13%  term 8a0dd391-e51c-4048-8fd6-e3de332da9b1
--   H73  Jonathan L. Almond       -> Thomas J. Monks        53.86%  term bf06eedc-27ed-4bce-8969-3416504f8a69
--   H74  Jeff Zenger              -> Amy Taylor North       57.06%  term da364271-b69b-4acd-9f67-aa3780a245cd
--   H75  Donny Lambeth            -> Jen Wiles              54.03%  term cf3f0bd3-d374-4793-8f6b-0ce51e4c2257
--   H76  Harry Warren             -> Greg Edds              53.11%  term 7c2e07b6-3f41-4a28-a47b-f03afe276e0f
--   H79  Keith Kidwell            -> Darren Armstrong       100.0%  term eb309e2f-b638-491b-938d-f5efaa29b8c4
--   H82  Brian Echevarria         -> Chris Bishopp          56.02%  term fa9bb7ef-a443-4edc-9f92-afceddedaab4
--   H93  Ray Pickett              -> Charlie Wallin         50.45%  term 92c14018-385a-4b7f-acea-e1ec7ab83be0
--   H99  Nasif Majeed             -> Veleria M. Levy        100.0%  term 371fb8ce-3a15-4507-bd4a-2adb3ae9ef32
--   H105 Tricia Ann Cotham        -> Ken McCool             57.12%  term 8a5bd093-5974-4a50-9a86-138aa150c10b
--   H106 Carla D. Cunningham      -> Rodney Sadler          100.0%  term fdb2e144-f33b-4b6b-80ee-f8b024bd4461
--   H109 Donnie Loftis            -> Mark D. Carver         51.68%  term f2b83359-3dda-4f27-a69d-e29e0548ab1d
--   H110 Kelly E. Hastings        -> Caroline Eason         57.97%  term 61215ee3-5be9-4bf5-83df-fc07c9389c49
--   H117 Jennifer Balkcom         -> Lynne Russo            51.72%  term 004a9954-d726-43cd-8946-7e5156ff6e2b
--   H118 Mark Pless               -> Jimmy Rogers           50.8%  term 46da212d-704f-455a-adba-cd36a5c29e8a
--   H119 Anna Ferguson            -> Mark Burrows           52.42%  term f4d6b91f-f2e5-4fcd-847b-a001fba690bf
--   S7   Michael V. Lee           -> Jessica Bichler        52.61%  term 2d1b996c-01bc-43a9-9a53-668d23e19e5f
--   S11  Lisa S. Barnes           -> James D. Gailliard     51.46%  term edd87e49-ca26-4a47-9bce-d184b740168f
--   S26  Phil Berger              -> Sam Page               53.71%  term 17c701dc-00ce-4726-ae0c-0a4674dcbb9e
--   S34  Chris Measmer            -> April Cook             57.73%  term 3bc33f72-3a6a-4ba4-b5b4-eeff461cb228
-- ROLLBACK: delete the terms and politicians whose source ends 'CA_0864'; set term_end and how_ended NULL on the terms above.

BEGIN;

CREATE TEMP TABLE ncp (seat text PRIMARY KEY, office_id uuid UNIQUE, dt text, geo text, term_id uuid, old_pid uuid, pid uuid UNIQUE,
  full_name text, first_name text, last_name text, src text) ON COMMIT DROP;
INSERT INTO ncp VALUES
 ('H5','77d18808-aded-456d-bfbd-e316ae84808e','STATE_LOWER','37005','e66bb143-67cc-4606-aeba-5cc1932c6a48','4dc31304-0384-4469-82ca-a5ab43251e29','6132958a-dbc5-58c8-82c3-d1ddb8fe03e6','Sam Davis III','Sam','Davis','NC State Board of Elections, 2026-11-03 results file results_pct_20261103 (posted 2026-11-30), read 2026-12-30: House District 5, Sam Davis III, 16,223 votes (52.93%). Term begins 2027-01-01, N.C. Const. art. II, sec. 9.'),
 ('H7','8b441ba2-efd8-43b5-b5a7-12b7bbcf3f17','STATE_LOWER','37007','e1c30fcf-e643-4685-8478-0268ae5f3ec0','81f31ead-9f94-4cdf-a00e-a7402a1d2b1d','fd6c3af8-5343-50de-9e53-ab16672c7780','Mark Speed','Mark','Speed','NC State Board of Elections, 2026-11-03 results file results_pct_20261103 (posted 2026-11-30), read 2026-12-30: House District 7, Mark Speed, 19,997 votes (51.62%). Term begins 2027-01-01, N.C. Const. art. II, sec. 9.'),
 ('H9','0355562e-ec4a-4243-b4a1-7ebc7f64f8e9','STATE_LOWER','37009','83261ac9-17c0-482f-aa14-fc081b0582f1','480f2e8c-103b-429b-92d3-04d5ae70b96d','e7cbc031-72ca-5682-a837-4af9de38783e','Claire Kempner','Claire','Kempner','NC State Board of Elections, 2026-11-03 results file results_pct_20261103 (posted 2026-11-30), read 2026-12-30: House District 9, Claire Kempner, 18,358 votes (50.3%). Term begins 2027-01-01, N.C. Const. art. II, sec. 9.'),
 ('H20','0dfa08aa-02dd-4342-841e-13923214d870','STATE_LOWER','37020','ae209bfd-f473-4028-b652-a76732f79616','c8f242c3-d4f6-4260-b585-6b6cf141409e','858718f8-0eef-5f36-a386-414e55fba062','Tim Merrick','Tim','Merrick','NC State Board of Elections, 2026-11-03 results file results_pct_20261103 (posted 2026-11-30), read 2026-12-30: House District 20, Tim Merrick, 22,154 votes (50.09%). Term begins 2027-01-01, N.C. Const. art. II, sec. 9.'),
 ('H22','12608a30-1f4d-4a33-a9fa-354e67b504dd','STATE_LOWER','37022','4683aa27-112a-4e06-a638-01c8ae293bc5','09f4fffb-c5e4-4ff3-bdf9-655723c8a194','5d3443b3-fa0f-5909-abd2-e3e65f274525','Wellie Jackson','Wellie','Jackson','NC State Board of Elections, 2026-11-03 results file results_pct_20261103 (posted 2026-11-30), read 2026-12-30: House District 22, Wellie Jackson, 19,187 votes (100.0%). Term begins 2027-01-01, N.C. Const. art. II, sec. 9.'),
 ('H23','8d2a32b9-eca0-4c03-8d3d-19ff82ff4e42','STATE_LOWER','37023','0d00e5b4-f43f-445d-848a-5c68680f6c3a','8cad6813-2d2a-4c22-b5f5-70f7f5f63812','63a01c05-b22a-5915-99dd-5bb9bd37ac00','Patricia Smith','Patricia','Smith','NC State Board of Elections, 2026-11-03 results file results_pct_20261103 (posted 2026-11-30), read 2026-12-30: House District 23, Patricia Smith, 20,805 votes (61.55%). Term begins 2027-01-01, N.C. Const. art. II, sec. 9.'),
 ('H25','203b3727-d0a8-484e-ab75-ed40eda0673e','STATE_LOWER','37025','f99423c6-b035-4926-a301-09e13bc2de51','d62b489b-2280-41d4-b06c-16cde06b5610','7e1c8b7d-6948-5a73-a245-2931eb378712','Lorenza M. Wilkins','Lorenza','Wilkins','NC State Board of Elections, 2026-11-03 results file results_pct_20261103 (posted 2026-11-30), read 2026-12-30: House District 25, Lorenza M. Wilkins, 20,563 votes (52.76%). Term begins 2027-01-01, N.C. Const. art. II, sec. 9.'),
 ('H26','ca8c65bd-8bb5-49d6-b2f1-8d237642a258','STATE_LOWER','37026','06547666-8337-4bc5-b850-5cc31522a07c','fae071c4-b3a6-49c7-af1d-87e3ebe7667b','f16d2410-4be7-59c1-95ef-fd135c4f25b3','L''Bertrice Solomon','L''Bertrice','Solomon','NC State Board of Elections, 2026-11-03 results file results_pct_20261103 (posted 2026-11-30), read 2026-12-30: House District 26, L''Bertrice Solomon, 21,749 votes (53.03%). Term begins 2027-01-01, N.C. Const. art. II, sec. 9.'),
 ('H35','46ee7111-747c-4284-9c79-b2993edf181e','STATE_LOWER','37035','22f8bbf6-95ad-4bb1-80ec-a48131e0fc13','c44ca883-5b63-480a-bd64-3b06be167c1a','843a7c44-739f-5cf8-b7da-7bac8489e0b6','Evonne S. Hopkins','Evonne','Hopkins','NC State Board of Elections, 2026-11-03 results file results_pct_20261103 (posted 2026-11-30), read 2026-12-30: House District 35, Evonne S. Hopkins, 25,659 votes (54.96%). Term begins 2027-01-01, N.C. Const. art. II, sec. 9.'),
 ('H37','8f2c9049-5c2d-4072-9285-6a5a5f1f8b32','STATE_LOWER','37037','11da2159-28bf-4730-b4d8-4c1b06dc9ca3','91c8abbc-8c76-42f2-8607-47ee476a0a8e','cff5c7f2-1766-5612-b3f3-f792a8b7f05c','Winn Decker','Winn','Decker','NC State Board of Elections, 2026-11-03 results file results_pct_20261103 (posted 2026-11-30), read 2026-12-30: House District 37, Winn Decker, 26,755 votes (54.74%). Term begins 2027-01-01, N.C. Const. art. II, sec. 9.'),
 ('H43','85a6663d-8552-4549-9eca-778917037bba','STATE_LOWER','37043','3c6535b5-cc97-48b3-82c4-a84a3e17b827','3abe0871-1d44-42bb-a5ab-37013852beae','b7edfb37-895b-5db9-bafc-824bc654f576','Janene Ackles','Janene','Ackles','NC State Board of Elections, 2026-11-03 results file results_pct_20261103 (posted 2026-11-30), read 2026-12-30: House District 43, Janene Ackles, 15,899 votes (52.15%). Term begins 2027-01-01, N.C. Const. art. II, sec. 9.'),
 ('H51','56fffa88-f0b4-4a60-9e47-032d6d68df72','STATE_LOWER','37051','ef3db387-ad03-43b1-9fc1-24efac60e0ad','7d476b66-eb47-4dcc-9dc0-d4733a8aa60b','d7d40879-3716-5a2f-b65d-83ad917a300a','April Montgomery','April','Montgomery','NC State Board of Elections, 2026-11-03 results file results_pct_20261103 (posted 2026-11-30), read 2026-12-30: House District 51, April Montgomery, 13,992 votes (50.75%). Term begins 2027-01-01, N.C. Const. art. II, sec. 9.'),
 ('H55','971abb32-fcf8-4f49-aa6d-78b5ae3ee73f','STATE_LOWER','37055','3d6e738d-d9d4-4524-a456-35ead815a9df','f6a9e3a7-cf2c-40e5-97b9-3af9b65b838f','1860fb99-ce5a-5068-ac49-8590be4c7597','Clancy Baucom','Clancy','Baucom','NC State Board of Elections, 2026-11-03 results file results_pct_20261103 (posted 2026-11-30), read 2026-12-30: House District 55, Clancy Baucom, 16,002 votes (55.66%). Term begins 2027-01-01, N.C. Const. art. II, sec. 9.'),
 ('H59','d15761d6-38eb-4905-b811-e33be40074cf','STATE_LOWER','37059','4a77464c-9d6a-4dbb-8f22-bcdbd5a2b82b','62e8a3ab-caa7-44a2-adf0-7c503411f11a','34e8d268-dbd7-54af-9507-b0cdce2675f0','Elma Hairston','Elma','Hairston','NC State Board of Elections, 2026-11-03 results file results_pct_20261103 (posted 2026-11-30), read 2026-12-30: House District 59, Elma Hairston, 22,477 votes (51.88%). Term begins 2027-01-01, N.C. Const. art. II, sec. 9.'),
 ('H62','6b01bc37-b596-4e30-aec9-52ad54f075d8','STATE_LOWER','37062','ac7283f8-d98e-4da3-aebf-4892773aab51','d81df43f-1f30-4c79-92ce-c61be7150a6e','eba3c1f8-54ea-5d37-a2f3-2f0f5083ae49','Shelly Headen','Shelly','Headen','NC State Board of Elections, 2026-11-03 results file results_pct_20261103 (posted 2026-11-30), read 2026-12-30: House District 62, Shelly Headen, 21,426 votes (50.32%). Term begins 2027-01-01, N.C. Const. art. II, sec. 9.'),
 ('H63','42955a63-fe37-4245-8345-a79ef674ffd4','STATE_LOWER','37063','ca8d4e7d-2caf-46cd-9213-ae03e6239d13','112fe50f-2717-4ba5-9170-9725b25aa289','28c1d294-e7a6-5b0f-8785-8bf4311d42e9','Ian Baltutis','Ian','Baltutis','NC State Board of Elections, 2026-11-03 results file results_pct_20261103 (posted 2026-11-30), read 2026-12-30: House District 63, Ian Baltutis, 16,575 votes (50.44%). Term begins 2027-01-01, N.C. Const. art. II, sec. 9.'),
 ('H64','1c682554-112b-4caa-a4b9-38f82dec5e30','STATE_LOWER','37064','aa492330-5602-4109-8f50-eb4cbbc5d855','90bf1d2e-db4c-4579-a485-55263c734cac','9aeca216-fd72-5483-9fe3-6031ad533c95','LeVon Barnes','LeVon','Barnes','NC State Board of Elections, 2026-11-03 results file results_pct_20261103 (posted 2026-11-30), read 2026-12-30: House District 64, LeVon Barnes, 18,385 votes (52.82%). Term begins 2027-01-01, N.C. Const. art. II, sec. 9.'),
 ('H65','4c38c4d4-d137-4d93-946e-f2c40c1724c5','STATE_LOWER','37065','8a0dd391-e51c-4048-8fd6-e3de332da9b1','c58d68a1-3d5e-464f-9497-c192ecd62a72','3456be35-3bdf-5167-ba9d-17111edbcd86','Seth Woodall','Seth','Woodall','NC State Board of Elections, 2026-11-03 results file results_pct_20261103 (posted 2026-11-30), read 2026-12-30: House District 65, Seth Woodall, 21,522 votes (63.13%). Term begins 2027-01-01, N.C. Const. art. II, sec. 9.'),
 ('H73','15e12d9b-84b7-466c-9e9a-b23fdee0b971','STATE_LOWER','37073','bf06eedc-27ed-4bce-8969-3416504f8a69','ba95ecc9-d652-4397-b19d-a1841cbceb65','e0594cc2-0b74-5fe3-80c2-d487cfe197bb','Thomas J. Monks','Thomas','Monks','NC State Board of Elections, 2026-11-03 results file results_pct_20261103 (posted 2026-11-30), read 2026-12-30: House District 73, Thomas J. Monks, 17,434 votes (53.86%). Term begins 2027-01-01, N.C. Const. art. II, sec. 9.'),
 ('H74','643b16ea-0ebc-422f-a0c7-05efbabbdf3c','STATE_LOWER','37074','da364271-b69b-4acd-9f67-aa3780a245cd','b5a36d1a-7d48-45ec-8052-57d16b265379','383ebaea-ed1b-5244-b1f6-7d7acafa6b75','Amy Taylor North','Amy','North','NC State Board of Elections, 2026-11-03 results file results_pct_20261103 (posted 2026-11-30), read 2026-12-30: House District 74, Amy Taylor North, 23,516 votes (57.06%). Term begins 2027-01-01, N.C. Const. art. II, sec. 9.'),
 ('H75','45a0d76f-8079-4866-bce2-c05701df795d','STATE_LOWER','37075','cf3f0bd3-d374-4793-8f6b-0ce51e4c2257','45274204-828d-4292-8466-36f9681f99ec','070aa360-f0ea-53eb-9cc4-dba5c235565c','Jen Wiles','Jen','Wiles','NC State Board of Elections, 2026-11-03 results file results_pct_20261103 (posted 2026-11-30), read 2026-12-30: House District 75, Jen Wiles, 18,637 votes (54.03%). Term begins 2027-01-01, N.C. Const. art. II, sec. 9.'),
 ('H76','ea76408a-8699-4ca5-b9a7-33a5f6ed656a','STATE_LOWER','37076','7c2e07b6-3f41-4a28-a47b-f03afe276e0f','3f90c6a1-21b8-4e28-a94f-db3b584af143','131be761-4f81-52af-ac71-62b5bf40796d','Greg Edds','Greg','Edds','NC State Board of Elections, 2026-11-03 results file results_pct_20261103 (posted 2026-11-30), read 2026-12-30: House District 76, Greg Edds, 16,121 votes (53.11%). Term begins 2027-01-01, N.C. Const. art. II, sec. 9.'),
 ('H79','c9ad5caa-c3fa-41b4-aeb9-9cb46f3bd81e','STATE_LOWER','37079','eb309e2f-b638-491b-938d-f5efaa29b8c4','dc26ba4b-40b8-4d2f-a628-7c261269bfc9','b0863e0b-987b-5fdc-b12c-2441cf5cd9cd','Darren Armstrong','Darren','Armstrong','NC State Board of Elections, 2026-11-03 results file results_pct_20261103 (posted 2026-11-30), read 2026-12-30: House District 79, Darren Armstrong, 26,481 votes (100.0%). Term begins 2027-01-01, N.C. Const. art. II, sec. 9.'),
 ('H82','24328274-93ad-4d58-8348-61ac55add2ca','STATE_LOWER','37082','fa9bb7ef-a443-4edc-9f92-afceddedaab4','ecb7641d-37ff-47ab-a54f-f53bef20aa61','df261ab6-9e9d-5052-ab0e-3a8f2518da38','Chris Bishopp','Chris','Bishopp','NC State Board of Elections, 2026-11-03 results file results_pct_20261103 (posted 2026-11-30), read 2026-12-30: House District 82, Chris Bishopp, 21,045 votes (56.02%). Term begins 2027-01-01, N.C. Const. art. II, sec. 9.'),
 ('H93','89028324-d409-4740-b8d4-c3ec63a2a96d','STATE_LOWER','37093','92c14018-385a-4b7f-acea-e1ec7ab83be0','8ea3659e-e18e-4141-9b20-a514f112a756','0067ae56-752a-5917-9e52-c6fc4ada81b3','Charlie Wallin','Charlie','Wallin','NC State Board of Elections, 2026-11-03 results file results_pct_20261103 (posted 2026-11-30), read 2026-12-30: House District 93, Charlie Wallin, 19,070 votes (50.45%). Term begins 2027-01-01, N.C. Const. art. II, sec. 9.'),
 ('H99','541ea714-187e-4594-88d5-45ad313eefab','STATE_LOWER','37099','371fb8ce-3a15-4507-bd4a-2adb3ae9ef32','e25c3c66-7b9c-498b-8ff4-bfd5c0354863','5c54fdac-184d-528a-a16b-2556c94dbb6d','Veleria M. Levy','Veleria','Levy','NC State Board of Elections, 2026-11-03 results file results_pct_20261103 (posted 2026-11-30), read 2026-12-30: House District 99, Veleria M. Levy, 24,127 votes (100.0%). Term begins 2027-01-01, N.C. Const. art. II, sec. 9.'),
 ('H105','c580ebda-3f3a-4794-b18b-710256af8781','STATE_LOWER','37105','8a5bd093-5974-4a50-9a86-138aa150c10b','85c6928b-ba33-479d-b0da-11f94d4e4579','674a1678-8589-5afa-8829-cb1d6a59c517','Ken McCool','Ken','McCool','NC State Board of Elections, 2026-11-03 results file results_pct_20261103 (posted 2026-11-30), read 2026-12-30: House District 105, Ken McCool, 24,647 votes (57.12%). Term begins 2027-01-01, N.C. Const. art. II, sec. 9.'),
 ('H106','c27d7fda-5b33-4ecf-8961-0cfb5d8f69ca','STATE_LOWER','37106','fdb2e144-f33b-4b6b-80ee-f8b024bd4461','9a74561d-7bd2-42b7-83d1-810475545297','45fff488-ce25-58cf-885a-8e0480df7b3e','Rodney Sadler','Rodney','Sadler','NC State Board of Elections, 2026-11-03 results file results_pct_20261103 (posted 2026-11-30), read 2026-12-30: House District 106, Rodney Sadler, 33,346 votes (100.0%). Term begins 2027-01-01, N.C. Const. art. II, sec. 9.'),
 ('H109','dccf8025-a38e-4765-a87e-a7ebaa642558','STATE_LOWER','37109','f2b83359-3dda-4f27-a69d-e29e0548ab1d','999ed538-c119-4bd3-b8ee-f1927fbc3aaa','c13ae21c-5d9f-5e81-9c61-ae6ee298aabc','Mark D. Carver','Mark','Carver','NC State Board of Elections, 2026-11-03 results file results_pct_20261103 (posted 2026-11-30), read 2026-12-30: House District 109, Mark D. Carver, 18,843 votes (51.68%). Term begins 2027-01-01, N.C. Const. art. II, sec. 9.'),
 ('H110','897229fa-7ffe-4e2a-939a-c5c364155c0b','STATE_LOWER','37110','61215ee3-5be9-4bf5-83df-fc07c9389c49','1226d0f0-140a-4827-b492-0926d34a8468','488618d0-1868-5ad2-b3f9-ab3d80e783d7','Caroline Eason','Caroline','Eason','NC State Board of Elections, 2026-11-03 results file results_pct_20261103 (posted 2026-11-30), read 2026-12-30: House District 110, Caroline Eason, 16,757 votes (57.97%). Term begins 2027-01-01, N.C. Const. art. II, sec. 9.'),
 ('H117','aa1bd5dd-769e-4fe7-a87b-cd105911ca99','STATE_LOWER','37117','004a9954-d726-43cd-8946-7e5156ff6e2b','724dbd0e-5834-4622-8302-bf76c3762d9c','62dcd8a7-510c-5a98-8c43-6c072e9d1567','Lynne Russo','Lynne','Russo','NC State Board of Elections, 2026-11-03 results file results_pct_20261103 (posted 2026-11-30), read 2026-12-30: House District 117, Lynne Russo, 22,717 votes (51.72%). Term begins 2027-01-01, N.C. Const. art. II, sec. 9.'),
 ('H118','f01f384b-73fa-4c0e-9504-2fc994411d7a','STATE_LOWER','37118','46da212d-704f-455a-adba-cd36a5c29e8a','8549a721-b4de-4848-98ac-108d0a6d063c','83b13e17-46cc-5f37-a6ca-01a6859ae24b','Jimmy Rogers','Jimmy','Rogers','NC State Board of Elections, 2026-11-03 results file results_pct_20261103 (posted 2026-11-30), read 2026-12-30: House District 118, James M. (Jimmy) Rogers, 19,559 votes (50.8%). Term begins 2027-01-01, N.C. Const. art. II, sec. 9.'),
 ('H119','0ea8f074-f9c5-42ba-9662-a752f0aaecdb','STATE_LOWER','37119','f4d6b91f-f2e5-4fcd-847b-a001fba690bf','2118ad9a-0cb2-4f07-b600-cdb8e86e96c5','112a3f2a-63c5-539d-a7e0-97bb2e370dba','Mark Burrows','Mark','Burrows','NC State Board of Elections, 2026-11-03 results file results_pct_20261103 (posted 2026-11-30), read 2026-12-30: House District 119, Mark Burrows, 19,617 votes (52.42%). Term begins 2027-01-01, N.C. Const. art. II, sec. 9.'),
 ('S7','bed106aa-8ad1-4e2a-8928-901d59c8e47c','STATE_UPPER','37007','2d1b996c-01bc-43a9-9a53-668d23e19e5f','24a2410f-8e5f-4295-9c74-a29139bbab89','9f74c0a1-c8c2-5b2a-b5b8-a69fd0f2e912','Jessica Bichler','Jessica','Bichler','NC State Board of Elections, 2026-11-03 results file results_pct_20261103 (posted 2026-11-30), read 2026-12-30: Senate District 7, Jessica Bichler, 48,535 votes (52.61%). Term begins 2027-01-01, N.C. Const. art. II, sec. 9.'),
 ('S11','0fdf166a-fcc2-43d6-9f4a-f0cda0157231','STATE_UPPER','37011','edd87e49-ca26-4a47-9bce-d184b740168f','52981a2d-ceb8-4ade-b44c-9f24ce0cbe4f','9ede4a33-ea79-558c-981b-0fc891e011de','James D. Gailliard','James','Gailliard','NC State Board of Elections, 2026-11-03 results file results_pct_20261103 (posted 2026-11-30), read 2026-12-30: Senate District 11, James D. Gailliard, 45,634 votes (51.46%). Term begins 2027-01-01, N.C. Const. art. II, sec. 9.'),
 ('S26','1c6d54d7-521b-44e7-a33e-05f7cade7574','STATE_UPPER','37026','17c701dc-00ce-4726-ae0c-0a4674dcbb9e','cf3e8aed-2c52-4df1-8a70-35be43fc0c96','5642d9ce-9838-5949-b651-c224e2c895b7','Sam Page','Sam','Page','NC State Board of Elections, 2026-11-03 results file results_pct_20261103 (posted 2026-11-30), read 2026-12-30: Senate District 26, Sam Page, 50,369 votes (53.71%). Term begins 2027-01-01, N.C. Const. art. II, sec. 9.'),
 ('S34','bc606cad-3ab9-41d5-9a53-98ef89765def','STATE_UPPER','37034','3bc33f72-3a6a-4ba4-b5b4-eeff461cb228','b482116f-3f2a-447d-a0f0-a125bbd1a01f','225226e3-57be-533e-98f9-93646ac865ff','April Cook','April','Cook','NC State Board of Elections, 2026-11-03 results file results_pct_20261103 (posted 2026-11-30), read 2026-12-30: Senate District 34, April Cook, 47,029 votes (57.73%). Term begins 2027-01-01, N.C. Const. art. II, sec. 9.');
UPDATE ncp SET src = src || ' CA_0864';

CREATE TEMP TABLE ncp_before ON COMMIT DROP AS
SELECT (SELECT count(*) FROM essentials.office_terms) terms, (SELECT count(*) FROM essentials.offices WHERE is_vacant) flagged,
       (SELECT count(*) FROM essentials.offices_missing_terms) missing;
CREATE TEMP TABLE ncp_holders ON COMMIT DROP AS SELECT office_id, politician_id FROM essentials.office_current_holder WHERE politician_id IS NOT NULL;

DO $p$
DECLARE n int;
BEGIN
  IF CURRENT_DATE >= DATE '2027-01-01' THEN RAISE EXCEPTION 'CA_0864 P0: today is %; the seats have turned over, re-read the Legislature''s list first', CURRENT_DATE; END IF;
  SELECT count(*) INTO n FROM ncp x
    JOIN essentials.offices o ON o.id = x.office_id AND NOT o.is_vacant
    JOIN essentials.districts d ON d.id = o.district_id AND d.district_type = x.dt AND d.geo_id = x.geo AND x.geo LIKE '37%'
    JOIN essentials.office_terms t ON t.id = x.term_id AND t.office_id = o.id AND t.politician_id = x.old_pid AND t.term_end IS NULL AND t.how_ended IS NULL
    JOIN essentials.office_current_holder h ON h.office_id = o.id AND h.politician_id = x.old_pid
   WHERE (SELECT count(*) FROM essentials.office_terms t2 WHERE t2.office_id = o.id AND (t2.term_end IS NULL OR t2.term_end >= CURRENT_DATE)) = 1;
  IF n <> 37 THEN RAISE EXCEPTION 'CA_0864 P1: % of 37 seats are as the header records', n; END IF;
  -- P2: everyone is new, and the only same-named people are the two in the header.
  SELECT count(*) INTO n FROM ncp x JOIN essentials.politicians p ON p.id = x.pid OR lower(p.full_name) = lower(x.full_name)
      OR (lower(p.first_name) = lower(x.first_name) AND lower(p.last_name) = lower(x.last_name));
  IF n <> 2 OR (SELECT count(*) FROM essentials.politicians WHERE (id, full_name) IN (('456cd663-5d9b-45dc-b417-03177701f758', 'Sam Page'), ('2411c25a-4141-4b5b-9e36-3b137430dec3', 'Patricia Smith'))) <> 2
    THEN RAISE EXCEPTION 'CA_0864 P2: % existing namesakes, expected the 2 in the header', n; END IF;
  SELECT count(*) INTO n FROM essentials.races r JOIN ncp x ON x.office_id = r.office_id;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0864 P3: % race(s) exist for these seats; decide incumbency', n; END IF;
END $p$;

INSERT INTO essentials.politicians (id, full_name, first_name, last_name, is_active, source, data_source)
SELECT pid, full_name, first_name, last_name, true, src, 'manual' FROM ncp WHERE full_name NOT IN ('Sam Page', 'Patricia Smith');
SET LOCAL essentials.allow_duplicate_name = 'on';
INSERT INTO essentials.politicians (id, full_name, first_name, last_name, is_active, source, data_source)
SELECT pid, full_name, first_name, last_name, true, src, 'manual' FROM ncp WHERE full_name IN ('Sam Page', 'Patricia Smith');
SET LOCAL essentials.allow_duplicate_name = 'off';

SELECT seat, essentials.seat_officeholder(office_id, pid, DATE '2027-01-01', src, 'elected') FROM ncp ORDER BY seat;

DO $v$
DECLARE n int; b record;
BEGIN
  SELECT * INTO b FROM ncp_before;
  SELECT count(*) INTO n FROM ncp x JOIN essentials.office_terms t ON t.id = x.term_id AND t.term_end = '2026-12-31' AND t.how_ended = 'term_expired';
  IF n <> 37 THEN RAISE EXCEPTION 'CA_0864 V1: % of 37 old terms close on 2026-12-31', n; END IF;
  -- V2: on 2027-01-01 each seat has exactly the winner.
  SELECT count(*) INTO n FROM ncp x WHERE (SELECT array_agg(h.politician_id) FROM essentials.office_holders_as_of(DATE '2027-01-01') h WHERE h.office_id = x.office_id AND h.politician_id IS NOT NULL) = ARRAY[x.pid];
  IF n <> 37 THEN RAISE EXCEPTION 'CA_0864 V2: % of 37 seats show the winner on 2027-01-01', n; END IF;
  -- V3: today nobody moved, anywhere.
  SELECT count(*) INTO n FROM ((SELECT office_id, politician_id FROM ncp_holders EXCEPT SELECT office_id, politician_id FROM essentials.office_current_holder)
    UNION ALL (SELECT office_id, politician_id FROM essentials.office_current_holder WHERE politician_id IS NOT NULL EXCEPT SELECT office_id, politician_id FROM ncp_holders)) z;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0864 V3: % seat(s) changed holder today', n; END IF;
  -- V4: totals.
  SELECT count(*) INTO n FROM essentials.office_terms;            IF n <> b.terms + 37 THEN RAISE EXCEPTION 'CA_0864 V4 terms: % -> %', b.terms, n; END IF;
  SELECT count(*) INTO n FROM essentials.offices WHERE is_vacant; IF n <> b.flagged    THEN RAISE EXCEPTION 'CA_0864 V4 flags: % -> %', b.flagged, n; END IF;
  SELECT count(*) INTO n FROM essentials.offices_missing_terms;   IF n <> b.missing    THEN RAISE EXCEPTION 'CA_0864 V4 drift: % -> %', b.missing, n; END IF;
  RAISE NOTICE 'CA_0864 OK: 37 North Carolina seats change hands on 2027-01-01; nobody moved today';
END $v$;

COMMIT;
