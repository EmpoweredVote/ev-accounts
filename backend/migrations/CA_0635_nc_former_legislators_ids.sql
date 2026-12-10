-- CA_0635_nc_former_legislators_ids.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08 (bill-history 4.x NC, p4 run W6).
--
-- =============================================================================
-- CA_0635: manual Open States person ids for 7 former North Carolina legislators who now hold offices we track
-- =============================================================================
-- WHY: "a record follows the official" (ADR 0010 § 5, amendment 2026-12-05). The NC backfill (Open States 2017-2022 and the 2018
-- extra sessions, bill-history 4.x NC) skips former members we do not hold. Each of these holds an office we track, and that
-- office's own page states the legislative service. Never by name alone: each row names the page read (read 2026-12-08; copies
-- with sha256 in .planning/research/bill-history/4-nc/pages/).
--
--   Rachel Hunt (f46a2bfc, Lieutenant Governor) <- ocd-person/4c3a1120-2dd5-4fbe-a084-e64894e57163 (House 103 to 2023, Senate 42 2023-2025). https://ltgov.nc.gov/about/about-rachel-hunt: "Her commitment to public service led her to seek elected office, where she served in the state legislature and worked to support the people and communities she represented in Charlotte". 1,129 votes, 315 sponsorships (dry run).
--   Jeff Jackson (8e0122c2, Attorney General) <- ocd-person/59ece42c-d325-427b-bd54-96b3625bc43d (Senate 37 to 2023). https://ncdoj.gov/about-ncdoj/the-attorney-general/: "In both the North Carolina General Assembly and the United States Congress, he worked to help all North Carolinians". 381 votes, 98 sponsorships (dry run).
--   Gregory F. Murphy, MD (6c2a7eee, U.S. Representative NC-3) <- ocd-person/cd20df05-7f56-40c0-b093-ff967fd34b4c (House 9 to 2019-09-10). https://murphy.house.gov/bio: "Murphy was recruited to serve in the North Carolina House of Representatives and did so from 2015 to 2019". 1,144 votes, 144 sponsorships (dry run).
--   Don Davis (f38f8dde, U.S. Representative NC-1) <- ocd-person/345af1e3-24c7-4384-a610-3f653103e1e3 (Senate 5 to 2023). https://dondavis.house.gov/about: "In 2008, Congressman Davis was elected to the North Carolina State Senate, serving 12 years". 381 votes, 0 sponsorships (dry run).
--   Chuck Edwards (f7763de5, U.S. Representative NC-11) <- ocd-person/14d1160f-6eff-433d-aa70-a4b48687f9ae (Senate 48 to 2023). https://edwards.house.gov/about: "Chuck previously served three terms in the North Carolina Senate beginning in 2016". 1,283 votes, 234 sponsorships (dry run).
--   Valerie P. Foushee (248c67f9, U.S. Representative NC-4) <- ocd-person/5a44b26c-8790-443f-91e8-cd76bdc23ceb (Senate 23 to 2023). https://foushee.house.gov/about: "In 2012, Valerie was elected to serve in the North Carolina General Assembly first as a State Representative for North Carolina's 50th District and then as a State Senator for North Carolina's 23rd District". 1,283 votes, 331 sponsorships (dry run).
--   Tim Moore (e27f0fc2, U.S. Representative NC-14) <- ocd-person/631d7157-ffae-4043-907b-f18fa9b978b0 (House 111 2003-2025). https://timmoore.house.gov/about: "He previously served as Speaker of the North Carolina House of Representatives for a decade". 510 votes, 22 sponsorships (dry run).
--   Rachel Hunt's 2019 House votes reach her through chamber-person-fixes.tsv (the dump ties House "Hunt" to Neal Hunt).
--   Not linked: Josh Stein (Governor; NC Senate before 2017, no vote in these sessions).
--   None of the seven holds an Open States id today, and none of the ids is held by anyone (read 2026-12-08).
--
-- WHAT THIS DOES: inserts 7 rows (id_type 'openstates', match_method 'manual'). Overwrites nothing (OLD VALUES: none).
--   Idempotent: a re-run inserts 0 and the gate passes.
-- GATE: PRE — each politician exists with the expected name; each id is held by no one (or by this file on a re-run).
--   POST — the 7 rows present, 'manual', tagged; exactly 7 map rows carry the tag.
--
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0635_nc_former_legislators_ids.sql
-- =============================================================================

BEGIN;

DO $$
DECLARE v_name text; v_bad text;
BEGIN
  SELECT full_name INTO v_name FROM essentials.politicians WHERE id = 'f46a2bfc-628f-4991-9522-e8b75889cc6f';
  IF v_name IS NULL OR v_name NOT LIKE '%Hunt%' THEN RAISE EXCEPTION 'CA_0635 PRE: politician f46a2bfc is %, expected Hunt', coalesce(v_name, 'missing'); END IF;
  SELECT full_name INTO v_name FROM essentials.politicians WHERE id = '8e0122c2-8bcb-4114-87e6-faa72d5d5125';
  IF v_name IS NULL OR v_name NOT LIKE '%Jackson%' THEN RAISE EXCEPTION 'CA_0635 PRE: politician 8e0122c2 is %, expected Jackson', coalesce(v_name, 'missing'); END IF;
  SELECT full_name INTO v_name FROM essentials.politicians WHERE id = '6c2a7eee-dd04-4844-801d-5acddc4facba';
  IF v_name IS NULL OR v_name NOT LIKE '%Murphy%' THEN RAISE EXCEPTION 'CA_0635 PRE: politician 6c2a7eee is %, expected Murphy', coalesce(v_name, 'missing'); END IF;
  SELECT full_name INTO v_name FROM essentials.politicians WHERE id = 'f38f8dde-2073-4a22-a577-2a96ea9c15c3';
  IF v_name IS NULL OR v_name NOT LIKE '%Davis%' THEN RAISE EXCEPTION 'CA_0635 PRE: politician f38f8dde is %, expected Davis', coalesce(v_name, 'missing'); END IF;
  SELECT full_name INTO v_name FROM essentials.politicians WHERE id = 'f7763de5-8cb1-439b-9176-2c16070c01df';
  IF v_name IS NULL OR v_name NOT LIKE '%Edwards%' THEN RAISE EXCEPTION 'CA_0635 PRE: politician f7763de5 is %, expected Edwards', coalesce(v_name, 'missing'); END IF;
  SELECT full_name INTO v_name FROM essentials.politicians WHERE id = '248c67f9-b8bf-4627-b358-a0f49b47abe7';
  IF v_name IS NULL OR v_name NOT LIKE '%Foushee%' THEN RAISE EXCEPTION 'CA_0635 PRE: politician 248c67f9 is %, expected Foushee', coalesce(v_name, 'missing'); END IF;
  SELECT full_name INTO v_name FROM essentials.politicians WHERE id = 'e27f0fc2-ef98-4592-ae87-f6320f2b847e';
  IF v_name IS NULL OR v_name NOT LIKE '%Moore%' THEN RAISE EXCEPTION 'CA_0635 PRE: politician e27f0fc2 is %, expected Moore', coalesce(v_name, 'missing'); END IF;

  SELECT string_agg(m.id_value || ' -> ' || m.politician_id || ' (' || m.match_method || ')', '; ') INTO v_bad
    FROM essentials.legislative_politician_id_map m
   WHERE m.id_type = 'openstates' AND m.id_value IN ('ocd-person/4c3a1120-2dd5-4fbe-a084-e64894e57163', 'ocd-person/59ece42c-d325-427b-bd54-96b3625bc43d', 'ocd-person/cd20df05-7f56-40c0-b093-ff967fd34b4c', 'ocd-person/345af1e3-24c7-4384-a610-3f653103e1e3', 'ocd-person/14d1160f-6eff-433d-aa70-a4b48687f9ae', 'ocd-person/5a44b26c-8790-443f-91e8-cd76bdc23ceb', 'ocd-person/631d7157-ffae-4043-907b-f18fa9b978b0')
     AND NOT (m.match_method = 'manual' AND m.source LIKE '%(CA_0635)');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0635 PRE: id already held: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (politician_id, id_type, id_value, match_method, source, verified_at)
VALUES
  ('f46a2bfc-628f-4991-9522-e8b75889cc6f', 'openstates', 'ocd-person/4c3a1120-2dd5-4fbe-a084-e64894e57163', 'manual',
   'manual: NC Open States record "Rachel Hunt" (House 103 to 2023, Senate 42 2023-2025) checked 2026-12-08 against https://ltgov.nc.gov/about/about-rachel-hunt ("Her commitment to public service led her to seek elected office, where she served in the state legislature and worked to support the people and communities she represented in Charlotte"); bill-history 4.x NC (CA_0635)',
   now()),
  ('8e0122c2-8bcb-4114-87e6-faa72d5d5125', 'openstates', 'ocd-person/59ece42c-d325-427b-bd54-96b3625bc43d', 'manual',
   'manual: NC Open States record "Jeff Jackson" (Senate 37 to 2023) checked 2026-12-08 against https://ncdoj.gov/about-ncdoj/the-attorney-general/ ("In both the North Carolina General Assembly and the United States Congress, he worked to help all North Carolinians"); bill-history 4.x NC (CA_0635)',
   now()),
  ('6c2a7eee-dd04-4844-801d-5acddc4facba', 'openstates', 'ocd-person/cd20df05-7f56-40c0-b093-ff967fd34b4c', 'manual',
   'manual: NC Open States record "Gregory F. Murphy, MD" (House 9 to 2019-09-10) checked 2026-12-08 against https://murphy.house.gov/bio ("Murphy was recruited to serve in the North Carolina House of Representatives and did so from 2015 to 2019"); bill-history 4.x NC (CA_0635)',
   now()),
  ('f38f8dde-2073-4a22-a577-2a96ea9c15c3', 'openstates', 'ocd-person/345af1e3-24c7-4384-a610-3f653103e1e3', 'manual',
   'manual: NC Open States record "Don Davis" (Senate 5 to 2023) checked 2026-12-08 against https://dondavis.house.gov/about ("In 2008, Congressman Davis was elected to the North Carolina State Senate, serving 12 years"); bill-history 4.x NC (CA_0635)',
   now()),
  ('f7763de5-8cb1-439b-9176-2c16070c01df', 'openstates', 'ocd-person/14d1160f-6eff-433d-aa70-a4b48687f9ae', 'manual',
   'manual: NC Open States record "Chuck Edwards" (Senate 48 to 2023) checked 2026-12-08 against https://edwards.house.gov/about ("Chuck previously served three terms in the North Carolina Senate beginning in 2016"); bill-history 4.x NC (CA_0635)',
   now()),
  ('248c67f9-b8bf-4627-b358-a0f49b47abe7', 'openstates', 'ocd-person/5a44b26c-8790-443f-91e8-cd76bdc23ceb', 'manual',
   'manual: NC Open States record "Valerie P. Foushee" (Senate 23 to 2023) checked 2026-12-08 against https://foushee.house.gov/about ("In 2012, Valerie was elected to serve in the North Carolina General Assembly first as a State Representative for North Carolina''s 50th District and then as a State Senator for North Carolina''s 23rd District"); bill-history 4.x NC (CA_0635)',
   now()),
  ('e27f0fc2-ef98-4592-ae87-f6320f2b847e', 'openstates', 'ocd-person/631d7157-ffae-4043-907b-f18fa9b978b0', 'manual',
   'manual: NC Open States record "Tim Moore" (House 111 2003-2025) checked 2026-12-08 against https://timmoore.house.gov/about ("He previously served as Speaker of the North Carolina House of Representatives for a decade"); bill-history 4.x NC (CA_0635)',
   now())
ON CONFLICT (id_type, id_value) DO NOTHING;

DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map
   WHERE id_type = 'openstates' AND match_method = 'manual' AND source LIKE '%(CA_0635)'
     AND ((politician_id = 'f46a2bfc-628f-4991-9522-e8b75889cc6f' AND id_value = 'ocd-person/4c3a1120-2dd5-4fbe-a084-e64894e57163')
       OR (politician_id = '8e0122c2-8bcb-4114-87e6-faa72d5d5125' AND id_value = 'ocd-person/59ece42c-d325-427b-bd54-96b3625bc43d')
       OR (politician_id = '6c2a7eee-dd04-4844-801d-5acddc4facba' AND id_value = 'ocd-person/cd20df05-7f56-40c0-b093-ff967fd34b4c')
       OR (politician_id = 'f38f8dde-2073-4a22-a577-2a96ea9c15c3' AND id_value = 'ocd-person/345af1e3-24c7-4384-a610-3f653103e1e3')
       OR (politician_id = 'f7763de5-8cb1-439b-9176-2c16070c01df' AND id_value = 'ocd-person/14d1160f-6eff-433d-aa70-a4b48687f9ae')
       OR (politician_id = '248c67f9-b8bf-4627-b358-a0f49b47abe7' AND id_value = 'ocd-person/5a44b26c-8790-443f-91e8-cd76bdc23ceb')
       OR (politician_id = 'e27f0fc2-ef98-4592-ae87-f6320f2b847e' AND id_value = 'ocd-person/631d7157-ffae-4043-907b-f18fa9b978b0'));
  IF v_n <> 7 THEN RAISE EXCEPTION 'CA_0635 POST: % of 7 rows present', v_n; END IF;
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map WHERE source LIKE '%(CA_0635)';
  IF v_n <> 7 THEN RAISE EXCEPTION 'CA_0635 POST: % map rows carry the CA_0635 tag, expected 7', v_n; END IF;
  RAISE NOTICE 'CA_0635 OK: 7 former NC legislators hold their Open States ids (manual)';
END $$;

COMMIT;
