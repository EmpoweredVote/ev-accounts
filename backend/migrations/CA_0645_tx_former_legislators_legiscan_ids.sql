-- CA_0645_tx_former_legislators_legiscan_ids.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08 (bill-history disk-gaps run, W5 TX).
-- APPLIED to prod 2026-12-08 under Chris's blanket permission for the disk-gaps run (apply-migration-file.mjs; 6 inserted).
-- Then the TX supplement from disk (PR #2058): the 12 sessions' totals rose by 9,361 member votes with these ids (dry run before
-- 353,084, after 362,445; all applied).
--
-- =============================================================================
-- CA_0645: LegiScan person ids for six former Texas legislators who now sit in the U.S. House
-- =============================================================================
-- WHY: "a record follows the official" (ADR 0010 § 5). The TX LegiScan supplement from disk (85th 1st Called Session to
-- 89th 2nd Called Session, ADR 0010 § 3a "LegiScan supplement from disk") attaches votes only through trusted `legiscan`
-- id-map rows. CA_0640 gave these six a manual Open States id from their U.S. House office's own page; the dump gives no
-- person id to many TX votes (86th: 59,945; 87th: 31,706) and no roll call at all to the called sessions, so their votes
-- reach them only through LegiScan. Here the LegiScan person of the SAME SEAT is added: never by name alone. Each LegiScan
-- record (people files in the datasets on disk TX-1429, TX-1466, TX-1611, TX-1776, TX-1844..1850, TX-2003, TX-2052..2108;
-- no LegiScan query) names the chamber and district of the Open States record CA_0640 cites; the pages are the copies
-- CA_0640 saved in .planning/research/bill-history/4-tx/pages/.
--
--   Pat Fallon (c6187c67, U.S. Representative TX-4) <- LegiScan 14569 "Pat Fallon": Sen SD-030 in 2019-2020 (TX-1611);
--     the 2017 folders give "Rep SD-030" (LegiScan's latest district on a House role). Open States record House 106 to
--     2019-01-07, Senate 30 to 2020-12-31 (CA_0640). https://fallon.house.gov/about ("Pat Fallon represented North Texas in
--     the State House and Senate").
--   Lance Gooden (d141e4b7, U.S. Representative TX-5) <- LegiScan 11342 "Lance Gooden", Rep HD-004 in 2017 (TX-1429, TX-1466)
--     = Open States House 4. https://gooden.house.gov/about ("served three terms in the Texas House of Representatives").
--   Sylvia Garcia (b956345e, U.S. Representative TX-29) <- LegiScan 15961 "Sylvia Garcia", Sen SD-006 in 2017 (TX-1429,
--     TX-1466) = Open States Senate 6. https://sylviagarcia.house.gov/about ("sworn into the Texas State Senate on March 11,
--     2013, representing Senate District 6").
--   Jasmine Crockett (10d7e182, U.S. Representative TX-30) <- LegiScan 22429 "Jasmine Crockett", Rep HD-100 in 2021
--     (TX-1776, TX-1844, TX-1847, TX-1850) = Open States House 100. https://crockett.house.gov/about.
--   Jake Ellzey (bb7b3620, U.S. Representative TX-6) <- LegiScan 22430 "Jake Ellzey" (John, nickname Jake), Rep HD-010 in 2021
--     (TX-1776, TX-1844) = Open States House 10. https://ellzey.house.gov/about ("served as the Texas State Representative for
--     House District 10").
--   Julie Johnson (db2251fb, U.S. Representative TX-32) <- LegiScan 20239 "Julie Johnson", Rep HD-115 in 2019-2024 (TX-1611,
--     TX-1776, TX-1844..1850, TX-2003, TX-2052..2108) = Open States House 115. https://juliejohnson.house.gov/about.
--     ⚠ TX-2003 is the 88th Regular Session (the weekly job's): her LegiScan votes there are filled by the weekly job's own
--     add-only path, not by this run.
--   Not linked: Craig Goldman (LegiScan 15408, Rep HD-097; his house.gov page states no state service) and Dawn Buckingham
--   (17985, Sen SD-024; no official page found): CA_0640 holds no Open States id for either.
--   Read 2026-12-08: none of 14569, 11342, 15961, 22429, 22430, 20239 is held by anyone; none of the six holds a `legiscan` row.
--
-- WHAT THIS DOES: inserts 6 rows (id_type 'legiscan', match_method 'manual'). Overwrites nothing (OLD VALUES: none).
-- Rollback:
--   DELETE FROM essentials.legislative_politician_id_map WHERE id_type = 'legiscan'
--     AND id_value IN ('14569', '11342', '15961', '22429', '22430', '20239') AND source LIKE '%(CA_0645)';
--   Idempotent: a re-run inserts 0 and the gate passes.
-- GATE: PRE — each politician exists with the expected name and holds the CA_0640 Open States row; each LegiScan id is held
--   by no one (or by this file on a re-run); none of the six holds another legiscan row.
--   POST — exactly one legiscan row per id, on the right person, manual; exactly 6 map rows carry the tag.
--
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0645_tx_former_legislators_legiscan_ids.sql
-- =============================================================================

BEGIN;

CREATE TEMP TABLE ca_0645_rows (politician_id uuid, legiscan_id text, name_like text, page text) ON COMMIT DROP;
INSERT INTO ca_0645_rows VALUES
  ('c6187c67-fa60-4fa2-917f-543cd7fc441f', '14569', '%Fallon%',        'Sen SD-030 = Open States Senate 30 (CA_0640); https://fallon.house.gov/about'),
  ('d141e4b7-f9a7-4ab0-927a-ba08348eab13', '11342', '%Gooden%',        'Rep HD-004 = Open States House 4 (CA_0640); https://gooden.house.gov/about'),
  ('b956345e-e9fb-4e4f-97b3-ed2213f5da1e', '15961', '%Sylvia Garcia%', 'Sen SD-006 = Open States Senate 6 (CA_0640); https://sylviagarcia.house.gov/about'),
  ('10d7e182-3200-41d1-b391-2b9abad273ca', '22429', '%Crockett%',      'Rep HD-100 = Open States House 100 (CA_0640); https://crockett.house.gov/about'),
  ('bb7b3620-83cb-4b88-a823-95a8e09f6e46', '22430', '%Ellzey%',        'Rep HD-010 = Open States House 10 (CA_0640); https://ellzey.house.gov/about'),
  ('db2251fb-8188-4d17-917f-ade709e5e498', '20239', '%Julie Johnson%', 'Rep HD-115 = Open States House 115 (CA_0640); https://juliejohnson.house.gov/about');

DO $$
DECLARE v_bad text; v_n int;
BEGIN
  SELECT string_agg(r.legiscan_id || ' ' || coalesce(p.full_name, 'missing'), '; ') INTO v_bad
    FROM ca_0645_rows r LEFT JOIN essentials.politicians p ON p.id = r.politician_id
   WHERE p.id IS NULL OR p.full_name NOT LIKE r.name_like;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0645 PRE: politician not the expected person: %', v_bad; END IF;

  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map m JOIN ca_0645_rows r ON r.politician_id = m.politician_id
   WHERE m.id_type = 'openstates' AND m.match_method = 'manual' AND m.source LIKE '%(CA_0640)%';
  IF v_n <> 6 THEN RAISE EXCEPTION 'CA_0645 PRE: % of the 6 CA_0640 Open States rows present', v_n; END IF;

  SELECT string_agg(m.id_value || ' -> ' || m.politician_id || ' (' || m.match_method || ')', '; ') INTO v_bad
    FROM essentials.legislative_politician_id_map m
   WHERE m.id_type = 'legiscan'
     AND (m.id_value IN (SELECT legiscan_id FROM ca_0645_rows) OR m.politician_id IN (SELECT politician_id FROM ca_0645_rows))
     AND NOT (m.match_method = 'manual' AND m.source LIKE '%(CA_0645)');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0645 PRE: LegiScan id or person already mapped: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (politician_id, id_type, id_value, match_method, source, verified_at)
SELECT r.politician_id, 'legiscan', r.legiscan_id, 'manual',
       'manual: TX LegiScan person ' || r.legiscan_id || ' (' || r.page || '), same seat in the 2017-2023 datasets on disk, checked '
       || '2026-12-08; bill-history disk-gaps W5 (CA_0645)',
       now()
  FROM ca_0645_rows r
ON CONFLICT (id_type, id_value) DO NOTHING;

DO $$
DECLARE v_bad text; v_n int;
BEGIN
  SELECT string_agg(r.legiscan_id, ', ') INTO v_bad FROM ca_0645_rows r
   WHERE (SELECT count(*) FROM essentials.legislative_politician_id_map m WHERE m.id_type = 'legiscan' AND m.id_value = r.legiscan_id) <> 1
      OR NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
                      WHERE m.id_type = 'legiscan' AND m.id_value = r.legiscan_id AND m.politician_id = r.politician_id
                        AND m.match_method = 'manual');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0645 POST: not exactly one manual row on the right person for: %', v_bad; END IF;
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map WHERE source LIKE '%(CA_0645)';
  IF v_n <> 6 THEN RAISE EXCEPTION 'CA_0645 POST: % map rows carry the CA_0645 tag, expected 6', v_n; END IF;
  RAISE NOTICE 'CA_0645 OK: Fallon, Gooden, Sylvia Garcia, Crockett, Ellzey and Julie Johnson hold their LegiScan ids (manual)';
END $$;

COMMIT;
