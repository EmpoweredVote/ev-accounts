-- CA_0639_mo_former_legislators_ids.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08 (bill-history 4.x MO, p4 run W8).
--
-- =============================================================================
-- CA_0639: manual Open States person ids for three former Missouri legislators who now hold an office we track
-- =============================================================================
-- WHY: "a record follows the official" (ADR 0010 § 5, amendment 2026-12-05). The MO backfill (Open States 2018-2024,
-- bill-history 4.x MO) skips former members we do not hold. These three hold an office we track, and their office's own
-- page states their legislative service. Never by name alone: each row names the page read (saved in
-- .planning/research/bill-history/4-mo/pages/). Open States has no Missouri member votes: only sponsorships move.
--
--   Denny Hoskins (b7318128-42e4-4285-989d-11a849f76e95, Secretary of State)
--     Open States ocd-person/9f04b7ea-bd98-4f8e-ad76-8a5bf7b5917a "Denny Hoskins" (House 121, 54; Senate 21 2017-01-11 to 2025-01-07).
--     https://www.sos.mo.gov/sosbio (read 2026-12-08): "Previously, Hoskins served in the Missouri Senate and the Missouri House of
--     Representatives." 197 sponsorships in 2018-2024 (dry run).
--   Eric Burlison (df39a562-e7e8-481f-a2ed-fa0d2f0c3a79, U.S. Representative, MO-7)
--     Open States ocd-person/dc0f12ea-0f93-4d75-ae28-51a053368188 "Eric Burlison" (House 136, 133; Senate 20 2019-01-09 to 2023-01-03).
--     https://burlison.house.gov/about (read 2026-12-08): "He previously represented the 20th Senatorial District ... from 2019 to
--     2023. Before his election to the Missouri Senate, he represented the 133rd District in the Missouri House". 64 sponsorships.
--   Mike Kehoe (48b91703-7fda-4995-9ebb-de3146d24e1d, Governor)
--     Open States ocd-person/b1263b48-7df4-443c-8a71-41abc892bd7e "Mike Kehoe" (Senate 6 from 2011; Governor from 2025-01-13).
--     https://governor.mo.gov/about (read 2026-12-08): "In 2010, he was elected to the Missouri Senate". 22 sponsorships in 2018.
--   Not linked (local offices; a follow-up): Rasheen Aldridge, Gretchen Bangert, Donna Baringer, Justin Hill, Bob Dixon, Michael
--   Butler. Follow-up 4x-mo-followups.
--   None of the three holds an Open States id today, and none of the ids is held by anyone (read 2026-12-08).
--
-- WHAT THIS DOES: inserts 3 rows (id_type 'openstates', match_method 'manual'). Overwrites nothing (OLD VALUES: none).
--   Idempotent: a re-run inserts 0 and the gate passes.
-- GATE: PRE — each politician exists with the expected name; each id is held by no one (or by this file on a re-run).
--   POST — the 3 rows present, 'manual', tagged; exactly 3 map rows carry the tag.
--
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0639_mo_former_legislators_ids.sql
-- =============================================================================

BEGIN;

DO $$
DECLARE v_name text; v_bad text;
BEGIN
  SELECT full_name INTO v_name FROM essentials.politicians WHERE id = 'b7318128-42e4-4285-989d-11a849f76e95';
  IF v_name IS NULL OR v_name NOT LIKE '%Hoskins%' THEN RAISE EXCEPTION 'CA_0639 PRE: politician b7318128 is %, expected Hoskins', coalesce(v_name, 'missing'); END IF;
  SELECT full_name INTO v_name FROM essentials.politicians WHERE id = 'df39a562-e7e8-481f-a2ed-fa0d2f0c3a79';
  IF v_name IS NULL OR v_name NOT LIKE '%Burlison%' THEN RAISE EXCEPTION 'CA_0639 PRE: politician df39a562 is %, expected Burlison', coalesce(v_name, 'missing'); END IF;
  SELECT full_name INTO v_name FROM essentials.politicians WHERE id = '48b91703-7fda-4995-9ebb-de3146d24e1d';
  IF v_name IS NULL OR v_name NOT LIKE '%Kehoe%' THEN RAISE EXCEPTION 'CA_0639 PRE: politician 48b91703 is %, expected Kehoe', coalesce(v_name, 'missing'); END IF;

  SELECT string_agg(m.id_value || ' -> ' || m.politician_id || ' (' || m.match_method || ')', '; ') INTO v_bad
    FROM essentials.legislative_politician_id_map m
   WHERE m.id_type = 'openstates' AND m.id_value IN ('ocd-person/9f04b7ea-bd98-4f8e-ad76-8a5bf7b5917a', 'ocd-person/dc0f12ea-0f93-4d75-ae28-51a053368188', 'ocd-person/b1263b48-7df4-443c-8a71-41abc892bd7e')
     AND NOT (m.match_method = 'manual' AND m.source LIKE '%(CA_0639)');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0639 PRE: id already held: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (politician_id, id_type, id_value, match_method, source, verified_at)
VALUES
  ('b7318128-42e4-4285-989d-11a849f76e95', 'openstates', 'ocd-person/9f04b7ea-bd98-4f8e-ad76-8a5bf7b5917a', 'manual',
   'manual: MO Open States record "Denny Hoskins" (Senate 21, House 121/54) checked 2026-12-08 against https://www.sos.mo.gov/sosbio ("Previously, Hoskins served in the Missouri Senate and the Missouri House of Representatives"); bill-history 4.x MO (CA_0639)',
   now()),
  ('df39a562-e7e8-481f-a2ed-fa0d2f0c3a79', 'openstates', 'ocd-person/dc0f12ea-0f93-4d75-ae28-51a053368188', 'manual',
   'manual: MO Open States record "Eric Burlison" (Senate 20, House 133) checked 2026-12-08 against https://burlison.house.gov/about ("He previously represented the 20th Senatorial District ... from 2019 to 2023"); bill-history 4.x MO (CA_0639)',
   now()),
  ('48b91703-7fda-4995-9ebb-de3146d24e1d', 'openstates', 'ocd-person/b1263b48-7df4-443c-8a71-41abc892bd7e', 'manual',
   'manual: MO Open States record "Mike Kehoe" (Senate 6) checked 2026-12-08 against https://governor.mo.gov/about ("In 2010, he was elected to the Missouri Senate"); bill-history 4.x MO (CA_0639)',
   now())
ON CONFLICT (id_type, id_value) DO NOTHING;

DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map
   WHERE id_type = 'openstates' AND match_method = 'manual' AND source LIKE '%(CA_0639)'
     AND ((politician_id = 'b7318128-42e4-4285-989d-11a849f76e95' AND id_value = 'ocd-person/9f04b7ea-bd98-4f8e-ad76-8a5bf7b5917a')
       OR (politician_id = 'df39a562-e7e8-481f-a2ed-fa0d2f0c3a79' AND id_value = 'ocd-person/dc0f12ea-0f93-4d75-ae28-51a053368188')
       OR (politician_id = '48b91703-7fda-4995-9ebb-de3146d24e1d' AND id_value = 'ocd-person/b1263b48-7df4-443c-8a71-41abc892bd7e'));
  IF v_n <> 3 THEN RAISE EXCEPTION 'CA_0639 POST: % of 3 rows present', v_n; END IF;
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map WHERE source LIKE '%(CA_0639)';
  IF v_n <> 3 THEN RAISE EXCEPTION 'CA_0639 POST: % map rows carry the CA_0639 tag, expected 3', v_n; END IF;
  RAISE NOTICE 'CA_0639 OK: Hoskins, Burlison and Kehoe hold their Open States ids (manual)';
END $$;

COMMIT;
