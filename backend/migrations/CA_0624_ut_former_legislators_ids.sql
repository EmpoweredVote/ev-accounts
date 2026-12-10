-- CA_0624_ut_former_legislators_ids.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08 (bill-history 4.x UT, p4 run W1).
--
-- =============================================================================
-- CA_0624: manual Open States person ids for two former Utah legislators who now hold an office we track
-- =============================================================================
-- WHY: "a record follows the official" (ADR 0010 § 5, amendment 2026-12-05). The Utah backfill (Open States 2017–2024,
-- bill-history 4.x UT) skips the votes of former members we do not hold. Two of them hold an office we track, and their
-- own official pages state their legislative service, so they get a trusted `manual` Open States id (CO CA_0581, CA
-- CA_0606 pattern). Never by name alone: each row names the official page read.
--
--   Mike Kennedy (9e3164d5-ce71-4c50-9220-b969265ce551, U.S. Representative, Utah District 3)
--     Open States ocd-person/53a3ee25-bf36-4c14-8b89-8efece8c6021 "Mike Kennedy" (Utah Senate memberships to
--     2025-01-02; dump label "Kennedy, Michael S."). https://mikekennedy.house.gov/about (read 2026-12-08):
--     "Congressman Kennedy has served in both the Utah House and Senate". 4,947 member votes and 126 sponsorships
--     2021–2024S4 (dry run).
--   Suzanne Harrison (f414070c-662c-4cf9-a7d2-28a642a3fd03, Salt Lake County Council At-Large B)
--     Open States ocd-person/5e276370-80fe-4ace-81e0-414b26fa551c "Suzanne Harrison" (Utah House).
--     https://www.saltlakecounty.gov/council/contact/suzanne-harrison/ (read 2026-12-08): "Suzanne Harrison represented
--     the Sandy and Draper area in the Utah House of Representatives from 2019-2022." 1,623 member votes and 13
--     sponsorships 2021–2022S3 (dry run; 2019–2020 dump votes carry no person id).
--   Both Open States records are the only person of that name in the UT dump. Neither politician holds any Open
--   States id today, and neither id is held by anyone.
--   Left out: Marsha Judkins (Mayor of Provo; Open States cd3aab10…): provo.gov refused automated reads (403), so no
--   official page stating both roles was read. Follow-up file 2026-12-08-bill-history-4x-ut-people-leads.md.
--
-- WHAT THIS DOES: inserts 2 rows (id_type 'openstates', match_method 'manual'). Overwrites nothing (OLD VALUES: none).
--   Idempotent: a re-run inserts 0 and the gate passes.
-- GATE: PRE — each politician exists with the expected name; each id is held by no one (or, on a re-run, by that
--   politician through this file). POST — both rows present, 'manual', tagged; exactly 2 map rows carry the tag.
--
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0624_ut_former_legislators_ids.sql
-- =============================================================================

BEGIN;

DO $$
DECLARE v_name text; v_bad text;
BEGIN
  SELECT full_name INTO v_name FROM essentials.politicians WHERE id = '9e3164d5-ce71-4c50-9220-b969265ce551';
  IF v_name IS NULL OR v_name NOT LIKE '%Kennedy%' THEN
    RAISE EXCEPTION 'CA_0624 PRE: politician 9e3164d5 is %, expected Mike Kennedy', coalesce(v_name, 'missing');
  END IF;
  SELECT full_name INTO v_name FROM essentials.politicians WHERE id = 'f414070c-662c-4cf9-a7d2-28a642a3fd03';
  IF v_name IS NULL OR v_name NOT LIKE '%Harrison%' THEN
    RAISE EXCEPTION 'CA_0624 PRE: politician f414070c is %, expected Suzanne Harrison', coalesce(v_name, 'missing');
  END IF;

  SELECT string_agg(m.id_value || ' -> ' || m.politician_id || ' (' || m.match_method || ')', '; ') INTO v_bad
    FROM essentials.legislative_politician_id_map m
   WHERE m.id_type = 'openstates'
     AND m.id_value IN ('ocd-person/53a3ee25-bf36-4c14-8b89-8efece8c6021', 'ocd-person/5e276370-80fe-4ace-81e0-414b26fa551c')
     AND NOT (m.match_method = 'manual' AND m.source LIKE '%(CA_0624)');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0624 PRE: id already held: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (politician_id, id_type, id_value, match_method, source, verified_at)
VALUES
  ('9e3164d5-ce71-4c50-9220-b969265ce551', 'openstates', 'ocd-person/53a3ee25-bf36-4c14-8b89-8efece8c6021', 'manual',
   'manual: UT Open States record "Mike Kennedy" (Utah Senate to 2025-01-02) checked 2026-12-08 against https://mikekennedy.house.gov/about ("served in both the Utah House and Senate"); bill-history 4.x UT (CA_0624)',
   now()),
  ('f414070c-662c-4cf9-a7d2-28a642a3fd03', 'openstates', 'ocd-person/5e276370-80fe-4ace-81e0-414b26fa551c', 'manual',
   'manual: UT Open States record "Suzanne Harrison" (Utah House) checked 2026-12-08 against https://www.saltlakecounty.gov/council/contact/suzanne-harrison/ ("represented the Sandy and Draper area in the Utah House of Representatives from 2019-2022"); bill-history 4.x UT (CA_0624)',
   now())
ON CONFLICT (id_type, id_value) DO NOTHING;

DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map
   WHERE id_type = 'openstates' AND match_method = 'manual' AND source LIKE '%(CA_0624)'
     AND ((politician_id = '9e3164d5-ce71-4c50-9220-b969265ce551' AND id_value = 'ocd-person/53a3ee25-bf36-4c14-8b89-8efece8c6021')
       OR (politician_id = 'f414070c-662c-4cf9-a7d2-28a642a3fd03' AND id_value = 'ocd-person/5e276370-80fe-4ace-81e0-414b26fa551c'));
  IF v_n <> 2 THEN RAISE EXCEPTION 'CA_0624 POST: % of 2 rows present', v_n; END IF;
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map WHERE source LIKE '%(CA_0624)';
  IF v_n <> 2 THEN RAISE EXCEPTION 'CA_0624 POST: % map rows carry the CA_0624 tag, expected 2', v_n; END IF;
  RAISE NOTICE 'CA_0624 OK: Kennedy and Harrison hold their Open States ids (manual)';
END $$;

COMMIT;
