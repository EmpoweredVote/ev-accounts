-- CA_0686_az_bravo_delete_house_not_voting_after_senate_move.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-09 (bill-history follow-ups run 2,
-- worker B3).
-- APPLIED to prod 2026-12-09 (apply-migration-file.mjs; DELETE=129) under Chris's decision 6 (follow-ups run 2).
--
-- =============================================================================
-- CA_0686: AZ 2023 (Open States 56th-1st-regular) — delete Flavio Bravo's 129 House "not voting" rows dated after he moved
-- to the Senate on 2023-05-08
-- =============================================================================
-- WHY: Chris's decision 6 (bill-history follow-ups run 2, 2026-12-09): "hide" — delete his 129 House "not voting" rows dated
-- after 2023-05-08, with a rollback. Flavio Bravo (politician 4046a3d6) left the House for the Senate on 2023-05-08. The House
-- roll calls in the Open States dump still list him on 129 House roll calls of 2023-05-09..2023-05-15, all "not voting"; he
-- could not vote there. On a member page they read as 129 missed votes. Task file:
-- .planning/todos/2026-12-08-bill-history-4x-az-followups.md item 5.
-- SCOPE (read 2026-12-09 from production, session 6baa65f4 = 2023 Arizona Regular Session): his Open States rows dated after
-- 2023-05-08 are 249: 129 on House roll calls (all not_voting) and 120 on Senate roll calls (70 yea, 50 nay, kept). Chamber
-- read from each roll call's organization in the Open States 2026-11 AZ extract (voteevent.organization_id = House
-- ocd-organization/b00585a8…). Control: one Senate id relabelled as a House id shows as a House yea (watched failing first).
-- His LegiScan rows (2023 Senate and 2024–2026) are untouched.
--
-- OLD VALUES / ROLLBACK: every row deleted here is saved whole (row_to_json, read 2026-12-09 before apply) in
-- .planning/research/bill-history/followups/az/ca0686-rollback.jsonl (129 lines, sha256 73b8535bb36f7df8d775f9cdaebb1988…).
-- Restore: INSERT INTO essentials.legislative_votes SELECT * FROM json_populate_recordset(NULL::essentials.legislative_votes, <rows>).
-- No row has roll_call_id or confirmed_from set.
-- ⚠ A future openstates-import --apply of AZ 56th-1st-regular would write these rows back (the dump still lists them).
--
-- GATES: PRE — the 129 listed roll calls hold exactly one row each for him in the session, all source 'openstates', position
-- 'not_voting', dated after 2023-05-08, none with roll_call_id or confirmed_from (or 0 rows: a re-run). POST — none remains,
-- and his 120 Senate rows after 2023-05-08 are still there.
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0686_az_bravo_delete_house_not_voting_after_senate_move.sql
-- =============================================================================

BEGIN;

CREATE TEMP TABLE ca0686_rc (external_vote_id text PRIMARY KEY) ON COMMIT DROP;
INSERT INTO ca0686_rc VALUES
  ('ocd-vote/03e9c8d0-46d9-49a2-840d-2fd64525975e'), ('ocd-vote/059f7efe-5cef-41e6-a98d-e1923657d86a'), ('ocd-vote/05bae439-da92-4e6a-8c94-85009b127263'),
  ('ocd-vote/060c1add-5677-4fe2-b3c9-8614ee631c76'), ('ocd-vote/0c3eee71-4a29-4035-9cd6-9d9de5e23353'), ('ocd-vote/0ff8878f-72dc-4623-b63e-960b2e96853f'),
  ('ocd-vote/110c3620-0251-492d-9d91-5a9cf4a0a529'), ('ocd-vote/11625807-9503-4f98-bdfc-c6ae1e68d4b1'), ('ocd-vote/13fd5d81-3d37-463c-8633-c6f53f676ab5'),
  ('ocd-vote/153107ca-85b1-4f99-86ea-aaa840ffb9f9'), ('ocd-vote/1797fec8-f20a-4f9b-883e-6cc310e033bf'), ('ocd-vote/18a05adf-f123-4a6f-b8c2-4f12f57f233c'),
  ('ocd-vote/1aeda573-2049-49aa-886a-e3418fee8f53'), ('ocd-vote/1ebecc55-7416-4306-acea-46f2ca69b15f'), ('ocd-vote/1f1fdc58-3e07-4357-812d-e44d6af741fe'),
  ('ocd-vote/1f2fd3d9-60fd-4149-817b-1caf3475cbbd'), ('ocd-vote/2361d3c9-df45-4811-b8af-894f17bf4f51'), ('ocd-vote/23a86077-ec10-47f7-9659-87cc9ae11d03'),
  ('ocd-vote/24681b66-4976-4361-a220-0f0185226865'), ('ocd-vote/26ee728a-4669-42f8-903b-5f22a7477ed3'), ('ocd-vote/27eecd90-2cdc-42f4-8bcd-eb753ffedbd3'),
  ('ocd-vote/2b0ca157-f649-4230-9750-63ea2513cd34'), ('ocd-vote/2c70277f-9559-4ed7-bc3a-bb30d7439943'), ('ocd-vote/2e33059d-0564-407a-837c-318802decd98'),
  ('ocd-vote/2e818005-ffec-4361-af2b-c81964a470be'), ('ocd-vote/320c27b6-62f2-4d77-b7c5-a68644a037e8'), ('ocd-vote/346d36b8-1161-4b3c-8b0c-f3eee19d8bb3'),
  ('ocd-vote/39da9f21-0ffb-42e0-9362-ad380e67fd7f'), ('ocd-vote/3e23bc8f-dc2d-4d81-a0c9-0645410b20fc'), ('ocd-vote/3ecf996b-7e01-49b1-8cd2-ea39cbc43060'),
  ('ocd-vote/3f20a221-1373-4888-841c-bf3a4c6ff438'), ('ocd-vote/3f6b7a3f-ba74-439a-a813-ad4195f48be9'), ('ocd-vote/41b43c4c-d21e-4473-b22f-db355db90fce'),
  ('ocd-vote/43dbba23-11ee-4164-b30c-83b5af60c39c'), ('ocd-vote/4600c77c-5eb2-4d1e-a742-d5471a102871'), ('ocd-vote/467b377d-5fce-4030-8f78-0362b3f70809'),
  ('ocd-vote/47ff0086-7a36-4dbf-a354-ffff6be86d38'), ('ocd-vote/49f8efd0-96ce-4712-833b-3796248d2ad7'), ('ocd-vote/4cb34dae-8231-426d-b4da-b6087a455a9c'),
  ('ocd-vote/4d5f56ce-5ce9-4ba3-8bc6-fa0aafa267bc'), ('ocd-vote/4fe48e62-ab62-4cdb-9b9b-9f396c4481d0'), ('ocd-vote/51dd9dfa-4f17-40d0-87fc-f7402e040cb3'),
  ('ocd-vote/52d81ac4-59b7-4f22-9dfe-ac01d0cf72b9'), ('ocd-vote/53aca60c-7d0e-4cee-bb47-cc8af24cb69f'), ('ocd-vote/544e3059-fb7b-4e49-ae7e-c4e744fbdef8'),
  ('ocd-vote/55c1ea32-b635-46b5-99d5-05a18682e931'), ('ocd-vote/56af34ff-1a8f-4e9e-b2df-1e7c0eb841b2'), ('ocd-vote/57ea3938-40bc-447c-aa8a-a46a17931354'),
  ('ocd-vote/58e39e31-5578-4adc-8485-36e762441bd5'), ('ocd-vote/597dedf0-45a8-4c97-a92c-483712b70f76'), ('ocd-vote/5bdca95c-d262-4a23-b5bd-a99a7cfc67b2'),
  ('ocd-vote/5e73479d-3807-4ed5-bd88-51c9c20647b7'), ('ocd-vote/5edd5992-5db1-401a-82cc-90f88c283516'), ('ocd-vote/5f74378a-7878-4384-8510-baf5cba4bab7'),
  ('ocd-vote/6175200f-a94c-48c6-8044-864eeb753a72'), ('ocd-vote/659b3ef7-af08-45d6-a8c5-ef047b90ba00'), ('ocd-vote/65a52faf-bb7b-4f06-b059-346f0090704f'),
  ('ocd-vote/69c31668-5674-4598-ac97-0619dfe7a7dc'), ('ocd-vote/6ca58529-ad6d-456b-abbf-505e0f4f552a'), ('ocd-vote/6d3b6383-a305-4806-a14b-a2459366718c'),
  ('ocd-vote/6e04a805-6560-45fa-ba3b-172ec25c9a40'), ('ocd-vote/6e710092-e2d3-4adb-be67-fb293b9b0f0c'), ('ocd-vote/6f542533-06cd-4d17-b97b-e743f3f86d40'),
  ('ocd-vote/7202d671-e91c-415c-bb02-1799b3a11337'), ('ocd-vote/73da7844-5320-403e-a607-13cb2737114b'), ('ocd-vote/77b388a8-7cba-4588-a17f-391b939e9799'),
  ('ocd-vote/78e9258a-6c5b-48dd-9bf2-d6ef63fd1231'), ('ocd-vote/796d1e5a-d728-4442-bf6c-f0388cfdc74d'), ('ocd-vote/79de4fc7-c479-495a-91f9-bd9be2ee7c4a'),
  ('ocd-vote/7ec4f66f-34be-4d4c-9f7b-ec3161abeb4e'), ('ocd-vote/821f2c5b-8fa0-4861-a653-2795b69f631f'), ('ocd-vote/838e1dc1-a90e-4c3d-95e3-e0664ed84bcb'),
  ('ocd-vote/856dc988-d695-400f-9c3d-9ae01e5f4420'), ('ocd-vote/867acc8f-8766-46c3-bcc2-1508ada96d05'), ('ocd-vote/89956fba-5ea6-4181-abce-252ad9487402'),
  ('ocd-vote/8d5f118e-9f61-4b84-bade-632cea25d1be'), ('ocd-vote/8f5e5ef0-3c91-45b2-b506-a2da2a57ecfa'), ('ocd-vote/90902171-a6db-4a01-a457-6352bdc3c240'),
  ('ocd-vote/90e3ed72-06cb-4d23-ba90-5c1df5f5117d'), ('ocd-vote/93310b22-4f98-459d-882d-d878d35599d3'), ('ocd-vote/940f93f1-81b0-41a2-a955-3de1bce15667'),
  ('ocd-vote/96b13f5d-fcac-4420-95f6-4b2b676c3edd'), ('ocd-vote/994ba370-92b6-4c4d-b780-8295bbc3d44b'), ('ocd-vote/9b1fca43-890e-41f6-97fc-477f174d6d39'),
  ('ocd-vote/9c1ed6d6-4c89-4b5f-909a-9e569f97e018'), ('ocd-vote/9ed64ba1-d1c8-4ba6-b55e-6ad385a24765'), ('ocd-vote/a0440055-0f75-4a44-9ac2-117573c9b060'),
  ('ocd-vote/a31099dd-d3a8-4276-962a-f17503ce03b2'), ('ocd-vote/a3b617e6-e588-4ad7-bb6b-ea6b11a8081b'), ('ocd-vote/a4485eb8-6df2-41dc-b1b6-caa6990b66ea'),
  ('ocd-vote/a46dccc0-4ebb-4499-9794-b8fa48d89f7d'), ('ocd-vote/a492588e-50aa-466a-ac46-c09e5e2f524a'), ('ocd-vote/ac1a228a-35bb-438d-a842-c7250de73c2c'),
  ('ocd-vote/b11fec99-343d-451f-b906-ba0e8fea9b1d'), ('ocd-vote/b4273a6d-90d0-4bdc-bd27-d16caa6b0ac5'), ('ocd-vote/b469f577-9ab5-492e-bd16-b48894e74688'),
  ('ocd-vote/b4d85584-5108-43e1-a634-1020a7e47ef5'), ('ocd-vote/b520a2f4-f3f3-4b3d-ba72-e3ccf459165e'), ('ocd-vote/bc71c33a-bd03-456a-8a3f-43660ccf1355'),
  ('ocd-vote/bd6ddee6-34a7-437f-9dd4-8edf450c36d4'), ('ocd-vote/be6fb1d5-4c8c-438a-8dbd-12ccb093ea3b'), ('ocd-vote/beea676c-d1d1-4d96-b7d7-81a7387554c4'),
  ('ocd-vote/bf0ed4c2-b1d2-4d5e-bb54-b0913c014b9c'), ('ocd-vote/c0c6da37-526c-4bf5-a6d9-597d6e6a359a'), ('ocd-vote/c262c122-ed31-499f-b86d-69b580cedcc7'),
  ('ocd-vote/c2648d2f-bad0-4034-a74a-f718706e6bf0'), ('ocd-vote/c7309dc6-f1c8-431b-bfea-137ed7a0d8f1'), ('ocd-vote/ca216950-95c4-4d41-9782-59226ba96156'),
  ('ocd-vote/cd537171-da7c-48a2-9030-9a4a8bbcc4d5'), ('ocd-vote/cf4ec413-9c91-46bd-a94e-70878a2736de'), ('ocd-vote/cf7c654e-9ebb-4981-8073-b3c87e2bca9c'),
  ('ocd-vote/d1c4dedd-8abd-4f7f-954b-1dc9d810905e'), ('ocd-vote/d5bc1d52-bc09-4dfa-94d5-044e1ada984c'), ('ocd-vote/dd417aeb-32b7-4eee-be75-8271d6d7e599'),
  ('ocd-vote/dfa0e11e-a505-4665-b711-f0be1dc7559f'), ('ocd-vote/e197ba8f-396f-4a0f-94c9-8841cd494ed4'), ('ocd-vote/e1cc1555-db96-4a75-8332-d8225307159d'),
  ('ocd-vote/e1f61e24-5445-4b0a-8d32-c25ef885ff56'), ('ocd-vote/e2556efb-f1a3-4c3b-b3a1-ca79d98648f9'), ('ocd-vote/e39563b8-83d6-43f6-88f6-790450e4126e'),
  ('ocd-vote/e7cac2f5-7dc8-4716-a651-705a8e3002c2'), ('ocd-vote/ea26fdeb-0703-45c6-80d6-6e38addbf5b5'), ('ocd-vote/ec99504f-7980-44ed-b6f9-2997a721adf9'),
  ('ocd-vote/f2add4a9-e34e-40f2-b7db-143d6b01ad81'), ('ocd-vote/f40e21a0-7758-4b75-9e04-829532fbf9fd'), ('ocd-vote/f45b0261-5da9-4be4-aac1-2eabe901b0d5'),
  ('ocd-vote/f49fdde4-dd7f-470d-8f09-e3efcf278052'), ('ocd-vote/fa878f22-fa99-4f78-9713-9c3e0504f7c8'), ('ocd-vote/fc81618a-a23a-4ee9-9554-26788be6f099');

DO $$
DECLARE v_list int; v_ok int; v_bad int;
BEGIN
  SELECT count(*) INTO v_list FROM ca0686_rc;
  IF v_list <> 129 THEN RAISE EXCEPTION 'CA_0686 PRE: list holds % roll calls, expected 129', v_list; END IF;
  SELECT count(*) INTO v_ok FROM essentials.legislative_votes
   WHERE politician_id = '4046a3d6-87ba-41bb-afd8-422f017c851b' AND session_id = '6baa65f4-d2ae-4d2b-8928-3c1e4e4cfb34'
     AND external_vote_id IN (SELECT external_vote_id FROM ca0686_rc);
  SELECT count(*) INTO v_bad FROM essentials.legislative_votes
   WHERE politician_id = '4046a3d6-87ba-41bb-afd8-422f017c851b' AND session_id = '6baa65f4-d2ae-4d2b-8928-3c1e4e4cfb34'
     AND external_vote_id IN (SELECT external_vote_id FROM ca0686_rc)
     AND (source <> 'openstates' OR position <> 'not_voting' OR vote_date::date <= DATE '2023-05-08'
          OR roll_call_id IS NOT NULL OR confirmed_from IS NOT NULL);
  IF v_bad > 0 THEN RAISE EXCEPTION 'CA_0686 PRE: % rows on these roll calls are not his plain Open States not_voting rows', v_bad; END IF;
  IF v_ok NOT IN (0, 129) THEN RAISE EXCEPTION 'CA_0686 PRE: % of 129 rows found (expected 129, or 0 on a re-run)', v_ok; END IF;
END $$;

DO $$
DECLARE v_n int;
BEGIN
  WITH d AS (
    DELETE FROM essentials.legislative_votes
     WHERE politician_id = '4046a3d6-87ba-41bb-afd8-422f017c851b' AND session_id = '6baa65f4-d2ae-4d2b-8928-3c1e4e4cfb34'
       AND source = 'openstates' AND position = 'not_voting'
       AND external_vote_id IN (SELECT external_vote_id FROM ca0686_rc)
    RETURNING 1)
  SELECT count(*) INTO v_n FROM d;
  IF v_n NOT IN (0, 129) THEN RAISE EXCEPTION 'CA_0686: deleted % rows, expected 129 (or 0 on a re-run)', v_n; END IF;
  RAISE NOTICE 'CA_0686: deleted % rows', v_n;
END $$;

DO $$
DECLARE v_left int; v_senate int;
BEGIN
  SELECT count(*) FILTER (WHERE external_vote_id IN (SELECT external_vote_id FROM ca0686_rc)),
         count(*) FILTER (WHERE external_vote_id NOT IN (SELECT external_vote_id FROM ca0686_rc) AND source = 'openstates'
                            AND vote_date::date > DATE '2023-05-08')
    INTO v_left, v_senate
    FROM essentials.legislative_votes
   WHERE politician_id = '4046a3d6-87ba-41bb-afd8-422f017c851b' AND session_id = '6baa65f4-d2ae-4d2b-8928-3c1e4e4cfb34';
  IF v_left <> 0 THEN RAISE EXCEPTION 'CA_0686 POST: % rows remain on the 129 House roll calls', v_left; END IF;
  IF v_senate <> 120 THEN RAISE EXCEPTION 'CA_0686 POST: % of his Senate rows after 2023-05-08 remain, expected 120', v_senate; END IF;
  RAISE NOTICE 'CA_0686 OK: 129 House rows gone, 120 Senate rows kept';
END $$;

COMMIT;
