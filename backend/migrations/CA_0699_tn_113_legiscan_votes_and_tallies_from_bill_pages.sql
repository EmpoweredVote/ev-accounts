-- CA_0699_tn_113_legiscan_votes_and_tallies_from_bill_pages.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-09 (bill-history 4x TN follow-ups
-- item 3, follow-ups run 2).
--
-- =============================================================================
-- CA_0699: TN 113th General Assembly (LegiScan session 2002) — 7 member votes and 5 roll-call tallies set to the record
-- =============================================================================
-- WHY: Chris (2026-12-09) ruled that TN 113 is merged by ADR 0010 § 3a (Open States as base, LegiScan's stored rows kept),
-- with the overlap check's 13 member disagreements settled on the record first. On six roll calls the record agrees with Open
-- States and the stored row (LegiScan's) is wrong; on the seventh (SB 898, House 2024-04-23, 7 disagreements) LegiScan is right
-- and Open States files another roll call there (HB 521, House Government Operations Committee 2023-03-27, 8-10): nothing to
-- change for it here.
--
-- PROOF: the bill pages on wapp.capitol.tn.gov (BillInfo/Default?BillNumber=<bill>&ga=113), which list every roll call by name,
-- fetched 2026-12-09; sha256 in .planning/research/bill-history/followups/tn/113/pages/INDEX.txt:
--   SB 269  Senate Finance, Ways and Means Committee 2023-03-21, 9-1   "voting No were: Hensley"; Johnson under Aye
--   SB 276  House third reading as amended 2023-04-03, 75-19          Cochran under Aye
--   SB 2820 Senate concur in House Amendment 2, 2024-04-23, 25-2      "voting No were: Oliver, Yarbro"
--   SB 600  House third reading 2023-03-30, 66-22                     Lynn under Aye
--   HB 100  Senate third consideration 2023-04-21, 27-0, 1 present    Lamar under Aye
--   SB 621  Senate third consideration 2023-03-06, 9-18, 5 present    Haile under "present and not voting"
-- Every member of these roll calls was compared with LegiScan's dataset (TN-2002 on disk, hash 20982c1d…, = the stored
-- load); these are the only differences, apart from SB 2820's Oliver, whom LegiScan leaves out (no row to correct; the
-- § 3a merge adds Open States' row for her).
--
-- OLD VALUES (read 2026-12-09 from production; every row source 'legiscan', session 75cfb133-0658-48b8-bde7-0e47b2ed4f0d,
-- roll_call_id / confirmed_from / worked_out all NULL):
--   3d1d2806-2e6e-457c-8b60-e15a98d7ff6c Joey Hensley    legiscan-1281539 yea        -> nay
--   94b81998-f566-44f2-ae9d-4f0d702f4318 Jack Johnson    legiscan-1281539 nay        -> yea
--   441fa071-4ec0-4f1d-822f-b9f56f835977 Mark Cochran    legiscan-1291803 nay        -> yea
--   7bce1c6e-4558-4cbb-86bc-9e0569054365 Jeff Yarbro     legiscan-1434708 yea        -> nay
--   4bc9b0bf-f1c6-4b03-8f5f-b22ddd613927 Susan M. Lynn   legiscan-1289341 nay        -> yea
--   818e5e09-6bfd-4e18-a916-b973788ba483 London Lamar    legiscan-1308470 not_voting -> yea
--   e04e8446-135b-4748-8870-ecab6b789db7 Ferrell Haile   legiscan-1269737 yea        -> not_voting
--   yea_count / nay_count on every stored row of the roll call (rows listed below by id):
--   legiscan-1291803 74-20 -> 75-19 (82 rows) · legiscan-1434708 26-0 -> 25-2 (23 rows) · legiscan-1289341 65-23 -> 66-22 (77 rows)
--   legiscan-1308470 26-0 -> 27-0 (25 rows) · legiscan-1269737 10-18 -> 9-18 (29 rows). legiscan-1281539 stays 9-1.
--
-- The same 12 corrections are in backend/data/bill-history/legiscan-corrections.tsv (session 2002), so a disk load, a supplement
-- or the weekly job keeps them. GATE: PRE — every listed row exists in TN 113, source 'legiscan', on its roll call, and either all
-- hold the old values (first run) or all the new ones (re-run), never a mix. POST — all hold the new values.
--
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0699_tn_113_legiscan_votes_and_tallies_from_bill_pages.sql
-- =============================================================================

BEGIN;

CREATE TEMP TABLE ca0699_pos (vote_id uuid, rc text, old_pos text, new_pos text) ON COMMIT DROP;
INSERT INTO ca0699_pos VALUES
  ('3d1d2806-2e6e-457c-8b60-e15a98d7ff6c', 'legiscan-1281539', 'yea',        'nay'),         -- Hensley, SB 269 Senate FWM
  ('94b81998-f566-44f2-ae9d-4f0d702f4318', 'legiscan-1281539', 'nay',        'yea'),         -- Jack Johnson, SB 269 Senate FWM
  ('441fa071-4ec0-4f1d-822f-b9f56f835977', 'legiscan-1291803', 'nay',        'yea'),         -- Cochran, SB 276 House
  ('7bce1c6e-4558-4cbb-86bc-9e0569054365', 'legiscan-1434708', 'yea',        'nay'),         -- Yarbro, SB 2820 Senate concur
  ('4bc9b0bf-f1c6-4b03-8f5f-b22ddd613927', 'legiscan-1289341', 'nay',        'yea'),         -- Lynn, SB 600 House
  ('818e5e09-6bfd-4e18-a916-b973788ba483', 'legiscan-1308470', 'not_voting', 'yea'),         -- Lamar, HB 100 Senate
  ('e04e8446-135b-4748-8870-ecab6b789db7', 'legiscan-1269737', 'yea',        'not_voting');  -- Haile, SB 621 Senate

CREATE TEMP TABLE ca0699_tally (vote_id uuid, rc text, old_yea int, old_nay int, new_yea int, new_nay int) ON COMMIT DROP;
INSERT INTO ca0699_tally VALUES
  ('524a3beb-b960-4f5e-a21c-439bb7ae9d6c', 'legiscan-1269737', 10, 18, 9, 18),
  ('9d811240-398d-4b51-9a98-6206018edf1d', 'legiscan-1269737', 10, 18, 9, 18),
  ('0f442de7-becf-4d7f-bee6-b3c20b2f6eeb', 'legiscan-1269737', 10, 18, 9, 18),
  ('41cc6fbd-e0d8-4258-b43e-0bb154a7d996', 'legiscan-1269737', 10, 18, 9, 18),
  ('0819b222-18c6-47fb-9fec-1cd03115b089', 'legiscan-1269737', 10, 18, 9, 18),
  ('dca33713-d137-4f16-bee9-ed6369fd6d2e', 'legiscan-1269737', 10, 18, 9, 18),
  ('d0e78b74-7ade-4b5f-be44-6ed030a917c5', 'legiscan-1269737', 10, 18, 9, 18),
  ('8fa0f76a-66c7-4b30-ba78-d96d85334765', 'legiscan-1269737', 10, 18, 9, 18),
  ('e04e8446-135b-4748-8870-ecab6b789db7', 'legiscan-1269737', 10, 18, 9, 18),
  ('bd98db1c-f856-4039-88bc-33f1be486f46', 'legiscan-1269737', 10, 18, 9, 18),
  ('49916046-48e8-4791-8582-6a65b74ba7a5', 'legiscan-1269737', 10, 18, 9, 18),
  ('6664f675-059f-47ae-b353-945ecde002df', 'legiscan-1269737', 10, 18, 9, 18),
  ('7e006131-4732-4eda-b8f8-8c244e315d41', 'legiscan-1269737', 10, 18, 9, 18),
  ('a2318b28-3d7c-4458-b09d-01f928756371', 'legiscan-1269737', 10, 18, 9, 18),
  ('f7e67693-37c0-4276-a71a-0bece1226fb9', 'legiscan-1269737', 10, 18, 9, 18),
  ('a0d6a246-010b-44ad-887c-800bcb266469', 'legiscan-1269737', 10, 18, 9, 18),
  ('9b5a7c3b-d893-4958-8562-5f169b6a3423', 'legiscan-1269737', 10, 18, 9, 18),
  ('b40559d3-30d4-4f10-8a62-b4f0d6be210f', 'legiscan-1269737', 10, 18, 9, 18),
  ('b411d551-62a0-4041-8e42-4c1cf2fc6875', 'legiscan-1269737', 10, 18, 9, 18),
  ('0a9d0d5b-3a9b-48bd-a2f1-309149d0aeaf', 'legiscan-1269737', 10, 18, 9, 18),
  ('d40d65a1-945a-4fa2-9949-ecf2c9ff61a4', 'legiscan-1269737', 10, 18, 9, 18),
  ('60c96a7f-ed5e-4612-9919-fbbed4815220', 'legiscan-1269737', 10, 18, 9, 18),
  ('d892098e-e520-4149-8f60-9519f7a77f46', 'legiscan-1269737', 10, 18, 9, 18),
  ('0ea0cd84-067d-4195-8caa-f4fc889078ad', 'legiscan-1269737', 10, 18, 9, 18),
  ('84ba70bc-df52-4482-b40f-4f421eab6541', 'legiscan-1269737', 10, 18, 9, 18),
  ('7188a87d-2a46-4ef2-b842-ef0ecd0f8da9', 'legiscan-1269737', 10, 18, 9, 18),
  ('702fd5eb-578c-4a92-bb75-1c6391ca308d', 'legiscan-1269737', 10, 18, 9, 18),
  ('a4fbf6d3-9083-4792-b391-cc5241c39d24', 'legiscan-1269737', 10, 18, 9, 18),
  ('f21cbd93-4ce2-4893-b16d-74bddfcdb10f', 'legiscan-1269737', 10, 18, 9, 18),
  ('3dbbb0a4-c00c-48bd-8132-d225bce299bc', 'legiscan-1289341', 65, 23, 66, 22),
  ('e5f5970e-5797-4e55-b5d7-d80a5a1ccacf', 'legiscan-1289341', 65, 23, 66, 22),
  ('a8fc7feb-1358-49cd-8d9c-dab6c75101fe', 'legiscan-1289341', 65, 23, 66, 22),
  ('db349817-8deb-41d1-9e90-3c9741a1e52f', 'legiscan-1289341', 65, 23, 66, 22),
  ('7d5ddcce-fe65-4376-bb47-83879c4326a4', 'legiscan-1289341', 65, 23, 66, 22),
  ('8ccdf5c3-e958-45b1-8409-c183fc0b4204', 'legiscan-1289341', 65, 23, 66, 22),
  ('0ec936dd-d3cd-42dd-875e-727e76229f01', 'legiscan-1289341', 65, 23, 66, 22),
  ('47b47fad-2b7e-45de-944b-1ee8075ee74f', 'legiscan-1289341', 65, 23, 66, 22),
  ('c592c5f8-6e53-4ee2-acf7-bdc0807427aa', 'legiscan-1289341', 65, 23, 66, 22),
  ('aa029fac-efa5-4121-91cc-93cd9758d542', 'legiscan-1289341', 65, 23, 66, 22),
  ('048f8e7e-63ce-42e9-a7e8-fe4dfe8c4a96', 'legiscan-1289341', 65, 23, 66, 22),
  ('2acfe81b-b0a9-4900-a920-e4c388013b95', 'legiscan-1289341', 65, 23, 66, 22),
  ('cefc804a-2d57-49c8-96a6-309d9d347995', 'legiscan-1289341', 65, 23, 66, 22),
  ('9338a77b-05d8-421d-b372-a823c1118a2c', 'legiscan-1289341', 65, 23, 66, 22),
  ('567c714c-bcaa-45b5-844e-8718425aac5f', 'legiscan-1289341', 65, 23, 66, 22),
  ('e0c5e58a-abfe-4d35-8d47-37252bd7c2f3', 'legiscan-1289341', 65, 23, 66, 22),
  ('9132c7df-d5eb-42f1-b187-491a9ab7b380', 'legiscan-1289341', 65, 23, 66, 22),
  ('121d52bf-6e1a-42d2-adb7-6e93e908e03d', 'legiscan-1289341', 65, 23, 66, 22),
  ('0b1312b0-dc68-468a-a4a9-c7c0908f91ec', 'legiscan-1289341', 65, 23, 66, 22),
  ('1c45cff2-4692-415b-a849-4d7c7dd6dda9', 'legiscan-1289341', 65, 23, 66, 22),
  ('d9fe8cc0-e657-46a3-b4ed-d035333b4b61', 'legiscan-1289341', 65, 23, 66, 22),
  ('76c8622f-7da3-466d-b115-80b8b1f60205', 'legiscan-1289341', 65, 23, 66, 22),
  ('ff1e7269-b260-4ddc-a90b-66b3ec84a51f', 'legiscan-1289341', 65, 23, 66, 22),
  ('c65617cd-ac2b-45fb-9301-38b338d21489', 'legiscan-1289341', 65, 23, 66, 22),
  ('c3a22ebd-f972-4e69-845e-cdbd59c3e16a', 'legiscan-1289341', 65, 23, 66, 22),
  ('ae633e88-8dc6-41ff-a930-5cef66dcee31', 'legiscan-1289341', 65, 23, 66, 22),
  ('88896ab9-bd2d-49c4-9b57-61f635fa9622', 'legiscan-1289341', 65, 23, 66, 22),
  ('cb233e41-700a-4173-9374-034ba0884370', 'legiscan-1289341', 65, 23, 66, 22),
  ('876b68ed-492a-4083-b5ac-128b9316be12', 'legiscan-1289341', 65, 23, 66, 22),
  ('2b16e418-75c1-4aba-9fc7-315c945f3ecf', 'legiscan-1289341', 65, 23, 66, 22),
  ('a0b32049-59f0-4a1d-a47d-9fbe9db5a302', 'legiscan-1289341', 65, 23, 66, 22),
  ('483681d5-4a2b-4204-bc9c-c074ee953d5a', 'legiscan-1289341', 65, 23, 66, 22),
  ('f3be412c-a769-4b91-a41a-7dd8972c7a57', 'legiscan-1289341', 65, 23, 66, 22),
  ('09b96170-e373-463a-8adc-e0023ff9b7d3', 'legiscan-1289341', 65, 23, 66, 22),
  ('6bb94e75-1907-4be5-b3a0-19f4f5f992f7', 'legiscan-1289341', 65, 23, 66, 22),
  ('bb93b2f4-6c24-4719-b52b-86d8bfb3ec56', 'legiscan-1289341', 65, 23, 66, 22),
  ('13edf4f1-c34e-40ab-a3a7-3133a3ad088d', 'legiscan-1289341', 65, 23, 66, 22),
  ('e93df8d7-3407-4773-9c50-c18d0c61e0d5', 'legiscan-1289341', 65, 23, 66, 22),
  ('c6f8032e-a4b5-4723-93b1-7b08f7769f82', 'legiscan-1289341', 65, 23, 66, 22),
  ('dfb2e2fd-3660-4087-b5cc-a02977595389', 'legiscan-1289341', 65, 23, 66, 22),
  ('cb404155-9373-4f65-a429-c0a5ef9dc21f', 'legiscan-1289341', 65, 23, 66, 22),
  ('f42e7a42-5972-41f8-9cd3-2b10df4c774a', 'legiscan-1289341', 65, 23, 66, 22),
  ('b62b1d16-1a18-4d4a-9257-9ec9e4c0749d', 'legiscan-1289341', 65, 23, 66, 22),
  ('f00f3b80-dae2-4fe6-8834-0e5945114e22', 'legiscan-1289341', 65, 23, 66, 22),
  ('b3fc147f-3ed8-4efe-8ab3-d9bc61860add', 'legiscan-1289341', 65, 23, 66, 22),
  ('185fa264-99f1-424b-a7ed-062fddd99939', 'legiscan-1289341', 65, 23, 66, 22),
  ('30ed80f4-7dfc-48ef-9a29-86f104ac0081', 'legiscan-1289341', 65, 23, 66, 22),
  ('45b31698-e435-4b14-a872-3bae85c0e658', 'legiscan-1289341', 65, 23, 66, 22),
  ('4aa78efa-4cc9-45df-95aa-b016becf6afb', 'legiscan-1289341', 65, 23, 66, 22),
  ('bfb7940f-5054-4ce8-9837-8c7783d2e4af', 'legiscan-1289341', 65, 23, 66, 22),
  ('50e100f7-5def-4865-ab19-60bb8bfa2fe1', 'legiscan-1289341', 65, 23, 66, 22),
  ('3ee801bf-f5a9-454e-bb8e-252eebf4a606', 'legiscan-1289341', 65, 23, 66, 22),
  ('a8eac305-5738-46f5-a3c5-9a35b14df875', 'legiscan-1289341', 65, 23, 66, 22),
  ('3c85879b-76f7-40bc-ae6d-553611c287af', 'legiscan-1289341', 65, 23, 66, 22),
  ('1336752a-96d8-488a-9f43-17c2d956ce91', 'legiscan-1289341', 65, 23, 66, 22),
  ('6be9cfa7-9685-4eb9-8074-252e78a38939', 'legiscan-1289341', 65, 23, 66, 22),
  ('f3164566-aef9-4c7b-b305-9459c1432e14', 'legiscan-1289341', 65, 23, 66, 22),
  ('03af5df1-6e38-444c-b825-79ea361c43f7', 'legiscan-1289341', 65, 23, 66, 22),
  ('8dbc4b1a-4f9e-4c62-b7fe-33ffdab86c1e', 'legiscan-1289341', 65, 23, 66, 22),
  ('c9e2d1f9-6daa-4e7a-a2fa-02572866dc4a', 'legiscan-1289341', 65, 23, 66, 22),
  ('83e0b4e8-ff73-4737-823b-8a51d72c9646', 'legiscan-1289341', 65, 23, 66, 22),
  ('3c76c4f5-1b25-4e71-b0c9-1df28a73ff3a', 'legiscan-1289341', 65, 23, 66, 22),
  ('77a37a47-0cc3-4c0d-8a12-1d4aff236f44', 'legiscan-1289341', 65, 23, 66, 22),
  ('08244339-9c09-4c52-ae5d-ec6034a19fa3', 'legiscan-1289341', 65, 23, 66, 22),
  ('3a98b35c-2bb1-43b7-bb5c-797c1153ba52', 'legiscan-1289341', 65, 23, 66, 22),
  ('5ce954c2-3a86-4c86-9b39-ddb678d73a67', 'legiscan-1289341', 65, 23, 66, 22),
  ('1f397aa0-71b8-4e4a-88b4-ac535e47fdfb', 'legiscan-1289341', 65, 23, 66, 22),
  ('4bc9b0bf-f1c6-4b03-8f5f-b22ddd613927', 'legiscan-1289341', 65, 23, 66, 22),
  ('a0b2ebe3-9808-41e4-bfcc-859104598bbd', 'legiscan-1289341', 65, 23, 66, 22),
  ('0b9df21f-b20b-46d4-8e6f-061d62b15494', 'legiscan-1289341', 65, 23, 66, 22),
  ('c5cfb46c-c09e-4b67-a936-5c129227ddcb', 'legiscan-1289341', 65, 23, 66, 22),
  ('e7e308a9-9190-4fe5-abc6-020fbd6a8021', 'legiscan-1289341', 65, 23, 66, 22),
  ('9f63961a-3ab0-4bf4-a68a-d588859c0e14', 'legiscan-1289341', 65, 23, 66, 22),
  ('b4ee71c2-04e9-4b96-8532-a77c3ca20956', 'legiscan-1289341', 65, 23, 66, 22),
  ('39786cb8-53f8-470d-b0c0-b9a7ec149513', 'legiscan-1289341', 65, 23, 66, 22),
  ('c944ac60-ad04-42d7-a09f-ca19c7df69e2', 'legiscan-1289341', 65, 23, 66, 22),
  ('e7b06f8e-655a-41e5-9d52-858bd30bf3f7', 'legiscan-1289341', 65, 23, 66, 22),
  ('693bc1b9-2ced-4fca-8b17-c82c0c6820f5', 'legiscan-1291803', 74, 20, 75, 19),
  ('81ed3c9e-6a2a-402d-a65c-da67616092b7', 'legiscan-1291803', 74, 20, 75, 19),
  ('8d551067-f5c1-4898-97ef-3fb96e835eca', 'legiscan-1291803', 74, 20, 75, 19),
  ('0a43bcc8-5db1-42ad-b302-19e37b284c73', 'legiscan-1291803', 74, 20, 75, 19),
  ('f3a349a3-aa9b-4606-afcd-6c6df03862c1', 'legiscan-1291803', 74, 20, 75, 19),
  ('9c63c809-666c-49e7-bc10-7cfb7719178d', 'legiscan-1291803', 74, 20, 75, 19),
  ('286eefc2-277b-46bf-a2c3-2c2c8ac4d1b8', 'legiscan-1291803', 74, 20, 75, 19),
  ('ef34b7ec-cc85-47d6-bd80-b60f9ffdaba2', 'legiscan-1291803', 74, 20, 75, 19),
  ('0bca56f9-fce8-467e-9b4c-856079dc7038', 'legiscan-1291803', 74, 20, 75, 19),
  ('fde760f1-9453-441f-b9c4-dbdf377af0a4', 'legiscan-1291803', 74, 20, 75, 19),
  ('540b7d8e-5767-471c-83bb-1c000382ec03', 'legiscan-1291803', 74, 20, 75, 19),
  ('bcda4149-716d-4ba4-a94b-06c8d6e9fe78', 'legiscan-1291803', 74, 20, 75, 19),
  ('223c988b-111e-47d9-b8ef-0ac7134fd9c1', 'legiscan-1291803', 74, 20, 75, 19),
  ('97830147-6ede-46a1-a47c-1d7f7f0e9059', 'legiscan-1291803', 74, 20, 75, 19),
  ('d6de049e-f93b-433c-9185-5473f4809430', 'legiscan-1291803', 74, 20, 75, 19),
  ('2b68cc58-d564-49f9-a730-f08b2ac98538', 'legiscan-1291803', 74, 20, 75, 19),
  ('307456a1-673b-4099-a704-f10257c5530a', 'legiscan-1291803', 74, 20, 75, 19),
  ('1c695057-6b6c-4c9c-a8c8-4ec9e63051e6', 'legiscan-1291803', 74, 20, 75, 19),
  ('b64d7330-d062-4c2c-a400-d4d11d23be39', 'legiscan-1291803', 74, 20, 75, 19),
  ('5e2611e4-8d0c-4073-a1f9-17cd6a8c5f17', 'legiscan-1291803', 74, 20, 75, 19),
  ('550719b7-5ba3-4fa5-a9bf-61ed4ce64902', 'legiscan-1291803', 74, 20, 75, 19),
  ('bf650ef9-801c-403d-b258-c1ea7c19ec55', 'legiscan-1291803', 74, 20, 75, 19),
  ('1a2147a0-9a66-4ee8-a80b-78b129d4f435', 'legiscan-1291803', 74, 20, 75, 19),
  ('f0d2118b-0e01-4318-aec7-938fd2703a60', 'legiscan-1291803', 74, 20, 75, 19),
  ('65e291f1-fabc-4d42-83a4-4ce161e2b7d9', 'legiscan-1291803', 74, 20, 75, 19),
  ('6bc609cf-23b9-47bc-b793-27ff2193b4ad', 'legiscan-1291803', 74, 20, 75, 19),
  ('c1737caa-7262-4f83-b122-acaf63da2211', 'legiscan-1291803', 74, 20, 75, 19),
  ('ed2e8a40-6ab2-46c5-b246-318e6ae467e3', 'legiscan-1291803', 74, 20, 75, 19),
  ('d3629c57-4fc6-48c9-9c8d-0be8820ce526', 'legiscan-1291803', 74, 20, 75, 19),
  ('bf35aea6-e109-478e-86e6-d1209a100d93', 'legiscan-1291803', 74, 20, 75, 19),
  ('74748c56-9e37-4c26-9b31-e78468a86849', 'legiscan-1291803', 74, 20, 75, 19),
  ('ddf15e9d-2f5b-4b77-a3f2-729d9c2295bf', 'legiscan-1291803', 74, 20, 75, 19),
  ('cbc54a42-5de3-4bad-adda-6a911a6ed155', 'legiscan-1291803', 74, 20, 75, 19),
  ('7394c249-ca9c-467b-b132-f73daedeeedd', 'legiscan-1291803', 74, 20, 75, 19),
  ('12d9e186-de81-48b4-87f8-64832b25d76e', 'legiscan-1291803', 74, 20, 75, 19),
  ('6b05c19f-0f5a-40fa-93dd-33087442ed14', 'legiscan-1291803', 74, 20, 75, 19),
  ('e0f92627-0dc4-4402-b7e4-c85827254f39', 'legiscan-1291803', 74, 20, 75, 19),
  ('6b9867ee-5f99-43e9-9bdf-c56ac84498a9', 'legiscan-1291803', 74, 20, 75, 19),
  ('992b66bf-68f5-475f-8f41-378c29913a6f', 'legiscan-1291803', 74, 20, 75, 19),
  ('12b4d509-e38b-45cc-89b1-36d5efb96c4d', 'legiscan-1291803', 74, 20, 75, 19),
  ('1112bcb7-ffa6-4276-95cc-1a46c2aa59f3', 'legiscan-1291803', 74, 20, 75, 19),
  ('61ff0bb1-319d-480d-8935-598fef96aacc', 'legiscan-1291803', 74, 20, 75, 19),
  ('c83c8f15-111e-4b7b-a25d-1ea8250d2b7e', 'legiscan-1291803', 74, 20, 75, 19),
  ('244eb656-700d-48b9-ae2f-10268014fb7f', 'legiscan-1291803', 74, 20, 75, 19),
  ('cd523b8d-7050-41b6-89b8-7bd4a2527998', 'legiscan-1291803', 74, 20, 75, 19),
  ('9d897a91-aeb1-4f60-bab0-3378689ae150', 'legiscan-1291803', 74, 20, 75, 19),
  ('ee8841d3-f32e-49fa-b9c3-afd1cab8b9fe', 'legiscan-1291803', 74, 20, 75, 19),
  ('b77a8fa9-4712-444d-9309-a2d6fd979237', 'legiscan-1291803', 74, 20, 75, 19),
  ('d5821caf-0bc7-446d-a69b-f8ded1eb56d1', 'legiscan-1291803', 74, 20, 75, 19),
  ('7b23eec3-dda3-49cd-a0a2-33941307499a', 'legiscan-1291803', 74, 20, 75, 19),
  ('81921393-67b3-4632-8cd4-6ab2638dace6', 'legiscan-1291803', 74, 20, 75, 19),
  ('441fa071-4ec0-4f1d-822f-b9f56f835977', 'legiscan-1291803', 74, 20, 75, 19),
  ('5b50a4bc-5ff7-4f72-ac0d-030a63553e6c', 'legiscan-1291803', 74, 20, 75, 19),
  ('87a93489-3d60-4f02-a250-54b5787a9076', 'legiscan-1291803', 74, 20, 75, 19),
  ('52d47d11-28a4-4519-bf89-7dac29c9cddc', 'legiscan-1291803', 74, 20, 75, 19),
  ('40704ce9-43ae-44af-848b-22eb4bf7f9b5', 'legiscan-1291803', 74, 20, 75, 19),
  ('9b864433-6cd9-44a7-bcd2-fabb997bc24c', 'legiscan-1291803', 74, 20, 75, 19),
  ('4f5e2a3c-657b-434b-9483-164b5e998dca', 'legiscan-1291803', 74, 20, 75, 19),
  ('92c55661-abb3-47cc-97b9-77f180bebd14', 'legiscan-1291803', 74, 20, 75, 19),
  ('1e965347-4cc7-4ba0-9677-e9fe269500f0', 'legiscan-1291803', 74, 20, 75, 19),
  ('d1a2da85-83ee-4f11-9ad2-7e0191ce862d', 'legiscan-1291803', 74, 20, 75, 19),
  ('8d07d768-7701-4efe-b804-a391a7e0f4a5', 'legiscan-1291803', 74, 20, 75, 19),
  ('c09ffe11-6860-44e7-ad21-bf2df3e92ad2', 'legiscan-1291803', 74, 20, 75, 19),
  ('46e53b9b-928b-4dba-b0f8-d1b022253623', 'legiscan-1291803', 74, 20, 75, 19),
  ('83d5e78f-9cdb-48f8-8983-732287b31586', 'legiscan-1291803', 74, 20, 75, 19),
  ('47ec28c9-dbb4-43bb-a689-74f9cd156e76', 'legiscan-1291803', 74, 20, 75, 19),
  ('cee1c306-52e0-4f99-bd9f-861fc5ff3a97', 'legiscan-1291803', 74, 20, 75, 19),
  ('f36accec-6205-4ee4-97e2-0720ae1b77cf', 'legiscan-1291803', 74, 20, 75, 19),
  ('f59ead14-8953-442e-a31f-c625bad0cdf1', 'legiscan-1291803', 74, 20, 75, 19),
  ('4cefe0a3-763e-4b63-935c-9035d73794a3', 'legiscan-1291803', 74, 20, 75, 19),
  ('201d14bc-e2da-49e2-a356-f7647bf80921', 'legiscan-1291803', 74, 20, 75, 19),
  ('4ae71f8e-b478-4848-baa0-b0424739efd4', 'legiscan-1291803', 74, 20, 75, 19),
  ('d1e138f5-eedf-4074-b074-a62238960d6e', 'legiscan-1291803', 74, 20, 75, 19),
  ('458fd726-15e2-4836-9c13-e6318e98761e', 'legiscan-1291803', 74, 20, 75, 19),
  ('66ab6815-3374-4a75-9f77-9432c149d960', 'legiscan-1291803', 74, 20, 75, 19),
  ('87141b02-62eb-4ad7-b821-5b77b9388730', 'legiscan-1291803', 74, 20, 75, 19),
  ('3884d8a7-46e7-4bd8-8b4e-782e6f5de0f9', 'legiscan-1291803', 74, 20, 75, 19),
  ('8ea5d48e-30cc-4364-9208-a213e44690fa', 'legiscan-1291803', 74, 20, 75, 19),
  ('69f57082-3909-43c1-a123-eedeeffac02a', 'legiscan-1291803', 74, 20, 75, 19),
  ('e9c47e3d-f1f0-4ad6-adf9-0caa2047d791', 'legiscan-1291803', 74, 20, 75, 19),
  ('966569d5-4f6c-40dc-9aa3-593350c93eb4', 'legiscan-1291803', 74, 20, 75, 19),
  ('6651e098-ae47-4d05-91c6-770c7d12f889', 'legiscan-1291803', 74, 20, 75, 19),
  ('1e37b619-f238-46c1-9371-419061426983', 'legiscan-1308470', 26, 0, 27, 0),
  ('8ce522fa-f508-4ecb-9aad-4c0de6e5b3de', 'legiscan-1308470', 26, 0, 27, 0),
  ('d9f17dc9-0147-42ea-87b9-2f098ae49d34', 'legiscan-1308470', 26, 0, 27, 0),
  ('2f060b71-cdf9-4555-b8ff-883d7c95529d', 'legiscan-1308470', 26, 0, 27, 0),
  ('b16897d9-e1a2-466f-8422-58566eb8a5c9', 'legiscan-1308470', 26, 0, 27, 0),
  ('3caa3b1c-6d8e-49d6-9dc8-19906a5c0657', 'legiscan-1308470', 26, 0, 27, 0),
  ('20064e94-f8ef-470d-8b30-a1396d139c33', 'legiscan-1308470', 26, 0, 27, 0),
  ('3bfded49-10c9-4661-9080-94c20df95a0d', 'legiscan-1308470', 26, 0, 27, 0),
  ('a695fbdc-3bc2-49de-9bcd-5787f2fa1e59', 'legiscan-1308470', 26, 0, 27, 0),
  ('a7d368fb-2de6-4d04-ac85-b7bf782673d2', 'legiscan-1308470', 26, 0, 27, 0),
  ('9d3a17c0-6928-4e00-8c78-3879638acd8a', 'legiscan-1308470', 26, 0, 27, 0),
  ('88b7e9de-35eb-4218-8891-df0446223384', 'legiscan-1308470', 26, 0, 27, 0),
  ('260850e2-da99-4a54-ae74-1391dcfff653', 'legiscan-1308470', 26, 0, 27, 0),
  ('dca847f8-82b3-428a-8cb9-261bae7c5ca3', 'legiscan-1308470', 26, 0, 27, 0),
  ('84b86c43-b838-479f-9b38-f9740cbccb0c', 'legiscan-1308470', 26, 0, 27, 0),
  ('818e5e09-6bfd-4e18-a916-b973788ba483', 'legiscan-1308470', 26, 0, 27, 0),
  ('84265326-f1ca-4efd-a9ee-99d634914a32', 'legiscan-1308470', 26, 0, 27, 0),
  ('ad7a7f76-7763-4531-9561-8f8c8740a6b3', 'legiscan-1308470', 26, 0, 27, 0),
  ('79449456-39dd-4f41-a7b1-76da09937bb1', 'legiscan-1308470', 26, 0, 27, 0),
  ('c316b5d1-a7c5-437b-b165-36db7735467b', 'legiscan-1308470', 26, 0, 27, 0),
  ('0027f5af-2c9b-4cb3-81f6-5139959b2c12', 'legiscan-1308470', 26, 0, 27, 0),
  ('71dbf13e-796b-4c80-871a-0e91c04d860b', 'legiscan-1308470', 26, 0, 27, 0),
  ('85ffb4bc-6290-4db7-84d2-587452322b0f', 'legiscan-1308470', 26, 0, 27, 0),
  ('acbbd6c0-7024-4e13-9a32-9952f948349d', 'legiscan-1308470', 26, 0, 27, 0),
  ('654b1a82-ad10-468f-b25c-1dec8ccd640f', 'legiscan-1308470', 26, 0, 27, 0),
  ('ec36e89c-c5ac-4d51-b24a-2fe2684f3d20', 'legiscan-1434708', 26, 0, 25, 2),
  ('f4a10c54-c3a6-46f8-ac7f-b16e66456126', 'legiscan-1434708', 26, 0, 25, 2),
  ('19c7eaa4-fd5b-414f-abcd-01a890fa6ab4', 'legiscan-1434708', 26, 0, 25, 2),
  ('9b8e17ce-01b6-4126-bc60-959a8ce5aee7', 'legiscan-1434708', 26, 0, 25, 2),
  ('541455c1-d29a-454f-8215-4152f2ca7559', 'legiscan-1434708', 26, 0, 25, 2),
  ('75a72450-7da6-4fe7-8f78-e4919e0eb87e', 'legiscan-1434708', 26, 0, 25, 2),
  ('5c17f8f7-4408-47d9-81bd-847523dd2b9f', 'legiscan-1434708', 26, 0, 25, 2),
  ('c87263bd-5217-4fb3-b4d7-a5fffd1e9a3c', 'legiscan-1434708', 26, 0, 25, 2),
  ('86172a4e-13d2-4dcd-b254-ca2abad5760f', 'legiscan-1434708', 26, 0, 25, 2),
  ('7bce1c6e-4558-4cbb-86bc-9e0569054365', 'legiscan-1434708', 26, 0, 25, 2),
  ('e57dbf75-6e11-47f7-9fd9-672da1fe14bd', 'legiscan-1434708', 26, 0, 25, 2),
  ('6f7686cb-dc03-4a3f-bcec-6a159db8944f', 'legiscan-1434708', 26, 0, 25, 2),
  ('730cb008-7b6c-463b-a8c3-8287d4642337', 'legiscan-1434708', 26, 0, 25, 2),
  ('3cc51719-d21d-43b5-b012-d24f0a644e00', 'legiscan-1434708', 26, 0, 25, 2),
  ('47c85237-7328-427f-80d2-ddaad4434222', 'legiscan-1434708', 26, 0, 25, 2),
  ('8391c917-69d0-4c52-bdc2-c77213c13f0f', 'legiscan-1434708', 26, 0, 25, 2),
  ('0ab3f16c-9b32-44a1-a254-63edbd27beeb', 'legiscan-1434708', 26, 0, 25, 2),
  ('ca76a054-d00d-4c8c-824b-30a1252f91e3', 'legiscan-1434708', 26, 0, 25, 2),
  ('838677ef-f7c5-4da7-b7b4-902cf3ed6258', 'legiscan-1434708', 26, 0, 25, 2),
  ('071236fb-5374-4c30-ae90-e0486bd0c661', 'legiscan-1434708', 26, 0, 25, 2),
  ('fb192f24-c89b-4e8b-aec5-fd81982d2091', 'legiscan-1434708', 26, 0, 25, 2),
  ('356373b6-1233-4a04-914b-dca25a7c42e5', 'legiscan-1434708', 26, 0, 25, 2),
  ('3ee05ef9-8e33-4425-8cb3-ebf5237ae233', 'legiscan-1434708', 26, 0, 25, 2);

DO $$
DECLARE v_bad text; v_old int; v_new int;
BEGIN
  SELECT string_agg(x.vote_id || ': ' || coalesce(v.external_vote_id || ' ' || v.source, 'missing'), '; ')
    INTO v_bad
    FROM (SELECT vote_id, rc FROM ca0699_pos UNION ALL SELECT vote_id, rc FROM ca0699_tally) x
    LEFT JOIN essentials.legislative_votes v ON v.id = x.vote_id
   WHERE v.id IS NULL OR v.session_id <> '75cfb133-0658-48b8-bde7-0e47b2ed4f0d' OR v.source <> 'legiscan'
      OR v.external_vote_id <> x.rc OR v.roll_call_id IS NOT NULL OR v.confirmed_from IS NOT NULL OR v.worked_out IS TRUE;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0699 PRE: row is not as expected: %', v_bad; END IF;
  SELECT count(*) FILTER (WHERE v.position = p.old_pos), count(*) FILTER (WHERE v.position = p.new_pos)
    INTO v_old, v_new FROM ca0699_pos p JOIN essentials.legislative_votes v ON v.id = p.vote_id;
  IF NOT (v_old = 7 OR v_new = 7) THEN RAISE EXCEPTION 'CA_0699 PRE: % of 7 rows hold the old position, % the new one', v_old, v_new; END IF;
  SELECT count(*) FILTER (WHERE v.yea_count = t.old_yea AND v.nay_count = t.old_nay), count(*) FILTER (WHERE v.yea_count = t.new_yea AND v.nay_count = t.new_nay)
    INTO v_old, v_new FROM ca0699_tally t JOIN essentials.legislative_votes v ON v.id = t.vote_id;
  IF NOT (v_old = 236 OR v_new = 236) THEN RAISE EXCEPTION 'CA_0699 PRE: % of 236 rows hold the old tally, % the new one', v_old, v_new; END IF;
END $$;

UPDATE essentials.legislative_votes v SET position = p.new_pos
  FROM ca0699_pos p WHERE v.id = p.vote_id AND v.position = p.old_pos;

UPDATE essentials.legislative_votes v SET yea_count = t.new_yea, nay_count = t.new_nay
  FROM ca0699_tally t WHERE v.id = t.vote_id AND v.yea_count = t.old_yea AND v.nay_count = t.old_nay;

DO $$
DECLARE v_p int; v_t int;
BEGIN
  SELECT count(*) INTO v_p FROM ca0699_pos p JOIN essentials.legislative_votes v ON v.id = p.vote_id WHERE v.position = p.new_pos;
  SELECT count(*) INTO v_t FROM ca0699_tally t JOIN essentials.legislative_votes v ON v.id = t.vote_id
   WHERE v.yea_count = t.new_yea AND v.nay_count = t.new_nay;
  IF v_p <> 7 OR v_t <> 236 THEN RAISE EXCEPTION 'CA_0699 POST: % of 7 positions, % of 236 tallies hold the record', v_p, v_t; END IF;
  RAISE NOTICE 'CA_0699 OK: TN 113 — 7 LegiScan member votes and 5 roll-call tallies (236 rows) set from the capitol.tn.gov bill pages';
END $$;

COMMIT;
