-- CA_0613_sd_2025_own_chamber_prime_sponsor.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08.
--
-- =============================================================================
-- CA_0613: SD 2025 (LegiScan session 2170; merged: Open States base + LegiScan supplement, task 39) — 104 bills' sponsor set to the
--          bill's own-chamber prime sponsor; the other chamber's prime kept as a cosponsor
-- =============================================================================
-- WHY: bill-history task 82 (follow-up of task 70). South Dakota names a prime sponsor in each chamber on many bills.
-- LegiScan stores whichever prime's surname comes first in the alphabet as sponsor (task 70: 226 of 227 such 2025
-- bills, 242 of 243 in 2026), so about half of those bills carry the OTHER chamber's prime. Our rule since task 39
-- (PR #1979, 2017s–2024): the sponsor is the record's own-chamber prime; the other prime is a cosponsor.
--
-- EVIDENCE: the legislature's own bill data (sdlegislature.gov/api/Bills/<BillId>, BillSponsor: MemberType H/S,
-- SponsorType P/C), read 2026-12-08 by task 70's reader (one request a second), saved in
-- .planning/research/bill-history/night-checks/70/record-2025.json; a live re-read of 8 sampled bills (task 82) found
-- every one unchanged (.planning/research/bill-history/82/recheck.out). Plan: .planning/research/bill-history/82/plan.py
-- (task 70's matcher, surname + first initial). A row is planned only when the stored sponsor is the record's prime of
-- the other chamber, the bill has exactly one own-chamber prime, and exactly one person we hold matches it: on the
-- bill's stored cosponsor list (LegiScan names the other primes as cosponsors).
-- Every new sponsor holds an SD seat in the bill's chamber and every old sponsor in the other (essentials.office_terms).
-- Bills by chamber: House 54, Senate 50.
-- LEFT ALONE: 7 Senate bills whose own-chamber prime is David Wheeler (SB 106, 107, 120, 173, 174, 175, 177): a former
-- senator we do not hold (task 39), so LegiScan's sponsor (the House prime, a real prime) stays.
--
-- OLD VALUES (read 2026-12-08, .planning/research/bill-history/82/db-before.json): for each row of ca_0613_fix below,
--   legislative_bills.sponsor_id = old_sponsor (named in the row's comment), and the cosponsor link
--   legislative_bill_cosponsors.id = drop_link (bill_id, new_sponsor) existed.
--   No cosponsor link (bill_id, old_sponsor) existed. No other column changes.
-- ROLLBACK (every row also in .planning/research/bill-history/82/rollback-SD-2025-own-chamber.jsonl): set sponsor_id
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

CREATE TEMP TABLE ca_0613_fix (bill_id uuid PRIMARY KEY, number text NOT NULL, old_sponsor uuid NOT NULL, new_sponsor uuid NOT NULL,
  drop_link uuid, add_link uuid NOT NULL UNIQUE) ON COMMIT DROP;
INSERT INTO ca_0613_fix (bill_id, number, old_sponsor, new_sponsor, drop_link, add_link) VALUES
  ('4733df2b-9ddc-48eb-a08f-11bde9ce8e01', 'HB1019', '9c63a1c3-fdb6-4c6d-b085-66dfa3d32873', '2dfc4c6b-452b-48a5-bc92-cf1f29908e5b', '8edcb3ab-22e0-43ea-8d9f-4f0f98a527e9', '7ea8a8db-b304-5aad-bfc0-b62bc101dab4'),  -- old Randy Deibert -> new Tim Goodwin
  ('e8f2cac9-b302-4d86-9328-f7e2ac51b52f', 'HB1020', 'e08d2bf2-a03e-406d-9d36-223d296fe020', '0862eaa3-1c47-43a0-9398-b108369687a7', '9ed1e80f-0e5b-444e-9b59-5ab1d5df488d', '2dd2322e-0795-5ea0-b9fe-56c9fb40b676'),  -- old Jim Mehlhaff -> new Scott Odenbach
  ('8daed000-39a8-4c63-90cb-2c6c8163c0c2', 'HB1044', '6621b866-c78f-4d9f-bed5-68cced246bcf', 'f05f4a91-c897-4a55-8fce-664b2a5bea4a', 'c54d8361-fa9d-493a-93b3-563ab5ac594c', '15dc9f10-87fd-5ab1-94c0-7a79b66285b9'),  -- old Tamara R. Grove -> new Bethany Soye
  ('43df1ea5-dd91-465a-bebd-f1fee359fde7', 'HB1045', '6979c638-2800-48f4-9263-dd6f04726842', '9557fa4e-9922-4537-86a9-517e1f88f0ee', '4b8c4632-817b-4ff3-b634-3aa30abb425d', '8605833d-f8a5-5834-b74f-98e0e679cf74'),  -- old Taffy Howard -> new John Hughes
  ('f3734f73-db3c-44dd-b8a7-be02ce92bb1b', 'HB1050', '20d569c0-435f-4f24-b22a-f0479f863605', '770743ba-b029-439a-9dc4-0cad030003a6', '880d59c1-be6d-4f91-bd87-0c4da17be707', '329d90c4-36a2-5476-af9e-9bfa92400309'),  -- old Tim S. Reed -> new Mike Weisgram
  ('307e9d9d-ef53-47ee-96a5-c232fac6fa36', 'HB1052', 'bfaca94d-1566-46c4-b672-44f815a82142', 'd2e6de1d-9319-46e5-a97e-333e94ccca15', 'f422d01d-6b2f-4a27-9867-e1bcabbe1da9', 'c3136481-5dff-54ab-9f5d-3ede1e421076'),  -- old Mark Lapka -> new Karla J. Lems
  ('51a9fa74-a9ba-4025-a5f5-772c94e44702', 'HB1053', 'e08d2bf2-a03e-406d-9d36-223d296fe020', 'f05f4a91-c897-4a55-8fce-664b2a5bea4a', '496c7d80-b84a-4365-af59-10ec8f1998d3', '308c7f70-f454-5061-95f8-57c8f204c249'),  -- old Jim Mehlhaff -> new Bethany Soye
  ('46b1d807-1f72-46e1-a5f5-b48e17b4301d', 'HB1057', 'e08d2bf2-a03e-406d-9d36-223d296fe020', '770743ba-b029-439a-9dc4-0cad030003a6', '32079a07-3284-44b8-b98e-4cac6e505217', '7271ff0e-f74c-58b5-bdd3-d0b129649a6c'),  -- old Jim Mehlhaff -> new Mike Weisgram
  ('196dc048-7a5d-4b9c-acd8-66de9f837096', 'HB1069', '5e84e518-91b9-41de-ae3b-370c1799462a', 'd7c1771b-9c9b-47b0-ad2f-9fd3c488b365', '6f8f7b71-9ca6-44bf-82b3-31a9e19a13fa', '446d91df-cf46-51f2-93a2-9b89968bff29'),  -- old Sydney Davis -> new Brian Mulder
  ('b113e49e-4b9e-4db7-8ee5-03d2d537a59f', 'HB1070', '5e84e518-91b9-41de-ae3b-370c1799462a', '12448b5c-a615-43e6-a2b5-a34aba39f572', 'd28121d6-88e7-4434-8542-aa963dad74e2', 'a2fd2406-6959-5990-b23e-8f9bbb43479a'),  -- old Sydney Davis -> new Brandei Schaefbauer
  ('8c9b05af-654c-4a2c-8fae-22d80505df88', 'HB1071', '6621b866-c78f-4d9f-bed5-68cced246bcf', 'd7c1771b-9c9b-47b0-ad2f-9fd3c488b365', '98c41468-f414-478d-9601-17172b7be00d', 'd58c4af9-64c2-5bca-b3ee-94a309fc79a3'),  -- old Tamara R. Grove -> new Brian Mulder
  ('4665b02f-670b-4106-bb0e-04617431096d', 'HB1073', '15cf4d93-2a79-48be-b9d6-5f9545c3cb32', '770743ba-b029-439a-9dc4-0cad030003a6', 'd87a0bd9-f7a9-4f20-b21d-af6a17d19723', '771d3ea2-6162-544f-a35d-672babdad38a'),  -- old Stephanie Sauder -> new Mike Weisgram
  ('c9fc7f6c-ac8b-4e5e-83fa-69525c1ad0fc', 'HB1081', '9c63a1c3-fdb6-4c6d-b085-66dfa3d32873', '79c9c9f5-8689-4dd4-9394-107bffd22445', 'dc7e10a7-7524-4f0b-8992-1c95743f6312', '6a63e516-b2e4-5605-921c-7ec1045799f5'),  -- old Randy Deibert -> new Mary J. Fitzgerald
  ('59fce9ba-8660-49d0-8a8d-88ecc462d77a', 'HB1089', '92de0efc-b843-49f5-bcb1-ed841e032acf', '2112cab0-4ef4-47b1-bfae-27260e001619', '8f7e2c6f-a577-4c10-90cc-0be5cce5ffa5', 'fd0a47ca-236d-5447-b2cb-a719a49c30e2'),  -- old Liz Larson -> new Kadyn Wittman
  ('2cc7df43-f799-48ab-9703-55b98f4cd5b7', 'HB1091', 'b10d0b4c-93f6-4ea5-a7ca-00aab065a2b8', '770743ba-b029-439a-9dc4-0cad030003a6', 'dc8af9c4-a5d9-4814-9ce1-6174003b3731', '31aca614-9fd0-532e-8bad-50bfcf8a846c'),  -- old Steve Kolbeck -> new Mike Weisgram
  ('66993018-8cba-4f8b-9132-5cdc2467ac30', 'HB1092', '5e84e518-91b9-41de-ae3b-370c1799462a', '2bce9fe5-2b9f-45dc-8c3d-0571144876ae', 'a1af96e6-ca67-480d-a5dc-0a568516660c', '84dc37fd-3a75-51bd-90e2-9d6455fd586c'),  -- old Sydney Davis -> new Chris Kassin
  ('c2d6f3ad-fa42-42e6-91db-2168a914a76f', 'HB1094', '5e84e518-91b9-41de-ae3b-370c1799462a', '5432c021-1820-47f8-9a05-beb82d1351bf', 'f9661dcb-d2a6-4c8b-9a75-8a2da0d92636', 'f34d72a0-6836-560b-b1ca-d91e39ca8e5d'),  -- old Sydney Davis -> new Rebecca Reimer
  ('e1cc54fc-528f-4fe0-b4ef-2100040df6f5', 'HB1095', '4562b7d7-32df-49a9-b038-e606c881a645', '2b617d9e-0db8-41b8-bbbb-c2b779e2271b', '9013f9ca-180c-4e8d-bc65-7c59df8539ca', '343607e8-b885-571e-a373-7837cff43347'),  -- old Amber Hulse -> new Trish Ladner
  ('36585868-3eec-4365-b58f-7c94313f575b', 'HB1108', '5e84e518-91b9-41de-ae3b-370c1799462a', '2bce9fe5-2b9f-45dc-8c3d-0571144876ae', '8518cca4-61aa-466c-beea-04b20b11b8ae', '448ad360-9973-5e1d-b0d9-b1428be4cf90'),  -- old Sydney Davis -> new Chris Kassin
  ('58469a55-c55b-44f4-86af-334a1a22dfff', 'HB1125', '6979c638-2800-48f4-9263-dd6f04726842', '9557fa4e-9922-4537-86a9-517e1f88f0ee', '8e103e52-a8a5-41b2-97b1-7e1205b6e235', 'e9248821-1966-50c2-9fbb-51ccca817028'),  -- old Taffy Howard -> new John Hughes
  ('36f4443e-8fc2-49e5-885d-6100e37639cd', 'HB1126', '4562b7d7-32df-49a9-b038-e606c881a645', '5432c021-1820-47f8-9a05-beb82d1351bf', 'd6eb159c-a597-4ddd-8adf-fa2a5250e296', '60e97167-e51d-5a3c-a0c5-8c21eb7dfdc7'),  -- old Amber Hulse -> new Rebecca Reimer
  ('f2f4a928-b8bc-40df-b510-687ffa28d0bf', 'HB1127', '4562b7d7-32df-49a9-b038-e606c881a645', '5432c021-1820-47f8-9a05-beb82d1351bf', '5a6b7c1d-6766-4ac9-9ae8-3b6461da26e1', '7d90a28d-90d7-529f-8d2d-e41caf62f5cf'),  -- old Amber Hulse -> new Rebecca Reimer
  ('6e3cdf13-8e11-4efa-85f0-bc027effd2ca', 'HB1130', '386debb7-ed7f-4ca0-a695-5fdbfd3b7049', '003ecd80-7d79-4f73-8e47-29a506f7a407', '80c4471f-935e-4097-b262-426bd25220fc', '3b07d95f-f85a-5afe-a2d3-36ac4237e5d3'),  -- old Chris Karr -> new Will Mortenson
  ('adc437f5-fea4-4070-ba3a-5dd79a195537', 'HB1136', '2027f9ec-fdeb-4b7f-a1d4-31b596c0a81d', '770743ba-b029-439a-9dc4-0cad030003a6', '0be6af71-c579-4ed7-af6c-6d3cf053766b', '8071e5c0-e70b-5711-b854-740eb630647d'),  -- old Casey Crabtree -> new Mike Weisgram
  ('89cc8fbe-033e-46b1-95bc-d82720fc8a88', 'HB1141', '5e84e518-91b9-41de-ae3b-370c1799462a', '9fda0982-9faa-42fc-971b-6bd44ddab894', '945eaaf7-2fce-4d6c-993f-4bdb44bc954b', 'ee52122b-d50e-5b46-8410-16a36e0dd7a9'),  -- old Sydney Davis -> new Taylor Rehfeldt
  ('b0e28d2f-5288-4dba-b639-f7b1d7103d62', 'HB1144', '5e84e518-91b9-41de-ae3b-370c1799462a', '9fda0982-9faa-42fc-971b-6bd44ddab894', 'ae16640f-200d-4063-8710-cfc6cdedd07c', '83d02af9-3693-5126-995e-dde9bbe6239f'),  -- old Sydney Davis -> new Taylor Rehfeldt
  ('751ac39f-5cf6-4b9f-9d7c-6e3329059a70', 'HB1166', '6979c638-2800-48f4-9263-dd6f04726842', '0f39be61-4c8b-4f8e-8898-a5af1a84e79a', 'aedf8f20-0563-424f-bfbe-cc517ed53e0e', 'ce4f63a6-d004-5710-acb3-b3bbe64ce3ae'),  -- old Taffy Howard -> new Tony Randolph
  ('a7ead201-2758-4675-a005-e00f2d87ee39', 'HB1169', '19103966-3827-4234-8cb4-afdacb4569e7', '5432c021-1820-47f8-9a05-beb82d1351bf', '8d6f090c-99b5-487b-af1e-70080cdae803', 'e4dee73e-d1dd-5cf8-b9ee-e38fe7c216f9'),  -- old Tom Pischke -> new Rebecca Reimer
  ('8cffba15-c350-41fe-9e07-28a551b638ed', 'HB1173', 'b10d0b4c-93f6-4ea5-a7ca-00aab065a2b8', 'a90e0e88-5914-457e-8a13-129edec2ee0d', '83212f2e-2c8c-478d-8da1-34f5574023b3', 'c448575b-ada2-5c06-b5e3-8d2f716e6abe'),  -- old Steve Kolbeck -> new David Kull
  ('5f3a5b8e-b190-442a-aa5c-58b0a751978e', 'HB1192', '20d569c0-435f-4f24-b22a-f0479f863605', 'ad8fc790-8a00-4ef8-bcd5-f6e707c89f2c', 'ef6de0fc-a41b-4d09-86f4-bd03089ab25e', '46f817d8-61da-51e2-bb31-bc99c1edff85'),  -- old Tim S. Reed -> new Matt Roby
  ('c2fbaebd-814d-4ac6-ac61-3c29c099b4c7', 'HB1194', '9c63a1c3-fdb6-4c6d-b085-66dfa3d32873', '06b990f8-dc71-4ab6-bcab-fe407ecab565', '586b6a9f-8c30-4042-80ba-d3a81bc854a4', 'f773ddcc-6f0c-5218-9b6c-5715d74d1125'),  -- old Randy Deibert -> new Drew Peterson
  ('befe9eee-167e-4cdf-87c1-062f29c50363', 'HB1221', '20d569c0-435f-4f24-b22a-f0479f863605', '9fda0982-9faa-42fc-971b-6bd44ddab894', '25c13a4d-0e81-4fca-b1a0-4d7349964b42', 'be12b3ab-3306-580c-be2a-c573082c3334'),  -- old Tim S. Reed -> new Taylor Rehfeldt
  ('97f6fadc-94e9-4143-a584-6df3223a8503', 'HB1225', '5e84e518-91b9-41de-ae3b-370c1799462a', 'e5f6b71d-1a5d-4a54-af9c-baf90b0bbcb8', '5802e729-a3bf-4e9c-b2f4-16200d28bca6', '82795634-6720-5afe-b2a9-54f5ce6425d0'),  -- old Sydney Davis -> new Mellissa Heermann
  ('4e0d3cbf-bcbc-4ca8-a834-58a8b832f920', 'HB1228', 'e04535db-3dc2-4ae0-ae11-bafad642b2ee', '9557fa4e-9922-4537-86a9-517e1f88f0ee', '3563db61-e168-437c-9ce1-e50d372b9d09', 'dfd77049-ece0-527b-a834-f63c69559fb5'),  -- old Joy A. Hohn -> new John Hughes
  ('509067b5-adf0-42af-8f23-62cf28af96c9', 'HB1231', 'b10d0b4c-93f6-4ea5-a7ca-00aab065a2b8', '681707fe-8745-42c6-9ee4-5b70bff02061', '496f2841-0df1-4a55-95c4-d32df9e49168', 'b20291b4-ee3d-5a22-99c2-211e2076223c'),  -- old Steve Kolbeck -> new Tesa Schwans
  ('d5b8316b-a3a0-4615-b63b-88165a697c1b', 'HB1232', '4562b7d7-32df-49a9-b038-e606c881a645', '681707fe-8745-42c6-9ee4-5b70bff02061', '8c3ae048-536f-4669-a60d-1dcb898e5f2f', 'd060fdd2-6d5d-524c-a10f-ac5339a40883'),  -- old Amber Hulse -> new Tesa Schwans
  ('fc98421c-7b9f-43bd-bd55-a4d3b49c88d3', 'HB1239', '9c757796-c722-418f-a0dc-f0e1eac74fee', 'f05f4a91-c897-4a55-8fce-664b2a5bea4a', '4277f8e9-c778-4d94-a956-3f5db7611e52', 'db105ca6-110d-573b-b014-dcd9d0b500c6'),  -- old Lauren Nelson -> new Bethany Soye
  ('e36f7e2a-56e3-4eb6-9e30-b10882ac55cf', 'HB1247', '19103966-3827-4234-8cb4-afdacb4569e7', '681707fe-8745-42c6-9ee4-5b70bff02061', '86b019f8-291a-4809-8ae2-2bb22cac5a46', 'e44a617d-5988-59fd-971d-73353569fbf6'),  -- old Tom Pischke -> new Tesa Schwans
  ('4f39162d-9942-49d0-9e08-620323fbc4c4', 'HB1248', '5e84e518-91b9-41de-ae3b-370c1799462a', '9fda0982-9faa-42fc-971b-6bd44ddab894', '5eeb7b5c-5521-4960-98d9-6ccb92b30c72', '334a9efa-c8db-5611-91a9-e689d540aeb6'),  -- old Sydney Davis -> new Taylor Rehfeldt
  ('32c97131-b970-4ee0-9892-f2c49b111956', 'HB1249', 'e04535db-3dc2-4ae0-ae11-bafad642b2ee', '2a9a6091-c497-47f1-bb05-5340749085af', '435e5d29-0ddc-44ca-99d3-b66a1c02d2ab', '8b535aa9-24fb-5f6f-b9b9-cbbb3aa873af'),  -- old Joy A. Hohn -> new Kaley Nolz
  ('fd89d460-ed7b-4877-84a3-17a88cbe75d8', 'HB1260', '4fa51dc0-c787-4671-a13a-d90d48edbee8', '12448b5c-a615-43e6-a2b5-a34aba39f572', '8e907e84-e7c8-4a88-a7fb-ddac2c005ee0', '8430ff65-ded3-585d-88d0-e6dd8ba0ffb8'),  -- old John Carley -> new Brandei Schaefbauer
  ('4d182469-9aa7-4a66-bc1a-012d40675676', 'HB1261', '5e84e518-91b9-41de-ae3b-370c1799462a', '06b990f8-dc71-4ab6-bcab-fe407ecab565', '266e0425-dce3-42eb-a62c-36dd72e233d1', '75c13b43-a7fe-5c9b-94b7-69397fe374b5'),  -- old Sydney Davis -> new Drew Peterson
  ('7c6cc737-3f60-4d27-82d8-041fb3555854', 'HB1263', '20d569c0-435f-4f24-b22a-f0479f863605', 'ad8fc790-8a00-4ef8-bcd5-f6e707c89f2c', 'f18f791c-e43f-473a-b069-0eaa3f3053a0', 'b06994ae-e573-59d2-927b-d9335125e34a'),  -- old Tim S. Reed -> new Matt Roby
  ('90a336a1-069a-4f82-b9fd-0bace310aafe', 'HC8001', '2027f9ec-fdeb-4b7f-a1d4-31b596c0a81d', '770743ba-b029-439a-9dc4-0cad030003a6', 'e8ee7e00-0a3c-4d57-a83a-06ae4b87d319', 'a3cc40c0-9ac4-5bc6-86cf-cb68b9f52c0a'),  -- old Casey Crabtree -> new Mike Weisgram
  ('aad2bb40-d9c1-45e5-b720-8c9507f4cabc', 'HC8004', '2027f9ec-fdeb-4b7f-a1d4-31b596c0a81d', '018f9754-9550-4609-a488-7d52b4817f23', '8ac895d8-474e-4759-a17b-9e2bce7c65ca', '4422bc57-216b-5ce5-8326-31e70875c202'),  -- old Casey Crabtree -> new Tim Reisch
  ('191d3daa-3ef1-400b-8b8b-5701d4ef8459', 'HC8005', '2027f9ec-fdeb-4b7f-a1d4-31b596c0a81d', '018f9754-9550-4609-a488-7d52b4817f23', '905a83d0-8776-4c8d-8a1d-078c42b232f1', '1f5c7b59-94a9-53f2-8acd-84a0d51ba053'),  -- old Casey Crabtree -> new Tim Reisch
  ('50c20928-d228-4052-b0ea-d555cb5abea7', 'HC8006', '2027f9ec-fdeb-4b7f-a1d4-31b596c0a81d', 'f9963ac0-d88a-4cd1-9f5e-d092a31ddeb9', 'df2ba9db-4aeb-4221-b13a-16ddf5c63cd4', '30706b43-a328-5d33-9a53-d74e696d8b11'),  -- old Casey Crabtree -> new Tim Walburg
  ('38a1d76e-33b8-479a-8c37-743cf4495f8d', 'HC8015', 'e08d2bf2-a03e-406d-9d36-223d296fe020', '770743ba-b029-439a-9dc4-0cad030003a6', 'ac202f0b-2504-4d8b-9190-dd625426e228', '9ba1b10e-b2aa-53e8-a2db-ce8d8c2e0480'),  -- old Jim Mehlhaff -> new Mike Weisgram
  ('7066742e-ceef-4a70-880f-4c5ef947767d', 'HC8022', '4fa51dc0-c787-4671-a13a-d90d48edbee8', '0ecc467e-0207-4b66-ba70-4276e276553c', '5bd876b7-38b7-46c2-a8f4-8a24543651da', '4d8cdd0e-d2c4-5789-aadd-26351028ef77'),  -- old John Carley -> new Terri Jorgenson
  ('743cf4f1-1a98-478c-a2ee-e20c09f59c17', 'HCR6002', '6979c638-2800-48f4-9263-dd6f04726842', '0ecc467e-0207-4b66-ba70-4276e276553c', 'cdd7fa6c-c3c6-4c72-878f-3dc1e3525e89', '58947e2f-d697-5935-9808-c9188f2e3f48'),  -- old Taffy Howard -> new Terri Jorgenson
  ('07dc01d2-3c33-4840-8eb9-f9b2e480978d', 'HCR6009', '19103966-3827-4234-8cb4-afdacb4569e7', '12448b5c-a615-43e6-a2b5-a34aba39f572', '42487e43-dac7-42e8-8245-779b3daf1295', '508c805e-cc94-54be-82b7-b48c7880dabe'),  -- old Tom Pischke -> new Brandei Schaefbauer
  ('e8bd1074-f59e-4c6f-a664-49adf742c29c', 'HJR5001', '2027f9ec-fdeb-4b7f-a1d4-31b596c0a81d', '003ecd80-7d79-4f73-8e47-29a506f7a407', '2eea8363-31d4-4b37-8dc4-025e7baf4b89', '2b648ab2-6515-5a56-9f13-3c4c1b6f8193'),  -- old Casey Crabtree -> new Will Mortenson
  ('8147022c-508b-408f-af73-7f2ba7aa1387', 'HJR5002', '2027f9ec-fdeb-4b7f-a1d4-31b596c0a81d', '9fda0982-9faa-42fc-971b-6bd44ddab894', '327116f5-3298-4ead-beb0-26d36659c4c9', '12a62c15-015f-531d-9d53-011fb14843fe'),  -- old Casey Crabtree -> new Taylor Rehfeldt
  ('6d2b73d2-1d51-4970-9b63-0b9493cddc54', 'HJR5005', '6979c638-2800-48f4-9263-dd6f04726842', '5c7b92d4-5ac2-49e8-a192-84f85092c0ca', '2fdea2d4-59e0-4168-b91b-206b799fca92', 'bcf8e255-ef7e-5c2c-b65c-18671d197641'),  -- old Taffy Howard -> new John Sjaarda
  ('e54612d6-fba2-4f07-b7d4-a2e95b105245', 'SB8', '28d373b9-2422-41bc-a165-3fc98fd2f18f', '2027f9ec-fdeb-4b7f-a1d4-31b596c0a81d', 'c156af9b-6fe7-48b7-8ac1-434090539a90', '729f3e44-d2d7-5e6f-aa27-8529f120f5d5'),  -- old Amber Arlint -> new Casey Crabtree
  ('bd88728d-8ed8-4910-a607-74dc35c177aa', 'SB10', '2dfc4c6b-452b-48a5-bc92-cf1f29908e5b', '460b98e7-1199-4420-8805-f17a91479dd3', '2cf82131-5df6-41fd-85d2-dcfab02b6fef', 'b6572c0f-8217-5eb2-b17e-9dd1b505ff2e'),  -- old Tim Goodwin -> new Michael H. Rohl
  ('9837f2ce-879b-41e3-8e25-ca65221e1fe7', 'SB11', 'a90e0e88-5914-457e-8a13-129edec2ee0d', '460b98e7-1199-4420-8805-f17a91479dd3', '61b61d7d-4b72-4fb8-a634-231e03efeac3', '8d881f25-1e0b-568c-82bc-2d0bab939ee3'),  -- old David Kull -> new Michael H. Rohl
  ('d5f8beef-5df9-4708-b4b3-d39935622261', 'SB12', '018f9754-9550-4609-a488-7d52b4817f23', '460b98e7-1199-4420-8805-f17a91479dd3', '28950acb-4bca-4622-a485-967662eb0a56', 'ebb0f39f-aae0-5fa0-b613-c36d05aa468d'),  -- old Tim Reisch -> new Michael H. Rohl
  ('4f5b1ba4-ff87-46d8-b925-886aa7b32c03', 'SB16', '2dfc4c6b-452b-48a5-bc92-cf1f29908e5b', '6979c638-2800-48f4-9263-dd6f04726842', '3063dfb3-7ef9-45db-aea2-dc708ee3428d', '23336ebd-2b4d-527f-a32d-15644e4a1f39'),  -- old Tim Goodwin -> new Taffy Howard
  ('ffa33a2a-6284-43ee-9c66-1263b224e42e', 'SB17', '2dfc4c6b-452b-48a5-bc92-cf1f29908e5b', '460b98e7-1199-4420-8805-f17a91479dd3', '44a7750f-0ccb-4446-82ba-18bfcec93bff', 'bdea0c42-1eac-5abf-97a0-a0956d77e5d5'),  -- old Tim Goodwin -> new Michael H. Rohl
  ('89f746aa-639e-4907-9453-0ac3d14c6dcb', 'SB19', 'a90e0e88-5914-457e-8a13-129edec2ee0d', 'e08d2bf2-a03e-406d-9d36-223d296fe020', '7e92ec53-eba3-43de-9948-ca6df610d9f5', '7c90622b-76c1-5d69-8fca-c93bec9a63f5'),  -- old David Kull -> new Jim Mehlhaff
  ('b628f24c-54d7-44d6-a63d-5bc15673ff52', 'SB51', '76c1003d-23ee-45f3-bf1c-a3436f6e852f', '4fa51dc0-c787-4671-a13a-d90d48edbee8', 'ed0ec4da-9dbf-4834-8135-afaae69b1c24', '4fb12dd4-6832-58c2-8d0b-4e7493879aa4'),  -- old Heather Baxter -> new John Carley
  ('57bb93b7-4dd1-4a04-bfc7-d21ccb1b6b62', 'SB71', '5432c021-1820-47f8-9a05-beb82d1351bf', '460b98e7-1199-4420-8805-f17a91479dd3', '8364f448-2586-4ba6-96bf-51fa44663852', '5134d588-80cb-5595-afda-fcfaa61bd6c6'),  -- old Rebecca Reimer -> new Michael H. Rohl
  ('098395a4-b08b-49ce-8c3a-f1e1537d47c0', 'SB74', '79c9c9f5-8689-4dd4-9394-107bffd22445', '20d569c0-435f-4f24-b22a-f0479f863605', '0580d33e-ffd1-44e0-b0b9-3546c6f24ce4', '20d74776-585e-58ff-9ae9-2e12f90b11d9'),  -- old Mary J. Fitzgerald -> new Tim S. Reed
  ('734b2398-20b4-4ffd-bd18-343038f4a981', 'SB75', '79c9c9f5-8689-4dd4-9394-107bffd22445', '4562b7d7-32df-49a9-b038-e606c881a645', '159d435e-0d12-4c67-9a91-b8f51e16c43b', 'dd4172d5-0d59-5fc2-94c6-d4e7de0753dc'),  -- old Mary J. Fitzgerald -> new Amber Hulse
  ('08a46668-f605-4f9e-9b34-7eb5aa6a148d', 'SB78', '85e164a2-7744-4005-9282-456f3827df65', '1325f88c-f1d1-40d5-acc6-4292d983a672', '1e9c6671-a3af-411b-b596-5a2576c97426', '11ba2733-ffb4-5a62-80f2-1d6aa2a76560'),  -- old Spencer Gosch -> new Kevin D. Jensen
  ('9f146300-e26e-4637-b294-c98b625db852', 'SB79', '2dfc4c6b-452b-48a5-bc92-cf1f29908e5b', '6979c638-2800-48f4-9263-dd6f04726842', 'f36ea577-ad52-4b70-9a61-162846349ec1', '396f5951-c436-5f4c-a59b-3e5756e8565f'),  -- old Tim Goodwin -> new Taffy Howard
  ('416a752f-aeef-4682-bd27-2a199c6eead0', 'SB81', '0ecc467e-0207-4b66-ba70-4276e276553c', 'e08d2bf2-a03e-406d-9d36-223d296fe020', '249ce610-81cb-427f-a42c-203d17986c81', 'e9164106-1789-5e17-973c-fac91765b9c1'),  -- old Terri Jorgenson -> new Jim Mehlhaff
  ('410153ce-115f-40c0-93ab-2d6f5dd0b64a', 'SB82', '9aaa2b94-43e9-4cee-a876-4e8b319349f8', '19103966-3827-4234-8cb4-afdacb4569e7', '778ea5d3-e9c2-4ff6-b121-83d9f5a15aba', 'b309bef6-8bed-5ad3-bca7-f4eb6f72914b'),  -- old Aaron Aylward -> new Tom Pischke
  ('97e1fa47-5641-456c-a2bd-18512c9501c5', 'SB84', 'dc950fc0-2665-4474-a8eb-c06504c8bc4f', '9c757796-c722-418f-a0dc-f0e1eac74fee', '0356bd9d-3c18-4016-ac54-dc9bf7a914d7', '1470e898-36c7-5e28-a4c7-fe4fc63e1bee'),  -- old Julie Auch -> new Lauren Nelson
  ('06ca606b-8e95-4a43-84a9-10f4df516c4f', 'SB91', '5a97fda6-28f3-48f1-b69b-1739ff8ed841', '4562b7d7-32df-49a9-b038-e606c881a645', 'b303905b-0a7e-455e-bc86-6892673f577d', '80a077b4-fac7-53a0-9a52-57d68f20d3ca'),  -- old Jessica Bahmuller -> new Amber Hulse
  ('7ec67c5a-b1b1-42a9-a32b-b6d9f6f028a4', 'SB92', '5a97fda6-28f3-48f1-b69b-1739ff8ed841', '4562b7d7-32df-49a9-b038-e606c881a645', '4c85fce8-a674-4971-9931-a1b5c546846f', 'f23eaaac-00d8-54f0-a770-eee7fcc304a7'),  -- old Jessica Bahmuller -> new Amber Hulse
  ('b04332dc-66cf-43fb-a1f3-e616150d5da0', 'SB99', '083abaa4-eed0-4dd0-9143-924f73f1925a', '20d569c0-435f-4f24-b22a-f0479f863605', '566fb9ce-aef3-4101-bc26-a310703f1e08', '1a5beac3-077e-5483-b705-564535bed7c2'),  -- old Liz M. May -> new Tim S. Reed
  ('6a23c32b-a268-4b74-aa45-f89cca02e825', 'SB100', '85e164a2-7744-4005-9282-456f3827df65', '328e4124-f3b6-45ae-ad40-e34271c666a0', '04ca0c97-652c-462f-93bf-3fb333d745c0', 'cfe3691d-56c3-5037-bb73-2cbf2e7bf9b8'),  -- old Spencer Gosch -> new Mykala Voita
  ('5d841f40-8f64-45c2-a576-a23c4c686820', 'SB101', '9aaa2b94-43e9-4cee-a876-4e8b319349f8', '6979c638-2800-48f4-9263-dd6f04726842', 'e33c89fd-6eed-4c91-9cb2-c30d294a60de', '46caf540-e71b-5e3f-bc47-9cdb4608d74d'),  -- old Aaron Aylward -> new Taffy Howard
  ('4fc1e3f5-f93b-4dee-ab72-7077406ca782', 'SB102', '63b5257d-b627-4316-acb8-5818c98f4bdc', '20d569c0-435f-4f24-b22a-f0479f863605', '4bc27f9c-d325-4b82-9a11-4a55d834cb14', '7b933335-17e2-5be4-828a-1dd61c458be4'),  -- old Leslie J. Heinemann -> new Tim S. Reed
  ('db768500-3296-4e55-9e72-0bc83fefdf19', 'SB105', '9aaa2b94-43e9-4cee-a876-4e8b319349f8', '19103966-3827-4234-8cb4-afdacb4569e7', 'd3870a4d-68ed-47ae-bb65-eff7ef9a8b94', '770b9d36-1751-5474-9061-3875ea673808'),  -- old Aaron Aylward -> new Tom Pischke
  ('c01e05a9-edfc-449a-99cd-e0f71ee515de', 'SB108', 'dc950fc0-2665-4474-a8eb-c06504c8bc4f', '9c757796-c722-418f-a0dc-f0e1eac74fee', 'dee57e7e-02dc-47d1-b73e-15859166971e', '728fb7ad-7e33-549f-b3ab-3d864bd7459b'),  -- old Julie Auch -> new Lauren Nelson
  ('089155a0-a615-4d82-9084-a6ee3c15a263', 'SB111', 'e5f6b71d-1a5d-4a54-af9c-baf90b0bbcb8', '20d569c0-435f-4f24-b22a-f0479f863605', '3e6fc05a-9fe8-4955-98e8-55711ffdd7f6', '10b77f8d-9c16-5852-aeb2-0ade0569bba6'),  -- old Mellissa Heermann -> new Tim S. Reed
  ('e2ca9656-dfe3-4993-8215-70fc3b751c3c', 'SB116', '9557fa4e-9922-4537-86a9-517e1f88f0ee', 'cc98e1a9-f3b0-4fd3-a31d-9edebb9ba318', '7f1f02db-50ee-4f2f-a213-10981cf42b42', 'ee672309-e810-5a57-99e2-4b136f356d89'),  -- old John Hughes -> new Sue Peterson
  ('1091c35d-6638-4c7d-a831-c226e1edeebb', 'SB122', '9aaa2b94-43e9-4cee-a876-4e8b319349f8', 'cc98e1a9-f3b0-4fd3-a31d-9edebb9ba318', '1ff5ceba-51dc-45e9-bca0-5669809fae9a', 'cd7f4c22-cacf-56d3-a38b-7e48c0831b0b'),  -- old Aaron Aylward -> new Sue Peterson
  ('37f4dea8-ce4b-4f32-9483-169e4cf2264a', 'SB127', '2b617d9e-0db8-41b8-bbbb-c2b779e2271b', '460b98e7-1199-4420-8805-f17a91479dd3', 'f4ef5d97-1f57-4278-8bf7-7029c6eba9f5', 'a1b34672-a3e3-53bb-b6b8-c2686226c7fa'),  -- old Trish Ladner -> new Michael H. Rohl
  ('6e65341e-960b-40e7-992e-1c2e559b42fb', 'SB128', '2b617d9e-0db8-41b8-bbbb-c2b779e2271b', '460b98e7-1199-4420-8805-f17a91479dd3', '83c97eeb-8e18-4640-85ca-3812b6a7ee61', '9bc55e16-4193-5a6d-b18c-8c2e03918b63'),  -- old Trish Ladner -> new Michael H. Rohl
  ('699b1d81-d5a6-49f4-8152-34a72f0128bb', 'SB129', '831308dd-ee45-4f6a-8be3-1b20d744618f', '460b98e7-1199-4420-8805-f17a91479dd3', 'f8954efb-9ed7-4d12-a12c-c12196c26bae', '99a8df55-40d7-59a7-a3d6-aae9a5f005b4'),  -- old Greg Jamison -> new Michael H. Rohl
  ('352bb135-74bc-4855-acee-be222466f71e', 'SB130', '1254f42b-3ff8-4ebe-becd-4e8db17207b6', '20d569c0-435f-4f24-b22a-f0479f863605', '516f5ffd-4094-41a0-b587-a11234fddcda', '1256db21-a394-5272-89c4-bbcd7596c591'),  -- old Roger DeGroot -> new Tim S. Reed
  ('13f1e93f-f7c6-423b-a4a4-b56af10d9f4d', 'SB131', '831308dd-ee45-4f6a-8be3-1b20d744618f', 'b10d0b4c-93f6-4ea5-a7ca-00aab065a2b8', '8aee2ade-7ae9-4dd4-bcb9-feb5c41b4186', '6b0285bf-6062-5556-8458-883c6816eede'),  -- old Greg Jamison -> new Steve Kolbeck
  ('c949b134-8ad3-4954-999f-045910960907', 'SB132', '5b8aed98-d7e6-47d4-b9db-5e8dc5922c11', 'b10d0b4c-93f6-4ea5-a7ca-00aab065a2b8', 'cf27be51-16a4-4a22-8913-91711ee27665', 'f4eab1df-0ffa-5680-b09f-d4e1e6677b9c'),  -- old Steve Duffy -> new Steve Kolbeck
  ('6cb992a9-bae9-4230-b025-c42021ad795b', 'SB135', '5a97fda6-28f3-48f1-b69b-1739ff8ed841', '65305604-d0ae-4cf9-8e6e-ad26d6982b28', 'b71cacdf-3479-4131-a801-338f77c616b8', '6edcb8a3-0d47-5a1d-b006-081a40b5ad05'),  -- old Jessica Bahmuller -> new Carl Perry
  ('bce72141-08d9-48b4-886b-a62cdd4b26fa', 'SB157', '831308dd-ee45-4f6a-8be3-1b20d744618f', 'cc98e1a9-f3b0-4fd3-a31d-9edebb9ba318', 'd432a030-69a6-469f-8894-e420414effa1', 'e11b8e62-1c79-5dd9-bccb-9fb8ac06449c'),  -- old Greg Jamison -> new Sue Peterson
  ('7c987a70-d611-4677-981c-c130c6eb4a1c', 'SB159', '0ecc467e-0207-4b66-ba70-4276e276553c', 'cc98e1a9-f3b0-4fd3-a31d-9edebb9ba318', 'f7cc11e8-b908-4612-906c-1edd40360ba3', '070ff6bd-ed33-50ba-b313-e802c7e838e1'),  -- old Terri Jorgenson -> new Sue Peterson
  ('7e64eef6-cea5-4e33-b530-8e321e822a7d', 'SB160', '79c9c9f5-8689-4dd4-9394-107bffd22445', 'cc98e1a9-f3b0-4fd3-a31d-9edebb9ba318', '11086660-9c2e-442d-96d7-18af52e0c78d', '5a2d74f1-8d95-5c88-b368-0b10402ea54a'),  -- old Mary J. Fitzgerald -> new Sue Peterson
  ('1b00b199-90f8-44e9-94e4-8ce0d578d955', 'SB161', '76c1003d-23ee-45f3-bf1c-a3436f6e852f', 'cc98e1a9-f3b0-4fd3-a31d-9edebb9ba318', 'ab4bb9ae-f69e-4312-b4c3-4ea2037b6c2c', 'c9a836f6-3c31-5e99-a6e9-ef6da2bbbfb2'),  -- old Heather Baxter -> new Sue Peterson
  ('bd652d41-34eb-443f-964a-5f1bae8c5419', 'SB163', 'a90e0e88-5914-457e-8a13-129edec2ee0d', '92de0efc-b843-49f5-bcb1-ed841e032acf', 'cfee6b1e-8fd4-47ca-b4ce-87d3fba4aed9', '0398f282-db10-506f-b376-c43fd84a7dce'),  -- old David Kull -> new Liz Larson
  ('c7425e66-13cc-4308-8e48-8d0bebd05a6c', 'SB168', 'dc950fc0-2665-4474-a8eb-c06504c8bc4f', 'cc98e1a9-f3b0-4fd3-a31d-9edebb9ba318', 'fefd254d-7a1b-407b-9441-8fb7dd93d119', '535fb7d2-c2b6-5560-a24e-475b4575a195'),  -- old Julie Auch -> new Sue Peterson
  ('0127912d-4450-4091-a6b3-010fa4e3aa5c', 'SB172', 'd7c1771b-9c9b-47b0-ad2f-9fd3c488b365', '19103966-3827-4234-8cb4-afdacb4569e7', 'baafb6e5-a7eb-4305-ad1a-aa317a3e3344', '6a282c75-aa69-5a88-8e03-434279463257'),  -- old Brian Mulder -> new Tom Pischke
  ('ce7a80fe-117d-4576-a12b-899e87c85fee', 'SB182', '0ecc467e-0207-4b66-ba70-4276e276553c', 'cc98e1a9-f3b0-4fd3-a31d-9edebb9ba318', '53da1144-06c6-425d-bae8-cf7dbfb918a1', '20af3772-7c1c-5c64-a019-e9b6c708e204'),  -- old Terri Jorgenson -> new Sue Peterson
  ('0a2d41f2-dc64-47ba-9cad-39c92379f5d1', 'SB192', '1babfc4d-bbd5-44f9-ac8f-48f256c66ae7', '270e2fd2-45bf-4325-ab38-9c9343a89b9e', '7a15780b-ffa6-45c5-888c-53a06c1352a8', 'c16c78e5-ef51-542d-b101-c4cf74f0b533'),  -- old Erin Healy -> new Jamie Smith
  ('82bc6852-c493-485d-b75a-04ac143e6a02', 'SB193', '3fad3b88-7e48-4cce-ae7c-8b79de50ee0f', '270e2fd2-45bf-4325-ab38-9c9343a89b9e', '92716d5f-3f78-4fc7-bcb6-1f4fb4532365', '48d88b2e-7bfe-5189-93c8-8424b9b644be'),  -- old Jana Hunt -> new Jamie Smith
  ('b754d710-d4ce-475b-b07b-80eb355d9086', 'SB201', '85e164a2-7744-4005-9282-456f3827df65', '19103966-3827-4234-8cb4-afdacb4569e7', '4da6ebe5-eb74-48c9-9f67-cb7ade641086', '6ac46bb2-04ed-572a-bcc5-671a3aa87cbc'),  -- old Spencer Gosch -> new Tom Pischke
  ('2fe43e33-e527-4dfd-acc8-f4d6d84efe1e', 'SB217', '76c1003d-23ee-45f3-bf1c-a3436f6e852f', '4fa51dc0-c787-4671-a13a-d90d48edbee8', '968f87ab-2114-474c-a086-9eaa9b478043', 'ba9329dc-2158-5d27-9ffe-75d817ed642c'),  -- old Heather Baxter -> new John Carley
  ('acea241a-c5f9-4a16-ad9e-19b3296de328', 'SC804', '1d55919c-7451-495a-81b3-1f29921a6abe', 'e80c2c4a-3f78-4cdd-901f-58abe4bf7fda', '64285854-b2d5-42a8-a8c7-b298240192c5', '3350724e-be92-5b21-9e70-b60bfaf11386'),  -- old Lana J. Greenfield -> new Kyle Schoenfish
  ('8f380e4d-1461-44af-83c9-f3a2440a94d2', 'SC805', '06b990f8-dc71-4ab6-bcab-fe407ecab565', 'e80c2c4a-3f78-4cdd-901f-58abe4bf7fda', '84372f51-7894-4b5c-b3fc-7b11909b1d52', '4a10f673-9098-5fd5-8e6d-15fda67fee31'),  -- old Drew Peterson -> new Kyle Schoenfish
  ('e99c17ee-9133-4b8e-8d2d-e5d07f733283', 'SC812', '56997ab9-f6ec-4f18-b2d2-1cbef66398e4', 'e80c2c4a-3f78-4cdd-901f-58abe4bf7fda', 'cfd16266-2e02-46c1-ad89-4691136a41df', 'a2502a56-f418-5f13-a196-c86a59a85ab4'),  -- old Eric Emery -> new Kyle Schoenfish
  ('ba4f7292-be49-4c98-9c94-f62637aa7aee', 'SJR502', '63b5257d-b627-4316-acb8-5818c98f4bdc', 'e08d2bf2-a03e-406d-9d36-223d296fe020', '42976efa-8140-41d3-964e-e24c7d019bb3', '4947d115-ebd5-59f4-8808-db41a46a0e78');  -- old Leslie J. Heinemann -> new Jim Mehlhaff

CREATE TEMP TABLE ca_0613_before ON COMMIT DROP AS
SELECT (SELECT count(*) FROM essentials.legislative_bills WHERE session_id = 'a80ff80b-d3d8-4368-940a-9774622d14bf' AND sponsor_id IS NOT NULL) AS with_sponsor,
       (SELECT count(*) FROM essentials.legislative_bill_cosponsors c JOIN essentials.legislative_bills b ON b.id = c.bill_id
         WHERE b.session_id = 'a80ff80b-d3d8-4368-940a-9774622d14bf') AS links,
       (SELECT count(*) FROM essentials.legislative_bills b JOIN ca_0613_fix f ON f.bill_id = b.id AND b.sponsor_id = f.new_sponsor) AS done_already;

DO $$
DECLARE v_n int; v_done int;
BEGIN
  SELECT count(*) INTO v_n FROM ca_0613_fix;
  IF v_n <> 104 THEN RAISE EXCEPTION 'CA_0613 pre-check: expected 104 listed bills, found %', v_n; END IF;
  SELECT count(*) INTO v_n FROM ca_0613_fix WHERE old_sponsor = new_sponsor;
  IF v_n <> 0 THEN RAISE EXCEPTION 'CA_0613 pre-check: % rows keep the same sponsor', v_n; END IF;
  -- Every listed bill is in SD 2025 with its number and is LegiScan's, sponsored by old (or, on a re-run, new).
  SELECT count(*) INTO v_n FROM essentials.legislative_bills b JOIN ca_0613_fix f ON f.bill_id = b.id
   WHERE b.session_id = 'a80ff80b-d3d8-4368-940a-9774622d14bf' AND b.number = f.number AND b.source = 'legiscan' AND b.sponsor_id IN (f.old_sponsor, f.new_sponsor);
  IF v_n <> 104 THEN RAISE EXCEPTION 'CA_0613 pre-check: expected 104 listed SD 2025 bills sponsored by old or new, found %', v_n; END IF;
  SELECT done_already INTO v_done FROM ca_0613_before;
  IF v_done NOT IN (0, 104) THEN RAISE EXCEPTION 'CA_0613 pre-check: % of 104 rows already changed (a partial state)', v_done; END IF;
  IF v_done = 0 THEN
    -- Each drop_link is the new sponsor's cosponsor link on that bill.
    SELECT count(*) INTO v_n FROM essentials.legislative_bill_cosponsors c JOIN ca_0613_fix f ON f.drop_link = c.id
     WHERE c.bill_id = f.bill_id AND c.politician_id = f.new_sponsor;
    IF v_n <> 104 THEN RAISE EXCEPTION 'CA_0613 pre-check: expected 104 cosponsor links of the new sponsor, found %', v_n; END IF;
    -- Where drop_link is NULL the new sponsor has no link on the bill at all.
    SELECT count(*) INTO v_n FROM essentials.legislative_bill_cosponsors c JOIN ca_0613_fix f ON f.bill_id = c.bill_id AND c.politician_id = f.new_sponsor
     WHERE f.drop_link IS NULL;
    IF v_n <> 0 THEN RAISE EXCEPTION 'CA_0613 pre-check: % bills with no listed link hold one for the new sponsor', v_n; END IF;
    -- The old sponsor is not yet a cosponsor (the insert must add exactly one link per row).
    SELECT count(*) INTO v_n FROM essentials.legislative_bill_cosponsors c JOIN ca_0613_fix f ON f.bill_id = c.bill_id AND c.politician_id = f.old_sponsor;
    IF v_n <> 0 THEN RAISE EXCEPTION 'CA_0613 pre-check: the old sponsor already cosponsors % listed bills', v_n; END IF;
  END IF;
END $$;

UPDATE essentials.legislative_bills b SET sponsor_id = f.new_sponsor
  FROM ca_0613_fix f
 WHERE b.id = f.bill_id AND b.number = f.number AND b.session_id = 'a80ff80b-d3d8-4368-940a-9774622d14bf' AND b.sponsor_id = f.old_sponsor;

DELETE FROM essentials.legislative_bill_cosponsors c USING ca_0613_fix f
 WHERE c.id = f.drop_link AND c.bill_id = f.bill_id AND c.politician_id = f.new_sponsor;

INSERT INTO essentials.legislative_bill_cosponsors (id, bill_id, politician_id)
SELECT f.add_link, f.bill_id, f.old_sponsor FROM ca_0613_fix f
ON CONFLICT DO NOTHING;

DO $$
DECLARE v_n int; v_want int; b record;
BEGIN
  SELECT * INTO b FROM ca_0613_before;
  SELECT count(*) INTO v_n FROM essentials.legislative_bills x JOIN ca_0613_fix f ON f.bill_id = x.id WHERE x.sponsor_id = f.new_sponsor;
  IF v_n <> 104 THEN RAISE EXCEPTION 'CA_0613 gate: expected 104 listed bills sponsored by the own-chamber prime, found %', v_n; END IF;
  SELECT count(*) INTO v_n FROM essentials.legislative_bill_cosponsors c JOIN ca_0613_fix f ON f.bill_id = c.bill_id AND c.politician_id = f.old_sponsor;
  IF v_n <> 104 THEN RAISE EXCEPTION 'CA_0613 gate: expected the old sponsor as cosponsor on 104 bills, found %', v_n; END IF;
  SELECT count(*) INTO v_n FROM essentials.legislative_bill_cosponsors c JOIN ca_0613_fix f ON f.bill_id = c.bill_id AND c.politician_id = f.new_sponsor;
  IF v_n <> 0 THEN RAISE EXCEPTION 'CA_0613 gate: % listed bills still list their sponsor as a cosponsor', v_n; END IF;
  SELECT count(*) INTO v_n FROM essentials.legislative_bills WHERE session_id = 'a80ff80b-d3d8-4368-940a-9774622d14bf' AND sponsor_id IS NOT NULL;
  IF v_n <> b.with_sponsor THEN RAISE EXCEPTION 'CA_0613 gate: bills with a sponsor % (before %)', v_n, b.with_sponsor; END IF;
  -- Cosponsor links in the session: before - 104 dropped + 104 added (a re-run changes nothing).
  SELECT count(*) INTO v_n FROM essentials.legislative_bill_cosponsors c JOIN essentials.legislative_bills x ON x.id = c.bill_id WHERE x.session_id = 'a80ff80b-d3d8-4368-940a-9774622d14bf';
  v_want := b.links;
  IF b.done_already = 0 THEN v_want := b.links + 0; END IF;
  IF v_n <> v_want THEN
    RAISE EXCEPTION 'CA_0613 gate: % cosponsor links in the session (before %, expected change 0)', v_n, b.links;
  END IF;
END $$;

COMMIT;
