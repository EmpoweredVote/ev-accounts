-- CA_0628_id_legislators_openstates_ids.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08 (bill-history 4.x ID, p4 run W4).
--
-- =============================================================================
-- CA_0628: manual Open States person ids for Scott Herndon (sitting senator, earlier term 2022-2024) and Colin Nash
--          (former representative, now Boise City Council)
-- =============================================================================
-- WHY: ADR 0010 § 5. The ID backfill (Open States 2017-2024, bill-history 4.x ID) attaches votes only through a trusted id.
--   Scott Herndon was re-seated in December 2026 (task 2.9) and holds no Open States id: the weekly seat match finds no
--   current Open States membership for his new term yet. His earlier record is a separate term, so a seat match on the
--   2022-2024 term is not possible today; the legislature's own member page states it. Colin Nash holds a city seat we
--   track ("a record follows the official", amendment 2026-12-05). Never by name alone: each row names the page read
--   (saved in .planning/research/bill-history/4-id/pages/).
--
--   Scott Herndon (b500c978-8248-5b28-906a-9978f7fafeb5, Senator, State Senate District 1)
--     Open States ocd-person/64cb5084-5526-4f03-8e7c-526b1589a2c5 "Scott Herndon" (Senate District 1, 2022-12-01..2024-12-01).
--     https://legislature.idaho.gov/legislators/c2mfj/ (read 2026-12-08): "Senator Scott Herndon (R) ... District 1 ...
--     (Served 1 term, Senate 2022-2024)". 753 votes in 2023-2024 (dry run).
--   Colin Nash (1782db44-a802-4a6b-b179-5406d5224bc6, Boise City Council District 2)
--     Open States ocd-person/fd3e2616-98e5-4bd1-9029-419d4ccb6680 "Colin Nash" (House, 2020-12-01..2024-01-01).
--     https://www.cityofboise.org/departments/city-council/council-district-2/ (read 2026-12-08): "Colin Nash is an attorney
--     who has been twice elected to represent Boise's West Bench in the Idaho Legislature." 837 votes in 2022-2023.
--   Neither holds an Open States id today, and neither id is held by anyone (read 2026-12-08).
--   NOT linked: Nate Roberts (sitting, House 29B): Open States "Nate Roberts" sat in 29B 2022-2024, but his member page
--   (legislators/c2mi0) says "1st term" and names no earlier service (follow-up). Mark Sauter (1A) is not Jane L. Sauter.
--
-- WHAT THIS DOES: inserts 2 rows (id_type 'openstates', match_method 'manual'). Overwrites nothing (OLD VALUES: none).
--   Idempotent: a re-run inserts 0 and the gate passes.
-- GATE: PRE — each politician exists with the expected name; each id is held by no one (or by this file on a re-run).
--   POST — the 2 rows present, 'manual', tagged; exactly 2 map rows carry the tag.
--
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0628_id_legislators_openstates_ids.sql
-- =============================================================================

BEGIN;

DO $$
DECLARE v_name text; v_bad text;
BEGIN
  SELECT full_name INTO v_name FROM essentials.politicians WHERE id = 'b500c978-8248-5b28-906a-9978f7fafeb5';
  IF v_name IS NULL OR v_name NOT LIKE '%Herndon%' THEN RAISE EXCEPTION 'CA_0628 PRE: politician b500c978 is %, expected Herndon', coalesce(v_name, 'missing'); END IF;
  SELECT full_name INTO v_name FROM essentials.politicians WHERE id = '1782db44-a802-4a6b-b179-5406d5224bc6';
  IF v_name IS NULL OR v_name NOT LIKE '%Nash%' THEN RAISE EXCEPTION 'CA_0628 PRE: politician 1782db44 is %, expected Nash', coalesce(v_name, 'missing'); END IF;

  SELECT string_agg(m.id_value || ' -> ' || m.politician_id || ' (' || m.match_method || ')', '; ') INTO v_bad
    FROM essentials.legislative_politician_id_map m
   WHERE m.id_type = 'openstates' AND m.id_value IN ('ocd-person/64cb5084-5526-4f03-8e7c-526b1589a2c5', 'ocd-person/fd3e2616-98e5-4bd1-9029-419d4ccb6680')
     AND NOT (m.match_method = 'manual' AND m.source LIKE '%(CA_0628)');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0628 PRE: id already held: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (politician_id, id_type, id_value, match_method, source, verified_at)
VALUES
  ('b500c978-8248-5b28-906a-9978f7fafeb5', 'openstates', 'ocd-person/64cb5084-5526-4f03-8e7c-526b1589a2c5', 'manual',
   'manual: ID Open States record "Scott Herndon" (Senate District 1, 2022-12-01..2024-12-01) checked 2026-12-08 against https://legislature.idaho.gov/legislators/c2mfj/ ("Senator Scott Herndon ... District 1 ... Served 1 term, Senate 2022-2024"); bill-history 4.x ID (CA_0628)',
   now()),
  ('1782db44-a802-4a6b-b179-5406d5224bc6', 'openstates', 'ocd-person/fd3e2616-98e5-4bd1-9029-419d4ccb6680', 'manual',
   'manual: ID Open States record "Colin Nash" (House, 2020-12-01..2024-01-01) checked 2026-12-08 against https://www.cityofboise.org/departments/city-council/council-district-2/ ("twice elected to represent Boises West Bench in the Idaho Legislature"); bill-history 4.x ID (CA_0628)',
   now())
ON CONFLICT (id_type, id_value) DO NOTHING;

DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map
   WHERE id_type = 'openstates' AND match_method = 'manual' AND source LIKE '%(CA_0628)'
     AND ((politician_id = 'b500c978-8248-5b28-906a-9978f7fafeb5' AND id_value = 'ocd-person/64cb5084-5526-4f03-8e7c-526b1589a2c5')
       OR (politician_id = '1782db44-a802-4a6b-b179-5406d5224bc6' AND id_value = 'ocd-person/fd3e2616-98e5-4bd1-9029-419d4ccb6680'));
  IF v_n <> 2 THEN RAISE EXCEPTION 'CA_0628 POST: % of 2 rows present', v_n; END IF;
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map WHERE source LIKE '%(CA_0628)';
  IF v_n <> 2 THEN RAISE EXCEPTION 'CA_0628 POST: % map rows carry the CA_0628 tag, expected 2', v_n; END IF;
  RAISE NOTICE 'CA_0628 OK: Herndon and Nash hold their Open States ids (manual)';
END $$;

COMMIT;
