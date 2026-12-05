-- CA_0467_bioguide_ids_into_id_map.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-04.
--
-- =============================================================================
-- CA_0467: put every politicians.bioguide_id into essentials.legislative_politician_id_map
-- =============================================================================
-- WHY: ADR 0009 (docs/adr/0009-person-id-standard.md) makes the id map the one home for outside person ids, with
-- bioguide as the primary id for Congress, and says any copy of an id elsewhere is derived from the map. Task ID-2 of
-- the bill-history build-out. Before this file, 461 bioguide ids lived only in the column.
--
-- MEASURED read-only 2026-12-04: politicians.bioguide_id is non-empty on 601 rows (the often-quoted "1,086" counts
-- 485 EMPTY STRINGS as ids). The map held 140 bioguide rows, all match_method 'name', every one equal to the column
-- (0 differences, 0 ids on two people). So: 461 to insert, 140 already present.
--
-- SOURCE: unitedstates/congress-legislators, legislators-current.json (539 members) and legislators-historical.json
-- (12,232), https://unitedstates.github.io/congress-legislators/, read 2026-12-04
-- (sha256 5e9fce0a… and ed21f3d3…). The check script and its per-row output are kept in the local planning folder
-- (.planning/research/bill-history/id2/: tools/classify.py, classified.tsv).
--
-- MATCHING RULE (decides match_method; ADR 0009 § 4):
--   'seat' (541 rows) — the bioguide id exists in the official data, its surname agrees with ours, AND at least one
--       of our U.S. House or Senate office_terms for the person (state + district, or state for the Senate) overlaps
--       in time an official term of that bioguide on the same seat. A term with no start date is tested on its last
--       known day. 521 rows match on every federal term we hold; 20 ("seat-partial") match on their served term and
--       also carry a 2027 term on a new or redrawn seat (not yet in the official list) or a U.S. Senate term the
--       official data does not show (see the occupancy note below).
--   'name' (60 rows) — the id exists and the surname agrees, but no seat can confirm it: 49 people with no federal
--       office_terms at all (former members who are now governors, cabinet members or candidates — CA_0358's targeted
--       name + state match), and 11 ("seat-conflict") whose only federal term with us is a future 2027 term or a
--       Senate term the official data does not hold (Allred, Bean, Carl, Luria, McAdams, Solis; Brown, Fleming,
--       Peltola, Rogers, Sununu). Each of the 11 shares a state with the official record. These rows are leads:
--       loadMemberIds() skips 'name'. They can be raised to 'seat' once the 120th Congress roster is published.
--   No row failed: 0 unknown ids, 0 surname disagreements, 0 state conflicts.
--   Positive controls (run on a tampered copy of the input, 2026-12-04, each watched failing): a seated member given
--   another member's id -> "surname-differs"; a made-up id -> "unknown-id"; a name-only row given a seated member's
--   id -> "surname-differs"; a same-surname id from another state (Barry Moore AL given Blake Moore UT) ->
--   "state-conflict". The surname test first failed two true rows (official surnames "Graham Nordone",
--   "Hernández Rivera" are longer than ours); it now accepts our surname as a part of the official one.
--
-- WHAT THIS DOES:
--   1. Inserts the 461 missing rows (id_type 'bioguide'), match_method per the rule, verified_at now().
--   2. Raises the 140 existing rows from 'name' to 'seat' (all 140 pass the seat check) and sets their source and
--      verified_at. OLD VALUES (all match_method 'name'): source 'congress-bulk' on 116 rows (verified_at 2026-10-31)
--      and 'congress-legislators-yaml' on 24 (verified_at 2026-03-03); each row's old source and verified_at is in
--      the old_source / old_verified_at columns of the list below.
--   Writes nothing else: the column is not touched. Idempotent: a re-run inserts 0, updates 0, and the gate passes.
--
-- GATE: before — every listed person still carries the listed id and surname; no listed id is on anyone else in the
--   map. After — every politician with a non-empty bioguide_id has exactly one bioguide map row with that value, and
--   every bioguide map row equals its politician's column (601 = 601); 541 'seat', 60 'name'.
--
-- OCCUPANCY NOTE (not changed here): several House members carry U.S. Senate office_terms with no start and no end
--   (Barr, Collins, Hinson, Hageman, Letlow, Pappas, Barry Moore, Peltola, Brown, Rogers, Sununu) or dated 2025-26
--   Senate terms (Craig, Moulton, Stevens, Fleming). They look like candidacies stored as terms; to be checked
--   separately.
--
-- DRY RUN: node scripts/dry-run-migration.mjs migrations/CA_0467_bioguide_ids_into_id_map.sql
-- Dry run on prod 2026-12-04: INSERT 461, UPDATE 140, gate OK, rolled back (map still 140 afterwards). Gate
--   controls: a changed surname in the list -> PRE failed; one id skipped by the INSERT -> POST failed.
-- APPLIED: 2026-12-04 on production (apply-migration-file.mjs), on a yes from Chris Andrews. INSERT 461,
--   UPDATE 140, gate OK. Read back: column 601, map 601, seat 541, 0 differences.
-- =============================================================================

BEGIN;

CREATE TEMP TABLE ca0467_ids (
  pid uuid PRIMARY KEY, bioguide text UNIQUE NOT NULL, last_name text, method text NOT NULL, check_class text NOT NULL,
  old_source text, old_verified_at timestamptz
) ON COMMIT DROP;

INSERT INTO ca0467_ids (pid, bioguide, last_name, method, check_class, old_source, old_verified_at) VALUES
  ('7b36e7d8-f8da-4c97-b268-04d59e9b69cc'::uuid, 'A000055', 'Aderholt', 'seat', 'seat', NULL, NULL), -- Robert B. Aderholt
  ('41945b74-325e-4fa2-9cc9-edd11ead9ed3'::uuid, 'A000148', 'Auchincloss', 'seat', 'seat', NULL, NULL), -- Jake Auchincloss
  ('13d45047-8183-46bd-a04a-5f5420b710cc'::uuid, 'A000368', 'Ayotte', 'name', 'name', NULL, NULL), -- Kelly Ayotte
  ('030b5074-8335-48b3-8d6b-0ea7c09814a5'::uuid, 'A000369', 'Amodei', 'seat', 'seat', NULL, NULL), -- Mark E. Amodei
  ('2c12afd3-178d-46c3-a4ea-a09f2f796ce9'::uuid, 'A000370', 'Adams', 'seat', 'seat', NULL, NULL), -- Alma S. Adams
  ('822966a7-5f09-4151-ba43-630afbd676c2'::uuid, 'A000371', 'Aguilar', 'seat', 'seat', 'congress-legislators-yaml', '2026-03-03T19:34:27.341Z'), -- Pete Aguilar
  ('3de9e882-a816-42fc-ae70-aa93098c5d02'::uuid, 'A000372', 'Allen', 'seat', 'seat', NULL, NULL), -- Rick W. Allen
  ('2bbfde18-85fc-4beb-9378-ec22e955a78a'::uuid, 'A000375', 'Arrington', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Jodey Arrington
  ('1154e2d5-41b8-444d-b8f0-d9957999d6e7'::uuid, 'A000376', 'Allred', 'name', 'seat-conflict', NULL, NULL), -- Colin Allred
  ('7544a9ec-53aa-4ed1-86a3-5f5f4d399544'::uuid, 'A000377', 'Armstrong', 'name', 'name', NULL, NULL), -- Kelly Armstrong
  ('24ffc01e-b6f8-48c7-b3a9-eefc5b03c7bb'::uuid, 'A000379', 'Alford', 'seat', 'seat', NULL, NULL), -- Mark Alford
  ('241207b1-a9eb-459b-a381-38af1e023356'::uuid, 'A000380', 'Amo', 'seat', 'seat', NULL, NULL), -- Gabe Amo
  ('dde8a67d-a16a-4442-9732-3e620f4f561b'::uuid, 'A000381', 'Ansari', 'seat', 'seat', NULL, NULL), -- Yassamin Ansari
  ('17f7729f-22a2-4346-9434-e5f545cfe8b4'::uuid, 'A000382', 'Alsobrooks', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Angela Alsobrooks
  ('abbe5ec0-94fb-4230-bc7c-4b890e4e6387'::uuid, 'A000383', 'Armstrong', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Alan Armstrong
  ('0f74219c-7d10-4d29-85fe-0f1d834df8a7'::uuid, 'B000287', 'Becerra', 'name', 'name', NULL, NULL), -- Xavier Becerra
  ('a172a95a-b866-4ece-a7e2-47487c5ec471'::uuid, 'B000490', 'Bishop', 'seat', 'seat', NULL, NULL), -- Sanford D. Bishop, Jr.
  ('fb00c887-11f5-46f2-b822-f9848368bbd2'::uuid, 'B000668', 'Bentz', 'seat', 'seat', NULL, NULL), -- Cliff Bentz
  ('93fa4e3a-2e04-4a49-b12f-b72e9d4bfdac'::uuid, 'B000740', 'Bice', 'seat', 'seat', NULL, NULL), -- Stephanie I. Bice
  ('58c25b43-0ed1-4636-8213-b89a90f7f6a2'::uuid, 'B000825', 'Boebert', 'seat', 'seat', NULL, NULL), -- Lauren Boebert
  ('56603da5-e7ad-48a9-8c77-259513869ed4'::uuid, 'B000944', 'Brown', 'name', 'seat-conflict', NULL, NULL), -- Sherrod Brown
  ('70920806-a146-4dc3-8cc7-4566f9caf903'::uuid, 'B000997', 'Bryant', 'name', 'name', NULL, NULL), -- John Bryant
  ('b2f31e4e-eaf2-468b-957c-5a46adf759b0'::uuid, 'B001224', 'Bush', 'name', 'name', NULL, NULL), -- Cori Bush
  ('ac7faadb-52c2-4e13-9073-3a607a4f8e57'::uuid, 'B001230', 'Baldwin', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Tammy Baldwin
  ('2568b40c-a517-4eaa-b0da-eb946f9b6df9'::uuid, 'B001231', 'Berkley', 'name', 'name', NULL, NULL), -- Shelley Berkley
  ('3621bbef-a821-45fe-991c-e1744ad05203'::uuid, 'B001236', 'Boozman', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- John Boozman
  ('808ab926-365f-4b8a-a42e-628f11ecc48e'::uuid, 'B001243', 'Blackburn', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Marsha Blackburn
  ('f410dd08-b72f-416c-bde0-bf83b5af00ed'::uuid, 'B001249', 'Burns', 'name', 'name', NULL, NULL), -- Max Burns
  ('9c3974cb-355e-49ce-8633-c4450e27e4a8'::uuid, 'B001250', 'Bishop', 'name', 'name', NULL, NULL), -- Rob Bishop
  ('60f2dcfe-1669-4dee-9c32-a285f4756569'::uuid, 'B001253', 'Bean', 'name', 'seat-conflict', NULL, NULL), -- Melissa Bean
  ('2ccd34d7-ca08-45d1-bfe0-f64c63349e18'::uuid, 'B001257', 'Bilirakis', 'seat', 'seat', NULL, NULL), -- Gus M. Bilirakis
  ('8ee77a4f-4653-45d4-ab9c-15061ff4ecbb'::uuid, 'B001260', 'Buchanan', 'seat', 'seat', NULL, NULL), -- Vern Buchanan
  ('e4b27d5e-59de-4e71-a8a7-28e7b9a80807'::uuid, 'B001261', 'Barrasso', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- John Barrasso
  ('535591bf-7151-48ba-81b4-e8d9983def72'::uuid, 'B001267', 'Bennet', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Michael Bennet
  ('21c9e711-fb18-4afb-884f-08acd2b598ba'::uuid, 'B001270', 'Bass', 'name', 'name', NULL, NULL), -- Karen Ruth Bass
  ('bd630c8f-14da-4149-b95c-6da7eddaab8f'::uuid, 'B001277', 'Blumenthal', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Richard Blumenthal
  ('6ffb9093-7489-4197-aebc-67065c239fc3'::uuid, 'B001278', 'Bonamici', 'seat', 'seat', NULL, NULL), -- Suzanne Bonamici
  ('dd93f609-82f5-4923-8a0e-d73b58120b80'::uuid, 'B001281', 'Beatty', 'seat', 'seat', NULL, NULL), -- Joyce Beatty
  ('164fb70e-b8c1-48cd-a6ef-12d80165c67d'::uuid, 'B001282', 'Barr', 'seat', 'seat-partial', NULL, NULL), -- Andy Barr
  ('01147c2b-0f40-4255-b09e-b5a19a45fd31'::uuid, 'B001285', 'Brownley', 'seat', 'seat', 'congress-legislators-yaml', '2026-03-03T19:34:18.715Z'), -- Julia Brownley
  ('0d635e23-f206-44fc-bac1-e309b932a081'::uuid, 'B001287', 'Bera', 'seat', 'seat-partial', NULL, NULL), -- Ami Bera
  ('872f60a5-7ded-473b-87a8-a904d6ca4d6e'::uuid, 'B001288', 'Booker', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Cory Booker
  ('c4ad307f-b38a-409c-8190-8dedad609d88'::uuid, 'B001291', 'Babin', 'seat', 'seat', NULL, NULL), -- Brian Babin
  ('0c1eef2f-19be-440f-b3d9-bd99d44ec056'::uuid, 'B001292', 'Beyer', 'seat', 'seat', NULL, NULL), -- Don Beyer
  ('01c4093a-db5a-4f92-9caa-b54c1e44c63a'::uuid, 'B001295', 'Bost', 'seat', 'seat', NULL, NULL), -- Mike Bost
  ('6d11b72d-fb42-49ca-b44f-89ef02defbb7'::uuid, 'B001296', 'Boyle', 'seat', 'seat', NULL, NULL), -- Brendan F. Boyle
  ('0cc444a0-2ae6-48c3-ac8c-a99f45f1e14c'::uuid, 'B001298', 'Bacon', 'seat', 'seat', NULL, NULL), -- Don Bacon
  ('023c6644-356e-4afb-925b-e20f9c32209b'::uuid, 'B001299', 'Banks', 'seat', 'seat', 'congress-legislators-yaml', '2026-03-03T19:34:17.869Z'), -- Jim Banks
  ('5bd54ac0-c8b9-486c-844c-ecc4313e5de7'::uuid, 'B001300', 'Barragán', 'seat', 'seat', NULL, NULL), -- Nanette Diaz Barragán
  ('98c51f29-fa5d-4368-8330-cb2420746f45'::uuid, 'B001301', 'Bergman', 'seat', 'seat', NULL, NULL), -- Jack Bergman
  ('8118811a-aadd-4eb9-9208-de0f5d3b29ad'::uuid, 'B001302', 'Biggs', 'seat', 'seat', NULL, NULL), -- Andy Biggs
  ('f9abc9e1-e1d5-4cd9-9983-a403dc94a5fc'::uuid, 'B001303', 'Blunt Rochester', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Lisa Blunt Rochester
  ('60329719-1d5b-4bb4-8295-38ea18f6f378'::uuid, 'B001304', 'Brown', 'name', 'name', NULL, NULL), -- Anthony G. Brown
  ('401f1fab-c996-4b1a-92f7-2817c5dd4619'::uuid, 'B001305', 'Budd', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Ted Budd
  ('d053e66a-762e-4514-8e16-2ae672ee47e1'::uuid, 'B001306', 'Balderson', 'seat', 'seat', NULL, NULL), -- Troy Balderson
  ('6b2cfe00-2c5a-47bf-a1ae-59a0a3ca8452'::uuid, 'B001307', 'Baird', 'seat', 'seat', 'congress-legislators-yaml', '2026-03-03T19:34:24.089Z'), -- Jim Baird
  ('56c566e1-c4be-47fe-8c39-2fa235de61ba'::uuid, 'B001309', 'Burchett', 'seat', 'seat', NULL, NULL), -- Tim Burchett
  ('a73e7a2a-48b0-4636-8fa4-5324ede65833'::uuid, 'B001310', 'Braun', 'name', 'name', NULL, NULL), -- Mike Braun
  ('e7f9cb36-33ae-4291-94da-57d956c822af'::uuid, 'B001313', 'Brown', 'seat', 'seat', NULL, NULL), -- Shontel M. Brown
  ('34042ebd-71f0-4a8c-abd8-7389da45b754'::uuid, 'B001314', 'Bean', 'seat', 'seat', NULL, NULL), -- Aaron Bean
  ('6192aa12-077f-42a8-a4cc-fcdf5d56355f'::uuid, 'B001315', 'Budzinski', 'seat', 'seat', NULL, NULL), -- Nikki Budzinski
  ('df39a562-e7e8-481f-a2ed-fa0d2f0c3a79'::uuid, 'B001316', 'Burlison', 'seat', 'seat', NULL, NULL), -- Eric Burlison
  ('5297cab2-3706-458e-85cb-a6146347cbfb'::uuid, 'B001317', 'Brecheen', 'seat', 'seat', NULL, NULL), -- Josh Brecheen
  ('202729e0-489b-40d4-8ce8-ef58f4f22b22'::uuid, 'B001318', 'Balint', 'seat', 'seat', NULL, NULL), -- Becca Balint
  ('0ba1cecc-8493-495b-8d58-34d50bbacfba'::uuid, 'B001319', 'Britt', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Katie Britt
  ('68cb7b25-384b-4c56-9730-d661996060d7'::uuid, 'B001321', 'Barrett', 'seat', 'seat', NULL, NULL), -- Tom Barrett
  ('c60ccfdc-8065-431b-90ef-8aac1cb1d667'::uuid, 'B001322', 'Baumgartner', 'seat', 'seat', NULL, NULL), -- Michael Baumgartner
  ('07c7a121-520f-4651-a1a0-5f38d20f8e0b'::uuid, 'B001323', 'Begich', 'seat', 'seat', NULL, NULL), -- Nicholas J. Begich III
  ('ac0ab246-72b3-4714-add0-70e058aee506'::uuid, 'B001324', 'Bell', 'seat', 'seat', NULL, NULL), -- Wesley Bell
  ('7f991f5f-005b-40b9-8b23-ef91cef5c882'::uuid, 'B001325', 'Biggs', 'seat', 'seat', NULL, NULL), -- Sheri Biggs
  ('7aad2a83-2f05-4570-aa7a-eb7a8c602ebd'::uuid, 'B001326', 'Bynum', 'seat', 'seat', NULL, NULL), -- Janelle Bynum
  ('ac16b65b-c438-40e4-b192-1a01418c2225'::uuid, 'B001327', 'Bresnahan', 'seat', 'seat', NULL, NULL), -- Robert P. Bresnahan, Jr.
  ('230d1dac-ddbc-472d-9314-89967917eb5a'::uuid, 'B001328', 'Blair', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Everton Blair Jr.
  ('97b8516d-37a6-46e5-8030-60ac927ced4f'::uuid, 'C000059', 'Calvert', 'seat', 'seat-partial', NULL, NULL), -- Ken Calvert
  ('750717e7-1f22-42a7-86fd-e065caf343de'::uuid, 'C000127', 'Cantwell', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Maria Cantwell
  ('ecc7d78b-8a9c-4e05-9752-d5f90b02160b'::uuid, 'C000537', 'Clyburn', 'seat', 'seat', NULL, NULL), -- James E. Clyburn
  ('2971d4f9-1433-4dcd-aaa7-193241ef3c95'::uuid, 'C000880', 'Crapo', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Mike Crapo
  ('6b817122-f196-4b72-b0b4-2d9763c4be47'::uuid, 'C001035', 'Collins', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Susan M. Collins
  ('c45b3872-ec1d-4758-bf9d-f12a0a5c2a3f'::uuid, 'C001039', 'Cammack', 'seat', 'seat', NULL, NULL), -- Kat Cammack
  ('6ca6aabe-6a7f-46b7-b51d-620a7f5c9913'::uuid, 'C001047', 'Moore Capito', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Shelley Moore Capito
  ('2aa44302-0cd5-4ad1-9c43-557bb99bb88b'::uuid, 'C001051', 'Carter', 'seat', 'seat', NULL, NULL), -- John Carter
  ('23cc5b70-f133-4b32-a785-ee6445fb70d7'::uuid, 'C001053', 'Cole', 'seat', 'seat', NULL, NULL), -- Tom Cole
  ('6a04d1f3-1065-45cb-9084-60906a70383b'::uuid, 'C001054', 'Carl', 'name', 'seat-conflict', NULL, NULL), -- Jerry Carl
  ('649b2735-de39-459b-8ec5-b2b4923fb51d'::uuid, 'C001055', 'Case', 'seat', 'seat', NULL, NULL), -- Ed Case
  ('2b022ce1-6272-40db-9332-015a057ec9f8'::uuid, 'C001056', 'Cornyn', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- John Cornyn
  ('196e8502-0aab-49a8-a6a0-6626bf121f34'::uuid, 'C001059', 'Costa', 'seat', 'seat', NULL, NULL), -- Jim Costa
  ('8a776315-0da0-43a9-9f35-0cc2408ec6e4'::uuid, 'C001061', 'Cleaver', 'seat', 'seat', NULL, NULL), -- Emanuel Cleaver
  ('b28df80b-5302-4016-9274-8f8320b5b9a9'::uuid, 'C001063', 'Cuellar', 'seat', 'seat', NULL, NULL), -- Henry Cuellar
  ('12623f00-b182-4511-a5a1-c715113b96cc'::uuid, 'C001066', 'Castor', 'seat', 'seat', NULL, NULL), -- Kathy Castor
  ('efa0cb88-6ae0-47dc-abe1-b1388983addf'::uuid, 'C001067', 'Clarke', 'seat', 'seat', NULL, NULL), -- Yvette D. Clarke
  ('7b2966fb-0b21-4db1-a3ad-f7f2cc69a4bb'::uuid, 'C001068', 'Cohen', 'seat', 'seat', NULL, NULL), -- Steve Cohen
  ('c4c7733e-dec4-43ef-a7ac-c9547bd91a1a'::uuid, 'C001069', 'Courtney', 'seat', 'seat', NULL, NULL), -- Joe Courtney
  ('91c72443-147f-4d1f-adab-ee415dab5ea6'::uuid, 'C001072', 'Carson', 'seat', 'seat', 'congress-legislators-yaml', '2026-03-03T19:34:23.561Z'), -- André Carson
  ('eff33c8a-38f6-421f-a8de-24518c52d650'::uuid, 'C001075', 'Cassidy', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Bill Cassidy
  ('d75dfa60-351b-4f0d-880a-45acf013c82a'::uuid, 'C001080', 'Chu', 'seat', 'seat', 'congress-legislators-yaml', '2026-03-03T19:34:19.626Z'), -- Judy Chu
  ('20880991-553f-4eb4-8be3-ac10157d1c15'::uuid, 'C001087', 'Crawford', 'seat', 'seat', NULL, NULL), -- Eric A. "Rick" Crawford
  ('eaab08fa-c93d-44de-ad8e-06275658dddc'::uuid, 'C001088', 'Coons', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Chris Coons
  ('7c7b5942-8ad8-4e15-bd62-f16be22d676e'::uuid, 'C001091', 'Castro', 'seat', 'seat', NULL, NULL), -- Joaquin Castro
  ('00d1924e-50d9-485c-8e35-f3856553fdf9'::uuid, 'C001093', 'Collins', 'name', 'name', NULL, NULL), -- Doug Collins
  ('0942f325-1180-4e1a-b1df-06438f1792a3'::uuid, 'C001095', 'Cotton', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Tom Cotton
  ('88c06231-8e34-43ff-befb-8868b44383e6'::uuid, 'C001096', 'Cramer', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Kevin Cramer
  ('a8bda21a-a5ca-4c15-9612-10fad5d5c9d6'::uuid, 'C001098', 'Cruz', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Ted Cruz
  ('7bf73fb2-1b31-412e-913d-835bfd3e326d'::uuid, 'C001101', 'Clark', 'seat', 'seat', NULL, NULL), -- Katherine Clark
  ('4bf58192-5208-4c5f-93f1-ac0a7e6b162d'::uuid, 'C001103', 'Carter', 'seat', 'seat', NULL, NULL), -- Earl L. "Buddy" Carter
  ('4fbc85b6-5d8b-4ee6-8328-adb433897b2e'::uuid, 'C001108', 'Comer', 'seat', 'seat', NULL, NULL), -- James Comer
  ('c06165d2-008c-4fe3-93cd-e31fbd6e377f'::uuid, 'C001110', 'Correa', 'seat', 'seat', NULL, NULL), -- Lou Correa
  ('565438e0-04f1-4d2d-87cf-44df42ac1173'::uuid, 'C001112', 'Carbajal', 'seat', 'seat', NULL, NULL), -- Salud Carbajal
  ('91f87a53-13bc-4d35-b3c8-49227ae80faa'::uuid, 'C001113', 'Cortez Masto', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Catherine Cortez Masto
  ('b87583fe-2348-4bf3-aba5-12f5f88d3606'::uuid, 'C001114', 'Curtis', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- John Curtis
  ('4e29212d-3ff9-42fc-bcd8-817ad6fd90d7'::uuid, 'C001115', 'Cloud', 'seat', 'seat', NULL, NULL), -- Michael Cloud
  ('94d6a044-7a03-400d-8092-00aac9859c9b'::uuid, 'C001116', 'Clyde', 'seat', 'seat', NULL, NULL), -- Andrew S. Clyde
  ('05cf439f-3932-4398-b97b-4fd9a7506934'::uuid, 'C001117', 'Casten', 'seat', 'seat', NULL, NULL), -- Sean Casten
  ('e4deeac3-b172-473d-9696-a07d874f4795'::uuid, 'C001118', 'Cline', 'seat', 'seat', NULL, NULL), -- Ben Cline
  ('00b75ed0-3355-4bc5-a426-1667c12e2486'::uuid, 'C001119', 'Craig', 'seat', 'seat-partial', NULL, NULL), -- Angie Craig
  ('deae1b6d-3aa5-43fe-aff3-df73052cc434'::uuid, 'C001120', 'Crenshaw', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Dan Crenshaw
  ('141a93cb-773a-416e-bb60-05334bd08852'::uuid, 'C001121', 'Crow', 'seat', 'seat', NULL, NULL), -- Jason Crow
  ('be2943b7-f634-42f4-8ab8-15db8138169f'::uuid, 'C001123', 'Cisneros', 'seat', 'seat', 'congress-legislators-yaml', '2026-03-03T19:34:20.991Z'), -- Gil Cisneros
  ('a1f17921-9054-4946-8dd5-01cb1173a036'::uuid, 'C001125', 'Carter', 'seat', 'seat', NULL, NULL), -- Troy A. Carter
  ('2dadf0d8-b767-4963-89ff-04441e995501'::uuid, 'C001126', 'Carey', 'seat', 'seat', NULL, NULL), -- Mike Carey
  ('3768a470-ae44-4621-bb46-7596653d2cf4'::uuid, 'C001127', 'Cherfilus-McCormick', 'name', 'name', NULL, NULL), -- Sheila Cherfilus-McCormick
  ('b6542655-fc71-4b18-a022-6528522cdcae'::uuid, 'C001129', 'Collins', 'seat', 'seat-partial', NULL, NULL), -- Mike Collins
  ('10d7e182-3200-41d1-b391-2b9abad273ca'::uuid, 'C001130', 'Crockett', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Jasmine Crockett
  ('24e22813-4b39-4305-979d-1ea5f210a4f4'::uuid, 'C001131', 'Casar', 'seat', 'seat-partial', NULL, NULL), -- Greg Casar
  ('8bb653bd-9cfb-4c1e-a2a0-76b5258c1e61'::uuid, 'C001132', 'Crane', 'seat', 'seat', NULL, NULL), -- Elijah Crane
  ('c84bc9f3-6398-4d58-92b8-bbe6f6d1cdd3'::uuid, 'C001133', 'Ciscomani', 'seat', 'seat', NULL, NULL), -- Juan Ciscomani
  ('f0235587-d1e8-412d-970c-16b50b2b185f'::uuid, 'C001136', 'Conaway', 'seat', 'seat', NULL, NULL), -- Herbert C. Conaway, Jr.
  ('3558abe8-0f43-45bb-9414-b91433d2b5f3'::uuid, 'C001137', 'Crank', 'seat', 'seat', NULL, NULL), -- Jeff Crank
  ('13972902-fa8a-4ebc-91f6-b451db77c7d1'::uuid, 'D000032', 'Donalds', 'seat', 'seat', NULL, NULL), -- Byron Donalds
  ('0e65d006-9ede-4d90-b13b-23874d67b674'::uuid, 'D000096', 'Davis', 'seat', 'seat', NULL, NULL), -- Danny K. Davis
  ('610bb358-bae9-4ce8-beaf-a33a27d5ba49'::uuid, 'D000197', 'DeGette', 'seat', 'seat', NULL, NULL), -- Diana DeGette
  ('95dd596c-273e-4d68-948c-565ce7bbc4a1'::uuid, 'D000216', 'DeLauro', 'seat', 'seat', NULL, NULL), -- Rosa L. DeLauro
  ('f38f8dde-2073-4a22-a577-2a96ea9c15c3'::uuid, 'D000230', 'Davis', 'seat', 'seat', NULL, NULL), -- Donald G. Davis
  ('9739fb00-209f-4ed0-ad06-b9d97d74ced1'::uuid, 'D000294', 'DeWine', 'name', 'name', NULL, NULL), -- Mike DeWine
  ('ad8e300f-59f0-4cc6-a818-1986842353d1'::uuid, 'D000399', 'Doggett', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Lloyd Doggett
  ('c20345d9-e451-4813-8645-985734fedba3'::uuid, 'D000530', 'Deluzio', 'seat', 'seat', NULL, NULL), -- Christopher R. Deluzio
  ('2c3372a7-dadc-4622-944c-1783abe57b56'::uuid, 'D000563', 'Durbin', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Richard Durbin
  ('c3cb5289-17af-4952-9894-dbddfcd50484'::uuid, 'D000594', 'De La Cruz', 'seat', 'seat', NULL, NULL), -- Monica De La Cruz
  ('f529c1d6-7a48-4607-b3aa-a96bea7f0d26'::uuid, 'D000600', 'Diaz-Balart', 'seat', 'seat', NULL, NULL), -- Mario Diaz-Balart
  ('becbb10c-fc9a-4125-9650-caec79be0d46'::uuid, 'D000614', 'Duffy', 'name', 'name', NULL, NULL), -- Sean Duffy
  ('83775f9b-ed73-433b-87c0-fe0f9a177bba'::uuid, 'D000616', 'DesJarlais', 'seat', 'seat', NULL, NULL), -- Scott DesJarlais
  ('fa64bf50-3abd-455f-ba78-5845ab983299'::uuid, 'D000617', 'DelBene', 'seat', 'seat', NULL, NULL), -- Suzan K. DelBene
  ('24109768-01ad-4bab-b833-b7bc1d8f437d'::uuid, 'D000618', 'Daines', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Steve Daines
  ('358d0829-8d2b-46ea-9af2-251f48960014'::uuid, 'D000621', 'DeSantis', 'name', 'name', NULL, NULL), -- Ron DeSantis
  ('059dab9f-a79a-4664-b4cf-26b0655c596f'::uuid, 'D000622', 'Duckworth', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Tammy Duckworth
  ('bc29096f-63ce-41f7-8d51-c4e6cfa87f8c'::uuid, 'D000623', 'DeSaulnier', 'seat', 'seat', NULL, NULL), -- Mark DeSaulnier
  ('91d28127-8183-4b67-a1fb-dc8a150f6199'::uuid, 'D000624', 'Dingell', 'seat', 'seat', NULL, NULL), -- Debbie Dingell
  ('d7f3b400-2d9f-4d23-bd02-9edea5274e92'::uuid, 'D000626', 'Davidson', 'seat', 'seat', NULL, NULL), -- Warren Davidson
  ('66dd6633-ef79-46d1-87b6-5b52203de64c'::uuid, 'D000628', 'Dunn', 'seat', 'seat', NULL, NULL), -- Neal P. Dunn
  ('d6fbaae8-9a07-4a81-9dba-5c450548f14f'::uuid, 'D000629', 'Davids', 'seat', 'seat', NULL, NULL), -- Sharice Davids
  ('ff090074-25d8-4db5-96e8-c60de6893e6d'::uuid, 'D000630', 'Delgado', 'name', 'name', NULL, NULL), -- Antonio Delgado
  ('bf942e86-fe8c-496f-9a36-212e9f9403e3'::uuid, 'D000631', 'Dean', 'seat', 'seat', NULL, NULL), -- Madeleine Dean
  ('b35a0fe2-0731-47d7-bf4c-40086376ec19'::uuid, 'D000634', 'Downing', 'seat', 'seat', NULL, NULL), -- Troy Downing
  ('13dcf1a8-c0bf-4e2f-92aa-46637182b42a'::uuid, 'D000635', 'Dexter', 'seat', 'seat', NULL, NULL), -- Maxine Dexter
  ('bb7b3620-83cb-4b88-a823-95a8e09f6e46'::uuid, 'E000071', 'Ellzey', 'seat', 'seat', NULL, NULL), -- Jake Ellzey
  ('0fd6132b-eb62-461d-98f7-8449fb3adbf2'::uuid, 'E000235', 'Ezell', 'seat', 'seat', NULL, NULL), -- Mike Ezell
  ('f7763de5-8cb1-439b-9176-2c16070c01df'::uuid, 'E000246', 'Edwards', 'seat', 'seat', NULL, NULL), -- Chuck Edwards
  ('9b7310b5-d12f-419d-af87-6ad834a1055a'::uuid, 'E000288', 'Ellison', 'name', 'name', NULL, NULL), -- Keith Ellison
  ('944c7d2e-470c-47f4-9edd-3f47a0a93e0f'::uuid, 'E000294', 'Emmer', 'seat', 'seat', NULL, NULL), -- Tom Emmer
  ('130591ca-bfd1-4691-916b-3570341b04fb'::uuid, 'E000295', 'Ernst', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Joni Ernst
  ('3c962502-99c7-46ec-ae6b-0c69143f571c'::uuid, 'E000296', 'Evans', 'seat', 'seat', NULL, NULL), -- Dwight Evans
  ('26636234-c292-4a02-8205-6b84f6864f82'::uuid, 'E000297', 'Espaillat', 'seat', 'seat', NULL, NULL), -- Adriano Espaillat
  ('c59d862c-c8bc-462f-8386-cc176aa9c973'::uuid, 'E000298', 'Estes', 'seat', 'seat', NULL, NULL), -- Ron Estes
  ('276f0f2c-c521-417a-beb4-120b99915f13'::uuid, 'E000299', 'Escobar', 'seat', 'seat', NULL, NULL), -- Veronica Escobar
  ('0a636eab-2b48-42d6-a4c6-e5759fb4c306'::uuid, 'E000300', 'Evans', 'seat', 'seat', NULL, NULL), -- Gabe Evans
  ('87560825-eced-4690-be06-88549f0f83cf'::uuid, 'E000301', 'Elfreth', 'seat', 'seat', NULL, NULL), -- Sarah Elfreth
  ('122f4dcd-efb7-4631-b4ec-a46287ef39d5'::uuid, 'F000110', 'Fields', 'seat', 'seat', NULL, NULL), -- Cleo Fields
  ('c6187c67-fa60-4fa2-917f-543cd7fc441f'::uuid, 'F000246', 'Fallon', 'seat', 'seat', NULL, NULL), -- Pat Fallon
  ('c25acca0-f280-469c-b708-c314d8036036'::uuid, 'F000446', 'Feenstra', 'seat', 'seat', NULL, NULL), -- Randy Feenstra
  ('21b9bbfb-cb9b-44ab-90d5-8d3c847b8485'::uuid, 'F000450', 'Foxx', 'seat', 'seat', NULL, NULL), -- Virginia Foxx
  ('f45dfff4-2279-4d59-b682-160bb402b37b'::uuid, 'F000454', 'Foster', 'seat', 'seat', NULL, NULL), -- Bill Foster
  ('a750bce8-a3ec-45fb-9812-5bb6f726e32f'::uuid, 'F000456', 'Fleming', 'name', 'seat-conflict', NULL, NULL), -- John Fleming
  ('d367c814-6226-44d3-b0bb-fdf6c2540f51'::uuid, 'F000459', 'Fleischmann', 'seat', 'seat', NULL, NULL), -- Charles J. "Chuck" Fleischmann
  ('b4040115-b3ea-4500-89cf-1ddaecafc94e'::uuid, 'F000462', 'Frankel', 'seat', 'seat-partial', NULL, NULL), -- Lois Frankel
  ('3149d855-8d85-4080-b0d6-fb83be500533'::uuid, 'F000463', 'Fischer', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Deb Fischer
  ('a5d68f92-d5e2-4fa1-a191-a64e8ebb2ada'::uuid, 'F000466', 'Fitzpatrick', 'seat', 'seat', NULL, NULL), -- Brian K. Fitzpatrick
  ('af3deea9-ba89-4d48-b16a-fa785b35a827'::uuid, 'F000468', 'Fletcher', 'seat', 'seat', NULL, NULL), -- Lizzie Fletcher
  ('4112b70d-e961-4313-987e-8673e9f39f22'::uuid, 'F000469', 'Fulcher', 'seat', 'seat', NULL, NULL), -- Russ Fulcher
  ('dbb2888a-78f8-4f86-b793-52e90a9a2826'::uuid, 'F000470', 'Fischbach', 'seat', 'seat', NULL, NULL), -- Michelle Fischbach
  ('7e2ff82b-e665-422f-a6b9-ee65682b1f6d'::uuid, 'F000471', 'Fitzgerald', 'seat', 'seat', NULL, NULL), -- Scott Fitzgerald
  ('23f38835-0bf7-43c7-88fa-229004eb9c3d'::uuid, 'F000472', 'Franklin', 'seat', 'seat', NULL, NULL), -- Scott Franklin
  ('527e6a87-9593-4191-bd25-ddfa3159ee52'::uuid, 'F000474', 'Flood', 'seat', 'seat', NULL, NULL), -- Mike Flood
  ('dc0a717a-67ef-4ca2-9c43-4896fad03392'::uuid, 'F000475', 'Finstad', 'seat', 'seat', NULL, NULL), -- Brad Finstad
  ('eeeab0bd-ce73-4152-8e80-679d3d031ad7'::uuid, 'F000476', 'Frost', 'seat', 'seat', NULL, NULL), -- Maxwell Frost
  ('248c67f9-b8bf-4627-b358-a0f49b47abe7'::uuid, 'F000477', 'Foushee', 'seat', 'seat', NULL, NULL), -- Valerie P. Foushee
  ('aded369b-b50c-439d-bd72-e9c5039a38c3'::uuid, 'F000478', 'Fry', 'seat', 'seat', NULL, NULL), -- Russell Fry
  ('e89abbed-b93c-4a07-a1b1-fe33060ebec7'::uuid, 'F000479', 'Fetterman', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- John Fetterman
  ('e228243c-4d7c-4a61-87c9-2e3f7a9d6afd'::uuid, 'F000480', 'Fong', 'seat', 'seat', NULL, NULL), -- Vince Fong
  ('e54e3ded-838d-4980-82c8-ef23c19118a7'::uuid, 'F000481', 'Figures', 'seat', 'seat', NULL, NULL), -- Shomari Figures
  ('01e077b4-201c-41a8-b765-d86c675cf841'::uuid, 'F000482', 'Fedorchak', 'seat', 'seat', NULL, NULL), -- Julie Fedorchak
  ('e099da71-f9d9-445d-96d9-179952bd539c'::uuid, 'F000483', 'Friedman', 'seat', 'seat', 'congress-legislators-yaml', '2026-03-03T19:34:20.536Z'), -- Laura Friedman
  ('a5a58bc3-e654-4a35-8418-84e1ba57506f'::uuid, 'F000484', 'Fine', 'seat', 'seat', NULL, NULL), -- Randy Fine
  ('8c4ce29b-84ae-445b-9531-9fdaceb5d420'::uuid, 'F000485', 'Fuller', 'seat', 'seat', NULL, NULL), -- Clay Fuller
  ('20aa1064-bbe7-484c-b779-28d99e92e608'::uuid, 'G000359', 'Graham', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Lindsey Graham
  ('dd5d3f6d-fc82-4774-b510-287ec47cbd84'::uuid, 'G000386', 'Grassley', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Chuck Grassley
  ('fe96da99-4c28-42b7-841f-1d25b2c47406'::uuid, 'G000546', 'Graves', 'seat', 'seat', NULL, NULL), -- Sam Graves
  ('449ad20f-7190-4c59-9809-0805e5a0edd8'::uuid, 'G000553', 'Green', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Al Green
  ('463f8a89-e12c-4b92-8df1-0fed43dc4441'::uuid, 'G000555', 'Gillibrand', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Kirsten Gillibrand
  ('76946887-bbad-4f41-82f0-223e2d0b2545'::uuid, 'G000556', 'Grayson', 'name', 'name', NULL, NULL), -- Alan Grayson
  ('056b7a21-bdf1-4d7d-a992-be0f5db74fb0'::uuid, 'G000558', 'Guthrie', 'seat', 'seat', NULL, NULL), -- Brett Guthrie
  ('28eeeb86-5ec1-48dd-86a7-9cf6d7771949'::uuid, 'G000559', 'Garamendi', 'seat', 'seat', NULL, NULL), -- John Garamendi
  ('efd863c6-df64-4b40-9b49-73ddd003dc5d'::uuid, 'G000565', 'Gosar', 'seat', 'seat', NULL, NULL), -- Paul A. Gosar
  ('9298415e-b8e5-4ccf-9f2a-b9366dd8ca1a'::uuid, 'G000567', 'Griffin', 'name', 'name', NULL, NULL), -- Tim Griffin
  ('12eef223-444e-4bed-8081-f1fd26c43e42'::uuid, 'G000568', 'Griffith', 'seat', 'seat', NULL, NULL), -- Morgan Griffith
  ('9a203de1-f2dc-46d6-86d1-ee40562a79c6'::uuid, 'G000571', 'Gabbard', 'name', 'name', NULL, NULL), -- Tulsi Gabbard
  ('0fd03798-714d-4976-a9b6-448aa22d8a68'::uuid, 'G000574', 'Gallego', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Ruben Gallego
  ('b1b79d5e-4e85-4348-ac57-65506c2dec60'::uuid, 'G000576', 'Grothman', 'seat', 'seat', NULL, NULL), -- Glenn Grothman
  ('e8228875-8fed-4f62-8184-22c5bb0093e1'::uuid, 'G000580', 'Garrett', 'name', 'name', NULL, NULL), -- Thomas A. Garrett, Jr.
  ('6a18fa31-ad05-481a-bf5e-ecaa5cd193d1'::uuid, 'G000581', 'Gonzalez', 'seat', 'seat', NULL, NULL), -- Vicente Gonzalez
  ('1d10c52b-e94a-40a2-a3bf-5f6ae8169818'::uuid, 'G000582', 'González-Colón', 'name', 'name', NULL, NULL), -- Jenniffer González-Colón
  ('c4251d10-6fba-4a5a-b8a9-f4b2f4634f0d'::uuid, 'G000583', 'Gottheimer', 'seat', 'seat', NULL, NULL), -- Josh Gottheimer
  ('1021e185-125e-4004-91bb-436a9727e4a9'::uuid, 'G000584', 'Gianforte', 'name', 'name', NULL, NULL), -- Greg Gianforte
  ('99d93781-7c5f-492c-b959-ee502ca05c29'::uuid, 'G000585', 'Gomez', 'seat', 'seat', 'congress-legislators-yaml', '2026-03-03T19:34:22.165Z'), -- Jimmy Gomez
  ('2bc2ecee-9c21-47cd-ae0f-d712b1fa8b3e'::uuid, 'G000586', 'García', 'seat', 'seat', NULL, NULL), -- Jesús G. "Chuy" García
  ('b956345e-e9fb-4e4f-97b3-ed2213f5da1e'::uuid, 'G000587', 'Garcia', 'seat', 'seat', NULL, NULL), -- Sylvia Garcia
  ('d141e4b7-f9a7-4ab0-927a-ba08348eab13'::uuid, 'G000589', 'Gooden', 'seat', 'seat', NULL, NULL), -- Lance Gooden
  ('2d0245b5-08f7-4c07-a1ba-0b01e066ee7d'::uuid, 'G000591', 'Guest', 'seat', 'seat', NULL, NULL), -- Michael Guest
  ('c420f946-332c-46ed-be88-4cd11aa47543'::uuid, 'G000592', 'Golden', 'seat', 'seat', NULL, NULL), -- Jared Golden
  ('3030383b-2aaf-40fd-9dfb-8867d1d02f99'::uuid, 'G000593', 'Gimenez', 'seat', 'seat', NULL, NULL), -- Carlos A. Gimenez
  ('27670793-ddd3-46af-9974-157d6b5c1b86'::uuid, 'G000595', 'Good', 'name', 'name', NULL, NULL), -- Bob Good
  ('587df016-35d9-43af-b839-db4899c384fc'::uuid, 'G000597', 'Garbarino', 'seat', 'seat', NULL, NULL), -- Andrew R. Garbarino
  ('28a5f098-7f90-4fa9-af7e-c034d49cb538'::uuid, 'G000598', 'Garcia', 'seat', 'seat', 'congress-legislators-yaml', '2026-03-03T19:34:25.516Z'), -- Robert Garcia
  ('c7f357ce-2fa0-4760-921b-905ff6a63944'::uuid, 'G000599', 'Goldman', 'seat', 'seat', NULL, NULL), -- Daniel S. Goldman
  ('a24347dd-c92d-4fca-9629-48cf7631b0c5'::uuid, 'G000600', 'Gluesenkamp Perez', 'seat', 'seat', NULL, NULL), -- Marie Gluesenkamp Perez
  ('846501ab-5b92-4270-97ed-21a43842c726'::uuid, 'G000601', 'Goldman', 'seat', 'seat', NULL, NULL), -- Craig Goldman
  ('643cde96-6b12-4fce-a404-0191a5c7f9bd'::uuid, 'G000602', 'Gillen', 'seat', 'seat', NULL, NULL), -- Laura Gillen
  ('4b7c5474-9a09-4e12-8f74-17d5748909b3'::uuid, 'G000603', 'Gill', 'seat', 'seat', NULL, NULL), -- Brandon Gill
  ('49bd310d-45b4-4207-b934-e063b3435cc1'::uuid, 'G000604', 'Goodlander', 'seat', 'seat', NULL, NULL), -- Maggie Goodlander
  ('1b473093-b86b-4b39-990b-19859d163080'::uuid, 'G000605', 'Gray', 'seat', 'seat', NULL, NULL), -- Adam Gray
  ('b0215f01-089f-4892-85a1-f9abcb4ff4af'::uuid, 'G000606', 'Grijalva', 'seat', 'seat', NULL, NULL), -- Adelita S. Grijalva
  ('0a283c28-344c-40c9-ae48-bb2dcf1c7c4d'::uuid, 'G000607', 'Gallagher', 'seat', 'seat', NULL, NULL), -- James Gallagher
  ('a82fec1e-3b94-4f7f-8931-fafb9787def3'::uuid, 'G000608', 'Graham', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Darline Graham
  ('2a6693c7-9149-4e71-85fe-003746f7d23d'::uuid, 'H000273', 'Hickenlooper', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- John Hickenlooper
  ('0dd5daa6-87cf-43a7-a1ee-25349ae35e27'::uuid, 'H000601', 'Hagerty', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Bill Hagerty
  ('6b50637f-ed23-4155-9d69-42578bce95a3'::uuid, 'H000615', 'Hilleary', 'name', 'name', NULL, NULL), -- Van Hilleary
  ('5d82bae9-6747-4067-b954-f07f31758f00'::uuid, 'H000874', 'Hoyer', 'seat', 'seat', NULL, NULL), -- Steny Hoyer
  ('dc92c805-4734-4d4b-8ceb-597e59b0e268'::uuid, 'H001042', 'Hirono', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Mazie Hirono
  ('4fa06009-8f67-40f6-a8b3-d2d62712240d'::uuid, 'H001046', 'Heinrich', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Martin Heinrich
  ('8ce169cb-e9c0-4eca-a927-fbbad7315b98'::uuid, 'H001047', 'Himes', 'seat', 'seat', NULL, NULL), -- James A. Himes
  ('ff596d3f-3056-43e2-a80a-8c4b8fd9abde'::uuid, 'H001052', 'Harris', 'seat', 'seat', NULL, NULL), -- Andy Harris
  ('7f190fe5-c3d3-43a4-bda4-5873123cd07d'::uuid, 'H001058', 'Huizenga', 'seat', 'seat', NULL, NULL), -- Bill Huizenga
  ('e6596b34-8d9f-4593-bf0c-4fe7fc17cd26'::uuid, 'H001061', 'Hoeven', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- John Hoeven
  ('6640a2dd-0f1d-4f3e-a794-23e3cc716ae6'::uuid, 'H001063', 'Hahn', 'name', 'name', NULL, NULL), -- Janice Hahn
  ('57b3e9b1-1df0-4bc1-b10b-7005eca4593a'::uuid, 'H001064', 'Heck', 'name', 'name', NULL, NULL), -- Denny Heck
  ('7644cd40-b5c1-494a-8e65-f3126fc7f9ee'::uuid, 'H001066', 'Horsford', 'seat', 'seat', NULL, NULL), -- Steven Horsford
  ('951d32a1-8ff1-4c4f-be20-01efdf8f02dc'::uuid, 'H001067', 'Hudson', 'seat', 'seat', NULL, NULL), -- Richard Hudson
  ('960e5acd-c847-4c8b-9a00-980483647849'::uuid, 'H001068', 'Huffman', 'seat', 'seat', NULL, NULL), -- Jared Huffman
  ('85ec278d-c143-4128-a058-e468899ded8f'::uuid, 'H001072', 'Hill', 'seat', 'seat', NULL, NULL), -- J. French Hill
  ('ec0aeea4-afb2-46b1-be2c-c226188cfbaa'::uuid, 'H001076', 'Hassan', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Maggie Hassan
  ('a8a724eb-d7ff-4bd2-8397-560024f478de'::uuid, 'H001077', 'Higgins', 'seat', 'seat', NULL, NULL), -- Clay Higgins
  ('4d83f985-9248-4905-a9b6-5742e2df77a8'::uuid, 'H001079', 'Hyde-Smith', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Cindy Hyde-Smith
  ('efba0750-f472-47b3-acf7-054bd57817fc'::uuid, 'H001081', 'Hayes', 'seat', 'seat', NULL, NULL), -- Jahana Hayes
  ('96e589b9-d04a-4749-bf9f-9b66eaea5083'::uuid, 'H001082', 'Hern', 'seat', 'seat', NULL, NULL), -- Kevin Hern
  ('abf87328-e0fa-4ebd-89e6-6f1631e5a5c2'::uuid, 'H001085', 'Houlahan', 'seat', 'seat', NULL, NULL), -- Chrissy Houlahan
  ('cf705451-177f-4ab1-8870-cc9ff54b35d4'::uuid, 'H001086', 'Harshbarger', 'seat', 'seat', NULL, NULL), -- Diana Harshbarger
  ('108e7bcc-554a-49d7-81f0-c3058f933a07'::uuid, 'H001089', 'Hawley', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Josh Hawley
  ('3ab13c27-f66e-486f-b3d4-87ddb927c35f'::uuid, 'H001090', 'Harder', 'seat', 'seat', NULL, NULL), -- Josh Harder
  ('91aa37bf-dc8a-45f3-9bf7-e887b8dd99bd'::uuid, 'H001091', 'Hinson', 'seat', 'seat-partial', NULL, NULL), -- Ashley Hinson
  ('68568faf-1e0f-4ca2-89d9-bda625665712'::uuid, 'H001093', 'Houchin', 'seat', 'seat', 'congress-legislators-yaml', '2026-03-03T19:34:21.448Z'), -- Erin Houchin
  ('f6202cef-4e46-4db5-a9c0-c69ac9a8eccd'::uuid, 'H001094', 'Hoyle', 'seat', 'seat', NULL, NULL), -- Val Hoyle
  ('0248c3ba-caea-4421-9be3-ceaa6e0df69e'::uuid, 'H001095', 'Hunt', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Wesley Hunt
  ('1e08c7c7-68c1-4498-90b2-20850bac1c80'::uuid, 'H001096', 'Hageman', 'seat', 'seat-partial', NULL, NULL), -- Harriet M. Hageman
  ('ed20dd3f-a463-43c0-b08c-23cbf2a5e387'::uuid, 'H001098', 'Hamadeh', 'seat', 'seat', NULL, NULL), -- Abraham J. Hamadeh
  ('bdb92754-d3e8-4255-9c10-244ebea4380a'::uuid, 'H001099', 'Haridopolos', 'seat', 'seat', NULL, NULL), -- Mike Haridopolos
  ('81a9774d-51b7-4e47-a32f-5ef7a0e9939a'::uuid, 'H001100', 'Hurd', 'seat', 'seat', NULL, NULL), -- Jeff Hurd
  ('93573d4e-f9e8-41df-b1b4-cbb5b8006e3f'::uuid, 'H001101', 'Harrigan', 'seat', 'seat', NULL, NULL), -- Pat Harrigan
  ('a10b5487-6874-4395-b193-aee6980d5bfe'::uuid, 'H001102', 'Harris', 'seat', 'seat', NULL, NULL), -- Mark Harris
  ('2db199a9-f1e4-4d0f-969c-949414ead0fb'::uuid, 'H001103', 'Hernández', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Pablo José Hernández
  ('d5740b38-9b65-431a-9e33-645d432dec61'::uuid, 'H001104', 'Husted', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Jon Husted
  ('8347c5a7-36f9-4264-8ac5-40eab4790364'::uuid, 'I000056', 'Issa', 'seat', 'seat', NULL, NULL), -- Darrell Issa
  ('e59ec991-3948-4369-913c-63c62dc3ece5'::uuid, 'I000058', 'Ivey', 'seat', 'seat', NULL, NULL), -- Glenn Ivey
  ('135f4a8f-6e03-453f-a5b2-9a3b338f26c3'::uuid, 'J000288', 'Johnson', 'seat', 'seat', NULL, NULL), -- Henry C. "Hank" Johnson, Jr.
  ('09531f42-9724-4211-b33a-7f1af94b250e'::uuid, 'J000289', 'Jordan', 'seat', 'seat', NULL, NULL), -- Jim Jordan
  ('00abc782-e86b-40f2-be0d-f07fad802688'::uuid, 'J000293', 'Johnson', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Ron Johnson
  ('42f9ff9e-b15d-4b0a-9f73-23015121069c'::uuid, 'J000294', 'Jeffries', 'seat', 'seat', NULL, NULL), -- Hakeem S. Jeffries
  ('811f725f-1eaa-4e67-9dbc-389698615e00'::uuid, 'J000295', 'Joyce', 'seat', 'seat', NULL, NULL), -- David P. Joyce
  ('ea144a3d-3a8c-4b88-b46a-171baacf0baa'::uuid, 'J000298', 'Jayapal', 'seat', 'seat', NULL, NULL), -- Pramila Jayapal
  ('787b2a74-de35-4dbe-b58a-c9bd345120a0'::uuid, 'J000299', 'Johnson', 'seat', 'seat', NULL, NULL), -- Mike Johnson
  ('4ec42691-0ce1-4f29-a6ba-0835fe35a963'::uuid, 'J000301', 'Johnson', 'seat', 'seat', NULL, NULL), -- Dusty Johnson
  ('7a858437-ac72-45bf-a2b7-3cc130ca6584'::uuid, 'J000302', 'Joyce', 'seat', 'seat', NULL, NULL), -- John Joyce
  ('184670b8-6647-4f84-a5fb-f2a9cfae3f5a'::uuid, 'J000304', 'Jackson', 'seat', 'seat', NULL, NULL), -- Ronny Jackson
  ('51e4c723-299f-46a6-b1b2-f75386ee64f0'::uuid, 'J000305', 'Jacobs', 'seat', 'seat', NULL, NULL), -- Sara Jacobs
  ('1c1f6614-fb03-4aa8-879b-2470a1dcd59f'::uuid, 'J000307', 'James', 'seat', 'seat', NULL, NULL), -- John James
  ('8e0122c2-8bcb-4114-87e6-faa72d5d5125'::uuid, 'J000308', 'Jackson', 'name', 'name', NULL, NULL), -- Jeff Jackson
  ('66da3b64-3dab-4f79-950a-475acc006dc8'::uuid, 'J000309', 'Jackson', 'seat', 'seat', NULL, NULL), -- Jonathan L. Jackson
  ('db2251fb-8188-4d17-917f-ade709e5e498'::uuid, 'J000310', 'Johnson', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Julie Johnson
  ('eabb384b-b541-4232-978a-fbb7fcad9290'::uuid, 'J000311', 'Jack', 'seat', 'seat', NULL, NULL), -- Brian Jack
  ('7e434dbf-80d1-4813-9b43-af30429c8290'::uuid, 'J000312', 'Justice', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Jim Justice
  ('4d530660-da80-4d96-9c59-1a33ddf08e4b'::uuid, 'K000009', 'Kaptur', 'seat', 'seat', NULL, NULL), -- Marcy Kaptur
  ('3d51cca6-7206-413b-ab8d-3199a58a6767'::uuid, 'K000367', 'Klobuchar', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Amy Klobuchar
  ('0d97085c-eca6-4530-9fc7-512ca05487b9'::uuid, 'K000375', 'Keating', 'seat', 'seat', NULL, NULL), -- Bill Keating
  ('4c34d7a5-ceea-493f-a6a4-cb5d14763593'::uuid, 'K000376', 'Kelly', 'seat', 'seat', NULL, NULL), -- Mike Kelly
  ('7e1e1044-a98b-4c69-910e-73de8e818c48'::uuid, 'K000377', 'Kelly', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Mark Kelly
  ('4f4b2bff-0054-475f-8687-e83f68085f15'::uuid, 'K000383', 'King', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Angus S. King, Jr.
  ('8cffe7a0-b56c-42fe-adbf-f57d63589973'::uuid, 'K000384', 'Kaine', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Tim Kaine
  ('9d9ce75d-b1ba-4051-a87e-e84c1619be8a'::uuid, 'K000385', 'Kelly', 'seat', 'seat', NULL, NULL), -- Robin L. Kelly
  ('dc96bdae-2812-4ca4-af18-75d5d737ec89'::uuid, 'K000388', 'Kelly', 'seat', 'seat', NULL, NULL), -- Trent Kelly
  ('07255876-bbe6-4f6a-8c68-75939d9b5128'::uuid, 'K000389', 'Khanna', 'seat', 'seat', NULL, NULL), -- Ro Khanna
  ('ee1a8680-16cf-40ee-bbee-09670cb296cc'::uuid, 'K000391', 'Krishnamoorthi', 'seat', 'seat', NULL, NULL), -- Raja Krishnamoorthi
  ('0e89ee8b-5e55-4a40-a88e-04f13a012246'::uuid, 'K000392', 'Kustoff', 'seat', 'seat', NULL, NULL), -- David Kustoff
  ('ffe3816f-4923-4e10-b71c-8b2590a8f377'::uuid, 'K000393', 'Kennedy', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- John Kennedy
  ('e7c985f0-7804-485e-8ad7-8e71c0129a00'::uuid, 'K000394', 'Kim', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Andy Kim
  ('504a0b06-6729-4fc5-93cd-7c43b1e153fe'::uuid, 'K000397', 'Kim', 'seat', 'seat', NULL, NULL), -- Young Kim
  ('1bc949f5-0696-481c-979b-64cfd494983a'::uuid, 'K000398', 'Kean', 'seat', 'seat', NULL, NULL), -- Thomas H. Kean, Jr.
  ('512f27a4-e24f-4f62-a288-18b1e37db463'::uuid, 'K000399', 'Kiggans', 'seat', 'seat', NULL, NULL), -- Jen Kiggans
  ('a2c6adc7-7689-49b9-964f-8f2aeb243a83'::uuid, 'K000400', 'Kamlager-Dove', 'seat', 'seat', 'congress-legislators-yaml', '2026-03-03T19:34:24.804Z'), -- Sydney Kamlager-Dove
  ('645a79be-ad06-461f-b2d6-3f811a0c48ee'::uuid, 'K000401', 'Kiley', 'seat', 'seat', NULL, NULL), -- Kevin Kiley
  ('7e37b0b1-d311-4cf3-8f19-f861626d5d98'::uuid, 'K000402', 'Kennedy', 'seat', 'seat', NULL, NULL), -- Timothy M. Kennedy
  ('9e3164d5-ce71-4c50-9220-b969265ce551'::uuid, 'K000403', 'Kennedy', 'seat', 'seat-partial', NULL, NULL), -- Mike Kennedy
  ('fe9e7931-3a5a-46a4-8e69-d2609bae9992'::uuid, 'K000404', 'King-Hinds', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Kimberlyn King-Hinds
  ('c432657b-d48d-4d3c-b2f2-6b83f6de47fc'::uuid, 'K000405', 'Knott', 'seat', 'seat', NULL, NULL), -- Brad Knott
  ('1c83624c-d09b-40b9-aa7a-84fb7e9805a1'::uuid, 'L000273', 'Leger Fernandez', 'seat', 'seat', NULL, NULL), -- Teresa Leger Fernandez
  ('956281d7-e27e-43cc-84e9-244879ed5ecf'::uuid, 'L000397', 'Lofgren', 'seat', 'seat', NULL, NULL), -- Zoe Lofgren
  ('67976bb1-b8db-463b-a646-4e74686d6257'::uuid, 'L000491', 'Lucas', 'seat', 'seat', NULL, NULL), -- Frank D. Lucas
  ('a59cd26d-e299-48d8-b9fd-a60212fdd2b3'::uuid, 'L000557', 'Larson', 'seat', 'seat', NULL, NULL), -- John B. Larson
  ('3a2bf7c8-5a49-4d53-88c4-0d4bc6ad17b0'::uuid, 'L000560', 'Larsen', 'seat', 'seat', NULL, NULL), -- Rick Larsen
  ('62b453da-3dea-4177-82ba-9e4b78eb7691'::uuid, 'L000562', 'Lynch', 'seat', 'seat', NULL, NULL), -- Stephen Lynch
  ('e3c5cef5-08ff-4066-9fee-344733cb4137'::uuid, 'L000566', 'Latta', 'seat', 'seat', NULL, NULL), -- Robert E. Latta
  ('27d57833-842f-427c-bedd-aa1695fe550f'::uuid, 'L000570', 'Luján', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Ben Ray Luján
  ('d04b548f-8655-40f6-8d27-9989f473a828'::uuid, 'L000571', 'Lummis', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Cynthia Lummis
  ('e0bab0e6-dc32-4d68-a479-0f59a79c0cf4'::uuid, 'L000573', 'Labrador', 'name', 'name', NULL, NULL), -- Raul Labrador
  ('c2a6cf9d-deb7-4ec7-9f97-cf300da8da6c'::uuid, 'L000574', 'Landry', 'name', 'name', NULL, NULL), -- Jeff Landry
  ('2b8d4b89-2d7c-4b67-a5a1-72bd7c766e1e'::uuid, 'L000575', 'Lankford', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- James Lankford
  ('4f62ca82-fda1-4386-9a4a-62dd84318f83'::uuid, 'L000577', 'Lee', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Mike Lee
  ('d23c3cc7-61e8-4dc3-8a5a-9347546dc0f2'::uuid, 'L000580', 'Lujan Grisham', 'name', 'name', NULL, NULL), -- Michelle Lujan Grisham
  ('3a39c313-b994-447b-b3fd-592e4994769b'::uuid, 'L000582', 'Lieu', 'seat', 'seat', 'congress-legislators-yaml', '2026-03-03T19:34:24.352Z'), -- Ted W. Lieu
  ('7f0bb866-57f4-45de-88ae-5c9977f086bd'::uuid, 'L000583', 'Loudermilk', 'seat', 'seat', NULL, NULL), -- Barry Loudermilk
  ('f0d27c86-02f3-4014-9162-e4e940f2afdd'::uuid, 'L000585', 'LaHood', 'seat', 'seat', NULL, NULL), -- Darin LaHood
  ('325c7cae-aae6-4d7b-9c03-e707c7423d3c'::uuid, 'L000590', 'Lee', 'seat', 'seat', NULL, NULL), -- Susie Lee
  ('2a22bd69-fd7a-4782-9057-4647fdb4e7cb'::uuid, 'L000591', 'Luria', 'name', 'seat-conflict', NULL, NULL), -- Elaine Luria
  ('821be1ee-ba55-4f47-9e5f-7a39f8514271'::uuid, 'L000593', 'Levin', 'seat', 'seat', NULL, NULL), -- Mike Levin
  ('ba3d9cfd-9c80-45cc-9c25-b66471f0e3b7'::uuid, 'L000594', 'Loeffler', 'name', 'name', NULL, NULL), -- Kelly Loeffler
  ('b0ef94c3-d047-4af3-907d-3d1da2b09e50'::uuid, 'L000595', 'Letlow', 'seat', 'seat-partial', NULL, NULL), -- Julia Letlow
  ('ef7d314c-bc47-4ed6-954c-77eb3d53eb69'::uuid, 'L000596', 'Luna', 'seat', 'seat', NULL, NULL), -- Anna Paulina Luna
  ('96cc507d-bb3a-4e25-ae6c-4b937f68f9f4'::uuid, 'L000597', 'Lee', 'seat', 'seat', NULL, NULL), -- Laurel M. Lee
  ('4c5a2401-4b0c-4a48-9225-11c2ad768a12'::uuid, 'L000598', 'LaLota', 'seat', 'seat', NULL, NULL), -- Nick LaLota
  ('cd4e9f29-d1b0-40c1-9e4a-5024cdc7b028'::uuid, 'L000599', 'Lawler', 'seat', 'seat', NULL, NULL), -- Michael Lawler
  ('556dded4-bd76-4e22-863f-60fa5e1d4d56'::uuid, 'L000600', 'Langworthy', 'seat', 'seat', NULL, NULL), -- Nicholas A. Langworthy
  ('6cad043f-a4c0-48d5-af76-fdf70d319920'::uuid, 'L000601', 'Landsman', 'seat', 'seat', NULL, NULL), -- Greg Landsman
  ('117883ff-7a9a-42cb-b42b-82223f1d618d'::uuid, 'L000602', 'Lee', 'seat', 'seat', NULL, NULL), -- Summer L. Lee
  ('b638dec8-86d9-4741-959f-002e7850a630'::uuid, 'L000603', 'Luttrell', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Morgan Luttrell
  ('42b6f850-8370-4800-81ba-c7ad018582b1'::uuid, 'L000604', 'Lopez', 'name', 'name', NULL, NULL), -- Greg Lopez
  ('147f2883-d8c0-4a56-9adb-6b8c7990264b'::uuid, 'L000606', 'Latimer', 'seat', 'seat', NULL, NULL), -- George Latimer
  ('7ceb0371-baba-4d05-9204-2852cc91dee0'::uuid, 'L000607', 'Liccardo', 'seat', 'seat', NULL, NULL), -- Sam Liccardo
  ('faf86b5b-5add-4afb-a8e2-96b3e8be4b78'::uuid, 'M000133', 'Markey', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Edward J. Markey
  ('096ba968-82d5-46ce-86ab-4b387973978d'::uuid, 'M000194', 'Mace', 'seat', 'seat', NULL, NULL), -- Nancy Mace
  ('ee4081d5-fc3e-4a8c-b39e-481ae20135d5'::uuid, 'M000312', 'McGovern', 'seat', 'seat', NULL, NULL), -- Jim McGovern
  ('56dfd8dd-ac7a-482a-848a-7c1d0e979606'::uuid, 'M000317', 'Malliotakis', 'seat', 'seat', NULL, NULL), -- Nicole Malliotakis
  ('f8d6555b-faea-4746-b8d8-27c41e08f4c4'::uuid, 'M000355', 'McConnell', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Mitch McConnell
  ('6e2f5cf7-4e00-4a83-b1d7-b3f2ea4c1ffd'::uuid, 'M000687', 'Mfume', 'seat', 'seat', NULL, NULL), -- Kweisi Mfume
  ('2855c340-e9c1-478d-9257-ca316f89e82d'::uuid, 'M000871', 'Mann', 'seat', 'seat', NULL, NULL), -- Tracey Mann
  ('2f52b4b6-f167-4452-be9b-d37a5b667e69'::uuid, 'M000934', 'Moran', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Jerry Moran
  ('0f06ced9-84c7-4020-98fd-82ac25d49027'::uuid, 'M001111', 'Murray', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Patty Murray
  ('e04094d1-247c-40c8-8829-c7cb8654d0ed'::uuid, 'M001136', 'McClain', 'seat', 'seat', NULL, NULL), -- Lisa C. McClain
  ('b2f09c72-ceda-4942-a7db-9f0c5f229713'::uuid, 'M001137', 'Meeks', 'seat', 'seat', NULL, NULL), -- Gregory W. Meeks
  ('8d4d216a-2d44-4565-b605-14b24e31207b'::uuid, 'M001143', 'McCollum', 'seat', 'seat', NULL, NULL), -- Betty McCollum
  ('cc873a93-cb47-405a-93b0-bb2848fdd57e'::uuid, 'M001153', 'Murkowski', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Lisa Murkowski
  ('1139cf4b-c7be-464f-b343-69c4b0f8ace6'::uuid, 'M001157', 'McCaul', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Michael McCaul
  ('e268d067-d600-4443-939c-8dba4b2ecedb'::uuid, 'M001160', 'Moore', 'seat', 'seat', NULL, NULL), -- Gwen Moore
  ('5be0c642-33b3-4ea4-8bb1-2eb25df2b4ef'::uuid, 'M001163', 'Matsui', 'seat', 'seat', NULL, NULL), -- Doris Matsui
  ('0267f457-cd3f-4790-b0c8-76ec616de3f0'::uuid, 'M001166', 'McNerney', 'name', 'name', NULL, NULL), -- Jerry McNerney
  ('b700099a-8cab-44b6-81b8-d678d646ae88'::uuid, 'M001169', 'Murphy', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Christopher Murphy
  ('0eabc969-c1a1-47b7-8d34-6113b723a170'::uuid, 'M001176', 'Merkley', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Jeff Merkley
  ('f7704cd1-eec4-40d8-b44f-429b4f9c8611'::uuid, 'M001177', 'McClintock', 'seat', 'seat', NULL, NULL), -- Tom McClintock
  ('4d92b909-6add-4486-b0cf-f317b4e10e9b'::uuid, 'M001184', 'Massie', 'seat', 'seat', NULL, NULL), -- Thomas Massie
  ('a49af796-7961-4b82-8327-989691880a39'::uuid, 'M001188', 'Meng', 'seat', 'seat', NULL, NULL), -- Grace Meng
  ('6fccd939-1a0f-4aca-8114-bcc28ef7f8bb'::uuid, 'M001190', 'Mullin', 'name', 'name', NULL, NULL), -- Markwayne Mullin
  ('55432c1f-2d1c-4848-8515-066bd1d3521a'::uuid, 'M001194', 'Moolenaar', 'seat', 'seat', NULL, NULL), -- John R. Moolenaar
  ('77f162cd-6ca0-4073-84e1-1c8ab87eb1e0'::uuid, 'M001196', 'Moulton', 'seat', 'seat-partial', NULL, NULL), -- Seth Moulton
  ('9df12eb2-bc9a-4083-8004-1af4167342ea'::uuid, 'M001198', 'Marshall', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Roger Marshall
  ('1b776971-4c34-4453-ba38-6772f6783b1c'::uuid, 'M001199', 'Mast', 'seat', 'seat', NULL, NULL), -- Brian J. Mast
  ('345511a8-3f1a-40a7-96a6-b87d6ec011b1'::uuid, 'M001204', 'Meuser', 'seat', 'seat', NULL, NULL), -- Daniel Meuser
  ('2efc9246-9448-4cb3-b45d-b6cd43a1cfdb'::uuid, 'M001205', 'Miller', 'seat', 'seat', NULL, NULL), -- Carol D. Miller
  ('c02d8232-aa7a-429a-9abe-dccb409c1c6f'::uuid, 'M001206', 'Morelle', 'seat', 'seat', NULL, NULL), -- Joseph D. Morelle
  ('66e69f62-7694-4e9a-89cf-8b699add8e1f'::uuid, 'M001208', 'McBath', 'seat', 'seat', NULL, NULL), -- Lucy McBath
  ('b78f058c-94de-4081-91fb-86ab7badb2fb'::uuid, 'M001209', 'McAdams', 'name', 'seat-conflict', NULL, NULL), -- Ben McAdams
  ('6c2a7eee-dd04-4844-801d-5acddc4facba'::uuid, 'M001210', 'Murphy', 'seat', 'seat', NULL, NULL), -- Gregory F. Murphy
  ('73816ba4-4235-400c-a0a1-00c67b762687'::uuid, 'M001211', 'Miller', 'seat', 'seat', NULL, NULL), -- Mary E. Miller
  ('ea4cb6d8-76aa-47f4-a064-babaac0bc436'::uuid, 'M001212', 'Moore', 'seat', 'seat-partial', NULL, NULL), -- Barry Moore
  ('e365a1d4-2de3-4fb6-b416-d78227836553'::uuid, 'M001213', 'Moore', 'seat', 'seat-partial', NULL, NULL), -- Blake Moore
  ('e08ec276-3194-41d4-833b-953f27454857'::uuid, 'M001214', 'Mrvan', 'seat', 'seat', NULL, NULL), -- Frank J. Mrvan
  ('ba88f088-54a4-4c9c-96cd-91fb26556d3e'::uuid, 'M001215', 'Miller-Meeks', 'seat', 'seat', NULL, NULL), -- Mariannette Miller-Meeks
  ('6862f5a4-4de8-41c8-ac4d-427cc3aa56de'::uuid, 'M001216', 'Mills', 'seat', 'seat', NULL, NULL), -- Cory Mills
  ('1cb8827c-6ae0-4fcf-884c-94ad2246f15d'::uuid, 'M001217', 'Moskowitz', 'seat', 'seat-partial', NULL, NULL), -- Jared Moskowitz
  ('b295210e-a45d-4a80-8001-47cdc522a3e5'::uuid, 'M001218', 'McCormick', 'seat', 'seat', NULL, NULL), -- Richard McCormick
  ('2871900f-ebd6-4171-8800-a0f2acb9cde0'::uuid, 'M001219', 'Moylan', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- James C. Moylan
  ('9c8e165b-9079-4ed2-ad0a-0a9d98fd9931'::uuid, 'M001220', 'McGarvey', 'seat', 'seat', NULL, NULL), -- Morgan McGarvey
  ('02706ab4-75fc-4bbd-ae1e-b879c0955d3f'::uuid, 'M001222', 'Miller', 'seat', 'seat', NULL, NULL), -- Max L. Miller
  ('42b655c0-7eef-4dc1-8d5d-b4a77977a7f4'::uuid, 'M001223', 'Magaziner', 'seat', 'seat', NULL, NULL), -- Seth Magaziner
  ('e9236454-c687-4721-8193-e37e018c6905'::uuid, 'M001224', 'Moran', 'seat', 'seat', NULL, NULL), -- Nathaniel Moran
  ('9c880377-7e1f-4994-91b3-82d9cb15bbb4'::uuid, 'M001225', 'Mullin', 'seat', 'seat', NULL, NULL), -- Kevin Mullin
  ('fc7a00d6-c552-4627-87f7-b0fc5cfe486c'::uuid, 'M001226', 'Menendez', 'seat', 'seat', NULL, NULL), -- Robert Menendez
  ('3e7c0e88-5e35-4d71-8022-98731af6461b'::uuid, 'M001227', 'McClellan', 'seat', 'seat', NULL, NULL), -- Jennifer McClellan
  ('a7983eb6-bae0-4269-856b-f4554fb5ce29'::uuid, 'M001228', 'Maloy', 'seat', 'seat-partial', NULL, NULL), -- Celeste Maloy
  ('c8cd097f-ce28-40b1-8236-18bc111ad868'::uuid, 'M001229', 'McIver', 'seat', 'seat', NULL, NULL), -- LaMonica McIver
  ('38f9fb6c-b2de-4a79-a9fa-82f400a6a6f2'::uuid, 'M001230', 'Mackenzie', 'seat', 'seat', NULL, NULL), -- Ryan Mackenzie
  ('09a47b4e-566f-46dc-b14b-547b93282f09'::uuid, 'M001231', 'Mannion', 'seat', 'seat', NULL, NULL), -- John W. Mannion
  ('da087947-83af-4ca2-91c8-1f9e0bf887a9'::uuid, 'M001232', 'McClain Delaney', 'seat', 'seat', NULL, NULL), -- April McClain Delaney
  ('b695b4e2-ca56-470d-84d2-9912a483af16'::uuid, 'M001233', 'Messmer', 'seat', 'seat', 'congress-legislators-yaml', '2026-03-03T19:34:23.821Z'), -- Mark Messmer
  ('8a0696c4-5536-4309-9d02-b0ebb61de56b'::uuid, 'M001234', 'Morrison', 'seat', 'seat', NULL, NULL), -- Kelly Morrison
  ('ec9f02ce-968a-404c-a2af-a36e672dd561'::uuid, 'M001235', 'Moore', 'seat', 'seat', NULL, NULL), -- Riley M. Moore
  ('e27f0fc2-ef98-4592-ae87-f6320f2b847e'::uuid, 'M001236', 'Moore', 'seat', 'seat', NULL, NULL), -- Tim Moore
  ('7d800c44-7a73-440e-8023-14f93fde06c0'::uuid, 'M001237', 'McDonald Rivet', 'seat', 'seat', NULL, NULL), -- Kristen McDonald Rivet
  ('f2801339-a7dc-432f-9333-c39d995fa3e5'::uuid, 'M001238', 'McBride', 'seat', 'seat', NULL, NULL), -- Sarah McBride
  ('e603fa67-7992-409e-a1e2-1385c32dc217'::uuid, 'M001239', 'McGuire', 'seat', 'seat', NULL, NULL), -- John McGuire
  ('74579547-1454-475e-ab35-12cf88a998b9'::uuid, 'M001240', 'McDowell', 'seat', 'seat', NULL, NULL), -- Addison P. McDowell
  ('59b9f70a-b67d-4ff9-a99a-829442300178'::uuid, 'M001241', 'Min', 'seat', 'seat', NULL, NULL), -- Dave Min
  ('2249e92f-8064-4c9e-b109-d56c0c5bb1b8'::uuid, 'M001242', 'Moreno', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Bernie Moreno
  ('4f411143-634b-4e11-ab61-78acaf22ddfb'::uuid, 'M001243', 'McCormick', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Dave McCormick
  ('f6c97c43-41e3-45ae-bdaa-c339f2e6ed4d'::uuid, 'M001244', 'Moody', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Ashley Moody
  ('76cfc903-921f-4c45-b10a-cbfa8bb1859f'::uuid, 'M001245', 'Menefee', 'seat', 'seat', NULL, NULL), -- Christian Menefee
  ('93874414-6d14-4c12-87b2-d254b3855570'::uuid, 'M001246', 'Mejia', 'seat', 'seat', NULL, NULL), -- Analilia Mejia
  ('49a6832a-d736-4cfc-abd3-8ee9bf424ab0'::uuid, 'N000002', 'Nadler', 'seat', 'seat', NULL, NULL), -- Jerrold Nadler
  ('a0cb697c-3158-4680-8e70-c154c3a15cc4'::uuid, 'N000015', 'Neal', 'seat', 'seat', NULL, NULL), -- Richard Neal
  ('a0bc977b-71c6-4973-9082-3cc009445a02'::uuid, 'N000026', 'Nehls', 'seat', 'seat', NULL, NULL), -- Troy Nehls
  ('4dbc8de1-9984-42a5-b2aa-5445bf0619b9'::uuid, 'N000147', 'Norton', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Eleanor Holmes Norton
  ('b74a616d-9c47-4328-8c25-b1a3dc0a4f9d'::uuid, 'N000188', 'Norcross', 'seat', 'seat', NULL, NULL), -- Donald Norcross
  ('85e712ff-8b13-4a29-8c94-cb4394650d73'::uuid, 'N000189', 'Newhouse', 'seat', 'seat', NULL, NULL), -- Dan Newhouse
  ('1d7c7221-54de-4b0d-92df-6c4290fe39e1'::uuid, 'N000190', 'Norman', 'seat', 'seat', NULL, NULL), -- Ralph Norman
  ('2c71d91b-7ad8-4984-b9a6-81587c41ea0d'::uuid, 'N000191', 'Neguse', 'seat', 'seat', NULL, NULL), -- Joe Neguse
  ('bfc12347-987c-4cb5-95e2-1e5a987e3947'::uuid, 'N000193', 'Nunn', 'seat', 'seat', NULL, NULL), -- Zachary Nunn
  ('18db5d61-6bce-4f55-ad45-bed01f329548'::uuid, 'O000019', 'Obernolte', 'seat', 'seat', 'congress-legislators-yaml', '2026-03-03T19:34:18.198Z'), -- Jay Obernolte
  ('cb87ddbb-5a83-45b7-b67a-789e63f0e58b'::uuid, 'O000086', 'Owens', 'seat', 'seat', NULL, NULL), -- Burgess Owens
  ('86533db6-cfb8-49bf-a265-74a3b3845575'::uuid, 'O000172', 'Ocasio-Cortez', 'seat', 'seat', NULL, NULL), -- Alexandria Ocasio-Cortez
  ('2c67befa-c051-4f89-853e-8de6525e4e7a'::uuid, 'O000173', 'Omar', 'seat', 'seat', NULL, NULL), -- Ilhan Omar
  ('6160a29a-d896-4061-801a-e5c3d9f06c99'::uuid, 'O000174', 'Ossoff', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Jon Ossoff
  ('1bc25880-660c-4254-b13d-729263e0d9e2'::uuid, 'O000175', 'Ogles', 'seat', 'seat', NULL, NULL), -- Andrew Ogles
  ('504ff19d-5db9-4093-9cba-d36fcb70f1b6'::uuid, 'O000176', 'Olszewski', 'seat', 'seat', NULL, NULL), -- Johnny Olszewski
  ('8fd53bf9-95dc-44b4-9826-192c97979fd5'::uuid, 'O000177', 'Onder', 'seat', 'seat', NULL, NULL), -- Robert F. Onder, Jr.
  ('332de859-029c-43ff-baa7-0113ad436d0f'::uuid, 'P000034', 'Pallone', 'seat', 'seat', NULL, NULL), -- Frank Pallone, Jr.
  ('4b04c042-bae9-456a-8ebc-e84e11397b23'::uuid, 'P000048', 'Pfluger', 'seat', 'seat', NULL, NULL), -- August Pfluger
  ('2717ff94-f7e8-4b39-b6ec-fc3e30f3d46f'::uuid, 'P000145', 'Padilla', 'seat', 'seat', 'congress-legislators-yaml', '2026-03-03T19:34:23.106Z'), -- Alex Padilla
  ('fc96107c-6e43-4329-9b70-310ba05b13e9'::uuid, 'P000197', 'Pelosi', 'seat', 'seat', NULL, NULL), -- Nancy Pelosi
  ('7b77ec48-f6d0-4b10-84bf-d15607fcbd2d'::uuid, 'P000595', 'Peters', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Gary Peters
  ('1638b2c9-4811-466d-bb24-44c6cece8cda'::uuid, 'P000597', 'Pingree', 'seat', 'seat', NULL, NULL), -- Chellie Pingree
  ('ea2ea8af-7b16-48da-a70f-9752b0ca0db8'::uuid, 'P000598', 'Polis', 'name', 'name', NULL, NULL), -- Jared Polis
  ('4cc6f4af-a528-430e-975b-bd5a86382a13'::uuid, 'P000603', 'Paul', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Rand Paul
  ('7412719e-e468-4ce7-85fb-26516ca7610f'::uuid, 'P000605', 'Perry', 'seat', 'seat', NULL, NULL), -- Scott Perry
  ('59662930-3fe8-4e3e-8f02-2a341d58619f'::uuid, 'P000607', 'Pocan', 'seat', 'seat', NULL, NULL), -- Mark Pocan
  ('3a9072fc-cb5c-4435-ad77-86562481830f'::uuid, 'P000608', 'Peters', 'seat', 'seat', NULL, NULL), -- Scott Peters
  ('9c7e62aa-c793-4630-b58b-4eb219b91d30'::uuid, 'P000609', 'Palmer', 'seat', 'seat', NULL, NULL), -- Gary J. Palmer
  ('2804ab49-5972-4c25-8e60-8331adbfa3c2'::uuid, 'P000610', 'Plaskett', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Stacey E. Plaskett
  ('29a4c8f8-67a4-45a1-b4e8-ea708523cf3f'::uuid, 'P000613', 'Panetta', 'seat', 'seat', NULL, NULL), -- Jimmy Panetta
  ('36c07696-c330-45c8-aad9-eac9ee560cf1'::uuid, 'P000614', 'Pappas', 'seat', 'seat-partial', NULL, NULL), -- Chris Pappas
  ('c61baf45-dc2a-4d78-b4b7-21b1e9d79464'::uuid, 'P000617', 'Pressley', 'seat', 'seat', NULL, NULL), -- Ayanna Pressley
  ('278d88a7-6ec5-4054-9dec-5209a347571e'::uuid, 'P000618', 'Porter', 'name', 'name', NULL, NULL), -- Katie Porter
  ('6a2e7d16-5073-40c3-a41c-1eab2d7ae8ba'::uuid, 'P000619', 'Peltola', 'name', 'seat-conflict', NULL, NULL), -- Mary Peltola
  ('3142051c-9ded-4883-95fc-4af1de6e6eec'::uuid, 'P000620', 'Pettersen', 'seat', 'seat', NULL, NULL), -- Brittany Pettersen
  ('149d987d-78f6-4547-92d4-19b103a62f5e'::uuid, 'P000621', 'Pou', 'seat', 'seat', NULL, NULL), -- Nellie Pou
  ('2d222946-7125-4c9e-ab59-9ebab94f8301'::uuid, 'P000622', 'Patronis', 'seat', 'seat', NULL, NULL), -- Jimmy Patronis
  ('05e88b53-b6f4-4c5d-bcd2-f6b7b20f98d6'::uuid, 'Q000023', 'Quigley', 'seat', 'seat', NULL, NULL), -- Mike Quigley
  ('afd8d31b-9f88-4eb9-8a88-46e5ef914267'::uuid, 'R000122', 'Reed', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Jack Reed
  ('291f71df-c5c2-4f0a-b6be-d762d7aec9dd'::uuid, 'R000305', 'Ross', 'seat', 'seat', NULL, NULL), -- Deborah K. Ross
  ('8f1c9df6-5649-4b49-a18c-09864a2e9763'::uuid, 'R000395', 'Rogers', 'seat', 'seat', NULL, NULL), -- Harold Rogers
  ('ace0b96d-8ef8-4aca-8928-6848ae430da6'::uuid, 'R000572', 'Rogers', 'name', 'seat-conflict', NULL, NULL), -- Mike Rogers
  ('dafa64fd-de0a-4b33-817c-813d3c799b99'::uuid, 'R000575', 'Rogers', 'seat', 'seat', NULL, NULL), -- Mike Rogers
  ('8a42070d-5aaf-49f2-bdcd-5086adab496c'::uuid, 'R000579', 'Ryan', 'seat', 'seat', NULL, NULL), -- Patrick Ryan
  ('9edc0c37-f213-4aae-9212-c9cb4780d854'::uuid, 'R000581', 'Richardson', 'name', 'name', NULL, NULL), -- Laura Richardson
  ('9a41971c-1e38-41b8-a6ec-bec6055a00b3'::uuid, 'R000584', 'Risch', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- James Risch
  ('ac732037-2172-4899-95c9-ca42ea69c4a0'::uuid, 'R000592', 'Rokita', 'name', 'name', NULL, NULL), -- Todd Rokita
  ('7c8e4442-e13e-485a-8993-b05ca110410d'::uuid, 'R000595', 'Rubio', 'name', 'name', NULL, NULL), -- Marco Rubio
  ('5238b298-6004-4bcc-94c2-ee43a9c2999e'::uuid, 'R000599', 'Ruiz', 'seat', 'seat', NULL, NULL), -- Raul Ruiz
  ('2c15fc45-3e79-4061-b4b0-f1ca847e3fa4'::uuid, 'R000600', 'Radewagen', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Aumua Amata Coleman Radewagen
  ('1fd041d0-473c-45f5-bbfb-54b42aaabc8d'::uuid, 'R000603', 'Rouzer', 'seat', 'seat', NULL, NULL), -- David Rouzer
  ('624e51ff-2f0f-45d0-bd57-1dfa8ad47013'::uuid, 'R000605', 'Rounds', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Mike Rounds
  ('731c674f-8f44-4df3-8b04-3b70be39a1bd'::uuid, 'R000606', 'Raskin', 'seat', 'seat', NULL, NULL), -- Jamie Raskin
  ('e3a590be-1816-46bc-98f0-6a911dec9d9d'::uuid, 'R000608', 'Rosen', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Jacky Rosen
  ('8561df96-52fd-42de-b6ad-e15dfc748c52'::uuid, 'R000609', 'Rutherford', 'seat', 'seat', NULL, NULL), -- John H. Rutherford
  ('6840c7e6-2169-43a4-8490-1e73c8704cbd'::uuid, 'R000610', 'Reschenthaler', 'seat', 'seat', NULL, NULL), -- Guy Reschenthaler
  ('ed095ae9-1864-47e1-9d5d-36b65f0314fe'::uuid, 'R000612', 'Rose', 'seat', 'seat', NULL, NULL), -- John W. Rose
  ('815bc4fa-a987-4245-9fa1-cb1026ca3ee5'::uuid, 'R000614', 'Roy', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Chip Roy
  ('f74970a7-a63c-43e2-8033-d04b7f2bd64d'::uuid, 'R000617', 'Ramirez', 'seat', 'seat', NULL, NULL), -- Delia C. Ramirez
  ('d01ea902-317a-4a66-b346-8b29a91fcd25'::uuid, 'R000618', 'Ricketts', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Pete Ricketts
  ('3fe892d9-3086-4088-a6d8-af7b3a8b80c1'::uuid, 'R000619', 'Rulli', 'seat', 'seat', NULL, NULL), -- Michael A. Rulli
  ('a1fc524b-7c90-43c0-83a7-c76664293913'::uuid, 'R000620', 'Rivas', 'seat', 'seat', 'congress-legislators-yaml', '2026-03-03T19:34:20.079Z'), -- Luz Maria Rivas
  ('ddbbc3e9-50e5-4ad1-94a3-a81eef7cb50b'::uuid, 'R000621', 'Randall', 'seat', 'seat', NULL, NULL), -- Emily Randall
  ('a6a6d7b2-88d4-441b-8191-d5baa0db6987'::uuid, 'R000622', 'Riley', 'seat', 'seat', NULL, NULL), -- Josh Riley
  ('3cc5cece-cec0-4490-8faa-37a6b66231c7'::uuid, 'S000033', 'Sanders', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Bernie Sanders
  ('af01a7ec-9318-4862-ba78-553e5908182c'::uuid, 'S000148', 'Schumer', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Chuck Schumer
  ('7fba1fee-9053-4a51-9f02-2f72997eafa6'::uuid, 'S000168', 'Salazar', 'seat', 'seat', NULL, NULL), -- Maria Elvira Salazar
  ('cc499c9a-d165-4cd7-831d-51611339ac29'::uuid, 'S000185', 'Scott', 'seat', 'seat', NULL, NULL), -- Bobby Scott
  ('e3cfee5b-29ab-427b-adc9-acd97e4b0f9a'::uuid, 'S000250', 'Sessions', 'seat', 'seat', NULL, NULL), -- Pete Sessions
  ('96c77e2b-df35-4d56-a573-8bc0c15a142d'::uuid, 'S000344', 'Sherman', 'seat', 'seat', 'congress-legislators-yaml', '2026-03-03T19:34:21.711Z'), -- Brad Sherman
  ('74b2a9c6-a4ca-4fe7-b3a4-347f54bc62c2'::uuid, 'S000510', 'Smith', 'seat', 'seat', NULL, NULL), -- Adam Smith
  ('99022a78-79ea-417c-8a7c-0bc5f773e329'::uuid, 'S000522', 'Smith', 'seat', 'seat', NULL, NULL), -- Christopher H. Smith
  ('c8e48169-7259-43d8-a1e9-548f476398b5'::uuid, 'S000929', 'Spartz', 'seat', 'seat', NULL, NULL), -- Victoria Spartz
  ('ffb0dcac-385a-4df3-a441-cdbd0e713c1d'::uuid, 'S001078', 'Sununu', 'name', 'seat-conflict', NULL, NULL), -- John Sununu
  ('4fbdecd3-3161-49da-a610-9b9312e72507'::uuid, 'S001145', 'Schakowsky', 'seat', 'seat', NULL, NULL), -- Janice D. Schakowsky
  ('610a5a07-5633-428d-9c88-f0157414e902'::uuid, 'S001148', 'Simpson', 'seat', 'seat', NULL, NULL), -- Michael K. Simpson
  ('8a27a8b7-88b4-4f79-bbcf-d1d0e70d4032'::uuid, 'S001150', 'Schiff', 'seat', 'seat', 'congress-legislators-yaml', '2026-03-03T19:34:26.888Z'), -- Adam B. Schiff
  ('f1f3e6ca-5532-4f33-8ec2-64791b08f59b'::uuid, 'S001153', 'Solis', 'name', 'seat-conflict', NULL, NULL), -- Hilda L. Solis
  ('bb73793e-ad67-431a-bb03-663b765204d8'::uuid, 'S001156', 'Sanchez', 'seat', 'seat-partial', NULL, NULL), -- Linda T. Sanchez
  ('281d268a-9f07-4bee-827f-94d7eb7d0716'::uuid, 'S001157', 'Scott', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- David Scott
  ('6174459a-2402-417f-9691-1533405c2767'::uuid, 'S001159', 'Strickland', 'seat', 'seat', NULL, NULL), -- Marilyn Strickland
  ('105ff597-0fa1-4e2f-a257-5ae45724a143'::uuid, 'S001164', 'Schmidt', 'name', 'name', NULL, NULL), -- Jean Schmidt
  ('3498a850-4dfe-49d2-8af9-a11651adb3c2'::uuid, 'S001172', 'Smith', 'seat', 'seat', NULL, NULL), -- Adrian Smith
  ('970c20ca-d938-4e90-b7d6-ecfbc6f517a3'::uuid, 'S001176', 'Scalise', 'seat', 'seat', NULL, NULL), -- Steve Scalise
  ('1d877e4d-8aaf-4db8-be5b-2a3de0a98783'::uuid, 'S001181', 'Shaheen', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Jeanne Shaheen
  ('17e59190-17e2-4a90-8353-b5ea8d083480'::uuid, 'S001183', 'Schweikert', 'seat', 'seat', NULL, NULL), -- David Schweikert
  ('675778b0-7e6f-45ef-96b2-7bcb5d7e0af7'::uuid, 'S001184', 'Scott', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Tim Scott
  ('c269ef7a-8a6f-4641-9a75-ecea19905268'::uuid, 'S001185', 'Sewell', 'seat', 'seat', NULL, NULL), -- Terri A. Sewell
  ('cd3bc298-9029-4cf7-a17b-0c2f7944956c'::uuid, 'S001188', 'Stutzman', 'seat', 'seat', NULL, NULL), -- Marlin A. Stutzman
  ('247e657a-8c30-4194-8702-81adce0beea4'::uuid, 'S001189', 'Scott', 'seat', 'seat', NULL, NULL), -- Austin Scott
  ('ecdb6fda-81cd-48bd-9403-a03a82f3ebad'::uuid, 'S001190', 'Schneider', 'seat', 'seat', NULL, NULL), -- Bradley Scott Schneider
  ('c98fd0a3-ea50-4659-967a-209ea5da6087'::uuid, 'S001193', 'Swalwell', 'name', 'name', NULL, NULL), -- Eric Swalwell
  ('100de02f-b44d-4587-9b90-19aa5081708c'::uuid, 'S001194', 'Schatz', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Brian Schatz
  ('f69e7555-db5b-4b94-ad26-b49dbde1b1d9'::uuid, 'S001195', 'Smith', 'seat', 'seat', NULL, NULL), -- Jason Smith
  ('963af970-08b4-4880-abf2-eab8afe78e67'::uuid, 'S001196', 'Stefanik', 'seat', 'seat', NULL, NULL), -- Elise M. Stefanik
  ('a97678bc-8844-4560-87b1-5ef4f8013d96'::uuid, 'S001198', 'Sullivan', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Dan Sullivan
  ('a4f800f0-6634-47c6-a340-ca494544d9b5'::uuid, 'S001199', 'Smucker', 'seat', 'seat', NULL, NULL), -- Lloyd Smucker
  ('f0b782ce-1d2a-4c62-9773-c6a36b5ef291'::uuid, 'S001200', 'Soto', 'seat', 'seat', NULL, NULL), -- Darren Soto
  ('a1c608d4-3feb-4bb0-b797-00453d08a0e8'::uuid, 'S001201', 'Suozzi', 'seat', 'seat', NULL, NULL), -- Thomas R. Suozzi
  ('a8017fcc-f4c0-4b7d-a0fa-9d76ea3d56f6'::uuid, 'S001203', 'Smith', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Tina Smith
  ('ba906956-7359-4b26-8f1b-0d8f8d60b9fc'::uuid, 'S001205', 'Scanlon', 'seat', 'seat', NULL, NULL), -- Mary Gay Scanlon
  ('6609f174-6c1e-4fe9-afe6-2ed20f5f2463'::uuid, 'S001207', 'Sherrill', 'name', 'name', NULL, NULL), -- Mikie Sherrill
  ('ebe10065-0025-46e5-897e-7a81e4c77ecf'::uuid, 'S001208', 'Slotkin', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Elissa Slotkin
  ('46c6ebb0-137a-46aa-b6fa-17af31aa4ef1'::uuid, 'S001209', 'Spanberger', 'name', 'name', NULL, NULL), -- Abigail Spanberger
  ('df1dff40-54c1-47a8-bd36-d3d0bd4e820b'::uuid, 'S001211', 'Stanton', 'seat', 'seat', NULL, NULL), -- Greg Stanton
  ('f96903fe-3379-49f3-bec3-8e761db88ff2'::uuid, 'S001212', 'Stauber', 'seat', 'seat', NULL, NULL), -- Pete Stauber
  ('255d8144-689b-4753-b0e1-bf66ae283026'::uuid, 'S001213', 'Steil', 'seat', 'seat', NULL, NULL), -- Bryan Steil
  ('9325e98f-db12-4214-bae0-9898e9438fac'::uuid, 'S001214', 'Steube', 'seat', 'seat', NULL, NULL), -- W. Gregory Steube
  ('5b642054-504c-46c8-a68b-324e7b593587'::uuid, 'S001215', 'Stevens', 'seat', 'seat-partial', NULL, NULL), -- Haley M. Stevens
  ('9625b961-5455-4fcc-8da7-5995ef3b9924'::uuid, 'S001216', 'Schrier', 'seat', 'seat', NULL, NULL), -- Kim Schrier
  ('129c2764-370c-4385-ad64-4cb5744c3541'::uuid, 'S001217', 'Scott', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Rick Scott
  ('8a92e955-2138-41a3-a598-0c0e0478c73a'::uuid, 'S001218', 'Stansbury', 'seat', 'seat', NULL, NULL), -- Melanie A. Stansbury
  ('b22cfe0d-7194-4e4e-ae86-698ce73b4c78'::uuid, 'S001220', 'Strong', 'seat', 'seat', NULL, NULL), -- Dale W. Strong
  ('80b0b2ee-5ccb-4ee1-a7fa-58e253bb6daf'::uuid, 'S001221', 'Scholten', 'seat', 'seat', NULL, NULL), -- Hillary J. Scholten
  ('5dc95a47-7f94-46b3-b797-4bd2429ceb3e'::uuid, 'S001223', 'Sykes', 'seat', 'seat', NULL, NULL), -- Emilia Strong Sykes
  ('65013b5e-faf5-458a-abc7-24cd61e32bdb'::uuid, 'S001224', 'Self', 'seat', 'seat', NULL, NULL), -- Keith Self
  ('a87adee0-ca19-4e02-b734-e6a91ca34245'::uuid, 'S001225', 'Sorensen', 'seat', 'seat', NULL, NULL), -- Eric Sorensen
  ('5f6c498b-87dd-48fe-b744-62c8dced2ac3'::uuid, 'S001226', 'Salinas', 'seat', 'seat', NULL, NULL), -- Andrea Salinas
  ('274c286d-a292-4e3f-b570-6c2d7ae9c209'::uuid, 'S001227', 'Schmitt', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Eric Schmitt
  ('6a984e6e-deb8-4a2b-9d13-9bcf61056580'::uuid, 'S001228', 'Schmidt', 'seat', 'seat', NULL, NULL), -- Derek Schmidt
  ('a21fe6b5-a87e-45fe-bb94-6615a387eada'::uuid, 'S001229', 'Shreve', 'seat', 'seat', NULL, NULL), -- Jefferson Shreve
  ('98b05c70-2a30-48ea-81f3-b3216ffb0ca0'::uuid, 'S001230', 'Subramanyam', 'seat', 'seat', NULL, NULL), -- Suhas Subramanyam
  ('39db6eee-ccf5-4901-90a0-1c2580731b0e'::uuid, 'S001231', 'Simon', 'seat', 'seat', NULL, NULL), -- Lateefah Simon
  ('3bb72269-7f3b-42a5-bf48-4e1963844391'::uuid, 'S001232', 'Sheehy', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Tim Sheehy
  ('a8f96324-50ac-4fa1-b57b-47a998306fe8'::uuid, 'T000165', 'Tiffany', 'seat', 'seat', NULL, NULL), -- Thomas P. Tiffany
  ('66eef569-f283-4d35-a535-30eed922199a'::uuid, 'T000193', 'Thompson', 'seat', 'seat', NULL, NULL), -- Bennie G. Thompson
  ('661c0499-af4c-4cf9-a34b-eb0c20d5cd4b'::uuid, 'T000250', 'Thune', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- John Thune
  ('7affca4e-db2b-4f7e-b009-9acc6b493139'::uuid, 'T000278', 'Tuberville', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Tommy Tuberville
  ('4466bd8c-8dba-4f2e-9471-c06d8429a779'::uuid, 'T000460', 'Thompson', 'seat', 'seat', NULL, NULL), -- Mike Thompson
  ('792fbe55-46f5-49db-8400-2ce2632fd1ea'::uuid, 'T000463', 'Turner', 'seat', 'seat', NULL, NULL), -- Michael R. Turner
  ('6cf68d79-f822-47c4-b702-1f14f20270e4'::uuid, 'T000467', 'Thompson', 'seat', 'seat', NULL, NULL), -- Glenn Thompson
  ('786af5d2-9502-401c-a3ed-61de88e589e9'::uuid, 'T000468', 'Titus', 'seat', 'seat', NULL, NULL), -- Dina Titus
  ('52bbba11-e099-457b-a05b-aa8f4f5a5b13'::uuid, 'T000469', 'Tonko', 'seat', 'seat', NULL, NULL), -- Paul Tonko
  ('0af35a49-9908-474a-a3b6-f0f0ad1e85a0'::uuid, 'T000472', 'Takano', 'seat', 'seat', NULL, NULL), -- Mark Takano
  ('e4d5cd69-0a54-48d6-9d8c-11da8f091cb6'::uuid, 'T000474', 'Torres', 'seat', 'seat', 'congress-legislators-yaml', '2026-03-03T19:34:22.652Z'), -- Norma Torres
  ('f1271c9d-fad4-4e1e-9c22-e6e2333a8a3e'::uuid, 'T000476', 'Tillis', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Thom Tillis
  ('e1d8c7bb-cde0-4ec5-8863-0b8ce838cb57'::uuid, 'T000478', 'Tenney', 'seat', 'seat', NULL, NULL), -- Claudia Tenney
  ('31d3830f-81dd-46b3-a69b-a19e392f09d6'::uuid, 'T000480', 'Timmons', 'seat', 'seat', NULL, NULL), -- William R. Timmons IV
  ('aa1d94a3-6336-405d-89da-c43146cf0421'::uuid, 'T000481', 'Tlaib', 'seat', 'seat', NULL, NULL), -- Rashida Tlaib
  ('b96758c6-2ea0-4698-8886-d574d34e366d'::uuid, 'T000482', 'Trahan', 'seat', 'seat', NULL, NULL), -- Lori Trahan
  ('606e50d6-7c2d-424e-86f3-e7da3c2d37f7'::uuid, 'T000486', 'Torres', 'seat', 'seat', NULL, NULL), -- Ritchie Torres
  ('761aa2ac-d877-4654-97c7-60bf40980f63'::uuid, 'T000487', 'Tokuda', 'seat', 'seat', NULL, NULL), -- Jill N. Tokuda
  ('32d35023-d9b4-4035-a73f-63433dbc9910'::uuid, 'T000488', 'Thanedar', 'seat', 'seat', NULL, NULL), -- Shri Thanedar
  ('1938e59f-bd7c-45fb-8dd1-2f7591a0fc3d'::uuid, 'T000490', 'Taylor', 'seat', 'seat', NULL, NULL), -- David J. Taylor
  ('b7612f49-c914-4ea7-a6da-559d71f313c2'::uuid, 'T000491', 'Tran', 'seat', 'seat', 'congress-legislators-yaml', '2026-03-03T19:34:26.436Z'), -- Derek Tran
  ('4774c04d-23cd-4e0f-91d2-e294864f0dbb'::uuid, 'U000040', 'Underwood', 'seat', 'seat', NULL, NULL), -- Lauren Underwood
  ('8fad496d-d92d-4f68-bc25-93102a4612e8'::uuid, 'V000081', 'Velázquez', 'seat', 'seat', NULL, NULL), -- Nydia M. Velázquez
  ('61a601c2-7faa-4889-abf2-bbb0066ce448'::uuid, 'V000128', 'Van Hollen', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Chris Van Hollen
  ('42bff283-c977-43f1-9d54-a06131dc5eac'::uuid, 'V000129', 'Valadao', 'seat', 'seat', NULL, NULL), -- David Valadao
  ('afa3cab9-4caf-4df3-a9ce-f739cc12b89d'::uuid, 'V000130', 'Vargas', 'seat', 'seat', NULL, NULL), -- Juan Vargas
  ('b9f6f264-b42d-4bf6-b069-3a0d8d1f3b95'::uuid, 'V000131', 'Veasey', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Marc Veasey
  ('ac328544-b0d7-4714-8487-e2467f9713e8'::uuid, 'V000133', 'Van Drew', 'seat', 'seat', NULL, NULL), -- Jefferson Van Drew
  ('510f7802-7b58-4e4a-9824-37e169e65680'::uuid, 'V000134', 'Van Duyne', 'seat', 'seat', NULL, NULL), -- Beth Van Duyne
  ('2bde2644-1e44-4537-b2f9-3bfd014f1ac2'::uuid, 'V000135', 'Van Orden', 'seat', 'seat', NULL, NULL), -- Derrick Van Orden
  ('ec381f3b-eea9-4429-a343-f606bc8a0235'::uuid, 'V000136', 'Vasquez', 'seat', 'seat', NULL, NULL), -- Gabe Vasquez
  ('a809747d-3e53-4e9e-b3a1-6641dac2455c'::uuid, 'V000137', 'Vance', 'name', 'name', NULL, NULL), -- J.D. Vance
  ('9a9d6b64-60b3-40c9-b213-4088d9a51e68'::uuid, 'V000138', 'Vindman', 'seat', 'seat', NULL, NULL), -- Eugene Vindman
  ('a8691db4-7277-40f4-b62f-fec5bb0a84d9'::uuid, 'V000139', 'Van Epps', 'seat', 'seat', NULL, NULL), -- Matt Van Epps
  ('203ab943-324d-4478-9093-d827d5d9c7da'::uuid, 'W000187', 'Waters', 'seat', 'seat', 'congress-legislators-yaml', '2026-03-03T19:34:25.967Z'), -- Maxine Waters
  ('d53cbad2-d166-4f8d-87a2-f7e5ddc7a237'::uuid, 'W000437', 'Wicker', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Roger Wicker
  ('2147281e-e1b1-4416-a5d9-dae9d4f31be0'::uuid, 'W000779', 'Wyden', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Ron Wyden
  ('acb046eb-1db6-44bf-a50b-32d16df15057'::uuid, 'W000788', 'Williams', 'seat', 'seat', NULL, NULL), -- Nikema Williams
  ('5fe0fed0-05b0-49e4-b7e2-99d2c8463a0d'::uuid, 'W000790', 'Warnock', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Raphael Warnock
  ('3f7e3a08-6ef9-4203-8dd1-1b54ad2209cd'::uuid, 'W000795', 'Wilson', 'seat', 'seat', NULL, NULL), -- Joe Wilson
  ('097623b0-3063-4943-a13c-89d213ca5829'::uuid, 'W000797', 'Wasserman Schultz', 'seat', 'seat-partial', NULL, NULL), -- Debbie Wasserman Schultz
  ('30c32663-db0f-4ada-b85f-eaeed3766511'::uuid, 'W000798', 'Walberg', 'seat', 'seat', NULL, NULL), -- Tim Walberg
  ('d9b4d757-aa43-458d-9ecc-973338bceee4'::uuid, 'W000799', 'Walz', 'name', 'name', NULL, NULL), -- Tim Walz
  ('9a9874ab-159f-4ffb-b88e-f058df02d5fa'::uuid, 'W000800', 'Welch', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Peter Welch
  ('c19c488e-ae48-4ed2-ba7c-3092b847c192'::uuid, 'W000802', 'Whitehouse', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Sheldon Whitehouse
  ('8f4379fc-ae32-4f6a-8773-ac1d723106a5'::uuid, 'W000804', 'Wittman', 'seat', 'seat', NULL, NULL), -- Rob Wittman
  ('85d27350-e1b6-45b8-aee3-509ca88c5af4'::uuid, 'W000805', 'Warner', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Mark Warner
  ('7119c7db-6909-4d05-8613-95d5dc9818de'::uuid, 'W000806', 'Webster', 'seat', 'seat', NULL, NULL), -- Daniel Webster
  ('3fc35d7d-a121-4b5e-b243-b150daf6e628'::uuid, 'W000808', 'Wilson', 'seat', 'seat', NULL, NULL), -- Frederica S. Wilson
  ('2392d04a-fdb9-45be-8a02-3bb60a1517aa'::uuid, 'W000809', 'Womack', 'seat', 'seat', NULL, NULL), -- Steve Womack
  ('6d0241d8-0408-4a0d-a159-62e1fe5d8fab'::uuid, 'W000812', 'Wagner', 'seat', 'seat', NULL, NULL), -- Ann Wagner
  ('d5b43e69-b0df-44d5-83ba-a4baca56dd3b'::uuid, 'W000814', 'Weber', 'seat', 'seat', NULL, NULL), -- Randy Weber
  ('42e2edff-6da4-49c2-ba60-fd4acbb326f7'::uuid, 'W000816', 'Williams', 'seat', 'seat', NULL, NULL), -- Roger Williams
  ('dd08c9de-076d-40ee-ab27-9298bbb72d1a'::uuid, 'W000817', 'Warren', 'seat', 'seat', 'congress-bulk', '2026-10-31T01:12:22.598Z'), -- Elizabeth Warren
  ('5d23f98a-bf04-44c7-896b-d847936f804a'::uuid, 'W000821', 'Westerman', 'seat', 'seat', NULL, NULL), -- Bruce Westerman
  ('a75a3e6e-31ff-4870-8aea-501e41326fd1'::uuid, 'W000822', 'Watson Coleman', 'seat', 'seat', NULL, NULL), -- Bonnie Watson Coleman
  ('b7dde767-495b-4d62-8e04-9ff27c193ee5'::uuid, 'W000823', 'Waltz', 'name', 'name', NULL, NULL), -- Michael Waltz
  ('394452ec-3def-4802-9001-a85cad37ca4a'::uuid, 'W000829', 'Wied', 'seat', 'seat', NULL, NULL), -- Tony Wied
  ('c2f8656e-f73a-42ec-996e-87fceedf0389'::uuid, 'W000830', 'Whitesides', 'seat', 'seat', 'congress-legislators-yaml', '2026-03-03T19:34:19.171Z'), -- George Whitesides
  ('32ea954f-8bfa-4d28-9f9e-12d1929cb853'::uuid, 'W000831', 'Walkinshaw', 'seat', 'seat', NULL, NULL), -- James Walkinshaw
  ('bec15428-f2c6-45a2-9bf0-ae91e6fabe70'::uuid, 'W000832', 'Wahab', 'seat', 'seat', NULL, NULL), -- Aisha Wahab
  ('102b239c-0a3d-44b9-ae32-88d8179197e2'::uuid, 'Y000064', 'Young', 'seat', 'seat', 'congress-legislators-yaml', '2026-03-03T19:34:25.256Z'), -- Todd Young
  ('8da1e283-3fa6-4796-b7c4-4941ca28c771'::uuid, 'Y000067', 'Yakym', 'seat', 'seat', NULL, NULL), -- Rudy Yakym III
  ('cb3c91b6-df47-479a-8dc7-1207106dbbcc'::uuid, 'Z000017', 'Zeldin', 'name', 'name', NULL, NULL), -- Lee Zeldin
  ('eb9fac1d-e596-4a78-8c14-314af94e307f'::uuid, 'Z000018', 'Zinke', 'seat', 'seat', NULL, NULL); -- Ryan K. Zinke

DO $$
DECLARE v_n int; v_bad text;
BEGIN
  SELECT count(*) INTO v_n FROM ca0467_ids;
  IF v_n <> 601 THEN RAISE EXCEPTION 'CA_0467 PRE: list holds % rows, expected 601', v_n; END IF;

  SELECT string_agg(i.bioguide || ' ' || coalesce(i.last_name, '?'), ', ') INTO v_bad
    FROM ca0467_ids i
   WHERE NOT EXISTS (SELECT 1 FROM essentials.politicians p
                      WHERE p.id = i.pid AND p.bioguide_id = i.bioguide AND p.last_name IS NOT DISTINCT FROM i.last_name);
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0467 PRE: person no longer carries the listed id or surname: %', v_bad; END IF;

  SELECT string_agg(m.id_value || ' on ' || m.politician_id, ', ') INTO v_bad
    FROM essentials.legislative_politician_id_map m
    JOIN ca0467_ids i ON (i.bioguide = m.id_value) <> (i.pid = m.politician_id)
                     AND (i.bioguide = m.id_value OR i.pid = m.politician_id)
   WHERE m.id_type = 'bioguide';
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0467 PRE: map row disagrees with the list: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (politician_id, id_type, id_value, source, match_method, verified_at)
SELECT i.pid, 'bioguide', i.bioguide,
       CASE i.method
         WHEN 'seat' THEN 'https://unitedstates.github.io/congress-legislators/ legislators-current.json + legislators-historical.json (read 2026-12-04): seat and dates agree (CA_0467)'
         ELSE 'https://unitedstates.github.io/congress-legislators/ legislators-current.json + legislators-historical.json (read 2026-12-04): id and surname agree, no seat to check (CA_0467)'
       END,
       i.method, now()
  FROM ca0467_ids i
 WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
                    WHERE m.id_type = 'bioguide' AND m.politician_id = i.pid AND m.id_value = i.bioguide);

UPDATE essentials.legislative_politician_id_map m
   SET match_method = 'seat',
       source = 'https://unitedstates.github.io/congress-legislators/ legislators-current.json + legislators-historical.json (read 2026-12-04): seat and dates agree (CA_0467)',
       verified_at = now()
  FROM ca0467_ids i
 WHERE m.id_type = 'bioguide' AND m.politician_id = i.pid AND m.id_value = i.bioguide
   AND i.method = 'seat' AND i.old_source IS NOT NULL AND m.match_method = 'name' AND m.source = i.old_source;

DO $$
DECLARE v_col int; v_map int; v_seat int; v_name int; v_bad text;
BEGIN
  SELECT count(*) INTO v_col FROM essentials.politicians WHERE coalesce(bioguide_id, '') <> '';
  SELECT count(*), count(*) FILTER (WHERE match_method = 'seat'), count(*) FILTER (WHERE match_method = 'name')
    INTO v_map, v_seat, v_name FROM essentials.legislative_politician_id_map WHERE id_type = 'bioguide';

  -- every column id has exactly one equal map row
  SELECT string_agg(p.bioguide_id || ' (' || p.full_name || ')', ', ') INTO v_bad
    FROM essentials.politicians p
   WHERE coalesce(p.bioguide_id, '') <> ''
     AND (SELECT count(*) FROM essentials.legislative_politician_id_map m
           WHERE m.id_type = 'bioguide' AND m.politician_id = p.id AND m.id_value = p.bioguide_id) <> 1;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0467 POST: column id without exactly one map row: %', v_bad; END IF;

  -- every map row equals its politician's column
  SELECT string_agg(m.id_value || ' on ' || m.politician_id, ', ') INTO v_bad
    FROM essentials.legislative_politician_id_map m JOIN essentials.politicians p ON p.id = m.politician_id
   WHERE m.id_type = 'bioguide' AND p.bioguide_id IS DISTINCT FROM m.id_value;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0467 POST: map row differs from the column: %', v_bad; END IF;

  IF v_col <> 601 OR v_map <> 601 OR v_seat <> 541 OR v_name <> 60 THEN
    RAISE EXCEPTION 'CA_0467 POST: column % / map % (seat %, name %), expected 601 / 601 (541, 60)', v_col, v_map, v_seat, v_name;
  END IF;
  RAISE NOTICE 'CA_0467 OK: % bioguide ids, column = map; % seat, % name', v_map, v_seat, v_name;
END $$;

COMMIT;
