-- CA_0691_va_2026_six_committee_votes_from_lis.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-09 (bill-history follow-ups run 2, A5).
-- APPLIED to prod 2026-12-09 (apply-migration-file.mjs; UPDATE=43, UPDATE=123) under Chris's blanket yes (follow-ups run 2).
--
-- =============================================================================
-- CA_0691: VA 2026 (LegiScan 2237): six committee roll calls set to LIS's record (43 member votes, 123 rows' tallies)
-- =============================================================================
-- WHY: the 2026 overlap check (Open States vs the LegiScan-held 2026 session; .planning/research/bill-history/followups/va/
-- overlap-2026/check-text.log) left 42 member disagreements on six roll calls it paired only loosely (totals differ). Chris's
-- decision 8 (follow-ups run 2): settle them on the legislature's record before any merge. Each roll call was read on its LIS
-- vote page in a browser on 2026-12-09; the bill page lists one such committee vote that day for each. LegiScan's member list
-- equals LIS's on all six (one member per name); only positions and tallies differ. Open States agrees with LIS on all 42.
--   roll call         LIS record                                             LIS                LegiScan  stored rows
--   legiscan-1614388  SB 449 Senate Privileges and Elections 2026-01-20    8-Y 7-N   15-0   14
--     lis.virginia.gov/vote-details/SB449/20261/S8V384
--   legiscan-1618661  HB 550 House Finance 2026-01-28                      15-Y 7-N   22-0   22
--     lis.virginia.gov/vote-details/HB550/20261/H10V2610711
--   legiscan-1654261  SB 446 House Transportation 2026-03-05               15-Y 6-N   10-6   21
--     lis.virginia.gov/vote-details/SB446/20261/H19V2614055
--   legiscan-1661279  SJ 139 House Privileges and Elections 2026-03-12     22-Y 0-N   21-0   22
--     lis.virginia.gov/vote-details/SJ139/20261/H18V2614149
--   legiscan-1661275  SJ 140 House Privileges and Elections 2026-03-12     22-Y 0-N   21-0   22
--     lis.virginia.gov/vote-details/SJ140/20261/H18V2614150
--   legiscan-1624745  HB 1380 House Health and Human Services 2026-02-05   22-Y 0-N   0-0   22
--     lis.virginia.gov/vote-details/HB1380/20261/H24V2611909
-- HB 1380: LIS labels its page "Committee: Appropriations" (the bill's next referral), but the 22 names are House Health and
-- Human Services' (chair Willett; Appropriations' chair Torian is not among them) and equal Open States' 22. LegiScan holds the
-- roll call as 0-0 with all 22 absent. Mark Downey (no Open States link, so not among the 42) is the 43rd row.
-- SB 449: LIS lists Ebbin yea; he has no stored row (LegiScan has him yea too). Jordan = LegiScan 19473 Emily Brewer (CA_0570).
-- The same values are in backend/data/bill-history/legiscan-corrections.tsv (43 member rows, 6 tally rows), which the weekly
-- job now reads (weeklyGuard.ts), so a refresh writes LIS's values. vote_question keeps LegiScan's text (its tally included).
--
-- OLD VALUES (read 2026-12-09 from production; session b09a12bf-0deb-488c-a3be-644d32ce0599, source 'legiscan'):
--   position (vote row id, politician, roll call: old -> new):
--   0896b911-1ef2-4a7a-89eb-b8e4cbb33b57 Bill DeSteph                 legiscan-1614388 yea -> nay
--   5aded51b-242b-4d7a-8698-fde12fb26d91 Emily M. Jordan              legiscan-1614388 yea -> nay
--   7442bb40-b833-4a70-a878-0c4a9233779b J.D. "Danny" Diggs           legiscan-1614388 yea -> nay
--   d7bcf159-f01d-4b93-a4f1-e6e52ff4f22d Luther H. Cifers, III        legiscan-1614388 yea -> nay
--   367ab04c-05b6-419a-a8ba-dea5be51e236 T. Travis Hackworth          legiscan-1614388 yea -> nay
--   e81fba29-8844-443b-8676-9d8e656ef1cd Tammy Brankley Mulchi        legiscan-1614388 yea -> nay
--   82ef4b5d-3594-42f7-a168-e3c5fdb1ec67 Tara A. Durant               legiscan-1614388 yea -> nay
--   9914b4f8-230f-4e43-9cb8-b4cc2a783eef Chris Runion                 legiscan-1618661 yea -> nay
--   2ef1ccf0-cc04-46de-91d0-0da19bc1d183 Hyland F. Fowler, Jr.        legiscan-1618661 yea -> nay
--   8217b286-2b53-496f-bff5-6414683162da Joseph P. McNamara           legiscan-1618661 yea -> nay
--   e96e7c39-15a6-407f-8457-8d45135bab16 R. Lee Ware                  legiscan-1618661 yea -> nay
--   8b805147-5f8d-4adc-a4db-7629ffcd846a Thomas A. Garrett, Jr.       legiscan-1618661 yea -> nay
--   ed3ce206-945c-49b9-9ff8-1991cb8b7fde Wendell S. Walker            legiscan-1618661 yea -> nay
--   bbb7d9be-9578-40e3-983a-442f5d58a17a Will P. Davis                legiscan-1618661 yea -> nay
--   194a5190-a53c-4f6a-8fae-e252ffece28b C. E. Hayes, Jr.             legiscan-1624745 absent -> yea
--   3546a26a-f67f-4c05-a4c8-4313c52a3e10 Charniele L. Herring         legiscan-1624745 absent -> yea
--   a59e021d-83f1-41eb-944e-4cf681ad55cb Debra D. Gardner             legiscan-1624745 absent -> yea
--   fd7b1ed6-98b0-46dc-b148-56ea97817bc3 Garrett McGuire              legiscan-1624745 absent -> yea
--   1df65876-932f-41dc-a050-911879fdb20b Howard Otto Wachsmann, Jr.   legiscan-1624745 absent -> yea
--   ea6a21d5-7aef-45a9-8691-2d042793747b Irene Shin                   legiscan-1624745 absent -> yea
--   0900659e-46a2-4ba1-9353-7e82d5fa1227 Joshua G. Cole               legiscan-1624745 absent -> yea
--   2d31cdde-36c3-4907-a8d6-63a59e124c44 Kathy KL Tran                legiscan-1624745 absent -> yea
--   95a68476-f267-4139-837a-ed70e6c2f9ab Laura Jane Cohen             legiscan-1624745 absent -> yea
--   871cddde-ca70-4522-9800-8c655e291fed M. Keith Hodges              legiscan-1624745 absent -> yea
--   bc6a637f-abd9-44ef-a5f1-72bd15ba9a76 Marcia S. Price              legiscan-1624745 absent -> yea
--   d861d5c5-11d5-4fd5-a740-4dc22a3879ab Mark C. Downey               legiscan-1624745 absent -> yea
--   32370199-6688-4f30-b237-da2023f54e8a Mike A. Cherry               legiscan-1624745 absent -> yea
--   5e2f0b3e-acbe-4722-8696-468141ac3a9a Mitchell Cornett             legiscan-1624745 absent -> yea
--   885cc1e2-da95-449d-af9f-9a0191b96849 Nicole Cole                  legiscan-1624745 absent -> yea
--   e8b064c0-2349-4f16-9d5e-c9aecb74d1b6 Patrick A. Hope              legiscan-1624745 absent -> yea
--   10e8f3dd-4ceb-4c74-b22e-e0b69ba37629 Phillip A. Scott             legiscan-1624745 absent -> yea
--   650ef7c1-a3f5-4098-b0cc-1b3825a45a51 Rodney T. Willett            legiscan-1624745 absent -> yea
--   883febb7-7430-46e3-90f9-4e138dbb2251 Rozia A. Henson, Jr.         legiscan-1624745 absent -> yea
--   b12a3a67-d03e-4d5e-874a-b2f30104ef21 Sam Rasoul                   legiscan-1624745 absent -> yea
--   11417fcb-7dbd-4ef6-9be7-58b6d1e54b56 Timothy P. Griffin           legiscan-1624745 absent -> yea
--   8e865dfb-a0df-41d1-aff5-1fb92cfa5492 Wendell S. Walker            legiscan-1624745 absent -> yea
--   2e9b83b0-83fa-4130-b707-f03db1bb62f2 Delores L. McQuinn           legiscan-1654261 absent -> yea
--   4061bd11-8779-410c-9490-3db3e4eafc45 Elizabeth R. Guzman          legiscan-1654261 absent -> yea
--   63551bc3-1936-4e9b-bd8e-944afa513eb2 Jackie Hope Glass            legiscan-1654261 absent -> yea
--   b3e66e0f-cf9d-40d3-8c0f-59d98cbe9564 Jeion A. Ward                legiscan-1654261 absent -> yea
--   a8ea44ee-f823-48f3-936c-b0a205ce2e50 Michael Feggans              legiscan-1654261 absent -> yea
--   ba3593b0-7488-4dcc-96fb-248cfb30ab68 Kelly K. Convirs-Fowler      legiscan-1661275 absent -> yea
--   df8df4a5-1d76-4c25-85a8-bd2a026d31a9 Kelly K. Convirs-Fowler      legiscan-1661279 absent -> yea
--   tallies: every stored row on each roll call, yea_count-nay_count old -> new as in the table above.
-- Rollback: set each row's position back to its old value above, and each roll call's yea_count/nay_count back to LegiScan's.
--
-- GATES: PRE — each roll call holds exactly its stored row count, every row with the old tally or every row with the new one;
--   each of the 43 rows is on its roll call with the old or the new position. POST — all 43 new positions; every row on the six
--   roll calls holds LIS's tally; row counts unchanged.
-- CONTROL: the reader that found the differences (followups/va/tools/lischeck2026.py, LIS names vs stored rows) reports 43
--   differences on the stored rows before this file and 0 after it (read on the planned values).
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0691_va_2026_six_committee_votes_from_lis.sql
-- =============================================================================

BEGIN;

CREATE TEMP TABLE ca0691_rows (id uuid PRIMARY KEY, politician_id uuid, rc text, old_pos text, new_pos text) ON COMMIT DROP;
INSERT INTO ca0691_rows VALUES
  ('0896b911-1ef2-4a7a-89eb-b8e4cbb33b57', 'ec4a7239-4681-4284-b77d-9c2d5c5473dd', 'legiscan-1614388', 'yea', 'nay'),
  ('5aded51b-242b-4d7a-8698-fde12fb26d91', 'a6774628-e5fd-423e-822a-32c2d59f09af', 'legiscan-1614388', 'yea', 'nay'),
  ('7442bb40-b833-4a70-a878-0c4a9233779b', 'f890829a-87e9-4f2e-ae33-ce8b98bf5105', 'legiscan-1614388', 'yea', 'nay'),
  ('d7bcf159-f01d-4b93-a4f1-e6e52ff4f22d', '19c4b37d-4552-495c-a18b-d339585e684b', 'legiscan-1614388', 'yea', 'nay'),
  ('367ab04c-05b6-419a-a8ba-dea5be51e236', 'cd200e06-d726-4a12-b2e8-0295700d185e', 'legiscan-1614388', 'yea', 'nay'),
  ('e81fba29-8844-443b-8676-9d8e656ef1cd', 'dcb3db81-0b8c-46ea-acdb-1d83d5c82c72', 'legiscan-1614388', 'yea', 'nay'),
  ('82ef4b5d-3594-42f7-a168-e3c5fdb1ec67', '70d45f9c-aef9-4cd7-be4c-5ae568e94f94', 'legiscan-1614388', 'yea', 'nay'),
  ('9914b4f8-230f-4e43-9cb8-b4cc2a783eef', 'f3908370-f489-4a77-96f3-b19bf983618e', 'legiscan-1618661', 'yea', 'nay'),
  ('2ef1ccf0-cc04-46de-91d0-0da19bc1d183', '7639d181-586e-40a4-8d95-204c56ede118', 'legiscan-1618661', 'yea', 'nay'),
  ('8217b286-2b53-496f-bff5-6414683162da', '61e69826-c7d3-492b-a319-d2a34a33f92e', 'legiscan-1618661', 'yea', 'nay'),
  ('e96e7c39-15a6-407f-8457-8d45135bab16', 'af619400-b4b0-48f4-ba87-69a5ddd53301', 'legiscan-1618661', 'yea', 'nay'),
  ('8b805147-5f8d-4adc-a4db-7629ffcd846a', 'e8228875-8fed-4f62-8184-22c5bb0093e1', 'legiscan-1618661', 'yea', 'nay'),
  ('ed3ce206-945c-49b9-9ff8-1991cb8b7fde', 'f830ca33-179a-4981-8b89-0b02155e374b', 'legiscan-1618661', 'yea', 'nay'),
  ('bbb7d9be-9578-40e3-983a-442f5d58a17a', '7b11e4bb-330b-4fb6-999e-b72974f3549c', 'legiscan-1618661', 'yea', 'nay'),
  ('194a5190-a53c-4f6a-8fae-e252ffece28b', '52c621b5-2795-47cf-a7eb-8a815b3790d2', 'legiscan-1624745', 'absent', 'yea'),
  ('3546a26a-f67f-4c05-a4c8-4313c52a3e10', '51f5dd85-abb6-4f50-bcb9-e5e6b82376b7', 'legiscan-1624745', 'absent', 'yea'),
  ('a59e021d-83f1-41eb-944e-4cf681ad55cb', '08284136-be31-4d86-bf77-73c900026ade', 'legiscan-1624745', 'absent', 'yea'),
  ('fd7b1ed6-98b0-46dc-b148-56ea97817bc3', 'd701fee4-4d0a-44e8-9639-e8696c304b41', 'legiscan-1624745', 'absent', 'yea'),
  ('1df65876-932f-41dc-a050-911879fdb20b', '2c5f6685-d9f0-4134-a296-1ec2ee473a7c', 'legiscan-1624745', 'absent', 'yea'),
  ('ea6a21d5-7aef-45a9-8691-2d042793747b', '98023fc8-d83b-43ba-b7e1-5bd132122bbe', 'legiscan-1624745', 'absent', 'yea'),
  ('0900659e-46a2-4ba1-9353-7e82d5fa1227', 'e2542ec1-213a-403b-bcda-e956a9384dcb', 'legiscan-1624745', 'absent', 'yea'),
  ('2d31cdde-36c3-4907-a8d6-63a59e124c44', 'f224a300-8b54-4b57-b988-5c340667f99b', 'legiscan-1624745', 'absent', 'yea'),
  ('95a68476-f267-4139-837a-ed70e6c2f9ab', 'a1a470c9-1b16-4e98-999c-4106422cc52c', 'legiscan-1624745', 'absent', 'yea'),
  ('871cddde-ca70-4522-9800-8c655e291fed', '95cdc29b-18d1-45e1-84c3-ba601f5bec40', 'legiscan-1624745', 'absent', 'yea'),
  ('bc6a637f-abd9-44ef-a5f1-72bd15ba9a76', '0bac7849-1edb-46b4-b139-dcc759c0d626', 'legiscan-1624745', 'absent', 'yea'),
  ('d861d5c5-11d5-4fd5-a740-4dc22a3879ab', 'aefff366-6345-45fc-b52d-0e4ceb64d121', 'legiscan-1624745', 'absent', 'yea'),
  ('32370199-6688-4f30-b237-da2023f54e8a', 'c7f94731-2162-4fb7-803a-a2ff7443a9a1', 'legiscan-1624745', 'absent', 'yea'),
  ('5e2f0b3e-acbe-4722-8696-468141ac3a9a', '3b10a611-77d2-48e2-bf45-40b7bdacdd51', 'legiscan-1624745', 'absent', 'yea'),
  ('885cc1e2-da95-449d-af9f-9a0191b96849', 'dcc9683b-f463-490f-aa9a-8b2ff2f7d6bb', 'legiscan-1624745', 'absent', 'yea'),
  ('e8b064c0-2349-4f16-9d5e-c9aecb74d1b6', 'af6e165b-4668-449b-97a5-6b25c01c572a', 'legiscan-1624745', 'absent', 'yea'),
  ('10e8f3dd-4ceb-4c74-b22e-e0b69ba37629', '597a4057-4ccc-43f6-bf97-bcc701d7e637', 'legiscan-1624745', 'absent', 'yea'),
  ('650ef7c1-a3f5-4098-b0cc-1b3825a45a51', 'e39d94c7-99d5-4c1d-b8d9-11736637b1eb', 'legiscan-1624745', 'absent', 'yea'),
  ('883febb7-7430-46e3-90f9-4e138dbb2251', 'c01e3771-7930-479e-b1a0-710d58424660', 'legiscan-1624745', 'absent', 'yea'),
  ('b12a3a67-d03e-4d5e-874a-b2f30104ef21', '307597bd-3a05-41ad-a991-a7325ece5b5f', 'legiscan-1624745', 'absent', 'yea'),
  ('11417fcb-7dbd-4ef6-9be7-58b6d1e54b56', '8123c0d7-aaf6-4abe-bb8d-5d835463f733', 'legiscan-1624745', 'absent', 'yea'),
  ('8e865dfb-a0df-41d1-aff5-1fb92cfa5492', 'f830ca33-179a-4981-8b89-0b02155e374b', 'legiscan-1624745', 'absent', 'yea'),
  ('2e9b83b0-83fa-4130-b707-f03db1bb62f2', '980c9e90-4249-4a48-a777-5f37dd4d52b1', 'legiscan-1654261', 'absent', 'yea'),
  ('4061bd11-8779-410c-9490-3db3e4eafc45', 'cea4db8b-acb5-4ebb-be09-e731d4412249', 'legiscan-1654261', 'absent', 'yea'),
  ('63551bc3-1936-4e9b-bd8e-944afa513eb2', '57517048-31a9-4974-bb5a-f82c3563a514', 'legiscan-1654261', 'absent', 'yea'),
  ('b3e66e0f-cf9d-40d3-8c0f-59d98cbe9564', 'c1e6a404-33c1-4a0d-9ff8-6e01890024c8', 'legiscan-1654261', 'absent', 'yea'),
  ('a8ea44ee-f823-48f3-936c-b0a205ce2e50', 'c0117cd0-b340-4652-996c-5f7e5ba3d3c0', 'legiscan-1654261', 'absent', 'yea'),
  ('ba3593b0-7488-4dcc-96fb-248cfb30ab68', 'e65fba41-a46c-407c-86b3-810f1c8ecf38', 'legiscan-1661275', 'absent', 'yea'),
  ('df8df4a5-1d76-4c25-85a8-bd2a026d31a9', 'e65fba41-a46c-407c-86b3-810f1c8ecf38', 'legiscan-1661279', 'absent', 'yea');

CREATE TEMP TABLE ca0691_tally (rc text PRIMARY KEY, old_y int, old_n int, new_y int, new_n int, n int) ON COMMIT DROP;
INSERT INTO ca0691_tally VALUES
  ('legiscan-1614388', 15, 0, 8, 7, 14),
  ('legiscan-1618661', 22, 0, 15, 7, 22),
  ('legiscan-1654261', 10, 6, 15, 6, 21),
  ('legiscan-1661279', 21, 0, 22, 0, 22),
  ('legiscan-1661275', 21, 0, 22, 0, 22),
  ('legiscan-1624745', 0, 0, 22, 0, 22);

-- The rows of the six roll calls, read through idx_leg_vote (politician_id leads; no session-wide scan) for the 81
-- politicians who hold a LegiScan id among the 2237 dataset's members of these roll calls (124 listed, Ebbin has no row).
CREATE TEMP TABLE ca0691_all ON COMMIT DROP AS
SELECT v.id, v.external_vote_id AS rc, v.position, v.yea_count, v.nay_count
  FROM essentials.legislative_votes v
 WHERE v.politician_id = ANY (ARRAY[
    '01f1abf8-84c8-4cbc-8ff7-4d900bc6c3a6',
    '03b1536c-8724-4e7e-a9ae-e07dcd07aba5',
    '08284136-be31-4d86-bf77-73c900026ade',
    '0bac7849-1edb-46b4-b139-dcc759c0d626',
    '107f5361-ddf4-4b26-a638-f5582430a0a5',
    '13a9c6b7-d781-415b-b44f-3f8ca06aa763',
    '1964984f-1751-4ac7-ae94-69e50b0c2968',
    '19c4b37d-4552-495c-a18b-d339585e684b',
    '1a1d7fb4-8bf0-4aaf-8a1d-7a4ccc00e5f0',
    '20a863f3-f3ca-4af8-9927-9e0d1dc14ce1',
    '26f9a670-60df-4826-8d48-d48629341718',
    '2c5f6685-d9f0-4134-a296-1ec2ee473a7c',
    '2d985f2a-5823-443b-a8a9-b3dc3a0cd9fd',
    '3049ed75-9743-42f4-8c9e-037a41f9bdc3',
    '307597bd-3a05-41ad-a991-a7325ece5b5f',
    '36673ec0-1045-4a98-8074-12d6deed5cc8',
    '3b10a611-77d2-48e2-bf45-40b7bdacdd51',
    '5061959c-b625-4b7a-b17f-a1291c50d001',
    '51547ab6-fee3-42c6-8418-f6fe7b67ee93',
    '51f5dd85-abb6-4f50-bcb9-e5e6b82376b7',
    '52c621b5-2795-47cf-a7eb-8a815b3790d2',
    '56001e27-1129-4e5c-88da-7a1cc18e83b0',
    '573ef077-c62f-45d3-9a5c-189d1c5308bf',
    '57517048-31a9-4974-bb5a-f82c3563a514',
    '597a4057-4ccc-43f6-bf97-bcc701d7e637',
    '612b8663-46c6-4f34-887d-0dadd06dd194',
    '61e69826-c7d3-492b-a319-d2a34a33f92e',
    '66fe0d73-731e-45b9-8db4-21e3ce9eb9fd',
    '70d45f9c-aef9-4cd7-be4c-5ae568e94f94',
    '74ea1eb3-d4db-4dbe-882a-88ccecade1e5',
    '7639d181-586e-40a4-8d95-204c56ede118',
    '77ce6e63-7379-4c8a-9038-5c708510d6cc',
    '7b11e4bb-330b-4fb6-999e-b72974f3549c',
    '7da511ee-1e98-4620-8852-a0f32dd45078',
    '8123c0d7-aaf6-4abe-bb8d-5d835463f733',
    '8461412e-6413-4f44-ae5e-b7c8e7f736a5',
    '92067acf-38bb-45cd-8897-b0694a75028a',
    '95cdc29b-18d1-45e1-84c3-ba601f5bec40',
    '98023fc8-d83b-43ba-b7e1-5bd132122bbe',
    '980c9e90-4249-4a48-a777-5f37dd4d52b1',
    '9ec8ec01-2b15-42ae-8a52-cc77930be151',
    'a1a470c9-1b16-4e98-999c-4106422cc52c',
    'a1e1e5e6-661e-4bea-b29a-06eeb2dcba14',
    'a6774628-e5fd-423e-822a-32c2d59f09af',
    'a7128ce9-6e6d-40ef-9f54-b7dc2e51ad3c',
    'ac78bc55-8fe9-4efb-a0ea-179842b6c44e',
    'aefff366-6345-45fc-b52d-0e4ceb64d121',
    'af619400-b4b0-48f4-ba87-69a5ddd53301',
    'af6e165b-4668-449b-97a5-6b25c01c572a',
    'b17426e3-d363-44fd-a2b7-a04f54f6d7cb',
    'b3c03be3-ae7a-4393-a99b-80b63fea74d0',
    'b6e0f927-9ce6-41ba-b1b7-43c8c4ae2264',
    'c0117cd0-b340-4652-996c-5f7e5ba3d3c0',
    'c01e3771-7930-479e-b1a0-710d58424660',
    'c0baa6ca-b02d-4bbe-8d90-5f36d31cba1e',
    'c1e6a404-33c1-4a0d-9ff8-6e01890024c8',
    'c5490995-b962-4b20-ab8d-56ba1ba8d54b',
    'c566a41d-28e7-45cb-9eea-c9501878f2a7',
    'c7f94731-2162-4fb7-803a-a2ff7443a9a1',
    'c85b90a2-e81b-41a8-a74a-90d03018a443',
    'cd200e06-d726-4a12-b2e8-0295700d185e',
    'cd70f416-c844-41db-9ff4-c528e04a72be',
    'cea4db8b-acb5-4ebb-be09-e731d4412249',
    'd701fee4-4d0a-44e8-9639-e8696c304b41',
    'd918e6be-5933-4b24-aada-84cbc461c207',
    'dcb3db81-0b8c-46ea-acdb-1d83d5c82c72',
    'dcc9683b-f463-490f-aa9a-8b2ff2f7d6bb',
    'e2542ec1-213a-403b-bcda-e956a9384dcb',
    'e39d94c7-99d5-4c1d-b8d9-11736637b1eb',
    'e529eee5-ecec-4719-8b50-47ab9d31bc4d',
    'e65fba41-a46c-407c-86b3-810f1c8ecf38',
    'e8228875-8fed-4f62-8184-22c5bb0093e1',
    'e9cd8a4e-9e2b-4962-be21-7a2f68a650ba',
    'eaf0ce8c-b937-469f-b3a6-f9b1599610b4',
    'ec4a7239-4681-4284-b77d-9c2d5c5473dd',
    'f224a300-8b54-4b57-b988-5c340667f99b',
    'f3908370-f489-4a77-96f3-b19bf983618e',
    'f830ca33-179a-4981-8b89-0b02155e374b',
    'f890829a-87e9-4f2e-ae33-ce8b98bf5105',
    'fabb0172-fe30-488b-b391-262499beb9ce',
    'fe47cdc4-c16b-446c-b674-82fdc074370d'
   ]::uuid[])
   AND v.session_id = 'b09a12bf-0deb-488c-a3be-644d32ce0599' AND v.source = 'legiscan'
   AND v.external_vote_id IN ('legiscan-1614388', 'legiscan-1618661', 'legiscan-1654261', 'legiscan-1661279', 'legiscan-1661275', 'legiscan-1624745');

DO $$
DECLARE r record; v_bad int;
BEGIN
  FOR r IN SELECT t.rc, t.n, count(a.id) AS got,
                  count(a.id) FILTER (WHERE a.yea_count = t.old_y AND a.nay_count = t.old_n) AS old_t,
                  count(a.id) FILTER (WHERE a.yea_count = t.new_y AND a.nay_count = t.new_n) AS new_t
             FROM ca0691_tally t LEFT JOIN ca0691_all a ON a.rc = t.rc GROUP BY t.rc, t.n LOOP
    IF r.got <> r.n THEN RAISE EXCEPTION 'CA_0691 PRE: % has % stored rows, expected %', r.rc, r.got, r.n; END IF;
    IF NOT (r.old_t = r.n OR r.new_t = r.n) THEN
      RAISE EXCEPTION 'CA_0691 PRE: % mixed tallies (% old, % new of %)', r.rc, r.old_t, r.new_t, r.n; END IF;
  END LOOP;
  SELECT count(*) INTO v_bad FROM ca0691_rows c LEFT JOIN essentials.legislative_votes v ON v.id = c.id
   WHERE v.id IS NULL OR v.session_id <> 'b09a12bf-0deb-488c-a3be-644d32ce0599' OR v.external_vote_id <> c.rc OR v.politician_id <> c.politician_id
      OR v.position NOT IN (c.old_pos, c.new_pos);
  IF v_bad <> 0 THEN RAISE EXCEPTION 'CA_0691 PRE: % of 43 rows not found on their roll call with the old or new value', v_bad; END IF;
END $$;

UPDATE essentials.legislative_votes v SET position = c.new_pos FROM ca0691_rows c WHERE v.id = c.id AND v.position = c.old_pos;

UPDATE essentials.legislative_votes v SET yea_count = t.new_y, nay_count = t.new_n
  FROM ca0691_all a JOIN ca0691_tally t ON t.rc = a.rc
 WHERE v.id = a.id AND v.yea_count = t.old_y AND v.nay_count = t.old_n;

DO $$
DECLARE v_pos int; v_tal int; v_all int;
BEGIN
  SELECT count(*) INTO v_pos FROM ca0691_rows c JOIN essentials.legislative_votes v ON v.id = c.id WHERE v.position = c.new_pos;
  SELECT count(*), count(*) FILTER (WHERE v.yea_count = t.new_y AND v.nay_count = t.new_n) INTO v_all, v_tal
    FROM ca0691_all a JOIN essentials.legislative_votes v ON v.id = a.id JOIN ca0691_tally t ON t.rc = a.rc;
  IF v_pos <> 43 OR v_tal <> 123 OR v_all <> 123 THEN
    RAISE EXCEPTION 'CA_0691 POST: % of 43 positions, % of % rows with LIS tallies (expected 123)', v_pos, v_tal, v_all; END IF;
  RAISE NOTICE 'CA_0691 OK: six VA 2026 committee roll calls match LIS (43 positions, 123 tallies)';
END $$;

COMMIT;
