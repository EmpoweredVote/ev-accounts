-- CA_0652_ga_2023ss_house_namesake_votes.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08 (bill-history 9x GA 2023ss vote
-- disagreements, combined follow-ups run, worker B2).
--
-- =============================================================================
-- CA_0652: GA 2023 Special Session — six House member votes corrected from the House's own roll calls (HB 1 EX House
-- Vote #6, 2023-12-01; HR 4 EX House Vote #10, 2023-12-04)
-- =============================================================================
-- WHY: GA 2023_ss is Open States-based with a LegiScan supplement from disk (PR #2045). On these two paired roll calls the
-- supplement listed six disagreements for Darlene Taylor (HD-173), Jasmine Clark (HD-108) and Joe Campbell (HD-171); the
-- stored rows are Open States' (ADR 0010 § 3a rule 2). Follow-up file 2026-12-08-bill-history-9x-ga-2023ss-vote-disagreements.
--
-- PROOF: the House roll calls on legis.ga.gov (legislation 65850 "HB 1EX" House Vote #6, and 65859 "HR 4EX" House Vote #10;
-- read 2026-12-08 in a browser; text copies with sha256 in .planning/research/bill-history/followups/ga/pages/INDEX.txt):
--   House Vote #6 (PASSAGE, 101-77-2-0): "NCAMPBELL, 35TH" "YCAMPBELL, 171ST" "YCLARK, 100TH" "NCLARK, 108TH" "NTAYLOR, 92ND"
--     "YTAYLOR, 173RD".
--   House Vote #10 (ADOPT, 129-2-31-18): "ECAMPBELL, 35TH" "YCAMPBELL, 171ST" "YCLARK, 100TH" "NVCLARK, 108TH" "NTAYLOR, 92ND"
--     "YTAYLOR, 173RD".
-- LegiScan (1358055, 1361656) agrees with the House on all six; Open States is wrong.
--
-- CAUSE (Open States, not LegiScan): in the 2023_ss dump each of these roll calls lists both House members of a shared
-- family name (CAMPBELL 35TH and 171ST, CLARK 100TH and 108TH, TAYLOR 92ND and 173RD) under ONE person id (the held member's),
-- with the district only in the vote's `note`. The planner keeps the first listing, which here is the OTHER member's vote
-- (Lisa Campbell 35, David Clark 100, Rhonda Taylor 92). Over the whole 2023_ss dump, 7 people are doubled on 43 roll-call
-- listings; 11 of those differ in value, and these six are the only ones where the first listing is the namesake's. The other
-- five (Park Cannon 58, Stacey Evans 57 x2, Jason Ridley 6, Cannon 58 on HR 4) have their own district first and are stored
-- right (checked on the same two House roll calls; Evans on HR 3 EX by its listing order). No GA session we load from Open
-- States other than 2023_ss has such a doubled listing (2023_24 and 2025_26 do, but LegiScan holds those sessions).
--
-- A re-load of 2023_ss from Open States would write the wrong values back: re-run this file after any such re-load
-- (follow-up 2026-12-08-bill-history-9x-ga-os-namesake-note-district.md: make the planner read the note's district).
--
-- OLD VALUES (each overwrite; essentials.legislative_votes, source 'openstates'):
--   ffea975c-399c-442a-bbe8-15c0a42eb64e Darlene Taylor HB 1  ocd-vote/1d26e191-deb7-45f0-85e7-81090fc02561 'nay'        -> 'yea'
--   d1f8ac3b-afc9-4b3a-a41b-c3cea837da61 Jasmine Clark  HB 1  ocd-vote/1d26e191-deb7-45f0-85e7-81090fc02561 'yea'        -> 'nay'
--   79d1c79c-c7c4-4019-96e1-298b9d3410ec Joe Campbell   HB 1  ocd-vote/1d26e191-deb7-45f0-85e7-81090fc02561 'nay'        -> 'yea'
--   198a31e2-f376-4eb1-ad64-e1f11f0cdd18 Darlene Taylor HR 4  ocd-vote/f9e97cc6-e963-4237-8a75-277e6d6fbc53 'nay'        -> 'yea'
--   b4c2719b-5040-424b-8d9f-af404e41a354 Jasmine Clark  HR 4  ocd-vote/f9e97cc6-e963-4237-8a75-277e6d6fbc53 'yea'        -> 'not_voting'
--   eadd6937-6045-4401-a8a7-5c6a3331ccd3 Joe Campbell   HR 4  ocd-vote/f9e97cc6-e963-4237-8a75-277e6d6fbc53 'not_voting' -> 'yea'
-- Rollback: set each row's position back to its old value above.
-- Idempotent: a re-run finds each row at its new value, changes nothing, and the gate passes.
--
-- GATE: PRE — each row is the named person, roll call and source, at its old value or already at its new one. POST — all six
-- at the House's value.
--
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0652_ga_2023ss_house_namesake_votes.sql

BEGIN;

CREATE TEMP TABLE ca0652_fix (vid uuid, pid uuid, ext text, old_pos text, new_pos text) ON COMMIT DROP;
INSERT INTO ca0652_fix VALUES
  ('ffea975c-399c-442a-bbe8-15c0a42eb64e', 'bfe9f13e-6fb5-4ce9-86c9-db5daf9eebfe', 'ocd-vote/1d26e191-deb7-45f0-85e7-81090fc02561', 'nay', 'yea'),
  ('d1f8ac3b-afc9-4b3a-a41b-c3cea837da61', '66cae409-332e-4b3c-a352-675dcbb58863', 'ocd-vote/1d26e191-deb7-45f0-85e7-81090fc02561', 'yea', 'nay'),
  ('79d1c79c-c7c4-4019-96e1-298b9d3410ec', '8c40ac23-8e66-4bf2-bec4-e20448c068d2', 'ocd-vote/1d26e191-deb7-45f0-85e7-81090fc02561', 'nay', 'yea'),
  ('198a31e2-f376-4eb1-ad64-e1f11f0cdd18', 'bfe9f13e-6fb5-4ce9-86c9-db5daf9eebfe', 'ocd-vote/f9e97cc6-e963-4237-8a75-277e6d6fbc53', 'nay', 'yea'),
  ('b4c2719b-5040-424b-8d9f-af404e41a354', '66cae409-332e-4b3c-a352-675dcbb58863', 'ocd-vote/f9e97cc6-e963-4237-8a75-277e6d6fbc53', 'yea', 'not_voting'),
  ('eadd6937-6045-4401-a8a7-5c6a3331ccd3', '8c40ac23-8e66-4bf2-bec4-e20448c068d2', 'ocd-vote/f9e97cc6-e963-4237-8a75-277e6d6fbc53', 'not_voting', 'yea');

DO $$
DECLARE v_bad text;
BEGIN
  SELECT string_agg(DISTINCT f.pid || ' is ' || coalesce(p.full_name, 'missing'), ', ') INTO v_bad
    FROM ca0652_fix f LEFT JOIN essentials.politicians p ON p.id = f.pid
   WHERE p.full_name IS DISTINCT FROM CASE f.pid::text
           WHEN 'bfe9f13e-6fb5-4ce9-86c9-db5daf9eebfe' THEN 'Darlene Taylor'
           WHEN '66cae409-332e-4b3c-a352-675dcbb58863' THEN 'Jasmine Clark'
           WHEN '8c40ac23-8e66-4bf2-bec4-e20448c068d2' THEN 'Joe Campbell' END;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0652 PRE: wrong person: %', v_bad; END IF;

  SELECT string_agg(f.vid::text || ' (' || coalesce(v.position, 'missing') || ')', ', ') INTO v_bad
    FROM ca0652_fix f LEFT JOIN essentials.legislative_votes v ON v.id = f.vid
   WHERE v.id IS NULL OR v.politician_id <> f.pid OR v.external_vote_id <> f.ext OR v.source IS DISTINCT FROM 'openstates'
      OR v.position NOT IN (f.old_pos, f.new_pos);
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0652 PRE: a row is not as this file expects: %', v_bad; END IF;
END $$;

UPDATE essentials.legislative_votes v
   SET position = f.new_pos
  FROM ca0652_fix f
 WHERE v.id = f.vid AND v.politician_id = f.pid AND v.external_vote_id = f.ext AND v.position = f.old_pos;

DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM ca0652_fix f JOIN essentials.legislative_votes v ON v.id = f.vid AND v.position = f.new_pos;
  IF v_n <> 6 THEN RAISE EXCEPTION 'CA_0652 POST: % of 6 rows at the House''s value', v_n; END IF;
  RAISE NOTICE 'CA_0652 OK: 6 GA 2023_ss House votes match House Votes #6 and #10';
END $$;

COMMIT;
