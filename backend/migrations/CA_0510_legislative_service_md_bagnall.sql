BEGIN;

-- =============================================================================
-- CA_0510: essentials.legislative_service rows for MD (bill-history task 2.2, compound-surname follow-up (PR #1831))
-- =============================================================================
-- Created 2026-12-05 with Chris Andrews. Steward slot CA_0510. Adds rows only; overwrites no stored value.
-- Why: later bill-history tasks need to know how far back each sitting legislator served, to size how many
-- years of a state's bills to hold. Table: CA_0296 (service, not seat occupancy).
-- Source: Open States `people` @ dc7154ac (github.com/openstates/people),
--   via backend/scripts/legislative-service-openstates.ts -> backend/data/legislative-service/2026-12-05-MD-compound-proposal.json;
--   checked span by span against who sits: the Maryland General Assembly member lists (mgaleg.maryland.gov/mgawebsite/Members/Index/house and /senate, the 2023-2027 term); service: each member's page (mgaleg.maryland.gov/mgawebsite/Members/Details/<code>, the "Tenure" paragraph, prose read sentence by sentence), read 2026-12-05, by
--   backend/scripts/legislative-service-check-years.py -> backend/data/legislative-service/2026-12-05-MD-compound-check.json;
--   this file by backend/scripts/legislative-service-migration.py.
-- Matching (1 seated): 1 by the Open States person id in essentials.legislative_politician_id_map
--   (match_method seat). Our surname "Bagnall" is one part of Open States' "Bagnall Tudball": accepted
--   because the id is ours AND the record sits in our seat (flag surname-part-of-compound, PR #1831), 0 by seat, 0 by name, 0 unmatched.
-- Left out, OFF-ROSTER (0): the legislature's record for our seat names someone else or no one.
--   These need re-seating or vacating (not here):
--   (none)
-- Closed spans left out, rejected or unchecked by the legislature's record (0):
--   (none)
-- Open spans loaded with start UNKNOWN, as the legislature's record does not confirm the Open States start (0):
--   (none)
-- Also left out by the proposal tool itself: closed spans that overlap another span of the same person (one of
--   them is wrong; their earlier service is missing, not wrong): none.
-- Rows: 2 for 1 people. Earliest known start among them: 2019-01-09 Heather Bagnall. The legislature's record reaches
--   further back: earliest service among them is 2019 (Heather Bagnall).
-- Runs once: it refuses if this person already has rows. (MD itself already has rows from the batch migration;
--   this person was left out of it because the matcher then refused Open States' compound surname "Bagnall Tudball".)
--
-- ROLLBACK: delete from essentials.legislative_service where source like '%| CA_0510%';
-- STATUS: not applied.
-- =============================================================================

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM essentials.legislative_service WHERE politician_id = '41749b94-11b8-4047-8421-95db0900d4b2') THEN
    RAISE EXCEPTION 'CA_0510: Heather Bagnall already has legislative_service rows; this file expects none';
  END IF;
END $$;

CREATE TEMP TABLE ca_0510_rows (politician_id uuid, state_usps text, chamber text, district_label text, service_start date,
  start_precision text, service_end date, end_precision text, source text) ON COMMIT DROP;
INSERT INTO ca_0510_rows VALUES
  ('41749b94-11b8-4047-8421-95db0900d4b2'::uuid, 'MD', 'lower', '33C', '2023-01-11'::date, 'day', NULL::date, NULL, 'OpenStates people @dc7154ac ocd-person/396e14a6-1903-4a12-ad7b-aefae5263b0c (openstates id (id map)) | proposal backend/data/legislative-service/2026-12-05-MD-compound-proposal.json | checked against https://mgaleg.maryland.gov/mgawebsite/Members/Details/bagnall01 | CA_0510'),
  ('41749b94-11b8-4047-8421-95db0900d4b2'::uuid, 'MD', 'lower', '33', '2019-01-09'::date, 'day', '2023-01-10'::date, 'day', 'OpenStates people @dc7154ac ocd-person/396e14a6-1903-4a12-ad7b-aefae5263b0c (openstates id (id map)) | proposal backend/data/legislative-service/2026-12-05-MD-compound-proposal.json | checked against https://mgaleg.maryland.gov/mgawebsite/Members/Details/bagnall01 | CA_0510');

-- Every person must still be seated in MD today (a seat change since the proposal would make an open span wrong).
DO $$
DECLARE n int;
BEGIN
  SELECT count(DISTINCT r.politician_id) INTO n FROM ca_0510_rows r
   WHERE NOT EXISTS (SELECT 1 FROM essentials.office_current_holder och
                       JOIN essentials.offices o ON o.id = och.office_id JOIN essentials.districts d ON d.id = o.district_id
                      WHERE och.politician_id = r.politician_id AND upper(d.state) = 'MD'
                        AND d.district_type IN ('STATE_UPPER', 'STATE_LOWER'));
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0510: % person(s) in this file are no longer seated in MD', n; END IF;
END $$;

INSERT INTO essentials.legislative_service (politician_id, state_usps, chamber, district_label, service_start, start_precision, service_end, end_precision, source)
SELECT r.politician_id, r.state_usps, r.chamber, r.district_label, r.service_start, r.start_precision, r.service_end, r.end_precision, r.source
  FROM ca_0510_rows r
 WHERE NOT EXISTS ( SELECT 1 FROM essentials.legislative_service s
                    WHERE s.politician_id = r.politician_id AND s.state_usps = r.state_usps AND s.chamber = r.chamber
                      AND coalesce(s.district_label, '') = coalesce(r.district_label, '')
                      AND s.service_start IS NOT DISTINCT FROM r.service_start AND s.service_end IS NOT DISTINCT FROM r.service_end);

DO $$
DECLARE v int; missing int;
BEGIN
  SELECT count(*) INTO missing FROM ca_0510_rows r WHERE NOT EXISTS ( SELECT 1 FROM essentials.legislative_service s
                    WHERE s.politician_id = r.politician_id AND s.state_usps = r.state_usps AND s.chamber = r.chamber
                      AND coalesce(s.district_label, '') = coalesce(r.district_label, '')
                      AND s.service_start IS NOT DISTINCT FROM r.service_start AND s.service_end IS NOT DISTINCT FROM r.service_end);
  IF missing <> 0 THEN RAISE EXCEPTION 'CA_0510: % proposed span(s) are not on file after the insert', missing; END IF;
  SELECT count(*) INTO v FROM essentials.legislative_service WHERE source LIKE '%| CA_0510%';
  IF v <> 2 THEN RAISE EXCEPTION 'CA_0510: expected 2 rows from this migration, found %', v; END IF;
  SELECT count(*) INTO v FROM essentials.legislative_service WHERE state_usps = 'MD' AND politician_id = '41749b94-11b8-4047-8421-95db0900d4b2' AND service_end IS NULL;
  IF v <> 1 THEN RAISE EXCEPTION 'CA_0510: expected one open span per person (1), found %', v; END IF;
END $$;

COMMIT;
