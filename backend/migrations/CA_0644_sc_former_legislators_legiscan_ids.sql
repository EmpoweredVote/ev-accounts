-- CA_0644_sc_former_legislators_legiscan_ids.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08 (bill-history disk-gaps run, W6 SC).
-- APPLIED to prod 2026-12-08 under Chris's blanket permission for the disk-gaps run (apply-migration-file.mjs; 3 inserted).
-- Then the SC supplement from disk (PR #2053): the session totals rose by 3,557 member votes with these ids (dry run before
-- 93,392, after 96,949).
--
-- =============================================================================
-- CA_0644: LegiScan person ids for three former South Carolina legislators who now hold an office we track
-- =============================================================================
-- WHY: "a record follows the official" (ADR 0010 § 5). The SC LegiScan supplement from disk (2017-2022, ADR 0010 § 3a
-- "LegiScan supplement from disk") attaches votes only through trusted `legiscan` id-map rows; the SC dump gives no person id
-- to any 2017-2018 voter, so these officials' votes reach them only through LegiScan. CA_0630 gave each a manual Open States
-- id from their House office's own page. Here the LegiScan person of the SAME SEAT is added: never by name alone. Each
-- LegiScan record (people files in the datasets on disk SC-1426, SC-1650, SC-1784; no LegiScan query) names the chamber and
-- district of the Open States record CA_0630 cites; the pages are the copies CA_0630 saved in
-- .planning/research/bill-history/4-sc/pages/.
--
--   Russell Fry (aded369b, U.S. Representative SC-7) <- LegiScan 17737 "Russell Fry" (Russell W.), Rep HD-106 in 2017-2018,
--     2019-2020 and 2021-2022 = Open States House 106 (CA_0630). https://fry.house.gov/about ("he represented State House
--     District 106 (Horry County) in South Carolina's General Assembly for seven years"). 3,628 disk votes.
--   Nancy Mace (096ba968, U.S. Representative SC-1) <- LegiScan 19545 "Nancy Mace", Rep HD-099 in 2017-2018 and 2019-2020 =
--     Open States House 99. https://mace.house.gov/about ("members of the South Carolina General Assembly"). 1,628 disk votes.
--   William R. Timmons IV (31d3830f, U.S. Representative SC-4) <- LegiScan 18035 "William Timmons" (William R.), Sen SD-006
--     in 2017-2018 = Open States Senate 6. https://timmons.house.gov/about ("As a state senator ..."). 741 disk votes.
--   Not linked: Ralph Norman (LegiScan 2286, Rep HD-048, 36 votes in 2017): we hold no Open States id for him (CA_0630: no
--   official page states his service).
--   Read 2026-12-08: none of 17737, 19545, 18035 is held by anyone; none of the three holds a `legiscan` row.
--
-- WHAT THIS DOES: inserts 3 rows (id_type 'legiscan', match_method 'manual'). Overwrites nothing (OLD VALUES: none).
-- Rollback:
--   DELETE FROM essentials.legislative_politician_id_map WHERE id_type = 'legiscan'
--     AND id_value IN ('17737', '19545', '18035') AND source LIKE '%(CA_0644)';
--   Idempotent: a re-run inserts 0 and the gate passes.
-- GATE: PRE — each politician exists with the expected name and holds the CA_0630 Open States row; each LegiScan id is held
--   by no one (or by this file on a re-run); none of the three holds another legiscan row.
--   POST — exactly one legiscan row per id, on the right person, manual; exactly 3 map rows carry the tag.
--
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0644_sc_former_legislators_legiscan_ids.sql
-- =============================================================================

BEGIN;

CREATE TEMP TABLE ca_0644_rows (politician_id uuid, legiscan_id text, name_like text, page text) ON COMMIT DROP;
INSERT INTO ca_0644_rows VALUES
  ('aded369b-b50c-439d-bd72-e9c5039a38c3', '17737', '%Fry%',     'Rep HD-106 = Open States House 106 (CA_0630); https://fry.house.gov/about'),
  ('096ba968-82d5-46ce-86ab-4b387973978d', '19545', '%Mace%',    'Rep HD-099 = Open States House 99 (CA_0630); https://mace.house.gov/about'),
  ('31d3830f-81dd-46b3-a69b-a19e392f09d6', '18035', '%Timmons%', 'Sen SD-006 = Open States Senate 6 (CA_0630); https://timmons.house.gov/about');

DO $$
DECLARE v_bad text; v_n int;
BEGIN
  SELECT string_agg(r.legiscan_id || ' ' || coalesce(p.full_name, 'missing'), '; ') INTO v_bad
    FROM ca_0644_rows r LEFT JOIN essentials.politicians p ON p.id = r.politician_id
   WHERE p.id IS NULL OR p.full_name NOT LIKE r.name_like;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0644 PRE: politician not the expected person: %', v_bad; END IF;

  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map m JOIN ca_0644_rows r ON r.politician_id = m.politician_id
   WHERE m.id_type = 'openstates' AND m.match_method = 'manual' AND m.source LIKE '%(CA_0630)%';
  IF v_n <> 3 THEN RAISE EXCEPTION 'CA_0644 PRE: % of the 3 CA_0630 Open States rows present', v_n; END IF;

  SELECT string_agg(m.id_value || ' -> ' || m.politician_id || ' (' || m.match_method || ')', '; ') INTO v_bad
    FROM essentials.legislative_politician_id_map m
   WHERE m.id_type = 'legiscan'
     AND (m.id_value IN (SELECT legiscan_id FROM ca_0644_rows) OR m.politician_id IN (SELECT politician_id FROM ca_0644_rows))
     AND NOT (m.match_method = 'manual' AND m.source LIKE '%(CA_0644)');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0644 PRE: LegiScan id or person already mapped: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (politician_id, id_type, id_value, match_method, source, verified_at)
SELECT r.politician_id, 'legiscan', r.legiscan_id, 'manual',
       'manual: SC LegiScan person ' || r.legiscan_id || ' (' || r.page || '), same seat in the 2017-2022 datasets on disk, checked '
       || '2026-12-08; bill-history disk-gaps W6 (CA_0644)',
       now()
  FROM ca_0644_rows r
ON CONFLICT (id_type, id_value) DO NOTHING;

DO $$
DECLARE v_bad text; v_n int;
BEGIN
  SELECT string_agg(r.legiscan_id, ', ') INTO v_bad FROM ca_0644_rows r
   WHERE (SELECT count(*) FROM essentials.legislative_politician_id_map m WHERE m.id_type = 'legiscan' AND m.id_value = r.legiscan_id) <> 1
      OR NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
                      WHERE m.id_type = 'legiscan' AND m.id_value = r.legiscan_id AND m.politician_id = r.politician_id
                        AND m.match_method = 'manual');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0644 POST: not exactly one manual row on the right person for: %', v_bad; END IF;
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map WHERE source LIKE '%(CA_0644)';
  IF v_n <> 3 THEN RAISE EXCEPTION 'CA_0644 POST: % map rows carry the CA_0644 tag, expected 3', v_n; END IF;
  RAISE NOTICE 'CA_0644 OK: Fry, Mace and Timmons hold their LegiScan ids (manual)';
END $$;

COMMIT;
