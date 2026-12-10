-- CA_0692_va_2019_legiscan_votes_repeating_openstates.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-09 (bill-history follow-ups run 2, A5).
-- APPLIED to prod 2026-12-09 (apply-migration-file.mjs; DELETE=120) under Chris's blanket yes (follow-ups run 2).
--
-- =============================================================================
-- CA_0692: delete 120 LegiScan member votes in VA 2019 that repeat the same member's Open States vote of one LIS action
-- =============================================================================
-- WHY (todos/2026-12-09-bill-history-9x-va-legiscan-superseded-copies.md, item 2): PR #2085 pairs VA roll calls on LIS's action
-- text only when both texts end with a tally, and Open States' 2017-2019 VA questions carry none ("House Committee: Reported
-- from Courts of Justice"). So the totals pass paired some LegiScan roll calls with another Open States roll call of the same
-- bill and day, and the members "missing" there were written although each already holds an Open States row on the true
-- twin: same member, bill, day and action text once the tally is set aside (tools/dupq_core.py, dupcore-2019.json: 126 rows
-- on 31 LegiScan roll calls). Each of the 31 was read on its LIS bill history (legacylis.virginia.gov/cgi-bin/legp604.exe?
-- 191+sum+<bill>, 2026-12-09; tools/item2_lis.py, item2-2019.json). For 26, LIS lists ONE vote of that text that day, so the
-- LegiScan roll call and the Open States one are the same vote: their 120 LegiScan rows are deleted here. For 5 (SB 1674,
-- SB 1520, HB 2253, HB 2317, HB 2791; 6 rows) LIS lists two votes of that text (a vote and its reconsideration): kept.
-- 118 of the 120 hold the same position as the Open States twin; 2 differ (SB 1373 House Counties, Cities and Towns
-- 2019-02-08: LegiScan 22-0, LIS 20-Y 2-N; Open States has the two nays, LegiScan yeas): the Open States rows stay.
-- 2018 Special Session I (the other session dupcore found, 36 rows on 4 roll calls, HB 5001 2018-04-17): LIS lists five
-- "VOTE: ADOPTION" votes that day with different tallies; they are separate votes and are kept.
-- ⚠ Until the supplement gets a core-text guard (same follow-up file), a re-run of legiscan-supplement.ts on VA 2019 would
-- add these rows again: do not re-run it there.
--   LegiScan roll call   bill    date        LegiScan text -> rows deleted (Open States twin)
--   legiscan-782500   SB1109  2019-01-14  Senate: Reported from General Laws and Technology with substitute (13- -> 4 (ocd-vote/f19022f2-fc0b-45bb-9996-c29c9bdc6c0b)
--   legiscan-782558   HB2300  2019-01-14  House: Subcommittee recommends reporting with amendment (7-Y 0-N) -> 1 (ocd-vote/ecfba9de-2091-4847-9fa8-8426a3ccb3d6)
--   legiscan-782567   SB1060  2019-01-14  Senate: Reported from General Laws and Technology with substitute (10- -> 4 (ocd-vote/408cb3c6-3379-47f8-a0f2-618757cdae69)
--   legiscan-782664   HB1822  2019-01-16  House: Subcommittee recommends reporting with amendment (6-Y 1-N) -> 3 (ocd-vote/5a169d7e-d54c-4557-a78f-dbee57ad1400)
--   legiscan-782665   HB1715  2019-01-16  House: Subcommittee recommends reporting with substitute (7-Y 0-N) -> 3 (ocd-vote/329cf9ed-6306-4654-8610-d58624e07155)
--   legiscan-783221   SB1468  2019-01-16  Senate: Reported from Transportation with amendments (10-Y 0-N) -> 5 (ocd-vote/9b1b0776-474b-414f-99b9-abf7bfad827f)
--   legiscan-783898   SB1488  2019-01-17  Senate: Reported from Education and Health with substitute (15-Y 0-N) -> 4 (ocd-vote/fb88039b-e3cf-4883-8823-27c44b41460f)
--   legiscan-784125   SJ292   2019-01-21  Senate: Reading waived (38-Y 0-N) -> 1 (ocd-vote/59340e34-57da-4d84-b4d6-87dc4f7931c0)
--   legiscan-784271   HB2119  2019-01-21  House: Subcommittee recommends reporting with amendments (8-Y 0-N) -> 1 (ocd-vote/3fa5b42a-774f-4165-950b-43be99ffdd68)
--   legiscan-784392   HB1955  2019-01-21  House: Reported from Courts of Justice (18-Y 0-N) -> 5 (ocd-vote/533e1d2a-b0be-4a32-ace7-f5cfcc13d053)
--   legiscan-785262   SB1715  2019-01-23  Senate: Reported from Finance with amendment (14-Y 1-N 1-A) -> 3 (ocd-vote/56666805-a524-483c-805d-617c7c0f30cf)
--   legiscan-786376   HB2545  2019-01-24  House: Subcommittee recommends reporting with substitute (8-Y 0-N) -> 5 (ocd-vote/efc61d8e-caaf-4488-a179-45e41a0c3231)
--   legiscan-786567   SB1677  2019-01-23  Senate: Reported from Transportation with amendments (12-Y 0-N) -> 5 (ocd-vote/50beb821-b5db-49ed-8537-f523dfe47c13)
--   legiscan-786609   HB2133  2019-01-25  House: Reported from Militia, Police and Public Safety with amendments -> 9 (ocd-vote/ad861851-ed68-4b01-8e68-ebeb3f47d27e)
--   legiscan-788604   SB1707  2019-01-29  Senate: Reported from Local Government with substitute (7-Y 0-N) -> 4 (ocd-vote/3418af68-597c-4ce5-9bfd-9561da784d96)
--   legiscan-789788   HB2413  2019-01-30  House: Reported from Courts of Justice (18-Y 0-N) -> 5 (ocd-vote/bb7a956c-c6bb-4de8-bb6b-fb105cb4c37a)
--   legiscan-791291   HB1807  2019-01-30  House: Reported from Appropriations with amendments (22-Y 0-N) -> 7 (ocd-vote/6343259c-724f-480d-a876-c598458a3e41)
--   legiscan-791358   HB1640  2019-01-31  House: Reported from Commerce and Labor with amendment (19-Y 0-N) -> 6 (ocd-vote/d3b124f1-edca-4a78-88f3-9bc890374f61)
--   legiscan-791411   HB2678  2019-02-01  House: Reported from Courts of Justice with substitute (18-Y 0-N) -> 5 (ocd-vote/db71d4c7-05dc-4f96-b827-3d63d3ea5506)
--   legiscan-791533   HB1770  2019-02-01  House: Reported from Appropriations with amendments (17-Y 4-N) -> 7 (ocd-vote/58b591c8-e970-46f9-8ee9-ac5c31756169)
--   legiscan-795543   SB1373  2019-02-08  House: Reported from Counties, Cities and Towns (22-Y 0-N) -> 9 (ocd-vote/c9bf0370-c525-4625-bf83-ee3110f417c2)
--   legiscan-795549   SB1191  2019-02-08  House: Reported from Counties, Cities and Towns (22-Y 0-N) -> 9 (ocd-vote/92dbdc84-86b8-4ff6-9a94-2d13443ee45f)
--   legiscan-796715   HB2748  2019-02-11  Senate: Reported from Courts of Justice with substitute (11-Y 4-N) -> 8 (ocd-vote/d464d7b6-bc61-4b2c-b2db-3379b84d1295)
--   legiscan-798307   SB1401  2019-02-12  House: Subcommittee recommends reporting (9-Y 0-N) -> 3 (ocd-vote/90726e1c-f996-47cb-85b5-c64752eae5c5)
--   legiscan-802075   HB2028  2019-02-18  Senate: Reported from Rules with amendment (15-Y 0-N) -> 3 (ocd-vote/a60c86b4-845f-4a31-b712-5bf34fdfea17)
--   legiscan-802686   HB2028  2019-02-18  Senate: Reported from Finance (15-Y 0-N) -> 1 (ocd-vote/67bb10b7-cfef-472d-a949-0ffbf8195cb3)
--
-- OLD VALUES / ROLLBACK: every row deleted here is saved whole (row_to_json) in
-- .planning/research/bill-history/followups/va/ca0692-rollback.jsonl (120 lines, read 2026-12-09 before apply); the pairs with
-- their Open States twins in ca0692-pairs.tsv. Restore:
-- INSERT INTO essentials.legislative_votes SELECT * FROM json_populate_recordset(NULL::essentials.legislative_votes, <rows>).
--
-- GATES: PRE — every staged row is a LegiScan row of VA 2019 on its named roll call, and its member holds the named Open States
--   row: same bill, same date, Open States source. POST — none of the 120 remains; every Open States twin remains.
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0692_va_2019_legiscan_votes_repeating_openstates.sql
-- =============================================================================

BEGIN;

CREATE TEMP TABLE ca0692_rows (id uuid PRIMARY KEY, twin uuid NOT NULL, rc text NOT NULL) ON COMMIT DROP;
INSERT INTO ca0692_rows (id, twin, rc) VALUES
  ('2b273fcd-31df-40bd-9a25-b64902e4c968', '97ec6c0f-9397-4dd7-8068-9c5a797dc043', 'legiscan-782500'),
  ('46904314-f02b-4e40-9ea1-e10fdee60787', '4dbde1ee-3334-46da-9b5d-ed88bebbb9bd', 'legiscan-782500'),
  ('a3e71e80-d7b0-4866-9146-91b231716add', 'a21c2287-ac6c-4398-b27d-697a57f5de94', 'legiscan-782500'),
  ('dfea98da-51a8-478d-bfe6-f22aad7e157a', 'c3e478f2-1339-4d9e-8de2-1a302978a8b4', 'legiscan-782500'),
  ('3a41c2c9-0ca8-4dd3-bed4-39af2e4e3df8', '74403928-2176-4d12-812c-6bbe7e6ee121', 'legiscan-782558'),
  ('06c7cafb-db1b-4c98-9ff0-95ad20251f4f', '65adbae8-4370-41c3-b117-ea708fca7e69', 'legiscan-782567'),
  ('0fc0f8a5-54d0-464f-8ac8-7d05de868cce', 'f77c049c-afca-47e4-881b-b3b502bc8725', 'legiscan-782567'),
  ('97d280b3-724a-4008-aeca-c26ea23deb78', '62b2194a-0f33-4386-bb3f-a81af72a57d9', 'legiscan-782567'),
  ('aed09428-2a89-4d6c-a3aa-563148d46dc7', 'c0ac6226-e955-4d96-b647-a22914375b3d', 'legiscan-782567'),
  ('328c313f-6e94-4c80-8d68-747ee93dcafb', 'ee745c72-2a47-4357-a609-d1a9c7360608', 'legiscan-782664'),
  ('8bc30c0b-3e2f-4bc3-a6df-5ae46650e762', 'abc55003-ef90-449f-b7c9-57f8fc711c18', 'legiscan-782664'),
  ('e068c7ba-8940-40c8-b153-e45447a7c584', '5cdfa730-b596-479e-9acc-22f8ba02918f', 'legiscan-782664'),
  ('26c7bebd-bf05-41c2-81c5-06444c5dbabc', 'f6ec0a43-9801-4acb-9c57-367a77a4d268', 'legiscan-782665'),
  ('4227ee65-cff8-4c7b-890b-57fee942791d', '21bcb367-0c8a-412e-9b2e-98d0d9e5e43c', 'legiscan-782665'),
  ('77cc0a70-a963-40e8-8642-78088692893d', 'f60cf3bc-c9ca-4cde-be6e-d7b2696b123d', 'legiscan-782665'),
  ('0eab8720-50af-44ed-bee4-42bd4e92b7e8', '045183fc-3ee8-4900-96f8-f322e4f85f71', 'legiscan-783221'),
  ('5555f297-0c6a-498e-933a-9daddb348f52', '6973c523-213d-40fd-a6a0-08f3a50f4624', 'legiscan-783221'),
  ('5d34f1c1-1eaa-4f7c-a75e-c6e55d52d04f', '537a70c2-d5c7-4120-8871-a491fa78b1af', 'legiscan-783221'),
  ('c573714d-4d60-4e7d-96ef-bb13d4b835a7', '9b84fc14-414e-47e4-97bc-de063082b023', 'legiscan-783221'),
  ('eb669fa4-c35f-49d6-8160-221cb2250fcb', '927cb72f-420d-419e-845f-d5235ac0f270', 'legiscan-783221'),
  ('21a3cb35-0731-4638-afe2-2daa692ae2fe', '6c0fb1a0-fe81-412d-acb6-e8391b9a8728', 'legiscan-783898'),
  ('2c1ce008-7705-4a09-9574-d937e61f858d', '5b858fa5-e354-4067-8fd0-689e9df6674f', 'legiscan-783898'),
  ('2cbe7a89-6988-449b-ba7e-18504c0cdb57', '2c578c0c-3c56-4119-9895-dbb117831739', 'legiscan-783898'),
  ('f15ec08a-b0f5-4b6d-9330-e62bb22102af', 'beb1df94-b77f-4c5d-9f9b-4c0d5dc755f9', 'legiscan-783898'),
  ('10cca9ef-8735-4341-b7c1-ddc51721b18f', '9b7b2c91-3ef5-46de-8497-f5d8992d0d40', 'legiscan-784125'),
  ('8b303319-be1b-454d-939f-849b579c5d18', '3bf32489-b162-4ba6-b3e6-a74d396c646e', 'legiscan-784271'),
  ('6af3d8f9-f972-4134-a03a-496a2b1f1a82', '11dae306-b3a3-47df-bf9a-7c41f087f0ff', 'legiscan-784392'),
  ('6c31a0dc-d98f-46e4-9169-e3c58e3de694', '1578be2a-fd5c-483b-9282-ecd1e97fcd75', 'legiscan-784392'),
  ('9acd5ff8-373d-43c9-9c9d-37ca20f0bcb4', 'a4278139-054f-4daf-9d75-ddf336bd914b', 'legiscan-784392'),
  ('a1351857-ee0c-4b21-9668-0e33930ae996', '16c36786-a772-4604-8ed6-f58f6207726b', 'legiscan-784392'),
  ('a5260a48-fb33-419e-bbe5-f09c74bf430f', 'ae948d2f-3c86-4881-9726-40faf3738d8c', 'legiscan-784392'),
  ('38363ecf-824f-469c-b3bb-5b9e51b68203', '09198864-09eb-4cb3-9d10-78f13af311a0', 'legiscan-785262'),
  ('88eca337-594e-45bc-b117-ea79695c8493', 'e51c3c88-ca4e-4ad1-b145-224f7a14ec5f', 'legiscan-785262'),
  ('f4c93cf1-9d30-40ea-a3d6-e319e2f7cd47', 'ada478c8-7ecf-4987-a88f-d867cf925e51', 'legiscan-785262'),
  ('21b0cc5e-9958-4c8d-b68f-70232ec847ac', '62b5efd6-8e0d-4edb-b378-61d1ad14ac64', 'legiscan-786376'),
  ('6df0af94-308e-4f3a-acec-bd6cbc014302', 'd73e9685-3dec-429f-a0b8-f55393c88c82', 'legiscan-786376'),
  ('8b1a764a-51f7-48e1-a311-f150e1764a48', '15c5e308-9009-43f9-a9b6-45c41818bba7', 'legiscan-786376'),
  ('9e093348-2c95-486a-91f3-25e80fb50113', '8ca5f674-e63e-467e-a101-b6316a3734b8', 'legiscan-786376'),
  ('fb2dcfcb-05d4-4347-a90a-de03c87aa311', 'a1cda585-dfce-4bae-a822-ca87c009eab6', 'legiscan-786376'),
  ('9dda3eea-4a1a-4495-93fd-888bbc4ca57c', 'db9e5663-473a-4315-a179-6235de28fa0d', 'legiscan-786567'),
  ('a6b10160-dfe0-477f-a644-c39c6b84c5a4', '7485aaab-d9a4-48f6-ac31-1a6d8aaaf3ba', 'legiscan-786567'),
  ('c7c15e35-8151-4105-bee3-5d9d078dcaa7', 'ea0ec251-05e0-4b95-9fc0-18de9df99f5e', 'legiscan-786567'),
  ('e064345c-9182-444f-922d-1e3d6534d094', '21f1d445-0a21-4f31-a89a-922304594eca', 'legiscan-786567'),
  ('f5f96379-e531-4fd8-a4f0-4627ab347de2', 'e794b256-4cb2-4c8d-80b0-71f357e5f7aa', 'legiscan-786567'),
  ('0ea7c7f8-7af5-447e-91bb-496077ebff46', '07e364e7-482a-4c31-b3cd-c20abcc834e4', 'legiscan-786609'),
  ('3d6e013d-8527-4c9a-9014-ede7fb121e1b', '44f49f81-dff8-4845-ae7d-97ae9ea20dd4', 'legiscan-786609'),
  ('3e478a29-5371-44e5-b5b6-6670ca19be68', '1ff5fe6c-e79a-4d23-95e5-475a768d74d3', 'legiscan-786609'),
  ('64a01f0a-fcae-4175-8b22-a774c104370b', '1a56827b-d783-4e4c-af74-6ae93c6915e9', 'legiscan-786609'),
  ('69b861ce-f718-43db-89a4-b0d21b8c7f59', '147bc1ac-18cf-4172-b3c1-14062c9dd36d', 'legiscan-786609'),
  ('7bbf52ac-947a-4762-b076-d95c35a58197', 'c9be56c1-7498-49be-b2d1-881e167187f1', 'legiscan-786609'),
  ('99256ca4-ecfa-414c-85ea-1fe7a937c73e', '9795ce9c-ad0c-4de1-b82a-0d0d72268c8b', 'legiscan-786609'),
  ('acea8a55-05e4-4bce-8cc6-4d92d65c9146', '86918a2b-ae55-4608-94e2-69a37f0f9c4a', 'legiscan-786609'),
  ('dc83bc30-f28d-42b2-944d-079f899d6b86', '6d0af7b9-61fe-4ab4-a410-d27cd6313d2b', 'legiscan-786609'),
  ('4043ad24-99a8-4bfe-bc55-86af5b0f5f71', 'e839e237-97f5-4ea7-a85d-51461e4906e6', 'legiscan-788604'),
  ('54a742a8-a7b8-4a05-ba10-a7d72b322760', '5dfa9056-616c-4e11-8e46-19f50a6b5a3d', 'legiscan-788604'),
  ('7e126d40-7b4b-4a30-a419-c723f9914851', '0612a971-e7ef-46d3-bab2-0ca89368b727', 'legiscan-788604'),
  ('cf8dca80-5161-4a7f-825d-ebaabde8d768', '2f86968a-d7e8-41ab-a9e3-e473f77b1dd7', 'legiscan-788604'),
  ('4b0f3a40-f739-4753-844b-f8e2cca37ff3', '044f1cf8-bd0f-4b4e-b2c9-0d985ddf665a', 'legiscan-789788'),
  ('65c417dc-df1a-492f-927f-55c7a7c5f191', '3b16bf62-0fb7-42f4-8eee-a62023bcd8ff', 'legiscan-789788'),
  ('7e4c3578-5297-4537-83fa-9c5736d51446', '5570cc0a-a6b7-4b7d-8b9d-7b61fb31aeda', 'legiscan-789788'),
  ('e1f542ed-a804-4258-842a-393e86f1a62f', '81b25d56-ef41-49b1-8c31-ef3de1ce72b5', 'legiscan-789788'),
  ('e4f7b72a-9f9c-4989-b02e-e3e03bf0ccf7', '5e562e9b-c2e9-4452-87eb-9e1e5c7580b7', 'legiscan-789788'),
  ('219fff65-b4bc-41ec-a54c-5dbcbb7c50eb', '4faefd49-b998-464b-b91d-d968e3de72f6', 'legiscan-791291'),
  ('311d47c0-6f63-402c-b07f-870e39b12976', '3c3a75d5-6c91-409e-836e-4b29f643a994', 'legiscan-791291'),
  ('8290b944-f56d-4847-9091-267d1dbcb468', '0f19af06-d774-439b-8edc-9dbe1ee0e9ca', 'legiscan-791291'),
  ('8bdec286-0c57-4ee8-9a78-2a9122e20910', 'b8bb16f0-6d8d-42a4-aa15-a996274c0f84', 'legiscan-791291'),
  ('9b474cdd-b992-4c06-b07e-6512bd4df546', '1e21ee26-98c3-42e0-a6ba-2b31c66cdf34', 'legiscan-791291'),
  ('a50238e8-2b7e-4f84-b50b-0bc0987c0685', '3aa609e6-0bc1-40cd-b87b-37ba3b7c71b7', 'legiscan-791291'),
  ('fa90f4d5-23e1-471b-aa00-6ad176b0d1c8', 'b5a86f18-0f7c-45b1-b46f-5af332650a02', 'legiscan-791291'),
  ('0bead2e5-6db5-43d5-b0c4-37f0c74ee1b6', '006605ad-d981-44d0-b5a9-27522ca171bc', 'legiscan-791358'),
  ('17f196b7-d197-49bc-a3f9-ca20005fae8d', '509b8fbe-ccf7-4efc-a9eb-558694518c22', 'legiscan-791358'),
  ('76827250-7068-4af4-a2da-01517d03f44b', 'f6774c85-dda4-47bb-a799-0a09ae715067', 'legiscan-791358'),
  ('7d3615bf-2bc7-40de-b036-c32204bfb0ca', '25bc62cb-0259-4cd4-8fe9-b62e22cb8157', 'legiscan-791358'),
  ('b0b4068b-0590-4a02-a72a-cf6cb96cf085', '61f3d3ea-9368-4c43-b670-bdf0a5eb5ecd', 'legiscan-791358'),
  ('d1766386-05b8-4ec2-94ff-ff938a518b79', '643d8952-3ac9-48f0-a5f1-fc9e2ed7b75a', 'legiscan-791358'),
  ('2158f6f2-6a14-4cbd-a34e-d6e44c187883', 'eac53b8f-71f1-435f-9d68-d08154306791', 'legiscan-791411'),
  ('521bf9b8-1176-4e99-aaa1-f0caeeebfc3a', 'b80d10e8-cff9-4e51-a173-29bfb1ae93a8', 'legiscan-791411'),
  ('81b5ac91-6030-4cdf-8502-a9a499835ea8', '3ccfbe48-0e25-48df-9522-3e5a2b8592d2', 'legiscan-791411'),
  ('a619e634-73ca-45c0-b1cc-f31868e25872', '0255385e-a1bf-49cd-9866-8f9304b555d0', 'legiscan-791411'),
  ('f97de73a-9832-4e5e-8c6c-7396d35565d6', '48977b22-ed0c-47c5-a039-01a05b5919ed', 'legiscan-791411'),
  ('44931681-086a-48e2-8276-273b1b9983bf', '35887f47-b074-4d3f-a263-52fa988bcb5d', 'legiscan-791533'),
  ('4bb8bdbf-57a0-45ce-92d1-0851d907d0cb', 'b94be4ad-5dd0-4298-80ce-14ba9bfd6e62', 'legiscan-791533'),
  ('7ec2f587-5294-4d80-93fb-ff1b5a2a75f0', 'a4c14048-3da9-44fb-9bda-91d8472d27cf', 'legiscan-791533'),
  ('a7a9a9d5-8d9c-4e74-aa40-243ab27b67b5', '29d58618-4b3d-4b78-b4da-aca0b210d7e4', 'legiscan-791533'),
  ('c70093f8-d1b0-4350-aadb-fe989321c022', 'e76ff7ee-e227-49ac-afc6-f3df7315ca4d', 'legiscan-791533'),
  ('cb584eff-3e49-40ed-ae04-c1abc53ca1f8', '1a90818b-ef72-469e-bd7e-252cc2c952ae', 'legiscan-791533'),
  ('fc1b795c-cbe9-4971-a777-496b986a900a', '9d3bb92e-0713-4117-99da-ad9f5faf9004', 'legiscan-791533'),
  ('3935b7d1-bc9a-4b17-8db9-0e9828485894', '1d022e69-3cad-4ff4-9013-d3ef71dc4de2', 'legiscan-795543'),
  ('5afdb3dc-89c7-4bef-90e5-181f6eaab7e4', 'cd31219a-dc3f-4521-9629-44f3b2453032', 'legiscan-795543'),
  ('91afc5ca-5d83-41da-9b0d-eeaf92eba54b', 'cc61e244-0eb6-4a4d-9be1-1492ef605083', 'legiscan-795543'),
  ('9a040414-fe9c-41f2-af58-12908b3e7050', '62302560-da29-4499-a689-e4104464d9a3', 'legiscan-795543'),
  ('b28ae7fc-1f94-4c8e-ae40-9a4c578b5eb9', '0a02a39d-1db5-450f-a9af-8f877e1729e5', 'legiscan-795543'),
  ('bd6fa9cf-8929-426e-b534-899930f34bca', '0fe6f7e0-19bb-455a-87fb-dd87fadec931', 'legiscan-795543'),
  ('c07b7635-01b7-4825-bb22-539b336fe175', '7c5c99ed-f3d2-4239-a862-5992c43482c3', 'legiscan-795543'),
  ('d87a509d-d855-4d7c-9966-c28640a9c9d4', '51dde61b-9c91-400a-95b2-38d3a5f937d5', 'legiscan-795543'),
  ('f1eaf174-1f12-4332-ad6f-906ebe1ef15f', 'd862606d-0ee2-4e30-80fe-c1d7663900e1', 'legiscan-795543'),
  ('19746b7a-c99d-4ca1-b7c8-525d1d5936fc', '229a3f3f-86e4-4fe1-a4ff-d87c6a0cf26c', 'legiscan-795549'),
  ('22040abe-40fb-4624-97bf-b738c7ed9c6c', 'b3845c34-d86f-4ea0-b531-3afc87d9b09e', 'legiscan-795549'),
  ('25b160f9-ebb4-4e8e-9295-17aae01c8f55', '9db44893-2c8d-42d6-aace-bc9d76fed27e', 'legiscan-795549'),
  ('6e716b75-cf99-4ea1-a964-651d2180c6df', 'bb700eb9-a614-4fe5-b9bd-32c8dfcb9328', 'legiscan-795549'),
  ('bbf230dd-de9d-4d34-a294-9b64076d63b6', '91905d6a-56a4-477b-bdd3-762942623fe9', 'legiscan-795549'),
  ('bbf3b598-ad39-4120-adae-aece0fb42a71', 'cc99a91c-97ae-41be-a7b4-bc6194ec8e24', 'legiscan-795549'),
  ('ca40d8bf-d899-4737-8a31-9c0ff0434aca', '93fc3b5a-f047-4b43-89db-5af76b2039b4', 'legiscan-795549'),
  ('f4c9af1f-41ab-4a00-91b3-d69e9dcc769a', 'fed5b0d0-ecb2-40a7-90c6-0fc3b6be4ffa', 'legiscan-795549'),
  ('f8b36589-f353-42db-9c05-c4ff6e3ed928', '9f5d585c-046e-4f72-96b0-133c6de083ab', 'legiscan-795549'),
  ('233e382a-8f88-472d-9d82-66af6e8eef9d', '38553f57-6b85-49ef-88ac-13ac8c3ab022', 'legiscan-796715'),
  ('2cea4a06-a3ea-42ad-a6d5-ba6d76589c14', '830ec12b-081a-40fe-b47e-b5b66d0ea439', 'legiscan-796715'),
  ('52cb51db-2808-4e54-9dda-4ee440a5ffda', 'cfbedae5-51d4-42cc-a581-443536ebdaff', 'legiscan-796715'),
  ('5ddf1c4e-bb41-4ea4-b1c2-cf9a9299fcff', '39a26f9f-33a9-41dd-a5f8-860a237dc3b8', 'legiscan-796715'),
  ('7c6ccc21-8adf-4b32-b9c2-0ac8d8f4ede5', '18019cb2-97b3-43a5-b0fd-4a973800074c', 'legiscan-796715'),
  ('a1072169-3b68-4489-af92-6345608e24e0', 'c9942da3-f462-4c7e-8a38-bf8bf52ecedd', 'legiscan-796715'),
  ('a85302f7-2a4c-440e-b5a2-763268f68347', '83c959ca-3b2a-4975-b94f-86da21594e92', 'legiscan-796715'),
  ('ea70adb6-a155-4968-8685-45d2c3e3b23f', 'b16ee194-f89f-4e10-86e8-988ef4769145', 'legiscan-796715'),
  ('b896f4e7-f423-4b9e-854c-85f8b6b7e504', '28cdff26-b99a-40a1-8356-f1c9d909f128', 'legiscan-798307'),
  ('c7a3c8b6-b7a8-40c7-b939-b2256557f588', '22728f0f-d59e-40b4-983b-92201a91e028', 'legiscan-798307'),
  ('de3a7a49-59c1-467b-ae5c-686754c78135', 'fe22f9f6-7d43-44e1-847d-21c9a7f2680b', 'legiscan-798307'),
  ('074d58e5-8943-4e02-be50-d451dc1b4596', '1b382b9e-abef-4359-ad94-d9d814af2227', 'legiscan-802075'),
  ('6bdb14f4-46d1-45a2-adab-09a31830a081', 'a7d49ba0-4831-4641-8b13-c853ebf34cc6', 'legiscan-802075'),
  ('ae2efd94-1b8c-41e6-aed4-bcb908abc624', '82f6dc09-47be-4809-a12d-912f5dd0abc4', 'legiscan-802075'),
  ('c8c1d3a6-87b5-46d5-b203-1bc5f81bac5c', '30dca4aa-5f24-41a7-9ec1-b04b522e6000', 'legiscan-802686');

DO $$
DECLARE v_ok int; v_gone int;
BEGIN
  SELECT count(*) INTO v_ok FROM ca0692_rows c
    JOIN essentials.legislative_votes v ON v.id = c.id
    JOIN essentials.legislative_votes w ON w.id = c.twin
   WHERE v.session_id = '2f34f135-deba-4add-93c7-1ec6d2553de1' AND v.source = 'legiscan' AND v.external_vote_id = c.rc
     AND w.session_id = v.session_id AND w.source = 'openstates' AND w.politician_id = v.politician_id
     AND w.bill_id = v.bill_id AND w.vote_date::date = v.vote_date::date;
  SELECT count(*) INTO v_gone FROM ca0692_rows c WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_votes v WHERE v.id = c.id);
  IF v_ok + v_gone <> 120 OR (v_gone > 0 AND v_gone <> 120) THEN
    RAISE EXCEPTION 'CA_0692 PRE: % of 120 rows checked against their Open States twin, % already gone', v_ok, v_gone;
  END IF;
END $$;

DELETE FROM essentials.legislative_votes v USING ca0692_rows c WHERE v.id = c.id AND v.source = 'legiscan';

DO $$
DECLARE v_left int; v_twins int;
BEGIN
  SELECT count(*) INTO v_left FROM ca0692_rows c JOIN essentials.legislative_votes v ON v.id = c.id;
  SELECT count(DISTINCT c.twin) INTO v_twins FROM ca0692_rows c JOIN essentials.legislative_votes w ON w.id = c.twin;
  IF v_left <> 0 OR v_twins <> (SELECT count(DISTINCT twin) FROM ca0692_rows) THEN
    RAISE EXCEPTION 'CA_0692 POST: % rows left, % twins present', v_left, v_twins; END IF;
  RAISE NOTICE 'CA_0692 OK: 120 VA 2019 LegiScan repeats deleted; Open States twins kept';
END $$;

COMMIT;
