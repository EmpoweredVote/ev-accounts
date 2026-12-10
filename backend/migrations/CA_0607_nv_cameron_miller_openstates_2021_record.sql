-- CA_0607_nv_cameron_miller_openstates_2021_record.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08 (night-64).
--
-- =============================================================================
-- CA_0607: a manual Open States person id for Cameron (C.H.) Miller, Nevada Assembly District 7 (bill-history task 64)
-- =============================================================================
-- WHY: our politician Cameron Miller (7fa43c49-867d-4469-b338-970fb2121217, Assembly District 7, sitting since the
-- November 2026 election) is linked by seat to Open States' new record ocd-person/53cb6c67-5f07-4a64-9571-4fb1de35a601,
-- which the 2026-11 dump does not hold. His first stint (2021-2023) is Open States' older record
-- ocd-person/d268d408-a5c3-410e-8ca7-d292de1ac2c5 "Cameron (C.H.) Miller" (Assembly, post District 7, membership
-- 2020-11-04 to 2024-01-01), which no map row links. The dump prints his 82nd-session (2023) votes as "Miller, Cameron"
-- with no person id (669 votes); name_overrides.json's entry "NV:82:A:Miller, Cameron" (task 64) puts them under
-- d268d408, and openstates-merge.ts --override-routes keeps them only if the map links d268d408 to him. This row does
-- that. Task card: .planning/todos/2026-12-08-bill-history-64-nv-merge-override-routes.md; task 38 § Nevada — closed.
--
-- CHECK (the legislature's own pages, read 2026-12-08):
--   https://www.leg.state.nv.us/App/Legislator/A/Assembly/82nd2023/7 : "Assemblymember Cameron (Cameron (C.H.)) Miller",
--     District 7, "Nevada Assembly, 2021 and 2023 (first elected November 2020)".
--   https://www.leg.state.nv.us/App/Legislator/A/Assembly/81st2021/7 : "Assemblyman Cameron (C.H.) Miller", District 7.
--   https://www.leg.state.nv.us/App/Legislator/A/Assembly/84th2027/7 (= .../Current/7) : "Assemblymember C.H. Miller",
--     District 7, "Nevada Assembly, 2021-2023 and 2027 (first elected in November 2020; after a lapse in service,
--     subsequently elected November 2026)". One person, both stints.
--   https://www.leg.state.nv.us/App/Legislator/A/Assembly/83rd2025/7 : District 7 in 2025 was Tanya P. Flanagan (his lapse).
--   The 82nd-session Assembly list prints one "Miller, Cameron" (the other Miller is Brittney, District 5, whose votes
--   Open States links to her own record).
--
-- WHAT THIS DOES: inserts 1 row (id_type 'openstates', match_method 'manual'). Overwrites nothing (OLD VALUES: none; the
--   id is unheld before the run). Idempotent: a re-run inserts 0 and the gate passes. Only Nevada sessions 82 and 83 are
--   loaded (session-crosswalk.tsv), and d268d408 votes in neither under its own id; its 82nd sponsorship rows become his.
-- GATE: PRE — the politician exists and is named Miller; the id is held by no one (or, on a re-run, by him through this
--   file). POST — the row is present, 'manual', with this file's tag; exactly 1 map row carries the tag; he holds both
--   Open States ids.
--
-- DRY RUN: node scripts/dry-run-migration.mjs migrations/CA_0607_nv_cameron_miller_openstates_2021_record.sql
-- =============================================================================

BEGIN;

DO $$
DECLARE v_name text; v_bad text;
BEGIN
  SELECT full_name INTO v_name FROM essentials.politicians WHERE id = '7fa43c49-867d-4469-b338-970fb2121217';
  IF v_name IS NULL OR v_name NOT LIKE '%Miller%' THEN
    RAISE EXCEPTION 'CA_0607 PRE: politician 7fa43c49 is %, expected Cameron Miller', coalesce(v_name, 'missing');
  END IF;

  SELECT string_agg(m.politician_id || ' (' || m.match_method || ', ' || coalesce(m.source, '') || ')', '; ') INTO v_bad
    FROM essentials.legislative_politician_id_map m
   WHERE m.id_type = 'openstates' AND m.id_value = 'ocd-person/d268d408-a5c3-410e-8ca7-d292de1ac2c5'
     AND NOT (m.politician_id = '7fa43c49-867d-4469-b338-970fb2121217' AND m.match_method = 'manual' AND m.source LIKE '%(CA_0607)');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0607 PRE: id already held: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (politician_id, id_type, id_value, match_method, source, verified_at)
VALUES ('7fa43c49-867d-4469-b338-970fb2121217', 'openstates', 'ocd-person/d268d408-a5c3-410e-8ca7-d292de1ac2c5', 'manual',
        'manual: NV Open States record "Cameron (C.H.) Miller" (Assembly 7, 2021-2023) checked 2026-12-08 against the legislature''s member pages 82nd2023/7 and 84th2027/7 (one person, two stints); bill-history task 64 (CA_0607)',
        now())
ON CONFLICT (id_type, id_value) DO NOTHING;

DO $$
DECLARE v_n int;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map
                  WHERE politician_id = '7fa43c49-867d-4469-b338-970fb2121217' AND id_type = 'openstates'
                    AND id_value = 'ocd-person/d268d408-a5c3-410e-8ca7-d292de1ac2c5' AND match_method = 'manual'
                    AND source LIKE '%(CA_0607)') THEN
    RAISE EXCEPTION 'CA_0607 POST: the row is missing';
  END IF;
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map WHERE source LIKE '%(CA_0607)';
  IF v_n <> 1 THEN RAISE EXCEPTION 'CA_0607 POST: % map rows carry the CA_0607 tag, expected 1', v_n; END IF;
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map
   WHERE politician_id = '7fa43c49-867d-4469-b338-970fb2121217' AND id_type = 'openstates'
     AND id_value IN ('ocd-person/d268d408-a5c3-410e-8ca7-d292de1ac2c5', 'ocd-person/53cb6c67-5f07-4a64-9571-4fb1de35a601');
  IF v_n <> 2 THEN RAISE EXCEPTION 'CA_0607 POST: Cameron Miller holds % of his 2 Open States ids', v_n; END IF;
  RAISE NOTICE 'CA_0607 OK: Cameron Miller holds both Open States ids (53cb6c67 by seat, d268d408 manual)';
END $$;

COMMIT;
