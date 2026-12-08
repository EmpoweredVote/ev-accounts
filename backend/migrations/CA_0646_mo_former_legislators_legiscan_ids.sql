-- CA_0646_mo_former_legislators_legiscan_ids.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08 (bill-history disk-gaps run, W7 MO).
-- APPLIED to prod 2026-12-08 under Chris's blanket permission for the disk-gaps run (apply-migration-file.mjs; 3 inserted).
-- Then the MO supplement from disk (PR #2059): the ten 2018-2024 sessions' totals rose by 1,501 member votes with these ids
-- (dry runs before 300,255, after 301,756; all applied, plus 2025S2 1,022).
--
-- =============================================================================
-- CA_0646: LegiScan person ids for three former Missouri senators who now hold an office we track
-- =============================================================================
-- WHY: "a record follows the official" (ADR 0010 § 5). The MO LegiScan supplement from disk (2018-2024 and the 2020-2022
-- extraordinary sessions, ADR 0010 § 3a "LegiScan supplement from disk") attaches votes only through trusted `legiscan`
-- id-map rows, and Open States holds no Missouri member vote at all, so these three senators' votes reach them only through
-- LegiScan. CA_0639 gave each a manual Open States id from their office's own page. Here the LegiScan person of the SAME SEAT
-- is added: never by name alone. Each LegiScan record (people files in the datasets on disk MO-1416..MO-2122; no LegiScan
-- query) names the Senate district of the Open States record CA_0639 cites:
--
--   Denny Hoskins (b7318128, Secretary of State) <- LegiScan 7561 "Denny Hoskins", Sen SD-021 in every dataset 2017-2024
--     (MO-1416..MO-2122) = Open States Senate 21 2017-01-11 to 2025-01-07 (CA_0639). https://www.sos.mo.gov/sosbio
--     ("Previously, Hoskins served in the Missouri Senate and the Missouri House of Representatives").
--   Eric Burlison (df39a562, U.S. Representative MO-7) <- LegiScan 7516 "Eric Burlison", Sen SD-020 in 2019-2022 (MO-1640..MO-1995)
--     = Open States Senate 20 2019-01-09 to 2023-01-03 (CA_0639). https://burlison.house.gov/about ("He previously represented
--     the 20th Senatorial District ... from 2019 to 2023").
--   Mike Kehoe (48b91703, Governor) <- LegiScan 11035 "Mike Kehoe", Sen SD-006 in 2017-2018 (MO-1416..MO-1530) = Open States
--     Senate 6 from 2011 (CA_0639). https://governor.mo.gov/about ("In 2010, he was elected to the Missouri Senate").
--   Read 2026-12-08: none of 7561, 7516, 11035 is held by anyone; none of the three holds a `legiscan` row.
--   Not linked here: the six local-office leads of CA_0639 (Aldridge, Bangert, Baringer, Hill, Dixon, Butler) hold no Open
--   States id yet (follow-up 4x-mo-followups item 4).
--
-- WHAT THIS DOES: inserts 3 rows (id_type 'legiscan', match_method 'manual'). Overwrites nothing (OLD VALUES: none).
-- Rollback:
--   DELETE FROM essentials.legislative_politician_id_map WHERE id_type = 'legiscan'
--     AND id_value IN ('7561', '7516', '11035') AND source LIKE '%(CA_0646)';
--   Idempotent: a re-run inserts 0 and the gate passes.
-- GATE: PRE — each politician exists with the expected name and holds the CA_0639 Open States row; each LegiScan id is held
--   by no one (or by this file on a re-run); none of the three holds another legiscan row.
--   POST — exactly one legiscan row per id, on the right person, manual; exactly 3 map rows carry the tag.
--
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0646_mo_former_legislators_legiscan_ids.sql
-- =============================================================================

BEGIN;

CREATE TEMP TABLE ca_0646_rows (politician_id uuid, legiscan_id text, name_like text, page text) ON COMMIT DROP;
INSERT INTO ca_0646_rows VALUES
  ('b7318128-42e4-4285-989d-11a849f76e95', '7561',  '%Hoskins%',  'Sen SD-021 = Open States Senate 21 (CA_0639); https://www.sos.mo.gov/sosbio'),
  ('df39a562-e7e8-481f-a2ed-fa0d2f0c3a79', '7516',  '%Burlison%', 'Sen SD-020 = Open States Senate 20 (CA_0639); https://burlison.house.gov/about'),
  ('48b91703-7fda-4995-9ebb-de3146d24e1d', '11035', '%Kehoe%',    'Sen SD-006 = Open States Senate 6 (CA_0639); https://governor.mo.gov/about');

DO $$
DECLARE v_bad text; v_n int;
BEGIN
  SELECT string_agg(r.legiscan_id || ' ' || coalesce(p.full_name, 'missing'), '; ') INTO v_bad
    FROM ca_0646_rows r LEFT JOIN essentials.politicians p ON p.id = r.politician_id
   WHERE p.id IS NULL OR p.full_name NOT LIKE r.name_like;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0646 PRE: politician not the expected person: %', v_bad; END IF;

  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map m JOIN ca_0646_rows r ON r.politician_id = m.politician_id
   WHERE m.id_type = 'openstates' AND m.match_method = 'manual' AND m.source LIKE '%(CA_0639)%';
  IF v_n <> 3 THEN RAISE EXCEPTION 'CA_0646 PRE: % of the 3 CA_0639 Open States rows present', v_n; END IF;

  SELECT string_agg(m.id_value || ' -> ' || m.politician_id || ' (' || m.match_method || ')', '; ') INTO v_bad
    FROM essentials.legislative_politician_id_map m
   WHERE m.id_type = 'legiscan'
     AND (m.id_value IN (SELECT legiscan_id FROM ca_0646_rows) OR m.politician_id IN (SELECT politician_id FROM ca_0646_rows))
     AND NOT (m.match_method = 'manual' AND m.source LIKE '%(CA_0646)');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0646 PRE: LegiScan id or person already mapped: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (politician_id, id_type, id_value, match_method, source, verified_at)
SELECT r.politician_id, 'legiscan', r.legiscan_id, 'manual',
       'manual: MO LegiScan person ' || r.legiscan_id || ' (' || r.page || '), same seat in the 2017-2024 datasets on disk, checked '
       || '2026-12-08; bill-history disk-gaps W7 (CA_0646)',
       now()
  FROM ca_0646_rows r
ON CONFLICT (id_type, id_value) DO NOTHING;

DO $$
DECLARE v_bad text; v_n int;
BEGIN
  SELECT string_agg(r.legiscan_id, ', ') INTO v_bad FROM ca_0646_rows r
   WHERE (SELECT count(*) FROM essentials.legislative_politician_id_map m WHERE m.id_type = 'legiscan' AND m.id_value = r.legiscan_id) <> 1
      OR NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
                      WHERE m.id_type = 'legiscan' AND m.id_value = r.legiscan_id AND m.politician_id = r.politician_id
                        AND m.match_method = 'manual');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0646 POST: not exactly one manual row on the right person for: %', v_bad; END IF;
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map WHERE source LIKE '%(CA_0646)';
  IF v_n <> 3 THEN RAISE EXCEPTION 'CA_0646 POST: % map rows carry the CA_0646 tag, expected 3', v_n; END IF;
  RAISE NOTICE 'CA_0646 OK: Hoskins, Burlison and Kehoe hold their LegiScan ids (manual)';
END $$;

COMMIT;
