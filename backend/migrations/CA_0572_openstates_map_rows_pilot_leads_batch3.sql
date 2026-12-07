-- CA_0572_openstates_map_rows_pilot_leads_batch3.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-06.
--
-- =============================================================================
-- CA_0572: 2 manual Open States person ids for pilot-state legislators (bill-history task ID-8, step 2, batch 3)
-- =============================================================================
-- WHY: as in CA_0569 (same task, batch 1; read its header): Stage 5's idmap.tsv is generated from 'seat',
-- 'id_crosswalk' and 'manual' map rows only, and each row here is a member's second (or third) Open States person,
-- whose votes are not on file until the map holds it. Task card:
-- .planning/todos/2026-12-05-bill-history-26-id8-clear-pilot-id-leads.md.
--
-- CHECK: each row was checked against the legislature's own senator page (its "Legislative Service" line) for NAME,
-- CHAMBER and YEARS, and against the Open States record (2026-11 dump extract). Both members left the Maine Senate in
-- December 2026 and their pages left the live site, so each was read as archived by the Internet Archive (approved
-- by Chris Andrews 2026-12-06). These are second Open States persons (one per chamber) of seat-matched members.
-- Still open after this file: KS Dan Goddard, KS Ron Ryckman HD-78, ME Bernard, Foley, Dana (see CA_0571's header).
--
-- ROWS (state, Open States record name [chamber and years of the record] -> our politician; id; official source):
--   ME Bradlee Thomas Farrin [ME House 111 (to 2018)] -> politician a49f9cab-2681-4003-a4a7-398c569cbaf5
--       ocd-person/09d5d5ad-57b4-4bd5-baaa-3fc07c3ee866
--       SOURCE: Maine Legislature senator page for District 3 as archived 2025-01-20, https://web.archive.org/web/20250120030954/https://www.legislature.maine.gov/district3 : "Sen. Brad Farrin (R-Somerset)", "Legislative Service: Senate 129-132; House 127-128" (House 2014-2018). Maine House committee list https://legislature.maine.gov/house/Committees/CommitteeMembersHouse?Legislature=128 : "Bradlee Thomas Farrin R Somerset". The page left the live site when his Senate term ended in December 2026.
--   ME Mark W. Lawrence [ME House 2 (to 2018)] -> politician 1d61fa5a-1a71-4d45-9cd5-a0ded08ec7f8
--       ocd-person/1c27bf66-8527-4a0c-822a-29e0472394b5
--       SOURCE: Maine Legislature senator page for District 35 as archived 2024-12-10, https://web.archive.org/web/20241210114212/https://legislature.maine.gov/district35 : "Sen. Mark Lawrence (D-York)", "Legislative Service: Senate 116-119, 129-131; House 114-115, 128" (House 128th = 2016-2018). The page left the live site when his Senate term ended in December 2026.
--
-- WHAT THIS DOES: inserts the 2 rows (id_type 'openstates', match_method 'manual'). Overwrites nothing (OLD
--   VALUES: none; every listed id is unheld before the run). Idempotent: a re-run inserts 0 and the gate passes.
-- GATE: PRE — 2 rows, 2 distinct ids, every politician exists, no listed id held by anyone (or, on a re-run, held
--   by the listed politician through this file). POST — every listed row is present, 'manual', with this file's tag
--   in source; exactly 2 map rows carry the tag.
--
-- DRY RUN: node scripts/dry-run-migration.mjs migrations/CA_0572_openstates_map_rows_pilot_leads_batch3.sql
-- Dry run on prod 2026-12-06 (after CA_0569 and CA_0571 were applied): INSERT 2 (list), INSERT 2 (map), gate OK
--   (56 manual openstates rows after), rolled back. Gate controls on tampered copies, each watched failing: Farrin's
--   id swapped for his own seat-matched id -> PRE "id already held"; the INSERT made to skip Lawrence -> POST.
-- APPLIED: 2026-12-06 on production (apply-migration-file.mjs), on a yes from Chris Andrews. INSERT 2, gate OK.
-- =============================================================================

BEGIN;

CREATE TEMP TABLE ca0572_rows (
  pid uuid NOT NULL, ocd text NOT NULL PRIMARY KEY, state text NOT NULL, record_name text NOT NULL
) ON COMMIT DROP;

INSERT INTO ca0572_rows (pid, ocd, state, record_name) VALUES
  ('a49f9cab-2681-4003-a4a7-398c569cbaf5', 'ocd-person/09d5d5ad-57b4-4bd5-baaa-3fc07c3ee866', 'ME', 'Bradlee Thomas Farrin'),
  ('1d61fa5a-1a71-4d45-9cd5-a0ded08ec7f8', 'ocd-person/1c27bf66-8527-4a0c-822a-29e0472394b5', 'ME', 'Mark W. Lawrence');

DO $$
DECLARE v_n int; v_bad text;
BEGIN
  SELECT count(*) INTO v_n FROM ca0572_rows;
  IF v_n <> 2 THEN RAISE EXCEPTION 'CA_0572 PRE: list holds % rows, expected 2', v_n; END IF;

  SELECT string_agg(r.state || ' ' || r.record_name, ', ') INTO v_bad
    FROM ca0572_rows r WHERE NOT EXISTS (SELECT 1 FROM essentials.politicians p WHERE p.id = r.pid);
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0572 PRE: politician missing: %', v_bad; END IF;

  SELECT string_agg(r.state || ' ' || r.record_name || ' ' || r.ocd || ' held by ' || m.politician_id || ' (' || m.match_method || ')', '; ')
    INTO v_bad
    FROM ca0572_rows r JOIN essentials.legislative_politician_id_map m
      ON m.id_type = 'openstates' AND m.id_value = r.ocd
   WHERE NOT (m.politician_id = r.pid AND m.match_method = 'manual' AND m.source LIKE '%(CA_0572)');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0572 PRE: id already held: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (politician_id, id_type, id_value, match_method, source, verified_at)
SELECT r.pid, 'openstates', r.ocd, 'manual',
       'manual: ' || r.state || ' Open States record "' || r.record_name || '" checked 2026-12-06 against the legislature''s own member list (name, chamber, years; source per row in the migration header); bill-history ID-8 step 2 (CA_0572)',
       now()
  FROM ca0572_rows r
ON CONFLICT (id_type, id_value) DO NOTHING;

DO $$
DECLARE v_n int; v_bad text;
BEGIN
  SELECT string_agg(r.state || ' ' || r.record_name, ', ') INTO v_bad
    FROM ca0572_rows r
   WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
                      WHERE m.politician_id = r.pid AND m.id_type = 'openstates' AND m.id_value = r.ocd
                        AND m.match_method = 'manual' AND m.source LIKE '%(CA_0572)');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0572 POST: listed row missing: %', v_bad; END IF;

  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map WHERE source LIKE '%(CA_0572)';
  IF v_n <> 2 THEN RAISE EXCEPTION 'CA_0572 POST: % map rows carry the CA_0572 tag, expected 2', v_n; END IF;

  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map WHERE id_type = 'openstates' AND match_method = 'manual';
  RAISE NOTICE 'CA_0572 OK: 2 manual Open States rows in place; % manual openstates rows in the map', v_n;
END $$;

COMMIT;
