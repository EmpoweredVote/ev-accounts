-- CA_0586_me_openstates_ids_returning_members.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08.
--
-- =============================================================================
-- CA_0586: 2 manual Open States person ids for returning Maine House members (bill-history task 38, Maine)
-- =============================================================================
-- WHY: Austin Theriault (HD 1) and H. Scott Landry (HD 75) were elected 2026-11-03 to the 133rd Legislature and
-- seated as new person rows (2026-11-23). Both served in the 131st Legislature (2023-2024), which we hold as session
-- LegiScan 2013 (e419b4f3-460c-4741-a01e-69cbbf6ea169, crosswalk `openstates+legiscan`: Open States base, LegiScan
-- supplement). Neither has an Open States or LegiScan map row, so none of their 131st votes are on file (the merge
-- attaches Open States votes through `openstates` map rows only). The weekly seat sync cannot link them to their
-- 131st record before Open States lists the 133rd. Task card:
-- .planning/todos/2026-12-07-bill-history-38-sitting-legislators-no-legiscan-id.md (§ Maine — closed).
--
-- CHECK: each row was checked against the Maine House's own member profile (name, district, towns, sessions served)
-- and against the Open States record (2026-11 dump extract: membership post and dates, person name).
--
-- ROWS (Open States record name [record's chamber, seat and years] -> our politician; id; official source):
--   Austin Theriault [ME House 1, 2022-12-07 to 2024-12-05; Fort Kent] -> politician 8d66667b-aa90-43b0-95e6-74a17aa43271
--       ocd-person/7d7f8943-3838-4a5e-87f9-cb5cfc894c10
--       SOURCE: https://legislature.maine.gov/house/house/MemberProfiles/Details/1453 (read 2026-12-08): "Austin
--       Theriault", House District 1, residence Fort Kent, Legislative Service "House: 131, 133".
--   Scott Landry [ME House 75, 2022-12-07 to 2024-12-05 (House 113 before); Chesterville, Farmington]
--       -> politician a49b7aee-f0d5-4211-811d-129ed685f22b
--       ocd-person/5e8c1129-4ab0-403d-9343-51b2529545df
--       SOURCE: https://legislature.maine.gov/house/house/MemberProfiles/Details/1374 (read 2026-12-08): "H. Landry"
--       (list: "H. Scott Landry Jr."), House District 75, residence Farmington, towns Chesterville, Farmington,
--       Legislative Service "House: 129, 130, 131, 133".
--   Neither LegiScan id can be linked: no LegiScan people file for ME 2013 or 2181 is saved (bucket or disk), and a
--   counted download is not allowed tonight. Their votes come from the Open States base (openstates-merge.ts re-run).
--
-- WHAT THIS DOES: inserts the 2 rows (id_type 'openstates', match_method 'manual'). Overwrites nothing (OLD
--   VALUES: none; both ids are unheld before the run, and neither politician has any openstates row). Idempotent:
--   a re-run inserts 0 and the gate passes.
-- GATE: PRE — 2 rows, every politician exists, no listed id held by anyone (or, on a re-run, held by the listed
--   politician through this file), and no listed politician holds another openstates id. POST — every listed row is
--   present, 'manual', with this file's tag in source; exactly 2 map rows carry the tag.
--
-- DRY RUN: node scripts/dry-run-migration.mjs migrations/CA_0586_me_openstates_ids_returning_members.sql
-- Dry run on prod 2026-12-08: INSERT 2, gate OK (87 manual openstates rows after), rolled back. Gate controls on
--   tampered copies, each watched failing: Theriault's id swapped for Faulkingham's seat-matched id -> PRE "id
--   already held"; Landry's row given Faulkingham's politician -> PRE "politician has another Open States id"; the
--   INSERT made to skip Landry -> POST "listed row missing".
-- APPLIED: 2026-12-08 04:38 UTC on production (apply-migration-file.mjs), under Chris Andrews's overnight blanket
--   permission (CI green on PR #1963 first). INSERT 2, gate OK. Then openstates-merge.ts --identifier 131 --no-chamber
--   --prior-rollback rollback-ME-131.jsonl,dupcheck/fix/rollback-ME-131-copies.jsonl --apply: dry run = plan (+1,067
--   votes, only these two people: Theriault 533, Landry 534; Theriault's 3 primary sponsorships + 71 cosponsorships;
--   0 deleted); session read back before/after COMMIT {openstates 75,586, legiscan 3,370}. Rollback of the votes:
--   delete by session_id e419b4f3-… + these two politician_ids (no row was deleted, so the rollback file is empty).
-- =============================================================================

BEGIN;

CREATE TEMP TABLE ca0586_rows (
  pid uuid NOT NULL, ocd text NOT NULL PRIMARY KEY, state text NOT NULL, record_name text NOT NULL
) ON COMMIT DROP;

INSERT INTO ca0586_rows (pid, ocd, state, record_name) VALUES
  ('8d66667b-aa90-43b0-95e6-74a17aa43271', 'ocd-person/7d7f8943-3838-4a5e-87f9-cb5cfc894c10', 'ME', 'Austin Theriault'),
  ('a49b7aee-f0d5-4211-811d-129ed685f22b', 'ocd-person/5e8c1129-4ab0-403d-9343-51b2529545df', 'ME', 'Scott Landry');

DO $$
DECLARE v_n int; v_bad text;
BEGIN
  SELECT count(*) INTO v_n FROM ca0586_rows;
  IF v_n <> 2 THEN RAISE EXCEPTION 'CA_0586 PRE: list holds % rows, expected 2', v_n; END IF;

  SELECT string_agg(r.state || ' ' || r.record_name, ', ') INTO v_bad
    FROM ca0586_rows r WHERE NOT EXISTS (SELECT 1 FROM essentials.politicians p WHERE p.id = r.pid);
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0586 PRE: politician missing: %', v_bad; END IF;

  SELECT string_agg(r.state || ' ' || r.record_name || ' ' || r.ocd || ' held by ' || m.politician_id || ' (' || m.match_method || ')', '; ')
    INTO v_bad
    FROM ca0586_rows r JOIN essentials.legislative_politician_id_map m
      ON m.id_type = 'openstates' AND m.id_value = r.ocd
   WHERE NOT (m.politician_id = r.pid AND m.match_method = 'manual' AND m.source LIKE '%(CA_0586)');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0586 PRE: id already held: %', v_bad; END IF;

  SELECT string_agg(r.record_name || ' already holds ' || m.id_value || ' (' || m.match_method || ')', '; ')
    INTO v_bad
    FROM ca0586_rows r JOIN essentials.legislative_politician_id_map m
      ON m.politician_id = r.pid AND m.id_type = 'openstates' AND m.id_value <> r.ocd;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0586 PRE: politician has another Open States id: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (politician_id, id_type, id_value, match_method, source, verified_at)
SELECT r.pid, 'openstates', r.ocd, 'manual',
       'manual: ' || r.state || ' Open States record "' || r.record_name || '" checked 2026-12-08 against the Maine House member profile (name, district, towns, sessions served; source per row in the migration header); bill-history task 38 Maine (CA_0586)',
       now()
  FROM ca0586_rows r
ON CONFLICT (id_type, id_value) DO NOTHING;

DO $$
DECLARE v_n int; v_bad text;
BEGIN
  SELECT string_agg(r.state || ' ' || r.record_name, ', ') INTO v_bad
    FROM ca0586_rows r
   WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
                      WHERE m.politician_id = r.pid AND m.id_type = 'openstates' AND m.id_value = r.ocd
                        AND m.match_method = 'manual' AND m.source LIKE '%(CA_0586)');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0586 POST: listed row missing: %', v_bad; END IF;

  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map WHERE source LIKE '%(CA_0586)';
  IF v_n <> 2 THEN RAISE EXCEPTION 'CA_0586 POST: % map rows carry the CA_0586 tag, expected 2', v_n; END IF;

  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map WHERE id_type = 'openstates' AND match_method = 'manual';
  RAISE NOTICE 'CA_0586 OK: 2 manual Open States rows in place; % manual openstates rows in the map', v_n;
END $$;

COMMIT;
