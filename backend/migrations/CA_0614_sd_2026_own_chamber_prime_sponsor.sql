-- CA_0614_sd_2026_own_chamber_prime_sponsor.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08.
--
-- =============================================================================
-- CA_0614: SD 2026 (LegiScan session 2231; LegiScan only, on the weekly feed) — 137 bills' sponsor set to the
--          bill's own-chamber prime sponsor; the other chamber's prime kept as a cosponsor
-- =============================================================================
-- WHY: bill-history task 82 (follow-up of task 70). South Dakota names a prime sponsor in each chamber on many bills.
-- LegiScan stores whichever prime's surname comes first in the alphabet as sponsor (task 70: 226 of 227 such 2025
-- bills, 242 of 243 in 2026), so about half of those bills carry the OTHER chamber's prime. Our rule since task 39
-- (PR #1979, 2017s–2024): the sponsor is the record's own-chamber prime; the other prime is a cosponsor.
--
-- EVIDENCE: the legislature's own bill data (sdlegislature.gov/api/Bills/<BillId>, BillSponsor: MemberType H/S,
-- SponsorType P/C), read 2026-12-08 by task 70's reader (one request a second), saved in
-- .planning/research/bill-history/night-checks/70/record-2026.json; a live re-read of 8 sampled bills (task 82) found
-- every one unchanged (.planning/research/bill-history/82/recheck.out). Plan: .planning/research/bill-history/82/plan.py
-- (task 70's matcher, surname + first initial). A row is planned only when the stored sponsor is the record's prime of
-- the other chamber, the bill has exactly one own-chamber prime, and exactly one person we hold matches it: on the
-- bill's stored cosponsor list (LegiScan names the other primes as cosponsors), or, for 5 bills whose own prime is Sue Peterson (no LegiScan id), the one SD senator we hold by that name.
-- Every new sponsor holds an SD seat in the bill's chamber and every old sponsor in the other (essentials.office_terms).
-- Bills by chamber: House 70, Senate 67.
--
-- OLD VALUES (read 2026-12-08, .planning/research/bill-history/82/db-before.json): for each row of ca_0614_fix below,
--   legislative_bills.sponsor_id = old_sponsor (named in the row's comment), and the cosponsor link
--   legislative_bill_cosponsors.id = drop_link (bill_id, new_sponsor) existed; 5 rows have no such link (drop_link NULL).
--   No cosponsor link (bill_id, old_sponsor) existed. No other column changes.
-- ROLLBACK (every row also in .planning/research/bill-history/82/rollback-SD-2026-own-chamber.jsonl): set sponsor_id
--   back to old_sponsor; delete the cosponsor links whose id is add_link; re-insert each drop_link as
--   (id = drop_link, bill_id, politician_id = new_sponsor).
--
-- WHAT THIS DOES, per row, by primary key: sponsor_id old -> new; deletes the cosponsor link of the new sponsor
-- (a bill never lists its sponsor as a cosponsor, billHistoryWrite.ts since #1979); inserts the old sponsor as a
-- cosponsor (id = add_link, fixed so the rollback is exact).
-- LASTS: the weekly LegiScan import writes a sponsor and cosponsors only when it CREATES a bill (importer.ts importBills;
-- a stored bill gets status, subjects, summary fills and votes only), and the disk loader refuses a session the weekly
-- job owns. Task 82's control: a replay of the weekly refresh of SD 2026 wrote no sponsor or cosponsor of a stored bill
-- (the same replay with the bills hidden as new would set all 137 planned 2026 bills back). legiscan-member-fill no longer
-- lists a bill's sponsor as its cosponsor (this PR). An Open States merge never changes a LegiScan sponsor.
-- IDEMPOTENT: a re-run finds every row already changed; the pre-check accepts old or new.

BEGIN;

CREATE TEMP TABLE ca_0614_fix (bill_id uuid PRIMARY KEY, number text NOT NULL, old_sponsor uuid NOT NULL, new_sponsor uuid NOT NULL,
  drop_link uuid, add_link uuid NOT NULL UNIQUE) ON COMMIT DROP;
INSERT INTO ca_0614_fix (bill_id, number, old_sponsor, new_sponsor, drop_link, add_link) VALUES
  ('1938678e-8f8c-482c-8534-1863216be5e8', 'HB1005', '2027f9ec-fdeb-4b7f-a1d4-31b596c0a81d', '43eb752a-102c-4be2-a4c6-ed63d0505cec', 'f4f626d2-bc1a-4aeb-aca3-8052fd11a235', '32ac0ba9-f6d8-5d75-82e9-180739a50b92'),  -- old Casey Crabtree -> new Kent Roe
  ('6e164e1f-df9f-4b16-be65-d1ed5c0117e6', 'HB1006', '6621b866-c78f-4d9f-bed5-68cced246bcf', '003ecd80-7d79-4f73-8e47-29a506f7a407', '8ba0f326-4b96-4ec7-80d9-909cfd30c4b6', 'a70859c6-f8b6-51ee-85fb-d8f7dbbaad76'),  -- old Tamara R. Grove -> new Will Mortenson
  ('36db8227-31a8-4d9a-b08b-1705787a8efa', 'HB1008', '9c757796-c722-418f-a0dc-f0e1eac74fee', '23bd785c-f2f8-4df4-8045-71420a34ad67', 'e9ce4ef0-ccd6-4378-b802-8fc100a21ec0', '9183fa52-643d-5b0a-93f3-69a7d7b7930a'),  -- old Lauren Nelson -> new Kathy Rice
  ('e9dff112-26d7-4a5c-a9fe-271d6e5faae0', 'HB1034', '9c63a1c3-fdb6-4c6d-b085-66dfa3d32873', '770743ba-b029-439a-9dc4-0cad030003a6', '49762972-c17a-4f07-9bee-cf56b07a1526', 'b4f9e754-a8b7-5d18-b2d5-e598da8cfee7'),  -- old Randy Deibert -> new Mike Weisgram
  ('49f7f22b-4b79-40c3-aaf1-972f5041c468', 'HB1035', 'e80c2c4a-3f78-4cdd-901f-58abe4bf7fda', '770743ba-b029-439a-9dc4-0cad030003a6', 'f618be4f-388d-4e5b-b68c-e17f0cbd0390', 'cff4a561-ddb5-5f79-abb0-215aadd32ed2'),  -- old Kyle Schoenfish -> new Mike Weisgram
  ('9d77308b-b529-4111-8622-353d0460fd85', 'HB1056', '5e84e518-91b9-41de-ae3b-370c1799462a', '9fda0982-9faa-42fc-971b-6bd44ddab894', '381a93a3-f738-46bc-a78b-28cd6c207daf', '2d452591-bb8d-54e9-bc1d-5a72ae7e9550'),  -- old Sydney Davis -> new Taylor Rehfeldt
  ('a0cf9ea2-cb3a-47ae-bb7f-a5e5d917f9da', 'HB1058', '3e7cce6f-c393-4d3b-be27-f13e079fa502', '770743ba-b029-439a-9dc4-0cad030003a6', '0a319723-11ce-483e-97ff-8748b8c3c5fd', '06607768-d184-539d-92fe-b5069e7308d4'),  -- old Paul R. Miskimins -> new Mike Weisgram
  ('31f47d8c-ec7b-4cbb-8e66-2abbdede51fc', 'HB1060', '9c63a1c3-fdb6-4c6d-b085-66dfa3d32873', '55b13d36-8c75-46d8-88f7-930f8542d305', 'c2ac2dd0-d262-47e9-9104-e60a9603433e', 'b3b1cd30-f169-559f-aece-3cfc1a4c0fa3'),  -- old Randy Deibert -> new Scott Moore
  ('4ad06a68-7363-464b-9346-30cd23e8353c', 'HB1062', 'cc12ccca-92ba-4428-affe-6c87cdd9b16a', 'a90e0e88-5914-457e-8a13-129edec2ee0d', '1aa371fb-8b54-4d5f-b808-0eebd8302115', '60a36f26-ffd9-539a-8386-229313df43d5'),  -- old Helene Duhamel -> new David Kull
  ('04ef3cdf-9ee4-4f35-b1b8-55aefb81ea4d', 'HB1063', '4562b7d7-32df-49a9-b038-e606c881a645', '681707fe-8745-42c6-9ee4-5b70bff02061', 'ed1476b0-ad40-4bf5-affa-117adfffddab', 'bfbb0b77-7f84-536d-88a7-b799bff0e2e7'),  -- old Amber Hulse -> new Tesa Schwans
  ('233ec9bf-7850-4aa8-a28b-b66a33e04321', 'HB1064', 'bfaca94d-1566-46c4-b672-44f815a82142', '39a2ddba-3f0f-4a0f-bf6b-3e1108b7a976', 'fb50f776-9cc1-4497-addc-fbdb8926d6fc', 'cd7ef910-0610-5bfe-a6de-140fd03363b6'),  -- old Mark Lapka -> new John Shubeck
  ('d5484b1b-ffa7-4b9b-aeb4-b3d17eff669f', 'HB1072', '20d569c0-435f-4f24-b22a-f0479f863605', '770743ba-b029-439a-9dc4-0cad030003a6', 'dad6df29-4e5a-4dd8-81ce-746bd17623b2', '701c65ad-3c01-545c-a19e-15e1cfb904c2'),  -- old Tim S. Reed -> new Mike Weisgram
  ('c93dac91-6f03-43c4-a129-eda108a6986f', 'HB1073', '2027f9ec-fdeb-4b7f-a1d4-31b596c0a81d', 'e5f6b71d-1a5d-4a54-af9c-baf90b0bbcb8', '46ce1741-f0b4-469d-bbaa-d087a3865054', '291eb9af-c56d-5961-9894-006706773c15'),  -- old Casey Crabtree -> new Mellissa Heermann
  ('04c35816-e561-4ec8-b754-66b145a55610', 'HB1074', '9c757796-c722-418f-a0dc-f0e1eac74fee', '7c5e90ca-bd95-4d2e-a2da-e31d5a5c1f67', 'dfa6bbc4-2e49-422a-a957-c32f9ffb6a61', '86747e9f-908d-5966-a880-6a90702be9bf'),  -- old Lauren Nelson -> new Al Novstrup
  ('4c233e7c-bd37-42e2-ab42-596b4670b791', 'HB1075', '9c757796-c722-418f-a0dc-f0e1eac74fee', '7c5e90ca-bd95-4d2e-a2da-e31d5a5c1f67', '361136a9-78c1-4f20-9cd4-32aa89a2f596', 'a94c7b26-1d82-5eac-a8d9-ace7518f2125'),  -- old Lauren Nelson -> new Al Novstrup
  ('5f633da5-eaac-4a8a-a9a1-7fbcf150bc02', 'HB1078', '9c757796-c722-418f-a0dc-f0e1eac74fee', '2a9a6091-c497-47f1-bb05-5340749085af', '7dd2c2ac-7ae9-4fb5-a200-4fc8d04216c7', '678ac1f4-6bfe-5447-b3f5-93faeaaca583'),  -- old Lauren Nelson -> new Kaley Nolz
  ('46f53790-14f0-4945-9039-0f7c7a4e4785', 'HB1082', 'fc4ae9e6-70ce-4f5c-b061-f0a49b401a6e', '2112cab0-4ef4-47b1-bfae-27260e001619', 'c5196e43-d3e5-4e10-8d12-12eeb8096d10', '2f41755e-b253-58b5-bba9-5dd1b439415b'),  -- old Brandon Wipf -> new Kadyn Wittman
  ('bd52129b-dc2f-45e2-bd4b-72ac7fe65593', 'HB1089', '9c63a1c3-fdb6-4c6d-b085-66dfa3d32873', '79c9c9f5-8689-4dd4-9394-107bffd22445', 'f155ef21-ffe1-4a34-bae0-64395a2529f9', '882e6f3d-1014-563a-9674-971f9bdec14d'),  -- old Randy Deibert -> new Mary J. Fitzgerald
  ('5101f0fc-dcad-46c0-b623-858f0bc3fc52', 'HB1093', 'e08d2bf2-a03e-406d-9d36-223d296fe020', '770743ba-b029-439a-9dc4-0cad030003a6', 'c5d97053-0e4d-4b0d-8179-67a21f4aeb6b', '9a54a408-8a5c-570b-9d73-31eedd332a15'),  -- old Jim Mehlhaff -> new Mike Weisgram
  ('1882de55-1617-41da-8235-3a23fa400f4f', 'HB1095', '4562b7d7-32df-49a9-b038-e606c881a645', '5432c021-1820-47f8-9a05-beb82d1351bf', '5d69b68f-b87f-4387-aebe-e6d8ddbfcad9', '85659f3d-2fc0-59e8-b9ea-3f5b6a1004c3'),  -- old Amber Hulse -> new Rebecca Reimer
  ('6ad3b1d1-c68c-4811-9d5f-918e22325545', 'HB1099', '19103966-3827-4234-8cb4-afdacb4569e7', '9fda0982-9faa-42fc-971b-6bd44ddab894', '27a771c6-2654-467d-b17c-56a8442d1cca', 'ad96d2cb-3eae-56fa-a2cf-07548caa8744'),  -- old Tom Pischke -> new Taylor Rehfeldt
  ('bc7d67a6-d306-4ef5-a5c6-6681ff7c5149', 'HB1101', '5e84e518-91b9-41de-ae3b-370c1799462a', '286085dd-ac85-4b22-bbb5-3fd23eeb3645', '97b71fb2-cc28-4c1c-9d60-ea2f1529cada', '40f3dd5d-75a3-531e-aa8b-1e5f11e6f40c'),  -- old Sydney Davis -> new Nicole Uhre-Balk
  ('097bef50-4300-4317-948f-2984b8f4dd09', 'HB1113', '2027f9ec-fdeb-4b7f-a1d4-31b596c0a81d', '770743ba-b029-439a-9dc4-0cad030003a6', 'df61d8b3-7ebd-4156-9f0e-04f9715d2025', '7b1c15a8-39c6-5471-9fc1-a2c867cbda3f'),  -- old Casey Crabtree -> new Mike Weisgram
  ('cf0fe5b1-972e-4815-a208-e478f287b9f1', 'HB1116', '19103966-3827-4234-8cb4-afdacb4569e7', '39a2ddba-3f0f-4a0f-bf6b-3e1108b7a976', '4003d844-fd23-44e0-a731-18ad3093a013', '263a76c0-9ba9-5ff3-8bbf-0925ae9e5fa5'),  -- old Tom Pischke -> new John Shubeck
  ('7b67f077-e83c-4f2f-af93-2e65a232a3c4', 'HB1119', '2027f9ec-fdeb-4b7f-a1d4-31b596c0a81d', 'f9963ac0-d88a-4cd1-9f5e-d092a31ddeb9', 'd133508b-c4bf-4c86-853c-f620d16eaad6', '8c9f5f74-c7e1-5176-b9aa-84dd707f8b93'),  -- old Casey Crabtree -> new Tim Walburg
  ('0dc03182-976b-481b-85d3-825353d12344', 'HB1120', 'cc12ccca-92ba-4428-affe-6c87cdd9b16a', 'f9963ac0-d88a-4cd1-9f5e-d092a31ddeb9', 'cf31b3a6-3ae5-46e0-99bf-29a105859c11', 'fb89aabe-9744-5739-ba7b-39dc43a81aaf'),  -- old Helene Duhamel -> new Tim Walburg
  ('0a4d0eff-bfcd-4346-ac2f-744aaae5e456', 'HB1125', '6979c638-2800-48f4-9263-dd6f04726842', '0ecc467e-0207-4b66-ba70-4276e276553c', '9a27a8e1-0276-4eb0-b368-44281265ef37', '56839bd5-a29f-5892-8577-dbf99b1de4b7'),  -- old Taffy Howard -> new Terri Jorgenson
  ('42568d3a-f4af-4e11-8d28-05499b1e53a8', 'HB1127', '6621b866-c78f-4d9f-bed5-68cced246bcf', 'f05f4a91-c897-4a55-8fce-664b2a5bea4a', '3130b6e9-db3d-4fb6-9baf-38f2d99b647d', '43534849-63cd-5a4b-8968-997570bc9851'),  -- old Tamara R. Grove -> new Bethany Soye
  ('085acd33-839d-4c68-bfd4-0780ba67fdaa', 'HB1137', '9c63a1c3-fdb6-4c6d-b085-66dfa3d32873', '2bce9fe5-2b9f-45dc-8c3d-0571144876ae', '301fd471-e7db-46e5-aeb0-668986ec29b6', '00d2b7a6-f7da-5b01-9c62-df9cca35a696'),  -- old Randy Deibert -> new Chris Kassin
  ('307300fd-8bd7-4622-bc55-37afa68733f0', 'HB1140', '6621b866-c78f-4d9f-bed5-68cced246bcf', '9557fa4e-9922-4537-86a9-517e1f88f0ee', '9e9dd0a8-8e75-41c0-ba69-fe2dfb374d94', '81373d87-aca7-50a4-a08c-f4f2ff7c56a6'),  -- old Tamara R. Grove -> new John Hughes
  ('75c10e03-6a94-4840-b3a9-2118b9891ae1', 'HB1143', '5e84e518-91b9-41de-ae3b-370c1799462a', '9fda0982-9faa-42fc-971b-6bd44ddab894', '82934234-fde9-4231-81d5-34fa9077a3c8', '46998ec4-875e-5e4f-b845-7be48302c2e7'),  -- old Sydney Davis -> new Taylor Rehfeldt
  ('ab7c2120-e361-4197-b75e-d806fccabc00', 'HB1146', '5e84e518-91b9-41de-ae3b-370c1799462a', '9fda0982-9faa-42fc-971b-6bd44ddab894', '6385a8b5-dc78-4e4a-b71e-2a9e7885e89e', 'd030fb00-00dd-5126-a76b-198fbc79744b'),  -- old Sydney Davis -> new Taylor Rehfeldt
  ('772410e8-4352-4644-85d9-ded9ba0e439c', 'HB1147', '3e7cce6f-c393-4d3b-be27-f13e079fa502', '61265798-4416-46cf-8031-2677fa81c20b', '592b9d3e-debf-4a51-8cef-e1f903fab7bd', '1eb1c4e9-872b-51a9-90c4-3233e4e63c89'),  -- old Paul R. Miskimins -> new Erik Muckey
  ('9ad132a4-aa07-4b59-a3cc-4e228e639a25', 'HB1150', '15cf4d93-2a79-48be-b9d6-5f9545c3cb32', 'f9963ac0-d88a-4cd1-9f5e-d092a31ddeb9', '17cd56ba-74e6-49d8-9411-2ee2a331349a', '10c238da-bae9-5c16-9407-eca70b776a8f'),  -- old Stephanie Sauder -> new Tim Walburg
  ('b5ad03aa-3711-4ced-8c22-c413b91d03d6', 'HB1162', '6979c638-2800-48f4-9263-dd6f04726842', '3fad3b88-7e48-4cce-ae7c-8b79de50ee0f', '7a528ed0-bce7-4ba3-9733-8662998132b4', 'eca39cd9-1653-58b2-a1ac-1055eb4c19e9'),  -- old Taffy Howard -> new Jana Hunt
  ('d299c36b-f757-45d0-bfa1-35b1a4b051f0', 'HB1164', '4562b7d7-32df-49a9-b038-e606c881a645', '0ecc467e-0207-4b66-ba70-4276e276553c', '329b18ad-fcb3-4e7f-968b-1e0ddfcde6b9', '19028051-5ad4-5dc2-82d8-84ca0e4a8e76'),  -- old Amber Hulse -> new Terri Jorgenson
  ('81674482-9cf4-419e-8cbe-0f30ed6f850c', 'HB1165', '4562b7d7-32df-49a9-b038-e606c881a645', '681707fe-8745-42c6-9ee4-5b70bff02061', '459a43e9-b632-4571-9197-224075a4f421', '2978a04e-bdc3-54d4-b9a1-2ea022642c08'),  -- old Amber Hulse -> new Tesa Schwans
  ('972eba9e-47fe-4d3a-8bfe-badc96dc70ad', 'HB1173', 'e04535db-3dc2-4ae0-ae11-bafad642b2ee', '9557fa4e-9922-4537-86a9-517e1f88f0ee', '05cbe517-0bd5-48df-9560-9696ff9652c7', 'a240794a-880a-5894-b15c-811ff385cc66'),  -- old Joy A. Hohn -> new John Hughes
  ('a4a3f255-c442-4db8-ae21-3baabd0fd746', 'HB1180', 'b10d0b4c-93f6-4ea5-a7ca-00aab065a2b8', '003ecd80-7d79-4f73-8e47-29a506f7a407', '7aac8a9a-b763-4212-ba35-0b805fba6b82', '1f542850-245e-56b6-bcdb-c05532f8faee'),  -- old Steve Kolbeck -> new Will Mortenson
  ('9c2aa00a-b8df-4890-ba6c-0a4b600b9dc1', 'HB1182', '4fa51dc0-c787-4671-a13a-d90d48edbee8', '0ecc467e-0207-4b66-ba70-4276e276553c', '34034660-4520-49eb-ac8c-6386d95f6848', 'e223b59e-e28f-528a-81d6-87376981e61e'),  -- old John Carley -> new Terri Jorgenson
  ('86359a01-5afb-4e47-b628-50ce9102064a', 'HB1186', '6979c638-2800-48f4-9263-dd6f04726842', '0ecc467e-0207-4b66-ba70-4276e276553c', 'c25de882-10b0-4e0a-ae20-da5a66ab5b0f', '74e110ec-ca7e-5ef4-ab6f-caf2296abb6d'),  -- old Taffy Howard -> new Terri Jorgenson
  ('ff84a3cc-a1d0-4525-8985-366b1c51917d', 'HB1193', '4562b7d7-32df-49a9-b038-e606c881a645', '0f39be61-4c8b-4f8e-8898-a5af1a84e79a', 'cb0765a4-21f0-41e0-b140-e2096c1bc7d4', '110c2091-ab54-59f1-8b69-fe077e229d86'),  -- old Amber Hulse -> new Tony Randolph
  ('35870f62-7987-4ecb-9665-a774b2a8c89e', 'HB1199', '5e84e518-91b9-41de-ae3b-370c1799462a', '9fda0982-9faa-42fc-971b-6bd44ddab894', '4bc48690-51d4-451d-a859-a7b66f5b31f3', 'b0d035cd-ec86-576d-8125-e90d1f541294'),  -- old Sydney Davis -> new Taylor Rehfeldt
  ('ce41f491-837b-4238-a309-8940dd4f5e0d', 'HB1200', '20d569c0-435f-4f24-b22a-f0479f863605', '9fda0982-9faa-42fc-971b-6bd44ddab894', 'ac50d06d-7bf8-4c5f-814a-5f2aab80ceb8', '7c256062-d85e-59f4-b80f-457945126747'),  -- old Tim S. Reed -> new Taylor Rehfeldt
  ('cea16a0e-d21e-4d6d-a4d1-3b60415da86a', 'HB1212', '4fa51dc0-c787-4671-a13a-d90d48edbee8', '0f39be61-4c8b-4f8e-8898-a5af1a84e79a', '0fe06f09-eb67-4b7d-ba24-5effa3c4770a', '49194f5d-bbdd-51ec-ad3d-e9f00c6ab102'),  -- old John Carley -> new Tony Randolph
  ('79008399-6a7d-4cb2-8134-b72d5feb946a', 'HB1215', '386debb7-ed7f-4ca0-a695-5fdbfd3b7049', '003ecd80-7d79-4f73-8e47-29a506f7a407', 'b38b5b49-7cda-4be7-9c9f-590d2f533375', 'fa97ea44-46b6-5961-9ec2-8762a36328ce'),  -- old Chris Karr -> new Will Mortenson
  ('15f4ec30-793f-42c1-bdb1-969831116bc7', 'HB1219', '6621b866-c78f-4d9f-bed5-68cced246bcf', '61265798-4416-46cf-8031-2677fa81c20b', '74d175b2-8cdb-4308-af8b-8314ecef8196', 'bb66a8b3-1e9c-5a79-a483-142fc7c0602c'),  -- old Tamara R. Grove -> new Erik Muckey
  ('f10d30dc-7048-4115-8cd7-ac8754093ce3', 'HB1220', '5e84e518-91b9-41de-ae3b-370c1799462a', 'd7c1771b-9c9b-47b0-ad2f-9fd3c488b365', 'c37b5502-57d3-45ee-87ba-a5c5c1368a59', '09a7a66a-9f7c-5647-8a1e-bc03deab1e82'),  -- old Sydney Davis -> new Brian Mulder
  ('fa324955-26d9-436d-9cc3-62eaf413c8ff', 'HB1222', '6979c638-2800-48f4-9263-dd6f04726842', 'd2e6de1d-9319-46e5-a97e-333e94ccca15', 'b538c752-303a-4efd-8d9c-955119bc8ea5', 'c214dc2b-2031-558a-991b-b20d85bef282'),  -- old Taffy Howard -> new Karla J. Lems
  ('c5ea02c6-5957-4e06-b5eb-4c5b7ceecdd5', 'HB1224', '4562b7d7-32df-49a9-b038-e606c881a645', 'd2e6de1d-9319-46e5-a97e-333e94ccca15', '84378427-3ac1-4ad5-8fa3-dd6009a17953', '79fecb07-5019-5510-9d93-89f490fb3176'),  -- old Amber Hulse -> new Karla J. Lems
  ('4defd109-9f65-454c-a1da-22a5279f8b4d', 'HB1230', '6979c638-2800-48f4-9263-dd6f04726842', 'd2e6de1d-9319-46e5-a97e-333e94ccca15', '6f58d893-0c44-4939-8fe0-f829f04c20c7', '17f692e0-b670-5ace-995c-d39a35fdb2ec'),  -- old Taffy Howard -> new Karla J. Lems
  ('ee65a60c-1d03-4d9b-83d3-71b5341e265d', 'HB1257', '6621b866-c78f-4d9f-bed5-68cced246bcf', '63b5257d-b627-4316-acb8-5818c98f4bdc', '21b9d379-3989-4822-bfbb-e6614ffff340', 'f15c2bb3-b347-5f1a-8c5d-e0775396623c'),  -- old Tamara R. Grove -> new Leslie J. Heinemann
  ('203b0985-f5d6-4d45-bced-5b88113933a3', 'HB1264', 'bfaca94d-1566-46c4-b672-44f815a82142', 'c1d91b99-d727-4110-9792-c31f475d81e2', '3c32a19a-878c-421c-8229-ffd4ff7d498a', '326a8b6f-c4d3-5898-91fc-956ee250cf4a'),  -- old Mark Lapka -> new Marty Overweg
  ('026466db-975e-487e-be2f-481db3921c29', 'HB1265', '1325f88c-f1d1-40d5-acc6-4292d983a672', '62eee7ac-4406-46b4-9927-d5e92cb12027', '990ab5ec-c063-4b85-a6b6-4f9a00e665ad', 'd6d42747-690b-5d9a-b548-1314ec88cc23'),  -- old Kevin D. Jensen -> new Dylan C. Jordan
  ('79009ce9-14dd-44a7-9b6a-edaafca5faa0', 'HB1268', 'cc12ccca-92ba-4428-affe-6c87cdd9b16a', '018f9754-9550-4609-a488-7d52b4817f23', '49dc2f6c-5554-44aa-a8eb-9ba8c355a221', 'd270537d-957a-5bd0-8a65-3cb688b5d3ff'),  -- old Helene Duhamel -> new Tim Reisch
  ('b7311137-0fd1-4a7f-b0f2-7c65905e5ad6', 'HB1274', 'fe1e34c7-cbd0-48c6-9c97-07adf1783178', '9557fa4e-9922-4537-86a9-517e1f88f0ee', 'fa490c6a-4fbb-437b-899e-049ec7d72fdf', '1a46de3a-deff-5bb2-b1f7-dd8e1abd9eac'),  -- old Greg Blanc -> new John Hughes
  ('dbb7fbd5-2b40-4b88-a494-02fdf65d54ad', 'HB1276', '5e84e518-91b9-41de-ae3b-370c1799462a', '1babfc4d-bbd5-44f9-ac8f-48f256c66ae7', '1bc10286-391f-41a0-b449-25c622436dfa', '009a00a7-7769-599d-96d1-deda23eef6ac'),  -- old Sydney Davis -> new Erin Healy
  ('069883be-acee-4d41-a18d-eba4be3cd4cd', 'HB1279', '3e7cce6f-c393-4d3b-be27-f13e079fa502', '003ecd80-7d79-4f73-8e47-29a506f7a407', 'b292a76a-c035-421a-9bac-56fefa6f0677', '0e10adc5-4dbd-58ce-99a8-e761261a9959'),  -- old Paul R. Miskimins -> new Will Mortenson
  ('ed547a17-571b-4fc0-8ce3-d22c0eb95eaa', 'HB1280', '6979c638-2800-48f4-9263-dd6f04726842', '0ecc467e-0207-4b66-ba70-4276e276553c', 'fe437c67-cda6-4a4c-a064-79bb21ac8967', 'c96b0bcc-9b0f-5eef-8aee-dfa4eb27be3e'),  -- old Taffy Howard -> new Terri Jorgenson
  ('71c2533b-353c-4bf0-a0f2-2829f213a3d3', 'HB1286', '6979c638-2800-48f4-9263-dd6f04726842', 'c1d91b99-d727-4110-9792-c31f475d81e2', '8d465b37-2b7a-4c94-b051-39cc5f2f0728', 'fa17b3cf-d94b-5cd3-b1ad-c126e62dcbe7'),  -- old Taffy Howard -> new Marty Overweg
  ('704a0929-6295-4454-9bd8-de8a51c8de23', 'HB1287', '4fa51dc0-c787-4671-a13a-d90d48edbee8', '0ecc467e-0207-4b66-ba70-4276e276553c', '9b76f120-3537-4efc-abcf-330b0a5ff38b', '12cadd49-19f9-511d-ab41-43d1a648e253'),  -- old John Carley -> new Terri Jorgenson
  ('31885d48-c5c1-4f1d-af2e-da776eaa3b4d', 'HB1288', '4fa51dc0-c787-4671-a13a-d90d48edbee8', '0ecc467e-0207-4b66-ba70-4276e276553c', '26a83a1f-db25-4958-ba89-a6ec2011c348', '37d1a57c-f70c-5535-8f9f-24384f791bd8'),  -- old John Carley -> new Terri Jorgenson
  ('e5ae2336-6fa4-403b-9600-2ffa9de6d288', 'HB1292', '5e84e518-91b9-41de-ae3b-370c1799462a', 'e5f6b71d-1a5d-4a54-af9c-baf90b0bbcb8', '7a93b582-1543-41e5-8b90-36d0ee330b38', '35bb9862-d01a-58ca-8f7c-a09e652be04b'),  -- old Sydney Davis -> new Mellissa Heermann
  ('c9f8fc5b-c04e-49f0-9ed3-93c3e475d90b', 'HB1298', '9c63a1c3-fdb6-4c6d-b085-66dfa3d32873', 'ad8fc790-8a00-4ef8-bcd5-f6e707c89f2c', '4e203b5a-f627-4939-b8df-b8d60d4b4af5', '97532ca7-d280-566e-8145-19495ce944d0'),  -- old Randy Deibert -> new Matt Roby
  ('b050157b-91a8-46f8-b32b-ad07b71ac9bf', 'HB1299', '9c63a1c3-fdb6-4c6d-b085-66dfa3d32873', '286085dd-ac85-4b22-bbb5-3fd23eeb3645', '3cd6f08e-7ed2-46f6-ac6f-5fe96b03720c', '2e39cb88-bbab-5fe8-9e95-bae38ccd7007'),  -- old Randy Deibert -> new Nicole Uhre-Balk
  ('49f4a0f9-c0e1-45d4-93c5-4e9a88d28e30', 'HB1311', '9c63a1c3-fdb6-4c6d-b085-66dfa3d32873', '06b990f8-dc71-4ab6-bcab-fe407ecab565', '59952427-3460-4b1b-beed-6798b648c45f', 'b43ce75a-244f-5cf4-a5ed-a83ee2190013'),  -- old Randy Deibert -> new Drew Peterson
  ('591e63ca-b571-42a8-8505-40c17e28b8b0', 'HB1313', 'fe1e34c7-cbd0-48c6-9c97-07adf1783178', '027a721c-02ce-48ac-9bd6-32f72e16dbb0', '2edb2601-f44b-48a9-b0f3-d55404670116', 'becfbb3d-faa2-5f4c-a406-b9886c143769'),  -- old Greg Blanc -> new Tony Kayser
  ('86dccb4f-2be1-43d8-addf-7c1375eef2e3', 'HCR6002', '4562b7d7-32df-49a9-b038-e606c881a645', '405844d0-9473-4495-996b-cc5db475c617', '0199b24f-86f6-44f8-bbb5-87af8b8b8501', 'f38007df-77d4-51e1-b9db-fdfadb779c11'),  -- old Amber Hulse -> new Logan Manhart
  ('2b9c48a3-338f-48d0-857d-edd4dc2ddcaa', 'HCR6003', '20d569c0-435f-4f24-b22a-f0479f863605', '286085dd-ac85-4b22-bbb5-3fd23eeb3645', '28b982e4-0f83-4c19-899a-d66389e6149a', 'fa93ea9b-14b7-5214-a36d-9e1bed29d221'),  -- old Tim S. Reed -> new Nicole Uhre-Balk
  ('b7b694a7-6cb3-40d7-92c8-7c51b0fec601', 'HCR6012', '270e2fd2-45bf-4325-ab38-9c9343a89b9e', '2112cab0-4ef4-47b1-bfae-27260e001619', '6a40eb12-f634-4794-9b22-1ece572f15f5', '95a71135-641a-58f1-99be-c60278e94ba7'),  -- old Jamie Smith -> new Kadyn Wittman
  ('1a1ea282-2e83-4320-baa9-8603b7b81252', 'SB4', 'ad8fc790-8a00-4ef8-bcd5-f6e707c89f2c', '460b98e7-1199-4420-8805-f17a91479dd3', '09780373-4c2f-4f96-8d31-b13c13f4434c', 'b70ff4db-6a77-5c4d-8887-ece5931a41a2'),  -- old Matt Roby -> new Michael H. Rohl
  ('9f9e4dfd-05e3-4ce1-8a86-2f680643d854', 'SB5', '2bce9fe5-2b9f-45dc-8c3d-0571144876ae', '460b98e7-1199-4420-8805-f17a91479dd3', '27cda4e2-6960-4141-942f-4ead1b1248f9', '65cea566-dfe4-5d34-9d7a-48577a5472f8'),  -- old Chris Kassin -> new Michael H. Rohl
  ('96d84d58-8046-4ed2-8b34-cbddd42e017b', 'SB12', '2dfc4c6b-452b-48a5-bc92-cf1f29908e5b', '466d2321-f7b1-440c-8a79-a1db264a4051', 'c75e84a0-48ca-4e19-ad02-56f4cec4e3dd', 'ca7d9868-96b1-58e0-888b-495714c8ec12'),  -- old Tim Goodwin -> new Ernie Otten
  ('454466bc-a8df-4a43-a68b-7a4db86c3604', 'SB13', '79c9c9f5-8689-4dd4-9394-107bffd22445', '20d569c0-435f-4f24-b22a-f0479f863605', '84dfe6cf-6323-4086-9fd3-e5d6696c7383', '608b2da6-313e-50d9-b5f2-12097c746228'),  -- old Mary J. Fitzgerald -> new Tim S. Reed
  ('81e84911-bfd7-479a-a85f-2ecd10b0e3e1', 'SB15', '63b5257d-b627-4316-acb8-5818c98f4bdc', '386debb7-ed7f-4ca0-a695-5fdbfd3b7049', 'ae4a9b3f-4148-4cc8-a7c9-bb2d68b02e8a', '847a8351-c300-520c-935e-4607a7b1118c'),  -- old Leslie J. Heinemann -> new Chris Karr
  ('8da6fa38-1bac-4701-8e48-ae6a3e8844dc', 'SB36', '2dfc4c6b-452b-48a5-bc92-cf1f29908e5b', 'b10d0b4c-93f6-4ea5-a7ca-00aab065a2b8', '81f66da4-0b0b-4397-8f8b-4d7162b9d140', '63ab1384-167e-58b1-8921-0da59b584152'),  -- old Tim Goodwin -> new Steve Kolbeck
  ('1692fc98-abad-475b-b84d-7226b5dc21f4', 'SB56', '19d99ac3-ad49-4ad8-9659-ac4d0a28c725', '6979c638-2800-48f4-9263-dd6f04726842', '18927f65-a5c5-4d8f-b624-ddfe1e787713', '402de395-2848-5fe6-ac11-aae5c6b73ae5'),  -- old Jon Hansen -> new Taffy Howard
  ('90749c5b-8e93-427d-a732-a08bd7dfbedc', 'SB57', '19d99ac3-ad49-4ad8-9659-ac4d0a28c725', '6979c638-2800-48f4-9263-dd6f04726842', 'd03b68bf-ca17-40b5-896c-853ecdf59f74', '7d0645d5-3a95-5337-a0a5-b4d345004e75'),  -- old Jon Hansen -> new Taffy Howard
  ('85458cd4-5165-4420-bad0-24cf088003a4', 'SB80', '43eb752a-102c-4be2-a4c6-ed63d0505cec', '45dd32fc-49a2-4811-a331-1a07023adfc0', '76a7ce42-03e9-4108-8f18-4b1f0398ca24', 'fde3efe4-b0f2-5e17-a9d5-b4708904b2c7'),  -- old Kent Roe -> new Glen Vilhauer
  ('9936cc6a-4150-4d3c-883a-ac0925aa6d10', 'SB81', '2dfc4c6b-452b-48a5-bc92-cf1f29908e5b', '6979c638-2800-48f4-9263-dd6f04726842', '7a19c9eb-7e83-4cc0-89c5-554b288b7d86', 'c4e7b959-71b3-572f-924a-673f5f70e9ec'),  -- old Tim Goodwin -> new Taffy Howard
  ('1e399d30-0a61-420b-8d0c-142fabb60b26', 'SB83', '2dfc4c6b-452b-48a5-bc92-cf1f29908e5b', '6979c638-2800-48f4-9263-dd6f04726842', '1e2b18a5-c2cc-4f29-9bee-8de793325c0d', '1a0c816b-4793-54e3-8dc3-611dfbfaa8c9'),  -- old Tim Goodwin -> new Taffy Howard
  ('48faaefe-a3ce-4b47-ae95-2d437ffb7ecf', 'SB84', '63b5257d-b627-4316-acb8-5818c98f4bdc', 'cc98e1a9-f3b0-4fd3-a31d-9edebb9ba318', NULL, '7559f56f-8f57-5f16-92d0-a5e0c383144d'),  -- old Leslie J. Heinemann -> new Sue Peterson
  ('0c471960-2adf-4c23-b4e7-7a4499968e59', 'SB85', '9557fa4e-9922-4537-86a9-517e1f88f0ee', 'cc98e1a9-f3b0-4fd3-a31d-9edebb9ba318', NULL, '993b2121-8f39-5215-868a-6a96d2467769'),  -- old John Hughes -> new Sue Peterson
  ('e5a0d81b-7dbf-433f-8186-8e203d787f1a', 'SB87', 'e5f6b71d-1a5d-4a54-af9c-baf90b0bbcb8', '20d569c0-435f-4f24-b22a-f0479f863605', 'a437f74b-0386-409c-b623-4f037b9f9373', '60736bab-7440-5591-bb94-5b4af3b4dff5'),  -- old Mellissa Heermann -> new Tim S. Reed
  ('3503508e-2832-4fed-955f-ce2b8679510b', 'SB89', '56997ab9-f6ec-4f18-b2d2-1cbef66398e4', '20d569c0-435f-4f24-b22a-f0479f863605', 'e8e2e7b8-533c-44bd-aa9c-a333e2f46304', '601df937-d054-5428-820c-6f7d6889995d'),  -- old Eric Emery -> new Tim S. Reed
  ('0d83fb76-1943-421f-a6a7-42551689382a', 'SB90', '771cc3de-6bc2-480e-b892-6d439cdc5966', '9c757796-c722-418f-a0dc-f0e1eac74fee', '846c49d4-6592-4fd5-a3d4-5ee5335da06b', 'e9714475-ea3b-59a5-9311-c77016b2597b'),  -- old Josephine Garcia -> new Lauren Nelson
  ('82983282-00e4-4c91-8c1b-65dbb70b6ac6', 'SB91', 'dc950fc0-2665-4474-a8eb-c06504c8bc4f', '9c757796-c722-418f-a0dc-f0e1eac74fee', '60bc41c3-3ae6-4e0c-9014-6a4bf17625d4', '21901660-9be2-5b6f-84b2-d0b0e57776b8'),  -- old Julie Auch -> new Lauren Nelson
  ('94dcc573-945c-415b-87bb-08ff038a4140', 'SB92', 'dc950fc0-2665-4474-a8eb-c06504c8bc4f', '9c757796-c722-418f-a0dc-f0e1eac74fee', 'b661b15c-1334-40ce-8d2a-50e9205e4303', '2f000ccf-3170-53a1-98a8-7b19d6a9045a'),  -- old Julie Auch -> new Lauren Nelson
  ('9a4c1659-2545-4281-86c6-b8800c64be86', 'SB95', '771cc3de-6bc2-480e-b892-6d439cdc5966', '9c757796-c722-418f-a0dc-f0e1eac74fee', 'e7a8fd9e-6d86-4e5a-98ef-f2721028c091', 'bd0c171d-2e96-53bb-bdca-0c67fc8e8210'),  -- old Josephine Garcia -> new Lauren Nelson
  ('455b1a8d-d9b8-44bd-8cb0-40dab1e3b4a8', 'SB107', 'dc950fc0-2665-4474-a8eb-c06504c8bc4f', '9c757796-c722-418f-a0dc-f0e1eac74fee', '25e3e8ca-4e86-4409-9d4c-471622449faf', '2cb0dd22-b0bb-5a5e-99e1-164ab328d098'),  -- old Julie Auch -> new Lauren Nelson
  ('5711a30e-7ad6-484c-84ba-35fcee8b9da8', 'SB109', 'dc950fc0-2665-4474-a8eb-c06504c8bc4f', '6979c638-2800-48f4-9263-dd6f04726842', '122d50db-1a16-425d-b4d4-a762a59e4028', '0792ba21-828a-5c7f-91e7-8e097f145e2c'),  -- old Julie Auch -> new Taffy Howard
  ('40a51037-82bd-44b2-abe5-1b6e4d72d53e', 'SB110', '2dfc4c6b-452b-48a5-bc92-cf1f29908e5b', '460b98e7-1199-4420-8805-f17a91479dd3', 'bb694c8a-1635-47a4-be2e-011be359e022', '3a640dd2-20d7-5975-9952-710bb8fa40da'),  -- old Tim Goodwin -> new Michael H. Rohl
  ('e0ba822c-f4ad-4f10-bfef-29648b7052b6', 'SB112', 'dc950fc0-2665-4474-a8eb-c06504c8bc4f', '4fa51dc0-c787-4671-a13a-d90d48edbee8', '66af0845-8769-4485-9d07-a1a72a72ad7a', 'e49a9bd8-5d63-58cc-a077-8e01da20d84e'),  -- old Julie Auch -> new John Carley
  ('46925103-6423-42f2-8411-7680204e8a56', 'SB114', 'd2e6de1d-9319-46e5-a97e-333e94ccca15', '19103966-3827-4234-8cb4-afdacb4569e7', '855f7c2a-4894-42f1-a30f-b730e67200cf', 'bfc81890-8e74-5aaf-9f76-334a75e63188'),  -- old Karla J. Lems -> new Tom Pischke
  ('1a1b79ac-69ed-46c2-80d7-8252cb6511ce', 'SB115', '2dfc4c6b-452b-48a5-bc92-cf1f29908e5b', '19103966-3827-4234-8cb4-afdacb4569e7', '64c7f4de-a9a2-4fea-b454-1ad71d1943ad', '60a6aeed-b572-5884-b5d0-82d2e15ba05c'),  -- old Tim Goodwin -> new Tom Pischke
  ('9e9f04aa-3e7c-406e-8e9a-929db3cb7ec6', 'SB117', 'e5f6b71d-1a5d-4a54-af9c-baf90b0bbcb8', '20d569c0-435f-4f24-b22a-f0479f863605', '99df5ee6-8662-4cbb-b2c3-55c30653b3f6', 'ca9abfcf-2e26-5be6-b2e9-1eb08cdcba70'),  -- old Mellissa Heermann -> new Tim S. Reed
  ('8abdec6e-28e2-4ccf-a3a7-425923119ac3', 'SB121', '7c5e90ca-bd95-4d2e-a2da-e31d5a5c1f67', '65305604-d0ae-4cf9-8e6e-ad26d6982b28', '12cb7076-0a55-48ce-969c-ea2540603532', 'd76590c4-b104-5049-829f-6a00beaf7875'),  -- old Al Novstrup -> new Carl Perry
  ('475a13ee-650e-4007-bec9-2cea1143feb4', 'SB124', '5c7b92d4-5ac2-49e8-a192-84f85092c0ca', '328e4124-f3b6-45ae-ad40-e34271c666a0', 'bec1ab62-2311-48e7-a76e-3b7f8b2c10e8', '8ad2ff29-b223-5352-a243-3f34af41fc67'),  -- old John Sjaarda -> new Mykala Voita
  ('980ec690-d783-40ab-ba0d-126dc75b7a2d', 'SB131', '2dfc4c6b-452b-48a5-bc92-cf1f29908e5b', '3bd6b5be-33a9-4951-8472-2dcc6ed005ce', 'be3bf1bd-d779-4902-9209-17cd09ce6074', '302f347a-0a0f-5771-9174-282961de54a7'),  -- old Tim Goodwin -> new Larry P. Zikmund
  ('7ae8c5b2-a078-41f4-b434-4bc86cbe22f3', 'SB132', '4987fb3a-bbc3-4af1-b612-f5dc67ff617a', '3bd6b5be-33a9-4951-8472-2dcc6ed005ce', '28d1bbce-2e7c-4578-9bfe-8ded3d5ccc84', '5ff2de93-77fd-5dae-8071-e4c1411dae8c'),  -- old Keri K. Weems -> new Larry P. Zikmund
  ('0650fea9-18bb-4216-bef6-e53d288d1247', 'SB133', '7c5e90ca-bd95-4d2e-a2da-e31d5a5c1f67', 'cc98e1a9-f3b0-4fd3-a31d-9edebb9ba318', NULL, '090b64ab-f214-5e89-8350-42440c28f977'),  -- old Al Novstrup -> new Sue Peterson
  ('e88f5a0a-c434-4c52-86df-d94beada2900', 'SB135', '19d99ac3-ad49-4ad8-9659-ac4d0a28c725', '386debb7-ed7f-4ca0-a695-5fdbfd3b7049', '4f249704-38bc-4a26-9d7c-dc18a149afb6', 'e3ba51ca-0f96-5a12-99c5-76b85b16ed29'),  -- old Jon Hansen -> new Chris Karr
  ('8fdb17bd-9a01-423f-9dbb-7b561eda1e9b', 'SB138', '2dfc4c6b-452b-48a5-bc92-cf1f29908e5b', '4562b7d7-32df-49a9-b038-e606c881a645', '62073850-1e21-4bb2-8a94-98ff945f7788', 'f6ab2103-d31c-5d31-b3f4-98cd84c5f05e'),  -- old Tim Goodwin -> new Amber Hulse
  ('cc208942-c5d4-4c60-990e-e762a564e0cc', 'SB139', '0f39be61-4c8b-4f8e-8898-a5af1a84e79a', '270e2fd2-45bf-4325-ab38-9c9343a89b9e', '98f40860-7689-4265-be11-a0ca1c3551a4', '32b9986a-c8bd-5336-bda7-1c4e647b798d'),  -- old Tony Randolph -> new Jamie Smith
  ('2b80f6ef-207a-4040-b840-59d4c99d2072', 'SB142', '5c7b92d4-5ac2-49e8-a192-84f85092c0ca', '328e4124-f3b6-45ae-ad40-e34271c666a0', '3175c0b2-5a77-4ad4-a825-cf804dcdf9a7', 'e2a59434-2bc3-5c49-b089-b7cef44be12f'),  -- old John Sjaarda -> new Mykala Voita
  ('75a8a51b-bc65-4feb-9336-af7e35afedd8', 'SB148', '85e164a2-7744-4005-9282-456f3827df65', '20d569c0-435f-4f24-b22a-f0479f863605', 'd5edb591-3413-4671-bad7-3253e65eff02', 'b4d7e0f5-e654-5132-a304-4716f85138cc'),  -- old Spencer Gosch -> new Tim S. Reed
  ('0d891d21-3cd2-4be8-a7ce-c9abf37255cc', 'SB154', '2dfc4c6b-452b-48a5-bc92-cf1f29908e5b', '4562b7d7-32df-49a9-b038-e606c881a645', 'd620ffd7-9c5a-49e8-9878-d4bb6ca16e5f', '84c94ae2-f2f0-50a2-a69f-533e7f6adef4'),  -- old Tim Goodwin -> new Amber Hulse
  ('3d2b7cf4-8940-45be-8bd3-8a7cb2b17b22', 'SB156', '2dfc4c6b-452b-48a5-bc92-cf1f29908e5b', '6979c638-2800-48f4-9263-dd6f04726842', 'a29fd076-7836-47ca-9ac5-8530d1758c84', '67849b93-6135-58dd-bd5e-676096bc7c91'),  -- old Tim Goodwin -> new Taffy Howard
  ('da867d35-710f-463d-9724-3f0fd16ced33', 'SB158', '1254f42b-3ff8-4ebe-becd-4e8db17207b6', 'cc12ccca-92ba-4428-affe-6c87cdd9b16a', '01e98644-b7eb-464e-815e-60a97bd8ac58', '7364a82a-ae15-594a-af99-4aaf273a65d9'),  -- old Roger DeGroot -> new Helene Duhamel
  ('59abd3d4-37b9-474a-a036-dbe2230e644e', 'SB164', '2dfc4c6b-452b-48a5-bc92-cf1f29908e5b', '6979c638-2800-48f4-9263-dd6f04726842', 'c25f1f54-d2c7-4787-aaea-ea67e82fe35c', '09be32a6-74fb-57fa-8c35-e89cc748e73f'),  -- old Tim Goodwin -> new Taffy Howard
  ('e356c382-4393-4c3f-a6b9-b0432573a234', 'SB166', '76c1003d-23ee-45f3-bf1c-a3436f6e852f', '9c757796-c722-418f-a0dc-f0e1eac74fee', '275d8290-7f55-4d41-912d-eceb92b10f3c', '8af342a7-57b1-583b-b8cb-17884bb7acf5'),  -- old Heather Baxter -> new Lauren Nelson
  ('30741cf9-f9cd-4425-a4c4-d2be7910a730', 'SB167', '76c1003d-23ee-45f3-bf1c-a3436f6e852f', '9c757796-c722-418f-a0dc-f0e1eac74fee', '9bd9db6d-d27a-4163-9be8-7d4ae3511599', '2d6326df-fd63-51d6-96c5-7426c14788d3'),  -- old Heather Baxter -> new Lauren Nelson
  ('7f7e2aed-3cfd-4e6a-a257-b89a180cb7d6', 'SB171', '63b5257d-b627-4316-acb8-5818c98f4bdc', 'cc98e1a9-f3b0-4fd3-a31d-9edebb9ba318', NULL, 'a83eaf70-fd2a-5d73-bd4b-5bd4dbd2782e'),  -- old Leslie J. Heinemann -> new Sue Peterson
  ('282fbdde-4bec-42c3-a88a-92fe0b5ff99e', 'SB180', '2dfc4c6b-452b-48a5-bc92-cf1f29908e5b', '4562b7d7-32df-49a9-b038-e606c881a645', 'baeff340-c22c-488c-96aa-47f57ddc90c0', '8b915378-52f6-52ef-8ca0-8ce37542449e'),  -- old Tim Goodwin -> new Amber Hulse
  ('5d4cbb15-ee77-425a-80b7-1f436fddf711', 'SB183', '2dfc4c6b-452b-48a5-bc92-cf1f29908e5b', '4562b7d7-32df-49a9-b038-e606c881a645', '9bde96b8-a7c6-4d4a-9e73-41d455dc64e0', '0f4f2bee-1fd4-5c07-9790-daf07ad86b20'),  -- old Tim Goodwin -> new Amber Hulse
  ('87cf30f7-f9cb-4a3f-8347-b75f5c70823c', 'SB187', '76c1003d-23ee-45f3-bf1c-a3436f6e852f', '9c757796-c722-418f-a0dc-f0e1eac74fee', '6caf6ec4-0be9-4101-a6ed-8966ef140a6a', 'c784ec18-9e6e-5214-9c33-4940b6b1a0f2'),  -- old Heather Baxter -> new Lauren Nelson
  ('7b96bb87-c6c6-4981-9208-03b18a9eded4', 'SB189', '2dfc4c6b-452b-48a5-bc92-cf1f29908e5b', '6979c638-2800-48f4-9263-dd6f04726842', '61515806-c0d8-4511-9acd-09fc1082cdfb', 'efe6b5c2-b371-54ec-b63c-f4125a69b491'),  -- old Tim Goodwin -> new Taffy Howard
  ('b0ee9205-47c6-45b8-926b-e64106aa91df', 'SB190', '76c1003d-23ee-45f3-bf1c-a3436f6e852f', '6621b866-c78f-4d9f-bed5-68cced246bcf', '18587adf-e0f8-48c8-a436-09258540c5ab', 'efe34c84-2db5-58bf-ba90-390ad47fa4e5'),  -- old Heather Baxter -> new Tamara R. Grove
  ('e64f2b90-b6fe-414a-b150-eb8ef5362530', 'SB195', '19d99ac3-ad49-4ad8-9659-ac4d0a28c725', '386debb7-ed7f-4ca0-a695-5fdbfd3b7049', 'd2e2ad64-18f3-4d6d-bd0e-f3903e4e908b', 'd68afe48-e13a-52aa-8cd3-5c31822ac3bb'),  -- old Jon Hansen -> new Chris Karr
  ('35932973-7f38-46e9-b7bc-79da7fc492ea', 'SB205', '39a2ddba-3f0f-4a0f-bf6b-3e1108b7a976', '328e4124-f3b6-45ae-ad40-e34271c666a0', 'cfddafdb-1a8c-4182-8a3a-6c9469fd26d7', '0ec85f88-00f0-5eec-988f-e7ce41878a5a'),  -- old John Shubeck -> new Mykala Voita
  ('5c9f9f59-f68e-4d83-8a8e-d6dec69c1561', 'SB208', '2dfc4c6b-452b-48a5-bc92-cf1f29908e5b', '4562b7d7-32df-49a9-b038-e606c881a645', '5f43a998-0ee4-4581-8981-e271e67461a0', 'be1026e9-2c74-57c6-a43e-eb6f0b4f8260'),  -- old Tim Goodwin -> new Amber Hulse
  ('20daddae-c83a-4413-8382-b5b715569ddd', 'SB209', '2dfc4c6b-452b-48a5-bc92-cf1f29908e5b', '270e2fd2-45bf-4325-ab38-9c9343a89b9e', '5b323997-ed88-4400-8780-8a00142dcf77', '2f12a107-6a71-5523-ba60-99a39b1a97b7'),  -- old Tim Goodwin -> new Jamie Smith
  ('60ac0396-28fa-40ed-983a-c485c4e687df', 'SB214', '76c1003d-23ee-45f3-bf1c-a3436f6e852f', 'cc98e1a9-f3b0-4fd3-a31d-9edebb9ba318', NULL, '7da8d0c6-8a39-5926-ab85-138062b0214a'),  -- old Heather Baxter -> new Sue Peterson
  ('0ee6815f-4fa1-4703-aca5-a73e1767053e', 'SB219', '2dfc4c6b-452b-48a5-bc92-cf1f29908e5b', 'e04535db-3dc2-4ae0-ae11-bafad642b2ee', '401fa0a7-ad8e-49a6-aefe-98e72f15cf89', 'bdcf553e-2a6d-5a72-80ac-deca2ed74a16'),  -- old Tim Goodwin -> new Joy A. Hohn
  ('34b40ce8-c2c7-4f26-916e-4abf99dde3f2', 'SB243', '76c1003d-23ee-45f3-bf1c-a3436f6e852f', '4fa51dc0-c787-4671-a13a-d90d48edbee8', '28936d11-5696-4ab3-bbcc-5347953d30f9', '69096fc8-2faa-5e19-9dfa-218a712b1e70'),  -- old Heather Baxter -> new John Carley
  ('4135531e-556f-4e90-a679-4883545befbc', 'SC801', '5a97fda6-28f3-48f1-b69b-1739ff8ed841', '3bd6b5be-33a9-4951-8472-2dcc6ed005ce', 'b9a983e6-3c59-47b6-9f5d-a984aaf4d625', 'e251a6e8-5444-5cc1-958a-0bad6dd345f6'),  -- old Jessica Bahmuller -> new Larry P. Zikmund
  ('6d81390f-3c18-4a4b-9a12-3809154a7fc6', 'SC802', '5a97fda6-28f3-48f1-b69b-1739ff8ed841', 'e80c2c4a-3f78-4cdd-901f-58abe4bf7fda', '72909e46-297e-4c9c-9a49-5abb1fec0796', '797a89d1-61e6-5622-ba29-2a3b399dd289'),  -- old Jessica Bahmuller -> new Kyle Schoenfish
  ('048865d0-d7ba-42e3-b5c2-4c12fe2bdcae', 'SC805', '1d55919c-7451-495a-81b3-1f29921a6abe', 'e80c2c4a-3f78-4cdd-901f-58abe4bf7fda', '00a2ae63-c0e2-4e2e-a2a2-629f8ba010ec', 'ad70ecb9-4bc0-5378-ae17-050f8ffe901f'),  -- old Lana J. Greenfield -> new Kyle Schoenfish
  ('88f63e87-37ed-433c-8f60-60e283731f5a', 'SC806', '1d55919c-7451-495a-81b3-1f29921a6abe', 'e80c2c4a-3f78-4cdd-901f-58abe4bf7fda', '350d47fd-9afa-4123-a46e-2b4bd4503ce7', 'd166a9a0-9f12-58df-beb7-706887b3af9a'),  -- old Lana J. Greenfield -> new Kyle Schoenfish
  ('724dfd41-a38c-4e77-bf99-7f29b4df3e55', 'SC807', 'dc950fc0-2665-4474-a8eb-c06504c8bc4f', '9c757796-c722-418f-a0dc-f0e1eac74fee', '0c25088e-3466-43ce-992a-e7d0a25c3c75', '566a95d5-599d-5fba-af17-2b4804d5a120'),  -- old Julie Auch -> new Lauren Nelson
  ('c92e5e12-fcb5-4917-8d4f-7f304a2281af', 'SC813', 'e5f6b71d-1a5d-4a54-af9c-baf90b0bbcb8', '20d569c0-435f-4f24-b22a-f0479f863605', '7c714973-0bf4-4cf2-bc69-37d34fe6fde3', '980fc9bf-80bc-5255-af5d-d57189a1ddbe'),  -- old Mellissa Heermann -> new Tim S. Reed
  ('c62bb71f-2813-4bc7-944b-79cb7dde9c30', 'SC825', '63b5257d-b627-4316-acb8-5818c98f4bdc', '19103966-3827-4234-8cb4-afdacb4569e7', 'd858efa4-b29a-460d-b281-0cbe1ab44aa1', '14bf7f02-9bcb-584b-bf7d-6f2cabbda117'),  -- old Leslie J. Heinemann -> new Tom Pischke
  ('9de34d88-3132-47b2-8969-f12415d8a17c', 'SCR602', '2b617d9e-0db8-41b8-bbbb-c2b779e2271b', '3bd6b5be-33a9-4951-8472-2dcc6ed005ce', '4b57e6e0-8870-46b4-8412-741378023848', '6590fb93-becb-5158-ab10-20a9172b9f80'),  -- old Trish Ladner -> new Larry P. Zikmund
  ('e13421f1-3597-42a4-a85a-c5447ac493e9', 'SCR604', '0f39be61-4c8b-4f8e-8898-a5af1a84e79a', '328e4124-f3b6-45ae-ad40-e34271c666a0', 'e6860c69-d1b2-4f54-92a3-a45ae984dc19', 'daa6181e-b569-5d7f-a6fe-fce82633d589'),  -- old Tony Randolph -> new Mykala Voita
  ('1238e039-633c-4534-8403-2e7b81e1c3ba', 'SCR605', '286085dd-ac85-4b22-bbb5-3fd23eeb3645', 'fc4ae9e6-70ce-4f5c-b061-f0a49b401a6e', '40b033e5-3d68-456c-8b27-3b040466d82a', '482b9d9b-faad-5fd8-9204-4ddd2c41dc81'),  -- old Nicole Uhre-Balk -> new Brandon Wipf
  ('a0e8f982-e28e-4a60-9c08-a304a42ee37b', 'SJR501', 'a84ab96c-ab1d-4020-af32-02bc5a7a7a0c', '460b98e7-1199-4420-8805-f17a91479dd3', '2e8ec767-fb69-4920-84af-4fea87b24c88', 'ed850a30-2721-593e-9287-18cc2bde77f7'),  -- old Jack R. Kolbeck -> new Michael H. Rohl
  ('33b84280-b50e-4fb0-a2ce-d229660dbdc0', 'SJR502', '831308dd-ee45-4f6a-8be3-1b20d744618f', '460b98e7-1199-4420-8805-f17a91479dd3', '10e4c9b5-a36c-4ebe-a2bd-b3173f940631', 'f08d4ea7-690d-5c2d-a598-2a6281d36831');  -- old Greg Jamison -> new Michael H. Rohl

CREATE TEMP TABLE ca_0614_before ON COMMIT DROP AS
SELECT (SELECT count(*) FROM essentials.legislative_bills WHERE session_id = '282b45f5-57cb-4add-a16e-0e44eb2248b3' AND sponsor_id IS NOT NULL) AS with_sponsor,
       (SELECT count(*) FROM essentials.legislative_bill_cosponsors c JOIN essentials.legislative_bills b ON b.id = c.bill_id
         WHERE b.session_id = '282b45f5-57cb-4add-a16e-0e44eb2248b3') AS links,
       (SELECT count(*) FROM essentials.legislative_bills b JOIN ca_0614_fix f ON f.bill_id = b.id AND b.sponsor_id = f.new_sponsor) AS done_already;

DO $$
DECLARE v_n int; v_done int;
BEGIN
  SELECT count(*) INTO v_n FROM ca_0614_fix;
  IF v_n <> 137 THEN RAISE EXCEPTION 'CA_0614 pre-check: expected 137 listed bills, found %', v_n; END IF;
  SELECT count(*) INTO v_n FROM ca_0614_fix WHERE old_sponsor = new_sponsor;
  IF v_n <> 0 THEN RAISE EXCEPTION 'CA_0614 pre-check: % rows keep the same sponsor', v_n; END IF;
  -- Every listed bill is in SD 2026 with its number and is LegiScan's, sponsored by old (or, on a re-run, new).
  SELECT count(*) INTO v_n FROM essentials.legislative_bills b JOIN ca_0614_fix f ON f.bill_id = b.id
   WHERE b.session_id = '282b45f5-57cb-4add-a16e-0e44eb2248b3' AND b.number = f.number AND b.source = 'legiscan' AND b.sponsor_id IN (f.old_sponsor, f.new_sponsor);
  IF v_n <> 137 THEN RAISE EXCEPTION 'CA_0614 pre-check: expected 137 listed SD 2026 bills sponsored by old or new, found %', v_n; END IF;
  SELECT done_already INTO v_done FROM ca_0614_before;
  IF v_done NOT IN (0, 137) THEN RAISE EXCEPTION 'CA_0614 pre-check: % of 137 rows already changed (a partial state)', v_done; END IF;
  IF v_done = 0 THEN
    -- Each drop_link is the new sponsor's cosponsor link on that bill.
    SELECT count(*) INTO v_n FROM essentials.legislative_bill_cosponsors c JOIN ca_0614_fix f ON f.drop_link = c.id
     WHERE c.bill_id = f.bill_id AND c.politician_id = f.new_sponsor;
    IF v_n <> 132 THEN RAISE EXCEPTION 'CA_0614 pre-check: expected 132 cosponsor links of the new sponsor, found %', v_n; END IF;
    -- Where drop_link is NULL the new sponsor has no link on the bill at all.
    SELECT count(*) INTO v_n FROM essentials.legislative_bill_cosponsors c JOIN ca_0614_fix f ON f.bill_id = c.bill_id AND c.politician_id = f.new_sponsor
     WHERE f.drop_link IS NULL;
    IF v_n <> 0 THEN RAISE EXCEPTION 'CA_0614 pre-check: % bills with no listed link hold one for the new sponsor', v_n; END IF;
    -- The old sponsor is not yet a cosponsor (the insert must add exactly one link per row).
    SELECT count(*) INTO v_n FROM essentials.legislative_bill_cosponsors c JOIN ca_0614_fix f ON f.bill_id = c.bill_id AND c.politician_id = f.old_sponsor;
    IF v_n <> 0 THEN RAISE EXCEPTION 'CA_0614 pre-check: the old sponsor already cosponsors % listed bills', v_n; END IF;
  END IF;
END $$;

UPDATE essentials.legislative_bills b SET sponsor_id = f.new_sponsor
  FROM ca_0614_fix f
 WHERE b.id = f.bill_id AND b.number = f.number AND b.session_id = '282b45f5-57cb-4add-a16e-0e44eb2248b3' AND b.sponsor_id = f.old_sponsor;

DELETE FROM essentials.legislative_bill_cosponsors c USING ca_0614_fix f
 WHERE c.id = f.drop_link AND c.bill_id = f.bill_id AND c.politician_id = f.new_sponsor;

INSERT INTO essentials.legislative_bill_cosponsors (id, bill_id, politician_id)
SELECT f.add_link, f.bill_id, f.old_sponsor FROM ca_0614_fix f
ON CONFLICT DO NOTHING;

DO $$
DECLARE v_n int; v_want int; b record;
BEGIN
  SELECT * INTO b FROM ca_0614_before;
  SELECT count(*) INTO v_n FROM essentials.legislative_bills x JOIN ca_0614_fix f ON f.bill_id = x.id WHERE x.sponsor_id = f.new_sponsor;
  IF v_n <> 137 THEN RAISE EXCEPTION 'CA_0614 gate: expected 137 listed bills sponsored by the own-chamber prime, found %', v_n; END IF;
  SELECT count(*) INTO v_n FROM essentials.legislative_bill_cosponsors c JOIN ca_0614_fix f ON f.bill_id = c.bill_id AND c.politician_id = f.old_sponsor;
  IF v_n <> 137 THEN RAISE EXCEPTION 'CA_0614 gate: expected the old sponsor as cosponsor on 137 bills, found %', v_n; END IF;
  SELECT count(*) INTO v_n FROM essentials.legislative_bill_cosponsors c JOIN ca_0614_fix f ON f.bill_id = c.bill_id AND c.politician_id = f.new_sponsor;
  IF v_n <> 0 THEN RAISE EXCEPTION 'CA_0614 gate: % listed bills still list their sponsor as a cosponsor', v_n; END IF;
  SELECT count(*) INTO v_n FROM essentials.legislative_bills WHERE session_id = '282b45f5-57cb-4add-a16e-0e44eb2248b3' AND sponsor_id IS NOT NULL;
  IF v_n <> b.with_sponsor THEN RAISE EXCEPTION 'CA_0614 gate: bills with a sponsor % (before %)', v_n, b.with_sponsor; END IF;
  -- Cosponsor links in the session: before - 132 dropped + 137 added (a re-run changes nothing).
  SELECT count(*) INTO v_n FROM essentials.legislative_bill_cosponsors c JOIN essentials.legislative_bills x ON x.id = c.bill_id WHERE x.session_id = '282b45f5-57cb-4add-a16e-0e44eb2248b3';
  v_want := b.links;
  IF b.done_already = 0 THEN v_want := b.links + 5; END IF;
  IF v_n <> v_want THEN
    RAISE EXCEPTION 'CA_0614 gate: % cosponsor links in the session (before %, expected change 5)', v_n, b.links;
  END IF;
END $$;

COMMIT;
