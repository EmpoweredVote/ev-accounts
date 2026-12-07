-- CA_0575_openstates_map_rows_pilot_leads_batch5.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-06.
--
-- =============================================================================
-- CA_0575: 3 manual Open States person ids for pilot-state legislators (bill-history task ID-8, step 2, batch 5)
-- =============================================================================
-- WHY: as in CA_0569 (same task, batch 1; read its header): Stage 5's idmap.tsv is generated from 'seat',
-- 'id_crosswalk' and 'manual' map rows only, and each row here is a member's second (or third) Open States person,
-- whose votes are not on file until the map holds it. Task card:
-- .planning/todos/2026-12-05-bill-history-26-id8-clear-pilot-id-leads.md.
--
-- CHECK: each row was checked against the Maine Legislature's own member pages for NAME, CHAMBER and YEARS, and
-- against the Open States record (2026-11 dump extract). All three have left office and their pages have left the
-- live site, so each was read as archived by the Internet Archive (approved by Chris Andrews 2026-12-06). Foley's
-- Senate record was joined to his House page by the legislature's own photos (as CA_0574 did for KS Goddard).
-- With this file every map-row lead of ID-8 step 2 is decided (see CA_0569 and CA_0574 for the refusals).
--
-- ROWS (state, Open States record name [chamber and years of the record] -> our politician; id; official source):
--   ME Robert Foley [ME Senate 34 (to 2020)] -> politician 4025a524-5e29-4c04-9026-009ba23878e5
--       ocd-person/f505499c-36f6-4e16-a667-a3179cb0a3c4
--       SOURCE: Maine House member page as archived 2025-12-10, https://web.archive.org/web/20251210202942/https://legislature.maine.gov/house/house/MemberProfiles/Details/64 : "State Representative Robert A. Foley" (R - Wells), "Legislative Service: House: 127th, 128th, 132nd" (a House page lists House service only). The Senate record's photo is the legislature's own https://legislature.maine.gov/uploads/visual_edit/folera.jpg ("Foley, R. A."); compared by eye 2026-12-06 with his House photo .../MemberProfiles/07a67366-..._rfoley-2024.jpg: the same man. Senate District 34 includes Wells (archived district34 page, Legislative Service line). Open States' own membership for his seat-matched record (House 145 2018-2020) is wrong; the Senate record covers those years.
--   ME Susan Bernard [ME House 149 (votes 2021-2022)] -> politician 4fcdb98d-b61f-499d-8d19-8f9462c907dd
--       ocd-person/a88e5460-4d48-4035-97bd-d963e21e42f3
--       SOURCE: Maine Legislature senator page for District 1 as archived 2026-01-09, https://web.archive.org/web/20260109071649/https://legislature.maine.gov/DIstrict1 : "Sen. Susan Bernard (R-Aroostook)", "Legislative Service: Senate 132; House 130" (House 2020-2022). The page left the live site when her Senate term ended in December 2026.
--   ME Aaron Dana [ME House, Passamaquoddy Tribe tribal seat (from 2022)] -> politician ed5db0ed-0341-4036-836e-de3788aa3098
--       ocd-person/906cd606-c6ff-41e5-87a6-e038b711fa61
--       SOURCE: Maine House member page as archived 2026-01-14, https://web.archive.org/web/20260114172846/https://www.legislature.maine.gov/house/house/MemberProfiles/Details/1507 : "Tribal Representative Aaron M. Dana", Passamaquoddy Tribe, "Legislative Service: House: 131st, 132nd". He left the seat 2026-12-01 (our term end; Brian Reynolds is the tribal representative on the current House list). The seat sync never paired him: our seat label "Non-Voting Tribal Member - Passamaquoddy Tribe" does not fold to Open States' seat key "passamaquoddytribe".
--
-- WHAT THIS DOES: inserts the 3 rows (id_type 'openstates', match_method 'manual'). Overwrites nothing (OLD
--   VALUES: none; every listed id is unheld before the run). Idempotent: a re-run inserts 0 and the gate passes.
-- GATE: PRE — 3 rows, 3 distinct ids, every politician exists, no listed id held by anyone (or, on a re-run, held
--   by the listed politician through this file). POST — every listed row is present, 'manual', with this file's tag
--   in source; exactly 3 map rows carry the tag.
--
-- DRY RUN: node scripts/dry-run-migration.mjs migrations/CA_0575_openstates_map_rows_pilot_leads_batch5.sql
-- Dry run on prod 2026-12-06 (after CA_0569, CA_0571, CA_0572; CA_0574 not yet applied): INSERT 3, gate OK (59
--   manual openstates rows after), rolled back. Gate controls on tampered copies, each watched failing: Dana's id
--   swapped for Bernard's seat-matched id -> PRE "id already held"; the INSERT made to skip Bernard -> POST.
-- APPLIED: 2026-12-06 on production (apply-migration-file.mjs), on a yes from Chris Andrews. INSERT 3, gate OK.
-- =============================================================================

BEGIN;

CREATE TEMP TABLE ca0575_rows (
  pid uuid NOT NULL, ocd text NOT NULL PRIMARY KEY, state text NOT NULL, record_name text NOT NULL
) ON COMMIT DROP;

INSERT INTO ca0575_rows (pid, ocd, state, record_name) VALUES
  ('4025a524-5e29-4c04-9026-009ba23878e5', 'ocd-person/f505499c-36f6-4e16-a667-a3179cb0a3c4', 'ME', 'Robert Foley'),
  ('4fcdb98d-b61f-499d-8d19-8f9462c907dd', 'ocd-person/a88e5460-4d48-4035-97bd-d963e21e42f3', 'ME', 'Susan Bernard'),
  ('ed5db0ed-0341-4036-836e-de3788aa3098', 'ocd-person/906cd606-c6ff-41e5-87a6-e038b711fa61', 'ME', 'Aaron Dana');

DO $$
DECLARE v_n int; v_bad text;
BEGIN
  SELECT count(*) INTO v_n FROM ca0575_rows;
  IF v_n <> 3 THEN RAISE EXCEPTION 'CA_0575 PRE: list holds % rows, expected 3', v_n; END IF;

  SELECT string_agg(r.state || ' ' || r.record_name, ', ') INTO v_bad
    FROM ca0575_rows r WHERE NOT EXISTS (SELECT 1 FROM essentials.politicians p WHERE p.id = r.pid);
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0575 PRE: politician missing: %', v_bad; END IF;

  SELECT string_agg(r.state || ' ' || r.record_name || ' ' || r.ocd || ' held by ' || m.politician_id || ' (' || m.match_method || ')', '; ')
    INTO v_bad
    FROM ca0575_rows r JOIN essentials.legislative_politician_id_map m
      ON m.id_type = 'openstates' AND m.id_value = r.ocd
   WHERE NOT (m.politician_id = r.pid AND m.match_method = 'manual' AND m.source LIKE '%(CA_0575)');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0575 PRE: id already held: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (politician_id, id_type, id_value, match_method, source, verified_at)
SELECT r.pid, 'openstates', r.ocd, 'manual',
       'manual: ' || r.state || ' Open States record "' || r.record_name || '" checked 2026-12-06 against the legislature''s own member list (name, chamber, years; source per row in the migration header); bill-history ID-8 step 2 (CA_0575)',
       now()
  FROM ca0575_rows r
ON CONFLICT (id_type, id_value) DO NOTHING;

DO $$
DECLARE v_n int; v_bad text;
BEGIN
  SELECT string_agg(r.state || ' ' || r.record_name, ', ') INTO v_bad
    FROM ca0575_rows r
   WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
                      WHERE m.politician_id = r.pid AND m.id_type = 'openstates' AND m.id_value = r.ocd
                        AND m.match_method = 'manual' AND m.source LIKE '%(CA_0575)');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0575 POST: listed row missing: %', v_bad; END IF;

  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map WHERE source LIKE '%(CA_0575)';
  IF v_n <> 3 THEN RAISE EXCEPTION 'CA_0575 POST: % map rows carry the CA_0575 tag, expected 3', v_n; END IF;

  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map WHERE id_type = 'openstates' AND match_method = 'manual';
  RAISE NOTICE 'CA_0575 OK: 3 manual Open States rows in place; % manual openstates rows in the map', v_n;
END $$;

COMMIT;
