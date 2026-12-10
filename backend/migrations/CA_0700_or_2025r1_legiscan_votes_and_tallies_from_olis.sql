-- CA_0700_or_2025r1_legiscan_votes_and_tallies_from_olis.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-10 (bill-history 4x OR follow-ups item 3,
-- follow-ups run 3, worker A1).
--
-- =============================================================================
-- CA_0700: OR 2025 Regular Session (LegiScan session 2191) — 17 member votes and 12 roll-call tallies set to the record
-- =============================================================================
-- WHY: Chris (2026-12-10) ruled that OR 2025R1 is merged by ADR 0010 § 3a, merge option B (Open States base, LegiScan adds what it
-- lacks), with the overlap check's 17 member disagreements settled on OLIS (the Legislature's own record) first. The merge runs in
-- the keep-LegiScan form (openstates-merge.ts --keep-legiscan, TN 113 precedent, CA_0699): no LegiScan row is deleted, and on a paired
-- roll call LegiScan's stored value is kept. So a LegiScan value the record contradicts is corrected here first.
-- All 17 disagreements: the record agrees with Open States, not LegiScan. On 12 of the 14 roll calls LegiScan's tally is wrong by the
-- same members (LegiScan's tally follows its own member values); on HB 2463 and HB 2995 two members trade values and the tally is right.
--
-- PROOF: the Legislature's Open Data Service (api.oregonlegislature.gov/odata/ODataService.svc: MeasureVotes for floor votes,
-- CommitteeVotes for committee votes, read per bill with $filter=SessionKey eq '2025R1' and MeasurePrefix/MeasureNumber), the record
-- OLIS shows on each bill's page (olis.oregonlegislature.gov/liz/2025R1/Measures/Overview/<bill>). Fetched 2026-12-10 at one request a
-- second; sha256 of every answer in .planning/research/bill-history/followups/or/fu3/pages/INDEX.txt. Every stored LegiScan row of
-- the 14 roll calls (364 rows) was compared with the record by member: these 17 are the only differences
-- (followups/or/fu3/olis-full-compare.txt; a one-row tamper of the record was reported, olis-compare-tamper.txt).
-- OLIS "Excused" is LegiScan's Absent.
--
-- OLD VALUES (read 2026-12-10 from production; every row source 'legiscan', session 315ea6b6-7adb-4a01-90ee-a796c6d86d82,
-- roll_call_id / confirmed_from / worked_out all NULL):
--   8c0b4a99-c14c-40e2-95cb-b82f6a01f591 Jason Kropf            legiscan-1487088 yea    -> absent (HB2463 2025-02-11, OLIS Excused)
--   a22028ab-f4ee-4191-a176-4a4cb0948e21 Willy Chotzen          legiscan-1487088 absent -> yea    (HB2463 2025-02-11, OLIS Aye)
--   1a3f2466-f83d-4c92-8472-546f74931e6b Darin Harbick          legiscan-1507235 nay    -> yea    (HB3175 2025-03-06, OLIS Aye)
--   22c74fea-c40d-4c9d-832e-2590def9f88e Diane Linthicum        legiscan-1517073 yea    -> nay    (SB451 2025-03-11, OLIS Nay)
--   f42e2c00-6fa8-48d0-8d18-bb14b6b9c0d7 Cedric Hayden          legiscan-1526984 yea    -> nay    (SB528 2025-03-25, OLIS Nay)
--   df5de03d-7bf2-4f9d-bd87-47271d2a54dd Alek Skarlatos         legiscan-1542011 yea    -> nay    (HB2949 2025-04-08, OLIS Nay)
--   328bae39-fbf9-42fb-8e80-e061fcf35113 Paul Evans             legiscan-1542015 nay    -> yea    (HB2995 2025-04-08, OLIS Aye)
--   b9c7b6b6-6778-41bb-ac59-d42aa3ffe91f Rick Lewis             legiscan-1542015 yea    -> nay    (HB2995 2025-04-08, OLIS Nay)
--   ec37c611-aeb0-42b6-b403-f29687a53b59 Fred Girod             legiscan-1543833 nay    -> yea    (SB906 2025-04-10, OLIS Aye)
--   b8ff34a6-9247-4e42-981e-89d801ffbbc2 Mike McLane            legiscan-1575350 yea    -> nay    (HB3426 2025-05-21, OLIS Nay)
--   a0a41835-7732-4e6d-9bd4-3f659ef99d48 Court Boice            legiscan-1590950 nay    -> yea    (HB2957 2025-06-16, OLIS Aye)
--   144a832d-3ede-4b9b-ade7-81feb1006717 Cedric Hayden          legiscan-1590963 yea    -> nay    (SB838 2025-06-16, OLIS Nay)
--   a0daa107-5794-4240-81a6-0d126ea84821 Ben Bowman             legiscan-1593311 yea    -> nay    (HB3746 2025-06-20, OLIS Nay)
--   774d40f4-ccca-4fc1-9263-54e5988daffc Travis Nelson          legiscan-1593311 yea    -> nay    (HB3746 2025-06-20, OLIS Nay)
--   5a0f26a7-b35f-4f0f-824b-dbb54a49cb4b Anna Scharf            legiscan-1593324 yea    -> absent (HB3954 2025-06-20, OLIS Excused)
--   9b63f1d7-4c35-45d6-a38f-6d4c7fad8ffa Shelly Boshart Davis   legiscan-1594211 nay    -> yea    (SB5534 2025-06-24, OLIS Aye)
--   9ba2613b-7c6b-46e2-b1c1-b0d59952a708 Rick Lewis             legiscan-1595861 yea    -> nay    (HB2005 2025-06-27, OLIS Nay)
--   yea_count / nay_count on every stored row of the roll call (rows listed below by id):
--   legiscan-1507235 HB3175  2025-03-06 floor     46-10 -> 47-9 (47 rows)
--   legiscan-1517073 SB451   2025-03-11 committee 5-0 -> 4-1 (5 rows)
--   legiscan-1526984 SB528   2025-03-25 committee 4-1 -> 3-2 (5 rows)
--   legiscan-1542011 HB2949  2025-04-08 committee 7-0 -> 6-1 (6 rows)
--   legiscan-1543833 SB906   2025-04-10 floor     19-8 -> 20-7 (24 rows)
--   legiscan-1575350 HB3426  2025-05-21 committee 6-0 -> 5-1 (5 rows)
--   legiscan-1590950 HB2957  2025-06-16 floor     35-19 -> 36-18 (47 rows)
--   legiscan-1590963 SB838   2025-06-16 floor     28-0 -> 27-1 (25 rows)
--   legiscan-1593311 HB3746  2025-06-20 floor     44-5 -> 42-7 (47 rows)
--   legiscan-1593324 HB3954  2025-06-20 floor     32-16 -> 31-16 (47 rows)
--   legiscan-1594211 SB5534  2025-06-24 floor     49-1 -> 50-0 (47 rows)
--   legiscan-1595861 HB2005  2025-06-27 floor     39-10 -> 38-11 (47 rows)
--
-- The same 29 corrections are in backend/data/bill-history/legiscan-corrections.tsv (session 2191), so a disk load, a supplement
-- or the weekly job keeps them. GATE: PRE — every listed row exists in OR 2025R1, source 'legiscan', on its roll call, and either all
-- hold the old values (first run) or all the new ones (re-run), never a mix. POST — all hold the new values.
--
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0700_or_2025r1_legiscan_votes_and_tallies_from_olis.sql
-- =============================================================================

BEGIN;

CREATE TEMP TABLE ca0700_pos (vote_id uuid, rc text, old_pos text, new_pos text) ON COMMIT DROP;
INSERT INTO ca0700_pos VALUES
  ('8c0b4a99-c14c-40e2-95cb-b82f6a01f591', 'legiscan-1487088', 'yea', 'absent'),  -- Jason Kropf, HB2463 2025-02-11
  ('a22028ab-f4ee-4191-a176-4a4cb0948e21', 'legiscan-1487088', 'absent', 'yea'),  -- Willy Chotzen, HB2463 2025-02-11
  ('1a3f2466-f83d-4c92-8472-546f74931e6b', 'legiscan-1507235', 'nay', 'yea'),  -- Darin Harbick, HB3175 2025-03-06
  ('22c74fea-c40d-4c9d-832e-2590def9f88e', 'legiscan-1517073', 'yea', 'nay'),  -- Diane Linthicum, SB451 2025-03-11
  ('f42e2c00-6fa8-48d0-8d18-bb14b6b9c0d7', 'legiscan-1526984', 'yea', 'nay'),  -- Cedric Hayden, SB528 2025-03-25
  ('df5de03d-7bf2-4f9d-bd87-47271d2a54dd', 'legiscan-1542011', 'yea', 'nay'),  -- Alek Skarlatos, HB2949 2025-04-08
  ('328bae39-fbf9-42fb-8e80-e061fcf35113', 'legiscan-1542015', 'nay', 'yea'),  -- Paul Evans, HB2995 2025-04-08
  ('b9c7b6b6-6778-41bb-ac59-d42aa3ffe91f', 'legiscan-1542015', 'yea', 'nay'),  -- Rick Lewis, HB2995 2025-04-08
  ('ec37c611-aeb0-42b6-b403-f29687a53b59', 'legiscan-1543833', 'nay', 'yea'),  -- Fred Girod, SB906 2025-04-10
  ('b8ff34a6-9247-4e42-981e-89d801ffbbc2', 'legiscan-1575350', 'yea', 'nay'),  -- Mike McLane, HB3426 2025-05-21
  ('a0a41835-7732-4e6d-9bd4-3f659ef99d48', 'legiscan-1590950', 'nay', 'yea'),  -- Court Boice, HB2957 2025-06-16
  ('144a832d-3ede-4b9b-ade7-81feb1006717', 'legiscan-1590963', 'yea', 'nay'),  -- Cedric Hayden, SB838 2025-06-16
  ('a0daa107-5794-4240-81a6-0d126ea84821', 'legiscan-1593311', 'yea', 'nay'),  -- Ben Bowman, HB3746 2025-06-20
  ('774d40f4-ccca-4fc1-9263-54e5988daffc', 'legiscan-1593311', 'yea', 'nay'),  -- Travis Nelson, HB3746 2025-06-20
  ('5a0f26a7-b35f-4f0f-824b-dbb54a49cb4b', 'legiscan-1593324', 'yea', 'absent'),  -- Anna Scharf, HB3954 2025-06-20
  ('9b63f1d7-4c35-45d6-a38f-6d4c7fad8ffa', 'legiscan-1594211', 'nay', 'yea'),  -- Shelly Boshart Davis, SB5534 2025-06-24
  ('9ba2613b-7c6b-46e2-b1c1-b0d59952a708', 'legiscan-1595861', 'yea', 'nay');  -- Rick Lewis, HB2005 2025-06-27

CREATE TEMP TABLE ca0700_tally (vote_id uuid, rc text, old_yea int, old_nay int, new_yea int, new_nay int) ON COMMIT DROP;
INSERT INTO ca0700_tally VALUES
  ('180fe38c-1337-43a9-9019-12a44edfd3ea', 'legiscan-1507235', 46, 10, 47, 9),
  ('1a3f2466-f83d-4c92-8472-546f74931e6b', 'legiscan-1507235', 46, 10, 47, 9),
  ('1bd9c4ad-6fe3-4a07-86e7-5fab9a575da1', 'legiscan-1507235', 46, 10, 47, 9),
  ('26dc81c6-50b9-4106-9fb1-d21dd9c810bf', 'legiscan-1507235', 46, 10, 47, 9),
  ('2e498221-2ea6-4d42-b8d8-cdcde5f179dc', 'legiscan-1507235', 46, 10, 47, 9),
  ('30e36627-34ff-45fb-a865-4676fd86305c', 'legiscan-1507235', 46, 10, 47, 9),
  ('35c9e9b8-4337-4fd4-9c8a-b2547e0dfeba', 'legiscan-1507235', 46, 10, 47, 9),
  ('3788365f-9184-47de-8f76-388307eae168', 'legiscan-1507235', 46, 10, 47, 9),
  ('4987342e-e955-4a4c-9230-3a70a576a9c6', 'legiscan-1507235', 46, 10, 47, 9),
  ('50372a24-aaa5-4cee-bcab-e5246ac66a83', 'legiscan-1507235', 46, 10, 47, 9),
  ('514f10b1-3917-47de-ac4f-84c00ed2c53f', 'legiscan-1507235', 46, 10, 47, 9),
  ('51b7ea3f-8e99-4c24-bdc9-48884be8feaf', 'legiscan-1507235', 46, 10, 47, 9),
  ('550ee2b4-15f4-459b-8c25-89762bd7c293', 'legiscan-1507235', 46, 10, 47, 9),
  ('589d79cf-795d-4021-951b-7970c256b6b9', 'legiscan-1507235', 46, 10, 47, 9),
  ('5b77642e-02c4-4981-8d58-5efbe5457da2', 'legiscan-1507235', 46, 10, 47, 9),
  ('74b70a7d-bd8c-40b6-b1e8-391f1b08d52c', 'legiscan-1507235', 46, 10, 47, 9),
  ('7974bc0d-7065-41a7-adea-1cd7b1eee7da', 'legiscan-1507235', 46, 10, 47, 9),
  ('7bc7953e-cdf2-441c-a9eb-15d477f21103', 'legiscan-1507235', 46, 10, 47, 9),
  ('7cb07a17-9c50-4bd0-b57e-2045f872351c', 'legiscan-1507235', 46, 10, 47, 9),
  ('82702b9c-ca45-4de4-a64d-0b7b25046090', 'legiscan-1507235', 46, 10, 47, 9),
  ('838747b1-3365-4408-bee1-3b9beca25775', 'legiscan-1507235', 46, 10, 47, 9),
  ('856dcedf-64aa-448b-8b4c-11cdda424b7c', 'legiscan-1507235', 46, 10, 47, 9),
  ('88834602-de75-468b-b8e3-1ced9fda6f7a', 'legiscan-1507235', 46, 10, 47, 9),
  ('8be026aa-2808-4b65-be41-0f3e49bd30db', 'legiscan-1507235', 46, 10, 47, 9),
  ('91fb81b1-f03a-47fb-bf45-431191b0d212', 'legiscan-1507235', 46, 10, 47, 9),
  ('989f462b-451b-491b-adc2-812981d20841', 'legiscan-1507235', 46, 10, 47, 9),
  ('9ef75c41-895b-43b1-ab04-9c8c1b55bbe8', 'legiscan-1507235', 46, 10, 47, 9),
  ('9f0edc2f-64b5-4fe9-b642-2e2ba26e8103', 'legiscan-1507235', 46, 10, 47, 9),
  ('a2f7a9ef-f945-4de2-a965-927835ce2e90', 'legiscan-1507235', 46, 10, 47, 9),
  ('a4d884dc-906d-4281-983b-e492fa85432a', 'legiscan-1507235', 46, 10, 47, 9),
  ('ab678a02-4675-46a7-bdda-03ffa56bfafe', 'legiscan-1507235', 46, 10, 47, 9),
  ('c798ada4-20b1-415a-b3fe-562e7da0061d', 'legiscan-1507235', 46, 10, 47, 9),
  ('c8257c85-8a23-48ec-8ce6-0591c49a405c', 'legiscan-1507235', 46, 10, 47, 9),
  ('c98700ab-06fa-417f-af98-5f3c464c3058', 'legiscan-1507235', 46, 10, 47, 9),
  ('d38ae656-846c-4707-8b0c-256e7b28741d', 'legiscan-1507235', 46, 10, 47, 9),
  ('dae8fea0-c490-4ce0-88f1-9c745d31816e', 'legiscan-1507235', 46, 10, 47, 9),
  ('de2f6bba-ab65-44c1-b711-36f7ec9d0306', 'legiscan-1507235', 46, 10, 47, 9),
  ('de7585c5-97cb-4f5c-b310-b984f58a100f', 'legiscan-1507235', 46, 10, 47, 9),
  ('e10268c1-1add-43ed-adda-32ac1e3eb17d', 'legiscan-1507235', 46, 10, 47, 9),
  ('e2755545-0285-47ee-a832-cb37379bf207', 'legiscan-1507235', 46, 10, 47, 9),
  ('e91865b9-914f-4ddc-b528-b121a632abb3', 'legiscan-1507235', 46, 10, 47, 9),
  ('ec66287b-2e76-46b6-8631-8258f4ff7a69', 'legiscan-1507235', 46, 10, 47, 9),
  ('ec9f6e38-08c4-4de7-8f13-3d70086cbf29', 'legiscan-1507235', 46, 10, 47, 9),
  ('f23acc50-a23f-40a3-9e41-91667c064865', 'legiscan-1507235', 46, 10, 47, 9),
  ('f39f8493-b49d-432a-b8e8-ad593e39b6b5', 'legiscan-1507235', 46, 10, 47, 9),
  ('fb69e467-4022-430e-99ee-3c59cf02de86', 'legiscan-1507235', 46, 10, 47, 9),
  ('ff6eb1c0-2abb-48f2-8582-e1db2e57eb59', 'legiscan-1507235', 46, 10, 47, 9),
  ('0bf90928-61c3-47e7-a88f-a7be0dfe307c', 'legiscan-1517073', 5, 0, 4, 1),
  ('22c74fea-c40d-4c9d-832e-2590def9f88e', 'legiscan-1517073', 5, 0, 4, 1),
  ('30e1f3b7-af02-486f-98a1-76a0ab05dd9e', 'legiscan-1517073', 5, 0, 4, 1),
  ('999f7a7b-0878-4dd6-b570-e72a54ff9cbf', 'legiscan-1517073', 5, 0, 4, 1),
  ('c9ae48cd-236e-430a-bad0-4420572e4c4e', 'legiscan-1517073', 5, 0, 4, 1),
  ('173db030-c10f-4301-ba50-dbd3df9b4154', 'legiscan-1526984', 4, 1, 3, 2),
  ('1f5bb537-d605-4549-ba84-9815e62bbc0a', 'legiscan-1526984', 4, 1, 3, 2),
  ('9ae7c38e-94f7-4fba-a382-037823e44515', 'legiscan-1526984', 4, 1, 3, 2),
  ('b688212b-2312-4cfb-b8d7-24f8bd3fa9d6', 'legiscan-1526984', 4, 1, 3, 2),
  ('f42e2c00-6fa8-48d0-8d18-bb14b6b9c0d7', 'legiscan-1526984', 4, 1, 3, 2),
  ('59e91b7f-3e95-42da-9e89-300f44ce73dc', 'legiscan-1542011', 7, 0, 6, 1),
  ('bf361070-dd8e-4669-825d-ede282c07f1a', 'legiscan-1542011', 7, 0, 6, 1),
  ('db32bd75-fa69-4052-8739-265d863aeb22', 'legiscan-1542011', 7, 0, 6, 1),
  ('df5de03d-7bf2-4f9d-bd87-47271d2a54dd', 'legiscan-1542011', 7, 0, 6, 1),
  ('ee00b644-dd85-4dd0-aef0-316472c44ed0', 'legiscan-1542011', 7, 0, 6, 1),
  ('f0a2b513-f671-4088-81f1-8f100647d94e', 'legiscan-1542011', 7, 0, 6, 1),
  ('19949a89-1a8e-4d70-a6a0-a16a96448669', 'legiscan-1543833', 19, 8, 20, 7),
  ('2370ed3a-159f-4fb3-a6a1-f72094988d32', 'legiscan-1543833', 19, 8, 20, 7),
  ('35780267-c0e8-46ea-baa6-1c4357f69180', 'legiscan-1543833', 19, 8, 20, 7),
  ('3716093d-e5aa-42d3-af26-0dfcf80d4981', 'legiscan-1543833', 19, 8, 20, 7),
  ('49b74338-0dc9-4df1-8c1b-9c611b21e6d1', 'legiscan-1543833', 19, 8, 20, 7),
  ('49f01097-9aef-4718-b6bb-c42332a1a032', 'legiscan-1543833', 19, 8, 20, 7),
  ('4e7e0dea-36a7-40a6-a8ea-35d558ae6681', 'legiscan-1543833', 19, 8, 20, 7),
  ('80478c30-a5d3-4e4d-b2e6-28204a01cdb1', 'legiscan-1543833', 19, 8, 20, 7),
  ('91717004-3d69-487c-860d-b4cb69366123', 'legiscan-1543833', 19, 8, 20, 7),
  ('9358d4d2-c4b9-40a3-9930-6fd52d1000c9', 'legiscan-1543833', 19, 8, 20, 7),
  ('b3cf780d-abb4-4737-b427-b0e9a6b70d94', 'legiscan-1543833', 19, 8, 20, 7),
  ('b6da3d25-e684-4c78-a563-c19c431a6083', 'legiscan-1543833', 19, 8, 20, 7),
  ('bb4726a5-ce78-4148-acaa-c5346904ff5e', 'legiscan-1543833', 19, 8, 20, 7),
  ('c1e9b0dd-fb17-407b-b5e7-0a8921643f99', 'legiscan-1543833', 19, 8, 20, 7),
  ('c4a87056-c234-4afa-8b38-3226f37a1656', 'legiscan-1543833', 19, 8, 20, 7),
  ('c9a9107e-e786-411a-bb68-5461ae665fd5', 'legiscan-1543833', 19, 8, 20, 7),
  ('cbd5c120-f4a5-4bf8-8a5a-592ada327e93', 'legiscan-1543833', 19, 8, 20, 7),
  ('ccce997e-c771-4780-8b58-68b5a23f3cb2', 'legiscan-1543833', 19, 8, 20, 7),
  ('d2126373-0216-4a7a-8d2d-c41a5d68186a', 'legiscan-1543833', 19, 8, 20, 7),
  ('d773bc03-8197-40d3-bbe6-936b1da879d4', 'legiscan-1543833', 19, 8, 20, 7),
  ('e37b01fd-43a6-493d-a272-9c9f48835725', 'legiscan-1543833', 19, 8, 20, 7),
  ('ec37c611-aeb0-42b6-b403-f29687a53b59', 'legiscan-1543833', 19, 8, 20, 7),
  ('f946fb0f-ab86-46f7-8536-2e1cebfb5456', 'legiscan-1543833', 19, 8, 20, 7),
  ('fa2575ba-3d71-4cac-b705-eedd9175f3ca', 'legiscan-1543833', 19, 8, 20, 7),
  ('05986e43-1769-4366-8ef1-beb32242df0b', 'legiscan-1575350', 6, 0, 5, 1),
  ('3c1098db-f86a-4637-9d27-2391950d2256', 'legiscan-1575350', 6, 0, 5, 1),
  ('5f2c59b6-c809-4575-a415-25473729ebfd', 'legiscan-1575350', 6, 0, 5, 1),
  ('b37da8ce-c4d4-4966-8266-9be1d0e8627d', 'legiscan-1575350', 6, 0, 5, 1),
  ('b8ff34a6-9247-4e42-981e-89d801ffbbc2', 'legiscan-1575350', 6, 0, 5, 1),
  ('008b630e-7998-45bf-aae8-de92c05bd33b', 'legiscan-1590950', 35, 19, 36, 18),
  ('07395994-660d-48e3-9e9f-fba1fbf6f9af', 'legiscan-1590950', 35, 19, 36, 18),
  ('09a0fa3c-b904-4368-9d3d-1f7f6cbbec3e', 'legiscan-1590950', 35, 19, 36, 18),
  ('11fd3ddb-1527-4262-b1a0-d4abeecf7164', 'legiscan-1590950', 35, 19, 36, 18),
  ('12240221-3c2a-4b3d-a047-1bee0b4b748f', 'legiscan-1590950', 35, 19, 36, 18),
  ('15fa09a7-c9cf-47e8-b752-22abacfd86bd', 'legiscan-1590950', 35, 19, 36, 18),
  ('1d46f729-8d06-4d73-9127-fab77cd63c01', 'legiscan-1590950', 35, 19, 36, 18),
  ('1e87230d-e1c4-4dee-a544-0343dc96a4f2', 'legiscan-1590950', 35, 19, 36, 18),
  ('23029dfd-b8b4-4d84-b877-f54b72ff9941', 'legiscan-1590950', 35, 19, 36, 18),
  ('238012f9-a200-4f65-abc6-78b295481e71', 'legiscan-1590950', 35, 19, 36, 18),
  ('38df4dca-11cb-48a1-915f-8ef578569d75', 'legiscan-1590950', 35, 19, 36, 18),
  ('3db429f9-637d-4654-8491-e1f7cc449b00', 'legiscan-1590950', 35, 19, 36, 18),
  ('3dc79b0d-6822-43cf-b343-141b4c479f7c', 'legiscan-1590950', 35, 19, 36, 18),
  ('42191d99-568b-444a-a5c2-1c1f7cd62f6d', 'legiscan-1590950', 35, 19, 36, 18),
  ('481f920e-2e64-47f2-b9d4-73813411e531', 'legiscan-1590950', 35, 19, 36, 18),
  ('5234a654-d643-464f-8549-f511f9b8f30e', 'legiscan-1590950', 35, 19, 36, 18),
  ('5940d70f-7ba9-4d68-9c20-b1dca8d0ac4d', 'legiscan-1590950', 35, 19, 36, 18),
  ('5af309a8-9f6d-4fa5-b06c-0e5fc9d75d61', 'legiscan-1590950', 35, 19, 36, 18),
  ('5d3b83e8-cccb-4976-835c-13a31646c141', 'legiscan-1590950', 35, 19, 36, 18),
  ('5fcfa6ba-0fed-4c59-86be-18f650c17ee1', 'legiscan-1590950', 35, 19, 36, 18),
  ('60516416-da4f-4269-a7a2-5ba164d405d0', 'legiscan-1590950', 35, 19, 36, 18),
  ('653a273e-c1ab-4b80-8d3e-64ea1f6be566', 'legiscan-1590950', 35, 19, 36, 18),
  ('6e51a4e6-b622-417a-b750-89767171d53c', 'legiscan-1590950', 35, 19, 36, 18),
  ('6ea6f22f-5df8-4f21-9ab8-84ebf502d920', 'legiscan-1590950', 35, 19, 36, 18),
  ('6f9a252a-3901-4ffd-95c7-a2d743cd5004', 'legiscan-1590950', 35, 19, 36, 18),
  ('84eebc8c-14c3-4954-b376-403d747629a3', 'legiscan-1590950', 35, 19, 36, 18),
  ('89b82ef7-7483-4f62-a9e3-4889890db999', 'legiscan-1590950', 35, 19, 36, 18),
  ('944cd4d5-692e-42f9-8482-1a6577e58da5', 'legiscan-1590950', 35, 19, 36, 18),
  ('9517d3a1-816a-4fb8-905a-03567d5cade5', 'legiscan-1590950', 35, 19, 36, 18),
  ('97e70a32-eaec-4cdc-a035-d3b64820e1fc', 'legiscan-1590950', 35, 19, 36, 18),
  ('9ca06d94-6fa8-4483-955c-838ae2a5d76d', 'legiscan-1590950', 35, 19, 36, 18),
  ('a0a41835-7732-4e6d-9bd4-3f659ef99d48', 'legiscan-1590950', 35, 19, 36, 18),
  ('abb04dba-2a05-4209-a872-26aadbcd4cd7', 'legiscan-1590950', 35, 19, 36, 18),
  ('ae7935b9-0480-4c0f-9522-f93f9f393884', 'legiscan-1590950', 35, 19, 36, 18),
  ('af3b7434-9be9-4cb6-8c46-2e35c12883f1', 'legiscan-1590950', 35, 19, 36, 18),
  ('b37ccfa3-dc6f-4bd3-93dc-b8841d28c498', 'legiscan-1590950', 35, 19, 36, 18),
  ('bcdb93ab-b491-4001-aeed-ec1500618a1f', 'legiscan-1590950', 35, 19, 36, 18),
  ('bd987533-c8f2-49f8-9925-7592f3bd5dcd', 'legiscan-1590950', 35, 19, 36, 18),
  ('bebeac37-4413-4802-90b7-4be02f90ccd4', 'legiscan-1590950', 35, 19, 36, 18),
  ('ccc6e94e-cff3-467d-99cd-0c70ca0de797', 'legiscan-1590950', 35, 19, 36, 18),
  ('d4ee44bb-8271-4b47-a5f6-1282aaa00cd7', 'legiscan-1590950', 35, 19, 36, 18),
  ('deb69002-baa9-47b1-87af-625b5d522ed7', 'legiscan-1590950', 35, 19, 36, 18),
  ('e8a8883d-2e86-479a-aadd-d2b9931f9815', 'legiscan-1590950', 35, 19, 36, 18),
  ('f23ed764-f706-43fd-a216-448076aa2482', 'legiscan-1590950', 35, 19, 36, 18),
  ('f725297b-1927-4e83-9624-1858c91eb35d', 'legiscan-1590950', 35, 19, 36, 18),
  ('fc8bbdd1-cfcb-4329-b97e-de4a80b0cc0b', 'legiscan-1590950', 35, 19, 36, 18),
  ('fdf02e73-c912-4a8d-a4d0-e6ebaa4b0d5b', 'legiscan-1590950', 35, 19, 36, 18),
  ('0725b948-8a86-4c35-91f5-b575801435b6', 'legiscan-1590963', 28, 0, 27, 1),
  ('144a832d-3ede-4b9b-ade7-81feb1006717', 'legiscan-1590963', 28, 0, 27, 1),
  ('1ad62f69-7ff8-4c1c-a649-035363c0c731', 'legiscan-1590963', 28, 0, 27, 1),
  ('22002e36-2632-4b74-b9d1-e2aa6d2191ac', 'legiscan-1590963', 28, 0, 27, 1),
  ('40965a7e-1d94-406a-88a3-fc1e7c6f6188', 'legiscan-1590963', 28, 0, 27, 1),
  ('51c2d8d5-8a39-48d7-b370-4a7fabc4fe6b', 'legiscan-1590963', 28, 0, 27, 1),
  ('5cbb02e0-f2dd-4a0f-be98-be8d6169442e', 'legiscan-1590963', 28, 0, 27, 1),
  ('60604312-ce7f-4117-8b42-e9327a845326', 'legiscan-1590963', 28, 0, 27, 1),
  ('7b1f17a8-7c12-4a10-8b4a-a475ca020636', 'legiscan-1590963', 28, 0, 27, 1),
  ('8523ab3b-76c3-46ab-aaf5-629958e447c5', 'legiscan-1590963', 28, 0, 27, 1),
  ('8b51d107-f348-4ce2-a7f6-a3bf8de2a4b2', 'legiscan-1590963', 28, 0, 27, 1),
  ('90d1b0bc-a4a6-4840-a82f-7e23674c3e45', 'legiscan-1590963', 28, 0, 27, 1),
  ('99c924e7-9c18-42a1-9f6b-cb6f51f585fc', 'legiscan-1590963', 28, 0, 27, 1),
  ('a4888fbb-5e2f-4b72-ace2-a1ebb9af656d', 'legiscan-1590963', 28, 0, 27, 1),
  ('a57707a0-fd93-4a1d-9085-dcb48e3900ea', 'legiscan-1590963', 28, 0, 27, 1),
  ('a5822ef2-89f7-4cc5-bccd-5a8d4070c0dd', 'legiscan-1590963', 28, 0, 27, 1),
  ('a9caac6b-6a54-4368-b40c-a3f7c74fd2d2', 'legiscan-1590963', 28, 0, 27, 1),
  ('b13762e1-cbee-4544-a2e6-12202281ff3c', 'legiscan-1590963', 28, 0, 27, 1),
  ('b25e95a8-5262-4e72-8275-4a405cdb6091', 'legiscan-1590963', 28, 0, 27, 1),
  ('b57ff64c-329c-4fb0-9bc4-c46bd79f68d9', 'legiscan-1590963', 28, 0, 27, 1),
  ('bf26fa32-a2d4-44ec-ad7d-1f3f1b58873a', 'legiscan-1590963', 28, 0, 27, 1),
  ('cf1903ce-8308-497a-a9ec-06c970765dcd', 'legiscan-1590963', 28, 0, 27, 1),
  ('dcd839ad-d1ad-4d31-88ec-1e739a336f9b', 'legiscan-1590963', 28, 0, 27, 1),
  ('e1730a9f-f8c8-4d1c-aa0d-f09e7db713e0', 'legiscan-1590963', 28, 0, 27, 1),
  ('fd287657-9250-4478-b4e0-c7b7e2f60b99', 'legiscan-1590963', 28, 0, 27, 1),
  ('01c459f6-41e1-4134-ac96-8928f45dc12e', 'legiscan-1593311', 44, 5, 42, 7),
  ('093005ef-35d8-4b53-8312-2c582ff66a59', 'legiscan-1593311', 44, 5, 42, 7),
  ('14517b85-4c2b-40df-a591-7fbb437c974b', 'legiscan-1593311', 44, 5, 42, 7),
  ('17662a2c-7924-4f87-a582-1af5a8d7161d', 'legiscan-1593311', 44, 5, 42, 7),
  ('1a788ec1-4ba5-4f77-a154-e85c606c414a', 'legiscan-1593311', 44, 5, 42, 7),
  ('205b12b7-ad01-4654-a50a-f3d423ef92bc', 'legiscan-1593311', 44, 5, 42, 7),
  ('21f7e44d-f410-420e-b2f7-0c5347711562', 'legiscan-1593311', 44, 5, 42, 7),
  ('2841908b-255a-4c44-abf3-d4a99f62e121', 'legiscan-1593311', 44, 5, 42, 7),
  ('323ffdda-bbb3-484a-b2a4-8b2147b9c469', 'legiscan-1593311', 44, 5, 42, 7),
  ('411ccfed-7e2d-4a06-927d-4d7f75bfaa0b', 'legiscan-1593311', 44, 5, 42, 7),
  ('4859e68e-27fb-4fd5-8292-a636bd479c73', 'legiscan-1593311', 44, 5, 42, 7),
  ('49e649f0-460d-4dbe-9e73-c8b0ef3ecc7a', 'legiscan-1593311', 44, 5, 42, 7),
  ('6b01866b-01f3-4a57-88b0-052e461f4fc1', 'legiscan-1593311', 44, 5, 42, 7),
  ('6ef9d296-fc6b-4401-8158-f042be7ec3af', 'legiscan-1593311', 44, 5, 42, 7),
  ('707054d8-1961-4c2b-8368-62370e97b06d', 'legiscan-1593311', 44, 5, 42, 7),
  ('70ccfd0c-bca7-4cbd-9ac7-8000236228d3', 'legiscan-1593311', 44, 5, 42, 7),
  ('72b2c70f-f580-4b56-bb82-64eb86942270', 'legiscan-1593311', 44, 5, 42, 7),
  ('774d40f4-ccca-4fc1-9263-54e5988daffc', 'legiscan-1593311', 44, 5, 42, 7),
  ('8a2471f7-ae13-469b-b543-c57d1eb08275', 'legiscan-1593311', 44, 5, 42, 7),
  ('91bbd94a-77e5-4e83-b4bc-e2c07777f03d', 'legiscan-1593311', 44, 5, 42, 7),
  ('94162828-da06-44d3-90da-cba30349bab5', 'legiscan-1593311', 44, 5, 42, 7),
  ('94f588c8-c52e-4ac0-b820-d9fae6d4e775', 'legiscan-1593311', 44, 5, 42, 7),
  ('9711e318-7758-49ba-b973-ab4f5140fadc', 'legiscan-1593311', 44, 5, 42, 7),
  ('973f7434-64cb-4b39-a71b-6261c96ab1ff', 'legiscan-1593311', 44, 5, 42, 7),
  ('9b04c7fd-18ec-4454-afcd-45c4ca7919b9', 'legiscan-1593311', 44, 5, 42, 7),
  ('a0daa107-5794-4240-81a6-0d126ea84821', 'legiscan-1593311', 44, 5, 42, 7),
  ('a1a700cf-241c-42d1-916d-bd0709bd1d5c', 'legiscan-1593311', 44, 5, 42, 7),
  ('a4091a0f-fbb8-4cc1-aa10-922e0937f4a5', 'legiscan-1593311', 44, 5, 42, 7),
  ('a42d5f18-d09d-4b33-90dc-8c1b468167f1', 'legiscan-1593311', 44, 5, 42, 7),
  ('aeacdfc6-9bf9-4183-a907-0425518425c1', 'legiscan-1593311', 44, 5, 42, 7),
  ('af21d1e7-44be-4092-a049-a0cfc443a279', 'legiscan-1593311', 44, 5, 42, 7),
  ('b36345a4-1ba2-4e83-94a1-828981eaccfd', 'legiscan-1593311', 44, 5, 42, 7),
  ('b8069690-28a0-4b2a-9b45-c6d8b7858498', 'legiscan-1593311', 44, 5, 42, 7),
  ('c539d8e2-cdaf-462f-88a6-a0f695e8b04f', 'legiscan-1593311', 44, 5, 42, 7),
  ('d94f579b-9048-483e-9486-73e9493cc902', 'legiscan-1593311', 44, 5, 42, 7),
  ('df318d1b-d03f-44d4-9e3a-4263bafa2028', 'legiscan-1593311', 44, 5, 42, 7),
  ('e12f13e1-d84a-46ba-96fc-4755a7803f9e', 'legiscan-1593311', 44, 5, 42, 7),
  ('e2352981-3a27-49fa-a572-3b78876ef2c6', 'legiscan-1593311', 44, 5, 42, 7),
  ('e7f77084-d217-4b20-800b-5451456a3926', 'legiscan-1593311', 44, 5, 42, 7),
  ('e874afbc-27f1-451b-b7cf-4a95a4c6ab6d', 'legiscan-1593311', 44, 5, 42, 7),
  ('eb269d33-0a2f-4507-8a4d-93c11f99557f', 'legiscan-1593311', 44, 5, 42, 7),
  ('ec443e7a-6f9e-4a33-883f-472bdb369734', 'legiscan-1593311', 44, 5, 42, 7),
  ('ecf3b82d-e823-4957-afa0-e76bafac8231', 'legiscan-1593311', 44, 5, 42, 7),
  ('ed208b95-f16a-41db-a71a-1e0b0d170b69', 'legiscan-1593311', 44, 5, 42, 7),
  ('f54eb51e-535c-4e3a-adec-7a5e50bdc43f', 'legiscan-1593311', 44, 5, 42, 7),
  ('fa82cb2c-021a-4c9f-995c-9b05804e0380', 'legiscan-1593311', 44, 5, 42, 7),
  ('fdae54d8-3901-417d-9d4f-f2f6b2e188e2', 'legiscan-1593311', 44, 5, 42, 7),
  ('00b60bfd-fca4-4b32-af8a-ce6b4b4f74dc', 'legiscan-1593324', 32, 16, 31, 16),
  ('015a76fa-73ff-4482-a15f-d08be2dd1da8', 'legiscan-1593324', 32, 16, 31, 16),
  ('093c0ba0-9930-4423-9d42-a5e673ea818b', 'legiscan-1593324', 32, 16, 31, 16),
  ('0a28f001-c073-4c72-af15-86df231ed911', 'legiscan-1593324', 32, 16, 31, 16),
  ('175ab670-646c-429a-9e24-748c6f58366a', 'legiscan-1593324', 32, 16, 31, 16),
  ('1c69f75e-5990-4711-aff9-cec5d3e91350', 'legiscan-1593324', 32, 16, 31, 16),
  ('1f54428e-83f1-446c-b8ab-619d485812a6', 'legiscan-1593324', 32, 16, 31, 16),
  ('24f7327d-0d07-4e75-8fa4-4bb2056454d0', 'legiscan-1593324', 32, 16, 31, 16),
  ('2db1af63-9ab0-4b61-9bf2-8297d4d03504', 'legiscan-1593324', 32, 16, 31, 16),
  ('367bedfe-233a-4a0b-b91f-223d31809e0b', 'legiscan-1593324', 32, 16, 31, 16),
  ('36ca6ead-f9d3-480f-aed2-552e8804b4c0', 'legiscan-1593324', 32, 16, 31, 16),
  ('383394fc-1a1a-45c4-8731-57c88b7ffc98', 'legiscan-1593324', 32, 16, 31, 16),
  ('3bdb7626-b0e8-4033-b1c7-299e11ea4693', 'legiscan-1593324', 32, 16, 31, 16),
  ('48ec125c-8e82-49c4-a83f-ddc8c1ccbad9', 'legiscan-1593324', 32, 16, 31, 16),
  ('53e00d1c-1d1f-4705-a190-668a828c4d46', 'legiscan-1593324', 32, 16, 31, 16),
  ('5a0f26a7-b35f-4f0f-824b-dbb54a49cb4b', 'legiscan-1593324', 32, 16, 31, 16),
  ('5fac60f5-3660-44ab-849c-84f9e5f30a6c', 'legiscan-1593324', 32, 16, 31, 16),
  ('6872bd83-ed2b-4c25-97cb-cc02cd34669a', 'legiscan-1593324', 32, 16, 31, 16),
  ('6dc8a66c-e9fb-41c8-bb30-382bd22f9f85', 'legiscan-1593324', 32, 16, 31, 16),
  ('709cf78c-7792-4d9e-9fba-fe29903c5f76', 'legiscan-1593324', 32, 16, 31, 16),
  ('72da1d5b-f945-441d-b31a-0fe2029e0233', 'legiscan-1593324', 32, 16, 31, 16),
  ('81b69c08-2c89-4563-8dfa-04949b6dea5e', 'legiscan-1593324', 32, 16, 31, 16),
  ('87d323a3-f869-4199-af2a-eeef1d1a6d59', 'legiscan-1593324', 32, 16, 31, 16),
  ('8b03dc80-40df-40f4-b3bb-49a14fc2429b', 'legiscan-1593324', 32, 16, 31, 16),
  ('8e434691-e9fd-46d3-8d6c-50368deb271f', 'legiscan-1593324', 32, 16, 31, 16),
  ('aa39755d-509d-44c9-bd8a-becb5334468a', 'legiscan-1593324', 32, 16, 31, 16),
  ('aa6fc961-dc93-432a-8bb0-a124e5795b4c', 'legiscan-1593324', 32, 16, 31, 16),
  ('ab2e689e-004f-4619-bbfb-c9024ba3b5af', 'legiscan-1593324', 32, 16, 31, 16),
  ('b1760a1c-2855-4f7a-8c48-50acdaeea052', 'legiscan-1593324', 32, 16, 31, 16),
  ('b6036aa7-875b-4968-84ed-cd90de8aa271', 'legiscan-1593324', 32, 16, 31, 16),
  ('b84cc4e7-4fce-406d-9ad6-6e92e0629fea', 'legiscan-1593324', 32, 16, 31, 16),
  ('b92dfc40-9fc3-45fe-9e29-1a70592bb330', 'legiscan-1593324', 32, 16, 31, 16),
  ('be803753-0e04-43de-ade2-5a7ee66b34cf', 'legiscan-1593324', 32, 16, 31, 16),
  ('c5ba494d-3669-43f1-83a6-81dd46f6817b', 'legiscan-1593324', 32, 16, 31, 16),
  ('c9a7dd73-90d9-416a-9dbc-2c2f11851c58', 'legiscan-1593324', 32, 16, 31, 16),
  ('ca6399b7-b17f-4963-bba8-325a5d187649', 'legiscan-1593324', 32, 16, 31, 16),
  ('d2e1a175-6a8a-4a83-b80a-62e15bfc6d7d', 'legiscan-1593324', 32, 16, 31, 16),
  ('d6e51bf1-c46d-47fa-8bb6-13558db97c88', 'legiscan-1593324', 32, 16, 31, 16),
  ('d88530e8-47f4-42b3-8046-a7389e44c4b0', 'legiscan-1593324', 32, 16, 31, 16),
  ('df5c2f0b-e9fb-4e7e-bcfc-8d0fbc9a3d50', 'legiscan-1593324', 32, 16, 31, 16),
  ('e580329e-a20d-4517-9174-9acf7b9c6dd5', 'legiscan-1593324', 32, 16, 31, 16),
  ('e92a4837-ee94-4561-9e0c-0c44142cc4a6', 'legiscan-1593324', 32, 16, 31, 16),
  ('e9341941-50e3-4021-ac25-8f8da15aa5db', 'legiscan-1593324', 32, 16, 31, 16),
  ('eac23e99-7c90-4d00-b60f-00acc8b0d8ef', 'legiscan-1593324', 32, 16, 31, 16),
  ('f3b5dd59-553c-4272-a000-aa2d88085846', 'legiscan-1593324', 32, 16, 31, 16),
  ('f86470d6-0292-47c5-a83e-48d69c7f83c7', 'legiscan-1593324', 32, 16, 31, 16),
  ('fb56007f-525c-4f11-870a-a934cc9a7789', 'legiscan-1593324', 32, 16, 31, 16),
  ('02cfae1c-cab0-4f49-b7c3-45da09f6e309', 'legiscan-1594211', 49, 1, 50, 0),
  ('08a197cc-8b15-4b1b-aa91-1365100b9f05', 'legiscan-1594211', 49, 1, 50, 0),
  ('0a1388ef-6960-400c-87d1-23708bd53052', 'legiscan-1594211', 49, 1, 50, 0),
  ('0a70224b-5b49-4c43-923c-7a635762e0de', 'legiscan-1594211', 49, 1, 50, 0),
  ('0c4b39a4-f0d9-493b-9fe8-23dc0652d3af', 'legiscan-1594211', 49, 1, 50, 0),
  ('0f7b8b2c-1778-4b83-8f73-e60584a6ddf9', 'legiscan-1594211', 49, 1, 50, 0),
  ('17b7419c-0087-4be8-9f6e-8415b619176a', 'legiscan-1594211', 49, 1, 50, 0),
  ('189645bb-d895-413a-8e72-2518dfa2419d', 'legiscan-1594211', 49, 1, 50, 0),
  ('2767b906-8e20-4db9-8bc3-3d069ef51c07', 'legiscan-1594211', 49, 1, 50, 0),
  ('2b187eb4-4dcf-40e8-bf67-0e3c4886465a', 'legiscan-1594211', 49, 1, 50, 0),
  ('34d0be35-2bdb-4a1f-8336-a03ccbadf61c', 'legiscan-1594211', 49, 1, 50, 0),
  ('3cb854dc-b4bd-4fb0-b5e0-bef5108c0596', 'legiscan-1594211', 49, 1, 50, 0),
  ('426eb87b-a6d6-4d90-ad1d-e44a8ecb6a46', 'legiscan-1594211', 49, 1, 50, 0),
  ('44490ac3-a296-4721-a9d8-f46be9a1b136', 'legiscan-1594211', 49, 1, 50, 0),
  ('464ba1f5-529d-4b3f-b890-1f848cd8da68', 'legiscan-1594211', 49, 1, 50, 0),
  ('4a12dbc0-2c9d-47cf-9ad5-5fd3b17af2d4', 'legiscan-1594211', 49, 1, 50, 0),
  ('4b86f3c2-6d13-4eea-ae1c-7e94c4e7e92a', 'legiscan-1594211', 49, 1, 50, 0),
  ('4bef6d8f-2898-469d-b892-c8d8fc5f2dc0', 'legiscan-1594211', 49, 1, 50, 0),
  ('4f1611bc-43bb-4265-bf55-280875d33f8c', 'legiscan-1594211', 49, 1, 50, 0),
  ('4f872509-b903-44a7-bc16-b747152c35ea', 'legiscan-1594211', 49, 1, 50, 0),
  ('4fad385b-8241-4e80-9acc-cd02ae2024fc', 'legiscan-1594211', 49, 1, 50, 0),
  ('5153c1e0-317e-4c11-bb43-252566707aa4', 'legiscan-1594211', 49, 1, 50, 0),
  ('554f85f4-1846-4500-8e67-3dccf820f015', 'legiscan-1594211', 49, 1, 50, 0),
  ('5879b2f3-3c5e-459f-8fc8-21a91dc661ee', 'legiscan-1594211', 49, 1, 50, 0),
  ('5e1dfb73-bafe-4002-a7f4-eae141a546be', 'legiscan-1594211', 49, 1, 50, 0),
  ('61a4dfd2-b5c6-46db-a777-52e5a462ac00', 'legiscan-1594211', 49, 1, 50, 0),
  ('661fa165-0fa1-4d7d-9966-6f8ee2441646', 'legiscan-1594211', 49, 1, 50, 0),
  ('75714f91-55cc-4a6a-9213-2a1bbf3535f8', 'legiscan-1594211', 49, 1, 50, 0),
  ('7cbc93c8-8fd7-40ae-8278-d8f7366a4fb7', 'legiscan-1594211', 49, 1, 50, 0),
  ('8196f06b-a090-40f1-a438-97f7479e3811', 'legiscan-1594211', 49, 1, 50, 0),
  ('8b7d0885-c46a-4ca8-af12-a337a80de0c7', 'legiscan-1594211', 49, 1, 50, 0),
  ('93ce9c68-e9bb-456a-99a2-11259bcb72d0', 'legiscan-1594211', 49, 1, 50, 0),
  ('94ddad7f-7345-4eac-95a0-3c539521f7b9', 'legiscan-1594211', 49, 1, 50, 0),
  ('96b20810-18a8-498e-af89-114a74127223', 'legiscan-1594211', 49, 1, 50, 0),
  ('9b63f1d7-4c35-45d6-a38f-6d4c7fad8ffa', 'legiscan-1594211', 49, 1, 50, 0),
  ('a4fc723b-9a6d-4817-8bf9-ab9e8effed67', 'legiscan-1594211', 49, 1, 50, 0),
  ('b05c0e88-ff7d-4e97-8e3b-0946e76ab10d', 'legiscan-1594211', 49, 1, 50, 0),
  ('b2a11bc1-63ef-40a5-8e07-3da3d0befd9c', 'legiscan-1594211', 49, 1, 50, 0),
  ('bd7b9dbe-16c3-47cb-9e33-e4ea8f75fa8d', 'legiscan-1594211', 49, 1, 50, 0),
  ('c9ba9de7-40c6-4e86-828c-77675b55a6bb', 'legiscan-1594211', 49, 1, 50, 0),
  ('d6092e72-ad73-4f23-8fbf-772ee3849307', 'legiscan-1594211', 49, 1, 50, 0),
  ('d82980b8-2a20-41e1-bdcc-8aa4c18f0a51', 'legiscan-1594211', 49, 1, 50, 0),
  ('dc6c2ed8-779f-44ab-b7a7-0ee944c4d667', 'legiscan-1594211', 49, 1, 50, 0),
  ('dcd3656a-f5a0-442d-bbe4-d2fb06ab5902', 'legiscan-1594211', 49, 1, 50, 0),
  ('e4595a45-55b2-41bf-9d0b-12d5f95474be', 'legiscan-1594211', 49, 1, 50, 0),
  ('e6ed19b8-d689-4b4a-8575-d1f801959f14', 'legiscan-1594211', 49, 1, 50, 0),
  ('f66dd5f5-508a-44da-a6d9-948a76dc7548', 'legiscan-1594211', 49, 1, 50, 0),
  ('001f1628-44d9-4690-bcaf-1a01ae7a307a', 'legiscan-1595861', 39, 10, 38, 11),
  ('07bb920b-df20-4990-8d68-ab38a76231b5', 'legiscan-1595861', 39, 10, 38, 11),
  ('09d06e04-a2f1-42f7-99c3-8e4fc9b87358', 'legiscan-1595861', 39, 10, 38, 11),
  ('0ad57040-1bfd-438f-b2ff-105e89862795', 'legiscan-1595861', 39, 10, 38, 11),
  ('0f34ce40-ee4d-4879-9495-e13444c99a69', 'legiscan-1595861', 39, 10, 38, 11),
  ('1224403b-96aa-4024-a58a-f0378f4d278d', 'legiscan-1595861', 39, 10, 38, 11),
  ('17770e63-893d-4f2c-8628-74692e77352c', 'legiscan-1595861', 39, 10, 38, 11),
  ('17b53651-cd15-4fab-b79d-954a79d5dd28', 'legiscan-1595861', 39, 10, 38, 11),
  ('1b77faa1-7dd7-4c66-80fb-5d6ba1e506c5', 'legiscan-1595861', 39, 10, 38, 11),
  ('2019c9fa-34de-4adc-9a9a-9cac28cd3d64', 'legiscan-1595861', 39, 10, 38, 11),
  ('222560a6-096e-4d9b-b092-f442bb4286b6', 'legiscan-1595861', 39, 10, 38, 11),
  ('23352514-0390-4d96-a93a-75dc10a524f0', 'legiscan-1595861', 39, 10, 38, 11),
  ('23628559-09b9-45dd-bb14-1ca37c16e637', 'legiscan-1595861', 39, 10, 38, 11),
  ('26cb8afa-09c7-4375-abe1-755f358413bd', 'legiscan-1595861', 39, 10, 38, 11),
  ('2b6d9d06-f8d8-45cb-a43e-b5432aafcd74', 'legiscan-1595861', 39, 10, 38, 11),
  ('3617ea05-e05e-48ba-a859-bc9571bc71e8', 'legiscan-1595861', 39, 10, 38, 11),
  ('385f0568-8322-4f6f-ad25-ad5862f80e7f', 'legiscan-1595861', 39, 10, 38, 11),
  ('38802e3c-11e7-410e-9909-8b068e12b9e1', 'legiscan-1595861', 39, 10, 38, 11),
  ('38cceec0-6be3-4c2d-8161-92ce7f36ab72', 'legiscan-1595861', 39, 10, 38, 11),
  ('3a09caf0-e07c-42ac-ab6f-9a4bacab3d83', 'legiscan-1595861', 39, 10, 38, 11),
  ('3c36564c-f7d6-4dca-ab3c-8fe1b11f908f', 'legiscan-1595861', 39, 10, 38, 11),
  ('3d9e8226-94b5-4b4d-a30d-cfe861e92481', 'legiscan-1595861', 39, 10, 38, 11),
  ('3f4353a8-4225-424e-a080-11ba49cbeba3', 'legiscan-1595861', 39, 10, 38, 11),
  ('480651da-bf16-4c17-94b6-697836269333', 'legiscan-1595861', 39, 10, 38, 11),
  ('49c17a01-b93e-4608-8acd-e14d0732680b', 'legiscan-1595861', 39, 10, 38, 11),
  ('547f24c0-27b3-452a-afcd-228ca4d11c8e', 'legiscan-1595861', 39, 10, 38, 11),
  ('5928123f-8848-48ea-b8bc-873c6c05fff0', 'legiscan-1595861', 39, 10, 38, 11),
  ('638e1817-48e0-4689-9daa-7045bcf1fc39', 'legiscan-1595861', 39, 10, 38, 11),
  ('69998396-7e4d-4e2b-8b1a-dc71ae0d9a2f', 'legiscan-1595861', 39, 10, 38, 11),
  ('6e458acd-24ac-48b4-a69f-a8ccc7623988', 'legiscan-1595861', 39, 10, 38, 11),
  ('743f1780-531d-4c0b-8bba-d51ce8128908', 'legiscan-1595861', 39, 10, 38, 11),
  ('760ba425-b5d3-46be-8dbe-e5252bc175fd', 'legiscan-1595861', 39, 10, 38, 11),
  ('84413ffa-bb21-45ab-b7a3-74dbff327404', 'legiscan-1595861', 39, 10, 38, 11),
  ('853ca76f-bf3f-4e1a-ac47-b64849670de3', 'legiscan-1595861', 39, 10, 38, 11),
  ('88d439af-7003-44c2-9d5d-d885721566c4', 'legiscan-1595861', 39, 10, 38, 11),
  ('90927fd9-ad10-420c-bdf4-a01e81e26655', 'legiscan-1595861', 39, 10, 38, 11),
  ('95741cec-3eee-4cd6-8ccc-6f8970c7fa5b', 'legiscan-1595861', 39, 10, 38, 11),
  ('9ba2613b-7c6b-46e2-b1c1-b0d59952a708', 'legiscan-1595861', 39, 10, 38, 11),
  ('a721236f-bba1-4faf-b5f2-96782da5cc66', 'legiscan-1595861', 39, 10, 38, 11),
  ('ac7a338d-fbe6-44f4-8fbe-807e5dfa88fc', 'legiscan-1595861', 39, 10, 38, 11),
  ('ac9eb0d9-4d82-42e9-b7b1-262344216dda', 'legiscan-1595861', 39, 10, 38, 11),
  ('b6d6f6fb-1cea-4a75-b0a0-bd416ebc8ce5', 'legiscan-1595861', 39, 10, 38, 11),
  ('b994b9fc-e300-481b-975c-d79d4d280c51', 'legiscan-1595861', 39, 10, 38, 11),
  ('c3518c81-b624-4a46-8cb4-36f794187cd3', 'legiscan-1595861', 39, 10, 38, 11),
  ('d463e9e9-a38d-4201-8937-380321292e1b', 'legiscan-1595861', 39, 10, 38, 11),
  ('e3b99c6f-491d-41a8-9516-e40571d807a2', 'legiscan-1595861', 39, 10, 38, 11),
  ('e87f6ce8-c2c0-41cc-931c-fdf4855273f3', 'legiscan-1595861', 39, 10, 38, 11);

DO $$
DECLARE v_bad text; v_old int; v_new int;
BEGIN
  SELECT string_agg(x.vote_id || ': ' || coalesce(v.external_vote_id || ' ' || v.source, 'missing'), '; ')
    INTO v_bad
    FROM (SELECT vote_id, rc FROM ca0700_pos UNION ALL SELECT vote_id, rc FROM ca0700_tally) x
    LEFT JOIN essentials.legislative_votes v ON v.id = x.vote_id
   WHERE v.id IS NULL OR v.session_id <> '315ea6b6-7adb-4a01-90ee-a796c6d86d82' OR v.source <> 'legiscan'
      OR v.external_vote_id <> x.rc OR v.roll_call_id IS NOT NULL OR v.confirmed_from IS NOT NULL OR v.worked_out IS TRUE;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0700 PRE: row is not as expected: %', v_bad; END IF;
  SELECT count(*) FILTER (WHERE v.position = p.old_pos), count(*) FILTER (WHERE v.position = p.new_pos)
    INTO v_old, v_new FROM ca0700_pos p JOIN essentials.legislative_votes v ON v.id = p.vote_id;
  IF NOT (v_old = 17 OR v_new = 17) THEN RAISE EXCEPTION 'CA_0700 PRE: % of 17 rows hold the old position, % the new one', v_old, v_new; END IF;
  SELECT count(*) FILTER (WHERE v.yea_count = t.old_yea AND v.nay_count = t.old_nay), count(*) FILTER (WHERE v.yea_count = t.new_yea AND v.nay_count = t.new_nay)
    INTO v_old, v_new FROM ca0700_tally t JOIN essentials.legislative_votes v ON v.id = t.vote_id;
  IF NOT (v_old = 352 OR v_new = 352) THEN RAISE EXCEPTION 'CA_0700 PRE: % of 352 rows hold the old tally, % the new one', v_old, v_new; END IF;
END $$;

UPDATE essentials.legislative_votes v SET position = p.new_pos
  FROM ca0700_pos p WHERE v.id = p.vote_id AND v.position = p.old_pos;

UPDATE essentials.legislative_votes v SET yea_count = t.new_yea, nay_count = t.new_nay
  FROM ca0700_tally t WHERE v.id = t.vote_id AND v.yea_count = t.old_yea AND v.nay_count = t.old_nay;

DO $$
DECLARE v_p int; v_t int;
BEGIN
  SELECT count(*) INTO v_p FROM ca0700_pos p JOIN essentials.legislative_votes v ON v.id = p.vote_id WHERE v.position = p.new_pos;
  SELECT count(*) INTO v_t FROM ca0700_tally t JOIN essentials.legislative_votes v ON v.id = t.vote_id
   WHERE v.yea_count = t.new_yea AND v.nay_count = t.new_nay;
  IF v_p <> 17 OR v_t <> 352 THEN RAISE EXCEPTION 'CA_0700 POST: % of 17 positions, % of 352 tallies hold the record', v_p, v_t; END IF;
  RAISE NOTICE 'CA_0700 OK: OR 2025R1 — 17 LegiScan member votes and 12 roll-call tallies (352 rows) set from the Legislature''s Open Data Service';
END $$;

COMMIT;
