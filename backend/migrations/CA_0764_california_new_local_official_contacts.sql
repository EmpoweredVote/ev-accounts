-- CA_0764 — California: contact details for 62 local officials (school, water, library, city and college boards) who took office
-- since October 2026. Approved by Chris Andrews (California profile backlog).
--
-- SOURCES: each body's own website, read 2026-12-22. Every phone number and email below was found a second time in the raw
--   page by script. Most phones are the body's general or board-office number, because few boards publish a member's own.
-- LEFT OUT ON PURPOSE
--   * Email of Julee Brooks and Christian Ibarra (the page's address or link belongs to someone else) and of Lisa Vargas
--     Gardner (the visible address and its link are spelled differently). Phone of Tyron D. Turner (not found again).
--   * 44 people whose site refused our reader, or whose board page does not list them yet.
-- NOTHING IS OVERWRITTEN. ROLLBACK: delete the politician_contacts rows whose source ends '(CA_0764)'.

BEGIN;

CREATE TEMP TABLE _new_contact (pid uuid, src text, email text, phone text, web text) ON COMMIT DROP;
INSERT INTO _new_contact VALUES
  ('a55c805d-4b0f-49a6-af2f-cab81d2f652e', 'Altadena Library District website, read 2026-12-22 (CA_0764)', 'scapps@altadenalibrary.org', '(626) 798-0833', 'https://www.altadenalibrary.org/board'),
  ('ae39a73e-c5ec-493e-be1a-f28ff3b8cbd5', 'Whittier City School District website, read 2026-12-22 (CA_0764)', 'aroble@whittiercity.net', '(562) 789-3000', 'https://www.whittiercity.net/apps/pages/index.jsp?uREC_ID=687934&type=d&pREC_ID=1127514'),
  ('41006903-b987-4213-95b8-af8d564bed83', 'Downey Unified School District website, read 2026-12-22 (CA_0764)', NULL, '(562) 469-6500', 'https://web.dusd.net/board-of-education/'),
  ('9415a392-c980-4e48-9082-a393e3277c2a', 'Baldwin Park Unified School District website, read 2026-12-22 (CA_0764)', 'cluero214@bpusd.net', '(626) 856-4201', 'https://www.bpusd.net/apps/pages/index.jsp?uREC_ID=822588&type=d&pREC_ID=1205100'),
  ('dc3d301b-e099-465e-9501-617d3d618c90', 'Charter Oak Unified School District website, read 2026-12-22 (CA_0764)', NULL, '(626) 966-8331', 'https://www.cousd.net/apps/pages/index.jsp?uREC_ID=3188040&type=d&pREC_ID=2680648'),
  ('0c4071c4-7454-48ab-b065-58e1d1d7a512', 'Duarte Unified School District website, read 2026-12-22 (CA_0764)', NULL, '(626) 599-5000', 'https://www.duarteusd.org/apps/email/index.jsp?uREC_ID=3205870'),
  ('ee44112c-1658-4765-8b09-0e3ff0a26998', 'East Whittier City School District website, read 2026-12-22 (CA_0764)', NULL, '(562) 907-5900', 'https://www.ewcsd.org/apps/pages/index.jsp?uREC_ID=375044&type=d&pREC_ID=858952'),
  ('d8ad9617-3738-4d2a-a718-2506a7cd9467', 'Whittier City School District website, read 2026-12-22 (CA_0764)', 'nrodarte@whittiercity.net', '(562) 789-3000', 'https://www.whittiercity.net/apps/pages/index.jsp?uREC_ID=687934&type=d&pREC_ID=1127514'),
  ('2a20a861-c1c8-4879-9ac6-c38244e71f3a', 'Duarte Unified School District website, read 2026-12-22 (CA_0764)', NULL, '(626) 599-5000', 'https://www.duarteusd.org/apps/email/index.jsp?uREC_ID=3205872'),
  ('08eb7f90-2c04-46a0-b7fe-6f89b0d31302', 'Antelope Valley Community College District website, read 2026-12-22 (CA_0764)', 'ricardo.ortegamartin@avc.edu', '(661) 722-6300', 'https://www.avc.edu/board-trustees'),
  ('3adb0362-a0f2-4d41-8ed6-4e8cc02f45d0', 'Bassett Unified School District website, read 2026-12-22 (CA_0764)', NULL, '(626) 931-3000', 'https://www.bassettusd.org/apps/pages/index.jsp?uREC_ID=1184491&type=d&pREC_ID=1429114'),
  ('ddb81d47-3c7e-4bb3-84e3-b4427ddf52e9', 'Bonita Unified School District website, read 2026-12-22 (CA_0764)', 'segarcia@bonita.k12.ca.us', '(909) 971-8200 ext. 5101', 'https://do.bonita.k12.ca.us/Board-of-Education/Meet-The-Board-of-Education/index.html'),
  ('cbd855e6-a4bb-4668-a55e-93b6b2ebedcd', 'Compton Community College District website, read 2026-12-22 (CA_0764)', NULL, '(310) 900-1600', 'https://www.compton.edu/district/board-of-trustees/'),
  ('976229b6-bc3a-4055-a681-73d4e873154b', 'Foothill Municipal Water District website, read 2026-12-22 (CA_0764)', NULL, '(818) 790-4036', 'https://www.fmwd.com/board-members'),
  ('f36bc12d-0c80-4e25-a68f-ac39975ae8d8', 'La Puente Valley County Water District website, read 2026-12-22 (CA_0764)', NULL, '(626) 330-2126', 'https://lapuentewater.com/governance/board-of-directors/'),
  ('b3026354-7889-458d-920b-541bc21753fa', 'La Puente Valley County Water District website, read 2026-12-22 (CA_0764)', NULL, '(626) 330-2126', 'https://lapuentewater.com/governance/board-of-directors/'),
  ('e4c335f1-c6ba-4ec3-8326-f1eb3755ab2c', 'La Cañada Irrigation District website, read 2026-12-22 (CA_0764)', NULL, '(818) 790-6749', 'https://lcidwater.com/team/ms-helen-olivares/'),
  ('528923f2-fc62-4c1c-b853-d6a098cc2005', 'City of Indian Wells website, read 2026-12-22 (CA_0764)', 'mhazelton@indianwellsca.gov', '(760) 346-2489', 'https://www.indianwellsca.gov/city_government/city_council/council_member_michael_hazelton.php'),
  ('f93ab07d-e838-4cea-818d-ce85c56984f5', 'Foothill Municipal Water District website, read 2026-12-22 (CA_0764)', NULL, '(818) 790-4036', 'https://www.fmwd.com/board-members'),
  ('ed890863-8e45-4f8d-907f-54ade496ce58', 'City of Indian Wells website, read 2026-12-22 (CA_0764)', 'rzwemmer@indianwellsca.gov', '(760) 346-2489', 'https://www.indianwellsca.gov/city_government/city_council/council_member_rob_zwemmer.php'),
  ('1d10704d-d473-477f-a56f-3594428b528c', 'Monrovia Unified School District website, read 2026-12-22 (CA_0764)', 'aveltman@monroviaschools.net', NULL, 'https://www.monroviaschools.net/apps/pages/index.jsp?uREC_ID=346812&type=d&pREC_ID=755311'),
  ('75b1ed12-0907-422d-9d6a-32e01783b540', 'Little Lake City School District website, read 2026-12-22 (CA_0764)', 'amitre@llcsd.net', '(562) 868-8241', 'https://www.llcsd.net/apps/pages/index.jsp?uREC_ID=4418750&type=d&pREC_ID=2652287'),
  ('4bb4f26b-cfa7-48ee-b7fc-9ba36e4f5148', 'Hermosa Beach City School District website, read 2026-12-22 (CA_0764)', 'boakes@hbcsd.org', NULL, 'https://www.hbcsd.org/apps/pages/index.jsp?uREC_ID=2165923&type=d&pREC_ID=2175118'),
  ('8767c472-8a7b-4c77-af90-1eac4d0677bf', 'Los Nietos School District website, read 2026-12-22 (CA_0764)', 'bryan_galarza@lnsd.net', NULL, 'https://www.losnietos.k12.ca.us/apps/pages/index.jsp?uREC_ID=36269&type=d'),
  ('b672f397-7296-4d8d-be03-a8067da640c1', 'Montebello Unified School District website, read 2026-12-22 (CA_0764)', NULL, '(323) 887-7900', 'https://www.montebello.k12.ca.us/apps/pages/index.jsp?uREC_ID=2183000&type=d&pREC_ID=2406151'),
  ('641b6a13-f1eb-49bc-9cfa-2b9f190ec897', 'Los Nietos School District website, read 2026-12-22 (CA_0764)', NULL, NULL, 'https://www.losnietos.k12.ca.us/apps/pages/index.jsp?uREC_ID=36269&type=d'),
  ('51830e48-cd1f-4919-a964-6f1ca3c76c07', 'Los Angeles Community College District website, read 2026-12-22 (CA_0764)', 'LACCDBOToffice@laccd.edu', '(213) 891-2044', 'https://www.laccd.edu/board/darryn-harris'),
  ('ac02eb00-b29d-48a3-95f4-62508c8ba7b8', 'Little Lake City School District website, read 2026-12-22 (CA_0764)', 'dsandoval@llcsd.net', '(562) 868-8241', 'https://www.llcsd.net/apps/pages/index.jsp?uREC_ID=4418750&type=d&pREC_ID=2652287'),
  ('d295ae4b-8254-4e2c-bfdd-2936b9040458', 'Little Lake City School District website, read 2026-12-22 (CA_0764)', 'etapia@llcsd.net', '(562) 868-8241', 'https://www.llcsd.net/apps/pages/index.jsp?uREC_ID=4418750&type=d&pREC_ID=2652287'),
  ('24d4cdd1-8d46-486f-9cd1-dd345cd56d89', 'Long Beach Community College District website, read 2026-12-22 (CA_0764)', NULL, '(562) 938-4124', 'https://www.lbcc.edu/profile/huy-nguyen'),
  ('d5d6968e-5671-423d-a32e-fb9514b4ee2b', 'Montebello Unified School District website, read 2026-12-22 (CA_0764)', NULL, '(323) 887-7900', 'https://www.montebello.k12.ca.us/apps/pages/index.jsp?uREC_ID=2182970&type=d&pREC_ID=2184872'),
  ('4a3eceeb-f4b1-4b2a-80ed-d52fe3747401', 'Montebello Unified School District website, read 2026-12-22 (CA_0764)', NULL, '(323) 887-7900', 'https://www.montebello.k12.ca.us/apps/pages/index.jsp?uREC_ID=2183000&type=d&pREC_ID=2406147'),
  ('307772ba-fe73-4d17-a25e-979f4b8bfedb', 'Inglewood Unified School District website, read 2026-12-22 (CA_0764)', 'joe.bowers@inglewoodusd.com', NULL, 'https://www.inglewoodusd.com/apps/pages/index.jsp?uREC_ID=4454986&type=d&pREC_ID=1624713'),
  ('08852845-212c-4a62-be4d-c87fd1159f06', 'Hermosa Beach City School District website, read 2026-12-22 (CA_0764)', NULL, NULL, 'https://www.hbcsd.org/apps/pages/index.jsp?uREC_ID=2165923&type=d&pREC_ID=2175118'),
  ('1587a0fd-6dbd-4895-a90a-7958ac707c61', 'Newhall School District website, read 2026-12-22 (CA_0764)', NULL, '(661) 291-4000', 'https://www.newhallschooldistrict.com/governing-board-members'),
  ('c20a4b3e-a2d7-4a30-9fbe-f514056b7894', 'Lancaster School District website, read 2026-12-22 (CA_0764)', 'irahetao@lancsd.org', '(661) 948-4661', 'https://www.lancsd.org/Board-of-Trustees/Meet-the-Board/index.html'),
  ('5671e7c0-9a2e-4cab-8a63-0d6508390a82', 'Los Angeles Community College District website, read 2026-12-22 (CA_0764)', 'LACCDBOToffice@laccd.edu', '(213) 891-2044', 'https://www.laccd.edu/board/randall-winston'),
  ('c2f102f0-82b2-485b-9276-fd860fcc3168', 'Monrovia Unified School District website, read 2026-12-22 (CA_0764)', 'wwong@monroviaschools.net', NULL, 'https://www.monroviaschools.net/apps/pages/index.jsp?uREC_ID=346812&type=d&pREC_ID=755311'),
  ('5ac31697-6f1a-4fa3-958e-36337f347ea4', 'Inglewood Unified School District website, read 2026-12-22 (CA_0764)', 'yaritza.gonzalez@inglewood.k12.ca.us', NULL, 'https://www.inglewoodusd.com/apps/pages/index.jsp?uREC_ID=4454986&type=d&pREC_ID=1624713'),
  ('f68299ac-d3e7-435e-ae79-bb52a6585043', 'Walnut Valley Water District website, read 2026-12-22 (CA_0764)', NULL, '(909) 595-7554 ext. 201', 'https://walnutvalleywater.gov/about-us/board-of-directors/'),
  ('62241d60-1dcf-4bee-8368-f65563d6f479', 'Walnut Valley Water District website, read 2026-12-22 (CA_0764)', NULL, '(909) 595-7554 ext. 201', 'https://walnutvalleywater.gov/about-us/board-of-directors/'),
  ('7c11d4bf-72b7-464f-879c-6c6a589fa933', 'Valley County Water District website, read 2026-12-22 (CA_0764)', NULL, '(626) 338-7301', 'https://www.vcwd.org/241/Meet-Your-Members'),
  ('ff19481d-777d-457d-a0eb-943ec46482ac', 'Palos Verdes Library District website, read 2026-12-22 (CA_0764)', 'mvilla@pvld.org', '(310) 921-7521', 'https://www.pvld.org/about/trustees/maria-d-villa'),
  ('78f3afc7-8067-4114-94ff-776dee414a54', 'Three Valleys Municipal Water District website, read 2026-12-22 (CA_0764)', NULL, '(909) 621-5568', 'https://www.threevalleys.com/board-of-directors/division-iii'),
  ('657df1a7-713f-4391-bf64-92c04abc7d6e', 'Wrightwood Community Services District website, read 2026-12-22 (CA_0764)', 'russ@wrightwoodcsd.org', '(760) 249-3205', 'https://www.wrightwoodcsd.org/our-team'),
  ('f32f1c3a-f3de-4905-ac1c-51c95dca91a2', 'West Basin Municipal Water District website, read 2026-12-22 (CA_0764)', NULL, NULL, 'https://www.westbasinca.gov/about-west-basin/board-of-directors/tyron-d-turner'),
  ('d5ce31ed-507f-4f26-b293-83036f48636e', 'Wrightwood Community Services District website, read 2026-12-22 (CA_0764)', 'wes@wrightwoodcsd.org', '(760) 249-3205', 'https://www.wrightwoodcsd.org/our-team'),
  ('dc5b7491-a083-4b61-99d7-a0171614cae3', 'Palmdale Water District website, read 2026-12-22 (CA_0764)', 'ygonzalez@palmdalewater.org', '(661) 947-4111', 'https://www.palmdalewater.org/governance/board-of-directors/'),
  ('4e34630f-b9d1-491c-afc1-971aafe58f65', 'South Whittier Elementary School District website, read 2026-12-22 (CA_0764)', NULL, '(562) 944-6231', 'https://www.swhittier.net/board-of-trustees-2'),
  ('71010c96-dcaa-469f-bd2a-0dcb4efbdd2e', 'Palos Verdes Peninsula Unified School District website, read 2026-12-22 (CA_0764)', 'lehrerats@pvpusd.net', '(310) 896-3404', 'https://www.pvpusd.net/apps/pages/index.jsp?uREC_ID=361970&type=d&pREC_ID=791785'),
  ('bf08d8ff-da23-4608-a774-027d310eefd9', 'Valle Lindo School District website, read 2026-12-22 (CA_0764)', 'agarcia@sd.vallelindo.k12.ca.us', '(626) 580-0610', 'https://www.vallelindo.k12.ca.us/apps/pages/index.jsp?uREC_ID=1211155&type=d&pREC_ID=1447330'),
  ('712f9f03-7986-4b33-a065-2899ff8745b5', 'San Gabriel Unified School District website, read 2026-12-22 (CA_0764)', 'keffer_c@sgusd.k12.ca.us', '(626) 451-5400', 'https://www.sgusd.k12.ca.us/apps/pages/index.jsp?uREC_ID=414118&type=d&pREC_ID=903765'),
  ('a0b1005c-e958-4c40-9bf1-a2dd45f80504', 'Pasadena Area Community College District website, read 2026-12-22 (CA_0764)', 'glbaum@pasadena.edu', '(626) 585-7202', 'https://pasadena.edu/about/board-of-trustees/members/area-1-bio.php'),
  ('09cda9d4-f94b-4830-b054-6eb13edce5fb', 'South Pasadena Unified School District website, read 2026-12-22 (CA_0764)', 'JOrtega@spusd.net', '(626) 441-5810', 'https://www.spusd.net/apps/pages/index.jsp?uREC_ID=756712&type=d&pREC_ID=1164013'),
  ('4e11bc11-b0c2-4fb6-a25c-214e6fc8f667', 'Palos Verdes Peninsula Unified School District website, read 2026-12-22 (CA_0764)', 'vanderhalj@pvpusd.net', '(310) 896-3404', 'https://www.pvpusd.net/apps/pages/index.jsp?uREC_ID=361970&type=d&pREC_ID=791785'),
  ('6480ef74-b04c-41dd-89ab-6e262f6d3aee', 'Palmdale School District website, read 2026-12-22 (CA_0764)', NULL, '(661) 947-7191', 'https://www.palmdalesd.org/apps/pages/index.jsp?uREC_ID=4322297&type=d&pREC_ID=2531617'),
  ('b482a1d1-47ea-48c7-be05-cc3818fd031a', 'William S. Hart Union High School District website, read 2026-12-22 (CA_0764)', NULL, '(661) 259-0033', 'https://www.hartdistrict.org/apps/pages/governing-board-members'),
  ('01d5492a-2368-4c61-b1ff-dc44f441f055', 'Santa Monica Community College District website, read 2026-12-22 (CA_0764)', 'BLADES-SNELL_KERA@smc.edu', '(310) 434-4200', 'https://www.smc.edu/directory/blades-snell-kera.php'),
  ('90dcc269-8d36-47d1-9c92-61ed179e8582', 'Palos Verdes Peninsula Unified School District website, read 2026-12-22 (CA_0764)', 'harleylo@pvpusd.net', '(310) 896-3404', 'https://www.pvpusd.net/apps/pages/index.jsp?uREC_ID=361970&type=d&pREC_ID=791785'),
  ('b9d2fd00-948b-40a2-b2d7-a1569d14e62e', 'Rio Hondo Community College District website, read 2026-12-22 (CA_0764)', NULL, '(562) 692-0921', 'https://www.riohondo.edu/administration/board-of-trustees/manuel-urteaga/'),
  ('3d479ee8-16d7-47fc-ae8c-368bb5058c34', 'Palmdale School District website, read 2026-12-22 (CA_0764)', NULL, '(661) 947-7191', 'https://www.palmdalesd.org/apps/pages/index.jsp?uREC_ID=4322297&type=d&pREC_ID=2531617'),
  ('96edb270-97e5-5187-8165-a73125ddecfc', 'Palmdale School District website, read 2026-12-22 (CA_0764)', NULL, '(661) 947-7191', 'https://www.palmdalesd.org/apps/pages/index.jsp?uREC_ID=4322297&type=d&pREC_ID=2531617');

DO $$
DECLARE n int;
BEGIN
  SELECT count(DISTINCT c.pid) INTO n FROM _new_contact c
    JOIN essentials.office_current_holder h ON h.politician_id = c.pid
    JOIN essentials.offices o ON o.id = h.office_id JOIN essentials.districts d ON d.id = o.district_id
   WHERE lower(d.state) = 'ca' AND NOT EXISTS (SELECT 1 FROM essentials.politician_contacts x WHERE x.politician_id = c.pid);
  IF n <> 62 THEN RAISE EXCEPTION 'CA_0764 P1: % of 62 officials are seated with no contact yet', n; END IF;
END $$;

INSERT INTO essentials.politician_contacts (id, politician_id, source, email, phone, fax, contact_type, website_url, contact_synced_at)
SELECT gen_random_uuid(), pid, src, email, phone, NULL, 'office', web, now() FROM _new_contact;

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM essentials.politician_contacts WHERE source LIKE '%(CA_0764)' AND website_url LIKE 'http%';
  IF n <> 62 THEN RAISE EXCEPTION 'CA_0764 V1: % contact rows, expected 62', n; END IF;
  RAISE NOTICE 'CA_0764: 62 contacts added';
END $$;

COMMIT;
