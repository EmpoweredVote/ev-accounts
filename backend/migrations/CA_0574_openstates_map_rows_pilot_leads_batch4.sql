-- CA_0574_openstates_map_rows_pilot_leads_batch4.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-06.
--
-- =============================================================================
-- CA_0574: 1 manual Open States person id for pilot-state legislators (bill-history task ID-8, step 2, batch 4)
-- =============================================================================
-- WHY: as in CA_0569 (same task, batch 1; read its header): Stage 5's idmap.tsv is generated from 'seat',
-- 'id_crosswalk' and 'manual' map rows only, and each row here is a member's second (or third) Open States person,
-- whose votes are not on file until the map holds it. Task card:
-- .planning/todos/2026-12-05-bill-history-26-id8-clear-pilot-id-leads.md.
--
-- CHECK: the row was checked against the Kansas Legislature's own member pages for NAME, CHAMBER and YEARS, and
-- against the Open States record (2026-11 dump extract). kslegislature.gov refuses automated page reads, so the
-- 2019-2020 page was read as archived by the Internet Archive and the two member photos were read from the
-- legislature's static image folder (both approved by Chris Andrews 2026-12-06). Kansas issues a new member id on a
-- chamber move, so the photos are what join Senator Dan Goddard (SD-15, 2017-2020) to Rep. Dan Goddard (HD-7, 2023-).
-- Decided elsewhere: KS Ron Ryckman HD-78 is REFUSED — the legislature's 2021-2022 House page lists
-- rep_ryckman_jr_ron_1 (Ron Ryckman Jr.) while its 2021-2022 Senate page lists Senator Ronald Ryckman, District 38:
-- two men in office at once. Still open: ME Bernard, Foley, Dana.
--
-- ROWS (state, Open States record name [chamber and years of the record] -> our politician; id; official source):
--   KS Dan Goddard [KS Senate 15 (votes 2017-2020)] -> politician 723b9496-b508-4c04-a43a-46be581afe45
--       ocd-person/804bbf3c-f3b3-4666-a50a-d55f3716f741
--       SOURCE: Kansas Legislature member page as archived, https://web.archive.org/web/2022/https://www.kslegislature.gov/li_2020/b2019_20/members/sen_goddard_dan_1/ : "Senator Dan Goddard", 2019-2020, District 15. Kansas gives a new member id on a move between chambers, so the two pages were joined by the legislature's own photos: https://www.kslegislature.gov/static/li_pics/sen_goddard_dan_1.jpg (camera date 2016-12-06) and .../rep_goddard_dan_1.jpg show the same man (compared by eye 2026-12-06); his House page (pages/rep_goddard_dan_1.html in the KS pilot, read 2026-11-18) gives "House - District 7, Labette County", and Senate 15 included Labette County (Parsons).
--
-- WHAT THIS DOES: inserts the 1 row (id_type 'openstates', match_method 'manual'). Overwrites nothing (OLD
--   VALUES: none; every listed id is unheld before the run). Idempotent: a re-run inserts 0 and the gate passes.
-- GATE: PRE — 1 row, 1 distinct ids, every politician exists, no listed id held by anyone (or, on a re-run, held
--   by the listed politician through this file). POST — every listed row is present, 'manual', with this file's tag
--   in source; exactly 1 map rows carry the tag.
--
-- DRY RUN: node scripts/dry-run-migration.mjs migrations/CA_0574_openstates_map_rows_pilot_leads_batch4.sql
-- Dry run on prod 2026-12-06 (after CA_0569, CA_0571, CA_0572 were applied): INSERT 1, gate OK (57 manual
--   openstates rows after), rolled back. Gate controls on tampered copies, each watched failing: his id swapped for
--   his own seat-matched id -> PRE "id already held"; the INSERT made to skip the row -> POST.
-- APPLIED: 2026-12-06 on production (apply-migration-file.mjs), on a yes from Chris Andrews. INSERT 1, gate OK.
-- =============================================================================

BEGIN;

CREATE TEMP TABLE ca0574_rows (
  pid uuid NOT NULL, ocd text NOT NULL PRIMARY KEY, state text NOT NULL, record_name text NOT NULL
) ON COMMIT DROP;

INSERT INTO ca0574_rows (pid, ocd, state, record_name) VALUES
  ('723b9496-b508-4c04-a43a-46be581afe45', 'ocd-person/804bbf3c-f3b3-4666-a50a-d55f3716f741', 'KS', 'Dan Goddard');

DO $$
DECLARE v_n int; v_bad text;
BEGIN
  SELECT count(*) INTO v_n FROM ca0574_rows;
  IF v_n <> 1 THEN RAISE EXCEPTION 'CA_0574 PRE: list holds % rows, expected 1', v_n; END IF;

  SELECT string_agg(r.state || ' ' || r.record_name, ', ') INTO v_bad
    FROM ca0574_rows r WHERE NOT EXISTS (SELECT 1 FROM essentials.politicians p WHERE p.id = r.pid);
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0574 PRE: politician missing: %', v_bad; END IF;

  SELECT string_agg(r.state || ' ' || r.record_name || ' ' || r.ocd || ' held by ' || m.politician_id || ' (' || m.match_method || ')', '; ')
    INTO v_bad
    FROM ca0574_rows r JOIN essentials.legislative_politician_id_map m
      ON m.id_type = 'openstates' AND m.id_value = r.ocd
   WHERE NOT (m.politician_id = r.pid AND m.match_method = 'manual' AND m.source LIKE '%(CA_0574)');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0574 PRE: id already held: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (politician_id, id_type, id_value, match_method, source, verified_at)
SELECT r.pid, 'openstates', r.ocd, 'manual',
       'manual: ' || r.state || ' Open States record "' || r.record_name || '" checked 2026-12-06 against the legislature''s own member list (name, chamber, years; source per row in the migration header); bill-history ID-8 step 2 (CA_0574)',
       now()
  FROM ca0574_rows r
ON CONFLICT (id_type, id_value) DO NOTHING;

DO $$
DECLARE v_n int; v_bad text;
BEGIN
  SELECT string_agg(r.state || ' ' || r.record_name, ', ') INTO v_bad
    FROM ca0574_rows r
   WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
                      WHERE m.politician_id = r.pid AND m.id_type = 'openstates' AND m.id_value = r.ocd
                        AND m.match_method = 'manual' AND m.source LIKE '%(CA_0574)');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0574 POST: listed row missing: %', v_bad; END IF;

  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map WHERE source LIKE '%(CA_0574)';
  IF v_n <> 1 THEN RAISE EXCEPTION 'CA_0574 POST: % map rows carry the CA_0574 tag, expected 1', v_n; END IF;

  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map WHERE id_type = 'openstates' AND match_method = 'manual';
  RAISE NOTICE 'CA_0574 OK: 1 manual Open States row in place; % manual openstates rows in the map', v_n;
END $$;

COMMIT;
