BEGIN;

-- =============================================================================
-- CA_0841: eighteen Texas local bodies: when each official first took the seat they hold now, who has changed, and who takes office on 2027-01-01
-- =============================================================================
-- Created 2026-12-29 with Chris Andrews. Steward slot CA_0841 (CA_ = Chris Andrews).
-- Why: "Since" on a profile = when the person first took the office they hold now (ruling, Chris, 2026-12-28; backend/src/lib/officeSince.ts).
-- Bodies: Tarrant and Collin counties; Arlington, Blue Ridge, Euless, Fort Worth, Grapevine, Mansfield, North Richland Hills, Parker, Princeton;
--   the Allen, Frisco, Katy, Keller, McKinney, Plano and Richardson school boards. 161 officials. Evidence per person: backend/data/office-since/2026-12-29-tx-check.json
-- 1. 144 terms with no start get one. OLD VALUES: term_start NULL, start_precision as in ca_0841_starts (rows with a NULL old_start).
-- 2. 3 starts made exact. OLD VALUES -> new:
--     Lance Redmon (Katy ISD): 2019-05-01 month -> 2019-05-20 day
--     Dawn Champagne (Katy ISD): 2018-01-01 year -> 2018-05-21 day
--     Heather Washington (Keller ISD): 2024-01-01 month -> 2024-01-03 day
-- 3. Seats we showed as empty that have a holder. OLD VALUES: no current term; Keller Place 6 was is_vacant true, vacant_since 2025-12-20.
--     Tarrant County: Justice of the Peace, Precinct 1 -> Ralph Swearingin Jr. (2007-01-01, month)
--     Tarrant County: Judge, Criminal District Court No. 1 -> Elizabeth H. Beach (2013-10-01, month)
--     Tarrant County: Judge, 231st District Court -> Jesse Nevarez Jr. (2013-07-01, month)
--     Tarrant County: Judge, 236th District Court -> Dusty Fillmore (2026-01-01, month)
--     Tarrant County: Judge, 324th District Court -> Beth A. Poulos (2023-01-01, month)
--     Tarrant County: Judge, 432nd District Court -> Ruben Gonzalez Jr. (2009-10-01, day)
--     Tarrant County: Judge, Probate Court No. 2 -> Brook Bell (2026-01-01, year)
--     Frisco ISD: Board Member, Place 5 -> Misty Wamhoff (2026-06-01, year)
--     Keller ISD: Board Member, Place 6 -> Barbara Brewer (2026-11-16, day)
-- 4. Seats that changed hands in 2026. OLD VALUES: each outgoing term had term_end NULL and how_ended NULL.
--     Keller ISD: John Birt -> Rachel Weatherington (2026-11-16, day)
--     Keller ISD: Chris Coker -> Andrew Walsh (2026-11-16, day)
--     Richardson ISD: Debbie Rentería -> Nazlee Burney (2026-06-04, day)
--     Princeton: Ben Long -> Sumbel Zeb (2026-11-17, day)
--     Princeton: Carolyn David-Graves -> DeShawyna Walker (2026-11-17, day)
--     McKinney ISD: Stephanie O'Dell -> Jennifer Gray (2026-09-14, day)
--    O'Dell resigned 2026-08-17; Gray was sworn in 2026-09-14.
-- 5. 22 winners of 2026-11-03 who take office on 2027-01-01 (both counties' official results), stored now with that date as CA_0838 did: the seat changes by itself on the day.
--     Tarrant County, Justice of the Peace, Precinct 1: Ralph Swearingin Jr. -> Ricky Rodriguez
--     Tarrant County, Judge, Criminal District Court No. 1: Elizabeth H. Beach -> Cindy Stormer
--     Tarrant County, Judge, 231st District Court: Jesse Nevarez Jr. -> Lyndsay Newell
--     Tarrant County, Judge, 236th District Court: Dusty Fillmore -> Katherine Kim
--     Tarrant County, Judge, 324th District Court: Beth A. Poulos -> Crystal Gayden
--     Tarrant County, Judge, 432nd District Court: Ruben Gonzalez Jr. -> Courtney Miller
--     Tarrant County, County Judge: Tim O'Hare -> Alisa Simmons
--     Tarrant County, Commissioner, Precinct 2: Alisa Simmons -> Jared Williams
--     Tarrant County, Commissioner, Precinct 4: Manny Ramirez -> Nydia Cardenas
--     Tarrant County, District Attorney: Phil Sorrells -> Tiffany Burks
--     Tarrant County, District Clerk: Thomas Wilder -> Nathan Smith
--     Tarrant County, County Clerk: Mary Louise Nicholson -> Lydia Bean
--     Tarrant County, Justice of the Peace, Precinct 2: Mary Tom Curnutt -> Celina Vasquez
--     Tarrant County, Judge, County Criminal Court No. 5: Brad Clark -> Julya Billhymer
--     Tarrant County, Judge, County Criminal Court No. 9: Brian Bolton -> Lesa Pamplin
--     Tarrant County, Judge, Criminal District Court No. 4: Andy Porter -> John Brender
--     Tarrant County, Judge, 297th District Court: Amy Allin -> Fred Howey
--     Tarrant County, Judge, 323rd District Court: Alex Kim -> Brian Willett
--     Tarrant County, Judge, 325th District Court: Cynthia Terry -> Andy Griffin
--     Tarrant County, Judge, 371st District Court: Ryan Hill -> Marq Clayton
--     Collin County, Commissioner, Precinct 2: Cheryl Williams -> Michael Slaughter
--     Collin County, Commissioner, Precinct 4: Duncan Webb -> Julie Holmer
-- 6. Princeton Place 5 is vacant: Steven Deffibaugh resigned effective 2026-10-14, no successor yet. OLD VALUES: is_vacant false, vacant_since NULL, term_end NULL.
-- 7. McKinney ISD place numbers were wrong. OLD TITLES: office 5dec5960-373f-438b-a018-be50c7180bf4 (Oaxaca) Place 1, now 7; f8bde321-19f9-4348-8817-dc07cc0b06e2 (Dankel) Place 7, now 4; 221e1b00-917e-4909-bb70-0aa3dcc07dd1 Place 4, now 1.
--    Office 221e1b00-917e-4909-bb70-0aa3dcc07dd1 held Roxane Morrison (politician ee86017f-3cd8-4dac-b3ff-63d9bfdb84f3), whom no roster, result or article shows on this board. Her term is deleted and she is set inactive.
--    OLD ROW: office_terms 0d2e099e-9a4e-4f83-9bcc-6096774ddf0f, term_start NULL, term_end NULL, start_precision unknown, how_started NULL, how_ended NULL,
--      source 'backfill from essentials.offices.politician_id (ADR 0002 phase 2, migration 1459)'; politicians.is_active true, politicians.office_id 221e1b00-917e-4909-bb70-0aa3dcc07dd1.
--    Larry Jagours, Place 1 since May 2021, was missing and takes that office.
-- 8. race_candidates.is_incumbent corrected: Bell and Fillmore false -> true (both sat by appointment on 2026-11-03); Rutledge true -> false (he won an open seat in the 2026-06-13 runoff).
-- Wamhoff: elected 2026-05-02, oath day not found; stored 2026-06-01 with precision year, the day after the stored end of Mark Hill's term.
-- Fox (Katy ISD) announced a retirement for 2026-10-12; no source confirms it took effect, so she stays.
-- Not established, still blank: Brianne Goetz (North Richland Hills), David Apple and Rhonda Williams (Blue Ridge).
-- January 1 is the start of Texas county and district terms.
--
-- ROLLBACK: delete the terms whose source starts 'CA_0841: '; set term_start / start_precision back from ca_0841_starts; for the outgoing people in 4, 5 and 6 set term_end and how_ended to NULL;
--   delete the 16 new politicians (source ends '(CA_0841)'); cut every source at ' | CA_0841'; restore 3, 6, 7 and 8 from the old values above.
-- NOT RE-RUNNABLE by design: P1 refuses once the rows have moved.
-- STATUS: see the PR; applied by hand with npm run db:apply-public.
-- @profile-decision: follow-up — Ralph Swearingin Jr., Elizabeth H. Beach, Jesse Nevarez Jr., Beth A. Poulos, Ruben Gonzalez Jr., Misty Wamhoff, Barbara Brewer, Rachel Weatherington, Andrew Walsh, Nazlee Burney, Sumbel Zeb, DeShawyna Walker, Jennifer Gray, Larry Jagours, Michael Slaughter, Julie Holmer; and Dusty Fillmore, Brook Bell, Ricky Rodriguez, Cindy Stormer, Lyndsay Newell, Katherine Kim, Crystal Gayden, Courtney Miller, Alisa Simmons, Jared Williams, Nydia Cardenas, Tiffany Burks, Nathan Smith, Lydia Bean, Celina Vasquez, Julya Billhymer, Lesa Pamplin, John Brender, Fred Howey, Brian Willett, Andy Griffin, Marq Clayton for their new offices
-- =============================================================================

CREATE TEMP TABLE ca_0841_starts (office_id uuid, politician_id uuid, term_id uuid, full_name text, old_start date, old_precision text, old_end date,
  new_start date, new_precision text, how_started text, evidence text) ON COMMIT DROP;
INSERT INTO ca_0841_starts VALUES
  ('407b1f0b-0cca-49df-b817-b5a9f52d0e45', 'c599e6e0-1f3c-4227-a0ce-22b24d22b66c', '90ed560d-ca2b-43cb-af76-a9bbf14aa794', 'Roderick Miles Jr', NULL, 'day', NULL, '2025-01-01', 'month', 'elected', 'tarrantcountytx.gov/en/commissioner-1/about-us/commissioner1.html; tarrantcountytx.gov/en/tarrant-county-archives/holdings/historical-county-records/elected-officials/judges-and-commissioners.html'),
  ('26c95db4-1358-4f68-8874-3ec193b927d3', '2c35b4b4-0683-488e-81a1-7790f5966db0', '5173d9c2-554d-4210-bbe0-66f94346d539', 'Alisa Simmons', NULL, 'day', NULL, '2023-01-01', 'month', 'elected', 'nbcdfw.com/news/politics/tarrant-county-commissioners-court-holds-first-2023-meeting-with-new-judge-commissioners/3166926/; tarrantcountytx.gov/en/tarrant-county-archives/holdings/historical-county-records/elected-officials/judges-and-commissioners.html'),
  ('a57dedea-57c7-4d8f-bbd0-609e426ee62c', '6212caa4-81da-4df6-905b-1eca572f0064', '6a77741b-6a74-4a7e-b325-02b0e3f5b5f3', 'Matt Krause', NULL, 'day', NULL, '2025-01-01', 'month', 'elected', 'tarrantcountytx.gov/en/tarrant-county-archives/holdings/historical-county-records/elected-officials/judges-and-commissioners.html; tarrantcounty.com/content/dam/main/elections/2024/1124/reports/cumulative.pdf'),
  ('cd6081fe-8b6a-4a3b-b5f4-08f1dcded885', '24eac07a-5542-41b2-9164-72a55ea11d77', '4e02431a-c312-4389-a9c5-d9de844b83d7', 'Manny Ramirez', NULL, 'day', NULL, '2023-01-01', 'month', 'elected', 'nbcdfw.com/news/politics/tarrant-county-commissioners-court-holds-first-2023-meeting-with-new-judge-commissioners/3166926/; tarrantcountytx.gov/en/tarrant-county-archives/holdings/historical-county-records/elected-officials/judges-and-commissioners.html'),
  ('1d1bdd6e-d690-4a3f-9bf7-46a02f60d965', '4811aa62-3e47-4187-83ef-bc664c253652', 'e4e91bbe-4fd8-401e-b05b-baa2ecb207d9', 'Tim O''Hare', NULL, 'day', NULL, '2023-01-01', 'day', 'elected', 'nbcdfw.com/news/politics/tarrant-county-commissioners-court-holds-first-2023-meeting-with-new-judge-commissioners/3166926/; tarrantcountytx.gov/en/county-judge.html'),
  ('9dcf5bb0-ff51-4618-8cbc-dcdc34c54602', '46df0e49-5dd6-4abf-84ce-e4d8e18757ea', '52e9cc3c-720b-459f-ac6c-4d19319a62f4', 'Mary Louise Nicholson', NULL, 'day', NULL, '2011-01-01', 'day', 'elected', 'tarrantcountytx.gov/en/tarrant-county-archives/holdings/historical-county-records/elected-officials/historical-list-of-tarrant-cou; tarrantcountytx.gov/en/elections/online-resources/elected-officials.html'),
  ('d7d69648-b4cf-4bc1-a82f-9a4d99113ded', '830a7632-65eb-4a53-8063-e344b59b8077', 'e1668fa4-9657-48f6-ab1e-d11c1c5bd069', 'Phil Sorrells', NULL, 'day', NULL, '2023-01-02', 'day', 'elected', 'fox4news.com/news/new-tarrant-county-district-attorney-sworn-in; tarrantcountytx.gov/en/tarrant-county-archives/holdings/historical-county-records/elected-officials/district-attorneys.html'),
  ('d09d9c29-284d-4220-9292-53028b2bd6a0', '2f73b488-ae35-496d-b8d8-2a338cb89c62', 'b7d726d1-976e-422d-98a8-3dbe771207b4', 'Thomas Wilder', NULL, 'day', NULL, '1995-01-01', 'month', 'elected', 'tarrantcountytx.gov/en/tarrant-county-archives/holdings/historical-county-records/elected-officials/historical-list-of-tarrant-cou; tarrantcountytx.gov/en/elections/online-resources/elected-officials.html'),
  ('3c452e93-4510-4ff6-9bed-a4d0f7a75451', 'b4f89c2f-729b-4cef-8a34-d40f77d83a0a', 'd0911b52-be95-486d-bf00-021ff6053aac', 'Mary Tom Curnutt', NULL, 'day', NULL, '2013-05-07', 'day', 'appointed', 'tarrantcountytx.gov/content/dam/main/auditor/AuditReports/AuditFY2013/27.%20Auditor%27s%20Report%20-%20Justice%20of%20the%20Peace%; tarrantcountytx.gov/en/justice-of-the-peace-courts/justice-2/judge-curnutt-bio.html'),
  ('75d74419-bb56-49c7-a005-f7ca7dbf403c', 'e566886d-ea5e-443e-893c-d10a8c074ed5', '4d599ae8-42ae-474f-9d69-6971cc24bcda', 'Bill Brandt', NULL, 'day', NULL, '2018-05-01', 'day', 'appointed', 'judgebillbrandt.com/about; tarrantcountytx.gov/content/dam/main/auditor/AuditReports/Audits%20Issued%20FY2018/21._Auditors_Report_-_Financial_Controls_Review'),
  ('c45e0809-64a6-4939-a7a3-b5b3879b17fa', 'b3a736df-bef3-42dc-b506-5074ec3947ce', '5dce307c-590f-421c-a375-468e38f884a4', 'Christopher Gregory', NULL, 'day', NULL, '2018-10-16', 'day', 'appointed', 'tarrantcountytx.gov/content/dam/main/auditor/AuditReports/AuditFY2019/11._Auditors_Report_-_Exit_Review_For_Justice_of_The_Peace_P; tarrantcountytx.gov/en/justice-of-the-peace-courts/justice-4.html'),
  ('eff8afb6-5645-44a1-941d-7e5e7df93378', '45980258-a826-4324-b56d-adccfb774df1', '0c1478f0-6e10-4840-97ab-7014a3583bf3', 'Sergio De Leon', NULL, 'day', NULL, '2012-11-19', 'day', 'elected', 'tarrantcountytx.gov/content/dam/main/auditor/AuditReports/AuditFY2013/7.%20Auditor%27s%20Report%20-%20Justice%20of%20the%20Peace%2; tarrantcountytx.gov/en/justice-of-the-peace-courts/justice-5/about-us/judge-sergio-l-de-leon.html'),
  ('97a80369-5b82-4696-9bc1-6567e13b007d', 'eb5b2070-e8c5-4546-8b31-7ed9693bbbba', 'b4a3d05e-ac2d-4c3d-ae25-6603db5b2ba9', 'Jason Charbonnet', NULL, 'day', NULL, '2019-01-01', 'day', 'elected', 'tarrantcountytx.gov/content/dam/main/auditor/AuditReports/AuditFY2019/14._Auditors_Report_-_Exit_Review_For_Justice_of_The_Peace_P; tarrantcountytx.gov/en/elections/online-resources/elected-officials.html'),
  ('1d32a618-24a5-4f4b-b51c-0237fdd5d198', 'c1d2fd0a-45d6-4d59-aec8-5423d0075f12', '99d3c6e7-5e46-43b1-857b-60f5d5bc2434', 'Kenneth Sanders', NULL, 'day', NULL, '2019-01-01', 'day', 'elected', 'tarrantcountytx.gov/content/dam/main/auditor/AuditReports/AuditFY2019/16._Auditors_Report_-_Exit_Review_of_the_Justice_of_the_Peac; tarrantcountytx.gov/en/elections/online-resources/elected-officials.html'),
  ('4dcd1f08-2f2e-423d-9ced-86ae2fbb2483', '2c5b9d6a-ee3e-4ff0-bc7a-7c858db52942', 'becb9056-bf68-4d74-96c5-3f27bbb5d1a8', 'Lisa Woodard', NULL, 'day', NULL, '2011-01-01', 'day', 'elected', 'tarrantcountytx.gov/en/justice-of-the-peace-courts/justice-8.html; tarrantcountytx.gov/en/justice-of-the-peace-courts/justice-8/about-us/judge-woodard-bio.html'),
  ('374ca82a-f202-5057-9281-81271ae41def', 'a8b06d8c-4d27-5e22-96dd-d8437360663c', '6e8f3a3e-5823-4ee3-8a52-cd48aa0b0db0', 'Rebecca Fox', NULL, 'unknown', NULL, '2021-05-17', 'day', 'elected', 'thekatynews.com/2021/05/18/fox-champagne-sworn-in-as-katy-isd-trustees/; coveringkaty.com/news/katy/rebecca-fox-announces-oct-12-retirement-from-katy-isd-board/'),
  ('05a9a405-e331-4f91-b565-141395c7dd32', '4aec65f8-f729-4430-bc24-555b40762a14', '7cffd9bd-f032-4bbd-a542-5434e0d000d0', 'Don Pierson', NULL, 'day', NULL, '2011-01-01', 'day', 'elected', 'txcourts.gov/media/1455869/2023-county-courts-at-law-statutory-probate-courts.pdf; tarrantcountytx.gov/content/dam/main/elections/2010/03022010/results/cumulative_rep.pdf'),
  ('417a3302-3703-457c-8b43-91d2f084d425', 'd6afdea6-0a39-4b43-be7d-d6f73811687b', 'f9881635-68ea-4221-80db-3fe9b21da16f', 'Jennifer Rymell', NULL, 'day', NULL, '2003-01-01', 'day', 'elected', 'txcourts.gov/media/1455869/2023-county-courts-at-law-statutory-probate-courts.pdf; tarrantcountytx.gov/content/dam/main/elections/archive/2002/rep_cumulative_report8.pdf'),
  ('e1656b6c-59eb-4ae8-81b0-c4cfff97c744', '196836ce-dc38-49f6-8d4a-62086364b76b', 'd53ce1b7-72b9-4681-b609-d95b3cfe5891', 'Mike Hrabal', NULL, 'day', NULL, '2011-01-01', 'day', 'elected', 'txcourts.gov/media/1455869/2023-county-courts-at-law-statutory-probate-courts.pdf; tarrantcountytx.gov/content/dam/main/elections/2010/03022010/results/cumulative_rep.pdf'),
  ('e017a261-a4a9-47c0-8156-f8f0cefa6566', 'ba3e17b7-219a-4700-bb39-01e49998ad80', '99752746-345c-42d8-b964-1a041e505f55', 'David Cook', NULL, 'day', NULL, '2015-01-01', 'day', 'elected', 'txcourts.gov/media/1455869/2023-county-courts-at-law-statutory-probate-courts.pdf; tarrantcountytx.gov/content/dam/main/elections/2014/Mar4/results/cumulative_rep.pdf'),
  ('0a544cbe-a86b-4109-ac20-a38541e03b71', '547756b3-9c8a-4bf3-b565-476c1cff7359', '26537b32-fa97-4d62-b43b-60425889d20f', 'Trent Loftin', NULL, 'day', NULL, '2023-01-01', 'day', 'elected', 'txcourts.gov/media/1455869/2023-county-courts-at-law-statutory-probate-courts.pdf; tarrantcountytx.gov/content/dam/main/elections/2022/pm22/reports/cumulative_rep.pdf'),
  ('efa3bb72-6ad4-40aa-8bdd-f465ad8cf317', '81650aae-6a55-4da1-b4e4-8b5df54d1305', '10dc698c-c405-46c2-87c3-239b2f1d6cb5', 'Carey Walker', NULL, 'day', NULL, '2015-01-01', 'day', 'elected', 'txcourts.gov/media/1455869/2023-county-courts-at-law-statutory-probate-courts.pdf; tarrantcountytx.gov/content/dam/main/elections/2014/Nov4/cumulative.pdf'),
  ('8d47ef3d-863f-4c14-9f89-51b5bba08c5c', '4a1895f3-112e-4809-8fcc-10bdb213150d', 'ab292e36-1ae8-4313-bdbe-16419895082a', 'Bob McCoy', NULL, 'day', NULL, '2015-01-01', 'day', 'elected', 'txcourts.gov/media/1455869/2023-county-courts-at-law-statutory-probate-courts.pdf; tarrantcountytx.gov/content/dam/main/elections/2014/Mar4/results/cumulative_rep.pdf'),
  ('34a5253b-98cb-43b7-8dfa-525bd2968be7', '5d186608-0ded-4b70-8ab4-b949235ab308', 'bc27035c-023b-4360-b5b0-86e9bca05dec', 'Deborah Nekhom', NULL, 'day', NULL, '2003-01-01', 'day', 'elected', 'txcourts.gov/media/1455869/2023-county-courts-at-law-statutory-probate-courts.pdf; tarrantcountytx.gov/content/dam/main/elections/archive/2002/rep_cumulative_report8.pdf'),
  ('75cf9071-a5be-464b-a94b-e2b84e878f09', 'b64b9747-527a-4651-a08d-18344263b14e', 'ec1b946b-2f6e-4c17-b109-250f58db91ea', 'Brad Clark', NULL, 'day', NULL, '2023-01-01', 'day', 'elected', 'txcourts.gov/media/1455869/2023-county-courts-at-law-statutory-probate-courts.pdf; tarrantcountytx.gov/content/dam/main/elections/2022/1122/reports/cumulative.pdf'),
  ('29a3f8c9-1381-47ef-b253-17d8f74aeb7c', '30f408b4-676c-4cab-8749-03ae38e14b6a', '4c1633c4-8068-4664-9f20-1df9565f5b53', 'Randi Hartin', NULL, 'day', NULL, '2023-01-01', 'day', 'elected', 'txcourts.gov/media/1455869/2023-county-courts-at-law-statutory-probate-courts.pdf; tarrantcountytx.gov/content/dam/main/elections/2022/1122/reports/cumulative.pdf'),
  ('8fb8ac07-0936-4f53-82e5-919205f88e09', '4ae0e032-0c2e-413a-960e-7bf0dd568874', 'a5a8b71f-1ca1-4a45-85a4-078e72013566', 'Eric Starnes', NULL, 'day', NULL, '2023-01-01', 'day', 'elected', 'txcourts.gov/media/1455869/2023-county-courts-at-law-statutory-probate-courts.pdf; tarrantcountytx.gov/content/dam/main/elections/2022/1122/reports/cumulative.pdf'),
  ('005a5231-716e-4bb5-bedf-0594cbeb063b', '978be8fa-5628-4f1a-b503-b865e16cf8d2', 'd7cc32b7-7ad7-47ee-b1a7-87eee5a66a48', 'Charles Vanover', NULL, 'day', NULL, '2015-01-01', 'day', 'elected', 'txcourts.gov/media/1455869/2023-county-courts-at-law-statutory-probate-courts.pdf; tarrantcountytx.gov/content/dam/main/elections/2014/Mar4/results/cumulative_rep.pdf'),
  ('63d90a08-d8cb-4c82-8324-180eabed7703', 'd85d8995-8381-44a5-bc67-a0c2a51ff10d', 'f606f256-f8b9-40bb-bf33-f924b8a39e52', 'Brian Bolton', NULL, 'day', NULL, '2023-01-01', 'day', 'elected', 'txcourts.gov/media/1455869/2023-county-courts-at-law-statutory-probate-courts.pdf; tarrantcountytx.gov/content/dam/main/elections/2022/pm22/reports/cumulative_rep.pdf'),
  ('aa536bdb-432f-4edc-85cd-aa30b7b84a35', '3692c66b-b294-4911-8b58-79c9e4d5d1c2', '15403e32-5c9c-4431-935c-a2004d9e2d75', 'Patricia Burns', NULL, 'day', NULL, '2025-01-01', 'year', 'appointed', 'judgeburns.org/about; txcourts.gov/media/1460593/2025-county-court-personnel.pdf'),
  ('4ec71374-0526-408c-bcf6-04754d84442d', '09c3a5cf-a890-4db1-918d-d866ce519aa8', '53bc7f48-09d4-433f-914c-23b4b5041247', 'Douglas A. Allen', NULL, 'day', NULL, '2023-01-01', 'month', 'appointed', 'gov.texas.gov/news/post/governor-abbott-appoints-allen-to-criminal-district-court-no-3-tarrant-county; tarrantcountytx.gov/content/dam/main/district-clerk/District_Clerk_Newsletter_Jan_2023.pdf'),
  ('9098f26e-0d46-48d2-8658-212d08af52c6', '32f713e1-ca36-4cdc-b78d-6873bf0d602a', '1da8cc93-c47d-498d-b17e-7e36bf39ead9', 'Andy Porter', NULL, 'day', NULL, '2023-01-01', 'month', 'elected', 'tarrantcountytx.gov/content/dam/main/elections/2022/1122/reports/cumulative.pdf; tarrantcountytx.gov/content/dam/main/district-clerk/District_Clerk_Newsletter_Jan_2023.pdf'),
  ('ae02c125-3203-44a6-99ab-46eb7bc8b744', '05ed9788-8949-480c-bfaf-e6317fbac42e', '19060718-2a52-4afe-9f76-cba08e1ea789', 'John P. Chupp', NULL, 'day', NULL, '2009-05-15', 'day', 'appointed', 'tarrantcountytx.gov/content/dam/main/district-clerk/DC_History.pdf; txdirectory.com/online/person/?id=35359'),
  ('0e1dad95-d7af-43e5-84fb-30abbab80649', 'ce0a90c0-7363-4843-9a69-187ee3d25203', '40cc5374-96db-47b9-b2a0-74cf35601bd5', 'Kenneth Newell', NULL, 'day', NULL, '2019-01-01', 'month', 'elected', 'tarrantcountytx.gov/content/dam/main/district-clerk/District_Clerk_Newsletter_Jan_2019.pdf; tarrantcountytx.gov/content/dam/main/elections/2018/1118/cumulative.pdf'),
  ('14b32e42-0264-4b0d-a3b8-cf81e70e684f', '056e183d-4e27-4fb9-8675-78b78f9ee831', 'e2fdf75e-7cd6-4d04-8d60-bdf303e8a8ee', 'Amy Allin', NULL, 'day', NULL, '2025-02-01', 'month', 'appointed', 'gov.texas.gov/news/post/governor-abbott-appoints-allin-to-297th-judicial-district-court; tarrantcountytx.gov/content/dam/main/Criminal-District-Attorney/DA-Newsletters/news-releases/2025/Amy_Allin_Appointment.pdf'),
  ('887ba502-18d3-443b-a759-cac7397ad125', '9c82c37b-f9fa-40ff-907b-512ace17398b', '1016205e-50b3-4e08-a93b-c1e6b10293a2', 'James Munford', NULL, 'day', NULL, '2019-01-01', 'month', 'elected', 'tarrantcountytx.gov/content/dam/main/district-clerk/District_Clerk_Newsletter_Jan_2019.pdf; txdirectory.com/online/person/?id=62552'),
  ('5d7b38bb-2794-4a8c-ae15-b265a786bb92', '490b4db5-664d-4395-b7ca-31196e095ade', '2e9f9a16-4816-48f1-99b4-436dbf5b9b30', 'Alex Kim', NULL, 'day', NULL, '2019-01-01', 'month', 'elected', 'tarrantcountytx.gov/content/dam/main/district-clerk/District_Clerk_Newsletter_Jan_2019.pdf; tarrantcountytx.gov/content/dam/main/elections/2018/1118/cumulative.pdf'),
  ('67f74094-a4ec-4d7f-99d7-fea32633e533', '12310f50-df5a-4c07-8e20-a9f3112190c5', '33158d37-5bdc-4707-9ade-4255a99e5a08', 'Cynthia Terry', NULL, 'day', NULL, '2023-01-01', 'month', 'elected', 'tarrantcountytx.gov/content/dam/main/district-clerk/District_Clerk_Newsletter_Jan_2023.pdf; tarrantcountytx.gov/en/family-courts/325th-district-court.html'),
  ('634c391b-4d4c-44a1-bb10-78439962fa32', 'f6d5e2a8-15fa-4fa1-b8ea-360ba6707970', '08f5dd7e-28ac-4dbf-afa3-183bb10bd400', 'Ryan Hill', NULL, 'day', NULL, '2022-03-01', 'month', 'appointed', 'gov.texas.gov/news/post/governor-abbott-appoints-hill-to-371st-judicial-district-court; tarrantcountytx.gov/content/dam/main/district-clerk/District_Clerk_Newsletter_Jan_2023.pdf'),
  ('1bc555d4-97e2-419c-830d-f94dcbbfa52d', '53642560-37b6-47b3-b778-a2d5eb23c8ad', 'd2f7c032-a459-4b7a-b0a6-8590f26723ad', 'Julie Lugo', NULL, 'day', NULL, '2023-01-01', 'month', 'elected', 'tarrantcountytx.gov/content/dam/main/district-clerk/District_Clerk_Newsletter_Jan_2023.pdf; tarrantcountytx.gov/en/criminal-courts/felony-courts/372nd-district-court.html'),
  ('07ca2546-4c40-47ff-a053-968d7d69c325', '9db8a291-2710-4260-8f2b-364090e72e9e', '741cf7eb-4e9b-4bdd-b741-30f44c84623d', 'Steven Jumes', NULL, 'day', NULL, '2022-08-01', 'month', 'appointed', 'gov.texas.gov/news/post/governor-abbott-appoints-jumes-to-485th-judicial-district-court; tarrantcountytx.gov/content/dam/main/elections/2022/1122/reports/cumulative.pdf'),
  ('a6507cc6-28d2-44ae-834c-2ef1699f630a', 'ddebce08-c065-40f1-9901-e5349e5382f4', 'd0aff4e1-48e0-4402-bdfe-3e159c0aa613', 'Mauricio Galante', NULL, 'day', NULL, '2024-05-14', 'day', 'elected', 'arlingtontx.gov/News-Articles/2024/May/Mauricio-Galante-Sworn-in-as-New-District-1-Arlington-City-Council-Representative; arlingtontx.gov/Government/City-Government/City-Council/City-Council-Members'),
  ('8b601602-ed5d-4792-b0e1-faeec0a06f5c', '4724a924-949b-4325-835c-3af5b91ae776', 'bbee1606-6188-4e11-bc25-e999117c7519', 'Raul H. Gonzalez', NULL, 'day', NULL, '2020-11-17', 'day', 'elected', 'patch.com/texas/arlington-tx/gonzalez-woolridge-sworn-new-arlington-city-council-representatives; arlingtontx.gov/Government/City-Government/City-Council/City-Council-Members'),
  ('c7f7d32d-7869-4210-97d1-ef2d9f98cc71', 'bd1ae7a4-a3ab-440d-ac56-2b8ab2e75fc0', 'e292ddbc-81a1-4933-a470-6087a56e6d18', 'Nikkie Hunter', NULL, 'day', NULL, '2021-06-29', 'day', 'elected', 'patch.com/texas/arlington-tx/jim-ross-sworn-arlingtons-new-mayor-nikkie-hunter-sworn-city-council-district-3; arlingtontx.gov/News-Articles/2026/May/Mayor-and-Council-Members-Sworn-In-During-May-12-June-23-Meetings'),
  ('71c321da-a72e-4c31-b73a-81e088147be3', '26a8fea4-cbf8-4fee-8a9d-792c24cae563', '434e7e37-0fe0-4a1a-af01-54a2d145fa9e', 'Tom Ware', NULL, 'day', NULL, '2026-05-12', 'day', 'elected', 'arlingtontx.gov/News-Articles/2026/May/Mayor-and-Council-Members-Sworn-In-During-May-12-June-23-Meetings; arlingtontx.gov/Government/City-Government/City-Council/City-Council-Members'),
  ('5946d2d0-6840-4b6b-a11e-0469ad245bfc', '45fc6161-6270-404c-986c-588db400ae16', '51a47bb5-034b-4f54-86f2-3938aed0a067', 'Brittney Garcia-Dumas', NULL, 'day', NULL, '2026-05-12', 'day', 'elected', 'arlingtontx.gov/News-Articles/2026/May/Mayor-and-Council-Members-Sworn-In-During-May-12-June-23-Meetings; arlingtontx.gov/Government/City-Government/City-Council/City-Council-Members'),
  ('c73884c1-5fcb-472f-8b46-a9b08ba42aba', '9d238fa0-3342-42d0-a3c4-41a0957f0b9d', '6249858e-952c-4efe-b427-f3922dd83b41', 'Long Pham', NULL, 'day', NULL, '2022-06-28', 'day', 'elected', 'arlingtontx.gov/News-Articles/2022/May/Councilmembers-Sworn-In-During-May-17th-June-28th-Council-Meetings; arlingtontx.gov/Government/City-Government/City-Council/City-Council-Members'),
  ('6ad0f37d-181b-4bf9-b483-e30af0442fda', 'db419ca7-a760-4724-b552-5b41fca0d1f9', 'b7baf0c2-18c0-478b-8a90-3fc56dd36136', 'Bowie Hogg', NULL, 'day', NULL, '2022-05-17', 'day', 'elected', 'arlingtontx.gov/News-Articles/2022/May/Councilmembers-Sworn-In-During-May-17th-June-28th-Council-Meetings; arlingtontx.gov/Government/City-Government/City-Council/City-Council-Members'),
  ('2a799b70-882d-4dc7-8724-c3b900bcb901', '4f0a0a15-19d4-451a-9728-6114e6ec8121', 'de8fa933-dcf0-4045-8f95-fa31062477eb', 'Dr. Jason Shelton', NULL, 'day', NULL, '2026-06-23', 'day', 'elected', 'arlingtontx.gov/News-Articles/2026/May/Mayor-and-Council-Members-Sworn-In-During-May-12-June-23-Meetings; arlingtontx.gov/Government/City-Government/City-Council/City-Council-Members'),
  ('bc38adce-6a30-4f2c-afd8-1720ab0fec3a', 'e1896b56-ac58-4f63-8015-ea8bc7f37eb8', '09c55b20-efd8-420c-815d-393ad61fdb9b', 'Jim Ross', NULL, 'day', NULL, '2021-06-29', 'day', 'elected', 'patch.com/texas/arlington-tx/jim-ross-sworn-arlingtons-new-mayor-nikkie-hunter-sworn-city-council-district-3; arlingtontx.gov/Government/City-Government/City-Council/City-Council-Members'),
  ('60323bc5-71a0-41f8-a81f-9b69c7d3d5bf', 'c7edfc36-0d3d-4b9f-900a-d81c05c3947e', '945bc477-1236-4be9-ba67-d00d3ed87cfa', 'Tamera Bounds', NULL, 'day', NULL, '2021-01-11', 'day', 'elected', 'mansfieldrecord.com/articles/mansfield-swears-in-citys-first-african-american-mayor; mansfieldtexas.gov/419/Tamera%20Bounds'),
  ('c4e7aafd-83d8-4491-97ca-fed73f896954', '44cf791b-e701-4f45-995a-8a2cffbec31c', '85c5c150-6bf2-46d9-8807-159522e64d34', 'Brent Newsom', NULL, 'day', NULL, '2023-05-22', 'day', 'elected', 'mansfieldtx.api.civicclerk.com/v1/Meetings/GetMeetingFileStream(fileId=613,plainText=false); mansfieldtexas.gov/421/Brent-Newsom'),
  ('c86a3e64-e798-4951-ac46-db3b8c6bd33a', 'b73c87f4-741e-46c5-9c4d-db87385f0271', '26ded5b7-b7cf-40fb-bd39-e6c2b93088f6', 'Juan Fresquez', NULL, 'day', NULL, '2024-05-13', 'day', 'elected', 'mansfieldtx.api.civicclerk.com/v1/Meetings/GetMeetingFileStream(fileId=642,plainText=false); mansfieldrecord.com/articles/city-council-candidate-withdraws-from-race'),
  ('e6149519-74bd-4e78-ab59-da6f3bf00286', '83258058-ac99-4bbf-bd38-2c27a7a9d47d', 'e20100b5-4d9b-4ffa-a2d8-727e8718fc63', 'Todd Simmons', NULL, 'day', NULL, '2025-06-23', 'day', 'elected', 'mansfieldtx.api.civicclerk.com/v1/Meetings/GetMeetingFileStream(fileId=1399,plainText=false); mansfieldtexas.gov/424/Todd-Simmons'),
  ('16320139-bbcd-41d7-8041-365c2778ecff', 'dbdc696c-863c-4f9f-a9e9-b32d09f2ea21', 'e434438e-7f84-4b1c-a35a-5403f48e8aa2', 'Todd Tonore', NULL, 'day', NULL, '2020-11-01', 'month', 'elected', 'mansfieldtexas.gov/430/Todd-Tenore; mansfieldrecord.com/articles/elections-lead-to-three-local-run-offs'),
  ('6c983e94-a8a5-444d-a96c-eee5c5a362e4', '965d83df-2869-41ee-ad7d-d2ffd4e0633d', 'cab624c4-fc82-43a8-8536-af2eaebf0e82', 'Dr. Jim Vaszauskas', NULL, 'day', NULL, '2026-05-26', 'day', 'elected', 'mansfieldtexas.gov/433/Jim-Vaszauskas; mansfieldrecord.com/articles/x-638'),
  ('62c73ec3-b669-4655-b1e4-2f3fead4bbca', 'c9a4b34b-8770-430d-a1f8-d42ab3b504b1', '86a9642b-ee8b-483c-b664-43a9a5cdc2e5', 'Michael Evans', NULL, 'day', NULL, '2021-01-11', 'day', 'elected', 'texasmetronews.com/7546/michael-evans-mansfields-first-black-mayor-sworn-in-for-first-term; mansfieldrecord.com/articles/mansfield-swears-in-citys-first-african-american-mayor'),
  ('9c91dd5d-4361-4682-8fa7-19b8ba03e398', '851b2bfb-1d5b-482c-807c-a1bfae048ae0', '3484fc7c-3e24-4ffe-addd-805a5dc987e9', 'Jeanette Martinez', NULL, 'unknown', '2027-05-31', '2023-06-20', 'day', 'elected', 'fortworthtexas.gov/government/elected-officials/jeanette-martinez'),
  ('671ddd93-fcbb-482a-8df7-346f04108f63', 'ef63fd11-2f59-4ef4-8a61-937e62136576', '91e81b51-ed34-423c-8c23-f03eeaacb209', 'Carlos Flores', NULL, 'unknown', '2027-05-31', '2017-06-20', 'day', 'elected', 'fortworthtexas.gov/government/elected-officials/carlos-flores; tarrantcounty.com/content/dam/main/archives/Fort%20Worth%20Mayors%20and%20Council%20Since%201967.pdf'),
  ('0ae35875-9cd2-4a96-89cd-1fde8d87ae8f', '43cc0180-4936-4695-b5c3-02411c0214f9', '37c68859-051c-4eca-befb-7d99810ac1a9', 'Michael D. Crain', NULL, 'unknown', '2027-05-31', '2021-05-11', 'day', 'elected', 'fortworthbusiness.com/business/parker-sworn-in-as-fort-worth-mayor-as-new-younger-leaders-take-stage/; communityimpact.com/keller-roanoke-northeast-fort-worth/government/fort-worth-swears-in-new-mayor-mattie-parker-council-newcomers/'),
  ('831a5733-5836-4fa7-8eeb-7643a3ce1398', 'a8101c83-26ca-4c69-9070-5651ce812afe', '8412245e-62c8-464f-ab53-222e09c26363', 'Charles Lauersdorf', NULL, 'unknown', '2027-05-31', '2023-05-16', 'day', 'elected', 'fortworthtexas.gov/government/elected-officials/charles-lauersdorf; fortworthreport.org/2023/05/16/two-newcomers-welcomed-to-fort-worth-city-council-as-members-are-sworn-in/'),
  ('0d181bb2-5d49-4eb3-8a9d-4e4b37f247e5', 'e64a39c8-fe2f-4b74-b618-4d29765d9273', 'a04d3af6-3100-4b7c-b3c7-4f1b7de4fd0f', 'Deborah Peoples', NULL, 'unknown', '2027-05-31', '2025-05-13', 'day', 'elected', 'fortworthtexas.gov/government/elected-officials/deborah-peoples; fortworthbusiness.com/?p=826158'),
  ('cd1ac866-7086-41b8-bd45-d66fd75649f1', 'a6e77ed2-991d-4321-94d7-6b0eb7cd3577', 'fcc45c40-a6a7-44df-b556-ec444360f9f4', 'Mia Hall', NULL, 'unknown', '2027-05-31', '2025-06-17', 'day', 'elected', 'fortworthtexas.gov/government/elected-officials/mia-hall; fortworthreport.org/2025/06/19/council-to-vote-on-suspending-fort-worths-diversity-and-inclusion-department/'),
  ('f0c6974e-4923-428e-9771-b0723beb3071', 'ca3860a3-945d-48e1-a77a-7f1b0e27d7ef', 'd0bb0160-c17a-40ee-b3bd-0e175b8eebc1', 'Macy Hill', NULL, 'unknown', '2027-05-31', '2023-05-16', 'day', 'elected', 'fortworthtexas.gov/government/elected-officials/macy-hill; fortworthreport.org/2023/05/16/two-newcomers-welcomed-to-fort-worth-city-council-as-members-are-sworn-in/'),
  ('f053679c-94c3-42cb-b24f-8ac733acc0e8', '50de4546-92d8-4dda-8aa8-28b59f9d090a', '7f72130d-3ffa-4baa-99b3-7da4e0a258e5', 'Chris Nettles', NULL, 'unknown', '2027-05-31', '2021-06-15', 'day', 'elected', 'fortworthtexas.gov/government/elected-officials/chris-nettles; communityimpact.com/keller-roanoke-northeast-fort-worth/government/fort-worth-swears-in-new-mayor-mattie-parker-council-newcomers/'),
  ('99578f5b-7e06-4da2-a0db-0823dabdce62', '4f060d40-a80b-4944-977c-5607656ae2a3', '3e5f240b-1a3c-450c-a3ca-107da2c0bd9f', 'Elizabeth M. Beck', NULL, 'unknown', '2027-05-31', '2021-06-15', 'day', 'elected', 'fortworthtexas.gov/government/elected-officials/elizabeth-beck; communityimpact.com/keller-roanoke-northeast-fort-worth/government/fort-worth-swears-in-new-mayor-mattie-parker-council-newcomers/'),
  ('cd8e6ae1-1329-40f6-87d8-229879f7b00c', '31423a8c-1f12-4f26-b287-d6713518aaf3', '32c3769b-8bde-4679-8a38-50109076f5e5', 'Mattie Parker', NULL, 'unknown', '2027-05-31', '2021-06-15', 'day', 'elected', 'fortworthtexas.gov/government/elected-officials/mattie-parker; communityimpact.com/keller-roanoke-northeast-fort-worth/government/fort-worth-swears-in-new-mayor-mattie-parker-council-newcomers/'),
  ('d33373a2-de64-4d79-977e-a048c1e7db46', '5d6b5fe8-27ac-42bb-9a64-c2b145090a04', '5f842379-27c0-4c64-b925-2359a8ee0598', 'Zariyan Stark', NULL, 'day', NULL, '2026-05-01', 'month', 'elected', 'fortworthreport.org/2026/04/06/heres-whats-on-the-may-2-ballot-in-tarrant-county/; txdirectory.com/online/person/?id=30238&office=3132'),
  ('e582393b-63d9-4c7b-bc81-63f76ee7bc03', 'e959d97d-fe3b-44a8-92e8-e944cbe7947e', '53b6219d-06ad-41c3-a6c7-0e0842fc0861', 'Jeremy Tompkins', NULL, 'day', NULL, '2014-05-01', 'month', 'elected', 'tarrantcountytx.gov/content/dam/main/elections/2014/May10/results/cumulative.pdf; trtcmobility.org/leadership/'),
  ('7eecdfad-1515-43fc-90ae-ae823fb6d32f', '38185417-a467-4f98-883b-f3f2f365edc5', '5d8215ce-4fa3-44be-8d7d-929729f87764', 'Eddie Price', NULL, 'day', NULL, '2014-01-01', 'year', 'unknown', 'txdirectory.com/online/person/?id=49739&office=5846; kbkg.com/management/eddie-price'),
  ('340c6da6-1d50-473c-9501-71215ccb9a19', '2e5e108a-801a-478f-9dac-db6ef72d9c8f', '0739d8d6-073d-4987-aae8-e3cd8c46fc7d', 'Perry Bynum', NULL, 'day', NULL, '2019-05-01', 'month', 'elected', 'tarrantcountytx.gov/content/dam/main/elections/2019/0519/cumulative.pdf; tarrantcountytx.gov/content/dam/main/elections/2018/EN18/cumulative.pdf'),
  ('fbba07cb-0b06-49de-b05b-4c50739007c8', 'a3de3a67-0c1e-47d3-94f1-55797a01cc14', '84c64afd-4ae1-4f2f-bcb2-446d6f76f594', 'Annabel Eads', NULL, 'day', NULL, '2024-06-01', 'month', 'elected', 'tarrantcountytx.gov/content/dam/main/elections/2024/er24/reports/cumulative.pdf; tarrantcountytx.gov/content/dam/main/elections/2024/en24/reports/cumulative.pdf'),
  ('8d61b6f3-e914-4cb4-bc48-2dbebced64c2', '5c55d5a6-770d-4e9d-89c3-a2274989908b', '8475393d-ce6d-4476-822e-b3564f9c13db', 'Tika Paudel', NULL, 'day', NULL, '2021-06-01', 'month', 'elected', 'tarrantcountytx.gov/content/dam/main/elections/2021/0621/reports/cumulative.pdf; tarrantcountytx.gov/content/dam/main/elections/2024/en24/reports/cumulative.pdf'),
  ('40bc59d4-3c78-4767-9036-221a211ee886', '79268918-17a1-4698-8307-51d795e4d315', '8a6f3a35-9eb1-4434-ae6e-39562d3626df', 'Tim Stinneford', NULL, 'day', NULL, '2026-05-01', 'month', 'elected', 'fortworthreport.org/2026/01/30/longtime-mayor-of-euless-heading-out-but-pledges-to-remain-in-the-citys-game/; fortworthreport.org/2026/04/06/heres-whats-on-the-may-2-ballot-in-tarrant-county/'),
  ('130d78e6-1089-480b-aa14-566f3d26390e', 'e6885abe-32bf-4455-9dd3-f3bd34c77980', 'd66dd638-2d0b-41b6-af5a-73fce6fc1fe7', 'Paul Slechta', NULL, 'day', NULL, '2015-12-01', 'month', 'elected', 'tarrantcountytx.gov/content/dam/main/elections/2015/December/cumulative.pdf; communityimpact.com/grapevine-colleyville-southlake/vote/slechta-wins-grapevine-city-council-place-1-race/'),
  ('8523bc3e-9142-4ac0-85cf-29e1c0c91f7f', '861b0380-8f93-4ca7-a08f-68d9fcf0476c', '6852b387-6379-4e7c-b8c2-0bdcf65520b3', 'Sharron Rogers', NULL, 'day', NULL, '1985-01-01', 'year', 'elected', 'grapevinetexas.gov/95/Place-2---Sharron-Rogers; communityimpact.com/dallas-fort-worth/news/tate-re-elected-as-grapevine-mayor/'),
  ('e5d6ceeb-de97-4a1d-b261-9adf44a7e57c', '6964e43d-467a-4255-8eb6-163d86dd31ef', 'c1355e31-b544-407c-a08e-124ea6762210', 'Leon Leal', NULL, 'day', NULL, '2019-05-01', 'month', 'elected', 'tarrantcountytx.gov/content/dam/main/elections/2019/0519/cumulative.pdf; grapevinetexas.gov/96/Place-3---Leon-Leal'),
  ('a3733ed4-745c-4733-bfb0-976fe1c00f9e', 'c3154157-47d3-4301-ad75-5711b82c0d41', '40302085-86df-4c1b-b09f-202b63d97ee6', 'Sean Shope', NULL, 'day', NULL, '2025-05-20', 'day', 'elected', 'grapevinetexas.gov/Archive.aspx?ADID=5010; tarrantcountytx.gov/content/dam/main/elections/2025/0525/reports/cumulative.pdf'),
  ('2d18ff20-5c0b-46b3-8a29-fc3656b3a98f', 'ded490f4-eac9-4c10-802a-d759e585afe0', '6098434b-74e3-4cbb-b168-86710d75d2e9', 'Chris Coy', NULL, 'day', NULL, '2008-06-01', 'month', 'elected', 'tarrantcountytx.gov/content/dam/main/elections/archive/2008/06142008/results/cumulative.pdf; grapevinetexas.gov/98/Place-5---Chris-Coy'),
  ('5ccba046-7b59-4e59-83d8-35abf86e4aff', 'd95c95ff-fac8-40e4-b994-40b4448d443d', '5742d9be-cd0c-4bb5-8545-5ee397f09cec', 'Duff O''Dell', NULL, 'day', NULL, '2014-06-01', 'month', 'elected', 'tarrantcountytx.gov/content/dam/main/elections/2014/June21/results/cumulative.pdf; grapevinetexas.gov/99/Place-6---Duff-ODell'),
  ('39ab6304-2334-4f08-a3ac-f5a6d08ee7d6', 'f9a7ae84-6f0c-4cf1-9f93-93a0e991f18c', 'a8b60026-0ad4-40cf-a72e-9ab59efa3903', 'William D. Tate', NULL, 'day', NULL, '1988-01-01', 'year', 'elected', 'communityimpact.com/dallas-fort-worth/news/tate-re-elected-as-grapevine-mayor/; grapevinetexas.gov/93/Mayor---William-D-Tate'),
  ('fe11afbd-9ed9-4fe1-8767-7ca3eb6d377a', 'aeac7115-5b41-4772-95bf-3c06c43947d0', 'b17035fd-84dd-426e-8deb-a9d8d3a95910', 'Cecille Delaney', NULL, 'day', NULL, '2025-05-01', 'month', 'elected', 'tarrantcountytx.gov/content/dam/main/elections/2025/0525/reports/cumulative.pdf; northeastnews.org/city-council-election/'),
  ('b94ef400-3e45-49e0-ba95-69fad20c2354', '062a38c9-347f-435a-9f8e-7a85f00f0562', '5266d794-d94e-4c7b-8d9b-527db689c663', 'Danny Roberts', NULL, 'day', NULL, '2025-05-01', 'month', 'elected', 'tarrantcountytx.gov/content/dam/main/elections/2025/0525/reports/cumulative.pdf; northeastnews.org/city-council-election/'),
  ('f3c24c60-a146-4bdb-b5c8-6eb94f1354fb', '6bda4466-c12a-4c19-942c-52982f83948d', '29aadc6a-0508-4151-8d91-07ecd8ad0033', 'Matt Blake', NULL, 'day', NULL, '2024-06-24', 'day', 'elected', 'northeastnews.org/nrh-welcomes-newest-city-council-member/; tarrantcountytx.gov/content/dam/main/elections/2024/er24/reports/cumulative.pdf'),
  ('f49d75d6-1008-4ea1-8144-f8ef926f2869', '4f390785-d15b-4183-bfb2-f8d658885b85', 'bc8feb80-20a0-4e13-91c6-f0bf56aa3728', 'Billy Parks', NULL, 'day', NULL, '2025-05-01', 'month', 'elected', 'tarrantcountytx.gov/content/dam/main/elections/2025/0525/reports/cumulative.pdf; txdirectory.com/online/person/?id=57790&office=5010'),
  ('0d500405-d27e-4f35-9c7e-f7672531b724', 'ac7b293d-a00e-4476-9c25-6590b7001178', 'd7a8be0b-ea97-495f-8e39-9d737cb41bf5', 'Russ Mitchell', NULL, 'day', NULL, '2024-05-14', 'day', 'elected', 'northeastnews.org/nrh-welcomes-new-mayor-2-council-members/'),
  ('e4b5ab00-a442-4d4d-ac56-bc74aea5fa0f', 'f6d49cfd-fa42-4cc8-bcb0-76a568806fc0', 'bb371608-d6f9-4d5a-b3f1-bff83ecad101', 'Kelvin Deupree', NULL, 'day', NULL, '2021-01-01', 'year', 'unknown', 'tarrantcountytx.gov/content/dam/main/elections/2021/0521/reports/cumulative.pdf'),
  ('877ec3b0-f2c3-4d0f-bf4c-2986d013e005', 'b32c55b1-b858-4b6b-beb1-5041be92f347', 'b5172161-8916-4406-af52-708fa91e578c', 'Jack McCarty', NULL, 'day', NULL, '2024-05-14', 'day', 'elected', 'northeastnews.org/nrh-welcomes-new-mayor-2-council-members/; tarrantcountytx.gov/content/dam/main/elections/2024/en24/reports/cumulative.pdf'),
  ('c775f2e4-dfe0-414d-9931-bb0b258ceca7', 'c7bfdeff-ba51-479c-b956-331a6562c21b', '05d57508-bb97-4c7b-ab39-0c6bc0fee7cb', 'Linda Braly', NULL, 'unknown', NULL, '2025-05-01', 'month', 'elected', 'farmersvilletimes.com/2025/05/08/voters-choose-trustees/; collincountytx.gov/docs/default-source/elections/results-archive/may-3-2025-election-summary-results-report-official-final.pdf?sfv'),
  ('1a8dbaf5-491e-4048-9e71-cdd684521123', 'b85c7a20-744d-4065-b240-530aceda65bc', '92a88048-ebb1-43d2-9570-d373c0cf6478', 'Trenton Sissom', NULL, 'unknown', NULL, '2025-05-01', 'month', 'elected', 'farmersvilletimes.com/2025/05/08/voters-choose-trustees/; collincountytx.gov/docs/default-source/elections/results-archive/may-3-2025-election-summary-results-report-official-final.pdf?sfv'),
  ('b572b31c-5f14-40e0-b79e-e3948ce8807e', 'ff6a17d4-7067-4566-9241-17aaf9f45b34', 'f9dd8734-43a7-42e7-bccf-f25ce13dcbfd', 'Wendy Mattingly', NULL, 'unknown', NULL, '2025-05-01', 'month', 'elected', 'farmersvilletimes.com/2025/05/08/voters-choose-trustees/; collincountytx.gov/docs/default-source/elections/results-archive/may-3-2025-election-summary-results-report-official-final.pdf?sfv'),
  ('79ad986b-8e55-4ea1-8970-7c5b4b83f5ba', 'f6da000b-c299-4f90-afee-5a8e0d0d26bf', '6d6ee8ee-6cbc-40ea-b9a5-e1e1bdcdbcd7', 'Keith Chitwood', NULL, 'unknown', NULL, '2018-06-05', 'day', 'elected', 'blueridgecity.com/documents/156/06.05.18_Minutes__Regular__-_FINAL.pdf; blueridgecity.com/documents/156/07.07.2020_Agenda_-_Regular_Session__.pdf'),
  ('9d7ccc6b-12f5-47e0-97f8-cf634148e9a8', 'a32e8631-404d-49bd-a914-8b05febe9df5', '592e8069-d5d0-4556-ab52-ae6970a088b2', 'Roxanne Bogdan', NULL, 'unknown', NULL, '2025-05-13', 'day', 'elected', 'parkertexas.us/Archive.aspx?ADID=4046; collincountytx.gov/docs/default-source/elections/results-archive/may-3-2025-election-summary-results-report-official-final.pdf?sfv'),
  ('6c90bfd4-132e-44cd-9d46-85992f949af9', 'fc09e53a-723c-4c34-97ab-9e0b692104a0', '36b1acd2-61ae-4a4c-b789-0612790b7ca8', 'Colleen Halbert', NULL, 'unknown', NULL, '2025-05-13', 'day', 'elected', 'parkertexas.us/Archive.aspx?ADID=4046; collincountytx.gov/docs/default-source/elections/results-archive/may-3-2025-election-summary-results-report-official-final.pdf?sfv'),
  ('a767b9c2-c527-466d-ad65-e1167de8e9b7', '812359f8-3ea5-4815-91ca-7e5a4ba2ba0a', 'a4ef7077-fa2c-499e-a1fb-aa516c71c6fc', 'Buddy Pilgrim', NULL, 'unknown', NULL, '2024-05-14', 'day', 'elected', 'parkertexas.us/Archive.aspx?ADID=3667; parkertexas.us/Archive.aspx?ADID=4274'),
  ('beb3bea5-b46b-41e8-9036-2cd09023dcb3', 'aba6f016-e35d-4977-99e6-a2cfc079ad75', 'b579a83f-f9b8-4709-bce6-48739ec4e3b0', 'Darrel Sharpe', NULL, 'unknown', NULL, '2025-05-13', 'day', 'elected', 'parkertexas.us/Archive.aspx?ADID=4046; collincountytx.gov/docs/default-source/elections/results-archive/may-3-2025-election-summary-results-report-official-final.pdf?sfv'),
  ('5d4ca582-a6a4-4618-9fe9-8c2fe238edaf', 'e136a517-1772-4f16-9bd5-785828f524e8', '2a8f6298-d35b-4fe3-93d2-1a8f53e6482e', 'Billy Barron', NULL, 'unknown', NULL, '2025-07-01', 'day', 'appointed', 'parkertexas.us/Archive.aspx?ADID=4104'),
  ('057bfe7a-5bb1-4e00-a664-131cfddda3cc', '61f73b44-c46d-4f1b-91a7-0d35c83feecb', '8789cf7e-0fd2-4d63-a9e0-f039893ee57b', 'Lee Pettle', NULL, 'unknown', NULL, '2018-05-15', 'day', 'elected', 'parkertexas.us/Archive.aspx?ADID=1273; parkertexas.us/Archive.aspx?ADID=1777'),
  ('55c393b6-f249-419a-95db-010d38a0f4bf', '9434c7cc-c2c3-4e46-80d7-92eb4738a237', 'ad1ecfd7-06ee-4940-a617-e2a0debb3ac2', 'Susan Fletcher', NULL, 'day', NULL, '2014-11-12', 'day', 'elected', 'votesusanfletcher.com/; collincountytx.gov/government/commissioners-court/precinct-1'),
  ('297248d3-55c7-423c-8d32-424ce9c045bf', '99d5d0e7-3037-4708-a37d-c662816045d0', '8a33fe46-38f5-4746-9757-343409025ab7', 'Cheryl Williams', NULL, 'day', NULL, '2011-01-01', 'month', 'elected', 'collincountytx.gov/government/commissioners-court/precinct-2; collincountytx.gov/docs/default-source/elections/results-archive/march-2-2010-combined-election-day-and-early-ballots-accumulated-'),
  ('6007c722-ea6f-4bd9-8e91-4d5484aff708', '2b9819af-caf7-4397-8ac6-386961384f19', '3fcdbefc-e9bd-4922-a0e4-6845e30a2c2c', 'Darrell Hale', NULL, 'day', NULL, '2018-01-01', 'year', 'elected', 'collincountytx.gov/government/commissioners-court/precinct-3; eagenda.collincountytx.gov/docs/2018/CC/20181203_2265/45838_Commissioners''%20Court%20Meeting%20Minutes,%20November%2012,%202018.pd'),
  ('b8a07fef-3b85-4c8f-99ca-706608d67553', 'b6f5a234-6080-472a-b103-d9f595a60b63', '7f0bda43-2fb6-4c88-b5ee-7f182a289e3f', 'Duncan Webb', NULL, 'day', NULL, '2011-01-01', 'month', 'elected', 'collincountytx.gov/docs/default-source/elections/results-archive/march-2-2010-combined-election-day-and-early-ballots-accumulated-; eagenda.collincountytx.gov/docs/2011/CC/20110502_1176/1218%5FCommissioners%20Court%20Minutes%2005%2D2%2D11%2Epdf'),
  ('7143d40f-9889-4fe6-b36e-22d0e8e8c547', 'd7231b36-c27c-45b3-8458-2f604582b108', 'ab8d42c2-3647-456e-9b22-674308a7a56b', 'Chris Hill', NULL, 'day', NULL, '2019-01-01', 'month', 'elected', 'collincountytx.gov/government/commissioners-court/county-judge; eagenda.collincountytx.gov/docs/2019/CC/20190128_2282/46041_075%20-%2046041.pdf'),
  ('0264efd8-0f6d-43e0-9feb-ec643c6f62a0', '1abfdafb-71ac-4fcd-b6e3-ee153101169a', '6bed731d-7555-4fc2-bef9-ad031488dbfc', 'Sarah Mitchell', NULL, 'unknown', NULL, '2018-05-01', 'month', 'elected', 'allenisd.org/page/contact-the-team-of-eight; collincountytx.gov/docs/default-source/elections/results-archive/may-5-2018-combined-election-day-and-early-ballots-accumulated-to'),
  ('0de63ad0-e76b-4804-b58b-423e3479e59d', 'b8f52e96-37bd-42b5-a0ba-5dd4d4b9594b', '9d85032a-bac3-40ee-abcf-28d761b0a16f', 'Veronica Yost', NULL, 'unknown', NULL, '2024-05-01', 'month', 'elected', 'allenisd.org/page/contact-the-team-of-eight; collincountytx.gov/docs/default-source/elections/results-archive/may-4-2024-joint-election-combined-accumulated-totals-official-fi'),
  ('9eccc16b-9fa2-45ef-b13d-b6ea7bb88184', '9fa38af5-5a53-4985-aed9-a304aa514b79', 'f6a88ebe-2c50-4e30-8721-fd49def5c439', 'John Holley', NULL, 'unknown', NULL, '2024-05-01', 'month', 'elected', 'allenisd.org/page/contact-the-team-of-eight; collincountytx.gov/docs/default-source/elections/results-archive/may-4-2024-joint-election-combined-accumulated-totals-official-fi'),
  ('18fc3e83-5bb7-41ec-a1c9-4501e543c1c9', '7e2ec16c-34f6-4d7a-98c1-262588cb3005', 'cc09f04f-a331-4e99-b5a9-458f6ec18f1b', 'Becca Kinnear', NULL, 'unknown', NULL, '2025-06-02', 'day', 'elected', 'allenisd.org/article/2253459; allenisd.org/page/contact-the-team-of-eight'),
  ('313ada87-cd56-471f-b152-2ba4b67afada', '65bcc688-9305-4d43-a073-0bca69c8e386', '26320df6-49c4-4099-9f1f-34282c20b65b', 'Amanda Campbell', NULL, 'unknown', NULL, '2025-06-02', 'day', 'elected', 'allenisd.org/article/2253459; allenisd.org/page/contact-the-team-of-eight'),
  ('8c277fe0-1d9c-453c-bbb3-79c51abeebe3', '296fedf4-aac1-4d99-8e15-10beb8356088', 'a94cf8e1-62c6-4ec1-a8c2-19132fecdba4', 'Dr. Polly Montgomery', NULL, 'unknown', NULL, '2020-11-01', 'month', 'elected', 'allenisd.org/page/contact-the-team-of-eight; collincountytx.gov/docs/default-source/elections/results-archive/november-3-2020-combined-accumulated-totals.pdf?sfvrsn=70a37ebf_0'),
  ('701e213f-cda6-4f46-956b-a6bf7b674ef8', '993c94be-f7e2-453f-b6e3-f6e5a558f8d9', '64a60948-9d20-4414-875e-a5c2ca7a9d52', 'Bill Parker', NULL, 'unknown', NULL, '2023-05-01', 'month', 'elected', 'allenisd.org/page/contact-the-team-of-eight; collincountytx.gov/docs/default-source/elections/results-archive/may-6-2023-combined-accumulated-totals-official-final.pdf?sfvrsn='),
  ('4de02b1d-19d8-45d8-9d17-ff52f69a9e10', 'eb9f2322-ec6b-42f0-9939-e58cd0b843a9', 'effbbf62-1a61-4ccf-8868-0b9db3a1c476', 'Terrance Johnson', NULL, 'unknown', NULL, '2024-11-18', 'day', 'elected', 'princetonherald.com/2024/11/21/new-members-join-council/'),
  ('3213ae50-dc3d-4373-a708-9b6c28ab823f', '3c8d7283-2387-47ff-8a29-1ef7a1e2a554', '21ec272b-b5c3-4f7c-aea7-6e5ff6b7c851', 'Cristina Todd', NULL, 'unknown', NULL, '2024-11-18', 'day', 'elected', 'princetonherald.com/2024/11/21/new-members-join-council/'),
  ('b43b9eac-862c-4247-80c8-3efb629efa6f', 'e40be594-2239-4c28-a8ac-d4f86c6d4180', '8bbb39a8-b049-4031-9ac2-7d22cc3d0ce2', 'Bryan Washington', NULL, 'unknown', NULL, '2020-11-19', 'day', 'elected', 'princetonherald.com/2020/11/26/new-councilmember-wants-responsible-growth/; princetonherald.com/2020/11/05/election-results-for-princeton-isd-city-council/'),
  ('327a50dd-e40f-4892-a3c2-208b1cc0d9b9', '53f97990-822e-46de-8e18-f09e5a160c2b', '7c3eb6ae-2df2-41c5-a7e8-2b26bac747d3', 'Jaisen Rutledge', NULL, 'unknown', NULL, '2026-06-23', 'month', 'elected', 'princetontx.gov/AgendaCenter/ViewFile/Agenda/_06292026-1714; princetonherald.com/2026/07/02/council-agrees-to-limit-data-centers-find-city-manager/'),
  ('e4f63228-e416-4a89-90a2-aa4859e34777', '7ccb8074-3d74-4493-9eb9-528ac48fea47', '34971999-2847-47d6-9434-63ea5f26a581', 'Steven Deffibaugh', NULL, 'unknown', NULL, '2010-01-01', 'year', 'unknown', 'princetonherald.com/2023/10/12/place-5-city-council-candidate-steven-deffibaugh/; princetontx.gov/AgendaCenter/ViewFile/Minutes/_10262026-1774'),
  ('5deb3a74-ece6-45b7-b76b-5a14022929e8', 'ec68cd34-0756-4c12-89b9-d1b483cf08e8', '370d1d52-a3fa-4e9f-bc49-3768767a0416', 'Ben Long', NULL, 'unknown', NULL, '2023-12-11', 'day', 'elected', 'princetonherald.com/2023/12/14/council-expanded-to-7-seats/; princetontx.gov/CivicAlerts.aspx?AID=540'),
  ('8c1a1fa0-c981-4b89-ab65-1cd70ccb5ede', '2b828401-75d7-4fb4-a3f6-ad1c6f39cc2a', '1961f187-5ed1-4da4-9381-a32971ec9695', 'Carolyn David-Graves', NULL, 'unknown', NULL, '2023-12-11', 'day', 'elected', 'princetonherald.com/2023/12/14/council-expanded-to-7-seats/; princetontx.gov/CivicAlerts.aspx?AID=540'),
  ('f3b67307-f530-4dd3-8a7c-4beaade0e7db', '08cf69c5-1bd4-484f-88c8-8edd05a1b821', '74db750b-1a9c-486a-9046-568034afe447', 'Eugene Escobar Jr.', NULL, 'unknown', NULL, '2024-12-23', 'day', 'elected', 'princetonherald.com/2024/12/24/mayor-escobar-sworn-in/'),
  ('5dec5960-373f-438b-a018-be50c7180bf4', 'ec3607a0-6da0-4b26-a2ec-66c84a60fd94', '149011f4-9393-4c40-8d7a-bceb422f164e', 'Harvey Oaxaca', NULL, 'unknown', NULL, '2021-05-01', 'month', 'elected', 'mckinneyisd.net/page/board-of-trustees/; mckinneyisd.net/article/2212316'),
  ('32dfc00e-5109-4700-a060-a182d637e5c2', 'd488e7ca-f069-4b5f-9deb-cf7d4f277da7', '25b2425e-0b5f-4b84-807c-c331977598da', 'Kenneth Ussery', NULL, 'unknown', NULL, '2025-05-13', 'day', 'elected', 'mckinneyisd.net/article/2212316'),
  ('3aa407cf-261d-4229-84ef-e7a97a51f0bd', '748f8983-c2cb-4e87-bbb1-15ac92379b61', '1e8e9eb3-f6df-4c66-b7d6-8de7ecc57d17', 'Corey Homer', NULL, 'unknown', NULL, '2025-05-13', 'day', 'elected', 'mckinneyisd.net/article/2212316; collincountytx.gov/docs/default-source/elections/results-archive/may-3-2025-election-summary-results-report-official-final.pdf?sfv'),
  ('2307af8b-7d54-4884-ad09-4c3fadb94331', 'dc58fcc1-e932-419f-967c-115d2d02fb21', '51e9a33e-871d-4c9b-8de3-cf72ae8eb450', 'Lynn Sperry', NULL, 'unknown', NULL, '1983-05-01', 'month', 'elected', 'mckinneyisd.net/page/board-of-trustees/; mckinneyisd.net/page/lynn-sperry'),
  ('c4ee5d54-8225-4e33-82ad-b88759bfe696', '017b7ba3-9ecf-4245-a44a-585d5fc781ab', 'c030c529-6f6f-4dfe-a544-d87253272cfc', 'Stephanie O''Dell', NULL, 'unknown', NULL, '2014-01-01', 'year', 'appointed', 'communityimpact.com/news/2016/06/27/district-selects-new-board-officers; mckinneyisd.net/article/3080229'),
  ('f8bde321-19f9-4348-8817-dc07cc0b06e2', '66d2386a-168c-4f0d-9222-13d279dec282', 'b3609ea4-a9ce-4adc-a758-a846c3a258cd', 'Amy Dankel', NULL, 'unknown', NULL, '2011-05-01', 'month', 'elected', 'mckinneyisd.net/page/board-of-trustees/; mckinneyisd.net/article/2253142'),
  ('f9894f5d-b16c-40a1-9d82-193693b34b93', 'a2d94b03-157c-4968-b364-5be0cbe0f0df', 'bfe476f1-761c-4bd8-9ae9-382135b94e3b', 'Suresh Manduva', NULL, 'unknown', NULL, '2025-06-09', 'day', 'elected', 'amandareed.substack.com/p/june-9-2025-frisco-isd-school-board; friscoisd.org/article/2660154'),
  ('6a1d194c-e98a-456c-af4d-49b5fe53bacf', 'c2b72e84-7a86-4580-904c-28ca8d83d86c', 'ba8d623f-c229-4395-9a57-38df512971f7', 'Renee Sample', NULL, 'unknown', NULL, '2025-06-09', 'day', 'elected', 'amandareed.substack.com/p/june-9-2025-frisco-isd-school-board; friscoisd.org/article/2660154'),
  ('bd8cd4a4-6682-4432-a768-2b133238063d', 'e9b0ea11-4b00-47d0-b377-7717a56c2391', '49df2be9-513a-489f-8655-9155c5858f51', 'Stephanie Elad', NULL, 'unknown', NULL, '2022-06-01', 'month', 'elected', 'communityimpact.com/dallas-fort-worth/frisco/election/2022/05/06/updated-stephanie-elad-wins-frisco-isd-board-election-for-place-3; friscoisd.org/page/meet-the-board'),
  ('db95a47e-9920-43e4-8d0d-66dc5f6cec62', '6e5147ce-c82e-4a5a-ba2c-1ecb29ded2e5', '78a53759-6166-4f8b-85a8-afaac54fe85e', 'Dynette Davis', NULL, 'unknown', NULL, '2020-12-14', 'day', 'elected', 'libertywingspan.com/51940/news/dynette-davis-sworn-in-to-board-attendance-zones-modified/; friscoisd.org/page/meet-the-board'),
  ('bdc5feb0-22fe-4660-b255-2bffcc817f05', '33b02734-5916-415b-a018-952a5423ce44', '9482812c-41dc-486d-a210-307433f1acad', 'Sherrie Salas', NULL, 'unknown', NULL, '2024-05-01', 'month', 'elected', 'amandareed.substack.com/p/june-10-2024-frisco-isd-school-board; communityimpact.com/dallas-fort-worth/frisco/election/2024/05/04/sherrie-salas-wins-frisco-isd-place-6-race/'),
  ('1fe53c45-6a46-4102-ae2d-0bec282cb209', '6df634b6-275b-4f54-ac34-52408a46f595', '7fa8dc04-c932-423b-9de1-3f72a9c6cc60', 'Keith Maddox', NULL, 'unknown', NULL, '2024-05-01', 'month', 'elected', 'amandareed.substack.com/p/june-10-2024-frisco-isd-school-board; friscoisd.org/page/meet-the-board'),
  ('6b7925f8-eae7-409d-baa5-3adc38ae1a67', '105c1cc5-94f8-4a54-90e8-666a114fa79f', 'c50d19d4-9c71-413c-9dbe-66e5513e3974', 'Dr. Lauren Tyra', NULL, 'unknown', NULL, '2021-05-18', 'day', 'elected', 'communityimpact.com/plano/education/plano-isd-trustees-welcome-incoming-members-select-new-board-officers/; localprofile.com/community/plano-isd-best-run-districts-texas-11080703'),
  ('d7927db0-0f7d-4e89-a2f9-064e2ef4b62b', '578ed77b-b6cf-4573-adaa-dfc9fc3282be', '9a60ff5e-fc4e-439b-a252-847e3ff19590', 'Sam Johnson', NULL, 'unknown', NULL, '2025-05-01', 'month', 'elected', 'murphymonitor.com/2025/05/04/unofficial-final-totals-plano-isd-board-of-trustees/; localprofile.com/community/plano-isd-best-run-districts-texas-11080703'),
  ('1504c4f3-1b67-4a84-83ee-b8bc9213f839', '6087f1ab-0ac1-4e0c-837c-336f099893a0', '9d56c63d-1502-4bab-8fb2-a71eb1604d74', 'Nancy Humphrey', NULL, 'unknown', NULL, '2010-01-01', 'year', 'elected', 'pisdcouncil.membershiptoolkit.com/2025-trustee-questionnaire; nancyhumphrey.org/about-nancy.html'),
  ('6673f8ed-5f27-4654-ad51-9a95b0f600ba', '00777c1a-58df-4b34-9c1f-90c4e0a8bf33', '0890301e-a081-4b4d-bd5f-c7b57a9527d1', 'Tarrah Lantz', NULL, 'unknown', NULL, '2023-05-01', 'month', 'elected', 'communityimpact.com/dallas-fort-worth/plano/election/2023/05/06/lantz-cook-goodwin-win-spots-on-plano-isd-board-of-trustees/; localprofile.com/community/plano-isd-best-run-districts-texas-11080703'),
  ('33ea0aa5-7714-45c4-8b4a-a0ca5caa6c5c', '388be49c-5449-4391-8863-2904fc9a9c71', 'ed7f2960-965e-40b6-8af5-1b10e546eeac', 'Michael Cook', NULL, 'unknown', NULL, '2023-05-01', 'month', 'elected', 'communityimpact.com/dallas-fort-worth/plano/election/2023/05/06/lantz-cook-goodwin-win-spots-on-plano-isd-board-of-trustees/; localprofile.com/community/plano-isd-best-run-districts-texas-11080703'),
  ('865d5f66-c552-4934-8e84-16b8ce383d48', 'd30e0c24-dd46-41c2-afa7-ab5457cb187a', '17395a4e-ab35-4cae-9ec7-e6de1e857276', 'Elisa Klein', NULL, 'unknown', NULL, '2025-05-01', 'month', 'elected', 'murphymonitor.com/2025/05/04/unofficial-final-totals-plano-isd-board-of-trustees/; localprofile.com/community/plano-isd-best-run-districts-texas-11080703'),
  ('965ce03a-643f-46c0-8655-75312879399b', '79ba21c7-b9a3-46b5-978c-d26e7938a6bb', '3564fe5d-fdfa-440e-8246-c49c988fc59d', 'Katherine Goodwin', NULL, 'unknown', NULL, '2023-05-01', 'month', 'elected', 'communityimpact.com/dallas-fort-worth/plano/election/2023/05/06/lantz-cook-goodwin-win-spots-on-plano-isd-board-of-trustees/; localprofile.com/community/plano-isd-best-run-districts-texas-11080703'),
  ('9ef585ff-ed0e-452d-9ddc-efb9206586ca', '8470a90b-ddbc-4570-9c0f-dcce7a09842b', '3f2f48b1-4e30-4940-9ad1-d4fa34f421db', 'Megan Timme', NULL, 'unknown', NULL, '2021-05-01', 'month', 'elected', 'web.risd.org/board/megan-timme/; lakehighlands.advocatemag.com/2024/02/17/risd-trustees-poteet-timme-uncontested/'),
  ('8cbe2fca-1044-4e8b-8eb6-8eb922f7a7f1', '5251f0ce-e8d3-499c-9d2e-142ea6c90351', 'bddf9950-e08d-45ea-953f-4b5511854c0a', 'Vanessa Pacheco', NULL, 'unknown', NULL, '2022-06-30', 'day', 'elected', 'web.risd.org/home/district-2-runoff-unofficial-results/; web.risd.org/board/vanessapacheco/'),
  ('db00955d-58b3-4d50-bbf4-87a9e2ee2000', 'ec88a426-e0b9-4fb5-81dc-9eca0a3b2c02', 'acc8590e-03cf-4089-97ea-03483b948f8e', 'Debbie Rentería', NULL, 'unknown', NULL, '2020-05-27', 'day', 'appointed', 'lakehighlands.advocatemag.com/2020/07/renteria-risd-school-board/; web.risd.org/home/?p=44051'),
  ('5a8a3608-3545-43df-9775-4f1e3dd00c0b', '39e1ba04-a145-4dda-aeeb-7f591ddcb735', 'c6e4e18f-8348-48e0-9815-64486b263807', 'Regina Harris', NULL, 'unknown', NULL, '2019-11-01', 'month', 'elected', 'web.risd.org/board/regina-harris/; lakehighlands.advocatemag.com/2019/11/06/regina-harris-elected-to-risd-school-board-clardy-and-linn-return/'),
  ('8d36c402-2322-4b7f-8fa4-1d4e6bcc004a', 'f647b141-3013-4fba-809a-10c2165efa4b', '312d815a-bd8b-4d58-8080-82678a490982', 'Rachel McGowan', NULL, 'unknown', NULL, '2022-05-23', 'day', 'elected', 'web.risd.org/home/district-2-runoff-unofficial-results/; web.risd.org/home/harris-mcgowan-seated-on-board-of-trustees/'),
  ('18179875-5ca9-4c91-9c61-832fb4752ed7', 'd7ef4dbe-d7c0-4b41-96a9-4efa148fe872', '059348b2-a28c-4e3f-b2e6-247e8a915a0c', 'Eric Eager', NULL, 'unknown', NULL, '2020-09-01', 'month', 'appointed', 'web.risd.org/board/eric-eager/; communityimpact.com/dallas-fort-worth/richardson/education/2020/08/25/richardson-isd-trustees-vote-to-cancel-november-election-fas'),
  ('4402c52a-1195-45df-a37b-e637a52acdc0', 'd6406c4a-cd6a-4db6-8966-0080706778fd', 'ee48f359-2362-4bf7-bf97-223e56595336', 'Chris Poteet', NULL, 'unknown', NULL, '2021-06-01', 'month', 'elected', 'web.risd.org/board/chris-poteet/; web.risd.org/home/poteet-elected-to-risd-board/'),
  ('27bb5bca-4ae2-5f1c-944a-d80b4db64777', 'ff597603-de64-5469-86ce-49c2cecf632f', '77bf0122-0bb7-4023-96f8-e68a4e1e97eb', 'Lance Redmon', '2019-05-01', 'month', NULL, '2019-05-20', 'day', 'elected', 'communityimpact.com/houston/katy/education/2019/05/20/katy-isd-board-swears-in-two-new-trustees; katymagazineonline.com/post/2019/05/21/katy-isd-board-of-trustees-take-office-announce-new-coach-for-cinco-ranch-hs'),
  ('b5c4e582-7366-58e5-9d26-f1d4435221c4', '560b1951-a1c9-5fa2-a990-a42d07c38ee5', 'eb6d11ca-49d4-4f6d-a557-f393286fd458', 'Dawn Champagne', '2018-01-01', 'year', NULL, '2018-05-21', 'day', 'elected', 'communityimpact.com/houston/katy/education/2018/05/22/katy-isd-board-president-ashley-vann-steps-down-trustees-consider-2-percent-; communityimpact.com/katy-fulshear/education/katy-voters-elect-candidates-susan-gesoff-dawn-champagne-to-serve-on-katy-isds-board-o'),
  ('96d0ce13-8f42-57ac-82bc-fa7642bbda89', 'dc37c96d-4c20-5e2f-beeb-e6606228c06d', 'a8add8ac-09fc-48da-bab8-f798656f408f', 'Heather Washington', '2024-01-01', 'month', NULL, '2024-01-03', 'day', 'appointed', 'communityimpact.com/keller-roanoke-northeast-fort-worth/education/keller-isd-board-appoints-new-board-member-to-fill-vacant-place-; fox4news.com/news/keller-isd-heather-washington-trustee');

-- old_name NULL: we showed the seat empty. future: takes office on 2027-01-01. known: the person is already in our data.
CREATE TEMP TABLE ca_0841_turn (office_id uuid, title text, old_name text, new_pid uuid, new_name text, first_name text, last_name text,
  start_date date, prec text, future boolean, known boolean, how text, src text) ON COMMIT DROP;
INSERT INTO ca_0841_turn VALUES
  ('287eb0cc-0fbc-4197-9079-0506bf36740a', 'Justice of the Peace, Precinct 1', NULL, '893f8e1d-5206-554e-bcdf-ae476d15bf80', 'Ralph Swearingin Jr.', 'Ralph', 'Swearingin', '2007-01-01', 'month', false, false, 'unknown', 'tarrantcountytx.gov/en/justice-of-the-peace-courts/justice-1/judge-ralph-swearingin-jr.html; tarrantcountytx.gov/en/elections/online-resources/elected-officials.html'),
  ('f41ca1fd-9358-44f4-a1c5-591596c4eae0', 'Judge, Criminal District Court No. 1', NULL, '4d90fc1f-bd42-5b76-a287-7e209265beec', 'Elizabeth H. Beach', 'Elizabeth', 'Beach', '2013-10-01', 'month', false, false, 'appointed', 'tarrantcountytx.gov/en/criminal-courts/felony-courts/criminal-district-court-1.html; fortworthbusiness.com/?p=61199'),
  ('9400b030-87d9-4647-a34c-ff5caa97020f', 'Judge, 231st District Court', NULL, 'aae678cd-6dd1-5d2f-ac64-60249c9fab81', 'Jesse Nevarez Jr.', 'Jesse', 'Nevarez', '2013-07-01', 'month', false, false, 'appointed', 'tarrantcountytx.gov/en/family-courts/231st-district-court.html; tcjl.com/?p=3368'),
  ('89b7bcc8-d165-4b4e-8bf9-58e3f967314b', 'Judge, 236th District Court', NULL, '3050ed0b-0438-4749-b483-97b06f7f445e', 'Dusty Fillmore', 'Dusty', 'Fillmore', '2026-01-01', 'month', false, true, 'appointed', 'gov.texas.gov/news/post/governor-abbott-appoints-fillmore-as-judge-of-the-236th-judicial-district-court-in-tarrant-county; tarrantcountytx.gov/en/civil-courts/district-courts/236th-district-court.html'),
  ('ca52b697-ed80-4fca-a24a-09e61a4cea03', 'Judge, 324th District Court', NULL, '95a78daf-7b39-57f4-bb46-51fddee9d70e', 'Beth A. Poulos', 'Beth', 'Poulos', '2023-01-01', 'month', false, false, 'elected', 'tarrantcountytx.gov/content/dam/main/elections/2022/1122/reports/cumulative.pdf; tarrantcountytx.gov/content/dam/main/district-clerk/District_Clerk_Newsletter_Jan_2023.pdf'),
  ('990e61aa-f185-4e86-8c7d-ba273886d88e', 'Judge, 432nd District Court', NULL, 'ddf50e10-d7fc-5d31-a4a1-3e9b8235e2e9', 'Ruben Gonzalez Jr.', 'Ruben', 'Gonzalez', '2009-10-01', 'day', false, false, 'appointed', 'tarrantcountytx.gov/content/dam/main/district-clerk/DC_History.pdf; tarrantcountytx.gov/content/dam/main/elections/MISC/elected_officials.pdf'),
  ('bb2cc183-dd1e-45b6-9772-f76fcce9f8fa', 'Judge, Probate Court No. 2', NULL, 'e5cc699f-7993-41b1-8dd2-76153af72442', 'Brook Bell', 'Brook', 'Bell', '2026-01-01', 'year', false, true, 'appointed', 'tarrantcountytx.gov/en/probate-courts.html; judgeallen.com/experience.html'),
  ('87fa280e-0f74-44f7-9a27-6b377399a3f4', 'Board Member, Place 5', NULL, '38bfa0de-b4dc-5089-9949-55421696f192', 'Misty Wamhoff', 'Misty', 'Wamhoff', '2026-06-01', 'year', false, false, 'elected', 'friscoisd.org/article/2878653; friscoisd.org/page/meet-the-board'),
  ('b0f4d936-aecb-5ce5-b5da-35e9d79e327d', 'Board Member, Place 6', NULL, 'bed26756-32ca-5841-9fad-48a993948851', 'Barbara Brewer', 'Barbara', 'Brewer', '2026-11-16', 'day', false, false, 'elected', 'communityimpact.com/keller-roanoke-northeast-fort-worth/education/keller-isd-swears-in-new-trustees-canvass-nov-3-election-results'),
  ('9972d9e2-86db-54ae-9abf-df3b274d14e1', 'Board Member, Place 4', 'John Birt', '872158f2-4ea4-5e58-86c2-d27d246f3a03', 'Rachel Weatherington', 'Rachel', 'Weatherington', '2026-11-16', 'day', false, false, 'elected', 'communityimpact.com/keller-roanoke-northeast-fort-worth/education/keller-isd-swears-in-new-trustees-canvass-nov-3-election-results'),
  ('e614bd3a-48a1-5855-af91-05ef2c752bb7', 'Board Member, Place 5', 'Chris Coker', '6d1dd6a6-c689-5063-bce3-c9257e3fa403', 'Andrew Walsh', 'Andrew', 'Walsh', '2026-11-16', 'day', false, false, 'elected', 'communityimpact.com/keller-roanoke-northeast-fort-worth/education/keller-isd-swears-in-new-trustees-canvass-nov-3-election-results'),
  ('db00955d-58b3-4d50-bbf4-87a9e2ee2000', 'Board Member, District 3', 'Debbie Rentería', 'd6e64fc2-7834-57af-babb-95eae5473b85', 'Nazlee Burney', 'Nazlee', 'Burney', '2026-06-04', 'day', false, false, 'elected', 'web.risd.org/home/?p=44928; web.risd.org/home/?p=44051'),
  ('5deb3a74-ece6-45b7-b76b-5a14022929e8', 'Council Member Place 6', 'Ben Long', 'd6b95f83-5afb-55d1-baa7-c66717e1f387', 'Sumbel Zeb', 'Sumbel', 'Zeb', '2026-11-17', 'day', false, false, 'elected', 'princetontx.gov/CivicAlerts.aspx?AID=540'),
  ('8c1a1fa0-c981-4b89-ab65-1cd70ccb5ede', 'Council Member Place 7', 'Carolyn David-Graves', '4da483d7-b4b5-5593-a0eb-77d3293c4a96', 'DeShawyna Walker', 'DeShawyna', 'Walker', '2026-11-17', 'day', false, false, 'elected', 'princetontx.gov/CivicAlerts.aspx?AID=540'),
  ('c4ee5d54-8225-4e33-82ad-b88759bfe696', 'Board Member, Place 6', 'Stephanie O''Dell', '7814d72f-bdd6-5ea3-aaf9-d1ee29b6b67a', 'Jennifer Gray', 'Jennifer', 'Gray', '2026-09-14', 'day', false, false, 'appointed', 'communityimpact.com/mckinney/education/jennifer-gray-sworn-in-as-place-6-trustee-on-mckinney-isd-board/; mckinneyisd.net/article/3080229'),
  ('221e1b00-917e-4909-bb70-0aa3dcc07dd1', 'Board Member, Place 4', 'Roxane Morrison', '0d73a49b-80d1-5e87-b18c-d85ef8d6d2f5', 'Larry Jagours', 'Larry', 'Jagours', '2021-05-01', 'month', false, false, 'elected', 'mckinneyisd.net/page/board-of-trustees/; mckinneyisd.net/article/2212316'),
  ('287eb0cc-0fbc-4197-9079-0506bf36740a', 'Justice of the Peace, Precinct 1', 'Ralph Swearingin Jr.', 'f94a95f7-399d-43ab-96ba-5688d731d564', 'Ricky Rodriguez', 'Ricky', 'Rodriguez', '2027-01-01', 'day', true, true, 'elected', 'tarrantcountytx.gov/content/dam/main/elections/2026/1126/reports/cumulative.pdf'),
  ('f41ca1fd-9358-44f4-a1c5-591596c4eae0', 'Judge, Criminal District Court No. 1', 'Elizabeth H. Beach', '06c6f1e2-224d-4b68-878e-affcc605b181', 'Cindy Stormer', 'Cindy', 'Stormer', '2027-01-01', 'day', true, true, 'elected', 'tarrantcountytx.gov/content/dam/main/elections/2026/1126/reports/cumulative.pdf'),
  ('9400b030-87d9-4647-a34c-ff5caa97020f', 'Judge, 231st District Court', 'Jesse Nevarez Jr.', 'fae0c1f4-abb0-42ac-9e2e-c45ad62fd79a', 'Lyndsay Newell', 'Lyndsay', 'Newell', '2027-01-01', 'day', true, true, 'elected', 'tarrantcountytx.gov/content/dam/main/elections/2026/1126/reports/cumulative.pdf'),
  ('89b7bcc8-d165-4b4e-8bf9-58e3f967314b', 'Judge, 236th District Court', 'Dusty Fillmore', 'df59784c-8952-4cfe-924e-3aa111aa07b1', 'Katherine Kim', 'Katherine', 'Kim', '2027-01-01', 'day', true, true, 'elected', 'tarrantcountytx.gov/content/dam/main/elections/2026/1126/reports/cumulative.pdf'),
  ('ca52b697-ed80-4fca-a24a-09e61a4cea03', 'Judge, 324th District Court', 'Beth A. Poulos', 'f8d6268e-b23b-4b02-93e5-f46f0c49d28a', 'Crystal Gayden', 'Crystal', 'Gayden', '2027-01-01', 'day', true, true, 'elected', 'tarrantcountytx.gov/content/dam/main/elections/2026/1126/reports/cumulative.pdf'),
  ('990e61aa-f185-4e86-8c7d-ba273886d88e', 'Judge, 432nd District Court', 'Ruben Gonzalez Jr.', '742adcbd-4d6e-4b5a-a4b2-0149e0db7359', 'Courtney Miller', 'Courtney', 'Miller', '2027-01-01', 'day', true, true, 'elected', 'tarrantcountytx.gov/content/dam/main/elections/2026/1126/reports/cumulative.pdf'),
  ('1d1bdd6e-d690-4a3f-9bf7-46a02f60d965', 'County Judge', 'Tim O''Hare', '2c35b4b4-0683-488e-81a1-7790f5966db0', 'Alisa Simmons', 'Alisa', 'Simmons', '2027-01-01', 'day', true, true, 'elected', 'tarrantcountytx.gov/content/dam/main/elections/2026/1126/reports/cumulative.pdf; tarrantcountytx.gov/en/tarrant-county-archives/holdings/historical-county-records/elected-officials/judges-and-commissioners.html'),
  ('26c95db4-1358-4f68-8874-3ec193b927d3', 'Commissioner, Precinct 2', 'Alisa Simmons', 'ee8a1185-ac3a-49b4-8804-bd8549f75dcf', 'Jared Williams', 'Jared', 'Williams', '2027-01-01', 'day', true, true, 'elected', 'tarrantcountytx.gov/content/dam/main/elections/2026/1126/reports/cumulative.pdf; tarrantcountytx.gov/en/tarrant-county-archives/holdings/historical-county-records/elected-officials/judges-and-commissioners.html'),
  ('cd6081fe-8b6a-4a3b-b5f4-08f1dcded885', 'Commissioner, Precinct 4', 'Manny Ramirez', 'cee86191-773c-4aaa-ac54-c220ff0aa270', 'Nydia Cardenas', 'Nydia', 'Cardenas', '2027-01-01', 'day', true, true, 'elected', 'tarrantcountytx.gov/content/dam/main/elections/2026/1126/reports/cumulative.pdf; tarrantcountytx.gov/en/tarrant-county-archives/holdings/historical-county-records/elected-officials/judges-and-commissioners.html'),
  ('d7d69648-b4cf-4bc1-a82f-9a4d99113ded', 'District Attorney', 'Phil Sorrells', 'fcc3a9de-2a2e-47f6-a86d-a853e8a4ddf3', 'Tiffany Burks', 'Tiffany', 'Burks', '2027-01-01', 'day', true, true, 'elected', 'tarrantcountytx.gov/content/dam/main/elections/2026/1126/reports/cumulative.pdf; tarrantcountytx.gov/en/tarrant-county-archives/holdings/historical-county-records/elected-officials/district-attorneys.html'),
  ('d09d9c29-284d-4220-9292-53028b2bd6a0', 'District Clerk', 'Thomas Wilder', '3fe3e2c2-fdb2-4b09-998b-20b0765fff47', 'Nathan Smith', 'Nathan', 'Smith', '2027-01-01', 'day', true, true, 'elected', 'tarrantcountytx.gov/content/dam/main/elections/2026/1126/reports/cumulative.pdf; tarrantcountytx.gov/en/tarrant-county-archives/holdings/historical-county-records/elected-officials/historical-list-of-tarrant-cou'),
  ('9dcf5bb0-ff51-4618-8cbc-dcdc34c54602', 'County Clerk', 'Mary Louise Nicholson', '3ad048a3-29b7-4fba-8d1c-811b45b45c25', 'Lydia Bean', 'Lydia', 'Bean', '2027-01-01', 'day', true, true, 'elected', 'tarrantcountytx.gov/content/dam/main/elections/2026/1126/reports/cumulative.pdf; tarrantcountytx.gov/en/tarrant-county-archives/holdings/historical-county-records/elected-officials/historical-list-of-tarrant-cou'),
  ('3c452e93-4510-4ff6-9bed-a4d0f7a75451', 'Justice of the Peace, Precinct 2', 'Mary Tom Curnutt', '6e43a68e-fb2f-4980-a362-9e1febd774da', 'Celina Vasquez', 'Celina', 'Vasquez', '2027-01-01', 'day', true, true, 'elected', 'tarrantcountytx.gov/content/dam/main/elections/2026/1126/reports/cumulative.pdf'),
  ('75cf9071-a5be-464b-a94b-e2b84e878f09', 'Judge, County Criminal Court No. 5', 'Brad Clark', 'c7d0dc6c-89b0-40d5-b3b9-360550d3611b', 'Julya Billhymer', 'Julya', 'Billhymer', '2027-01-01', 'day', true, true, 'elected', 'tarrantcountytx.gov/content/dam/main/elections/2026/1126/reports/cumulative.pdf'),
  ('63d90a08-d8cb-4c82-8324-180eabed7703', 'Judge, County Criminal Court No. 9', 'Brian Bolton', '2ace3238-c700-4ad7-9b0e-de1d19b85eee', 'Lesa Pamplin', 'Lesa', 'Pamplin', '2027-01-01', 'day', true, true, 'elected', 'tarrantcountytx.gov/content/dam/main/elections/2026/1126/reports/cumulative.pdf'),
  ('9098f26e-0d46-48d2-8658-212d08af52c6', 'Judge, Criminal District Court No. 4', 'Andy Porter', '7f59beb2-7f72-4006-8b56-deca5838748d', 'John Brender', 'John', 'Brender', '2027-01-01', 'day', true, true, 'elected', 'tarrantcountytx.gov/content/dam/main/elections/2026/1126/reports/cumulative.pdf'),
  ('14b32e42-0264-4b0d-a3b8-cf81e70e684f', 'Judge, 297th District Court', 'Amy Allin', '5db9df0b-c1f0-4d10-9288-37cecaadf280', 'Fred Howey', 'Fred', 'Howey', '2027-01-01', 'day', true, true, 'elected', 'tarrantcountytx.gov/content/dam/main/elections/2026/1126/reports/cumulative.pdf'),
  ('5d7b38bb-2794-4a8c-ae15-b265a786bb92', 'Judge, 323rd District Court', 'Alex Kim', '5085495e-4ea6-44db-9c98-75385cb15194', 'Brian Willett', 'Brian', 'Willett', '2027-01-01', 'day', true, true, 'elected', 'tarrantcountytx.gov/content/dam/main/elections/2026/1126/reports/cumulative.pdf'),
  ('67f74094-a4ec-4d7f-99d7-fea32633e533', 'Judge, 325th District Court', 'Cynthia Terry', 'e4ed074e-4b01-42b7-a124-ba4a94d1073d', 'Andy Griffin', 'Andy', 'Griffin', '2027-01-01', 'day', true, true, 'elected', 'tarrantcountytx.gov/content/dam/main/elections/2026/1126/reports/cumulative.pdf'),
  ('634c391b-4d4c-44a1-bb10-78439962fa32', 'Judge, 371st District Court', 'Ryan Hill', '5fbc9768-20f9-434f-81c9-639d5b12b226', 'Marq Clayton', 'Marq', 'Clayton', '2027-01-01', 'day', true, true, 'elected', 'tarrantcountytx.gov/content/dam/main/elections/2026/1126/reports/cumulative.pdf'),
  ('297248d3-55c7-423c-8d32-424ce9c045bf', 'Commissioner, Precinct 2', 'Cheryl Williams', '9e029154-ae70-55f2-be38-71ae7463136e', 'Michael Slaughter', 'Michael', 'Slaughter', '2027-01-01', 'day', true, false, 'elected', 'collincountytx.gov/docs/default-source/elections/election-results/november-3-2026---general-and-special-elections---summary-result'),
  ('b8a07fef-3b85-4c8f-99ca-706608d67553', 'Commissioner, Precinct 4', 'Duncan Webb', 'b16b619e-6ac1-5529-850d-20b001f9606f', 'Julie Holmer', 'Julie', 'Holmer', '2027-01-01', 'day', true, false, 'elected', 'collincountytx.gov/docs/default-source/elections/election-results/november-3-2026---general-and-special-elections---summary-result');

CREATE TEMP TABLE ca_0841_people ON COMMIT DROP AS
SELECT politician_id FROM ca_0841_starts UNION SELECT new_pid FROM ca_0841_turn UNION SELECT 'ee86017f-3cd8-4dac-b3ff-63d9bfdb84f3'::uuid;

-- P1: every row is the one the plan was built on.
DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM ca_0841_starts pl
    JOIN essentials.office_terms t ON t.id = pl.term_id AND t.office_id = pl.office_id AND t.politician_id = pl.politician_id
         AND t.term_start IS NOT DISTINCT FROM pl.old_start AND t.start_precision = pl.old_precision AND t.term_end IS NOT DISTINCT FROM pl.old_end
    JOIN essentials.politicians p ON p.id = pl.politician_id AND p.full_name = pl.full_name;
  IF n <> 147 THEN RAISE EXCEPTION 'CA_0841 P1: % of 147 terms are as planned', n; END IF;
  SELECT count(*) INTO n FROM ca_0841_turn pl JOIN essentials.offices o ON o.id = pl.office_id AND o.title = pl.title;
  IF n <> 38 THEN RAISE EXCEPTION 'CA_0841 P1: % of 38 seats have the planned title', n; END IF;
  SELECT count(*) INTO n FROM ca_0841_turn pl JOIN essentials.office_current_holder och ON och.office_id = pl.office_id JOIN essentials.politicians p ON p.id = och.politician_id
   WHERE pl.old_name IS NULL;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0841 P1: % of the empty seats have a holder', n; END IF;
  SELECT count(*) INTO n FROM ca_0841_turn pl JOIN essentials.office_current_holder och ON och.office_id = pl.office_id JOIN essentials.politicians p ON p.id = och.politician_id AND p.full_name = pl.old_name
   WHERE pl.old_name IS NOT NULL AND NOT EXISTS (SELECT 1 FROM ca_0841_turn e WHERE e.office_id = pl.office_id AND e.old_name IS NULL);
  IF n <> 23 THEN RAISE EXCEPTION 'CA_0841 P1: % changing seats have the planned holder', n; END IF;
  SELECT count(*) INTO n FROM ca_0841_turn pl JOIN essentials.politicians p ON p.id = pl.new_pid AND p.full_name = pl.new_name WHERE pl.known;
  IF n <> 22 THEN RAISE EXCEPTION 'CA_0841 P1: % of 22 known people are found', n; END IF;
  SELECT count(*) INTO n FROM ca_0841_turn pl JOIN essentials.politicians p ON p.id = pl.new_pid OR lower(p.full_name) = lower(pl.new_name) WHERE NOT pl.known;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0841 P1: % of the newcomers are already here', n; END IF;
END $$;

INSERT INTO essentials.politicians (id, full_name, first_name, last_name, is_active, source)
SELECT new_pid, new_name, first_name, last_name, true, src || ' (CA_0841)' FROM ca_0841_turn WHERE NOT known;

-- @incumbency-decision: gated — dates starts and changes 38 seats; the guard compares every race row of all these people, after the three corrections below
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
   AND rc.politician_id IN (SELECT politician_id FROM ca_0841_people);

UPDATE essentials.office_terms t
   SET term_start = pl.new_start, start_precision = pl.new_precision,
       source = t.source || ' | CA_0841: start was ' || coalesce(pl.old_start::text || ' (' || pl.old_precision || ')', 'NULL') || '; ' || pl.evidence
  FROM ca_0841_starts pl WHERE t.id = pl.term_id;

-- McKinney ISD: the seat Morrison was shown in, and the three wrong place numbers.
DELETE FROM essentials.office_terms WHERE id = '0d2e099e-9a4e-4f83-9bcc-6096774ddf0f' AND politician_id = 'ee86017f-3cd8-4dac-b3ff-63d9bfdb84f3';
UPDATE essentials.politicians SET is_active = false, office_id = NULL WHERE id = 'ee86017f-3cd8-4dac-b3ff-63d9bfdb84f3';
UPDATE essentials.offices SET title = CASE id WHEN '5dec5960-373f-438b-a018-be50c7180bf4' THEN 'Board Member, Place 7' WHEN 'f8bde321-19f9-4348-8817-dc07cc0b06e2' THEN 'Board Member, Place 4' ELSE 'Board Member, Place 1' END
 WHERE id IN ('5dec5960-373f-438b-a018-be50c7180bf4', 'f8bde321-19f9-4348-8817-dc07cc0b06e2', '221e1b00-917e-4909-bb70-0aa3dcc07dd1');
UPDATE essentials.office_terms SET term_end = '2026-08-17', how_ended = 'resigned' WHERE id = 'c030c529-6f6f-4dfe-a544-d87253272cfc' AND term_end IS NULL;
SELECT essentials.vacate_office('e4f63228-e416-4a89-90a2-aa4859e34777', '2026-10-15', 'CA_0841: resigned effective 2026-10-14, princetontx.gov council minutes 2026-10-26', 'resigned');

UPDATE essentials.office_terms t SET source = t.source || ' | CA_0841: succeeded by ' || pl.new_name || ', ' || pl.src
  FROM ca_0841_turn pl JOIN essentials.politicians p ON p.full_name = pl.old_name WHERE t.office_id = pl.office_id AND t.politician_id = p.id;
SELECT essentials.seat_officeholder(office_id, new_pid, start_date, 'CA_0841: ' || src, how, prec) FROM ca_0841_turn WHERE NOT future;
SELECT essentials.seat_officeholder(office_id, new_pid, start_date, 'CA_0841: ' || src, how, prec) FROM ca_0841_turn WHERE future;
UPDATE essentials.offices SET is_vacant = false, vacant_since = NULL WHERE id = 'b0f4d936-aecb-5ce5-b5da-35e9d79e327d';

UPDATE essentials.race_candidates rc SET is_incumbent = v.val
  FROM (VALUES ('e5cc699f-7993-41b1-8dd2-76153af72442'::uuid, 'bb2cc183-dd1e-45b6-9772-f76fcce9f8fa'::uuid, true), ('3050ed0b-0438-4749-b483-97b06f7f445e'::uuid, '89b7bcc8-d165-4b4e-8bf9-58e3f967314b'::uuid, true), ('53f97990-822e-46de-8e18-f09e5a160c2b'::uuid, '327a50dd-e40f-4892-a3c2-208b1cc0d9b9'::uuid, false)) v(pid, oid, val), essentials.races r
 WHERE rc.politician_id = v.pid AND r.id = rc.race_id AND r.office_id = v.oid AND rc.is_incumbent IS DISTINCT FROM v.val;

DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM ca_0841_people;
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




-- P2: everything landed, and each seat has the holder and start we mean, today and after January 1.
DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM ca_0841_starts pl JOIN essentials.office_terms t ON t.id = pl.term_id AND t.term_start = pl.new_start AND t.start_precision = pl.new_precision;
  IF n <> 147 THEN RAISE EXCEPTION 'CA_0841 P2: % of 147 starts are set', n; END IF;
  SELECT count(*) INTO n FROM ca_0841_starts pl JOIN essentials.office_current_holder och ON och.office_id = pl.office_id AND och.politician_id = pl.politician_id;
  IF n <> 142 THEN RAISE EXCEPTION 'CA_0841 P2: % of 142 staying officials still hold their seat', n; END IF;
  SELECT count(*) INTO n FROM ca_0841_turn pl JOIN essentials.office_current_holder och ON och.office_id = pl.office_id AND och.politician_id = pl.new_pid WHERE NOT pl.future;
  IF n <> 16 THEN RAISE EXCEPTION 'CA_0841 P2: % of 16 newcomers hold their seat today', n; END IF;
  SELECT count(*) INTO n FROM ca_0841_turn pl JOIN essentials.office_current_holder och ON och.office_id = pl.office_id JOIN essentials.politicians p ON p.id = och.politician_id AND p.full_name = pl.old_name WHERE pl.future;
  IF n <> 22 THEN RAISE EXCEPTION 'CA_0841 P2: % of 22 seats still show the outgoing person today', n; END IF;
  SELECT count(*) INTO n FROM ca_0841_turn pl JOIN essentials.office_holders_as_of('2027-01-02') h ON h.office_id = pl.office_id AND h.politician_id = pl.new_pid
   WHERE pl.future OR NOT EXISTS (SELECT 1 FROM ca_0841_turn e WHERE e.office_id = pl.office_id AND e.future);
  IF n <> 32 THEN RAISE EXCEPTION 'CA_0841 P2: % of 32 seats have the right person on 2027-01-02', n; END IF;
  SELECT count(*) INTO n FROM ca_0841_turn pl JOIN essentials.offices o ON o.id = pl.office_id AND o.is_vacant;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0841 P2: % filled seats are still marked vacant', n; END IF;
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.office_terms t ON t.office_id = o.id AND t.term_end = '2026-10-14'
   WHERE o.id = 'e4f63228-e416-4a89-90a2-aa4859e34777' AND o.is_vacant AND o.vacant_since::date = '2026-10-15';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0841 P2: Princeton Place 5 is not vacant as planned'; END IF;
  SELECT count(DISTINCT o.title) INTO n FROM essentials.offices o JOIN essentials.office_current_holder och ON och.office_id = o.id JOIN essentials.politicians p ON p.id = och.politician_id
   WHERE o.chamber_id = (SELECT chamber_id FROM essentials.offices WHERE id = '5dec5960-373f-438b-a018-be50c7180bf4')
     AND (o.title, p.last_name) IN (('Board Member, Place 1','Jagours'),('Board Member, Place 2','Ussery'),('Board Member, Place 3','Homer'),('Board Member, Place 4','Dankel'),('Board Member, Place 5','Sperry'),('Board Member, Place 6','Gray'),('Board Member, Place 7','Oaxaca'));
  IF n <> 7 THEN RAISE EXCEPTION 'CA_0841 P2: % of 7 McKinney places match the district roster', n; END IF;
  IF EXISTS (SELECT 1 FROM essentials.office_terms WHERE politician_id = 'ee86017f-3cd8-4dac-b3ff-63d9bfdb84f3') THEN RAISE EXCEPTION 'CA_0841 P2: Morrison still has a term'; END IF;
END $$;

COMMIT;
