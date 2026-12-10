-- CA_0666_va_former_legislators_legiscan_ids.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-09 UTC (combined follow-ups run, A5).
-- APPLIED to prod 2026-12-09 ~02:55 UTC (INSERT=4, UPDATE=1; read back 5 manual) under Chris's blanket yes (combined follow-ups run).
-- Fills then applied: legiscan-supplement.ts --paired-only for VA 2017-2024 Open States-held sessions (with the PR #2085
-- pairing; adds include these five and members newly paired by action text) and legiscan-member-fill.ts --from-disk for
-- 2149 (McGuire 112, Subramanyam 157 votes; Hashmi's 4,062 were already stored) and 2237 (Hashmi 20, already stored).
-- Roll calls written whole (2017-2019 Senate and committees, 2020, 2023, specials) are NOT filled for them yet: they wait on
-- the superseded-copies audit (2026-12-09-bill-history-9x-va-legiscan-superseded-copies.md).
--
-- =============================================================================
-- CA_0666: trusted LegiScan ids for five Virginia legislators of 2017-2024 who hold an office we track now
-- =============================================================================
-- WHY: bill-history 9x VA people leads, item 1 (.planning/todos/2026-12-08-bill-history-9x-va-people-leads.md). The VA disk
-- supplement (PR #2057) skipped 137 LegiScan people with no trusted `legiscan` row (1,385,720 disk member votes). Matched by
-- name to essentials.politicians (any office; .planning/research/bill-history/followups/va/namematch.tsv), 12 rows came back;
-- 5 are the same person on the evidence below. The other 7 are namesakes in other states (Janet Howell IN clerk, John Bell
-- NC, Glenn Davis Columbus GA, John Miller IN, Mark S. Earley FL) or people with no office (two "Chris Jones" rows): no row.
-- Same pattern as CA_0598 (Maldonado) and CA_0606 (CA former legislators). A name match alone is never a link (ADR 0009):
-- each row rests on (a) the legislature's own record of the seat and years, (b) an official page of the CURRENT office that
-- states the legislative service, and (c) LegiScan's people record (same name, chamber and district) on disk.
--
-- EVIDENCE (fetched 2026-12-09 with curl; saved in .planning/research/bill-history/followups/va/pages/people/):
--   Jennifer McClellan, LegiScan 718: LIS 2022 member page legp604.exe?221+mbr+S104 "Senator Jennifer L. McClellan (D) -
--     Senate District 9"; https://mcclellan.house.gov/about "first elected to the Virginia House of Delegates in 2005 and
--     served in that post until she was elected to the Virginia State Senate in 2017"; LegiScan 718 Sen SD-009 in every VA
--     dataset 2017-2023 (1261-1988; Rep in 2010-2016).
--   John McGuire, LegiScan 19503: history.house.virginia.gov/members/9963 (House Clerk) "John J. McGuire III", District 56,
--     sessions 2018-2023; https://mcguire.house.gov/about "In 2018, John was elected to the Virginia House of Delegates ...
--     Six years later, John was elected to the Virginia State Senate"; LegiScan 19503 Rep HD-056 (1519-2098), Sen SD-010
--     (2113-2149). Garrett McGuire (LegiScan 26614, HD-17, from 2026) is another person.
--   Suhas Subramanyam, LegiScan 21407: history.house.virginia.gov/members/9986, District 87, sessions 2020-2023;
--     https://subramanyam.house.gov/about "In the Virginia House of Delegates (2019-2023) and the Virginia State Senate
--     (2023-2024)"; LegiScan 21407 Rep HD-087 (1718-2098), Sen SD-032 (2113-2149).
--   Joshua G. Cole, LegiScan 21406 (his SECOND LegiScan id): history.house.virginia.gov/members/9984 "Sessions Served:
--     2020-2021; 2024 - Present", District 28 in 2020 and 2021, District 65 from 2024 (his seat now in our office_terms);
--     LegiScan 21406 Rep HD-028 (1718-1845) and LegiScan 24977 (already trusted, 'seat', CA_0531; 2113-2270) carry the same
--     Vote Smart id 176553. Mark Cole (678, HD-88) and Nicole Cole (26519, HD-66) are other people.
--   Ghazala Hashmi, LegiScan 21451: LIS 2022 member page legp604.exe?221+mbr+S108 "Senator Ghazala F. Hashmi (D) - Senate
--     District 10"; https://www.ltgov.virginia.gov/about/about-the-lt-gov/ "Prior to taking office as Lieutenant Governor,
--     Hashmi served in the Virginia State Senate representing the 15th District. First elected in 2019"; LegiScan 21451 Sen
--     SD-010 (1718-2149), SD-015 (2237, 2270).
--
-- WHAT THIS DOES: inserts 4 'legiscan' rows (match_method 'manual'). OVERWRITES one row: id-map row
-- 37074d36-b656-438d-a7bf-7b0cd845246e (legiscan 21451 on Ghazala Hashmi). OLD VALUES: match_method 'name', source
-- 'legiscan-state-people', verified_at 2026-10-08 12:22:41.667045+00. NEW: match_method 'manual', source below, verified_at now().
-- Rollback: DELETE the 4 rows WHERE id_type = 'legiscan' AND source LIKE '%(CA_0666)' AND id_value <> '21451'; UPDATE the
-- Hashmi row back to the old values above; then delete the votes the fills added (their rollback files, by id).
--
-- GATES: PRE — each uuid is the named person and holds a current office; no id is on another person; no person holds
-- another LegiScan id except Cole's 24977. POST — 5 'manual' rows on the right people.
--
-- After apply: legiscan-supplement.ts re-run (VA sessions 2017-2024 and specials) and legiscan-member-fill.ts --from-disk
-- for the LegiScan-held 2149 and 2237 (CA_0598 pattern).

BEGIN;

CREATE TEMP TABLE ca0666_rows (pid uuid, full_name text, id_value text, src text) ON COMMIT DROP;
INSERT INTO ca0666_rows VALUES
  ('3e7c0e88-5e35-4d71-8022-98731af6461b', 'Jennifer McClellan', '718', 'LIS 2022 member page legacylis.virginia.gov/cgi-bin/legp604.exe?221+mbr+S104: Senator Jennifer L. McClellan, Senate District 9; https://mcclellan.house.gov/about: Virginia House of Delegates from 2005, Virginia State Senate from 2017; LegiScan VA people 718 Sen SD-009 in datasets 1261-1988 (read 2026-12-09) (CA_0666)'),
  ('e603fa67-7992-409e-a1e2-1385c32dc217', 'John McGuire', '19503', 'https://history.house.virginia.gov/members/9963 (House Clerk): John J. McGuire III, District 56, sessions 2018-2023; https://mcguire.house.gov/about: elected to the Virginia House of Delegates in 2018, then the Virginia State Senate; LegiScan VA people 19503 Rep HD-056 (1519-2098), Sen SD-010 (2113-2149) (read 2026-12-09) (CA_0666)'),
  ('98b05c70-2a30-48ea-81f3-b3216ffb0ca0', 'Suhas Subramanyam', '21407', 'https://history.house.virginia.gov/members/9986 (House Clerk): Suhas Subramanyam, District 87, sessions 2020-2023; https://subramanyam.house.gov/about: Virginia House of Delegates (2019-2023) and Virginia State Senate (2023-2024); LegiScan VA people 21407 Rep HD-087 (1718-2098), Sen SD-032 (2113-2149) (read 2026-12-09) (CA_0666)'),
  ('e2542ec1-213a-403b-bcda-e956a9384dcb', 'Joshua G. Cole', '21406', 'https://history.house.virginia.gov/members/9984 (House Clerk): Joshua G. Cole, Sessions Served 2020-2021 (District 28) and 2024-Present (District 65); LegiScan VA people 21406 Rep HD-028 (1718-1845) and his trusted id 24977 share Vote Smart id 176553 (read 2026-12-09) (CA_0666)'),
  ('9e3f9d94-ec56-4d9e-811f-8b4672494362', 'Ghazala Hashmi', '21451', 'LIS 2022 member page legacylis.virginia.gov/cgi-bin/legp604.exe?221+mbr+S108: Senator Ghazala F. Hashmi, Senate District 10; https://www.ltgov.virginia.gov/about/about-the-lt-gov/: served in the Virginia State Senate, first elected in 2019; LegiScan VA people 21451 Sen SD-010 (1718-2149), SD-015 (2237, 2270) (read 2026-12-09) (CA_0666)');

DO $$
DECLARE v_bad text;
BEGIN
  SELECT string_agg(r.pid || ' is ' || coalesce(p.full_name, 'missing') || ', not ' || r.full_name, ', ') INTO v_bad
    FROM ca0666_rows r LEFT JOIN essentials.politicians p ON p.id = r.pid
   WHERE p.full_name IS DISTINCT FROM r.full_name;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0666 PRE: wrong person: %', v_bad; END IF;

  SELECT string_agg(r.id_value || ' on ' || m.politician_id, ', ') INTO v_bad
    FROM ca0666_rows r JOIN essentials.legislative_politician_id_map m ON m.id_type = 'legiscan' AND m.id_value = r.id_value
   WHERE m.politician_id <> r.pid;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0666 PRE: id linked to someone else: %', v_bad; END IF;

  SELECT string_agg(DISTINCT r.full_name, ', ') INTO v_bad FROM ca0666_rows r
   WHERE NOT EXISTS (SELECT 1 FROM essentials.office_current_holder och WHERE och.politician_id = r.pid);
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0666 PRE: no current office: %', v_bad; END IF;

  SELECT string_agg(r.full_name || ' ' || m.id_value, ', ') INTO v_bad
    FROM ca0666_rows r JOIN essentials.legislative_politician_id_map m ON m.politician_id = r.pid AND m.id_type = 'legiscan'
   WHERE m.id_value <> r.id_value AND NOT (r.id_value = '21406' AND m.id_value = '24977');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0666 PRE: person already holds another LegiScan id: %', v_bad; END IF;
END $$;

UPDATE essentials.legislative_politician_id_map m
   SET match_method = 'manual', source = r.src, verified_at = now()
  FROM ca0666_rows r
 WHERE m.id_type = 'legiscan' AND m.id_value = r.id_value AND m.politician_id = r.pid AND m.match_method <> 'manual';

INSERT INTO essentials.legislative_politician_id_map (id, politician_id, id_type, id_value, verified_at, source, match_method)
SELECT gen_random_uuid(), r.pid, 'legiscan', r.id_value, now(), r.src, 'manual'
  FROM ca0666_rows r
 WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m WHERE m.id_type = 'legiscan' AND m.id_value = r.id_value);

DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM ca0666_rows r
    JOIN essentials.legislative_politician_id_map m ON m.id_type = 'legiscan' AND m.id_value = r.id_value AND m.politician_id = r.pid
   WHERE m.match_method = 'manual';
  IF v_n <> 5 THEN RAISE EXCEPTION 'CA_0666 POST: % of 5 rows trusted', v_n; END IF;
  RAISE NOTICE 'CA_0666 OK: 5 LegiScan ids trusted for 5 Virginia legislators of 2017-2024';
END $$;

COMMIT;
