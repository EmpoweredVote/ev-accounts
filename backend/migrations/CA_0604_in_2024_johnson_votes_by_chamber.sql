-- CA_0604_in_2024_johnson_votes_by_chamber.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08.
--
-- =============================================================================
-- CA_0604: IN 2024 (Open States session openstates:2024) — 309 House floor votes stored under Sen. Tyler Johnson are
--          Rep. Blake Johnson's, and 4 Senate floor votes stored under Blake Johnson are Tyler Johnson's
-- =============================================================================
-- WHY: bill-history task 72 (found by task 71's general-guard dry run). Open States' 2024 Indiana dump prints the bare
-- surname "Johnson" on every roll call and ties it to Sen. Tyler Johnson (ocd-person/5e19b0fa-7bdc-4732-826c-adf5fbad4e21,
-- politician 162def26-1875-44f6-8f46-1ac8128ead01) on all 309 House bill roll calls, and to Rep. Blake Johnson
-- (ocd-person/5fd5f8d8-b47c-4b69-ba1a-d89f0fb106a7, politician 8c12dbdc-8afa-409a-8681-928c2e23e93e, stored as "Robert B
-- Johnson", preferred name Blake, House District 100) on four Senate resolution roll calls (SJR 19 and SCR 17, each
-- listed twice in the dump). Each chamber had exactly one Johnson in 2024 (the dump's chamber memberships: Blake lower
-- from 2020-06-27, Tyler upper from 2022-11-09), and a member never votes on the other chamber's floor. The 2024 load
-- (crosswalk: held by openstates) stored them as tied.
--
-- EVIDENCE (iga.in.gov roll-call PDFs, fetched by curl 2026-12-08, saved with sha256 in
-- .planning/research/bill-history/72/evidence/SHA256SUMS). The House prints one "Johnson" (no initial, as it does for a
-- unique surname; "Miller, D", "Pierce, K" otherwise):
--   SB0004.350_H (House RC 350, 2024-03-08, SB 4 conference report): Johnson under NAY  — stored: no (Tyler row)
--   SB0202.200_H (House RC 200, 2024-02-26, SB 202 amendment #3): Johnson under YEA     — stored: yes
--   HB1179.85_H  (House RC 85, 2024-01-30, HB 1179 3rd reading): Johnson under YEA      — stored: yes
--   SB0034.217_H (House RC 217, 2024-02-27, SB 34 3rd reading): Johnson under EXCUSED   — stored: excused
--   SJ0019.80_S  (Senate RC 80, 2024-02-01, SJR 19): Johnson under YEA                  — stored: yes (Blake row)
--   SC0017.245_S (Senate RC 245, 2024-03-04, SCR 17 "Johnson T", Tyler's resolution): Johnson under YEA — stored: yes
--
-- MEASURED (2026-12-08, by politician_id + session_id, index idx_leg_vote; and the session by session_id,
-- idx_leg_votes_session, 31,955 rows, all source 'openstates'): Tyler Johnson holds 616 votes in the session (309 on
-- House roll calls + 307 Senate), Blake Johnson 14 (10 House resolutions + 4 Senate). openstates-import.ts --sessions 2024
-- dry run with --emit, compared row by row with the stored session: before backend/data/bill-history/chamber-person-fixes.tsv
-- gained its two IN rows, 0 differences; after, 313 rows each side, every one these rows, positions equal. In this session
-- every House roll call has yea+nay > 50 and every Senate one <= 50 (21,692 / 10,263 planned votes), which the gates use as
-- the chamber witness (the Senate has 50 seats).
--
-- OLD VALUES: every row listed in ca0604_to_blake had politician_id = '162def26-1875-44f6-8f46-1ac8128ead01' (Tyler Johnson);
-- every row in ca0604_to_tyler had politician_id = '8c12dbdc-8afa-409a-8681-928c2e23e93e' (Blake Johnson). All in session eb34301e-ca18-4a02-bf47-8180bdf4a8bf,
-- source 'openstates'. No other column changes. sha256 of the 309 ids (sorted, one per line, newline-terminated):
-- 2f601df74aba73ab648a9ae91a2de466141c0aa01c2838208d883efc3f70cbe7; of the 4: aff61e6db3a449113035daccb2b36bb229e799bb71067fdcb7fb08b57e99c907.
-- Lists with each row's external_vote_id: .planning/research/bill-history/72/to-blake.rows.tsv, to-tyler.rows.tsv.
--
-- WHAT THIS DOES (313 rows, by primary key): the 309 -> Blake Johnson; the 4 -> Tyler Johnson. Nothing is deleted.
-- A re-run of openstates-import.ts for IN 2024 plans these votes exactly as moved here (chamber-person-fixes.tsv), so it
-- upserts onto these rows and never re-creates the old ones. Idempotent: a re-run finds every row moved and the gate passes.
--
-- GATE: after — the 309 are Blake's and the 4 Tyler's; in the session Tyler holds no vote on a roll call with yea+nay > 50
-- (House) and Blake none with yea+nay <= 50 (Senate); Tyler 311, Blake 319 (630 together, as before).

BEGIN;

CREATE TEMP TABLE ca0604_to_blake (id uuid PRIMARY KEY) ON COMMIT DROP;
INSERT INTO ca0604_to_blake (id) VALUES
  ('019f0147-53f4-4294-8518-ca2e78e65789'),
  ('028c008c-75c1-4ff4-a793-c804a0cbf8b1'),
  ('0342cfd5-c1cd-4cd1-b241-77abe113484e'),
  ('03a125c8-404b-40b8-87a1-ec8fbb7839f0'),
  ('05a152ae-17ea-4ea1-9fb8-06815dab4435'),
  ('06193826-fa77-4fd8-91e1-5f7d2245a756'),
  ('06324841-8fed-4719-ae2c-c3d39ccd31f5'),
  ('076e10b1-5416-44f6-aa61-532230f144b7'),
  ('08cc2f4c-4574-451c-9498-fe48f554b28c'),
  ('0aa7e057-07da-4bf8-af28-c5a2c95aa34e'),
  ('0bafa067-7187-4275-b584-dfaf98e91dc9'),
  ('0d22b8b8-3852-459b-b8ef-f4d840426290'),
  ('0e066a0d-6f99-4a9c-90ab-3c53832f1f28'),
  ('0e9de4cf-cbcd-4ba1-a353-7f1232ad9e1b'),
  ('0f7773a7-0395-4f4a-aee3-c89d3952a9af'),
  ('0fd65d42-2b0d-4dd8-bc7c-64ba2f021c76'),
  ('0fdaf38f-61ef-4f2f-b7a7-f765f5fa6186'),
  ('0fe12d9e-3bae-416c-b623-b474110949eb'),
  ('10434178-b881-459f-97e8-5b07014a39fa'),
  ('13b3f8c6-98be-4a3e-8b58-69f1a0ff7869'),
  ('13cdf477-479a-43c1-8556-d575c0029302'),
  ('146700a8-8582-4bbf-b8b0-884dbc79661d'),
  ('14b234c2-effa-49fc-ac42-d3f5c7ba5325'),
  ('16ab1fc7-edc2-4360-a132-674e1c74ff92'),
  ('16fd6320-6977-415c-b3ce-bb4fe85528af'),
  ('18ec639c-f792-46de-bd83-1e2ffa4588ac'),
  ('1a6a8a61-bb6c-4fef-9c10-ff0730c017ec'),
  ('1b495caf-ad5d-4faa-afcf-378224e81ca1'),
  ('1c51e150-84d4-4434-bda8-910f42aa7907'),
  ('1d88922d-7e62-4eed-b703-8af740259cdb'),
  ('1d8fb07e-6e3d-4070-8146-61f99baeb883'),
  ('1dc6490a-238e-4b5d-872e-239f84096009'),
  ('1ea135c3-cdfe-4ba9-88fc-74e1d9c5f289'),
  ('2060fcfa-15b4-4136-a772-0409feb9c08a'),
  ('20731b53-f180-4a3c-841a-cca4f62502b5'),
  ('22e31285-e4e4-440f-9bc1-f00411a3a8f1'),
  ('243b8137-e849-4140-8a82-7e43c58443e1'),
  ('243e2a63-7e53-42de-ba74-c44ccddb3df9'),
  ('258bd021-21d9-4c79-aa53-eac2631b06e0'),
  ('268f2536-6e28-481f-b0ac-bfc6ba01597c'),
  ('26b46327-79ea-48c9-b1c2-63f4f2846636'),
  ('26bf744b-e1d0-4238-8d5c-69389b56eade'),
  ('26d9c6f8-115d-442f-8868-3843b0ad6f3a'),
  ('275101f3-42fa-4c1b-bfe2-f8c428eaebfc'),
  ('28730a8a-1e58-49f2-b30d-831219116644'),
  ('28eb2ce1-122f-4c33-bc12-ccb36c06ca15'),
  ('29d118d7-a3f0-40fa-8f5c-7c594d87ee63'),
  ('29fa1b41-4065-4712-a0ec-b40cf87155af'),
  ('2a4bdf45-deff-4d43-8b95-52aaa6fde556'),
  ('2a90c938-5fca-4182-86a8-3769649e4af2'),
  ('2daad108-50b0-4b4c-8bf2-cef3c5bb433b'),
  ('2df5ffb6-c91e-4249-90d0-a5620713bc8c'),
  ('2fead310-2d07-4b64-b823-705071ad8812'),
  ('3076e427-8254-4efe-8749-3a5114ae93e2'),
  ('30fa7ba6-985f-4211-b71f-0bbb41164210'),
  ('322b68f3-9029-4980-af7a-5722896c6995'),
  ('32cf539b-fba7-4128-bfbb-be7125906907'),
  ('33be0a52-06c5-4cd4-bd78-4e2c99ba32d7'),
  ('351eab63-88e3-44cd-8056-421d33f8507c'),
  ('3569a032-f63a-4017-8070-93d14a9fdefa'),
  ('357559e8-b7b5-4a68-a9ee-80d2492ce04a'),
  ('368a2201-94b2-4efe-a74d-9e422b355192'),
  ('36b032eb-db5c-4a03-a14b-094eb170d978'),
  ('37f66a78-0c54-4bfa-9dea-c6011df826b5'),
  ('38cdc7a1-381c-4e9f-a21e-76ab6f78794d'),
  ('39b49837-75f6-4e6e-a080-a96466bb3712'),
  ('3a6fe0cd-2384-487f-8340-014fd7b3cbbe'),
  ('3b28d011-12ac-4fe7-83a4-f1f5f206356a'),
  ('3ff7dd55-340a-4aef-99bd-4bf964850b05'),
  ('40ad32cd-d5c9-4b4c-a926-a11c5d95ee9c'),
  ('40f68f4d-e22d-4e2c-828a-4ca756022bf0'),
  ('4109e995-e8a7-436b-b2b8-bc798ac69cf7'),
  ('41526955-81e3-4f58-8323-1cad1ca7837d'),
  ('42a30230-2493-4fd2-9c6b-55e4209032da'),
  ('4442b3ce-fc50-42d4-a0f5-10c0ea3565d0'),
  ('44448c07-6816-4ff3-bcfc-045dd6e7b8fa'),
  ('44732c7e-7e94-4794-8c10-96525011f31a'),
  ('453940fd-a400-4f35-9355-a112a4991681'),
  ('45bf1a2d-98f4-4326-8495-d527e475af41'),
  ('4897ae72-2fef-4ce7-b59f-ff3a859862a9'),
  ('4ce6ff74-de9f-49e2-96d2-f66e8f7ae392'),
  ('4d48bb7e-ed05-4d42-8f8b-5a7deaf0842d'),
  ('4de55c28-8ab5-4db3-b905-afd68514d0c1'),
  ('4f94c0dc-54fe-43c4-b814-f95fbe323a03'),
  ('4fc2d2fe-f7bc-4533-8560-1fcacb0e385d'),
  ('503dd608-d762-4d23-9126-0d3da566353c'),
  ('505056f9-3672-4546-890a-c3f1435d42f7'),
  ('51226d6a-3bd5-4d89-a625-30e7981e336a'),
  ('536d75e2-63d3-4078-8d70-a45521efea61'),
  ('54f0fd73-a2ae-42c4-854f-f785687a76a6'),
  ('55b37c77-28a2-4aec-9044-f11f07bc54c8'),
  ('565aa074-d325-469e-889b-446f4b19f8e0'),
  ('56aab4ca-de05-4302-b132-b39af0b050d3'),
  ('58c07b55-d8f6-464f-bff1-db6d0c9b955b'),
  ('58d140e2-dd4a-4ea6-b3cc-bbeb371ff05a'),
  ('5b3c38c5-c001-4555-86bf-12d242d1f0ce'),
  ('5bea69c6-4631-4b0d-a58d-ab8dd97c510e'),
  ('5c6d402d-8185-48f6-bae2-fd5fd03e880a'),
  ('5d7f8fca-2efd-474d-8cfc-13ae0d94944b'),
  ('5f480a39-ecd8-4b71-a692-a0de981254fa'),
  ('5fd87bec-c1a4-495d-ab00-e465d356508e'),
  ('60452acc-d20c-4e30-9e2d-778cf5461aae'),
  ('6161c120-17cd-4376-8bee-3c2c3f41548b'),
  ('621350d3-1603-4858-b48b-d96dbcd4826e'),
  ('629a0106-254d-43e9-a362-ee367c76ac21'),
  ('62ea0ef8-6f3c-4277-be7f-c563dda55769'),
  ('6388ae1c-7e0a-4298-a6e6-fba4dae4f643'),
  ('63a2fde4-0c31-4fe0-b758-9d5f9e031ef6'),
  ('63a6bc74-45ea-4159-b1c3-167999433afc'),
  ('63ba3a75-fbbb-4273-8c63-1fedcb71aa2d'),
  ('6525b599-f1fb-4ec7-9bd3-8a922d282c77'),
  ('6533f11d-4b17-4b0d-aed2-c33157463bd7'),
  ('655e77c3-cab7-48c8-af43-8b2279860bdb'),
  ('65c1eb26-db5c-4357-ad31-82f84fafd1b8'),
  ('662b4da3-2b46-4606-81e2-074397b3d447'),
  ('6664c172-cb0d-44c0-93f2-d862514f0e92'),
  ('6817ab18-ee77-48ff-a965-f4c2ee22db1e'),
  ('6827c6e1-52cd-4458-b8e0-374173a51334'),
  ('684c6c72-1a84-488c-b7f8-89c705b277eb'),
  ('696676ce-4a2e-4c25-a72b-52d014f4eb71'),
  ('6a2e2b30-32ad-4c76-8f0c-48131a703c00'),
  ('6a349e94-425e-4f89-86a1-d7388ac8a670'),
  ('6bb94850-eebe-4331-8ac6-ac7b7477cca3'),
  ('6c4056f7-31c2-41d7-951b-fad61f49e9ca'),
  ('6c9c7c2b-a1b5-4f3a-acc6-ec53c978e09f'),
  ('6cb9fd9b-4da2-43b7-b5ff-2b10736fa40b'),
  ('6e71ce3a-c844-43e2-bd2d-85f7ae2a8119'),
  ('6e9c283a-bb9c-4138-a3fe-0d325fe4d280'),
  ('6ee36546-4d6a-48b6-89fc-0a45b32d562a'),
  ('6f7fd0aa-34fd-4354-a6f0-bdf63bb6e50a'),
  ('6fbb8e98-6692-4ef3-922a-35d5036161a1'),
  ('7106b994-8c21-4ab5-b39a-e00e5941c8e1'),
  ('711d1f91-8f1f-4d36-8c9e-0b1b2ebdd8e8'),
  ('712a7ceb-b6ee-4c07-a074-6f0de57056e8'),
  ('7133f70a-fc89-4f91-9360-46ab92db6a20'),
  ('7194a6c8-0632-4844-8e12-7e0aa0b26ce4'),
  ('73e697d8-94b4-4731-8a5b-0c9f4a4a869d'),
  ('74c0e359-5802-42e6-bc41-b6f296f8bf35'),
  ('791f7677-7664-4019-bfd8-9fb438cc3b04'),
  ('79f4a43b-11bb-424b-bcf2-9b721cd1c5e0'),
  ('7a6d6aea-5cc4-4aaa-8e10-68286caf1aca'),
  ('7b81bcf3-4a22-4890-a62c-256dbde6c9d5'),
  ('7c0a3cd7-79fd-48b2-b25e-3b5170dfe368'),
  ('7c918bd9-7eb5-4c1b-a32e-1377eab76e1a'),
  ('7cd26f81-746b-44d2-af27-788841f67862'),
  ('7d9b6585-f29f-4bdb-a690-562ae1acbb3d'),
  ('7dc5bb47-811e-46bd-99e1-a7b941454313'),
  ('7edf2f8c-7388-451b-bf22-5d333f6f343d'),
  ('7f2b6c45-447a-40fc-963d-6adaff8f9a0f'),
  ('7f438ad8-23cc-467d-a40d-f1479795f2c4'),
  ('80fef6ce-6cf6-4169-9452-7de8eb6349ed'),
  ('810229e4-2eb5-4558-a73c-d99df2335522'),
  ('810b91a9-9dfc-4bfc-ad52-25b3d514d261'),
  ('8143178f-53ad-421c-ae1f-3e77bb3edb99'),
  ('820ab867-b1aa-4752-b1e1-06b870ce03a6'),
  ('82b2552b-1d73-47ef-8712-8535f4802aae'),
  ('832a1e64-8a0a-4bf4-ba4d-9e71dc3fa69c'),
  ('83516008-ca90-46d4-b49b-63ed231f0395'),
  ('85fea413-2714-4166-95ed-8e495cb42696'),
  ('8642253b-a596-4547-9474-b9fade0dbf68'),
  ('8816ce4b-169f-481d-9031-ff45ba60450b'),
  ('899950f5-f88e-4807-bcc9-f4f1aca81c17'),
  ('89a64adf-b1b0-4a02-a275-0f52eafff6df'),
  ('89c14962-6985-4dec-ad07-4609ccb94969'),
  ('8a11edfa-f951-4007-9aef-702b9be8caf6'),
  ('8d8a7dc5-3964-4b18-a129-759fbe94b33a'),
  ('8ee702ba-cec8-4a59-b9f3-2708fd645a69'),
  ('8fdfdbac-6a3d-4b0f-ad27-805431450b4e'),
  ('8ff49a3e-e99a-4c43-bf34-de87a4832e9d'),
  ('914ddab1-2ab0-484b-9420-a31535f19416'),
  ('92dcddf0-9cce-4492-963b-743235739d00'),
  ('930f82ab-c23e-47a2-b7bd-edb4ea26e74e'),
  ('93372a75-6f7e-4448-9954-eac91364a9ce'),
  ('9349466a-c6cc-459a-8781-5bd341ebc7c9'),
  ('96202fbd-d8e6-42f9-90cc-97cf6942257d'),
  ('9623797b-1ad3-4973-860b-9dd6917e1ef1'),
  ('9830f564-d96c-4793-9c9b-dd63b810f813'),
  ('994b275a-c067-4b81-ad95-3957538c0ef6'),
  ('996d0ff5-ed2c-431e-b8ea-1252b0f6e51f'),
  ('9979a354-157d-4c6e-af01-2e59460c9491'),
  ('9a6874bc-e65e-47f6-b879-81e80b555023'),
  ('9d3296c3-67e6-4bc8-a907-267091e44ccb'),
  ('9da692af-a04e-4dd7-8278-8c5752a2e13e'),
  ('9df3e0dc-0153-4102-974d-217878700013'),
  ('9e971dca-c37f-4f8b-aa09-bcb51a8a327b'),
  ('9f1311d1-6b97-4f1e-92a9-aa1a76fcdeed'),
  ('9fb08395-8025-4aca-a25b-b3cc9bd9d631'),
  ('a0c0874d-0b88-438d-a137-7ed945eee3ef'),
  ('a2f21066-70bd-4c17-a92f-bca1779938dd'),
  ('a36d5370-6f13-4714-aab4-a836ea11241f'),
  ('a38457fc-82dc-4599-8df6-1a68bcf8475a'),
  ('a3c84197-0f82-4918-9bad-11f427f2e136'),
  ('a69a6455-c7a4-4d00-88f3-cdb522e310a4'),
  ('a8d64302-a98f-42ac-bf5f-e032204f720e'),
  ('a99577df-1086-4de4-9e6b-20942a836e1f'),
  ('aaa1ed50-6710-4317-9b3a-3dd3b7cf6a74'),
  ('ab323d0a-129a-401f-8d84-fe79c1b59e58'),
  ('ab749704-ec8c-42f6-a265-ebd8a2576f8d'),
  ('acdb0030-cbef-4a42-9b33-88f9fdeab383'),
  ('adada412-b262-43f9-bd7b-c249524d70f3'),
  ('adb229b4-55e0-4477-ab15-958b59d721c3'),
  ('ae394a83-6303-45d9-80a0-bfbb0b658373'),
  ('aea29b56-19af-41cc-a85a-3077569127db'),
  ('aef2fc0e-c335-4edc-81a2-fdfb7f2bc556'),
  ('af01c79b-b3d3-4c78-9ba4-5f8cc6f8882f'),
  ('af365d68-91f1-4779-b131-402fc65baf28'),
  ('b0a05c24-a6b3-4ad2-b71f-f70ba2312ba8'),
  ('b1996a5b-f49a-47f6-8241-65050d2ccb95'),
  ('b201ce0a-3d0f-45cb-9901-326b0c338b79'),
  ('b226cff2-15f4-4084-9d87-586584708517'),
  ('b34b00ab-f305-4a57-a50e-578567df0d92'),
  ('b38c9663-3e41-4a84-894c-42f82a97d1e8'),
  ('b42fe7b4-0411-4080-a78a-c27da8e9cf8f'),
  ('b4a900a3-bf10-4e5a-b843-abc7db222afb'),
  ('b4e6209c-be36-46ce-9f50-d8d9d2eb4d36'),
  ('b5da1b24-bcec-4042-90d2-da18e4c3da44'),
  ('b5e3514d-2ee7-4747-802c-d082f5339df6'),
  ('b67224e7-85ae-4a35-bfb7-f9eab8e0e1e1'),
  ('b775f616-5335-4826-84d7-35708893364f'),
  ('b777e7e0-3d09-4124-85f4-6e98eac22448'),
  ('b836653a-73a5-4cf2-a31a-8c014d22e334'),
  ('b92234fb-72f8-4fb8-b8d7-90f757be6c5e'),
  ('baf502c9-57b8-4045-bd5b-83c25ad290f2'),
  ('bb4c47b4-0599-4b16-88df-2888274404bb'),
  ('bb809ca6-4ed1-4aef-aeb5-248381cbfcf1'),
  ('bc7bacfb-4364-4305-a359-1ed8ebf8ec05'),
  ('bccf60a9-3189-4575-a029-748fc122cd5f'),
  ('bdfe83ee-0d67-4978-9390-c82ae93ac3e4'),
  ('be068ee2-6d71-461d-99a5-71d36d763cb1'),
  ('be1bfd97-e670-45b4-a6e3-bc1ceb619501'),
  ('bfc66e35-252a-40a2-bf6c-e1291a01b1cc'),
  ('c0ac9cb4-9a45-45a1-8c75-77de04405c90'),
  ('c0fdce0d-78f1-48fa-bdea-cad35aa9ea7c'),
  ('c1ae1ba8-0da0-4aca-a571-a2b1c77ccf52'),
  ('c24d3eda-ed4c-435e-9666-92faa90975d5'),
  ('c4376a8e-ea86-435a-b491-a4a6d5e26e59'),
  ('c5060d9c-fe0b-4017-9c56-bb8065e11ad6'),
  ('c520dec7-c9c2-4ee6-817a-a33e975fdee9'),
  ('c531f65b-5bf2-4bbe-9e96-8139022a43c5'),
  ('c562f527-93a6-4c0c-9158-12720de9e2e4'),
  ('c5c5e1e3-7a30-4208-9e69-e95830b42bf4'),
  ('c6722299-fb3c-4b5b-abab-c9859f9bb995'),
  ('c766f583-08b4-44e4-9805-36b10dc466d5'),
  ('c9071fd9-eb8d-4388-a510-4ef98ed3978e'),
  ('c994e8a5-dd6c-488c-b581-f3f15bacff27'),
  ('ca412a76-ca7e-4f61-b26c-01dcae41320d'),
  ('ca72a413-38b7-4a1b-88aa-6d17f16eec4f'),
  ('cae2a325-7762-4ca5-a751-68f2cb7634c2'),
  ('cc4ee342-d2fd-4859-b930-d55fbfece31d'),
  ('cc88d1fa-c439-4fb0-9098-c0eba19a81ea'),
  ('ccb5de41-d684-41be-afa7-401d7b233d8e'),
  ('ccbb6dc1-76be-4748-87a8-f92da5279660'),
  ('cdff965f-d655-4bc1-a532-a1cddf11a5a5'),
  ('ce076b88-19fd-42ac-b316-86f93fec3065'),
  ('cfbc8e8c-d85a-4c58-936c-bce064998e51'),
  ('d0fffac6-5988-4cca-80dc-fe8a5350a428'),
  ('d20ed4a0-94fa-4e9c-b8eb-4d65113c971b'),
  ('d2843d74-5491-4b3a-a3ea-b7ccf2bc3ebe'),
  ('d2e1a808-ce05-442d-bcf0-3c39fddbf359'),
  ('d3f8edd0-b561-4649-b456-8670332ff35b'),
  ('d4de2fec-e527-45fa-b6b8-e8172ef2c0eb'),
  ('d5f0e43a-46e0-4549-91c1-5357b3c0db33'),
  ('d6486dac-a524-4c55-b92b-7ecf70cd3674'),
  ('d833f27d-1eb2-4b9c-9796-a630f137872c'),
  ('d97882ef-1ac0-4f6a-90d7-e8f8364f4c6d'),
  ('d97c06c6-4b6b-4430-8bfd-85de3c3c6184'),
  ('d9a67f35-99d1-4542-b3e5-3d2cc1a52705'),
  ('d9b868c0-1271-4a8b-afe5-3249d902133a'),
  ('db3b6cee-6342-40ad-ac5d-d4144a5b478a'),
  ('dcb82a16-80ca-436b-8e7a-05e9aa7006fa'),
  ('dd5cdc2f-5aca-4595-8e18-00ffbd2074d7'),
  ('dd9a689c-8aa1-46ab-93a8-cafa28440fcf'),
  ('dd9b3b14-f3b2-4537-b352-5aab49f79ec9'),
  ('de1a3ace-ced4-4e9a-893e-90f92aacfd91'),
  ('de5654ea-8693-47e4-a386-130631476e14'),
  ('de986af8-933d-48ac-8ea2-401cb8db406d'),
  ('def0c982-fa2f-4426-a4be-df15999ac8b5'),
  ('e0061b53-a58e-47d0-b281-c1a47609a0ae'),
  ('e02ac1ac-a376-49f0-a80d-951b72933f48'),
  ('e0edade8-3504-439a-ac50-c7f24d4569b6'),
  ('e109de91-3346-4dca-872c-6b53b485b813'),
  ('e3b70ae0-8b98-4ba3-8c8d-5263ddeafdcd'),
  ('e493cbd9-6fca-4408-8ccf-cba7b6b4a44b'),
  ('e4b77b91-261b-4e48-8027-efca2d4cd17c'),
  ('e5452d92-9569-4ad0-8d9b-f6e479c95111'),
  ('e6424225-a8f4-4202-ab30-a7a027e90ee9'),
  ('e906ce49-2365-43e7-b0bb-f9a1b4d2769b'),
  ('e9cd3704-9dbc-4f9e-b8fb-8a6766cf5769'),
  ('ea1bf79e-3bc4-4aa9-b069-cef61a7d7b76'),
  ('ea66ebb1-f95e-4457-a930-4fdffeda35a7'),
  ('eaa3c227-9121-4fc9-b030-4bb7cdc1ee2f'),
  ('ecaf8683-feef-4a13-b238-9f3b1a979833'),
  ('ecc5532e-1905-4402-b36d-3ab82cb178cf'),
  ('ecdd8ef1-eb8d-4ea7-a6fb-8e69ee0378e9'),
  ('ed2a88e4-031b-4135-b45d-8bce89f996e3'),
  ('ed647ef1-15d5-4cd2-a9e5-c93674e0c746'),
  ('ee8bcd9b-5fac-4024-8372-a57f813f8a49'),
  ('f1b46126-193c-4103-908a-0c559fbf4348'),
  ('f1d7beba-3b4b-47d7-8d76-4556ad691948'),
  ('f2fd7727-5d13-49f3-a231-a6b7dbcf5cff'),
  ('f4066b59-b9d4-4a26-851b-089165676717'),
  ('f47c798f-c6dd-4e0f-a131-7155b263616a'),
  ('f4fd6b60-20bb-43d0-ac37-d2e8ff512358'),
  ('f6845514-6d70-4f4a-ba78-3b3cdd7d274b'),
  ('f6bd69e3-3923-47a4-b0fc-3c6308695ea2'),
  ('f6c0e44c-5b1c-4ac4-b2b0-9e6cff32997f'),
  ('f9d216ec-915f-4754-8c62-4874b6663984'),
  ('f9fb54fc-27fa-4c5c-9741-cd21e0584f4c'),
  ('fe984cd2-cfe4-4bd1-aed3-c86bf9e82f38');

CREATE TEMP TABLE ca0604_to_tyler (id uuid PRIMARY KEY) ON COMMIT DROP;
INSERT INTO ca0604_to_tyler (id) VALUES
  ('12f7b907-a78f-41aa-90b2-4c13ac2a7b6e'),
  ('14aec0a0-82df-4fd7-a78b-6cde858a3447'),
  ('1939fb11-be85-4d99-acd8-ec5433596a9c'),
  ('8b470d73-75fb-4daf-b7e4-52373b9b3168');
-- the 4 are, in order: ocd-vote/bd9dc362-98e1-483b-84b5-097f81fc7d18, ocd-vote/e595503c-d4ea-4b95-8db1-28463e46da43, ocd-vote/5d19b677-eeca-4e5e-949a-8156fb6e750a, ocd-vote/0fa67484-6b53-4b21-81d1-904885dd8164

DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM ca0604_to_blake;
  IF v_n <> 309 THEN RAISE EXCEPTION 'CA_0604 pre-check: expected 309 listed ids to Blake, found %', v_n; END IF;
  SELECT count(*) INTO v_n FROM ca0604_to_tyler;
  IF v_n <> 4 THEN RAISE EXCEPTION 'CA_0604 pre-check: expected 4 listed ids to Tyler, found %', v_n; END IF;
  -- Every listed row: in the session, Open States, a Johnson's, and on a roll call of the chamber it moves into.
  SELECT count(*) INTO v_n FROM essentials.legislative_votes v JOIN ca0604_to_blake m ON m.id = v.id
   WHERE v.session_id = 'eb34301e-ca18-4a02-bf47-8180bdf4a8bf' AND v.source = 'openstates'
     AND v.politician_id IN ('162def26-1875-44f6-8f46-1ac8128ead01', '8c12dbdc-8afa-409a-8681-928c2e23e93e')
     AND coalesce(v.yea_count, 0) + coalesce(v.nay_count, 0) > 50;
  IF v_n <> 309 THEN RAISE EXCEPTION 'CA_0604 pre-check: expected 309 listed House rows (Open States, yea+nay > 50), found %', v_n; END IF;
  SELECT count(*) INTO v_n FROM essentials.legislative_votes v JOIN ca0604_to_tyler m ON m.id = v.id
   WHERE v.session_id = 'eb34301e-ca18-4a02-bf47-8180bdf4a8bf' AND v.source = 'openstates'
     AND v.politician_id IN ('162def26-1875-44f6-8f46-1ac8128ead01', '8c12dbdc-8afa-409a-8681-928c2e23e93e')
     AND coalesce(v.yea_count, 0) + coalesce(v.nay_count, 0) <= 50;
  IF v_n <> 4 THEN RAISE EXCEPTION 'CA_0604 pre-check: expected 4 listed Senate rows (Open States, yea+nay <= 50), found %', v_n; END IF;
  -- The move must not collide with the unique key (politician, bill, session, external_vote_id).
  SELECT count(*) INTO v_n FROM essentials.legislative_votes v JOIN ca0604_to_blake m ON m.id = v.id
    JOIN essentials.legislative_votes c ON c.politician_id = '8c12dbdc-8afa-409a-8681-928c2e23e93e' AND c.bill_id = v.bill_id
     AND c.session_id = v.session_id AND c.external_vote_id = v.external_vote_id AND c.id <> v.id;
  IF v_n <> 0 THEN RAISE EXCEPTION 'CA_0604 pre-check: % listed rows would collide with a vote Blake Johnson already holds', v_n; END IF;
  SELECT count(*) INTO v_n FROM essentials.legislative_votes v JOIN ca0604_to_tyler m ON m.id = v.id
    JOIN essentials.legislative_votes c ON c.politician_id = '162def26-1875-44f6-8f46-1ac8128ead01' AND c.bill_id = v.bill_id
     AND c.session_id = v.session_id AND c.external_vote_id = v.external_vote_id AND c.id <> v.id;
  IF v_n <> 0 THEN RAISE EXCEPTION 'CA_0604 pre-check: % listed rows would collide with a vote Tyler Johnson already holds', v_n; END IF;
END $$;

UPDATE essentials.legislative_votes v
   SET politician_id = '8c12dbdc-8afa-409a-8681-928c2e23e93e'
  FROM ca0604_to_blake m
 WHERE v.id = m.id
   AND v.politician_id = '162def26-1875-44f6-8f46-1ac8128ead01'
   AND v.session_id = 'eb34301e-ca18-4a02-bf47-8180bdf4a8bf'
   AND v.source = 'openstates';

UPDATE essentials.legislative_votes v
   SET politician_id = '162def26-1875-44f6-8f46-1ac8128ead01'
  FROM ca0604_to_tyler m
 WHERE v.id = m.id
   AND v.politician_id = '8c12dbdc-8afa-409a-8681-928c2e23e93e'
   AND v.session_id = 'eb34301e-ca18-4a02-bf47-8180bdf4a8bf'
   AND v.source = 'openstates';

DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM essentials.legislative_votes v JOIN ca0604_to_blake m ON m.id = v.id
   WHERE v.politician_id = '8c12dbdc-8afa-409a-8681-928c2e23e93e';
  IF v_n <> 309 THEN RAISE EXCEPTION 'CA_0604 gate: expected the 309 listed rows to be Blake Johnson''s, found %', v_n; END IF;
  SELECT count(*) INTO v_n FROM essentials.legislative_votes v JOIN ca0604_to_tyler m ON m.id = v.id
   WHERE v.politician_id = '162def26-1875-44f6-8f46-1ac8128ead01';
  IF v_n <> 4 THEN RAISE EXCEPTION 'CA_0604 gate: expected the 4 listed rows to be Tyler Johnson''s, found %', v_n; END IF;

  SELECT count(*) INTO v_n FROM essentials.legislative_votes
   WHERE politician_id = '162def26-1875-44f6-8f46-1ac8128ead01' AND session_id = 'eb34301e-ca18-4a02-bf47-8180bdf4a8bf'
     AND coalesce(yea_count, 0) + coalesce(nay_count, 0) > 50;
  IF v_n <> 0 THEN RAISE EXCEPTION 'CA_0604 gate: Tyler Johnson still holds % House votes in IN 2024', v_n; END IF;
  SELECT count(*) INTO v_n FROM essentials.legislative_votes
   WHERE politician_id = '8c12dbdc-8afa-409a-8681-928c2e23e93e' AND session_id = 'eb34301e-ca18-4a02-bf47-8180bdf4a8bf'
     AND coalesce(yea_count, 0) + coalesce(nay_count, 0) <= 50;
  IF v_n <> 0 THEN RAISE EXCEPTION 'CA_0604 gate: Blake Johnson still holds % Senate votes in IN 2024', v_n; END IF;

  SELECT count(*) INTO v_n FROM essentials.legislative_votes WHERE politician_id = '162def26-1875-44f6-8f46-1ac8128ead01' AND session_id = 'eb34301e-ca18-4a02-bf47-8180bdf4a8bf';
  IF v_n <> 311 THEN RAISE EXCEPTION 'CA_0604 gate: expected Tyler Johnson 307 Senate + 4 = 311 votes in IN 2024, found %', v_n; END IF;
  SELECT count(*) INTO v_n FROM essentials.legislative_votes WHERE politician_id = '8c12dbdc-8afa-409a-8681-928c2e23e93e' AND session_id = 'eb34301e-ca18-4a02-bf47-8180bdf4a8bf';
  IF v_n <> 319 THEN RAISE EXCEPTION 'CA_0604 gate: expected Blake Johnson 10 House + 309 = 319 votes in IN 2024, found %', v_n; END IF;
END $$;

COMMIT;
