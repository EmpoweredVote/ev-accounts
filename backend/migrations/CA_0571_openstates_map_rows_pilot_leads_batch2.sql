-- CA_0571_openstates_map_rows_pilot_leads_batch2.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-06.
--
-- =============================================================================
-- CA_0571: 8 manual Open States person ids for pilot-state legislators (bill-history task ID-8, step 2, batch 2)
-- =============================================================================
-- WHY: as in CA_0569 (same task, batch 1; read its header): Stage 5's idmap.tsv is generated from 'seat',
-- 'id_crosswalk' and 'manual' map rows only, and each row here is a member's second (or third) Open States person,
-- whose votes are not on file until the map holds it. Task card:
-- .planning/todos/2026-12-05-bill-history-26-id8-clear-pilot-id-leads.md.
--
-- CHECK: each row was checked against the legislature's own member list or member page for NAME, CHAMBER and
-- YEARS, and against the Open States record's memberships and roll calls (2026-11 dump extract). Hawaii's and
-- Kansas's sites refuse automated reads, so their pages were read as archived by the Internet Archive (approved by
-- Chris Andrews 2026-12-06); each URL below is the legislature's own page at the capture date given.
-- NV Skip Daly: after batch 1 was applied, the re-run link check showed that record 9008298 also carries a third
-- Open States person (ocd-person/3c8ae405, Assembly 31, 691 Assembly votes in the 2017 session); see its row.
-- Still open after this file (no official page read yet): KS Dan Goddard (Senate 15 2017-2020 vs Rep. Dan Goddard
-- HD-7; Kansas gives a new member id on a chamber move, so the pages alone do not join them), KS Ron Ryckman HD-78
-- (probably the son of Sen. Ronald Ryckman: expected refusal), ME Farrin, Lawrence, Bernard, Foley, Dana.
--
-- ROWS (state, Open States record name [chamber and years of the record] -> our politician; id; official source):
--   HI Nadine K. Nakamura [HI House 14 (votes 2017-2021)] -> politician a78d5716-4397-4a95-944d-f5e32d38f6dd
--       ocd-person/4772b163-ea6d-4258-9142-7ba07c00fe29
--       SOURCE: Hawaii State Legislature House member list as archived 2019-11-21, https://web.archive.org/web/20191121185102/https://www.capitol.hawaii.gov/members/legislators.aspx?chamber=H : "Nakamura, Nadine K. (D)", H District 14. (capitol.hawaii.gov answers automated reads with a Cloudflare block; the archived copy of the legislature's own page was read instead.) Same person as her seat-matched record (House 15 since the 2022 map).
--   HI Lorraine R. Inouye [HI Senate 4 (votes 2017-2021)] -> politician aa4fc7e7-e99f-4cde-a11c-d26ddf06dd5b
--       ocd-person/b9c88ecc-477f-47dd-97a5-b90c7ec90696
--       SOURCE: Hawaii State Legislature Senate member list as archived 2021-12-31, https://web.archive.org/web/20211231051759/https://capitol.hawaii.gov/members/legislators.aspx?chamber=S : "Inouye, Lorraine R. (D)", S District 4. Same person as her seat-matched record (Senate 1 since the 2022 map).
--   HI Linda Ichiyama [HI House 32 (votes 2017-2021)] -> politician bcce79fe-627b-491f-add3-415b40f90469
--       ocd-person/f263427a-454f-46b6-ba94-2e05fe82e802
--       SOURCE: Hawaii State Legislature House member list as archived 2019-11-21, https://web.archive.org/web/20191121185102/https://www.capitol.hawaii.gov/members/legislators.aspx?chamber=H : "Ichiyama, Linda (D)", H District 32. Same person as her seat-matched record (House 31 since the 2022 map).
--   HI Mike Gabbard [HI Senate 20 (votes 2017-2021)] -> politician 288b6f32-227c-408c-a7ed-7c9ddc01ab7e
--       ocd-person/926b2548-5882-4163-9dcd-317ff923698d
--       SOURCE: Hawaii State Legislature Senate member list as archived 2021-12-31, https://web.archive.org/web/20211231051759/https://capitol.hawaii.gov/members/legislators.aspx?chamber=S : "Gabbard, Mike (D)", S District 20. Same person as his seat-matched record (Senate 21 since the 2022 map).
--   HI Adrian K. Tam [HI House 22 (votes 2021)] -> politician 2af8b967-3963-4a61-b4e9-22d5cdb3b69e
--       ocd-person/b23dedc5-eec0-4e39-9d8b-eb7321f96df7
--       SOURCE: Hawaii State Legislature House member list as archived 2021-12-31, https://web.archive.org/web/20211231064517/https://capitol.hawaii.gov/members/legislators.aspx?chamber=H : "Tam, Adrian K. (D)", H District 22. Same person as his seat-matched record (House 24 since the 2022 map).
--   HI Lauren Kealohilani Matsumoto [HI House 45 (to 2018)] -> politician 222c3689-ecac-47d8-9379-c3d329039147
--       ocd-person/668d0227-2d12-4637-967a-6077e020ec86
--       SOURCE: Hawaii State Legislature House member list as archived 2019-11-21, https://web.archive.org/web/20191121185102/https://www.capitol.hawaii.gov/members/legislators.aspx?chamber=H : "Matsumoto, Lauren (R)", H District 45. Same person as her seat-matched record (House 38 since the 2022 map).
--   KS Brandon Woodard [KS House 30 (votes 2019-2022)] -> politician 45dfa64a-651b-4665-8081-94ec2d260d4e
--       ocd-person/7e82e21f-443a-4d81-b4a8-c41af07913b1
--       SOURCE: Kansas Legislature member page as archived, https://web.archive.org/web/2022/https://www.kslegislature.gov/li_2022/b2021_22/members/rep_woodard_brandon_1/ : "Representative Brandon Woodard", 2021-2022, District 30. The Kansas member id rep_woodard_brandon_1 is the one his seat-matched record uses (its photo li_pics/rep_woodard_brandon_1.jpg); Kansas keeps a member's id within a chamber. (kslegislature.gov answers automated reads with a browser check.)
--   NV Skip Daly [NV Assembly 31 (votes 2017)] -> politician 0e80946b-8f57-43b7-af44-3c1c8469a51c
--       ocd-person/3c8ae405-5bc3-4bf5-bb90-eca7fcd67ffd
--       SOURCE: Nevada Legislature Assembly lists https://www.leg.state.nv.us/App/Legislator/A/Assembly/79th2017 and .../80th2019 : "Daly, Skip" District No. 31. This is the third Open States person for him: convert.py files it under the same record as "Richard Daly" (Assembly 31, 2011-2014, added by CA_0569), and his Senate 13 record is seat-matched.
--
-- WHAT THIS DOES: inserts the 8 rows (id_type 'openstates', match_method 'manual'). Overwrites nothing (OLD
--   VALUES: none; every listed id is unheld before the run). Idempotent: a re-run inserts 0 and the gate passes.
-- GATE: PRE — 8 rows, 8 distinct ids, every politician exists, no listed id held by anyone (or, on a re-run, held
--   by the listed politician through this file). POST — every listed row is present, 'manual', with this file's tag
--   in source; exactly 8 map rows carry the tag.
--
-- DRY RUN: node scripts/dry-run-migration.mjs migrations/CA_0571_openstates_map_rows_pilot_leads_batch2.sql
-- Dry run on prod 2026-12-06 (after CA_0569 was applied): INSERT 8 (list), INSERT 8 (map), gate OK (54 manual
--   openstates rows after), rolled back. Gate controls on tampered copies, each watched failing: Tam's id swapped for
--   his own seat-matched id -> PRE "id already held"; the INSERT made to skip Woodard -> POST "listed row missing".
-- APPLIED: 2026-12-06 on production (apply-migration-file.mjs), on a yes from Chris Andrews. INSERT 8, gate OK.
-- =============================================================================

BEGIN;

CREATE TEMP TABLE ca0571_rows (
  pid uuid NOT NULL, ocd text NOT NULL PRIMARY KEY, state text NOT NULL, record_name text NOT NULL
) ON COMMIT DROP;

INSERT INTO ca0571_rows (pid, ocd, state, record_name) VALUES
  ('a78d5716-4397-4a95-944d-f5e32d38f6dd', 'ocd-person/4772b163-ea6d-4258-9142-7ba07c00fe29', 'HI', 'Nadine K. Nakamura'),
  ('aa4fc7e7-e99f-4cde-a11c-d26ddf06dd5b', 'ocd-person/b9c88ecc-477f-47dd-97a5-b90c7ec90696', 'HI', 'Lorraine R. Inouye'),
  ('bcce79fe-627b-491f-add3-415b40f90469', 'ocd-person/f263427a-454f-46b6-ba94-2e05fe82e802', 'HI', 'Linda Ichiyama'),
  ('288b6f32-227c-408c-a7ed-7c9ddc01ab7e', 'ocd-person/926b2548-5882-4163-9dcd-317ff923698d', 'HI', 'Mike Gabbard'),
  ('2af8b967-3963-4a61-b4e9-22d5cdb3b69e', 'ocd-person/b23dedc5-eec0-4e39-9d8b-eb7321f96df7', 'HI', 'Adrian K. Tam'),
  ('222c3689-ecac-47d8-9379-c3d329039147', 'ocd-person/668d0227-2d12-4637-967a-6077e020ec86', 'HI', 'Lauren Kealohilani Matsumoto'),
  ('45dfa64a-651b-4665-8081-94ec2d260d4e', 'ocd-person/7e82e21f-443a-4d81-b4a8-c41af07913b1', 'KS', 'Brandon Woodard'),
  ('0e80946b-8f57-43b7-af44-3c1c8469a51c', 'ocd-person/3c8ae405-5bc3-4bf5-bb90-eca7fcd67ffd', 'NV', 'Skip Daly');

DO $$
DECLARE v_n int; v_bad text;
BEGIN
  SELECT count(*) INTO v_n FROM ca0571_rows;
  IF v_n <> 8 THEN RAISE EXCEPTION 'CA_0571 PRE: list holds % rows, expected 8', v_n; END IF;

  SELECT string_agg(r.state || ' ' || r.record_name, ', ') INTO v_bad
    FROM ca0571_rows r WHERE NOT EXISTS (SELECT 1 FROM essentials.politicians p WHERE p.id = r.pid);
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0571 PRE: politician missing: %', v_bad; END IF;

  SELECT string_agg(r.state || ' ' || r.record_name || ' ' || r.ocd || ' held by ' || m.politician_id || ' (' || m.match_method || ')', '; ')
    INTO v_bad
    FROM ca0571_rows r JOIN essentials.legislative_politician_id_map m
      ON m.id_type = 'openstates' AND m.id_value = r.ocd
   WHERE NOT (m.politician_id = r.pid AND m.match_method = 'manual' AND m.source LIKE '%(CA_0571)');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0571 PRE: id already held: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (politician_id, id_type, id_value, match_method, source, verified_at)
SELECT r.pid, 'openstates', r.ocd, 'manual',
       'manual: ' || r.state || ' Open States record "' || r.record_name || '" checked 2026-12-06 against the legislature''s own member list (name, chamber, years; source per row in the migration header); bill-history ID-8 step 2 (CA_0571)',
       now()
  FROM ca0571_rows r
ON CONFLICT (id_type, id_value) DO NOTHING;

DO $$
DECLARE v_n int; v_bad text;
BEGIN
  SELECT string_agg(r.state || ' ' || r.record_name, ', ') INTO v_bad
    FROM ca0571_rows r
   WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
                      WHERE m.politician_id = r.pid AND m.id_type = 'openstates' AND m.id_value = r.ocd
                        AND m.match_method = 'manual' AND m.source LIKE '%(CA_0571)');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0571 POST: listed row missing: %', v_bad; END IF;

  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map WHERE source LIKE '%(CA_0571)';
  IF v_n <> 8 THEN RAISE EXCEPTION 'CA_0571 POST: % map rows carry the CA_0571 tag, expected 8', v_n; END IF;

  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map WHERE id_type = 'openstates' AND match_method = 'manual';
  RAISE NOTICE 'CA_0571 OK: 8 manual Open States rows in place; % manual openstates rows in the map', v_n;
END $$;

COMMIT;
