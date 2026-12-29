BEGIN;

-- =============================================================================
-- CA_0831: Hinds and Harrison counties (MS): when 43 officers first took the office they hold now
-- =============================================================================
-- Created 2026-12-28 with Chris Andrews. Steward slot CA_0831 (CA_ = Chris Andrews).
-- Why: "Since" on a profile = when the person first took the office they hold now (ruling, Chris, 2026-12-28), read by walking
--   back through the person's rows for the same office (backend/src/lib/officeSince.ts). These people had only their newest term.
-- 1. 41 rows ADDED: one per person, for the unbroken service in this seat before the current term, ending the day before it.
--    6 of them have no start (NULL, 'unknown'): the person served before 2024/2025, but no source gives the first day. The
--    profile then shows no date, instead of the re-election date.
-- 2. 6 election commissioners (districts 1, 3 and 5) had no start at all. OLD VALUES: term_start NULL, start_precision 'unknown'.
--    All were elected in November 2024 for the term from January 2025, so the current term becomes 2025, precision 'year'.
-- 3. No other current start moves. Not in the plan because 2024 (coroner Howard: 2025) really was their first start: Cuevas,
--    Barrett, Thrash, Wetzel, Haley, Lyons (Harrison); Anthony Smith, Dixon, Evers, Graves, Jeffrey Lewis, Howard (Hinds).
-- Turnover: every holder is in the 2026 state directory; that directory lists no Hinds surveyor, so Lewis was not re-checked.
-- Evidence: backend/data/office-since/2026-12-28-hinds-harrison-check.json.
--
-- ROLLBACK: DELETE FROM essentials.office_terms WHERE source LIKE 'CA_0831: %'; then for the 6 plan rows with old_start NULL set
--   term_start = NULL, start_precision = 'unknown' and source = split_part(source, ' | CA_0831', 1).
-- NOT RE-RUNNABLE by design: P1 refuses once the rows are there.
-- STATUS: see the PR; applied by hand with npm run db:apply-public.
-- @profile-decision: no-newcomer — only dates for people already seated
-- =============================================================================

CREATE TEMP TABLE ca_0831_plan (office_id uuid, politician_id uuid, term_id uuid, full_name text, old_start date, old_precision text,
  new_start date, new_precision text, has_earlier boolean, first_start date, first_precision text, how_started text, evidence text) ON COMMIT DROP;
INSERT INTO ca_0831_plan VALUES
  ('d445441f-04e3-41ff-b963-8c5a90f00035', '699afdf5-18f8-4ad7-92d6-04b466fcd8fa', '583b747a-fb22-42a2-8f83-8209bbef9596', 'Rebecca Powers', '2024-01-02', 'day', '2024-01-02', 'day', true, '2020-01-01', 'year', 'elected', 'supervisor since 2020: Kibler-Middleton held District 2 in the 2019 directory, Powers from the 2020 one; state registers and county directories (sos.ms.gov, Blue Book 2012-2028, directories 2019-2026)'),
  ('ad42ba2d-c799-4f35-9cfe-1b6c6de521aa', 'e304bc6f-805e-405c-8af8-f98df3bd79ee', 'a69b85ee-bcb2-464e-9b92-12f551b34807', 'Marlin R. Ladner', '2024-01-02', 'day', '2024-01-02', 'day', true, '2000-01-01', 'year', 'elected', '"Supervisor Since: 2000" on the county board page of 2002 (web.archive.org, co.harrison.ms.us); in every later register'),
  ('dcb38ee4-e512-4ef0-aae9-5f0327dbcb94', '01cc7a9d-f427-49c2-ba90-928163a4eaad', '373dbad1-515f-4bd2-b6fa-3f50fd3c94cd', 'Kent Jones', '2024-01-02', 'day', '2024-01-02', 'day', true, '2016-01-04', 'day', 'elected', 'sworn in 2016-01-04 (wxxv25.com/?p=17951); state registers and county directories (sos.ms.gov, Blue Book 2012-2028, directories 2019-2026)'),
  ('a5d62033-6848-4058-a69e-799b7cb1a2bd', '6c2abc2b-b199-40c5-8838-b634038f4411', '911aac66-fe84-4bfa-a2d9-7e8ad70418e1', 'James Morgan', '2024-01-01', 'year', '2024-01-01', 'year', true, '2016-01-01', 'year', 'elected', 'constable since 2016: W. S. Swetman Jr. in the 2012-16 register, Morgan from the 2016-20 one; state registers and county directories (sos.ms.gov, Blue Book 2012-2028, directories 2019-2026)'),
  ('08260a93-56dc-4d82-a920-0fcdc68737d2', '09598c46-65cc-4c62-b9c9-55ed2347f762', '49f03bdc-6f2e-486a-9447-192d96c694e8', 'Angel Kibler-Middleton', '2024-01-01', 'year', '2024-01-01', 'year', true, '2020-01-01', 'year', 'elected', 'constable since 2020: not in the 2019 directory (then a supervisor), constable from the 2020 one; state registers and county directories (sos.ms.gov, Blue Book 2012-2028, directories 2019-2026)'),
  ('d30a8c3b-c61e-4814-a129-d9415adc7716', '51ccda31-48bb-4dd4-881a-943aa755bd13', '3e1360f4-2f8f-4b3b-90e6-a9a2eeec3230', 'Alan Weatherford', '2024-01-01', 'year', '2024-01-01', 'year', true, '2016-01-01', 'year', 'elected', 'constable since 2016: William Phelps retired in 2015 and his wife served out the year (wxxv25.com/?p=9401); state registers and county directories (sos.ms.gov, Blue Book 2012-2028, directories 2019-2026)'),
  ('874be96e-9509-4a11-ac2e-dd3680b364c8', '0392e603-add1-4d4b-9c3d-8913f7838376', '24602bd5-2927-491e-b124-e10d94658de6', 'Sammie Taylor', '2024-01-01', 'year', '2024-01-01', 'year', true, '2009-08-01', 'month', 'appointed', 'appointed interim constable, District 4, 2009-08-24 after Joshua Spann resigned, later elected; Harrison County Board of Supervisors minutes (cms9files.revize.com/harrison), 2009-08-24'),
  ('b4d6c692-43d9-423c-aee2-45922cfc367e', 'ebd6652c-0726-4a4c-bfd7-3aac2434c636', 'a6fbfe57-e7f2-4e49-83e8-0b310653b1eb', 'Jeff Migues', '2024-01-01', 'year', '2024-01-01', 'year', true, '2005-04-04', 'day', 'appointed', 'sworn in as interim constable, District 5, 2005-04-04, later elected; Harrison County Board of Supervisors minutes (cms9files.revize.com/harrison), 2005-04-04'),
  ('b937b37d-e95d-4a4e-b8ab-60728b1a229c', '954f2b25-9fe6-4786-a452-0341db7795b7', 'fea6c81e-6a05-4c05-a377-686494cec3fe', 'Brian Switzer', '2024-01-01', 'year', '2024-01-01', 'year', true, '2020-01-01', 'year', 'elected', 'coroner since 2020: Gary Hargrove retired; Switzer from the 2020 directory; state registers and county directories (sos.ms.gov, Blue Book 2012-2028, directories 2019-2026)'),
  ('3efbbc89-cca9-486e-be09-680678aa0bf0', '979f1205-ab07-439e-a24c-c8972a860611', '2d112991-a0df-4404-bdb5-34d02c8aff8b', 'Herman F. Cox', '2024-01-01', 'year', '2024-01-01', 'year', true, NULL, 'unknown', 'unknown', 'already the county prosecutor on 2008-01-07 (Harrison County Board of Supervisors minutes (cms9files.revize.com/harrison)); first start not established'),
  ('4f3a2f71-846a-4d38-9cb3-4ab7cefd6689', '234c3d33-38f4-4a0d-a682-1fd0b7cb7b52', '221064f5-eadf-469f-841d-d890eaf3d423', 'Paula Ladner', '2024-01-01', 'year', '2024-01-01', 'year', true, '2020-01-01', 'year', 'elected', 'tax assessor since 2020; state registers and county directories (sos.ms.gov, Blue Book 2012-2028, directories 2019-2026)'),
  ('280c3392-5b87-434a-aef1-fb4b250b640c', 'fe783b4b-b409-4223-8a7e-0a72ef0c3b6c', 'aaca14bb-72a5-472c-bd2c-58326ee1e87f', 'Sharon Nash Barnett', '2024-01-01', 'year', '2024-01-01', 'year', true, '2020-04-10', 'day', 'appointed', 'appointed tax collector effective 2020-04-10, elected November 2020 (wxxv25.com/?p=110119)'),
  ('2c902ff2-ac41-4b0a-964b-94af890cf404', '8b28e0fe-41bb-4c90-948a-9780822a9dfe', '04e5aa87-3650-4635-aca5-ec72b400fe6e', 'Toni Jo Diaz', NULL, 'unknown', '2025-01-01', 'year', true, NULL, 'unknown', 'unknown', 'sworn in 1997-01-06, 2005-01-04 and 2009-01-05 as District 1 commissioner and already on the commission letterhead before 1997; first start not established; Harrison County Board of Supervisors minutes (cms9files.revize.com/harrison)'),
  ('dd91efff-a568-4c60-acbf-1b1dc0d8862b', 'c80ff733-f8c4-4954-83e0-493dfe1e7ca8', '070f50de-2c90-4861-a367-a1e65f60116f', 'Becky Payne', '2024-01-01', 'year', '2024-01-01', 'year', true, '2013-01-01', 'year', 'elected', 'certified candidate 2012-06-11; Andrea Dedeaux Haley was interim for the unexpired term of Phyllis Sisson from 2012-09; Payne named as commissioner for January 2013 on 2012-12-10; Harrison County Board of Supervisors minutes (cms9files.revize.com/harrison)'),
  ('b7a26edd-8f77-4eaa-b96f-7b535688560a', '77b1b97c-1c5a-4e76-a58c-2832d65792a5', '7036184e-3bea-4b3b-805b-65166a6628f7', 'Jennifer Smith', NULL, 'unknown', '2025-01-01', 'year', false, NULL, NULL, NULL, 'unopposed for District 3 in November 2024 (wxxv25.com/2024-november-5th-general-election-results1); Barbara Kimball before; state registers and county directories (sos.ms.gov, Blue Book 2012-2028, directories 2019-2026)'),
  ('061cc804-4ccd-478d-bc79-37891057e6b3', '3638e33f-a49a-4db6-921b-0c206a83dee1', 'd0c13bc4-779c-47df-8785-974cf3e3e421', 'Christene F. Brice', '2024-01-01', 'year', '2024-01-01', 'year', true, '2005-01-04', 'day', 'elected', 'oath of office 2005-01-04, after the November 2004 election against incumbent Aurabelle Caggins; Harrison County Board of Supervisors minutes (cms9files.revize.com/harrison), 2004-12-06 and 2005-01-04'),
  ('de26bc48-ad03-4ce9-b753-d1890c25b4d8', '591e5627-f8e0-43f6-adca-cca9e157d051', 'a90abee0-f5db-48f6-840b-8308a28efbcb', 'Carolyn Handler', NULL, 'unknown', '2025-01-01', 'year', true, '2013-01-01', 'year', 'elected', 'certified candidate 2012-06-11; Tommy Esposito Sr. still commissioner 2012-10-08; Handler named as commissioner for January 2013 on 2012-12-10; Harrison County Board of Supervisors minutes (cms9files.revize.com/harrison)'),
  ('374df1f6-74f8-412b-9478-48a4ff5309d6', 'b0987e1b-bc87-467a-83d9-4120ef496f98', '1a469e4d-bd06-4808-b394-d685e310ec56', 'Albert J. Fountain', '2024-01-01', 'year', '2024-01-01', 'year', true, NULL, 'unknown', 'unknown', 'already Justice Court Judge, District 1, on the county page of 2004-08-06 (web.archive.org, co.harrison.ms.us/departments/justice); first start not established'),
  ('da4387cb-a001-49c8-ac01-888486bdbea3', '9b35432b-23aa-4569-9710-a7f3f0a2cf53', 'fc1440e5-7a22-4b0c-a5a1-598729e583cf', 'Brandon Ladner', '2024-01-01', 'year', '2024-01-01', 'year', true, '2012-01-01', 'year', 'elected', 'judge since 2012: Gene Dedeaux held District 2 on the county page of July 2010, Ladner in the 2012-16 register; state registers and county directories (sos.ms.gov, Blue Book 2012-2028, directories 2019-2026)'),
  ('46b33724-674e-4d6b-9947-d8be74b8644b', '88952fc2-867c-4112-8330-6a36c114d438', '835b5977-cca1-492b-8399-702bd12d10b5', 'Dianne Ladner', '2024-01-01', 'year', '2024-01-01', 'year', true, NULL, 'unknown', 'unknown', 'already Justice Court Judge, District 3, on the county page of 2004-08-06 (web.archive.org, co.harrison.ms.us/departments/justice); first start not established'),
  ('97d7ed18-759e-444b-b6d9-b5f202028d93', 'a31d77c1-bf43-4ac2-8852-442eb8fe6edf', '35eb9a3f-9d26-4113-b505-23f405554034', 'Nick Patano', '2024-01-01', 'year', '2024-01-01', 'year', true, '2020-01-01', 'year', 'elected', 'judge since 2020: Bruce Strong in the 2016-20 register, Patano from the 2020 directory; state registers and county directories (sos.ms.gov, Blue Book 2012-2028, directories 2019-2026)'),
  ('100aa58f-0fb7-4e93-86af-f3303dab2e0c', '9b667610-fecd-45b5-9f82-605e6d8efb22', 'ca587407-c209-4be1-82db-8064a8af892a', 'Robert Graham', '2024-01-01', 'year', '2024-01-01', 'year', true, '2008-01-01', 'year', 'elected', 'first elected 2007-11-06, on the board from January 2008; Hinds County official election results (co.hinds.ms.us/pgs/elections); Hinds County Board of Supervisors minutes (co.hinds.ms.us/pgs/boardminutes), 2008-03-03'),
  ('6ed2013c-5dc4-4ac0-a58e-dc1e6eab5abd', 'c362e95f-e4ac-444c-acfa-fef21dbb4e54', '77cd4d81-d779-4240-9482-d320be80b3b1', 'Bobby McGowan', '2024-01-01', 'year', '2024-01-01', 'year', true, '2016-01-01', 'year', 'elected', 'first elected 2015; new official in the swearing-in of 2015-12-30 (themississippilink.com); Hinds County official election results (co.hinds.ms.us/pgs/elections)'),
  ('0c0b920e-685c-495d-bca6-6b90c4dc8378', '8ff7d7f7-88b9-4515-88e1-0c609541dbae', 'd6ec50a5-d6f3-486d-948a-973b9bdca420', 'Jerry Moore', '2024-01-01', 'year', '2024-01-01', 'year', true, '2008-01-01', 'year', 'elected', 'beat incumbent Lloyd Paxton 2007-11-06, 7,027 to 6,960; Hinds County official election results (co.hinds.ms.us/pgs/elections); "Constable Elect" in Hinds County Board of Supervisors minutes (co.hinds.ms.us/pgs/boardminutes), 2008-03-03'),
  ('7a93b6cc-b047-4d0c-8aa6-128c142eee17', 'cbc03fc1-00aa-49c2-92f0-764b4ddaa285', '86c312e8-826e-49be-9c3f-7b761ce5c16b', 'John Brown', '2024-01-01', 'year', '2024-01-01', 'year', true, NULL, 'unknown', 'unknown', 'constable with 20 years of service in January 2004 and 25 in January 2009 (Hinds County Board of Supervisors minutes (co.hinds.ms.us/pgs/boardminutes), 2004-01-20 and 2009-01-20); whether all of it was in District 2 is not established'),
  ('41e01f79-127e-4423-adca-3e77454142dc', '89edd1a5-99ed-4248-a7c3-7b8892a03ef2', '31ed454e-f322-4781-91b5-415f485c878b', 'Lawrence Funchess', '2024-01-01', 'year', '2024-01-01', 'year', true, '2008-01-01', 'year', 'elected', 'won the special election of 2008-11-04 for the seat of Rubin Isaac, who died; Hinds County official election results (co.hinds.ms.us/pgs/elections); vacancy in Hinds County Board of Supervisors minutes (co.hinds.ms.us/pgs/boardminutes), 2008-08-04'),
  ('8dd80fbb-c55f-44f4-90fa-c1073dc2b8b0', '7158a2c7-88bc-46bd-8d4b-53cf975bca72', '28c49620-d533-40ef-accc-01d9b1b227a6', 'Leon Seals', '2024-01-01', 'year', '2024-01-01', 'year', true, '2016-01-01', 'year', 'elected', 'first elected 2015; new official in the swearing-in of 2015-12-30 (themississippilink.com); Hinds County official election results (co.hinds.ms.us/pgs/elections)'),
  ('948a9b7a-1eb9-4b71-a5af-28e66719fc27', 'bb972728-ffc7-46ae-8f8b-f4b55ed321a2', '6c57c8ec-bf80-44c0-9a4c-c1a4cd37414a', 'Beverly Wade-Green', '2024-01-01', 'year', '2024-01-01', 'year', true, NULL, 'unknown', 'unknown', 'won the special runoff of 2021-11-23 (as Beverly Green; Hinds County official election results (co.hinds.ms.us/pgs/elections)); to be sworn in January 2022 (jacksonadvocateonline.com); the day she took office is not established'),
  ('1ba9b3ef-f8e3-4f3e-8404-074c4a9b0732', 'a05804ff-e112-4cbe-afb7-8b566daa9e9a', 'febc2589-7c3d-4e25-901a-3c14bff8c9f4', 'Eddie Jean Carr', '2024-01-01', 'year', '2024-01-01', 'year', true, '2004-01-01', 'year', 'elected', 'first elected 2003-11-04; Hinds County official election results (co.hinds.ms.us/pgs/elections); five years of service in January 2009 (Hinds County Board of Supervisors minutes (co.hinds.ms.us/pgs/boardminutes), 2009-01-20)'),
  ('3886d189-4438-4edd-9856-b06bb0131471', 'e99709ab-92a1-4200-82bd-8b492a0e827b', '706345d8-b28c-426c-9345-1f23f958f51d', 'Zack Wallace', '2024-01-01', 'year', '2024-01-01', 'year', true, '2016-01-01', 'year', 'elected', 'first elected 2015; new official in the swearing-in of 2015-12-30 (themississippilink.com); Hinds County official election results (co.hinds.ms.us/pgs/elections)'),
  ('f8a059d8-1b8e-4e85-978f-5c6bb1a875c0', '0a15aa05-ecfe-4f15-9c59-432591ffddbc', '919a6664-1ae1-4f6e-b66c-6cc51b37fd46', 'Gerald A. Mumford', '2024-01-01', 'year', '2024-01-01', 'year', true, '2017-01-01', 'year', 'elected', 'won the special runoff of 2017-11-28; Hinds County official election results (co.hinds.ms.us/pgs/elections)'),
  ('c17b168b-a99f-45c0-aaf6-bc1e66cba4cb', 'd0697130-c722-4401-9a5e-098b2ae1059d', 'eb58b7a4-8116-426e-b89b-0eaa3748dbd9', 'Tyree D. Jones', '2024-01-01', 'year', '2024-01-01', 'year', true, '2021-12-03', 'day', 'elected', 'sworn in 2021-12-03 after the special runoff of 2021-11-23 (wlbt.com/2021/12/03/jones-be-sworn-hinds-co-sheriff-friday-1-pm); Hinds County official election results (co.hinds.ms.us/pgs/elections)'),
  ('094229ee-5a11-43cf-ba49-b0937f24339a', '96f6bee3-c4ce-4795-92ed-6939adb12ea3', '82115ecc-c8a3-4a46-83ec-328170ae3bba', 'Charles E. Stokes', '2024-01-01', 'year', '2024-01-01', 'year', true, '2008-01-01', 'year', 'elected', 'first elected 2007-11-06; Hinds County official election results (co.hinds.ms.us/pgs/elections)'),
  ('ecadbc44-53aa-4ca9-9c4a-ad97dbe23658', 'b90bf116-89af-4451-951e-88fa6ea3342c', '84db7aba-b54b-4757-8cf1-eecbf2b539a6', 'Eddie J. Fair', '2024-01-01', 'year', '2024-01-01', 'year', true, '2004-01-01', 'year', 'elected', 'first elected 2003-11-04; Hinds County official election results (co.hinds.ms.us/pgs/elections); five years of service in January 2009 (Hinds County Board of Supervisors minutes (co.hinds.ms.us/pgs/boardminutes), 2009-01-20)'),
  ('4a4c8e96-100e-420e-97fc-1c52f94af80e', '55976f6e-fd23-45e4-ad80-fc30137d6255', '64a4b44a-aaf3-4cb3-9c2b-3e12473f6808', 'Kidada Brown', NULL, 'unknown', '2025-01-01', 'year', true, '2021-01-01', 'year', 'elected', 'first elected 2020-11-03, re-elected 2024-11-05; Hinds County official election results (co.hinds.ms.us/pgs/elections)'),
  ('59cfa115-1485-428d-878b-5b04c0e7b289', '5ef2e271-5d56-4aec-9d45-dfbb7e9806ee', '83241135-d8d7-4a8f-a65c-9362f2b5d92c', 'Jermal Clark', NULL, 'unknown', '2025-01-01', 'year', true, '2021-01-01', 'year', 'elected', 'won the runoff of 2020-11-24, re-elected 2024-11-05; also elected 2004 and 2008 but lost in 2012 and 2016, so this run began in 2021; Hinds County official election results (co.hinds.ms.us/pgs/elections)'),
  ('c86bca8e-0e24-4d81-8e8d-271ff767a589', '6dd31514-ade4-4443-9375-ff73944e8393', '78f96b59-0db3-471c-88fb-9c518725e1c8', 'Yvonne R. Horton', '2024-01-01', 'year', '2024-01-01', 'year', true, '2017-01-01', 'year', 'elected', 'beat incumbent Connie Cochran in November 2016; Hinds County official election results (co.hinds.ms.us/pgs/elections)'),
  ('a402fa08-6c73-4502-937f-dafe35ea8a71', 'ef488195-0c83-4b8a-8f5e-951f813d6916', '8faf9e09-95c8-4d91-a7ae-4912f055672f', 'Felicia McClinton', NULL, 'unknown', '2025-01-01', 'year', false, NULL, NULL, NULL, 'first elected 2024-11-05 (as Felicia Heming-McClinton); Shirley Varnado before; Hinds County official election results (co.hinds.ms.us/pgs/elections)'),
  ('4770c1f2-4ead-45b5-a460-cb496b8c4248', '4e325bfe-04c5-4ae3-948d-ba581791b55d', 'af658bf2-1c0e-4911-90bc-92778526302b', 'Don Palmer', '2024-01-01', 'year', '2024-01-01', 'year', true, '2008-01-01', 'year', 'elected', 'first elected 2007-11-06; Hinds County official election results (co.hinds.ms.us/pgs/elections)'),
  ('bcb2ada1-94b5-4d8a-b274-b2ca226d8151', '399edfff-e7ad-4910-b595-1090ca29d36b', 'f6079a5a-3eb2-46b7-88d1-44c1267f1dee', 'Tabitha Britton-Porter', '2024-01-01', 'year', '2024-01-01', 'year', true, '2016-01-01', 'year', 'elected', 'judge on the county page of 2016-03-19 (web.archive.org, hindscountyms.com/court-systems/justice-court-judges) and in the 2016-20 register; Ivory Britton held the seat in the 2012-16 one'),
  ('5d5fbcda-2d70-455a-8b6f-024cda2da690', '7bd5b88a-818f-432c-995f-4a0cced6b244', '7c8d8896-e3de-4b40-bbc2-1d07c4463f77', 'Frank L. Sutton, Sr.', '2024-01-01', 'year', '2024-01-01', 'year', true, '2005-01-01', 'year', 'appointed', 'appointed Justice Court Judge, District 3, 2005-04-18, ratified 2005-05-02, later elected; Hinds County Board of Supervisors minutes (co.hinds.ms.us/pgs/boardminutes), both dates'),
  ('8aca011a-0b45-4361-8ce9-b503134eac9e', 'c582507e-0197-4500-a374-8dffd6142796', '20fc5797-5717-4960-9835-0d5bee680e6f', 'Kenny W. Lewis', '2024-01-01', 'year', '2024-01-01', 'year', true, '2020-01-01', 'year', 'elected', 'first elected 2019-11-05; Hinds County official election results (co.hinds.ms.us/pgs/elections)'),
  ('ce2a3d7d-877a-4478-a293-5e93dbc8694e', 'b29e1ac0-d376-41e6-9dcd-6015b45f17e5', 'd7ae3fa1-89e3-4b81-9b1f-8fe32260ba20', 'Pearlie Brown Owens', '2024-01-01', 'year', '2024-01-01', 'year', true, '2012-01-01', 'year', 'elected', 'first elected 2011-11-08; Hinds County official election results (co.hinds.ms.us/pgs/elections)');

CREATE TEMP TABLE ca_0831_people ON COMMIT DROP AS SELECT politician_id FROM ca_0831_plan;

-- P1: every current term is the one the plan was built on, with nothing else for that person in that office.
DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n
    FROM ca_0831_plan pl
    JOIN essentials.office_terms t ON t.id = pl.term_id AND t.office_id = pl.office_id AND t.politician_id = pl.politician_id
         AND t.term_start IS NOT DISTINCT FROM pl.old_start AND t.start_precision = pl.old_precision AND t.term_end IS NULL
    JOIN essentials.politicians p ON p.id = pl.politician_id AND p.full_name = pl.full_name
   WHERE NOT EXISTS (SELECT 1 FROM essentials.office_terms e WHERE e.office_id = pl.office_id AND e.id <> pl.term_id);
  IF n <> 43 THEN RAISE EXCEPTION 'CA_0831 P1: % of 43 people are held as planned', n; END IF;
END $$;

-- @incumbency-decision: gated — dates 6 current starts and adds past terms; the guard compares every race row of these people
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
   AND rc.politician_id IN (SELECT politician_id FROM ca_0831_people);

UPDATE essentials.office_terms t
   SET term_start = pl.new_start, start_precision = pl.new_precision,
       source = t.source || ' | CA_0831: start set from NULL; ' || pl.evidence
  FROM ca_0831_plan pl WHERE t.id = pl.term_id AND pl.old_start IS NULL;

INSERT INTO essentials.office_terms (office_id, politician_id, term_start, term_end, start_precision, how_started, how_ended, source)
SELECT office_id, politician_id, first_start, new_start - 1, first_precision, how_started, 'term_expired', 'CA_0831: ' || evidence
  FROM ca_0831_plan WHERE has_earlier;

DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM ca_0831_people;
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

-- P2: earlier rows touch the current term, and everybody still holds the seat.
DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM ca_0831_plan pl
    JOIN essentials.office_terms e ON e.office_id = pl.office_id AND e.politician_id = pl.politician_id AND e.id <> pl.term_id
         AND e.term_start IS NOT DISTINCT FROM pl.first_start AND e.start_precision = pl.first_precision
         AND e.term_end = pl.new_start - 1 AND e.source LIKE 'CA_0831: %';
  IF n <> 41 THEN RAISE EXCEPTION 'CA_0831 P2: % of 41 earlier rows are in place', n; END IF;
  SELECT count(*) INTO n FROM ca_0831_plan pl
    JOIN essentials.office_current_holder och ON och.office_id = pl.office_id AND och.politician_id = pl.politician_id AND och.term_start = pl.new_start;
  IF n <> 43 THEN RAISE EXCEPTION 'CA_0831 P2: % of 43 people still hold their seat', n; END IF;
END $$;

COMMIT;
