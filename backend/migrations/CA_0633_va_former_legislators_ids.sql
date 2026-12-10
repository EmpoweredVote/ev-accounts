-- CA_0633_va_former_legislators_ids.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08 (bill-history 4.x VA, p4 run W6).
--
-- =============================================================================
-- CA_0633: manual Open States person ids for 7 former Virginia legislators who now hold offices we track
-- =============================================================================
-- WHY: "a record follows the official" (ADR 0010 § 5, amendment 2026-12-05). The VA backfill (Open States 2017-2024 and
-- specials, bill-history 4.x VA) skips former members we do not hold. Each of these holds an office we track, and that office's
-- own page states the legislative service. Never by name alone: each row names the page read (read 2026-12-08; copies with
-- sha256 in .planning/research/bill-history/4-va/pages/).
--
--   Ghazala Hashmi (9e3f9d94, Lieutenant Governor) <- ocd-person/2ae6c10e-e6d0-4033-927f-0b067b2ba0fc (Senate 10 2020-2024, 15 2024-2026). https://www.ltgov.virginia.gov/about/about-the-lt-gov/: "Prior to taking office as Lieutenant Governor, Hashmi served in the Virginia State Senate representing the 15th District". 10,300 votes, 364 sponsorships (dry run).
--   John McGuire (e603fa67, U.S. Representative VA-5) <- ocd-person/0dd787e8-c62a-46a9-aa0e-915f574e75d2 (House 56 2018-2024, Senate 10 2024-2025). https://mcguire.house.gov/about: "In 2018, John was elected to the Virginia House of Delegates ... Six years later, John was elected to the Virginia State Senate". 8,259 votes, 335 sponsorships (dry run).
--   Suhas Subramanyam (98b05c70, U.S. Representative VA-10) <- ocd-person/d2a28b1a-6991-4b0b-b582-0414025b7389 (House 87 2020-2024, Senate 32 2024-2025). https://subramanyam.house.gov/about: "In the Virginia House of Delegates (2019-2023) and the Virginia State Senate (2023-2024)". 6,996 votes, 405 sponsorships (dry run).
--   Jennifer A. Kiggans (512f27a4, U.S. Representative VA-2) <- ocd-person/0aea6a95-df57-407e-a70d-b809a24401a2 (Senate 7 to 2023). https://kiggans.house.gov/about: "Before her election to Congress, Jen served three terms in the Virginia State Senate". 5,592 votes, 127 sponsorships (dry run).
--   Benjamin L. Cline (e4deeac3, U.S. Representative VA-6) <- ocd-person/68256a03-ac6c-48a7-8184-bdc136ab038a (House 24 to 2018). https://cline.house.gov/about: "He previously served as a Member of the Virginia House of Delegates, representing the 24th District from 2002-2018". 2,828 votes, 140 sponsorships (dry run).
--   Jerrauld C. "Jay" Jones (eef42ac4, Attorney General) <- ocd-person/7ef2fdd9-b55d-4ab4-83ea-17c47c2e5227 (House 89 to 2021). https://www.oag.state.va.us/our-office/about-the-attorney-general: "As a member of the House of Delegates, Jay protected abortion rights, expanded Medicaid, and gave teachers annual pay raises". 1,226 votes, 233 sponsorships (dry run).
--   Jennifer L McClellan (3e7c0e88, U.S. Representative VA-4) <- ocd-person/f15c1fad-543e-408a-b899-eed2fb883010 (House 71 2010-2017, Senate 9 to 2023). https://mcclellan.house.gov/about: "She was first elected to the Virginia House of Delegates in 2005 and served in that post until she was elected to the Virginia State Senate in 2017". 0 votes, 949 sponsorships (dry run).
--   Not linked: S. Chris Jones and T. Scott Garrett (no tracked office; namesakes of Jay Jones and Bobby Scott).
--   None of the seven holds an Open States id today, and none of the ids is held by anyone (read 2026-12-08).
--
-- WHAT THIS DOES: inserts 7 rows (id_type 'openstates', match_method 'manual'). Overwrites nothing (OLD VALUES: none).
--   Idempotent: a re-run inserts 0 and the gate passes.
-- GATE: PRE — each politician exists with the expected name; each id is held by no one (or by this file on a re-run).
--   POST — the 7 rows present, 'manual', tagged; exactly 7 map rows carry the tag.
--
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0633_va_former_legislators_ids.sql
-- =============================================================================

BEGIN;

DO $$
DECLARE v_name text; v_bad text;
BEGIN
  SELECT full_name INTO v_name FROM essentials.politicians WHERE id = '9e3f9d94-ec56-4d9e-811f-8b4672494362';
  IF v_name IS NULL OR v_name NOT LIKE '%Hashmi%' THEN RAISE EXCEPTION 'CA_0633 PRE: politician 9e3f9d94 is %, expected Hashmi', coalesce(v_name, 'missing'); END IF;
  SELECT full_name INTO v_name FROM essentials.politicians WHERE id = 'e603fa67-7992-409e-a1e2-1385c32dc217';
  IF v_name IS NULL OR v_name NOT LIKE '%McGuire%' THEN RAISE EXCEPTION 'CA_0633 PRE: politician e603fa67 is %, expected McGuire', coalesce(v_name, 'missing'); END IF;
  SELECT full_name INTO v_name FROM essentials.politicians WHERE id = '98b05c70-2a30-48ea-81f3-b3216ffb0ca0';
  IF v_name IS NULL OR v_name NOT LIKE '%Subramanyam%' THEN RAISE EXCEPTION 'CA_0633 PRE: politician 98b05c70 is %, expected Subramanyam', coalesce(v_name, 'missing'); END IF;
  SELECT full_name INTO v_name FROM essentials.politicians WHERE id = '512f27a4-e24f-4f62-a288-18b1e37db463';
  IF v_name IS NULL OR v_name NOT LIKE '%Kiggans%' THEN RAISE EXCEPTION 'CA_0633 PRE: politician 512f27a4 is %, expected Kiggans', coalesce(v_name, 'missing'); END IF;
  SELECT full_name INTO v_name FROM essentials.politicians WHERE id = 'e4deeac3-b172-473d-9696-a07d874f4795';
  IF v_name IS NULL OR v_name NOT LIKE '%Cline%' THEN RAISE EXCEPTION 'CA_0633 PRE: politician e4deeac3 is %, expected Cline', coalesce(v_name, 'missing'); END IF;
  SELECT full_name INTO v_name FROM essentials.politicians WHERE id = 'eef42ac4-5573-47c7-8b41-f2f1e0769aec';
  IF v_name IS NULL OR v_name NOT LIKE '%Jones%' THEN RAISE EXCEPTION 'CA_0633 PRE: politician eef42ac4 is %, expected Jones', coalesce(v_name, 'missing'); END IF;
  SELECT full_name INTO v_name FROM essentials.politicians WHERE id = '3e7c0e88-5e35-4d71-8022-98731af6461b';
  IF v_name IS NULL OR v_name NOT LIKE '%McClellan%' THEN RAISE EXCEPTION 'CA_0633 PRE: politician 3e7c0e88 is %, expected McClellan', coalesce(v_name, 'missing'); END IF;

  SELECT string_agg(m.id_value || ' -> ' || m.politician_id || ' (' || m.match_method || ')', '; ') INTO v_bad
    FROM essentials.legislative_politician_id_map m
   WHERE m.id_type = 'openstates' AND m.id_value IN ('ocd-person/2ae6c10e-e6d0-4033-927f-0b067b2ba0fc', 'ocd-person/0dd787e8-c62a-46a9-aa0e-915f574e75d2', 'ocd-person/d2a28b1a-6991-4b0b-b582-0414025b7389', 'ocd-person/0aea6a95-df57-407e-a70d-b809a24401a2', 'ocd-person/68256a03-ac6c-48a7-8184-bdc136ab038a', 'ocd-person/7ef2fdd9-b55d-4ab4-83ea-17c47c2e5227', 'ocd-person/f15c1fad-543e-408a-b899-eed2fb883010')
     AND NOT (m.match_method = 'manual' AND m.source LIKE '%(CA_0633)');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0633 PRE: id already held: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (politician_id, id_type, id_value, match_method, source, verified_at)
VALUES
  ('9e3f9d94-ec56-4d9e-811f-8b4672494362', 'openstates', 'ocd-person/2ae6c10e-e6d0-4033-927f-0b067b2ba0fc', 'manual',
   'manual: VA Open States record "Ghazala Hashmi" (Senate 10 2020-2024, 15 2024-2026) checked 2026-12-08 against https://www.ltgov.virginia.gov/about/about-the-lt-gov/ ("Prior to taking office as Lieutenant Governor, Hashmi served in the Virginia State Senate representing the 15th District"); bill-history 4.x VA (CA_0633)',
   now()),
  ('e603fa67-7992-409e-a1e2-1385c32dc217', 'openstates', 'ocd-person/0dd787e8-c62a-46a9-aa0e-915f574e75d2', 'manual',
   'manual: VA Open States record "John McGuire" (House 56 2018-2024, Senate 10 2024-2025) checked 2026-12-08 against https://mcguire.house.gov/about ("In 2018, John was elected to the Virginia House of Delegates ... Six years later, John was elected to the Virginia State Senate"); bill-history 4.x VA (CA_0633)',
   now()),
  ('98b05c70-2a30-48ea-81f3-b3216ffb0ca0', 'openstates', 'ocd-person/d2a28b1a-6991-4b0b-b582-0414025b7389', 'manual',
   'manual: VA Open States record "Suhas Subramanyam" (House 87 2020-2024, Senate 32 2024-2025) checked 2026-12-08 against https://subramanyam.house.gov/about ("In the Virginia House of Delegates (2019-2023) and the Virginia State Senate (2023-2024)"); bill-history 4.x VA (CA_0633)',
   now()),
  ('512f27a4-e24f-4f62-a288-18b1e37db463', 'openstates', 'ocd-person/0aea6a95-df57-407e-a70d-b809a24401a2', 'manual',
   'manual: VA Open States record "Jennifer A. Kiggans" (Senate 7 to 2023) checked 2026-12-08 against https://kiggans.house.gov/about ("Before her election to Congress, Jen served three terms in the Virginia State Senate"); bill-history 4.x VA (CA_0633)',
   now()),
  ('e4deeac3-b172-473d-9696-a07d874f4795', 'openstates', 'ocd-person/68256a03-ac6c-48a7-8184-bdc136ab038a', 'manual',
   'manual: VA Open States record "Benjamin L. Cline" (House 24 to 2018) checked 2026-12-08 against https://cline.house.gov/about ("He previously served as a Member of the Virginia House of Delegates, representing the 24th District from 2002-2018"); bill-history 4.x VA (CA_0633)',
   now()),
  ('eef42ac4-5573-47c7-8b41-f2f1e0769aec', 'openstates', 'ocd-person/7ef2fdd9-b55d-4ab4-83ea-17c47c2e5227', 'manual',
   'manual: VA Open States record "Jerrauld C. "Jay" Jones" (House 89 to 2021) checked 2026-12-08 against https://www.oag.state.va.us/our-office/about-the-attorney-general ("As a member of the House of Delegates, Jay protected abortion rights, expanded Medicaid, and gave teachers annual pay raises"); bill-history 4.x VA (CA_0633)',
   now()),
  ('3e7c0e88-5e35-4d71-8022-98731af6461b', 'openstates', 'ocd-person/f15c1fad-543e-408a-b899-eed2fb883010', 'manual',
   'manual: VA Open States record "Jennifer L McClellan" (House 71 2010-2017, Senate 9 to 2023) checked 2026-12-08 against https://mcclellan.house.gov/about ("She was first elected to the Virginia House of Delegates in 2005 and served in that post until she was elected to the Virginia State Senate in 2017"); bill-history 4.x VA (CA_0633)',
   now())
ON CONFLICT (id_type, id_value) DO NOTHING;

DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map
   WHERE id_type = 'openstates' AND match_method = 'manual' AND source LIKE '%(CA_0633)'
     AND ((politician_id = '9e3f9d94-ec56-4d9e-811f-8b4672494362' AND id_value = 'ocd-person/2ae6c10e-e6d0-4033-927f-0b067b2ba0fc')
       OR (politician_id = 'e603fa67-7992-409e-a1e2-1385c32dc217' AND id_value = 'ocd-person/0dd787e8-c62a-46a9-aa0e-915f574e75d2')
       OR (politician_id = '98b05c70-2a30-48ea-81f3-b3216ffb0ca0' AND id_value = 'ocd-person/d2a28b1a-6991-4b0b-b582-0414025b7389')
       OR (politician_id = '512f27a4-e24f-4f62-a288-18b1e37db463' AND id_value = 'ocd-person/0aea6a95-df57-407e-a70d-b809a24401a2')
       OR (politician_id = 'e4deeac3-b172-473d-9696-a07d874f4795' AND id_value = 'ocd-person/68256a03-ac6c-48a7-8184-bdc136ab038a')
       OR (politician_id = 'eef42ac4-5573-47c7-8b41-f2f1e0769aec' AND id_value = 'ocd-person/7ef2fdd9-b55d-4ab4-83ea-17c47c2e5227')
       OR (politician_id = '3e7c0e88-5e35-4d71-8022-98731af6461b' AND id_value = 'ocd-person/f15c1fad-543e-408a-b899-eed2fb883010'));
  IF v_n <> 7 THEN RAISE EXCEPTION 'CA_0633 POST: % of 7 rows present', v_n; END IF;
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map WHERE source LIKE '%(CA_0633)';
  IF v_n <> 7 THEN RAISE EXCEPTION 'CA_0633 POST: % map rows carry the CA_0633 tag, expected 7', v_n; END IF;
  RAISE NOTICE 'CA_0633 OK: 7 former VA legislators hold their Open States ids (manual)';
END $$;

COMMIT;
