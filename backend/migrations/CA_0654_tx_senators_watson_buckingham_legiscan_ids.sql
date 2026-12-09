-- CA_0654_tx_senators_watson_buckingham_legiscan_ids.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-09 (bill-history combined follow-ups
-- run, worker A1c: 9x-tx-people-leads item 4 / 4x-tx-followups item 4, the "Waiting on: #2067" step).
-- APPLIED to prod 2026-12-09 under Chris's blanket permission for the combined follow-ups run (apply-migration-file.mjs;
-- 2 inserted; gate passed). The supplement re-runs that follow are recorded in the follow-up files.
--
-- =============================================================================
-- CA_0654: LegiScan ids for two former Texas senators who hold another office we track: Kirk Watson (Mayor of Austin) and
--          Dawn Buckingham (Texas Land Commissioner)
-- =============================================================================
-- WHY: "a record follows the official" (ADR 0010 § 5). CA_0650 linked both senators' Open States ids and held their LegiScan
-- ids back: LegiScan files many Texas SENATE record votes under the wrong bill, and a trusted LegiScan id for a senator would
-- have let the next supplement re-run add their votes to those roll calls. The guard is now merged: PR #2067, the
-- `wrong_bill` kind in backend/data/bill-history/legiscan-corrections.tsv (301 roll calls), which planDiskSession drops whole,
-- so neither the disk loader nor the supplement writes a member vote on them. The stored LegiScan rows of those 301 roll calls
-- were deleted 2026-12-09 (follow-up file 9x-tx-senate-wrong-bill, step 2; rollback file in
-- .planning/research/bill-history/followups/tx/clean/).
--
-- The pages that settle both people are already cited in CA_0650's header (seat from the Texas Legislative Reference Library's
-- member record; identity from the office's own page; Buckingham through two official biographies). Never by name alone:
--   Kirk Watson (d3e165d2, Mayor of Austin): LRL memberID=5626, Senate District 14, Jan 9, 2007 - Apr 30, 2020;
--     https://www.austintexas.gov/mayor ("after serving more than 13 years in the Texas Senate").
--     LegiScan 6027 "Kirk Watson", Sen SD-014, party D, in every TX folder on disk that lists him (TX-985, 1041, 1044, 1047,
--     1115, 1429, 1466, 1611). Same chamber and district as the LRL record and his Open States row
--     (ocd-person/603db6b7-…, CA_0650).
--   Dawn Buckingham (b207a60b, Texas Land Commissioner): LRL memberID=5819, Senate District 24, Jan 10, 2017 - Jan 10, 2023;
--     Texas Senate SD-24 member sketch (LRL scanned/members/bios/Buckingham_Dawn.pdf) and the GLO's page carry one biography.
--     LegiScan 17985 "Dawn Buckingham", Sen SD-024, party R (TX-1429, 1466, 1611, 1776, 1844, 1847, 1850). Same chamber and
--     district as the LRL record and her Open States row (ocd-person/0f5db39e-…, CA_0650).
--   Read 2026-12-09: neither LegiScan id is held; neither person holds a LegiScan row; each holds exactly the Open States id
--   CA_0650 gave.
--
-- WHAT THIS DOES: inserts 2 rows ('legiscan', match_method 'manual'). Overwrites nothing (OLD VALUES: none).
-- Rollback:
--   DELETE FROM essentials.legislative_politician_id_map WHERE source LIKE '%(CA_0654)';
--   (then the rows the supplement re-runs wrote: each run's `added` list, see the follow-up file's record.)
--   Idempotent: a re-run inserts 0 and the gate passes.
-- CA_0650's last POST check ("a senator holds a LegiScan id") is relaxed in the same PR to allow exactly these two rows.
-- GATE: PRE — each politician has the expected name, holds a term in the expected office and holds CA_0650's Open States id;
--   no id is held by anyone; neither holds another legiscan row.
--   POST — exactly one row per id, on the right person, manual; exactly 2 map rows carry the tag.
--
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0654_tx_senators_watson_buckingham_legiscan_ids.sql
-- =============================================================================

BEGIN;

CREATE TEMP TABLE ca_0654_rows (politician_id uuid, id_value text, name_like text, office_title text, openstates_id text, page text) ON COMMIT DROP;
INSERT INTO ca_0654_rows VALUES
  ('d3e165d2-27df-4c27-a2b7-807013c20bba', '6027', 'Kirk Watson', 'Mayor', 'ocd-person/603db6b7-89e7-488f-ac09-0da68b3dbce4',
   'TX LegiScan person 6027 "Kirk Watson" Sen SD-014 (datasets TX-985..TX-1611 on disk) = LRL memberID 5626 (Senate 14, 2007-2020); https://www.austintexas.gov/mayor ("after serving more than 13 years in the Texas Senate")'),
  ('b207a60b-0879-4135-b6d3-164c5d5c5701', '17985', 'Dawn Buckingham', 'Texas Land Commissioner', 'ocd-person/0f5db39e-4e9f-4ea1-afef-c8b241e8dc96',
   'TX LegiScan person 17985 "Dawn Buckingham" Sen SD-024 (datasets TX-1429..TX-1850 on disk) = LRL memberID 5819 (Senate 24, 2017-2023); Texas Senate SD-24 member sketch (LRL scanned/members/bios/Buckingham_Dawn.pdf) and https://www.glo.texas.gov/about-glo/about-the-commissioner give one biography');

DO $$
DECLARE v_bad text;
BEGIN
  -- the expected person, in the expected office, holding the Open States id CA_0650 gave
  SELECT string_agg(DISTINCT r.name_like || ' ' || r.politician_id, '; ') INTO v_bad
    FROM ca_0654_rows r LEFT JOIN essentials.politicians p ON p.id = r.politician_id
   WHERE p.id IS NULL OR p.full_name <> r.name_like
      OR NOT EXISTS (SELECT 1 FROM essentials.office_terms ot JOIN essentials.offices o ON o.id = ot.office_id
                      WHERE ot.politician_id = r.politician_id AND o.title = r.office_title AND o.representing_state = 'TX')
      OR NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
                      WHERE m.politician_id = r.politician_id AND m.id_type = 'openstates' AND m.id_value = r.openstates_id
                        AND m.source LIKE '%(CA_0650)');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0654 PRE: not the expected person in the expected office: %', v_bad; END IF;

  -- no id held by anyone else, and neither person holds another legiscan row
  SELECT string_agg(m.id_value || ' -> ' || m.politician_id || ' (' || m.match_method || ')', '; ') INTO v_bad
    FROM essentials.legislative_politician_id_map m
   WHERE m.id_type = 'legiscan'
     AND (m.id_value IN (SELECT id_value FROM ca_0654_rows) OR m.politician_id IN (SELECT politician_id FROM ca_0654_rows))
     AND NOT (m.match_method = 'manual' AND m.source LIKE '%(CA_0654)'
              AND (m.politician_id, m.id_value) IN (SELECT politician_id, id_value FROM ca_0654_rows));
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0654 PRE: id or person already mapped: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (politician_id, id_type, id_value, match_method, source, verified_at)
SELECT r.politician_id, 'legiscan', r.id_value, 'manual',
       'manual: ' || r.page || '; pages read 2026-12-09 (cited in CA_0650); held back until the wrong_bill guard (PR #2067); bill-history combined follow-ups A1c (CA_0654)',
       now()
  FROM ca_0654_rows r
ON CONFLICT (id_type, id_value) DO NOTHING;

DO $$
DECLARE v_bad text; v_n int;
BEGIN
  SELECT string_agg(r.id_value, ', ') INTO v_bad FROM ca_0654_rows r
   WHERE (SELECT count(*) FROM essentials.legislative_politician_id_map m WHERE m.id_type = 'legiscan' AND m.id_value = r.id_value) <> 1
      OR NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
                      WHERE m.id_type = 'legiscan' AND m.id_value = r.id_value AND m.politician_id = r.politician_id
                        AND m.match_method = 'manual');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0654 POST: not exactly one manual row on the right person for: %', v_bad; END IF;
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map WHERE source LIKE '%(CA_0654)';
  IF v_n <> 2 THEN RAISE EXCEPTION 'CA_0654 POST: % map rows carry the CA_0654 tag, expected 2', v_n; END IF;
  RAISE NOTICE 'CA_0654 OK: Watson (6027) and Buckingham (17985) hold their LegiScan ids (manual)';
END $$;

COMMIT;
