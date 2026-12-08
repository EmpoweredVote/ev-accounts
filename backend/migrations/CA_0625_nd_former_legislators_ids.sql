-- CA_0625_nd_former_legislators_ids.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08 (bill-history 4.x ND, p4 run W1).
--
-- =============================================================================
-- CA_0625: manual Open States person ids for three former North Dakota legislators who now hold a statewide office
-- =============================================================================
-- WHY: "a record follows the official" (ADR 0010 § 5, amendment 2026-12-05). The ND backfill (Open States 65th-67th,
-- bill-history 4.x ND) skips former members we do not hold. These three hold a statewide office we track, and their
-- office's own page states their legislative service. Never by name alone: each row names the page read.
--
--   Kelly Armstrong (7544a9ec-53aa-4ed1-86a3-5f5f4d399544, Governor)
--     Open States ocd-person/0ab57af8-6c5d-42bf-a5d3-398a7ddce262 "Kelly M. Armstrong" (Senate, to 2018-12-31).
--     https://www.governor.nd.gov/governor-kelly-armstrong (read 2026-12-08): "Kelly served in the North Dakota Senate
--     from 2012 to 2019 representing District 36." 812 votes, 52 sponsorships in the 65th (dry run). Open States' second
--     record 482e4b71 "Kelly Armstrong" holds only his governor membership and is not linked here.
--   Thomas Beadle (2ef82de4-b4fa-4014-8278-da2460618668, Treasurer)
--     Open States ocd-person/7a8fb7b0-ce2e-4d5a-aea6-6a88ae915482 "Thomas Beadle" (House, to 2020-11-30).
--     https://www.treasurer.nd.gov/meet-treasurer-0 (read 2026-12-08): "He previously served as a State Representative
--     for North Dakota's 27th district from 2010-2020". 890 votes, 106 sponsorships in the 65th-66th.
--   Michelle Strinden (ee6be9e8-0441-4be8-a71f-f01f7032bcb0, Lieutenant Governor)
--     Open States ocd-person/a6e733ce-ccdc-425a-bb9b-9010a09c3933 "Michelle Strinden" (House 2018-12-01 to 2025-01-22).
--     https://www.governor.nd.gov/lt-governor-michelle-strinden (read 2026-12-08): "From 2018 to 2024, she served south
--     Fargo's District 41 as a member of the North Dakota House of Representatives." Sponsorships in the 66th-67th.
--     Her 68th (2023-24) rows are in a merged session (openstates+legiscan): they need openstates-merge.ts, not this load
--     (follow-up 2026-12-08-bill-history-4x-nd-followups.md). She holds only a `name` LegiScan row (19951), untouched.
--   None of the three holds an Open States id today, and none of the ids is held by anyone.
--
-- WHAT THIS DOES: inserts 3 rows (id_type 'openstates', match_method 'manual'). Overwrites nothing (OLD VALUES: none).
--   Idempotent: a re-run inserts 0 and the gate passes.
-- GATE: PRE — each politician exists with the expected name; each id is held by no one (or by this file on a re-run).
--   POST — the 3 rows present, 'manual', tagged; exactly 3 map rows carry the tag.
--
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0625_nd_former_legislators_ids.sql
-- =============================================================================

BEGIN;

DO $$
DECLARE v_name text; v_bad text;
BEGIN
  SELECT full_name INTO v_name FROM essentials.politicians WHERE id = '7544a9ec-53aa-4ed1-86a3-5f5f4d399544';
  IF v_name IS NULL OR v_name NOT LIKE '%Armstrong%' THEN RAISE EXCEPTION 'CA_0625 PRE: politician 7544a9ec is %, expected Armstrong', coalesce(v_name, 'missing'); END IF;
  SELECT full_name INTO v_name FROM essentials.politicians WHERE id = '2ef82de4-b4fa-4014-8278-da2460618668';
  IF v_name IS NULL OR v_name NOT LIKE '%Beadle%' THEN RAISE EXCEPTION 'CA_0625 PRE: politician 2ef82de4 is %, expected Beadle', coalesce(v_name, 'missing'); END IF;
  SELECT full_name INTO v_name FROM essentials.politicians WHERE id = 'ee6be9e8-0441-4be8-a71f-f01f7032bcb0';
  IF v_name IS NULL OR v_name NOT LIKE '%Strinden%' THEN RAISE EXCEPTION 'CA_0625 PRE: politician ee6be9e8 is %, expected Strinden', coalesce(v_name, 'missing'); END IF;

  SELECT string_agg(m.id_value || ' -> ' || m.politician_id || ' (' || m.match_method || ')', '; ') INTO v_bad
    FROM essentials.legislative_politician_id_map m
   WHERE m.id_type = 'openstates' AND m.id_value IN ('ocd-person/0ab57af8-6c5d-42bf-a5d3-398a7ddce262', 'ocd-person/7a8fb7b0-ce2e-4d5a-aea6-6a88ae915482', 'ocd-person/a6e733ce-ccdc-425a-bb9b-9010a09c3933')
     AND NOT (m.match_method = 'manual' AND m.source LIKE '%(CA_0625)');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0625 PRE: id already held: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (politician_id, id_type, id_value, match_method, source, verified_at)
VALUES
  ('7544a9ec-53aa-4ed1-86a3-5f5f4d399544', 'openstates', 'ocd-person/0ab57af8-6c5d-42bf-a5d3-398a7ddce262', 'manual',
   'manual: ND Open States record "Kelly M. Armstrong" (Senate, to 2018-12-31) checked 2026-12-08 against https://www.governor.nd.gov/governor-kelly-armstrong ("served in the North Dakota Senate from 2012 to 2019"); bill-history 4.x ND (CA_0625)',
   now()),
  ('2ef82de4-b4fa-4014-8278-da2460618668', 'openstates', 'ocd-person/7a8fb7b0-ce2e-4d5a-aea6-6a88ae915482', 'manual',
   'manual: ND Open States record "Thomas Beadle" (House, to 2020-11-30) checked 2026-12-08 against https://www.treasurer.nd.gov/meet-treasurer-0 ("previously served as a State Representative for North Dakotas 27th district from 2010-2020"); bill-history 4.x ND (CA_0625)',
   now()),
  ('ee6be9e8-0441-4be8-a71f-f01f7032bcb0', 'openstates', 'ocd-person/a6e733ce-ccdc-425a-bb9b-9010a09c3933', 'manual',
   'manual: ND Open States record "Michelle Strinden" (House 2018-12-01..2025-01-22) checked 2026-12-08 against https://www.governor.nd.gov/lt-governor-michelle-strinden ("From 2018 to 2024, she served south Fargos District 41 as a member of the North Dakota House"); bill-history 4.x ND (CA_0625)',
   now())
ON CONFLICT (id_type, id_value) DO NOTHING;

DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map
   WHERE id_type = 'openstates' AND match_method = 'manual' AND source LIKE '%(CA_0625)'
     AND ((politician_id = '7544a9ec-53aa-4ed1-86a3-5f5f4d399544' AND id_value = 'ocd-person/0ab57af8-6c5d-42bf-a5d3-398a7ddce262')
       OR (politician_id = '2ef82de4-b4fa-4014-8278-da2460618668' AND id_value = 'ocd-person/7a8fb7b0-ce2e-4d5a-aea6-6a88ae915482')
       OR (politician_id = 'ee6be9e8-0441-4be8-a71f-f01f7032bcb0' AND id_value = 'ocd-person/a6e733ce-ccdc-425a-bb9b-9010a09c3933'));
  IF v_n <> 3 THEN RAISE EXCEPTION 'CA_0625 POST: % of 3 rows present', v_n; END IF;
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map WHERE source LIKE '%(CA_0625)';
  IF v_n <> 3 THEN RAISE EXCEPTION 'CA_0625 POST: % map rows carry the CA_0625 tag, expected 3', v_n; END IF;
  RAISE NOTICE 'CA_0625 OK: Armstrong, Beadle and Strinden hold their Open States ids (manual)';
END $$;

COMMIT;
