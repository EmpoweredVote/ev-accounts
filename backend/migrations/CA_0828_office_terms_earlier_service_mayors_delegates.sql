BEGIN;

-- =============================================================================
-- CA_0828: essentials.office_terms, earlier service in the same office for 74 officeholders, and two corrected starts
-- =============================================================================
-- Created 2026-12-28 with Chris Andrews. Steward slot CA_0828 (CA_ = Chris Andrews).
-- Why: "Since" on a profile = when the person first took the office they hold now (ruling, Chris, 2026-12-28). It walks back
--   through the person's earlier rows for the same office (backend/src/lib/officeSince.ts). These people had only the row of
--   their newest term, so a mayor in office since 1997 showed 2025.
-- 1. 74 rows ADDED: one per person, for the unbroken service before the current term, ending the day before it starts.
--    Several terms are one row here: only the first day is sourced, not each swearing-in. The current rows are untouched.
--    67 Puerto Rico mayors, 3 delegates to Congress, 3 New Hampshire executive councilors, 1 Wisconsin justice.
--    The other 11 mayors first took office in January 2025 (interim service before that is not holding the office:
--    Mayagüez, Ponce), as did delegates King-Hinds and Hernández and councilors Liot Hill and Stephen. Nothing to add.
-- 2. Loretta H. Rush: the office is Chief Justice of Indiana, which she took on 2014-08-18 (times.courts.in.gov 2014-10-03).
--    OLD VALUE: term_start 2012-11-07 ('day'), the day she joined the court as a justice.
-- 3. John A. Torbett (NC House): the state's session lists show him from the 2011 session (legislative_service row, CA_0504).
--    OLD VALUE: term_start 2010-01-01 ('year'), the election year.
-- Precision: 'day' only where a source gives the day. 2017-01-09 and 2021-01-11 are the second Mondays of January, when mayors'
--   terms begin (noticel.com 2017-01-09 reports the oaths; Ballotpedia gives 2021-01-11). Older regular terms are 'year'.
-- The CEE result sites for 2016 and 2020 have expired certificates; they were read with issuer and host still verified.
-- Evidence per person: backend/data/office-since/2026-12-28-mayors-delegates-check.json.
--
-- ROLLBACK: DELETE FROM essentials.office_terms WHERE source LIKE 'CA_0828: %';
--   UPDATE essentials.office_terms SET term_start = DATE '2012-11-07', source = split_part(source, ' | CA_0828', 1)
--    WHERE id = 'af7aadc7-f73a-4fb6-91a0-0fa9f6dce6e0';
--   UPDATE essentials.office_terms SET term_start = DATE '2010-01-01', start_precision = 'year', source = split_part(source, ' | CA_0828', 1)
--    WHERE id = 'c3c256d5-3218-47e3-9a20-836932fc8c85';
-- STATUS: see the PR; applied by hand with npm run db:apply-public.
-- @profile-decision: no-newcomer — adds past service for people already seated
-- =============================================================================

CREATE TEMP TABLE ca_0828_plan (office_id uuid, politician_id uuid, current_term_id uuid, first_start date, first_precision text,
  how_started text, last_day date, full_name text, evidence text) ON COMMIT DROP;
INSERT INTO ca_0828_plan VALUES
  ('16d01dfa-cbf8-4679-a336-54c8d979cb14', '044bbc32-2a8b-4dc2-ae34-ec2589a95cf9', 'e99ed739-71f2-40f4-b187-010eb710ceab', DATE '2022-01-21', 'day', 'elected', DATE '2025-01-12', 'Edward Alexis O''neill Rosa', 'CEE 2022 special election; took the oath 2022-01-21 (primerahora.com/noticias/gobierno-politica/notas/edward-oneill-rosa-juramenta-como-alcalde-de-guaynabo/)'),
  ('354c323c-17e7-4a3c-8c8d-4583ee723149', '0eccd5a6-04da-454b-9a33-22b507f90d74', '7455a4f4-d358-4544-b198-6711cfea8328', DATE '2021-01-11', 'day', 'elected', DATE '2025-01-12', 'Jaime Alverio Ramos', 'first elected 2020, another person won in 2016: CEE Escrutinio General 2016 (elecciones2016.ceepur.org ALCALDES_Municipios.xml); CEE Escrutinio General 2020 (elecciones2020.ceepur.org ALCALDES_Municipios.xml)'),
  ('fae1ec57-d1d1-4344-8109-9931a344af72', '15a928ea-f37a-4d7e-ae68-4771dc4f0b2f', 'c73cd445-88a1-4f82-a3f9-94f95584e982', DATE '2021-01-11', 'day', 'elected', DATE '2025-01-12', 'Christian Cortés', 'first elected 2020, another person won in 2016: CEE Escrutinio General 2016 (elecciones2016.ceepur.org ALCALDES_Municipios.xml); CEE Escrutinio General 2020 (elecciones2020.ceepur.org ALCALDES_Municipios.xml)'),
  ('a521b1f3-3ca9-4874-9127-25b9af97461d', '16967c31-a321-4734-ab15-85c836e830ec', '6e408542-9533-4401-a8be-4258ca8061a3', DATE '1997-01-01', 'year', 'elected', DATE '2025-01-12', 'Jorge (Georgie) González', 'elected 1996 and at every general election since: electionspuertorico.org municipal results by year (through 2012); CEE Escrutinio General 2016 (elecciones2016.ceepur.org ALCALDES_Municipios.xml); CEE Escrutinio General 2020 (elecciones2020.ceepur.org ALCALDES_Municipios.xml)'),
  ('0b007445-6103-4689-9582-d577c7a72063', '193b02a8-c05e-42a1-9d85-b40d528ca8d5', 'df4ada83-5282-4267-abfa-6df9688efc6e', DATE '2021-01-11', 'day', 'elected', DATE '2025-01-12', 'Ismael (Titi) Rodríguez Ramos', 'first elected 2020, another person won in 2016: CEE Escrutinio General 2016 (elecciones2016.ceepur.org ALCALDES_Municipios.xml); CEE Escrutinio General 2020 (elecciones2020.ceepur.org ALCALDES_Municipios.xml)'),
  ('aa6f1c82-2d7f-4714-b4b0-d9d41ee1f320', '1d5921ca-0e60-4613-9b3e-e21bcc403504', '83daa25c-ba0e-4a2d-8430-f8e8a59f1eea', DATE '2021-01-11', 'day', 'elected', DATE '2025-01-12', 'José Junito Corcino Acevedo', 'first elected 2020, another person won in 2016: CEE Escrutinio General 2016 (elecciones2016.ceepur.org ALCALDES_Municipios.xml); CEE Escrutinio General 2020 (elecciones2020.ceepur.org ALCALDES_Municipios.xml)'),
  ('94c28f79-137b-40c4-947c-2059dfcd3c91', '20a5e146-1902-4fcb-8bf9-049bad38e1fc', '24b31a4f-867f-4ab1-803c-f03564df99aa', DATE '2005-01-01', 'year', 'elected', DATE '2025-01-12', 'Pedro García', 'elected 2004 and at every general election since: electionspuertorico.org municipal results by year (through 2012); CEE Escrutinio General 2016 (elecciones2016.ceepur.org ALCALDES_Municipios.xml); CEE Escrutinio General 2020 (elecciones2020.ceepur.org ALCALDES_Municipios.xml)'),
  ('cb6efd43-2886-47e3-be91-90488832a94d', '264fdcaf-1a65-40ff-a813-5cd2ddef28d0', 'f9c0a61d-e700-4f33-a1fd-1eb87de95f74', DATE '2001-01-01', 'year', 'elected', DATE '2025-01-12', 'Ramón Luis Rivera Cruz', 'elected 2000 and at every general election since: electionspuertorico.org municipal results by year (through 2012); CEE Escrutinio General 2016 (elecciones2016.ceepur.org ALCALDES_Municipios.xml); CEE Escrutinio General 2020 (elecciones2020.ceepur.org ALCALDES_Municipios.xml)'),
  ('cd5a358b-a1c2-4e13-8040-198f72610441', '2a789764-5625-41ae-88f4-f7574217573f', '4884f3ca-7f11-450f-b50e-bbebea437d1b', DATE '2021-01-11', 'day', 'elected', DATE '2025-01-12', 'Ángel Omar Lafuente Amaro', 'first elected 2020, another person won in 2016: CEE Escrutinio General 2016 (elecciones2016.ceepur.org ALCALDES_Municipios.xml); CEE Escrutinio General 2020 (elecciones2020.ceepur.org ALCALDES_Municipios.xml)'),
  ('98ea6c14-9732-435d-8f55-1ecea1017dbe', '2bd6ecdf-b5b5-4bbc-8e29-444874804ceb', '1bcb1eb3-c8a2-4c72-8bf8-0efc5b1d125d', DATE '2022-01-01', 'year', 'elected', DATE '2025-01-12', 'Pedro (Pedrito) Rodríguez González', 'CEE 2022 special election, won 2022-07-16 (primerahora.com/noticias/gobierno-politica/notas/prevalece-pedro-rodriguez-en-la-eleccion-especial-de-trujillo-alto/); oath day not found'),
  ('6b850b82-3015-40cb-a600-11133bfe0453', '389584bd-597f-4ba2-b2d8-8bdafbbd4fd6', '7fc27923-5932-4fef-9155-e4d3256ad53e', DATE '2021-01-11', 'day', 'elected', DATE '2025-01-12', 'Carlos Rubén (Tito) Ramírez Irizarry', 'first elected 2020, another person won in 2016: CEE Escrutinio General 2016 (elecciones2016.ceepur.org ALCALDES_Municipios.xml); CEE Escrutinio General 2020 (elecciones2020.ceepur.org ALCALDES_Municipios.xml)'),
  ('60bfafe6-1cb5-4704-882b-2af90e3065e2', '39ea4fc2-8c50-4d00-94c1-afbaa5654d9f', '2db9e145-2564-4254-b9a4-2ea9a1b50644', DATE '1998-04-01', 'day', 'succeeded', DATE '2025-01-12', 'Jesús E. Colón Berlingeri', 'took the oath 1998-04-01, after his father died in office (primerahora.com/noticias/gobierno-politica/notas/alcalde-de-orocovis-apuesta-al-contacto-directo-con-el-pueblo/)'),
  ('d438d2a9-fc9f-47d7-99c2-96c103e28469', '3e62dcc4-d036-4d7d-becd-701c706840b0', '4a5390e6-4ae9-4665-a18c-a11895c46de7', DATE '2010-08-16', 'day', 'elected', DATE '2025-01-12', 'William Miranda Torres', 'CEE 2010 special election; sworn in 2010-08-16 (Primera Hora, 2010-08-16, cited at en.wikipedia.org/wiki/William_Miranda_Torres)'),
  ('bd3b3c5f-ac2c-41a8-8337-b17628e52d62', '3f6f6379-8261-49fe-b169-1041e3de25c6', '672f67de-4183-44f3-9ac6-67e859e67779', DATE '2013-01-01', 'year', 'elected', DATE '2025-01-12', 'Clemente (Chito) Agosto', 'elected 2012 and at every general election since: electionspuertorico.org municipal results by year (through 2012); CEE Escrutinio General 2016 (elecciones2016.ceepur.org ALCALDES_Municipios.xml); CEE Escrutinio General 2020 (elecciones2020.ceepur.org ALCALDES_Municipios.xml)'),
  ('a1aa0f72-ea91-4dee-a48d-8d82b0a2bb1a', '419a2835-5385-4483-a403-750d14f719d2', '91548dd5-bbfb-4446-93c3-5c6fe6e5346d', DATE '2021-01-11', 'day', 'elected', DATE '2025-01-12', 'Marcos (Marquitos) Valentín Flores', 'first elected 2020, another person won in 2016: CEE Escrutinio General 2016 (elecciones2016.ceepur.org ALCALDES_Municipios.xml); CEE Escrutinio General 2020 (elecciones2020.ceepur.org ALCALDES_Municipios.xml)'),
  ('8cf27079-5bbc-47dd-913f-34e927ebba4a', '422c90e1-3375-4fc1-9d8b-e1f2ed0f7f94', 'a128e1d2-2d7f-4312-a7fd-8611c80e0e66', DATE '2017-01-09', 'day', 'elected', DATE '2025-01-12', 'Angel (Luigi) Torres Ortiz', 'first elected 2016, another person won in 2012: electionspuertorico.org municipal results by year; CEE Escrutinio General 2016 (elecciones2016.ceepur.org ALCALDES_Municipios.xml); CEE Escrutinio General 2020 (elecciones2020.ceepur.org ALCALDES_Municipios.xml)'),
  ('d3343253-07b7-4c7b-a1a2-8d08e62bc669', '47ab16d4-133d-4df7-bb5f-8de6190d0a33', 'f5008d39-bac0-44d1-bc11-2296aafcb06e', DATE '2017-01-09', 'day', 'elected', DATE '2025-01-12', 'Edwin Soto Santiago', 'first elected 2016, another person won in 2012: electionspuertorico.org municipal results by year; CEE Escrutinio General 2016 (elecciones2016.ceepur.org ALCALDES_Municipios.xml); CEE Escrutinio General 2020 (elecciones2020.ceepur.org ALCALDES_Municipios.xml)'),
  ('a5285c94-a006-461f-8f1a-4524a92f1307', '4add3637-9c29-4078-907f-c0d29286b3f3', '874c1678-822c-4fac-bae4-b9d810b047e6', DATE '2001-01-01', 'year', 'elected', DATE '2025-01-12', 'Carlos (Carlitos) López Bonilla', 'elected 2000 and at every general election since: electionspuertorico.org municipal results by year (through 2012); CEE Escrutinio General 2016 (elecciones2016.ceepur.org ALCALDES_Municipios.xml); CEE Escrutinio General 2020 (elecciones2020.ceepur.org ALCALDES_Municipios.xml)'),
  ('c4898476-c1a1-4432-8977-76c2d4587a19', '4d45821a-3ff6-4180-b7aa-def8e31d2a7b', '1d117d23-57ea-4aae-bba8-634e096d0533', DATE '2022-05-22', 'day', 'elected', DATE '2025-01-12', 'O''brain Vázquez Molina', 'CEE 2022 special election; took office Sunday 2022-05-22 (metro.pr, 2022-05-23, "toma posesión como alcalde de Guayama")'),
  ('e75c3ce5-e23e-4c45-93e3-4f728838db95', '4d6ae1c5-8f45-4531-802a-babd575034c6', '4580f57d-edd6-4c36-b672-8c8c2b2dd653', DATE '2013-01-01', 'year', 'elected', DATE '2025-01-12', 'Eric Enrique Bachier Román', 'elected 2012 and at every general election since: electionspuertorico.org municipal results by year (through 2012); CEE Escrutinio General 2016 (elecciones2016.ceepur.org ALCALDES_Municipios.xml); CEE Escrutinio General 2020 (elecciones2020.ceepur.org ALCALDES_Municipios.xml)'),
  ('b81527e5-48c9-40a3-b4ed-db971d71590a', '4eb7db0a-8751-41c6-b544-fd844a642844', '26888084-fe8c-4f30-bb5c-d0fc3d5dcab8', DATE '1987-08-03', 'day', 'succeeded', DATE '2025-01-12', 'Carlos A. López Rivera', 'mayor since August 1987 (Senado de Puerto Rico, R. del S. 346, 2025-10-20); oath 1987-08-03 (en.wikipedia.org/wiki/Carlos_López_Rivera)'),
  ('6e75ea30-9a89-40e7-b03b-08c263261097', '4f700442-20db-4240-abeb-39b9997a452f', '0367100e-83c8-4cea-95b0-86e07592b0d8', DATE '2014-01-01', 'year', 'succeeded', DATE '2025-01-12', 'Ángel (Bori) González Damutd', 'certified by the CEE 2014-09-23 to replace Eduard Rivera Correa (primerahora.com/noticias/gobierno-politica/notas/cee-certifica-a-nuevo-alcalde-de-rio-grande/); oath day not found'),
  ('c333f603-1f6c-46dc-983c-06db18e14668', '4f9f71a1-dff3-4f82-a837-0f2b5cb79e55', 'be0facd1-e9cc-4573-88fc-8b280e7de1a5', DATE '1997-01-01', 'year', 'elected', DATE '2025-01-12', 'Rolando Ortiz', 'elected 1996 and at every general election since: electionspuertorico.org municipal results by year (through 2012); CEE Escrutinio General 2016 (elecciones2016.ceepur.org ALCALDES_Municipios.xml); CEE Escrutinio General 2020 (elecciones2020.ceepur.org ALCALDES_Municipios.xml)'),
  ('da8c9eed-9362-4e73-9a94-a9eccea31bd7', '517b76c8-3464-4757-893d-430bc615c6f3', '788561f2-b375-4562-a4a6-fed8f9988555', DATE '2005-01-01', 'year', 'elected', DATE '2025-01-12', 'Heriberto Vélez Vélez', 'elected 2004 and at every general election since: electionspuertorico.org municipal results by year (through 2012); CEE Escrutinio General 2016 (elecciones2016.ceepur.org ALCALDES_Municipios.xml); CEE Escrutinio General 2020 (elecciones2020.ceepur.org ALCALDES_Municipios.xml)'),
  ('2f2c895b-60fd-49f2-a17e-7190e2c74131', '5bab2f34-eb49-453a-87f7-9ec995fac833', 'e7358988-4a20-454a-b629-f80f773dcbe2', DATE '2021-01-11', 'day', 'elected', DATE '2025-01-12', 'Fabián (Faby) Arroyo Rodríguez', 'first elected 2020, another person won in 2016: CEE Escrutinio General 2016 (elecciones2016.ceepur.org ALCALDES_Municipios.xml); CEE Escrutinio General 2020 (elecciones2020.ceepur.org ALCALDES_Municipios.xml)'),
  ('8bf57201-217f-44ef-b5df-d27ccbc5f1df', '5e9951d6-8108-4cf1-bfe9-092fe3ebe23e', '39a147da-3d3b-4221-9daf-274aa1ebc5f1', DATE '2021-01-11', 'day', 'elected', DATE '2025-01-12', 'Miguel Romero', 'first elected 2020, another person won in 2016: CEE Escrutinio General 2016 (elecciones2016.ceepur.org ALCALDES_Municipios.xml); CEE Escrutinio General 2020 (elecciones2020.ceepur.org ALCALDES_Municipios.xml)'),
  ('aef07ecd-dcb2-4d67-b1e8-ccdeb52b58da', '5f053d76-2f12-455d-b331-a60707b111b6', '2b1f8c97-553a-4927-bb47-18bd2acacb59', DATE '2017-01-09', 'day', 'elected', DATE '2025-01-12', 'Bernardo (Betito) Márquez García', 'first elected 2016, another person won in 2012: electionspuertorico.org municipal results by year; CEE Escrutinio General 2016 (elecciones2016.ceepur.org ALCALDES_Municipios.xml); CEE Escrutinio General 2020 (elecciones2020.ceepur.org ALCALDES_Municipios.xml)'),
  ('5444c6b9-09b5-40eb-8ea8-57e134052f72', '5fde1ef4-0204-486d-bf5e-7e1c1579812e', '903210f1-f30c-4e23-9627-3e4e9d28089f', DATE '2021-01-11', 'day', 'elected', DATE '2025-01-12', 'Luis A. (Luiggi) García Rolón', 'first elected 2020, another person won in 2016: CEE Escrutinio General 2016 (elecciones2016.ceepur.org ALCALDES_Municipios.xml); CEE Escrutinio General 2020 (elecciones2020.ceepur.org ALCALDES_Municipios.xml)'),
  ('646bd54c-f7fa-4638-b35d-880d6f15d191', '616a3253-2901-4437-8161-ae074568d3f8', 'a5397aa3-768e-4148-b784-16645a6d090b', DATE '2021-01-11', 'day', 'elected', DATE '2025-01-12', 'Miraidaliz Rosario Pagán', 'first elected 2020, another person won in 2016: CEE Escrutinio General 2016 (elecciones2016.ceepur.org ALCALDES_Municipios.xml); CEE Escrutinio General 2020 (elecciones2020.ceepur.org ALCALDES_Municipios.xml)'),
  ('457292cb-1cee-4037-998c-85cc890bdf39', '62f111f4-e12d-44db-b10d-ab86b125a413', 'c6809f65-3356-4420-8a48-707d8b4aff85', DATE '2021-01-11', 'day', 'elected', DATE '2025-01-12', 'Maritza Sánchez Neris', 'first elected 2020, another person won in 2016: CEE Escrutinio General 2016 (elecciones2016.ceepur.org ALCALDES_Municipios.xml); CEE Escrutinio General 2020 (elecciones2020.ceepur.org ALCALDES_Municipios.xml)'),
  ('0a1ee506-0387-4ec0-9473-2e3d1922f845', '682e258c-b13e-49e3-abd6-d3b725ad9f5d', '13c64cf2-d94f-4942-a27f-59d4511e8e2d', DATE '2021-12-19', 'day', 'succeeded', DATE '2025-01-12', 'Julio Alicea Vasallo', 'took office 2021-12-19 (primerahora.com, 2026-08-13, "Julio Alicea Vasallo dedicó varias décadas al servicio público")'),
  ('c7b39fd7-a5ac-49bb-8cdc-afffa45df28f', '6b80f160-3428-4ca7-aef1-7b3ff5c8cae8', 'b3e9c435-64d1-41f9-8bdf-f6e47cdd20f0', DATE '2013-01-01', 'year', 'elected', DATE '2025-01-12', 'José E. Gerena Polanco', 'elected 2012 and at every general election since: electionspuertorico.org municipal results by year (through 2012); CEE Escrutinio General 2016 (elecciones2016.ceepur.org ALCALDES_Municipios.xml); CEE Escrutinio General 2020 (elecciones2020.ceepur.org ALCALDES_Municipios.xml)'),
  ('71ef5224-8bf1-44eb-b378-f618ad4ba1e1', '7067a9f5-ee2e-4b34-b9e7-a41b2fa82188', 'e9a2f12f-19b6-426d-93dc-3583e4386c65', DATE '2007-05-10', 'day', 'succeeded', DATE '2025-01-12', 'José Carlos Aponte Dalmau', 'sworn in 2007-05-10 after his father died in office on 2007-05-05 (en.wikipedia.org/wiki/José_Aponte_Dalmau); electionspuertorico.org municipal results by year: elected 2008 on'),
  ('4cb7ac1e-f744-434b-9cd1-92574f60131a', '73fd6aa7-47a3-492e-b7b1-3fd4ac9a5a4e', '38654dd1-aa5b-4e97-964b-469bd3575a26', DATE '2009-01-01', 'year', 'elected', DATE '2025-01-12', 'Miguel (Micky) López', 'elected 2008 and at every general election since: electionspuertorico.org municipal results by year (through 2012); CEE Escrutinio General 2016 (elecciones2016.ceepur.org ALCALDES_Municipios.xml); CEE Escrutinio General 2020 (elecciones2020.ceepur.org ALCALDES_Municipios.xml)'),
  ('8e217e76-9cbd-45cb-b778-4e931d1436fd', '7ed4fec5-bac2-486e-9540-5b2f89115950', '77952c1e-9fd1-4560-ab33-d2fa59a0a4e2', DATE '2021-01-11', 'day', 'elected', DATE '2025-01-12', 'Virgilio Olivera Olivera', 'first elected 2020, another person won in 2016: CEE Escrutinio General 2016 (elecciones2016.ceepur.org ALCALDES_Municipios.xml); CEE Escrutinio General 2020 (elecciones2020.ceepur.org ALCALDES_Municipios.xml)'),
  ('14cbc8f3-9bdb-423a-833a-7bcf1cf42177', '8220e0cc-89a6-4d65-953c-29b65641b674', 'a96647a1-f12e-4623-8f43-c0b8da087818', DATE '2013-01-01', 'year', 'elected', DATE '2025-01-12', 'Rafael Surillo Ruiz', 'elected 2012 and at every general election since: electionspuertorico.org municipal results by year (through 2012); CEE Escrutinio General 2016 (elecciones2016.ceepur.org ALCALDES_Municipios.xml); CEE Escrutinio General 2020 (elecciones2020.ceepur.org ALCALDES_Municipios.xml)'),
  ('a1f3ec43-26ad-412f-a2b4-2231894055c5', '8824dfe8-f20c-4205-817f-7f7be074ddbb', 'eca57dcd-ce5b-4f8f-9e90-9f9c155fa0d9', DATE '2021-01-11', 'day', 'elected', DATE '2025-01-12', 'Miguel (Ricky) Méndez Pérez', 'first elected 2020, another person won in 2016: CEE Escrutinio General 2016 (elecciones2016.ceepur.org ALCALDES_Municipios.xml); CEE Escrutinio General 2020 (elecciones2020.ceepur.org ALCALDES_Municipios.xml)'),
  ('947f813b-7497-4231-ba8e-6ff65d82f0cf', '892b7814-41f8-4fff-8b53-ef66d2f33cb9', 'a5794046-840e-40d6-a72c-d2cbab89e391', DATE '2013-01-01', 'year', 'elected', DATE '2025-01-12', 'Jesús (Jerry) Márquez Rodríguez', 'elected 2012 and at every general election since: electionspuertorico.org municipal results by year (through 2012); CEE Escrutinio General 2016 (elecciones2016.ceepur.org ALCALDES_Municipios.xml); CEE Escrutinio General 2020 (elecciones2020.ceepur.org ALCALDES_Municipios.xml)'),
  ('7082077a-33e7-40b9-b59f-e73d0adefcf3', '8e5f1fda-7419-43e0-93ff-d140c76cdd9a', '92d0b55b-65e8-41a8-8b22-47e1375f6727', DATE '2013-01-01', 'year', 'elected', DATE '2025-01-12', 'Marcos Cruz Molina', 'elected 2012 and at every general election since: electionspuertorico.org municipal results by year (through 2012); CEE Escrutinio General 2016 (elecciones2016.ceepur.org ALCALDES_Municipios.xml); CEE Escrutinio General 2020 (elecciones2020.ceepur.org ALCALDES_Municipios.xml)'),
  ('d6883ad6-3e65-4118-80c6-6232dd8cd40e', '96bb52fe-3d08-4277-9803-cd6f97a2eb61', 'de3e29fa-0a54-46ce-9447-8ed41d253210', DATE '2001-01-01', 'year', 'elected', DATE '2025-01-12', 'Ramón (Ramoncito) Hernández', 'elected 2000 and at every general election since: electionspuertorico.org municipal results by year (through 2012); CEE Escrutinio General 2016 (elecciones2016.ceepur.org ALCALDES_Municipios.xml); CEE Escrutinio General 2020 (elecciones2020.ceepur.org ALCALDES_Municipios.xml)'),
  ('a9d0f0c1-e2bd-406d-8ca7-7ba2372510eb', '9b4977af-4947-410d-9543-686a32f7d6a7', '433489d0-e68c-4bbb-8421-b92b4d98ece9', DATE '2022-01-01', 'year', 'elected', DATE '2025-01-12', 'Karina Nieves Serrano', 'CEE 2022 special election, won 2022-06-12 (primerahora.com/noticias/gobierno-politica/notas/declaran-a-karina-nieves-como-nueva-alcaldesa-de-aguas-buenas/); oath day not found'),
  ('ef92ceb0-6fd9-44fc-aaf6-1165f79ad94d', '9e76084c-a45f-4302-917f-88455734c103', '3e01e04f-0327-4443-abe2-f5a28e3b7b11', DATE '2017-01-09', 'day', 'elected', DATE '2025-01-12', 'José A. Sánchez González', 'first elected 2016, another person won in 2012: electionspuertorico.org municipal results by year; CEE Escrutinio General 2016 (elecciones2016.ceepur.org ALCALDES_Municipios.xml); CEE Escrutinio General 2020 (elecciones2020.ceepur.org ALCALDES_Municipios.xml)'),
  ('72fd4098-acdb-4b93-978f-0eebda1cbda2', 'a287f6c3-6ace-43ed-a928-40800d6f6d23', 'dffaabbf-556c-4e04-b450-4259aba10491', DATE '2021-01-11', 'day', 'elected', DATE '2025-01-12', 'Julio Roldán Concepción', 'first elected 2020, another person won in 2016: CEE Escrutinio General 2016 (elecciones2016.ceepur.org ALCALDES_Municipios.xml); CEE Escrutinio General 2020 (elecciones2020.ceepur.org ALCALDES_Municipios.xml)'),
  ('e21b1cfb-6aa1-43f0-a8f8-9ae49a7eb422', 'a35ef7a5-448a-4e54-aab0-d24832472172', 'a9d41b01-df14-419f-9044-e89645585b5a', DATE '2017-01-09', 'day', 'elected', DATE '2025-01-12', 'Carmen Irene Maldonado González', 'first elected 2016, another person won in 2012: electionspuertorico.org municipal results by year; CEE Escrutinio General 2016 (elecciones2016.ceepur.org ALCALDES_Municipios.xml); CEE Escrutinio General 2020 (elecciones2020.ceepur.org ALCALDES_Municipios.xml)'),
  ('328dbf08-9219-4b5e-adfe-fdb998d9e621', 'a8272d95-444d-47de-9366-9afff3ed2f0f', '2f3f6823-3a67-4b95-b213-9f0f18f4d2a7', DATE '2021-01-11', 'day', 'elected', DATE '2025-01-12', 'Jorge (Jorgito) Pérez', 'first elected 2020, another person won in 2016: CEE Escrutinio General 2016 (elecciones2016.ceepur.org ALCALDES_Municipios.xml); CEE Escrutinio General 2020 (elecciones2020.ceepur.org ALCALDES_Municipios.xml)'),
  ('76e0a05e-4bbf-4bb4-aba5-3f86fe9a8dc8', 'b3f70e96-e16c-44d6-b158-6a8f340a2cd0', '24947983-0139-4423-a2df-f41cd9814917', DATE '2001-01-01', 'year', 'elected', DATE '2025-01-12', 'Juan Carlos García Padilla', 'elected 2000 and at every general election since: electionspuertorico.org municipal results by year (through 2012); CEE Escrutinio General 2016 (elecciones2016.ceepur.org ALCALDES_Municipios.xml); CEE Escrutinio General 2020 (elecciones2020.ceepur.org ALCALDES_Municipios.xml)'),
  ('fb719613-cb13-4fd3-9f0b-d36335292ae5', 'c2da4281-3b54-4a8a-a9cf-b3ea9c7e5e2f', 'd7e9568b-127d-4f34-818c-26dddf7b60af', DATE '2022-01-01', 'year', 'elected', DATE '2025-01-12', 'Carlos E. Román Román', 'CEE 2022 special election, certified 2022-05-03 (ceepur.org/hatillo2022/docs/Certificacion-final-Hatillo.pdf); oath day not found'),
  ('c2975792-f59a-4487-8a1d-5e36b18e950e', 'c3ed7503-e166-437d-ae50-9f742e0d0bc8', 'ea8e01a6-25c4-4b3a-88e1-3fe2d8a2258a', DATE '2020-03-01', 'day', 'succeeded', DATE '2025-01-12', 'José Aníbal (Joey) Meléndez Méndez', 'took the oath 2020-03-01 (elnuevodia.com, 2020-03-01, "El nuevo alcalde de Fajardo juramenta")'),
  ('a7aab2ef-0a46-467c-9a2a-f05ad1f1ef50', 'c6f70c7d-cb0a-4fa7-8f7c-b62f0798508c', 'ee541c40-d908-4cc2-bdd6-740ce8b9b7a6', DATE '2021-01-11', 'day', 'elected', DATE '2025-01-12', 'Jayson (Jay) Martínez', 'first elected 2020, another person won in 2016: CEE Escrutinio General 2016 (elecciones2016.ceepur.org ALCALDES_Municipios.xml); CEE Escrutinio General 2020 (elecciones2020.ceepur.org ALCALDES_Municipios.xml)'),
  ('bad29857-1651-438e-bbcb-551ebe084e44', 'ccee89e6-7a44-4127-a198-44d27aaac874', '87ba1efa-2bbf-4640-83e0-754aa6e0fa14', DATE '2009-01-01', 'year', 'elected', DATE '2025-01-12', 'Orlando Ortiz Chevres', 'elected 2008 and at every general election since: electionspuertorico.org municipal results by year (through 2012); CEE Escrutinio General 2016 (elecciones2016.ceepur.org ALCALDES_Municipios.xml); CEE Escrutinio General 2020 (elecciones2020.ceepur.org ALCALDES_Municipios.xml)'),
  ('bcd1dc1b-1a30-4877-9723-8b961a890b3c', 'cef8af16-c58d-455d-970a-fd5ea527ff8c', 'b7ea3899-8851-4945-8981-573a5fe934f1', DATE '2021-01-11', 'day', 'elected', DATE '2025-01-12', 'Wilfredo (Juny) Ruiz', 'first elected 2020, another person won in 2016: CEE Escrutinio General 2016 (elecciones2016.ceepur.org ALCALDES_Municipios.xml); CEE Escrutinio General 2020 (elecciones2020.ceepur.org ALCALDES_Municipios.xml)'),
  ('936daec6-6a2f-4647-a622-61290e99fa13', 'd750198b-b65c-48b1-aa10-fa853020f9c6', '99a49a4d-e89b-4454-824a-9e8ea1b23925', DATE '2021-01-11', 'day', 'elected', DATE '2025-01-12', 'Samuel Rivera Báez', 'first elected 2020, another person won in 2016: CEE Escrutinio General 2016 (elecciones2016.ceepur.org ALCALDES_Municipios.xml); CEE Escrutinio General 2020 (elecciones2020.ceepur.org ALCALDES_Municipios.xml)'),
  ('d7181f68-f52d-42a6-9b63-28a76943a1be', 'd873644c-789f-4b29-8ccd-d4a563827aa0', '38ea4307-a607-4684-a335-4f60581b3815', DATE '2017-04-29', 'day', 'elected', DATE '2025-01-12', 'Rosachely Rivera Santana', 'CEE 2017 special election; took the oath 2017-04-29 (primerahora.com/noticias/gobierno-politica/notas/rosachely-rivera-juramenta-como-la-primera-alcaldesa-de-gurabo/)'),
  ('1396c994-7df7-49b8-820a-94360fa54c19', 'da5bae19-b7d9-4c90-81e1-6fecfce1b774', '0cda07c9-80ad-41ca-aa84-41a5498bfc8d', DATE '2012-01-01', 'year', 'succeeded', DATE '2025-01-12', 'Wanda (Tata) Soler', 'chosen mayor by party delegates 2012-03-10 after Sol Luis Fontanes left on 2012-03-01 (primerahora.com, 2012-03-11; docs.pr.gov PFEI 2012-03-01); oath day not found'),
  ('1323c51e-4af2-4c56-9d8d-71f4de53fa24', 'e39871a4-fac8-4bbd-82d9-70c130283c23', 'ee2ff52f-08b7-4af6-ba03-8d02d5b1cdad', DATE '2014-07-01', 'day', 'succeeded', DATE '2025-01-12', 'Lornna Soto', 'sworn in 2014-07-01 (Primera Hora, 2014-07-01, "Lornna Soto juramenta como alcaldesa de Canóvanas", cited at en.wikipedia.org/wiki/Lornna_Soto)'),
  ('78684e97-9573-4c47-8250-d00bf767a9d2', 'e4f3f0d7-bb9a-4088-9fce-18c51fadd8cc', '1a175b42-3fbf-4e96-8652-2659357ef1e2', DATE '2021-01-11', 'day', 'elected', DATE '2025-01-12', 'Raúl Rivera Rodríguez', 'first elected 2020, another person won in 2016: CEE Escrutinio General 2016 (elecciones2016.ceepur.org ALCALDES_Municipios.xml); CEE Escrutinio General 2020 (elecciones2020.ceepur.org ALCALDES_Municipios.xml)'),
  ('6e858e83-777e-4bdc-bebb-1b995f8d2aa0', 'e5fd5c20-ea7f-4673-86db-a5e350e70e71', '40a5e85e-6968-4892-8c21-449d5ed0b263', DATE '2021-01-11', 'day', 'elected', DATE '2025-01-12', 'María Vega', 'first elected 2020, another person won in 2016: CEE Escrutinio General 2016 (elecciones2016.ceepur.org ALCALDES_Municipios.xml); CEE Escrutinio General 2020 (elecciones2020.ceepur.org ALCALDES_Municipios.xml)'),
  ('f279a2dc-da86-441a-99f0-906427b3289a', 'e6ed26c3-9270-45c7-8329-e968336c96a6', '75610ddd-79e3-4128-94df-654ec6324376', DATE '2019-11-21', 'day', 'elected', DATE '2025-01-12', 'Elliot Colón Blanco', 'CEE 2019 special election; took the oath 2019-11-21 (primerahora.com, 2019-11-22, "fue juramentado ayer")'),
  ('dd58b258-72e2-442a-bc8b-3adb4aaa38b4', 'e829a165-e098-4c8f-94af-c4d8ef80243a', 'cd73e954-8ea7-420e-9dc8-acb485b3fff8', DATE '2021-01-11', 'day', 'elected', DATE '2025-01-12', 'Edilberto Romero Llovet', 'first elected 2020, another person won in 2016: CEE Escrutinio General 2016 (elecciones2016.ceepur.org ALCALDES_Municipios.xml); CEE Escrutinio General 2020 (elecciones2020.ceepur.org ALCALDES_Municipios.xml)'),
  ('a40ddb54-4482-4b7e-962f-2f444c88212c', 'eb95b7a7-c964-4698-a59f-655556e3a421', '660c9ff0-24fe-451e-a494-e2ba6b27de6d', DATE '2009-01-01', 'year', 'elected', DATE '2025-01-12', 'Willie Alicea Pérez', 'elected 2008 and at every general election since: electionspuertorico.org municipal results by year (through 2012); CEE Escrutinio General 2016 (elecciones2016.ceepur.org ALCALDES_Municipios.xml); CEE Escrutinio General 2020 (elecciones2020.ceepur.org ALCALDES_Municipios.xml)'),
  ('45e485fa-b1d1-4076-8438-37f00a870d5b', 'ebfb7700-e0ac-429c-a69e-d71f15ad3d5f', '62338e7c-44cd-424e-97ac-9e7afef92b91', DATE '2017-01-09', 'day', 'elected', DATE '2025-01-12', 'Julia M. Nazario Fuentes', 'first elected 2016, another person won in 2012: electionspuertorico.org municipal results by year; CEE Escrutinio General 2016 (elecciones2016.ceepur.org ALCALDES_Municipios.xml); CEE Escrutinio General 2020 (elecciones2020.ceepur.org ALCALDES_Municipios.xml)'),
  ('d7cb30ab-4f7e-4eff-a9f3-91e2ad185e39', 'ee05c69d-03ed-43a8-9c01-633be48c975e', '35e6d57b-99a9-4d99-b739-d8b12601c2b1', DATE '2001-01-01', 'year', 'elected', DATE '2025-01-12', 'Alfredo (Papo) Alejandro Carrión', 'elected 2000 and at every general election since: electionspuertorico.org municipal results by year (through 2012); CEE Escrutinio General 2016 (elecciones2016.ceepur.org ALCALDES_Municipios.xml); CEE Escrutinio General 2020 (elecciones2020.ceepur.org ALCALDES_Municipios.xml)'),
  ('a7f838a3-d2da-4297-b1a0-7bb9bb54245b', 'ef5364dc-30bc-4015-8b01-3db359479541', '37410ac7-9687-4d2a-9d90-2ca086266412', DATE '2021-01-11', 'day', 'elected', DATE '2025-01-12', 'José Hiram Soto Rivera', 'first elected 2020, another person won in 2016: CEE Escrutinio General 2016 (elecciones2016.ceepur.org ALCALDES_Municipios.xml); CEE Escrutinio General 2020 (elecciones2020.ceepur.org ALCALDES_Municipios.xml)'),
  ('40325b4e-f67f-468f-82ee-c4acc3462552', 'f399af70-630d-4e96-8be6-d2f2695e0bc0', '8d7051c5-8527-4149-8b11-9d351bfc520d', DATE '2021-01-11', 'day', 'elected', DATE '2025-01-12', 'Kabir Solares García', 'first elected 2020, another person won in 2016: CEE Escrutinio General 2016 (elecciones2016.ceepur.org ALCALDES_Municipios.xml); CEE Escrutinio General 2020 (elecciones2020.ceepur.org ALCALDES_Municipios.xml)'),
  ('eb51f6f7-6f0b-4f4d-a97a-f379ecd84e5c', 'f3cf9e4a-e4fc-46e8-905c-1075363e2a59', 'bb6bfc7f-6019-41b9-9887-9bda38ba47bc', DATE '2021-01-11', 'day', 'elected', DATE '2025-01-12', 'Jorge Morales Wiscovitch (Jorgito)', 'first elected 2020, another person won in 2016: CEE Escrutinio General 2016 (elecciones2016.ceepur.org ALCALDES_Municipios.xml); CEE Escrutinio General 2020 (elecciones2020.ceepur.org ALCALDES_Municipios.xml)'),
  ('2b8758d0-ff5c-4ccd-8d92-30749c37f2b6', 'fbf9878e-48a8-47c3-b6fd-4d4395330c50', '275327ba-13b4-4150-bd14-fb3d002d8d64', DATE '2013-01-01', 'year', 'elected', DATE '2025-01-12', 'Karilyn Bonilla Colón', 'elected 2012 and at every general election since: electionspuertorico.org municipal results by year (through 2012); CEE Escrutinio General 2016 (elecciones2016.ceepur.org ALCALDES_Municipios.xml); CEE Escrutinio General 2020 (elecciones2020.ceepur.org ALCALDES_Municipios.xml)'),
  ('1523a1ef-ee05-49f8-a947-7b8ab3e127fd', 'fc1b0959-4ae2-4b4c-aae5-ee1275666306', '928b1dc1-b899-4e1e-92e2-df6edb248faf', DATE '2020-03-13', 'day', 'succeeded', DATE '2025-01-12', 'Gabriel (Gaby) Hernández', 'took the oath 2020-03-13 (primerahora.com, 2020-03-12, "juramenta mañana viernes como alcalde en propiedad"; en.wikipedia.org/wiki/Gabriel_Hernández-Rodríguez)'),
  ('1f7b2609-2bc2-4578-bf4c-21f47186a676', '2c15fc45-3e79-4061-b4b0-f1ca847e3fa4', 'da184d1e-4ec6-4af9-b744-1634f5295042', DATE '2015-01-06', 'day', 'elected', DATE '2025-01-02', 'Aumua Amata Coleman Radewagen', 'unitedstates/congress-legislators legislators-current.json, terms listed without a break'),
  ('44f88725-de8e-4016-b0f8-dd278bfc7f6e', '2804ab49-5972-4c25-8e60-8331adbfa3c2', '2cb35593-ffae-426a-945f-5c5a49a2e0b6', DATE '2015-01-06', 'day', 'elected', DATE '2025-01-02', 'Stacey E. Plaskett', 'unitedstates/congress-legislators legislators-current.json, terms listed without a break'),
  ('f5620807-4b09-467e-a8b0-759570bd0fc7', '2871900f-ebd6-4171-8800-a0f2acb9cde0', '46e14d42-6e42-42b8-bdab-c6e06786609b', DATE '2023-01-03', 'day', 'elected', DATE '2025-01-02', 'James C. Moylan', 'unitedstates/congress-legislators legislators-current.json, terms listed without a break'),
  ('f4073c61-0f8a-4a33-8a67-8fd45b445e81', '8f96e89b-7ce9-47ce-b6c0-9504cd9f9571', 'a9c8c925-fd66-471d-82db-dcf323315263', DATE '2021-01-07', 'day', 'elected', DATE '2025-01-08', 'Joseph D. Kenney', 'council.nh.gov/history-executive-council/former-councilors lists Michael J. Cryans for 2019-2021; the five councilors incl. Kenney were sworn in 2021-01-07 (patch.com/new-hampshire/concord-nh/sununu-sworn-protesters-gather-outside-state-house); also on the 2023 roster (mm.nh.gov ecd-all-2023.pdf); his 2014-2019 service ended in between'),
  ('934905d7-132b-4f13-8e0b-bb8a61122cc1', '6893bbb8-9844-4d3f-8423-506f23d4c3c1', '1f01ab95-b9a9-489c-8719-8d471af18779', DATE '2021-01-07', 'day', 'elected', DATE '2025-01-08', 'Janet Stevens', 'council.nh.gov/history-executive-council/former-councilors lists Russell E. Prescott for 2019-2021; the five councilors incl. Stevens were sworn in 2021-01-07 (patch.com/new-hampshire/concord-nh/sununu-sworn-protesters-gather-outside-state-house); also on the 2023 roster (mm.nh.gov ecd-all-2023.pdf)'),
  ('8ac416ed-44e2-4371-8532-78bed2dcb8f7', '536a4a56-4a91-437b-bac8-362c13c3042d', '55b8693c-992a-4ced-b635-2c299fd04adb', DATE '2021-01-07', 'day', 'elected', DATE '2025-01-08', 'David K. Wheeler', 'council.nh.gov/history-executive-council/former-councilors lists Debora Pignatelli for 2019-2021; the five councilors incl. Wheeler were sworn in 2021-01-07 (patch.com/new-hampshire/concord-nh/sununu-sworn-protesters-gather-outside-state-house); also on the 2023 roster (mm.nh.gov ecd-all-2023.pdf); his 2001-2005, 2011-2013 and 2015-2019 service ended in between'),
  ('c561c1dc-4dc8-4f4b-b30f-cb66a1e78713', '0b238307-a895-4c2c-9d18-ba4f89b38b68', '595b1c5b-49a2-4e90-9748-fca324e584d9', DATE '2007-08-01', 'day', 'elected', DATE '2017-07-31', 'Annette Ziegler', 'wicourts.gov/courts/supreme/justices/ziegler.htm: "elected to the Wisconsin Supreme Court in 2007 and reelected in 2017"; ten-year terms run Aug 1 - Jul 31');

CREATE TEMP TABLE ca_0828_people ON COMMIT DROP AS
SELECT politician_id FROM ca_0828_plan UNION SELECT 'ae8e525b-63e6-4505-bfde-2ebd88cecdc2'::uuid
UNION SELECT 'c1f3ab20-5e39-4e21-adfe-048067a888e1'::uuid;

-- P1: every current term is the one the plan was built on, with nothing earlier for that person in that office.
DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n
    FROM ca_0828_plan pl
    JOIN essentials.office_terms t ON t.id = pl.current_term_id AND t.office_id = pl.office_id
         AND t.politician_id = pl.politician_id AND t.term_start = pl.last_day + 1
    JOIN essentials.politicians p ON p.id = pl.politician_id AND p.full_name = pl.full_name
   WHERE NOT EXISTS (SELECT 1 FROM essentials.office_terms e WHERE e.office_id = pl.office_id
                        AND e.politician_id = pl.politician_id AND e.id <> pl.current_term_id);
  IF n <> 74 THEN RAISE EXCEPTION 'CA_0828 P1: % of 74 people are held as planned', n; END IF;
END $$;

-- @incumbency-decision: gated — adds past terms for 74 people and moves two starts; the guard compares their race rows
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
   AND rc.politician_id IN (SELECT politician_id FROM ca_0828_people);


INSERT INTO essentials.office_terms (office_id, politician_id, term_start, term_end, start_precision, how_started, how_ended, source)
SELECT office_id, politician_id, first_start, last_day, first_precision, how_started, 'term_expired', 'CA_0828: ' || evidence
  FROM ca_0828_plan;

UPDATE essentials.office_terms
   SET term_start = DATE '2014-08-18', source = source || ' | CA_0828: Chief Justice since 2014-08-18 (times.courts.in.gov/2014/10/03/all-courts-shall-be-open); joined the court 2012-11-07'
 WHERE id = 'af7aadc7-f73a-4fb6-91a0-0fa9f6dce6e0' AND term_start = DATE '2012-11-07';

UPDATE essentials.office_terms
   SET term_start = DATE '2011-01-01', start_precision = 'day', source = source || ' | CA_0828: first in the House in the 2011 session (Principal Clerk session lists, ncleg.gov/Members/MemberList/H)'
 WHERE id = 'c3c256d5-3218-47e3-9a20-836932fc8c85' AND term_start = DATE '2010-01-01';

DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM ca_0828_people;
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


-- P2: the rows landed, touch the current term without a gap, and the judge moved.
DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM ca_0828_plan pl
    JOIN essentials.office_terms t ON t.office_id = pl.office_id AND t.politician_id = pl.politician_id
         AND t.term_start = pl.first_start AND t.term_end = pl.last_day AND t.source LIKE 'CA_0828: %'
    JOIN essentials.office_current_holder och ON och.office_id = pl.office_id AND och.politician_id = pl.politician_id
         AND och.term_start = pl.last_day + 1;
  IF n <> 74 THEN RAISE EXCEPTION 'CA_0828 P2: % of 74 earlier rows are in place', n; END IF;
  SELECT count(*) INTO n FROM essentials.office_terms WHERE id = 'af7aadc7-f73a-4fb6-91a0-0fa9f6dce6e0' AND term_start = DATE '2014-08-18';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0828 P2: Chief Justice Rush did not move'; END IF;
  SELECT count(*) INTO n FROM essentials.office_terms WHERE id = 'c3c256d5-3218-47e3-9a20-836932fc8c85' AND term_start = DATE '2011-01-01';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0828 P2: Torbett did not move'; END IF;
END $$;

COMMIT;
