-- CA_0681_ut_judkins_openstates_id.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08 (bill-history 4x UT people
-- leads, combined follow-ups run, worker B8).
--
-- =============================================================================
-- CA_0681: a manual Open States person id for Marsha Judkins, Mayor of Provo, former Utah Representative (House 61)
-- =============================================================================
-- WHY: "a record follows the official" (ADR 0010 § 5, amendment 2026-12-05). The Utah backfill (bill-history 4.x UT)
-- skipped her 2021–2024 votes and sponsorships as not held. CA_0624 left her out because provo.gov refused scripts (403).
-- Same pattern as CA_0624 (Kennedy, Harrison). Never by name alone: two official pages, read 2026-12-08:
--   https://le.utah.gov/asp/roster/roster.asp?year=2024 (the Legislature's 2024 roster): "Judkins, Marsha Representative
--     Republican 61" — the chamber and district of the Open States record. Saved as
--     .planning/research/bill-history/followups/ut/pages/le-roster-2024.html.
--   https://www.provo.gov/1292/About-Mayor-Judkins (the City's page of the mayor, read with a browser: curl gets 403):
--     "Mayor Judkins ... represented west Provo for six years as Utah state legislator." House District 61 is west Provo;
--     her Open States memberships run 2018-07-17 to 2025-01-02. Excerpt saved as pages/provo-1292-about-mayor-judkins.txt.
--   Open States ocd-person/cd3aab10-3336-46d5-acb1-084a9e779cf1 "Marsha Judkins" (House, post 61) is the only Judkins in
--   the UT dump. Politician a6225b20-2828-44af-a19b-4683bf3df7eb (Mayor of Provo) holds no Open States id today, and the id
--   is held by no one (gate below). Task card: .planning/todos/2026-12-08-bill-history-4x-ut-people-leads.md.
--
-- WHAT THIS DOES: inserts 1 row (id_type 'openstates', match_method 'manual'). Overwrites nothing (OLD VALUES: none).
--   Idempotent: a re-run inserts 0 and the gate passes.
-- GATE: PRE — the politician exists and is named Judkins and holds no other Open States id; the id is held by no one (or,
--   on a re-run, by her through this file). POST — the row is present, 'manual', tagged; exactly 1 map row carries the tag.
--
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0681_ut_judkins_openstates_id.sql
-- =============================================================================

BEGIN;

DO $$
DECLARE v_name text; v_bad text;
BEGIN
  SELECT full_name INTO v_name FROM essentials.politicians WHERE id = 'a6225b20-2828-44af-a19b-4683bf3df7eb';
  IF v_name IS NULL OR v_name NOT LIKE '%Judkins%' THEN
    RAISE EXCEPTION 'CA_0681 PRE: politician a6225b20 is %, expected Marsha Judkins', coalesce(v_name, 'missing');
  END IF;

  SELECT string_agg(m.id_value || ' -> ' || m.politician_id || ' (' || m.match_method || ')', '; ') INTO v_bad
    FROM essentials.legislative_politician_id_map m
   WHERE m.id_type = 'openstates' AND m.id_value = 'ocd-person/cd3aab10-3336-46d5-acb1-084a9e779cf1'
     AND NOT (m.politician_id = 'a6225b20-2828-44af-a19b-4683bf3df7eb' AND m.match_method = 'manual' AND m.source LIKE '%(CA_0681)');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0681 PRE: id already held: %', v_bad; END IF;

  SELECT string_agg(m.id_value, '; ') INTO v_bad
    FROM essentials.legislative_politician_id_map m
   WHERE m.id_type = 'openstates' AND m.politician_id = 'a6225b20-2828-44af-a19b-4683bf3df7eb'
     AND m.id_value <> 'ocd-person/cd3aab10-3336-46d5-acb1-084a9e779cf1';
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0681 PRE: politician already holds another Open States id: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (politician_id, id_type, id_value, match_method, source, verified_at)
VALUES
  ('a6225b20-2828-44af-a19b-4683bf3df7eb', 'openstates', 'ocd-person/cd3aab10-3336-46d5-acb1-084a9e779cf1', 'manual',
   'manual: UT Open States record "Marsha Judkins" (House 61) checked 2026-12-08 against https://le.utah.gov/asp/roster/roster.asp?year=2024 ("Judkins, Marsha Representative Republican 61") and https://www.provo.gov/1292/About-Mayor-Judkins ("represented west Provo for six years as Utah state legislator"); bill-history 4x UT people leads (CA_0681)',
   now())
ON CONFLICT (id_type, id_value) DO NOTHING;

DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map
   WHERE id_type = 'openstates' AND match_method = 'manual' AND source LIKE '%(CA_0681)'
     AND politician_id = 'a6225b20-2828-44af-a19b-4683bf3df7eb' AND id_value = 'ocd-person/cd3aab10-3336-46d5-acb1-084a9e779cf1';
  IF v_n <> 1 THEN RAISE EXCEPTION 'CA_0681 POST: % of 1 row present', v_n; END IF;
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map WHERE source LIKE '%(CA_0681)';
  IF v_n <> 1 THEN RAISE EXCEPTION 'CA_0681 POST: % map rows carry the CA_0681 tag, expected 1', v_n; END IF;
  RAISE NOTICE 'CA_0681 OK: Marsha Judkins holds her Open States id (manual)';
END $$;

COMMIT;
