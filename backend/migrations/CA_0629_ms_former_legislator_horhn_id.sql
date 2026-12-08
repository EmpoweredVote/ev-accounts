-- CA_0629_ms_former_legislator_horhn_id.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08 (bill-history 4.x MS, p4 run W3).
--
-- =============================================================================
-- CA_0629: manual Open States person id for John Horhn, former Mississippi senator, now Mayor of Jackson
-- =============================================================================
-- WHY: "a record follows the official" (ADR 0010 § 5, amendment 2026-12-05). The MS backfill (Open States 2017-2024 and
-- specials, bill-history 4.x MS) skips former members we do not hold. Horhn holds an office we track, and his office's own
-- page states his legislative service. Never by name alone: the row names the page read.
--
--   John Horhn (f6784ca0-54d6-4286-97ee-5ea7f7735d7c, Mayor of Jackson)
--     Open States ocd-person/b90d629d-9f8b-421a-88e3-9f72580cdd37 "John Horhn" (Senate District 26, 1993-01-04 to 2025-07-16).
--     https://www.jacksonms.gov/mayor/ (read 2026-12-08): "John Horhn served more than 32 years as a member of the
--     Mississippi Senate ... He served parts of Hinds and Madison Counties in District 26." 7,108 votes, 672 sponsorships
--     in 2017-2025 (dry run). He holds no Open States id today, and the id is held by no one.
--   Not linked: Deborah Butler Dixon (Hinds County Supervisor District 3; House District 63 in the dump): no county page
--   read (follow-up 2026-12-08-bill-history-4x-ms-followups.md).
--
-- WHAT THIS DOES: inserts 1 row (id_type 'openstates', match_method 'manual'). Overwrites nothing (OLD VALUES: none).
--   Idempotent: a re-run inserts 0 and the gate passes.
-- GATE: PRE — the politician exists with the expected name; the id is held by no one (or by this file on a re-run).
--   POST — the row present, 'manual', tagged; exactly 1 map row carries the tag.
--
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0629_ms_former_legislator_horhn_id.sql
-- =============================================================================

BEGIN;

DO $$
DECLARE v_name text; v_bad text;
BEGIN
  SELECT full_name INTO v_name FROM essentials.politicians WHERE id = 'f6784ca0-54d6-4286-97ee-5ea7f7735d7c';
  IF v_name IS NULL OR v_name NOT LIKE '%Horhn%' THEN RAISE EXCEPTION 'CA_0629 PRE: politician f6784ca0 is %, expected Horhn', coalesce(v_name, 'missing'); END IF;
  SELECT string_agg(m.id_value || ' -> ' || m.politician_id || ' (' || m.match_method || ')', '; ') INTO v_bad
    FROM essentials.legislative_politician_id_map m
   WHERE m.id_type = 'openstates' AND m.id_value = 'ocd-person/b90d629d-9f8b-421a-88e3-9f72580cdd37'
     AND NOT (m.match_method = 'manual' AND m.source LIKE '%(CA_0629)');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0629 PRE: id already held: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (politician_id, id_type, id_value, match_method, source, verified_at)
VALUES
  ('f6784ca0-54d6-4286-97ee-5ea7f7735d7c', 'openstates', 'ocd-person/b90d629d-9f8b-421a-88e3-9f72580cdd37', 'manual',
   'manual: MS Open States record "John Horhn" (Senate District 26, 1993-01-04..2025-07-16) checked 2026-12-08 against https://www.jacksonms.gov/mayor/ ("served more than 32 years as a member of the Mississippi Senate ... in District 26"); bill-history 4.x MS (CA_0629)',
   now())
ON CONFLICT (id_type, id_value) DO NOTHING;

DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map
   WHERE id_type = 'openstates' AND match_method = 'manual' AND source LIKE '%(CA_0629)'
     AND politician_id = 'f6784ca0-54d6-4286-97ee-5ea7f7735d7c' AND id_value = 'ocd-person/b90d629d-9f8b-421a-88e3-9f72580cdd37';
  IF v_n <> 1 THEN RAISE EXCEPTION 'CA_0629 POST: % of 1 row present', v_n; END IF;
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map WHERE source LIKE '%(CA_0629)';
  IF v_n <> 1 THEN RAISE EXCEPTION 'CA_0629 POST: % map rows carry the CA_0629 tag, expected 1', v_n; END IF;
  RAISE NOTICE 'CA_0629 OK: Horhn holds his Open States id (manual)';
END $$;

COMMIT;
