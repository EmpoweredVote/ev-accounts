-- CA_0769 — Los Angeles County cities: seat the November 2026 council winners who had taken office but were not shown.
-- Approved by Chris Andrews 2026-12-22. Running list: DE-58 and DE-60.
--
-- WHAT
--   1. 35 seats pass from the outgoing holder to the certified winner.
--   2. Santa Clarita: Haddoak (D2), Weste (D4) and Driscoll (D5) are seated; the three leftover at-large seats end and are
--      detached (term history kept, the shape of CC_0533) and their two at-large district rows are deleted.
--   3. Azusa: Mendez moves from a leftover at-large seat to District 1; that at-large seat is detached.
--   4. Manhattan Beach: we held 4 of its 5 council seats. A fifth is created (35bc21ef-dfd5-5a91-af65-b43a273480e4) for Montgomery.
--   5. Titles: these councils choose their own mayor and there is no mayoral contest on the ballot, so a seat keeps its
--      ballot name and the designation goes in brackets (migration 1863, PR #2306). Without this a newcomer in a
--      predecessor's seat would read "Mayor".
--   6. Mark Saroyen -> Mark Saroyan (certified results and pvestates.org).
--   7. office_swearing_in: the 2026-12-01 floor becomes the published date, only where the day has an official source.
--
-- SOURCES. Winners: LA County Registrar certified Statement of Votes Cast, 2026-11-27. Each city roster was read
--   2026-12-22 and lists the new member. The start date and its source are on each row of the plan below. An agenda
--   shows the oath was scheduled; the roster shows it happened.
--   Exception: Azusa's own site refused automated reads. Mendez was already on the council, so only the seat changes there.
--   Carson, Downey, Glendora and West Covina: the day comes from press or a third-party summary, so start_precision is 'month'
--   and their office_swearing_in rows stay as they are.
--
-- LEFT ALONE
--   * Azusa District 3. Alvarez won it, but the city's 2026-12-14 oath list names only District 1. He stays in his at-large seat.
--   * Paul Seo's council term closes the day before his successor's oath. He joined the Assembly on 2026-12-07; no official
--     date for leaving the council was found.
--   * race_candidates.result for these races.
--
-- OVERWRITES (prior values, read 2026-12-22)
--   office_terms, all with term_end NULL and how_ended NULL:
--     f2a4d41d-c09c-49ea-92b7-5e1c913ddf3c Alhambra, Katherine Lee: term_start NULL
--     8e64912e-7c79-4b50-9a93-5b4f07710501 Alhambra, Adele Andrade-Stadler: term_start NULL
--     c4c2dc78-6ab8-4fa8-ab02-bf5266c76a66 Arcadia, Michael Cao: term_start NULL
--     1f243e42-f032-42bd-b725-5acbd1e0ddca Carson, Arleen B. Rojas: term_start NULL
--     1cc24116-3df2-4794-901e-da1a1b137cc4 Claremont, Jed Leano: term_start NULL
--     ef1b177f-2321-4726-a463-b5a522ddb87d Diamond Bar, Steve Tye: term_start NULL
--     29290128-9044-4846-9cf8-b8b176c58ba6 Diamond Bar, Chia Yu Teng: term_start NULL
--     050fdcd7-8245-452a-ae27-5872d1409a41 Downey, Claudia M. Frometa: term_start NULL
--     d797d249-8ec1-4fd8-9190-7a2e95c967ef Glendora, Michael Allawos: term_start NULL
--     0496ee82-6d71-46dd-9434-4a5f6801604a Glendora, Karen Davis: term_start NULL
--     3e4152ed-84c3-406e-bf70-fdd8ac5582c8 La Verne, Steven F. Johnson: term_start NULL
--     9505fa50-614b-46dd-8a10-76b161e9d05e Montebello, Salvador Melendez: term_start NULL
--     27cc3f4f-cdb1-4211-a8bb-fd8d080efadd Monterey Park, Maychelle Yee: term_start NULL
--     9f61b1fe-b0bc-44de-acd1-26443d96e727 Palmdale, Andrea Alarcón: term_start 2022-12-09
--     722774a0-4575-486c-8084-81732e655623 Pomona, Victor Preciado: term_start NULL
--     35296c7a-6930-4f92-8b88-58716be16b16 West Covina, Tony Wu: term_start NULL
--     4c7724a9-860d-4c71-8b16-4ec5e82774ef Commerce, Ivan Altamirano: term_start NULL
--     e0f680d7-f7d7-4755-a740-8be6d527f5f0 El Segundo, Ryan Baldino: term_start NULL
--     ecfcd727-55d4-4b46-bd3c-364ef634293c Hawaiian Gardens, Luis Roa: term_start NULL
--     40e1b59d-3bcc-4081-838c-07328d5bdb75 Hawaiian Gardens, Maria Teresa Del Rio: term_start NULL
--     d523e9ab-178c-4afb-a636-0cea3b9746ef Malibu, Marianne Riggins: term_start 2022-11-01
--     08342cdb-6aae-4416-b60c-2faa591be661 Maywood, Heber Marquez: term_start NULL
--     ffb1fe58-a149-4cf0-941e-7080b90e8e97 Norwalk, Jennifer Perez: term_start NULL
--     0819e3d2-f2ff-4b78-8eca-191275041e22 Palos Verdes Estates, David McGowan: term_start NULL
--     09cb7b81-e3ce-4301-80d4-1e92ed1f3941 Rancho Palos Verdes, Paul Seo: term_start 2022-12-06
--     a7f416ca-53ac-428d-9497-db7286ffb711 Rancho Palos Verdes, Barbara Ferraro: term_start NULL
--     6dc483e6-6265-4e21-9513-899d78d9b8ed Rancho Palos Verdes, David L. Bradley: term_start NULL
--     7ba4c9bb-e06b-46c0-aa4a-d284fe0a8ea3 Rosemead, Margaret Clark: term_start NULL
--     fd31d9d8-c62d-4973-a75d-9d44fc101514 San Marino, Gretchen Shepherd Romey: term_start NULL
--     be685149-b57c-4056-80bd-a8007b3e6eb1 Santa Monica, Jesse Zwick: term_start NULL
--     b91925e8-258b-41ad-8a9d-999dba6aa83c South El Monte, Rudy Bojorquez: term_start NULL
--     4d3d8eb1-1791-4e37-b7bb-bf90de117a1c South Gate, Joshua Barron: term_start NULL
--     edb199ee-757f-4b54-9f8e-d9fc9aa3e583 South Gate, Al Rios: term_start NULL
--     470aaf8f-7d89-4283-a87e-edb9d8887229 West Hollywood, John Heilman: term_start NULL
--     c8691b02-8518-4073-b0f0-8cef5de1ae7c West Hollywood, Lauren Meister: term_start NULL
--     fb5c2256-23e2-4ee6-b728-117b819735dc Azusa at-large, Andrew N. Mendez: term_start NULL
--     31629cab-8566-4857-8f4e-5282d2a23f10 Santa Clarita at-large, Laurene Weste: term_start NULL
--     a658608f-bb24-4dc1-a89b-01a77d85b1df Santa Clarita at-large, Marsha McLean: term_start NULL
--     a41f4f12-04f3-45b1-9217-99e28d79801e Santa Clarita at-large, Bill Miranda: term_start NULL
--   offices.title / normalized_position_name / district_id:
--     5d3b3869-73fe-46ec-bdbf-a44a181b2cf9 Commerce: 'Mayor' / Mayor / 178ac4ca-fe04-40b2-a0f4-3caf1eb37e4b
--     6621d6ad-d898-4f56-ab00-85be1e94eb15 Commerce: 'Council Member' / Council Member
--     cfdb2605-873f-492e-9f95-a88e4e65d0e0 Commerce: 'Council Member' / Council Member
--     8e25ebb7-3ee3-45f8-89c5-72ea60732cd0 Norwalk: 'Mayor' / Council Member
--     87df841f-00bb-479c-8b40-f98490ce7fb1 Norwalk: 'Vice Mayor' / Council Member
--     4d8a62f7-5a9b-4dd1-ba3c-63d2ca097470 Norwalk: 'Councilmember' / Council Member
--     4debd8bd-a715-4d4f-8f9e-03ef61b1e637 Rancho Palos Verdes: 'Mayor' / Mayor / f65af310-3142-499a-b894-4ef540998a89
--     20c28d0e-8ce0-4990-8a52-eb40d7fa55b9 Rancho Palos Verdes: 'Council Member' / Council Member
--     adc8cdbd-bb4d-4fc1-a442-e32159b018e3 Rancho Palos Verdes: 'Council Member' / Council Member
--     85016395-3a8c-4ed3-a95c-7f58d30c99de Rosemead: 'Mayor' / Mayor / a7cfde3a-f3d6-401b-af55-14c45dad3083
--     6f1e62bf-9e6f-4714-8b09-9ad8dd669987 Rosemead: 'Council Member' / Council Member
--     65827bf7-e717-4f62-a204-bd847faf9225 Rosemead: 'Council Member' / Council Member
--     fcca3d5b-04a6-4632-ab9d-952c406bfe84 San Marino: 'Mayor' / Mayor / e61f8e30-588a-4a83-ab3f-511781ede080
--     7bf9a9bb-37bb-4f32-bea0-c08c337c34f5 San Marino: 'Council Member' / Council Member
--     3d76673f-827a-4f99-b398-4c1b16d1ce6a San Marino: 'Council Member' / Council Member
--     94d93446-689e-469e-a39d-302ef3588c3d South Gate: 'Mayor' / NULL
--     518ac3d2-01ef-49a0-99e2-1864c7fa3663 South Gate: 'Vice Mayor' / NULL
--     9fdccf3a-d2f7-4a23-908b-aff8034c1641 South Gate: 'Council Member' / NULL
--     58ef6bf2-8771-437a-bb03-200a64edc856 El Segundo: 'Mayor Pro Tem' / NULL
--     f1c6d867-79e0-40b2-b037-3c011b0fa897 El Segundo: 'Council Member' / NULL
--     3ad5c4ac-59ff-421e-932a-3222f498b824 West Hollywood: 'Mayor' / NULL
--   offices.district_id of the detached seats: d53ec2a9-a2d1-4337-bbf9-ed34abbae1b2 -> 790af5af-d83c-48a6-8185-3cb81ff8438f; d3c1fddc-f99c-49e9-ae6e-dc09dfb300b7 -> fe5dee96-f3d4-43e5-86e7-a6c68cfa414b; d62b5922-5125-4e36-b129-07d28945f1c6 -> bb6bdc6a-b2a5-4587-aa41-b616c903edd8; 20fdfc6e-40c7-4277-846e-51341726d079 -> bb6bdc6a-b2a5-4587-aa41-b616c903edd8
--   offices, is_vacant true and vacant_since NULL, with this description:
--     8ddc744b-96fe-409e-90d2-3a1ba7a7880b Santa Clarita Council Member (District 2): No one holds this seat yet. It is filled at the election on 3 November 2026, and the winner takes office in December 2026. Until then this area is represented by the 3 at-large members of the Santa Clarita City Council, who are listed alongside it.
--     ed2f54f6-0c0b-42f5-b6d4-b7b74f8b04c3 Santa Clarita Council Member (District 4): No one holds this seat yet. It is filled at the election on 3 November 2026, and the winner takes office in December 2026. Until then this area is represented by the 3 at-large members of the Santa Clarita City Council, who are listed alongside it.
--     27c10c56-4c3e-4f7a-9729-86420209c676 Santa Clarita Council Member (District 5): No one holds this seat yet. It is filled at the election on 3 November 2026, and the winner takes office in December 2026. Until then this area is represented by the 3 at-large members of the Santa Clarita City Council, who are listed alongside it.
--     fc44e99e-c574-4549-9417-ae7ad5a7884d Azusa Council Member (District 1): No one holds this seat yet. It is filled at the election on 3 November 2026, and the winner takes office in December 2026. Until then this area is represented by the 2 at-large members of the Azusa City Council, who are listed alongside it.
--   politicians 599cd2f1-c033-45bd-904a-30f68c813e8f: full_name 'Mark Saroyen', last_name 'Saroyen'; the same spelling in race_candidates.full_name.
--   office_swearing_in: swearing_in_date 2026-12-01, basis 'estimated', source and notes as first written (Cal. Gov. Code
--     § 36503 floor, backend/data/ca-2026-swearing-in/RULES.md).
-- DELETES districts bb6bdc6a-b2a5-4587-aa41-b616c903edd8 and fe5dee96-f3d4-43e5-86e7-a6c68cfa414b: both label At-Large, district_type LOCAL,
--   district_id '0', state CA, mtfcc G4110, geo_id 0669088, ocd_id ocd-division/country:us/state:ca/place:santa_clarita, num_officials 1,
--   population 224028 (2023), census_unit_id 137232, representation_basis residency, official_web_url https://www.santaclarita.com/
-- ROLLBACK: delete the terms whose source ends 'CA_0769', reopen the terms above, restore the office, district and name values, delete
--   the Manhattan Beach office.
-- @profile-decision: follow-up — all newcomers still need contact details and a photo; the weekly profile check lists them

BEGIN;

CREATE TEMP TABLE _ca_0769_plan (city text, office_id uuid, old_term_id uuid, old_pid uuid, old_name text, old_start date, new_pid uuid,
  new_name text, starts date, prec text, src text) ON COMMIT DROP;
INSERT INTO _ca_0769_plan VALUES
  ('Alhambra', 'a7d5b7b9-5820-4491-afe6-86b95d0aae50'::uuid, 'f2a4d41d-c09c-49ea-92b7-5e1c913ddf3c'::uuid, 'f22187bb-dc57-4088-bb19-8bc39bcb95c9'::uuid, 'Katherine Lee', NULL::date, 'd27c7d66-df34-402c-834f-a1447432e9b1'::uuid, 'Amy J. Wong', DATE '2026-12-14', 'day', 'alhambraca.gov special council meeting agenda 2026-12-14 (N2M26-353), oath of office; won 2026-11-03 (LA County certified Statement of Votes Cast, 2026-11-27); read 2026-12-22. CA_0769'),
  ('Alhambra', '5ed93d91-c4c5-498c-a83d-67f8b6281abe'::uuid, '8e64912e-7c79-4b50-9a93-5b4f07710501'::uuid, 'f6d52199-b1d1-48d3-9972-66b8d229acdc'::uuid, 'Adele Andrade-Stadler', NULL::date, 'c2980484-af64-4de2-ad55-34342c600279'::uuid, 'Melissa Michelson', DATE '2026-12-14', 'day', 'alhambraca.gov special council meeting agenda 2026-12-14 (N2M26-353), oath of office; won 2026-11-03 (LA County certified Statement of Votes Cast, 2026-11-27); read 2026-12-22. CA_0769'),
  ('Arcadia', '4109138f-57be-42de-90ce-aa1b0de3fbb3'::uuid, 'c4c2dc78-6ab8-4fa8-ab02-bf5266c76a66'::uuid, '45a74125-ebb2-475c-92c5-3f7d6f899f34'::uuid, 'Michael Cao', NULL::date, '9eccba80-65c9-49a9-b3bd-fd45a629dfc1'::uuid, 'Steve Rhee', DATE '2026-12-01', 'day', 'arcadiaca.gov council agenda 2026-12-01, item 7c, oath of office; won 2026-11-03 (LA County certified Statement of Votes Cast, 2026-11-27); read 2026-12-22. CA_0769'),
  ('Carson', 'd7ca7c1f-21e0-4e95-ae66-68b744eec58a'::uuid, '1f243e42-f032-42bd-b725-5acbd1e0ddca'::uuid, '258b185a-5b28-45a0-9e7f-a05a58080197'::uuid, 'Arleen B. Rojas', NULL::date, '3380cda8-97c9-45c5-9d88-42f9438df47f'::uuid, 'John Hollaway', DATE '2026-12-15', 'month', 'carsonca.gov lists John Hollaway for District 4; day 2026-12-15 from press only (2urbangirls.com, 2026-12-16); won 2026-11-03 (LA County certified Statement of Votes Cast, 2026-11-27); read 2026-12-22. CA_0769'),
  ('Claremont', 'afe44025-b315-4480-8725-48d4881f065e'::uuid, '1cc24116-3df2-4794-901e-da1a1b137cc4'::uuid, 'da8e58bc-7a02-41ed-a8c6-7d7ad087c7b3'::uuid, 'Jed Leano', NULL::date, 'f7954692-0673-423b-b841-195519177bfd'::uuid, 'Anna Jacobsen', DATE '2026-12-08', 'day', 'claremontca.gov, "City Council Reorganizes and Swears In New Councilmember", 2026-12-09; won 2026-11-03 (LA County certified Statement of Votes Cast, 2026-11-27); read 2026-12-22. CA_0769'),
  ('Diamond Bar', '56782417-5d5c-4372-83b2-353176ef4f0e'::uuid, 'ef1b177f-2321-4726-a463-b5a522ddb87d'::uuid, 'a1898bc3-7c48-4520-a4be-9a62bac73980'::uuid, 'Steve Tye', NULL::date, '56bd581d-2365-4b53-9bcb-48db9f019f79'::uuid, 'Ruben Torres', DATE '2026-12-01', 'day', 'diamondbarca.gov, "2027 City Council Reorganization", 2026-12-02; won 2026-11-03 (LA County certified Statement of Votes Cast, 2026-11-27); read 2026-12-22. CA_0769'),
  ('Diamond Bar', '168bbdc6-bdf7-4cdb-9f4c-e5d00461473c'::uuid, '29290128-9044-4846-9cf8-b8b176c58ba6'::uuid, '4cdfe715-5128-49cd-a88c-9b4f35f63653'::uuid, 'Chia Yu Teng', NULL::date, '9fef973e-fb2b-4e0f-a982-7bd1b96f510e'::uuid, 'Lee Mao', DATE '2026-12-01', 'day', 'diamondbarca.gov, "2027 City Council Reorganization", 2026-12-02; won 2026-11-03 (LA County certified Statement of Votes Cast, 2026-11-27); read 2026-12-22. CA_0769'),
  ('Downey', '6fa79f0e-a3d8-47f3-b67d-29009818f2ee'::uuid, '050fdcd7-8245-452a-ae27-5872d1409a41'::uuid, '4967617f-5919-4816-8661-a675f05e8b66'::uuid, 'Claudia M. Frometa', NULL::date, '6e369d21-8e8b-4bea-91db-b38abc756f33'::uuid, 'Carrie Uva', DATE '2026-12-08', 'month', 'downeyca.org lists Carrie Uva for District 4, term from December 2026; day 2026-12-08 from a third-party meeting summary only; won 2026-11-03 (LA County certified Statement of Votes Cast, 2026-11-27); read 2026-12-22. CA_0769'),
  ('Glendora', '317f7354-429a-464a-9332-b3433f20996e'::uuid, 'd797d249-8ec1-4fd8-9190-7a2e95c967ef'::uuid, '97fe17c8-83b4-4ce6-b5a7-5265eb6ac5e7'::uuid, 'Michael Allawos', NULL::date, '73e6d72a-0656-4812-a7a1-8a9fd81723e4'::uuid, 'Teri Merrick', DATE '2026-12-08', 'month', 'cityofglendora.gov lists Teri Merrick and Ralph Munoz IV; day 2026-12-08 from a third-party meeting summary only; won 2026-11-03 (LA County certified Statement of Votes Cast, 2026-11-27); read 2026-12-22. CA_0769'),
  ('Glendora', '605037e7-bcf1-4770-ade5-a30f2c8a0642'::uuid, '0496ee82-6d71-46dd-9434-4a5f6801604a'::uuid, 'b9149eb5-4dc6-400e-b685-92ad0fa05b18'::uuid, 'Karen Davis', NULL::date, 'f13bda90-6742-4dfb-a13d-ddae1a14bf9f'::uuid, 'Ralph Munoz IV', DATE '2026-12-08', 'month', 'cityofglendora.gov lists Teri Merrick and Ralph Munoz IV; day 2026-12-08 from a third-party meeting summary only; won 2026-11-03 (LA County certified Statement of Votes Cast, 2026-11-27); read 2026-12-22. CA_0769'),
  ('La Verne', '41fca131-3e27-408c-95a0-dbda18504698'::uuid, '3e4152ed-84c3-406e-bf70-fdd8ac5582c8'::uuid, '5ef91cd1-aacf-4bae-8476-5c180606802d'::uuid, 'Steven F. Johnson', NULL::date, '7f677cff-5408-4ef6-9535-42fbdfea6a1a'::uuid, 'Thomas Allison', DATE '2026-12-07', 'day', 'laverneca.gov, "La Verne City Council Welcomes New Members", 2026-12-08; won 2026-11-03 (LA County certified Statement of Votes Cast, 2026-11-27); read 2026-12-22. CA_0769'),
  ('Montebello', '0b4acc5b-df21-47cc-94bc-c1e6bf7f9998'::uuid, '9505fa50-614b-46dd-8a10-76b161e9d05e'::uuid, 'bb6b1993-83ba-46cc-b725-271cca6f206d'::uuid, 'Salvador Melendez', NULL::date, 'c4091b16-0c47-4dca-a5b2-6b7d4278baac'::uuid, 'Ana Torres', DATE '2026-12-03', 'day', 'montebelloca.gov, Councilmember Torres page: current term December 3, 2026 to November 5, 2030; won 2026-11-03 (LA County certified Statement of Votes Cast, 2026-11-27); read 2026-12-22. CA_0769'),
  ('Monterey Park', 'fee01544-a8d4-4d71-9ceb-d51df04c0bdd'::uuid, '27cc3f4f-cdb1-4211-a8bb-fd8d080efadd'::uuid, 'f023a258-e914-4982-bbfb-fa5ace5b1bc5'::uuid, 'Maychelle Yee', NULL::date, '43b017db-c806-41a1-af9c-a6bf6064db12'::uuid, 'Dora Leung', DATE '2026-12-02', 'day', 'Monterey Park council minutes 2026-12-02, item 6.B, oath of office; won 2026-11-03 (LA County certified Statement of Votes Cast, 2026-11-27); read 2026-12-22. CA_0769'),
  ('Palmdale', '6ca2f775-a206-42f4-817e-bfb8d0f865aa'::uuid, '9f61b1fe-b0bc-44de-acd1-26443d96e727'::uuid, '579fb5f2-2313-4423-a412-b4ae101c6e8e'::uuid, 'Andrea Alarcón', DATE '2022-12-09', 'd7012077-2295-401b-bff9-a68ae116c765'::uuid, 'Cynthia “Cyndi” Garcia', DATE '2026-12-01', 'day', 'Palmdale council agenda 2026-12-01, item 6, administration of oath of office; won 2026-11-03 (LA County certified Statement of Votes Cast, 2026-11-27); read 2026-12-22. CA_0769'),
  ('Pomona', 'b6ac307c-2152-4117-a9a3-77ef282c5e03'::uuid, '722774a0-4575-486c-8084-81732e655623'::uuid, '56cecf7c-6de0-440f-b8e2-34945ec52333'::uuid, 'Victor Preciado', NULL::date, 'd738d853-c111-4b8c-aad0-4c4ad5c787b8'::uuid, 'Jacky Elizalde', DATE '2026-12-14', 'day', 'Pomona council agenda 2026-12-14, administration of oaths of office; won 2026-11-03 (LA County certified Statement of Votes Cast, 2026-11-27); read 2026-12-22. CA_0769'),
  ('West Covina', '65bf4e71-cd21-4394-802d-8630bcd9f48e'::uuid, '35296c7a-6930-4f92-8b88-58716be16b16'::uuid, '1bb5c062-9b9d-44de-820b-c3efe0d08222'::uuid, 'Tony Wu', NULL::date, '8fd087aa-ad3b-4376-89bd-93e1ec15a9df'::uuid, 'Fredrick Fred Sykes', DATE '2026-12-03', 'month', 'westcovina.gov lists Fredrick Sykes for District 5; day 2026-12-03 from a third-party meeting summary only; won 2026-11-03 (LA County certified Statement of Votes Cast, 2026-11-27); read 2026-12-22. CA_0769'),
  ('Commerce', '5d3b3869-73fe-46ec-bdbf-a44a181b2cf9'::uuid, '4c7724a9-860d-4c71-8b16-4ec5e82774ef'::uuid, 'fa591cc1-9072-447f-a913-dc14524a85dc'::uuid, 'Ivan Altamirano', NULL::date, '4ae37bb3-ca2b-4660-9986-aab1082bebf6'::uuid, 'Vanessa Haro', DATE '2026-12-10', 'day', 'commerceca.gov, "2026 City Council Reorganization & Swearing-In Ceremony", 2026-12-03; won 2026-11-03 (LA County certified Statement of Votes Cast, 2026-11-27); read 2026-12-22. CA_0769'),
  ('El Segundo', '58ef6bf2-8771-437a-bb03-200a64edc856'::uuid, 'e0f680d7-f7d7-4755-a740-8be6d527f5f0'::uuid, 'eb515636-52b5-4c48-8052-f60d5d2f4652'::uuid, 'Ryan Baldino', NULL::date, '65bcfaeb-2fb5-4708-b5e7-b5a048bee1e9'::uuid, 'John Pickhaver', DATE '2026-12-15', 'day', 'elsegundo.gov, Councilmember John Pickhaver page: began first term December 15, 2026; won 2026-11-03 (LA County certified Statement of Votes Cast, 2026-11-27); read 2026-12-22. CA_0769'),
  ('Hawaiian Gardens', '545af6df-bfae-4ce0-bc39-51662b4859b6'::uuid, 'ecfcd727-55d4-4b46-bd3c-364ef634293c'::uuid, 'b10c4a24-a504-403b-820f-e0115578715a'::uuid, 'Luis Roa', NULL::date, 'b9f3dcb2-fcfe-4bbd-84e9-6ead02c8694b'::uuid, 'Luis Gonzalez', DATE '2026-12-09', 'day', 'Hawaiian Gardens council agenda 2026-12-09, item A.3, oath of office; won 2026-11-03 (LA County certified Statement of Votes Cast, 2026-11-27); read 2026-12-22. CA_0769'),
  ('Hawaiian Gardens', 'e26e0013-15b5-4f6c-bacc-a89691e24017'::uuid, '40e1b59d-3bcc-4081-838c-07328d5bdb75'::uuid, '63fb6abf-499e-4a3c-b2ce-3383b7652d7c'::uuid, 'Maria Teresa Del Rio', NULL::date, 'bf64cb4b-82e2-482e-a56a-decb8be1957d'::uuid, 'Jesus Mendoza', DATE '2026-12-09', 'day', 'Hawaiian Gardens council agenda 2026-12-09, item A.3, oath of office; won 2026-11-03 (LA County certified Statement of Votes Cast, 2026-11-27); read 2026-12-22. CA_0769'),
  ('Malibu', '4e2a7a98-23e0-4977-b782-d185f560fe99'::uuid, 'd523e9ab-178c-4afb-a636-0cea3b9746ef'::uuid, '568865fe-c1f8-4a7d-8efc-625e61bd21a4'::uuid, 'Marianne Riggins', DATE '2022-11-01', 'dea19329-cdfb-4033-8a54-92e55844fc7a'::uuid, 'Danny Smith', DATE '2026-12-14', 'day', 'Malibu council agenda (amended) 2026-12-14, item 2.B.5, oath of office; won 2026-11-03 (LA County certified Statement of Votes Cast, 2026-11-27); read 2026-12-22. CA_0769'),
  ('Manhattan Beach', '35bc21ef-dfd5-5a91-af65-b43a273480e4'::uuid, NULL::uuid, NULL::uuid, NULL, NULL::date, 'f6a78c62-1d71-47ab-991f-63361a9cea16'::uuid, 'Richard P. Montgomery', DATE '2026-12-15', 'day', 'Manhattan Beach council agenda 2026-12-01 and calendar: council reorganization, election results, 2026-12-15; won 2026-11-03 (LA County certified Statement of Votes Cast, 2026-11-27); read 2026-12-22. CA_0769'),
  ('Maywood', 'e959d9a1-e0bb-4b81-a11a-9a368009324d'::uuid, '08342cdb-6aae-4416-b60c-2faa591be661'::uuid, '9104a01d-65c9-4eab-883e-e11c990caab7'::uuid, 'Heber Marquez', NULL::date, 'f9815f61-1b8d-4d8c-9a6b-52641ead1cf3'::uuid, 'Maritza Cruz', DATE '2026-12-16', 'day', 'Maywood council agenda 2026-12-16, part IX, administration of oaths of office; won 2026-11-03 (LA County certified Statement of Votes Cast, 2026-11-27); read 2026-12-22. CA_0769'),
  ('Norwalk', '8e25ebb7-3ee3-45f8-89c5-72ea60732cd0'::uuid, 'ffb1fe58-a149-4cf0-941e-7080b90e8e97'::uuid, '3ed36508-9ae9-41af-aaba-e5e39bb87aa7'::uuid, 'Jennifer Perez', NULL::date, '0a4a3325-e917-45fe-b5b0-9ac3eafef42d'::uuid, 'Richard LeGaspi', DATE '2026-12-08', 'day', 'Norwalk council agenda 2026-12-08, special meeting, oath of office; won 2026-11-03 (LA County certified Statement of Votes Cast, 2026-11-27); read 2026-12-22. CA_0769'),
  ('Palos Verdes Estates', 'ad8563ea-474c-43d0-a57d-a7121ddd4aa3'::uuid, '0819e3d2-f2ff-4b78-8eca-191275041e22'::uuid, '27bf2707-875b-45c0-93fd-76b93c21f9b4'::uuid, 'David McGowan', NULL::date, '599cd2f1-c033-45bd-904a-30f68c813e8f'::uuid, 'Mark Saroyan', DATE '2026-12-08', 'day', 'Palos Verdes Estates council agenda 2026-12-08, item 11, oaths of office and seating; won 2026-11-03 (LA County certified Statement of Votes Cast, 2026-11-27); read 2026-12-22. CA_0769'),
  ('Rancho Palos Verdes', '8624a727-7029-4433-aef1-e4a1a13c6b87'::uuid, '09cb7b81-e3ce-4301-80d4-1e92ed1f3941'::uuid, 'cb39159d-d293-41c7-a1ac-a379c39de3c4'::uuid, 'Paul Seo', DATE '2022-12-06', 'bb9791da-1c76-4a72-85ba-21a855c942c7'::uuid, 'Matthew Brach', DATE '2026-12-15', 'day', 'rpvca.gov/168/City-Council, term table: term began 12/15/2026; won 2026-11-03 (LA County certified Statement of Votes Cast, 2026-11-27); read 2026-12-22. CA_0769'),
  ('Rancho Palos Verdes', '47709072-9a68-4935-bb8e-37bd486dc9dc'::uuid, 'a7f416ca-53ac-428d-9497-db7286ffb711'::uuid, '61f64014-03c2-4b7c-86a2-d97db91dd2d7'::uuid, 'Barbara Ferraro', NULL::date, '314ea246-9f9c-418e-bff9-80fde65228e0'::uuid, 'David Chura', DATE '2026-12-15', 'day', 'rpvca.gov/168/City-Council, term table: term began 12/15/2026; won 2026-11-03 (LA County certified Statement of Votes Cast, 2026-11-27); read 2026-12-22. CA_0769'),
  ('Rancho Palos Verdes', '4debd8bd-a715-4d4f-8f9e-03ef61b1e637'::uuid, '6dc483e6-6265-4e21-9513-899d78d9b8ed'::uuid, 'f29e5d90-c09a-4cb9-a3c4-8cdbe2fe41c5'::uuid, 'David L. Bradley', NULL::date, 'faf7b3f0-6e9e-4930-ba63-bfac25b14207'::uuid, 'John Cruikshank', DATE '2026-12-15', 'day', 'rpvca.gov/168/City-Council, term table: term began 12/15/2026; won 2026-11-03 (LA County certified Statement of Votes Cast, 2026-11-27); read 2026-12-22. CA_0769'),
  ('Rosemead', '85016395-3a8c-4ed3-a95c-7f58d30c99de'::uuid, '7ba4c9bb-e06b-46c0-aa4a-d284fe0a8ea3'::uuid, 'cd3d1dde-aa80-4a9f-aa2b-8a5f94876208'::uuid, 'Margaret Clark', NULL::date, '8a44e1c6-0f02-41c9-bdeb-a5bf261e7494'::uuid, 'Diana Lam', DATE '2026-12-08', 'day', 'Rosemead council agenda 2026-12-08 (regular joint meeting), item 2.B, oath of office; won 2026-11-03 (LA County certified Statement of Votes Cast, 2026-11-27); read 2026-12-22. CA_0769'),
  ('San Marino', 'fcca3d5b-04a6-4632-ab9d-952c406bfe84'::uuid, 'fd31d9d8-c62d-4973-a75d-9d44fc101514'::uuid, 'ba4cf33d-ddc6-429c-9cdc-ca98815fc9a7'::uuid, 'Gretchen Shepherd Romey', NULL::date, 'f00f0379-b2d2-46a9-b6d8-593e884516c7'::uuid, 'Shelley Boyle', DATE '2026-12-09', 'day', 'San Marino council agenda 2026-12-09, oath of office; won 2026-11-03 (LA County certified Statement of Votes Cast, 2026-11-27); read 2026-12-22. CA_0769'),
  ('Santa Clarita', '8ddc744b-96fe-409e-90d2-3a1ba7a7880b'::uuid, NULL::uuid, NULL::uuid, NULL, NULL::date, '7b511cb7-0732-42c6-a2e8-883995189ace'::uuid, 'Brett Haddoak', DATE '2026-12-08', 'day', 'santaclarita.gov, council meeting recap December 8, 2026: oath of office administered; won 2026-11-03 (LA County certified Statement of Votes Cast, 2026-11-27); read 2026-12-22. CA_0769'),
  ('Santa Clarita', 'ed2f54f6-0c0b-42f5-b6d4-b7b74f8b04c3'::uuid, NULL::uuid, NULL::uuid, NULL, NULL::date, '6854ec39-d6e2-44c4-8c60-0d809234f935'::uuid, 'Laurene Weste', DATE '2026-12-08', 'day', 'santaclarita.gov, council meeting recap December 8, 2026: oath of office administered; won 2026-11-03 (LA County certified Statement of Votes Cast, 2026-11-27); read 2026-12-22. CA_0769'),
  ('Santa Clarita', '27c10c56-4c3e-4f7a-9729-86420209c676'::uuid, NULL::uuid, NULL::uuid, NULL, NULL::date, '906a82d2-d0ff-4742-842f-041b3291111b'::uuid, 'Kelvin Driscoll', DATE '2026-12-08', 'day', 'santaclarita.gov, council meeting recap December 8, 2026: oath of office administered; won 2026-11-03 (LA County certified Statement of Votes Cast, 2026-11-27); read 2026-12-22. CA_0769'),
  ('Santa Monica', '009093a1-423b-4d0a-882c-8d3505129be4'::uuid, 'be685149-b57c-4056-80bd-a8007b3e6eb1'::uuid, 'd970169d-cecc-4cb0-979b-785fecc47ed6'::uuid, 'Jesse Zwick', NULL::date, 'e7878bb5-6760-4744-9440-105b8df8a2dc'::uuid, 'Ashley Oelsen', DATE '2026-12-08', 'day', 'santamonica.gov press release 2026-12-08; won 2026-11-03 (LA County certified Statement of Votes Cast, 2026-11-27); read 2026-12-22. CA_0769'),
  ('South El Monte', '81fb1402-116a-4869-b677-68267c248016'::uuid, 'b91925e8-258b-41ad-8a9d-999dba6aa83c'::uuid, '8d4396fa-1637-4502-844d-1b7e5dbe8e0f'::uuid, 'Rudy Bojorquez', NULL::date, 'c694eb36-ac62-4cd8-817d-60c333510a62'::uuid, 'Kimberly "Kim" Valencia', DATE '2026-12-01', 'day', 'South El Monte council agenda 2026-12-01, item 16.b, oath of office; won 2026-11-03 (LA County certified Statement of Votes Cast, 2026-11-27); read 2026-12-22. CA_0769'),
  ('South Gate', '94d93446-689e-469e-a39d-302ef3588c3d'::uuid, '4d3d8eb1-1791-4e37-b7bb-bf90de117a1c'::uuid, 'e109a1be-eff6-4982-af5a-ac1923f43f10'::uuid, 'Joshua Barron', NULL::date, '344e124f-fa81-4922-8b50-2b627d418866'::uuid, 'Edgar Pelayo', DATE '2026-12-08', 'day', 'South Gate council agenda 2026-12-08, item 2, swearing-in ceremonies; won 2026-11-03 (LA County certified Statement of Votes Cast, 2026-11-27); read 2026-12-22. CA_0769'),
  ('South Gate', '518ac3d2-01ef-49a0-99e2-1864c7fa3663'::uuid, 'edb199ee-757f-4b54-9f8e-d9fc9aa3e583'::uuid, '8247e088-2ac8-4ae1-bac9-ff537dd27fec'::uuid, 'Al Rios', NULL::date, '7264adaf-bc00-46bc-ba55-84c1cfab1a4d'::uuid, 'Jimmy Ozaeta', DATE '2026-12-08', 'day', 'South Gate council agenda 2026-12-08, item 2, swearing-in ceremonies; won 2026-11-03 (LA County certified Statement of Votes Cast, 2026-11-27); read 2026-12-22. CA_0769'),
  ('West Hollywood', '3ad5c4ac-59ff-421e-932a-3222f498b824'::uuid, '470aaf8f-7d89-4283-a87e-edb9d8887229'::uuid, 'ea0b6144-fea3-47a1-878b-8cee956a4c79'::uuid, 'John Heilman', NULL::date, '4a2d7c67-5f39-4508-ab17-53d4e0a93271'::uuid, 'Helen Krieger', DATE '2026-12-07', 'day', 'weho.org news 2026-12-08: sworn in Monday, December 7, 2026; won 2026-11-03 (LA County certified Statement of Votes Cast, 2026-11-27); read 2026-12-22. CA_0769'),
  ('West Hollywood', '427e01cb-ff06-4d12-85a6-b23d0e377fef'::uuid, 'c8691b02-8518-4073-b0f0-8cef5de1ae7c'::uuid, '5b6291a0-b5ab-4f27-a318-d309c726d8e6'::uuid, 'Lauren Meister', NULL::date, 'cab7a13c-ebdb-41a0-a00a-73ad3b7fd419'::uuid, 'Stephen Post', DATE '2026-12-07', 'day', 'weho.org news 2026-12-08: sworn in Monday, December 7, 2026; won 2026-11-03 (LA County certified Statement of Votes Cast, 2026-11-27); read 2026-12-22. CA_0769'),
  ('Azusa', 'fc44e99e-c574-4549-9417-ae7ad5a7884d'::uuid, NULL::uuid, NULL::uuid, NULL, NULL::date, '55cc57ed-a9c0-4303-80ff-35309b9b968a'::uuid, 'Andrew N. Mendez', DATE '2026-12-14', 'day', 'Azusa council agenda 2026-12-14, item D, oaths of office and seating; won 2026-11-03 (LA County certified Statement of Votes Cast, 2026-11-27); read 2026-12-22. CA_0769');

-- Leftover at-large seats that end.
CREATE TEMP TABLE _ca_0769_ended (office_id uuid, term_id uuid, pid uuid, name text, last_day date, how text, old_district uuid, city text) ON COMMIT DROP;
INSERT INTO _ca_0769_ended VALUES
  ('d53ec2a9-a2d1-4337-bbf9-ed34abbae1b2'::uuid, 'fb5c2256-23e2-4ee6-b728-117b819735dc'::uuid, '55cc57ed-a9c0-4303-80ff-35309b9b968a'::uuid, 'Andrew N. Mendez', DATE '2026-12-13', 'redistricted', '790af5af-d83c-48a6-8185-3cb81ff8438f'::uuid, 'Azusa'),
  ('d3c1fddc-f99c-49e9-ae6e-dc09dfb300b7'::uuid, '31629cab-8566-4857-8f4e-5282d2a23f10'::uuid, '6854ec39-d6e2-44c4-8c60-0d809234f935'::uuid, 'Laurene Weste', DATE '2026-12-07', 'redistricted', 'fe5dee96-f3d4-43e5-86e7-a6c68cfa414b'::uuid, 'Santa Clarita'),
  ('d62b5922-5125-4e36-b129-07d28945f1c6'::uuid, 'a658608f-bb24-4dc1-a89b-01a77d85b1df'::uuid, '9476ec1c-9e60-4dae-b398-c81c63f6f670'::uuid, 'Marsha McLean', DATE '2026-12-07', 'term_expired', 'bb6bdc6a-b2a5-4587-aa41-b616c903edd8'::uuid, 'Santa Clarita'),
  ('20fdfc6e-40c7-4277-846e-51341726d079'::uuid, 'a41f4f12-04f3-45b1-9217-99e28d79801e'::uuid, '069fc0f2-d1eb-4fac-828a-3d9030d4f2a9'::uuid, 'Bill Miranda', DATE '2026-12-07', 'term_expired', 'bb6bdc6a-b2a5-4587-aa41-b616c903edd8'::uuid, 'Santa Clarita');

CREATE TEMP TABLE _ca_0769_titles (city text, office_id uuid, holder text, old_title text, new_title text, old_district uuid, new_district uuid) ON COMMIT DROP;
INSERT INTO _ca_0769_titles VALUES
  ('Commerce', '5d3b3869-73fe-46ec-bdbf-a44a181b2cf9'::uuid, 'Vanessa Haro', 'Mayor', 'Council Member', '178ac4ca-fe04-40b2-a0f4-3caf1eb37e4b'::uuid, '731e2083-fe15-46e2-8473-7151d11f3bcb'::uuid),
  ('Commerce', '6621d6ad-d898-4f56-ab00-85be1e94eb15'::uuid, 'Mireya Garcia', 'Council Member', 'Council Member (Mayor)', '731e2083-fe15-46e2-8473-7151d11f3bcb'::uuid, NULL::uuid),
  ('Commerce', 'cfdb2605-873f-492e-9f95-a88e4e65d0e0'::uuid, 'Oralia Rebollo', 'Council Member', 'Council Member (Vice Mayor)', '731e2083-fe15-46e2-8473-7151d11f3bcb'::uuid, NULL::uuid),
  ('Norwalk', '8e25ebb7-3ee3-45f8-89c5-72ea60732cd0'::uuid, 'Richard LeGaspi', 'Mayor', 'Councilmember', '5677c0ab-e038-45d9-a744-141b28329036'::uuid, NULL::uuid),
  ('Norwalk', '87df841f-00bb-479c-8b40-f98490ce7fb1'::uuid, 'Margarita L. Rios', 'Vice Mayor', 'Councilmember (Mayor)', '5677c0ab-e038-45d9-a744-141b28329036'::uuid, NULL::uuid),
  ('Norwalk', '4d8a62f7-5a9b-4dd1-ba3c-63d2ca097470'::uuid, 'Ana Valencia', 'Councilmember', 'Councilmember (Vice Mayor)', '5677c0ab-e038-45d9-a744-141b28329036'::uuid, NULL::uuid),
  ('Rancho Palos Verdes', '4debd8bd-a715-4d4f-8f9e-03ef61b1e637'::uuid, 'John Cruikshank', 'Mayor', 'Council Member', 'f65af310-3142-499a-b894-4ef540998a89'::uuid, '2d8f368f-bbcd-4e90-8f4f-4359f0f42fa8'::uuid),
  ('Rancho Palos Verdes', '20c28d0e-8ce0-4990-8a52-eb40d7fa55b9'::uuid, 'Stephen Perestam', 'Council Member', 'Council Member (Mayor)', '2d8f368f-bbcd-4e90-8f4f-4359f0f42fa8'::uuid, NULL::uuid),
  ('Rancho Palos Verdes', 'adc8cdbd-bb4d-4fc1-a442-e32159b018e3'::uuid, 'George Lewis', 'Council Member', 'Council Member (Mayor Pro Tem)', '2d8f368f-bbcd-4e90-8f4f-4359f0f42fa8'::uuid, NULL::uuid),
  ('Rosemead', '85016395-3a8c-4ed3-a95c-7f58d30c99de'::uuid, 'Diana Lam', 'Mayor', 'Council Member', 'a7cfde3a-f3d6-401b-af55-14c45dad3083'::uuid, '6a6b5d86-89b2-4cac-af2e-561966e78b0a'::uuid),
  ('Rosemead', '6f1e62bf-9e6f-4714-8b09-9ad8dd669987'::uuid, 'Polly Low', 'Council Member', 'Council Member (Mayor)', '6a6b5d86-89b2-4cac-af2e-561966e78b0a'::uuid, NULL::uuid),
  ('Rosemead', '65827bf7-e717-4f62-a204-bd847faf9225'::uuid, 'Sean Dang', 'Council Member', 'Council Member (Mayor Pro Tem)', '6a6b5d86-89b2-4cac-af2e-561966e78b0a'::uuid, NULL::uuid),
  ('San Marino', 'fcca3d5b-04a6-4632-ab9d-952c406bfe84'::uuid, 'Shelley Boyle', 'Mayor', 'Council Member', 'e61f8e30-588a-4a83-ab3f-511781ede080'::uuid, 'e1730c47-4c0c-42f0-956f-089b9bbb1d0a'::uuid),
  ('San Marino', '7bf9a9bb-37bb-4f32-bea0-c08c337c34f5'::uuid, 'Calvin Lo', 'Council Member', 'Council Member (Mayor)', 'e1730c47-4c0c-42f0-956f-089b9bbb1d0a'::uuid, NULL::uuid),
  ('San Marino', '3d76673f-827a-4f99-b398-4c1b16d1ce6a'::uuid, 'Hunter Chang', 'Council Member', 'Council Member (Vice Mayor)', 'e1730c47-4c0c-42f0-956f-089b9bbb1d0a'::uuid, NULL::uuid),
  ('South Gate', '94d93446-689e-469e-a39d-302ef3588c3d'::uuid, 'Edgar Pelayo', 'Mayor', 'Council Member', 'a7c163ad-a164-4ce4-b8cc-5879be5cffa4'::uuid, NULL::uuid),
  ('South Gate', '518ac3d2-01ef-49a0-99e2-1864c7fa3663'::uuid, 'Jimmy Ozaeta', 'Vice Mayor', 'Council Member (Vice Mayor)', 'a7c163ad-a164-4ce4-b8cc-5879be5cffa4'::uuid, NULL::uuid),
  ('South Gate', '9fdccf3a-d2f7-4a23-908b-aff8034c1641'::uuid, 'Maria del Pilar Avalos', 'Council Member', 'Council Member (Mayor)', 'a7c163ad-a164-4ce4-b8cc-5879be5cffa4'::uuid, NULL::uuid),
  ('El Segundo', '58ef6bf2-8771-437a-bb03-200a64edc856'::uuid, 'John Pickhaver', 'Mayor Pro Tem', 'Council Member', '50b10c9d-85b0-4af0-b3e4-32ec73578126'::uuid, NULL::uuid),
  ('El Segundo', 'f1c6d867-79e0-40b2-b037-3c011b0fa897'::uuid, 'Michelle Keldorf', 'Council Member', 'Council Member (Mayor Pro Tem)', '50b10c9d-85b0-4af0-b3e4-32ec73578126'::uuid, NULL::uuid),
  ('West Hollywood', '3ad5c4ac-59ff-421e-932a-3222f498b824'::uuid, 'Helen Krieger', 'Mayor', 'Council Member', '4fbd256e-3d26-4ddb-af1c-f04e26e6e656'::uuid, NULL::uuid);

CREATE TEMP TABLE _ca_0769_drift ON COMMIT DROP AS
SELECT count(*) total, count(*) FILTER (WHERE NOT o.is_vacant) unflagged
  FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;

-- P1: replaced seats are held as recorded. P2: each winner ran in that council's race. P3: the rest is as the header records.
DO $$
DECLARE n int; bad text;
BEGIN
  SELECT count(*) INTO n FROM _ca_0769_plan pl
    JOIN essentials.offices o ON o.id = pl.office_id AND NOT o.is_vacant
    JOIN essentials.office_terms t ON t.id = pl.old_term_id AND t.office_id = pl.office_id AND t.politician_id = pl.old_pid
         AND t.term_end IS NULL AND t.how_ended IS NULL AND t.term_start IS NOT DISTINCT FROM pl.old_start
    JOIN essentials.politicians p ON p.id = pl.old_pid AND p.full_name = pl.old_name
   WHERE (SELECT count(*) FROM essentials.office_terms t2 WHERE t2.office_id = pl.office_id) = 1;
  IF n <> 35 THEN RAISE EXCEPTION 'CA_0769 P1: % of 35 seats are held as the header records', n; END IF;
  SELECT string_agg(pl.city || ' ' || pl.new_name, '; ') INTO bad FROM _ca_0769_plan pl
   WHERE NOT EXISTS (SELECT 1 FROM essentials.race_candidates rc JOIN essentials.races r ON r.id = rc.race_id
                       JOIN essentials.elections e ON e.id = r.election_id JOIN essentials.politicians p ON p.id = rc.politician_id
                      WHERE rc.politician_id = pl.new_pid AND p.is_active AND e.election_date = DATE '2026-11-03'
                        AND p.full_name = CASE WHEN p.id = '599cd2f1-c033-45bd-904a-30f68c813e8f' THEN 'Mark Saroyen' ELSE pl.new_name END
                        AND (r.office_id = pl.office_id OR r.position_name = pl.city || ' City Council'));
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0769 P2: did not run for this council: %', bad; END IF;
  SELECT count(*) INTO n FROM _ca_0769_plan pl JOIN essentials.offices o ON o.id = pl.office_id AND o.is_vacant AND o.vacant_since IS NULL
   WHERE pl.old_term_id IS NULL AND NOT EXISTS (SELECT 1 FROM essentials.office_terms t WHERE t.office_id = o.id);
  IF n <> 4 THEN RAISE EXCEPTION 'CA_0769 P3: % of 4 vacant district seats are as recorded', n; END IF;
  SELECT count(*) INTO n FROM _ca_0769_ended x JOIN essentials.office_terms t ON t.id = x.term_id AND t.office_id = x.office_id
         AND t.politician_id = x.pid AND t.term_end IS NULL AND t.how_ended IS NULL
    JOIN essentials.politicians p ON p.id = x.pid AND p.full_name = x.name
    JOIN essentials.offices o ON o.id = x.office_id AND o.district_id = x.old_district
   WHERE NOT EXISTS (SELECT 1 FROM essentials.races r WHERE r.office_id = x.office_id);
  IF n <> 4 THEN RAISE EXCEPTION 'CA_0769 P3: % of 4 at-large seats are as recorded', n; END IF;
  SELECT count(*) INTO n FROM _ca_0769_titles x JOIN essentials.offices o ON o.id = x.office_id AND o.title = x.old_title AND o.district_id = x.old_district;
  IF n <> 21 THEN RAISE EXCEPTION 'CA_0769 P3: % of 21 titles are as recorded', n; END IF;
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
   WHERE o.chamber_id = '73410d0a-1a5a-4d3c-9a4c-057c15fb6580'::uuid AND dd.geo_id = '0645400';
  IF n <> 4 THEN RAISE EXCEPTION 'CA_0769 P3: Manhattan Beach has % council seats, expected 4', n; END IF;
END $$;

INSERT INTO essentials.offices (id, chamber_id, district_id, title, representing_state, seats, normalized_position_name, is_appointed_position,
                                is_vacant, faces_retention_vote, voting_powers)
VALUES ('35bc21ef-dfd5-5a91-af65-b43a273480e4'::uuid, '73410d0a-1a5a-4d3c-9a4c-057c15fb6580'::uuid, 'a03981d4-dc52-4d37-b8f6-03531ae880c5'::uuid,
        'Council Member', 'CA', 1, 'Council Member', false, false, false, 'full');

CREATE TEMP TABLE _ca_0769_people ON COMMIT DROP AS
SELECT old_pid AS politician_id FROM _ca_0769_plan WHERE old_pid IS NOT NULL
UNION SELECT new_pid FROM _ca_0769_plan UNION SELECT pid FROM _ca_0769_ended;

-- @incumbency-decision: gated — closes 39 terms the day before the successor starts and opens 40, all after the 2026-11-03 election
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
   AND rc.politician_id IN (SELECT politician_id FROM _ca_0769_people);

UPDATE essentials.office_terms t SET term_end = x.last_day, how_ended = x.how FROM _ca_0769_ended x WHERE t.id = x.term_id;

UPDATE essentials.offices o SET is_vacant = false, vacant_since = NULL, description = NULL
  FROM _ca_0769_plan pl WHERE o.id = pl.office_id AND o.is_vacant;

SELECT pl.city, pl.new_name, essentials.seat_officeholder(pl.office_id, pl.new_pid, pl.starts, pl.src, 'elected', pl.prec, 'term_expired')
  FROM _ca_0769_plan pl;

UPDATE essentials.offices o
   SET district_id = NULL, description = 'At-large seat that ended when ' || x.city || ' moved to council districts. Kept for its term history; no successor seat (CA_0769).'
  FROM _ca_0769_ended x WHERE o.id = x.office_id;
DELETE FROM essentials.districts dd
 WHERE dd.id IN ('bb6bdc6a-b2a5-4587-aa41-b616c903edd8'::uuid, 'fe5dee96-f3d4-43e5-86e7-a6c68cfa414b'::uuid)
   AND NOT EXISTS (SELECT 1 FROM essentials.offices o WHERE o.district_id = dd.id);

UPDATE essentials.offices o
   SET title = x.new_title, district_id = coalesce(x.new_district, o.district_id),
       normalized_position_name = CASE WHEN o.normalized_position_name = 'Mayor' THEN 'Council Member' ELSE o.normalized_position_name END
  FROM _ca_0769_titles x WHERE o.id = x.office_id;

UPDATE essentials.politicians SET full_name = 'Mark Saroyan', last_name = 'Saroyan' WHERE id = '599cd2f1-c033-45bd-904a-30f68c813e8f'::uuid AND full_name = 'Mark Saroyen';
UPDATE essentials.race_candidates SET full_name = 'Mark Saroyan' WHERE politician_id = '599cd2f1-c033-45bd-904a-30f68c813e8f'::uuid AND full_name = 'Mark Saroyen';

UPDATE essentials.office_swearing_in s
   SET swearing_in_date = pl.starts, basis = 'published', source = pl.src, updated_at = now(),
       notes = 'Published by the city; replaces the 2026-12-01 statutory floor (CA_0769).'
  FROM _ca_0769_plan pl
  JOIN essentials.race_candidates rc ON rc.politician_id = pl.new_pid
  JOIN essentials.races r ON r.id = rc.race_id
  JOIN essentials.elections e ON e.id = r.election_id AND e.election_date = DATE '2026-11-03'
 WHERE s.office_id = r.office_id AND s.election_date = e.election_date AND pl.prec = 'day'
   AND s.basis = 'estimated' AND s.swearing_in_date = DATE '2026-12-01';

DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM _ca_0769_people;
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

DO $$
DECLARE n int; bad text;
BEGIN
  SELECT string_agg(pl.city || ' ' || pl.new_name, '; ') INTO bad FROM _ca_0769_plan pl
    LEFT JOIN essentials.office_current_holder h ON h.office_id = pl.office_id
    LEFT JOIN essentials.politicians p ON p.id = h.politician_id
    LEFT JOIN essentials.offices o ON o.id = pl.office_id
   WHERE h.politician_id IS DISTINCT FROM pl.new_pid OR h.term_start IS DISTINCT FROM pl.starts OR p.full_name IS DISTINCT FROM pl.new_name
      OR o.is_vacant OR o.district_id IS NULL;
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0769 V1: not seated: %', bad; END IF;
  SELECT string_agg(p.full_name || ' x' || c.n, '; ') INTO bad
    FROM (SELECT pl.new_pid, count(h.office_id) n FROM (SELECT DISTINCT new_pid FROM _ca_0769_plan) pl
            LEFT JOIN essentials.office_current_holder h ON h.politician_id = pl.new_pid GROUP BY 1) c
    JOIN essentials.politicians p ON p.id = c.new_pid WHERE c.n <> 1;
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0769 V2: a new member does not hold exactly one seat: %', bad; END IF;
  SELECT count(*) INTO n FROM _ca_0769_plan pl JOIN essentials.office_terms t ON t.id = pl.old_term_id AND t.term_end = pl.starts - 1 AND t.how_ended = 'term_expired';
  IF n <> 35 THEN RAISE EXCEPTION 'CA_0769 V3: % of 35 outgoing terms closed', n; END IF;
  SELECT count(*) INTO n FROM _ca_0769_ended x JOIN essentials.offices o ON o.id = x.office_id AND o.district_id IS NULL
    JOIN essentials.office_current_holder h ON h.office_id = o.id AND h.politician_id IS NULL;
  IF n <> 4 THEN RAISE EXCEPTION 'CA_0769 V4: % of 4 at-large seats ended', n; END IF;
  SELECT count(*) INTO n FROM essentials.districts WHERE id IN ('bb6bdc6a-b2a5-4587-aa41-b616c903edd8'::uuid, 'fe5dee96-f3d4-43e5-86e7-a6c68cfa414b'::uuid);
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0769 V4: % Santa Clarita at-large districts remain', n; END IF;
  SELECT string_agg(x.city || ' ' || x.holder, '; ') INTO bad FROM _ca_0769_titles x
    LEFT JOIN essentials.offices o ON o.id = x.office_id
    LEFT JOIN essentials.office_current_holder h ON h.office_id = x.office_id
    LEFT JOIN essentials.politicians p ON p.id = h.politician_id
   WHERE o.title IS DISTINCT FROM x.new_title OR p.full_name IS DISTINCT FROM x.holder;
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0769 V5: title and holder do not match: %', bad; END IF;
  SELECT count(*) INTO n FROM essentials.office_swearing_in WHERE source LIKE '%CA_0769' AND basis = 'published';
  RAISE NOTICE 'CA_0769: % swearing-in dates published', n;
  IF n = 0 THEN RAISE EXCEPTION 'CA_0769 V6: no swearing-in date was updated'; END IF;
  SELECT count(*) INTO n FROM _ca_0769_drift b, (SELECT count(*) total, count(*) FILTER (WHERE NOT o.is_vacant) unflagged
      FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id) x
   WHERE x.total = b.total - 4 AND x.unflagged = b.unflagged;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0769 V7: offices with no term changed unexpectedly'; END IF;
  RAISE NOTICE 'CA_0769: 40 seats filled, 4 at-large seats ended, 21 titles set';
END $$;

COMMIT;
