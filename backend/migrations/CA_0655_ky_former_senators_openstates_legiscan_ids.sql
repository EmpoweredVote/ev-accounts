-- CA_0655_ky_former_senators_openstates_legiscan_ids.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08 (bill-history 9x KY people
-- leads, combined follow-ups run, worker B3).
--
-- =============================================================================
-- CA_0655: trusted ids for two former Kentucky senators we track: Morgan McGarvey (U.S. Representative KY-3) gets his
-- LegiScan id; Ralph Alvarado (2026 candidate, U.S. House KY-6) gets his Open States and LegiScan ids
-- =============================================================================
-- WHY: the KY Open States load (PR #2030) and the LegiScan supplements from disk (PR #2048 and the 9x-ky-zero-totals run)
-- skipped these people's votes and sponsorships as "not held". Follow-up 2026-12-08-bill-history-9x-ky-people-leads
-- (people-skipped.tsv: McGarvey 1,849 disk votes, Alvarado 1,851). One migration gives each person the ids they lack
-- (CA_0524 / CA_0647 / CA_0651 pattern: seat history + official page). A name match alone is never a link (ADR 0009).
--
-- PROOF (fetched 2026-12-08 with curl; copies with sha256 in .planning/research/bill-history/followups/ky/pages/INDEX.txt):
--   - Morgan McGarvey (politician 9c8e165b, U.S. Representative KY-3; already holds bioguide M001220 by seat and Open States
--     9983a801 manual, CA_0631). LegiScan 14927 is "Morgan McGarvey", Sen SD-019, in every KY dataset on disk 2017RS-2022SS.
--     LRC member page for Senate district 19 (https://legislature.ky.gov/Legislators/Pages/Legislator-Profile.aspx?
--     DistrictNumber=119, archived http://web.archive.org/web/20200506215310/...): "Senator Morgan McGarvey (D) Minority
--     Floor Leader ... Service Senate 2012 - Present". https://mcgarvey.house.gov/about: "before being elected to Congress,
--     served for a decade in the Kentucky State Senate, including four years as the Minority Leader".
--   - Ralph Alvarado (politician 78d26017; no office: a 2026 candidate for U.S. House KY-6, race_candidates row, and the row's
--     FEC id H6KY06192 is 'confirmed' in transparent_motivations.fec_candidate_ids). Open States c2d18e4a "Ralph Alvarado"
--     (Senate, membership to 2023-01-06; home city Winchester; legacy KYL000220) and LegiScan 16604 "Ralph Alvarado", Sen
--     SD-028 (KY datasets 2017RS-2022SS). KY 2023RS SR 26 (https://apps.legislature.ky.gov/recorddocuments/bill/23RS/sr26/
--     bill.pdf): "honoring the extraordinary service of Senator Ralph Alvarado ... has since lived in Winchester, Kentucky ...
--     elected to the Kentucky Senate in 2014 to represent the 28th district". FEC candidate H6KY06192 (api.open.fec.gov
--     /v1/candidate/H6KY06192/): "ALVARADO, RALPH A", WINCHESTER KY 40392, House KY-06, 2026. The governor of Tennessee
--     (tn.gov/governor/news/2022/11/22/...): "Alvarado has served in the Kentucky State Senate since 2015".
--     Linked although he holds no office: the row is a candidate we track (decision in the follow-up file).
--
-- Not linked (lead only): Charles Booker (politician b5cc94df, 2026 U.S. Senate candidate; LegiScan 20270 Rep HD-043, Open
-- States b8e08787). The LRC page shows Rep. Charles Booker (D) HD-43, but no official page found ties him to the candidate row
-- beyond name, city and party.
--
-- WHAT THIS DOES: inserts 3 rows (match_method 'manual', source names the pages). Overwrites nothing.
-- Idempotent: a re-run writes 0 rows and the gate passes. Rollback: DELETE the rows whose source ends '(CA_0655)'.
--
-- GATE: PRE — each uuid is the named person; no id is linked to someone else; nobody holds an Open States or LegiScan id
-- this file does not name for them (McGarvey's Open States id aside, listed in ca0655_kept); each person holds a current
-- office or a candidacy. POST — all 3 rows trusted ('manual', tagged).
--
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0655_ky_former_senators_openstates_legiscan_ids.sql

BEGIN;

CREATE TEMP TABLE ca0655_rows (pid uuid, full_name text, id_type text, id_value text, src text) ON COMMIT DROP;
INSERT INTO ca0655_rows VALUES
  ('9c8e165b-9079-4ed2-ad0a-0a9d98fd9931', 'Morgan McGarvey', 'legiscan', '14927', 'manual: LegiScan 14927 "Morgan McGarvey" (Sen SD-019, KY datasets 2017RS-2022SS on disk) = the LRC member page for Senate district 19 (https://legislature.ky.gov/Legislators/Pages/Legislator-Profile.aspx?DistrictNumber=119, archived 2020-05-06): "Senator Morgan McGarvey (D) Minority Floor Leader ... Service Senate 2012 - Present"; https://mcgarvey.house.gov/about: "served for a decade in the Kentucky State Senate, including four years as the Minority Leader" (read 2026-12-08) (CA_0655)'),
  ('78d26017-245c-40e7-a855-6c2d230816e3', 'Ralph Alvarado', 'openstates', 'ocd-person/c2d18e4a-15c9-440c-9bec-f533a03b4235', 'manual: Open States record "Ralph Alvarado" (Kentucky Senate to 2023-01-06; home city Winchester; legacy KYL000220) and LegiScan 16604 (Sen SD-028) = KY 2023RS SR 26 (https://apps.legislature.ky.gov/recorddocuments/bill/23RS/sr26/bill.pdf): "Senator Ralph Alvarado ... has since lived in Winchester, Kentucky ... elected to the Kentucky Senate in 2014 to represent the 28th district"; this row''s FEC candidate H6KY06192 (U.S. House KY-06, 2026): "ALVARADO, RALPH A", Winchester KY (read 2026-12-08) (CA_0655)'),
  ('78d26017-245c-40e7-a855-6c2d230816e3', 'Ralph Alvarado', 'legiscan', '16604', 'manual: LegiScan 16604 "Ralph Alvarado" (Sen SD-028, KY datasets 2017RS-2022SS on disk) and Open States c2d18e4a = KY 2023RS SR 26 (https://apps.legislature.ky.gov/recorddocuments/bill/23RS/sr26/bill.pdf): "Senator Ralph Alvarado ... has since lived in Winchester, Kentucky ... elected to the Kentucky Senate in 2014 to represent the 28th district"; this row''s FEC candidate H6KY06192 (U.S. House KY-06, 2026): "ALVARADO, RALPH A", Winchester KY (read 2026-12-08) (CA_0655)');

-- Ids these people already hold, which this file expects and leaves alone.
CREATE TEMP TABLE ca0655_kept (pid uuid, id_type text, id_value text) ON COMMIT DROP;
INSERT INTO ca0655_kept VALUES
  ('9c8e165b-9079-4ed2-ad0a-0a9d98fd9931', 'openstates', 'ocd-person/9983a801-0a07-4d17-bca0-afb9576ebe69');

DO $$
DECLARE v_bad text;
BEGIN
  SELECT string_agg(DISTINCT r.pid || ' is ' || coalesce(p.full_name, 'missing') || ', not ' || r.full_name, ', ') INTO v_bad
    FROM ca0655_rows r LEFT JOIN essentials.politicians p ON p.id = r.pid
   WHERE p.full_name IS DISTINCT FROM r.full_name;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0655 PRE: wrong person: %', v_bad; END IF;

  SELECT string_agg(r.id_type || ' ' || r.id_value || ' on ' || m.politician_id, ', ') INTO v_bad
    FROM ca0655_rows r JOIN essentials.legislative_politician_id_map m ON m.id_type = r.id_type AND m.id_value = r.id_value
   WHERE m.politician_id <> r.pid;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0655 PRE: id linked to someone else: %', v_bad; END IF;

  SELECT string_agg(r.full_name || ' ' || m.id_type || ' ' || m.id_value, ', ') INTO v_bad
    FROM (SELECT DISTINCT pid, full_name FROM ca0655_rows) r
    JOIN essentials.legislative_politician_id_map m ON m.politician_id = r.pid AND m.id_type IN ('openstates', 'legiscan')
   WHERE NOT EXISTS (SELECT 1 FROM ca0655_rows x WHERE x.pid = r.pid AND x.id_type = m.id_type AND x.id_value = m.id_value)
     AND NOT EXISTS (SELECT 1 FROM ca0655_kept k WHERE k.pid = r.pid AND k.id_type = m.id_type AND k.id_value = m.id_value);
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0655 PRE: person already holds an id this file does not name: %', v_bad; END IF;

  SELECT string_agg(k.id_type || ' ' || k.id_value, ', ') INTO v_bad FROM ca0655_kept k
   WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
                      WHERE m.politician_id = k.pid AND m.id_type = k.id_type AND m.id_value = k.id_value);
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0655 PRE: an id this file expects held is not: %', v_bad; END IF;

  SELECT string_agg(DISTINCT r.full_name, ', ') INTO v_bad FROM ca0655_rows r
   WHERE NOT EXISTS (SELECT 1 FROM essentials.office_current_holder och WHERE och.politician_id = r.pid)
     AND NOT EXISTS (SELECT 1 FROM essentials.race_candidates rc WHERE rc.politician_id = r.pid);
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0655 PRE: neither a current office nor a candidacy: %', v_bad; END IF;

  SELECT string_agg(m.id_value || ' ' || m.match_method, ', ') INTO v_bad
    FROM ca0655_rows r JOIN essentials.legislative_politician_id_map m ON m.id_type = r.id_type AND m.id_value = r.id_value
   WHERE m.match_method <> 'manual';
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0655 PRE: an existing row this file does not expect: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (id, politician_id, id_type, id_value, verified_at, source, match_method)
SELECT gen_random_uuid(), r.pid, r.id_type, r.id_value, now(), r.src, 'manual'
  FROM ca0655_rows r
 WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m WHERE m.id_type = r.id_type AND m.id_value = r.id_value);

DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM ca0655_rows r
    JOIN essentials.legislative_politician_id_map m ON m.id_type = r.id_type AND m.id_value = r.id_value AND m.politician_id = r.pid
   WHERE m.match_method = 'manual' AND m.source LIKE '%(CA_0655)';
  IF v_n <> 3 THEN RAISE EXCEPTION 'CA_0655 POST: % of 3 rows trusted', v_n; END IF;
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map WHERE source LIKE '%(CA_0655)';
  IF v_n <> 3 THEN RAISE EXCEPTION 'CA_0655 POST: % map rows carry the CA_0655 tag, expected 3', v_n; END IF;
  RAISE NOTICE 'CA_0655 OK: 3 Open States and LegiScan ids trusted for 2 former Kentucky senators';
END $$;

COMMIT;
