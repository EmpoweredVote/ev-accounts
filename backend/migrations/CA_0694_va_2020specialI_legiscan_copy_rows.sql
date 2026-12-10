-- CA_0694_va_2020specialI_legiscan_copy_rows.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-09 (bill-history follow-ups run 2, A6).
-- APPLIED to prod 2026-12-09 (apply-migration-file.mjs; DELETE=54) under Chris's blanket yes (follow-ups run 2).
--
-- =====================================================================================================================
-- CA_0694: delete 54 LegiScan member votes in VA 2020 Special Session I that repeat the same member's vote on LegiScan's record of the same LIS vote
-- =====================================================================================================================
-- WHY (todos/2026-12-09-bill-history-9x-va-legiscan-superseded-copies.md, item 1): LegiScan keeps, for some LIS votes, a second
-- roll call on the same bill and day (an earlier tally, or other wording). The disk supplement wrote both whole, so each member
-- of such a vote holds two rows. Every stored LegiScan roll call of this session was compared with the bill's LIS history
-- (legacylis.virginia.gov legp604.exe?<code>+sum+<bill>, read 2026-12-09, tools/copies.py); each roll call LIS lists fewer
-- times than LegiScan stores was then read on LIS's vote page (names by position, tools/verify.py): the roll call whose text
-- is LIS's own and whose yeas and nays equal the page is kept; the other is the copy. A copy row is deleted only where the same
-- member holds a row on the kept roll call (CA_0664 rule); copy rows of members the kept roll call lacks are kept.
--   copy roll call -> kept roll call   bill  date        rows deleted  (LIS vote page; why)
--   legiscan-976149 -> legiscan-976197  SB5045  2020-08-19  7  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?202+vot+S10V0006+SB5045; LegiScan 'Senate: Reported from Rules with amendments (12-Y 3-N)' beside LIS's one vote; same members as the kept roll call)
--   legiscan-976572 -> legiscan-976675  HB5115  2020-08-24  14  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?202+vot+H11V0009+HB5115; LegiScan 'House: Reported from General Laws (11-Y 8-N)' beside LIS's one vote; copy differs from LIS's names by 1, kept by 0)
--   legiscan-976595 -> legiscan-976696  HB5090  2020-08-24  14  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?202+vot+H11V0010+HB5090; LegiScan 'House: Reported from General Laws with amendments (16-Y 6-N)' beside LIS's one vote; same members as the kept roll call)
--   legiscan-976657 -> legiscan-976665  HB5106  2020-08-24  14  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?202+vot+H11V0008+HB5106; LegiScan 'House: Reported from General Laws with substitute (11-Y 8-N)' beside LIS's one vote; copy differs from LIS's names by 1, kept by 0)
--   legiscan-977049 -> legiscan-981260  SB5008  2020-08-27  5  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?202+vot+S12V0026+SB5008; LegiScan 'Senate: Passed by indefinitely in General Laws and Technology with letter (8-Y 6-N)' beside LIS's one vote; same members as the kept roll call)
--
-- The copies are also listed in data/bill-history/roll-call-copies.tsv (decision copy), so the supplement (listed_copy) and
-- the weekly job never write them again.
--
-- OLD VALUES / ROLLBACK: every row deleted here is saved whole (row_to_json) in
-- .planning/research/bill-history/followups/va/mig-2020specialI-rollback.jsonl (54 lines, read 2026-12-09 before apply). Restore:
-- INSERT INTO essentials.legislative_votes SELECT * FROM json_populate_recordset(NULL::essentials.legislative_votes, <rows>).
--
-- GATES: PRE — every staged row is a LegiScan row of this session on its named copy roll call, and its member holds the named
--   row on the kept roll call (same bill, same date). POST — none of the staged rows remains; every kept row remains.
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0694_va_2020specialI_legiscan_copy_rows.sql
-- =====================================================================================================================

BEGIN;

CREATE TEMP TABLE ca_0694_rows (id uuid PRIMARY KEY, twin uuid NOT NULL, rc text NOT NULL) ON COMMIT DROP;
INSERT INTO ca_0694_rows (id, twin, rc) VALUES
  ('1a4263e3-02cb-43f0-b335-8f7ef7bb3ab8', '253df347-3256-497d-bfa2-61784a9f8596', 'legiscan-976149'),
  ('299f24b2-742a-42df-a14b-ad09dc8db96a', '554b3af9-a537-4d43-a980-a184596483f9', 'legiscan-976149'),
  ('52044b65-beae-4715-8263-5b52c847513f', '420709a4-691f-4025-8605-786fd43f6c30', 'legiscan-976149'),
  ('540f8fd2-c9f4-48bb-820e-2330f5103428', '4eee1c39-91e6-46ba-9469-bd57c9a46484', 'legiscan-976149'),
  ('671b782f-4f8c-4e57-ad8f-9eca15e0da95', 'f1ab2f79-bbb8-4075-b4f3-cbee0900debe', 'legiscan-976149'),
  ('83ec75c1-f41c-4911-9467-d58aa11903aa', '16fee9d1-643d-416b-8645-425c3630a566', 'legiscan-976149'),
  ('aa149f23-db99-4b3a-8517-01780ebcf6dc', '8fdba16d-9d02-4b49-b2c5-bedc1fc45ebe', 'legiscan-976149'),
  ('09f0890b-3618-4898-8444-375303fb04e2', '7dc4c849-9c33-43ba-aa7e-618f920f99ab', 'legiscan-976572'),
  ('1f7cd714-6fbf-4643-a21b-07b9924a2ada', '2a95887a-f6d4-4e20-8432-111e36a7d6dd', 'legiscan-976572'),
  ('353adb55-e363-4fc6-83e6-702db203283a', 'a286bcf0-e57c-46ef-9fdc-dbdcff1ad2d6', 'legiscan-976572'),
  ('46ca5e76-9333-457b-948a-e694a6cc4b7a', '012e3971-9ed4-41de-a248-86da0f47db54', 'legiscan-976572'),
  ('6123dcd1-04fe-43d5-ad53-71a21135e346', '3d81ed3e-c266-4f58-a509-7f3b9b4fc4e6', 'legiscan-976572'),
  ('6288f522-7344-4d98-ac37-5b6db86324be', 'fef5b073-443f-4c7a-9062-f955ac70a5ff', 'legiscan-976572'),
  ('7646ba02-bfc5-44a0-863e-9ff1ed6bae7f', '380132de-5a60-44f5-a13b-6a55191d3f14', 'legiscan-976572'),
  ('7d6a669e-668f-4111-981a-f16d456360a5', '83265079-b80c-401f-87a8-e8e14d071653', 'legiscan-976572'),
  ('8ab630c5-a296-4876-aed8-6a943d00679a', 'd71c7749-f09f-4fd3-8965-2d6013fe64f1', 'legiscan-976572'),
  ('9d09a41f-9ece-4717-88fa-11e8981ffb4c', 'be4706f9-c4ad-49cc-97f6-aeb6af118b27', 'legiscan-976572'),
  ('9e68070c-5586-4966-a028-da3b908a0383', 'b494b1f0-e50f-4515-9e6e-555fe6fc393b', 'legiscan-976572'),
  ('ba792934-37f8-421a-a48f-91c77f61df3c', '005e82e5-3be5-456a-9e0f-cb51a6e992d6', 'legiscan-976572'),
  ('c6f3340b-1bc5-4c5a-9a77-cdaf9c0d6b2b', '6b3ead01-8814-4109-ba7a-23bd853657ae', 'legiscan-976572'),
  ('d5c5b68f-33bd-4d75-a2c5-ce6751fc5a59', 'cd01a87a-7aeb-465d-83ad-8c77890e2543', 'legiscan-976572'),
  ('26fcb9d2-d25a-4f0e-81fe-bde3ff5212ef', 'ac6af71d-1690-4faa-8838-c2aac5b90d50', 'legiscan-976595'),
  ('3467acb3-f940-4ff9-b02e-fa35087171dc', 'abf1ab76-9ca6-4064-8327-db8dbb3eef7f', 'legiscan-976595'),
  ('3f215413-7f16-48af-a7b3-42710b31340d', 'd47e2743-06c9-4ec1-8bc8-99ac4a267cf2', 'legiscan-976595'),
  ('4bf8d5ea-5cba-4ecd-9fdc-53b64494a545', '6b207e9d-97a5-40bb-8dcd-fe8e811f93ec', 'legiscan-976595'),
  ('4c9ecd2e-5284-4086-8579-b1ae7486fd2b', 'dc4fec84-4e27-46a8-8803-a464046774fb', 'legiscan-976595'),
  ('60a0c21e-ee84-4ec0-90e2-e85f31c01429', 'b8968607-0c7f-4e9b-896f-40b7988c8131', 'legiscan-976595'),
  ('6509da76-c8ac-4dcc-bc4b-38e940b29da9', 'd36d3978-0957-49c6-ad77-a721c654a4a0', 'legiscan-976595'),
  ('6563ab03-aef9-4b41-bc70-a3a7ed45fdd4', '7e712247-adeb-4d3f-b21c-4e377779155e', 'legiscan-976595'),
  ('676789eb-d697-45f8-b560-dfed727591bf', '26914690-35c7-4db3-aefe-91919ce19517', 'legiscan-976595'),
  ('7f28288e-d154-4b50-b9c9-2b3b16f9827e', '31a57cf7-b6b7-4d4d-83c1-64006c6beadf', 'legiscan-976595'),
  ('d1b0f2b3-8495-4966-9355-623141e52334', '943de264-d61a-4df1-8301-d777cc156481', 'legiscan-976595'),
  ('e74855fd-1570-4858-ad24-92e4187ade42', '1e261ca5-d561-43d7-b05c-adf96df3cda3', 'legiscan-976595'),
  ('e78dff93-d0ab-4675-a3c0-475a3fac9ca7', '8db44bb8-e736-4360-b271-fc3f87213ef9', 'legiscan-976595'),
  ('f3b37cc1-56d9-4ad7-a527-8b37378d07dd', 'dfdec53d-2f47-4987-9213-dd11a731b512', 'legiscan-976595'),
  ('0d2b151e-e89a-4333-af82-dea09dcebdc9', '93c605e4-d9da-4407-b3e0-998275837b5e', 'legiscan-976657'),
  ('13fe1df8-0839-4e95-a04f-d8d02697bca6', '5036af37-edfa-4070-b976-0467c2581425', 'legiscan-976657'),
  ('14f3c543-83de-4257-9dca-3e16e8491e08', 'e8f6a73e-f7c1-4729-8cef-f9382151e412', 'legiscan-976657'),
  ('24630a86-cf05-4b04-a84d-e99da40c76ff', '5c3f9f6a-8cf9-47d6-9b85-921d0a3557a2', 'legiscan-976657'),
  ('332feeaf-464e-46ba-9fce-fa56446c8261', '1b9f7547-903b-4125-8651-4d7a7221c533', 'legiscan-976657'),
  ('3773e545-b292-4b5d-b17e-72e72fb61eb0', '77eaea14-3f30-4d2c-8e9b-fe3196a9bc8e', 'legiscan-976657'),
  ('41f4f962-86e3-422a-80ef-c56b2307941a', 'c00cdbc1-d6df-4857-8c98-15e8af9735ce', 'legiscan-976657'),
  ('4f1a1174-74c0-444c-a971-d3a53ac16635', 'e148ce6b-f8bb-4a8c-b7e6-7488be88ff30', 'legiscan-976657'),
  ('52891b35-9094-4fc3-b1a7-1702fb0d705b', '8b18a02f-b1ee-4c80-acc6-413bd415ab9e', 'legiscan-976657'),
  ('6a74468d-fc84-4dcd-b407-c664b8e0b453', 'dd6af548-461b-4f4c-8a26-c285848b4c36', 'legiscan-976657'),
  ('8e2fad35-3322-4193-9af3-489956624b67', 'da006773-1e4e-4fc2-9890-85546f8842d1', 'legiscan-976657'),
  ('f4eee7f9-33a0-4d35-ad9e-5ad096ba4028', 'c4dd50c8-d8be-4985-bde6-1362f95b04c3', 'legiscan-976657'),
  ('f563ff10-557e-41c4-bc4f-7992e1bab1f4', 'b8361bd5-7455-41c1-b7a4-0456c36b4938', 'legiscan-976657'),
  ('ff50438d-a0bd-4792-82ca-4463895b905c', 'b712d7e4-996d-4795-bde5-a87fb348e64d', 'legiscan-976657'),
  ('23e46d8f-f514-462e-8737-e95c9f24a589', '9c3de2d8-dd18-4860-a816-03b19a4c7a4a', 'legiscan-977049'),
  ('2d5d48f6-cbaa-412a-b279-a6d0b6a81402', 'dd07109b-cfa4-4c47-8eb8-faa7f2270213', 'legiscan-977049'),
  ('aa96b5fc-2365-4572-ada1-a0fdb32fe6a7', '73f349c4-877d-4ba0-a174-fba1d5537385', 'legiscan-977049'),
  ('cb3335fe-afeb-4184-bd5f-acdb7e6bee14', '0c398df3-accb-4f4f-a7a9-b2454151ba40', 'legiscan-977049'),
  ('fa04ecc9-6c43-4d73-af73-034abe7cf2ed', '7e3dc348-9bf7-441b-8984-659c1f471d05', 'legiscan-977049');

DO $$
DECLARE v_ok int; v_gone int;
BEGIN
  SELECT count(*) INTO v_ok FROM ca_0694_rows c
    JOIN essentials.legislative_votes v ON v.id = c.id
    JOIN essentials.legislative_votes w ON w.id = c.twin
   WHERE v.session_id = '08b95905-4b26-4cac-b7cb-213aa472b036' AND v.source = 'legiscan' AND v.external_vote_id = c.rc
     AND w.session_id = v.session_id AND w.source = 'legiscan' AND w.external_vote_id <> v.external_vote_id
     AND w.politician_id = v.politician_id AND w.bill_id = v.bill_id AND w.vote_date::date = v.vote_date::date;
  SELECT count(*) INTO v_gone FROM ca_0694_rows c WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_votes v WHERE v.id = c.id);
  IF v_ok + v_gone <> 54 OR (v_gone > 0 AND v_gone <> 54) THEN
    RAISE EXCEPTION 'CA_0694 PRE: % of 54 rows checked against their kept row, % already gone', v_ok, v_gone;
  END IF;
END $$;

DELETE FROM essentials.legislative_votes v USING ca_0694_rows c WHERE v.id = c.id AND v.source = 'legiscan';

DO $$
DECLARE v_left int; v_twins int;
BEGIN
  SELECT count(*) INTO v_left FROM ca_0694_rows c JOIN essentials.legislative_votes v ON v.id = c.id;
  SELECT count(DISTINCT c.twin) INTO v_twins FROM ca_0694_rows c JOIN essentials.legislative_votes w ON w.id = c.twin;
  IF v_left <> 0 OR v_twins <> (SELECT count(DISTINCT twin) FROM ca_0694_rows) THEN
    RAISE EXCEPTION 'CA_0694 POST: % rows left, % kept rows present', v_left, v_twins; END IF;
  RAISE NOTICE 'CA_0694 OK: 54 VA 2020 Special Session I LegiScan copy rows deleted; kept roll calls intact';
END $$;

COMMIT;
