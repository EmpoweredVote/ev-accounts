-- CA_0545_gavin_solomon_drop_unfiled_ks3_race_row.sql
--
-- Resolves the duplicate-people pair 1635074f-3b7b-4d8c-a12d-e99367f99561|db1917eb-521c-4f77-ae01-42596fde5ca0
-- (both "Gavin Solomon"). db1917eb exists only to carry one race row: a 2026 Kansas 3rd District candidacy
-- copied from Wikipedia. Kansas never listed him. This file removes that race row, and then retires
-- db1917eb, which holds nothing else.
--
-- Slot CA_0545 reserved via `npm run steward --prefix backend -- slot CA` (author: Chris Andrews).
-- No migration runner exists; this file records SQL applied by hand (pure DML).
-- ✅ APPLIED to prod 2026-12-06 (approval: Chris Andrews) with scripts/apply-migration-file.mjs; every guard passed.
--
-- ─── SOURCE ───────────────────────────────────────────────────────────────────────────────
-- Kansas Secretary of State, Candidate Lists (sos.ks.gov/elections/elections_upcoming_candidate.aspx),
-- read 2026-12-06 in a browser by submitting the page's own form for "2026 Primary" (379 table rows)
-- and "2026 General" (363 rows). "Solomon" appears in NEITHER list, in any office. The United States
-- House of Representatives, District 3 rows are:
--   2026 Primary: Sharice L. Davids (D), Sarah Preu (D), Eric Jenkins (R), Chase LaPorte (R)
--   2026 General: Sharice L. Davids (D), Eric Jenkins (R), Steven A Hohe (Libertarian)
-- The page says the list "is updated automatically as each candidate files valid petition forms or
-- declaration of intention forms". So no Gavin Solomon ever filed to be on a Kansas ballot.
--
-- What our row rested on: its result_source reads "en.wikipedia.org … "Gavin Solomon, businessman from
-- New York" listed under the Republican primary "Withdrawn" section for District 3". That matches the
-- FEC serial filer "SOLOMON, GAVIN" (408 House records, sampled addresses all 401 E 34th St, New York)
-- and is not a Kansas candidacy.
--
-- ─── PRIOR VALUES (this migration deletes one row and overwrites two fields) ───────────────────
-- race_candidates 621c812f-7c4c-428d-af2a-e23c5f55c7d9, read 2026-12-06, every non-null column:
--   race_id 33d0314b-27b9-45d7-9a6f-ad3fa8ad5c5d (KS 2026 Statewide General, U.S. Representative KS-3),
--   politician_id db1917eb-521c-4f77-ae01-42596fde5ca0, full_name 'Gavin Solomon', first_name 'Gavin',
--   last_name 'Solomon', is_incumbent false, candidate_status 'active', is_write_in false,
--   last_verified_at 2026-08-07, result 'not_nominated', result_certainty NULL,
--   result_recorded_at 2026-08-07, created_at/updated_at 2026-07-06 23:37:20.484848+00,
--   source 'KS 2026 US House field (en.wikipedia.org/wiki/2026_United_States_House_of_Representatives_elections_in_Kansas; KS SoS 2026 federal filings); provisional pre-primary field, cull >= 2026-08-05',
--   result_source 'en.wikipedia.org, 2026 United States House of Representatives elections in Kansas — "Gavin Solomon, businessman from New York" listed under the Republican primary "Withdrawn" section for District 3 (fetched 2026-08-07). Absent from every Ballotpedia Kansas 2026 page.'
--   No candidate_staging row points at it.
-- politicians db1917eb: is_active true, notes NULL, external_id '-200304', source NULL, created 2026-07-06.
--   Measured 2026-12-06 across every table with a foreign key to essentials.politicians: this race row
--   is its ONLY reference.
--
-- NOT CHANGED: 1635074f (FEC H6CA27348, 16 politician_sources rows, one fec_candidate_ids row, one
--   fec_pac_career row). Whether that row should exist at all is a separate campaign-finance question.
--
-- ROLLBACK: re-insert the race row from the values above; set db1917eb is_active = true, notes = NULL.
-- IDEMPOTENT: each write is guarded on its pre-image; a re-run changes nothing and every gate passes.

BEGIN;

DO $$
DECLARE v_n int; v_name text;
BEGIN
  -- Either the prior state or the finished state.
  SELECT count(*) INTO v_n FROM essentials.race_candidates
   WHERE id = '621c812f-7c4c-428d-af2a-e23c5f55c7d9'::uuid
     AND race_id = '33d0314b-27b9-45d7-9a6f-ad3fa8ad5c5d'::uuid
     AND politician_id = 'db1917eb-521c-4f77-ae01-42596fde5ca0'::uuid
     AND full_name = 'Gavin Solomon' AND result = 'not_nominated';
  IF v_n = 0 AND EXISTS (SELECT 1 FROM essentials.race_candidates WHERE id = '621c812f-7c4c-428d-af2a-e23c5f55c7d9'::uuid) THEN
    RAISE EXCEPTION 'CA_0545 pre: race row 621c812f exists but no longer matches what was reviewed';
  END IF;
  SELECT full_name INTO v_name FROM essentials.politicians WHERE id = 'db1917eb-521c-4f77-ae01-42596fde5ca0'::uuid;
  IF v_name IS DISTINCT FROM 'Gavin Solomon' THEN RAISE EXCEPTION 'CA_0545 pre: db1917eb is %', v_name; END IF;
  -- db1917eb must hold nothing but this one race row.
  SELECT count(*) INTO v_n FROM essentials.race_candidates
   WHERE politician_id = 'db1917eb-521c-4f77-ae01-42596fde5ca0'::uuid AND id <> '621c812f-7c4c-428d-af2a-e23c5f55c7d9'::uuid;
  IF v_n <> 0 THEN RAISE EXCEPTION 'CA_0545 pre: db1917eb has % other race row(s)', v_n; END IF;
  SELECT count(*) INTO v_n FROM essentials.office_terms WHERE politician_id = 'db1917eb-521c-4f77-ae01-42596fde5ca0'::uuid;
  IF v_n <> 0 THEN RAISE EXCEPTION 'CA_0545 pre: db1917eb holds % term(s)', v_n; END IF;
  SELECT count(*) INTO v_n FROM essentials.candidate_staging WHERE matched_candidate_id = '621c812f-7c4c-428d-af2a-e23c5f55c7d9'::uuid;
  IF v_n <> 0 THEN RAISE EXCEPTION 'CA_0545 pre: % candidate_staging row(s) point at the race row', v_n; END IF;
END $$;

DELETE FROM essentials.race_candidates
 WHERE id = '621c812f-7c4c-428d-af2a-e23c5f55c7d9'::uuid
   AND politician_id = 'db1917eb-521c-4f77-ae01-42596fde5ca0'::uuid;

UPDATE essentials.politicians
   SET is_active = false,
       notes = COALESCE(notes, ARRAY[]::text[]) || ('CA_0545 (2026-12-06): retired. This row existed only for a 2026 Kansas 3rd District candidacy copied from Wikipedia ("Gavin Solomon, businessman from New York", withdrawn). The Kansas Secretary of State 2026 primary and general candidate lists name no Solomon, so that race row was removed. Likely the same FEC serial filer as 1635074f-3b7b-4d8c-a12d-e99367f99561.')::text
 WHERE id = 'db1917eb-521c-4f77-ae01-42596fde5ca0'::uuid
   AND is_active;

DO $$
DECLARE v_n int; v_active boolean;
BEGIN
  SELECT count(*) INTO v_n FROM essentials.race_candidates WHERE id = '621c812f-7c4c-428d-af2a-e23c5f55c7d9'::uuid;
  IF v_n <> 0 THEN RAISE EXCEPTION 'CA_0545 post: race row still present'; END IF;
  SELECT count(*) INTO v_n FROM essentials.race_candidates WHERE race_id = '33d0314b-27b9-45d7-9a6f-ad3fa8ad5c5d'::uuid;
  IF v_n <> 5 THEN RAISE EXCEPTION 'CA_0545 post: KS-3 race has % candidates, expected 5', v_n; END IF;
  SELECT is_active INTO v_active FROM essentials.politicians WHERE id = 'db1917eb-521c-4f77-ae01-42596fde5ca0'::uuid;
  IF v_active THEN RAISE EXCEPTION 'CA_0545 post: db1917eb still active'; END IF;
  SELECT count(*) INTO v_n FROM essentials.politicians p, unnest(p.notes) x
   WHERE p.id = 'db1917eb-521c-4f77-ae01-42596fde5ca0'::uuid AND x LIKE 'CA_0545 (2026-12-06): retired.%';
  IF v_n <> 1 THEN RAISE EXCEPTION 'CA_0545 post: % CA_0545 notes on db1917eb, expected 1', v_n; END IF;
  SELECT is_active INTO v_active FROM essentials.politicians WHERE id = '1635074f-3b7b-4d8c-a12d-e99367f99561'::uuid;
  IF NOT v_active THEN RAISE EXCEPTION 'CA_0545 post: 1635074f was touched'; END IF;
  RAISE NOTICE 'CA_0545: KS-3 race row removed; db1917eb retired';
END $$;

COMMIT;
