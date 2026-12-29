BEGIN;

-- =============================================================================
-- CA_0830: Dane County and City of Madison (WI) and four St. Louis (MO) officers: first starts; Madison District 1 turnover
-- =============================================================================
-- Created 2026-12-28 with Chris Andrews. Steward slot CA_0830 (CA_ = Chris Andrews).
-- Why: "Since" on a profile = when the person first took the office they hold now (ruling, Chris, 2026-12-28), read by walking
--   back through the person's rows for the same office (backend/src/lib/officeSince.ts). These people had only their newest term.
-- 1. 53 rows ADDED: one per person, for the unbroken service in THIS seat before the current term, ending the day before it.
--    A district number held before a redistricting is a different seat: Veldran (7), Erickson (13), Harrington-McKinney (1).
-- 2. 49 current starts CORRECTED to the day the term began. OLD VALUES are the old_start / old_precision columns of the plan
--    below: 37 Dane supervisors 2026-04-01 'month' (the election month), 10 Madison alders 2025-04-01 'month', Mayor
--    Rhodes-Conway 2023-04-01 'month', and County Executive Agard 2024-04-01 'month', which was wrong: she won in November 2024.
-- 3. Madison District 1: John W. Duncan resigned effective 2026-07-31; the council appointed Devine O. Nzegwu on 2026-09-08
--    (cityofmadison.com/node/125166). OLD VALUE: Duncan's term_end NULL, how_ended NULL. Not in our data before (by name).
-- Current rosters of both bodies were compared 2026-12-28: every other holder still sits.
-- Precision 'year' where only the county's year is published. Evidence: backend/data/office-since/2026-12-28-dane-madison-stlouis-check.json.
--
-- ROLLBACK: DELETE FROM essentials.office_terms WHERE source LIKE 'CA_0830: %'; DELETE FROM essentials.politicians WHERE id = 'd1a7b0c4-5e92-4f36-8b1d-2c60e9f7a830';
--   set Duncan's term_end and how_ended to NULL; then for each plan row set term_start / start_precision back to old_start /
--   old_precision and source to split_part(source, ' | CA_0830', 1).
-- NOT RE-RUNNABLE by design: P1 refuses once the terms have moved.
-- STATUS: see the PR; applied by hand with npm run db:apply-public.
-- @profile-decision: follow-up — Devine O. Nzegwu
-- =============================================================================

CREATE TEMP TABLE ca_0830_plan (office_id uuid, politician_id uuid, term_id uuid, full_name text, old_start date, old_precision text,
  new_start date, new_precision text, first_start date, first_precision text, how_started text, evidence text) ON COMMIT DROP;
INSERT INTO ca_0830_plan VALUES
  ('f3dd9674-9c2c-4bce-ab73-3a043c7ac93d', '1ff55ff7-c617-42cf-864e-a0d788815c43', '7084253d-dce1-4f1f-83e3-ea0702518381', 'Patrick Downing', '2026-04-01', 'month', '2026-04-21', 'day', '2006-01-01', 'year', 'elected', 'supervisor for this district since 2006: Dane County, Terms of Service for all supervisors (board.danecounty.gov/County-Board-History); archived county rosters 2010-2024'),
  ('3148a5b7-18be-494a-ba19-dc3f89ccfa7f', 'ee52f7fe-8923-4ac7-85b4-7bd9ea68389c', '43eb6fdd-e94f-4136-8ed8-23459b6da09f', 'Patrick Miles', '2026-04-01', 'month', '2026-04-21', 'day', '2006-01-01', 'year', 'elected', 'supervisor for this district since 2006: Dane County, Terms of Service for all supervisors (board.danecounty.gov/County-Board-History); archived county rosters 2010-2024'),
  ('c0494199-f871-4b58-9882-58938e59f31a', '0adaafe7-d821-4eaf-8fb6-f934adeb11e6', '954aa064-9336-432d-be04-446f9cef4b08', 'Heidi Wegleitner', '2026-04-01', 'month', '2026-04-21', 'day', '2012-01-01', 'year', 'elected', 'supervisor for this district since 2012: Dane County, Terms of Service for all supervisors (board.danecounty.gov/County-Board-History); archived county rosters 2010-2024'),
  ('00da8409-894d-4723-80ef-1092f8ae878e', '13ebfaf6-3fc1-4448-a034-8b6bb6eade65', '5a30d98f-7c00-46a7-bbf8-eebaa0ddfdcb', 'Jerry Bollig', '2026-04-01', 'month', '2026-04-21', 'day', '2012-01-01', 'year', 'elected', 'supervisor for this district since 2012: Dane County, Terms of Service for all supervisors (board.danecounty.gov/County-Board-History); archived county rosters 2010-2024'),
  ('30125623-e43f-4a99-848d-704c33ca854d', '7c4bcaeb-b38e-416c-89ed-a2965f875674', 'c555384e-ec7f-404b-bc4a-ab1e3963d9ba', 'Michele Ritt', '2026-04-01', 'month', '2026-04-21', 'day', '2014-01-01', 'year', 'elected', 'supervisor for this district since 2014: Dane County, Terms of Service for all supervisors (board.danecounty.gov/County-Board-History); archived county rosters 2010-2024'),
  ('11f29273-394a-40d3-9bb3-aa5c3b748411', '184ffdfb-7026-4d65-8916-3bc31bf14d2a', 'c225133e-0d87-4a3d-8598-639703446080', 'Analiese Eicher', '2026-04-01', 'month', '2026-04-21', 'day', '2018-04-17', 'day', 'elected', 'county Legistar member record (webapi.legistar.com/v1/dane, body 138); won District 3 on 2018-04-03 (ballotpedia.org/Analiese_Eicher); in the December 2018 roster. The county list gives 2022 for this service, which those contradict; 2010-2012 was District 5'),
  ('909a668a-68a7-413e-b9ee-9c76662b0205', 'c442e47e-8f45-4e63-b130-72f920226209', 'd95544e1-64eb-4dc9-ab8a-1ff6a7bc44dd', 'Yogesh Chawla', '2026-04-01', 'month', '2026-04-21', 'day', '2018-04-17', 'day', 'elected', 'county Legistar member record (webapi.legistar.com/v1/dane, body 138); Dane County, Terms of Service for all supervisors (board.danecounty.gov/County-Board-History)'),
  ('a3eb4399-85bf-4f08-9a66-439c3fe11387', '85f785f3-08c3-4d80-ba9a-96b81be758c0', 'f00fbc7a-4f2b-4131-b832-b9612beff261', 'Richelle Andrae', '2026-04-01', 'month', '2026-04-21', 'day', '2020-04-21', 'day', 'elected', 'county Legistar member record (webapi.legistar.com/v1/dane, body 138); Dane County, Terms of Service for all supervisors (board.danecounty.gov/County-Board-History)'),
  ('18838bc2-64b3-419f-a436-c551959cd46b', '9b8d7e73-9185-4365-85d2-3ca2889fbdc6', '8d69ddca-cf31-472b-ab11-07c55c108b46', 'Anthony Gray', '2026-04-01', 'month', '2026-04-21', 'day', '2020-04-21', 'day', 'elected', 'county Legistar member record (webapi.legistar.com/v1/dane, body 138); Dane County, Terms of Service for all supervisors (board.danecounty.gov/County-Board-History)'),
  ('86846c0c-2fef-4b06-b4e2-8ef20029990d', '100f6747-cd59-4e08-b021-0d4c853ce99c', 'c982b2c8-e992-40c3-b752-58d8c0e1d82e', 'Sarah Smith', '2026-04-01', 'month', '2026-04-21', 'day', '2020-04-21', 'day', 'elected', 'county Legistar member record (webapi.legistar.com/v1/dane, body 138); Dane County, Terms of Service for all supervisors (board.danecounty.gov/County-Board-History)'),
  ('1f09f243-d072-4c8d-af1f-7cf37d9788b1', 'b47b26a2-ef64-42d2-b3e8-d076d4ecd1df', 'a63391cc-76ba-4f48-9484-85a671210c05', 'Michele Doolan', '2026-04-01', 'month', '2026-04-21', 'day', '2020-04-21', 'day', 'elected', 'county Legistar member record (webapi.legistar.com/v1/dane, body 138); Dane County, Terms of Service for all supervisors (board.danecounty.gov/County-Board-History)'),
  ('1dddbe07-5d0f-4d35-addc-c4186fb9fd7a', 'ddd5628a-2b8e-4279-9379-75d1444df3bf', 'aef63c9a-7415-4d7f-bc2a-7c73808d308e', 'Jeffrey Glazer', '2026-04-01', 'month', '2026-04-21', 'day', '2022-04-19', 'day', 'elected', '2022 term: Dane County, Terms of Service for all supervisors (board.danecounty.gov/County-Board-History); day per Wis. Stat. 59.10(3)(d), third Tuesday in April'),
  ('e76938bd-173d-4bb3-8be5-35f1c57c6422', 'bf7c9921-6711-4d56-b7d8-a98ed1199931', '3e4e4c34-3d1c-4b09-8817-7abdbd93b348', 'Brenda Yang', '2026-04-01', 'month', '2026-04-21', 'day', '2022-04-19', 'day', 'elected', '2022 term: Dane County, Terms of Service for all supervisors (board.danecounty.gov/County-Board-History); day per Wis. Stat. 59.10(3)(d), third Tuesday in April'),
  ('5cce2a60-2fe2-4c31-a772-eb09a99e5076', 'a7d28222-72e6-4fb5-befd-74b6ef664cd0', '3d4d4664-6edd-4fac-94e8-6c5ef88d3ece', 'Kierstin Huelsemann', '2026-04-01', 'month', '2026-04-21', 'day', '2022-04-19', 'day', 'elected', '2022 term: Dane County, Terms of Service for all supervisors (board.danecounty.gov/County-Board-History); day per Wis. Stat. 59.10(3)(d), third Tuesday in April'),
  ('62133a77-e4e3-4521-a7f4-469c504840f6', '86da37db-5df9-43ad-ae54-fa2273ed3cb0', '4d31f368-04c6-4b33-bb2a-06e43750c186', 'Michael Engelberger', '2026-04-01', 'month', '2026-04-21', 'day', '2022-04-19', 'day', 'elected', '2022 term: Dane County, Terms of Service for all supervisors (board.danecounty.gov/County-Board-History); day per Wis. Stat. 59.10(3)(d), third Tuesday in April'),
  ('c2fc1ab2-6a67-4d54-a2d3-ebeb03007cc0', '1b2c1f20-db03-49a9-9571-b64a1a04d856', '90e4414b-61c5-4fcd-981e-b3d2ec3f073e', 'Matt Veldran', '2026-04-01', 'month', '2026-04-21', 'day', '2022-04-19', 'day', 'elected', 'District 4 since the 2022 redistricting, District 7 from 2006 until then: archived county rosters 2010-2024; day per Wis. Stat. 59.10(3)(d)'),
  ('6e381162-7cfd-4625-b349-f699e7035d70', '3b74fd16-420b-4a13-9252-393fef2fdf22', '1330ec06-5cb6-498f-948d-cc313569595f', 'Chuck Erickson', '2026-04-01', 'month', '2026-04-21', 'day', '2022-04-19', 'day', 'elected', 'District 23 since the 2022 redistricting, District 13 from 2002 until then: archived county rosters 2010-2024; Dane County, Terms of Service for all supervisors (board.danecounty.gov/County-Board-History); day per Wis. Stat. 59.10(3)(d)'),
  ('74e53617-560b-4212-ba30-dd7ec7e6f91c', '68e65a7c-8b61-4c6b-8016-2732daf2ff15', 'cc0b6830-c8d8-41ab-bcc4-359a0d45da29', 'Jay Brower', '2026-04-01', 'month', '2026-04-21', 'day', '2023-09-21', 'day', 'appointed', 'filled a vacancy: county Legistar member record (webapi.legistar.com/v1/dane, body 138); Dane County, Terms of Service for all supervisors (board.danecounty.gov/County-Board-History)'),
  ('dc395f7f-4816-4aa8-a147-dccdf511c7f4', 'fc67428c-f769-47ca-9004-0f68bc917409', '653aa56b-a8d8-496d-96cb-159200204cb4', 'Chad Kemp', '2026-04-01', 'month', '2026-04-21', 'day', '2023-09-21', 'day', 'appointed', 'filled a vacancy: county Legistar member record (webapi.legistar.com/v1/dane, body 138); Dane County, Terms of Service for all supervisors (board.danecounty.gov/County-Board-History)'),
  ('0b43a4ca-8deb-4dd6-9577-bfcd4922951e', '194fe3b3-4648-4c05-af61-7574249b2822', 'ca756bf6-c2c9-4ebc-84f8-208220d29484', 'Erin Welsh', '2026-04-01', 'month', '2026-04-21', 'day', '2024-05-09', 'day', 'appointed', 'filled a vacancy: county Legistar member record (webapi.legistar.com/v1/dane, body 138); Dane County, Terms of Service for all supervisors (board.danecounty.gov/County-Board-History)'),
  ('c144cb9b-7f72-4e98-993e-a6d4f36b7413', 'da4e453f-3417-4b2e-b2d0-58322b9345b8', '598d6d64-9d70-453a-92a7-3f19114e4caf', 'Keith Furman', '2026-04-01', 'month', '2026-04-21', 'day', '2024-12-19', 'day', 'appointed', 'filled a vacancy: county Legistar member record (webapi.legistar.com/v1/dane, body 138); Dane County, Terms of Service for all supervisors (board.danecounty.gov/County-Board-History)'),
  ('5830b5f1-9d54-4492-ae12-0a2aa1d325bc', '3e43448d-b2de-42ee-b4b1-54f05c5f92be', '3e99ccfb-71e3-4e21-aa1e-0ee59f28933a', 'Colin Barushok', '2026-04-01', 'month', '2026-04-21', 'day', '2025-06-26', 'day', 'appointed', 'filled a vacancy: county Legistar member record (webapi.legistar.com/v1/dane, body 138); Dane County, Terms of Service for all supervisors (board.danecounty.gov/County-Board-History)'),
  ('c2ef4218-bcd4-4b7b-8cc3-2c498f21c207', 'a05002ce-6e0d-4e6a-9fa1-5bc54ac92042', '7ba2a162-ebf9-458e-afd9-4986f138737e', 'Amy Larson', '2026-04-01', 'month', '2026-04-21', 'day', '2026-02-05', 'day', 'appointed', 'filled a vacancy: county Legistar member record (webapi.legistar.com/v1/dane, body 138); Dane County, Terms of Service for all supervisors (board.danecounty.gov/County-Board-History)'),
  ('4e4d30c5-84fb-4405-80ed-bfc0877e9404', '538155a9-784c-43e7-ac8d-fc012fb98654', 'a38e2a43-a57e-4300-9c1b-303e901a7060', 'Henry Fries', '2026-04-01', 'month', '2026-04-21', 'day', '2024-04-16', 'day', 'elected', 'county Legistar member record (webapi.legistar.com/v1/dane, body 138); Dane County, Terms of Service for all supervisors (board.danecounty.gov/County-Board-History)'),
  ('7c5f2ba1-46e3-4565-a62c-c04714025aa1', 'b31007df-0b71-42ae-b4dd-d897e502c372', '1a24cb4d-36b5-45c6-beb5-0a711b301893', 'Tommy Rylander', '2026-04-01', 'month', '2026-04-21', 'day', '2024-04-16', 'day', 'elected', 'county Legistar member record (webapi.legistar.com/v1/dane, body 138); Dane County, Terms of Service for all supervisors (board.danecounty.gov/County-Board-History)'),
  ('0d6ef09d-0fb6-4563-863c-c4ebd23b9c29', 'e36cb175-2fa4-4cbf-b329-4e7ed159e63e', '49ea5b3f-4356-49ec-8983-a27fb668367c', 'Dan Blazewicz', '2026-04-01', 'month', '2026-04-21', 'day', '2024-04-16', 'day', 'elected', 'county Legistar member record (webapi.legistar.com/v1/dane, body 138); Dane County, Terms of Service for all supervisors (board.danecounty.gov/County-Board-History)'),
  ('44352d22-8ad3-4b62-b568-47aa435f9612', '379fca24-7658-4683-a1b2-06371177d9d7', 'e1fc7d6a-7a11-4aa2-9fa3-74096b4711c3', 'Jeffrey Kroning', '2026-04-01', 'month', '2026-04-21', 'day', '2024-04-16', 'day', 'elected', 'county Legistar member record (webapi.legistar.com/v1/dane, body 138); Dane County, Terms of Service for all supervisors (board.danecounty.gov/County-Board-History)'),
  ('4b8cfc86-ce27-4a20-a6ae-91463580e1a1', '7748ffef-2ed8-4cd0-8914-a7fd0c1737b9', '42a898ca-29b2-4b60-b5d4-6873adb3f2f3', 'David Boetcher', '2026-04-01', 'month', '2026-04-21', 'day', '2024-04-16', 'day', 'elected', 'county Legistar member record (webapi.legistar.com/v1/dane, body 138); Dane County, Terms of Service for all supervisors (board.danecounty.gov/County-Board-History)'),
  ('a6ebb9c0-1942-49d2-81e2-788e65f34d91', '560d30c0-6904-4a3e-a4c5-4294d5ff87dd', '2335d62b-87cf-4fec-9794-f37cbca52767', 'Lisa Jackson', '2026-04-01', 'month', '2026-04-21', 'day', '2024-04-16', 'day', 'elected', 'county Legistar member record (webapi.legistar.com/v1/dane, body 138); Dane County, Terms of Service for all supervisors (board.danecounty.gov/County-Board-History)'),
  ('90f7d3a3-86cf-4e63-9780-c917a9329d65', '27033804-17b9-4aed-9d27-e6b31d2ada80', '4febadc1-fbbc-40da-98c3-92b319d7a6e5', 'Don Postler', '2026-04-01', 'month', '2026-04-21', 'day', '2024-04-16', 'day', 'elected', 'county Legistar member record (webapi.legistar.com/v1/dane, body 138); Dane County, Terms of Service for all supervisors (board.danecounty.gov/County-Board-History)'),
  ('1fc84a69-b49a-4f14-994c-a6f6ee472365', '26e2d1ad-130f-4794-83e9-82b341644cc9', 'e12759de-0632-495c-8913-aa4b19ad323c', 'David Peterson', '2026-04-01', 'month', '2026-04-21', 'day', '2024-04-16', 'day', 'elected', 'county Legistar member record (webapi.legistar.com/v1/dane, body 138); Dane County, Terms of Service for all supervisors (board.danecounty.gov/County-Board-History)'),
  ('43c4a94e-379d-44f7-9777-9ef86848ff85', '5587e9e4-0bfe-40d7-97a0-5a736fd7b5b7', 'b6d780b9-0b4d-49bc-b63d-8eaf9a268b87', 'Kerry Marren', '2026-04-01', 'month', '2026-04-21', 'day', '2024-04-16', 'day', 'elected', 'county Legistar member record (webapi.legistar.com/v1/dane, body 138); Dane County, Terms of Service for all supervisors (board.danecounty.gov/County-Board-History)'),
  ('6bea503e-42c1-4d0d-93a4-0bc16e3caa8c', '8c393cfe-0b4b-4512-8bc4-b95f266c30a0', '6ea61dc3-38bc-4451-9297-6393a2805ccf', 'Aria Trucios', '2026-04-01', 'month', '2026-04-21', 'day', NULL, NULL, NULL, 'first term, from 2026-04-21: Dane County, Terms of Service for all supervisors (board.danecounty.gov/County-Board-History)'),
  ('b4ce7b92-fa9c-4d4f-a8f6-b8ab4d92209a', 'c2c9fde2-8a99-4d59-88ea-0b8910a3fce0', '013d0fc8-48a2-484e-a5de-58481a2f1010', 'Goodwill Obieze', '2026-04-01', 'month', '2026-04-21', 'day', NULL, NULL, NULL, 'first term, from 2026-04-21: Dane County, Terms of Service for all supervisors (board.danecounty.gov/County-Board-History)'),
  ('678a89cb-6241-4ce2-b313-d0f382674137', '1c940fd9-14fe-4666-ba45-c4a862c2cbf7', '94879ba9-fc93-4fb2-be70-c628838f8afb', 'Paula Brandmeier', '2026-04-01', 'month', '2026-04-21', 'day', NULL, NULL, NULL, 'first term, from 2026-04-21: Dane County, Terms of Service for all supervisors (board.danecounty.gov/County-Board-History)'),
  ('17d32265-1dd1-43c3-b3a9-2118cf47b6e5', '6946870d-9319-4a9e-8762-4dd7bc4df3c9', 'c05e2013-c1e9-4aaf-8fbc-99688fd8e5e7', 'Gussie Lewis', '2026-04-01', 'month', '2026-04-21', 'day', NULL, NULL, NULL, 'first term, from 2026-04-21: Dane County, Terms of Service for all supervisors (board.danecounty.gov/County-Board-History)'),
  ('1d4125a3-a5c6-4aa3-b9e9-a98c4be18f8b', '766208bb-6ecd-4382-ae66-b703c80c1a14', '2636b08b-e93d-4938-900e-58028ddb88ed', 'Donald D. Dantzler, Jr.', '2026-04-01', 'month', '2026-04-21', 'day', NULL, NULL, NULL, 'first term, from 2026-04-21: Dane County, Terms of Service for all supervisors (board.danecounty.gov/County-Board-History)'),
  ('687a89d8-7522-467c-8d1b-7707a5ac9673', 'd0f404ea-5074-4f6b-b87f-83bf20294ae8', '2fae9624-113f-4255-b65d-6c1ea0ea7d94', 'Melissa Agard', '2024-04-01', 'month', '2024-11-13', 'day', NULL, NULL, NULL, 'won the 2024-11-05 special election, took the oath 2024-11-13 (spectrumnews1.com/wi/milwaukee/news/2024/11/13/agard-sworn-in-as-dane-county-executive)'),
  ('c1c1effc-9be6-459a-8d2a-c552a659bfb7', 'cd1b447a-2193-4e90-86a6-77fcccdcd4bf', 'a2d76d78-67c7-40ac-9330-cbe58ab4f204', 'John W. Duncan', '2025-04-01', 'month', '2025-04-15', 'day', '2023-04-18', 'day', 'elected', 'city Legistar member record (webapi.legistar.com/v1/madison, body 1)'),
  ('7a1a466c-1c22-49e1-aab7-6a2b18d3f9f7', '3b1c5861-8c9c-4360-84f8-099ab1835df4', '0b3e4235-3376-4ea7-b3e5-68dceac2ebbd', 'Derek Field', '2025-04-01', 'month', '2025-04-15', 'day', '2023-04-18', 'day', 'elected', 'city Legistar member record (webapi.legistar.com/v1/madison, body 1)'),
  ('3ca2ba95-30b8-40de-b300-36c3f1254286', '927ed263-d3f6-4222-829a-e60146ee627a', '542fbf75-4cff-4469-aeaf-7f3e4c63bf1b', 'Regina M. Vidaver', '2025-04-01', 'month', '2025-04-15', 'day', '2021-04-20', 'day', 'elected', 'city Legistar member record (webapi.legistar.com/v1/madison, body 1)'),
  ('90303717-c7e0-4810-8128-0b7f5031c74d', '77796735-bc75-40f8-baea-5263a027df09', '373c905e-7cfa-42fd-9027-5474dce8900e', 'Bill Tishler', '2025-04-01', 'month', '2025-04-15', 'day', '2022-06-07', 'day', 'appointed', 'city Legistar member record (webapi.legistar.com/v1/madison, body 1)'),
  ('44790035-a9a6-4f97-bce9-12c88a1fe07b', '10e69d7b-dc44-4c93-bcdf-53c778b9ffcc', 'c282a9d4-18c1-48cd-98c6-81795c0a1931', 'Tag Evers', '2025-04-01', 'month', '2025-04-15', 'day', '2019-04-16', 'day', 'elected', 'city Legistar member record (webapi.legistar.com/v1/madison, body 1)'),
  ('69212239-6212-469f-8cf0-aa87c78e33ad', 'ac7636a5-edf2-4f32-b712-1fdd5a8909f9', 'ec8b0379-795f-4bee-9d91-3a905323e9c4', 'Dina Nina Martinez-Rutherford', '2025-04-01', 'month', '2025-04-15', 'day', '2023-04-18', 'day', 'elected', 'city Legistar member record (webapi.legistar.com/v1/madison, body 1)'),
  ('8a22e915-0292-4904-a52f-636df2eefb90', 'baf31b38-4e8a-40d9-880d-a164a43c4bc4', 'c750da97-5082-4945-9287-66a5fdc9743c', 'Sabrina V. Madison', '2025-04-01', 'month', '2025-04-15', 'day', '2022-10-25', 'day', 'appointed', 'city Legistar member record (webapi.legistar.com/v1/madison, body 1)'),
  ('fe5ce12b-4157-499e-9baa-fa13189d2e86', '741070fb-a565-4b5f-af70-312733956cbb', '1b1cc19b-0f42-4285-8c1a-15e43339a894', 'John P. Guequierre', '2025-04-01', 'month', '2025-04-15', 'day', '2024-01-23', 'day', 'appointed', 'city Legistar member record (webapi.legistar.com/v1/madison, body 1)'),
  ('39e49167-7ec7-4d82-905a-e0dc0bc29886', '86c3a5c2-cf35-49e5-b329-ca811712fb7b', 'ea6e644f-10ee-4b38-a201-62cb694e529d', 'Badri Lankella', '2025-04-01', 'month', '2025-04-15', 'day', NULL, NULL, NULL, 'first term, from 2025-04-15: city Legistar member record (webapi.legistar.com/v1/madison, body 1)'),
  ('9e89816b-7b88-41c6-9992-22bb7140dadf', '9bd09271-c3ca-4fc2-a573-c1f16455e37b', 'bd04f7e4-409c-4cc0-a5aa-adbe5984f9be', 'Joann Pritchett', '2025-04-01', 'month', '2025-04-15', 'day', NULL, NULL, NULL, 'first term, from 2025-04-15: city Legistar member record (webapi.legistar.com/v1/madison, body 1)'),
  ('bb96352b-2720-4174-bc94-7cd6859fa655', '1512eb0b-df87-4288-a598-0212d5520d02', 'dfdfc0ed-1585-4eab-b246-4b1aa8825dad', 'Will Ochowicz', '2026-04-21', 'day', '2026-04-21', 'day', '2025-04-15', 'day', 'elected', 'city Legistar member record (webapi.legistar.com/v1/madison, body 1)'),
  ('22a5a067-134e-4452-a689-3c15d6982d11', '188c6816-2e22-433a-8bff-fc020ca2da0e', 'fe834441-b9b8-499f-bc70-f3f666bc2beb', 'Davy Mayer', '2026-04-21', 'day', '2026-04-21', 'day', '2025-04-15', 'day', 'elected', 'city Legistar member record (webapi.legistar.com/v1/madison, body 1)'),
  ('420e56c6-63a2-41d1-b227-1a7df982c3c1', '07fd1bbc-a95d-4f85-8d24-67e8f2e0ef3a', '7357864f-8e8f-44c3-9577-d9d3448634f7', 'Julia Matthews', '2026-04-21', 'day', '2026-04-21', 'day', '2025-04-15', 'day', 'elected', 'city Legistar member record (webapi.legistar.com/v1/madison, body 1)'),
  ('03eaee03-f146-433f-8bc1-44f712f511a0', '6ced47ca-3da5-4ca4-a828-953c41aa5229', '289fc642-5a6b-4be6-b670-4717329fda6f', 'Sean O''Brien', '2026-04-21', 'day', '2026-04-21', 'day', '2025-04-15', 'day', 'elected', 'city Legistar member record (webapi.legistar.com/v1/madison, body 1)'),
  ('f1e9eefc-e163-4be3-9430-6d0ad724414a', '6651ce10-36f8-4d46-a584-b268fd8c52eb', '50de16ec-298f-4768-a13a-079283ff7339', 'Carmella Glenn', '2026-04-21', 'day', '2026-04-21', 'day', '2025-04-15', 'day', 'elected', 'city Legistar member record (webapi.legistar.com/v1/madison, body 1)'),
  ('4d603cfa-149f-44ad-848c-ee905fcaa8bc', 'c7ee1c03-63d7-4107-b076-72b1f059b0f7', '5e573acc-8dd4-4412-9eca-2b9d5afdf8ba', 'Michael E. Verveer', '2026-04-21', 'day', '2026-04-21', 'day', '1995-04-18', 'day', 'elected', 'city Legistar member record (webapi.legistar.com/v1/madison, body 1)'),
  ('cde1ac20-ed9e-437a-844a-1a4f4f98f4d8', 'f29c9754-363f-48ad-96f4-5773d2a29aa3', '61f0760d-d6be-46db-a539-832acd3e4bdd', 'Yannette Figueroa Cole', '2026-04-21', 'day', '2026-04-21', 'day', '2021-04-20', 'day', 'elected', 'city Legistar member record (webapi.legistar.com/v1/madison, body 1)'),
  ('8df3adaa-c1d1-45af-be0e-53d8d9326d54', 'a7dcaafd-75fa-43d7-b400-65a077cedb5b', '3048249e-a682-4100-8235-2b6655fd10bd', 'Barbara Harrington-McKinney', '2026-04-21', 'day', '2026-04-21', 'day', '2023-04-18', 'day', 'elected', 'District 20 since 2023-04-18, District 1 from 2015 until then (cityofmadison.com/node/30316)'),
  ('973f5a79-13a6-462e-b4d3-1bef41135d3a', '37505cfb-0a31-43d3-9154-c56963036311', '6aa4ffc2-be24-49f7-82d2-69e260a9be97', 'Satya Rhodes-Conway', '2023-04-01', 'month', '2023-04-18', 'day', '2019-04-16', 'day', 'elected', 'city Legistar member record (webapi.legistar.com/v1/madison, body 1); second term sworn 2023-04-18 (cityofmadison.com/node/30316)'),
  ('5344da3d-7c35-4916-a3ac-279712ef610d', '3e5e059b-7528-4a96-92df-c58bb15a0bc1', 'd2ed1786-7ac3-4747-89d9-593949fb1ae8', 'Gregory F.X. Daly', '2023-01-01', 'month', '2023-01-01', 'month', '2007-01-01', 'year', 'elected', 'elected 2006 (stlouis-mo.gov/government/departments/collector/profiles/Gregory-fx-daly.cfm); assumed office 2007 (ballotpedia.org/Gregory_Daly)'),
  ('ea69a797-6f32-422a-b381-cedadd0a5b0e', '83be7ea8-c155-44d7-89e3-977b87c3334a', '733b6176-ab75-46b5-9e94-8fdce1341e51', 'Michael Butler', '2023-01-01', 'month', '2023-01-01', 'month', '2019-01-02', 'day', 'elected', 'sworn in Wednesday 2019-01-02 (stlpr.org, 2019-01-03)'),
  ('c1d4ab71-5900-4b51-9315-1e41735ca6c4', 'a9105587-1972-4a96-8743-b2ede0c123af', 'b8f7b88f-0d02-432f-9337-ab7ad1e68db7', 'Mavis Thompson', '2023-01-01', 'month', '2023-01-01', 'month', '2013-10-15', 'day', 'appointed', 'sworn in 2013-10-15 (stlouis-mo.gov License Collector News Archive); Ballotpedia says 2013-10-14'),
  ('20bd4741-d510-43f8-9bc0-9b40912dde72', '2deaf139-7580-4182-a5e1-531cfa1a2a9e', '515afa46-7458-4301-bb79-37943746157a', 'Gabriel Gore', '2025-01-01', 'month', '2025-01-01', 'month', '2023-05-30', 'day', 'appointed', 'sworn in 2023-05-30 (stlpr.org, 2023-05-30)');

CREATE TEMP TABLE ca_0830_people ON COMMIT DROP AS
SELECT politician_id FROM ca_0830_plan UNION SELECT 'd1a7b0c4-5e92-4f36-8b1d-2c60e9f7a830'::uuid;

-- P1: every current term is the one the plan was built on, with nothing else for that person in that office.
DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n
    FROM ca_0830_plan pl
    JOIN essentials.office_terms t ON t.id = pl.term_id AND t.office_id = pl.office_id AND t.politician_id = pl.politician_id
         AND t.term_start = pl.old_start AND t.start_precision = pl.old_precision AND t.term_end IS NULL
    JOIN essentials.politicians p ON p.id = pl.politician_id AND p.full_name = pl.full_name
   WHERE NOT EXISTS (SELECT 1 FROM essentials.office_terms e WHERE e.office_id = pl.office_id
                        AND e.politician_id = pl.politician_id AND e.id <> pl.term_id);
  IF n <> 61 THEN RAISE EXCEPTION 'CA_0830 P1: % of 61 people are held as planned', n; END IF;
END $$;

INSERT INTO essentials.politicians (id, full_name, first_name, last_name, is_active, source)
VALUES ('d1a7b0c4-5e92-4f36-8b1d-2c60e9f7a830', 'Devine O. Nzegwu', 'Devine', 'Nzegwu', true, 'appointed to the Madison Common Council 2026-09-08 (cityofmadison.com/node/125166) (CA_0830)');

-- @incumbency-decision: gated — moves current starts, adds past terms and seats one appointee; the guard compares every race row of these people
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
   AND rc.politician_id IN (SELECT politician_id FROM ca_0830_people);


UPDATE essentials.office_terms t
   SET term_start = pl.new_start, start_precision = pl.new_precision, source = t.source || ' | CA_0830: start corrected from ' || pl.old_start || '; ' || pl.evidence
  FROM ca_0830_plan pl WHERE t.id = pl.term_id AND pl.new_start <> pl.old_start;

INSERT INTO essentials.office_terms (office_id, politician_id, term_start, term_end, start_precision, how_started, how_ended, source)
SELECT office_id, politician_id, first_start, new_start - 1, first_precision, how_started, 'term_expired', 'CA_0830: ' || evidence
  FROM ca_0830_plan WHERE first_start IS NOT NULL;

UPDATE essentials.office_terms
   SET term_end = DATE '2026-07-31', how_ended = 'resigned', source = source || ' | CA_0830: resigned effective 2026-07-31 (cityofmadison.com/node/125166)'
 WHERE id = 'a2d76d78-67c7-40ac-9330-cbe58ab4f204';

SELECT essentials.seat_officeholder('c1c1effc-9be6-459a-8d2a-c552a659bfb7', 'd1a7b0c4-5e92-4f36-8b1d-2c60e9f7a830', DATE '2026-09-08',
  'CA_0830: appointed by the Common Council 2026-09-08 to the District 1 vacancy (cityofmadison.com/node/125166)', 'appointed', 'day');

DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM ca_0830_people;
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

-- P2: earlier rows touch the current term, current starts moved, District 1 changed hands.
DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM ca_0830_plan pl
    JOIN essentials.office_terms t ON t.id = pl.term_id AND t.term_start = pl.new_start AND t.start_precision = pl.new_precision
    JOIN essentials.office_terms e ON e.office_id = pl.office_id AND e.politician_id = pl.politician_id
         AND e.term_start = pl.first_start AND e.term_end = pl.new_start - 1 AND e.source LIKE 'CA_0830: %';
  IF n <> 53 THEN RAISE EXCEPTION 'CA_0830 P2: % of 53 earlier rows are in place', n; END IF;
  SELECT count(*) INTO n FROM ca_0830_plan pl
    JOIN essentials.office_current_holder och ON och.office_id = pl.office_id AND och.politician_id = pl.politician_id AND och.term_start = pl.new_start;
  IF n <> 60 THEN RAISE EXCEPTION 'CA_0830 P2: % of 60 people still hold their seat', n; END IF;
  SELECT count(*) INTO n FROM essentials.office_current_holder WHERE office_id = 'c1c1effc-9be6-459a-8d2a-c552a659bfb7' AND politician_id = 'd1a7b0c4-5e92-4f36-8b1d-2c60e9f7a830' AND term_start = DATE '2026-09-08';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0830 P2: Madison District 1 did not change hands'; END IF;
END $$;

COMMIT;
