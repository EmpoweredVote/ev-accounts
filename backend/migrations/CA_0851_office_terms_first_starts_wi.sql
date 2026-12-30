BEGIN;

-- =============================================================================
-- CA_0851: nineteen Wisconsin local bodies and four statewide officers: when each official first took the seat they hold now, three seats with a new holder
-- =============================================================================
-- Created 2026-12-29 with Chris Andrews. Steward slot CA_0851 (CA_ = Chris Andrews).
-- Why: "Since" on a profile = when the person first took the office they hold now (ruling, Chris, 2026-12-28; backend/src/lib/officeSince.ts).
-- Bodies: Racine County, its cities (Racine, Burlington), 11 villages and 4 towns; the circuit judges and officers of Dane County (its supervisors were done by CA_0830);
--   the attorney general, lieutenant governor, secretary of state and treasurer. 177 officials. Evidence per person: backend/data/office-since/2026-12-29-wi-check.json
-- 1. 158 terms with no start get one. OLD VALUES: term_start NULL, start_precision unknown.
-- 2. 2 seats have a new holder today. OLD VALUES: each outgoing term had term_end NULL and how_ended NULL, is_vacant false.
--     Town of Dover, Town Supervisor, Seat 2: Jared Guillien -> Robin Zimmerman (2026-10-01)
--     Village of North Bay, Village Trustee, Seat 3: Rocco Castellano -> Thomas LaFave (2026-07-31)
-- 3. 1 person who takes office in January 2027 on the day the law gives (s. 59.20(2)(b)), stored now with that date as CA_0838 did: the seat changes by itself on the day.
--     Racine County, Sheriff: Christopher Schmaling -> Donald E. Vandervest (2027-01-04)
--    Vandervest won on the final unofficial count, 42,048 to 39,609; the certified canvass was not read (the county site refused us).
-- 4. race_candidates.is_incumbent corrected: none.
-- Not established, still blank: Robert N. Miller (Racine County), John Wisch (Racine County), Scott Maier (Racine County), Greg Horeth (Racine County), Renee Kelly (Racine County), Q.A. Shakoor, II (Racine County), Jeff Latus (Racine County), Ryan Nilsestuen (Dane County), Mike Shenkenberg (Town of Dover), Nancy Pierce (Village of Caledonia), Michael Lambrecht (Village of Caledonia), Holly McManus (Village of Caledonia), Rick Cermak (Village of North Bay), Ryan Nelson (Village of Sturtevant), Jason Ingle (Village of Sturtevant), Ralph Schopp (Town of Norway), Michael Lyman (Town of Norway), Bill McCormick (Town of Waterford).
-- Rules used: spring terms begin the third Tuesday of April (Wis. Stat. 59.10(3)(d), 60.30(4)(b), 61.23(2), 62.09(5)), county officers the first Monday of January (59.20(2)),
--   circuit judges August 1 (753.01). Trustees and town supervisors are elected at large, so moving between seat numbers does not restart the count; a new village board does (Raymond 2019, Yorkville 2018).
--   A year is stored for appointed judges whose first day was not read. A break in service restarts the count.
--
-- ROLLBACK: delete the terms whose source starts 'CA_0851: '; set term_start NULL and start_precision 'unknown' for ca_0851_starts; for the outgoing people set term_end and how_ended to NULL;
--   delete the 2 new politicians (source ends '(CA_0851)'); cut every source at ' | CA_0851'.
-- NOT RE-RUNNABLE by design: P1 refuses once the rows have moved.
-- STATUS: see the PR; applied by hand with npm run db:apply-public.
-- @profile-decision: follow-up — Robin Zimmerman, Thomas LaFave; and Donald E. Vandervest for their new offices
-- =============================================================================

CREATE TEMP TABLE ca_0851_starts (office_id uuid, politician_id uuid, term_id uuid, full_name text, old_start date, old_precision text, old_end date,
  new_start date, new_precision text, how_started text, evidence text) ON COMMIT DROP;
INSERT INTO ca_0851_starts VALUES
  ('9e60b419-0021-4eb4-ac28-8041aa08d6ed', '1c3fa486-3719-402e-b4d5-65680870eabe', '2cbd92d1-a6d3-4d48-9c2a-29f322729c2c', 'Valena Lena Coleman', NULL, 'unknown', NULL, '2024-04-16', 'day', 'elected', 'racinecountyeye.com/2024/01/22/new-supervisors-4-districts-racine/; racinecountyeye.com/2024/01/23/nick-demske-steps-down-from-board/'),
  ('bb4dd388-b923-4a7b-9586-9c3ba13bc4ff', 'b23cda29-b228-4900-ba38-fad82140e184', '466425db-ffda-4113-bcd4-c063ed6c6b9d', 'Tony Veranth', NULL, 'unknown', NULL, '2024-04-16', 'day', 'elected', 'racinecountyeye.com/2024/04/04/racine-county-vote-totals-april-24/; racinecountyeye.com/2022/01/11/primary-set-for-county-board-district-9-seat/'),
  ('7c954a8d-9f6a-4c1a-9abc-b47585a83ef7', '3b6ddd4c-1cb7-4468-aeab-fd4e54e8b03f', '2eae5b93-87e9-4d06-8d8d-40a78326de46', 'Don Trottier', NULL, 'unknown', NULL, '2018-04-17', 'day', 'elected', 'racinecountyeye.com/2018/04/03/spring-election-2018-racine-county-board-results/; racinecountyeye.com/2026/12/08/racine-county-board-hall-reports/'),
  ('b1f70a24-2ecf-4984-bf3a-01ffd6d17f7e', 'bd6fa242-e96a-4bb1-8c87-1d4abcd100de', 'da718428-4afc-4848-b0da-f213fbe9416c', 'Tom Kramer', NULL, 'unknown', NULL, '2018-04-17', 'day', 'elected', 'racinecountyeye.com/2018/04/03/spring-election-2018-racine-county-board-results/; racinecountyeye.com/2026/01/07/april-2026-election-candidates/'),
  ('0cafb51b-fd48-4707-96a5-0ac23ccc46c3', '4478ea39-a6a6-495b-93aa-7193bb620675', '24db11f0-0432-40cd-ae27-9459bf16e4f7', 'James M. Hoffman', NULL, 'unknown', NULL, '2025-01-01', 'year', 'appointed', 'civicmedia.us/news/2025/1/22/the-terms-for-both-positions-will-run-through-april-20-2026; racine.extension.wisc.edu/files/2026/08/2025-26-YIG-Handbook-rev.-3-6-2025.pdf'),
  ('797d2d9b-329f-49a4-8d79-941dd7c4ab4e', 'b249285b-0d3f-45ea-8d6d-5ce965a6c79e', '689aa1f1-f165-42f6-9cff-673346284a8a', 'Thomas Weatherston', NULL, 'unknown', NULL, '2026-04-21', 'day', 'elected', 'racinecountyeye.com/2026/01/07/april-2026-election-candidates/; racinecountyeye.com/2026/04/07/racine-county-election-total-april/'),
  ('2496899b-f45c-42fe-a463-59587e9c20f3', '19b1b32b-7561-410e-bffd-8b62ba7a1344', 'bed42391-7b07-453f-97ec-bbccf5930c0a', 'Troy McReynolds', NULL, 'unknown', NULL, '2025-01-01', 'year', 'appointed', 'civicmedia.us/news/2025/1/22/the-terms-for-both-positions-will-run-through-april-20-2026; racine.extension.wisc.edu/files/2026/08/2025-26-YIG-Handbook-rev.-3-6-2025.pdf'),
  ('d23b10b2-7eb2-4567-a789-362f176fb267', 'f64a25b4-cc2f-48fa-8910-dec51d8bcce9', '8aaf7047-1b15-4630-b975-5fd476f1ebe4', 'Tom Preusker', NULL, 'unknown', NULL, '2024-04-16', 'day', 'elected', 'racinecountyeye.com/2024/01/22/new-supervisors-4-districts-racine/; racinecountyeye.com/2026/01/07/april-2026-election-candidates/'),
  ('9ddc253d-c2c5-40b9-8963-09af8686c8be', '57e48782-606a-4793-aca7-5fd13dc5e4f0', 'ac6dc211-62f8-4b3a-b448-c648207cbf97', 'Taylor Wishau', NULL, 'unknown', NULL, '2022-04-19', 'day', 'elected', 'racinecountyeye.com/2022/01/11/primary-set-for-county-board-district-9-seat/; racinecountyeye.com/2026/11/05/racine-county-2027-budget-approved/'),
  ('45acfc9e-9744-48e9-87c0-10274f23b0ac', '3130fabe-aaa0-42c6-aa28-04e9c2ab612a', '99455bd0-d394-4ecc-95ba-70941dbd0eea', 'Monte Osterman', NULL, 'unknown', NULL, '2026-04-21', 'day', 'elected', 'racinecountyeye.com/2026/04/07/racine-county-election-total-april/; racinecountyeye.com/2020/04/13/racine-county-spring-election-results/'),
  ('6fbef8ae-d3e2-4698-adac-5f19c0ef9816', '33cdad7e-ada6-4da9-9e99-64bc510fbb6e', '64f21c1b-dad6-4a15-824b-0c58549e533c', 'Melissa Kaprelian', NULL, 'unknown', NULL, '2014-01-01', 'year', 'unknown', 'racinecountyeye.com/2021/02/14/melissa-kaprelian/; racinecountyeye.com/2018/04/03/spring-election-2018-racine-county-board-results/'),
  ('12d48806-5646-4406-8810-8f3ecbe8caa7', 'fdba65d2-19ae-4cb5-a69e-bd6ca60aeecf', '359e22d7-9654-4232-ac1a-7347b1a10f1b', 'Jody Spencer', NULL, 'unknown', NULL, '2020-04-21', 'day', 'elected', 'racinecountyeye.com/2020/04/13/racine-county-spring-election-results/; racinecountyeye.com/2018/04/03/spring-election-2018-racine-county-board-results/'),
  ('b777184e-7f13-4ccf-98a1-37ac3fefc0d3', '7dd312fb-8b5c-418b-8e5e-92a585b7cf51', '9d1e3e30-a105-40f8-800e-6edc25cda58a', 'Ernie Rossi', NULL, 'unknown', NULL, '2024-04-16', 'day', 'elected', 'racinecountyeye.com/2024/04/04/racine-county-vote-totals-april-24/; racinecountyeye.com/2024/01/22/new-supervisors-4-districts-racine/'),
  ('4fcdbc5e-f010-4e04-9541-867b527ed313', '0446822f-3443-4cfd-8f8b-8793edd0c5b6', '4e0fc008-6b39-47d9-93ce-99dae21e2c7d', 'Brett A. Nielsen', NULL, 'unknown', NULL, '2024-04-16', 'day', 'elected', 'racinecountyeye.com/2024/04/04/racine-county-vote-totals-april-24/; racinecountyeye.com/2022/01/11/primary-set-for-county-board-district-9-seat/'),
  ('ac22568a-ceb0-4a69-a3b0-2e59362a461c', 'e2b79962-0f11-4aa1-8fcf-987275790eb6', '6fbe4d9f-0319-4dc7-84f6-71cd70b9b5cc', 'Eric Hopkins', NULL, 'unknown', NULL, '2020-04-21', 'day', 'elected', 'racinecountyeye.com/2022/01/11/primary-set-for-county-board-district-9-seat/; racinecountyeye.com/2020/04/13/racine-county-spring-election-results/'),
  ('90e8ceb7-20af-4109-97f2-4fd1c22fd197', '7675d2fa-afda-4458-bd17-c14af5d6b3ea', '0a1676bc-a559-4c5f-94fc-8f531c113965', 'Wynne P. Laufenberg', NULL, 'unknown', NULL, '2017-01-09', 'day', 'appointed', 'wicourts.gov/news/thirdbranch/docs/winter17.pdf; urbanmilwaukee.com/pressrelease/governor-walker-appoints-racine-county-judge-3/'),
  ('68212df3-7a6d-4fbf-b640-d659695feb18', '0eadfe62-0b16-42a6-9679-1031f2673b6b', '131be39c-4a6d-408e-971b-fd2f9b42f132', 'Timothy D. Boyle', NULL, 'unknown', NULL, '2012-08-01', 'day', 'elected', 'patch.com/wisconsin/caledonia/piontek-defeats-nieskes-in-circuit-court-judge-race; docs.legis.wisconsin.gov/misc/lrb/blue_book/2011_2012/700_judicial.pdf'),
  ('586be5d2-8ad5-4b2e-aeca-6ef8cfd1c3c4', '22336c3f-1dcd-4f88-88f7-3d36ce3065fa', 'd255d187-feba-44d2-9d9d-7d4e99ddaf03', 'Eugene A. Gasiorkiewicz', NULL, 'unknown', NULL, '2010-08-01', 'day', 'elected', 'racinepost.blogspot.com/2010/08/gene-gasiorkiewicz-becomes-racine.html; wicourts.gov/contact/Alpha.html'),
  ('25d379a2-f90c-4ca9-97be-26eebac6a54a', '81df89cf-97b2-4a9e-8216-0318e8cbcd1e', '9a0a498a-42cb-46eb-8738-e8754a67dc7a', 'Jessica E.H. Lynott', NULL, 'unknown', NULL, '2024-08-01', 'day', 'elected', 'wicourts.gov/news/thirdbranch/apr24/electionresults.htm; racinecountyeye.com/2024/04/03/lynott-branch-3-racine-county-court/'),
  ('07396d3a-22e2-4b85-86b4-f22b1a0ac512', '5385bcbe-eb52-4786-9bba-40ddcb3c37bc', '099fe0bb-947a-41ab-9a82-2dc10b305274', 'Scott P. Craig', NULL, 'unknown', NULL, '2024-01-01', 'year', 'appointed', 'content.govdelivery.com/accounts/WIGOV/bulletins/3864d70; wicourts.gov/contact/Alpha.html'),
  ('a9cc40cb-25ea-4f62-b30a-96e62965f479', 'ebbb4bdf-181c-437e-8315-c37762490e6f', '9bfc0b98-a198-48d0-b3eb-2803a869e2b2', 'Kristin M. Cafferty', NULL, 'unknown', NULL, '2021-01-01', 'year', 'appointed', 'content.govdelivery.com/accounts/WIGOV/bulletins/2bdbf18; docs.legis.wisconsin.gov/misc/lrb/blue_book/2021_2022/190_officials_and_employees.pdf'),
  ('4b342ef3-1ac6-4d9e-952f-7617edbab269', 'a217c93f-96a3-4a53-85f6-7523df12f919', '2d6a9aba-ac1b-488c-873b-f433f39ad139', 'David W. Paulson', NULL, 'unknown', NULL, '2015-08-01', 'day', 'elected', 'wicourts.gov/news/thirdbranch/docs/spring15.pdf; docs.legis.wisconsin.gov/misc/lrb/blue_book/2011_2012/700_judicial.pdf'),
  ('94169a9a-e3e4-436d-945a-18f7f48c5048', '86f17d80-fcdb-48c7-81bd-fbdb923c3443', '41f21231-3ccd-40a4-bdc5-694270a57eb6', 'Jamie M. McClendon', NULL, 'unknown', NULL, '2025-08-01', 'day', 'elected', 'wicourts.gov/news/thirdbranch/apr25/electionresults.htm; legis.wisconsin.gov/LRB/media/ew3pg5v4/2025210-officials-and-employees.pdf'),
  ('54ad9694-c621-43ed-aa54-1a0302f64dde', 'c3d372d8-8fb3-4ea9-a430-ca1d8234897b', 'b0318f71-ebca-4fe2-91a8-0183b6fcd7c8', 'Faye M. Flancher', NULL, 'unknown', NULL, '2002-02-06', 'day', 'appointed', 'wicourts.gov/news/thirdbranch/docs/winter02.pdf; wicourts.gov/contact/Alpha.html'),
  ('2cc5007c-6efd-42eb-93fb-ad8f0757dd53', '7ae0e564-099c-479d-9a71-4cd0903d2fe1', '3c532b20-a288-4b34-88f2-9f21871edcd5', 'Robert S. Repischak', NULL, 'unknown', NULL, '2017-01-01', 'year', 'appointed', 'urbanmilwaukee.com/pressrelease/governor-walker-appoints-racine-county-judge-2; wicourts.gov/news/thirdbranch/docs/winter17.pdf'),
  ('0ac7b2c1-e4b4-4589-80d1-40c78b032272', '1349f478-b02b-427a-9837-8822673133c5', 'e9ebea06-a32d-414c-8954-c617612e804b', 'Amy Vanderhoef', NULL, 'unknown', NULL, '2023-07-01', 'day', 'appointed', 'racinecountyeye.com/2023/07/21/vanderhoef-sworn-in-clerk-of-court/; legis.wisconsin.gov/LRB/media/ew3pg5v4/2025210-officials-and-employees.pdf'),
  ('82475d2c-2ec5-4e5f-b5cb-21bd1ba18051', '106bd9ff-a2bd-4d78-bac9-eb10fae5f52c', 'bc2d1306-819b-4752-9e6a-0d9b1424bf78', 'Wendy M. Christensen', NULL, 'unknown', NULL, '2009-01-05', 'day', 'elected', 'racinecountyeye.com/2024/08/19/racine-county-executive-election/; docs.legis.wisconsin.gov/misc/lrb/blue_book/2007_2008/845_local.pdf'),
  ('3185b499-7c6b-48a2-86d4-70689da2df50', '0a695784-7fe4-4545-bf90-9e1770db5709', '60984e79-cf06-4e44-88d9-a3e563ede73a', 'Ralph Malicki', NULL, 'unknown', NULL, '2024-12-01', 'month', 'elected', 'racinecountyeye.com/2024/12/19/malicki-racine-county-executive/; wgtd.org/news/ralph-malicki-defeats-wendy-christensen-special-election-racine-county-exec'),
  ('2c13663a-f59d-43f7-b781-ba416e4882a2', 'e444877d-286c-4bc8-93c8-c48fe5f6dbf2', 'fb0666a8-7a2c-4e89-b33f-fcfc59fd0ef9', 'Patricia J. Hanson', NULL, 'unknown', NULL, '2017-01-02', 'day', 'elected', 'racinecountyeye.com/2016/04/26/district-attorney-wont-seek-re-election/; docs.legis.wisconsin.gov/misc/lrb/blue_book/2017_2018/190_officials_in_government_and_politics.pdf'),
  ('a9712a76-ce61-4f19-82b5-f1593b272847', 'b2c0c382-3787-49e1-86ff-d77331479d1d', 'dc1304c5-07d8-4287-9bc6-3a626aca7d4a', 'Karie L. Pope', NULL, 'unknown', NULL, '2021-01-04', 'day', 'elected', 'racinecountyeye.com/2020/10/19/karie-pope-racine-county-register-of-deeds/; docs.legis.wisconsin.gov/misc/lrb/blue_book/2021_2022/190_officials_and_employees.pdf'),
  ('34aec7b9-c666-4505-b5c4-2496b60b4b8f', 'b5485814-7374-44bc-a8da-f2e7188c01fe', '8c29e280-6fe9-4b24-b104-317f4e08214f', 'Christopher Schmaling', NULL, 'unknown', NULL, '2011-01-03', 'day', 'elected', 'racinecountyeye.com/2026/01/09/sheriff-schmaling-retirement-2026/; docs.legis.wisconsin.gov/misc/lrb/blue_book/2007_2008/845_local.pdf'),
  ('e31f3885-8d01-4975-a636-6e1d440354fc', '6db3253f-780a-415a-8916-33075660deca', '12a2c46a-0c2c-4dd4-a65e-cfae921107e5', 'Benjamin Jones', NULL, 'unknown', NULL, '2025-01-01', 'year', 'appointed', 'content.govdelivery.com/accounts/WIGOV/bulletins/3e15a82; courts.danecounty.gov/Judges'),
  ('86b822c8-5a92-465d-9cd9-a1c46a020fa2', '9d9c59af-799b-4af1-83b0-6a531eb21f74', '72a014b6-4fdc-439d-9010-be9fbe79559b', 'Ellen Berz', NULL, 'unknown', NULL, '2012-01-01', 'year', 'appointed', 'wicourts.gov/news/thirdbranch/docs/spring12.pdf; wpr.org/news/wisconsin-supreme-court-suspends-dane-county-judge-ellen-berz'),
  ('6fd2ce3b-6cbc-4d04-8d75-486b2f1ae8a6', '963e2a29-517c-4db1-acbd-d525892dec30', '147dffdd-6fa5-4736-849e-de6079d28469', 'Ann Peacock', NULL, 'unknown', NULL, '2023-01-01', 'year', 'appointed', 'content.govdelivery.com/accounts/WIGOV/bulletins/368780d; courts.danecounty.gov/Judges'),
  ('2d39f885-4760-4b49-9701-681eafe211d6', '76008e64-394b-4177-8a8e-9a032fc8e388', 'cdde6d57-f25a-4ed1-9bf2-b6efa195c54f', 'Julie Genovese', NULL, 'unknown', NULL, '2009-08-01', 'day', 'elected', 'docs.legis.wisconsin.gov/misc/lrb/blue_book/2009_2010/700_judicial.pdf; wicourts.gov/news/thirdbranch/apr24/genovese.htm'),
  ('ae6d06d3-af58-4f05-8a53-0b42914cc825', '8c8737bd-6cce-4ef7-a5c1-16144c5aafa0', '3318b99d-e04f-4c1e-a19d-a8c61e63c305', 'John Hyland', NULL, 'unknown', NULL, '2016-08-01', 'day', 'elected', 'elections.countyofdane.com/Election-Result/87; docs.legis.wisconsin.gov/statutes/statutes/753/01'),
  ('0d1df8eb-2a1e-45c1-b3fb-a9ed553e04e5', 'f01c8a92-83e8-4a0f-b1d8-1b75f8f773ca', 'ccf988b7-7077-4e80-8d16-8eb160725767', 'Stephen Ehlke', NULL, 'unknown', NULL, '2009-01-01', 'year', 'appointed', 'wicourts.gov/news/thirdbranch/docs/fall09.pdf; wicourts.gov/news/thirdbranch/may26/ehlke.htm'),
  ('d197ebbe-8da3-4433-a452-fb7313932e50', '55cefc5b-0f43-48ad-9b00-eebdde27723f', '6e906ce1-91e5-4b6b-bef2-e10b40f3285c', 'Rhonda Lanford', NULL, 'unknown', NULL, '2013-08-01', 'day', 'elected', 'docs.legis.wisconsin.gov/misc/lrb/blue_book/2013_2014/700_judicial.pdf; elections.countyofdane.com/Election-Result/64'),
  ('46ec5ee8-1b1a-414f-a5c1-1e99f555ad44', 'dbf99e3b-ff85-492b-86c3-1383fc074e73', 'ee9e8ed1-a04f-43d4-b55e-536e58d18a2a', 'David Conway', NULL, 'unknown', NULL, '2020-01-01', 'year', 'appointed', 'content.govdelivery.com/accounts/WIGOV/bulletins/29ba1e8; courts.danecounty.gov/Judges'),
  ('d0568201-e4bd-4900-9f1f-5741392abfe5', 'f20ef90e-04e1-401a-a29f-4c3d540d9475', '2ebcb9b4-f053-49cf-869f-98551ddeeb2a', 'Payal Khandhar', NULL, 'unknown', NULL, '2024-01-01', 'year', 'appointed', 'content.govdelivery.com/accounts/WIGOV/bulletins/3a287ac; wicourts.gov/news/thirdbranch/jun24/appointments.htm'),
  ('2aac7308-ddeb-4b1d-b61d-687a2485e9d9', '0a8f2aa6-4202-4609-8555-74b98322522e', 'b58274e7-4581-4e2a-9bc9-6baba795785a', 'Diane Schlipper', NULL, 'unknown', NULL, '2022-08-01', 'day', 'elected', 'elections.countyofdane.com/Election-Result/142; docs.legis.wisconsin.gov/statutes/statutes/753/01'),
  ('d6b87045-6606-438f-8646-c2112628e872', 'e9a3e6e3-497d-4614-a88b-11958e2d6473', '8a0b038c-e96a-401d-bd29-36d9464029a0', 'Everett Mitchell', NULL, 'unknown', NULL, '2016-08-01', 'day', 'elected', 'madison365.com/everett-mitchell-elected-to-dane-county-judge/; elections.countyofdane.com/Election-Result/87'),
  ('f2f5ef2c-94c2-468d-9533-115d0c7918c5', 'dcd51f03-f420-43a8-961f-63e56a5a31fe', '081bd3e0-9396-42d1-81fb-93f7fbb266f3', 'Nicholas McNamara', NULL, 'unknown', NULL, '2009-01-01', 'year', 'appointed', 'wicourts.gov/news/thirdbranch/docs/summer09.pdf; wicourts.gov/news/thirdbranch/may26/mcnamara.htm'),
  ('d2a44f22-9f0a-4164-936c-50421616bd1f', 'cf337890-cbac-41c3-91e3-d2c421b7d5b7', '6129cb24-fc22-4d80-93ec-e9323ac51d10', 'Nia Trammell', NULL, 'unknown', NULL, '2020-01-01', 'year', 'appointed', 'content.govdelivery.com/accounts/WIGOV/bulletins/29ba1e8; courts.danecounty.gov/Judges'),
  ('064ec9ea-d0ab-4336-aa22-ff2ec0eab2aa', '6ebdb7b0-2951-401f-8141-fd8122b47188', '7ad15c39-de09-4b25-a0ff-7c2e273d5990', 'Mario White', NULL, 'unknown', NULL, '2020-01-01', 'year', 'appointed', 'content.govdelivery.com/accounts/WIGOV/bulletins/28eaca6; wicourts.gov/news/view.jsp?id=1269'),
  ('f96a2193-b366-469e-8813-dd537d6262fd', '7a3fd23c-502f-48a2-a000-be0621712c6b', 'ed3f88e9-7421-4138-8813-b5526994e369', 'Stephanie Hilton', NULL, 'unknown', NULL, '2025-01-01', 'year', 'appointed', 'content.govdelivery.com/accounts/WIGOV/bulletins/3dd86f7; wicourts.gov/news/thirdbranch/may25/danejudges.htm'),
  ('24d98146-9bb7-40fb-aac9-c680d907b319', '09b17eb4-cb6e-478d-918c-13c2d5e7e4c1', 'bffdfd3e-e48a-444f-ab96-7c97433e7e4d', 'Jacob Frost', NULL, 'unknown', NULL, '2020-01-01', 'year', 'appointed', 'content.govdelivery.com/accounts/WIGOV/bulletins/28f47f5; wicourts.gov/news/view.jsp?id=1269'),
  ('abbb1c88-bc42-4309-b9a0-833278bcd04f', '1b6b526e-ffe6-45b6-9c74-8f929a6aa4e1', 'b12119cb-4b5e-4b15-b2ee-663f29ff5f99', 'Jeff Okazaki', NULL, 'unknown', NULL, '2024-01-29', 'day', 'appointed', 'wislawjournal.com/2023/12/21/dane-county-judiciary-appoints-internet-tech-specialist-as-new-clerk-of-circuit-court/; elections.countyofdane.com/Election-Result/197'),
  ('2d7bbd9d-8ed3-45fa-85cc-a5c7e1c92089', '08555a95-9b5a-40cf-982f-88d4fd9c47d3', 'd97c85be-f953-47aa-9728-42c175a57b8f', 'Scott McDonell', NULL, 'unknown', NULL, '2013-01-07', 'day', 'elected', 'clerk.danecounty.gov/About-Scott; danecounty.gov/PressDetail/7871'),
  ('5a8a81a6-8a09-44df-86ae-9a390b02447f', '9ce325b4-5f8a-4182-9ee0-e83993bd4dd7', '9d6d4748-2608-42c4-96d1-21e351bc12d2', 'Adam Gallagher', NULL, 'unknown', NULL, '2013-01-07', 'day', 'elected', 'docs.legis.wisconsin.gov/misc/lrb/blue_book/2013_2014/845_stats_local.pdf; docs.legis.wisconsin.gov/misc/lrb/blue_book/2011_2012/845_stats_local.pdf'),
  ('d6bfd0bd-4439-4670-b86c-20185f23228a', 'f625b721-0bd5-413e-83ad-45f2c8a9d439', 'b3772e51-7808-4166-acb5-26f3e0a86a58', 'Kristi Chlebowski', NULL, 'unknown', NULL, '2007-01-01', 'day', 'elected', 'exec.danecounty.gov/PressDetail/7146; docs.legis.wisconsin.gov/statutes/statutes/59/iv/20'),
  ('8f31e473-269d-480d-bce9-6a371ece586c', '24b26b30-e763-4b18-a422-b3e1b321ffaa', '58c5b775-d867-417a-9688-653490a7d04d', 'Kalvin D. Barrett', NULL, 'unknown', NULL, '2021-05-10', 'day', 'appointed', 'urbanmilwaukee.com/?p=598621; content.govdelivery.com/accounts/WIGOV/bulletins/2ca53e0'),
  ('8beb88cc-c2cc-4154-9ae7-7e523dbc413e', '9dc798c5-09b7-4d9d-bf8f-e79b0f8c0f74', '4cf416b9-3de6-4c73-9c4d-5beb00cdcd35', 'Josh Kaul', NULL, 'unknown', '2027-01-03', '2019-01-07', 'day', 'elected', 'wisdoj.gov/Pages/AboutUs/leadership.aspx; wuwm.com/news/2019-01-08/new-attorney-general-josh-kaul-says-hell-pursue-priorities-despite-lame-duck-session'),
  ('ee0619fe-3d33-4660-8d00-d3522329b2a2', '5f79c703-135e-4292-8198-bf113358a8d9', '642b03aa-f4da-473a-b1c8-c433adedc6ba', 'Sara Rodriguez', NULL, 'unknown', '2027-01-03', '2023-01-03', 'day', 'elected', 'content.govdelivery.com/accounts/WIGOV/bulletins/340301b; ltgov.wisconsin.gov/'),
  ('299198be-07ac-49ad-8d90-3f16efd10ee1', '9547b530-f40b-4802-b621-fb64571670e4', '18a1447b-4edb-4e23-a738-3bd3d88f262c', 'Sarah Godlewski', NULL, 'unknown', '2027-01-03', '2023-03-18', 'day', 'appointed', 'content.govdelivery.com/accounts/WIGOV/bulletins/34f5349; sos.wi.gov/'),
  ('8a2da08b-ce58-412d-99fd-7b0bdf4ee029', 'c8e496a6-58d6-475a-b6b7-4bf2f15d657b', '4db1695c-0a9d-4809-a146-a1466ba5d66e', 'John Leiber', NULL, 'unknown', '2027-01-03', '2023-01-03', 'day', 'elected', 'statetreasurer.wi.gov/Pages/About/Office.aspx'),
  ('66c5cb50-1f6b-4c46-a1a9-e9ae48867b7a', 'c52c91ca-a08f-4b8b-a26e-7971a25b52a0', '41c4e907-7d3e-407d-b377-9f27f6b664ef', 'Malik Frazier', NULL, 'unknown', NULL, '2025-04-15', 'day', 'elected', 'racinecountyeye.com/2025/04/15/racine-common-council-2025-leadership-election/; cityofracine.granicus.com/boards/w/cf1d7b8b8a0361db/members/867800'),
  ('ad5f5292-9f6c-4f22-a9ff-48c8dc9be217', 'afcc665d-1d0a-4bc5-a681-b535801aa044', '43e869b7-e56d-4577-932b-0f6956bcf009', 'Sam Peete', NULL, 'unknown', NULL, '2020-12-01', 'day', 'appointed', 'cityofracine.granicus.com/boards/w/cf1d7b8b8a0361db/members/867813; racinecountyeye.com/2020/11/14/racine-common-council-open-seat/'),
  ('b1f447e6-44eb-4bba-9648-5acd9130a3b8', 'a9762952-cb70-4546-8862-a4cba2137c1f', '6af0d875-65b5-44f1-8079-f40b6ba6dfc8', 'Mary Land', NULL, 'unknown', NULL, '2022-09-06', 'day', 'appointed', 'cityofracine.granicus.com/boards/w/cf1d7b8b8a0361db/members/867763; racinecountyeye.com/2023/04/04/2023-election-results-racine-alder/'),
  ('36b1ba2e-90b4-4fe8-84e1-89e2c7adec0e', '144aea3e-8903-4a38-b509-d46cc0c47b21', '5fde9408-d6f5-4282-bbd2-18390fdd844a', 'Rocco DeMark', NULL, 'unknown', NULL, '2026-04-21', 'day', 'elected', 'journaltimes.com/news/local/government-politics/article_cea2a2c6-bade-4732-823c-753bd10e545a.html; racinecountyeye.com/2026/04/07/racine-common-council-results-2026/'),
  ('4721dd98-650b-4b19-9cfc-695d23d3862d', '6c040b24-d9cc-48ad-8271-3cfead5a6c5d', '4bc809d4-b2bd-4830-a338-5f3d3d1ce81d', 'Renee Kelly', NULL, 'unknown', NULL, '2023-04-18', 'day', 'elected', 'cityofracine.granicus.com/boards/w/cf1d7b8b8a0361db/members/1774867; racinecountyeye.com/2023/04/04/2023-election-results-racine-alder/'),
  ('6f360cf7-2c41-458f-9471-6cbbda7cddf6', 'b9ff7e84-79b3-45a1-b9c6-b6b303771b14', '754ac3f4-119a-4cdb-9b98-4fc819a41986', 'Marlo Harmon', NULL, 'unknown', NULL, '2024-10-01', 'month', 'appointed', 'racinecountyeye.com/wp-content/uploads/2024/10/10219_A_Common_Council_24-10-15_Meeting_Agenda.pdf; racinecountyeye.com/2024/11/26/april-2024-election-candidate-list/'),
  ('ed9004cd-82e4-4d73-807c-feee47d6aef1', '951d059a-0cf5-46ba-9eda-fb96cbe1da8b', 'd1a26896-7270-406b-87d3-7a236a21c4c7', 'Nathan Pabon', NULL, 'unknown', NULL, '2025-04-15', 'day', 'elected', 'racinecountyeye.com/2025/04/15/racine-common-council-2025-leadership-election/; cityofracine.granicus.com/boards/w/cf1d7b8b8a0361db/members/1857835'),
  ('e0a11b86-0226-48c7-8131-61e2d983e77f', '21a99682-c016-4eb1-850b-3bf07818596d', 'd8816d1d-7ece-4703-9150-9975e9cd924f', 'Alyson Weiss', NULL, 'unknown', NULL, '2026-04-21', 'day', 'elected', 'journaltimes.com/news/local/government-politics/article_cea2a2c6-bade-4732-823c-753bd10e545a.html; racinecountyeye.com/2026/04/07/racine-common-council-results-2026/'),
  ('508cb8b4-e4ca-4b01-a1c3-18f8b02d8c22', '433fcd8d-29dd-44e9-8d99-5f5a2f72ca7b', '090f52f0-27df-4ca0-89fd-f69a4471ddb3', 'Olivia Turquoise Davis', NULL, 'unknown', NULL, '2023-04-18', 'day', 'elected', 'racinecountyeye.com/2023/04/19/mayor-mason-8-aldermen-sworn-in/; cityofracine.granicus.com/boards/w/cf1d7b8b8a0361db/boards/28044'),
  ('fdd8f4a1-9ee3-426f-8d42-3180d6c39840', '359c3243-f328-4cfd-b13a-0c319acf1b6d', '33fc44c3-ff86-404b-8693-09d0cb15d31b', 'David L. Maack', NULL, 'unknown', NULL, '2024-04-16', 'day', 'elected', 'racinecountyeye.com/2024/04/02/maack-4th-racine-common-council/; cityofracine.granicus.com/boards/w/cf1d7b8b8a0361db/members/1857440'),
  ('e25193d0-d87a-4d60-8896-f44e126c3f11', 'bc8463aa-5db8-41cd-a3cb-34608e9f9a7c', '364d3ed0-3f1c-466d-8f6e-57a8884757cf', 'Jens Jorgensen', NULL, 'unknown', NULL, '2025-04-15', 'day', 'elected', 'racinecountyeye.com/2025/04/15/racine-common-council-2025-leadership-election/; cityofracine.granicus.com/boards/w/cf1d7b8b8a0361db/members/1847316'),
  ('95d379cd-7ca4-44a7-bd87-fbc72cf41a65', 'e13f9358-153f-4358-9f31-3238b05f71bb', '6a762140-441d-44ff-8a75-55c5ab955486', 'Sandy Weidner', NULL, 'unknown', NULL, '2024-04-16', 'day', 'elected', 'cityofracine.granicus.com/boards/w/cf1d7b8b8a0361db/members/867775; racinecountyeye.com/2024/01/08/weidner-run-unopposed-6th-district/'),
  ('7f43e77d-7101-4490-9e3d-8d0020743448', '47cdf9e8-d5f8-4cb3-aeab-8d8ef1be4909', '0a3baecb-313e-480c-9310-652bd8cead8b', 'Maurice Horton', NULL, 'unknown', NULL, '2018-11-06', 'day', 'appointed', 'cityofracine.granicus.com/boards/w/cf1d7b8b8a0361db/members/865956; racinecountyeye.com/2018/09/19/city-seeks-applicants-to-serve-out-alderman-ray-dehahns-term/'),
  ('d370fe7d-ba0c-49f1-ac43-0345be4ed06d', '6bd87474-91f1-4381-bdfe-b54de0477497', '59134816-74df-4485-9393-5e69b8fae77c', 'Brittany Hodges', NULL, 'unknown', NULL, '2026-04-21', 'day', 'elected', 'journaltimes.com/news/local/government-politics/article_cea2a2c6-bade-4732-823c-753bd10e545a.html; racinecountyeye.com/2026/04/07/racine-common-council-results-2026/'),
  ('b9a60373-0872-46b4-bc90-e3d4280ecceb', '7cd80dd2-bbc6-4ae0-8445-b8688bf19c47', 'f0e00514-db39-43b8-8ab1-0f39da659a52', 'Grace Allen', NULL, 'unknown', NULL, '2025-04-15', 'day', 'elected', 'racinecountyeye.com/2025/04/15/racine-common-council-2025-leadership-election/; cityofracine.granicus.com/boards/w/cf1d7b8b8a0361db/members/1730134'),
  ('b78d7283-7afe-45d6-8c71-6bbb01ae077d', '6cd02c2b-6bca-4b74-9703-0917872bf3f7', 'cba1b22e-c377-4bdd-9623-7db920937be6', 'Cory Mason', NULL, 'unknown', NULL, '2017-11-07', 'day', 'elected', 'racinecountyeye.com/2026/11/06/cory-mason-not-seeking-reelection/'),
  ('f45f393b-06fd-464a-a073-573847a9e5be', '92708732-1257-4f34-9df4-5a8516a0a1dd', 'acf4b4f2-fbf3-4f6b-98e1-f9e2cb722bd4', 'Shad Branen', NULL, 'unknown', NULL, '2021-04-20', 'day', 'elected', 'burlington-wi.gov/Archive.aspx?ADID=4476; burlington-wi.gov/Archive.aspx?ADID=7091'),
  ('02d98501-9805-483a-88c9-1bbb959267c1', '19754426-3aef-49fd-a743-c2d67f3ebf94', 'a2a642e1-0f15-4adb-b1fd-d55ae4fac261', 'Andrea Brewer', NULL, 'unknown', NULL, '2026-04-21', 'day', 'elected', 'burlington-wi.gov/Archive.aspx?ADID=7461; docs.legis.wisconsin.gov/document/statutes/62.09'),
  ('08d04038-c203-46a6-8af7-3388f16ce5c3', '6ee76f02-5fab-4d81-8d2f-1bb45d935bec', '63787210-1de9-4742-9fc8-6e45ddfd2dca', 'Phil Hein', NULL, 'unknown', NULL, '2024-04-16', 'day', 'elected', 'burlington-wi.gov/Archive.aspx?ADID=5705; docs.legis.wisconsin.gov/document/statutes/62.09'),
  ('4048eb57-a1af-48e0-b02e-f00c71cbaaf4', '776145b1-6634-44b3-b701-0e348473098e', '130762ec-51a6-40ad-b3e8-819798de9c1c', 'Judi Adams', NULL, 'unknown', NULL, '2023-04-18', 'day', 'elected', 'burlington-wi.gov/Archive.aspx?ADID=5338; docs.legis.wisconsin.gov/document/statutes/62.09'),
  ('9c39fe7e-c463-4317-96a5-70b9407f5ad3', '04b58fa6-8ec8-4d2b-8582-ae70dbbdab22', '4ac5d0e7-d5f1-4369-9af6-4b330c486300', 'David K. Thompson', NULL, 'unknown', NULL, '2024-06-04', 'day', 'appointed', 'burlington-wi.gov/Archive.aspx?ADID=6772; burlington-wi.gov/Archive.aspx?ADID=7091'),
  ('4e42098a-0b25-497e-846f-e515eaf6176d', '86d17865-356a-46f8-b1fb-c71af7f9a3d9', '5e989e43-c303-403e-87c4-2db6027df6b9', 'Katie Mooney', NULL, 'unknown', NULL, '2026-04-21', 'day', 'elected', 'burlington-wi.gov/Archive.aspx?ADID=7461; docs.legis.wisconsin.gov/document/statutes/62.09'),
  ('357b54b8-5974-4a22-8640-3721e8e37c46', 'f51c85d1-88b2-4a44-8c68-0cd0e72bd2bd', 'af4897f0-630b-4207-85f7-fd59b3feaf44', 'Bill Smitz', NULL, 'unknown', NULL, '2021-04-20', 'day', 'elected', 'burlington-wi.gov/Archive.aspx?ADID=4476; burlington-wi.gov/Archive.aspx?ADID=5338'),
  ('aba33c48-0ac9-43f0-b350-f8772d4878f2', 'f64a25b4-cc2f-48fa-8910-dec51d8bcce9', 'e1b290e5-1de6-425e-9c26-8e0dee51303d', 'Tom Preusker', NULL, 'unknown', NULL, '2012-04-17', 'day', 'elected', 'burlington-wi.gov/Archive.aspx?ADID=911; burlington-wi.gov/Archive.aspx?ADID=4125'),
  ('752eb132-18b9-48d3-9f22-4d995bb567f1', '8f00793e-5c19-485d-a3b0-cd7802157608', '3a6f70cc-d15f-4c4a-9852-3f9ef9c1f30f', 'Jon Schultz', NULL, 'unknown', NULL, '2024-04-16', 'day', 'elected', 'burlington-wi.gov/Archive.aspx?ADID=5705; docs.legis.wisconsin.gov/document/statutes/62.09'),
  ('6d24f535-4998-453b-a842-e143a0193185', '13b01734-2244-46b3-ad42-86d0315a9bc5', 'eaf70b30-4115-4d77-ba1a-346ddebb6f2d', 'Jeff Rice', NULL, 'unknown', NULL, '2025-04-15', 'day', 'elected', 'files.heygov.com/townofburlington.com/meetings/me_01kptyq4rbx5nf9hhctexpp5gb/2025-04-15-town-annual-meeting.pdf; docs.legis.wisconsin.gov/document/statutes/60.30'),
  ('a1c99954-ccf0-46c0-beb6-c7a6ff942965', 'ff42fa35-69c3-42aa-b9ea-ee84996b6ed1', '0912ddb5-7af3-42a7-93c0-ac05d0898be5', 'Steve Swantz', NULL, 'unknown', NULL, '2025-05-08', 'day', 'appointed', 'files.heygov.com/townofburlington.com/meetings/me_01k88xgt4gsm0haada0p926xap/2025-05-08-tb-minutes.pdf; files.heygov.com/townofburlington.com/meetings/me_01k88xjkn6m5jep5wa8cahwqn7/2025-04-22-tb-minutes.pdf'),
  ('5a976ad5-e3ee-4ab4-876a-1dd3297627d6', '8a2ac0e8-cf73-4ebc-81e5-12e7ef804256', '173bbd00-66df-4cbc-b215-96c433eb97c1', 'Jason Ketterhagen', NULL, 'unknown', NULL, '2023-06-08', 'day', 'appointed', 'files.heygov.com/townofburlington.com/meetings/me_01k8en20pyf1k1yqvch2vee4zh/2023-06-08-tb-minutes-special-approved.pdf; files.heygov.com/townofburlington.com/meetings/me_01knj585jfarf5aeqbvara4snr/2026-04-07-mboc-minutes.pdf'),
  ('5a342b67-20ce-484b-808c-bff18f395f9d', 'fdd89340-884e-484c-bb2a-e3f9b47de9a0', '70b3431f-5e8c-4b9b-9ee9-b0a36d0e169d', 'Paul Kobernick', NULL, 'unknown', NULL, '2026-04-21', 'day', 'elected', 'files.heygov.com/townofburlington.com/meetings/me_01knj585jfarf5aeqbvara4snr/2026-04-07-mboc-minutes.pdf; files.heygov.com/townofburlington.com/meetings/me_01kpbehjp8q680fg5mvr3fkx0a/2026-04-21-town-annual-minutes-draft.pdf'),
  ('61d547bc-1186-4fc3-b92d-9dfcd455b841', 'e56b4563-2b84-452a-acb2-0be3ceba427e', '4c1faaa7-d9d6-4be0-bed5-98b978b24d65', 'Neal Czaplewski', NULL, 'unknown', NULL, '2025-04-15', 'day', 'elected', 'files.heygov.com/townofburlington.com/meetings/me_01k88xjkn6m5jep5wa8cahwqn7/2025-04-22-tb-minutes.pdf; docs.legis.wisconsin.gov/document/statutes/60.30'),
  ('51aa1839-7621-439b-bab0-fa75915a3375', '63abf4d0-ed08-411c-8c8e-d502e4412842', '1e9cfb52-535f-4d3e-932f-a2823dba51ee', 'Jared Guillien', NULL, 'unknown', NULL, '2018-01-01', 'year', 'unknown', 'files.heygov.com/townofdoverwi.com/meetings/file_01m48wb3bndsfnwhvnsy240ak4/MINUTES%20September%2014%202026%20TOWN%20BOARD%20MEETI; recallelections.blogspot.com/2018/08/'),
  ('46d3d81a-4a84-42dd-9bf6-72e260bf5ee0', '45c30b1e-939b-4163-8bda-ffbb490b1dd2', 'eef2957a-fce1-4eb7-ba50-f9f9cacdc8f5', 'Sam Stratton', NULL, 'unknown', NULL, '2018-01-01', 'year', 'elected', 'recallelections.blogspot.com/2018/08/; recallelections.blogspot.com/2018/07/'),
  ('d4120488-ad23-4832-ba69-4777191b1a59', '3b814fa0-c74e-4915-ae7a-ef826d3300d7', '4572374d-831e-4da4-8aee-a0b09751fd4e', 'Fran Martin', NULL, 'unknown', NULL, '2018-04-17', 'day', 'elected', 'caledonia-wi.gov/board; racinecountyeye.com/2026/04/07/caledonia-vote-results-april-2026/'),
  ('d92c50e0-c8a4-43a6-b9ec-855ae1169d73', '99fa1a17-73b4-418c-b8ac-a942f0c25f84', 'bd964786-3c0d-4972-9a84-3f30dde47244', 'Lee Wishau', NULL, 'unknown', NULL, '2006-04-18', 'day', 'elected', 'caledonia-wi.gov/board; racinecountyeye.com/2026/04/07/caledonia-vote-results-april-2026/'),
  ('83d10b2e-b344-4a89-a121-bd2106ccd576', '3ea2a666-643d-4518-b19c-81cd3f61fd34', 'c572a7be-98ee-45a4-807b-3ce6dc101aac', 'Prescott Balch', NULL, 'unknown', NULL, '2026-01-01', 'year', 'unknown', 'tmj4.com/news/local-news/in-your-community/racine-county/caledonia-residents-welcome-villages-decision-to-end-flock-contract-in-20; tmj4.com/news/local-news/in-your-community/racine-county/caledonia-residents-react-following-village-presidents-resignation'),
  ('37798c21-2f1c-438f-9c78-3f0522b05df8', '397b57a0-6dfc-41fe-b39f-e42fe0e40f9c', '360ff06b-cbe4-4b13-b60c-ab51ac08e73f', 'David Karas', NULL, 'unknown', NULL, '2024-07-22', 'day', 'appointed', 'mtpleasantwi.gov/AgendaCenter/ViewFile/Minutes/_07222024-1075'),
  ('4c98e3c4-5d2f-498e-9203-17b31a05e5c5', '1d3dabab-3ecf-46e0-8a5e-34be8a7d27b9', 'b3d5df84-d2bf-4739-bd6f-9e4e214072bb', 'Gina Cefalu-Paulick', NULL, 'unknown', NULL, '2025-11-10', 'day', 'appointed', 'mtpleasantwi.gov/AgendaCenter/ViewFile/Agenda/_12082025-1281; mtpleasantwi.gov/AgendaCenter/ViewFile/Agenda/_11102025-1275'),
  ('031d544a-a1b3-4bd2-8912-d0f6e83675e0', 'cf909d3f-2395-4a9e-856f-367302829ef5', '23575c7d-0e53-4209-8200-f4720a7fc6bf', 'Nancy Washburn', NULL, 'unknown', NULL, '2021-04-20', 'day', 'elected', 'racinecountyeye.com/2023/01/03/4-mount-pleasant-village-board-seat/; mtpleasantwi.gov/AgendaCenter/ViewFile/Minutes/_04122021-521'),
  ('c5337a97-a19c-43fc-a70c-1316060f6d0b', 'a672a629-7be8-415d-8015-146b4e130685', '53fe7d5b-4841-491e-abfb-9adb9b065eac', 'Denise Anastasio', NULL, 'unknown', NULL, '2020-04-21', 'day', 'elected', 'racinecountyeye.com/2020/04/13/racine-county-spring-election-results/; docs.legis.wisconsin.gov/document/statutes/61.23'),
  ('e04b1eed-d218-4f88-84c2-83bafca8d6f5', 'd2fac01d-7489-4932-89e9-e3b0e3640fe7', '351f3e43-41bb-4b95-8ed1-d47b13fb9c83', 'Ram Bhatia', NULL, 'unknown', NULL, '2018-04-01', 'month', 'elected', 'patch.com/wisconsin/mountpleasant/election-2018-mount-pleasant-village-trustee-races; racinecountyeye.com/2023/01/03/4-mount-pleasant-village-board-seat/'),
  ('70a3e314-9d65-4ff4-8967-f2ce7beb09eb', '99f0eae3-5f96-475a-b3c3-b4df2a7695fc', '417972f7-e3c2-4932-a6b8-a03749cab724', 'Jim Venturini', NULL, 'unknown', NULL, '2023-08-28', 'day', 'appointed', 'mtpleasantwi.gov/AgendaCenter/ViewFile/Minutes/_08282023-929'),
  ('e82e921c-13f7-43e9-a430-805376e3099d', '4bbafa07-020e-4f89-8a72-6f427d47c069', 'cb818ead-932b-40c2-bbe3-5a20629933a1', 'David DeGroot', NULL, 'unknown', NULL, '2017-04-18', 'day', 'elected', 'racinecountyeye.com/2023/01/03/4-mount-pleasant-village-board-seat/; racinecountyeye.com/2017/04/04/2017-spring-election-results-racine-county/'),
  ('b5613974-6d9c-400d-93a6-3a091eb33e04', '96760409-2245-4934-97e3-97933f798aed', '55ef0471-2ede-40af-ba1b-cb06b5190b6e', 'Paul Schroeder', NULL, 'unknown', NULL, '2024-04-16', 'day', 'elected', 'northbay-wi.us/sites/default/files/uploads/minutes/04.08.2024-bot-minutes-final_0.pdf; docs.legis.wisconsin.gov/document/statutes/61.23'),
  ('511f7dc0-8f59-4cf7-80c1-acac7ff2f49d', 'be460b60-836d-4293-8231-ea1db59d39b7', '49d13d1f-3b27-49f3-a485-6f30c520a0db', 'Rocco Castellano', NULL, 'unknown', NULL, '2024-12-01', 'month', 'appointed', 'northbay-wi.us/sites/default/files/uploads/minutes/01.13.2025-village-caucus-minutes_0.pdf; northbay-wi.us/sites/default/files/uploads/minutes/12.24.2024-sum-minutes-_0.pdf'),
  ('592e9a36-be7d-47da-92c2-ef54ee6bb760', '02cf5cf0-3308-4db4-903c-50042a5eab77', 'edf20682-1f75-45af-94ce-f9743b115fe6', 'Roger Mellem', NULL, 'unknown', NULL, '2025-07-14', 'day', 'appointed', 'northbay-wi.us/sites/default/files/uploads/minutes/07.17.2025-bot-minutes_0.pdf'),
  ('9bbf2fc8-fd67-4d95-ae9e-57ad7d16c132', '73087f4d-3daf-4065-9b72-6a3e598cf7d1', '0bcb9493-a9bb-4158-8c52-bdeba82ab3b9', 'Brian Johnson', NULL, 'unknown', NULL, '2018-10-25', 'day', 'appointed', 'vil.ep.wi.us/wp-content/uploads/2018/11/10-25-18-BOT-Minutes.pdf; elmwoodparkwi.gov/AgendaCenter/ViewFile/Agenda/_12102026-35'),
  ('c89c829e-8ce6-4f34-9d86-52acf89fd718', '0c843cf1-0b1e-4610-9bd1-98776375daca', 'b02bf09e-6f8c-4926-b949-1e8e8bb38996', 'Laura Rude', NULL, 'unknown', NULL, '2024-01-01', 'year', 'appointed', 'vil.ep.wi.us/wp-content/uploads/2024/08/7-11-2024-BOT-Agenda.pdf; vil.ep.wi.us/2024/07/17/village-trustee-open-seat/'),
  ('37fcdf4a-7d9b-4b42-ae44-351085c410ed', 'a62d1b11-8044-47a0-a4ca-c28081e8fbe3', 'eaf9dba3-d5d2-48da-b116-f6ce344d392a', 'Kelli Stein', NULL, 'unknown', NULL, '2022-04-19', 'day', 'elected', 'vil.ep.wi.us/wp-content/uploads/2022/05/4-21-2022-BOT-Minutes.pdf; elmwoodparkwi.gov/AgendaCenter/ViewFile/Agenda/_12102026-35'),
  ('28748ad7-9e9b-4c8f-8f85-f5b73f4a1ad0', 'd8cdee35-5910-4c3c-a60f-9fe0843bd1b8', '09a8aee2-7058-4105-b203-8bfb8d8eb34c', 'Matt Seivert', NULL, 'unknown', NULL, '2026-04-01', 'month', 'elected', 'elmwoodparkwi.gov/AgendaCenter/ViewFile/Agenda/_04092026-28; elmwoodparkwi.gov/AgendaCenter/ViewFile/Agenda/_06182026-29'),
  ('b66ffb4c-9a19-4e50-85f6-e6cdfb5cc1bb', 'ce714870-9224-4ea3-91e3-aa0e55f938b9', '317cedfc-6f03-47c5-88ab-f0f5998e25fa', 'Barb Witek', NULL, 'unknown', NULL, '2023-05-01', 'month', 'appointed', 'vil.ep.wi.us/wp-content/uploads/2023/05/4-13-2023-BOT-Minutes.pdf; vil.ep.wi.us/wp-content/uploads/2023/05/5-18-2023-BOT-Agenda.pdf'),
  ('9d2ffd1d-313b-4bb3-9664-642253340b68', 'd513a57c-2c38-41a8-89c3-b78359abd40f', 'ef6b78e8-ae8c-4a13-8094-7532ec5b7a01', 'Ken Hinkle', NULL, 'unknown', NULL, '2017-06-08', 'day', 'appointed', 'vil.ep.wi.us/wp-content/uploads/2018/11/06-08-17-BOT-Minutes.pdf; elmwoodparkwi.gov/AgendaCenter/ViewFile/Agenda/_12102026-35'),
  ('9bca1d35-be1d-4a5c-b8db-5f7ed0917a6e', 'e4166382-4534-449e-930a-5a0a31b69a39', '66b0e419-86b8-41fb-93a7-37f39a0ee129', 'Ali Gasser', NULL, 'unknown', NULL, '2023-04-18', 'day', 'elected', 'vil.ep.wi.us/wp-content/uploads/2023/05/4-13-2023-BOT-Minutes.pdf; vil.ep.wi.us/wp-content/uploads/2023/11/7-13-2023-BOT-Minutes-PDF.pdf'),
  ('7a2cd6b9-01b4-4c4b-a49a-fd2fd69041d0', '945b5c00-7a52-47ec-9eb1-03aadb8914be', 'b213e62f-8447-4663-93fa-36b88bfa7434', 'Walter Davis', NULL, 'unknown', NULL, '2026-04-21', 'day', 'elected', 'racinecountyeye.com/2026/04/07/sturtevant-board-winners-april-2026/; racinecountyeye.com/2025/12/05/april-2026-election-seats-ballot/'),
  ('c8e9b20e-79e9-42ac-9e14-81fd5e5a81e4', 'bea5a9c3-479a-490f-8efa-2e7c10e24e69', 'e9ba60e1-5839-434f-9607-3d1b8989a0ff', 'Janet Ruffolo', NULL, 'unknown', NULL, '2026-04-21', 'day', 'elected', 'racinecountyeye.com/2026/04/07/sturtevant-board-winners-april-2026/; racinecountyeye.com/2025/12/05/april-2026-election-seats-ballot/'),
  ('5a06a72d-50d8-4ef4-b9b4-5f49b4398813', 'ff6e2e2b-0b00-4755-8b75-b7332487f763', 'ef642b2b-52b3-43fc-9a56-4c83a7e41a89', 'Kari Villalpando', NULL, 'unknown', NULL, '2019-04-01', 'month', 'elected', 'patch.com/wisconsin/mountpleasant/election-results-racine-caledonia-mount-pleasant-rusd-board; racinecountyeye.com/2024/11/26/april-2024-election-candidate-list/'),
  ('5229e226-700e-42cd-adfd-35cfc328fd8a', '4165290d-132d-4063-93e7-facef421535b', 'c1b6d9ad-2d3e-45a4-9d62-e32d624415dd', 'Brittany Welch', NULL, 'unknown', NULL, '2026-04-21', 'day', 'elected', 'racinecountyeye.com/2026/04/07/sturtevant-board-winners-april-2026/; racinecountyeye.com/2025/12/05/april-2026-election-seats-ballot/'),
  ('7720b233-853c-4434-956f-ee2f2b416798', '4fa7daa6-2ac5-4b7d-b54c-f7bf0c47bbec', '1efc52b2-35b4-415c-990c-188db2f3be1c', 'Mike Rosenbaum', NULL, 'unknown', NULL, '2025-09-30', 'day', 'appointed', 'journaltimes.com/news/local/government-politics/article_77d52195-1541-44db-a39f-d112520286e9.html; urbanmilwaukee.com/2025/09/21/sturtevant-will-keep-its-local-police-department/'),
  ('6d36ba5f-40ba-4d31-acf8-4d325ca90a93', '0c71e9e8-139e-4354-9f77-8331c4803e72', '3a57a274-492f-4450-adee-1a1fcde60ab9', 'James Westfall', NULL, 'unknown', NULL, '2025-05-08', 'day', 'appointed', 'windpoint.org/Documents/Government/Agenda%20and%20Minutes/Village%20Board/2025/May%20Meeting%20Minutes%20Village%20Board.pdf?t=202; windpoint.org/04_VB%20Meeting%20Minutes%20November%2012%2C%202026.pdf?t=202612151554110'),
  ('0e6db3a0-f2a1-408c-8892-0631a77fca27', '77112407-ca98-4a56-835d-d113a60127b7', 'db8b2d3c-d904-49b7-8662-eb330ba49339', 'Charlie Manning', NULL, 'unknown', NULL, '2024-11-14', 'day', 'appointed', 'windpoint.org/Documents/Government/Agenda%20and%20Minutes/Village%20Board/2024/4.%20Village%20of%20Wind%20Point%20VB%20Nov.%20Meet; windpoint.org/Images/Election%20Results%20-%2004.01.2025.pdf'),
  ('e7fdd840-0439-45a6-9f7b-3fce6bf04205', '50a2523b-34fd-4942-a07e-a2a1aea63679', 'c4beb3bd-95ea-4f5e-bfd9-719b5e09635e', 'Michael Fox', NULL, 'unknown', NULL, '2026-04-21', 'day', 'elected', 'windpoint.org/Unofficial%20Election%20Results%20-%2004.07.2026.pdf; docs.legis.wisconsin.gov/statutes/statutes/61/23'),
  ('78feaf37-8b57-4667-8f00-96623fb81fd3', 'fd680f3b-0be7-414a-a447-f6effa0e0ee6', '052a6a84-1792-4908-a270-455f54e58e0e', 'Linda Johnson', NULL, 'unknown', NULL, '2023-04-18', 'day', 'elected', 'windpoint.org/Documents/Government/Agenda%20and%20Minutes/Village%20Board/2023/Village%20Board%202023.05.11%20Minutes.pdf?t=202501; windpoint.org/Images/Election%20Results%20-%2004.01.2025.pdf'),
  ('28f0680c-5e25-461b-9a6c-1072e5dd8bbe', 'f20f076e-c3cf-4979-9c5d-d63bb229af61', '8eefcab6-9e8b-4308-8deb-1bc1f3cfe952', 'Mary Kay Hall', NULL, 'unknown', NULL, '2026-04-21', 'day', 'elected', 'windpoint.org/Unofficial%20Election%20Results%20-%2004.07.2026.pdf; docs.legis.wisconsin.gov/statutes/statutes/61/23'),
  ('80246c82-b59a-4e55-b3a8-1febaa7045b3', 'c66fa1df-72d8-4ba4-98ea-53e8f617759b', '8e225e01-be2f-48ad-876b-77c1bc85eee2', 'Carmen Gaspero', NULL, 'unknown', NULL, '2024-04-16', 'day', 'elected', 'windpoint.org/Documents/Government/Elections%20and%20Voting/Unoffical%20Election%20Results/Election%20Results%20-%2004.02.2024.pdf; windpoint.org/Documents/Government/Agenda%20and%20Minutes/Village%20Board/2024/VB%20Agenda%2004.16.2024.pdf'),
  ('5834ce31-748c-45b7-9fbb-825b0366358e', 'a516a90f-8c5c-410b-8011-490176f0f423', '30c7e2e0-5561-4229-a0c7-fd0e9931b090', 'Alison McCulloch', NULL, 'unknown', NULL, '2023-04-18', 'day', 'elected', 'windpoint.org/Documents/Government/Agenda%20and%20Minutes/Village%20Board/2023/Village%20Board%202023.05.24%20Minutes.pdf?t=202501; windpoint.org/Documents/Government/Agenda%20and%20Minutes/Village%20Board/2023/Village%20Board%202023.05.11%20Minutes.pdf?t=202501'),
  ('108f810c-53d2-483b-9ef7-398a5b225dc6', '44a22a00-fbe0-4137-bac7-b230fcce74fd', '47daa388-e956-4121-9574-343ae537cc9b', 'Mike Thelen', NULL, 'unknown', NULL, '2021-04-20', 'day', 'elected', 'raymondwi.com/api/blob/viewBlob?rf=t&i=PKGlVyXfYTbu%2F%252Bwxv4Q%252BjGsWg0ba5gvOoY%252BgRN2XFWYrcTcS9ih5Fjp8Vz2Am1nh; raymondwi.com/api/blob/viewBlob?rf=t&i=PKGlVyXfYTbu%2F%252Bwxv4Q%252BjIYMoshYRPv5PFvqhTjrls27kk4oQX%252BOpgAjz5W9DeYZ'),
  ('58ab74ae-4f75-4407-aa15-8d674e165831', 'f4eab6ba-b561-4a0e-83e0-f9fbfd3bef7f', '2137c0bd-9ef5-433c-ab98-39b48536cc93', 'Mark Gelhaus', NULL, 'unknown', NULL, '2025-04-15', 'day', 'elected', 'raymondwi.com/api/blob/viewBlob?rf=t&i=PKGlVyXfYTbu%2F%252Bwxv4Q%252BjGsWg0ba5gvOoY%252BgRN2XFWb142gHLTO9qz%2FUxH8kqTvL; raymondwi.com/api/blob/viewBlob?rf=t&i=PKGlVyXfYTbu%2F%252Bwxv4Q%252BjIYMoshYRPv5PFvqhTjrls3V21CVqXmJ5%252BUkHjIw%2FenJ'),
  ('f07e6026-6c33-412d-92c4-dcff65aa8684', 'efdd4e9a-e43d-4574-91e9-3ebae1131d01', 'e93ea1ea-8d33-4122-b9c5-4eab67a7b31a', 'Richard Paap', NULL, 'unknown', NULL, '2026-04-21', 'day', 'elected', 'raymondwi.com/api/blob/viewBlob?rf=t&i=8x0z4hkbWyJy1429V2pqycFU8NGnjPjT6JoZPjXLwzQXmAS1P0XcQfSUIxemMfId; racinecountyeye.com/2026/01/07/april-2026-election-candidates/'),
  ('4cf01310-6bda-4e0d-acd3-2a41d640a27a', '63a1fed7-55de-425a-8349-ae89c54af631', 'd489d211-0665-4a96-b9ef-9602dc518699', 'Doug Schwartz', NULL, 'unknown', NULL, '2019-04-01', 'month', 'unknown', 'raymondwi.com/api/blob/viewBlob?rf=t&i=PKGlVyXfYTbu%2F%252Bwxv4Q%252BjK4fElkR5i%2FKR7nGPiJxX8Upa3iGoAn40t4yFtA%2FMxic; mds.wi.gov/View/Incorporation?ID=6'),
  ('8ce32f8c-bbaf-47cb-9c59-7dc8bedc728a', '9fc9a6c4-919f-4d31-b502-06cbd9d4b273', '8bb2b02d-c1ad-422d-a8cc-a5fc533f07a5', 'Douglas White', NULL, 'unknown', NULL, '2025-04-15', 'day', 'elected', 'raymondwi.com/api/blob/viewBlob?rf=t&i=PKGlVyXfYTbu%2F%252Bwxv4Q%252BjGsWg0ba5gvOoY%252BgRN2XFWaVlhYY80RI1sF37s2D14RE; raymondwi.com/api/blob/viewBlob?rf=t&i=PKGlVyXfYTbu%2F%252Bwxv4Q%252BjIYMoshYRPv5PFvqhTjrls3V21CVqXmJ5%252BUkHjIw%2FenJ'),
  ('50a20826-abb7-48d8-a332-0382cb9c0f16', 'c9630573-4f75-4e28-b761-e6e56b91b819', '5e3523db-4afd-45b8-9644-c068882b820e', 'Sara Gloeckler', NULL, 'unknown', NULL, '2023-01-01', 'year', 'elected', 'villageofyorkville.com/wp-content/uploads/2023/07/VM-20230626.pdf; uniongrovewi.gov/news/posts/notice-of-spring-election/'),
  ('61945db2-7816-4589-9345-6eb840cdd195', 'd2a77e1a-5708-4df2-87d5-7942f9b1b2cf', 'fb2a83dc-437b-44f5-ba33-eda7000361fe', 'Kristy Boyle', NULL, 'unknown', NULL, '2024-04-16', 'day', 'elected', 'racinecountyeye.com/2024/04/04/racine-county-vote-totals-april-24/; uniongrovewi.gov/news/posts/notice-of-spring-election-2/'),
  ('d1db83ad-5836-4225-9080-62c7e59e08ca', '5fb56d68-3716-4f75-8468-5fad3cb9bef5', '3718b06a-f09e-427c-831e-726b3fcaa27e', 'Steve Peterson', NULL, 'unknown', NULL, '2025-04-15', 'day', 'elected', 'racinecountyeye.com/2025/01/08/candidates-april-2025-elections/; villageofyorkville.com/wp-content/uploads/2025/01/VM-20250113-Joint-UG-Yorkville-Special-Mtg.pdf'),
  ('d5671363-f245-4a37-9706-c2b8cfb79230', 'bed2a2d8-491c-4f51-a2ca-a0de3e2df98f', '3ddca347-2cf8-4163-abb1-7b2480c86958', 'Adam Graf', NULL, 'unknown', NULL, '2020-04-21', 'day', 'elected', 'uniongrovewi.gov/media/cpeoehcl/spring-election-results-200407.pdf; uniongrovewi.gov/news/posts/spring-election-updates-absentee-voting-strongly-encouraged/'),
  ('e39ee168-b642-4fd0-b555-9f156efdcc71', '674baf82-204c-40f4-9e6e-7a0166aa2347', 'f75e00c9-a371-480c-a475-2227f52a8941', 'Jennifer Ditscheit', NULL, 'unknown', NULL, '2021-04-20', 'day', 'elected', 'uniongrovewi.gov/media/gf4h3pnr/spring-election-unofficial-results-20210406.pdf; uniongrovewi.gov/news/posts/opportunities-to-serve-on-village-board/'),
  ('0ad9e5b1-de60-46f8-b9ac-d69b03901d73', '0876e34b-19a5-492d-9eb7-c384bb6e98e5', 'da56c804-bf8c-4b38-a8ab-4b24202d95af', 'Eugene Bower', NULL, 'unknown', NULL, '2025-08-25', 'day', 'appointed', 'uniongrovewi.gov/news/posts/village-board-appoints-new-trustee/; uniongrovewi.gov/village-government/directory/'),
  ('7347a005-fe51-4817-8d3e-5055cd5727c8', '165d3a2e-5515-4a6e-8c5a-8e2caec579ba', '7d0c294b-a6c3-4b02-a858-77cec0c0329e', 'Steve Wicklund', NULL, 'unknown', NULL, '2021-04-20', 'day', 'elected', 'uniongrovewi.gov/news/posts/april-6-2021-spring-election-results/; journaltimes.com/news/local/second-times-the-charm-longtime-union-grove-pres-aimone-ousted-by-wicklund-a-2-time/article_8c059c6f-5'),
  ('728a9974-334e-40cf-93ea-f037c68efb89', '4506c9ca-961e-4bc9-9ad1-72fa9c74fa94', 'c37b901b-9e6f-410b-b99b-b632d265c270', 'Steve Nelson', NULL, 'unknown', NULL, '2018-06-25', 'day', 'elected', 'villageofyorkville.com/wp-content/uploads/2018/07/VM20180709.pdf; villageofyorkville.com/wp-content/uploads/2018/04/Resolution-2018-05.pdf'),
  ('649184b9-ffbd-41c0-932d-9d07bc5f9b85', '136baf8a-84e1-489c-af4e-9c43c3665b10', 'c756b302-8805-462a-98ef-f2a218fb7b15', 'Daniel Maurice', NULL, 'unknown', NULL, '2018-06-25', 'day', 'elected', 'villageofyorkville.com/wp-content/uploads/2018/07/VM20180625.pdf; villageofyorkville.com/wp-content/uploads/2018/04/Resolution-2018-05.pdf'),
  ('5fdb85cd-1ccd-4568-ad25-e61f5ededc4f', 'f6e1591f-1e9a-4613-b252-8378722998b9', '565e772a-65b5-4f72-b287-9ec37ee8d95b', 'Robert Funk', NULL, 'unknown', NULL, '2018-06-25', 'day', 'elected', 'villageofyorkville.com/wp-content/uploads/2018/07/VM20180625.pdf; villageofyorkville.com/wp-content/uploads/2018/04/Resolution-2018-05.pdf'),
  ('35428330-8ac0-4172-ab54-abb0447820e5', '57fc0a81-f2c1-4429-901c-b05ccd76a546', '8ee0bc11-4d43-48ce-9ee8-c409db28887c', 'Cory Bartlett', NULL, 'unknown', NULL, '2019-04-16', 'day', 'elected', 'villageofyorkville.com/wp-content/uploads/2019/05/VM20190422.pdf; villageofyorkville.com/wp-content/uploads/2019/04/VM20190411.pdf'),
  ('edcbb34d-a651-41f8-b17b-b50b6cb69be3', '3c297787-e102-4678-b576-620a1e72ebec', '7894d801-9d08-44b3-bf08-4fe76f6ce0a0', 'Douglas Nelson', NULL, 'unknown', NULL, '2019-04-16', 'day', 'elected', 'villageofyorkville.com/wp-content/uploads/2019/05/VM20190422.pdf; villageofyorkville.com/wp-content/uploads/2019/04/VM20190411.pdf'),
  ('35ea81fb-be82-4f39-bbc3-cf8b8f0cda7a', '53c1ddb7-69b7-4063-8f37-9087a8448e59', '64d27ccc-fc5f-4aa2-a955-97c096fbfa70', 'Robert Helback', NULL, 'unknown', NULL, '1997-01-01', 'year', 'unknown', 'townofnorwaywi.gov/government/elected_officials.php; townofnorwaywi.gov/2026-11-09%20Town%20Board%20Minutes.pdf?t=202612151046080'),
  ('8178f440-94d7-4a79-ac88-c5d4bbab7ece', '92b4243c-a2d8-4e9c-978b-adb0babe52de', '1110852e-ac14-4870-92e7-c1838c358229', 'Timothy Hansen', NULL, 'unknown', NULL, '2007-01-01', 'year', 'unknown', 'townofnorwaywi.gov/government/elected_officials.php; townofnorwaywi.gov/2026-11-09%20Town%20Board%20Minutes.pdf?t=202612151046080'),
  ('297b9c6e-3fd5-4c8d-b8f4-e90833c082a0', '4d88b3f6-462e-4d04-9128-d8888d777b80', 'efe7c86b-f505-43fb-9ac5-207487397b45', 'Jean Jacobson', NULL, 'unknown', NULL, '2007-01-01', 'year', 'unknown', 'townofnorwaywi.gov/government/elected_officials.php; townofnorwaywi.gov/2026-11-09%20Town%20Board%20Minutes.pdf?t=202612151046080'),
  ('678b7f25-da08-47be-8a48-c063be0cb297', '6c14655c-5643-4f0e-8950-a53f60394bf7', '48975f3e-ea9c-49d3-ba17-b67ed393fee1', 'Robert Ulander', NULL, 'unknown', NULL, '2023-04-18', 'day', 'elected', 'waterfordwi.gov/AgendaCenter/ViewFile/Minutes/_05082023-929; waterfordwi.gov/AgendaCenter/ViewFile/Minutes/_09302024-1474'),
  ('4f2783e7-a699-4c56-81fd-efb5fd5a7e56', 'c078112d-e77d-4caf-bec4-06d0b81827e8', '52243c47-dc6f-411c-aedb-1afe6b2aa071', 'Andrew Handeland', NULL, 'unknown', NULL, '2025-01-01', 'year', 'unknown', 'ulanderforwaterford.wordpress.com/2025/05/13/government-accountability/; waterfordwi.gov/AgendaCenter/ViewFile/Minutes/_09302024-1474'),
  ('c454956c-f0ab-4a4b-85c7-62a03c81a7c9', '8d78d1b6-3262-444b-a802-cf5ca62003b0', '24641607-f913-4c85-a375-ef92a602f374', 'Tom Mroczkowski', NULL, 'unknown', NULL, '2025-05-12', 'day', 'appointed', 'ulanderforwaterford.wordpress.com/2025/05/28/supervisor-and-committee-applications/; ulanderforwaterford.wordpress.com/2025/05/13/government-accountability/'),
  ('30bd12f7-bf87-43b7-8a15-6e0c92340810', '19158249-4fd5-4d1f-9ee3-a9995e565600', '335fba48-bdc5-414c-ba4f-a1a550159e01', 'Tim Szeklinski', NULL, 'unknown', NULL, '2025-04-15', 'day', 'elected', 'wgtd.org/news/local-election-results; racinecountyeye.com/2025/07/21/polka-waterford-cop-lying-police/'),
  ('de7b8555-9c87-4bdd-a98f-77aebcbe316d', '2b88da91-d520-439a-a76e-155eeacdfc24', '51afe691-084f-4899-8c70-583584d6029b', 'Pat Nannemann', NULL, 'unknown', NULL, '2025-04-15', 'day', 'elected', 'rochesterwi.civicweb.net/document/192110; storage.googleapis.com/juniper-media-library/330/2025/06/Spring-2025-Village-of-Rochester-newsletter.pdf'),
  ('be6a29c4-fa82-443f-8e41-18e07f6248b7', 'ec3380b3-12bc-4cea-8bf3-278b5840075d', 'ee225c88-9103-43a1-8a69-b47975f1859a', 'Gary Beck, Jr.', NULL, 'unknown', NULL, '2024-04-16', 'day', 'elected', 'rochesterwi.civicweb.net/document/185733; rochesterwi.civicweb.net/document/185730'),
  ('5b3ae898-bfda-4692-ad2f-891f0b5495b0', '1d77eab3-465c-4b0e-9cda-19d85400a18f', '4136d736-69dd-4648-8558-188f166fc080', 'Russ Kumbier', NULL, 'unknown', NULL, '2024-04-16', 'day', 'elected', 'rochesterwi.civicweb.net/document/185733; rochesterwi.civicweb.net/document/185730'),
  ('2172bdbe-30da-4b11-a7b9-868e159b559c', '9798bf5f-86f2-404d-b409-f874dcf38cdd', '2a20be74-08d8-4c61-9d93-826c2e56a9b8', 'Adam Schaefer', NULL, 'unknown', NULL, '2024-04-16', 'day', 'elected', 'rochesterwi.civicweb.net/document/185733; rochesterwi.civicweb.net/document/185730'),
  ('e7fe499d-d5d3-4f6c-9a87-9acd287ca21d', '93039f23-defc-4274-bb96-554d30fe8683', 'dd4ce604-2fbf-48ff-bb2c-1aecd0d42745', 'Jeff Sterling', NULL, 'unknown', NULL, '2024-01-08', 'day', 'appointed', 'rochesterwi.civicweb.net/document/183970; rochesterwi.civicweb.net/document/183973'),
  ('cd295a51-41d8-4882-bca2-36f53b1005ab', '6b0fa0a1-e8f8-4329-8d70-ec043f5d63f8', '1e471c36-2453-4f02-9ed2-711c8c6360c2', 'Doug Webb', NULL, 'unknown', NULL, '2017-04-18', 'day', 'elected', 'rochesterwi.civicweb.net/document/22980; rochesterwi.civicweb.net/document/22996'),
  ('c317d72c-792f-4f8d-a677-3032aa2240d4', '4901ee85-4731-4253-a2ab-aaf784b15173', '1d2d214f-dc59-4b7c-93e1-95b7a4ab0b6d', 'Nick Ahlers', NULL, 'unknown', NULL, '2023-12-11', 'day', 'appointed', 'rochesterwi.civicweb.net/document/183457'),
  ('fd4cba05-adc4-4853-9c10-7f4ed16b899d', '5531302c-c3e9-4ba3-9d55-c465e628a876', '6e4a5b25-c618-4ccf-879d-df8ce578a9fc', 'Pat Goldammer', NULL, 'unknown', NULL, '2019-04-16', 'day', 'elected', 'waterfordwi.gov/171/Village-Board-of-Trustees; waterfordwi.gov/AgendaCenter/ViewFile/Minutes/_04222019-1020'),
  ('0531035a-da69-49fd-bbcb-7cff1d9903f7', '19b1b32b-7561-410e-bffd-8b62ba7a1344', '30a4e103-29ce-4b05-b15a-ae09c4b27e92', 'Troy McReynolds', NULL, 'unknown', NULL, '2017-08-14', 'day', 'appointed', 'waterfordwi.gov/AgendaCenter/ViewFile/Minutes/_07242017-909; waterfordwi.gov/AgendaCenter/ViewFile/Minutes/_08142017-910'),
  ('a46d92d1-070f-42a8-9c3d-10892118c0b5', '9019d3a4-ba86-47bf-99e3-241044317506', 'ed49b858-5f96-496f-9bb3-608c54b6541f', 'Tamara Pollnow', NULL, 'unknown', NULL, '2013-04-16', 'day', 'elected', 'waterfordwi.gov/171/Village-Board-of-Trustees; waterfordwi.gov/AgendaCenter/ViewFile/Minutes/_04222013-384'),
  ('e0ea5d4d-5862-4fc2-a511-3ac837884c44', 'f8fdd78f-8a74-4c70-991c-7f708604fbc2', '6b93945a-3e68-43de-833c-7d01fd81c5a9', 'Robert Nash', NULL, 'unknown', NULL, '2018-04-17', 'day', 'elected', 'waterfordwi.gov/AgendaCenter/ViewFile/Minutes/_04232018-978; waterfordwi.gov/171/Village-Board-of-Trustees'),
  ('08509276-2c61-46fd-919a-91972d420e52', '903f5c34-96b1-4aa1-bbc9-34cf427137ad', '9087a348-cee0-4562-81b6-103e7e7592d0', 'Kelli Dunham', NULL, 'unknown', NULL, '2025-09-08', 'day', 'appointed', 'waterfordwi.gov/AgendaCenter/ViewFile/Minutes/_09082025-1546'),
  ('cefe3113-ff8d-4e0c-b754-d88b819648fa', '4130b553-c031-4130-9f5f-bcba283b4e92', 'd874d6ec-f390-4008-b0fd-5b80e55904a1', 'John Todryk', NULL, 'unknown', NULL, '2026-04-21', 'day', 'elected', 'waterfordwi.gov/AgendaCenter/ViewFile/Minutes/_05112026-1618; waterfordwi.gov/171/Village-Board-of-Trustees'),
  ('601f3ce7-4798-47a6-bf26-5105c349ed99', 'ab035a52-9f7a-4a46-a1a0-f117bbf5bad4', '516945b3-4bad-4c94-829d-20b4c7ec37b0', 'Adam Jaskie', NULL, 'unknown', NULL, '2025-04-15', 'day', 'elected', 'waterfordwi.gov/AgendaCenter/ViewFile/Minutes/_04142025-1511; waterfordwi.gov/AgendaCenter/ViewFile/Minutes/_05122025-1517');

-- old_name NULL: a seat nobody has held yet. future: takes office in January 2027. known: the person is already in our data.
CREATE TEMP TABLE ca_0851_turn (office_id uuid, title text, old_name text, new_pid uuid, new_name text, first_name text, last_name text,
  start_date date, prec text, future boolean, known boolean, how text, src text) ON COMMIT DROP;
INSERT INTO ca_0851_turn VALUES
  ('51aa1839-7621-439b-bab0-fa75915a3375', 'Town Supervisor, Seat 2', 'Jared Guillien', '77d3091c-2ea9-51b8-ad30-5796fb3edc43', 'Robin Zimmerman', 'Robin', 'Zimmerman', '2026-10-01', 'month', false, false, 'appointed', 'files.heygov.com/townofdoverwi.com/meetings/file_01m5wsfrb895d0n98esrw33ej9/MINUTES%20October%2012%202026%20TOWN%20BOARD%20MEETING; files.heygov.com/townofdoverwi.com/meetings/file_01mb1ve06jmdmn8mhhhq62z874/minutes-december-14-2026-town-board-meeting.pdf'),
  ('511f7dc0-8f59-4cf7-80c1-acac7ff2f49d', 'Village Trustee, Seat 3', 'Rocco Castellano', '66ea2ad6-936a-5ead-897e-dd5ece9884c6', 'Thomas LaFave', 'Thomas', 'LaFave', '2026-07-31', 'day', false, false, 'appointed', 'northbay-wi.us/sites/default/files/uploads/minutes/06.24.2026-sum-minutes_0_0_0.pdf; northbay-wi.us/sites/default/files/uploads/minutes/10.12.2026-ebm-minutes.pdf'),
  ('34aec7b9-c666-4505-b5c4-2496b60b4b8f', 'Sheriff', 'Christopher Schmaling', 'e28a6986-5d84-4ca8-90e5-37c4a29da856', 'Donald E. Vandervest', 'Donald', 'Vandervest', '2027-01-04', 'day', true, true, 'elected', 'racinecountyeye.com/2026/11/03/racine-county-election-results-2026/; tmj4.com/news/local-news/county-reporting/racine-county/racine-county-voters-select-democrat-don-vandervest-as-new-county-sheriff');

CREATE TEMP TABLE ca_0851_people ON COMMIT DROP AS
SELECT politician_id FROM ca_0851_starts UNION SELECT new_pid FROM ca_0851_turn;

-- P1: every row is the one the plan was built on.
DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM ca_0851_starts pl
    JOIN essentials.office_terms t ON t.id = pl.term_id AND t.office_id = pl.office_id AND t.politician_id = pl.politician_id
         AND t.term_start IS NOT DISTINCT FROM pl.old_start AND t.start_precision = pl.old_precision AND t.term_end IS NOT DISTINCT FROM pl.old_end
    JOIN essentials.politicians p ON p.id = pl.politician_id AND p.full_name = pl.full_name;
  IF n <> 158 THEN RAISE EXCEPTION 'CA_0851 P1: % of 158 terms are as planned', n; END IF;
  SELECT count(*) INTO n FROM ca_0851_turn pl JOIN essentials.offices o ON o.id = pl.office_id AND o.title = pl.title;
  IF n <> 3 THEN RAISE EXCEPTION 'CA_0851 P1: % of 3 seats have the planned title', n; END IF;
  SELECT count(*) INTO n FROM ca_0851_turn pl JOIN essentials.office_current_holder och ON och.office_id = pl.office_id JOIN essentials.politicians p ON p.id = och.politician_id AND p.full_name = pl.old_name;
  IF n <> 3 THEN RAISE EXCEPTION 'CA_0851 P1: % of 3 changing seats have the planned holder', n; END IF;
  SELECT count(*) INTO n FROM ca_0851_turn pl JOIN essentials.offices o ON o.id = pl.office_id AND o.is_vacant LEFT JOIN essentials.office_terms t ON t.office_id = o.id WHERE pl.old_name IS NULL AND t.id IS NULL;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0851 P1: % of 0 empty seats are flagged and have no term', n; END IF;
  SELECT count(*) INTO n FROM ca_0851_turn pl JOIN essentials.politicians p ON p.id = pl.new_pid AND p.full_name = pl.new_name WHERE pl.known;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0851 P1: % of 1 known people are found', n; END IF;
  SELECT count(*) INTO n FROM ca_0851_turn pl JOIN essentials.politicians p ON p.id = pl.new_pid OR lower(p.full_name) = lower(pl.new_name) WHERE NOT pl.known;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0851 P1: % of the newcomers are already here', n; END IF;
END $$;

INSERT INTO essentials.politicians (id, full_name, first_name, last_name, is_active, source)
SELECT new_pid, new_name, first_name, last_name, true, src || ' (CA_0851)' FROM ca_0851_turn WHERE NOT known;

-- @incumbency-decision: gated — dates starts and changes 3 seats; the guard compares every race row of all these people, after the corrections below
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
   AND rc.politician_id IN (SELECT politician_id FROM ca_0851_people);

UPDATE essentials.office_terms t
   SET term_start = pl.new_start, start_precision = pl.new_precision,
       source = t.source || ' | CA_0851: start was ' || coalesce(pl.old_start::text, 'NULL') || '; ' || pl.evidence
  FROM ca_0851_starts pl WHERE t.id = pl.term_id;

UPDATE essentials.office_terms t SET source = t.source || ' | CA_0851: succeeded by ' || pl.new_name || ', ' || pl.src
  FROM ca_0851_turn pl JOIN essentials.politicians p ON p.full_name = pl.old_name
 WHERE t.office_id = pl.office_id AND t.politician_id = p.id;

SELECT essentials.seat_officeholder(office_id, new_pid, start_date, 'CA_0851: ' || src, how, prec) FROM ca_0851_turn WHERE NOT future;
UPDATE essentials.offices SET is_vacant = false, vacant_since = NULL WHERE id IN (SELECT office_id FROM ca_0851_turn WHERE NOT future);
SELECT essentials.seat_officeholder(office_id, new_pid, start_date, 'CA_0851: ' || src, how, prec) FROM ca_0851_turn WHERE future;

DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM ca_0851_people;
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
  SELECT count(*) INTO n FROM ca_0851_starts pl JOIN essentials.office_terms t ON t.id = pl.term_id AND t.term_start = pl.new_start AND t.start_precision = pl.new_precision;
  IF n <> 158 THEN RAISE EXCEPTION 'CA_0851 P2: % of 158 starts are set', n; END IF;
  SELECT count(*) INTO n FROM ca_0851_starts pl JOIN essentials.office_current_holder och ON och.office_id = pl.office_id AND och.politician_id = pl.politician_id;
  IF n <> 156 THEN RAISE EXCEPTION 'CA_0851 P2: % of 156 staying officials still hold their seat', n; END IF;
  SELECT count(*) INTO n FROM ca_0851_turn pl JOIN essentials.office_current_holder och ON och.office_id = pl.office_id AND och.politician_id = pl.new_pid JOIN essentials.offices o ON o.id = pl.office_id AND NOT o.is_vacant WHERE NOT pl.future;
  IF n <> 2 THEN RAISE EXCEPTION 'CA_0851 P2: % of 2 newcomers hold their seat today, unflagged', n; END IF;
  SELECT count(*) INTO n FROM ca_0851_turn pl JOIN essentials.office_current_holder och ON och.office_id = pl.office_id AND och.politician_id = pl.new_pid WHERE pl.future;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0851 P2: % January winners already show as holders', n; END IF;
  SELECT count(*) INTO n FROM ca_0851_turn pl JOIN essentials.office_current_holder och ON och.office_id = pl.office_id AND och.politician_id IS NOT NULL WHERE pl.future;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0851 P2: % of 1 January seats have a holder today', n; END IF;
  SELECT count(*) INTO n FROM ca_0851_turn pl JOIN essentials.office_holders_as_of('2027-01-13') h ON h.office_id = pl.office_id AND h.politician_id = pl.new_pid
   WHERE pl.future OR NOT EXISTS (SELECT 1 FROM ca_0851_turn e WHERE e.office_id = pl.office_id AND e.future);
  IF n <> 3 THEN RAISE EXCEPTION 'CA_0851 P2: % of 3 seats have the right person on 2027-01-13', n; END IF;
END $$;

COMMIT;
