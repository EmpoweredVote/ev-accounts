BEGIN;

-- =============================================================================
-- CA_0839: nine Florida and five Minnesota local bodies: when each official first took the seat they hold now, who has changed, and who takes office in January 2027
-- =============================================================================
-- Created 2026-12-29 with Chris Andrews. Steward slot CA_0839 (CA_ = Chris Andrews).
-- Why: "Since" on a profile = when the person first took the office they hold now (ruling, Chris, 2026-12-28; backend/src/lib/officeSince.ts).
-- Bodies: Bradenton, Miami, Tallahassee, Leon, Manatee, Miami-Dade and Palm Beach counties, Clay and Escambia school boards (FL);
--   Duluth, Saint Paul, Ramsey and St. Louis counties, Brainerd schools (MN). 126 officials. Evidence per person: backend/data/office-since/2026-12-29-fl-mn-check.json
-- 1. 16 terms with no start get one. OLD VALUES: term_start NULL, start_precision as in ca_0839_starts (rows with a NULL old_start).
-- 2. 28 starts corrected or made exact. OLD VALUES -> new:
--     Miguel Angel Gabela (Miami): 2023-12-01 month -> 2023-12-02 day
--     Damian Pardo (Miami): 2023-12-01 month -> 2023-12-02 day
--     Marianne Barnebey (Bradenton): 2020-06-24 day -> 2020-06-26 day
--     Gene Brown (Bradenton): 2021-01-01 month -> 2021-01-05 day
--     Amanda Ballard (Manatee County): 2022-11-01 month -> 2022-11-22 day
--     Mike Rahn (Manatee County): 2022-11-01 month -> 2022-11-22 day
--     George Kruse (Manatee County): 2020-11-01 month -> 2020-11-17 day
--     Scott Farrington (Manatee County): 2025-01-01 month -> 2025-01-07 day
--     Maria G. Marino (Palm Beach County): 2020-11-01 month -> 2020-11-17 day
--     Joel G. Flores (Palm Beach County): 2024-11-01 month -> 2024-11-19 day
--     Marci Woodward (Palm Beach County): 2022-11-01 month -> 2022-11-22 day
--     Maria Sachs (Palm Beach County): 2020-11-01 month -> 2020-11-17 day
--     Bobby Powell Jr. (Palm Beach County): 2024-11-01 month -> 2024-11-19 day
--     Wendy Sartory Link (Palm Beach County): 2019-01-01 year -> 2019-01-18 day
--     Carolyn D. Cummings (Leon County): 2020-11-01 month -> 2020-11-17 day
--     Nick Maddox (Leon County): 2010-11-01 month -> 2010-11-16 day
--     Christian Caban (Leon County): 2022-11-01 month -> 2022-11-22 day
--     Rick Minor (Leon County): 2018-11-01 month -> 2018-11-20 day
--     Brian Welch (Leon County): 2020-11-01 month -> 2020-11-17 day
--     David O'Keefe (Leon County): 2022-11-01 month -> 2022-11-22 day
--     Rena Moran (Ramsey County): 2023-01-01 month -> 2023-01-03 day
--     Mai Chong Xiong (Ramsey County): 2023-01-01 month -> 2023-01-03 day
--     Lynn Marie Nephew (Duluth): 2024-01-01 day -> 2024-01-04 day
--     Wendy Durrwachter (Duluth): 2024-01-01 day -> 2024-01-04 day
--     David Clanaugh (Duluth): 2026-01-05 day -> 2026-01-01 month
--     Roger J. Reinert (Duluth): 2024-01-01 day -> 2024-01-02 day
--     Annie Harala (St. Louis County): 2023-01-01 year -> 2023-01-01 month
--     Gordon Ramsay (St. Louis County): 2023-01-02 day -> 2023-01-10 day
-- 3. 20 rows ADDED for unbroken service before the first term we held (which stays; the new row ends the day before it):
--     Juan Fernandez-Barquin (Miami-Dade County): from 2023-06-12 (day)
--     Rebecca Noecker (Saint Paul): from 2016-01-05 (day)
--     Nelsie Yang (Saint Paul): from 2020-01-07 (day)
--     Mary Jo McGuire (Ramsey County): from 2013-01-01 (month)
--     Rafael E. Ortega (Ramsey County): from 1995-01-01 (month)
--     John Choi (Ramsey County): from 2011-01-04 (day)
--     Bob Fletcher (Ramsey County): from 2019-01-10 (day)
--     Sarah Speer (Brainerd Public Schools): from 2021-12-06 (day)
--     Terese Tomanek (Duluth): from 2020-06-01 (month)
--     Arik Forsman (Duluth): from 2018-01-01 (year)
--     Roz Randorf (Duluth): from 2020-01-01 (month)
--     Janet Kennedy (Duluth): from 2020-01-01 (month)
--     Patrick Boyle (St. Louis County): from 2014-01-01 (year)
--     Ashley Grimm (St. Louis County): from 2021-01-01 (month)
--     Paul McDonald (St. Louis County): from 2019-01-01 (month)
--     Keith Musolf (St. Louis County): from 2019-01-01 (year)
--     Keith Nelson (St. Louis County): from 2003-01-01 (month)
--     Mike Jugovich (St. Louis County): from 2017-01-02 (day)
--     Nancy Nilsen (St. Louis County): from 2019-01-03 (day)
--     Kimberly J. Maki (St. Louis County): from 2021-09-29 (day)
-- 4. 5 seats that changed hands in November 2026. OLD VALUES: each outgoing term had term_end NULL and how_ended NULL (term ids in ca_0839_turn).
--     Palm Beach County: Gregg K. Weiss -> Erica Whitfield, 2026-11-17 (day)
--     Palm Beach County: Sara Baxter -> Katherine Waldron, 2026-11-17 (day)
--     Palm Beach County: Shannon Ramsey-Chessman -> Yvette Drucker, 2026-11-10 (day)
--     Tallahassee: John Dailey -> Jeremy Matlow, 2026-11-16 (day)
--     Tallahassee: Jeremy Matlow -> PJ Perez, 2026-11-16 (day)
-- 5. 5 people who take office in January 2027, stored now with that date as CA_0838 did: the seat changes by itself on the day. OLD VALUES as in 4.
--     Miami-Dade County: Oliver Gilbert -> Steve Gallon III, 2027-01-03 (month)
--     Ramsey County: Rafael E. Ortega -> Rebecca Noecker, 2027-01-04 (day)
--     St. Louis County: Annie Harala -> Kris Eilers, 2027-01-04 (day)
--     St. Louis County: Keith Nelson -> Timothy Mattson, 2027-01-04 (day)
--     Brainerd Public Schools: Sarah Speer -> Mark Lelwica, 2027-01-04 (month)
--    Minnesota: first Monday in January (Minn. Stat. 382.01, 123B.09) = 2027-01-04. Gallon: Gilbert leaves for Congress 2027-01-03; no page gives the oath day, so month.
-- Beth Clark (Clay County schools): her district was renumbered 2 -> 3 on 2021-12-09, same area, so it is the same seat, from November 2020.
-- NOT DONE: Thomas Schwarz (Bradenton Ward 3, beat Schuessler): January 2027, day not published.
--   Saint Paul Ward 2: Noecker serves through 2026-12-31. An empty seat must be flagged on the day, not before (see CC_0626), so it is left for January.
--
-- ROLLBACK: delete the terms whose source starts 'CA_0839: '; set term_start / start_precision back from ca_0839_starts;
--   for ca_0839_turn set term_end and how_ended to NULL; delete the 8 new politicians (source ends '(CA_0839)'); cut every source at ' | CA_0839'.
-- NOT RE-RUNNABLE by design: P1 refuses once the rows have moved.
-- STATUS: see the PR; applied by hand with npm run db:apply-public.
-- @profile-decision: follow-up — Erica Whitfield, Katherine Waldron, Yvette Drucker, PJ Perez, Steve Gallon III, Kris Eilers, Timothy Mattson, Mark Lelwica; and Matlow and Noecker for their new offices
-- =============================================================================

CREATE TEMP TABLE ca_0839_starts (office_id uuid, politician_id uuid, term_id uuid, full_name text, old_start date, old_precision text, old_end date,
  new_start date, new_precision text, how_started text, evidence text) ON COMMIT DROP;
INSERT INTO ca_0839_starts VALUES
  ('28ccfd3b-48a1-475d-b832-66ca7cc25020', '6a4f5751-a66f-4997-9678-0b3f1738fc90', 'e5843a62-19b2-468f-9db8-31910fb9084a', 'Jayne Kocher', NULL, 'unknown', NULL, '2021-01-05', 'day', 'elected', 'mysuncoast.com/2021/01/05/city-bradenton-installs-new-government/; thebradentontimes.com/stories/bradenton-city-council-members-sworn-in,32062'),
  ('06d2bd85-8037-492a-9cf6-8de471cdaf7b', '5bf953c6-d159-42f9-9bf2-f5451a96809f', '13d167d8-b87a-4f5c-a319-ca28b6863353', 'Lisa Gonzalez Moore', NULL, 'unknown', NULL, '2023-01-03', 'day', 'elected', 'thebradentontimes.com/stories/bradenton-city-council-members-sworn-in,32062; cityofbradenton.com/moore'),
  ('6d6a084e-e264-4024-8bd1-1f5000fe238f', 'e9e16972-9298-4ea8-afaa-f5e191c96c83', '669e7a8b-f13e-4520-8c24-dc7c7b148c89', 'Pam Coachman', NULL, 'unknown', NULL, '2021-01-05', 'day', 'elected', 'mysuncoast.com/2021/01/05/city-bradenton-installs-new-government/'),
  ('0ccc5ecd-af98-4ef0-ac3d-a6ad33274217', '34521ee7-a88d-4030-afb7-d098574b174f', 'e48d1b68-dc20-4150-8bf6-5769cfbe2e38', 'Jacqueline "Jack" Porter', NULL, 'unknown', NULL, '2020-11-16', 'day', 'elected', 'news.wfsu.org/wfsu-local-news/2020-11-16/tallahassee-city-commission-reorganizes-after-election; city.talgov.com/cityleadership/city-commission'),
  ('ca5c3270-621b-49d2-8a48-2d879c3e5eb0', '5b9af6ce-da40-4171-b13c-4c45d2c6ec02', '8161faf2-45df-45b8-a67a-9ec0f90fbada', 'Curtis Richardson', NULL, 'unknown', NULL, '2014-01-01', 'year', 'elected', 'news.wfsu.org/wfsu-local-news/2014-08-26/richardson-takes-city-commission-seat-after-tight-race; news.wfsu.org/wfsu-local-news/2020-11-16/tallahassee-city-commission-reorganizes-after-election'),
  ('43929e85-2cfa-412d-82bb-4858a47818da', 'b66b8326-2578-4ae5-8240-c6768588df99', '4a20be54-c36f-4b4e-b068-6d3aabf86813', 'Dianne Williams-Cox', NULL, 'unknown', NULL, '2018-11-19', 'day', 'elected', 'wtxl.com/news/tallahassee-installing-new-mayor-and-city-commissioners/article_c6eeea98-ebcd-11e8-9485-7bdd903c19f8.html'),
  ('c303ae72-426d-56cf-b10b-fdefb2dbb447', '860fd6b9-87fb-5dda-8471-065e3a5957f2', '121cdb71-10c4-421e-90c9-2388bafb2e29', 'Beth Clark', NULL, 'unknown', NULL, '2020-11-01', 'month', 'elected', 'agenda.oneclay.net/publishing/december-9-2021-regular-school-board-meeting/8210_40305.html; agenda.oneclay.net/publishing/december-9-2021-regular-school-board-meeting/minutes.html'),
  ('b1b7df02-c4c5-5dd3-ad4e-b85517f383d5', '9fb0b1b2-1c29-55cc-94e8-ab918eca2618', '2532cae7-0183-4452-8fb0-124d29dcdaf5', 'Ashley Gilhousen', NULL, 'unknown', NULL, '2014-11-01', 'month', 'elected', 'news4jax.com/voters-guide/2026/07/30/2026-voters-guide-clay-county-school-board-district-5/; news4jax.com/news/2014/08/27/2-clay-county-school-board-races-head-to-runoff/'),
  ('0a0b256b-9b89-5839-b70c-a598cc9f879c', '1e2d6569-3bff-5e81-b7be-e362e2fd7012', '73d20dec-c886-498a-a427-010f4e263d13', 'Kevin Adams', NULL, 'unknown', NULL, '2016-11-01', 'month', 'elected', 'northescambia.com/2016/08/live-election-results-4; northescambia.com/2016/11/escambia-school-board-installs-members-for-coming-year'),
  ('9b6a99a1-0d97-5131-a2c1-532f352a8c92', '1989c671-5762-5ecc-bdc5-f7ffc866fa86', '77d8b046-9fa5-4a07-a32d-7c9aaa79bf0d', 'Paul H. Fetsko', NULL, 'unknown', NULL, '2018-11-20', 'day', 'elected', 'northescambia.com/2018/11/new-school-board-members-take-office; northescambia.com/2026/11/re-elected-escambia-county-school-board-members-sworn-in-outgoing-chair-honored'),
  ('3646404e-1e89-4941-a0d6-5dc6f9478361', '7f45cc7e-5404-411e-b685-51d28ae6d63b', 'dc16cedc-493e-42d3-89f6-106b66c9fefe', 'Gwen Marshall', NULL, 'unknown', NULL, '2017-01-03', 'day', 'elected', 'news.wfsu.org/wfsu-local-news/2017-01-03/new-leon-county-officials-sworn-in; leonvotes.gov/Candidates/Elected-Officials'),
  ('045f2a44-1d05-466a-95d9-3ece77158c05', 'c5ca3774-67db-4674-9b9f-9002591af297', 'b292a0a5-7076-4b3c-8a65-de0468bbb956', 'Akin Akinyemi', NULL, 'unknown', NULL, '2017-01-03', 'day', 'elected', 'news.wfsu.org/wfsu-local-news/2017-01-03/new-leon-county-officials-sworn-in; leonvotes.gov/Candidates/Elected-Officials'),
  ('6e41c400-81b2-485d-913b-6a60b7d8ba45', 'e19a23bd-f300-4c9b-87c7-db5ab9e1370c', '5be2880f-774a-4404-b898-a3de0ca5442f', 'Walt McNeil', NULL, 'unknown', NULL, '2017-01-03', 'day', 'elected', 'news.wfsu.org/wfsu-local-news/2017-01-03/walt-mcneil-sworn-in-as-new-leon-county-sheriff; news.wfsu.org/wfsu-local-news/2017-01-03/new-leon-county-officials-sworn-in'),
  ('5d1dbf9f-c67c-4f2a-91f1-cb90b7a6ca02', '2a4901c9-5491-4582-b893-e7ea78459cd6', '8bd5a9d4-eb16-4101-b3ae-0a31b4d2b975', 'Rocky Hanna', NULL, 'unknown', NULL, '2016-11-22', 'day', 'elected', 'news.wfsu.org/education/2016-11-22/rocky-hanna-rosanne-wood-sworn-in-to-leon-county-school-posts; leonvotes.gov/Candidates/Elected-Officials'),
  ('27961815-7f87-427f-905b-6219df042c69', '518df864-1375-4de9-a068-fb9f4205f627', 'c11d0600-ce98-484c-b6a5-8226fa2d1ecf', 'Mark S. Earley', NULL, 'unknown', NULL, '2017-01-03', 'day', 'elected', 'news.wfsu.org/wfsu-local-news/2017-01-03/new-leon-county-officials-sworn-in; leonvotes.gov/Candidates/Elected-Officials'),
  ('72f0b8c2-d7e5-4c22-8e7e-49e79de6f65e', '8177cd69-f53e-4e3c-8137-d021065c4978', '86a7625f-a326-49b4-b300-44b8a04e7c43', 'Doris Maloy', NULL, 'unknown', NULL, '2001-01-01', 'month', 'elected', 'nacctfo.memberclicks.net/doris-maloy; leontaxcollector.net/About/Doris-Maloy-Biography'),
  ('058eff5b-310e-48e5-b0bb-c969df37aea7', '36771b52-7e86-4199-a3d7-ebc63489dedd', '66d6cb1c-7cf0-486d-9bbd-f5bb2f93a238', 'Miguel Angel Gabela', '2023-12-01', 'month', NULL, '2023-12-02', 'day', 'elected', 'wlrn.org/government-politics/2023-12-02/new-miami-commissioners-sworn-in-at-private-ceremony; miami.gov/My-Government/City-Officials'),
  ('8f774133-46b2-4e40-814d-0a12f0cfa2c0', 'fbb0d440-8838-4965-ad03-ca6cd7d61ef5', 'd13a1f60-1aaf-4a0e-9229-49984b0f2bb5', 'Damian Pardo', '2023-12-01', 'month', NULL, '2023-12-02', 'day', 'elected', 'wlrn.org/government-politics/2023-12-02/new-miami-commissioners-sworn-in-at-private-ceremony'),
  ('8bdad1d1-71b1-4473-a18d-741473c7d358', 'd3be3b8b-df3f-4878-9c13-af097d7d032b', '0b2313bc-3d42-4af9-b947-0c90e9def45e', 'Marianne Barnebey', '2020-06-24', 'day', NULL, '2020-06-26', 'day', 'appointed', 'patch.com/florida/bradenton/former-bradenton-councilwoman-sworn-fill-vacancy; cityofbradenton.com/barnebey'),
  ('93a1e689-1383-4f76-9c22-cec676d7e01c', '4a075943-d0df-46a2-beab-36675a5cd9e6', '72882ec1-30ea-42c0-bbf3-b0a2fe922fdd', 'Gene Brown', '2021-01-01', 'month', NULL, '2021-01-05', 'day', 'elected', 'mysuncoast.com/2021/01/05/city-bradenton-installs-new-government/; cityofbradenton.com/brown'),
  ('0f2d4293-21cb-47f6-95a3-fcf9ead093b7', '9a5ba4af-b368-45a3-aaa2-ccdc66197034', '63fe559c-c954-4490-94d0-7e7ededb1c8c', 'Amanda Ballard', '2022-11-01', 'month', NULL, '2022-11-22', 'day', 'elected', 'thebradentontimes.com/stories/new-manatee-county-commissioners-sworn-in,31897; mymanatee.org/government/government-information/board-of-county-commissioners/commissioners-detail/amanda-ballard'),
  ('fc3ba48e-2923-443a-be28-c240cd0424fd', 'ce28e398-7169-4a53-ad01-dd2afd00fce7', 'af3b20c7-0cbb-48b9-9e46-986dd82dde06', 'Mike Rahn', '2022-11-01', 'month', NULL, '2022-11-22', 'day', 'elected', 'thebradentontimes.com/stories/new-manatee-county-commissioners-sworn-in,31897; mymanatee.org/government/government-information/board-of-county-commissioners/commissioners-detail/mike-rahn'),
  ('598236f6-f831-47a2-abcf-c9f3b21f2b9f', 'e831875e-c406-4b9e-9180-f420446622bf', '4bbf9e7e-f29a-4752-b1b1-a982956f8713', 'George Kruse', '2020-11-01', 'month', NULL, '2020-11-17', 'day', 'elected', 'yourobserver.com/article/new-manatee-county-commissioners-take-their-seats; patch.com/florida/bradenton/four-manatee-county-commissioners-sworn-tuesday'),
  ('c427d091-95a8-4472-ae01-c27a2faea72f', 'b6c533c4-66f1-4bff-bc02-ec4136f96538', 'c83c60e0-a3df-4151-a121-927f0c4dd78d', 'Scott Farrington', '2025-01-01', 'month', NULL, '2025-01-07', 'day', 'elected', 'amisun.com/farrington-sworn-in-as-elections-supervisor/; votemanatee.gov/meet-the-supervisor-of-elections/'),
  ('a51fcd98-9450-44a8-8f1f-dda6fa4a6874', 'a9f3a6d4-6d1a-4687-b797-6dee01fed72d', '19aeb168-26b0-46cb-9e59-484d67dd5202', 'Maria G. Marino', '2020-11-01', 'month', NULL, '2020-11-17', 'day', 'elected', 'wptv.com/news/region-c-palm-beach-county/dave-kerner-chosen-to-remain-palm-beach-county-mayor; discover.pbc.gov/countycommissioners/district1/Pages/Biography.aspx'),
  ('ebca5837-16c4-4f70-ba01-b18b2f3e10cb', '2978bb25-4dfd-46b2-85ff-017d8610f7b7', '97c93658-3821-4f16-8d36-7611f725e4b1', 'Joel G. Flores', '2024-11-01', 'month', NULL, '2024-11-19', 'day', 'elected', 'cbs12.com/news/local/palm-beach-county-commission-gets-new-mayor-maria-sachs-marino-joel-flores-bobby-powell-swearing-in-november-'),
  ('eb325e35-921f-4812-afc8-29d7add1cba8', '67bf315c-4775-40c1-ab5c-4fa115e9c974', '60f1a01b-a97b-4ea2-b0cf-2940f4e88455', 'Marci Woodward', '2022-11-01', 'month', NULL, '2022-11-22', 'day', 'elected', 'wptv.com/news/palm-beach-county/palm-beach-county-commissioners-elect-new-mayor-vice-mayor-welcome-2-newcomers; discover.pbc.gov/countycommissioners/district4/Pages/Biography.aspx'),
  ('fba61372-7b37-4470-941e-f5f250eae68a', 'f48fe0d8-468e-4941-8a09-e140f37a0322', '9b716874-5f04-492b-82f2-e27a3ca483e0', 'Maria Sachs', '2020-11-01', 'month', NULL, '2020-11-17', 'day', 'elected', 'wptv.com/news/region-c-palm-beach-county/dave-kerner-chosen-to-remain-palm-beach-county-mayor; bocaratontribune.com/?p=89459'),
  ('0307987e-cabd-4d25-933d-73e5eee628bb', 'ee01e78f-38c1-4c83-8f4e-e2c12a8b1bcf', '383bdc60-2e5e-4b99-ac9c-a77e81378f4d', 'Bobby Powell Jr.', '2024-11-01', 'month', NULL, '2024-11-19', 'day', 'elected', 'cbs12.com/news/local/palm-beach-county-commission-gets-new-mayor-maria-sachs-marino-joel-flores-bobby-powell-swearing-in-november-; discover.pbc.gov/countycommissioners/district7/Pages/Biography.aspx'),
  ('4ca628a6-410e-45cb-9186-0a97bab7f7a3', '7c536709-cec2-4409-aff8-ccc0fb469d3d', 'c9da57e7-6da9-4683-8c55-8e8ed394916f', 'Wendy Sartory Link', '2019-01-01', 'year', NULL, '2019-01-18', 'day', 'appointed', 'flgov.com/eog/news/press/2019/governor-ron-desantis-issues-executive-orders-suspending-palm-beach-county; news.wjct.org/post/desantis-suspends-palm-beach-elections-supervisor-susan-bucher'),
  ('ae8779d7-65c7-4562-9498-002c51ea63f2', 'c7d6c1bc-9349-4ba0-9987-d1693b29a49c', 'fc17f286-0659-4237-bb3c-d9d5a1bfe303', 'Carolyn D. Cummings', '2020-11-01', 'month', NULL, '2020-11-17', 'day', 'elected', 'www2.leoncountyfl.gov/coadmin/agenda/followups/20201117.pdf; cms.leoncountyfl.gov/leadingtheway/County-Commissioners/Details/carolyn-d-cummings'),
  ('fa1da5ba-9b26-49d3-a508-15c8471cb394', 'dbc2f9d8-a7ce-4874-a4b7-10f053409046', '827dc092-5f9c-42f6-866c-f0b5da30dd8c', 'Nick Maddox', '2010-11-01', 'month', NULL, '2010-11-16', 'day', 'elected', 'cms.leoncountyfl.gov/Portals/0/DeptFiles/CMR/docs/Leon%20County%20Link/2010-12.pdf; cms.leoncountyfl.gov/leadingtheway/County-Commissioners/Details/nick-maddox'),
  ('b6ecfc57-009a-4ad3-b68c-2c69ced69e95', '2610e93d-dadf-4ae5-9254-52c1bd96437d', '3519ea35-70a2-47cc-b005-2b868fdc198e', 'Christian Caban', '2022-11-01', 'month', NULL, '2022-11-22', 'day', 'elected', 'www2.leoncountyfl.gov/coadmin/agenda/followups/20221122.pdf; cms.leoncountyfl.gov/leadingtheway/County-Commissioners/Details/christian-caban'),
  ('6cfb24cf-e9d6-4740-b0c0-4490ba0329fb', 'dc74d16c-1bac-464f-9fbd-1d7e2e6f7bbb', '0f96a8cf-3810-4312-b653-1c0593407ca4', 'Rick Minor', '2018-11-01', 'month', NULL, '2018-11-20', 'day', 'elected', 'wtxl.com/news/leon-county-installs-new-county-commission-during-special-ceremony/article_ebb11fa4-ed0d-11e8-b0f5-5fa1a078f7b6.html; cms.leoncountyfl.gov/leadingtheway/County-Commissioners/Details/rick-minor'),
  ('1a21649f-1b5f-4156-ba9f-b677e82e9469', '3a6030d7-049d-475d-b48c-cabf21720b57', '35c59491-3ce0-4d39-87a5-742b4c973ba7', 'Brian Welch', '2020-11-01', 'month', NULL, '2020-11-17', 'day', 'elected', 'www2.leoncountyfl.gov/coadmin/agenda/followups/20201117.pdf; cms.leoncountyfl.gov/leadingtheway/County-Commissioners/Details/brian-welch'),
  ('a7fe9efe-39db-4d43-b7ce-5f30708ac3cd', 'c2d842e7-c5d5-4d3a-843b-14d6ae36da30', '1b1e7246-4292-4a29-acc7-d491957c02e0', 'David O''Keefe', '2022-11-01', 'month', NULL, '2022-11-22', 'day', 'elected', 'www2.leoncountyfl.gov/coadmin/agenda/followups/20221122.pdf; cms.leoncountyfl.gov/leadingtheway/County-Commissioners/Details/david-t-o-keefe'),
  ('d5c908c9-eed9-4954-9b61-68abbfff442e', '18eb9f24-297d-4c64-bf14-819b79005138', '3c0137a5-6a02-43c7-947e-f6e45154dd74', 'Rena Moran', '2023-01-01', 'month', NULL, '2023-01-03', 'day', 'elected', 'content.govdelivery.com/accounts/MNRAMSEY/bulletins/3439433; ramseycountymn.gov/your-government/leadership/board-commissioners/rena-moran-district-4'),
  ('8eedea03-055c-4b24-984e-2f176d9d7753', '7bd4ad93-9490-4cbc-ab23-fb9b33eec31c', 'c140de85-72dd-4657-88d7-a5fe81349e1b', 'Mai Chong Xiong', '2023-01-01', 'month', NULL, '2023-01-03', 'day', 'elected', 'content.govdelivery.com/accounts/MNRAMSEY/bulletins/3439433; kstp.com/kstp-news/top-news/i-feel-really-grateful-and-really-humbled-2-women-make-political-history-in-minnesota/'),
  ('5b123ec2-efc6-46cf-ab1e-2889e347d097', '1033540d-1268-4189-a24d-89d807e20715', '902b4b5e-3d3c-4a42-839e-f2d9b1d729f0', 'Lynn Marie Nephew', '2024-01-01', 'day', NULL, '2024-01-04', 'day', 'elected', 'wdio.com/?p=366414; duluthmn.gov/web-subscriptions/View-press-release/?prid=7657'),
  ('dad6402c-5dff-4897-8b66-4e13c2a2452a', '070f6a39-f2cf-401f-9b06-57d56d8dd2d1', 'e1d3d8ab-2621-436d-979c-e0e8a8450292', 'Wendy Durrwachter', '2024-01-01', 'day', NULL, '2024-01-04', 'day', 'elected', 'wdio.com/?p=366414; duluthmn.gov/web-subscriptions/View-press-release/?prid=7657'),
  ('e4271ca5-bf3e-4360-af33-b3fb8db1ccb9', 'de57525f-8f49-4833-9d5c-c394382e2840', '476f322a-f698-403b-b609-9b1ee19add1b', 'David Clanaugh', '2026-01-05', 'day', NULL, '2026-01-01', 'month', 'elected', 'wdio.com/top-stories/two-new-councilors-sworn-in-at-duluth-city-hall/'),
  ('8b547d87-b2b4-4ec1-a896-248708ebca0f', '9c055e33-9f4e-4beb-b27b-6c9813f22a4b', '4d3ea799-7cbb-432a-9e31-514e78154d2a', 'Roger J. Reinert', '2024-01-01', 'day', NULL, '2024-01-02', 'day', 'elected', 'duluthmn.gov/web-subscriptions/View-press-release/?prid=7657; duluthmn.gov/mayor/'),
  ('8ed65ccd-a086-4f0a-b894-7a994c04187e', 'abb0df4c-cdac-4639-8067-4212c417574c', '430324c7-cf82-4add-a4a9-44987f71516f', 'Annie Harala', '2023-01-01', 'year', NULL, '2023-01-01', 'month', 'elected', 'content.govdelivery.com/accounts/MNSTLOUIS/bulletins/3cadfcf; content.govdelivery.com/accounts/MNSTLOUIS/bulletins/3824ced'),
  ('e193ceae-b0a3-4d7b-a3f9-89b49771c38f', '012de5c9-545c-4bf8-93d6-0029d024d7c9', '3583d7f8-1006-43d7-8a21-ba9c8ccc8958', 'Gordon Ramsay', '2023-01-02', 'day', NULL, '2023-01-10', 'day', 'elected', 'stlouiscountymn.gov/departments-a-z/sheriff/sheriffs-office/history/history-timeline; stlouiscountymn.gov/departments-a-z/sheriff/about-the-sheriff');

CREATE TEMP TABLE ca_0839_early (office_id uuid, politician_id uuid, term_id uuid, full_name text, cur_start date, cur_precision text, cur_end date,
  first_start date, first_precision text, how_started text, evidence text) ON COMMIT DROP;
INSERT INTO ca_0839_early VALUES
  ('11f07ed9-f1a2-47a6-b0e9-ef5185bf7e6f', '3f0e8be4-0a63-47b3-a924-e750a16c48b6', 'f102315a-e6ee-4724-8e5c-1cbc8c544360', 'Juan Fernandez-Barquin', '2025-01-07', 'day', NULL, '2023-06-12', 'day', 'appointed', 'miamidadeclerk.gov/clerk/clerks-biography.page; flgov.com/eog/news/press/2023/governor-ron-desantis-appoints-juan-fernandez-barquin-clerk-court-and-comptroller'),
  ('c5374ce2-b520-4d79-8078-e38756157d3e', '79bc8a97-cf30-4dcb-88df-474b6cfe4706', '61e6bed7-bcbc-4748-a19f-21113dd66610', 'Rebecca Noecker', '2024-01-09', 'day', NULL, '2016-01-05', 'day', 'elected', 'minnpost.com/political-agenda/2016/01/two-new-members-join-st-paul-city-council-inauguration/; content.govdelivery.com/accounts/STPAUL/bulletins/43240aa'),
  ('45b732a4-1a3e-45b3-918e-d2ba39158cf5', '045ded13-2804-4b92-a2f8-07d52df8077e', 'f62edcbb-37ae-4b50-851c-1089f3162b36', 'Nelsie Yang', '2024-01-09', 'day', NULL, '2020-01-07', 'day', 'elected', 'minnpost.com/metro/2020/01/st-paul-council-members-say-new-term-will-focus-on-crime-housing-and-listening-to-critics/; content.govdelivery.com/accounts/STPAUL/bulletins/2793f4d'),
  ('10602c2e-baae-4d8f-b2ec-b49cf47e1600', '1c8ac38a-58f4-4bc7-8d60-bac451cfa154', '903f648b-5cc0-4886-8794-cf8b72afa30f', 'Mary Jo McGuire', '2025-01-01', 'month', NULL, '2013-01-01', 'month', 'elected', 'naco.org/news/all-way-only-approach-mary-jo-mcguire-knows; lrl.mn.gov/legdb/fulldetail?ID=10415'),
  ('8718ca88-5c53-4ac7-a9eb-ddd39ea90727', 'cb465cff-fbef-4612-b6fb-3fc565a8a0da', 'd65ac088-5969-4dda-b57e-72f3efecdf93', 'Rafael E. Ortega', '2023-01-01', 'month', NULL, '1995-01-01', 'month', 'elected', 'eastmetrovoterguide.com/rafael-ortega.html; commissionerrafaelortega.wordpress.com/meet-rafael/'),
  ('99fee049-5a4d-47b0-8874-97812b818e78', '3dad7cae-7ae6-49df-a095-39314cacee50', 'd5935872-60c3-4128-81f3-1bc5e69df2c8', 'John Choi', '2023-01-02', 'day', NULL, '2011-01-04', 'day', 'elected', 'mprnews.org/story/2011/01/04/choi-ramsey-county-attorney; cbsnews.com/minnesota/news/sheriff-county-attorney-take-oaths-in-ramsey-county/'),
  ('af17a207-4fbd-4b55-82f0-628dff9315a3', '8afef6f6-b311-4d30-9a6e-cb39eaaf775f', '44148d22-1a4d-4199-b501-519716699c2c', 'Bob Fletcher', '2023-01-02', 'day', NULL, '2019-01-10', 'day', 'elected', 'ramseycountymn.gov/your-government/leadership/sheriffs-office; fox9.com/news/timeline-three-years-three-sheriffs'),
  ('577bccce-f781-5aa2-b566-6c80d68e2c62', '5c0ccd1c-f298-52db-9093-e2ff08ac1249', '34f95b4b-1f6a-4194-8ec5-04576bebd130', 'Sarah Speer', '2023-01-09', 'day', NULL, '2021-12-06', 'day', 'appointed', 'docs.google.com/document/d/1TGUWiLGkvzUjZ_FOdrhTJXgMjW8CIF05a_e__8WOfVc/view; brainerddispatch.com/news/local/school-board-swears-in-new-members-bids-farewell-to-others'),
  ('f7034066-65a5-42e0-9037-c5be9af0b653', '84d06d20-3f6f-4318-a8f7-97b72c59a53d', '47cef639-59f4-40cd-9410-4d163860505d', 'Terese Tomanek', '2026-01-05', 'day', NULL, '2020-06-01', 'month', 'appointed', 'wdio.com/?p=20533'),
  ('12468dcb-9c65-473d-b261-01a7ee833cc4', '78bdd8d9-a2a0-44e8-bf1f-28db8a6ac5af', 'd3f3b4ee-e6b9-4b9f-a6da-196fccd82795', 'Arik Forsman', '2024-01-01', 'day', NULL, '2018-01-01', 'year', 'appointed', 'duluthmn.gov/city-council/city-councilors/arik-forsman/; wdio.com/?p=128454'),
  ('a92d69d4-eb2d-4cc9-bf72-038b099d3fc7', 'cbb2a902-f663-40e2-ba0d-1c8d962f71a3', '20bad41d-114b-45d1-b528-72ba3387897c', 'Roz Randorf', '2024-01-01', 'day', NULL, '2020-01-01', 'month', 'elected', 'duluthmn.gov/city-clerk/elections-voter-services/election-results/2019/; duluthmn.gov/city-council/city-councilors/roz-randorf/'),
  ('1fa7992a-1624-4d46-bde9-0b712b5dba89', '54a12543-7568-4220-b638-211a6f34625a', 'c3fe4296-7fd4-4f03-ac28-112d86ce3616', 'Janet Kennedy', '2024-01-01', 'day', NULL, '2020-01-01', 'month', 'elected', 'duluthmn.gov/city-clerk/elections-voter-services/election-results/2019/; duluthmn.gov/city-council/city-councilors/janet-kennedy/'),
  ('fe207c29-588c-4747-812c-a6cdefe48c27', 'ae608f46-5315-4617-bc1b-2d297514cadc', 'c86023e0-aae6-436a-890c-869eac91bf49', 'Patrick Boyle', '2025-01-01', 'year', NULL, '2014-01-01', 'year', 'elected', 'content.govdelivery.com/accounts/MNSTLOUIS/bulletins/17cbd78; apatientcycle.com/2014/01/12/yes-we-have-an-election-in-mid-january/'),
  ('92878fe9-1bce-4dd1-849f-64b785a61237', 'd2c99fc0-e2bf-4dc2-9e98-8ff263bdcd26', 'cd5fbb32-7851-483a-b3c0-b95d5369208f', 'Ashley Grimm', '2025-01-01', 'year', NULL, '2021-01-01', 'month', 'elected', 'content.govdelivery.com/accounts/MNSTLOUIS/bulletins/3cadfcf'),
  ('ceb7e072-3959-4257-8677-e9fe2515bf58', '015ab82d-8127-493e-ac4f-2487ecc2a350', '8933c71f-82f7-4605-b541-33af3b62d922', 'Paul McDonald', '2023-01-01', 'year', NULL, '2019-01-01', 'month', 'elected', 'content.govdelivery.com/accounts/MNSTLOUIS/bulletins/303bd40'),
  ('330c6309-7cc9-48ee-b581-68a6dc29af0a', '4442fd29-050a-4d2e-b0be-172841ca119a', '705d6e70-de92-4f35-8284-66c7bfb558cc', 'Keith Musolf', '2025-01-01', 'year', NULL, '2019-01-01', 'year', 'elected', 'content.govdelivery.com/accounts/MNSTLOUIS/bulletins/402463b'),
  ('e50674e1-06e5-4a28-ae52-96276a55f955', '16a26e5a-7014-4942-9d9a-946793c21922', '4f8d03e1-57c9-4872-8f70-2e9a49bd5ead', 'Keith Nelson', '2023-01-01', 'year', NULL, '2003-01-01', 'month', 'elected', 'content.govdelivery.com/accounts/MNSTLOUIS/bulletins/1d023df; content.govdelivery.com/accounts/MNSTLOUIS/bulletins/33ffe0f'),
  ('4ab7d126-427f-4d86-a441-98abc9afdefb', '0c2602a1-5194-4aca-a1d2-a1c0cf889211', '594a22ae-0a4d-47d5-b860-d9952001c41e', 'Mike Jugovich', '2025-01-01', 'year', NULL, '2017-01-02', 'day', 'elected', 'content.govdelivery.com/accounts/MNSTLOUIS/bulletins/1795956; content.govdelivery.com/accounts/MNSTLOUIS/bulletins/402463b'),
  ('d172fdc2-5bec-4ece-af95-53829826ee4a', '34e2dbc5-396e-4d46-ab22-edab02d18220', 'a27734cf-bac5-4453-8179-0fa8e908f04f', 'Nancy Nilsen', '2023-01-02', 'day', NULL, '2019-01-03', 'day', 'elected', 'stlouiscountymn.gov/departments-a-z/auditor'),
  ('da6dfd72-5033-4377-b8c7-8167cdf43dff', '2136d633-fbff-4649-b320-5b3167f14f15', '87818614-d18b-4852-b4b4-cb5c99a5e78c', 'Kimberly J. Maki', '2023-01-02', 'day', NULL, '2021-09-29', 'day', 'appointed', 'stlouiscountymn.gov/departments-a-z/attorney; wdio.com/?p=24206');

-- future: takes office in January 2027. known: the person is already in our data.
CREATE TEMP TABLE ca_0839_turn (office_id uuid, term_id uuid, old_pid uuid, old_name text, new_pid uuid, new_name text, first_name text, last_name text,
  start_date date, prec text, future boolean, known boolean, src text) ON COMMIT DROP;
INSERT INTO ca_0839_turn VALUES
  ('b375ebf7-f687-4661-9463-e08ea7e05286', '3560b59b-f214-441a-a61f-e6cb2a907dbe', '84b4e65b-ee92-44d7-86f3-b09c61c7e702', 'Gregg K. Weiss', '28a89300-9872-5de4-a4fd-6b836f34f0d8', 'Erica Whitfield', 'Erica', 'Whitfield', '2026-11-17', 'day', false, false, 'discover.pbc.gov/countycommissioners/Agenda_Master/20261117.pdf; discover.pbc.gov/countycommissioners/district2/Pages/Biography.aspx'),
  ('62c176cf-e8cd-4fd6-b09f-5d7fb6d6bb6e', 'a60cf9ef-c486-41e4-9bac-75e15092a1a4', '47217f23-4c31-430a-b794-ccecf24c8542', 'Sara Baxter', 'b14397bc-7498-5b7e-a435-d487792b0731', 'Katherine Waldron', 'Katherine', 'Waldron', '2026-11-17', 'day', false, false, 'discover.pbc.gov/countycommissioners/Agenda_Master/20261117.pdf; wptv.com/news/political/elections-local/katherine-waldron-defeats-incumbent-sara-baxter-in-palm-beach-county-commission-district-6'),
  ('014e74d0-1a5d-4fbc-8b9a-5cd34a95788b', '75e22225-bca7-4afa-87ed-b8b8455df217', '158b062f-8fee-4f04-b18a-289eb0c7e059', 'Shannon Ramsey-Chessman', '11c4bb36-8cf0-5cb6-b582-63c27b52991c', 'Yvette Drucker', 'Yvette', 'Drucker', '2026-11-10', 'day', false, false, 'wptv.com/news/palm-beach-county/palm-beach-countys-new-clerk-yvette-drucker-outlines-office-priorities-weighs-future-of-israel-bon; cbs12.com/news/local/democrat-yvette-drucker-to-take-oath-as-palm-beach-county-clerk-turning-page-on-mike-caruso-era-boca-raton-ci'),
  ('cfe508d0-89cc-44ab-ba01-84489f14c663', '61242112-4757-4c6f-8376-7975d6048049', 'be040f10-f5a4-4661-835f-8e4604b89860', 'John Dailey', 'cfb2cfd1-8e68-4166-ae97-d27ac192f417', 'Jeremy Matlow', 'Jeremy', 'Matlow', '2026-11-16', 'day', false, true, 'w.talgov.com/cotnews/News/6105; leonvotes.gov/Candidates/Elected-Officials'),
  ('2ed55cc1-0bc7-434f-990b-378039564c4b', '25043b91-b318-438a-bb2e-6ba38fefa3ce', 'cfb2cfd1-8e68-4166-ae97-d27ac192f417', 'Jeremy Matlow', 'be5e41c2-dc7c-50c1-a8be-49701e3b9927', 'PJ Perez', 'PJ', 'Perez', '2026-11-16', 'day', false, false, 'city.talgov.com/cityleadership/city-commission; leonvotes.gov/Candidates/Elected-Officials'),
  ('e1f7c3b2-6db4-4763-b0b4-7c2ead487841', '6199be48-405f-4d52-a762-04363bcce027', '7a20e912-27ff-45bd-9543-fd0dc9c46639', 'Oliver Gilbert', '44c7f47e-bd60-5812-9a60-6179bd9824bd', 'Steve Gallon III', 'Steve', 'Gallon', '2027-01-03', 'month', true, false, 'wlrn.org/education/2026-06-09/steve-gallon-iii-leaves-miami-dade-school-board-to-run-for-county-commission-seat; miamidadecommissionwatch.com/officials.html'),
  ('8718ca88-5c53-4ac7-a9eb-ddd39ea90727', 'd65ac088-5969-4dda-b57e-72f3efecdf93', 'cb465cff-fbef-4612-b6fb-3fc565a8a0da', 'Rafael E. Ortega', '79bc8a97-cf30-4dcb-88df-474b6cfe4706', 'Rebecca Noecker', 'Rebecca', 'Noecker', '2027-01-04', 'day', true, true, 'content.govdelivery.com/accounts/STPAUL/bulletins/43240aa; monitorsaintpaul.com/stories/noecker-beats-perez-vega-in-close-ramsey-county-district-5-race,183352'),
  ('8ed65ccd-a086-4f0a-b894-7a994c04187e', '430324c7-cf82-4add-a4a9-44987f71516f', 'abb0df4c-cdac-4639-8067-4212c417574c', 'Annie Harala', 'b0241858-94d7-5d5f-acd4-906bf4701de0', 'Kris Eilers', 'Kris', 'Eilers', '2027-01-04', 'day', true, false, 'electionresultsfiles.sos.mn.gov/20261103/cntyRaces.txt; kaxe.org/elections/2026-11-04/incumbents-lose-in-hermantown-st-louis-county-races-amid-data-center-turmoil'),
  ('e50674e1-06e5-4a28-ae52-96276a55f955', '4f8d03e1-57c9-4872-8f70-2e9a49bd5ead', '16a26e5a-7014-4942-9d9a-946793c21922', 'Keith Nelson', 'dcd83ced-f3e5-5323-b268-ff42b8c53ef4', 'Timothy Mattson', 'Timothy', 'Mattson', '2027-01-04', 'day', true, false, 'electionresultsfiles.sos.mn.gov/20261103/cntyRaces.txt; kaxe.org/elections/2026-11-04/incumbents-lose-in-hermantown-st-louis-county-races-amid-data-center-turmoil'),
  ('577bccce-f781-5aa2-b566-6c80d68e2c62', '34f95b4b-1f6a-4194-8ec5-04576bebd130', '5c0ccd1c-f298-52db-9093-e2ff08ac1249', 'Sarah Speer', '360e2ebd-6e2e-5d2e-a6a2-c28bb315ffd7', 'Mark Lelwica', 'Mark', 'Lelwica', '2027-01-04', 'month', true, false, 'kaxe.org/elections/2026-11-04/slate-of-common-sense-candidates-elected-to-brainerd-school-board-referendum-fails; docs.google.com/document/d/14h1isBaT4CYzy9HvIiKT4HXE6vAAfbggCHIR8tgJAT4/view');

CREATE TEMP TABLE ca_0839_people ON COMMIT DROP AS
SELECT politician_id FROM ca_0839_starts UNION SELECT politician_id FROM ca_0839_early UNION SELECT old_pid FROM ca_0839_turn UNION SELECT new_pid FROM ca_0839_turn;

-- P1: every row is the one the plan was built on.
DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM (SELECT * FROM ca_0839_starts UNION ALL SELECT * FROM ca_0839_early) pl
    JOIN essentials.office_terms t ON t.id = pl.term_id AND t.office_id = pl.office_id AND t.politician_id = pl.politician_id
         AND t.term_start IS NOT DISTINCT FROM pl.old_start AND t.start_precision = pl.old_precision AND t.term_end IS NOT DISTINCT FROM pl.old_end
    JOIN essentials.politicians p ON p.id = pl.politician_id AND p.full_name = pl.full_name;
  IF n <> 64 THEN RAISE EXCEPTION 'CA_0839 P1: % of 64 terms are as planned', n; END IF;
  SELECT count(*) INTO n FROM ca_0839_early pl
   WHERE EXISTS (SELECT 1 FROM essentials.office_terms e WHERE e.office_id = pl.office_id AND e.politician_id = pl.politician_id AND e.id <> pl.term_id
                  AND (e.term_start IS NULL OR e.term_start < pl.cur_start) AND (e.term_end IS NULL OR e.term_end >= pl.cur_start - 60));
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0839 P1: % people already have service just before the planned row', n; END IF;
  SELECT count(*) INTO n FROM ca_0839_turn pl JOIN essentials.office_terms t ON t.id = pl.term_id AND t.office_id = pl.office_id AND t.politician_id = pl.old_pid AND t.term_end IS NULL
    JOIN essentials.politicians p ON p.id = pl.old_pid AND p.full_name = pl.old_name JOIN essentials.offices o ON o.id = pl.office_id AND NOT o.is_vacant;
  IF n <> 10 THEN RAISE EXCEPTION 'CA_0839 P1: % of 10 changing seats are as planned', n; END IF;
  SELECT count(*) INTO n FROM ca_0839_turn pl JOIN essentials.politicians p ON p.id = pl.new_pid AND p.full_name = pl.new_name WHERE pl.known;
  IF n <> 2 THEN RAISE EXCEPTION 'CA_0839 P1: % of 2 known people are found', n; END IF;
  SELECT count(*) INTO n FROM ca_0839_turn pl JOIN essentials.politicians p ON p.id = pl.new_pid OR lower(p.full_name) = lower(pl.new_name) WHERE NOT pl.known;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0839 P1: % of the newcomers are already here', n; END IF;
END $$;

INSERT INTO essentials.politicians (id, full_name, first_name, last_name, is_active, source)
SELECT new_pid, new_name, first_name, last_name, true, src || ' (CA_0839)' FROM ca_0839_turn WHERE NOT known;

-- @incumbency-decision: gated — dates starts, adds past service and changes 10 seats; the guard compares every race row of all these people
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
   AND rc.politician_id IN (SELECT politician_id FROM ca_0839_people);

UPDATE essentials.office_terms t
   SET term_start = pl.new_start, start_precision = pl.new_precision,
       source = t.source || ' | CA_0839: start was ' || coalesce(pl.old_start::text || ' (' || pl.old_precision || ')', 'NULL') || '; ' || pl.evidence
  FROM ca_0839_starts pl WHERE t.id = pl.term_id;

INSERT INTO essentials.office_terms (office_id, politician_id, term_start, term_end, start_precision, how_started, how_ended, source)
SELECT office_id, politician_id, first_start, cur_start - 1, first_precision, how_started, 'term_expired', 'CA_0839: ' || evidence FROM ca_0839_early;

UPDATE essentials.office_terms t SET source = t.source || ' | CA_0839: succeeded by ' || pl.new_name || ', ' || pl.src FROM ca_0839_turn pl WHERE t.id = pl.term_id;
SELECT essentials.seat_officeholder(office_id, new_pid, start_date, 'CA_0839: ' || src, 'elected', prec) FROM ca_0839_turn;

DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM ca_0839_people;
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
  SELECT count(*) INTO n FROM ca_0839_starts pl JOIN essentials.office_terms t ON t.id = pl.term_id AND t.term_start = pl.new_start AND t.start_precision = pl.new_precision;
  IF n <> 44 THEN RAISE EXCEPTION 'CA_0839 P2: % of 44 starts are set', n; END IF;
  SELECT count(*) INTO n FROM ca_0839_early pl JOIN essentials.office_terms e ON e.office_id = pl.office_id AND e.politician_id = pl.politician_id
     AND e.term_start = pl.first_start AND e.term_end = pl.cur_start - 1 AND e.source LIKE 'CA_0839: %';
  IF n <> 20 THEN RAISE EXCEPTION 'CA_0839 P2: % of 20 earlier rows are in place', n; END IF;
  SELECT count(*) INTO n FROM (SELECT * FROM ca_0839_starts UNION ALL SELECT * FROM ca_0839_early) pl
    JOIN essentials.office_current_holder och ON och.office_id = pl.office_id AND och.politician_id = pl.politician_id;
  IF n <> 64 THEN RAISE EXCEPTION 'CA_0839 P2: % of 64 staying officials still hold their seat', n; END IF;
  SELECT count(*) INTO n FROM ca_0839_turn pl JOIN essentials.office_current_holder och ON och.office_id = pl.office_id AND och.politician_id = CASE WHEN pl.future THEN pl.old_pid ELSE pl.new_pid END;
  IF n <> 10 THEN RAISE EXCEPTION 'CA_0839 P2: % of 10 changing seats show the right person today', n; END IF;
  SELECT count(*) INTO n FROM ca_0839_turn pl JOIN essentials.office_holders_as_of('2027-01-08') h ON h.office_id = pl.office_id AND h.politician_id = pl.new_pid;
  IF n <> 10 THEN RAISE EXCEPTION 'CA_0839 P2: % of 10 newcomers hold their seat on 2027-01-08', n; END IF;
END $$;

COMMIT;
