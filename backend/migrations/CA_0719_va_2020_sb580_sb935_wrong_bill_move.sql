-- CA_0719_va_2020_sb580_sb935_wrong_bill_move.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-10 (bill-history follow-ups run 3,
-- worker B6).
-- APPLIED to prod 2026-12-10 (apply-migration-file.mjs; UPDATE=11) under Chris's yes of 2026-12-10. Gates watched failing first
-- (one position changed in the list; collision pattern pointed at the 22-0 vote; POST count off by one): fu3-b6/ca0719-tampers.log.
--
-- =============================================================================
-- CA_0719: VA 2020 (LegiScan 1718) — move LegiScan roll call 927472's 11 stored votes from SB 580 to SB 935, where LIS files that
--          vote; leave 926851 (the reverse swap) in place, because SB 580 already holds the same vote as legiscan-927906
-- =============================================================================
-- WHY: .planning/todos/2026-12-09-bill-history-9x-va-legiscan-superseded-copies.md, run 3 (b). LegiScan swapped two House
-- Appropriations votes of 2020-02-19 between SB 580 and SB 935. Chris, 2026-12-10: YES, MOVE the rows to the right bill (old values
-- in the header, rollback); a moved row that would collide with a row already stored on the right bill (same person, same LIS vote)
-- is stopped and reported.
--
-- RECORD (LIS, legacylis.virginia.gov, pages read 2026-12-09/10, copies in .planning/research/bill-history/followups/va/pages/):
--   SB 935 history (legp604.exe?201+sum+SB935): 02/19/20 House: Reported from Appropriations (13-Y 9-N), vote page H02V0374:
--     YEAS Torian, Sickles, Plum, Tyler, Bulova, McQuinn, Carr, Krizek, Aird, Hayes, Hurst, Jones, Reid--13.
--     NAYS Cox, Knight, Morefield, Fariss, Rush, Davis, Austin, Bloxom, Brewer--9.
--   SB 580 history (201+sum+SB580): 02/19/20 House: Reported from Appropriations (22-Y 0-N), vote page H02V0375: all 22 yea.
--   LegiScan dataset 1718 (on disk): roll call 927472 "House: Reported from Appropriations (13-Y 9-N)" is filed under SB580 and
--   names exactly H02V0374's 22 members and positions; roll call 926851 "(22-Y 0-N)" is filed under SB935 and is H02V0375's vote.
--   The dataset ALSO files H02V0375 under SB580 itself, as roll call 927906 "(22-Y 0-N)".
--
-- STORED (measured 2026-12-10, by politician_id + bill_id + session_id, index idx_leg_vote): the 11 members we link each hold one row
-- on each of 927472 (SB 580), 927906 (SB 580) and 926851 (SB 935); all source 'legiscan', roll_call_id and confirmed_from NULL. No
-- Open States row of these members on either bill that day. The 11 (positions on 927472): Aird yea, Austin nay, Bloxom nay, Carr
-- yea, Hayes yea, Emily M. Jordan (LIS "Brewer") nay, Krizek yea, McQuinn yea, Morefield nay, Reid yea, Torian yea.
--
-- WHAT THIS DOES: 927472's 11 rows, by primary key: bill_id SB 580 -> SB 935. Nothing else changes (the question, tally, date and
-- positions are already SB 935's vote). SB 935 holds no row of H02V0374 for these members before, so nothing collides.
-- NOT DONE (stopped as the ruling says): 926851's 11 rows would move to SB 580 but every one collides with the same member's
-- 927906 row there (same LIS vote H02V0375, same position). They stay on SB 935 for now: each is a second record of SB 580's vote
-- filed under the wrong bill. Their delete is written up as Needs Chris in the follow-up file.
--
-- OLD VALUES: every row below had bill_id 65716698-ba0a-4e8b-8923-0bf2b71899e0 (SB 580); new 64c09a9f-c1e7-40b3-97fe-aa922ce9f28a
-- (SB 935). sha256 of the 11 ids (sorted, one per line, newline-terminated):
-- c8a2c0282be4b0e3c856c2d3a7112fa6fdef24f2f11270c32dceb9a1a4826391. Whole rows before: .planning/research/bill-history/followups/
-- va/fu3-b6/ca0719-rollback.jsonl; rollback SQL (the same UPDATE backwards): ca0719-rollback.sql there.
--
-- GUARD: two `wrong_bill` rows in backend/data/bill-history/legiscan-corrections.tsv (1718 927472 SB580, 1718 926851 SB935), so the
-- disk loader, the supplement, the member fill and the weekly job never write either roll call again under the bill LegiScan names.
--
-- READS: by primary key; the gates by literal politician_id + bill_id + session_id (idx_leg_vote). Every statement EXPLAINed
-- 2026-12-10 (no whole-table plan). IO: 11 row updates.
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0719_va_2020_sb580_sb935_wrong_bill_move.sql
-- =============================================================================

BEGIN;

CREATE TEMP TABLE ca0719_move (id uuid PRIMARY KEY, politician_id uuid NOT NULL, position text NOT NULL) ON COMMIT DROP;
INSERT INTO ca0719_move (id, politician_id, position) VALUES
  ('0ce201a7-8011-404f-b4e9-95b6187fff6e', '3049ed75-9743-42f4-8c9e-037a41f9bdc3', 'nay'),  -- Austin
  ('2dfb14dd-cbf2-4d80-8f00-cae552bea991', '731049dd-0a5b-44fb-a778-b637dded0a5b', 'yea'),  -- Aird
  ('4e6ae04e-f635-462e-a35b-207ac90e0f0d', 'df51bc00-8a69-4bd0-9418-e61a3cfe248b', 'nay'),  -- Morefield
  ('5183e240-997a-4b4f-9f39-435d7deb1537', '87aa078a-ab94-4b17-86fc-6301d47a5824', 'yea'),  -- Torian
  ('708f3399-268b-453c-a12e-fb651c96ef17', '980c9e90-4249-4a48-a777-5f37dd4d52b1', 'yea'),  -- McQuinn
  ('71fc5802-2532-4b99-84c3-89ca55162040', '5061959c-b625-4b7a-b17f-a1291c50d001', 'yea'),  -- Reid
  ('9d0e6b0f-70c9-4b6c-8004-8203c2a0cfc7', '573ef077-c62f-45d3-9a5c-189d1c5308bf', 'nay'),  -- Bloxom
  ('b67db1c5-701b-4407-9e5c-25b509f8e0b1', 'a6774628-e5fd-423e-822a-32c2d59f09af', 'nay'),  -- Emily M. Jordan (LIS: Brewer)
  ('d5403252-26c3-4ef4-8808-491ddbfd8d5a', '52c621b5-2795-47cf-a7eb-8a815b3790d2', 'yea'),  -- Hayes
  ('d8259667-76a1-48e9-9daa-f764f6a851cf', 'cd70f416-c844-41db-9ff4-c528e04a72be', 'yea'),  -- Krizek
  ('f59b1f51-b3b8-437a-9469-2deff39cce5a', 'a1e1e5e6-661e-4bea-b29a-06eeb2dcba14', 'yea');  -- Carr

-- PRE: each listed row is 927472's row of that member, with that position, all on SB 580 (to move) or all on SB 935 (re-run);
-- and no member already holds another row of SB 935's 13-9 Appropriations vote of that day (a collision).
DO $$
DECLARE v_old int; v_new int; v_bad int; v_collide int;
BEGIN
  SELECT count(*) FILTER (WHERE v.bill_id = '65716698-ba0a-4e8b-8923-0bf2b71899e0'),
         count(*) FILTER (WHERE v.bill_id = '64c09a9f-c1e7-40b3-97fe-aa922ce9f28a'),
         count(*) FILTER (WHERE v.external_vote_id IS DISTINCT FROM 'legiscan-927472' OR v.source <> 'legiscan'
                            OR v.politician_id <> m.politician_id OR v.position <> m.position
                            OR v.session_id <> '01001e0a-f74a-4b99-9f6d-f6e1a3c9bb92' OR v.vote_date::date <> '2020-02-19'
                            OR v.vote_question <> 'House: Reported from Appropriations (13-Y 9-N)'
                            OR v.roll_call_id IS NOT NULL OR v.confirmed_from IS NOT NULL)
    INTO v_old, v_new, v_bad
    FROM ca0719_move m JOIN essentials.legislative_votes v ON v.id = m.id;
  IF v_bad > 0 THEN RAISE EXCEPTION 'CA_0719 PRE: % listed rows are not 927472''s plain LegiScan rows as measured', v_bad; END IF;
  IF v_new = 11 THEN RAISE NOTICE 'CA_0719 PRE: all 11 rows already on SB 935 (already applied)'; RETURN; END IF;
  IF v_old <> 11 THEN RAISE EXCEPTION 'CA_0719 PRE: % of the 11 rows on SB 580 (and % on SB 935), expected 11 and 0', v_old, v_new; END IF;

  SELECT count(*) INTO v_collide
    FROM essentials.legislative_votes v
   WHERE v.politician_id IN ('3049ed75-9743-42f4-8c9e-037a41f9bdc3', '731049dd-0a5b-44fb-a778-b637dded0a5b',
                             'df51bc00-8a69-4bd0-9418-e61a3cfe248b', '87aa078a-ab94-4b17-86fc-6301d47a5824',
                             '980c9e90-4249-4a48-a777-5f37dd4d52b1', '5061959c-b625-4b7a-b17f-a1291c50d001',
                             '573ef077-c62f-45d3-9a5c-189d1c5308bf', 'a6774628-e5fd-423e-822a-32c2d59f09af',
                             '52c621b5-2795-47cf-a7eb-8a815b3790d2', 'cd70f416-c844-41db-9ff4-c528e04a72be',
                             'a1e1e5e6-661e-4bea-b29a-06eeb2dcba14')
     AND v.bill_id = '64c09a9f-c1e7-40b3-97fe-aa922ce9f28a'
     AND v.session_id = '01001e0a-f74a-4b99-9f6d-f6e1a3c9bb92'
     AND v.vote_date::date = '2020-02-19'
     AND v.vote_question LIKE '%Appropriations (13-Y 9-N)%';
  IF v_collide > 0 THEN RAISE EXCEPTION 'CA_0719 PRE: % rows of SB 935''s 13-9 vote already stored for these members', v_collide; END IF;
END $$;

UPDATE essentials.legislative_votes v
   SET bill_id = '64c09a9f-c1e7-40b3-97fe-aa922ce9f28a'
  FROM ca0719_move m
 WHERE v.id = m.id
   AND v.bill_id = '65716698-ba0a-4e8b-8923-0bf2b71899e0'
   AND v.external_vote_id = 'legiscan-927472';

-- POST: for the 11 members, SB 580 holds 927906 (11) and no 927472; SB 935 holds 927472 (11) and 926851 (11, untouched).
DO $$
DECLARE v_580_472 int; v_580_906 int; v_935_472 int; v_935_851 int;
BEGIN
  SELECT count(*) FILTER (WHERE bill_id = '65716698-ba0a-4e8b-8923-0bf2b71899e0' AND external_vote_id = 'legiscan-927472'),
         count(*) FILTER (WHERE bill_id = '65716698-ba0a-4e8b-8923-0bf2b71899e0' AND external_vote_id = 'legiscan-927906'),
         count(*) FILTER (WHERE bill_id = '64c09a9f-c1e7-40b3-97fe-aa922ce9f28a' AND external_vote_id = 'legiscan-927472'),
         count(*) FILTER (WHERE bill_id = '64c09a9f-c1e7-40b3-97fe-aa922ce9f28a' AND external_vote_id = 'legiscan-926851')
    INTO v_580_472, v_580_906, v_935_472, v_935_851
    FROM essentials.legislative_votes
   WHERE politician_id IN ('3049ed75-9743-42f4-8c9e-037a41f9bdc3', '731049dd-0a5b-44fb-a778-b637dded0a5b',
                           'df51bc00-8a69-4bd0-9418-e61a3cfe248b', '87aa078a-ab94-4b17-86fc-6301d47a5824',
                           '980c9e90-4249-4a48-a777-5f37dd4d52b1', '5061959c-b625-4b7a-b17f-a1291c50d001',
                           '573ef077-c62f-45d3-9a5c-189d1c5308bf', 'a6774628-e5fd-423e-822a-32c2d59f09af',
                           '52c621b5-2795-47cf-a7eb-8a815b3790d2', 'cd70f416-c844-41db-9ff4-c528e04a72be',
                           'a1e1e5e6-661e-4bea-b29a-06eeb2dcba14')
     AND bill_id IN ('65716698-ba0a-4e8b-8923-0bf2b71899e0', '64c09a9f-c1e7-40b3-97fe-aa922ce9f28a')
     AND session_id = '01001e0a-f74a-4b99-9f6d-f6e1a3c9bb92';
  IF v_580_472 <> 0 OR v_580_906 <> 11 OR v_935_472 <> 11 OR v_935_851 <> 11 THEN
    RAISE EXCEPTION 'CA_0719 POST: SB580 927472=% (want 0), 927906=% (11); SB935 927472=% (11), 926851=% (11)',
      v_580_472, v_580_906, v_935_472, v_935_851;
  END IF;
END $$;

COMMIT;
