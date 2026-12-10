-- CA_0658_pa_davis_driscoll_openstates_legiscan_ids.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08 (bill-history 4x PA follow-ups
-- items 2-3 and 9x PA people leads 1-2, combined follow-ups run, worker B4).
--
-- =============================================================================
-- CA_0658: trusted Open States and LegiScan ids for two former Pennsylvania state representatives whose current offices we
-- hold: Lt. Governor Austin Davis (House District 35, 2018-2022) and Philadelphia Councilmember Michael Driscoll (House
-- District 173, 2015-2022)
-- =============================================================================
-- WHY: "a record follows the official" (ADR 0010 § 5). The PA Open States load (CA_0638) skipped Davis's 2021-2022 votes and
-- sponsorships as not held, and the PA LegiScan supplement from disk (disk-gaps W3, PR #2049) skipped both men's votes
-- (people-skipped.tsv: Davis 5,902 votes, Driscoll 5,555) because neither had a trusted id. One migration gives both ids
-- (CA_0524 / CA_0651 / CA_0656 pattern: seat history + official page). A name match alone is never a link (ADR 0009).
--
-- PROOF (fetched 2026-12-08 with curl; copies with sha256 in .planning/research/bill-history/followups/pa/pages/INDEX.txt):
--   - Austin Davis (politician fc75d0fc, office_terms: Pennsylvania Lieutenant Governor). Open States e5de67f9 "Austin A.
--     Davis": House post 35 to 2022-12-07, then Lt_Governor 2023-01-17 (the record's current role). LegiScan 19564 "Austin
--     Davis", Rep HD-035 (PA-1424, PA-1648, PA-1817 on disk). PA House Archives member biography
--     (https://archives.house.state.pa.us/people/member-biography?ID=8032): "Representative 35 Democrat" 2018-2022; "elected as
--     a Democrat to the Pennsylvania House of Representatives in a Special Election on January 23, 2018 ... resigned from the
--     House prior to Swearing-In, December 7, 2022; elected, Lieutenant Governor of Pennsylvania (2023-present)". The Lt.
--     Governor's own page (https://www.pa.gov/ltgovernor/about/lt-governor-austin-davis): "In 2018, Austin successfully ran for
--     the state House of Representatives to represent the Mon Valley and his hometown of McKeesport".
--   - Michael Driscoll (politician 19872463, office_terms: Philadelphia City Council District 6 from 2022-06-10). Open States
--     f2a2178d "Michael J. Driscoll": House post 173 to 2022-06-10. LegiScan 16747 "Michael Driscoll", Rep HD-173 (PA-1424,
--     PA-1648, PA-1817). PA House Archives member biography (https://archives.house.state.pa.us/people/member-biography?ID=5648):
--     "Representative 173 Democrat" 2015-2022; "resigned from the House, June 9, 2022; appointed, city council, Philadelphia
--     (2022-present)" — the day before our council term starts.
--   Refused (not linked; 4x-pa-followups item 3, 9x-pa-people-leads lead 2):
--     John P. Sabatina (54a16084, Philadelphia Register of Wills) is John Sabatina Sr.; the senator (Open States 461dce72,
--       LegiScan 419, SD-5, left the Senate 2021-11-30 for the Court of Common Pleas) is his son, John Sabatina Jr.
--     Isaiah Thomas (Philadelphia council at large): never a legislator; the LegiScan Thomases are Wendi (21116, HD-178) and
--       Curtis (446, HD-181), neither held. Hope P. Miller (Centre County jury commissioner): no legislator of that name;
--       Rep. Dan Miller (16035, HD-42; archive ID=3663) holds no office we track. Margo Davidson (11811): not held.
--     Kevin Boyle (11532) and Joseph Markosek (364) are not leads (see the follow-up files).
--
-- WHAT THIS DOES: inserts 4 rows (match_method 'manual', source names the pages). Overwrites nothing (OLD VALUES: none).
-- Idempotent: a re-run writes 0 rows and the gate passes. Rollback: DELETE the rows whose source ends '(CA_0658)'.
--
-- GATE: PRE — each uuid is the named person; no id is linked to someone else; neither person holds an Open States or LegiScan
-- id this file does not name; each person holds the named office in office_terms. POST — all 4 rows trusted ('manual', tagged).
--
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0658_pa_davis_driscoll_openstates_legiscan_ids.sql

BEGIN;

CREATE TEMP TABLE ca0658_rows (pid uuid, full_name text, seat text, id_type text, id_value text, src text) ON COMMIT DROP;
INSERT INTO ca0658_rows VALUES
  ('fc75d0fc-a205-43e2-ab13-80a1caecdff5', 'Austin Davis', 'Pennsylvania Lieutenant Governor', 'openstates', 'ocd-person/e5de67f9-3e82-4e65-89ce-47aa0772d1f8', 'manual: Open States record "Austin A. Davis" (PA House post 35 to 2022-12-07, then Lt_Governor) and LegiScan 19564 "Austin Davis" (Rep HD-035, PA 2017-2022 datasets on disk) = PA House Archives member biography ID=8032 (https://archives.house.state.pa.us/people/member-biography?ID=8032): "Representative 35" 2018-2022, "resigned from the House prior to Swearing-In, December 7, 2022; elected, Lieutenant Governor of Pennsylvania (2023-present)" (read 2026-12-08) (CA_0658)'),
  ('fc75d0fc-a205-43e2-ab13-80a1caecdff5', 'Austin Davis', 'Pennsylvania Lieutenant Governor', 'legiscan', '19564', 'manual: LegiScan 19564 "Austin Davis" (Rep HD-035, PA 2017-2022 datasets on disk) and Open States e5de67f9 (PA House post 35 to 2022-12-07, then Lt_Governor) = PA House Archives member biography ID=8032 (https://archives.house.state.pa.us/people/member-biography?ID=8032): "Representative 35" 2018-2022, "resigned from the House prior to Swearing-In, December 7, 2022; elected, Lieutenant Governor of Pennsylvania (2023-present)" (read 2026-12-08) (CA_0658)'),
  ('19872463-4a71-4f3e-a17d-d4827411e940', 'Michael Driscoll', 'Philadelphia City Council District 6', 'openstates', 'ocd-person/f2a2178d-048a-4a18-a1f5-6b1f6db5ff1b', 'manual: Open States record "Michael J. Driscoll" (PA House post 173 to 2022-06-10) and LegiScan 16747 "Michael Driscoll" (Rep HD-173, PA 2017-2022 datasets on disk) = PA House Archives member biography ID=5648 (https://archives.house.state.pa.us/people/member-biography?ID=5648): "Representative 173" 2015-2022, "resigned from the House, June 9, 2022; appointed, city council, Philadelphia (2022-present)" (read 2026-12-08) (CA_0658)'),
  ('19872463-4a71-4f3e-a17d-d4827411e940', 'Michael Driscoll', 'Philadelphia City Council District 6', 'legiscan', '16747', 'manual: LegiScan 16747 "Michael Driscoll" (Rep HD-173, PA 2017-2022 datasets on disk) and Open States f2a2178d (PA House post 173 to 2022-06-10) = PA House Archives member biography ID=5648 (https://archives.house.state.pa.us/people/member-biography?ID=5648): "Representative 173" 2015-2022, "resigned from the House, June 9, 2022; appointed, city council, Philadelphia (2022-present)" (read 2026-12-08) (CA_0658)');

DO $$
DECLARE v_bad text;
BEGIN
  SELECT string_agg(DISTINCT r.pid || ' is ' || coalesce(p.full_name, 'missing') || ', not ' || r.full_name, ', ') INTO v_bad
    FROM ca0658_rows r LEFT JOIN essentials.politicians p ON p.id = r.pid
   WHERE p.full_name IS DISTINCT FROM r.full_name;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0658 PRE: wrong person: %', v_bad; END IF;

  SELECT string_agg(r.id_type || ' ' || r.id_value || ' on ' || m.politician_id, ', ') INTO v_bad
    FROM ca0658_rows r JOIN essentials.legislative_politician_id_map m ON m.id_type = r.id_type AND m.id_value = r.id_value
   WHERE m.politician_id <> r.pid;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0658 PRE: id linked to someone else: %', v_bad; END IF;

  SELECT string_agg(r.full_name || ' ' || m.id_type || ' ' || m.id_value, ', ') INTO v_bad
    FROM (SELECT DISTINCT pid, full_name FROM ca0658_rows) r
    JOIN essentials.legislative_politician_id_map m ON m.politician_id = r.pid AND m.id_type IN ('openstates', 'legiscan')
   WHERE NOT EXISTS (SELECT 1 FROM ca0658_rows x WHERE x.pid = r.pid AND x.id_type = m.id_type AND x.id_value = m.id_value);
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0658 PRE: person already holds an id this file does not name: %', v_bad; END IF;

  SELECT string_agg(DISTINCT r.full_name || ' (' || r.seat || ')', ', ') INTO v_bad FROM ca0658_rows r
   WHERE NOT EXISTS (SELECT 1 FROM essentials.office_terms t JOIN essentials.offices o ON o.id = t.office_id
                       JOIN essentials.districts d ON d.id = o.district_id
                      WHERE t.politician_id = r.pid AND d.label = r.seat);
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0658 PRE: no term in the named office: %', v_bad; END IF;

  SELECT string_agg(m.id_value || ' ' || m.match_method, ', ') INTO v_bad
    FROM ca0658_rows r JOIN essentials.legislative_politician_id_map m ON m.id_type = r.id_type AND m.id_value = r.id_value
   WHERE m.match_method <> 'manual';
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0658 PRE: an existing row this file does not expect: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (id, politician_id, id_type, id_value, verified_at, source, match_method)
SELECT gen_random_uuid(), r.pid, r.id_type, r.id_value, now(), r.src, 'manual'
  FROM ca0658_rows r
 WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m WHERE m.id_type = r.id_type AND m.id_value = r.id_value);

DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM ca0658_rows r
    JOIN essentials.legislative_politician_id_map m ON m.id_type = r.id_type AND m.id_value = r.id_value AND m.politician_id = r.pid
   WHERE m.match_method = 'manual' AND m.source LIKE '%(CA_0658)';
  IF v_n <> 4 THEN RAISE EXCEPTION 'CA_0658 POST: % of 4 rows trusted', v_n; END IF;
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map WHERE source LIKE '%(CA_0658)';
  IF v_n <> 4 THEN RAISE EXCEPTION 'CA_0658 POST: % map rows carry the CA_0658 tag, expected 4', v_n; END IF;
  RAISE NOTICE 'CA_0658 OK: 4 Open States and LegiScan ids trusted for 2 former Pennsylvania representatives';
END $$;

COMMIT;
