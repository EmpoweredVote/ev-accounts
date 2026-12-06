BEGIN;

-- =============================================================================
-- CA_0511: essentials.legislative_service rows for NC (bill-history task 2.2, compound-surname follow-up (PR #1831))
-- =============================================================================
-- Created 2026-12-05 with Chris Andrews. Steward slot CA_0511. Adds rows only; overwrites no stored value.
-- Why: later bill-history tasks need to know how far back each sitting legislator served, to size how many
-- years of a state's bills to hold. Table: CA_0296 (service, not seat occupancy).
-- Source: Open States `people` @ dc7154ac (github.com/openstates/people),
--   via backend/scripts/legislative-service-openstates.ts -> backend/data/legislative-service/2026-12-05-NC-compound-proposal.json;
--   checked span by span against who sits: the North Carolina General Assembly member lists for the 2025-2026 session (www.ncleg.gov/Members/MemberList/H and /S; cards marked Resigned or Deceased skipped), cross-checked with Members/MemberInfoReport/H and /S; service: the House and Senate Principal Clerks' per-session lists on the NCGA document site (www.ncleg.gov/Documents/9 and /10, one folder per session 2001-2026: the Senate "Seniority" list and the House "Members Terms" list, webservices.ncleg.gov/ViewDocSiteFile/N), a member named in session Y's list served Y-Y+1, read 2026-12-05, by
--   backend/scripts/legislative-service-check-years.py -> backend/data/legislative-service/2026-12-05-NC-compound-check.json;
--   this file by backend/scripts/legislative-service-migration.py.
-- Matching (1 seated): 1 by the Open States person id in essentials.legislative_politician_id_map
--   (match_method seat). Our surname "Helfrich" is one part of Open States' "Gardner Helfrich": accepted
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
-- Rows: 1 for 1 people. Earliest known start among them: 2025-01-01 Beth Helfrich. The legislature's record reaches
--   further back: earliest service among them is 2025 (Beth Helfrich).
-- Runs once: it refuses if this person already has rows. (NC itself already has rows from the batch migration;
--   this person was left out of it because the matcher then refused Open States' compound surname "Gardner Helfrich".)
--
-- ROLLBACK: delete from essentials.legislative_service where source like '%| CA_0511%';
-- STATUS: not applied.
-- =============================================================================

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM essentials.legislative_service WHERE politician_id = 'cbbf5ae6-0793-46fb-ba4f-e6e3ffe90849') THEN
    RAISE EXCEPTION 'CA_0511: Beth Helfrich already has legislative_service rows; this file expects none';
  END IF;
END $$;

CREATE TEMP TABLE ca_0511_rows (politician_id uuid, state_usps text, chamber text, district_label text, service_start date,
  start_precision text, service_end date, end_precision text, source text) ON COMMIT DROP;
INSERT INTO ca_0511_rows VALUES
  ('cbbf5ae6-0793-46fb-ba4f-e6e3ffe90849'::uuid, 'NC', 'lower', '98', '2025-01-01'::date, 'day', NULL::date, NULL, 'OpenStates people @dc7154ac ocd-person/cf469ccf-d24e-4ccd-a2fb-041806933b93 (openstates id (id map)) | proposal backend/data/legislative-service/2026-12-05-NC-compound-proposal.json | checked against https://www.ncleg.gov/Members/MemberList/H (district 98) ; Members/Biography/H/832 ; Principal Clerk session lists 2001-2026 | CA_0511');

-- Every person must still be seated in NC today (a seat change since the proposal would make an open span wrong).
DO $$
DECLARE n int;
BEGIN
  SELECT count(DISTINCT r.politician_id) INTO n FROM ca_0511_rows r
   WHERE NOT EXISTS (SELECT 1 FROM essentials.office_current_holder och
                       JOIN essentials.offices o ON o.id = och.office_id JOIN essentials.districts d ON d.id = o.district_id
                      WHERE och.politician_id = r.politician_id AND upper(d.state) = 'NC'
                        AND d.district_type IN ('STATE_UPPER', 'STATE_LOWER'));
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0511: % person(s) in this file are no longer seated in NC', n; END IF;
END $$;

INSERT INTO essentials.legislative_service (politician_id, state_usps, chamber, district_label, service_start, start_precision, service_end, end_precision, source)
SELECT r.politician_id, r.state_usps, r.chamber, r.district_label, r.service_start, r.start_precision, r.service_end, r.end_precision, r.source
  FROM ca_0511_rows r
 WHERE NOT EXISTS ( SELECT 1 FROM essentials.legislative_service s
                    WHERE s.politician_id = r.politician_id AND s.state_usps = r.state_usps AND s.chamber = r.chamber
                      AND coalesce(s.district_label, '') = coalesce(r.district_label, '')
                      AND s.service_start IS NOT DISTINCT FROM r.service_start AND s.service_end IS NOT DISTINCT FROM r.service_end);

DO $$
DECLARE v int; missing int;
BEGIN
  SELECT count(*) INTO missing FROM ca_0511_rows r WHERE NOT EXISTS ( SELECT 1 FROM essentials.legislative_service s
                    WHERE s.politician_id = r.politician_id AND s.state_usps = r.state_usps AND s.chamber = r.chamber
                      AND coalesce(s.district_label, '') = coalesce(r.district_label, '')
                      AND s.service_start IS NOT DISTINCT FROM r.service_start AND s.service_end IS NOT DISTINCT FROM r.service_end);
  IF missing <> 0 THEN RAISE EXCEPTION 'CA_0511: % proposed span(s) are not on file after the insert', missing; END IF;
  SELECT count(*) INTO v FROM essentials.legislative_service WHERE source LIKE '%| CA_0511%';
  IF v <> 1 THEN RAISE EXCEPTION 'CA_0511: expected 1 rows from this migration, found %', v; END IF;
  SELECT count(*) INTO v FROM essentials.legislative_service WHERE state_usps = 'NC' AND politician_id = 'cbbf5ae6-0793-46fb-ba4f-e6e3ffe90849' AND service_end IS NULL;
  IF v <> 1 THEN RAISE EXCEPTION 'CA_0511: expected one open span per person (1), found %', v; END IF;
END $$;

COMMIT;
