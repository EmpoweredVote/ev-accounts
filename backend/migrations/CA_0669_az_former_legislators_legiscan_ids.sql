-- CA_0669_az_former_legislators_legiscan_ids.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08 (combined bill-history
-- follow-ups run, 9x AZ people leads, worker B6).
--
-- =============================================================================
-- CA_0669: manual LegiScan person ids for three former Arizona legislators who now hold an office we track
-- =============================================================================
-- WHY: the AZ LegiScan supplement from disk (2017-2024, PR #2046) skipped 119 LegiScan people with no trusted `legiscan`
-- row (`.planning/research/bill-history/disk-gaps/az/people-skipped.tsv`). Three of them are the same three people CA_0627
-- gave their Open States ids: each holds an office we track, and that office's own page states the legislative service
-- (pages saved in .planning/research/bill-history/4-az/pages/, read 2026-12-08 for CA_0627). Never by name alone: the
-- LegiScan record's chamber, district and years must equal the Open States record CA_0627 linked (seat history).
--
--   Katie Hobbs (ca092ddd-8ce5-4521-bbbe-38f453650b04, Governor; Open States ocd-person/6e522a2a…, CA_0627)
--     LegiScan 10695 "Katie Hobbs", Sen SD-024, D, votesmart 123724, in AZ datasets 2013-2018 (992 … 1545); Open States
--     record: Senate 2013-01-07..2019-01-14. https://azgovernor.gov/governor/meet-governor-katie-hobbs: "went on to serve
--     in the Arizona State Legislature for four terms, including two as Senate Minority Leader".
--   Kimberly Yee (ad8c25f3-538c-48f3-b8db-1d72d7d6d4ca, Treasurer; Open States ocd-person/ff55f877…, CA_0627)
--     LegiScan 10706 "Kimberly Yee", Sen SD-020, R, votesmart 123695, in AZ datasets 2013-2018. https://www.aztreasury.gov/
--     treasurer-kimberly-yee: "served for eight years, both in the House and the Senate. Kimberly served as Senate
--     Majority Leader".
--   Andrés Cano (0e4bebcf-76b4-49df-9197-c114e84d3bd1, Pima County Supervisor D5; Open States ocd-person/bf8c0b1e…, CA_0627)
--     LegiScan 20750 "Andres Cano", Rep HD-003 (later HD-020), D, votesmart 184545, in AZ datasets 2019-2023 (1623 1717 1794
--     1840 1947 2010). https://www.pima.gov/supervisor-andres-cano-district-5: "As Minority Leader in the Arizona House of
--     Representatives".
--   None of the three holds a `legiscan` row today, and none of the three ids is held by anyone (read 2026-12-08).
--
-- WHAT THIS DOES: inserts 3 rows (id_type 'legiscan', match_method 'manual'). Overwrites nothing (OLD VALUES: none).
--   Idempotent: a re-run inserts 0 and the gate passes. After it: re-run legiscan-supplement.ts for AZ 53rd-1st-regular,
--   53rd-2nd-regular (Hobbs, Yee) and 54th-1st-regular … 56th-1st-regular (Cano); add-only.
-- GATE: PRE — each politician exists with the expected name and holds the CA_0627 Open States id; each LegiScan id is held
--   by no one (or by this file on a re-run). POST — the 3 rows present, 'manual', tagged; exactly 3 map rows carry the tag.
--
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0669_az_former_legislators_legiscan_ids.sql
-- =============================================================================

BEGIN;

DO $$
DECLARE v_name text; v_bad text; v_n int;
BEGIN
  SELECT full_name INTO v_name FROM essentials.politicians WHERE id = 'ca092ddd-8ce5-4521-bbbe-38f453650b04';
  IF v_name IS NULL OR v_name NOT LIKE '%Hobbs%' THEN RAISE EXCEPTION 'CA_0669 PRE: politician ca092ddd is %, expected Hobbs', coalesce(v_name, 'missing'); END IF;
  SELECT full_name INTO v_name FROM essentials.politicians WHERE id = 'ad8c25f3-538c-48f3-b8db-1d72d7d6d4ca';
  IF v_name IS NULL OR v_name NOT LIKE '%Yee%' THEN RAISE EXCEPTION 'CA_0669 PRE: politician ad8c25f3 is %, expected Yee', coalesce(v_name, 'missing'); END IF;
  SELECT full_name INTO v_name FROM essentials.politicians WHERE id = '0e4bebcf-76b4-49df-9197-c114e84d3bd1';
  IF v_name IS NULL OR v_name NOT LIKE '%Cano%' THEN RAISE EXCEPTION 'CA_0669 PRE: politician 0e4bebcf is %, expected Cano', coalesce(v_name, 'missing'); END IF;

  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map
   WHERE id_type = 'openstates' AND match_method = 'manual' AND source LIKE '%(CA_0627)'
     AND ((politician_id = 'ca092ddd-8ce5-4521-bbbe-38f453650b04' AND id_value = 'ocd-person/6e522a2a-e7b7-4713-a40f-c897e4341a87')
       OR (politician_id = 'ad8c25f3-538c-48f3-b8db-1d72d7d6d4ca' AND id_value = 'ocd-person/ff55f877-a410-4d9d-a22f-6b10ef911359')
       OR (politician_id = '0e4bebcf-76b4-49df-9197-c114e84d3bd1' AND id_value = 'ocd-person/bf8c0b1e-77ff-49b8-8837-a82bfec24654'));
  IF v_n <> 3 THEN RAISE EXCEPTION 'CA_0669 PRE: % of the 3 CA_0627 Open States rows present', v_n; END IF;

  SELECT string_agg(m.id_value || ' -> ' || m.politician_id || ' (' || m.match_method || ')', '; ') INTO v_bad
    FROM essentials.legislative_politician_id_map m
   WHERE m.id_type = 'legiscan' AND m.id_value IN ('10695', '10706', '20750')
     AND NOT (m.match_method = 'manual' AND m.source LIKE '%(CA_0669)');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0669 PRE: LegiScan id already held: %', v_bad; END IF;

  SELECT string_agg(m.politician_id || ' holds legiscan ' || m.id_value, '; ') INTO v_bad
    FROM essentials.legislative_politician_id_map m
   WHERE m.id_type = 'legiscan' AND m.politician_id IN ('ca092ddd-8ce5-4521-bbbe-38f453650b04', 'ad8c25f3-538c-48f3-b8db-1d72d7d6d4ca', '0e4bebcf-76b4-49df-9197-c114e84d3bd1')
     AND NOT (m.match_method = 'manual' AND m.source LIKE '%(CA_0669)');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0669 PRE: politician already holds a LegiScan id: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (politician_id, id_type, id_value, match_method, source, verified_at)
VALUES
  ('ca092ddd-8ce5-4521-bbbe-38f453650b04', 'legiscan', '10695', 'manual',
   'manual: AZ LegiScan person 10695 "Katie Hobbs" (Sen SD-024, 2013-2018; same seat and years as the Open States record CA_0627 linked) checked 2026-12-08 against https://azgovernor.gov/governor/meet-governor-katie-hobbs ("serve in the Arizona State Legislature for four terms, including two as Senate Minority Leader"); 9x AZ people leads (CA_0669)',
   now()),
  ('ad8c25f3-538c-48f3-b8db-1d72d7d6d4ca', 'legiscan', '10706', 'manual',
   'manual: AZ LegiScan person 10706 "Kimberly Yee" (Sen SD-020, 2013-2018; same seat and years as the Open States record CA_0627 linked) checked 2026-12-08 against https://www.aztreasury.gov/treasurer-kimberly-yee ("served for eight years, both in the House and the Senate"); 9x AZ people leads (CA_0669)',
   now()),
  ('0e4bebcf-76b4-49df-9197-c114e84d3bd1', 'legiscan', '20750', 'manual',
   'manual: AZ LegiScan person 20750 "Andres Cano" (Rep HD-003/HD-020, 2019-2023; same seat and years as the Open States record CA_0627 linked) checked 2026-12-08 against https://www.pima.gov/supervisor-andres-cano-district-5 ("As Minority Leader in the Arizona House of Representatives"); 9x AZ people leads (CA_0669)',
   now())
ON CONFLICT (id_type, id_value) DO NOTHING;

DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map
   WHERE id_type = 'legiscan' AND match_method = 'manual' AND source LIKE '%(CA_0669)'
     AND ((politician_id = 'ca092ddd-8ce5-4521-bbbe-38f453650b04' AND id_value = '10695')
       OR (politician_id = 'ad8c25f3-538c-48f3-b8db-1d72d7d6d4ca' AND id_value = '10706')
       OR (politician_id = '0e4bebcf-76b4-49df-9197-c114e84d3bd1' AND id_value = '20750'));
  IF v_n <> 3 THEN RAISE EXCEPTION 'CA_0669 POST: % of 3 rows present', v_n; END IF;
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map WHERE source LIKE '%(CA_0669)';
  IF v_n <> 3 THEN RAISE EXCEPTION 'CA_0669 POST: % map rows carry the CA_0669 tag, expected 3', v_n; END IF;
  RAISE NOTICE 'CA_0669 OK: Hobbs, Yee and Cano hold their LegiScan ids (manual)';
END $$;

COMMIT;
