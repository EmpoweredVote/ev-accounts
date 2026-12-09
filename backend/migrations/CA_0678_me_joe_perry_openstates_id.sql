-- CA_0678_me_joe_perry_openstates_id.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08 (bill-history 4.x ME follow-ups item 2,
-- combined follow-ups run, worker A6).
--
-- =============================================================================
-- CA_0678: manual Open States person id for Maine State Treasurer Joseph C. "Joe" Perry (former Representative, Bangor)
-- =============================================================================
-- WHY: "a record follows the official" (ADR 0010 § 5, amendment 2026-12-05). The ME backfill (4.x ME) left Perry for a follow-up:
-- the treasurer's "about" page answered 404. Never by name alone: Maine has two Perrys in the 130th/131st House (Joe and Anne).
--
--   Joseph C. Perry (07dea81a-1a26-4428-b871-8de115e050f0, Maine State Treasurer)
--     Open States ocd-person/2ae3e4e2-70c7-4855-bcd3-fab9b0da5c09 "Joe Perry" (House, 2019-03-14..2025-01-27; towns Orono (part),
--     Veazie, Bangor (part), Brewer (part); 2026-11 dump).
--     https://www.maine.gov/treasurer/about-us/treasurers-biography (read 2026-12-08): "Joe Perry was elected State Treasurer in
--     December of 2024 by a Joint Convention of the House and Senate. Joe was first elected to the Maine House in 1996 and served
--     20 years in the Maine Legislature ... Joe grew up in Veazie Maine ... a neighborhood market near his home in Bangor".
--     Open States' House membership ends 2025-01-27, after his election as Treasurer. Copy:
--     .planning/research/bill-history/followups/me/pages/perry-treasurer-bio.html.
--   Same person as his stored LegiScan id (legiscan 8768, 'name' row): on 527 roll calls of the 131st paired by bill + date + yea +
--   nay, LegiScan 8768's 527 positions equal Open States' Joe Perry's on all 527; Anne Perry's differ on 95
--   (followups/me/perry-check.py). So the person behind both ids is the one politician row.
--   The Open States id is held by no one today; Perry holds no Open States id today.
--   Expected gain (dry run): 23 sponsorships in the 130th; the dump gives him no votes with an id.
--
-- WHAT THIS DOES: inserts 1 row (id_type 'openstates', match_method 'manual'). Overwrites nothing (OLD VALUES: none).
--   Idempotent: a re-run inserts 0 and the gate passes.
-- GATE: PRE — the politician exists with the expected name and holds legiscan 8768; the id is held by no one (or by this file).
--   POST — the row present, 'manual', tagged; exactly 1 map row carries the tag.
--
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0678_me_joe_perry_openstates_id.sql
-- =============================================================================

BEGIN;

DO $$
DECLARE v_name text; v_bad text; v_ls int;
BEGIN
  SELECT full_name INTO v_name FROM essentials.politicians WHERE id = '07dea81a-1a26-4428-b871-8de115e050f0';
  IF v_name IS NULL OR v_name NOT LIKE 'Joseph%Perry' THEN RAISE EXCEPTION 'CA_0678 PRE: politician 07dea81a is %, expected Joseph C. Perry', coalesce(v_name, 'missing'); END IF;
  SELECT count(*) INTO v_ls FROM essentials.legislative_politician_id_map
   WHERE politician_id = '07dea81a-1a26-4428-b871-8de115e050f0' AND id_type = 'legiscan' AND id_value = '8768';
  IF v_ls <> 1 THEN RAISE EXCEPTION 'CA_0678 PRE: 07dea81a holds legiscan 8768 % times, expected 1', v_ls; END IF;

  SELECT string_agg(m.id_value || ' -> ' || m.politician_id || ' (' || m.match_method || ')', '; ') INTO v_bad
    FROM essentials.legislative_politician_id_map m
   WHERE m.id_type = 'openstates'
     AND (m.id_value = 'ocd-person/2ae3e4e2-70c7-4855-bcd3-fab9b0da5c09' OR m.politician_id = '07dea81a-1a26-4428-b871-8de115e050f0')
     AND NOT (m.match_method = 'manual' AND m.source LIKE '%(CA_0678)');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0678 PRE: id or person already linked: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (politician_id, id_type, id_value, match_method, source, verified_at)
VALUES
  ('07dea81a-1a26-4428-b871-8de115e050f0', 'openstates', 'ocd-person/2ae3e4e2-70c7-4855-bcd3-fab9b0da5c09', 'manual',
   'manual: ME Open States record "Joe Perry" (House, 2019-03-14..2025-01-27, Bangor/Orono/Veazie/Brewer) checked 2026-12-08 against https://www.maine.gov/treasurer/about-us/treasurers-biography ("elected State Treasurer in December of 2024 ... first elected to the Maine House in 1996 and served 20 years in the Maine Legislature"; home in Bangor) and against legiscan 8768 (527 of 527 paired 131st votes equal); bill-history 4.x ME follow-ups (CA_0678)',
   now())
ON CONFLICT (id_type, id_value) DO NOTHING;

DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map
   WHERE id_type = 'openstates' AND match_method = 'manual' AND source LIKE '%(CA_0678)'
     AND politician_id = '07dea81a-1a26-4428-b871-8de115e050f0' AND id_value = 'ocd-person/2ae3e4e2-70c7-4855-bcd3-fab9b0da5c09';
  IF v_n <> 1 THEN RAISE EXCEPTION 'CA_0678 POST: % of 1 row present', v_n; END IF;
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map WHERE source LIKE '%(CA_0678)';
  IF v_n <> 1 THEN RAISE EXCEPTION 'CA_0678 POST: % map rows carry the CA_0678 tag, expected 1', v_n; END IF;
  RAISE NOTICE 'CA_0678 OK: Joseph C. Perry holds his Open States id (manual)';
END $$;

COMMIT;
