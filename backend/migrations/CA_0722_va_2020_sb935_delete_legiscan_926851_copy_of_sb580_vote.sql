-- CA_0722_va_2020_sb935_delete_legiscan_926851_copy_of_sb580_vote.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-10 (bill-history follow-ups run 3,
-- worker B7).
--
-- =============================================================================
-- CA_0722: VA 2020 (LegiScan 1718) — delete LegiScan roll call 926851's 11 stored votes. They are SB 580's 22-0 House
--          Appropriations vote of 2020-02-19, filed by LegiScan under SB 935; SB 580 already holds the same vote as 927906
-- =============================================================================
-- WHY: .planning/todos/2026-12-09-bill-history-9x-va-legiscan-superseded-copies.md, run 3, worker B6 section. CA_0719 moved the
-- other half of LegiScan's swap (927472, the 13-9 vote) to SB 935 and stopped on 926851: every one of its 11 rows would have landed
-- beside the same member's 927906 row on SB 580 (same LIS vote H02V0375, same position). Chris, 2026-12-10: YES, delete the 11 rows
-- of legiscan-926851 (worker B7), with a rollback.
--
-- RECORD (LIS, legacylis.virginia.gov, read by B6 2026-12-09/10, copies in .planning/research/bill-history/followups/va/pages/):
--   SB 580 history: 02/19/20 House: Reported from Appropriations (22-Y 0-N), vote page H02V0375, all 22 yea.
--   SB 935 history: 02/19/20 House: Reported from Appropriations (13-Y 9-N), vote page H02V0374 (stored as 927472 since CA_0719).
--   SB 935 has no 22-0 vote. LegiScan dataset 1718 files H02V0375 twice: 927906 under SB580 and 926851 under SB935.
--
-- STORED (measured 2026-12-10, by politician_id + bill_id + session_id, index idx_leg_vote): the 11 members we link each hold one
-- 926851 row on SB 935 and one 927906 row on SB 580, both yea, both "House: Reported from Appropriations (22-Y 0-N)", 22-0, passed,
-- 2020-02-19, source 'legiscan', roll_call_id, confirmed_from, name_as_printed and worked_out NULL. No foreign key or trigger points
-- at essentials.legislative_votes.
--
-- WHAT THIS DOES: deletes the 11 rows of 926851, by primary key. Each member keeps SB 580's vote through 927906 (the POST gate checks
-- this). SB 935 keeps 927472 (its own 13-9 vote).
--
-- OLD VALUES (all 11 rows identical except id and politician_id): bill_id 64c09a9f-c1e7-40b3-97fe-aa922ce9f28a (SB 935), session_id
-- 01001e0a-f74a-4b99-9f6d-f6e1a3c9bb92, external_vote_id 'legiscan-926851', vote_question 'House: Reported from Appropriations
-- (22-Y 0-N)', position 'yea', vote_date 2020-02-19, result 'passed', yea_count 22, nay_count 0, source 'legiscan', roll_call_id,
-- name_as_printed, worked_out and confirmed_from NULL. The (id, politician_id) pairs are listed below. sha256 of the 11 ids (sorted,
-- one per line, newline-terminated): a799ef98a7bdda0eb87d82035aea1d31e74e2a6b7b26d27335f088469d4da572. Whole rows before:
-- .planning/research/bill-history/followups/va/fu3-b7/ca0722-rollback.jsonl; rollback SQL (re-insert): ca0722-rollback.sql there.
--
-- GUARD: legiscan-corrections.tsv already holds `wrong_bill` 1718 926851 SB935 (CA_0719, PR #2171), so no load writes it again.
--
-- READS: by primary key; the gates by literal politician_id + bill_id + session_id (idx_leg_vote). Every statement EXPLAINed
-- 2026-12-10 (no whole-table plan). IO: 11 row deletes.
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0722_va_2020_sb935_delete_legiscan_926851_copy_of_sb580_vote.sql
-- =============================================================================

BEGIN;

CREATE TEMP TABLE ca0722_del (id uuid PRIMARY KEY, politician_id uuid NOT NULL) ON COMMIT DROP;
INSERT INTO ca0722_del (id, politician_id) VALUES
  ('03a0b505-120b-44ea-8136-8eab7a42e0c9', '87aa078a-ab94-4b17-86fc-6301d47a5824'),  -- Torian
  ('27e063fd-cba1-4cf7-95a3-74dec5e96525', '980c9e90-4249-4a48-a777-5f37dd4d52b1'),  -- McQuinn
  ('300bd5cc-21a8-4278-8919-77ace8f2efb8', 'a6774628-e5fd-423e-822a-32c2d59f09af'),  -- Emily M. Jordan (LIS: Brewer)
  ('33e97680-ef58-4ed3-91db-5b9a680c599a', '3049ed75-9743-42f4-8c9e-037a41f9bdc3'),  -- Austin
  ('53385ddf-db76-4f9b-bde5-9317f5bcac6f', '573ef077-c62f-45d3-9a5c-189d1c5308bf'),  -- Bloxom
  ('65bc3a4e-879d-4853-819f-1281268895e9', 'cd70f416-c844-41db-9ff4-c528e04a72be'),  -- Krizek
  ('684cb8ff-538d-4398-a0bd-c4d5503010a8', '5061959c-b625-4b7a-b17f-a1291c50d001'),  -- Reid
  ('728df19f-8a8f-4d67-b2e3-88388127d6ec', '731049dd-0a5b-44fb-a778-b637dded0a5b'),  -- Aird
  ('89f5841b-56cd-4c48-aa60-b9875429a579', 'df51bc00-8a69-4bd0-9418-e61a3cfe248b'),  -- Morefield
  ('a9703530-0c41-451d-88e8-5b1fcd3d797c', 'a1e1e5e6-661e-4bea-b29a-06eeb2dcba14'),  -- Carr
  ('e95a4068-6234-46f5-9250-e0f537512d38', '52c621b5-2795-47cf-a7eb-8a815b3790d2');  -- Hayes

-- PRE: each listed row is 926851's plain LegiScan yea row of that member on SB 935, as measured (or all 11 are gone: re-run);
-- and each of the 11 members holds exactly one 927906 yea row of the same vote on SB 580.
DO $$
DECLARE v_found int; v_bad int; v_keep int;
BEGIN
  SELECT count(*),
         count(*) FILTER (WHERE v.external_vote_id IS DISTINCT FROM 'legiscan-926851' OR v.source <> 'legiscan'
                            OR v.politician_id <> d.politician_id OR v.position <> 'yea'
                            OR v.bill_id <> '64c09a9f-c1e7-40b3-97fe-aa922ce9f28a'
                            OR v.session_id <> '01001e0a-f74a-4b99-9f6d-f6e1a3c9bb92' OR v.vote_date::date <> '2020-02-19'
                            OR v.vote_question <> 'House: Reported from Appropriations (22-Y 0-N)'
                            OR v.yea_count <> 22 OR v.nay_count <> 0
                            OR v.roll_call_id IS NOT NULL OR v.confirmed_from IS NOT NULL)
    INTO v_found, v_bad
    FROM ca0722_del d JOIN essentials.legislative_votes v ON v.id = d.id;
  IF v_bad > 0 THEN RAISE EXCEPTION 'CA_0722 PRE: % listed rows are not 926851''s plain LegiScan rows as measured', v_bad; END IF;

  SELECT count(DISTINCT v.politician_id) INTO v_keep
    FROM essentials.legislative_votes v
   WHERE v.politician_id IN ('3049ed75-9743-42f4-8c9e-037a41f9bdc3', '731049dd-0a5b-44fb-a778-b637dded0a5b',
                           'df51bc00-8a69-4bd0-9418-e61a3cfe248b', '87aa078a-ab94-4b17-86fc-6301d47a5824',
                           '980c9e90-4249-4a48-a777-5f37dd4d52b1', '5061959c-b625-4b7a-b17f-a1291c50d001',
                           '573ef077-c62f-45d3-9a5c-189d1c5308bf', 'a6774628-e5fd-423e-822a-32c2d59f09af',
                           '52c621b5-2795-47cf-a7eb-8a815b3790d2', 'cd70f416-c844-41db-9ff4-c528e04a72be',
                           'a1e1e5e6-661e-4bea-b29a-06eeb2dcba14')
     AND v.bill_id = '65716698-ba0a-4e8b-8923-0bf2b71899e0'
     AND v.session_id = '01001e0a-f74a-4b99-9f6d-f6e1a3c9bb92'
     AND v.external_vote_id = 'legiscan-927906'
     AND v.position = 'yea' AND v.vote_date::date = '2020-02-19'
     AND v.vote_question = 'House: Reported from Appropriations (22-Y 0-N)';
  IF v_keep <> 11 THEN RAISE EXCEPTION 'CA_0722 PRE: % of the 11 members hold SB 580''s 22-0 vote as 927906, expected 11', v_keep; END IF;

  IF v_found = 0 THEN RAISE NOTICE 'CA_0722 PRE: none of the 11 rows remain (already applied)'; RETURN; END IF;
  IF v_found <> 11 THEN RAISE EXCEPTION 'CA_0722 PRE: % of the 11 listed rows found, expected 11', v_found; END IF;
END $$;

DELETE FROM essentials.legislative_votes v
 USING ca0722_del d
 WHERE v.id = d.id
   AND v.external_vote_id = 'legiscan-926851'
   AND v.bill_id = '64c09a9f-c1e7-40b3-97fe-aa922ce9f28a';

-- POST: for the 11 members, no 926851 row is left; SB 580 holds 927906 (11, yea); SB 935 holds 927472 (11, untouched).
DO $$
DECLARE v_851 int; v_906 int; v_906_yea int; v_472 int;
BEGIN
  SELECT count(*) FILTER (WHERE external_vote_id = 'legiscan-926851'),
         count(*) FILTER (WHERE bill_id = '65716698-ba0a-4e8b-8923-0bf2b71899e0' AND external_vote_id = 'legiscan-927906'),
         count(DISTINCT politician_id) FILTER (WHERE bill_id = '65716698-ba0a-4e8b-8923-0bf2b71899e0'
                                                 AND external_vote_id = 'legiscan-927906' AND position = 'yea'),
         count(*) FILTER (WHERE bill_id = '64c09a9f-c1e7-40b3-97fe-aa922ce9f28a' AND external_vote_id = 'legiscan-927472')
    INTO v_851, v_906, v_906_yea, v_472
    FROM essentials.legislative_votes
   WHERE politician_id IN ('3049ed75-9743-42f4-8c9e-037a41f9bdc3', '731049dd-0a5b-44fb-a778-b637dded0a5b',
                           'df51bc00-8a69-4bd0-9418-e61a3cfe248b', '87aa078a-ab94-4b17-86fc-6301d47a5824',
                           '980c9e90-4249-4a48-a777-5f37dd4d52b1', '5061959c-b625-4b7a-b17f-a1291c50d001',
                           '573ef077-c62f-45d3-9a5c-189d1c5308bf', 'a6774628-e5fd-423e-822a-32c2d59f09af',
                           '52c621b5-2795-47cf-a7eb-8a815b3790d2', 'cd70f416-c844-41db-9ff4-c528e04a72be',
                           'a1e1e5e6-661e-4bea-b29a-06eeb2dcba14')
     AND bill_id IN ('65716698-ba0a-4e8b-8923-0bf2b71899e0', '64c09a9f-c1e7-40b3-97fe-aa922ce9f28a')
     AND session_id = '01001e0a-f74a-4b99-9f6d-f6e1a3c9bb92';
  IF v_851 <> 0 OR v_906 <> 11 OR v_906_yea <> 11 OR v_472 <> 11 THEN
    RAISE EXCEPTION 'CA_0722 POST: 926851=% (want 0); SB580 927906=% (11), members yea=% (11); SB935 927472=% (11)',
      v_851, v_906, v_906_yea, v_472;
  END IF;
END $$;

COMMIT;
