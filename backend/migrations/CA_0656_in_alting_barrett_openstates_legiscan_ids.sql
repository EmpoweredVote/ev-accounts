-- CA_0656_in_alting_barrett_openstates_legiscan_ids.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08 (bill-history 9x IN people
-- leads, combined follow-ups run, worker B3).
--
-- =============================================================================
-- CA_0656: trusted Open States and LegiScan ids for two Indiana legislators whose seats we hold: Sen. Ron Alting (SD-22,
-- 1998-2026) and Rep. Brad Barrett (HD-56, 2018-2026)
-- =============================================================================
-- WHY: the IN 2024 LegiScan supplement from disk (disk-gaps run W8) skipped their votes: "no seat pair: <name> has no trusted
-- Open States id yet" (people-skipped.txt: Alting 309 votes, Barrett 316), and the IN Open States 2024 load skipped them as not
-- held. Follow-up 2026-12-08-bill-history-9x-in-people-leads item 1. One migration gives both ids (CA_0524 / CA_0651 pattern:
-- seat history + official page). A name match alone is never a link (ADR 0009). The link is the trigger task 59 waits for
-- (their 2017-2023 votes; not this file).
--
-- PROOF (fetched 2026-12-08 with curl; iga.in.gov member pages are a script app; copies with sha256 in
-- .planning/research/bill-history/followups/in/pages/INDEX.txt):
--   - Ron Alting (politician 27844ca9, office_terms: State Senate District 22, 1998-11-04 to 2026-11-03). Open States 91572a47
--     "Ron Alting": Senate membership from 1998-11-04, the same day. LegiScan 5621 "Ronnie Alting", Sen SD-022 (IN-2106 on disk).
--     Indiana Senate Republicans biography (www.IndianaSenateRepublicans.com/Alting, alting-2023-bio.pdf): "STATE SENATOR RON
--     ALTING, SENATE DISTRICT 22 ... Senator.Alting@iga.in.gov ... president until 1998 when he was elected to represent Senate
--     District 22 in the Indiana State Senate".
--   - Brad Barrett (politician 64652750, office_terms: State House District 56, 2018-11-07 to 2026-11-03). Open States 6629fcea
--     "Brad Barrett": House membership from 2018-11-07, the same day. LegiScan 20010 "Bradford Barrett", Rep HD-056 (IN-2106).
--     Indiana House Republicans, "Barrett sworn in as new state representative for House District 56" (2018-11-21): "Bradford
--     Barrett of Richmond took the oath of office Tuesday to serve as state representative for House District 56".
--   Not touched: two bare rows of the same names (f6c3d3c6 "Ronnie Alting", fb36e358 "Bradford Barrett"; created 2026-05-22,
--   no office, no race, no id) — a duplicate-people lead, listed in the follow-up file.
--
-- WHAT THIS DOES: inserts 4 rows (match_method 'manual', source names the pages). Overwrites nothing.
-- Idempotent: a re-run writes 0 rows and the gate passes. Rollback: DELETE the rows whose source ends '(CA_0656)'.
--
-- GATE: PRE — each uuid is the named person; no id is linked to someone else; neither person holds an Open States or LegiScan
-- id; each person holds (or held) the named seat in office_terms. POST — all 4 rows trusted ('manual', tagged).
--
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0656_in_alting_barrett_openstates_legiscan_ids.sql

BEGIN;

CREATE TEMP TABLE ca0656_rows (pid uuid, full_name text, seat text, id_type text, id_value text, src text) ON COMMIT DROP;
INSERT INTO ca0656_rows VALUES
  ('27844ca9-5243-48e1-8053-c3ef4e12c0fe', 'Ron Alting', 'State Senate District 22', 'openstates', 'ocd-person/91572a47-dcdf-4be5-8fec-99630da33a39', 'manual: Open States record "Ron Alting" (Indiana Senate from 1998-11-04 = our SD-22 term start) and LegiScan 5621 "Ronnie Alting" (Sen SD-022, IN 2024 dataset on disk) = Indiana Senate Republicans biography (www.IndianaSenateRepublicans.com/Alting, alting-2023-bio.pdf): "STATE SENATOR RON ALTING, SENATE DISTRICT 22 ... elected to represent Senate District 22 in the Indiana State Senate" (read 2026-12-08) (CA_0656)'),
  ('27844ca9-5243-48e1-8053-c3ef4e12c0fe', 'Ron Alting', 'State Senate District 22', 'legiscan', '5621', 'manual: LegiScan 5621 "Ronnie Alting" (Sen SD-022, IN 2024 dataset on disk) and Open States 91572a47 (Indiana Senate from 1998-11-04 = our SD-22 term start) = Indiana Senate Republicans biography (www.IndianaSenateRepublicans.com/Alting, alting-2023-bio.pdf): "STATE SENATOR RON ALTING, SENATE DISTRICT 22 ... elected to represent Senate District 22 in the Indiana State Senate" (read 2026-12-08) (CA_0656)'),
  ('64652750-ddd9-434f-b869-e95290d9eea4', 'Brad Barrett', 'State House District 56', 'openstates', 'ocd-person/6629fcea-f482-4e63-872d-d2f8734502ca', 'manual: Open States record "Brad Barrett" (Indiana House from 2018-11-07 = our HD-56 term start) and LegiScan 20010 "Bradford Barrett" (Rep HD-056, IN 2024 dataset on disk) = Indiana House Republicans release 2018-11-21 (https://www.indianahouserepublicans.com/news/press-releases/barrett-sworn-in-as-new-state-representative-for-house-district-56/): "Bradford Barrett of Richmond took the oath of office Tuesday to serve as state representative for House District 56" (read 2026-12-08) (CA_0656)'),
  ('64652750-ddd9-434f-b869-e95290d9eea4', 'Brad Barrett', 'State House District 56', 'legiscan', '20010', 'manual: LegiScan 20010 "Bradford Barrett" (Rep HD-056, IN 2024 dataset on disk) and Open States 6629fcea (Indiana House from 2018-11-07 = our HD-56 term start) = Indiana House Republicans release 2018-11-21 (https://www.indianahouserepublicans.com/news/press-releases/barrett-sworn-in-as-new-state-representative-for-house-district-56/): "Bradford Barrett of Richmond took the oath of office Tuesday to serve as state representative for House District 56" (read 2026-12-08) (CA_0656)');

DO $$
DECLARE v_bad text;
BEGIN
  SELECT string_agg(DISTINCT r.pid || ' is ' || coalesce(p.full_name, 'missing') || ', not ' || r.full_name, ', ') INTO v_bad
    FROM ca0656_rows r LEFT JOIN essentials.politicians p ON p.id = r.pid
   WHERE p.full_name IS DISTINCT FROM r.full_name;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0656 PRE: wrong person: %', v_bad; END IF;

  SELECT string_agg(r.id_type || ' ' || r.id_value || ' on ' || m.politician_id, ', ') INTO v_bad
    FROM ca0656_rows r JOIN essentials.legislative_politician_id_map m ON m.id_type = r.id_type AND m.id_value = r.id_value
   WHERE m.politician_id <> r.pid;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0656 PRE: id linked to someone else: %', v_bad; END IF;

  SELECT string_agg(r.full_name || ' ' || m.id_type || ' ' || m.id_value, ', ') INTO v_bad
    FROM (SELECT DISTINCT pid, full_name FROM ca0656_rows) r
    JOIN essentials.legislative_politician_id_map m ON m.politician_id = r.pid AND m.id_type IN ('openstates', 'legiscan')
   WHERE NOT EXISTS (SELECT 1 FROM ca0656_rows x WHERE x.pid = r.pid AND x.id_type = m.id_type AND x.id_value = m.id_value);
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0656 PRE: person already holds an id this file does not name: %', v_bad; END IF;

  SELECT string_agg(DISTINCT r.full_name || ' (' || r.seat || ')', ', ') INTO v_bad FROM ca0656_rows r
   WHERE NOT EXISTS (SELECT 1 FROM essentials.office_terms t JOIN essentials.offices o ON o.id = t.office_id
                       JOIN essentials.districts d ON d.id = o.district_id
                      WHERE t.politician_id = r.pid AND d.label = r.seat);
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0656 PRE: no term in the named seat: %', v_bad; END IF;

  SELECT string_agg(m.id_value || ' ' || m.match_method, ', ') INTO v_bad
    FROM ca0656_rows r JOIN essentials.legislative_politician_id_map m ON m.id_type = r.id_type AND m.id_value = r.id_value
   WHERE m.match_method <> 'manual';
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0656 PRE: an existing row this file does not expect: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (id, politician_id, id_type, id_value, verified_at, source, match_method)
SELECT gen_random_uuid(), r.pid, r.id_type, r.id_value, now(), r.src, 'manual'
  FROM ca0656_rows r
 WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m WHERE m.id_type = r.id_type AND m.id_value = r.id_value);

DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM ca0656_rows r
    JOIN essentials.legislative_politician_id_map m ON m.id_type = r.id_type AND m.id_value = r.id_value AND m.politician_id = r.pid
   WHERE m.match_method = 'manual' AND m.source LIKE '%(CA_0656)';
  IF v_n <> 4 THEN RAISE EXCEPTION 'CA_0656 POST: % of 4 rows trusted', v_n; END IF;
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map WHERE source LIKE '%(CA_0656)';
  IF v_n <> 4 THEN RAISE EXCEPTION 'CA_0656 POST: % map rows carry the CA_0656 tag, expected 4', v_n; END IF;
  RAISE NOTICE 'CA_0656 OK: 4 Open States and LegiScan ids trusted for 2 Indiana legislators';
END $$;

COMMIT;
