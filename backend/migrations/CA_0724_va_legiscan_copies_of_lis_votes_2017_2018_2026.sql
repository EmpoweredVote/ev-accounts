-- CA_0724_va_legiscan_copies_of_lis_votes_2017_2018_2026.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-10 (bill-history follow-ups run 4, C2).
--
-- =====================================================================================================================
-- CA_0724: delete 203 LegiScan member votes in VA that repeat the same member's vote on another LegiScan record of the same LIS vote
-- =====================================================================================================================
-- WHY (todos/2026-12-09-bill-history-9x-va-legiscan-superseded-copies.md, run 4): LegiScan keeps, for some LIS votes, a second
-- roll call on the same bill and day (an earlier tally, other wording, or a plain repeat). Members linked to both hold two rows
-- for one vote. Same rule as CA_0664, CA_0694-CA_0696, CA_0707 and CA_0711: a copy row is deleted only where the same member
-- holds a row on the kept roll call; copy rows of members the kept roll call lacks are kept (here: none).
-- 2017/2018: 5 of the 12 groups run 3 left undecided, read on LIS's legacy vote pages (names by position).
-- 2026: LIS's own data files for the session (lis.virginia.gov/data-files: HISTORY.CSV lists each vote with its vote id, VOTE.CSV
--   names every member's position), read by scripts/bill-history/va-lis-files.ts; LIS lists fewer votes of that motion that day
--   than LegiScan holds, and the copy carries the same names as the kept record (SB361: the names prove which record is which).
--   2025 (LegiScan 2149) was audited the same way and holds no copy of this kind.
--   copy roll call -> kept roll call   bill  date  rows deleted  (LIS evidence; why)
-- VA 2017 Regular (LegiScan 1261), session 9d705aa3-2783-4e59-82dc-677131a466e8: 22 rows
--   legiscan-569007 -> legiscan-569312  HR297  2017-01-19  4 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?171+vot+H20V0024+HR0297; Rules (11-Y 0-N): LIS lists one vote; 569312 = page's 11 yeas; 569007 (12-Y 0-N) adds Toscano yea, whom the page lists abstaining (earlier tally))
--   legiscan-570926 -> legiscan-571233  SB1124  2017-01-25  9 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?171+vot+S03V0140+SB1124; Courts PBI (10-Y 4-N): LIS lists one vote; 571233 differs from the page by Lucas only; 570926 by Lucas and McDougle; no other roll call that day carries 570926's lineup (run-3 decision 3). Lucas on 571233 is still wrong (lead))
--   legiscan-568606 -> legiscan-572432  SB1194  2017-01-18  9 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?171+vot+S03V0165+SB1194; Courts PBI (12-Y 3-N): LIS lists one vote; 572432 = page; 568606 (14-Y 1-N) has Howell and Saslaw yea; no other roll call that day carries its lineup (run-3 decision 3))
-- VA 2018 Regular (LegiScan 1519), session 107321ad-834f-4633-9194-483201d76e66: 12 rows
--   legiscan-691430 -> legiscan-692340  HB1156  2018-01-31  4 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?181+vot+H09V0044+HB1156; Education (22-Y 0-N): LIS lists one vote; 692340 = page; 691430 (21-Y 1-N) has Boysko nay (earlier tally))
--   legiscan-708365 -> legiscan-708769  SB267  2018-02-22  8 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?181+vot+H12V0208+SB0267; HWI with amendment (22-Y 0-N): LIS lists one vote; both LegiScan records carry the same 22 names; 708769 has LIS's text, 708365 says "with amendments")
-- VA 2026 Regular (LegiScan 2237, weekly feed), session b09a12bf-0deb-488c-a3be-644d32ce0599: 169 rows
--   legiscan-1616571 -> legiscan-1616572  HB1188  2026-01-23  5 rows  (LIS 20261 VOTE.CSV H20001V2610315; subcommittee (5-Y 0-N): LIS lists one vote "with substitute"; 1616571 says "recommends reporting", same 5 names)
--   legiscan-1630173 -> legiscan-1630172  HB1398  2026-02-11  22 rows  (LIS 20261 VOTE.CSV H02V2612915 H02V2612924; Appropriations with substitute (22-Y 0-N): LIS lists two votes, LegiScan three with the same 22 names; 1630173 repeats 1630172 (pattern of SB361); 1642128 kept as LIS's second vote)
--   legiscan-1623708 -> legiscan-1623707  HB49  2026-02-04  7 rows  (LIS 20261 VOTE.CSV H02001V2611773; subcommittee (6-Y 0-N): LIS lists one vote; LegiScan three, same names)
--   legiscan-1626844 -> legiscan-1623707  HB49  2026-02-04  7 rows  (LIS 20261 VOTE.CSV H02001V2611773; subcommittee (6-Y 0-N): LIS lists one vote; LegiScan three, same names)
--   legiscan-1633706 -> legiscan-1633705  HB613  2026-02-13  22 rows  (LIS 20261 VOTE.CSV H02V2613259 H02V2613261; Appropriations with substitute (15-Y 7-N): LIS lists two votes, LegiScan three with the same names; 1633706 repeats 1633705; 1642016 kept as LIS's second vote)
--   legiscan-1620485 -> legiscan-1620484  SB331  2026-01-21  14 rows  (LIS 20261 VOTE.CSV S12V418; rereferred (15-Y 0-N): LIS lists one vote; LegiScan two, same names)
--   legiscan-1634677 -> legiscan-1634675  SB361  2026-02-16  39 rows  (LIS 20261 VOTE.CSV SV445 SV448; passed (23-Y 16-N): LIS lists two votes that differ on Stanley and Diggs; 1634675 and 1634677 both carry SV445's names, 1642255 carries SV448's)
--   legiscan-1619397 -> legiscan-1619394  SB462  2026-01-29  39 rows  (LIS 20261 VOTE.CSV SV133 SV139; passed (40-Y 0-N): LIS lists two votes, LegiScan three with the same names; 1619397 repeats 1619394; 1642144 kept as LIS's second vote)
--   legiscan-1620463 -> legiscan-1614219  SB45  2026-01-15  14 rows  (LIS 20261 HISTORY.CSV SB45 1/15/2026; Incorporated by Transportation (SB13-DeSteph) (14-Y 0-N): LIS's history lists the action once; LegiScan two records with the same 14 members and positions)
--
-- The copies are also listed in data/bill-history/roll-call-copies.tsv (decision copy), so the supplement (listed_copy) and
-- the weekly job (weeklyGuard.ts) never write them again.
--
-- OLD VALUES / ROLLBACK: every row deleted here is saved whole (row_to_json) in
-- .planning/research/bill-history/followups/va/fu4-c2/ca0724-rollback.jsonl (read 2026-12-10 before apply). Restore:
-- INSERT INTO essentials.legislative_votes SELECT * FROM json_populate_recordset(NULL::essentials.legislative_votes, <rows>).
--
-- GATES: PRE — every staged row is a LegiScan row of its session on its named copy roll call, and its named twin is the same
--   member's row, same bill and day, on the named KEPT roll call. POST — no staged row remains; every twin remains.
--   Every statement reads by primary key only (EXPLAINed before apply; run-4 rules 6 and 10).
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0724_va_legiscan_copies_of_lis_votes_2017_2018_2026.sql
-- =====================================================================================================================

BEGIN;

CREATE TEMP TABLE ca_0724_rows (id uuid PRIMARY KEY, twin uuid NOT NULL, rc text NOT NULL, kept text NOT NULL, sid uuid NOT NULL) ON COMMIT DROP;
INSERT INTO ca_0724_rows (id, twin, rc, kept, sid) VALUES
  ('6c493b24-73ce-468e-a7bc-e53ae23e4c16', '21a3c7bf-ea67-4925-a96d-3e72f3bb442f', 'legiscan-569007', 'legiscan-569312', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('ddfa7c12-ab2e-429e-9e56-c0cfd87f3310', '19945999-0827-42c9-8db2-a505daf06a3e', 'legiscan-569007', 'legiscan-569312', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('29562656-9f51-46ae-96d2-30d8cda3f7a3', 'a08a7fbd-c007-42e4-8c05-0f9742ccc614', 'legiscan-569007', 'legiscan-569312', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('79cb501d-2312-4080-a07c-50bd6e0c7fbb', 'e0b2f33a-d5a4-4f52-9262-cc358bbbca47', 'legiscan-569007', 'legiscan-569312', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('cd5e7a30-3629-4bfc-a3fc-fd80a55ace1b', '297522cc-8768-4a6f-8357-fe2fefcde84b', 'legiscan-570926', 'legiscan-571233', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('be8e5cc0-6387-406e-b56b-4d06db390dca', '60e4570b-b899-40d7-aa74-8a3e3d1d6a27', 'legiscan-570926', 'legiscan-571233', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('32c6da15-e373-4c2f-9162-f65006874e79', '63e1f3da-e48b-4567-af29-63a82837680f', 'legiscan-570926', 'legiscan-571233', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('1c05c02f-9ffe-4520-a13c-ed5a5478aa36', '27fe55f8-0b05-4996-bd0d-ae9b61efb1a5', 'legiscan-570926', 'legiscan-571233', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('bd059d20-0221-48cf-9691-a3423aceb064', '401528a6-642d-4bd3-a94a-082458f64abd', 'legiscan-570926', 'legiscan-571233', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('7f0cd78f-b77a-42e3-af92-3ed4cb4d4fee', 'fced0294-aeb0-4e2b-9f99-3d362c79dbd0', 'legiscan-570926', 'legiscan-571233', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('3316da85-9b86-4906-b412-4beba4f5dee3', '13b8fd4b-9e98-41fe-89ec-bea94c5a744e', 'legiscan-570926', 'legiscan-571233', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('f71fe81a-5826-4772-834a-74ac4a97b4fa', '1e7ba21e-f70e-4aeb-b21e-47e3994eb79b', 'legiscan-570926', 'legiscan-571233', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('2b5d5999-9550-47e0-9f8d-c4bd679e0cc4', '8138f8e3-c17f-43f1-997c-8f0c53e12999', 'legiscan-570926', 'legiscan-571233', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('d94d0cd3-db89-406d-9e02-011231ff2d7b', '0c26a6c8-face-47f2-bf19-9216be88abbc', 'legiscan-568606', 'legiscan-572432', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('fec704b5-b485-4fe6-859c-94540e5f7cea', 'a777a977-bb89-4b16-9f72-cdd09f9f339b', 'legiscan-568606', 'legiscan-572432', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('ba089d80-cb13-42ce-9dcc-df953edbb652', '5f2c835b-3974-43f9-be52-0b0f0d9ff59e', 'legiscan-568606', 'legiscan-572432', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('405b0251-ba0a-4a17-9605-057866077762', 'c88b3776-3642-474c-9766-c64c0e85f82a', 'legiscan-568606', 'legiscan-572432', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('bb24a8b3-7115-4e99-ba6e-3075cfa9842e', '24e1b5f9-198b-4229-87ce-193d5212848f', 'legiscan-568606', 'legiscan-572432', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('2b205ad5-3ff2-42d9-b95d-a4a3ad7c9526', '4d946fcf-eb8f-449f-aa13-0cd2d78347b5', 'legiscan-568606', 'legiscan-572432', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('155553b3-cff6-4473-a7b7-5ffa7cf8bbaf', 'ab1ec022-5bfa-4dca-ab1d-e2d36ca66018', 'legiscan-568606', 'legiscan-572432', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('593160c8-43e7-40f4-a8f1-e8a9d9b90d55', 'fe226546-edb7-435a-ab6b-f0d57315d935', 'legiscan-568606', 'legiscan-572432', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('6849ae36-0eb8-467a-8915-93d665dd8acf', '1bb2245f-7367-4bde-ad51-877a93ae4bd3', 'legiscan-568606', 'legiscan-572432', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('4b28f297-23b0-4e8e-a009-be9f613ac51f', 'ba7dcc52-9328-4372-81a2-0733846863c3', 'legiscan-691430', 'legiscan-692340', '107321ad-834f-4633-9194-483201d76e66'),
  ('ff13e53e-9bac-4acd-98d1-c90ee68e24ee', '69e1c99c-2800-4442-b57d-823e038bec49', 'legiscan-691430', 'legiscan-692340', '107321ad-834f-4633-9194-483201d76e66'),
  ('cf99b812-250d-4f66-aeaf-05d94541ef08', '9ec1b18d-00fc-4108-8fc0-a0a3722ce2b0', 'legiscan-691430', 'legiscan-692340', '107321ad-834f-4633-9194-483201d76e66'),
  ('817a558d-f9c8-4640-b73f-7edef97d5ef6', '9705a4a6-98ba-450e-8266-a73af9431d9a', 'legiscan-691430', 'legiscan-692340', '107321ad-834f-4633-9194-483201d76e66'),
  ('64e4e5bb-e2a3-49dc-960d-1d60cd559184', '66960320-7fb0-4361-aba9-5d012e686477', 'legiscan-708365', 'legiscan-708769', '107321ad-834f-4633-9194-483201d76e66'),
  ('c910e773-af9a-4f9b-a69b-7c8e7195d668', 'f7b382c3-494b-44e5-8857-9ed318e4d158', 'legiscan-708365', 'legiscan-708769', '107321ad-834f-4633-9194-483201d76e66'),
  ('ec76fee6-4716-452a-bb86-f47a07bece19', '5ee7a0ef-7511-4139-ac61-f715c0a9582d', 'legiscan-708365', 'legiscan-708769', '107321ad-834f-4633-9194-483201d76e66'),
  ('f9fbf8c3-0bd2-4113-8db7-237ae6dcb6d1', '57a81a03-3ffb-49e1-a148-e7286a4e065a', 'legiscan-708365', 'legiscan-708769', '107321ad-834f-4633-9194-483201d76e66'),
  ('200005a5-8e94-45d8-afe7-f0bce5be16de', '8aa73d25-54f5-4604-b0ff-039dca8560e7', 'legiscan-708365', 'legiscan-708769', '107321ad-834f-4633-9194-483201d76e66'),
  ('43f21f58-03e8-425b-8e33-5b4d7abc1ef5', '3b1deefc-471d-47b4-a981-980ccf362f53', 'legiscan-708365', 'legiscan-708769', '107321ad-834f-4633-9194-483201d76e66'),
  ('55310d2b-3039-408a-91cb-291d6d638621', '2e46b3d1-bd74-4df3-ac89-a007e89cc855', 'legiscan-708365', 'legiscan-708769', '107321ad-834f-4633-9194-483201d76e66'),
  ('2cf7b70c-ef08-4520-992b-bc9ca140e38a', '1d8cb269-c31a-4372-87eb-4ee9a47d2fb4', 'legiscan-708365', 'legiscan-708769', '107321ad-834f-4633-9194-483201d76e66'),
  ('118759b9-2c2e-41cf-a5ba-c37883bf323b', '5ee3dbb6-7cf3-4bf6-9ccc-7e513eb32d72', 'legiscan-1616571', 'legiscan-1616572', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('a80a7e0b-6b6a-4c18-a726-be2f9ff357df', '51b1cb28-ca50-4b56-858e-2e35e05693d9', 'legiscan-1616571', 'legiscan-1616572', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('374b5cfb-d90e-425e-8276-64bda44febf2', '4750200c-8cbf-46df-8100-3d685e0d39b2', 'legiscan-1616571', 'legiscan-1616572', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('302a2204-b86a-4a75-83d1-fd52a08e66e7', '9f052071-aead-4d23-95a8-3bf24222ccf7', 'legiscan-1616571', 'legiscan-1616572', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('156f968b-ed23-4d07-8e3c-4df0e37cb9cd', '31fa5eff-2bde-4ec8-8039-f66ccb594ab6', 'legiscan-1616571', 'legiscan-1616572', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('3897ba5c-adde-4617-b33d-d1776b016a70', '8e941007-f74e-48c5-a0c3-35bf16cbf379', 'legiscan-1630173', 'legiscan-1630172', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('030f68a1-be99-4ad5-8078-d95bc1afeeb2', '71d056d5-e733-4c2e-b338-6fac4733853f', 'legiscan-1630173', 'legiscan-1630172', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('3d306f07-e0a2-4976-a3e4-85de9a6b5a2e', '3a30980f-df41-4d8f-9e69-41dcb832fdfb', 'legiscan-1630173', 'legiscan-1630172', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('ad10dd99-c9d6-4749-a790-933474ea4ca7', '0fd386b8-9282-4461-b61e-bee013ed0a06', 'legiscan-1630173', 'legiscan-1630172', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('00c13200-3b3b-43b8-8b0e-7bf50ca1fbaf', 'f039e7c8-eace-439b-93a1-8a30d404dcd2', 'legiscan-1630173', 'legiscan-1630172', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('7b176415-2bdb-43ca-aac5-38dd6b143d0d', 'b1d48183-ad06-48e5-96ec-dace2aa3f8be', 'legiscan-1630173', 'legiscan-1630172', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('0d2cd910-1929-4768-9412-2854dda2e920', '7d818e71-ad59-484e-b292-d3b9a9fa1eed', 'legiscan-1630173', 'legiscan-1630172', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('b8966c7d-515e-417c-aea6-cf296b0858b4', '518dd177-2197-417b-a02b-55b47000bc8b', 'legiscan-1630173', 'legiscan-1630172', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('583a1246-1547-41a2-baa6-8903dec29c07', 'ea5404df-c49a-4acf-b56f-20ae1cbef67b', 'legiscan-1630173', 'legiscan-1630172', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('4aa85bab-9170-4085-bdc0-2e86770bdd14', '65b4d810-c60e-4141-807e-ed6029c96ff3', 'legiscan-1630173', 'legiscan-1630172', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('5abd037f-db12-4b3f-9b31-1cba804e806c', '8a3c1c77-d62f-4a91-b337-cb3cc391d04b', 'legiscan-1630173', 'legiscan-1630172', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('de2e6b0c-ceb5-4731-b199-65c751ccfa95', '638b50c5-75f7-4149-91c1-18cfda362172', 'legiscan-1630173', 'legiscan-1630172', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('ff1cf5dc-5417-487f-bb5f-2bda96ca2f7d', '616ab6f1-ab9e-41ed-a45c-1329ee2f1c6d', 'legiscan-1630173', 'legiscan-1630172', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('c39f2a52-dc4e-47b3-a7d0-afb2e20b5d9e', 'aa5ef126-4697-4f1c-8cb1-cd6ecb420cf3', 'legiscan-1630173', 'legiscan-1630172', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('aac9e12d-4314-4f69-9d57-1aa0849ac08b', '67c7b3c1-26a3-4084-a85c-01139c7f68e6', 'legiscan-1630173', 'legiscan-1630172', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('43b1083a-ee64-434f-b452-786fa282641f', '60e4bd67-1e39-4118-9f46-d319e22a9d82', 'legiscan-1630173', 'legiscan-1630172', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('9f59d241-539c-4fa9-9080-f082cfd8b5bc', 'f465af21-36c4-465c-aaa9-73732bae37f0', 'legiscan-1630173', 'legiscan-1630172', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('0aff4b9b-75ec-40fe-97f6-0994e06676e5', 'a5e4edba-25a3-4296-b1b1-e6e71c4e4ba1', 'legiscan-1630173', 'legiscan-1630172', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('2d60b5fc-a6e0-4773-9df1-7ba539539344', 'aea6d0b2-ec82-44a8-b8a0-f1a6b06bb3d1', 'legiscan-1630173', 'legiscan-1630172', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('01708be2-1204-4a2f-a96a-8d805ec0a1fe', '2ec2d2a8-dd75-4581-ae4d-a974b560f2af', 'legiscan-1630173', 'legiscan-1630172', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('266a3837-34ce-4e51-83da-3146f9def204', 'ec9325e5-36c4-43ed-9ddb-95d84843b2d4', 'legiscan-1630173', 'legiscan-1630172', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('6fc02dc2-2a31-4a48-b934-a8bc775ba831', 'b7edef6a-644b-44b3-9f9b-c7af57747c95', 'legiscan-1630173', 'legiscan-1630172', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('48d65848-75d2-4210-a0eb-b6f6d93c89fc', '89b571a6-03d6-4578-89f0-22f992342209', 'legiscan-1623708', 'legiscan-1623707', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('befe3da0-be63-4634-8a8f-88f37815a1d3', 'd29b4a81-828d-4218-90fb-9cad67638e4a', 'legiscan-1623708', 'legiscan-1623707', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('68a81972-f847-4446-8ba0-c7a1f8d1d697', '4cd7baa5-0e83-45dc-a6b6-8a4d6a5aabb5', 'legiscan-1623708', 'legiscan-1623707', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('5ee387ec-7305-4117-9bd7-d28f003fc0e5', '37bf0284-99a6-4f2a-a7c4-f9f24a20a7f9', 'legiscan-1623708', 'legiscan-1623707', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('3752815b-94d7-4918-a32e-e0b33183be80', 'b0f91430-697d-4220-8c96-d66a77e2506a', 'legiscan-1623708', 'legiscan-1623707', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('6f240f38-6d0f-4fdd-8a03-8e1a9d8d2ac8', '4ab7ad2d-8831-4494-9523-2a39de8fb464', 'legiscan-1623708', 'legiscan-1623707', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('b72fdd54-9c0e-40b8-b9cd-2bfe412cca96', 'd5f58b28-0345-45bd-b430-323e47a1985a', 'legiscan-1623708', 'legiscan-1623707', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('9738938f-48d5-4570-83e4-b913c773f661', '89b571a6-03d6-4578-89f0-22f992342209', 'legiscan-1626844', 'legiscan-1623707', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('0b2e3e8d-0247-4c5a-9618-cbb49391cf51', 'd29b4a81-828d-4218-90fb-9cad67638e4a', 'legiscan-1626844', 'legiscan-1623707', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('4699a375-7e3a-4093-a29c-ae6d935cbe3e', '4cd7baa5-0e83-45dc-a6b6-8a4d6a5aabb5', 'legiscan-1626844', 'legiscan-1623707', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('ac239437-a0f8-495a-a2ea-5a2c256546ab', '37bf0284-99a6-4f2a-a7c4-f9f24a20a7f9', 'legiscan-1626844', 'legiscan-1623707', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('1caa8258-3dd1-44ef-bdee-3ec74ac448ec', 'b0f91430-697d-4220-8c96-d66a77e2506a', 'legiscan-1626844', 'legiscan-1623707', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('28bab1ea-8ad9-4228-ab9d-6d4e3cc335fd', '4ab7ad2d-8831-4494-9523-2a39de8fb464', 'legiscan-1626844', 'legiscan-1623707', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('74974fb1-cdf7-4218-867c-bfe3666c5884', 'd5f58b28-0345-45bd-b430-323e47a1985a', 'legiscan-1626844', 'legiscan-1623707', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('6a88d6ff-4c3c-449a-b0b1-f84e7a4c3f65', 'e36274ce-3f1a-4d33-90ae-db7e23543ab0', 'legiscan-1633706', 'legiscan-1633705', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('3af99e13-ff8f-4fd7-a389-2be86e70306b', '286f5eda-6e9b-4bac-ba65-f4f08671292d', 'legiscan-1633706', 'legiscan-1633705', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('a0615440-ec4d-4c56-be62-1fae729caac5', '3e5799ea-a5ff-49b4-b8d3-0b7db5e37202', 'legiscan-1633706', 'legiscan-1633705', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('f7e6f5c2-ee94-4ad6-8dd8-7d3abc984736', 'dd73db49-d0c6-4b15-a448-9bea0470e282', 'legiscan-1633706', 'legiscan-1633705', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('169644fc-faa0-4f71-a6ba-b56d3147da67', 'ebddf7e0-5a45-4eea-bf48-2b1447f9972c', 'legiscan-1633706', 'legiscan-1633705', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('6df39d2d-47b4-4ccd-b090-2c1180b3c74e', '776ffd38-e5e6-46f5-bceb-3aec23df7309', 'legiscan-1633706', 'legiscan-1633705', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('8a8de5f9-66dc-41d0-8e6a-10f015deaf49', '17673935-ee58-4521-9070-4cea7f56d850', 'legiscan-1633706', 'legiscan-1633705', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('7f4f0079-44ff-4efb-a126-575b6af3ba44', 'eddae7c1-4a5f-4221-b767-d8b28ddb11f2', 'legiscan-1633706', 'legiscan-1633705', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('90eaa013-9f5c-4f92-ae2e-efc87eaa0502', 'c1f00a70-f58e-4946-bc4a-f24809fb23de', 'legiscan-1633706', 'legiscan-1633705', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('fb7d225c-5a5f-47c0-8125-806faeb0c7fb', '3e1c7d2e-d5e1-4786-9437-fc7cb9b749d8', 'legiscan-1633706', 'legiscan-1633705', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('34dd0f5b-609f-4e1e-b9c8-2c6c58ffff60', '5516cf59-7f00-4f28-9dca-888a21a0a15a', 'legiscan-1633706', 'legiscan-1633705', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('dd32936a-b5f2-4bb8-b4c4-f96ec022f478', '91244ff2-1a73-4879-9cf0-d6411a4b79b2', 'legiscan-1633706', 'legiscan-1633705', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('a44e9141-1bf7-4e5d-872f-ac4d7b21d99c', '48ad658a-4d81-404f-8e38-ef3c49a27438', 'legiscan-1633706', 'legiscan-1633705', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('989d891a-a057-4bab-8f1a-f6ce0c087c30', '8c549bc2-e876-474c-a7e5-9dacbbc629f6', 'legiscan-1633706', 'legiscan-1633705', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('910b9d59-e48c-4373-81b4-cc9405f6c576', 'bfbe05fb-c610-4b97-8f3b-5a4e79f24bce', 'legiscan-1633706', 'legiscan-1633705', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('d3a0486b-1b15-4540-b5b9-818cd0c21f41', 'e010c1cb-d35e-4e38-bfe4-55de93683cb9', 'legiscan-1633706', 'legiscan-1633705', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('c31af713-4755-4c78-bd50-89808c5fdac5', '446278fe-b9a4-4138-a79b-4e23c0da23b0', 'legiscan-1633706', 'legiscan-1633705', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('0b6c9981-f1dd-43c3-992f-f6e6e5cc3691', 'ffcfaf59-f93b-47ed-8afb-6206f16f62ec', 'legiscan-1633706', 'legiscan-1633705', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('97726a3f-fe5a-47cc-bb54-9b15a2aa2d95', '70505c19-8d32-41d0-b634-67294a362d1c', 'legiscan-1633706', 'legiscan-1633705', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('c6854002-1d82-4d51-82e5-89fd6cb60770', 'aa484dad-5ead-4f90-b54c-8437c5b5db45', 'legiscan-1633706', 'legiscan-1633705', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('7a3ba012-5d73-4f25-a1b0-4c0dd08926da', '6f822988-df5d-42c0-b757-f045aed5bd74', 'legiscan-1633706', 'legiscan-1633705', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('1bf0cebd-949f-486a-b50b-1c5a5793b7ac', '01b8c695-ae97-40cd-95f5-80b694c01286', 'legiscan-1633706', 'legiscan-1633705', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('db65ba61-92b7-41a7-9497-90f0e5761c3e', '7c93872d-4075-4858-9be2-f50ff7ee973d', 'legiscan-1620485', 'legiscan-1620484', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('d20bbaea-d85d-4612-8ebf-8831ddafb119', 'ea0ba60c-f8b1-4fee-be7e-c606a586088e', 'legiscan-1620485', 'legiscan-1620484', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('3a02ff85-e8d0-4356-8995-347c1124536d', '11ecdcc9-591e-41f3-becc-a28840f0f17d', 'legiscan-1620485', 'legiscan-1620484', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('ef46e78c-cb43-4356-b892-dfd6a7a473f8', '35a993c9-7560-4672-90f5-7cede09e4143', 'legiscan-1620485', 'legiscan-1620484', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('b53f39f4-d97b-404f-91b5-598a08fa8d9f', '66f27cb6-764d-4b21-b10a-b213abeddebb', 'legiscan-1620485', 'legiscan-1620484', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('c9ad7f54-c82e-4864-8eaf-195807a138fe', 'bea494f3-63cf-41d6-b052-002c89894002', 'legiscan-1620485', 'legiscan-1620484', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('5d888472-0d89-4e2b-a84e-d1415b426aeb', 'ff74a913-568e-44aa-b025-593a39002052', 'legiscan-1620485', 'legiscan-1620484', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('2f24ba42-c15e-49c9-ada8-1aeb9169b71c', '715bbc7c-62d8-42ba-9f40-905ac4ba27b0', 'legiscan-1620485', 'legiscan-1620484', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('18169178-263d-45d5-82a8-1ca2e36a2df5', '6bf34226-2419-43df-ae78-6fbdcf41adb7', 'legiscan-1620485', 'legiscan-1620484', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('01395843-7722-4430-88f2-3e7c36c89721', '81416a8f-8142-420a-a073-56814186cc28', 'legiscan-1620485', 'legiscan-1620484', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('18493ba2-ab26-4e56-bd50-1fea5153cb76', '0e2b98fd-9347-4a4e-b2ce-77369787dfab', 'legiscan-1620485', 'legiscan-1620484', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('f2df700e-6826-4f58-a562-a035df967dea', '92d6964e-a641-403f-bb6e-3304343b4792', 'legiscan-1620485', 'legiscan-1620484', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('42a2e647-4638-4622-9853-89978b9c9016', '27dca705-8855-436b-9f72-c3056346c260', 'legiscan-1620485', 'legiscan-1620484', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('926e1605-0dca-4721-afdd-b8d3cf77e8d9', '38bb1c7b-85a2-4956-b3cd-3acdf3b9c3a7', 'legiscan-1620485', 'legiscan-1620484', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('0cd2e5ed-0b68-49ba-8fb0-fed8633e2472', '4dd8ce46-e9db-42d2-a46f-d84e63513600', 'legiscan-1634677', 'legiscan-1634675', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('59f2e16c-1ac3-4392-bfad-3450f4a175fe', 'bbd37a97-8bc4-43ec-8274-bc4c5fa419ef', 'legiscan-1634677', 'legiscan-1634675', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('fca1171b-d36d-4b28-8414-618ed9e32a9a', '01cc3316-b721-451c-881d-9f6f446eb503', 'legiscan-1634677', 'legiscan-1634675', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('07682db6-890a-4cfd-a34e-edbeeb36e45b', '22e74751-bae1-4c5f-903c-a9202a72c53e', 'legiscan-1634677', 'legiscan-1634675', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('435633cc-f016-41c7-a394-602d094ff41a', 'fdeaa66d-6fcb-4164-8e56-1c7929d4b6c0', 'legiscan-1634677', 'legiscan-1634675', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('f7991634-5dea-4af0-96fb-72b6e64c8630', '3e5c8413-0be8-4210-8f17-24c81e48ec1f', 'legiscan-1634677', 'legiscan-1634675', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('a02aaac4-cc32-4475-8c00-ceb45337dc1b', '87485c72-e4b8-4cca-a790-7b6f4b8e4ab4', 'legiscan-1634677', 'legiscan-1634675', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('b9aa3dd9-ae0f-4753-890e-a1269e0d43fe', '5b9dab64-d95a-4c3f-bb92-d2649e27b03a', 'legiscan-1634677', 'legiscan-1634675', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('53830260-39e5-4a19-a57e-1047410b9f2c', '66c2609f-f188-4697-a505-b35a42626537', 'legiscan-1634677', 'legiscan-1634675', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('bb0aca3b-8768-4f0e-8f16-aa38a05110bc', 'afe781a5-948e-4c8e-bb57-b57fef7002db', 'legiscan-1634677', 'legiscan-1634675', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('6b98ec7b-c77b-4580-a163-2e30c9089eea', '02fed65b-557a-46ad-8e1f-ed6eae8499a1', 'legiscan-1634677', 'legiscan-1634675', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('df8abb9e-7889-46c7-a5fa-b73ee1e1e859', 'a2944253-796b-453e-a98d-4552b1c2db71', 'legiscan-1634677', 'legiscan-1634675', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('544a6534-2631-4f61-b9bd-9aba2b836be7', '747bb54f-51a3-44cb-8b3b-7253cf5a3f14', 'legiscan-1634677', 'legiscan-1634675', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('dd8edfa2-b69d-4a22-a309-edb2958cdb56', '144d6f4b-87a9-4ec3-a45b-54eae51edef0', 'legiscan-1634677', 'legiscan-1634675', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('769cdaf1-436f-409a-b425-47acb5ead881', '849d54af-fac4-4d5d-81e5-219fad7f6908', 'legiscan-1634677', 'legiscan-1634675', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('c6238e8d-0cbf-44c0-a218-d71fbbf21613', '75618436-2275-4753-9a12-b362300cd0a1', 'legiscan-1634677', 'legiscan-1634675', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('6267115e-1ddd-4944-b826-91c9d7e6fd62', '07c8e856-d94f-422d-a81e-bac9f2e59df0', 'legiscan-1634677', 'legiscan-1634675', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('050d0f9c-bc2e-4e39-9b36-7a8c1d9a77b1', 'f970a7b7-169f-48d9-b42b-606a87bc82be', 'legiscan-1634677', 'legiscan-1634675', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('c06b3902-feb4-4ba6-87cd-46a47d3da448', '812e617b-764b-402b-89d3-c753a96924b0', 'legiscan-1634677', 'legiscan-1634675', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('5f1f95d1-d406-46f2-a95e-95926291ebd5', '4baae658-b7bf-42ea-968e-b676c1095816', 'legiscan-1634677', 'legiscan-1634675', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('85950244-de3b-422c-96fd-f295a5193a0a', '6c9af462-ce07-43c8-8254-b1ebe63f4617', 'legiscan-1634677', 'legiscan-1634675', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('e68153d0-1dee-4472-8edc-dfdef959abea', 'c0b56e5b-788e-41a4-b3ff-6fad2371a380', 'legiscan-1634677', 'legiscan-1634675', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('229189b4-f4ab-4948-8c36-e41d121246eb', 'b18cc9da-ee9e-45f8-84a0-de74b0995554', 'legiscan-1634677', 'legiscan-1634675', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('dadf2346-2fc9-4043-a177-8bd8b472f3c8', 'e295cc95-5fb0-4738-aa97-1c17eed6affc', 'legiscan-1634677', 'legiscan-1634675', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('eb67c687-1513-4c4f-a051-67cb0c5f09ef', 'f6107ba1-9e81-4664-9517-e9f29f6e01fb', 'legiscan-1634677', 'legiscan-1634675', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('7e1ff83f-4a43-44a8-adff-5ac8103fe571', '59a2fe57-8882-468d-a2da-cc401b0014ee', 'legiscan-1634677', 'legiscan-1634675', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('50b2f5c1-4ae9-4c9a-907e-7157bc2b2380', '4a07f36b-76a3-4a76-ad19-c744b45a3ab5', 'legiscan-1634677', 'legiscan-1634675', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('aef888db-7369-45cf-9e0f-3877c8b8d8d9', 'f8c75e9d-7bad-410c-a38b-12782ac30acf', 'legiscan-1634677', 'legiscan-1634675', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('eaaa3601-8aba-4f50-b215-8ad42d1708fb', '06607ceb-502b-4738-b390-e0b2855395fe', 'legiscan-1634677', 'legiscan-1634675', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('a2f156e8-b6dd-49de-bcc2-2a145c736cd9', '36cb7b0f-2b82-417c-83c3-18c3dacb04a6', 'legiscan-1634677', 'legiscan-1634675', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('273ff709-aaef-44e6-90d0-50aa7935c3d7', '4eb47237-114b-4ea4-96ef-48c63f2b0334', 'legiscan-1634677', 'legiscan-1634675', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('9f16f097-f7b5-41cc-9971-b802060a3c94', '0127311f-20bd-406d-bfc6-816930558fba', 'legiscan-1634677', 'legiscan-1634675', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('0ded3b0f-5da1-413a-b1ce-21a84bc2aa1d', '595d3bb0-d8b5-433c-8610-943c8f9dec86', 'legiscan-1634677', 'legiscan-1634675', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('b9347ce0-33fe-43fd-b6bc-cdaa71b85689', '77de26a8-67d9-457a-aa3a-faac9b4156d9', 'legiscan-1634677', 'legiscan-1634675', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('2f4cace7-1f29-497a-9a5c-2a525dc01e02', 'ccf412a2-136e-45da-bab7-878c7c11268b', 'legiscan-1634677', 'legiscan-1634675', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('0693093a-ee0f-454f-ad2a-b382e397affa', '03755827-1f32-44eb-a32d-27444ce159ac', 'legiscan-1634677', 'legiscan-1634675', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('86393cec-0434-4752-aca4-916667f87cec', 'f9e2e9a5-208d-4996-8d07-1d9c20c3398f', 'legiscan-1634677', 'legiscan-1634675', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('68245c03-f1c3-4a21-ba1e-e2412f25477f', '949a00d9-6500-4b11-844e-1db3fa900a1f', 'legiscan-1634677', 'legiscan-1634675', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('b2a2332e-3f5c-468f-8713-d4f62df224d2', '1b1870ea-4104-4c79-9e2a-2863c091d080', 'legiscan-1634677', 'legiscan-1634675', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('74997ce1-f8e4-4043-9a9b-cbb2bef31069', 'fe66f1a5-baf8-4fa9-943c-0f72c67e91e2', 'legiscan-1619397', 'legiscan-1619394', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('8d86b668-0449-4ec3-bcc6-34835c6f0421', '312678e4-cd40-42f9-9bfc-91e1a6474ca3', 'legiscan-1619397', 'legiscan-1619394', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('3ea6c534-50fb-4126-b555-29e990814dec', '68a08220-9365-4fce-828a-70864548b5fa', 'legiscan-1619397', 'legiscan-1619394', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('4dbb48d4-f071-4335-a690-645ec6ed6b13', 'bbc7057d-57e4-4220-a90b-cd481753ad3c', 'legiscan-1619397', 'legiscan-1619394', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('1dd4d1be-ef4f-4850-880a-c32c506cc33e', '491cb5d9-df27-428a-bdf9-59b73a43f0d4', 'legiscan-1619397', 'legiscan-1619394', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('43feb44b-a437-4473-8f54-26e695409a08', '4e937180-c831-4920-9bba-651b86c29ab0', 'legiscan-1619397', 'legiscan-1619394', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('13c35ee0-4d35-4116-b03e-ee1820ac3989', '6835f880-5a75-42e2-8360-fb164c887072', 'legiscan-1619397', 'legiscan-1619394', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('73aed08c-93ad-4568-b40b-fc21d6b54ed1', 'a947fad8-5a64-4bb3-a868-885f7f4b1f12', 'legiscan-1619397', 'legiscan-1619394', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('def21c39-bb01-46a3-882d-e9008b1390d9', '28c52685-c4d7-460b-acb3-724deefb2ddc', 'legiscan-1619397', 'legiscan-1619394', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('2f4242ff-4aa8-4ae8-8920-58be328fab64', '5d1e84f8-dbb1-4639-9dcf-c7e30c98460a', 'legiscan-1619397', 'legiscan-1619394', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('7ed43aa9-3c89-4650-b26a-e933a06a4cdd', '8faa2bf7-1c08-486e-b85e-f5d9e7a9668b', 'legiscan-1619397', 'legiscan-1619394', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('41fa082e-cade-4825-b578-b6cb918b2d0d', 'e3589366-d9c6-41c2-ad7f-cb9a6c89049f', 'legiscan-1619397', 'legiscan-1619394', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('8d2c8bfa-1c7a-4160-86e7-60a8cd3e4798', 'efdcab01-fbac-4938-ac98-a2f128fc3536', 'legiscan-1619397', 'legiscan-1619394', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('3cdeb486-0a52-4355-aa32-cdfe62c80716', '2d19d7a9-c0a8-49d8-a162-a78e93442c9f', 'legiscan-1619397', 'legiscan-1619394', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('7a81ad46-09f3-4533-960f-8c4f9fbe7628', 'b2e3759a-1c0e-4b7c-8611-aebb2cc4de63', 'legiscan-1619397', 'legiscan-1619394', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('67c7ad43-2060-4d29-bf9b-27faf73eab08', '2b7f0b32-7706-491d-8883-167c47176c2d', 'legiscan-1619397', 'legiscan-1619394', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('09f1c4b6-8f2b-463a-afab-f368e2a0127f', '771df866-5b78-45a0-93a3-575a59e81314', 'legiscan-1619397', 'legiscan-1619394', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('79527ccc-a439-41a3-9797-473638e0a57e', 'ea617b36-4f79-4d05-a178-7bbf7ae7dc94', 'legiscan-1619397', 'legiscan-1619394', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('c531ce54-5d0c-4106-ab85-325501b8c4dc', '861e8a4a-5585-406b-9d13-2c8db2864220', 'legiscan-1619397', 'legiscan-1619394', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('aa8cd614-24b2-4a7e-a533-c48aa57315ad', '0b1d5e58-8e81-45f3-a6bc-a09a14acc566', 'legiscan-1619397', 'legiscan-1619394', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('9ef0164a-5d96-4eee-a224-6a6d667f92fc', '3c818f25-73fa-49dd-8941-1f60e4c71b38', 'legiscan-1619397', 'legiscan-1619394', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('de27421e-f998-405f-bb68-809ff69d9488', '0f7da481-9b57-4aff-a23b-79fcc8e87b41', 'legiscan-1619397', 'legiscan-1619394', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('5180f44b-b5c0-4645-85b5-619b6a8247d7', '3da0bf84-b365-482b-896b-ea58dc6d46f3', 'legiscan-1619397', 'legiscan-1619394', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('9f54378d-e357-464f-9f5c-1207f7ee7eb3', 'c098a936-1284-4c2e-82a7-06ea290d1371', 'legiscan-1619397', 'legiscan-1619394', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('eb38ff22-6354-46cc-b02f-09908f3ba73e', 'f3bf0ea3-5828-4f8f-9fca-f197fd0919b4', 'legiscan-1619397', 'legiscan-1619394', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('f35aca6c-2ec8-4e60-8a6a-b87984e8bd66', 'c7e4a6d2-0d30-4df5-a211-325aa8262849', 'legiscan-1619397', 'legiscan-1619394', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('a845049a-fd32-41e9-b68f-67c8c17279f2', '9f0a0de2-0ccd-4ea2-8540-2238ee335c1c', 'legiscan-1619397', 'legiscan-1619394', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('7ee1711e-cb57-46e6-9dad-52a26825362f', 'd2211fc2-9083-48bc-bb9e-e3f7fe23170a', 'legiscan-1619397', 'legiscan-1619394', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('2fddce0c-b47c-4d94-8274-7183aa07ed14', '15d1e640-8abc-4816-b5ed-bd853c620056', 'legiscan-1619397', 'legiscan-1619394', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('78889e41-0185-4aaa-b14a-2f24569f6aaf', '8a4bb1eb-7392-46d8-b577-839633c0a7f5', 'legiscan-1619397', 'legiscan-1619394', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('b7ff4111-52fa-4704-9e82-7b3669aab5ba', 'b9396cfc-b41c-4fce-9715-1216aec15246', 'legiscan-1619397', 'legiscan-1619394', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('42ad8536-f23c-48f5-8120-4c5bdf8bcbf6', '6aa288ab-49f7-44c7-bd72-eb2924e7b419', 'legiscan-1619397', 'legiscan-1619394', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('e2fe883a-4455-40e7-9ecd-5b7024330f84', 'e30cc416-313f-45cb-84af-8dc81a7b7c56', 'legiscan-1619397', 'legiscan-1619394', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('1b854927-eb99-4ee9-8d75-25ef2fd68ab5', 'e6c4da97-cc3d-414d-9aa0-292fb217917d', 'legiscan-1619397', 'legiscan-1619394', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('ed2f8f4e-4d60-48ee-a318-c465d9852f3e', '12142aef-0faf-4583-ae87-d08ce79ca980', 'legiscan-1619397', 'legiscan-1619394', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('db49ff73-a71d-41ec-ae16-dfd8195eb25c', 'e155d56a-e175-4cb3-86a5-41d843a46b08', 'legiscan-1619397', 'legiscan-1619394', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('422a710e-a130-4a35-863e-9afee8d60d9b', '27dcfd03-ca62-485c-835f-20c3313c55ee', 'legiscan-1619397', 'legiscan-1619394', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('85c773cb-af54-427a-a092-fc276d8c8192', '88704c2b-4b9f-4d12-91b0-356d5ed29e90', 'legiscan-1619397', 'legiscan-1619394', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('1b1c5499-2651-4ec8-bbd6-628fe13081d6', '7f1244b0-5eb4-40a9-a2f0-e516f9e208cc', 'legiscan-1619397', 'legiscan-1619394', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('3be5a9a8-7ddb-4786-8749-3a37146bb355', 'ce022418-c7a8-4ed2-aeb8-d5b60a3c2f06', 'legiscan-1620463', 'legiscan-1614219', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('1fabc29c-7baa-4572-b68e-821fdc5814a5', '4b5c5f78-b11c-4342-a02f-a1de43d3c45b', 'legiscan-1620463', 'legiscan-1614219', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('fd95f351-1676-442b-8444-ee362b242322', 'c8135a8a-c43c-40d8-a2fa-a74e75667f34', 'legiscan-1620463', 'legiscan-1614219', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('c077d3b6-85bd-4a1d-8e98-1b29f1ba3c16', 'a5ed8a83-1157-42ed-9e1d-649991680d6a', 'legiscan-1620463', 'legiscan-1614219', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('5e0c1090-c2be-455d-a90e-0540340fce85', 'c78b4868-9122-4ba6-af5f-570f4f5c4ab2', 'legiscan-1620463', 'legiscan-1614219', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('5a8130f5-47d9-4241-9e3a-26c10d0f1e1a', '580dd2a8-6d99-4651-8cf1-496db184713a', 'legiscan-1620463', 'legiscan-1614219', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('bbd812f7-d75f-405a-ab33-4453ecf69ad4', 'e74fd290-ef45-4638-b86b-ef5aaf15acc5', 'legiscan-1620463', 'legiscan-1614219', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('dd9875c8-3528-41a3-a668-1ec24ffea581', '43bddaff-7465-496a-931c-eae481bb25a9', 'legiscan-1620463', 'legiscan-1614219', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('5bab5965-c05b-4d43-aefa-a660ab199aab', '884429d2-9d73-4e12-b882-ab902377af88', 'legiscan-1620463', 'legiscan-1614219', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('289c1c27-9059-44cc-9bc4-a1ac8a9a1416', '0b79acb7-a930-4e33-acc4-79e5a4c1f617', 'legiscan-1620463', 'legiscan-1614219', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('2886d147-fb8f-4d97-9dc4-1174cd6e5385', '342d2566-f928-45ac-8c94-4785f045097b', 'legiscan-1620463', 'legiscan-1614219', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('41ec7949-efb5-4302-bd2a-36f5896d53b1', '051e6a74-3676-4b36-ac99-7e83ccd23f8a', 'legiscan-1620463', 'legiscan-1614219', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('3b1c85c4-6e4f-46c5-ad7d-55af71b33f7f', '56c17e91-b7f1-41bf-b087-50de80b0e124', 'legiscan-1620463', 'legiscan-1614219', 'b09a12bf-0deb-488c-a3be-644d32ce0599'),
  ('b9507ce6-7d43-49d7-86fc-c3c325dd74e5', 'e2be6720-1d35-49c7-8eb0-95688df661b7', 'legiscan-1620463', 'legiscan-1614219', 'b09a12bf-0deb-488c-a3be-644d32ce0599');
ANALYZE ca_0724_rows;  -- the planner then joins by primary key (EXPLAINed: no scan of legislative_votes)

DO $$
DECLARE v_ok int; v_gone int;
BEGIN
  SELECT count(*) INTO v_ok FROM ca_0724_rows c
    JOIN essentials.legislative_votes v ON v.id = c.id
    JOIN essentials.legislative_votes w ON w.id = c.twin
   WHERE v.session_id = c.sid AND v.source = 'legiscan' AND v.external_vote_id = c.rc
     AND w.session_id = v.session_id AND w.external_vote_id = c.kept
     AND w.politician_id = v.politician_id AND w.bill_id = v.bill_id AND w.vote_date::date = v.vote_date::date;
  SELECT count(*) INTO v_gone FROM ca_0724_rows c WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_votes v WHERE v.id = c.id);
  IF v_ok + v_gone <> 203 OR (v_gone > 0 AND v_gone <> 203) THEN
    RAISE EXCEPTION 'CA_0724 PRE: % of 203 rows checked against their kept row, % already gone', v_ok, v_gone;
  END IF;
END $$;

DELETE FROM essentials.legislative_votes v USING ca_0724_rows c WHERE v.id = c.id AND v.source = 'legiscan';

DO $$
DECLARE v_left int; v_twins int;
BEGIN
  SELECT count(*) INTO v_left FROM ca_0724_rows c JOIN essentials.legislative_votes v ON v.id = c.id;
  SELECT count(DISTINCT c.twin) INTO v_twins FROM ca_0724_rows c JOIN essentials.legislative_votes w ON w.id = c.twin;
  IF v_left <> 0 OR v_twins <> (SELECT count(DISTINCT twin) FROM ca_0724_rows) THEN
    RAISE EXCEPTION 'CA_0724 POST: % rows left, % kept rows present', v_left, v_twins; END IF;
  RAISE NOTICE 'CA_0724 OK: 203 VA LegiScan copy rows deleted; kept rows intact';
END $$;

COMMIT;
