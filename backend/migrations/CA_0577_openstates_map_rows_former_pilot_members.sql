-- CA_0577_openstates_map_rows_former_pilot_members.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-07.
--
-- =============================================================================
-- CA_0577: 4 manual Open States person ids for former pilot-state legislators (bill-history task ID-8, step 4)
-- =============================================================================
-- WHY: as in CA_0569 (same task, batch 1; read its header): Stage 5's idmap.tsv is generated from 'seat',
-- 'id_crosswalk' and 'manual' map rows only. These four members left office in 2026 (seats vacated by CA_0552 and
-- CA_0555), so the seat sync never gave them an Open States id, and their votes and sponsorships (about 19,300 votes
-- in the 2026-11 Open States dump) are not on file. Step 2 had left them out as "stale seats"; Chris Andrews chose
-- on 2026-12-07 to link them: a former member's record is still that member's record. Task card:
-- .planning/todos/2026-12-05-bill-history-26-id8-clear-pilot-id-leads.md.
--
-- CHECK: each row was checked against the legislature's own member records for NAME, CHAMBER and YEARS, and
-- against the Open States record (2026-11 dump extract: person, membership, vote and sponsorship counts).
--
-- ROWS (state, Open States record name [chamber and years of the record] -> our politician; id; official source):
--   UT Trevor Lee [UT House 16, 2023-01-01 to 2026-09-28; 1,891 votes, 26 sponsorships] -> politician 50ed5ba3-8c72-46f8-8369-91d7734908a6
--       ocd-person/3187c9ea-c509-45f3-9eb4-a8ba2d8fd7d9
--       SOURCE: Utah Legislature rosters, https://le.utah.gov/asp/roster/roster.asp?year=2023 and ?year=2026 (read
--       2026-12-07): "Lee, Trevor  Representative  Republican  16"; ?year=2022 lists Stephen G. Handy for House 16
--       and no Lee. Resignation 2026-09-28: Utah House press release (see CA_0555).
--   MS Bo Brown [MS House 70, 2020 to 2026; 5,010 votes, 209 sponsorships] -> politician 6f48d12a-06d5-41f7-ac6f-a2f8155c67cc
--       ocd-person/b8541474-47fd-4dd2-8576-53b7fe911039
--       SOURCE: Mississippi Legislature member file https://billstatus.ls.state.ms.us/members/house/brown_(70th).xml
--       (read 2026-12-07): DISP_NAME "Bo Brown", DISTRICT 70, STRETCH "2020-present". Died 2026-06-08 (CA_0552).
--   MS Juan Barnett [MS Senate 34, 2016 to 2026; 5,608 votes] -> politician f54fcea9-0805-4d0f-af21-9e41ed7a9457
--       ocd-person/fcb35ef2-7463-4f8a-9a8a-3bc45b235ecb
--       SOURCE: https://billstatus.ls.state.ms.us/members/senate/barnett.xml (read 2026-12-07): "Juan Barnett",
--       DISTRICT 34, STRETCH "2016-present". Resigned 2026-08-31 (CA_0552).
--   MS Price Wallace [MS House 77, 2018 to 2026; 6,787 votes, 202 sponsorships] -> politician 67753258-80d1-4dbf-8f00-519caccc21a9
--       ocd-person/35bf01bd-be16-4ce6-b07c-bfff3d25e7e3
--       SOURCE: https://billstatus.ls.state.ms.us/members/house/wallace.xml (read 2026-12-07): "Price Wallace",
--       DISTRICT 77, STRETCH "2018-present". Died 2026-06-03 (CA_0552).
--
-- WHAT THIS DOES: inserts the 4 rows (id_type 'openstates', match_method 'manual'). Overwrites nothing (OLD
--   VALUES: none; every listed id is unheld before the run). Idempotent: a re-run inserts 0 and the gate passes.
-- GATE: PRE — 4 rows, every politician exists, no listed id held by anyone (or, on a re-run, held by the listed
--   politician through this file). POST — every listed row is present, 'manual', with this file's tag in source;
--   exactly 4 map rows carry the tag.
--
-- DRY RUN: node scripts/dry-run-migration.mjs migrations/CA_0577_openstates_map_rows_former_pilot_members.sql
-- Dry run on prod 2026-12-07 (after CA_0569..CA_0575): INSERT 4, gate OK (64 manual openstates rows after), rolled
--   back. Gate controls on tampered copies, each watched failing: Brown's id swapped for Rob Bishop's seat-matched id
--   -> PRE "id already held"; the INSERT made to skip Wallace -> POST "listed row missing".
-- APPLIED: 2026-12-07 on production (apply-migration-file.mjs), on a yes from Chris Andrews. INSERT 4, gate OK.
-- =============================================================================

BEGIN;

CREATE TEMP TABLE ca0577_rows (
  pid uuid NOT NULL, ocd text NOT NULL PRIMARY KEY, state text NOT NULL, record_name text NOT NULL
) ON COMMIT DROP;

INSERT INTO ca0577_rows (pid, ocd, state, record_name) VALUES
  ('50ed5ba3-8c72-46f8-8369-91d7734908a6', 'ocd-person/3187c9ea-c509-45f3-9eb4-a8ba2d8fd7d9', 'UT', 'Trevor Lee'),
  ('6f48d12a-06d5-41f7-ac6f-a2f8155c67cc', 'ocd-person/b8541474-47fd-4dd2-8576-53b7fe911039', 'MS', 'Bo Brown'),
  ('f54fcea9-0805-4d0f-af21-9e41ed7a9457', 'ocd-person/fcb35ef2-7463-4f8a-9a8a-3bc45b235ecb', 'MS', 'Juan Barnett'),
  ('67753258-80d1-4dbf-8f00-519caccc21a9', 'ocd-person/35bf01bd-be16-4ce6-b07c-bfff3d25e7e3', 'MS', 'Price Wallace');

DO $$
DECLARE v_n int; v_bad text;
BEGIN
  SELECT count(*) INTO v_n FROM ca0577_rows;
  IF v_n <> 4 THEN RAISE EXCEPTION 'CA_0577 PRE: list holds % rows, expected 4', v_n; END IF;

  SELECT string_agg(r.state || ' ' || r.record_name, ', ') INTO v_bad
    FROM ca0577_rows r WHERE NOT EXISTS (SELECT 1 FROM essentials.politicians p WHERE p.id = r.pid);
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0577 PRE: politician missing: %', v_bad; END IF;

  SELECT string_agg(r.state || ' ' || r.record_name || ' ' || r.ocd || ' held by ' || m.politician_id || ' (' || m.match_method || ')', '; ')
    INTO v_bad
    FROM ca0577_rows r JOIN essentials.legislative_politician_id_map m
      ON m.id_type = 'openstates' AND m.id_value = r.ocd
   WHERE NOT (m.politician_id = r.pid AND m.match_method = 'manual' AND m.source LIKE '%(CA_0577)');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0577 PRE: id already held: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (politician_id, id_type, id_value, match_method, source, verified_at)
SELECT r.pid, 'openstates', r.ocd, 'manual',
       'manual: ' || r.state || ' Open States record "' || r.record_name || '" checked 2026-12-07 against the legislature''s own member list (name, chamber, years; source per row in the migration header); bill-history ID-8 step 4 (CA_0577)',
       now()
  FROM ca0577_rows r
ON CONFLICT (id_type, id_value) DO NOTHING;

DO $$
DECLARE v_n int; v_bad text;
BEGIN
  SELECT string_agg(r.state || ' ' || r.record_name, ', ') INTO v_bad
    FROM ca0577_rows r
   WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
                      WHERE m.politician_id = r.pid AND m.id_type = 'openstates' AND m.id_value = r.ocd
                        AND m.match_method = 'manual' AND m.source LIKE '%(CA_0577)');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0577 POST: listed row missing: %', v_bad; END IF;

  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map WHERE source LIKE '%(CA_0577)';
  IF v_n <> 4 THEN RAISE EXCEPTION 'CA_0577 POST: % map rows carry the CA_0577 tag, expected 4', v_n; END IF;

  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map WHERE id_type = 'openstates' AND match_method = 'manual';
  RAISE NOTICE 'CA_0577 OK: 4 manual Open States rows in place; % manual openstates rows in the map', v_n;
END $$;

COMMIT;
