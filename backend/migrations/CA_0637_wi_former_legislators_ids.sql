-- CA_0637_wi_former_legislators_ids.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08 (bill-history 4.x WI, p4 run W8).
--
-- =============================================================================
-- CA_0637: manual Open States person ids for two former Wisconsin legislators who now hold an office we track
-- =============================================================================
-- WHY: "a record follows the official" (ADR 0010 § 5, amendment 2026-12-05). The WI backfill (Open States 2017-2022,
-- bill-history 4.x WI) skips former members we do not hold. These two hold an office we track, and their office's own
-- page states their legislative service. Never by name alone: each row names the page read (saved in
-- .planning/research/bill-history/4-wi/pages/).
--
--   Melissa Agard (d0f404ea-5074-4f6b-b87f-83bf20294ae8, Dane County Executive)
--     Open States ocd-person/83cddc19-9686-4ff8-ab25-c006b2148c7b "Melissa Agard" (Senate 16, 2021-01-04 to 2025-01-06).
--     https://exec.countyofdane.com/ (read 2026-12-08): "Agard was first elected to the State Assembly in November 2012, and
--     served five terms in the Wisconsin State Legislature. She was elected to the State Senate in November 2020".
--     184 votes, 301 sponsorships in 2021-2022 (dry run).
--   Thomas P. Tiffany (a8f96324-50ac-4fa1-b57b-47a998306fe8, U.S. Representative, WI-7)
--     Open States ocd-person/63d57eec-eb30-4900-bbac-e7152458077b "Thomas Tiffany" (Senate 12, to 2020-12-31).
--     https://tiffany.house.gov/about (read 2026-12-08): "Prior to his election to Congress, Rep. Tiffany served in the
--     Wisconsin State Assembly and State Senate for the 12th District." 161 sponsorships in 2017-2020 (his votes carry no
--     person id in the dump).
--   Not linked: Scott Fitzgerald (U.S. Rep.; his page states Senate 13th 1995-2021, but his Open States records carry no
--   2017+ row with a person id: nothing to gain here); Sara Rodriguez (Lt. Governor; ltgov.wi.gov did not answer; her 2021
--   votes carry no person id), Cory Mason (Racine mayor; the city page states no state service), Thomas Weatherston (county
--   board; no page read). Follow-up 4x-wi-followups.
--   Neither holds an Open States id today, and neither id is held by anyone (read 2026-12-08).
--
-- WHAT THIS DOES: inserts 2 rows (id_type 'openstates', match_method 'manual'). Overwrites nothing (OLD VALUES: none).
--   Idempotent: a re-run inserts 0 and the gate passes.
-- GATE: PRE — each politician exists with the expected name; each id is held by no one (or by this file on a re-run).
--   POST — the 2 rows present, 'manual', tagged; exactly 2 map rows carry the tag.
--
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0637_wi_former_legislators_ids.sql
-- =============================================================================

BEGIN;

DO $$
DECLARE v_name text; v_bad text;
BEGIN
  SELECT full_name INTO v_name FROM essentials.politicians WHERE id = 'd0f404ea-5074-4f6b-b87f-83bf20294ae8';
  IF v_name IS NULL OR v_name NOT LIKE '%Agard%' THEN RAISE EXCEPTION 'CA_0637 PRE: politician d0f404ea is %, expected Agard', coalesce(v_name, 'missing'); END IF;
  SELECT full_name INTO v_name FROM essentials.politicians WHERE id = 'a8f96324-50ac-4fa1-b57b-47a998306fe8';
  IF v_name IS NULL OR v_name NOT LIKE '%Tiffany%' THEN RAISE EXCEPTION 'CA_0637 PRE: politician a8f96324 is %, expected Tiffany', coalesce(v_name, 'missing'); END IF;

  SELECT string_agg(m.id_value || ' -> ' || m.politician_id || ' (' || m.match_method || ')', '; ') INTO v_bad
    FROM essentials.legislative_politician_id_map m
   WHERE m.id_type = 'openstates' AND m.id_value IN ('ocd-person/83cddc19-9686-4ff8-ab25-c006b2148c7b', 'ocd-person/63d57eec-eb30-4900-bbac-e7152458077b')
     AND NOT (m.match_method = 'manual' AND m.source LIKE '%(CA_0637)');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0637 PRE: id already held: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (politician_id, id_type, id_value, match_method, source, verified_at)
VALUES
  ('d0f404ea-5074-4f6b-b87f-83bf20294ae8', 'openstates', 'ocd-person/83cddc19-9686-4ff8-ab25-c006b2148c7b', 'manual',
   'manual: WI Open States record "Melissa Agard" (Senate 16) checked 2026-12-08 against https://exec.countyofdane.com/ ("Agard was first elected to the State Assembly in November 2012 ... She was elected to the State Senate in November 2020"); bill-history 4.x WI (CA_0637)',
   now()),
  ('a8f96324-50ac-4fa1-b57b-47a998306fe8', 'openstates', 'ocd-person/63d57eec-eb30-4900-bbac-e7152458077b', 'manual',
   'manual: WI Open States record "Thomas Tiffany" (Senate 12) checked 2026-12-08 against https://tiffany.house.gov/about ("Rep. Tiffany served in the Wisconsin State Assembly and State Senate for the 12th District"); bill-history 4.x WI (CA_0637)',
   now())
ON CONFLICT (id_type, id_value) DO NOTHING;

DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map
   WHERE id_type = 'openstates' AND match_method = 'manual' AND source LIKE '%(CA_0637)'
     AND ((politician_id = 'd0f404ea-5074-4f6b-b87f-83bf20294ae8' AND id_value = 'ocd-person/83cddc19-9686-4ff8-ab25-c006b2148c7b')
       OR (politician_id = 'a8f96324-50ac-4fa1-b57b-47a998306fe8' AND id_value = 'ocd-person/63d57eec-eb30-4900-bbac-e7152458077b'));
  IF v_n <> 2 THEN RAISE EXCEPTION 'CA_0637 POST: % of 2 rows present', v_n; END IF;
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map WHERE source LIKE '%(CA_0637)';
  IF v_n <> 2 THEN RAISE EXCEPTION 'CA_0637 POST: % map rows carry the CA_0637 tag, expected 2', v_n; END IF;
  RAISE NOTICE 'CA_0637 OK: Agard and Tiffany hold their Open States ids (manual)';
END $$;

COMMIT;
