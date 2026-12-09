-- CA_0653_sc_norman_openstates_legiscan_ids.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08 (bill-history 4x SC follow-ups,
-- combined follow-ups run, worker B2).
--
-- =============================================================================
-- CA_0653: trusted Open States and LegiScan ids for Ralph Norman (U.S. Rep. SC-5), SC House 48 to 2017
-- (a record follows the official, ADR 0010 § 5 as amended by CA_0495)
-- =============================================================================
-- WHY: the SC Open States load (2017-2018) and the LegiScan supplement from disk (PR #2053) skipped his 168 sponsorships and
-- 36 votes as "not held". Follow-up files 2026-12-08-bill-history-4x-sc-followups (item 2) and -9x-sc-people-leads (lead 1).
-- CA_0630 left him out because norman.house.gov/about stated no SC House service and bioguide was behind a bot wall for curl.
--
-- PROOF (read 2026-12-08; copies with sha256 in .planning/research/bill-history/followups/sc/pages/INDEX.txt). A name match
-- alone is never a link (ADR 0009).
--   - Open States ocd-person/f91efd13 "Ralph W. Norman" (House 48, 2011-01-01 to 2018-12-31; legacy SCL000130; photo
--     scstatehouse.gov/images/members/1421590739.jpg) and LegiScan 2286 "Ralph Norman" (Rep HD-048 in the SC 2009-2018
--     datasets on disk).
--   - https://www.scstatehouse.gov/member?code=1421590739 (the legislature's member page; its code is the Open States
--     record's photo number; curl): "Representative Ralph W. Norman U.S. Representative Republican SC District 5 - U.S.
--     House of Representatives ... Born June 20, 1953 in York County ... Service In Public Office House of Representatives,
--     2005 - 2006; November 3, 2009 - Resigned Feb. 16, 2017".
--   - https://bioguide.congress.gov/search/bio/N000190 (browser; the bioguide id we already hold for him, N000190):
--     "NORMAN, Ralph, a Representative from South Carolina; born in Rock Hill, York County, S.C., June 20, 1953 ... member of
--     the South Carolina state house of representatives, 2005-2006, 2009-2017".
--
-- WHAT THIS DOES: inserts 2 rows (match_method 'manual', source names the pages). Overwrites nothing.
-- Idempotent: a re-run writes 0 rows and the gate passes. Rollback: DELETE the rows whose source ends '(CA_0653)'.
--
-- GATE: PRE — the uuid is Ralph Norman and holds bioguide N000190; neither id is linked to someone else; he holds no other
-- Open States or LegiScan id; he holds a current office. POST — both rows trusted ('manual', tagged).
--
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0653_sc_norman_openstates_legiscan_ids.sql

BEGIN;

CREATE TEMP TABLE ca0653_rows (pid uuid, full_name text, id_type text, id_value text, src text) ON COMMIT DROP;
INSERT INTO ca0653_rows VALUES
  ('1d7c7221-54de-4b0d-92df-6c4290fe39e1', 'Ralph Norman', 'openstates', 'ocd-person/f91efd13-2585-41a3-82a2-daf13b05bc11', 'manual: Open States record "Ralph W. Norman" (House 48 2011-2018; photo 1421590739) and LegiScan 2286 (Rep HD-048, SC 2009-2018 datasets on disk); https://www.scstatehouse.gov/member?code=1421590739 (the same member code): "Representative Ralph W. Norman U.S. Representative ... SC District 5 ... House of Representatives, 2005 - 2006; November 3, 2009 - Resigned Feb. 16, 2017"; https://bioguide.congress.gov/search/bio/N000190 (his held bioguide id): "member of the South Carolina state house of representatives, 2005-2006, 2009-2017" (read 2026-12-08) (CA_0653)'),
  ('1d7c7221-54de-4b0d-92df-6c4290fe39e1', 'Ralph Norman', 'legiscan', '2286', 'manual: Open States record "Ralph W. Norman" (House 48 2011-2018; photo 1421590739) and LegiScan 2286 (Rep HD-048, SC 2009-2018 datasets on disk); https://www.scstatehouse.gov/member?code=1421590739 (the same member code): "Representative Ralph W. Norman U.S. Representative ... SC District 5 ... House of Representatives, 2005 - 2006; November 3, 2009 - Resigned Feb. 16, 2017"; https://bioguide.congress.gov/search/bio/N000190 (his held bioguide id): "member of the South Carolina state house of representatives, 2005-2006, 2009-2017" (read 2026-12-08) (CA_0653)');

DO $$
DECLARE v_bad text;
BEGIN
  SELECT string_agg(DISTINCT r.pid || ' is ' || coalesce(p.full_name, 'missing') || ', not ' || r.full_name, ', ') INTO v_bad
    FROM ca0653_rows r LEFT JOIN essentials.politicians p ON p.id = r.pid
   WHERE p.full_name IS DISTINCT FROM r.full_name;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0653 PRE: wrong person: %', v_bad; END IF;

  IF NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map
                  WHERE politician_id = '1d7c7221-54de-4b0d-92df-6c4290fe39e1' AND id_type = 'bioguide' AND id_value = 'N000190') THEN
    RAISE EXCEPTION 'CA_0653 PRE: Ralph Norman does not hold bioguide N000190';
  END IF;

  SELECT string_agg(r.id_type || ' ' || r.id_value || ' on ' || m.politician_id, ', ') INTO v_bad
    FROM ca0653_rows r JOIN essentials.legislative_politician_id_map m ON m.id_type = r.id_type AND m.id_value = r.id_value
   WHERE m.politician_id <> r.pid;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0653 PRE: id linked to someone else: %', v_bad; END IF;

  SELECT string_agg(m.id_type || ' ' || m.id_value, ', ') INTO v_bad
    FROM essentials.legislative_politician_id_map m
   WHERE m.politician_id = '1d7c7221-54de-4b0d-92df-6c4290fe39e1' AND m.id_type IN ('openstates', 'legiscan')
     AND NOT EXISTS (SELECT 1 FROM ca0653_rows x WHERE x.id_type = m.id_type AND x.id_value = m.id_value);
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0653 PRE: person already holds an id this file does not name: %', v_bad; END IF;

  IF NOT EXISTS (SELECT 1 FROM essentials.office_current_holder och WHERE och.politician_id = '1d7c7221-54de-4b0d-92df-6c4290fe39e1') THEN
    RAISE EXCEPTION 'CA_0653 PRE: no current office: Ralph Norman';
  END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (id, politician_id, id_type, id_value, verified_at, source, match_method)
SELECT gen_random_uuid(), r.pid, r.id_type, r.id_value, now(), r.src, 'manual'
  FROM ca0653_rows r
 WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m WHERE m.id_type = r.id_type AND m.id_value = r.id_value);

DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM ca0653_rows r
    JOIN essentials.legislative_politician_id_map m ON m.id_type = r.id_type AND m.id_value = r.id_value AND m.politician_id = r.pid
   WHERE m.match_method = 'manual' AND m.source LIKE '%(CA_0653)';
  IF v_n <> 2 THEN RAISE EXCEPTION 'CA_0653 POST: % of 2 rows trusted', v_n; END IF;
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map WHERE source LIKE '%(CA_0653)';
  IF v_n <> 2 THEN RAISE EXCEPTION 'CA_0653 POST: % map rows carry the CA_0653 tag, expected 2', v_n; END IF;
  RAISE NOTICE 'CA_0653 OK: Open States and LegiScan ids trusted for Ralph Norman';
END $$;

COMMIT;
