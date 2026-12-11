-- CA_0713_ak_34_delete_legiscan_copy_hb263.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-10 (bill-history follow-ups run 3,
-- worker B4a).
-- APPLIED to prod 2026-12-10 (apply-migration-file.mjs; DELETE=36) under Chris's yes of 2026-12-10.
--
-- =============================================================================
-- CA_0713: AK 34th (2025-26, LegiScan 2171) — delete the 36 stored LegiScan member votes of copy roll call legiscan-1700381 (HB 263)
-- =============================================================================
-- WHY: .planning/todos/2026-12-08-bill-history-9x-ak-34-legiscan-copies.md (run 3, worker B3: whole-session Journal check).
-- LegiScan holds three House roll calls of HB 263: legiscan-1700379 "Adopt" 21-19 (2026-05-19), legiscan-1700380 "Adopt
-- Effective Date" 40-0 (2026-05-19) and legiscan-1700381 "Adopt Effective Date" 40-0 dated 2026-05-17, member for member equal
-- to 1700380. The House Journal (2026-05-19, pages 2950-2952; followups/ak/run3/pages/H-HB263-2026-05-19.html) lists three
-- roll calls that day: Adopt 21-19, Effective Date 40-0, Constitutional Budget Reserve 21-19; it has no HB 263 House roll call
-- on 2026-05-17. So 1700381 is a copy of 1700380 (run 1's pattern: a LegiScan slot repeats a neighbouring vote), and its 36
-- rows count the effective-date vote twice. Chris, 2026-12-10: YES, delete with a rollback, add a `copy` row, then re-run the
-- Journal fill to add the CBR vote the gate held back.
--
-- OLD VALUES / ROLLBACK: every row deleted here is saved whole (row_to_json, read 2026-12-10 before apply) in
-- .planning/research/bill-history/followups/ak/run3b4a/ca0713-rollback.jsonl (36 lines, sha256 96cb9d9e63fde824…).
-- Restore: INSERT INTO essentials.legislative_votes SELECT * FROM json_populate_recordset(NULL::essentials.legislative_votes, <rows>).
-- No row has roll_call_id or confirmed_from set.
-- GUARD: a `copy` row (session 2171, kept legiscan-1700380) in backend/data/bill-history/roll-call-copies.tsv; the weekly job
-- reads that file in a LegiScan-held session (PR #2100) and never writes a listed copy again.
--
-- GATES: PRE — the copy holds exactly 36 plain LegiScan rows equal to 1700380's (bill, member, position, question, result,
-- tally), or 0 rows (a re-run). POST — no row remains on the copy; 1700380 still holds 36.
-- Every statement reads by session_id (idx_leg_votes_session) with literal roll-call ids; EXPLAINed 2026-12-10.
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0713_ak_34_delete_legiscan_copy_hb263.sql
-- =============================================================================

BEGIN;

DO $$
DECLARE v_rows int; v_bad int; v_kept int; v_unequal int;
BEGIN
  SELECT count(*) FILTER (WHERE external_vote_id = 'legiscan-1700381'),
         count(*) FILTER (WHERE external_vote_id = 'legiscan-1700381' AND (source <> 'legiscan' OR roll_call_id IS NOT NULL OR confirmed_from IS NOT NULL)),
         count(*) FILTER (WHERE external_vote_id = 'legiscan-1700380')
    INTO v_rows, v_bad, v_kept
    FROM essentials.legislative_votes
   WHERE session_id = 'c6b5ea47-de8f-4afc-9fc9-f48d0b7b6c27'
     AND external_vote_id IN ('legiscan-1700381', 'legiscan-1700380');
  IF v_bad > 0 THEN RAISE EXCEPTION 'CA_0713 PRE: % rows on the copy are not plain LegiScan rows', v_bad; END IF;
  IF v_rows = 0 THEN RAISE NOTICE 'CA_0713 PRE: the copy holds no rows (already applied)'; RETURN; END IF;
  IF v_rows <> 36 OR v_kept <> 36 THEN RAISE EXCEPTION 'CA_0713 PRE: copy holds % rows and kept % rows, expected 36 and 36', v_rows, v_kept; END IF;
  WITH r AS (
    SELECT external_vote_id, bill_id, politician_id, position, vote_question, result, yea_count, nay_count
      FROM essentials.legislative_votes
     WHERE session_id = 'c6b5ea47-de8f-4afc-9fc9-f48d0b7b6c27'
       AND external_vote_id IN ('legiscan-1700381', 'legiscan-1700380')
  )
  SELECT count(*) INTO v_unequal FROM (
    (SELECT bill_id, politician_id, position, vote_question, result, yea_count, nay_count FROM r WHERE external_vote_id = 'legiscan-1700381'
     EXCEPT SELECT bill_id, politician_id, position, vote_question, result, yea_count, nay_count FROM r WHERE external_vote_id = 'legiscan-1700380')
    UNION ALL
    (SELECT bill_id, politician_id, position, vote_question, result, yea_count, nay_count FROM r WHERE external_vote_id = 'legiscan-1700380'
     EXCEPT SELECT bill_id, politician_id, position, vote_question, result, yea_count, nay_count FROM r WHERE external_vote_id = 'legiscan-1700381')
  ) d;
  IF v_unequal > 0 THEN RAISE EXCEPTION 'CA_0713 PRE: copy and kept roll call differ in % rows', v_unequal; END IF;
END $$;

DELETE FROM essentials.legislative_votes
 WHERE session_id = 'c6b5ea47-de8f-4afc-9fc9-f48d0b7b6c27'
   AND external_vote_id = 'legiscan-1700381'
   AND source = 'legiscan';

DO $$
DECLARE v_left int; v_kept int;
BEGIN
  SELECT count(*) FILTER (WHERE external_vote_id = 'legiscan-1700381'), count(*) FILTER (WHERE external_vote_id = 'legiscan-1700380')
    INTO v_left, v_kept
    FROM essentials.legislative_votes
   WHERE session_id = 'c6b5ea47-de8f-4afc-9fc9-f48d0b7b6c27'
     AND external_vote_id IN ('legiscan-1700381', 'legiscan-1700380');
  IF v_left <> 0 THEN RAISE EXCEPTION 'CA_0713 POST: % rows remain on the copy', v_left; END IF;
  IF v_kept <> 36 THEN RAISE EXCEPTION 'CA_0713 POST: legiscan-1700380 holds % rows, expected 36', v_kept; END IF;
END $$;

COMMIT;
