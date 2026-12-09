-- CA_0651_ga_legislators_openstates_legiscan_ids.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08 (bill-history 4x GA follow-ups,
-- combined follow-ups run, worker B2).
--
-- =============================================================================
-- CA_0651: trusted Open States and LegiScan ids for four Georgia legislators, sitting and former, who hold an office we
-- track (a record follows the official, ADR 0010 § 5 as amended by CA_0495)
-- =============================================================================
-- WHY: the GA Open States load (2017_18 ... 2021_ss, 2023_ss, 2026_ss) and the LegiScan supplements from disk (PR #2045)
-- skipped these people's votes and sponsorships as "not held". Follow-up files 2026-12-08-bill-history-4x-ga-followups
-- (items 2, 3, 4) and -9x-ga-people-leads (leads 1, 2). One migration gives each person the ids they lack (CA_0581 / CA_0606
-- / CA_0524 / CA_0647 pattern).
--
-- PROOF (read 2026-12-08 in a browser: legis.ga.gov and bioguide.congress.gov script their pages, sos.ga.gov is behind a bot
-- wall for curl; text copies with sha256 in .planning/research/bill-history/followups/ga/pages/INDEX.txt). A name match alone
-- is never a link (ADR 0009). The legislature's member number is the key here: legis.ga.gov/members/<chamber>/<n> is the same
-- number as the Open States record's `georgia_id`/`guid` extra and its portrait file name, so each Open States record below
-- is tied to the legislature's own member page, and that page (for the session named) states the seat.
--   - Freddie Powell Sims (sitting SD-12): Open States a0bfdc0d "Freddie Sims", Senate 12 from 2009-01-12, georgia_id 209,
--     portrait sims-freddie-209; legis.ga.gov/members/senate/209 (2025-2026): "Senator Freddie Powell Sims 12th District ...
--     Sworn in to Georgia Senate January 12, 2009". She already holds LegiScan 2008 (manual).
--     Why the weekly seat match missed her: SD-12 had no office_terms row until 2026-12-06 (an office with no term is
--     invisible), and the last GA seat sync ran 2026-11-20. A dry run of sync-member-ids.ts --states GA today proposes this
--     same row by seat (plus ga-member 209, left to the weekly job).
--   - Derrick Jackson (sitting HD-68): his second Open States record 9c6d1032 (House 64 to 2023-01-09, legacy GAL000445,
--     portrait jackson-derrick-4891, the same as his held record 9046fcb2); legis.ga.gov/members/house/4891?session=1029
--     (2021-2022): "Representative Derrick Jackson 64th District ... Tyrone ... Sworn in January 9, 2017 Sworn in again June
--     29, 2023"; session=1033 (2025-2026) is the same member number at the 68th District. He already holds Open States
--     9046fcb2 (seat) and LegiScan 18889 (id_crosswalk).
--   - Nikema Williams (U.S. Rep. GA-5): Open States dc77cfbd (Senate 39 to 2020-12-31, guid 4919, portrait "WilliamsNikema
--     4919") and LegiScan 19535 (Sen SD-039 in the GA-1404, 1614, 1618, 1738 datasets on disk); legis.ga.gov/members/
--     senate/4919?session=27 (2019-2020): "Senator Nikema Williams 39th District"; bioguide.congress.gov W000788 (U.S. House):
--     "member of the Georgia state senate, 2017-2021".
--   - Brad Raffensperger (Secretary of State): Open States 02e75ac0 (House 50 2015-02-10 to 2019-01-14, then Secretary of
--     State; guid 875) and LegiScan 17557 (Rep HD-050 in the GA-1124, 1404, 1614 datasets); legis.ga.gov/members/house/875?
--     session=25 (2017-2018): "Representative Brad Raffensperger 50th District ... Johns Creek ... Sworn In February 10, 2015";
--     sos.ga.gov/page/about-secretary-raffensperger: "he was elected to the Georgia House of Representatives where he then
--     served for two-terms, and in 2018 Georgia voters elected him Secretary of State".
--
-- WHAT THIS DOES: inserts 6 rows (match_method 'manual', source names the pages). Overwrites nothing.
-- Idempotent: a re-run writes 0 rows and the gate passes. Rollback: DELETE the rows whose source ends '(CA_0651)'.
--
-- GATE: PRE — each uuid is the named person; no id is linked to someone else; nobody holds an Open States or LegiScan id
-- this file does not name for them (the three ids already held, listed in ca0651_kept, aside); each person holds a current
-- office. POST — all 6 rows trusted ('manual', tagged).
--
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0651_ga_legislators_openstates_legiscan_ids.sql

BEGIN;

CREATE TEMP TABLE ca0651_rows (pid uuid, full_name text, id_type text, id_value text, src text) ON COMMIT DROP;
INSERT INTO ca0651_rows VALUES
  ('58abaf9d-0afa-48e1-942d-742ff678e1c3', 'Freddie Powell Sims', 'openstates', 'ocd-person/a0bfdc0d-4110-4cd2-b83c-834bba4300f5', 'manual: Open States record "Freddie Sims" (Senate 12 from 2009-01-12; georgia_id 209, portrait sims-freddie-209) = the legislature''s member 209; https://www.legis.ga.gov/members/senate/209 (2025-2026 Regular Session): "Senator Freddie Powell Sims 12th District ... Sworn in to Georgia Senate January 12, 2009" (read 2026-12-08 in a browser). The weekly seat match missed her because SD-12 had no office_terms row until 2026-12-06 (CA_0651)'),
  ('3ca554be-27d6-4d65-a6f4-b7567f73b1a3', 'Derrick Jackson', 'openstates', 'ocd-person/9c6d1032-c14f-4b57-90df-eaa1273cc336', 'manual: second Open States record "Derrick Jackson" (House 64 to 2023-01-09; legacy GAL000445; portrait jackson-derrick-4891, the same as his held record 9046fcb2) = the legislature''s member 4891; https://www.legis.ga.gov/members/house/4891?session=1029 (2021-2022 Regular Session): "Representative Derrick Jackson 64th District ... Tyrone ... Sworn in January 9, 2017 Sworn in again June 29, 2023"; the same member number is the 68th District in 2025-2026 (read 2026-12-08 in a browser) (CA_0651)'),
  ('acb046eb-1db6-44bf-a50b-32d16df15057', 'Nikema Williams', 'openstates', 'ocd-person/dc77cfbd-4ba3-40fb-8c33-50715c502f97', 'manual: Open States record "Nikema Williams" (Senate 39 to 2020-12-31; guid 4919) and LegiScan 19535 (Sen SD-039, GA 2017-2020 datasets on disk) = the legislature''s member 4919; https://www.legis.ga.gov/members/senate/4919?session=27 (2019-2020 Regular Session): "Senator Nikema Williams 39th District"; https://bioguide.congress.gov/search/bio/W000788 (U.S. Representative): "member of the Georgia state senate, 2017-2021" (read 2026-12-08 in a browser) (CA_0651)'),
  ('acb046eb-1db6-44bf-a50b-32d16df15057', 'Nikema Williams', 'legiscan', '19535', 'manual: Open States record "Nikema Williams" (Senate 39 to 2020-12-31; guid 4919) and LegiScan 19535 (Sen SD-039, GA 2017-2020 datasets on disk) = the legislature''s member 4919; https://www.legis.ga.gov/members/senate/4919?session=27 (2019-2020 Regular Session): "Senator Nikema Williams 39th District"; https://bioguide.congress.gov/search/bio/W000788 (U.S. Representative): "member of the Georgia state senate, 2017-2021" (read 2026-12-08 in a browser) (CA_0651)'),
  ('b5c0a945-8e4f-4617-895d-a75be0e3b48c', 'Brad Raffensperger', 'openstates', 'ocd-person/02e75ac0-4350-4305-980e-8dc0462c5cc1', 'manual: Open States record "Brad Raffensperger" (House 50 2015-02-10 to 2019-01-14, then Secretary of State; guid 875) and LegiScan 17557 (Rep HD-050, GA 2015-2018 datasets on disk) = the legislature''s member 875; https://www.legis.ga.gov/members/house/875?session=25 (2017-2018 Regular Session): "Representative Brad Raffensperger 50th District ... Johns Creek ... Sworn In February 10, 2015"; https://sos.ga.gov/page/about-secretary-raffensperger (Secretary of State): "he was elected to the Georgia House of Representatives where he then served for two-terms, and in 2018 Georgia voters elected him Secretary of State" (read 2026-12-08 in a browser) (CA_0651)'),
  ('b5c0a945-8e4f-4617-895d-a75be0e3b48c', 'Brad Raffensperger', 'legiscan', '17557', 'manual: Open States record "Brad Raffensperger" (House 50 2015-02-10 to 2019-01-14, then Secretary of State; guid 875) and LegiScan 17557 (Rep HD-050, GA 2015-2018 datasets on disk) = the legislature''s member 875; https://www.legis.ga.gov/members/house/875?session=25 (2017-2018 Regular Session): "Representative Brad Raffensperger 50th District ... Johns Creek ... Sworn In February 10, 2015"; https://sos.ga.gov/page/about-secretary-raffensperger (Secretary of State): "he was elected to the Georgia House of Representatives where he then served for two-terms, and in 2018 Georgia voters elected him Secretary of State" (read 2026-12-08 in a browser) (CA_0651)');

-- Ids these people already hold, which this file expects and leaves alone.
CREATE TEMP TABLE ca0651_kept (pid uuid, id_type text, id_value text) ON COMMIT DROP;
INSERT INTO ca0651_kept VALUES
  ('58abaf9d-0afa-48e1-942d-742ff678e1c3', 'legiscan', '2008'),
  ('3ca554be-27d6-4d65-a6f4-b7567f73b1a3', 'openstates', 'ocd-person/9046fcb2-f3eb-4233-bd92-32c94e60f9df'),
  ('3ca554be-27d6-4d65-a6f4-b7567f73b1a3', 'legiscan', '18889');

DO $$
DECLARE v_bad text;
BEGIN
  SELECT string_agg(DISTINCT r.pid || ' is ' || coalesce(p.full_name, 'missing') || ', not ' || r.full_name, ', ') INTO v_bad
    FROM ca0651_rows r LEFT JOIN essentials.politicians p ON p.id = r.pid
   WHERE p.full_name IS DISTINCT FROM r.full_name;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0651 PRE: wrong person: %', v_bad; END IF;

  SELECT string_agg(r.id_type || ' ' || r.id_value || ' on ' || m.politician_id, ', ') INTO v_bad
    FROM ca0651_rows r JOIN essentials.legislative_politician_id_map m ON m.id_type = r.id_type AND m.id_value = r.id_value
   WHERE m.politician_id <> r.pid;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0651 PRE: id linked to someone else: %', v_bad; END IF;

  SELECT string_agg(r.full_name || ' ' || m.id_type || ' ' || m.id_value, ', ') INTO v_bad
    FROM (SELECT DISTINCT pid, full_name FROM ca0651_rows) r
    JOIN essentials.legislative_politician_id_map m ON m.politician_id = r.pid AND m.id_type IN ('openstates', 'legiscan')
   WHERE NOT EXISTS (SELECT 1 FROM ca0651_rows x WHERE x.pid = r.pid AND x.id_type = m.id_type AND x.id_value = m.id_value)
     AND NOT EXISTS (SELECT 1 FROM ca0651_kept k WHERE k.pid = r.pid AND k.id_type = m.id_type AND k.id_value = m.id_value);
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0651 PRE: person already holds an id this file does not name: %', v_bad; END IF;

  SELECT string_agg(k.id_type || ' ' || k.id_value, ', ') INTO v_bad FROM ca0651_kept k
   WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
                      WHERE m.politician_id = k.pid AND m.id_type = k.id_type AND m.id_value = k.id_value);
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0651 PRE: an id this file expects held is not: %', v_bad; END IF;

  SELECT string_agg(DISTINCT r.full_name, ', ') INTO v_bad FROM ca0651_rows r
   WHERE NOT EXISTS (SELECT 1 FROM essentials.office_current_holder och WHERE och.politician_id = r.pid);
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0651 PRE: no current office: %', v_bad; END IF;

  SELECT string_agg(m.id_value || ' ' || m.match_method, ', ') INTO v_bad
    FROM ca0651_rows r JOIN essentials.legislative_politician_id_map m ON m.id_type = r.id_type AND m.id_value = r.id_value
   WHERE m.match_method <> 'manual';
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0651 PRE: an existing row this file does not expect: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (id, politician_id, id_type, id_value, verified_at, source, match_method)
SELECT gen_random_uuid(), r.pid, r.id_type, r.id_value, now(), r.src, 'manual'
  FROM ca0651_rows r
 WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m WHERE m.id_type = r.id_type AND m.id_value = r.id_value);

DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM ca0651_rows r
    JOIN essentials.legislative_politician_id_map m ON m.id_type = r.id_type AND m.id_value = r.id_value AND m.politician_id = r.pid
   WHERE m.match_method = 'manual' AND m.source LIKE '%(CA_0651)';
  IF v_n <> 6 THEN RAISE EXCEPTION 'CA_0651 POST: % of 6 rows trusted', v_n; END IF;
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map WHERE source LIKE '%(CA_0651)';
  IF v_n <> 6 THEN RAISE EXCEPTION 'CA_0651 POST: % map rows carry the CA_0651 tag, expected 6', v_n; END IF;
  RAISE NOTICE 'CA_0651 OK: 6 Open States and LegiScan ids trusted for 4 Georgia legislators';
END $$;

COMMIT;
