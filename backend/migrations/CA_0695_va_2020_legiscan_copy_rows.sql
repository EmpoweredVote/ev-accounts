-- CA_0695_va_2020_legiscan_copy_rows.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-09 (bill-history follow-ups run 2, A6).
-- APPLIED to prod 2026-12-09 (apply-migration-file.mjs; DELETE=446) under Chris's blanket yes (follow-ups run 2).
--
-- =====================================================================================================================
-- CA_0695: delete 446 LegiScan member votes in VA 2020 Regular Session that repeat the same member's vote on LegiScan's record of the same LIS vote
-- =====================================================================================================================
-- WHY (todos/2026-12-09-bill-history-9x-va-legiscan-superseded-copies.md, item 1): LegiScan keeps, for some LIS votes, a second
-- roll call on the same bill and day (an earlier tally, or other wording). The disk supplement wrote both whole, so each member
-- of such a vote holds two rows. Every stored LegiScan roll call of this session was compared with the bill's LIS history
-- (legacylis.virginia.gov legp604.exe?<code>+sum+<bill>, read 2026-12-09, tools/copies.py); each roll call LIS lists fewer
-- times than LegiScan stores was then read on LIS's vote page (names by position, tools/verify.py): the roll call whose text
-- is LIS's own and whose yeas and nays equal the page is kept; the other is the copy. A copy row is deleted only where the same
-- member holds a row on the kept roll call (CA_0664 rule); copy rows of members the kept roll call lacks are kept.
--   copy roll call -> kept roll call   bill  date        rows deleted  (LIS vote page; why)
--   legiscan-903028 -> legiscan-903362  SB163  2020-01-15  4  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?201+vot+S05V0013+SB0163; LegiScan 'Senate: Reported from Finance and Appropriations with substitute (16-Y 0-N)' beside LIS's one vote; same members as the kept roll call)
--   legiscan-903126 -> legiscan-906694  HB1071  2020-01-15  4  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?201+vot+H0801V0071+HB1071; LegiScan 'House: Subcommittee recommends reporting (6-Y 2-N)' beside LIS's one vote; copy differs from LIS's names by 1, kept by 0)
--   legiscan-903573 -> legiscan-903651  HB516  2020-01-20  2  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?201+vot+H0903V0014+HB0516; LegiScan 'House: Subcommittee recommends reporting with substitute (7-Y 0-N)' beside LIS's one vote; copy differs from LIS's names by 2, kept by 1)
--   legiscan-903574 -> legiscan-903667  HB634  2020-01-20  2  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?201+vot+H0903V0012+HB0634; LegiScan 'House: Subcommittee recommends reporting (4-Y 3-N)' beside LIS's one vote; copy differs from LIS's names by 1, kept by 0)
--   legiscan-903607 -> legiscan-916801  HB223  2020-01-20  2  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?201+vot+H0903V0058+HB0223; LegiScan 'House: Subcommittee recommends reporting (3-Y 5-N)' beside LIS's one vote; same members as the kept roll call)
--   legiscan-903609 -> legiscan-916870  HB1089  2020-01-20  2  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?201+vot+H0903V0059+HB1089; LegiScan 'House: Subcommittee recommends reporting (2-Y 4-N)' beside LIS's one vote; same members as the kept roll call)
--   legiscan-903936 -> legiscan-906845  HB983  2020-01-21  12  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?201+vot+H19V0046+HB0983; LegiScan 'House: Reported from Transportation (22-Y 0-N)' beside LIS's one vote; copy differs from LIS's names by 2, kept by 1)
--   legiscan-904134 -> legiscan-904316  HB630  2020-01-21  4  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?201+vot+H1104V0029+HB0630; LegiScan 'House: Subcommittee recommends reporting with amendment (7-Y 1-N)' beside LIS's one vote; same members as the kept roll call)
--   legiscan-904891 -> legiscan-906695  HB1071  2020-01-22  10  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?201+vot+H08V0091+HB1071; LegiScan 'House: Reported from Courts of Justice (17-Y 5-N)' beside LIS's one vote; copy differs from LIS's names by 1, kept by 0)
--   legiscan-904916 -> legiscan-905040  HB511  2020-01-23  12  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?201+vot+H19V0044+HB0511; LegiScan 'House: Reported from Transportation with amendment (20-Y 2-N)' beside LIS's one vote; copy differs from LIS's names by 1, kept by 0)
--   legiscan-905166 -> legiscan-905801  HB1563  2020-01-22  4  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?201+vot+H0801V0045+HB1563; LegiScan 'House: Subcommittee recommends reporting with amendments (6-Y 1-N)' beside LIS's one vote; copy differs from LIS's names by 1, kept by 0)
--   legiscan-905312 -> legiscan-905716  HB982  2020-01-23  4  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?201+vot+H1101V0034+HB0982; LegiScan 'House: Subcommittee recommends reporting with amendments (7-Y 1-N)' beside LIS's one vote; same members as the kept roll call)
--   legiscan-905473 -> legiscan-905884  HB7  2020-01-23  7  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?201+vot+H1102V0027+HB0007; LegiScan 'House: Subcommittee recommends reporting with amendment (7-Y 1-N)' beside LIS's one vote; same members as the kept roll call)
--   legiscan-905494 -> legiscan-905776  HB587  2020-01-23  14  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?201+vot+H11V0121+HB0587; LegiScan 'House: Reported from General Laws (22-Y 0-N)' beside LIS's one vote; same members as the kept roll call)
--   legiscan-905902 -> legiscan-905926  HJ88  2020-01-24  12  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?201+vot+H20V0024+HJ0088; LegiScan 'House: Reported from Rules (18-Y 0-N)' beside LIS's one vote; same members as the kept roll call)
--   legiscan-906128 -> legiscan-906616  HB86  2020-01-27  2  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?201+vot+H0903V0031+HB0086; LegiScan 'House: Subcommittee recommends reporting (3-Y 5-N)' beside LIS's one vote; same members as the kept roll call)
--   legiscan-907649 -> legiscan-909347  HB66  2020-01-28  11  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?201+vot+H14V0108+HB0066; LegiScan 'House: Reported from Labor and Commerce (17-Y 1-N)' beside LIS's one vote; same members as the kept roll call)
--   legiscan-908519 -> legiscan-912824  HB950  2020-01-28  14  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?201+vot+H11V0204+HB0950; LegiScan 'House: Reported from General Laws (22-Y 0-N)' beside LIS's one vote; same members as the kept roll call)
--   legiscan-910012 -> legiscan-913368  HB415  2020-01-29  5  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?201+vot+H09V0118+HB0415; LegiScan 'House: Reported from Education with amendment (19-Y 1-N)' beside LIS's one vote; same members as the kept roll call)
--   legiscan-910096 -> legiscan-911251  HB582  2020-01-29  11  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?201+vot+H02V0037+HB0582; LegiScan 'House: Reported from Appropriations with substitute (12-Y 8-N)' beside LIS's one vote; same members as the kept roll call)
--   legiscan-910232 -> legiscan-911902  HB307  2020-01-29  8  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?201+vot+H10V0056+HB0307; LegiScan 'House: Reported from Finance with amendment (20-Y 1-N)' beside LIS's one vote; same members as the kept roll call)
--   legiscan-910260 -> legiscan-911921  HB1407  2020-01-29  8  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?201+vot+H10V0058+HB1407; LegiScan 'House: Reported from Finance with amendment (16-Y 5-N)' beside LIS's one vote; same members as the kept roll call)
--   legiscan-910275 -> legiscan-911922  HB342  2020-01-29  8  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?201+vot+H10V0057+HB0342; LegiScan 'House: Reported from Finance with amendment (21-Y 0-N)' beside LIS's one vote; same members as the kept roll call)
--   legiscan-911346 -> legiscan-915315  HB1040  2020-01-30  13  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?201+vot+H12V0292+HB1040; LegiScan 'House: Continued to 2021 in Health, Welfare and Institutions (11-Y 7-N)' beside LIS's one vote; copy differs from LIS's names by 1, kept by 0)
--   legiscan-911553 -> legiscan-912517  SB1073  2020-01-30  3  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?201+vot+S05V0117+SB1073; LegiScan 'Senate: Reported from Finance and Appropriations with amendments (13-Y 0-N)' beside LIS's one vote; same members as the kept roll call)
--   legiscan-911915 -> legiscan-912653  HB923  2020-01-30  14  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?201+vot+H11V0196+HB0923; LegiScan 'House: Reported from General Laws (19-Y 2-N)' beside LIS's one vote; same members as the kept roll call)
--   legiscan-912140 -> legiscan-913006  HB859  2020-01-30  7  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?201+vot+H1102V0071+HB0859; LegiScan 'House: Subcommittee recommends reporting with amendments (7-Y 0-N)' beside LIS's one vote; same members as the kept roll call)
--   legiscan-912530 -> legiscan-913287  HB1238  2020-01-31  13  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?201+vot+H18V0081+HB1238; LegiScan 'House: Reported from Privileges and Elections with amendment (18-Y 4-N)' beside LIS's one vote; same members as the kept roll call)
--   legiscan-912562 -> legiscan-913350  HB331  2020-01-31  10  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?201+vot+H08V0164+HB0331; LegiScan 'House: Reported from Courts of Justice with amendment (19-Y 0-N)' beside LIS's one vote; copy differs from LIS's names by 2, kept by 1)
--   legiscan-912676 -> legiscan-913011  HB696  2020-01-31  7  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?201+vot+H07V0059+HB0696; LegiScan 'House: Reported from Counties, Cities and Towns (17-Y 1-N)' beside LIS's one vote; copy differs from LIS's names by 3, kept by 0)
--   legiscan-912950 -> legiscan-913297  HB671  2020-01-31  5  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?201+vot+H0802V0080+HB0671; LegiScan 'House: Subcommittee recommends reporting (5-Y 2-N)' beside LIS's one vote; same members as the kept roll call)
--   legiscan-913414 -> legiscan-914385  SB985  2020-02-03  8  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?201+vot+S03V0190+SB0985; LegiScan 'Senate: Passed by indefinitely in Judiciary (12-Y 3-N)' beside LIS's one vote; copy differs from LIS's names by 2, kept by 0)
--   legiscan-913627 -> legiscan-913888  HB1627  2020-02-03  4  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?201+vot+H0801V0113+HB1627; LegiScan 'House: Subcommittee recommends reporting with amendment (6-Y 0-N)' beside LIS's one vote; same members as the kept roll call)
--   legiscan-913915 -> legiscan-915171  SB134  2020-02-04  3  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?201+vot+S05V0201+SB0134; LegiScan 'Senate: Reported from Finance and Appropriations with amendment (13-Y 0-N 1-A)' beside LIS's one vote; same members as the kept roll call)
--   legiscan-915004 -> legiscan-914516  SB1030  2020-02-04  7  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?201+vot+S01V0074+SB1030; LegiScan 'Senate: Reported from Agriculture, Conservation and Natural Resources with amendment (9-Y 6-N)' beside LIS's one vote; same members as the kept roll call)
--   legiscan-915179 -> legiscan-915996  HB806  2020-02-05  4  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?201+vot+H0205V0052+HB0806; LegiScan 'House: Subcommittee recommends reporting (8-Y 0-N)' beside LIS's one vote; same members as the kept roll call)
--   legiscan-915813 -> legiscan-916291  HB1291  2020-02-05  11  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?201+vot+H02V0182+HB1291; LegiScan 'House: Reported from Appropriations with amendment (21-Y 0-N)' beside LIS's one vote; same members as the kept roll call)
--   legiscan-915814 -> legiscan-924633  HB972  2020-02-05  10  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?201+vot+H08V0336+HB0972; LegiScan 'House: Reported from Courts of Justice with substitute (13-Y 9-N)' beside LIS's one vote; copy differs from LIS's names by 2, kept by 0)
--   legiscan-916082 -> legiscan-916294  SB449  2020-02-05  8  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?201+vot+S03V0249+SB0449; LegiScan 'Senate: Continued to 2021 in Judiciary (9-Y 5-N 1-A)' beside LIS's one vote; copy differs from LIS's names by 1, kept by 0)
--   legiscan-916126 -> legiscan-916624  HB975  2020-02-05  11  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?201+vot+H02V0203+HB0975; LegiScan 'House: Reported from Appropriations with amendment (13-Y 8-N)' beside LIS's one vote; same members as the kept roll call)
--   legiscan-917412 -> legiscan-917542  HB496  2020-02-06  14  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?201+vot+H11V0326+HB0496; LegiScan 'House: Reported from General Laws with amendment (13-Y 6-N)' beside LIS's one vote; same members as the kept roll call)
--   legiscan-917914 -> legiscan-918391  HB1211  2020-02-07  11  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?201+vot+H02V0282+HB1211; LegiScan 'House: Reported from Appropriations with amendment (13-Y 7-N)' beside LIS's one vote; copy differs from LIS's names by 2, kept by 0)
--   legiscan-924438 -> legiscan-925434  SB679  2020-02-17  4  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?201+vot+H0102V0041+SB0679; LegiScan 'House: Subcommittee recommends reporting with amendment (8-Y 0-N)' beside LIS's one vote; same members as the kept roll call)
--   legiscan-926195 -> legiscan-926356  SB1008  2020-02-18  4  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?201+vot+H1101V0072+SB1008; LegiScan 'House: Subcommittee recommends reporting with amendment (6-Y 0-N)' beside LIS's one vote; same members as the kept roll call)
--   legiscan-926318 -> legiscan-927086  SB5  2020-02-19  4  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?201+vot+H09V0238+SB0005; LegiScan 'House: Reported from Education with amendments (19-Y 2-N)' beside LIS's one vote; same members as the kept roll call)
--   legiscan-926445 -> legiscan-927524  HB861  2020-02-19  47  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?201+vot+HV1004+HB0861; LegiScan 'House: VOTE: Adoption (2-Y 97-N)' beside LIS's one vote; copy differs from LIS's names by 1, kept by 0)
--   legiscan-927199 -> legiscan-928114  SB231  2020-02-19  8  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?201+vot+H10V0346+SB0231; LegiScan 'House: Reported from Finance with amendments (14-Y 8-N)' beside LIS's one vote; same members as the kept roll call)
--   legiscan-927623 -> legiscan-928192  HB1690  2020-02-19  5  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?201+vot+S12V0212+HB1690; LegiScan 'Senate: Reported from General Laws and Technology with amendments (12-Y 0-N)' beside LIS's one vote; copy differs from LIS's names by 2, kept by 1)
--   legiscan-934291 -> legiscan-935043  SB1025  2020-02-25  13  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?201+vot+H12V0455+SB1025; LegiScan 'House: Reported from Health, Welfare and Institutions with amendment (22-Y 0-N)' beside LIS's one vote; copy differs from LIS's names by 2, kept by 1)
--   legiscan-934340 -> legiscan-935057  SB530  2020-02-25  13  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?201+vot+H12V0441+SB0530; LegiScan 'House: Reported from Health, Welfare and Institutions with amendment (22-Y 0-N)' beside LIS's one vote; copy differs from LIS's names by 2, kept by 1)
--   legiscan-937749 -> legiscan-961895  HB1078  2020-02-27  5  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?201+vot+S12V0236+HB1078; LegiScan 'Senate: Reported from General Laws and Technology with amendment (12-Y 1-N)' beside LIS's one vote; copy differs from LIS's names by 1, kept by 0)
--   legiscan-938178 -> legiscan-938474  SB441  2020-02-27  14  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?201+vot+H11V0448+SB0441; LegiScan 'House: Reported from General Laws (21-Y 1-N)' beside LIS's one vote; same members as the kept roll call)
--   legiscan-939309 -> legiscan-939435  SB1003  2020-02-28  4  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?201+vot+H0801V0217+SB1003; LegiScan 'House: Subcommittee recommends reporting (5-Y 1-N)' beside LIS's one vote; copy differs from LIS's names by 1, kept by 0)
--
-- The copies are also listed in data/bill-history/roll-call-copies.tsv (decision copy), so the supplement (listed_copy) and
-- the weekly job never write them again.
--
-- OLD VALUES / ROLLBACK: every row deleted here is saved whole (row_to_json) in
-- .planning/research/bill-history/followups/va/mig-2020-rollback.jsonl (446 lines, read 2026-12-09 before apply). Restore:
-- INSERT INTO essentials.legislative_votes SELECT * FROM json_populate_recordset(NULL::essentials.legislative_votes, <rows>).
--
-- GATES: PRE — every staged row is a LegiScan row of this session on its named copy roll call, and its member holds the named
--   row on the kept roll call (same bill, same date). POST — none of the staged rows remains; every kept row remains.
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0695_va_2020_legiscan_copy_rows.sql
-- =====================================================================================================================

BEGIN;

CREATE TEMP TABLE ca_0695_rows (id uuid PRIMARY KEY, twin uuid NOT NULL, rc text NOT NULL) ON COMMIT DROP;
INSERT INTO ca_0695_rows (id, twin, rc) VALUES
  ('1e8289f2-07ea-421c-be9e-61df0500cc9b', '24b7acc2-a269-4ee0-ae07-c687007e5d6f', 'legiscan-903028'),
  ('22df6bb3-418d-49ea-be49-7aab011930a6', 'bb13f042-f16e-4f58-8053-ea74c0d9ee1a', 'legiscan-903028'),
  ('5eb7888f-c6db-4a2f-bc03-f676874fe96f', 'cbd49371-666f-49d9-b4c9-7afd16781650', 'legiscan-903028'),
  ('f4766870-2328-4a25-82c5-a02af3f1cc85', 'f25787aa-e6a6-474c-920b-4d6f6a4b6546', 'legiscan-903028'),
  ('054ee251-9cc1-49a4-87ad-2382a0bd4cd7', '11739251-16dd-41ad-a0b6-5bc12a3ab675', 'legiscan-903126'),
  ('53604fea-2dfb-4c2e-8137-b06fad2f0d96', '2fada056-e8a0-41ab-8f56-2b8a7631f4a3', 'legiscan-903126'),
  ('7498e717-5200-4010-b779-439e77a6bc95', '4b2c3837-5f33-43c1-b895-78c33df235b1', 'legiscan-903126'),
  ('866c9f0f-28da-4257-9fd1-82c114bf7535', '9aa47c01-ab7c-47f6-b097-320d07a8e4cf', 'legiscan-903126'),
  ('57564f52-74f0-40ba-844f-9c4206e279f1', '91d6150b-9772-4431-a682-e15771771781', 'legiscan-903573'),
  ('87921988-a16a-479d-92af-78676906a305', '1a1236da-ffc8-431f-9350-22554b5b5aae', 'legiscan-903573'),
  ('5e679ff2-da6e-438d-81ee-f296bf310775', '5b4c25b8-fbb2-4284-b1ac-3ba6a27341cf', 'legiscan-903574'),
  ('ecf32332-657e-4a49-83f6-02e80f073163', '8689cbe6-2442-458c-bd53-620d87b1a21f', 'legiscan-903574'),
  ('472e7c48-cddd-477d-8b5c-3352b211e246', 'c7455043-c246-4c7b-96af-04f3dea35e09', 'legiscan-903607'),
  ('99ae14c5-322a-462f-92f2-04cffb08660e', '203bb48d-55da-4d1c-ba51-b77c4eb559cc', 'legiscan-903607'),
  ('99a33c84-8e22-4b81-be16-367fffb9ab0e', '07377b98-5346-4cf8-8081-3c4fe7d5e077', 'legiscan-903609'),
  ('e1f05296-b94e-4059-9aa5-7099a2ff78ba', '61e0c97d-85d1-4427-b22d-67b5124c7ae3', 'legiscan-903609'),
  ('1697f869-f09c-4ac5-a820-80e5f5dee472', '5182d3cf-11ac-41dd-b4ad-286e59ec881e', 'legiscan-903936'),
  ('26b2935e-e398-4ff7-adc9-e3bd5d567587', 'e7f6ab68-ea32-4c2e-92ee-6cdd11e99167', 'legiscan-903936'),
  ('46229da7-8f30-4104-959b-53bb9878b865', '5911760b-4860-4948-8b59-e576ce848a35', 'legiscan-903936'),
  ('83d6ecf6-5c70-496e-a40f-77f14587b38c', '7e712111-f56f-4f64-84fd-075a0c632ddf', 'legiscan-903936'),
  ('90ac2bbb-fb40-4a36-a3ba-bc457c8a8b86', '2361dd16-06e4-4b83-95bf-14b6f66f67ba', 'legiscan-903936'),
  ('a18ceb7e-d342-4876-ab50-d7e6e54d6f93', '3cb32105-17e0-4fbc-b0d3-81f75fbfe02f', 'legiscan-903936'),
  ('b9a71e4d-c9da-49ef-9dc8-67894ccaefd0', 'd7e99063-5cb8-483c-8903-9f4bd1d806c5', 'legiscan-903936'),
  ('bb656f3f-1ad8-4cb0-868f-14c2b4fca701', 'f3c42f0f-fd30-4c67-a0d1-8a658a605efb', 'legiscan-903936'),
  ('bd7c2ee5-27c3-4147-b0cd-7bedb6085e8c', '26c18eaa-b5cd-468b-967c-132383a71268', 'legiscan-903936'),
  ('d4f5de83-87ea-45f6-8564-9f6dcbc133f7', '8829eed0-cc84-4e08-8e4d-caafe395c258', 'legiscan-903936'),
  ('e0a49441-d863-4b3d-b698-aa156d5b7ad2', '610a32ef-45b8-42bf-a521-1c5e96a5e2b2', 'legiscan-903936'),
  ('f822d439-d929-4a9e-86c5-54b309fd6533', 'cf249e4e-8c03-4bf6-803c-bc0763a8077f', 'legiscan-903936'),
  ('1111ef0d-7cc2-439e-a90c-79001d6d3db4', '1c6dbf4f-0322-46c8-9241-e37c1062255c', 'legiscan-904134'),
  ('2912b5ef-c649-4f40-a168-09f12ca1cfd6', 'ffccef60-3c1c-42e5-b3b9-a80e6bad7ce0', 'legiscan-904134'),
  ('9b968324-23ee-4794-8888-d5215952490d', '83293ac1-ade8-41a5-99f3-16982fd0501d', 'legiscan-904134'),
  ('f1372071-4aaa-42a9-b778-be63af790616', '163d01bd-30d6-4eee-b4a3-20a26f31d625', 'legiscan-904134'),
  ('0dd3174b-7cbf-4d77-96c8-e1536a752356', 'ec40c464-aa77-46b6-9b18-0a327f411e28', 'legiscan-904891'),
  ('30e1ffe8-eef4-4df6-8c7b-a14a268bf7d1', 'd0b7399b-3f75-4c89-a3a1-97c31332ee0a', 'legiscan-904891'),
  ('4a6fcda8-e06f-4cdf-abd7-ef44bc7d27f1', '5bcd3e33-62ca-4efe-bd5d-427bd8be6bf4', 'legiscan-904891'),
  ('4da005a8-cf81-4af7-870c-77c27eb88205', '454bdf5e-b5aa-4d6b-b13b-5ca9d5957a1e', 'legiscan-904891'),
  ('7da45cc8-34df-40cc-98d9-c63edb1243ed', '2f620bba-20d6-4ae2-af8e-0714b8d04fa7', 'legiscan-904891'),
  ('9a501bc3-258f-40bf-b540-422ea718ca60', 'c715c31d-e674-4b67-9edd-0a010d052cac', 'legiscan-904891'),
  ('9d239ba5-b66b-4d87-b4f4-098554c7a06e', '21577fa5-ff68-4bba-a3c9-7f1a3dcc4ae0', 'legiscan-904891'),
  ('bf10cb27-37e0-46a6-9b17-6e2545a21f20', '2ec4a21e-0a32-4a09-bc59-b9cf454c640e', 'legiscan-904891'),
  ('e5555dc0-c250-4a1a-8766-99712ad16183', 'a511dbcc-f586-4ade-9262-fdde3126a7ca', 'legiscan-904891'),
  ('f8df9879-21b0-4167-a89f-0246ad9b8833', 'dfbb7b4c-0670-4f36-9ff7-a55f5d77ba60', 'legiscan-904891'),
  ('07dfa36c-b615-46b4-b5cc-e2ce1ec08aec', '06de4a4a-48de-4286-becd-292704ad509a', 'legiscan-904916'),
  ('0c0f8e61-4a4f-4173-894d-c327d4f3a03f', '73156880-d47b-4a22-a3f4-af792246f826', 'legiscan-904916'),
  ('0e5499b0-9641-48ad-b916-485263a559a2', '2477e2f2-6353-48bc-8b0e-325a74bf35a4', 'legiscan-904916'),
  ('21ce2cd0-fc79-45d6-aa60-d91d5084797a', 'aedced6e-3be5-44e2-bc5f-0aced35e52a3', 'legiscan-904916'),
  ('457887ba-1048-40d7-8b3a-55f12cd2bcd8', 'e8b06244-e6a1-48be-82ed-d0d519ad98b1', 'legiscan-904916'),
  ('4dd14e43-9922-4cfe-9ec6-d78ba6c94153', '283ae3cd-39f8-44fc-856e-03ea1e6a6287', 'legiscan-904916'),
  ('6b3cc074-2964-47a4-b1c1-d84e5d9a987c', 'db7d7790-d209-4a09-832a-ef78128ce3df', 'legiscan-904916'),
  ('8945d8c1-3ef8-4f2e-a047-5fcfa1bd3eca', '0ea1268a-7936-4e51-88c8-7e31de063d4c', 'legiscan-904916'),
  ('98d3c282-02fb-4225-8c30-608068f3b79e', 'b5493cd3-4d31-45ba-afe1-743c8571c60d', 'legiscan-904916'),
  ('9c04a5ac-5247-4e2a-a1ad-f4d87f8db877', 'f13d869e-5eb6-4936-9614-f91ac4962d19', 'legiscan-904916'),
  ('e7855cc3-fae6-4bd3-834e-9c1d03c79e22', '3b708cee-a64d-4b3b-9ccf-08833dab8f3d', 'legiscan-904916'),
  ('f39ab83e-8ea5-4de5-8a3f-038bd6e94eae', '42a5ebb4-d562-4b64-b9fd-2b9a8a1429ef', 'legiscan-904916'),
  ('7f56fec9-64b8-4e23-9832-29b169d31344', 'fc0fb2ba-35f7-4493-830c-5b79810bfc69', 'legiscan-905166'),
  ('8f46a542-a4ca-4c80-913a-13240b16c0a9', '9bece471-ae82-4e9e-9207-1e6a5a5dfc18', 'legiscan-905166'),
  ('d75275c5-eab3-4bfc-aec6-248d584c4026', 'b069b3f7-f02b-42de-8f11-8e6f1ae21832', 'legiscan-905166'),
  ('d763128a-32ca-4908-a93b-00800aaaec90', 'e7d687de-866b-4f17-a838-9720c261df49', 'legiscan-905166'),
  ('3982ad7a-20bc-4fa3-81be-4c9431898ed8', '4f460e3e-8fdc-4d6b-8fa6-40b957cccaf9', 'legiscan-905312'),
  ('3c0e5f4f-6455-471f-b1cd-f95a37329551', 'a7397c09-5a9d-4ea5-ab8b-f92be35707e9', 'legiscan-905312'),
  ('8ef69856-5d49-408f-bc81-2ef6a1c4bf1f', '83d104fe-083a-4f3d-bec0-7f9fb9bbc725', 'legiscan-905312'),
  ('d8165bca-f7da-477f-8736-64953cce2389', 'b5c1b971-7c9c-4f58-8900-2001c6fb36ec', 'legiscan-905312'),
  ('26061bc1-7481-4c64-8d0b-3dc0b52383d5', '8b8e3cac-cf05-4039-b579-426bc67308b6', 'legiscan-905473'),
  ('a1043608-20f2-4b24-b226-6956f402faa9', '2b705c72-6c39-47b9-91aa-6974c910e2c1', 'legiscan-905473'),
  ('a387393d-d4e0-498e-a944-882f047076a5', 'efffb111-1e19-4ab0-9c05-e022f6832530', 'legiscan-905473'),
  ('c0835aef-3be4-40f8-9dec-5cacdde0f534', '0bf8325d-1832-4760-831c-03ed514d1115', 'legiscan-905473'),
  ('c2da9898-35d3-4be4-b0e2-2dbe0a1d9344', '67ec99db-2172-4b70-8c00-ba22f58880af', 'legiscan-905473'),
  ('dd13aff9-2c74-41be-92e7-6f6f04010941', '6522ae4e-1eb9-4b2f-afff-1388f3747371', 'legiscan-905473'),
  ('dee26c02-1396-4d10-b871-c4c431e4689c', 'c2de4b55-a74d-4b6e-986a-bdce96ac5344', 'legiscan-905473'),
  ('2837b0e7-6fa4-41be-9ede-9e15fd8a7ba0', '4e3a5383-b46e-439c-9286-100f9555b06e', 'legiscan-905494'),
  ('3826e530-122d-4d2f-8024-8e831f699521', '16e6919f-8e76-4091-be83-5f7b011e0541', 'legiscan-905494'),
  ('48f904da-65c2-4d4b-aa8d-d6d703e9094c', '823059a8-daca-45d4-bf27-de2985d3dd6f', 'legiscan-905494'),
  ('54007b00-b2bd-4737-b13c-40b9813c35c9', 'a0ed7af8-71af-4a5e-96fa-e5a646422dd3', 'legiscan-905494'),
  ('5c6d5622-6f54-49d4-bb66-4bb80dc61e4d', 'e523d1c1-9f6e-4135-9c3c-27d66d43218b', 'legiscan-905494'),
  ('7a4ef97c-8660-4b6f-b9ca-e9d6b0ca7f80', '57190975-c8a1-4ba4-bb2d-750bbbf30541', 'legiscan-905494'),
  ('92b98183-3df4-47d9-a33b-83f859b3e68b', 'cd91f134-c9a0-49ce-aeb3-7f5d3633c79b', 'legiscan-905494'),
  ('b5ef9d5d-db3f-4c66-811c-1fffb96b249d', 'fbeeb0a4-07a6-4486-be36-6f2872c85876', 'legiscan-905494'),
  ('cbc3495d-d538-4141-8bb2-f6625b082bc5', '488f0a8b-8bc6-422e-aedf-253254757724', 'legiscan-905494'),
  ('d0d4fd53-f4b0-43e0-8a97-a8ceea7895ea', '2f9da31a-1676-4333-ae1a-bb8f47f39f4a', 'legiscan-905494'),
  ('d4ce3a2d-28d5-47df-95da-1c3762e46e16', '0a058d7b-e3a8-4065-9434-6b160e269654', 'legiscan-905494'),
  ('ea425b5d-bb74-4431-a801-4d4d9f26751a', 'a4b7207b-e48c-46b0-aa62-6af7f7271765', 'legiscan-905494'),
  ('fd023e8b-0a81-4198-98b1-2b948c21c734', '539bbedc-5362-43ff-95f0-ebc9d9412844', 'legiscan-905494'),
  ('fd0ecb61-510f-4cf3-ba2e-8b3d66f072fa', '3b395fc0-e73a-478d-b740-3a8769f491bb', 'legiscan-905494'),
  ('031b97ce-b2b1-4a43-8597-8e4344eef81b', 'e7b322f1-3540-4cf3-9533-9df0a226d3ee', 'legiscan-905902'),
  ('105d5f76-56f3-4c60-80b7-6630df5b2934', 'ec659b8e-aa33-4a59-a212-a0d975bba2b0', 'legiscan-905902'),
  ('1ec593ea-fb81-48af-94b8-edc87d50ff2a', '87ad4303-3a95-451d-b807-3861790abb6c', 'legiscan-905902'),
  ('236837c0-70b5-407c-83d8-3b70ab732dd7', '828659f0-30d6-4010-88d7-d9dd62fafa48', 'legiscan-905902'),
  ('50fd5c24-f66c-4ab2-ab8e-a9718f16d9e8', '9b26e3dc-a725-4939-bcf4-9583bce6381e', 'legiscan-905902'),
  ('550c14f1-c82b-494f-8de4-ec02f243904c', '55f3af96-87a9-485b-958d-efe2aa5ccc76', 'legiscan-905902'),
  ('6914e930-561a-4227-878b-cfa238d538f3', 'c335b529-7389-42e5-b740-9e6b81ee8c92', 'legiscan-905902'),
  ('990c7d7d-7cf9-4288-8fc9-05f6c9ca2125', 'f7eeef64-9a1f-455f-92de-6ea3892221a7', 'legiscan-905902'),
  ('b3b06936-da84-4cb3-9239-bc6e14f5f48c', 'dfd2cda8-a86a-45b4-80fc-89c94b25e064', 'legiscan-905902'),
  ('e7cd9579-8bec-45e6-8775-724ca93f35a6', '6a5990d1-ac8e-4a5f-a29c-204014c5fc5a', 'legiscan-905902'),
  ('e937e810-32a8-442e-b96a-3048fab605c9', 'dcdd74bf-305d-45fd-a9f0-b786731ba27b', 'legiscan-905902'),
  ('fe731c94-dd89-45de-b078-cff84c07c74b', 'bef4c090-b721-4076-b7fe-ff113534586a', 'legiscan-905902'),
  ('4e940fef-f1d6-40ec-97c5-bbda4f4806bd', 'ed292f6e-6568-47ab-ae5a-12c52f65c331', 'legiscan-906128'),
  ('5c7761ce-dd14-4ef7-b054-12c061f14d5b', '688ef334-bdc3-4d8d-868e-ef310d9801ab', 'legiscan-906128'),
  ('15c65524-9d42-45a9-bba7-9e5af145a6ff', 'e4b09a55-9e37-4e06-9c1f-0aca9e759d98', 'legiscan-907649'),
  ('28874178-78af-4100-9f86-43b1672a5ccd', 'abbbe62b-4e4d-4940-b2d0-f35135a8c422', 'legiscan-907649'),
  ('2b68bd92-cf91-4136-9daf-0d89c00d3375', '5c80d8e0-f46e-4fe0-af5d-8cd65a7d2e36', 'legiscan-907649'),
  ('2e0f66db-07b6-46fb-90c6-63aafcbfe861', '3e35c6cb-64dd-49d8-a8b7-3608cfe89fae', 'legiscan-907649'),
  ('35160916-e3d5-4eb0-a65d-0452acd53988', '0e5c2176-71bf-462d-af39-ff7df0a535fa', 'legiscan-907649'),
  ('35b032f6-66d0-4dc0-b82c-5f415237889c', '88dfcf0a-5154-4a7b-9062-9789216286ea', 'legiscan-907649'),
  ('9ae67e67-fad0-4a3c-901b-5549a28431bd', 'b9edbf3e-da64-495a-91e1-4508d563c79e', 'legiscan-907649'),
  ('c7d641bd-fdf2-4f82-8fcc-8e321561e1f8', '2dac8e10-750b-4305-8a61-c672ab6a3eb3', 'legiscan-907649'),
  ('e20cba8d-3cd8-4565-84c5-4e7781b3547f', '07f7ba5c-ba92-46bf-bc67-68f18a7369ce', 'legiscan-907649'),
  ('ed13ad1b-619b-4c54-be14-84aa9c6e2e89', 'eeb2e34e-9072-42ae-87a3-87e8b5436344', 'legiscan-907649'),
  ('edcb1b36-042d-482f-8483-fc31cde8293b', 'de516824-6115-4d50-8146-18be87e533db', 'legiscan-907649'),
  ('0cad7263-8b23-4bae-8086-39b17c97854f', '3932b113-377c-408b-a911-23241f77d55c', 'legiscan-908519'),
  ('270c2cbb-e6ef-4802-a46c-7d5573641fc8', '09a69391-419e-4c48-afff-10d5993fe4b9', 'legiscan-908519'),
  ('28f4bb36-0c89-43fa-b1c1-f20cf6fd5655', 'c9ee6612-8d27-4ea8-9b63-bba597441f96', 'legiscan-908519'),
  ('3ce78308-bf84-4da0-94b7-cbae1bfc202b', '7800d4da-16ca-4fb4-bbaf-a13d1faa4d1d', 'legiscan-908519'),
  ('44d8d452-5304-4e18-868c-444ecfdf12a0', '731c3de5-5c69-46c2-9275-1391a2dc30d4', 'legiscan-908519'),
  ('4a446e4a-9390-44fc-a58c-c305baf53b15', '1e679b49-4b5a-4569-afc0-831ef7bcde3a', 'legiscan-908519'),
  ('68a26ba6-2b5c-45c5-92d5-ffad0be20cd7', 'c49d296f-bdf0-42e8-a3d4-b889c67c8614', 'legiscan-908519'),
  ('9e7b6ccb-3441-4183-bcd4-03f7330448bf', '76ee9870-e2d8-43c2-9574-1633acf98011', 'legiscan-908519'),
  ('ab391ebd-2ff4-4811-b27a-08ec71fef7b1', '35de1fa5-61bb-4ac9-bece-696a2e955d53', 'legiscan-908519'),
  ('acb8446b-1d44-434d-a66e-f006b34b0f1a', '7f5a53c8-b588-4dfc-82b3-c2f1d8507fc4', 'legiscan-908519'),
  ('bc89c958-2387-4194-a44b-80df958f2575', 'f412d8ff-7dd5-452d-9226-ef2402ea472d', 'legiscan-908519'),
  ('c901b33a-d802-4de9-a875-fd1b72037c37', 'fc5fdef3-1fff-4daf-bae8-7b03b51b390b', 'legiscan-908519'),
  ('c94458fe-a00b-4307-b6c1-0ce6a202cbc1', 'a0351cf7-083c-4654-98cc-8b78a064adc7', 'legiscan-908519'),
  ('d81b3205-78fe-4de8-96d8-fbfaee7c8c8e', '9b5b6675-6897-4810-8967-e28232fbd213', 'legiscan-908519'),
  ('06e54b53-a375-4cb3-b564-7d3b53a7447f', 'de123523-dc93-4a99-a144-10d3cc7da6b7', 'legiscan-910012'),
  ('087b0e0b-76a7-418d-8625-6a5e33ee786f', '9ba09d68-49fb-4bf3-8614-4bf15c96586e', 'legiscan-910012'),
  ('24b5baba-a013-456c-aff6-6358f8b8655b', '1fc59a48-4512-41dc-9163-0ff66149bc34', 'legiscan-910012'),
  ('261bae82-0003-403b-b395-57bf80a947af', '777a3c0c-a11c-4091-96d4-e9da2fe8a70c', 'legiscan-910012'),
  ('87fb1896-59ce-45df-8b74-7fa131eec9ed', 'd0087b58-4a19-45bb-830d-e351963cd9e3', 'legiscan-910012'),
  ('2c490127-b1c2-4753-8248-6a8e371b2a03', 'e5c54063-8fe3-4591-8e9e-bb74aa9c2816', 'legiscan-910096'),
  ('3652722e-7997-4bb0-88bd-9618001b540e', '259bf1b1-35d0-450e-8ebc-85be9a29ee4a', 'legiscan-910096'),
  ('40587305-a33b-4697-a7bc-a6d188a88245', 'dcb7a120-2452-4721-bf95-3023ce73b363', 'legiscan-910096'),
  ('5920492f-b6ea-4546-b0cf-dab8356e51f3', 'ce0ab7b2-9b8e-4fce-a665-48bec73eab2f', 'legiscan-910096'),
  ('7440612c-a42e-433b-9afe-3e9bd80e1a21', '4beda56f-e063-46fc-a1a6-06e046ce45f2', 'legiscan-910096'),
  ('82108dab-a886-4151-9e2a-369ac3aba1a3', '0f6cec58-636a-4332-ab4f-e861ec6b0ab8', 'legiscan-910096'),
  ('bd64b958-6d83-47a7-b151-e37e1707560a', '439194ae-a5b2-4820-a2d6-9f75cc92f2ec', 'legiscan-910096'),
  ('c5d3d529-0c46-4e37-a76a-c385b09291a1', '03e7c53f-8205-4416-b79e-cdd815fe32e2', 'legiscan-910096'),
  ('d69b937e-de28-4bec-ae6c-7e4fc8b46679', '192f7060-ebb4-4d31-969b-7d6cdded0cae', 'legiscan-910096'),
  ('db6ca179-e726-4551-88a3-375dfbe6912a', 'a62decf0-80ff-4cfd-9ff7-4d0deb3cf25f', 'legiscan-910096'),
  ('f3156e1f-94fc-4de7-bded-de38a3e8280a', '226465c2-428a-4c14-8b13-cde41acbdb3d', 'legiscan-910096'),
  ('162e7f10-3fdb-43cd-b8c6-2d22c24c506f', '275b97c4-2ccc-4a6b-b110-e3de4b6dba58', 'legiscan-910232'),
  ('62512576-8a3c-4504-aec6-e11619dc4b31', 'fef8bcf3-ae46-4755-a09d-f27c65e5b0ad', 'legiscan-910232'),
  ('742ae0d1-2417-4aa2-81da-8a461329ab75', 'dd435034-30fb-4f6e-835e-5ec315204fcc', 'legiscan-910232'),
  ('922f05fe-6b46-4fcd-8109-23dd7537adcb', '632e84ab-7771-4556-855e-6fa7e60e8b63', 'legiscan-910232'),
  ('a4838dba-62e0-4c63-87c9-64781d9d66f8', '11979dfd-1d75-49ea-b0d6-439fc51648c3', 'legiscan-910232'),
  ('c2afb41c-58f0-456d-b0b8-824e27992a8a', '87a0f6fb-4018-493c-be4a-a489c2bcc7d3', 'legiscan-910232'),
  ('e3c3e963-5453-4cbd-a5f8-ef15b8a06132', '6395128e-5709-4458-a4d0-0a6495719fd1', 'legiscan-910232'),
  ('fccbbad2-8370-44c5-93fd-4fbdda6b5b66', 'bc7c13db-50ab-4566-93d4-1ed666db57d8', 'legiscan-910232'),
  ('263f5c47-c18a-4c6a-ba20-65b0dc0e80c7', '06c6c5ee-58b9-4c8f-8442-01b77ccb5d1f', 'legiscan-910260'),
  ('435595db-04f6-40d9-9a0f-25e39353a8a0', 'fa9a0087-d295-45c4-8edd-0e69b3b41bc3', 'legiscan-910260'),
  ('6d7c7a5d-4e1a-475a-852d-0d042fe7b864', 'd171d6e3-05c3-48b3-a8fb-f9b922f0100c', 'legiscan-910260'),
  ('77975fa5-44f0-4b7d-ae5c-7bc1cf1f4262', '17a8e8f3-a939-4bd7-b12f-9bffef226e6b', 'legiscan-910260'),
  ('897fcbf5-8f70-453c-b150-72740851c6c8', '23474db1-b475-49d2-a529-b1c1867dada1', 'legiscan-910260'),
  ('988a6af4-7187-4cbe-be9f-4614a564ae24', '1c2e079e-e443-4c24-87c5-c966254b7f2f', 'legiscan-910260'),
  ('a6a64f1c-2a99-40b0-b083-6ff0b66cea48', '07347053-6c4c-42ce-af33-d6c4d894822c', 'legiscan-910260'),
  ('b447635b-02c8-4ecd-aef5-b04ae2348621', 'bb4282f7-9d70-41d0-88dd-c36f149446ba', 'legiscan-910260'),
  ('0e768abc-6312-4db0-af9d-cbd579d4ddc3', 'ea0d3c9f-bcb3-4596-9634-2f0743828745', 'legiscan-910275'),
  ('343c6520-fb12-4d0d-a1ff-b602b4177c76', 'f8322e3e-33d9-4b99-bd41-894110d6750e', 'legiscan-910275'),
  ('3f74d563-166f-4b38-a5d7-c77420da9a6f', 'bb4f9563-39b8-40b7-91fb-603286296638', 'legiscan-910275'),
  ('409fc095-26b3-4787-a432-d78bc59612e0', '1e1018a5-766f-4232-b873-34b26e213174', 'legiscan-910275'),
  ('55363979-c448-4c77-9f33-de0641f76ee2', 'c7c43e2c-c08c-4d05-8dc3-1dc3f6e5c6c3', 'legiscan-910275'),
  ('cb353f4f-070f-4e0a-8bc6-02a20f46497f', '2ba88620-ab64-452d-ae40-108b521e476c', 'legiscan-910275'),
  ('da873775-038b-4caf-a2ac-562a921bc07d', '7ce6622a-c639-4abb-9f69-1c3004a8247b', 'legiscan-910275'),
  ('ee80b97b-88cb-45c1-a123-df278f5ef94e', '6887d7d5-cb35-4b1c-8630-c05875f4fb83', 'legiscan-910275'),
  ('0e9b8075-cfd3-474a-a686-b5384ac6da02', '9e1c4226-ec4b-4089-bc4f-72e0118576ec', 'legiscan-911346'),
  ('3cede96e-14cf-4d27-8005-b0485d6a2e4e', '5e9cbb2c-3873-4cae-84c5-4bbefeb8c6a5', 'legiscan-911346'),
  ('3ff662d8-89b5-4ebf-8af1-3de836f261c0', '1d231cff-5f73-415f-954f-41b8820635c1', 'legiscan-911346'),
  ('5454b468-6627-4f8a-bff2-aa058406078f', '912f2a56-147b-4f5f-94e4-29b6b7492074', 'legiscan-911346'),
  ('784055a7-7a84-45fd-b57c-ca5f57e89b40', '29d9c3de-16df-42f6-b255-8339496bb497', 'legiscan-911346'),
  ('94348b70-d47a-45ba-a31f-27715b9934ee', 'f8fdfa68-e307-4462-9f75-de76728fed75', 'legiscan-911346'),
  ('9eff14ca-c5b3-4fb6-a533-238f68752b7d', 'ff28f1fa-592d-4702-9d87-db0103c66c01', 'legiscan-911346'),
  ('a529d708-011a-4775-a782-6076658fe224', '740d2809-5320-456b-bdb4-7b0f7bdacddb', 'legiscan-911346'),
  ('be83062b-d198-42ce-af15-597ff4aeadd2', '133f21d7-3a8a-44b5-86c0-9062425b84e7', 'legiscan-911346'),
  ('ceafb90c-6942-443c-ba35-14cdacf39776', 'd7dd6435-b6bd-47e9-9922-5dc0dfeb555d', 'legiscan-911346'),
  ('e79892f7-ef5e-4067-8cd5-275cb3fb8591', '73bdbcce-2783-4583-a2ea-1a0fcd752d2f', 'legiscan-911346'),
  ('f439f3a2-8fc1-4ff9-89ea-93e3b1008384', '1c0fdd34-c8da-4f4e-aab2-9375d145ac2e', 'legiscan-911346'),
  ('f5295691-1579-4ec5-ac83-aa199cffc783', '949fd702-a4ce-48d3-af68-e519509e72ef', 'legiscan-911346'),
  ('727ea0f9-46a8-4b9f-a70c-f425dedcaebd', '6f4323c9-b113-4dd4-980f-0683d74b9dfe', 'legiscan-911553'),
  ('91a269a9-368d-47e7-8f7f-0a693f7d12e3', 'f08286bb-47d2-448e-ae08-f06c5d28b5ef', 'legiscan-911553'),
  ('d28b04ca-c902-4276-b102-8328549af4a6', '295b0f00-8190-46c9-9ae4-f0260f5a00bd', 'legiscan-911553'),
  ('034467c7-20a3-42da-a686-bf457b6777f4', 'f5c18af3-9cb1-4d56-8b1f-beb06955d574', 'legiscan-911915'),
  ('172983f9-331e-4f53-b98b-14e9f9f25b60', '937df06e-be63-4a79-b8c8-646ba9f9257e', 'legiscan-911915'),
  ('22ab411c-af76-4db2-9b97-76c05c76def5', '8cab5ad8-f13a-47eb-9475-b2c4eda5884f', 'legiscan-911915'),
  ('2995cf61-fc5b-464f-997e-5d390bd7c9f9', 'bdfb3a4d-7df1-42b5-b0f5-1aa8b7839188', 'legiscan-911915'),
  ('3d7dd35f-d435-421d-9882-64236f595e28', '5b753918-b3dc-4c91-aa8b-2f877b1d6b30', 'legiscan-911915'),
  ('5e313c68-d64a-45a2-aedd-d64f96003cec', 'b8456a9e-0f65-4eb4-af4e-f7126eaf903e', 'legiscan-911915'),
  ('66301e1f-4e53-4482-835d-78c4dc50ba7a', 'ba3d0b9f-152f-4922-872b-6bd1581598e8', 'legiscan-911915'),
  ('9663f4eb-3c6f-426b-9764-160cb17240ea', '86d926b0-1b7d-404e-ae8e-80f034db49e6', 'legiscan-911915'),
  ('b29f85bb-736c-4cea-afd9-c63befea81e8', 'd62d8cbc-f0b3-4836-9b32-e3e349b08d27', 'legiscan-911915'),
  ('b2e83ebb-247f-4c79-afb0-00117943ae28', 'b0247c3b-3ea0-4086-9888-b01461ac39ee', 'legiscan-911915'),
  ('b735717c-3b84-49b9-9780-9719747ceb3c', 'aaf5fb30-5992-4b95-8e9e-b4ed7a9148d7', 'legiscan-911915'),
  ('dac53fb1-7d0d-4034-a904-d9319d92904d', '566c3a5e-1ed7-4956-a6e8-27cf6a205889', 'legiscan-911915'),
  ('f28a3bc4-372e-499a-8c68-9263b870d125', '761cd31c-cdd7-4e66-ae12-ea54aac42f6e', 'legiscan-911915'),
  ('f4c4cc69-d9af-4d56-8b8d-4c6a1e40142e', 'f39fb6be-4615-4260-af52-165e641be51b', 'legiscan-911915'),
  ('100deb81-70c2-487a-8637-7aa3868c7ca1', '651916b8-0ddb-469c-a26b-2cbcf4f29517', 'legiscan-912140'),
  ('7e212c5a-b8da-486d-8ae2-827a19de7026', 'fc138f3d-2f11-44e1-9f7d-12eb16d073e3', 'legiscan-912140'),
  ('88a83813-a20b-458b-bf96-ae5aa2e68cc0', 'cf39735d-6fa3-4f3c-ad76-5af552f0b542', 'legiscan-912140'),
  ('93b822b6-88ea-4eea-ae92-f120912d3981', 'ce3b4abe-029c-4e5e-8afe-3052ff6b32c9', 'legiscan-912140'),
  ('964a1057-19c9-4c5f-8465-b22102d3388f', '4721b67b-0c20-4255-bea0-3f9ed4791d33', 'legiscan-912140'),
  ('eee5dd88-c547-4080-be32-8f758c2a1a37', 'd79862f6-aa51-41be-9314-d5d5b83a0f56', 'legiscan-912140'),
  ('f76fa56d-e3a2-49ff-a05d-b6e673ca2b32', '0682c3d0-3c39-4fe2-b4e3-c895e30026b4', 'legiscan-912140'),
  ('115c67a8-c772-4cba-a249-6caccb2d960a', 'fbde7c98-0950-4e7d-9904-2df641d538fa', 'legiscan-912530'),
  ('214e3429-faa4-4da6-bbbb-a717bd2ccedd', '6b445370-e629-42bc-b3a9-d1c60ae285b3', 'legiscan-912530'),
  ('4d1c681f-9f68-4bba-a8a4-d8eb63d61d7e', '81a4a64c-3a6c-4295-872c-c085b5086718', 'legiscan-912530'),
  ('5496279f-5b7c-4c94-8e27-27ca65dd7457', 'e8fd6741-f897-427f-b8c1-2b0ec59c4810', 'legiscan-912530'),
  ('7efd6d4d-1199-4017-bf25-abba9e6a4fa9', '4d7223bf-194b-407a-9b97-4228566babc4', 'legiscan-912530'),
  ('7ff93203-3e0f-445f-b71a-6f58197eb019', 'e04583bf-75f2-457b-a420-38243737b15d', 'legiscan-912530'),
  ('98595c76-8421-4a53-99d1-849450ee0b0a', 'fa11daad-48d6-4288-af84-5c27412e56d6', 'legiscan-912530'),
  ('a1ae22cf-9be2-42eb-9650-25e53ecf862b', '604e5e02-8510-4944-b3cb-1f80ac90fccf', 'legiscan-912530'),
  ('dbda0cb1-a404-4ef4-989e-b3928c7d81f6', '44c50378-1f76-45bb-87f6-7fb11c246ac7', 'legiscan-912530'),
  ('e2951878-52a9-41ad-86f3-2cdbf49d7ae6', '0f16bf4d-fcfd-4577-bb8a-db694afb9307', 'legiscan-912530'),
  ('eca72dce-141b-4a09-9164-3814cc230f8e', 'ddcbbdbb-c34d-4664-98ea-2aa58ce5db25', 'legiscan-912530'),
  ('f07ffff7-b2ab-440b-a981-5f668ac7e94c', '3f7bc739-22b5-411f-963a-cf822627fa17', 'legiscan-912530'),
  ('f37df513-1433-44ba-8c92-3070c611e0dc', 'dfefc861-4786-426d-8cdc-30be7842a257', 'legiscan-912530'),
  ('1464458b-42f4-4a59-a0e5-375eb3d822c2', '17c6f253-ae76-4dee-ac74-c186d4aa5d40', 'legiscan-912562'),
  ('20056b89-23d3-4f1a-9d5d-02eac8aaabca', '6fd15738-b20c-4169-9e54-51d8cf6c6472', 'legiscan-912562'),
  ('2061a9d4-9990-44a1-a200-11a77f42713f', '25781f2f-849b-4e14-88fd-96ca9e06cdf6', 'legiscan-912562'),
  ('386bda0a-3fbe-43b6-bf03-28fee6f4ccc6', 'cc8acafa-4cd9-4ca6-bf2d-cfca7c12fd21', 'legiscan-912562'),
  ('39450c5f-713e-4fe6-826d-da02b2dcc1f2', '0afe285e-0d5a-48d9-aa89-c5964b1e47d6', 'legiscan-912562'),
  ('3aa40b21-d7dd-492f-9982-634d8690d98b', '70c0cafb-ade1-46a7-ac4a-57d2a194625e', 'legiscan-912562'),
  ('aa987dd0-4f44-465d-94dc-b6bb9e68ea01', 'a53858d8-07b5-4ad1-9bf9-c2b530df3cec', 'legiscan-912562'),
  ('c0faec12-0d98-4b8b-898b-f537ecb13819', '39e93a86-89de-467d-a6a8-f9f7d921455f', 'legiscan-912562'),
  ('d0a38a9b-08a4-4a0f-abbf-06cf7cdfdeba', 'a6ef76f6-29b7-4e24-93fb-a43eaeed5894', 'legiscan-912562'),
  ('e68978af-8e2c-454a-9c92-14a881fa1c96', '815da44a-14eb-4546-baab-f7d0538fd03b', 'legiscan-912562'),
  ('0c6e469e-2e92-408c-86b5-d65728c1bd4f', '17e2ea37-3e58-4cd7-80da-9572bd64161b', 'legiscan-912676'),
  ('1e7c4d4e-2119-4f5c-9554-a157e1f78ef7', 'd7e70b8e-5ae5-4263-b01b-68c08c5e7244', 'legiscan-912676'),
  ('2129ef54-f546-4b43-b963-6c425ccccd17', '082018d0-ce7f-4731-92d2-5d2d2ee7128a', 'legiscan-912676'),
  ('48c52d24-ecbb-4d59-8526-5857baa09ec8', 'e84a3e73-2143-4b8b-b652-aee5b604fbc7', 'legiscan-912676'),
  ('7c99369b-041b-42bb-a946-7827dd5e52ce', 'c9eb54c9-ad67-415f-ba73-bc9976a8f17f', 'legiscan-912676'),
  ('8dfab33a-6221-422c-a85d-bda4d3aff931', '31fe71dd-b37c-4fbc-a92d-bd532dd1f4e4', 'legiscan-912676'),
  ('d0fd85b6-585b-4aaa-abdd-bc8e93e138aa', 'cbdaa262-fb45-4be3-9c8d-a50e44567f1a', 'legiscan-912676'),
  ('08300d93-b6f9-466b-9c9b-5403c9a8650a', 'ae4a8a93-7e50-4bd1-ab06-bfb0abe0b333', 'legiscan-912950'),
  ('1ff917b9-551e-4c7b-8226-0fc83ee494f5', '21d42116-320b-461b-8f78-e65654117636', 'legiscan-912950'),
  ('42c3ac2a-b081-44c1-b08b-7c2291911532', '0c658333-5339-47e5-8cd7-716d5fd354da', 'legiscan-912950'),
  ('597dc708-3e32-4985-8394-ea522b4905b2', '0bd87c70-f417-4bbf-9d20-678b72fc8beb', 'legiscan-912950'),
  ('c30e2a66-24ea-446f-b05b-ee4f39b7826f', '2fdc98fa-5abd-4766-b49c-3641994cc7a0', 'legiscan-912950'),
  ('3b243679-4e03-4970-a5e6-70c3fb41e7e1', 'bafa4909-faa5-4890-aa70-f7a8804f6924', 'legiscan-913414'),
  ('65bb183f-beb4-44dc-baab-aaccd2474e17', 'f036ca8a-d972-47b4-851d-8eb48798b1db', 'legiscan-913414'),
  ('a3ab8d47-443a-486c-8744-2b4025d4c2b1', '5a265af7-ade3-4a99-bec7-d6c954eae1bb', 'legiscan-913414'),
  ('ac10d8c4-4010-4326-a6a5-346f0e12a45a', 'f7790a82-d2cc-4635-869d-bc8280c7420f', 'legiscan-913414'),
  ('acb90c63-027c-4446-aa92-22c1dde83285', '9ea6fbbd-cb36-40a5-82e6-dd40acdbfc6c', 'legiscan-913414'),
  ('adcfd23c-1090-481b-988a-26b39c09de88', 'ec2464e4-87e6-4e08-bfa1-887cf191d6fa', 'legiscan-913414'),
  ('b31f60ca-b859-4551-b3fe-ca1bf84a6344', '97f85179-a3c0-4413-9d6e-ead29cac8194', 'legiscan-913414'),
  ('ef90f6be-516f-4faa-9165-d782b9270a9f', '41de8435-0fa8-44c7-b6b3-eb47113a4c17', 'legiscan-913414'),
  ('045f8275-07b4-420a-831f-254da319ea97', '41b27be0-9283-48c9-bdfc-8b81b9931ce8', 'legiscan-913627'),
  ('d1619150-f6a5-47e1-8601-69eddfdd884f', 'ad4e7198-5d21-4bd3-9c55-84d6342f4921', 'legiscan-913627'),
  ('e001a274-a4a5-4f4b-bf6f-a0dacffaee7c', '99bf24fa-b58c-4444-a11d-1b44b8649092', 'legiscan-913627'),
  ('ec5d8462-82c6-494c-8dc9-bb8dec869f8e', '47edb062-aa19-451f-8719-e928498be071', 'legiscan-913627'),
  ('15937409-253f-49ac-b924-1209a8226cf5', '6a5d9aae-b8af-4f09-8105-0a3de6e9d834', 'legiscan-913915'),
  ('4c7959f9-df6e-41e7-9c44-65a03bdbc133', '4f0480a6-6158-40e0-b584-cb44cb099006', 'legiscan-913915'),
  ('cb16b4c2-5708-4b21-82a8-b36130072713', '26c2c752-f4a9-4c2b-8e5b-f2a00633225e', 'legiscan-913915'),
  ('41958935-9343-4ad0-a800-fa0a1ec2bba5', '4badfafa-a7c6-4867-920b-b4ec24ea8461', 'legiscan-915004'),
  ('5e7c191f-23d8-4ef3-9ba2-47ed52a65f1a', 'c5cb5bd7-dd52-465b-aa46-f11289a596e9', 'legiscan-915004'),
  ('7bcc5415-50da-4a76-8d6f-ede96016a708', 'c266bb2e-4037-4365-8dbe-3e53720f093f', 'legiscan-915004'),
  ('a655e76b-72b0-44a8-b920-fcc40d4341cd', '481d2a35-228e-430a-bbdb-024a4da310c2', 'legiscan-915004'),
  ('f1ab9b0c-3568-486c-bcb4-a3f60f56443c', '3b22d8ce-3600-48f6-8e77-80e81fb0ca97', 'legiscan-915004'),
  ('f271ccb4-922b-4c39-87cc-7f26b0aecb65', 'e2c3eea6-f12c-4363-afbf-16b825f6c702', 'legiscan-915004'),
  ('f7408917-6df5-4b4e-b96a-c0ed9d6085ec', 'f2f1dfa7-495f-43a2-aadb-755020317416', 'legiscan-915004'),
  ('08e9fbdf-c976-4c78-8c6d-852cbe915331', 'd017c8fe-fc80-417f-a368-561233c9c8f3', 'legiscan-915179'),
  ('4f756cfe-94fb-40e3-a6e0-f34e03dab079', 'b769e5d0-39e9-466d-a602-3073845b0b15', 'legiscan-915179'),
  ('b8924516-0624-4543-a50b-e28f199163ba', 'b37e0358-be38-4d92-affc-a893a5a6a47c', 'legiscan-915179'),
  ('f95a76eb-4f3e-40ac-a469-58735847366b', '70f1a411-c6d2-46ef-8ce8-732f9a9e0e52', 'legiscan-915179'),
  ('25cdf1bc-02bd-4a67-b19e-0c9de9ff6698', '7a5ff988-7d6f-4fc4-8bf1-66ffd4883f61', 'legiscan-915813'),
  ('44e68b7b-f5ee-4fc7-be65-d4e220292c6b', '9336197e-20e1-45cb-a18b-c0d422c7b9d0', 'legiscan-915813'),
  ('4c489d37-9beb-41b4-80fb-d45d6a3ed636', '38c4e0d2-5358-4683-9c31-110c94206a9c', 'legiscan-915813'),
  ('64264e32-cbee-403a-91b7-5738956188ee', 'e9654b62-2e3d-433b-8592-d8a5c90bde48', 'legiscan-915813'),
  ('8681829a-73f9-4889-ad9b-40d0d6e7ebc3', 'fff823fb-7d89-40fc-b1b8-88fe6b347915', 'legiscan-915813'),
  ('900a460d-1eb5-4fe0-b00a-e7e14b92c17e', '5abf4e04-4d32-44d0-bb17-822b9a6b6c49', 'legiscan-915813'),
  ('935e2745-74df-4ac3-a890-42a5c3360dd4', 'd3763bf2-7a85-40ba-9b2a-7cb05387ab40', 'legiscan-915813'),
  ('94d46cdc-f39d-447f-a685-75c4860c6b93', '9ec49e2b-912c-4b19-96b7-31e96ee0985e', 'legiscan-915813'),
  ('95478b69-15c3-4a82-b361-75002b02603f', '8f2c48e5-db01-4391-a150-e7900d4d6b85', 'legiscan-915813'),
  ('ec2a54a7-aee9-4e30-bb08-2e97f40ab4d1', 'd0afdee2-0da0-44bc-8f94-f95295edfcdb', 'legiscan-915813'),
  ('f83de5c2-aade-4ee8-9002-9091e9fcc4b5', '17630963-7a00-4886-bfce-70a4517d52d9', 'legiscan-915813'),
  ('0bbf679e-4fbc-495f-9ff4-f2611848e834', 'edf3dd8c-3b35-4671-b31c-0259b3637ad6', 'legiscan-915814'),
  ('54f68c36-21a9-42a5-9a34-9ddf6011a00a', 'fed19d3a-6b3e-4205-a108-9c80ce7033cc', 'legiscan-915814'),
  ('65e9ad63-96a1-4609-87ea-c7b1072205a5', '98881957-50e9-416c-a392-4d77012a496c', 'legiscan-915814'),
  ('7c215233-6ba8-464d-92c2-9b4eae1cf459', 'ce6b9915-9904-487e-8e80-192a605b98f7', 'legiscan-915814'),
  ('888a0c3d-d999-4564-b4af-ebe39d0be4bb', 'a1bd5c8a-3308-44bf-ae66-75d27abd2b92', 'legiscan-915814'),
  ('b0e6b7d2-5572-49a9-93d9-cdb62e080437', '6f055f50-4ba3-46ff-9d2f-1ce662e16c94', 'legiscan-915814'),
  ('d3adb809-18a3-41bb-b756-e8aa1cd3aa9e', '0c5b1c1a-56dd-4e14-8098-d3b48283de9e', 'legiscan-915814'),
  ('e636f4ce-39a9-4b76-a958-cd128423c820', '92747fa7-216d-4fdd-b35d-79703b2ca6c8', 'legiscan-915814'),
  ('eda458eb-019b-4c30-b5a9-91ef48c37384', '3f810fc2-e98b-4650-8ee4-f98cb1ec18b5', 'legiscan-915814'),
  ('f5a5d1f3-7c76-4485-be5c-d6e578917acf', 'a79d229f-8fb5-49d1-9470-b829d1d0f40f', 'legiscan-915814'),
  ('0b6f5ab2-f437-4766-b8c1-81648522e294', '6ec19139-ed3b-43bb-a897-40cfc4253231', 'legiscan-916082'),
  ('255c5caf-27c1-4027-a13f-ccea7b9a1576', '6d3bb47e-5dd4-42ba-950f-521d5f325209', 'legiscan-916082'),
  ('6fdf6683-9794-4536-97a2-e8c82ea7a9b0', 'bbd58c53-6357-47d1-9ef6-c653403ca2ab', 'legiscan-916082'),
  ('8137321f-d1b0-458a-89a1-48a4ccb02fb3', '0b9c393f-ba87-47e4-bbd8-7fc2677668ed', 'legiscan-916082'),
  ('9df5c909-5f17-4b0f-a105-cd64e48b1938', '246611fa-5664-4c0c-b77a-019c60dbe1de', 'legiscan-916082'),
  ('ef86ec5e-43bb-42e6-8140-d6add2309ea7', '6b42a72b-0bec-4929-a0f4-15946ea04f72', 'legiscan-916082'),
  ('f9042350-3db3-4e73-b6df-2fd85acf1f45', '6dbc8a53-a381-4109-9537-0bd3905602a0', 'legiscan-916082'),
  ('f95fb29d-f287-40a7-83ed-98e834fc269f', '25e13f81-ce1b-42dd-932c-c1c83dbb3d2d', 'legiscan-916082'),
  ('2dd62e89-2b90-4054-a28a-3eb02258e672', '135eab42-bd85-402b-9c15-cda6e6e7e5ab', 'legiscan-916126'),
  ('454849aa-0e9f-4997-852c-17c9425ff227', '8d92c0de-a78d-4d54-b414-d9e3c30c0085', 'legiscan-916126'),
  ('733b9e1a-18de-462c-85a1-394d384ef4a0', '59d70012-b6ad-4c3e-847c-007c98ce2f28', 'legiscan-916126'),
  ('89eaa410-de06-4b13-88ec-141dcf5f44e8', 'eb543b28-21a7-493b-9279-569cf9cef288', 'legiscan-916126'),
  ('a220057a-67ce-4db2-a4fe-b2310aa1c86f', '26f56f4c-b198-4b8d-afda-456391294958', 'legiscan-916126'),
  ('b2dd9804-342b-4782-a3f8-c000fd356922', 'd491761e-ecef-4bff-8c5d-1d33420c6aae', 'legiscan-916126'),
  ('d97d1979-f3fe-47d2-9ea0-03dfab37d463', '9db0394c-1ae4-41e5-843f-36607f2e8e8c', 'legiscan-916126'),
  ('e1832f28-a91d-4af4-ac97-bd19380d0845', '9199e860-73cf-4bbd-b0db-eb7e57c176e0', 'legiscan-916126'),
  ('eddfc5e2-9531-466c-a5b3-beab64e2b217', '2fb063a1-0ca2-4301-9919-62c37e6da2b3', 'legiscan-916126'),
  ('f03a2f89-6231-43b9-8537-4ae2a52f5036', 'c9256a99-787f-4741-9d35-ebf4ac9c2628', 'legiscan-916126'),
  ('fea15f4c-3e83-4aa5-ba50-6e791ced7ca7', '323c018a-99cb-4a98-80da-621fa33a3d92', 'legiscan-916126'),
  ('01629dd3-8dd1-4512-a6db-6ba086f942a3', '342647e6-696f-4a0f-981e-e6342463922c', 'legiscan-917412'),
  ('1ae8496b-2d06-428a-95f7-6430c1213557', '4c3f4eb4-645e-4747-b076-26fecd7b21b4', 'legiscan-917412'),
  ('2ddbb009-5431-462d-91b7-0d1d986b6ba8', 'bd541c94-ef73-419e-91e6-efb5e54bb0c7', 'legiscan-917412'),
  ('3ca3e59f-4d50-4aba-8afb-6157a202dc0f', 'cedcd7c1-23cb-47ef-9201-bf282aa64d26', 'legiscan-917412'),
  ('425097d2-cd57-4973-b143-2f4316ef468b', '5b72ce2a-42d0-46c4-9589-c6373c09ccfc', 'legiscan-917412'),
  ('4dee8dd1-f801-4f00-8803-14082c73e8d3', 'badcccbf-f7de-4f5f-a66e-d32405b87cef', 'legiscan-917412'),
  ('9f5a13da-2188-498e-9c05-d889e1b8bc09', '4a56f6ea-0f38-4962-80f3-7a2ee711bf44', 'legiscan-917412'),
  ('b14afb7d-04b9-4b5f-a3a0-123b2a6fb7a7', '8f33e79d-91a1-48b0-9c90-328a438f1097', 'legiscan-917412'),
  ('b7f0471d-6d29-46d2-81e3-cdc0f1ecf27c', '37bb16ec-a2ed-4744-a08f-01d45abfcff6', 'legiscan-917412'),
  ('cc2abeff-5843-4e2e-a5b3-6292abbae075', '6b9ab2d0-4e99-41e4-bdbd-b9daa0af3e93', 'legiscan-917412'),
  ('e050ccea-cb4d-47fd-99cd-e95e9e1767a2', 'e9c7373c-a21b-43b9-819e-b2c8123fcef7', 'legiscan-917412'),
  ('f4d287d4-5ea1-49c5-a8eb-1d666d9f2085', '007a1079-1bf1-408c-9ace-39738d7818a3', 'legiscan-917412'),
  ('fbcd89ee-1592-47d6-baa0-02482978330b', 'f6002a1b-7a99-432b-8cd9-572027776240', 'legiscan-917412'),
  ('fc1fd228-4fdc-40c8-a77f-be4db823e804', 'c28c1c43-ed93-4120-a8d6-1993912c0200', 'legiscan-917412'),
  ('119e0b74-0f2e-4f59-bf1c-333bf939a314', 'aaf897df-e705-4581-9408-2603fe68b45f', 'legiscan-917914'),
  ('232248a8-c63b-4297-9bb3-598834bc19ac', '9a04fcf3-f563-4848-a3db-b450a504fce9', 'legiscan-917914'),
  ('2c01230a-54d8-440e-8d57-5a5c727a3318', '93a32fb5-1feb-4359-9fad-629d963d8b23', 'legiscan-917914'),
  ('6c6930ca-b99c-4988-96b2-1d010777e5e7', '82114e2e-4022-41ba-ad33-6977063cc834', 'legiscan-917914'),
  ('741c27ae-ff7a-4c60-979a-cc1662a4b24e', '0a7e22a6-6529-439e-b44a-cc1539d90049', 'legiscan-917914'),
  ('8c812ddb-d850-46cf-83e9-e6e2cefdce51', '3c535808-ff6c-410d-80e0-46cbfc6bddbf', 'legiscan-917914'),
  ('cc9b2cfa-d757-486b-825b-44777047489c', 'c507ccea-d0e2-4b40-8156-86f75699e5bf', 'legiscan-917914'),
  ('d99cb889-c012-4b56-a8f5-217a25097fe3', 'ea345df3-fe4f-4a5d-9630-9ecdecf0dc79', 'legiscan-917914'),
  ('dcec49cf-0d19-4a1d-a842-812813bcfd48', 'f37bf403-36e2-4a93-9fcb-305ae1880d00', 'legiscan-917914'),
  ('e885078b-f7bf-49b0-80fe-b0c1ce3327fc', '51e262c1-7671-4d2b-b210-e651c39e57a0', 'legiscan-917914'),
  ('f093d2d0-5ca0-42fa-81ae-67752470fa8a', 'c967587e-f024-4b5d-8d62-81abe6389ff1', 'legiscan-917914'),
  ('18c47155-aca3-4bd8-ac66-6e455164d73f', '05cfdd33-26c3-4433-9e91-1a5cdee09c4e', 'legiscan-924438'),
  ('471b371b-9bf2-48e7-85a0-2aaa2ab06dd7', '4164c331-4623-45c3-aea9-ef13187d3fae', 'legiscan-924438'),
  ('7453bb81-ff64-43d2-a443-2d0eb0978c6c', '08ab61fb-fa6a-4aae-9386-570570163391', 'legiscan-924438'),
  ('a32e40b0-07e5-4d68-9c56-60e0e7899832', '1b984010-534c-49e5-a518-cebf70e31a6f', 'legiscan-924438'),
  ('0ab1187a-fd72-48da-8932-bc6e617bf298', '7fd9630c-5a0f-429f-b67d-a0239cceb270', 'legiscan-926195'),
  ('0e9501a1-5da9-4c11-88de-50b0253ea0b6', '78004ffb-c6ae-441a-be34-ab4ad8c36b15', 'legiscan-926195'),
  ('4253cbae-925b-46ba-8e14-2e970fdaf527', '6129c64d-e7bc-4ecd-ab05-e5d54cc58ec8', 'legiscan-926195'),
  ('ef5ec46d-03e2-4d69-9328-242e9f2ec14a', '2cea9ac2-6b4a-49f5-a069-d86c398e4e6d', 'legiscan-926195'),
  ('60c4587c-7637-4fc3-af65-99cfc97f2dfd', '6e033fe2-459a-4bf5-89a0-3bb05239a823', 'legiscan-926318'),
  ('701b9f02-9289-48f9-a597-f8a12362dfc9', '484d5cae-d115-4563-9181-d08513c8f557', 'legiscan-926318'),
  ('7aa9ab3c-c380-466c-a308-e1dd073fea24', 'f54c72af-55f1-4011-aa26-5483f1bf11ca', 'legiscan-926318'),
  ('b6d53da1-3a43-4411-b366-de5462bd72ac', 'c4b6372e-e650-49fe-879f-88b2640f926d', 'legiscan-926318'),
  ('00ad2f66-40cb-43c4-afba-9738d886d29d', '158c48eb-d60c-463b-842d-fe391506d829', 'legiscan-926445'),
  ('06f018df-25a7-4779-8aeb-7acf6dc4fcb8', '169055ff-1d90-42d7-a873-331f3323fe0a', 'legiscan-926445'),
  ('0ed4b014-68e6-49d3-9dd1-dfeb4ec9e364', 'ed1f3223-e959-45c2-aca5-2140b887f80a', 'legiscan-926445'),
  ('230b637c-60a3-4200-b98b-33689219c424', '212ccd6e-e865-4a61-b463-8b4e72808ae5', 'legiscan-926445'),
  ('243c3598-2f59-406a-9498-609061b60e78', '81a0eb5c-3dc3-4503-ae36-182f4d40d5b1', 'legiscan-926445'),
  ('4017855a-d6f5-48c9-a06f-808747ecab3f', '7d8964e4-6d4d-41b4-961e-f7192677df22', 'legiscan-926445'),
  ('43a70040-658c-4180-953b-335ecf6f7fa9', 'e644d674-7c33-46d3-b481-65142576e1c4', 'legiscan-926445'),
  ('4588072d-f175-4fd0-b8f9-32504b547c79', 'ff1c3237-4379-429e-8a53-75b136a5b3bb', 'legiscan-926445'),
  ('460817ab-5ab2-4e16-ae35-027c76c893c8', 'a4cb4bc0-e4e4-4d40-b8e1-ef93f3d8f4dd', 'legiscan-926445'),
  ('4658a6cd-32b1-478c-bed7-8e2d18b14d46', '6817248f-71a2-46af-b3a4-c864f8400770', 'legiscan-926445'),
  ('46a51b09-b882-4a01-8072-dc6800ed1a26', '5817fbaa-0d9d-4f5c-8178-ec999e6f7956', 'legiscan-926445'),
  ('485572e7-d9ad-4977-aefd-8f9cc4bffa7a', '9253d476-3348-4a0e-9184-990c5f42136f', 'legiscan-926445'),
  ('551d3911-951c-4ef7-ad92-22857285703d', '91b27756-a493-4609-8afc-8b5ffa14f08a', 'legiscan-926445'),
  ('55ca20a2-79e8-4cd5-b2ca-47754a15e115', '42e417b2-16e6-40a1-b9f1-08b43cddbb5e', 'legiscan-926445'),
  ('56439dd1-bdb2-4901-8109-203313703eb6', '31d0f9a2-8a22-4159-8ff7-7a3621595ff5', 'legiscan-926445'),
  ('58ea8fa9-3c0c-4cd9-88b9-eba6e9e3aa8d', 'fb9e2dc1-f591-4636-b41f-de39d157da87', 'legiscan-926445'),
  ('5cd9e927-f1b9-447e-984c-a14e107ca23a', 'c803151c-13a6-4073-8721-4ca97ac43d17', 'legiscan-926445'),
  ('6cae1474-29dd-492c-810e-fabe749aa10f', 'aa225ccd-5900-4695-9a59-a3abee0dedff', 'legiscan-926445'),
  ('6e91b84a-90ba-41a7-96e2-b652755c9a0b', '03ab9499-b1b2-4493-8dde-761ae678a89e', 'legiscan-926445'),
  ('6eb4df4b-867f-4f99-8218-5bfba8158031', 'c52832d0-5d50-479f-895a-a3ff59f6e71a', 'legiscan-926445'),
  ('7144f7a3-82c4-4cf7-80d4-a62a2e816ee6', 'fb853072-9a9c-49ad-8c97-d39a21305fe3', 'legiscan-926445'),
  ('7dacf6f4-7afd-448c-996c-21cc5999770e', 'de5da748-54f1-491c-a108-6f979a04aa3d', 'legiscan-926445'),
  ('7e924ece-bbe6-4a18-962f-5500fcad184a', 'a81da8e5-4483-402c-b1c4-8a0377cfe365', 'legiscan-926445'),
  ('88abeb03-240a-4ceb-abc4-8443532bf23b', '91e8bc26-2dab-44b0-bdcd-dc9e5b6e9d7a', 'legiscan-926445'),
  ('8da4dd27-e460-4ec4-bc80-1ebeb045f79a', '998320df-de80-4f63-a3ac-8b393569aef3', 'legiscan-926445'),
  ('92d46caf-cbaa-4b46-9c67-1f8ab25017a0', '8da81101-5188-4691-8d54-1c0751c12463', 'legiscan-926445'),
  ('9371634d-8acf-4cee-a235-92f8a6a4c947', '2ac76a19-6788-4fb1-9fa2-0528865f0a8f', 'legiscan-926445'),
  ('97c53f87-17b1-4f8c-a289-a9d9da8cae2a', 'a0d09cb7-ab21-433b-9d8d-29343c64f396', 'legiscan-926445'),
  ('a463fc71-d3ab-4439-b8ea-fb0ebc55b9ee', '0073d3bf-8780-4899-ad46-e5ded6edf319', 'legiscan-926445'),
  ('a6ea3dc5-c5d8-4190-998c-1cf79e8b4634', '6b03361f-321a-449f-aecf-3618236168ec', 'legiscan-926445'),
  ('a71a89fd-aba5-40ad-a632-edc8c5207351', '88d47f0e-46f5-4a24-8740-4b532f94209f', 'legiscan-926445'),
  ('b4e87734-aa0d-4196-a25d-810242294be3', 'ea076671-fca4-4aa0-81f8-33f14c3cc696', 'legiscan-926445'),
  ('baa8e397-ee2f-4f41-884d-2732697005cb', 'e8e61557-7a29-4f19-b9e8-c53c69501553', 'legiscan-926445'),
  ('bb7998b7-0187-4487-be92-a7bc97e77922', 'f4948841-e557-4544-b8ac-4e7aa3b7a9ac', 'legiscan-926445'),
  ('c7f09075-24e3-4a0d-a226-493dfc116eb2', 'ac23ea4b-ccc0-4bf5-a13c-f1d6bd41a025', 'legiscan-926445'),
  ('c88b9beb-c586-4709-be65-e056fc0724b3', '6d0fe11b-a60e-4225-b197-0d0e3596ccac', 'legiscan-926445'),
  ('cb314757-45c7-4107-8b82-0a563706abb9', '4a859c22-856b-40e8-8bd7-c0f401bd5017', 'legiscan-926445'),
  ('d2c48f2a-2220-4634-ae03-4c3d2418acf7', 'dcb72848-ffb2-49a8-bc50-2903aa1679d6', 'legiscan-926445'),
  ('d9fe0d50-b807-4b48-a270-010d3b4f9d78', 'b4e1969e-f568-4761-bce1-a72ce9a0e090', 'legiscan-926445'),
  ('dac942b8-0c40-4d7a-9dbe-352108462d6e', 'ce167280-0e09-435a-b1bb-38fb0c6a9160', 'legiscan-926445'),
  ('ddad728b-8200-4ac9-b427-d818324446c6', 'c8a59a44-d6b9-4bc1-9aed-cf2e993ff944', 'legiscan-926445'),
  ('deba0ba7-f4d5-4a47-af2e-f9aef1f4d79e', '7a512b95-12f6-4e51-b652-7681bc1cb0c1', 'legiscan-926445'),
  ('df4107f1-1b0b-471e-af17-19f51cc57c3c', '75ba9f15-1fb6-4e54-b92d-088c34517a4c', 'legiscan-926445'),
  ('dff647fa-c058-4f4a-81f0-69486930ea6d', '13a1e123-25d8-46d8-8397-dd894387a3eb', 'legiscan-926445'),
  ('e1fdfa06-b315-4366-afd4-eaf4a7080dde', '4d82818e-4a8d-4d57-bab0-24a547fbbe10', 'legiscan-926445'),
  ('f20bf1f8-ad32-47ff-ba15-acfbf8348d66', '0575f9cc-b2f7-43cc-921e-990730dbda6e', 'legiscan-926445'),
  ('f29c420d-1b30-4b55-bf4f-7a2d1266e729', '4f601d2d-1b4b-4bd4-b2d6-b0113839fd39', 'legiscan-926445'),
  ('48021eea-fafe-40a6-9813-67970563f86e', '5b66e518-cf4d-4041-ae4d-b05830680bcf', 'legiscan-927199'),
  ('4ae00263-2f29-45af-8ca0-ffa2de44c0d7', 'cffcbe94-a64c-4365-9b31-5af85008da0e', 'legiscan-927199'),
  ('650d2f85-eed1-4c5a-8a4a-6f6ba254702f', '984266f2-8ba7-4c73-b1d8-fc3d577e1de0', 'legiscan-927199'),
  ('8cb6868d-a58f-494c-a2d0-afa0cf1ab607', '353d3556-ad90-4624-b568-1ab13e007194', 'legiscan-927199'),
  ('c2b76297-4562-45ab-924a-364ad3ace33e', '0fbc79e9-9104-4897-9981-6ebe5334ef2a', 'legiscan-927199'),
  ('cd436ef9-c6b5-462b-9741-be17f8445f22', '112bef2d-a413-4696-91bc-9378120dfb6e', 'legiscan-927199'),
  ('db995c6c-1c75-460c-bbae-a43bc4f82e97', '3f61d259-2be2-4aaa-9718-263c8e32fd05', 'legiscan-927199'),
  ('f90c61bc-067e-4daa-bedd-2f3a1e7b07aa', 'c18d56d8-db75-47d0-8fcf-f543b422e445', 'legiscan-927199'),
  ('172729ba-fc07-44d5-99c0-7886361c9ff4', 'eab3d841-d000-4bbc-9710-a11f10fb10c5', 'legiscan-927623'),
  ('2054ec49-7e54-46a4-9cdd-0a0f9c790970', 'd0bd79a3-6ba0-4787-9cea-00e8ccad5487', 'legiscan-927623'),
  ('5964ae83-f491-4a45-94b8-acc660773cf3', 'd8e3abe2-d101-4c95-ac89-e711cad24bd2', 'legiscan-927623'),
  ('76b95495-5e70-4ba3-a4e5-2b282844371b', '83e445cb-946c-446b-81ba-0fe18ccd7f0a', 'legiscan-927623'),
  ('bc6485b0-f5b4-43a3-84f8-cc4c8a198911', '4f840fa7-0c8a-4679-b5e6-5bb41325b02a', 'legiscan-927623'),
  ('35c57302-1137-4452-900d-77b72eeafaa4', 'd4233ccb-8914-45c4-9dc8-dfc143b9467d', 'legiscan-934291'),
  ('4405911c-032c-4332-ae3a-488d99b706a0', 'dafebac5-50a0-41a8-9f1b-d3a274fba236', 'legiscan-934291'),
  ('4c4c0be2-064e-4738-adce-a47336a7e847', '9de40a30-c392-4bea-99bb-122abec7900f', 'legiscan-934291'),
  ('4da6b47e-7bf1-4686-8e3d-27fb75e1fb13', '62e37d83-4b33-4e6c-a79f-05df036a5e4d', 'legiscan-934291'),
  ('51087de3-fdaf-4618-bb05-03bc6989c360', 'a35352ed-1fa9-4cb1-8dba-4bc7efa58fe5', 'legiscan-934291'),
  ('7bfbc3b1-6b1a-42fe-addd-ae53e9849c3d', '265efe9f-f5c4-48e4-8b48-74b3e38313b8', 'legiscan-934291'),
  ('8b495e27-956e-491c-8312-b8b598f2043e', '393cfd06-45fd-47c6-a811-fe4d77edb6a9', 'legiscan-934291'),
  ('963261cd-56d5-4641-b534-3f9dc689f0f8', 'd82f1df4-f970-452e-88fb-1e8f396b32ea', 'legiscan-934291'),
  ('b7e64987-e6d3-4376-92b1-6fdfae2c6817', '82f593ed-0247-481e-afdc-b2fc2f4913f0', 'legiscan-934291'),
  ('ba7746f1-e19d-4c81-885d-2d02818052a5', 'f00b0351-a79e-4af9-8dfb-cb2b34960882', 'legiscan-934291'),
  ('c43e98d7-c09f-4195-b2da-40d81982c5e2', '6e97cbf0-4e26-42ac-aac9-547553ae15e7', 'legiscan-934291'),
  ('e7e3618b-babe-4eb6-a73d-710a9d22b2ad', 'c1adf62a-1f3b-4150-8091-1e8c92ad5da9', 'legiscan-934291'),
  ('efb80bdc-9c7c-4014-886d-8224cfd356f0', 'cfac068a-6658-4a5d-94c7-145b5e3de762', 'legiscan-934291'),
  ('201843d1-23d1-484e-bcb4-7ce6dd90e1a5', '3963339c-3de5-4628-adca-b0aa81a43c16', 'legiscan-934340'),
  ('26f0c146-a819-4763-be7d-cc8177462a17', '16ee956a-32bb-4dd0-a860-43973d33d31b', 'legiscan-934340'),
  ('3d38f83a-3f34-44b8-b565-f5964a5a009e', '41458705-36c9-4b32-8c84-46b0bcecfd2d', 'legiscan-934340'),
  ('6a694a4b-8ea6-4247-9507-e79dbfdbe31a', '2c4cc177-e444-4084-9cee-71bd5c0fb82c', 'legiscan-934340'),
  ('85dfde38-f948-45ad-9dd2-4ba3bab1177d', '4838be5f-eb4a-4b2d-bffc-cef9588d66f7', 'legiscan-934340'),
  ('98dd0ebc-c65f-4139-8f54-4deb39d93be2', '525c0e62-1d57-4b5f-b775-0c7eeefd7d0c', 'legiscan-934340'),
  ('ab1a759c-375c-45c0-a771-2ca59fa74a72', '18afd5b0-7e12-42ad-a9a0-23153313bd53', 'legiscan-934340'),
  ('c2faf572-becf-4480-b160-ca41ef2f9e30', '3af87076-f366-486e-8376-d861bd169e15', 'legiscan-934340'),
  ('d0941ecd-c657-46e0-99be-5ce27aa1e42f', 'ba062928-7c84-40da-8924-198662bde0aa', 'legiscan-934340'),
  ('d659a679-937f-4c9a-a096-039f8383c456', 'c74a8cd7-1591-4de6-831b-e6f6414b9e4e', 'legiscan-934340'),
  ('de43366b-dc49-4660-aa76-3bed148bd822', 'c1f917b7-3e13-4304-a386-270215f3827c', 'legiscan-934340'),
  ('f229fa1f-ef1b-4bbd-956b-5ce9e92ee58a', 'cee23640-a01e-4417-a3c0-2dadfad54e24', 'legiscan-934340'),
  ('f539bd70-deb8-4599-9444-dc8bdc3ec5a5', '1d08cf01-b6dd-4c2d-a32c-c7ad02aef5a9', 'legiscan-934340'),
  ('150aa50b-1569-4120-8c5a-e6a507be3a76', '88b7c9a0-79c4-4d72-8095-51d1b598c39c', 'legiscan-937749'),
  ('16bce46f-c2b7-437d-8d4e-66c447c5151c', 'c4f7387a-54c3-4faf-92a2-f15d1c9b1a3a', 'legiscan-937749'),
  ('4dc362b3-6387-43ad-b49b-733330ac37f0', '162bb1d7-3a78-4791-ba74-e1d492674a8f', 'legiscan-937749'),
  ('5ea8627f-36a7-4ace-ae7e-38a6d0700a61', 'f63c1b4e-f058-406e-bb2c-e80e1948871a', 'legiscan-937749'),
  ('7c6bb02f-612d-4b9d-afed-ce19165cef6a', 'd1f5c33e-1134-4475-9493-ff27cae2d45b', 'legiscan-937749'),
  ('12a78f0c-1f16-4d55-816c-e03a68673e60', 'ce7c6462-3a5f-474d-8b6f-a6d6290630e3', 'legiscan-938178'),
  ('1c5fbd65-93ce-4a6b-9b66-285e780cada6', '3de0104b-6160-4e6e-8aa4-442f365f28a2', 'legiscan-938178'),
  ('1f31f10a-8155-4a3c-9f93-142a9724a483', 'bf88e877-c451-4fb2-ad9f-27d7b621f352', 'legiscan-938178'),
  ('21a8db33-da0e-4950-bcbd-fde27a8d661e', 'a4c2d3be-2c45-44e3-9312-69b90d383747', 'legiscan-938178'),
  ('2fda4716-1e50-4b97-84b4-fedaa945a36e', 'cea17081-96c7-4a7a-898d-eb12600d1d72', 'legiscan-938178'),
  ('392a45d2-2866-4240-8beb-bb9e66ec601b', 'd4734888-efd0-41b7-b60a-6c2866827d00', 'legiscan-938178'),
  ('5f310c51-8be2-474c-b61e-eb84d393a395', '050849b3-3532-45f7-902c-30beabc497ce', 'legiscan-938178'),
  ('737ea84a-4c90-4c64-ba97-ec1d2f852e5c', 'f927d13d-7300-472e-acdf-9feb5aad71d5', 'legiscan-938178'),
  ('89227ace-2a81-40e9-ad10-44899791c758', 'a71fe3a2-aaf8-432a-b9b2-f1419a60ba62', 'legiscan-938178'),
  ('97469329-a470-486d-b549-e5a2fc62ffaf', '872e6846-2475-434f-9c0c-9b2ee08c5aff', 'legiscan-938178'),
  ('9c254437-4f7e-4db1-b274-dd8c883e6746', '35773c9e-d4f0-4472-9659-f9a393057cd3', 'legiscan-938178'),
  ('9d13fef3-cb2d-4360-84a0-fc620d057357', '1cecadad-49bf-43b7-8b05-19b3fd20690f', 'legiscan-938178'),
  ('cfb4029e-4720-4bb4-90ed-523145e2d955', '5a2f9cc2-4001-4961-b58b-141b2b549478', 'legiscan-938178'),
  ('db170282-d303-4d90-811c-6ac0d35d2acb', '3efcdb2d-78bd-43b0-9754-602eb14d9b03', 'legiscan-938178'),
  ('886c0dba-a34a-4669-96bb-cc0d017e20a8', '7f961b1d-acbb-40d6-9cf1-9b5bc1b9d73f', 'legiscan-939309'),
  ('a40d3466-5b2a-4113-84e9-7c07a70c1cb9', 'bdb54d77-1987-42cf-ae9a-04c0e22a11de', 'legiscan-939309'),
  ('ab658d84-4bb0-4e7f-8022-e393b6149eba', '5bf2ee29-e207-46ad-aab1-79fd8741ea20', 'legiscan-939309'),
  ('f7d0fe20-daee-4c33-a04d-b4916fbe7b3a', 'c6456838-6f04-498e-9346-558f37dc6ea8', 'legiscan-939309');

DO $$
DECLARE v_ok int; v_gone int;
BEGIN
  SELECT count(*) INTO v_ok FROM ca_0695_rows c
    JOIN essentials.legislative_votes v ON v.id = c.id
    JOIN essentials.legislative_votes w ON w.id = c.twin
   WHERE v.session_id = '01001e0a-f74a-4b99-9f6d-f6e1a3c9bb92' AND v.source = 'legiscan' AND v.external_vote_id = c.rc
     AND w.session_id = v.session_id AND w.source = 'legiscan' AND w.external_vote_id <> v.external_vote_id
     AND w.politician_id = v.politician_id AND w.bill_id = v.bill_id AND w.vote_date::date = v.vote_date::date;
  SELECT count(*) INTO v_gone FROM ca_0695_rows c WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_votes v WHERE v.id = c.id);
  IF v_ok + v_gone <> 446 OR (v_gone > 0 AND v_gone <> 446) THEN
    RAISE EXCEPTION 'CA_0695 PRE: % of 446 rows checked against their kept row, % already gone', v_ok, v_gone;
  END IF;
END $$;

DELETE FROM essentials.legislative_votes v USING ca_0695_rows c WHERE v.id = c.id AND v.source = 'legiscan';

DO $$
DECLARE v_left int; v_twins int;
BEGIN
  SELECT count(*) INTO v_left FROM ca_0695_rows c JOIN essentials.legislative_votes v ON v.id = c.id;
  SELECT count(DISTINCT c.twin) INTO v_twins FROM ca_0695_rows c JOIN essentials.legislative_votes w ON w.id = c.twin;
  IF v_left <> 0 OR v_twins <> (SELECT count(DISTINCT twin) FROM ca_0695_rows) THEN
    RAISE EXCEPTION 'CA_0695 POST: % rows left, % kept rows present', v_left, v_twins; END IF;
  RAISE NOTICE 'CA_0695 OK: 446 VA 2020 Regular Session LegiScan copy rows deleted; kept roll calls intact';
END $$;

COMMIT;
