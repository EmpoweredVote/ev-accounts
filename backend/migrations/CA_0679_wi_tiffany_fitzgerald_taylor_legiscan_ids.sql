-- CA_0679_wi_tiffany_fitzgerald_taylor_legiscan_ids.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08 (bill-history 9x WI people
-- leads, combined follow-ups run, worker B7).
--
-- =============================================================================
-- CA_0679: LegiScan person ids for three former Wisconsin legislators who now hold an office we track
-- =============================================================================
-- WHY: "a record follows the official" (ADR 0010 § 5). The WI LegiScan supplement from disk (2017 Regular, the 2017-2018
-- specials, 2019) skipped them as not held (disk-gaps/wi/people-skipped.tsv). Each holds an office we track, and that office's
-- own page states the legislative service; the seat agrees with LegiScan's record. Never by name alone. Pages saved with sha256
-- in .planning/research/bill-history/followups/wi/pages/INDEX.txt. Their Open States records carry no WI sponsorship or vote
-- with a person id in the 2026-11 dump (Tiffany already holds his, CA_0637), so no openstates row is added.
--
--   Thomas P. Tiffany (a8f96324-50ac-4fa1-b57b-47a998306fe8, U.S. Representative, WI-7)
--     LegiScan 12301 "Thomas Tiffany", Sen SD-012: 390 member votes, 321 sponsorships. https://tiffany.house.gov/about (read
--     2026-12-08): "Rep. Tiffany served in the Wisconsin State Assembly and State Senate for the 12th District."
--   Scott Fitzgerald (7e2ff82b-e665-422f-a6b9-ee65682b1f6d, U.S. Representative, WI-5)
--     LegiScan 3920 "Scott Fitzgerald", Sen SD-013: 390 member votes, 81 sponsorships. https://fitzgerald.house.gov/about (read
--     2026-12-08): "Fitzgerald served in the Wisconsin State Senate representing the 13th District from 1995 to 2021."
--   Chris Taylor (8fbc6ee0-b0e9-400b-9a7a-3283757a07ab, Justice, Wisconsin Supreme Court)
--     LegiScan 13308 "Chris Taylor", Rep HD-076, in the 2017 and 2019 datasets: 533 member votes, 1,332 sponsorships.
--     https://www.wicourts.gov/courts/supreme/justices/taylor.htm (read 2026-12-08): "Before becoming a judge, she served in the
--     Wisconsin State Assembly from 2011 to 2020." The page names no district; LegiScan's record falls inside those years, and
--     the Assembly had one Chris Taylor then (one LegiScan record in every WI dataset 2017-2019).
--   None of the three holds a legiscan row today, and none of the three ids is held by anyone (read 2026-12-08).
--
-- WHAT THIS DOES: inserts 3 rows (id_type 'legiscan', match_method 'manual'). Overwrites nothing (OLD VALUES: none).
--   Idempotent: a re-run inserts 0 and the gate passes.
-- GATE: PRE — each politician exists with the expected name and holds no legiscan row except this file's; each id is held by
--   no one but this file. POST — the 3 rows present, 'manual', tagged; exactly 3 map rows carry the tag.
-- AFTER: legiscan-supplement.ts --no-chamber re-runs for WI 2017 Regular, the 2017-2018 specials and 2019.
--
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0679_wi_tiffany_fitzgerald_taylor_legiscan_ids.sql
-- =============================================================================

BEGIN;

DO $$
DECLARE v_name text; v_bad text;
BEGIN
  SELECT full_name INTO v_name FROM essentials.politicians WHERE id = 'a8f96324-50ac-4fa1-b57b-47a998306fe8';
  IF v_name IS DISTINCT FROM 'Thomas P. Tiffany' THEN RAISE EXCEPTION 'CA_0679 PRE: politician a8f96324 is %, expected Thomas P. Tiffany', coalesce(v_name, 'missing'); END IF;
  SELECT full_name INTO v_name FROM essentials.politicians WHERE id = '7e2ff82b-e665-422f-a6b9-ee65682b1f6d';
  IF v_name IS DISTINCT FROM 'Scott Fitzgerald' THEN RAISE EXCEPTION 'CA_0679 PRE: politician 7e2ff82b is %, expected Scott Fitzgerald', coalesce(v_name, 'missing'); END IF;
  SELECT full_name INTO v_name FROM essentials.politicians WHERE id = '8fbc6ee0-b0e9-400b-9a7a-3283757a07ab';
  IF v_name IS DISTINCT FROM 'Chris Taylor' THEN RAISE EXCEPTION 'CA_0679 PRE: politician 8fbc6ee0 is %, expected Chris Taylor', coalesce(v_name, 'missing'); END IF;

  SELECT string_agg(m.id_type || ' ' || m.id_value || ' -> ' || m.politician_id || ' (' || m.match_method || ')', '; ') INTO v_bad
    FROM essentials.legislative_politician_id_map m
   WHERE m.id_type = 'legiscan'
     AND (m.id_value IN ('12301', '3920', '13308')
       OR m.politician_id IN ('a8f96324-50ac-4fa1-b57b-47a998306fe8', '7e2ff82b-e665-422f-a6b9-ee65682b1f6d', '8fbc6ee0-b0e9-400b-9a7a-3283757a07ab'))
     AND NOT (m.match_method = 'manual' AND m.source LIKE '%(CA_0679)');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0679 PRE: id or person already held: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (politician_id, id_type, id_value, match_method, source, verified_at)
VALUES
  ('a8f96324-50ac-4fa1-b57b-47a998306fe8', 'legiscan', '12301', 'manual',
   'manual: WI LegiScan person 12301 "Thomas Tiffany" (Sen SD-012) checked 2026-12-08 against https://tiffany.house.gov/about ("served in the Wisconsin State Assembly and State Senate for the 12th District"); bill-history 9x WI people leads (CA_0679)',
   now()),
  ('7e2ff82b-e665-422f-a6b9-ee65682b1f6d', 'legiscan', '3920', 'manual',
   'manual: WI LegiScan person 3920 "Scott Fitzgerald" (Sen SD-013) checked 2026-12-08 against https://fitzgerald.house.gov/about ("served in the Wisconsin State Senate representing the 13th District from 1995 to 2021"); bill-history 9x WI people leads (CA_0679)',
   now()),
  ('8fbc6ee0-b0e9-400b-9a7a-3283757a07ab', 'legiscan', '13308', 'manual',
   'manual: WI LegiScan person 13308 "Chris Taylor" (Rep HD-076, 2017-2019) checked 2026-12-08 against https://www.wicourts.gov/courts/supreme/justices/taylor.htm ("served in the Wisconsin State Assembly from 2011 to 2020"); bill-history 9x WI people leads (CA_0679)',
   now())
ON CONFLICT (id_type, id_value) DO NOTHING;

DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map
   WHERE id_type = 'legiscan' AND match_method = 'manual' AND source LIKE '%(CA_0679)'
     AND ((politician_id = 'a8f96324-50ac-4fa1-b57b-47a998306fe8' AND id_value = '12301')
       OR (politician_id = '7e2ff82b-e665-422f-a6b9-ee65682b1f6d' AND id_value = '3920')
       OR (politician_id = '8fbc6ee0-b0e9-400b-9a7a-3283757a07ab' AND id_value = '13308'));
  IF v_n <> 3 THEN RAISE EXCEPTION 'CA_0679 POST: % of 3 rows present', v_n; END IF;
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map WHERE source LIKE '%(CA_0679)';
  IF v_n <> 3 THEN RAISE EXCEPTION 'CA_0679 POST: % map rows carry the CA_0679 tag, expected 3', v_n; END IF;
  RAISE NOTICE 'CA_0679 OK: Tiffany, Fitzgerald and Taylor hold their LegiScan ids (manual)';
END $$;

COMMIT;
