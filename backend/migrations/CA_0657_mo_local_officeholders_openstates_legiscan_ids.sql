-- CA_0657_mo_local_officeholders_openstates_legiscan_ids.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08 (bill-history combined
-- follow-ups run, worker A4, 4x-mo-followups item 4).
-- APPLIED to prod 2026-12-09 under Chris's blanket permission for the combined follow-ups run (apply-migration-file.mjs; 8
-- inserted; three PRE tampers watched failing first: an id held by Hoskins, Justin Hill's uuid under Dixon's name, a wrong
-- office). Then: openstates-import.ts --only-people (2018-2024 + 2022S1): 94 cosponsorships, 150 primary sponsors, only the
-- four people's rows changed; legiscan-supplement.ts --no-chamber re-run (2018-2023 + 2020S1/2021S1/2022S1): +10,315 member
-- votes, +61 sponsor fills, each read back = plan (2024 adds 0: its House roll calls are undated).
--
-- =============================================================================
-- CA_0657: trusted Open States and LegiScan ids for four former Missouri legislators who now hold a local office we track:
-- Rasheen Aldridge (St. Louis Ward 14), Gretchen Bangert (St. Louis County Council District 2), Donna M.C. Baringer
-- (St. Louis Comptroller), Bob Dixon (Greene County Presiding Commissioner)
-- =============================================================================
-- WHY: "a record follows the official" (ADR 0010 § 5). CA_0639 / CA_0646 linked the three statewide/federal officials;
-- these local officeholders were left for follow-up 4x-mo-followups item 4. Open States holds no Missouri member vote, so
-- their votes reach them only through the LegiScan supplement from disk (2018-2024), which attaches through trusted
-- `legiscan` rows; their sponsorships come from Open States. One migration gives both ids (CA_0639 / CA_0646 / CA_0656
-- pattern: same seat in both records + the office's own page stating the legislative service). Never by name alone.
--
-- PROOF (pages fetched 2026-12-08 with curl, Bangert's with a browser because the county site answers curl 403; copies with
-- sha256 in .planning/research/bill-history/followups/mo/pages/INDEX.txt; Open States = openstates-people data/mo/retired;
-- LegiScan = people files in the MO datasets on disk, no LegiScan query):
--   Rasheen Aldridge (ef9f678d, Alderman, St. Louis Ward 14 from 2023-04-18). Open States 2fd2d7c0: lower 78,
--     2020-01-08 to 2023-04-18 (ends the day his aldermanic term starts). LegiScan 21408: Rep HD-078 in MO-1720..MO-2012.
--     https://www.stlouis-mo.gov/government/departments/aldermen/representation/profile.cfm?id=1559: "Alderman Aldridge was
--     elected in a special election in November 2019 to become the 78th District State Representative."
--   Gretchen Bangert (d3e2f42f, Council Member, St. Louis County Council District 2 from 2025-01-07). Open States 26d2c9d5:
--     lower 69 to 2023-01-04, lower 70 2023-01-04 to 2025-01-07. LegiScan 18506: Rep HD-069 in MO-1416..MO-1995, HD-070 in
--     MO-2012/MO-2122. https://stlouiscountymo.gov/st-louis-county-government/county-council/district-2/ (biography): "sworn in
--     to the St. Louis County Council representing District 2 on January 7th, 2025 ... Council Member Bangert formerly served
--     as a Missouri State Representative for eight years".
--   Donna M.C. Baringer (b0aba2ae, Comptroller, St. Louis). Open States 36ae788a "Donna Baringer" (other name "Donna
--     Cunningham Baringer"): lower 82, 2017-01-11 to 2025-01-07. LegiScan 18815: Rep HD-082 in MO-1416..MO-2122.
--     https://www.stlouis-mo.gov/government/departments/comptroller/profiles/donna-baringer.cfm: "Donna M.C. Baringer ...
--     Elected Missouri House of Representatives to serve the 82nd District in 2016".
--   Bob Dixon (810d225e, Presiding Commissioner, Greene County). Open States eaa0db94: upper 30 to 2018-12-31. LegiScan 7536:
--     Sen SD-030 in MO-1009..MO-1608. https://greenecountymo.gov/commission/: "Presiding Commissioner Bob Dixon was first
--     elected in 2018 ... He entered public service in 2002 upon being elected to the State House of Representatives ... He
--     served until 2010, when he was elected to the Missouri Senate". (Senate District 30 is Springfield, Greene County.)
--   NOT linked (written in the follow-up file):
--     Justin Hill (dde576d5, Greene County Treasurer): greenecountymo.gov/treasurer/ states no legislative service; the
--       former Rep. Justin Hill (Open States 03c06165, LegiScan 17001) held HD-108 (St. Charles County) and left with the
--       end reason "Moving to Florida". A name match only; likely a different person. Refused.
--     Michael Butler (83be7ea8, St. Louis Recorder of Deeds): the city's profile page (and the recorder site's 2020 copy)
--       states only his election as Recorder (2018-11-06), not his House service (HD-079, Open States 07a5e261, LegiScan
--       15847). Waiting on an official page.
--   Read 2026-12-08: none of the eight ids is held by anyone; none of the four people holds an Open States or LegiScan id.
--
-- WHAT THIS DOES: inserts 8 rows (match_method 'manual', source names the page). Overwrites nothing (OLD VALUES: none).
-- Idempotent: a re-run writes 0 rows and the gate passes.
-- Rollback: DELETE FROM essentials.legislative_politician_id_map WHERE source LIKE '%(CA_0657)';
--
-- GATE: PRE — each uuid is the named person and holds a term in the named office; no id is linked to someone else; no person
-- holds an Open States or LegiScan id this file does not name; any existing row for these ids is manual.
-- POST — all 8 rows trusted ('manual', tagged); exactly 8 rows carry the tag.
--
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0657_mo_local_officeholders_openstates_legiscan_ids.sql
-- =============================================================================

BEGIN;

CREATE TEMP TABLE ca0657_rows (pid uuid, full_name text, office_title text, office_label text, id_type text, id_value text, src text) ON COMMIT DROP;
INSERT INTO ca0657_rows VALUES
  ('ef9f678d-93f6-45af-9cc9-48aab021571f', 'Rasheen Aldridge', 'Alderman', 'St. Louis Ward 14', 'openstates', 'ocd-person/2fd2d7c0-9d1d-419f-95b3-881134dbcc54',
   'manual: MO Open States record "Rasheen Aldridge" (House 78, 2020-01-08 to 2023-04-18) and LegiScan 21408 (Rep HD-078, MO 2020-2023 datasets on disk) = City of St. Louis alderman page (https://www.stlouis-mo.gov/government/departments/aldermen/representation/profile.cfm?id=1559): "elected in a special election in November 2019 to become the 78th District State Representative" (read 2026-12-08) (CA_0657)'),
  ('ef9f678d-93f6-45af-9cc9-48aab021571f', 'Rasheen Aldridge', 'Alderman', 'St. Louis Ward 14', 'legiscan', '21408',
   'manual: MO LegiScan 21408 "Rasheen Aldridge" (Rep HD-078, MO 2020-2023 datasets on disk) and Open States 2fd2d7c0 (House 78) = City of St. Louis alderman page (https://www.stlouis-mo.gov/government/departments/aldermen/representation/profile.cfm?id=1559): "elected in a special election in November 2019 to become the 78th District State Representative" (read 2026-12-08) (CA_0657)'),
  ('d3e2f42f-45bf-4fbb-aa05-8264ee7e94c7', 'Gretchen Bangert', 'Council Member', 'St. Louis County Council District 2', 'openstates', 'ocd-person/26d2c9d5-8aa2-43ab-9aed-e6b3f42e3cbf',
   'manual: MO Open States record "Gretchen Bangert" (House 69 to 2023-01-04, House 70 2023-01-04 to 2025-01-07) and LegiScan 18506 (Rep HD-069/HD-070, MO 2017-2024 datasets on disk) = St. Louis County Council District 2 page (https://stlouiscountymo.gov/st-louis-county-government/county-council/district-2/): "formerly served as a Missouri State Representative for eight years" (read 2026-12-08) (CA_0657)'),
  ('d3e2f42f-45bf-4fbb-aa05-8264ee7e94c7', 'Gretchen Bangert', 'Council Member', 'St. Louis County Council District 2', 'legiscan', '18506',
   'manual: MO LegiScan 18506 "Gretchen Bangert" (Rep HD-069/HD-070, MO 2017-2024 datasets on disk) and Open States 26d2c9d5 (House 69, 70) = St. Louis County Council District 2 page (https://stlouiscountymo.gov/st-louis-county-government/county-council/district-2/): "formerly served as a Missouri State Representative for eight years" (read 2026-12-08) (CA_0657)'),
  ('b0aba2ae-616c-4575-8b44-cef3534c8542', 'Donna M.C. Baringer', 'Comptroller', 'St. Louis (Citywide)', 'openstates', 'ocd-person/36ae788a-47cc-46bc-b0f3-e4225020d0d5',
   'manual: MO Open States record "Donna Baringer" / "Donna Cunningham Baringer" (House 82, 2017-01-11 to 2025-01-07) and LegiScan 18815 (Rep HD-082, MO 2017-2024 datasets on disk) = City of St. Louis Comptroller page (https://www.stlouis-mo.gov/government/departments/comptroller/profiles/donna-baringer.cfm): "Elected Missouri House of Representatives to serve the 82nd District in 2016" (read 2026-12-08) (CA_0657)'),
  ('b0aba2ae-616c-4575-8b44-cef3534c8542', 'Donna M.C. Baringer', 'Comptroller', 'St. Louis (Citywide)', 'legiscan', '18815',
   'manual: MO LegiScan 18815 "Donna Baringer" (Rep HD-082, MO 2017-2024 datasets on disk) and Open States 36ae788a (House 82) = City of St. Louis Comptroller page (https://www.stlouis-mo.gov/government/departments/comptroller/profiles/donna-baringer.cfm): "Elected Missouri House of Representatives to serve the 82nd District in 2016" (read 2026-12-08) (CA_0657)'),
  ('810d225e-dd05-4763-ba02-9522e4d496e3', 'Bob Dixon', 'Presiding Commissioner', 'Greene County', 'openstates', 'ocd-person/eaa0db94-873f-414d-a7f9-3938c6e7edc1',
   'manual: MO Open States record "Bob Dixon" (Senate 30 to 2018-12-31) and LegiScan 7536 (Sen SD-030, MO 2013-2018 datasets on disk) = Greene County Commission page (https://greenecountymo.gov/commission/): "Presiding Commissioner Bob Dixon was first elected in 2018 ... elected to the State House of Representatives ... He served until 2010, when he was elected to the Missouri Senate" (read 2026-12-08) (CA_0657)'),
  ('810d225e-dd05-4763-ba02-9522e4d496e3', 'Bob Dixon', 'Presiding Commissioner', 'Greene County', 'legiscan', '7536',
   'manual: MO LegiScan 7536 "Bob Dixon" (Sen SD-030, MO 2013-2018 datasets on disk) and Open States eaa0db94 (Senate 30) = Greene County Commission page (https://greenecountymo.gov/commission/): "Presiding Commissioner Bob Dixon was first elected in 2018 ... He served until 2010, when he was elected to the Missouri Senate" (read 2026-12-08) (CA_0657)');

DO $$
DECLARE v_bad text;
BEGIN
  SELECT string_agg(DISTINCT r.pid || ' is ' || coalesce(p.full_name, 'missing') || ', not ' || r.full_name, ', ') INTO v_bad
    FROM ca0657_rows r LEFT JOIN essentials.politicians p ON p.id = r.pid
   WHERE p.full_name IS DISTINCT FROM r.full_name;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0657 PRE: wrong person: %', v_bad; END IF;

  SELECT string_agg(DISTINCT r.full_name || ' (' || r.office_title || ', ' || r.office_label || ')', ', ') INTO v_bad FROM ca0657_rows r
   WHERE NOT EXISTS (SELECT 1 FROM essentials.office_terms t JOIN essentials.offices o ON o.id = t.office_id
                       JOIN essentials.districts d ON d.id = o.district_id
                      WHERE t.politician_id = r.pid AND o.title = r.office_title AND d.label = r.office_label);
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0657 PRE: no term in the named office: %', v_bad; END IF;

  SELECT string_agg(r.id_type || ' ' || r.id_value || ' on ' || m.politician_id, ', ') INTO v_bad
    FROM ca0657_rows r JOIN essentials.legislative_politician_id_map m ON m.id_type = r.id_type AND m.id_value = r.id_value
   WHERE m.politician_id <> r.pid;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0657 PRE: id linked to someone else: %', v_bad; END IF;

  SELECT string_agg(r.full_name || ' ' || m.id_type || ' ' || m.id_value, ', ') INTO v_bad
    FROM (SELECT DISTINCT pid, full_name FROM ca0657_rows) r
    JOIN essentials.legislative_politician_id_map m ON m.politician_id = r.pid AND m.id_type IN ('openstates', 'legiscan')
   WHERE NOT EXISTS (SELECT 1 FROM ca0657_rows x WHERE x.pid = r.pid AND x.id_type = m.id_type AND x.id_value = m.id_value);
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0657 PRE: person already holds an id this file does not name: %', v_bad; END IF;

  SELECT string_agg(m.id_value || ' ' || m.match_method, ', ') INTO v_bad
    FROM ca0657_rows r JOIN essentials.legislative_politician_id_map m ON m.id_type = r.id_type AND m.id_value = r.id_value
   WHERE m.match_method <> 'manual';
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0657 PRE: an existing row this file does not expect: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (id, politician_id, id_type, id_value, verified_at, source, match_method)
SELECT gen_random_uuid(), r.pid, r.id_type, r.id_value, now(), r.src, 'manual'
  FROM ca0657_rows r
 WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m WHERE m.id_type = r.id_type AND m.id_value = r.id_value);

DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM ca0657_rows r
    JOIN essentials.legislative_politician_id_map m ON m.id_type = r.id_type AND m.id_value = r.id_value AND m.politician_id = r.pid
   WHERE m.match_method = 'manual' AND m.source LIKE '%(CA_0657)';
  IF v_n <> 8 THEN RAISE EXCEPTION 'CA_0657 POST: % of 8 rows trusted', v_n; END IF;
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map WHERE source LIKE '%(CA_0657)';
  IF v_n <> 8 THEN RAISE EXCEPTION 'CA_0657 POST: % map rows carry the CA_0657 tag, expected 8', v_n; END IF;
  RAISE NOTICE 'CA_0657 OK: 8 Open States and LegiScan ids trusted for 4 Missouri local officeholders';
END $$;

COMMIT;
