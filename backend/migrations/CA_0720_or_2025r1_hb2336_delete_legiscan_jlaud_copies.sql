-- CA_0720_or_2025r1_hb2336_delete_legiscan_jlaud_copies.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-10 (bill-history follow-ups run 3,
-- worker B6).
-- APPLIED to prod 2026-12-10 (apply-migration-file.mjs; DELETE=14) under Chris's yes of 2026-12-10. Gates watched failing first on
-- 3 tampers (position match inverted; expected count; kept count): fu3-b6/ca0720-tampers.log. Weekly-job replay: write 0.
-- After apply, the PRE gate's two CTE aliases were renamed (kv, lv) because the occupancy guard reads any `o…` alias as offices;
-- the SQL is otherwise the same.
--
-- =============================================================================
-- CA_0720: OR 2025R1 (LegiScan 2191) — HB 2336's Joint Legislative Audits vote is stored three times for 7 members: delete the two
--          LegiScan records (legiscan-1504182, legiscan-1516939; 14 rows) and keep the Open States roll call
-- =============================================================================
-- WHY: .planning/todos/2026-12-08-bill-history-4x-or-followups.md, run 3 (B4a "Needs Chris"). Chris, 2026-12-10: YES, delete LegiScan
-- 1504182 + 1516939 (14 rows) with `copy` rows, keep Open States.
-- RECORD: the Legislature's Open Data Service (CommitteeVotes for HB 2336, read 2026-12-10 by worker B4a; pages with sha256 in
-- .planning/research/bill-history/followups/or/fu3b4a/pages/INDEX.txt) lists ONE JLAUD vote: agenda item 204703, the 2025-03-03 work
-- session, 9 Aye, Wallan excused; it was reported to each chamber (reports 37673 H, 37781 S). CA_0709 already deleted a third LegiScan
-- record of it (legiscan-1517873).
-- STORED (measured 2026-12-10, session 315ea6b6-…, idx_leg_votes_session, literal ids):
--   legiscan-1504182  "House Committee Do Pass"  2025-02-24  9-0  7 rows: Boice, Gomberg, Grayber, Robinson, Sanchez, Taylor, Wagner, all yea
--   legiscan-1516939  "House Committee Do pass"  2025-02-24  9-0  7 rows: the same 7, all yea
--   ocd-vote/c661b4c6-6493-4492-8053-b7b02c902aa1 (Open States, KEPT) "Committee: Heard and Reported Out" 2025-03-03 18-0, 9 rows: the
--     same 7 yea, plus Lieber yea and Wallan absent. LegiScan's date is the hearing (02-24); OLIS's vote date is 03-03.
--   Every member of each LegiScan record holds the Open States row with the same position, so deleting the LegiScan rows loses no vote.
--
-- OLD VALUES / ROLLBACK: the 14 rows deleted here are saved whole (row_to_json, read 2026-12-10 before apply) in
-- .planning/research/bill-history/followups/or/fu3-b6/ca0720-rollback.jsonl (14 lines, sha256 93cbe649a32be274…).
-- Restore: INSERT INTO essentials.legislative_votes SELECT * FROM json_populate_recordset(NULL::essentials.legislative_votes, <rows>).
-- No row has roll_call_id or confirmed_from set.
-- GUARD: roll-call-copies.tsv lists legiscan-1504182 and legiscan-1516939 (session 2191) as `copy` of the Open States roll call, and the
-- CA_0709 row legiscan-1517873 now names that Open States roll call as kept (its old kept roll call, 1516939, is itself a copy now).
-- The weekly LegiScan job (add-only in this merged session) refuses a listed copy.
--
-- GATES: PRE — each LegiScan record holds exactly 7 plain LegiScan rows (or both hold 0: a re-run), and each of them is matched by the
-- same member's Open States row with the same position. POST — no row remains on either; the Open States roll call still holds 9.
-- Every statement reads by session_id (idx_leg_votes_session) with literal roll-call ids; EXPLAINed 2026-12-10.
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0720_or_2025r1_hb2336_delete_legiscan_jlaud_copies.sql
-- =============================================================================

BEGIN;

DO $$
DECLARE v_a int; v_b int; v_bad int; v_unmatched int;
BEGIN
  SELECT count(*) FILTER (WHERE external_vote_id = 'legiscan-1504182'),
         count(*) FILTER (WHERE external_vote_id = 'legiscan-1516939'),
         count(*) FILTER (WHERE source <> 'legiscan' OR roll_call_id IS NOT NULL OR confirmed_from IS NOT NULL)
    INTO v_a, v_b, v_bad
    FROM essentials.legislative_votes
   WHERE session_id = '315ea6b6-7adb-4a01-90ee-a796c6d86d82'
     AND external_vote_id IN ('legiscan-1504182', 'legiscan-1516939');
  IF v_bad > 0 THEN RAISE EXCEPTION 'CA_0720 PRE: % rows on the LegiScan records are not plain LegiScan rows', v_bad; END IF;
  IF v_a = 0 AND v_b = 0 THEN RAISE NOTICE 'CA_0720 PRE: both LegiScan records hold no rows (already applied)'; RETURN; END IF;
  IF v_a <> 7 OR v_b <> 7 THEN RAISE EXCEPTION 'CA_0720 PRE: 1504182 holds %, 1516939 holds %, expected 7 and 7', v_a, v_b; END IF;

  WITH r AS (
    SELECT external_vote_id, bill_id, politician_id, position
      FROM essentials.legislative_votes
     WHERE session_id = '315ea6b6-7adb-4a01-90ee-a796c6d86d82'
       AND external_vote_id IN ('legiscan-1504182', 'legiscan-1516939', 'ocd-vote/c661b4c6-6493-4492-8053-b7b02c902aa1')
  )
  SELECT count(*) INTO v_unmatched FROM r lv
   WHERE lv.external_vote_id <> 'ocd-vote/c661b4c6-6493-4492-8053-b7b02c902aa1'
     AND NOT EXISTS (SELECT 1 FROM r kv WHERE kv.external_vote_id = 'ocd-vote/c661b4c6-6493-4492-8053-b7b02c902aa1'
                       AND kv.politician_id = lv.politician_id AND kv.bill_id = lv.bill_id AND kv.position = lv.position);
  IF v_unmatched > 0 THEN RAISE EXCEPTION 'CA_0720 PRE: % LegiScan rows have no same-member, same-position Open States row', v_unmatched; END IF;
END $$;

DELETE FROM essentials.legislative_votes
 WHERE session_id = '315ea6b6-7adb-4a01-90ee-a796c6d86d82'
   AND external_vote_id IN ('legiscan-1504182', 'legiscan-1516939')
   AND source = 'legiscan';

DO $$
DECLARE v_left int; v_kept int;
BEGIN
  SELECT count(*) FILTER (WHERE external_vote_id IN ('legiscan-1504182', 'legiscan-1516939')),
         count(*) FILTER (WHERE external_vote_id = 'ocd-vote/c661b4c6-6493-4492-8053-b7b02c902aa1')
    INTO v_left, v_kept
    FROM essentials.legislative_votes
   WHERE session_id = '315ea6b6-7adb-4a01-90ee-a796c6d86d82'
     AND external_vote_id IN ('legiscan-1504182', 'legiscan-1516939', 'ocd-vote/c661b4c6-6493-4492-8053-b7b02c902aa1');
  IF v_left <> 0 THEN RAISE EXCEPTION 'CA_0720 POST: % rows remain on the LegiScan records', v_left; END IF;
  IF v_kept <> 9 THEN RAISE EXCEPTION 'CA_0720 POST: the Open States roll call holds % rows, expected 9', v_kept; END IF;
END $$;

COMMIT;
