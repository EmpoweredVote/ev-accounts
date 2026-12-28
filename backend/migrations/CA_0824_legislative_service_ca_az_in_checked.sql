BEGIN;

-- =============================================================================
-- CA_0824: essentials.legislative_service for CA, AZ and IN, checked against the states' own records
-- =============================================================================
-- Created 2026-12-28 with Chris Andrews. Steward slot CA_0824 (CA_ = Chris Andrews). Follows CA_0823.
-- Why: "Since" on a profile = when the person first took the office they hold now (ruling, Chris, 2026-12-28).
--   backend/src/lib/officeSince.ts reads only rows whose source says "checked against"; CA, AZ and IN (CA_0297) were
--   Open States only, so re-elected members showed the date their current district began (CA and AZ: the 2022 map).
-- Sources, all read 2026-12-28:
--   CA  Secretary of the Senate, "Record of Members of the Assembly 1849-2026" and "Record of State Senators 1849-2024"
--       (regular sessions served), and the Secretary of State's special election results.
--   AZ  Arizona State Library, "Arizona Legislators: Then & Now", each member's sessions by chamber. It has slips: it
--       files P. Contreras under the Senate in 2024, Bliss under the Senate and B. Fernandez under the House in 2023, and
--       leaves out Mathis in 2022 and Liguori in 2024. Those rows are not judged by it; their profiles were right.
--   IN  Indiana General Assembly, Indiana Legislator Database (years per chamber, caucus elections).
-- 1. 20 rows with no start get one. OLD VALUES (all): service_start NULL, start_precision 'unknown'.
--    AZ: 'year', since the list shows sessions, not days.
-- 2. 292 rows whose stored start agrees with the state's record are marked "checked against". Dates unchanged.
--    Checked to the year and chamber, not to the day or district.
-- 3. 7 IN rows stored House service as Senate service. chamber 'upper' -> 'lower', district_label -> NULL (it named the
--    Senate district). OLD VALUES: Michael Young upper 35 1986-11-05..1992-11-03; Michael Young upper 35 1992-11-04..2000-11-07; Vaneta Becker upper 50 1981-09-22..1982-11-03; Vaneta Becker upper 50 1982-11-03..1992-11-03; Vaneta Becker upper 50 1992-11-04..2005-09-26; David Niezgodski upper 10 2006-11-08..2016-11-08; Eric A Koch upper 44 2002-11-06..2016-11-08.
-- 4. Theresa Hatathlie (AZ upper 7): OLD service_start 2021-01-10 'day'; first listed in the 2022 session, not 2021.
-- 5. essentials.office_terms, two IN senators whose term start was their first day in the HOUSE:
--    David Niezgodski a63fb12d: OLD term_start 2006-11-08 'day' -> 2016-11-09 (elected 2016-11-08).
--    Vaneta Becker 00153d46: OLD term_start 1992-11-04 'day' -> 2005-09-26 (caucus election to Gregory Server's seat).
-- Left alone, not agreeing: Cherrish Pryor lower 2007-01-01..2008-11-03 (the state says from 2009; her profile says 2008,
--   the November election). Members first seated in Dec 2024 or later in the CA Senate are past the 2024 list.
--
-- ROLLBACK: rows WHERE source LIKE '% | CA_0824 dated' -> NULL / 'unknown'; for every CA_0824 row,
--   source = split_part(source, ' | checked against ', 1); then 3, 4 and 5 from the old values above.
-- STATUS: see the PR; applied by hand with scripts/apply-public-migration.mjs.
-- =============================================================================
-- @profile-decision: no-newcomer — nobody is seated; two stored term starts of sitting members are corrected
-- @incumbency-decision: gated — two sitting IN senators get a later term start (2016-11-09, 2005-09-26)

CREATE TEMP TABLE ca_0824_dated (id uuid, st text, chamber text, new_start date, new_precision text, evidence text) ON COMMIT DROP;
INSERT INTO ca_0824_dated VALUES
  ('dbdb5496-eabe-4d50-8d65-d5362a237fe4', 'AZ', 'lower', '2019-01-01', 'year', 'https://apps.azlibrary.gov/officials/Legislators/Person/561 (Arizona State Library, Then & Now) lists House regular sessions 1997-2000, 2019-2026' /* Gail Griffin */),
  ('9c91a6d4-d581-4c96-b46a-a733b0b9572c', 'AZ', 'lower', '2019-01-01', 'year', 'https://apps.azlibrary.gov/officials/Legislators/Person/1687 (Arizona State Library, Then & Now) lists House regular sessions 2019-2026' /* Alma Hernandez */),
  ('a53725d2-6a33-4a22-a048-eb205c34ebc4', 'AZ', 'lower', '2019-01-01', 'year', 'https://apps.azlibrary.gov/officials/Legislators/Person/1699 (Arizona State Library, Then & Now) lists House regular sessions 2019-2026' /* Myron Tsosie */),
  ('86f59574-b707-4e13-8afd-5d1da9562125', 'AZ', 'lower', '2019-01-01', 'year', 'https://apps.azlibrary.gov/officials/Legislators/Person/1681 (Arizona State Library, Then & Now) lists House regular sessions 2019-2026' /* Leo Biasiucci */),
  ('b626a457-f860-478e-ad00-2e75dcede799', 'AZ', 'lower', '2021-01-01', 'year', 'https://apps.azlibrary.gov/officials/Legislators/Person/1709 (Arizona State Library, Then & Now) lists House regular sessions 2021-2026' /* Beverly Pingerelli */),
  ('39244239-9d12-4db8-9d5a-917082e1450f', 'AZ', 'lower', '2021-01-01', 'year', 'https://apps.azlibrary.gov/officials/Legislators/Person/1712 (Arizona State Library, Then & Now) lists House regular sessions 2021-2026' /* Justin Wilmeth */),
  ('1aa4c514-0e9f-480c-98f4-e7e444cacb87', 'AZ', 'upper', '2021-01-01', 'year', 'https://apps.azlibrary.gov/officials/Legislators/Person/1701 (Arizona State Library, Then & Now) lists Senate regular sessions 2021-2026' /* Wendy Rogers */),
  ('db81e81a-44fa-44d9-bd55-78131d55d161', 'AZ', 'upper', '2021-01-01', 'year', 'https://apps.azlibrary.gov/officials/Legislators/Person/1599 (Arizona State Library, Then & Now) lists Senate regular sessions 2021-2026' /* Thomas "T.J." Shope */),
  ('1d86138e-f976-4512-8db0-cac0d490b8cb', 'AZ', 'upper', '2019-01-01', 'year', 'https://apps.azlibrary.gov/officials/Legislators/Person/543 (Arizona State Library, Then & Now) lists Senate regular sessions 2019-2026' /* David Gowan */),
  ('356f3928-8e22-49a8-b926-5116a782a52e', 'AZ', 'upper', '2019-01-01', 'year', 'https://apps.azlibrary.gov/officials/Legislators/Person/530 (Arizona State Library, Then & Now) lists Senate regular sessions 2019-2026' /* Sally Ann Gonzales */),
  ('72c67f8c-06f4-4f08-8f54-f59266747bed', 'AZ', 'upper', '2021-01-01', 'year', 'https://apps.azlibrary.gov/officials/Legislators/Person/1591 (Arizona State Library, Then & Now) lists Senate regular sessions 2021-2026' /* Rosanna Gabaldón */),
  ('8d1c3701-4b50-44ec-800f-6ea29e5a9db1', 'CA', 'lower', '2018-01-01', 'year', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints Gabriel, Jesse: regular sessions 2018-2026 ; special general election 2018-06-05 in Assembly District 45 (sos.ca.gov special election results), so the year only' /* Jesse Gabriel */),
  ('4de0ec78-3e71-48b1-b928-a9c880ce2800', 'CA', 'lower', '2020-12-07', 'day', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints Calderon, Lisa: regular sessions 2021-2026 ; no special election for the seat in that window (sos.ca.gov special election results), so the term began the first Monday in December (Cal. Const. art. IV, sec. 2)' /* Lisa Calderon */),
  ('94452db7-a1be-4fc8-9197-50887321d9d5', 'CA', 'lower', '2018-12-03', 'day', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints Petrie-Norris, Cottie: regular sessions 2019-2026 ; no special election for the seat in that window (sos.ca.gov special election results), so the term began the first Monday in December (Cal. Const. art. IV, sec. 2)' /* Cottie Petrie-Norris */),
  ('b467057c-07c5-4dcd-98f4-32156b2fe63e', 'CA', 'lower', '2018-12-03', 'day', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints Boerner (Horvath), Tasha: regular sessions 2019-2026 ; no special election for the seat in that window (sos.ca.gov special election results), so the term began the first Monday in December (Cal. Const. art. IV, sec. 2)' /* Tasha Boerner */),
  ('f654cd81-409c-400d-bc05-d1ca823c3c40', 'CA', 'lower', '2016-12-05', 'day', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints Kalra, Ash: regular sessions 2017-2026 ; no special election for the seat in that window (sos.ca.gov special election results), so the term began the first Monday in December (Cal. Const. art. IV, sec. 2)' /* Ash Kalra */),
  ('0bec4f92-0caf-4440-beae-4655300129d1', 'CA', 'lower', '2016-12-05', 'day', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints Chen, Phillip: regular sessions 2017-2026 ; no special election for the seat in that window (sos.ca.gov special election results), so the term began the first Monday in December (Cal. Const. art. IV, sec. 2)' /* Phillip Chen */),
  ('30e303f2-c854-4874-8920-661128191b2b', 'CA', 'lower', '2016-12-05', 'day', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints Flora, Heath: regular sessions 2017-2026 ; no special election for the seat in that window (sos.ca.gov special election results), so the term began the first Monday in December (Cal. Const. art. IV, sec. 2)' /* Heath Flora */),
  ('97822b54-bcd8-4d0a-ae64-f9bf19e8b224', 'CA', 'lower', '2016-12-05', 'day', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints Berman, Marc: regular sessions 2017-2026 ; no special election for the seat in that window (sos.ca.gov special election results), so the term began the first Monday in December (Cal. Const. art. IV, sec. 2)' /* Marc Berman */),
  ('5a5d16d1-c7bf-4f4a-b3c6-c2fb9bdbac27', 'IN', 'lower', '2018-05-02', 'day', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id a98b8546-7fb5-47f9-8cf5-5f3e429c3aaf) prints: HOUSE, 2018-25 (elected by caucus to complete the term of David Ober, who resigned) (Allen, Elkhart, LaGrange, NOBLE, Whitley)' /* David Abbott */);

CREATE TEMP TABLE ca_0824_checked (id uuid, old_start date, evidence text) ON COMMIT DROP;
INSERT INTO ca_0824_checked VALUES
  ('3de46eb0-a1ca-4bf2-901a-78fd507accdb', '2025-01-13', 'https://apps.azlibrary.gov/officials/Legislators/Person/1773 (Arizona State Library, Then & Now) lists House regular sessions 2025-2026' /* Ralph Heap */),
  ('eede323c-ae97-44d3-a29a-97b346b73612', '2011-01-01', 'https://apps.azlibrary.gov/officials/Legislators/Person/1555 (Arizona State Library, Then & Now) lists House regular sessions 2011-2015, 2025-2026' /* Justin Olson */),
  ('fcd2e4c3-f752-4d95-afe9-b6252794d0b6', '2013-01-01', 'https://apps.azlibrary.gov/officials/Legislators/Person/1555 (Arizona State Library, Then & Now) lists House regular sessions 2011-2015, 2025-2026' /* Justin Olson */),
  ('5d0a8169-e355-49f8-805e-74b648a32d45', '2025-01-13', 'https://apps.azlibrary.gov/officials/Legislators/Person/1555 (Arizona State Library, Then & Now) lists House regular sessions 2011-2015, 2025-2026' /* Justin Olson */),
  ('596f9752-ba39-4cc1-8b79-715e8c598ed7', '2024-04-17', 'https://apps.azlibrary.gov/officials/Legislators/Person/1764 (Arizona State Library, Then & Now) lists House regular sessions 2024-2026' /* Junelle Cavero */),
  ('6638b130-2946-485f-9569-b02b3afda54a', '2023-01-09', 'https://apps.azlibrary.gov/officials/Legislators/Person/1730 (Arizona State Library, Then & Now) lists House regular sessions 2023-2026' /* Oscar De Los Santos */),
  ('1e076310-66e7-45d6-8a25-44078e8d1b91', '2023-01-09', 'https://apps.azlibrary.gov/officials/Legislators/Person/1729 (Arizona State Library, Then & Now) lists House regular sessions 2023, 2025-2026' /* Patty Contreras */),
  ('a790faef-4142-495d-b178-b1c0bff2b53e', '2023-01-09', 'https://apps.azlibrary.gov/officials/Legislators/Person/1751 (Arizona State Library, Then & Now) lists House regular sessions 2023-2026' /* Stacey Travers */),
  ('59e120c3-86fa-40bf-863c-65de63d8103e', '2025-01-13', 'https://apps.azlibrary.gov/officials/Legislators/Person/1637 (Arizona State Library, Then & Now) lists House regular sessions 2015-2022, 2025-2026' /* Jeff Weninger */),
  ('168934bd-2827-4888-bd61-ec3c67c3b27e', '2023-05-05', 'https://apps.azlibrary.gov/officials/Legislators/Person/1761 (Arizona State Library, Then & Now) lists House regular sessions 2023-2026' /* Julie Willoughby */),
  ('781b3d36-7c20-42cc-bcec-5d58b1c8f94f', '2009-01-01', 'https://apps.azlibrary.gov/officials/Legislators/Person/628 (Arizona State Library, Then & Now) lists House regular sessions 2009-2010, 2023-2026' /* Laurin Hendrix */),
  ('ece30230-ee89-4b14-8a1e-b3a2eb2045f2', '2023-01-09', 'https://apps.azlibrary.gov/officials/Legislators/Person/628 (Arizona State Library, Then & Now) lists House regular sessions 2009-2010, 2023-2026' /* Laurin Hendrix */),
  ('7e2ff0ba-0e23-4bcb-a7db-445615099a95', '2025-01-13', 'https://apps.azlibrary.gov/officials/Legislators/Person/1777 (Arizona State Library, Then & Now) lists House regular sessions 2025-2026' /* Khyl Powell */),
  ('2792ade2-76bf-4db3-be1d-3d000051f0d5', '2021-11-05', 'https://apps.azlibrary.gov/officials/Legislators/Person/1717 (Arizona State Library, Then & Now) lists House regular sessions 2022-2026' /* Neal Carter */),
  ('068abc0d-d6fd-45ac-a967-e19e9e8d1e21', '2023-01-09', 'https://apps.azlibrary.gov/officials/Legislators/Person/1717 (Arizona State Library, Then & Now) lists House regular sessions 2022-2026' /* Neal Carter */),
  ('fbc38d11-3fa6-4c2a-b886-6cb80e394189', '2025-01-13', 'https://apps.azlibrary.gov/officials/Legislators/Person/1781 (Arizona State Library, Then & Now) lists House regular sessions 2025-2026' /* Michael Way */),
  ('239e94c5-5a64-48e2-bf46-32dc046b1536', '2021-11-01', 'https://apps.azlibrary.gov/officials/Legislators/Person/1720 (Arizona State Library, Then & Now) lists House regular sessions 2022-2026' /* Teresa Martinez */),
  ('ece06997-b8d7-41f4-bb2a-9fe173256010', '2023-01-09', 'https://apps.azlibrary.gov/officials/Legislators/Person/1720 (Arizona State Library, Then & Now) lists House regular sessions 2022-2026' /* Teresa Martinez */),
  ('889bee81-a017-406e-85a3-321aa8331835', '2025-01-13', 'https://apps.azlibrary.gov/officials/Legislators/Person/1774 (Arizona State Library, Then & Now) lists House regular sessions 2025-2026' /* Chris Lopez */),
  ('28411c94-1738-4d6d-9542-38a4f79a96e1', '2023-01-09', 'https://apps.azlibrary.gov/officials/Legislators/Person/1737 (Arizona State Library, Then & Now) lists House regular sessions 2023-2026' /* Rachel Keshel */),
  ('d7584e5d-9dd8-44a6-86a5-80662e79ef34', '2025-01-13', 'https://apps.azlibrary.gov/officials/Legislators/Person/1780 (Arizona State Library, Then & Now) lists House regular sessions 2025-2026' /* Kevin Volk */),
  ('7bc12335-6936-434f-88c6-52a3a6c154b3', '2023-01-09', 'https://apps.azlibrary.gov/officials/Legislators/Person/1733 (Arizona State Library, Then & Now) lists House regular sessions 2023-2026' /* Nancy Gutierrez */),
  ('2c5c0fb2-c0b7-4ac4-a102-35d6bbae2aaa', '2023-01-09', 'https://apps.azlibrary.gov/officials/Legislators/Person/1740 (Arizona State Library, Then & Now) lists House regular sessions 2023-2026' /* Christopher Mathis */),
  ('1470f26f-d7a2-4e58-8fa4-86f314c8bd6f', '2021-11-23', 'https://apps.azlibrary.gov/officials/Legislators/Person/1718 (Arizona State Library, Then & Now) lists House regular sessions 2022-2026' /* Lupe Diaz */),
  ('e4253e88-360a-4356-a710-7ff2fa25ddfa', '2023-01-09', 'https://apps.azlibrary.gov/officials/Legislators/Person/1718 (Arizona State Library, Then & Now) lists House regular sessions 2022-2026' /* Lupe Diaz */),
  ('1c3540e7-fe43-4a20-8540-152783d120e5', '2023-01-09', 'https://apps.azlibrary.gov/officials/Legislators/Person/561 (Arizona State Library, Then & Now) lists House regular sessions 1997-2000, 2019-2026' /* Gail Griffin */),
  ('84103d98-63e9-4149-a739-7d8943043d6f', '2023-01-09', 'https://apps.azlibrary.gov/officials/Legislators/Person/1687 (Arizona State Library, Then & Now) lists House regular sessions 2019-2026' /* Alma Hernandez */),
  ('edace768-7696-4cf1-a08a-39b7957a0fea', '2023-07-31', 'https://apps.azlibrary.gov/officials/Legislators/Person/1762 (Arizona State Library, Then & Now) lists House regular sessions 2024-2026' /* Betty J Villegas */),
  ('00516165-cbde-46a2-9a79-5ad2a6bc8646', '2023-01-09', 'https://apps.azlibrary.gov/officials/Legislators/Person/1736 (Arizona State Library, Then & Now) lists House regular sessions 2023-2026' /* Consuelo Hernandez */),
  ('58fb7e61-079c-4030-9488-0f5735ef388f', '2021-01-10', 'https://apps.azlibrary.gov/officials/Legislators/Person/1711 (Arizona State Library, Then & Now) lists House regular sessions 2021, 2023-2026' /* Stephanie Stahl Hamilton */),
  ('44fb1750-1864-4957-963f-cc0ac9822365', '2023-01-09', 'https://apps.azlibrary.gov/officials/Legislators/Person/1711 (Arizona State Library, Then & Now) lists House regular sessions 2021, 2023-2026' /* Stephanie Stahl Hamilton */),
  ('368ad533-f627-4691-b65c-5836a1195e71', '2023-01-09', 'https://apps.azlibrary.gov/officials/Legislators/Person/1608 (Arizona State Library, Then & Now) lists House regular sessions 2013-2014, 2023-2026' /* Lupe Contreras */),
  ('e041997e-c700-40e7-b232-cdc27294e553', '2024-03-01', 'https://apps.azlibrary.gov/officials/Legislators/Person/1775 (Arizona State Library, Then & Now) lists House regular sessions 2024-2026' /* Elda Luna-Nájera */),
  ('b7fcf421-8f7a-49e1-b7cb-f0973aabe590', '2023-01-09', 'https://apps.azlibrary.gov/officials/Legislators/Person/1744 (Arizona State Library, Then & Now) lists House regular sessions 2023-2026' /* Michele Peña */),
  ('57f90175-1192-41f7-a5b9-8f53f09805f3', '2023-01-09', 'https://apps.azlibrary.gov/officials/Legislators/Person/1725 (Arizona State Library, Then & Now) lists House regular sessions 2023-2026' /* Seth Blattman */),
  ('90f507ea-f573-4321-9841-52cc03a3a8f9', '2023-01-09', 'https://apps.azlibrary.gov/officials/Legislators/Person/1728 (Arizona State Library, Then & Now) lists House regular sessions 2023-2026' /* Michael Carbone */),
  ('72f04f1d-4e76-4595-b4a7-f17424419d06', '2023-01-09', 'https://apps.azlibrary.gov/officials/Legislators/Person/1724 (Arizona State Library, Then & Now) lists House regular sessions 2023-2026' /* Lorena Austin */),
  ('c564cc41-3d09-451f-a84f-7fa49b831550', '2025-01-13', 'https://apps.azlibrary.gov/officials/Legislators/Person/1772 (Arizona State Library, Then & Now) lists House regular sessions 2025-2026' /* Brian Garcia */),
  ('b507d5c5-4c24-44f8-b7ad-70228b2b0c1b', '2025-01-13', 'https://apps.azlibrary.gov/officials/Legislators/Person/1770 (Arizona State Library, Then & Now) lists House regular sessions 2025-2026' /* Janeen Connolly */),
  ('0096debf-a32b-47c9-95ff-4f5d29709475', '2023-01-09', 'https://apps.azlibrary.gov/officials/Legislators/Person/1601 (Arizona State Library, Then & Now) lists House regular sessions 2013-2014, 2023-2026' /* Lydia Hernandez */),
  ('611a7fc9-cb83-46a0-82b9-9f7ee19f6b4c', '2025-01-13', 'https://apps.azlibrary.gov/officials/Legislators/Person/1682 (Arizona State Library, Then & Now) lists House regular sessions 2019-2022, 2025-2026' /* Walt Blackman */),
  ('868434e0-8fea-41bb-b850-a15b5abd1e9c', '2023-01-09', 'https://apps.azlibrary.gov/officials/Legislators/Person/1699 (Arizona State Library, Then & Now) lists House regular sessions 2019-2026' /* Myron Tsosie */),
  ('e7cdf3e0-bb6f-4c00-8212-6c6f93653273', '2023-01-09', 'https://apps.azlibrary.gov/officials/Legislators/Person/1745 (Arizona State Library, Then & Now) lists House regular sessions 2023-2026' /* Mae Peshlakai */),
  ('470304c5-071c-49e4-969d-4642b9bb53b3', '2025-01-13', 'https://apps.azlibrary.gov/officials/Legislators/Person/1776 (Arizona State Library, Then & Now) lists House regular sessions 2025-2026' /* Aaron Márquez */),
  ('15f76dcb-eb1d-44b5-aa3e-e17acc952738', '2025-01-13', 'https://apps.azlibrary.gov/officials/Legislators/Person/1768 (Arizona State Library, Then & Now) lists House regular sessions 2025-2026' /* Anna Abeytia */),
  ('b2ed218e-a6af-4249-83d9-e4892c93f4b0', '2021-10-26', 'https://apps.azlibrary.gov/officials/Legislators/Person/1719 (Arizona State Library, Then & Now) lists House regular sessions 2022, 2025-2026' /* Sarah Liguori */),
  ('f9fc4e3c-8dd7-454c-88a2-d1ff0b046618', '2023-01-09', 'https://apps.azlibrary.gov/officials/Legislators/Person/1731 (Arizona State Library, Then & Now) lists House regular sessions 2023-2026' /* John Gillette */),
  ('ab22053d-6739-480c-8fca-f3d3af1955db', '2023-01-09', 'https://apps.azlibrary.gov/officials/Legislators/Person/1681 (Arizona State Library, Then & Now) lists House regular sessions 2019-2026' /* Leo Biasiucci */),
  ('7a438828-8a3d-4d24-8953-6000711c97f8', '2025-01-13', 'https://apps.azlibrary.gov/officials/Legislators/Person/1779 (Arizona State Library, Then & Now) lists House regular sessions 2025-2026' /* James Taylor */),
  ('c9f1b084-bac9-4800-a738-36c7304b465f', '2009-01-01', 'https://apps.azlibrary.gov/officials/Legislators/Person/996 (Arizona State Library, Then & Now) lists House regular sessions 2009-2015, 2023-2026' /* Steve Montenegro */),
  ('905defaf-6592-45aa-8068-11c73eff60c6', '2013-01-01', 'https://apps.azlibrary.gov/officials/Legislators/Person/996 (Arizona State Library, Then & Now) lists House regular sessions 2009-2015, 2023-2026' /* Steve Montenegro */),
  ('ffbce651-7a8b-4bd5-a43d-f89ef76ee42b', '2023-01-09', 'https://apps.azlibrary.gov/officials/Legislators/Person/996 (Arizona State Library, Then & Now) lists House regular sessions 2009-2015, 2023-2026' /* Steve Montenegro */),
  ('4776782b-065a-4c5a-8438-ca1942279bf6', '2023-01-09', 'https://apps.azlibrary.gov/officials/Legislators/Person/1746 (Arizona State Library, Then & Now) lists House regular sessions 2023-2026' /* Mariana Sandoval */),
  ('90e7eb93-1c27-4004-96de-fdda56eca5ba', '2023-01-09', 'https://apps.azlibrary.gov/officials/Legislators/Person/1709 (Arizona State Library, Then & Now) lists House regular sessions 2021-2026' /* Beverly Pingerelli */),
  ('6d05148c-cf67-4aab-b844-fab956634aa8', '2023-01-09', 'https://apps.azlibrary.gov/officials/Legislators/Person/1603 (Arizona State Library, Then & Now) lists House regular sessions 2013-2015, 2017-2018, 2023-2026' /* David Livingston */),
  ('747659ba-69cc-43dd-8b4c-d61ec3283799', '2025-01-13', 'https://apps.azlibrary.gov/officials/Legislators/Person/1635 (Arizona State Library, Then & Now) lists House regular sessions 2015-2020, 2025-2026' /* Tony Rivero */),
  ('92edbf50-454a-4046-9e51-33c0e181d852', '2025-01-13', 'https://apps.azlibrary.gov/officials/Legislators/Person/1771 (Arizona State Library, Then & Now) lists House regular sessions 2025-2026' /* Lisa Fink */),
  ('e2e256dc-c7ae-46c0-bb58-c840da2e5351', '2023-06-07', 'https://apps.azlibrary.gov/officials/Legislators/Person/1760 (Arizona State Library, Then & Now) lists House regular sessions 2023-2026' /* Quantá Crews */),
  ('e3c3b9fa-94ae-4cd8-acf7-8cef1abeaa05', '2023-01-09', 'https://apps.azlibrary.gov/officials/Legislators/Person/1723 (Arizona State Library, Then & Now) lists House regular sessions 2023-2026' /* Cesar Aguilar */),
  ('1fc3755a-9448-4d6b-ae56-fe0710a89c78', '2023-01-09', 'https://apps.azlibrary.gov/officials/Legislators/Person/1732 (Arizona State Library, Then & Now) lists House regular sessions 2023-2026' /* Matt Gress */),
  ('13b412d8-aa06-450f-a162-bc9bac88fe20', '2025-01-13', 'https://apps.azlibrary.gov/officials/Legislators/Person/1769 (Arizona State Library, Then & Now) lists House regular sessions 2025-2026' /* Pamela Carter */),
  ('92e4023c-ed75-487b-a2c2-f16b70b5e41a', '2023-01-09', 'https://apps.azlibrary.gov/officials/Legislators/Person/1738 (Arizona State Library, Then & Now) lists House regular sessions 2023-2026' /* Alexander Kolodin */),
  ('05957ae6-0009-46b9-bf26-10fdf688b305', '2023-01-09', 'https://apps.azlibrary.gov/officials/Legislators/Person/1712 (Arizona State Library, Then & Now) lists House regular sessions 2021-2026' /* Justin Wilmeth */),
  ('ad236f74-58ae-455d-89a6-40a77f077b56', '2025-01-13', 'https://apps.azlibrary.gov/officials/Legislators/Person/1778 (Arizona State Library, Then & Now) lists House regular sessions 2025-2026' /* Stephanie Simacek */),
  ('83b2546c-b171-413a-9aeb-9a22fed85aab', '2025-01-13', 'https://apps.azlibrary.gov/officials/Legislators/Person/1782 (Arizona State Library, Then & Now) lists House regular sessions 2025-2026' /* Nick Kupper */),
  ('55ee553e-47a3-4fa4-8999-76453811702f', '2021-01-11', 'https://apps.azlibrary.gov/officials/Legislators/Person/1707 (Arizona State Library, Then & Now) lists House regular sessions 2021-2026' /* Quang H Nguyen */),
  ('ced8c24f-7f39-4264-85c5-4fa8c08ee8b6', '2023-05-08', 'https://apps.azlibrary.gov/officials/Legislators/Person/1727 (Arizona State Library, Then & Now) lists Senate regular sessions 2023-2026' /* Flavio Bravo */),
  ('41a33a55-90e2-4f53-9e56-33b0a487e212', '2025-01-13', 'https://apps.azlibrary.gov/officials/Legislators/Person/1629 (Arizona State Library, Then & Now) lists Senate regular sessions 2025-2026' /* Mark Finchem */),
  ('6a33ac6e-d93d-457d-ae45-f309ca2bcb47', '2023-07-23', 'https://apps.azlibrary.gov/officials/Legislators/Person/1683 (Arizona State Library, Then & Now) lists Senate regular sessions 2024-2026' /* Shawnna Bolick */),
  ('6a935f3d-a4f0-4be2-8c36-4954ef865f69', '2023-01-09', 'https://apps.azlibrary.gov/officials/Legislators/Person/763 (Arizona State Library, Then & Now) lists Senate regular sessions 2015-2018, 2023-2026' /* John Kavanagh */),
  ('c874be07-5a27-4962-b08d-c8c0f5956fe1', '2025-01-13', 'https://apps.azlibrary.gov/officials/Legislators/Person/1767 (Arizona State Library, Then & Now) lists Senate regular sessions 2025-2026' /* Carine Werner */),
  ('f840b536-82ab-48e4-8bd8-e09d04e4fa0e', '2019-01-14', 'https://apps.azlibrary.gov/officials/Legislators/Person/32 (Arizona State Library, Then & Now) lists Senate regular sessions 1977-1994, 2019-2026' /* Lela Alston */),
  ('9897f5f3-1e8d-448d-b4d5-fb25d0e7aa2d', '2023-01-09', 'https://apps.azlibrary.gov/officials/Legislators/Person/32 (Arizona State Library, Then & Now) lists Senate regular sessions 1977-1994, 2019-2026' /* Lela Alston */),
  ('d74ea123-fdca-4f25-802c-c21542654bba', '2023-01-09', 'https://apps.azlibrary.gov/officials/Legislators/Person/1716 (Arizona State Library, Then & Now) lists Senate regular sessions 2022-2026' /* Theresa Hatathlie */),
  ('22280740-9f51-4adf-8c48-a473d0de5f09', '2023-01-09', 'https://apps.azlibrary.gov/officials/Legislators/Person/1701 (Arizona State Library, Then & Now) lists Senate regular sessions 2021-2026' /* Wendy Rogers */),
  ('dc7434f5-3ac2-4fb4-8ed4-da87201caf8a', '2025-01-13', 'https://apps.azlibrary.gov/officials/Legislators/Person/1766 (Arizona State Library, Then & Now) lists Senate regular sessions 2025-2026' /* Lauren Kuby */),
  ('4e8b9aa7-eabf-4d8e-8628-40d3a6dd7072', '2025-03-31', 'https://apps.azlibrary.gov/officials/Legislators/Person/1784 (Arizona State Library, Then & Now) lists Senate regular sessions 2025-2026' /* Kiana Sears */),
  ('9a19183d-2baf-434e-a0e3-42f04a504492', '2023-01-09', 'https://apps.azlibrary.gov/officials/Legislators/Person/431 (Arizona State Library, Then & Now) lists Senate regular sessions 2013-2020, 2023-2026' /* David C. Farnsworth */),
  ('d57e4226-c81c-4fb4-89dc-7536dca64f99', '2023-01-09', 'https://apps.azlibrary.gov/officials/Legislators/Person/1554 (Arizona State Library, Then & Now) lists Senate regular sessions 2015-2018, 2023-2026' /* Catherine Miranda */),
  ('a6976774-6370-4971-8304-5d00fb9ca756', '2023-01-09', 'https://apps.azlibrary.gov/officials/Legislators/Person/1656 (Arizona State Library, Then & Now) lists Senate regular sessions 2023-2026' /* Denise "Mitzi" Epstein */),
  ('cb10f189-3e30-4137-99e9-9079d46efa08', '2019-01-14', 'https://apps.azlibrary.gov/officials/Legislators/Person/1553 (Arizona State Library, Then & Now) lists Senate regular sessions 2019-2026' /* J.D. Mesnard */),
  ('429f768f-0407-4684-b779-1b2028c64835', '2021-01-11', 'https://apps.azlibrary.gov/officials/Legislators/Person/1553 (Arizona State Library, Then & Now) lists Senate regular sessions 2019-2026' /* J.D. Mesnard */),
  ('9d58344c-5488-4022-b60f-94990ed95048', '2023-01-09', 'https://apps.azlibrary.gov/officials/Legislators/Person/1553 (Arizona State Library, Then & Now) lists Senate regular sessions 2019-2026' /* J.D. Mesnard */),
  ('654f0a2b-f2cf-4d98-b55b-0dc84221e422', '2017-01-09', 'https://apps.azlibrary.gov/officials/Legislators/Person/1613 (Arizona State Library, Then & Now) lists Senate regular sessions 2017-2018, 2021-2026' /* Warren Petersen */),
  ('5321ce63-fe89-45a9-9275-5d0033e4d410', '2021-01-11', 'https://apps.azlibrary.gov/officials/Legislators/Person/1613 (Arizona State Library, Then & Now) lists Senate regular sessions 2017-2018, 2021-2026' /* Warren Petersen */),
  ('7d2cfc86-af7a-42cf-8f39-fbeddcb210c2', '2023-01-09', 'https://apps.azlibrary.gov/officials/Legislators/Person/1613 (Arizona State Library, Then & Now) lists Senate regular sessions 2017-2018, 2021-2026' /* Warren Petersen */),
  ('2eb2ed84-7c51-4f86-89cb-881ea1ab07c9', '2023-01-09', 'https://apps.azlibrary.gov/officials/Legislators/Person/1704 (Arizona State Library, Then & Now) lists Senate regular sessions 2023-2026' /* Jake Hoffman */),
  ('f70e56b1-ce82-4109-bde1-9366bcc928a8', '2023-01-09', 'https://apps.azlibrary.gov/officials/Legislators/Person/1599 (Arizona State Library, Then & Now) lists Senate regular sessions 2021-2026' /* Thomas "T.J." Shope */),
  ('ef1fd8d4-f3b9-4dfd-ad2c-9f4e15c54de2', '2025-01-13', 'https://apps.azlibrary.gov/officials/Legislators/Person/1633 (Arizona State Library, Then & Now) lists Senate regular sessions 2019-2022, 2025-2026' /* Venden "Vince" Leach */),
  ('e20c1829-7662-47c4-8b72-e039a7e122b7', '2023-01-09', 'https://apps.azlibrary.gov/officials/Legislators/Person/1756 (Arizona State Library, Then & Now) lists Senate regular sessions 2023-2026' /* Priya Sundareshan */),
  ('b07894cc-9362-4cd5-85bd-0093f2c2c19f', '2023-01-09', 'https://apps.azlibrary.gov/officials/Legislators/Person/543 (Arizona State Library, Then & Now) lists Senate regular sessions 2019-2026' /* David Gowan */),
  ('1aa65214-64c1-4099-a77c-0406e3852cd0', '2023-01-09', 'https://apps.azlibrary.gov/officials/Legislators/Person/530 (Arizona State Library, Then & Now) lists Senate regular sessions 2019-2026' /* Sally Ann Gonzales */),
  ('a00cfd93-f143-4e24-88d9-b872c69f8f82', '2023-01-09', 'https://apps.azlibrary.gov/officials/Legislators/Person/1591 (Arizona State Library, Then & Now) lists Senate regular sessions 2021-2026' /* Rosanna Gabaldón */),
  ('bfce7175-6717-4d2a-85ab-c3ed2ec7466a', '2023-01-09', 'https://apps.azlibrary.gov/officials/Legislators/Person/1753 (Arizona State Library, Then & Now) lists Senate regular sessions 2023-2026' /* Eva Diaz */),
  ('71f46e65-1a92-4fc0-9dfa-c975125ef4cb', '2025-01-13', 'https://apps.azlibrary.gov/officials/Legislators/Person/1742 (Arizona State Library, Then & Now) lists Senate regular sessions 2025-2026' /* Analise Ortiz */),
  ('e56c133e-f2d5-4518-ae14-3a18602989b6', '2025-01-13', 'https://apps.azlibrary.gov/officials/Legislators/Person/1679 (Arizona State Library, Then & Now) lists Senate regular sessions 2025-2026' /* Timothy "Tim" Dunn */),
  ('97cae382-0323-46a1-9adc-755f34d5175e', '2025-01-13', 'https://apps.azlibrary.gov/officials/Legislators/Person/1664 (Arizona State Library, Then & Now) lists Senate regular sessions 2025-2026' /* Kevin Payne */),
  ('c9363846-8cf8-4643-a082-758b06b6d382', '2023-01-09', 'https://apps.azlibrary.gov/officials/Legislators/Person/1685 (Arizona State Library, Then & Now) lists Senate regular sessions 2023-2026' /* Frank Carroll */),
  ('13d7a35e-8c1b-43d9-8726-965505cc34bd', '2023-01-09', 'https://apps.azlibrary.gov/officials/Legislators/Person/1755 (Arizona State Library, Then & Now) lists Senate regular sessions 2023-2026' /* Janae Shamp */),
  ('23ee9cfd-60f4-4ce3-b122-fe227fdd6847', '2025-01-13', 'https://apps.azlibrary.gov/officials/Legislators/Person/1765 (Arizona State Library, Then & Now) lists Senate regular sessions 2025-2026' /* Hildy Angius */),
  ('18ececdf-87fb-4c66-a271-49b1af39f5a0', '2022-12-05', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints Carrillo Ventura, Juan: regular sessions 2023-2026' /* Juan Carrillo */),
  ('1a4c4904-49d0-4ca7-99a2-da830c3278e7', '2022-12-05', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints Schiavo, Pilar: regular sessions 2023-2026' /* Pilar Schiavo */),
  ('bfd30237-8d33-4720-a8f0-c6e6e5ada146', '2024-12-02', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints Harabedian, John: regular sessions 2025-2026' /* John Harabedian */),
  ('2e6a90a2-ccc3-4a83-918c-400f520d3a11', '2024-12-02', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints Rodriguez, Celeste: regular sessions 2025-2026' /* Celeste Rodriguez */),
  ('fdedc703-3ba9-4d4e-a932-69d954133fd5', '2024-12-02', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints Schultz, Nick: regular sessions 2025-2026' /* Nick Schultz */),
  ('03c89852-cac4-4be8-95af-78f8b3b7acf8', '2022-12-05', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints Gabriel, Jesse: regular sessions 2018-2026' /* Jesse Gabriel */),
  ('d33ee123-e900-4555-8b4e-d2d752a40b55', '2016-12-05', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints Rubio, Blanca E.: regular sessions 2017-2026' /* Blanca E. Rubio */),
  ('4c4c5010-24fc-4498-a442-4a207c632b03', '2022-02-22', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints Fong, Mike: regular sessions 2022-2026' /* Mike Fong */),
  ('c447d900-db93-42bb-b01b-d8afd0783127', '2022-12-05', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints Zbur, Rick Chavez: regular sessions 2023-2026' /* Rick Chavez Zbur */),
  ('d54e6a8d-8470-4e09-b112-494549fb3878', '2024-12-02', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints Caloza, Jessica M.: regular sessions 2025-2026' /* Jessica M. Caloza */),
  ('d9d97c43-f211-4bf6-af53-0b894c23745e', '2024-12-02', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints Rodriguez, Michelle: regular sessions 2025-2026' /* Michelle Rodriguez */),
  ('cb87a933-2630-4b91-95b7-a5869489c7dd', '2024-12-02', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints González, Mark: regular sessions 2025-2026' /* Mark Gonzalez */),
  ('e58eb749-5886-4141-89e3-9cfc467a046e', '2021-05-24', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints Bryan, Isaac G.: regular sessions 2021-2026' /* Isaac G. Bryan */),
  ('d34471bb-7550-4261-b572-03a192c8f2bc', '2022-12-05', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints Bryan, Isaac G.: regular sessions 2021-2026' /* Isaac G. Bryan */),
  ('1e5b2fd3-d176-4daf-ba08-e51a4d0ad99a', '2022-12-05', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints Calderon, Lisa: regular sessions 2021-2026' /* Lisa Calderon */),
  ('2fcbba23-bef0-46f3-84b9-2610287266ff', '2024-12-02', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints Elhawary, Sade: regular sessions 2025-2026' /* Sade Elhawary */),
  ('663312cf-668f-4ed0-910d-159d9c1d0c7f', '2022-12-05', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints McKinnor, Tina S.: regular sessions 2022-2026' /* Tina S. McKinnor */),
  ('d517ac99-1f24-4538-8792-8b1ea4f096fd', '2024-12-02', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints Solache, Jose Luis: regular sessions 2025-2026' /* Jose Luis Solache Jr. */),
  ('c896c1f9-06f4-4c67-9285-4cf8b0e81f37', '2022-12-05', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints Pacheco, Blanca: regular sessions 2023-2026' /* Blanca Pacheco */),
  ('434f34f0-b65a-490b-b646-56eda338cb19', '2022-12-05', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints Lowenthal, Josh: regular sessions 2023-2026' /* Josh Lowenthal */),
  ('6d82b312-f94a-47ae-8996-71da84ebef3b', '2022-12-05', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints Ortega, Liz: regular sessions 2023-2026' /* Liz Ortega */),
  ('565ccc70-8bd8-46cb-a92c-9bfab0cb6d27', '2024-12-02', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints Hadwick, Heather: regular sessions 2025-2026' /* Heather Hadwick */),
  ('a42b8755-39cd-455e-84e9-2f3c39389d56', '2024-12-02', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints Krell, Maggy: regular sessions 2025-2026' /* Maggy Krell */),
  ('dd6bfaa8-6a9e-4326-b9e3-389bcf947b33', '2021-09-07', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints Bonta, Mia: regular sessions 2021-2026' /* Mia Bonta */),
  ('ba90393f-7b2a-4c08-8d4e-d08c46657f77', '2022-12-05', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints Nguyen, Stephanie: regular sessions 2023-2026' /* Stephanie Nguyen */),
  ('97d4f450-2f80-4157-a7b8-96175951f5e9', '2018-12-03', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints Wicks, Buffy: regular sessions 2019-2026' /* Buffy Wicks */),
  ('8d72d8cb-4921-4a55-8519-4b925fdba19a', '2022-12-05', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints Wicks, Buffy: regular sessions 2019-2026' /* Buffy Wicks */),
  ('71f18533-5fcb-495f-b78e-f0963cf7703e', '2020-12-07', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints Lee, Alex: regular sessions 2021-2026' /* Alex Lee */),
  ('21e72a06-e5ba-452b-b373-2e2a40e33e27', '2022-12-05', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints Lee, Alex: regular sessions 2021-2026' /* Alex Lee */),
  ('7b2808fe-948a-489b-b26e-3037ace8010f', '2022-12-05', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints Patterson, Joe: regular sessions 2023-2026' /* Joe Patterson */),
  ('2d2f4245-fa25-49d9-a231-75309703270b', '2022-12-05', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints Pellerin, Gail: regular sessions 2023-2026' /* Gail Pellerin */),
  ('fb983867-b7e3-4e47-8579-9b4738793097', '2024-12-02', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints Rogers, Chris: regular sessions 2025-2026' /* Chris Rogers */),
  ('a06ce382-a7fd-4d5d-b998-1d37117724a0', '2025-09-08', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints Johnson, Natasha: regular sessions 2025-2026' /* Natasha Johnson */),
  ('a19e4a17-196e-4f0a-ac5a-01e1c18390d1', '2024-12-02', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints Sharp-Collins, LaShae: regular sessions 2025-2026' /* Dr. LaShae Sharp-Collins */),
  ('f5e36330-c33f-4921-83e0-1ee8ff85014d', '2022-12-05', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints Sanchez, Kate A.: regular sessions 2023-2026' /* Kate Sanchez */),
  ('35bfb8b6-bab5-470b-82d8-6c5dfc1a75a6', '2022-12-05', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints Petrie-Norris, Cottie: regular sessions 2019-2026' /* Cottie Petrie-Norris */),
  ('467123ea-de82-4229-9c07-974ad452537a', '2024-12-02', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints Garcia, Robert: regular sessions 2025-2026' /* Robert Garcia */),
  ('6f0a5a94-d863-4aeb-86c7-9086809463f3', '2022-12-05', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints Boerner (Horvath), Tasha: regular sessions 2019-2026' /* Tasha Boerner */),
  ('ab23dfbc-12d5-4fae-939b-42927c68713b', '2018-12-03', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints Ramos, James C.: regular sessions 2019-2026' /* James C. Ramos */),
  ('be8701f4-430f-4449-92fe-3effaf615538', '2022-12-05', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints Ramos, James C.: regular sessions 2019-2026' /* James C. Ramos */),
  ('2f075e64-fb41-4dc8-b2ed-c39711c318b7', '2024-12-02', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints DeMaio, Carl: regular sessions 2025-2026' /* Carl DeMaio */),
  ('be730958-a14a-47ba-a778-8cb108412e90', '2020-12-07', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints Ward, Christopher M.: regular sessions 2021-2026' /* Christopher M. Ward */),
  ('d28e51de-85b8-48dc-b94a-627273cd49c9', '2022-06-15', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints Alvarez, David A.: regular sessions 2022-2026' /* David A. Alvarez */),
  ('8188e1f0-ef6e-4d0f-80a7-ae113a78c643', '2022-12-05', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints Addis, Dawn: regular sessions 2023-2026' /* Dawn Addis */),
  ('0e432f46-33f5-4ccc-ad73-64bda2d989d0', '2022-12-05', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints Kalra, Ash: regular sessions 2017-2026' /* Ash Kalra */),
  ('04e2f990-4c01-4388-b5b7-9d95b22f00c5', '2020-12-07', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints Bennett, Steve: regular sessions 2021-2026' /* Steve Bennett */),
  ('007c57c9-1165-4211-9321-512995fe1a4d', '2022-12-05', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints Bennett, Steve: regular sessions 2021-2026' /* Steve Bennett */),
  ('7c3e6be5-d91a-49ea-92c9-95d6e488cce5', '2022-12-05', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints Alanis, Juan: regular sessions 2007, 2023-2026' /* Juan Alanis */),
  ('c2c4d8bb-0b89-4708-9ea6-9a3e7224ea6e', '2022-12-05', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints Chen, Phillip: regular sessions 2017-2026' /* Phillip Chen */),
  ('96f7f8c0-8c7b-42bd-a6f0-4076eaa7afc1', '2024-12-02', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints Ávila Farías, Anamarie: regular sessions 2025-2026' /* Anamarie Avila Farias */),
  ('a34c4d07-ab00-44c0-adb7-effd69f7ffa2', '2022-12-05', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints Flora, Heath: regular sessions 2017-2026' /* Heath Flora */),
  ('e21833c3-9f25-40c1-8aaa-60b6dd64e55e', '2016-12-05', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints Aguiar-Curry, Cecilia M.: regular sessions 2017-2026' /* Cecilia M. Aguiar-Curry */),
  ('b0fe2610-db61-4ae7-857c-84beda13d66e', '2024-12-02', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints Patel, Darshana R.: regular sessions 2025-2026' /* Dr. Darshana R. Patel */),
  ('d377ec92-4c16-42cc-a198-28eab97f8a04', '2022-12-05', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints Hart, Gregg: regular sessions 2023-2026' /* Gregg Hart */),
  ('ac454fc6-1012-4dd1-8d5f-12ae68d2366d', '2022-12-05', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints Jackson, Corey A.: regular sessions 2023-2026' /* Dr. Corey A. Jackson */),
  ('c44b2040-963e-4ba2-a853-71747b3ea57b', '2022-05-03', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints Haney, Matt: regular sessions 2022-2026' /* Matt Haney */),
  ('da55a86f-9889-4de8-b2d7-d4dc445c7c1f', '2024-12-02', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints Tangipa, David J.: regular sessions 2025-2026' /* David J. Tangipa */),
  ('2babf071-5b61-4eb1-8ba1-4ab73656077b', '2022-04-06', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints Wilson, Lori D.: regular sessions 2022-2026' /* Lori D. Wilson */),
  ('e0489eda-4b09-42ae-bc93-f64601e1517a', '2024-12-02', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints Ransom, Rhodesia: regular sessions 2025-2026' /* Rhodesia Ransom */),
  ('541f16b8-2286-4f32-8e44-799bc93788aa', '2018-12-03', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints Bauer-Kahan, Rebecca: regular sessions 2019-2026' /* Rebecca Bauer-Kahan */),
  ('39054064-dde2-45bf-b91f-bd283380633c', '2024-12-02', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints Stefani, Catherine: regular sessions 2025-2026' /* Catherine Stefani */),
  ('8a251b01-195c-4f5b-888b-ea812a08616d', '2022-12-05', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints Papan, Diane: regular sessions 2023-2026' /* Diane Papan */),
  ('2c18fbc1-943a-43bd-987e-34c4c858a04c', '2022-12-05', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints Berman, Marc: regular sessions 2017-2026' /* Marc Berman */),
  ('adfde5bf-3029-442b-a5e6-394dd1f78858', '2024-12-02', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints Ahrens, Patrick: regular sessions 2025-2026' /* Patrick J. Ahrens */),
  ('bfcec259-09fc-4f08-bb31-0a71eae3e713', '2018-12-03', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints Rivas, Robert: regular sessions 2019-2026' /* Robert Rivas */),
  ('1ee052ff-2023-491c-8eb3-36cd073f9fc3', '2022-12-05', 'https://secretary.senate.ca.gov/system/files/2026-02/assembly_service_and_officers_1849_2026.pdf prints Rivas, Robert: regular sessions 2019-2026' /* Robert Rivas */),
  ('1600a5e3-4f20-4d31-a3c9-16968f50c147', '2022-12-05', 'https://secretary.senate.ca.gov/system/files/2024-09/senators-and-officers-1849_2024.pdf prints Menjivar, Caroline: regular sessions 2023-2024' /* Caroline Menjivar */),
  ('f0e6a229-f581-4077-a81b-7319d1b40264', '2018-12-03', 'https://secretary.senate.ca.gov/system/files/2024-09/senators-and-officers-1849_2024.pdf prints Rubio, Susan: regular sessions 2019-2024' /* Susan Rubio */),
  ('036415c4-e144-4e02-b1d2-09e1747f2151', '2016-12-05', 'https://secretary.senate.ca.gov/system/files/2024-09/senators-and-officers-1849_2024.pdf prints Stern, Henry I.: regular sessions 2017-2024' /* Henry Stern */),
  ('767a9b16-b400-4ede-b594-971d113ea83c', '2022-12-05', 'https://secretary.senate.ca.gov/system/files/2024-09/senators-and-officers-1849_2024.pdf prints Smallwood-Cuevas, Lola D: regular sessions 2023-2024' /* Lola Smallwood-Cuevas */),
  ('7e1f6bd0-dc89-4297-8784-2167aae32af4', '2018-12-03', 'https://secretary.senate.ca.gov/system/files/2024-09/senators-and-officers-1849_2024.pdf prints Archuleta, Bob J.: regular sessions 2019-2024' /* Bob Archuleta */),
  ('67bb06ed-4328-4706-8cd1-05e378153fef', '2022-12-05', 'https://secretary.senate.ca.gov/system/files/2024-09/senators-and-officers-1849_2024.pdf prints Archuleta, Bob J.: regular sessions 2019-2024' /* Bob Archuleta */),
  ('3138f5a0-a7fd-4abd-b9b7-c34958b7c819', '2019-06-12', 'https://secretary.senate.ca.gov/system/files/2024-09/senators-and-officers-1849_2024.pdf prints Gonzalez, Lena A.: regular sessions 2019-2024' /* Lena Gonzalez */),
  ('5e3c1da2-37b7-45ca-b12e-a38126bd415f', '2022-12-05', 'https://secretary.senate.ca.gov/system/files/2024-09/senators-and-officers-1849_2024.pdf prints Niello, Roger W.: regular sessions 2023-2024' /* Roger Niello */),
  ('a2544e93-2f08-46ba-840c-c46abc35ffe7', '2022-12-05', 'https://secretary.senate.ca.gov/system/files/2024-09/senators-and-officers-1849_2024.pdf prints Ashby, Angelique V.: regular sessions 2023-2024' /* Angelique Ashby */),
  ('66de60d5-d44e-417f-ac06-299be08a7748', '2016-12-05', 'https://secretary.senate.ca.gov/system/files/2024-09/senators-and-officers-1849_2024.pdf prints Wiener, Scott D.: regular sessions 2017-2024' /* Scott Wiener */),
  ('f09f3809-797f-4223-82f8-17f3a7ddeeae', '2020-12-07', 'https://secretary.senate.ca.gov/system/files/2024-09/senators-and-officers-1849_2024.pdf prints Becker, Josh: regular sessions 2021-2024' /* Josh Becker */),
  ('3b90b7d8-bcb5-4c01-bfa9-d4cc9d15abbd', '2020-12-07', 'https://secretary.senate.ca.gov/system/files/2024-09/senators-and-officers-1849_2024.pdf prints Cortese, Dave: regular sessions 2021-2024' /* Dave Cortese */),
  ('b14b3430-1bf3-4ee4-9814-8cf2d8e12571', '2018-12-03', 'https://secretary.senate.ca.gov/system/files/2024-09/senators-and-officers-1849_2024.pdf prints Hurtado, Melissa: regular sessions 2019-2024' /* Melissa Hurtado */),
  ('5af7abd3-0a55-4cd5-9d8e-6baa83c6e11d', '2022-12-05', 'https://secretary.senate.ca.gov/system/files/2024-09/senators-and-officers-1849_2024.pdf prints Hurtado, Melissa: regular sessions 2019-2024' /* Melissa Hurtado */),
  ('a9f19d84-b0cd-4f11-89a5-298bfc028976', '2020-12-07', 'https://secretary.senate.ca.gov/system/files/2024-09/senators-and-officers-1849_2024.pdf prints Laird, John: regular sessions 2021-2024' /* John Laird */),
  ('8aa77f1b-8024-4c26-a39a-91b57f36f45f', '2022-12-05', 'https://secretary.senate.ca.gov/system/files/2024-09/senators-and-officers-1849_2024.pdf prints Padilla, Stephen C.: regular sessions 2023-2024' /* Steve Padilla */),
  ('42d3da64-beb2-4ec3-8291-73e706933eea', '2020-12-07', 'https://secretary.senate.ca.gov/system/files/2024-09/senators-and-officers-1849_2024.pdf prints Ochoa Bogh, Rosilicie: regular sessions 2021-2024' /* Rosilicie Ochoa Bogh */),
  ('6eafbc43-badf-4496-b339-d46fb4f7bf9c', '2024-12-02', 'https://secretary.senate.ca.gov/system/files/2024-09/senators-and-officers-1849_2024.pdf prints Ochoa Bogh, Rosilicie: regular sessions 2021-2024' /* Rosilicie Ochoa Bogh */),
  ('c64cf8b6-cf6e-47a6-ac42-9b4058c6421f', '2020-12-07', 'https://secretary.senate.ca.gov/system/files/2024-09/senators-and-officers-1849_2024.pdf prints Limón, Monique: regular sessions 2021-2024' /* Monique Limón */),
  ('41edcdae-2e33-4785-80df-47f0605864a7', '2024-12-02', 'https://secretary.senate.ca.gov/system/files/2024-09/senators-and-officers-1849_2024.pdf prints Limón, Monique: regular sessions 2021-2024' /* Monique Limón */),
  ('16236cb8-40e1-473f-a74a-ab6914e4712d', '2022-12-05', 'https://secretary.senate.ca.gov/system/files/2024-09/senators-and-officers-1849_2024.pdf prints Seyarto, Kelly: regular sessions 2023-2024' /* Kelly Seyarto */),
  ('341c18ac-21aa-477e-ac8c-4a61ecfeac96', '2022-12-05', 'https://secretary.senate.ca.gov/system/files/2024-09/senators-and-officers-1849_2024.pdf prints Blakespear, Catherine: regular sessions 2023-2024' /* Catherine S. Blakespear */),
  ('79345d4c-8f33-4b74-92e0-6534312fdcb8', '2012-11-07', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id b39f98be-1547-4e64-b27e-c01ebf54b13e) prints: HOUSE, 2013-25 (Monroe, MORGAN)' /* Peggy Mayfield */),
  ('02a6a0f4-42f4-42d3-90cb-d51aeb2c86b3', '2016-11-09', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id e39a0239-2335-43c4-9588-75f058252558) prints: HOUSE, 2017-25 (Brown, Jackson, Johnson, LAWRENCE, Monroe)' /* Chris D May */),
  ('c9163d34-86e0-48a8-972d-95156943fed8', '1992-11-04', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id fc905dad-5b72-471f-915a-fd81b6a722b6) prints: HOUSE, 1993-2025 (MARION)' /* Gregory W Porter */),
  ('0662562c-d07a-4f5e-9a5c-c7569608252e', '2012-11-07', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 077c1ec6-9c97-403e-aa19-09329c8374a6) prints: HOUSE, 2013-25 (MARION)' /* Justin Moed */),
  ('22db94ed-3529-4af0-98ce-bd37de7330a3', '2012-11-07', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id aaab21ab-73d9-4e52-ae6d-386c05d73f24) prints: HOUSE, 2013-25 (MARION)' /* Robin Shackleford */),
  ('42ec8f11-1a5a-4f25-8c22-028ffb9098eb', '1991-06-07', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id ead788ce-ad26-47b3-aaf3-aa5d695e3cf9) prints: HOUSE, 1991-2025 (elected by caucus to complete the term of Joseph Summers, who died in office, 1991) (MARION). (Daughter of Joseph Summers.) Democrat' /* Vanessa J Summers */),
  ('99f91bd8-90a8-4e99-9f26-e4df40d7caed', '2016-11-09', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id fd6f42d5-a394-410c-89ab-fa3f019d647d) prints: HOUSE, 2017-25 (LAKE). (Son of Earl Harris, Sr., and Donna Harris.) Democrat. Indiana University-Purdue University Indianapolis, B.A.; Ball State Univ' /* Earl Harris */),
  ('e73df1b0-0864-445f-becc-e7c67ec96e99', '2022-11-09', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id c9c80eb1-039d-45ff-824f-3acf9cecb1a6) prints: HOUSE, 2023-25 (Bartholomew, Decatur, Jennings, Shelby)' /* Jennifer Meltzer */),
  ('03ce0708-b655-4937-bbce-31f786d092e2', '2024-11-06', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 1de62dd2-6241-4496-91ee-87bb4907250d) prints: years 2025-2027' /* Tony Isa */),
  ('3e308f0f-c6d5-4d47-9ef0-dace7842bbab', '2018-11-07', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 336eea01-d4d4-4735-ac49-62c6fe13fcda) prints: HOUSE, 2019-25 (Clay, Morgan, Owen, Parke, PUTNAM). (Son of James Baird.) Republican. Greencastle High School; Purdue University, B.A., E.M.B.A. Chi' /* Beau Baird */),
  ('c41c2d22-5f2f-4372-a2b5-288551abf1b8', '2018-11-07', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 663dae5a-fc96-4572-ae0a-be981c41f67e) prints: HOUSE, 2019-25 (GIBSON, Knox, Pike, Posey, Vanderburgh)' /* Matt Hostettler */),
  ('d5769c2d-c821-4183-a3cf-14e23ee23efe', '2014-11-05', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id fedefd0a-2b21-4fa4-99ca-722116291bdb) prints: HOUSE, 2015-25 (ELKHART)' /* Doug Miller */),
  ('bf40a495-0725-4a3a-9f71-ac3e9fed70a9', '2024-11-06', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 29ef589c-a7d1-4cc8-b9b9-f0c94d89cdba) prints: years 2025-2027' /* Garrett Bascom */),
  ('496f79f9-afb2-4757-ba21-51b2d4c272e5', '2008-11-04', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 3714ab79-72c9-4491-ba98-feb3f138c85f) prints: HOUSE, 2009-25 (MARION)' /* Cherrish Pryor */),
  ('125fb42d-eb0d-4bab-b6da-4d0158441395', '2022-11-09', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 18f1e831-f13d-4721-b2d4-9ca70170aee9) prints: HOUSE, 2023-25 (Allen)' /* Kyle Miller */),
  ('54f98788-2b5c-4a70-a31a-a4da6f4588ca', '2022-11-09', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 770530ff-7fdc-46a9-b533-25150bc7799d) prints: HOUSE, 2023-25 (Boone, Clinton, Montgomery, Tippecanoe)' /* Mark Genda */),
  ('ebf669d7-87dd-4b1e-857c-7d94950e5d06', '2020-11-04', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 49c2ed1a-a39b-4ac6-8f65-35eb11000492) prints: HOUSE, 2013-18, 2021-25 (LAKE)' /* Harold Slager */),
  ('3bd21196-f6b5-4e08-b076-53d6717e7a70', '2016-11-09', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 7a302e00-8d55-45c7-a379-4b27b82d055c) prints: HOUSE, 2017-25 (ALLEN)' /* Dave Heine */),
  ('b070ffae-7084-4944-a5cf-67d4b9be2d06', '2021-03-30', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id cc95891d-98ca-45eb-acc7-8c5310b7bfcd) prints: HOUSE, 2021-25 (elected by caucus on March 29, 2021 to fill the vacancy created by Holli Sullivan''s appointment as secretary of state) (Vanderburgh, W' /* Timothy O'brien */),
  ('97abdf5c-3814-4e1c-8146-8fb2f3b1501b', '2020-11-04', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 48942319-1fae-4882-ab25-a330e8d99361) prints: HOUSE, 2021-25 (ST. JOSEPH)' /* Jake Teshka */),
  ('a19db1cb-f543-4275-8f66-c3f24972c583', '1998-11-04', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 9e1e76e8-b1e7-44fb-b7a5-2b146051e8ef) prints: HOUSE, 1999-2025 (Boone, HENDRICKS)' /* Jeffrey Thompson */),
  ('6f6cff39-6693-4e12-8489-cd418c3961e4', '2008-05-28', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 8c4a6e0b-185e-4f64-b5db-b19a57568380) prints: HOUSE, 2008 (selected to replace James Buck, who resigned to fill a Senate vacancy, but was not put on the ballot for reelection), 2011-25 (Carroll, C' /* Heath VanNatter */),
  ('9199183e-2c60-4815-a663-466e3f62df9c', '2010-11-03', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 8c4a6e0b-185e-4f64-b5db-b19a57568380) prints: HOUSE, 2008 (selected to replace James Buck, who resigned to fill a Senate vacancy, but was not put on the ballot for reelection), 2011-25 (Carroll, C' /* Heath VanNatter */),
  ('626485b5-5c8e-4b64-972f-521be3511fe8', '2022-11-09', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id e5ce0359-777a-419c-b03f-5c8ac8eff9c5) prints: HOUSE, 2023-25 (Jasper, Pulaski, Starke, White)' /* Kendell Culp */),
  ('6f7a4b11-ce6a-490b-8639-19c1143e1096', '2010-11-03', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 54b166ee-9e5c-4cd0-856c-94a978a9252a) prints: HOUSE, 2011-25 (St. Joseph, ELKHART)' /* Timothy Wesco */),
  ('96ef007d-5778-4922-9a85-7ca42167910a', '2018-11-07', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id d7509514-d42e-4bca-9c86-f61225ea780f) prints: HOUSE, 2019-25 (Clay, VIGO)' /* Tonya Pfaff */),
  ('eb98eb20-b79e-4624-9e6a-8a7d2a10e506', '2020-11-04', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 6447e5e7-729b-4c8e-9f49-73acceee59cf) prints: HOUSE, 2021-25 (Delaware, Madison)' /* Elizabeth Rowray */),
  ('1c25524a-b54e-477f-aa3d-19d26b228cc3', '2012-11-07', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id af02469e-da34-41d7-9628-9f783bd136a4) prints: HOUSE, 2013-25 (Allen, DEKALB, Steuben)' /* Ben Smaltz */),
  ('6fb81b85-2507-4bae-beed-3dd53878da46', '2020-11-04', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 0b362ecd-27a3-4b5d-bdbe-2c1d0fb4ab6f) prints: HOUSE, 2021-25 (MARION)' /* Renee Pack */),
  ('ade5b013-ecfe-42bc-ac4e-b3066b6dc147', '2025-01-16', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 269b1fb7-381c-4770-93df-fd24be12fc27) prints: years 2025-2027' /* Tim Yocum */),
  ('011ae2fd-74c2-4d45-95d4-63c52eaf2f8c', '2020-11-04', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 6b46476e-7b94-4adb-93dc-08ef1f8bcc8f) prints: HOUSE, 2021-25 (LAKE)' /* Mike Andrade */),
  ('2c7a4585-7a96-4906-80bf-0a0ccc1c3e73', '2018-11-07', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 308900bc-b24d-4359-8b1b-0b717a4a5f47) prints: HOUSE, 2019-25 (TIPPECANOE)' /* Chris Campbell */),
  ('b47ffdc4-a289-44ff-97d5-7f710fb91c98', '2008-11-05', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 463b83f2-a33c-4533-baaf-bd3a189a8bb9) prints: HOUSE, 2009-25 (Allen, ADAMS, Wells)' /* Matt Lehman */),
  ('5563543d-3e7b-495c-bf0d-744680d116bc', '2018-11-07', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 70b297bd-39f8-4f08-8bdc-053ca4b5f845) prints: HOUSE, 2019-25 (LAKE)' /* Carolyn Jackson */),
  ('4d93fccd-7f8a-4762-a6bd-cddeb6ff85f0', '2022-11-09', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 33eaef9b-3a6d-484f-8a6b-b2af07f9e8f3) prints: HOUSE, 2023-25 (Decatur, Fayette, Franklin, Ripley, Rush, Union)' /* Lindsay Patterson */),
  ('f9a4b413-6211-42e4-92ab-a929d472f82e', '2016-11-09', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id ae7f68ea-75cd-4c75-a1be-ad2d767d53c6) prints: HOUSE, 2017-25 (Fulton, MARSHALL)' /* Jack Jordan */),
  ('8de50808-1006-484d-bb37-b6abac28d1b9', '2024-11-06', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id b626f0c7-c71f-49e1-b51b-af17cb690273) prints: years 2025-2027' /* Matt Commons */),
  ('a91ef18f-35ce-432c-abbf-1a74791147be', '2016-11-09', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 5e971543-ff15-4bc7-b929-46feed67ce26) prints: HOUSE, 2017-25 (MARION)' /* Carey Hamilton */),
  ('d10d1c6d-83b2-4f27-94c9-e921a83199d0', '2022-11-09', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 0d2ad770-005f-481f-9f76-e82ce9412c51) prints: HOUSE, 2023-25 (Hamilton, Marion)' /* Victoria Garcia Wilburn */),
  ('02685d5a-39d1-4122-bec4-77914e906576', '2020-11-04', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id f1abad2c-a839-49c0-925b-d31f683164ec) prints: HOUSE, 2021-25 (Clark, Jackson, Jefferson, Jennings, Scott)' /* Zach Payne */),
  ('cbd64fbb-f851-423e-b56c-7017440e6191', '2007-12-17', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id ce0876a2-5381-4a67-8149-9baa68c9604a) prints: HOUSE, 2007-25 (filled the vacancy created by the resignation of Mae Dickinson) (MARION)' /* John Bartlett */),
  ('4ebea50d-1c3c-4174-b58b-160dcc605935', '2017-11-16', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 50ce6f19-0c8b-4f32-9f56-7d51ef4bb9ae) prints: HOUSE, 2017-25 (elected by caucus to complete the term of Lloyd Arnold, who resigned) (CRAWFORD, Dubois, Orange, Perry, Spencer)' /* Steve Bartels */),
  ('73129d06-87e2-4721-9177-15e2a3da9520', '2024-06-04', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 19591517-9ca1-4481-8b79-a06d1804640b) prints: years 2024-2027' /* Wendy Dant Chesser */),
  ('701f5215-52b6-4f0b-a3bc-49ded8ffc2f4', '2012-11-07', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 58675155-7f4b-4d34-bc2e-69b83c9442e9) prints: HOUSE, 2013-25 (ALLEN)' /* Martin Carbaugh */),
  ('91ce478b-3e31-464a-97d5-4e28b1e222d6', '2018-05-02', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id a98b8546-7fb5-47f9-8cf5-5f3e429c3aaf) prints: HOUSE, 2018-25 (elected by caucus to complete the term of David Ober, who resigned) (Allen, Elkhart, LaGrange, NOBLE, Whitley)' /* David Abbott */),
  ('e4503ce8-d42c-4e60-8a7c-9daf5085fc1b', '2022-11-09', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id a98b8546-7fb5-47f9-8cf5-5f3e429c3aaf) prints: HOUSE, 2018-25 (elected by caucus to complete the term of David Ober, who resigned) (Allen, Elkhart, LaGrange, NOBLE, Whitley)' /* David Abbott */),
  ('5c97a617-21d8-4c76-a7de-5646a9211ccb', '2022-11-09', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 0c71d952-091d-43df-9dd3-4b3c482eaeda) prints: HOUSE, 2023-25 (Henry, Rush, Hancock, Shelby)' /* Cory Criswell */),
  ('52ac3a46-a181-4a8a-9261-fed97e2cf6b4', '2002-11-06', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 1bfc630f-add6-4bf8-a0f5-823120be8615) prints: HOUSE, 2003-25 (LaPorte, ST. JOSEPH). (Son of Michael Dvorak.) Democrat. University of Notre Dame, B.A.; Indiana University McKinney School of Law, J.' /* Ryan Dvorak */),
  ('9ddf9b66-f0d5-4642-934b-599c43f2d8f3', '2024-11-06', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 7d5d58a1-fd6e-466a-9337-04f9a0604d7e) prints: years 2025-2027' /* Ethan Lawson */),
  ('233db5c9-1a8a-41a0-bb90-92b175eb6441', '2022-11-09', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 8afc5341-dfed-4767-a2f1-6a7be178ad49) prints: HOUSE, 2023-25 (Johnson, Shelby)' /* Robb Greene */),
  ('899cfa4a-f6ed-49b0-8731-50f20cc27821', '2020-11-04', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 349d6a56-db94-40f6-8793-efec0b5d6fdb) prints: HOUSE, 2021-25 (Pike, Spencer, Warrick)' /* Cindy Ledbetter */),
  ('4a7f6ecc-c033-4fa9-b741-24963dbb1286', '2010-11-03', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id d4f539c9-0927-42d0-b37b-9e353f157370) prints: HOUSE, 2011-25 (Posey, VANDERBURGH)' /* Wendy Mcnamara */),
  ('8b10360b-fd3d-48ad-accd-01e30da0a549', '2020-11-04', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id d023c18f-50ed-457a-a5cd-004613208ef6) prints: HOUSE, 2021-25 (MARION)' /* Mitch Gore */),
  ('1f692fe0-14e0-472e-b891-c67475b92610', '2024-11-06', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id b63774a8-88d9-4777-b5c1-4556eabc01e5) prints: years 2025-2027' /* Alaina Shonkwiler */),
  ('c8492a9e-ca75-4519-abae-e38b00cc3bf8', '2006-11-08', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 4bef0a4c-8483-497c-ba5c-5582adc95131) prints: HOUSE, 2007-25 (House Minority Leader, 2019-20) (ALLEN)' /* Philip Giaquinta */),
  ('ba373777-d15f-4f6d-bdb6-3b1c0b9241a9', '2020-11-04', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 8a8f08b2-9785-401d-8daf-eaae52f71171) prints: HOUSE, 2021-25 (Grant, Kosciusko, Miami, Wabash)' /* Craig Snow */),
  ('d34e51dc-e88d-493c-a1ea-f4d6326e8a92', '2020-11-04', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 8a8f08b2-9785-401d-8daf-eaae52f71171) prints: HOUSE, 2021-25 (Grant, Kosciusko, Miami, Wabash)' /* Craig Snow */),
  ('e6e29e92-57c0-4da0-8304-144acef8c51b', '2022-11-09', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 8a8f08b2-9785-401d-8daf-eaae52f71171) prints: HOUSE, 2021-25 (Grant, Kosciusko, Miami, Wabash)' /* Craig Snow */),
  ('d5c39f75-35f6-4496-853a-4a4c3cb52276', '2024-11-06', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 966b59b9-0870-4fc1-b6ba-c3fcfd120569) prints: years 2025-2027' /* Alex Burton */),
  ('177db6f2-d9d3-4dfb-ba09-aa5e268aeaae', '2020-12-21', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 90dd2648-ab89-42bc-ac25-90293ae0424a) prints: HOUSE, 2020-25 (elected by caucus December 15, 2020, to fill the vacancy created by the resignation of Christy Stutzman) (ELKHART)' /* Joanna King */),
  ('3671baf3-010f-4c7b-9694-2ba8c4ecf4b8', '1990-02-11', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 518bc2a1-c33d-40e6-9a09-236168902869) prints: HOUSE, 1990-2025 (elected by caucus February 11, 1990, to fill the vacancy created when Earline Rogers assumed a seat in the Senate) (LAKE)' /* Vernon Smith */),
  ('b5f41d86-2527-44d6-b1a4-c15ab237a8a4', '2025-10-22', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 945de625-04e3-4bc8-9f75-2eab5a6254ca) prints: years 2025-2026' /* Randy Novak */),
  ('bc7768e2-f5fd-4849-b2f1-d50a86ac6f43', '2022-11-09', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id feaeaf48-e17b-470a-b47c-40003221f0a7) prints: HOUSE, 2023-25 (Huntington, Miami, Wabash, Wells)' /* Lorissa Sweet */),
  ('045ca909-de86-4b02-bdc2-ddcd8d5f0dd1', '2018-11-07', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 352d6683-e959-4407-91a2-49ec1e89eeb4) prints: HOUSE, 2019-25 (LAKE, Porter)' /* Ragen Hatcher */),
  ('f4066edf-7307-468b-93ea-c9de5a769752', '2020-11-04', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 217191da-b3de-4dd1-ba88-499000ac6e9f) prints: HOUSE, 2021-25 (ST. JOSEPH)' /* Maureen Bauer */),
  ('6ef6de71-6ebf-4a19-abb9-866c0f1f8a9b', '2018-11-07', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 6b9c972b-ed35-4f57-bc45-e690a80f84f4) prints: HOUSE, 2019-25 (Cass, Elkhart, Fulton, Kosciusko, Marshall, MIAMI)' /* Ethan Manning */),
  ('e2539848-cc82-4562-8bd5-d5b31fa8b55e', '2008-11-05', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 12738792-e059-46de-b629-dc785bfaf8f8) prints: HOUSE, 2009-25 (Hamilton, MARION)' /* Edward Delaney */),
  ('dde03e36-52e8-4e9f-b5c6-40983ddb27a8', '2008-11-05', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id bd5deb99-0308-4cd9-938f-0753ae9cdd8e) prints: SENATE, 2009-25 (MARION)' /* Greg Taylor */),
  ('95810607-2f87-4cc3-a056-0e083f167141', '2012-11-07', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id ecb7d95d-f8de-488f-ac80-41d1a9ff6a67) prints: SENATE, 2013-25 (President Pro Tempore, 2019-20) (Johnson, MORGAN, Owen, Putnam). (Son of Richard Bray.) Republican. Indiana University, B.A.; Valpara' /* Rodric D Bray */),
  ('1d434512-c067-40f1-a8c4-2421a4a41798', '2020-11-04', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 04467c40-2073-4728-9b68-5801e512cc0d) prints: SENATE, 2021-25 (MONROE)' /* Shelli Yoder */),
  ('f3ee38ab-5bbf-454e-9c2e-efaba18879bc', '2016-11-09', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 9549e214-8908-4f36-85b4-da80f8c17a89) prints: HOUSE, 2003-16 (Brown, Jackson, Johnson, LAWRENCE, Monroe); SENATE, 2017-25 (Bartholomew, Brown, Jackson, LAWRENCE, Monroe)' /* Eric A Koch */),
  ('f2dc8f66-5023-4afd-b4a7-481b70a40b75', '2016-11-09', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 0a1f2887-6629-4466-8f72-e0670ab70224) prints: SENATE, 2017-25 (ELKHART, Kosciusko)' /* Blake Doriot */),
  ('f6672840-e4c2-4df6-8a57-1a505f885256', '1988-11-09', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id c645c51a-3d2f-4735-b6d3-ca296d56ac59) prints: SENATE, 1989-96, 2009-25 (Decatur, Fayette, FRANKLIN, Henry, Ripley, Rush, Shelby)' /* Jean Leising */),
  ('49743088-55bf-4f27-931f-50cbcefc3386', '2008-11-05', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id c645c51a-3d2f-4735-b6d3-ca296d56ac59) prints: SENATE, 1989-96, 2009-25 (Decatur, Fayette, FRANKLIN, Henry, Ripley, Rush, Shelby)' /* Jean Leising */),
  ('36ad1bdc-5cc2-4a74-90f0-543f3a5beed6', '2016-11-08', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id a02c5f1b-89fd-42e2-9677-acf2876d43ac) prints: HOUSE, 2007-16 (ST. JOSEPH); SENATE, 2017-25 (ST. JOSEPH)' /* David Niezgodski */),
  ('ebdd32a6-627e-4df4-b743-62908bb63bbe', '2022-11-09', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 729603ab-14e2-45d0-88bb-609ca64cea7b) prints: SENATE, 2023-25 (Delaware, Randolph)' /* Scott Alexander */),
  ('0ba36635-830c-4f13-a496-c5376a6e2f40', '2005-09-26', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 40e8f8dc-a837-4f41-b95f-e2a8f9cd80e5) prints: HOUSE, 1981-82 (elected by caucus September 22, 1981, to complete the term of Gregory Server, who resigned to fill a vacancy in the Senate) (VANDERBUR' /* Vaneta Becker */),
  ('9fd32e73-df7a-4271-bb3a-0bf62a7ffea9', '2022-11-09', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 8a3b0313-fa40-4d78-b392-5c111ae40792) prints: SENATE, 2023-25 (Allen, Dekalb)' /* Tyler Johnson */),
  ('d8b9adeb-de44-46ad-93b2-62aa819cb3c6', '2012-11-07', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 811df607-ebd9-4318-93d0-1b715375e8cd) prints: SENATE, 2013-25 (HANCOCK, Marion, Shelby)' /* Michael Crider */),
  ('a6da89bb-73f5-4199-9d54-5a55d0a3ad60', '2018-11-07', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 47639b20-71ac-4508-a3cf-5f2095028a03) prints: SENATE, 2019-25 (Delaware, Henry, MADISON)' /* Mike Gaskill */),
  ('99448d69-c2b5-4eb7-9852-44e55ed3b76e', '2018-11-07', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 47639b20-71ac-4508-a3cf-5f2095028a03) prints: SENATE, 2019-25 (Delaware, Henry, MADISON)' /* Mike Gaskill */),
  ('eb83ebce-6fa8-4e9d-a782-3eb3ac0941b6', '2022-11-09', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 47639b20-71ac-4508-a3cf-5f2095028a03) prints: SENATE, 2019-25 (Delaware, Henry, MADISON)' /* Mike Gaskill */),
  ('a6170021-c79d-4572-9f9c-614991726dbd', '2019-09-17', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id a170852f-a594-4a1e-9510-bdba04543e75) prints: years 2019-2027' /* Stacey Donato */),
  ('418b3a05-589d-4295-88e0-df5b54d29916', '2000-11-08', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 723a4853-9822-4453-b560-9af8be11bb8b) prints: HOUSE, 1987-2000; SENATE, 2001-25 (Hendricks, Johnson, MARION, Morgan)' /* Michael Young */),
  ('5865dd25-bbf9-4c77-80bb-1f5420c55b60', '2022-07-28', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 723a4853-9822-4453-b560-9af8be11bb8b) prints: HOUSE, 1987-2000; SENATE, 2001-25 (Hendricks, Johnson, MARION, Morgan)' /* Michael Young */),
  ('9cf59857-863c-4629-a695-b802fb1cb1e8', '2022-11-09', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 04abd376-95d2-438b-95b9-5ab8e6041524) prints: SENATE, 2023-25 (Fountain, Parke, Vermillion, Warren, Montgomery, Tippecanoe)' /* Spencer Deery */),
  ('3e5fe8ed-dda1-4574-905e-3cc4c6b5c2ce', '2018-11-07', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 4297e34c-5cb3-42ca-82c1-9fd71e0c1fdc) prints: SENATE, 2019-25 (Clark, Jackson, Jefferson, SCOTT, Switzerland)' /* Chris Garten */),
  ('12e6bdc9-83bf-4b43-9148-12649ba58077', '2021-11-16', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id bbfc9953-4879-494a-99a9-3c5fe1081503) prints: SENATE, 2021-25 (LaPorte, PORTER). (Elected by caucus to fill the vacancy created by the resignation of Karen Tallian, 2021.) Democrat. Indiana Univer' /* Rodney Pol */),
  ('cd2d8b15-2334-4de9-a6ac-d54da5de69cc', '2024-11-06', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 322795e8-0691-45e6-8c28-11b982b46062) prints: years 2025-2027' /* Brett Clark */),
  ('ae08105c-7d04-4e0c-83df-9509ea12df7d', '2023-11-01', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 8ede1934-7f09-4295-b585-aff308290ea9) prints: Senate (2024-25) (elected by caucus to replace Jon Ford, after his resignation). (Clay, Sullivan, Vigo)' /* Greg Goode */),
  ('b23df8ee-5c03-41d1-b8a8-10c00fd8a149', '2014-11-05', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 6b0c6995-34ac-451d-af25-b20524e317ff) prints: SENATE, 2015-25 (Dearborn, Fayette, Franklin, Randolph, Union, WAYNE)' /* Jeff Raatz */),
  ('98115a0e-9b19-4b90-98a2-21713f39da1a', '2023-11-01', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 45d6d852-0ffc-474f-9bae-d036a1605658) prints: Senate (2024-25) (Elected by caucus to replace Jack Sandlin after his passing). (Johnson, Marion)' /* Cyndi Carrasco */),
  ('4073b08c-9b1e-44e0-bf19-000d4d4897f7', '2010-11-03', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id a5300f7d-77fe-4e32-b746-2d535d3f5c60) prints: SENATE, 2011-25 (Gibson, Posey, VANDERBURGH)' /* James Tomes */),
  ('d836921c-6a59-46fd-81a3-2dd412409892', '2004-11-03', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id c2706380-9693-46ee-b2fc-26d183c29512) prints: SENATE, 2005-25 (Elkhart, Kosciusko, MARSHALL, St. Joseph). (Son of Gregory E. Mishler.) Republican. University of Southern California, B.S.; Worsham' /* Ryan Mishler */),
  ('0f44218e-276f-473c-a61e-04c09fccfff4', '2010-12-16', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 9f3feb14-00a1-461a-972b-ccc5dd8ca203) prints: SENATE, 2011-25 (Dekalb, LAGRANGE, Noble, Steuben)' /* Susan Glick */),
  ('c7bc60ce-01f5-4967-b3f9-d4748d1972a7', '2020-11-04', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id d57e5848-4a3a-4130-9ba9-09f467d98b5e) prints: SENATE, 2021-25 (HAMILTON)' /* Scott Baldwin */),
  ('e4e7755e-9200-44d7-8a5c-35ecba2d4719', '2022-02-14', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id b280b130-9b71-4510-979e-da8fb540eb4e) prints: SENATE, 2022-25. (Crawford, Dubois, Harrison, Orange, Perry, WASHINGTON)' /* Gary Byrne */),
  ('0f9efd29-a4a3-49c2-95b5-7db73f9baa35', '2018-02-12', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id e854fe05-3b62-49c7-b17d-e2ef0c2e7114) prints: SENATE, 2018-25 (elected by caucus January 25, 2018 to fill the seat vacated by Brandt Hershman, who resigned) (BOONE, Carroll, Clinton, Jasper, Tippe' /* Brian Buchanan */),
  ('19a3520c-7759-45a1-8f97-2dec41966f94', '2024-11-06', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 0115c89c-9308-4460-bef8-e996c9361555) prints: years 2025-2027' /* Mark Spencer */),
  ('4d0d23fb-830d-476e-adca-4cc6997f7740', '1992-11-04', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 0f5bd6c7-f41e-47e4-affb-8586d1cbf3a3) prints: SENATE, 1993-98 (resigned August 3 1998; Samuel Smith elected by caucus to complete his term) (LAKE), 2008-25 (elected by caucus to complete the term' /* Lonnie Randolph */),
  ('2a466762-c5e8-4b57-9f82-444c43f8a7a0', '2008-11-05', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 0f5bd6c7-f41e-47e4-affb-8586d1cbf3a3) prints: SENATE, 1993-98 (resigned August 3 1998; Samuel Smith elected by caucus to complete his term) (LAKE), 2008-25 (elected by caucus to complete the term' /* Lonnie Randolph */),
  ('f04f1f7f-5312-4d8d-babb-c941f6436638', '2016-11-09', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id f2987375-d92e-473e-b31d-8eaf87c80da4) prints: SENATE, 2017-25 (MARION)' /* Aaron Freeman */),
  ('2b78d2c6-afdb-4c80-9f15-4cacc5729fed', '2018-11-06', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id c880aa3e-ff90-424b-b9d5-ab6790701907) prints: SENATE, 2018-2025 (elected by caucus October, 2018 to complete the term of David Long, who resigned) (ALLEN, Whitley)' /* Justin Busch */),
  ('b982667b-bb3d-4682-b0dd-b8e094cfa839', '2021-12-09', 'the Pima County Board of Supervisors vote of 2021-12-07 appointing him to House District 9 (reported by AP and AZPM, about.azpm.org/s/91224-pima-county-supervisors-appoint-mathis-abraham-for-legislative-seats/); the Arizona State Library list leaves out his 2022 session' /* Christopher Mathis */);

CREATE TEMP TABLE ca_0824_chamber (id uuid, old_start date, old_end date, evidence text) ON COMMIT DROP;
INSERT INTO ca_0824_chamber VALUES
  ('e07979ae-a0de-4a24-a11e-843cacf1814d', '1986-11-05', '1992-11-03', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 723a4853-9822-4453-b560-9af8be11bb8b) prints: HOUSE, 1987-2000; SENATE, 2001-25 (Hendricks, Johnson, MARION, Morgan). Republican. Indiana University-Indianapolis, J.D. Divorced (3 children). Attorney; political consultant. IUPUI board of Trustees, ex-officio. Board membe' /* Michael Young */),
  ('34e6a9f7-b17f-4cc4-9510-06cb46d211a7', '1992-11-04', '2000-11-07', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 723a4853-9822-4453-b560-9af8be11bb8b) prints: HOUSE, 1987-2000; SENATE, 2001-25 (Hendricks, Johnson, MARION, Morgan). Republican. Indiana University-Indianapolis, J.D. Divorced (3 children). Attorney; political consultant. IUPUI board of Trustees, ex-officio. Board membe' /* Michael Young */),
  ('3adf4677-5b0e-421e-bf9f-644840b1e9fa', '1981-09-22', '1982-11-03', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 40e8f8dc-a837-4f41-b95f-e2a8f9cd80e5) prints: HOUSE, 1981-82 (elected by caucus September 22, 1981, to complete the term of Gregory Server, who resigned to fill a vacancy in the Senate) (VANDERBURGH), 1983-2025 (Spencer, VANDERBURGH, Warrick); SENATE, 2005-19 (elected by' /* Vaneta Becker */),
  ('ed6f1a6d-0965-4e30-b4fe-803facd8b85d', '1982-11-03', '1992-11-03', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 40e8f8dc-a837-4f41-b95f-e2a8f9cd80e5) prints: HOUSE, 1981-82 (elected by caucus September 22, 1981, to complete the term of Gregory Server, who resigned to fill a vacancy in the Senate) (VANDERBURGH), 1983-2025 (Spencer, VANDERBURGH, Warrick); SENATE, 2005-19 (elected by' /* Vaneta Becker */),
  ('097e6683-b7e4-41df-ba2f-845ff0d1cd69', '1992-11-04', '2005-09-26', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 40e8f8dc-a837-4f41-b95f-e2a8f9cd80e5) prints: HOUSE, 1981-82 (elected by caucus September 22, 1981, to complete the term of Gregory Server, who resigned to fill a vacancy in the Senate) (VANDERBURGH), 1983-2025 (Spencer, VANDERBURGH, Warrick); SENATE, 2005-19 (elected by' /* Vaneta Becker */),
  ('ef787412-5b50-481f-b0da-2a1ae974c5e4', '2006-11-08', '2016-11-08', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id a02c5f1b-89fd-42e2-9677-acf2876d43ac) prints: HOUSE, 2007-16 (ST. JOSEPH); SENATE, 2017-25 (ST. JOSEPH). Democrat. LaSalle High School. Married, Sheila. St. John the Baptist Church. Licensed master plumber; owner, Niezgodski Plumbing Inc. St. Joe Valley Plumbing, Heating' /* David Niezgodski */),
  ('7486ff4e-8027-4f43-8cd9-79d1ca7b19cc', '2002-11-06', '2016-11-08', 'https://legdb.iga.in.gov/ (Indiana Legislator Database, id 9549e214-8908-4f36-85b4-da80f8c17a89) prints: HOUSE, 2003-16 (Brown, Jackson, Johnson, LAWRENCE, Monroe); SENATE, 2017-25 (Bartholomew, Brown, Jackson, LAWRENCE, Monroe). Republican. Georgetown University, B.S.; Indiana University, J.D. Married, Connie (3 children). Prot' /* Eric A Koch */);

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM ca_0824_dated r JOIN essentials.legislative_service l ON l.id = r.id AND l.state_usps = r.st
    AND l.chamber = r.chamber AND l.service_start IS NULL AND l.source NOT LIKE '%checked against%';
  IF n <> 20 THEN RAISE EXCEPTION 'CA_0824: expected 20 rows to date, found %', n; END IF;
  SELECT count(*) INTO n FROM ca_0824_checked r JOIN essentials.legislative_service l ON l.id = r.id
    AND l.service_start = r.old_start AND l.state_usps IN ('CA', 'AZ', 'IN') AND l.source NOT LIKE '%checked against%';
  IF n <> 292 THEN RAISE EXCEPTION 'CA_0824: expected 292 rows to mark, found %', n; END IF;
  SELECT count(*) INTO n FROM ca_0824_chamber r JOIN essentials.legislative_service l ON l.id = r.id AND l.state_usps = 'IN'
    AND l.chamber = 'upper' AND l.service_start = r.old_start AND l.service_end = r.old_end;
  IF n <> 7 THEN RAISE EXCEPTION 'CA_0824: expected 7 rows to move chamber, found %', n; END IF;
END $$;

UPDATE essentials.legislative_service l SET service_start = r.new_start, start_precision = r.new_precision,
       source = l.source || ' | checked against ' || r.evidence || ' | CA_0824 dated'
  FROM ca_0824_dated r WHERE l.id = r.id;
UPDATE essentials.legislative_service l SET source = l.source || ' | checked against ' || r.evidence || ' | CA_0824 checked'
  FROM ca_0824_checked r WHERE l.id = r.id;
UPDATE essentials.legislative_service l SET chamber = 'lower', district_label = NULL,
       source = l.source || ' | checked against ' || r.evidence || ' | chamber corrected from upper | CA_0824 chamber'
  FROM ca_0824_chamber r WHERE l.id = r.id;
UPDATE essentials.legislative_service l SET service_start = DATE '2022-01-01', start_precision = 'year',
       source = l.source || ' | checked against ' || 'https://apps.azlibrary.gov/officials/Legislators/Person/1716 (Arizona State Library, Then & Now) lists Senate regular sessions 2022-2026' || ' | start corrected from 2021-01-10 | CA_0824 corrected'
 WHERE l.id = '09c5fb46-5f30-4d2b-8d78-b184eae1d124' AND l.service_start = DATE '2021-01-10';

CREATE TEMP TABLE ca_0824_people (politician_id uuid) ON COMMIT DROP;
INSERT INTO ca_0824_people VALUES ('275cabb1-7a15-4bcf-88b5-10469a721244'), ('34f7e7f3-84f9-484e-be41-e3300c18f7f1');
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
   AND rc.politician_id IN (SELECT politician_id FROM ca_0824_people);

UPDATE essentials.office_terms SET term_start = DATE '2016-11-09',
       source = source || ' | corrected from 2006-11-08, his first day in the House: the Indiana Legislator Database prints HOUSE, 2007-16; SENATE, 2017-25 (CA_0824)'
 WHERE id = 'a63fb12d-fa85-4728-a80b-d2be1f05c167' AND term_start = DATE '2006-11-08';
UPDATE essentials.office_terms SET term_start = DATE '2005-09-26',
       source = source || ' | corrected from 1992-11-04, a House term: the Indiana Legislator Database prints SENATE, 2005- (elected by caucus to complete the term of Gregory Server); day from Open States (CA_0824)'
 WHERE id = '00153d46-9726-44f6-ae4f-0636ff545a6d' AND term_start = DATE '1992-11-04';

DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM ca_0824_people;
  SELECT count(DISTINCT politician_id), count(*) INTO v_people, v_scoped FROM incumbency_before;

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
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM essentials.legislative_service WHERE source LIKE '%CA_0824 %' AND service_start IS NOT NULL;
  IF n <> 320 THEN RAISE EXCEPTION 'CA_0824: % rows written, expected 320', n; END IF;
  SELECT count(*) INTO n FROM essentials.office_terms WHERE (id = 'a63fb12d-fa85-4728-a80b-d2be1f05c167' AND term_start = DATE '2016-11-09')
     OR (id = '00153d46-9726-44f6-ae4f-0636ff545a6d' AND term_start = DATE '2005-09-26');
  IF n <> 2 THEN RAISE EXCEPTION 'CA_0824: % of 2 term starts corrected', n; END IF;
END $$;

COMMIT;
