-- CA_0696_va_2023_legiscan_copy_rows.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-09 (bill-history follow-ups run 2, A6).
-- APPLIED to prod 2026-12-09 (apply-migration-file.mjs; DELETE=200) under Chris's blanket yes (follow-ups run 2).
--
-- =====================================================================================================================
-- CA_0696: delete 200 LegiScan member votes in VA 2023 Regular Session that repeat the same member's vote on LegiScan's record of the same LIS vote
-- =====================================================================================================================
-- WHY (todos/2026-12-09-bill-history-9x-va-legiscan-superseded-copies.md, item 1): LegiScan keeps, for some LIS votes, a second
-- roll call on the same bill and day (an earlier tally, or other wording). The disk supplement wrote both whole, so each member
-- of such a vote holds two rows. Every stored LegiScan roll call of this session was compared with the bill's LIS history
-- (legacylis.virginia.gov legp604.exe?<code>+sum+<bill>, read 2026-12-09, tools/copies.py); each roll call LIS lists fewer
-- times than LegiScan stores was then read on LIS's vote page (names by position, tools/verify.py): the roll call whose text
-- is LIS's own and whose yeas and nays equal the page is kept; the other is the copy. A copy row is deleted only where the same
-- member holds a row on the kept roll call (CA_0664 rule); copy rows of members the kept roll call lacks are kept.
--   copy roll call -> kept roll call   bill  date        rows deleted  (LIS vote page; why)
--   legiscan-1231501 -> legiscan-1232130  HJ472  2023-01-11  18  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?231+vot+SV0008HJ0472+HJ0472; LegiScan 'Senate: Agreed to by Senate with substitute with amendments (39-Y 0-N)' beside LIS's one vote; same members as the kept roll call)
--   legiscan-1232640 -> legiscan-1233368  HB2095  2023-01-18  13  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?231+vot+H01V0018+HB2095; LegiScan 'House: Reported from Agriculture, Chesapeake and Natural Resources with amendment(s) (22-Y 0-N)' beside LIS's one vote; same members as the kept roll call)
--   legiscan-1233156 -> legiscan-1236737  HB1665  2023-01-19  6  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?231+vot+H0702V0014+HB1665; LegiScan 'House: Subcommittee recommends reporting (8-Y 1-N)' beside LIS's one vote; same members as the kept roll call)
--   legiscan-1233693 -> legiscan-1236672  HB1472  2023-01-20  6  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?231+vot+H0701V0032+HB1472; LegiScan 'House: Subcommittee recommends reporting (9-Y 0-N)' beside LIS's one vote; same members as the kept roll call)
--   legiscan-1234441 -> legiscan-1234811  HB1958  2023-01-23  13  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?231+vot+H08V0060+HB1958; LegiScan 'House: Reported from Courts of Justice with substitute (16-Y 3-N)' beside LIS's one vote; copy differs from LIS's names by 3, kept by 2)
--   legiscan-1234564 -> legiscan-1234638  HB1672  2023-01-23  13  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?231+vot+H08V0061+HB1672; LegiScan 'House: Reported from Courts of Justice with substitute (10-Y 9-N)' beside LIS's one vote; same members as the kept roll call)
--   legiscan-1235406 -> legiscan-1236177  SB851  2023-01-25  4  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?231+vot+S05V0102+SB0851; LegiScan 'Senate: Incorporated by Finance and Appropriations (12-Y 0-N)' beside LIS's one vote; same members as the kept roll call)
--   legiscan-1235443 -> legiscan-1236201  SB985  2023-01-25  4  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?231+vot+S05V0103+SB0985; LegiScan 'Senate: Incorporated by Finance and Appropriations (14-Y 0-N)' beside LIS's one vote; same members as the kept roll call)
--   legiscan-1235600 -> legiscan-1236358  SB1423  2023-01-25  4  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?231+vot+S05V0104+SB1423; LegiScan 'Senate: Incorporated by Finance and Appropriations (14-Y 0-N)' beside LIS's one vote; same members as the kept roll call)
--   legiscan-1235661 -> legiscan-1276378  SB1403  2023-01-25  4  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?231+vot+S05V0471+SB1403; LegiScan 'Senate: Passed by indefinitely in Finance and Appropriations (13-Y 0-N)' beside LIS's one vote; same members as the kept roll call)
--   legiscan-1236622 -> legiscan-1237300  HB2153  2023-01-26  6  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?231+vot+H1101V0028+HB2153; LegiScan 'House: Subcommittee recommends reporting (5-Y 1-N)' beside LIS's one vote; same members as the kept roll call)
--   legiscan-1238872 -> legiscan-1239304  HB2498  2023-01-31  5  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?231+vot+H1104V0031+HB2498; LegiScan 'House: Subcommittee recommends reporting (7-Y 2-N)' beside LIS's one vote; copy differs from LIS's names by 1, kept by 0)
--   legiscan-1238900 -> legiscan-1239305  HB2500  2023-01-31  5  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?231+vot+H1104V0026+HB2500; LegiScan 'House: Subcommittee recommends reporting with substitute (9-Y 0-N)' beside LIS's one vote; copy differs from LIS's names by 2, kept by 1)
--   legiscan-1239002 -> legiscan-1240836  HB1730  2023-01-31  5  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?231+vot+H1103V0020+HB1730; LegiScan 'House: Subcommittee recommends reporting with amendments (8-Y 0-N)' beside LIS's one vote; same members as the kept roll call)
--   legiscan-1239861 -> legiscan-1241287  SB1088  2023-02-01  4  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?231+vot+S05V0225+SB1088; LegiScan 'Senate: Reported from Finance and Appropriations with amendment (16-Y 0-N)' beside LIS's one vote; same members as the kept roll call)
--   legiscan-1240726 -> legiscan-1241633  HB2369  2023-02-02  4  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?231+vot+H1203V0052+HB2369; LegiScan 'House: Subcommittee recommends striking from docket (5-Y 0-N)' beside LIS's one vote; copy differs from LIS's names by 2, kept by 1)
--   legiscan-1240736 -> legiscan-1241746  HB1598  2023-02-02  4  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?231+vot+H1203V0055+HB1598; LegiScan 'House: Subcommittee recommends reporting with substitute (5-Y 0-N)' beside LIS's one vote; copy differs from LIS's names by 2, kept by 1)
--   legiscan-1240744 -> legiscan-1241173  HB1846  2023-02-02  4  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?231+vot+H1203V0058+HB1846; LegiScan 'House: Subcommittee recommends reporting with substitute (5-Y 0-N)' beside LIS's one vote; copy differs from LIS's names by 2, kept by 1)
--   legiscan-1240745 -> legiscan-1241743  HB2368  2023-02-02  4  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?231+vot+H1203V0059+HB2368; LegiScan 'House: Subcommittee recommends reporting with amendments (3-Y 2-N)' beside LIS's one vote; copy differs from LIS's names by 1, kept by 0)
--   legiscan-1240755 -> legiscan-1240793  SB1099  2023-02-02  6  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?231+vot+S04V0191+SB1099; LegiScan 'Senate: Reported from Education and Health with substitute with amendment (14-Y 1-N)' beside LIS's one vote; same members as the kept roll call)
--   legiscan-1240762 -> legiscan-1241257  HB2427  2023-02-02  4  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?231+vot+H1203V0057+HB2427; LegiScan 'House: Subcommittee recommends reporting with substitute (3-Y 1-N)' beside LIS's one vote; copy differs from LIS's names by 1, kept by 0)
--   legiscan-1240785 -> legiscan-1241178  HB2435  2023-02-02  4  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?231+vot+H1203V0056+HB2435; LegiScan 'House: Subcommittee recommends reporting with substitute (4-Y 0-N)' beside LIS's one vote; copy differs from LIS's names by 2, kept by 1)
--   legiscan-1240810 -> legiscan-1241678  HB2374  2023-02-02  4  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?231+vot+H1203V0051+HB2374; LegiScan 'House: Subcommittee recommends reporting with substitute (5-Y 0-N)' beside LIS's one vote; copy differs from LIS's names by 2, kept by 1)
--   legiscan-1240811 -> legiscan-1241679  HB2374  2023-02-02  13  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?231+vot+H12V0121+HB2374; LegiScan 'House: Reported from Health, Welfare and Institutions with substitute (19-Y 2-N)' beside LIS's one vote; copy differs from LIS's names by 1, kept by 0)
--   legiscan-1241618 -> legiscan-1242517  SB1099  2023-02-02  4  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?231+vot+S05V0310+SB1099; LegiScan 'Senate: Reported from Finance and Appropriations with amendment (12-Y 4-N)' beside LIS's one vote; same members as the kept roll call)
--   legiscan-1241722 -> legiscan-1242317  SB1101  2023-02-02  4  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?231+vot+S05V0311+SB1101; LegiScan 'Senate: Reported from Finance and Appropriations with amendment (11-Y 5-N)' beside LIS's one vote; same members as the kept roll call)
--   legiscan-1248473 -> legiscan-1253232  HB2317  2023-02-13  9  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?231+vot+S03V0282+HB2317; LegiScan 'Senate: Reported from Judiciary with amendment (15-Y 0-N)' beside LIS's one vote; same members as the kept roll call)
--   legiscan-1249266 -> legiscan-1252229  SB1302  2023-02-13  5  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?231+vot+H0801V0220+SB1302; LegiScan 'House: Subcommittee recommends reporting with substitute (8-Y 0-N)' beside LIS's one vote; same members as the kept roll call)
--   legiscan-1250564 -> legiscan-1253468  HB1576  2023-02-14  7  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?231+vot+S08V0084+HB1576; LegiScan 'Senate: Reported from Privileges and Elections with amendment (13-Y 1-N 1-A)' beside LIS's one vote; same members as the kept roll call)
--   legiscan-1253987 -> legiscan-1255523  SB1231  2023-02-16  14  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?231+vot+H23V0175+SB1231; LegiScan 'House: Reported from Commerce and Energy (21-Y 1-N)' beside LIS's one vote; same members as the kept roll call)
--
-- The copies are also listed in data/bill-history/roll-call-copies.tsv (decision copy), so the supplement (listed_copy) and
-- the weekly job never write them again.
--
-- OLD VALUES / ROLLBACK: every row deleted here is saved whole (row_to_json) in
-- .planning/research/bill-history/followups/va/mig-2023-rollback.jsonl (200 lines, read 2026-12-09 before apply). Restore:
-- INSERT INTO essentials.legislative_votes SELECT * FROM json_populate_recordset(NULL::essentials.legislative_votes, <rows>).
--
-- GATES: PRE — every staged row is a LegiScan row of this session on its named copy roll call, and its member holds the named
--   row on the kept roll call (same bill, same date). POST — none of the staged rows remains; every kept row remains.
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0696_va_2023_legiscan_copy_rows.sql
-- =====================================================================================================================

BEGIN;

CREATE TEMP TABLE ca_0696_rows (id uuid PRIMARY KEY, twin uuid NOT NULL, rc text NOT NULL) ON COMMIT DROP;
INSERT INTO ca_0696_rows (id, twin, rc) VALUES
  ('0551f90e-3d16-471a-ab89-82452dd1aa81', 'f57fdf7a-24f0-46ab-9766-2ee3383ad995', 'legiscan-1231501'),
  ('222c0b49-c3b2-4644-8613-d6658607754e', '8dd9aa71-9fe9-4395-836f-ce3fdd442681', 'legiscan-1231501'),
  ('2d4b6020-a5c0-4a76-a549-9cca560609b1', 'e63943b3-b5ae-4bb6-b9d4-1f6180325cc2', 'legiscan-1231501'),
  ('47e5e214-7eff-4cad-8aa7-f50160692f4f', 'b9cc9c28-cf33-408d-aa2c-bdbaa239b27f', 'legiscan-1231501'),
  ('5f023931-28b3-4605-be68-502c885505de', 'd7172119-3ee8-4f12-a179-9889ae213320', 'legiscan-1231501'),
  ('67ad1940-6116-475b-8f22-bfa14271eaf1', '5eb3594d-fb54-44e6-b96d-fb314209d5a7', 'legiscan-1231501'),
  ('6ad97375-7e74-4e2e-acf7-aaaa9af326eb', '76322418-dd12-44f8-857e-bcaeda0b0a31', 'legiscan-1231501'),
  ('7a5cd6e3-a9ed-45c2-9d1c-82d713c21274', '1a556dc2-63ce-4a80-87f6-54370be53e05', 'legiscan-1231501'),
  ('7e1975f2-eb5c-44e3-abf7-0543a669404d', 'eecb2368-81f5-461e-b4ce-482e39d7675e', 'legiscan-1231501'),
  ('863249df-2af4-42ba-9422-8e324c5e3604', '6e00370b-27d8-403e-bb5c-7d6d4189639e', 'legiscan-1231501'),
  ('93cf0722-ff3f-412d-b792-b0cbebb010ca', 'e2e5e332-2527-4054-af7e-718ea3032701', 'legiscan-1231501'),
  ('9421214c-82d5-4129-8d85-a7eff5e41655', '14100532-eaed-4a4b-b7dc-e643a717fe9b', 'legiscan-1231501'),
  ('9e29f28f-7be4-48cc-91e7-c4d48059fe0b', '783b725b-a1f2-4c06-942e-a3924fe5bbe6', 'legiscan-1231501'),
  ('a2b314fa-9954-4cdc-baf2-acf87316ea1d', '2f0282c7-821d-4ea5-aeb2-5575ad59ae98', 'legiscan-1231501'),
  ('b5f26b6e-0983-4050-ab0d-f0667e61f5b0', '7efc46e2-d41f-4daa-ace6-3dce057df775', 'legiscan-1231501'),
  ('cc261bda-1694-442d-a762-3d2e7fa3017a', '26d9e96d-5930-45d3-846a-56e426e11475', 'legiscan-1231501'),
  ('eeb5b8c8-76ea-4e70-a283-eb5001d45c6c', '0b323b33-3571-441a-9b84-74c3817561f4', 'legiscan-1231501'),
  ('fe489037-6edc-4621-9e6a-ba66925e3b5d', '33214c75-e42c-497e-ac12-223c1303f8c1', 'legiscan-1231501'),
  ('48c4e080-5778-4598-9574-70a98d715103', '60c8f58a-882f-4301-a6b6-6c8f86cd7fd9', 'legiscan-1232640'),
  ('6c2492a1-395b-4198-ba91-0832f6eb639f', '49a67049-b63a-461f-a0cf-26599f3796f2', 'legiscan-1232640'),
  ('8408dc73-f7c7-47c7-b351-3310a4b16ab3', 'ec2210db-fb0f-44b3-8472-353ae7868796', 'legiscan-1232640'),
  ('8f55d86a-437f-48e5-88c1-859771c14be2', 'e6fe3851-d5c9-43de-85da-568be8cb215c', 'legiscan-1232640'),
  ('b31f0df1-8d50-4325-b4d3-ac1b6a811b4e', '4b3e97d4-d5a5-4ce7-9e39-5ab11437e8e7', 'legiscan-1232640'),
  ('b4b48c56-eca0-4659-bb6b-4f6a8cddceb7', '7ad4997f-b3ee-4e57-8858-f4d4d5244edf', 'legiscan-1232640'),
  ('d0307b2c-698c-436f-b9ab-e03edfad3f87', 'cd497921-5ce8-4219-9757-b2154cce3630', 'legiscan-1232640'),
  ('d31c259d-e14c-49e8-9d21-25c0f178c950', 'fe3f7c61-bd1e-4afc-b0ee-973b167734a9', 'legiscan-1232640'),
  ('db2e1fe5-1f18-4fef-8ccb-e88c6adf00e8', '58885b3e-b4b1-48eb-b2aa-2709b58a1880', 'legiscan-1232640'),
  ('e601968b-c6b2-44bb-b926-ac8190b078ea', 'cba87e77-6124-45e7-9525-9c7f70046f13', 'legiscan-1232640'),
  ('f0cfd1ba-5417-4ee8-9931-0da5af84fbd2', '5212a26a-22d9-4478-bfe2-447051bc0513', 'legiscan-1232640'),
  ('f301b695-dfe3-4071-b7cb-7e418d1c3dad', '0a187e8b-fa27-42d3-81fa-9c095c8b3f72', 'legiscan-1232640'),
  ('fa1d4205-bd16-4fbe-977f-a081f62f4aa5', '00060d38-400b-4565-8122-ac876a4d3f55', 'legiscan-1232640'),
  ('53dd7fe6-114f-4db3-892d-c63d75375754', '5d474783-01fd-4398-980e-26b0a4edece5', 'legiscan-1233156'),
  ('5840c2f3-7fcf-45ec-904a-dcec5585282b', '63b171c5-8af1-462e-b913-5584ecb13692', 'legiscan-1233156'),
  ('6677a263-d23b-425b-8987-c7f12bd9e629', '74546ea1-56be-4b68-8f22-15760e877cc5', 'legiscan-1233156'),
  ('a223cb4b-4fb7-4656-9aa8-b319c2207705', 'c626776a-0457-4f76-85ce-22c8d7a0c865', 'legiscan-1233156'),
  ('ac05e3f3-4627-408a-8742-bdac857cb9e8', '8787790c-6eb4-49bc-8378-85c80dd18371', 'legiscan-1233156'),
  ('f30dfed8-30c4-4919-90b2-0773803b1d04', 'cb4176b8-9d1c-4247-b8b3-52d8dc0e93c3', 'legiscan-1233156'),
  ('2271418d-3cc6-4f37-bfe8-1ddea698d778', '754a27fa-44e0-46d7-8dbb-aa8ea4636f2a', 'legiscan-1233693'),
  ('2b64201d-a867-446b-a114-5b72ef70a92c', '27b4797f-cfa0-46e1-9ec5-d5eed76ca4f2', 'legiscan-1233693'),
  ('652f2499-ae1d-43ef-b40a-692ae66a7758', '8eb6dfcb-ff72-4708-ad5e-849bbee88347', 'legiscan-1233693'),
  ('b1f9dff6-98c1-4f03-8c86-e5fbc19179a9', '9723c1f5-369a-4284-a9e2-1fcadf7f6379', 'legiscan-1233693'),
  ('ccb60971-c1ad-43b6-9c49-a801b74d8a49', '5279288e-4575-4da4-846b-e5138581316b', 'legiscan-1233693'),
  ('d1ab128a-a0f6-4023-959c-199ae9858cb7', 'b13569bf-62ae-48b9-b4f6-d20c79e15bdf', 'legiscan-1233693'),
  ('11f5b457-422e-41dd-8e40-99c927dfaaf4', '6e89f402-937d-4b03-9b4b-ae929fcd160e', 'legiscan-1234441'),
  ('21622c10-03d8-4727-9aa1-4bc90adbeb18', '075f1011-1b43-4310-83be-dce872a84f72', 'legiscan-1234441'),
  ('3117ecd3-53dd-4a6d-9118-cd5529a428e2', 'ab425daf-3ca0-40c9-b499-3de67c56bf3a', 'legiscan-1234441'),
  ('3d33ba4e-300f-4b4e-bebe-91f41d7599ee', '3957c4d3-bcf9-4ec4-91ef-54b06689dddb', 'legiscan-1234441'),
  ('638cf840-d3a1-4556-a14c-51f5ee3c2747', '3d19cddd-821d-4097-9693-a880ca6ad760', 'legiscan-1234441'),
  ('73bc05c9-c889-48e6-9179-ce4980adff4f', 'e5f3cb51-7ca8-465e-96a5-7c8987a5d50b', 'legiscan-1234441'),
  ('93712c2e-4cf8-47a6-a5bb-2c8f78727dd7', 'a8bf80d9-a032-4b5b-abc4-e8351636a746', 'legiscan-1234441'),
  ('b67eb379-f29d-4fcb-8e1a-997678f1d3d5', '042bbc06-2163-453d-b609-17ce5c8330fa', 'legiscan-1234441'),
  ('cfc48455-bda2-4902-9327-efb06979632a', '6e530b86-156e-4510-ac99-21ce4bee1d6b', 'legiscan-1234441'),
  ('d162c50b-c7d6-4b86-b8bc-9356bffed608', '06c3a31d-6c4c-4d12-9b2b-fcbec797e4ea', 'legiscan-1234441'),
  ('e6a3d794-ecad-4884-a064-43e8346d3b6b', '82579058-434b-42fa-b027-7fc2572a4f86', 'legiscan-1234441'),
  ('ecad6a7d-a505-4c98-b060-3b70384fb768', '29924314-9c78-4c30-bcb5-530f46876d64', 'legiscan-1234441'),
  ('fae34c0c-300c-497d-93d4-01ff3b1aacea', '7f4f03e5-99c2-4493-83be-6fe0a1fa3fea', 'legiscan-1234441'),
  ('23ec6723-8239-4b7a-a9a8-4969235e3cab', '3dc2b9e6-a59b-4b98-b973-d6b702087d82', 'legiscan-1234564'),
  ('322f981c-8c43-49d7-96a5-38a7da6d03a3', '852b5a49-4a7c-4dd8-b332-f369e0da56ca', 'legiscan-1234564'),
  ('33cdcf4c-4e00-4659-9da6-42b8f8946937', '4b9a6c1f-1ff9-4d89-85fa-671bbbfd7f54', 'legiscan-1234564'),
  ('38e580c3-4b29-4c00-adb5-0c3cb5892322', '7c3bf53f-bfd2-4e3f-9f66-dbcd97010bfd', 'legiscan-1234564'),
  ('40e84689-9953-4747-8e49-013091aa3cd1', 'bcca9b5c-00b8-4c9d-b902-a7b399f4a940', 'legiscan-1234564'),
  ('53058df5-8aff-42b0-871b-0f2c4bccb47c', 'd7e41a34-d30e-4df7-8a6e-757ea5746909', 'legiscan-1234564'),
  ('69ae3bd2-e7b1-4c83-a6ed-c37558c5ca5f', 'aa46267c-8b0d-4d70-994a-3564947659d2', 'legiscan-1234564'),
  ('6d196678-797c-4855-a87e-1db02c944005', '997c0ff2-7a57-4ee6-9905-9ccfdabf8860', 'legiscan-1234564'),
  ('738979aa-8fd3-4e74-a75c-75ea9b94ff59', 'be845b24-3397-43b6-a3b6-5766c4957438', 'legiscan-1234564'),
  ('906ec097-32a3-4aa3-8fed-9392b8209d6b', '046eb2da-5727-48a0-912b-c0540b420ed0', 'legiscan-1234564'),
  ('94967378-aa34-4181-a032-9030f681e799', '3aafbd2b-31f8-40a2-8b4c-ddc80d71c56f', 'legiscan-1234564'),
  ('aa1e0699-d62e-4d35-9d40-b75cbb87c308', 'dff5be36-010b-4599-90c5-87d2829ead30', 'legiscan-1234564'),
  ('fa6de00b-e0b7-4941-b223-375c81111f16', '7745bca4-ad8a-44e0-800c-a2668413162c', 'legiscan-1234564'),
  ('7a2ec85e-c78f-4375-b988-e276d2d8d2b2', '843fbf6e-f24e-4581-9b91-553fda652d2a', 'legiscan-1235406'),
  ('a4cd7e03-69a7-4c94-a6d6-a6e9f9d8a160', 'a0432132-085d-4ce8-ad46-80868ba367ac', 'legiscan-1235406'),
  ('c363b896-e1af-4a13-93e8-53c20053d02f', '693c7a97-4a4d-4f1a-b00d-5d7e4e53449b', 'legiscan-1235406'),
  ('cbb021ef-b336-4b74-8479-d51859841865', 'bac6fcdc-d802-4c76-b2ef-10d30ab50718', 'legiscan-1235406'),
  ('68d3a7f2-9279-4efb-9ebd-8245ecf27309', 'dc67a565-3397-4973-8e55-ffe9a696c98b', 'legiscan-1235443'),
  ('700e1c64-6b7a-48fd-8881-143354c71f8c', '39918797-1b75-4ce8-a34e-d1af7f9adadd', 'legiscan-1235443'),
  ('8f1bca8b-2dc6-4e1a-8089-16a3416fdfcf', '76589034-8cdd-41b5-8aca-439713776d8a', 'legiscan-1235443'),
  ('aa3024da-256d-46ab-b0d0-523b59a66ce5', '19940c39-16b8-41b1-8a66-a09cac463e1b', 'legiscan-1235443'),
  ('0aecb0e8-0b98-4cd5-a4c9-ee908401228e', 'a1c1c118-3cae-413b-88ad-7bd44cfcdb74', 'legiscan-1235600'),
  ('40547e1c-add2-4915-8104-a75947787b4f', '472426bd-331a-4a31-a542-cf8b24d4acae', 'legiscan-1235600'),
  ('a97c427b-bcf5-4573-985a-3be78f2a952d', '26887931-3836-44ef-a302-2831f95e0daa', 'legiscan-1235600'),
  ('b09e8652-ab3a-4175-805b-978d7f3db501', '4bf93760-9feb-45ce-9e53-d84db6d10d1b', 'legiscan-1235600'),
  ('83058158-0aa9-4531-8831-fcb20b41b076', '2bfb74f1-fc3a-4a8d-ad46-8c0467c3ad00', 'legiscan-1235661'),
  ('a25e6264-636f-4dd5-90d4-1126aefe2c0b', '7048b028-7352-4db7-a068-329aea5c0b8a', 'legiscan-1235661'),
  ('bfa1f18d-e2b9-4176-acd7-31bb1ea6a37d', 'ba88e2be-4ad4-4cce-9085-69cf86030b61', 'legiscan-1235661'),
  ('f027f9ad-59bb-4fcd-90ec-513d843ee505', '880fcacc-5224-4816-87a1-fdd1cd624639', 'legiscan-1235661'),
  ('01001d11-104e-47a5-8168-2ff2bb492a7c', 'c5d0908e-f240-4b8c-be7b-4c1deffec559', 'legiscan-1236622'),
  ('7b793ae2-b142-4583-b2f9-39684aac92c8', 'bd5739f0-4841-4c21-b877-789a876a5d5b', 'legiscan-1236622'),
  ('7d826799-9a18-4a21-bcb8-0ccf5dca87a3', '4dff3b5f-e7f6-46a6-a0c5-9010f2e81c48', 'legiscan-1236622'),
  ('a1c9d526-8be1-4d8d-9b2f-667f304b9c92', '984d3c8a-f0a5-4ca5-8835-df42f6c2b97a', 'legiscan-1236622'),
  ('c1dff02b-92dc-4b4e-9eda-1c13e0565dab', 'dd14a6c9-3829-47ed-85bc-f8a339b537dd', 'legiscan-1236622'),
  ('f612e6f7-143c-49a2-aedd-5304b7c311cc', '06d37da6-2169-4275-801d-7ff83c9e979c', 'legiscan-1236622'),
  ('159f625e-e289-496f-83de-cdef053cac31', '3a56ed2e-f1d6-4723-aa3a-24a131c4b033', 'legiscan-1238872'),
  ('1e630429-91b4-412a-8a00-45916557e0d3', '20db3ef6-2e64-44ed-b894-2ff020dada4d', 'legiscan-1238872'),
  ('a0622e7c-4a4d-4f72-b933-86f0887ece0a', '372e8a12-a8d0-4460-baf8-d6ee0c97d2f2', 'legiscan-1238872'),
  ('d5cf7d8f-87ca-48d0-a0c3-b492604f35f4', 'fb0ecb5c-03ef-4d50-adfc-7abdc9a74f73', 'legiscan-1238872'),
  ('fd58fa13-9d7c-45ca-b176-cd9e634e0fb5', '09f72082-0f27-49d8-93a0-a00f60ca445b', 'legiscan-1238872'),
  ('0d280427-144b-4873-bac3-1edb5bd52393', '5b55f492-0f4d-4c39-8171-7f4718279134', 'legiscan-1238900'),
  ('89ecb37a-1070-47e2-8461-9c1f6b9e37f8', '7dda811e-3a74-47fc-a742-911030310743', 'legiscan-1238900'),
  ('c036b2ed-81f9-430b-9664-774975f20cd5', 'ce23967c-2f89-45e4-b8c1-569c5d21194f', 'legiscan-1238900'),
  ('c2d592fb-9d4d-45cb-b04c-48fa131248b3', '1ef8246e-37be-466b-8e84-27e17874beb0', 'legiscan-1238900'),
  ('dbe156d2-16cc-4a88-be35-361637eb3502', 'fce7f6e6-d785-45ca-87e4-0996141af371', 'legiscan-1238900'),
  ('0916195b-fad8-4665-8388-7bc5854c4ed9', '56789f01-68b2-4542-9323-6e3b21e35f34', 'legiscan-1239002'),
  ('9b199e77-24a8-4924-8c3d-3aa51682497c', 'ada6b78c-ac92-4f1d-a3f4-e69890d8193a', 'legiscan-1239002'),
  ('a1b636fc-c90c-4d79-856e-d9c9be1329ca', '65108119-620e-41a1-85d7-bc1975b3080b', 'legiscan-1239002'),
  ('b2e0c27b-dfee-495c-adde-444d9c21652d', '9f56a596-b2be-4c5c-977a-799405d03416', 'legiscan-1239002'),
  ('f3e3b23b-a37e-4aec-8cf2-e7f7b35582d3', '268d0f06-757a-4e1e-8432-2585c60f3eff', 'legiscan-1239002'),
  ('1085eace-d014-43b8-b115-525fef189f3f', 'ef089397-865a-41ae-9bae-e0f79532e189', 'legiscan-1239861'),
  ('243d19e9-0bfd-468e-a14e-f94ea6cedaed', '52c3fb49-8d15-4be6-b9db-5d17fd183c28', 'legiscan-1239861'),
  ('80a116cf-d38d-4aff-87b4-6614d9453cf9', 'c2aaa7cd-b688-4cf8-b1fc-30f6f683b974', 'legiscan-1239861'),
  ('f5296236-ea72-4ff8-b989-d23892eb807e', '9f7e22ea-c794-4979-aa37-5476722b05ce', 'legiscan-1239861'),
  ('773acf24-0c73-457d-9548-067a62574feb', 'a747dba3-4f83-474a-845a-13ee97dbe4cb', 'legiscan-1240726'),
  ('77f65254-3386-4ff7-aaf5-2d5536e2a248', '3cc2b904-9208-47ba-bc10-6a41e6f05424', 'legiscan-1240726'),
  ('a6bff7ad-99d4-44f8-8d9e-2c7d166c4c64', '83ec833d-7f13-4f50-a67a-ab49e2431dd3', 'legiscan-1240726'),
  ('a8367fc7-7e17-4b23-a25c-dff737f52407', '8b2a07df-fe23-43ab-9183-1ac3e6331cd2', 'legiscan-1240726'),
  ('54bf6bd4-4a44-4ce8-9eb3-8473a976cf01', 'e0cca3ff-188b-4a0f-976d-d2fc37c0c2c1', 'legiscan-1240736'),
  ('6f9e78f4-e276-47ed-bcb8-545b21ce3daf', '32e224fe-0140-4036-85b9-cbe48b984178', 'legiscan-1240736'),
  ('95ce07e7-f747-4198-bb17-0a95ce3bede6', 'aa01fc9a-c687-42a0-b945-70e418f523ac', 'legiscan-1240736'),
  ('f98ca099-a129-4568-a869-45f70e5c1b64', '733a6567-7301-40b0-b549-eec5df3061d7', 'legiscan-1240736'),
  ('77851c15-45cd-49fb-a67b-a794df62e003', '54995e31-013c-4843-b649-818a8a04a65f', 'legiscan-1240744'),
  ('9c7c3beb-3e29-45aa-b72c-5b241815d0ea', 'ede1d1f8-29af-456c-a162-c45965f958d8', 'legiscan-1240744'),
  ('bcee17d6-ec6c-4e38-927f-2b1e982c131f', 'b510cf32-d4d0-46ce-9828-e62bb6cd70f1', 'legiscan-1240744'),
  ('c07b5c7a-b9f9-4fe2-9f21-36f0a0fb8ccd', '41bf2eda-6dcb-4de4-b989-487c62a13374', 'legiscan-1240744'),
  ('21e5de87-851d-47b7-9da9-c336ab678926', '043d1aaf-7618-47db-bd03-68165cc3cc20', 'legiscan-1240745'),
  ('2c0eaa2c-9d85-4973-88c9-3cc6e5358ab5', 'c6f54428-a50a-4d57-af92-7d1bf78f7a71', 'legiscan-1240745'),
  ('510734b4-8ecf-43d3-85e8-e495c1981997', '5529fc18-c852-4dcb-9439-7a98ada72b0d', 'legiscan-1240745'),
  ('7b2ad479-fc1e-4cd6-bc62-fe5deb76c342', 'd5fce128-a618-47e3-8977-c808a2edb163', 'legiscan-1240745'),
  ('98ca597c-e057-4b42-a842-c1917f55eb14', 'df2b6dd3-0700-4b84-bc44-aadfdb75db1f', 'legiscan-1240755'),
  ('d0025776-1fcf-4f4b-a623-8ae45cd6486c', '044db87b-f7a0-4027-9fbf-4f6406255d66', 'legiscan-1240755'),
  ('e5434cfa-b62c-4a0f-8db6-f087b883ac1d', '11f5eaad-fd2c-4e56-8bc3-f9b384cdf317', 'legiscan-1240755'),
  ('e7b93067-341b-4afd-9d64-ace78d2d0d71', '5c6d4d34-8773-4bb0-96ad-46e137e8ff3e', 'legiscan-1240755'),
  ('eda4384e-9f25-49bd-bf1e-cba7d3322c86', '307c673e-92b1-40ed-9c29-c2c8c8083fde', 'legiscan-1240755'),
  ('fc3db03b-aec5-456d-aa60-ad175ac02cf4', '62a4aa78-7b88-4751-a330-37774744fb05', 'legiscan-1240755'),
  ('3febe1ab-5cf0-4423-a13f-b61b7a53b0bc', 'b7548fc2-645a-4870-b3a3-0157d44f9816', 'legiscan-1240762'),
  ('5409f202-9e0c-4b3f-ba26-23960009e316', '403393da-12d0-4f21-863d-7fb79d515037', 'legiscan-1240762'),
  ('9e7886cf-ce12-419e-a7e4-877dbbb6590c', 'af729814-54f6-40bb-b085-7d0503dd0433', 'legiscan-1240762'),
  ('c364b5b1-6cac-4fd3-9be2-b175921d8c83', 'bd492770-2a83-4be0-90e1-575551f0aef3', 'legiscan-1240762'),
  ('11599306-d74c-4122-9e3a-545aae124d53', 'e919e8b0-a9fd-4c42-8405-2fa00aefb2d6', 'legiscan-1240785'),
  ('2f7e0a5d-cb0a-43a0-9d4d-93b599b29dbe', 'ea9ed338-03fc-4532-bb79-2d9b07a73865', 'legiscan-1240785'),
  ('66a46857-95b2-4359-ad53-863694a93112', '391585d4-3513-4ee9-9c5d-4917f991aa2c', 'legiscan-1240785'),
  ('7023af8b-af94-4da3-9c4d-a8e6c7412123', '046c98bd-359a-4421-94cd-0b7a946df176', 'legiscan-1240785'),
  ('41505ba0-8854-4d10-a17f-0e6341a4b51d', '76c962b1-fbb2-472f-900a-1c0f0d0bc203', 'legiscan-1240810'),
  ('64c33cd3-327c-496d-a21f-ff8fae9f7898', '1c01fa24-4f06-4703-8c41-694906cc3da0', 'legiscan-1240810'),
  ('d5a873b6-b058-4903-ac35-a695acf59122', '0186591d-a72a-4f40-ad56-cba2cb674a7a', 'legiscan-1240810'),
  ('edf3707d-ddb1-407c-aa4c-947ef12e6d1d', 'ec8b09e5-8272-41a5-9b0d-f6142f88a488', 'legiscan-1240810'),
  ('3292a74a-e05e-4b5e-9cf0-84182a89ad03', '6afdd020-8d7f-4340-a3e0-5e017659c502', 'legiscan-1240811'),
  ('4959f25f-d46f-472f-afe4-312e372b84f8', '9958c0db-4268-429b-83a8-7e6c8b1280b2', 'legiscan-1240811'),
  ('510dab7d-a00d-4e23-bd84-86d1a7e13c71', 'eb89d9af-e04a-4d07-8df1-8e1495d0ddb5', 'legiscan-1240811'),
  ('52fc6630-0f26-43f4-86fb-85ab18754c4e', '75fc116b-cc7e-44a8-a8be-6f3bb1a5ec24', 'legiscan-1240811'),
  ('5bb719ec-01d6-499e-9e11-fd1658aea89b', 'c62e9870-7bdb-4d23-86ac-76f8256f91d1', 'legiscan-1240811'),
  ('6243f49a-e0c3-4e3d-b260-51469ca37f6f', '55375927-ac8e-4050-a203-2c27597460d1', 'legiscan-1240811'),
  ('69fe4ef9-18b8-4c18-b84a-35f3d75f6ccc', '224fcb50-756b-4ed2-ae5b-878433abae24', 'legiscan-1240811'),
  ('6f894a7d-70e0-4e4e-b5ee-d26b5541ebfd', '8f9705ad-2dce-4131-b20d-e70b9f7ced67', 'legiscan-1240811'),
  ('733b3a5b-3638-4c07-908d-36190be55806', 'abc40a4b-bea8-47ff-9e6f-ddd074edeead', 'legiscan-1240811'),
  ('ba4cc613-49e6-41ab-b6df-05f4b2472c50', '0d5a44a2-cf5e-4cb9-b7ae-1383aa53b18e', 'legiscan-1240811'),
  ('e8b51d17-d518-4c83-884d-6741e47f26e5', '950c923c-0e55-4936-9109-3e3f62943301', 'legiscan-1240811'),
  ('eae1cc42-ed9e-40b5-835d-2f3468e930ac', 'd1e2027b-b6dd-477a-b6e5-3ab8190fc318', 'legiscan-1240811'),
  ('ffb16324-35ff-41d6-adb4-1b51e6a01a5d', '89fcd71d-ab96-43d3-b7a8-8adcbb1e1bf3', 'legiscan-1240811'),
  ('0e5c9472-6db6-4014-b618-feeee666217b', 'e4f7e2f9-61e8-4d3f-b555-fd0e3ced7054', 'legiscan-1241618'),
  ('272282b8-1584-4674-b0fe-d0537e2d9b52', '2c1a0fef-9af0-46a9-a167-a8b2892fc923', 'legiscan-1241618'),
  ('4079da9b-3748-45e5-af1d-603528801912', '790aa988-c0d2-4ae2-b4f0-be19e457ae5e', 'legiscan-1241618'),
  ('6d440899-4edd-4ae6-9512-1474b762df67', '5efb9f6c-b72c-4b85-8731-4602bf7c332d', 'legiscan-1241618'),
  ('02dd8b05-9c15-4f0d-a7ce-7998e8f3ce7e', 'e8b2ecd2-1181-4eb9-9eb3-d346a21d1745', 'legiscan-1241722'),
  ('38153fe6-2e41-4201-807a-d336dd162e40', 'fbc1c7ff-34b5-4e59-aac6-e1858c59102c', 'legiscan-1241722'),
  ('6bb70fed-1601-421d-a7f0-5bcc6bcf6698', 'bb397dbd-4699-4222-a88e-2ed75b0faa74', 'legiscan-1241722'),
  ('701a1388-f2ee-4e8e-8f76-128ccfbacb8e', 'ea3bc2fe-0e1d-4823-b9bc-63d2d8db2852', 'legiscan-1241722'),
  ('08569beb-4c3c-4fcb-94a0-ce5166703545', '59a94e84-6f21-4696-b6c0-d123fc883d9a', 'legiscan-1248473'),
  ('6311fbf4-873c-4244-9f6d-39b8f96bb5d7', '98c3e436-8030-412a-896e-30476795e5f3', 'legiscan-1248473'),
  ('8df680a6-3302-4735-b66a-dfab946adc35', '44f6bfd5-d799-4cc6-b3c2-107e9dd12c85', 'legiscan-1248473'),
  ('96aa265e-9440-4558-8023-8c546f1a47c8', '79aed45c-a697-4e4e-b139-25a8e31a2bec', 'legiscan-1248473'),
  ('b8e2e8ed-9407-4746-98ad-e4f3bfbc3942', '02401f6d-6452-4f63-ab6d-19623cd05266', 'legiscan-1248473'),
  ('bd1f3ed9-d729-43ba-bcd6-5a08ced73363', '8a1cb0ac-ab2d-4c55-a4a2-55bb560a06e0', 'legiscan-1248473'),
  ('c9c8b1ba-d5a7-405e-93e8-fc2beb1cda90', '24f530fa-7075-43c9-967e-7fa9ed53c9b6', 'legiscan-1248473'),
  ('cc97d1a8-932e-4c6f-a866-7cb769ed3a18', '458fad19-f6c2-4037-9bd8-552502e3f695', 'legiscan-1248473'),
  ('d3b1969d-b063-4550-8a95-6e35a3e944f1', 'a06df53a-0a5e-4446-b7f8-192af028f2b1', 'legiscan-1248473'),
  ('3e84e94f-cb3c-4412-8a63-78a42348f794', '07f62f7b-197d-4c70-a455-a33bd08cd9c2', 'legiscan-1249266'),
  ('4e5f2983-7d77-46f7-b0a6-840ef53eeb5b', '18d11c3e-124a-4dce-abe6-846adcd3bb0c', 'legiscan-1249266'),
  ('a6d6e4e2-4c3a-48da-95a6-a020ef9b6075', '0cf96cd5-1469-417a-8f88-f0df133e83c2', 'legiscan-1249266'),
  ('b5358c8c-fae0-4b0a-baf4-33d3397aa85b', 'ea2a0bc9-5e55-40e2-8e79-7577984675d3', 'legiscan-1249266'),
  ('d98a4a98-7562-4e4d-b244-da87fe4faa17', '61310570-27d6-4987-b7dc-52ab96a72ce4', 'legiscan-1249266'),
  ('02819d44-6a9d-4463-ad69-0df3144524f2', 'f37f2ce7-946c-4da2-8365-e72854d689ce', 'legiscan-1250564'),
  ('20214d17-40f0-487c-9a5a-e6bd245763ab', 'ba4453e4-9708-43e7-9b49-3edf79e9840a', 'legiscan-1250564'),
  ('3578b4fc-cfc0-462b-8d34-a8681ebe513f', 'e4c230d3-4f60-43c0-aeb9-1e36303995ae', 'legiscan-1250564'),
  ('a81dfcad-e9f1-4a33-bfd5-39d38abb9bee', '3c502381-d9d3-4cf2-b667-6ee58cbe57d6', 'legiscan-1250564'),
  ('a8522c6a-cfec-4fa8-9dcf-3eb8eaf1fe5f', 'd328dc5c-2349-449f-b980-ac8b1c84ddb4', 'legiscan-1250564'),
  ('ae974a9f-5b53-4b85-80ba-cafaf35eb221', '2e1d9c28-ad4e-4b29-ac00-0873fb59e2c3', 'legiscan-1250564'),
  ('cae5e1b9-6da6-4cb4-8b3b-f9a249cc8f60', '348cde7b-2755-4dc7-87d9-daecd3533ad4', 'legiscan-1250564'),
  ('0876caa7-ed53-4194-abfa-855445e25268', '90371a4a-6710-4079-9fbf-60d6f4af9fcd', 'legiscan-1253987'),
  ('1e583714-c310-4a8c-bfad-f02e894edfe9', '556ce709-a4db-4305-a953-aef64688887c', 'legiscan-1253987'),
  ('2e1b9975-1420-40c2-81f1-5d801c0dcc7d', '70793fd0-43f8-48b9-9928-512d99d3e3fe', 'legiscan-1253987'),
  ('39ba416f-bcb9-4eec-ba67-28c013a89d0f', '81d775b3-200d-4b43-a905-412d1f65d649', 'legiscan-1253987'),
  ('45cc47a5-1834-4446-9f20-f417c033e77d', 'ed39cc78-c718-4fd2-a283-cc2fb60cfe64', 'legiscan-1253987'),
  ('61595bad-1c9c-415a-ae6b-b80afc5a4965', 'be2bbd24-99f7-482a-bee8-829358cd02d6', 'legiscan-1253987'),
  ('8cc0d93e-f41a-4820-9e77-60b852d31b26', '3372f685-5bcd-40d5-947c-cfdd8c3ae756', 'legiscan-1253987'),
  ('96a1b20b-5a60-4dec-80d6-8aa4f40fbc06', '3847c687-a7bb-482f-bd59-6f3b406b933a', 'legiscan-1253987'),
  ('9f7ac170-3dd4-4f85-b43b-bc3d1ab3d988', '5196db2f-1e16-433a-a700-dd17fde3c834', 'legiscan-1253987'),
  ('ba9e3d1c-b99d-45e5-a0f9-039de0e972aa', 'd0250061-8dab-4a39-ae0b-4002716cebbe', 'legiscan-1253987'),
  ('bafa15f8-48c7-405d-85c8-d3a504be4512', 'cfbbeb7d-aa61-47c1-b137-115993d7b07d', 'legiscan-1253987'),
  ('c5961e59-fead-417b-928c-850c3c505a7f', 'e7b06730-fdb6-404d-ba2a-6aa19ad314e1', 'legiscan-1253987'),
  ('d18f6be2-9eea-4629-b49b-f98ea27a3c06', 'ae5eb867-52dc-4e0b-bb85-fe212cbd7c65', 'legiscan-1253987'),
  ('dcaabc4d-791c-463e-88b0-8b3a0ebfc47c', '54bd33d0-623e-46fa-a037-e8482985c81d', 'legiscan-1253987');

DO $$
DECLARE v_ok int; v_gone int;
BEGIN
  SELECT count(*) INTO v_ok FROM ca_0696_rows c
    JOIN essentials.legislative_votes v ON v.id = c.id
    JOIN essentials.legislative_votes w ON w.id = c.twin
   WHERE v.session_id = 'eeaab9d8-7d69-4211-a48c-6336cced5615' AND v.source = 'legiscan' AND v.external_vote_id = c.rc
     AND w.session_id = v.session_id AND w.source = 'legiscan' AND w.external_vote_id <> v.external_vote_id
     AND w.politician_id = v.politician_id AND w.bill_id = v.bill_id AND w.vote_date::date = v.vote_date::date;
  SELECT count(*) INTO v_gone FROM ca_0696_rows c WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_votes v WHERE v.id = c.id);
  IF v_ok + v_gone <> 200 OR (v_gone > 0 AND v_gone <> 200) THEN
    RAISE EXCEPTION 'CA_0696 PRE: % of 200 rows checked against their kept row, % already gone', v_ok, v_gone;
  END IF;
END $$;

DELETE FROM essentials.legislative_votes v USING ca_0696_rows c WHERE v.id = c.id AND v.source = 'legiscan';

DO $$
DECLARE v_left int; v_twins int;
BEGIN
  SELECT count(*) INTO v_left FROM ca_0696_rows c JOIN essentials.legislative_votes v ON v.id = c.id;
  SELECT count(DISTINCT c.twin) INTO v_twins FROM ca_0696_rows c JOIN essentials.legislative_votes w ON w.id = c.twin;
  IF v_left <> 0 OR v_twins <> (SELECT count(DISTINCT twin) FROM ca_0696_rows) THEN
    RAISE EXCEPTION 'CA_0696 POST: % rows left, % kept rows present', v_left, v_twins; END IF;
  RAISE NOTICE 'CA_0696 OK: 200 VA 2023 Regular Session LegiScan copy rows deleted; kept roll calls intact';
END $$;

COMMIT;
