-- CA_0496_bioguide_name_rows_confirmed.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-05.
--
-- =============================================================================
-- CA_0496: raise 48 of the 60 name-matched bioguide rows in the id map, each confirmed by a second fact
-- =============================================================================
-- WHY: ADR 0009 § 1 and § 4 (docs/adr/0009-person-id-standard.md). CA_0467 put every bioguide id into
-- essentials.legislative_politician_id_map; 60 rows stayed match_method 'name' because no seat in our data could
-- confirm them (former members of Congress now in other offices, and people whose only federal term with us starts
-- in 2027). Task ID-2b moves every reader of politicians.bioguide_id to TRUSTED map rows (seat, id_crosswalk,
-- manual), which would stop the 60 reaching the federal loaders and Stage 5. 35 of them hold 149,192 federal votes
-- (house-clerk + voteview) today. Chris Andrews chose (2026-12-05): check them first, then switch.
--
-- CHECK (2026-12-05; read-only; files in the local planning folder, .planning/research/bill-history/id2b/):
--   wikidata (36 rows, -> 'manual'): Wikidata's item for the bioguide id (property P1157) lists, under "position
--     held" (P39), the office we hold for the person, in the same state and overlapping in time. Rule per kind
--     (governor / attorney general / lieutenant governor / treasurer + state name; U.S. cabinet title; state
--     house or senate + state name, not a U.S. House seat; mayor + city; county supervisor). Every pairing below was
--     also read by eye.
--   fec (7 rows, -> 'id_crosswalk'): an FEC candidate id held for the person in
--     transparent_motivations.fec_candidate_ids with status 'confirmed' is listed for the bioguide id in
--     unitedstates/congress-legislators (id.fec). needs_review FEC ids count for nothing.
--   page (5 rows, -> 'manual'): the official page of the office we hold for the person (for Elaine Luria, her 2026
--     campaign page for the VA-2 seat we hold her in) states the same service in Congress that congress-legislators
--     records for the id. Each page fetched with curl and read 2026-12-05; URL in the row's source.
--   POSITIVE CONTROL (watched): every person paired with the NEXT person's bioguide id (60 wrong pairs). The first
--     run confirmed 8: the FEC rule was reading FEC ids through the bioguide under test. Fixed to read FEC ids by
--     politician; the control then confirmed 0 of 60 and the real run 43 of 60 (36 wikidata + 7 fec).
--   NOT RAISED (12 stay 'name'): Cori Bush, Bob Good, Van Hilleary, Greg Lopez, Katie Porter (no office with us);
--     John Bryant, Rob Bishop, Tom Garrett (state legislators: Wikidata's state-house entries end before 2023 and
--     their legislature pages do not mention Congress); Melissa Bean, Mary Peltola (2027 federal seats: re-run the
--     CA_0467 seat check once congress-legislators publishes the 120th Congress roster); Mike Rogers, John
--     Sununu (Senate candidates). A House Historian page proves the former member, not that our row is that person.
--
-- WHAT THIS DOES: for the 48 listed rows only, sets match_method ('manual' or 'id_crosswalk' as listed), appends the
--   confirming fact to source and sets verified_at now(). OLD VALUES: match_method 'name' and source
--   'https://unitedstates.github.io/congress-legislators/ legislators-current.json + legislators-historical.json (read 2026-12-04): id and surname agree, no seat to check (CA_0467)' on every listed row;
--   each row's old verified_at is the last column of the list. Writes nothing else; politicians.bioguide_id is not
--   touched (the id does not change). Idempotent: a re-run updates 0 rows and the gate passes.
--
-- Rows: Kelly Ayotte A000368, Colin Allred A000376, Kelly Armstrong A000377, Xavier Becerra B000287, Sherrod Brown B000944, Shelley Berkley B001231, Max Burns B001249, Karen Ruth Bass B001270, Anthony G. Brown B001304, Mike Braun B001310, Jerry Carl C001054, Doug Collins C001093, Sheila Cherfilus-McCormick C001127, Mike DeWine D000294, Sean Duffy D000614, Ron DeSantis D000621, Antonio Delgado D000630, Keith Ellison E000288, John Fleming F000456, Alan Grayson G000556, Tim Griffin G000567, Tulsi Gabbard G000571, Jenniffer González-Colón G000582, Greg Gianforte G000584, Janice Hahn H001063, Denny Heck H001064, Jeff Jackson J000308, Raul Labrador L000573, Jeff Landry L000574, Michelle Lujan Grisham L000580, Elaine Luria L000591, Kelly Loeffler L000594, Jerry McNerney M001166, Markwayne Mullin M001190, Ben McAdams M001209, Jared Polis P000598, Laura Richardson R000581, Todd Rokita R000592, Marco Rubio R000595, Hilda L. Solis S001153, Jean Schmidt S001164, Eric Swalwell S001193, Mikie Sherrill S001207, Abigail Spanberger S001209, J.D. Vance V000137, Tim Walz W000799, Michael Waltz W000823, Lee Zeldin Z000017.
--
-- GATE: before — every listed row still exists with the listed politician, id and old value (or is already raised by
--   this file). After — every listed row carries its listed method and this file's tag in source.
--
-- DRY RUN: node scripts/dry-run-migration.mjs migrations/CA_0496_bioguide_name_rows_confirmed.sql
-- Dry run on prod 2026-12-05: INSERT 48 (list), UPDATE 48, gate OK, 12 bioguide rows still name-made, rolled back.
--   Gate controls on tampered copies (each watched failing): one listed id changed (A000368 -> A000369) -> PRE
--   failed naming A000369; the UPDATE made to skip A000368 -> POST failed naming A000368.
-- APPLIED 2026-12-05 on Chris Andrews's yes: INSERT 48, UPDATE 48. After: bioguide rows seat 541, manual 41,
-- id_crosswalk 7, name 12.
-- =============================================================================

BEGIN;

CREATE TEMP TABLE ca0496_rows (
  map_id uuid PRIMARY KEY, pid uuid NOT NULL, bioguide text NOT NULL,
  rule text NOT NULL CHECK (rule IN ('wikidata', 'fec', 'page')),
  new_method text NOT NULL CHECK (new_method IN ('manual', 'id_crosswalk')),
  detail text NOT NULL, old_verified_at timestamptz
) ON COMMIT DROP;

INSERT INTO ca0496_rows (map_id, pid, bioguide, rule, new_method, detail, old_verified_at) VALUES
  ('4591b8d6-dc78-420e-ab7c-2734bec756e4', '13d45047-8183-46bd-a04a-5f5420b710cc', 'A000368', 'wikidata', 'manual', 'Wikidata Q22354 (bioguide A000368) lists office ''Governor of New Hampshire New Hampshire [2025-01-09..None]'', the office we hold for this person: Governor (STATE_EXEC NH New Hampshire Governor 2025-01-09..None)', '2026-12-04T22:27:53.238Z'),
  ('84116b4a-64f2-4128-9627-b45c7b497810', '1154e2d5-41b8-444d-b8f0-d9957999d6e7', 'A000376', 'fec', 'id_crosswalk', 'FEC id H8TX32098 is confirmed for this person in transparent_motivations.fec_candidate_ids and listed for bioguide A000376 in congress-legislators', '2026-12-04T22:27:53.238Z'),
  ('b5289020-38a2-488c-9638-3f12ab8c5f71', '7544a9ec-53aa-4ed1-86a3-5f5f4d399544', 'A000377', 'wikidata', 'manual', 'Wikidata Q50362353 (bioguide A000377) lists office ''Governor of North Dakota North Dakota [2024-12-15..None]'', the office we hold for this person: Governor (STATE_EXEC ND North Dakota Governor 2024-12-15..None)', '2026-12-04T22:27:53.238Z'),
  ('3d594e73-53ce-4fb3-be79-5b74efc469fc', '0f74219c-7d10-4d29-85fe-0f1d834df8a7', 'B000287', 'wikidata', 'manual', 'Wikidata Q1855840 (bioguide B000287) lists office ''Governor of California California [2027-01-04..None]'', the office we hold for this person: Governor (STATE_EXEC CA California 2027-01-04..None)', '2026-12-04T22:27:53.238Z'),
  ('f76200aa-8edc-434c-a4e6-57a39eef7a9a', '56603da5-e7ad-48a9-8c77-259513869ed4', 'B000944', 'fec', 'id_crosswalk', 'FEC id S6OH00163 is confirmed for this person in transparent_motivations.fec_candidate_ids and listed for bioguide B000944 in congress-legislators', '2026-12-04T22:27:53.238Z'),
  ('f4f217ac-978b-4429-bc14-b057c19b39b1', '2568b40c-a517-4eaa-b0da-eb946f9b6df9', 'B001231', 'page', 'manual', 'the official page of the office we hold for this person states the same service in Congress: https://www.lasvegasnevada.gov/Government/Mayor-City-Council/Mayor (fetched and read 2026-12-05)', '2026-12-04T22:27:53.238Z'),
  ('92d36316-2e78-4898-8dee-1c1fbf4ad77d', 'f410dd08-b72f-416c-bde0-bf83b5af00ed', 'B001249', 'wikidata', 'manual', 'Wikidata Q1912332 (bioguide B001249) lists office ''member of the Georgia State Senate Georgia [2021-01-11..None]'', the office we hold for this person: Senator (STATE_UPPER ga State Senate District 23 None..None)', '2026-12-04T22:27:53.238Z'),
  ('bcb4e073-803e-4af1-a378-96b676877dea', '21c9e711-fb18-4afb-884f-08acd2b598ba', 'B001270', 'wikidata', 'manual', 'Wikidata Q461739 (bioguide B001270) lists office ''mayor of Los Angeles Los Angeles [2022-12-12..None]'', the office we hold for this person: Mayor (LOCAL_EXEC CA Los Angeles city 2022-12-12..2026-12-13)', '2026-12-04T22:27:53.238Z'),
  ('ec721dd8-3963-4489-b87a-0150472d2f0d', '60329719-1d5b-4bb4-8295-38ea18f6f378', 'B001304', 'wikidata', 'manual', 'Wikidata Q4772558 (bioguide B001304) lists office ''Attorney General of Maryland Maryland [2023-01-03..None]'', the office we hold for this person: Attorney General (STATE_EXEC MD Maryland Attorney General None..None)', '2026-12-04T22:27:53.238Z'),
  ('7847a275-051e-4d10-8c00-7e02c81d97c8', 'a73e7a2a-48b0-4636-8fa4-5324ede65833', 'B001310', 'wikidata', 'manual', 'Wikidata Q42804470 (bioguide B001310) lists office ''Governor of Indiana Indiana [2025-01-13..None]'', the office we hold for this person: Indiana Governor (STATE_EXEC IN Indiana Governor 2025-01-13..None)', '2026-12-04T22:27:53.238Z'),
  ('44013794-9ea9-414c-9431-0fb181e584b7', '6a04d1f3-1065-45cb-9084-60906a70383b', 'C001054', 'fec', 'id_crosswalk', 'FEC id H0AL01055 is confirmed for this person in transparent_motivations.fec_candidate_ids and listed for bioguide C001054 in congress-legislators', '2026-12-04T22:27:53.238Z'),
  ('37caf327-d5a8-4130-b1a0-e04f9649e7df', '00d1924e-50d9-485c-8e35-f3856553fdf9', 'C001093', 'wikidata', 'manual', 'Wikidata Q3162841 (bioguide C001093) lists office ''United States Secretary of Veterans Affairs United States [2025-02-05..None]'', the office we hold for this person: Secretary of Veterans Affairs (NATIONAL_EXEC  United States 2025-02-04..None)', '2026-12-04T22:27:53.238Z'),
  ('7e8ffac0-fb88-49aa-b3f2-3bfb718be59a', '3768a470-ae44-4621-bb46-7596653d2cf4', 'C001127', 'fec', 'id_crosswalk', 'FEC id H8FL20032 is confirmed for this person in transparent_motivations.fec_candidate_ids and listed for bioguide C001127 in congress-legislators', '2026-12-04T22:27:53.238Z'),
  ('9be98381-9a38-4853-a906-137b15907acf', '9739fb00-209f-4ed0-ad06-b9d97d74ced1', 'D000294', 'wikidata', 'manual', 'Wikidata Q1363468 (bioguide D000294) lists office ''Governor of Ohio Ohio [2019-01-14..2027-01-11]'', the office we hold for this person: Governor (STATE_EXEC OH Ohio Governor 2019-01-14..None)', '2026-12-04T22:27:53.238Z'),
  ('8146160c-c4b9-4327-b9bc-f63ec19a8a42', 'becbb10c-fc9a-4125-9650-caec79be0d46', 'D000614', 'wikidata', 'manual', 'Wikidata Q1729888 (bioguide D000614) lists office ''United States Secretary of Transportation United States [2025-01-28..None]'', the office we hold for this person: Secretary of Transportation (NATIONAL_EXEC  United States 2025-01-28..None)', '2026-12-04T22:27:53.238Z'),
  ('a05f6c7c-c507-43cb-a01c-3560b3b39bd9', '358d0829-8d2b-46ea-9af2-251f48960014', 'D000621', 'wikidata', 'manual', 'Wikidata Q3105215 (bioguide D000621) lists office ''Governor of Florida Florida [2019-01-08..2027-01-05]'', the office we hold for this person: Governor (STATE_EXEC FL Florida Governor 2019-01-08..None)', '2026-12-04T22:27:53.238Z'),
  ('7bf31f00-b22f-4d2b-9a01-2f1f0016ae74', 'ff090074-25d8-4db5-96e8-c60de6893e6d', 'D000630', 'wikidata', 'manual', 'Wikidata Q60428696 (bioguide D000630) lists office ''Lieutenant Governor of New York New York [2022-05-25..None]'', the office we hold for this person: Lieutenant Governor (STATE_EXEC NY New York Lieutenant Governor None..None)', '2026-12-04T22:27:53.238Z'),
  ('96989f3c-6278-456e-922a-331776209168', '9b7310b5-d12f-419d-af87-6ad834a1055a', 'E000288', 'wikidata', 'manual', 'Wikidata Q40589 (bioguide E000288) lists office ''Minnesota Attorney General Minnesota [2019-01-07..None]'', the office we hold for this person: Attorney General (STATE_EXEC MN Minnesota Attorney General None..None)', '2026-12-04T22:27:53.238Z'),
  ('34d0cfd3-09cd-4869-89da-dd833cf6bc0e', 'a750bce8-a3ec-45fb-9812-5bb6f726e32f', 'F000456', 'wikidata', 'manual', 'Wikidata Q1699486 (bioguide F000456) lists office ''Louisiana State Treasurer Louisiana [None..None]'', the office we hold for this person: Treasurer (STATE_EXEC LA Louisiana Treasurer None..None)', '2026-12-04T22:27:53.238Z'),
  ('a7c8897f-0a1e-4edc-8332-dce2836bfaff', '76946887-bbad-4f41-82f0-223e2d0b2545', 'G000556', 'fec', 'id_crosswalk', 'FEC id H6FL08213 is confirmed for this person in transparent_motivations.fec_candidate_ids and listed for bioguide G000556 in congress-legislators', '2026-12-04T22:27:53.238Z'),
  ('3ae0b582-ee16-460e-a7bf-69b074f8559a', '9298415e-b8e5-4ccf-9f2a-b9366dd8ca1a', 'G000567', 'wikidata', 'manual', 'Wikidata Q2435200 (bioguide G000567) lists office ''Attorney General of Arkansas Arkansas [2023-01-10..None]'', the office we hold for this person: Attorney General (STATE_EXEC AR Arkansas Attorney General None..None)', '2026-12-04T22:27:53.238Z'),
  ('20fa6499-ce6e-47ea-83fa-7252bc862591', '9a203de1-f2dc-46d6-86d1-ee40562a79c6', 'G000571', 'wikidata', 'manual', 'Wikidata Q32620 (bioguide G000571) lists office ''Director of National Intelligence United States [2025-02-12..2026-06-30]'', the office we hold for this person: Director of National Intelligence (NATIONAL_EXEC  United States 2025-02-12..None)', '2026-12-04T22:27:53.238Z'),
  ('924e48b3-8455-43df-87be-d6313ab1dd8e', '1d10c52b-e94a-40a2-a3bf-5f6ae8169818', 'G000582', 'wikidata', 'manual', 'Wikidata Q16215793 (bioguide G000582) lists office ''Governor of Puerto Rico Puerto Rico [2025-01-02..None]'', the office we hold for this person: Governor (STATE_EXEC pr Puerto Rico Governor 2025-01-02..None)', '2026-12-04T22:27:53.238Z'),
  ('24389913-587d-442b-81cc-cbfbdfa74016', '1021e185-125e-4004-91bb-436a9727e4a9', 'G000584', 'wikidata', 'manual', 'Wikidata Q5605607 (bioguide G000584) lists office ''Governor of Montana Montana [2021-01-04..None]'', the office we hold for this person: Governor (STATE_EXEC MT Montana Governor 2021-01-04..None)', '2026-12-04T22:27:53.238Z'),
  ('8acd0fd9-c90f-4c87-ab57-e8c83f3710f0', '6640a2dd-0f1d-4f3e-a794-23e3cc716ae6', 'H001063', 'wikidata', 'manual', 'Wikidata Q512071 (bioguide H001063) lists office ''board of supervisors  [2016-01-01..None]'', the office we hold for this person: Supervisor (COUNTY CA District 4 2016-12-01..None)', '2026-12-04T22:27:53.238Z'),
  ('23049772-1629-4e97-87b8-5c531be9007c', '57b3e9b1-1df0-4bc1-b10b-7005eca4593a', 'H001064', 'page', 'manual', 'the official page of the office we hold for this person states the same service in Congress: https://ltgov.wa.gov/aboutdenny (fetched and read 2026-12-05)', '2026-12-04T22:27:53.238Z'),
  ('e62471b7-7b88-4d54-ac08-e67d7eab244d', '8e0122c2-8bcb-4114-87e6-faa72d5d5125', 'J000308', 'wikidata', 'manual', 'Wikidata Q17183308 (bioguide J000308) lists office ''North Carolina Attorney General North Carolina [2025-01-01..None]'', the office we hold for this person: Attorney General (STATE_EXEC NC North Carolina Attorney General None..None)', '2026-12-04T22:27:53.238Z'),
  ('649480df-ceb3-457d-b587-8d4648d827a7', 'e0bab0e6-dc32-4d68-a479-0f59a79c0cf4', 'L000573', 'wikidata', 'manual', 'Wikidata Q555393 (bioguide L000573) lists office ''Idaho Attorney General Idaho [2023-01-02..None]'', the office we hold for this person: Attorney General (STATE_EXEC ID Idaho Attorney General None..2027-01-03)', '2026-12-04T22:27:53.238Z'),
  ('7229babd-a880-4c71-90d3-dd078aa49938', 'c2a6cf9d-deb7-4ec7-9f97-cf300da8da6c', 'L000574', 'wikidata', 'manual', 'Wikidata Q1686330 (bioguide L000574) lists office ''Governor of Louisiana Louisiana [2024-01-08..None]'', the office we hold for this person: Governor (STATE_EXEC LA Louisiana Governor 2024-01-08..None)', '2026-12-04T22:27:53.238Z'),
  ('9f6e0df6-766d-4f35-8054-52a77667c306', 'd23c3cc7-61e8-4dc3-8a5a-9347546dc0f2', 'L000580', 'wikidata', 'manual', 'Wikidata Q3917203 (bioguide L000580) lists office ''Governor of New Mexico New Mexico [2019-01-01..2027-01-01]'', the office we hold for this person: Governor (STATE_EXEC NM New Mexico Governor 2019-01-01..2026-12-31)', '2026-12-04T22:27:53.238Z'),
  ('054bba57-2de0-4026-ba15-36894e1ae3ea', '2a22bd69-fd7a-4782-9057-4647fdb4e7cb', 'L000591', 'page', 'manual', 'the official page of the office we hold for this person states the same service in Congress: https://elaineforcongress.com/about/ (fetched and read 2026-12-05)', '2026-12-04T22:27:53.238Z'),
  ('7bd726f6-773f-4667-9ca5-c86755e5359e', 'ba3d9cfd-9c80-45cc-9c25-b66471f0e3b7', 'L000594', 'wikidata', 'manual', 'Wikidata Q76570207 (bioguide L000594) lists office ''Administrator of the Small Business Administration United States [2025-02-20..None]'', the office we hold for this person: Administrator of the Small Business Administration (NATIONAL_EXEC  United States 2025-02-19..None)', '2026-12-04T22:27:53.238Z'),
  ('9ab9a3bf-baa5-4873-bdaf-d2ad3d20625c', '0267f457-cd3f-4790-b0c8-76ec616de3f0', 'M001166', 'page', 'manual', 'the official page of the office we hold for this person states the same service in Congress: https://sd05.senate.ca.gov/about/biography (fetched and read 2026-12-05)', '2026-12-04T22:27:53.238Z'),
  ('101d5366-cec1-409d-8b2d-0a828247aa02', '6fccd939-1a0f-4aca-8114-bcc28ef7f8bb', 'M001190', 'wikidata', 'manual', 'Wikidata Q3448772 (bioguide M001190) lists office ''United States Secretary of Homeland Security United States [2026-03-24..None]'', the office we hold for this person: Secretary of Homeland Security (NATIONAL_EXEC  United States None..None)', '2026-12-04T22:27:53.238Z'),
  ('5adc5449-6c57-4896-826a-b678684d0402', 'b78f058c-94de-4081-91fb-86ab7badb2fb', 'M001209', 'fec', 'id_crosswalk', 'FEC id H8UT04053 is confirmed for this person in transparent_motivations.fec_candidate_ids and listed for bioguide M001209 in congress-legislators', '2026-12-04T22:27:53.238Z'),
  ('d22a00f3-1046-4896-9e46-264023e816dc', 'ea2ea8af-7b16-48da-a70f-9752b0ca0db8', 'P000598', 'wikidata', 'manual', 'Wikidata Q935734 (bioguide P000598) lists office ''Governor of Colorado Colorado [2019-01-08..2027-01-12]'', the office we hold for this person: Governor (STATE_EXEC CO Colorado Governor 2019-01-08..2027-01-11)', '2026-12-04T22:27:53.238Z'),
  ('bb11c2be-7541-4068-8fb1-bb05b19e7908', '9edc0c37-f213-4aae-9212-c9cb4780d854', 'R000581', 'page', 'manual', 'the official page of the office we hold for this person states the same service in Congress: https://sd35.senate.ca.gov/biography (fetched and read 2026-12-05)', '2026-12-04T22:27:53.238Z'),
  ('a9783b06-90b9-4bde-bd78-904d476233fb', 'ac732037-2172-4899-95c9-ca42ea69c4a0', 'R000592', 'wikidata', 'manual', 'Wikidata Q1521384 (bioguide R000592) lists office ''Indiana Attorney General Indiana [2021-01-11..None]'', the office we hold for this person: Indiana Attorney General (STATE_EXEC IN Indiana Attorney General None..None)', '2026-12-04T22:27:53.238Z'),
  ('95f61fe7-1278-4a62-9d3e-d22ef25657a9', '7c8e4442-e13e-485a-8993-b05ca110410d', 'R000595', 'wikidata', 'manual', 'Wikidata Q324546 (bioguide R000595) lists office ''United States Secretary of State United States [2025-01-21..None]'', the office we hold for this person: Secretary of State (NATIONAL_EXEC  United States 2025-01-21..None)', '2026-12-04T22:27:53.238Z'),
  ('ab869431-5927-43a4-a21d-89fe0cd4caa9', 'f1f3e6ca-5532-4f33-8ec2-64791b08f59b', 'S001153', 'wikidata', 'manual', 'Wikidata Q50610 (bioguide S001153) lists office ''Los Angeles County Board of Supervisors Los Angeles County [2014-12-01..None]'', the office we hold for this person: Supervisor (COUNTY CA District 1 2014-12-01..None)', '2026-12-04T22:27:53.238Z'),
  ('2812ae65-e52e-42a6-8e50-6ae93b0f8a6b', '105ff597-0fa1-4e2f-a257-5ae45724a143', 'S001164', 'wikidata', 'manual', 'Wikidata Q465887 (bioguide S001164) lists office ''Ohio state representative Ohio State House district 62 [2023-01-03..None]'', the office we hold for this person: Representative (STATE_LOWER oh State House District 62 None..None)', '2026-12-04T22:27:53.238Z'),
  ('89f8aba7-9a23-4efc-975a-57d7bbd0f1fc', 'c98fd0a3-ea50-4659-967a-209ea5da6087', 'S001193', 'fec', 'id_crosswalk', 'FEC id H2CA15094 is confirmed for this person in transparent_motivations.fec_candidate_ids and listed for bioguide S001193 in congress-legislators', '2026-12-04T22:27:53.238Z'),
  ('6098592b-1fad-4e31-8545-069e7786b445', '6609f174-6c1e-4fe9-afe6-2ed20f5f2463', 'S001207', 'wikidata', 'manual', 'Wikidata Q47087146 (bioguide S001207) lists office ''Governor of New Jersey New Jersey [2026-01-20..None]'', the office we hold for this person: Governor (STATE_EXEC NJ New Jersey Governor 2026-01-20..None)', '2026-12-04T22:27:53.238Z'),
  ('3e63985f-2204-41f2-a8e9-7175422b38d0', '46c6ebb0-137a-46aa-b6fa-17af31aa4ef1', 'S001209', 'wikidata', 'manual', 'Wikidata Q55603085 (bioguide S001209) lists office ''Governor of Virginia Virginia [2026-01-17..None]'', the office we hold for this person: Governor (STATE_EXEC VA Virginia Governor 2026-01-17..None)', '2026-12-04T22:27:53.238Z'),
  ('7b4ee157-92ca-4b0c-8fd7-5bda3c401d34', 'a809747d-3e53-4e9e-b3a1-6641dac2455c', 'V000137', 'wikidata', 'manual', 'Wikidata Q28935729 (bioguide V000137) lists office ''vice president  [None..None]'', the office we hold for this person: Vice President (NATIONAL_EXEC  United States 2025-01-20..None)', '2026-12-04T22:27:53.238Z'),
  ('a6af6c5e-1089-4ba1-ba59-67f75a41875c', 'd9b4d757-aa43-458d-9ecc-973338bceee4', 'W000799', 'wikidata', 'manual', 'Wikidata Q2434360 (bioguide W000799) lists office ''Governor of Minnesota Minnesota [2019-01-07..2027-01-04]'', the office we hold for this person: Governor (STATE_EXEC MN Minnesota Governor 2019-01-07..None)', '2026-12-04T22:27:53.238Z'),
  ('f71811e0-3f3f-462b-94c6-a379420cafb6', 'b7dde767-495b-4d62-8e04-9ff27c193ee5', 'W000823', 'wikidata', 'manual', 'Wikidata Q55386653 (bioguide W000823) lists office ''United States Ambassador to the United Nations United States [2025-09-21..None]'', the office we hold for this person: Ambassador to the United Nations (NATIONAL_EXEC  United States 2025-09-24..None)', '2026-12-04T22:27:53.238Z'),
  ('78d1e3df-57e2-4a2d-ab25-1d4ae67f1ae9', 'cb3c91b6-df47-479a-8dc7-1207106dbbcc', 'Z000017', 'wikidata', 'manual', 'Wikidata Q16221257 (bioguide Z000017) lists office ''Administrator of the Environmental Protection Agency United States [2025-01-29..None]'', the office we hold for this person: EPA Administrator (NATIONAL_EXEC  United States 2025-02-03..None)', '2026-12-04T22:27:53.238Z');

DO $$
DECLARE v_n int; v_bad text;
BEGIN
  SELECT count(*) INTO v_n FROM ca0496_rows;
  IF v_n <> 48 THEN RAISE EXCEPTION 'CA_0496 PRE: list holds % rows, expected 48', v_n; END IF;

  SELECT string_agg(r.bioguide, ', ') INTO v_bad
    FROM ca0496_rows r
   WHERE NOT EXISTS (
     SELECT 1 FROM essentials.legislative_politician_id_map m
      WHERE m.id = r.map_id AND m.politician_id = r.pid AND m.id_type = 'bioguide' AND m.id_value = r.bioguide
        AND ((m.match_method = 'name' AND m.source = 'https://unitedstates.github.io/congress-legislators/ legislators-current.json + legislators-historical.json (read 2026-12-04): id and surname agree, no seat to check (CA_0467)')
             OR (m.match_method = r.new_method AND m.source LIKE '%; confirmed 2026-12-05 by %(CA_0496)')));
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0496 PRE: row changed since the check: %', v_bad; END IF;
END $$;

UPDATE essentials.legislative_politician_id_map m
   SET match_method = r.new_method,
       source = m.source || '; confirmed 2026-12-05 by ' || r.rule || ': ' || r.detail || ' (CA_0496)',
       verified_at = now()
  FROM ca0496_rows r
 WHERE m.id = r.map_id AND m.politician_id = r.pid AND m.id_value = r.bioguide
   AND m.match_method = 'name' AND m.source = 'https://unitedstates.github.io/congress-legislators/ legislators-current.json + legislators-historical.json (read 2026-12-04): id and surname agree, no seat to check (CA_0467)';

DO $$
DECLARE v_bad text; v_n int;
BEGIN
  SELECT string_agg(r.bioguide, ', ') INTO v_bad
    FROM ca0496_rows r JOIN essentials.legislative_politician_id_map m ON m.id = r.map_id
   WHERE m.match_method <> r.new_method OR m.source NOT LIKE '%; confirmed 2026-12-05 by %(CA_0496)';
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0496 POST: listed row not raised: %', v_bad; END IF;

  SELECT count(*) INTO v_n FROM ca0496_rows r JOIN essentials.legislative_politician_id_map m ON m.id = r.map_id;
  IF v_n <> 48 THEN RAISE EXCEPTION 'CA_0496 POST: % of 48 listed rows found', v_n; END IF;

  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map WHERE id_type = 'bioguide' AND match_method = 'name';
  RAISE NOTICE 'CA_0496 OK: 48 bioguide rows raised (36 wikidata, 7 fec, 5 page); % bioguide rows still name-made', v_n;
END $$;

COMMIT;
