-- CA_0611_ca_jim_cooper_openstates_id.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08 UTC.
-- APPLIED to prod 2026-12-08 under Chris's overnight blanket yes (gate passed: 1 row; read back 1 manual).
-- Fill then applied: openstates-import.ts CA --only-people 3b5cd64b, sessions 20192020, 20212022, 20172018, routes
-- .planning/research/bill-history/78/routes/ca-routes-task78.json. New member votes 3,229 / 4,040 / 3,847 = 11,116;
-- new cosponsorships 171 / 430 / 382 = 983; primary sponsor set on 130 bills. Every session read back equal to the full
-- plan (205,214 / 330,852 / 198,085 votes). OLD VALUES: the 130 bills' sponsor_id was NULL before (all 16,184 bills of
-- the sessions compared before/after; no other bill changed); rollback in .planning/research/bill-history/78/
-- rollback-task78-openstates.sql.
--
-- =============================================================================
-- CA_0611: trusted Open States id for Jim Cooper, Sacramento County Sheriff, former Assemblymember (AD-9)
-- (a record follows the official, ADR 0010 § 5 as amended by CA_0495)
-- =============================================================================
-- WHY: bill-history task 78 item 1 (.planning/todos/2026-12-08-bill-history-78-ca-cooper-and-h-keys.md), the one lead
-- CA_0606 (task 67) refused because no official page read by script stated his Assembly service. His 2017-2022
-- Assembly record (11,116 votes, 1,113 sponsorships in the Open States dump) was skipped as "not held".
--
-- PROOF (fetched 2026-12-08 UTC with curl; saved in .planning/research/bill-history/78/pages/). A name match alone is
-- never a link (ADR 0009).
--   (a) PUBINFO LEGISLATOR_TBL (the Legislature's own member table): "Cooper, Jim", Assembly AD09, sessions 2015-16 to
--       2021-22; the only Cooper in any session 2015-2026. The Open States record ocd-person/9629be48 holds one lower
--       membership, post "9" (sldl:9), ending 2022-12-05; it is the only Cooper in the CA extract.
--   (b) City of Elk Grove, City Council meeting of 2022-10-12, agenda item attachment
--       https://elkgrove.gov/sites/default/files/city-files/cityclerk/citycouncil/2022/Attachments/10-12-22_7.1.pdf
--       (sha256 15d37193...): a council resolution headed "Jim Cooper / California Assemblymember, 2014-2022", which
--       thanks him "on the occasion of his transition to his new role as the Sacramento County Sheriff". A government
--       document, but not a page of his current office: sacsheriff.com has no biography, and the Sacramento County
--       elections office's list of county officials names him Sheriff (elected 2022-06-07) with no history.
--   Our row 3b5cd64b is "Jim Cooper", current holder of Sheriff, Countywide Elected Officials, Sacramento County.
--   Namesakes: Andrew E. Cooper (LA Superior Court judge), Jill N. Cooper (PA House), and other Coopers we hold are
--   other people; none sat in the California Assembly.
--
-- WHAT THIS DOES: inserts 1 'openstates' row (match_method 'manual', source names both pages). Overwrites nothing.
-- Idempotent: a re-run writes 0 rows and the gate passes.
--
-- GATE: before — the uuid is the named person; the id is not linked to someone else; the person holds a current office;
-- the person holds no other Open States id. After — the row is trusted.

BEGIN;

CREATE TEMP TABLE ca0611_rows (pid uuid, full_name text, id_type text, id_value text, src text) ON COMMIT DROP;
INSERT INTO ca0611_rows VALUES
  ('3b5cd64b-72b2-4532-99b1-d370e5685b19', 'Jim Cooper', 'openstates', 'ocd-person/9629be48-b082-4880-85a8-d2e14a4ad1a8', 'PUBINFO LEGISLATOR_TBL (downloads.leginfo.legislature.ca.gov, the Legislature''s own member table; copy synced 2026-11-20): Assembly AD09 2015-2022 (the only Cooper 2015-2026); https://elkgrove.gov/sites/default/files/city-files/cityclerk/citycouncil/2022/Attachments/10-12-22_7.1.pdf: City of Elk Grove council resolution of 2022-10-12, "Jim Cooper / California Assemblymember, 2014-2022", "his transition to his new role as the Sacramento County Sheriff" (read 2026-12-08) = the Open States record (CA_0611)');

DO $$
DECLARE v_bad text;
BEGIN
  SELECT string_agg(r.pid || ' is ' || coalesce(p.full_name, 'missing') || ', not ' || r.full_name, ', ') INTO v_bad
    FROM ca0611_rows r LEFT JOIN essentials.politicians p ON p.id = r.pid
   WHERE p.full_name IS DISTINCT FROM r.full_name;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0611 PRE: wrong person: %', v_bad; END IF;

  SELECT string_agg(r.id_type || ' ' || r.id_value || ' on ' || m.politician_id, ', ') INTO v_bad
    FROM ca0611_rows r JOIN essentials.legislative_politician_id_map m ON m.id_type = r.id_type AND m.id_value = r.id_value
   WHERE m.politician_id <> r.pid;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0611 PRE: id linked to someone else: %', v_bad; END IF;

  SELECT string_agg(DISTINCT r.full_name, ', ') INTO v_bad FROM ca0611_rows r
   WHERE NOT EXISTS (SELECT 1 FROM essentials.office_current_holder och WHERE och.politician_id = r.pid);
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0611 PRE: no current office: %', v_bad; END IF;

  SELECT string_agg(r.full_name || ' ' || m.id_value, ', ') INTO v_bad
    FROM ca0611_rows r JOIN essentials.legislative_politician_id_map m ON m.politician_id = r.pid AND m.id_type = 'openstates'
   WHERE m.id_value <> r.id_value;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0611 PRE: person already holds another Open States id: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (id, politician_id, id_type, id_value, verified_at, source, match_method)
SELECT gen_random_uuid(), r.pid, r.id_type, r.id_value, now(), r.src, 'manual'
  FROM ca0611_rows r
 WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m WHERE m.id_type = r.id_type AND m.id_value = r.id_value);

DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM ca0611_rows r
    JOIN essentials.legislative_politician_id_map m ON m.id_type = r.id_type AND m.id_value = r.id_value AND m.politician_id = r.pid
   WHERE m.match_method = 'manual';
  IF v_n <> 1 THEN RAISE EXCEPTION 'CA_0611 POST: % of 1 rows trusted', v_n; END IF;
  RAISE NOTICE 'CA_0611 OK: Open States id trusted for Jim Cooper (Sacramento County Sheriff, former AD-9)';
END $$;

COMMIT;
