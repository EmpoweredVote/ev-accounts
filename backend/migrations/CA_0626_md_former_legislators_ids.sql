-- CA_0626_md_former_legislators_ids.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08 (bill-history 4.x MD, p4 run W3).
--
-- =============================================================================
-- CA_0626: manual Open States person ids for two former Maryland legislators who now hold an office we track
-- =============================================================================
-- WHY: "a record follows the official" (ADR 0010 § 5, amendment 2026-12-05). The MD backfill (Open States 2017-2024,
-- bill-history 4.x MD) skips former members we do not hold. These two hold an office we track, and their office's own
-- page states their legislative service. Never by name alone: each row names the page read.
--
--   Brooke Lierman (b26fb5d2-90eb-4108-8ce5-838df719473d, Comptroller)
--     Open States ocd-person/eeb060ed-561b-4b1d-ad5f-5a982ea47bc6 "Brooke E. Lierman" (House of Delegates, District 46,
--     to 2023-01-11). https://www.marylandcomptroller.gov/about/brooke-lierman.html (read 2026-12-08): "prior to her
--     election as Comptroller, she served for eight years as a member of the House of Delegates representing part of
--     Baltimore City." District 46 is in Baltimore City. 7,623 votes, 736 sponsorships in 2017-2022 (dry run).
--   Sarah Elfreth (87560825-eced-4690-be06-88549f0f83cf, U.S. Representative MD-3)
--     Open States ocd-person/a649f616-ab89-4e4d-bfbe-4335d1d67d1a "Sarah Elfreth" (Senate, District 30,
--     2019-01-09 to 2025-01-01). https://elfreth.house.gov/about (read 2026-12-08): "in 2018, becoming the youngest woman
--     ever elected to the Maryland State Senate" and "her six years serving in the Maryland Senate". 5,298 votes,
--     549 sponsorships in 2019-2024 (dry run).
--   Neither holds an Open States id today, and neither id is held by anyone.
--   Not linked: Dereck E. Davis (Treasurer; ocd-person/cd87b04a, 10 sponsorships in 2021, no votes): the Treasurer's
--   site states no legislative service on a page we could read (follow-up 2026-12-08-bill-history-4x-md-followups.md).
--
-- WHAT THIS DOES: inserts 2 rows (id_type 'openstates', match_method 'manual'). Overwrites nothing (OLD VALUES: none).
--   Idempotent: a re-run inserts 0 and the gate passes.
-- GATE: PRE — each politician exists with the expected name; each id is held by no one (or by this file on a re-run).
--   POST — the 2 rows present, 'manual', tagged; exactly 2 map rows carry the tag.
--
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0626_md_former_legislators_ids.sql
-- =============================================================================

BEGIN;

DO $$
DECLARE v_name text; v_bad text;
BEGIN
  SELECT full_name INTO v_name FROM essentials.politicians WHERE id = 'b26fb5d2-90eb-4108-8ce5-838df719473d';
  IF v_name IS NULL OR v_name NOT LIKE '%Lierman%' THEN RAISE EXCEPTION 'CA_0626 PRE: politician b26fb5d2 is %, expected Lierman', coalesce(v_name, 'missing'); END IF;
  SELECT full_name INTO v_name FROM essentials.politicians WHERE id = '87560825-eced-4690-be06-88549f0f83cf';
  IF v_name IS NULL OR v_name NOT LIKE '%Elfreth%' THEN RAISE EXCEPTION 'CA_0626 PRE: politician 87560825 is %, expected Elfreth', coalesce(v_name, 'missing'); END IF;

  SELECT string_agg(m.id_value || ' -> ' || m.politician_id || ' (' || m.match_method || ')', '; ') INTO v_bad
    FROM essentials.legislative_politician_id_map m
   WHERE m.id_type = 'openstates' AND m.id_value IN ('ocd-person/eeb060ed-561b-4b1d-ad5f-5a982ea47bc6', 'ocd-person/a649f616-ab89-4e4d-bfbe-4335d1d67d1a')
     AND NOT (m.match_method = 'manual' AND m.source LIKE '%(CA_0626)');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0626 PRE: id already held: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (politician_id, id_type, id_value, match_method, source, verified_at)
VALUES
  ('b26fb5d2-90eb-4108-8ce5-838df719473d', 'openstates', 'ocd-person/eeb060ed-561b-4b1d-ad5f-5a982ea47bc6', 'manual',
   'manual: MD Open States record "Brooke E. Lierman" (House District 46, to 2023-01-11) checked 2026-12-08 against https://www.marylandcomptroller.gov/about/brooke-lierman.html ("served for eight years as a member of the House of Delegates representing part of Baltimore City"); bill-history 4.x MD (CA_0626)',
   now()),
  ('87560825-eced-4690-be06-88549f0f83cf', 'openstates', 'ocd-person/a649f616-ab89-4e4d-bfbe-4335d1d67d1a', 'manual',
   'manual: MD Open States record "Sarah Elfreth" (Senate District 30, 2019-01-09..2025-01-01) checked 2026-12-08 against https://elfreth.house.gov/about ("elected to the Maryland State Senate" in 2018; "six years serving in the Maryland Senate"); bill-history 4.x MD (CA_0626)',
   now())
ON CONFLICT (id_type, id_value) DO NOTHING;

DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map
   WHERE id_type = 'openstates' AND match_method = 'manual' AND source LIKE '%(CA_0626)'
     AND ((politician_id = 'b26fb5d2-90eb-4108-8ce5-838df719473d' AND id_value = 'ocd-person/eeb060ed-561b-4b1d-ad5f-5a982ea47bc6')
       OR (politician_id = '87560825-eced-4690-be06-88549f0f83cf' AND id_value = 'ocd-person/a649f616-ab89-4e4d-bfbe-4335d1d67d1a'));
  IF v_n <> 2 THEN RAISE EXCEPTION 'CA_0626 POST: % of 2 rows present', v_n; END IF;
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map WHERE source LIKE '%(CA_0626)';
  IF v_n <> 2 THEN RAISE EXCEPTION 'CA_0626 POST: % map rows carry the CA_0626 tag, expected 2', v_n; END IF;
  RAISE NOTICE 'CA_0626 OK: Lierman and Elfreth hold their Open States ids (manual)';
END $$;

COMMIT;
