-- CA_0670_id_nate_roberts_openstates_id.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08 (combined bill-history
-- follow-ups run, 4.x ID follow-ups item 1, worker B6).
--
-- =============================================================================
-- CA_0670: manual Open States person id for Rep. Nate Roberts (Idaho House 29B), for his 2022-2024 term
-- =============================================================================
-- WHY: ADR 0010 § 5. CA_0628 left Nate Roberts out: his 2027 member page (legislators/c2mi0) says "1st term" and names no
--   earlier service, and the Open States record "Nate Roberts" (29B, 2022-12-01..2024-12-01) is a separate, earlier term,
--   so the weekly seat match cannot pair it. Never by name alone. The legislature's own pages tie the two by its member photo
--   id (KS Goddard CA_0574 pattern); pages and photos saved in .planning/research/bill-history/followups/id/pages/ (sha256 in
--   INDEX.txt), read 2026-12-08:
--     - https://legislature.idaho.gov/legislators/c2mi0/ (our politician's current page, District 29, Seat B) shows
--       sessioninfo/2027/directory/Roberts7864.jpg.
--     - https://legislature.idaho.gov/house/membership/ as archived 2023-02-04 (web.archive.org/web/20230204152736/…): "Nate
--       Roberts (D) … District 29 House Seat B … 1st term", photo sessioninfo/2023/directory/Roberts7864.jpg.
--     - The legislature's 2023, 2024 and 2027 directory files Roberts7864.jpg are byte-identical (sha256 0cf7e616…); the
--       2025 directory has none (he did not serve 2025-2026).
--     - The Open States record's own image is sessioninfo/2023/directory/Roberts7864.jpg; its membership is lower 29B
--       2022-12-01..2024-12-01.
--
--   Nathan "Nate" Roberts (2f78982c-d3f0-51d2-b664-92fc67efee5c, Representative Seat B, District 29, from 2026-12-01)
--     Open States ocd-person/fcadafa6-b26d-4dac-b04c-1d817397f1c7 "Nate Roberts". ~830 votes in 2023-2024.
--   He holds no Open States id today, and the id is held by no one (read 2026-12-08).
--
-- WHAT THIS DOES: inserts 1 row (id_type 'openstates', match_method 'manual'). Overwrites nothing (OLD VALUES: none).
--   Idempotent: a re-run inserts 0 and the gate passes. After it: openstates-import.ts --only-people <id> --sessions 2023,2024.
-- GATE: PRE — the politician exists with the expected name and holds no Open States id; the id is held by no one (or by
--   this file on a re-run). POST — the row present, 'manual', tagged; exactly 1 map row carries the tag.
--
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0670_id_nate_roberts_openstates_id.sql
-- =============================================================================

BEGIN;

DO $$
DECLARE v_name text; v_bad text;
BEGIN
  SELECT full_name INTO v_name FROM essentials.politicians WHERE id = '2f78982c-d3f0-51d2-b664-92fc67efee5c';
  IF v_name IS NULL OR v_name NOT LIKE '%Roberts%' THEN RAISE EXCEPTION 'CA_0670 PRE: politician 2f78982c is %, expected Roberts', coalesce(v_name, 'missing'); END IF;

  SELECT string_agg(m.id_value || ' -> ' || m.politician_id || ' (' || m.match_method || ')', '; ') INTO v_bad
    FROM essentials.legislative_politician_id_map m
   WHERE m.id_type = 'openstates'
     AND (m.id_value = 'ocd-person/fcadafa6-b26d-4dac-b04c-1d817397f1c7' OR m.politician_id = '2f78982c-d3f0-51d2-b664-92fc67efee5c')
     AND NOT (m.match_method = 'manual' AND m.source LIKE '%(CA_0670)');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0670 PRE: id or politician already linked: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (politician_id, id_type, id_value, match_method, source, verified_at)
VALUES
  ('2f78982c-d3f0-51d2-b664-92fc67efee5c', 'openstates', 'ocd-person/fcadafa6-b26d-4dac-b04c-1d817397f1c7', 'manual',
   'manual: ID Open States record "Nate Roberts" (House 29B, 2022-12-01..2024-12-01) checked 2026-12-08: legislature.idaho.gov House membership page (archived 2023-02-04) lists "Nate Roberts (D) District 29 House Seat B" with member photo Roberts7864.jpg, the same (byte-identical) photo his current page https://legislature.idaho.gov/legislators/c2mi0/ shows; 4.x ID follow-ups item 1 (CA_0670)',
   now())
ON CONFLICT (id_type, id_value) DO NOTHING;

DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map
   WHERE id_type = 'openstates' AND match_method = 'manual' AND source LIKE '%(CA_0670)'
     AND politician_id = '2f78982c-d3f0-51d2-b664-92fc67efee5c' AND id_value = 'ocd-person/fcadafa6-b26d-4dac-b04c-1d817397f1c7';
  IF v_n <> 1 THEN RAISE EXCEPTION 'CA_0670 POST: % of 1 row present', v_n; END IF;
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map WHERE source LIKE '%(CA_0670)';
  IF v_n <> 1 THEN RAISE EXCEPTION 'CA_0670 POST: % map rows carry the CA_0670 tag, expected 1', v_n; END IF;
  RAISE NOTICE 'CA_0670 OK: Nate Roberts holds his Open States id (manual)';
END $$;

COMMIT;
