-- CA_0709_or_2025r1_delete_legiscan_committee_copies.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-10 (bill-history follow-ups run 3,
-- worker B4a).
-- APPLIED to prod 2026-12-10 (apply-migration-file.mjs; DELETE=15) under Chris's yes of 2026-12-10.
--
-- =============================================================================
-- CA_0709: OR 2025R1 (LegiScan 2191) — delete the 15 stored LegiScan member votes of 3 committee roll calls LegiScan holds twice
-- =============================================================================
-- WHY: .planning/todos/2026-12-08-bill-history-4x-or-followups.md (run 3). The OR 2025R1 keep-LegiScan merge (CA_0700, PR #2142)
-- found three LegiScan "twin groups": two LegiScan roll calls with the same bill, date, question, result, tally and every stored
-- member's vote. The Legislature's Open Data Service (CommitteeVotes, per bill) lists ONE committee vote for each, so member pages
-- count each of these votes twice. Chris, 2026-12-10: YES, delete the copy of each pair, with a rollback and old values.
--   copy roll call    kept roll call    bill    date        question (LegiScan)                                   rows  OLIS record
--   legiscan-1518450  legiscan-1517465  HB2092  2025-03-13  House Committee Do pass with amendments (4-3)          3    HREV report 37796, agenda item 205911: one vote 2025-03-13 (4 Aye, 3 Nay)
--   legiscan-1517873  legiscan-1516939  HB2336  2025-02-24  House Committee Do pass (9-0)                          7    JLAUD agenda item 204703: one vote 2025-03-03 (9 Aye, Wallan excused), reported twice (reports 37673 H, 37781 S)
--   legiscan-1591887  legiscan-1591036  HB3127  2025-06-16  House Committee Senate recede ... and repass (5-1)     5    Conference committee report 39518, agenda item 212795: one vote 2025-06-16 (5 Aye, Reynolds Nay)
-- Which is the copy: the two records of each pair are equal in every stored field, so either deletion leaves the same votes.
-- The later LegiScan id is treated as the copy (the earlier record is kept), as in run 1 / CA_0683.
-- Pages read 2026-12-10: .planning/research/bill-history/followups/or/fu3b4a/pages/ (sha256 + URL in INDEX.txt).
-- NOT touched here (outside the ruling, written up as Needs Chris in the follow-up file): HB2336 holds a THIRD LegiScan roll call
-- of the same JLAUD vote (legiscan-1504182, same 7 members) and an Open States roll call of it dated 2025-03-03
-- (ocd-vote/c661b4c6-…, 9 members, 7 of them the same people).
--
-- OLD VALUES / ROLLBACK: every row deleted here is saved whole (row_to_json, read 2026-12-10 before apply) in
-- .planning/research/bill-history/followups/or/fu3b4a/ca0709-rollback.jsonl (15 lines, sha256 ee0d04ddf25d21c0…).
-- Restore: INSERT INTO essentials.legislative_votes SELECT * FROM json_populate_recordset(NULL::essentials.legislative_votes, <rows>).
-- No row has roll_call_id or confirmed_from set.
-- GUARD: the same 3 pairs are `copy` rows in backend/data/bill-history/roll-call-copies.tsv (session 2191), so the weekly
-- LegiScan job (add-only mode in this merged session) never writes a copy again.
--
-- GATES: PRE — each copy holds exactly its listed rows, all plain LegiScan rows, and equals its kept roll call member for member
-- (or every copy holds 0 rows: a re-run). POST — no row remains on a copy; each kept roll call still holds its rows.
-- Every statement reads by session_id (idx_leg_votes_session) with literal roll-call ids; EXPLAINed 2026-12-10.
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0709_or_2025r1_delete_legiscan_committee_copies.sql
-- =============================================================================

BEGIN;

DO $$
DECLARE v_rows int; v_bad int; v_unequal int;
BEGIN
  SELECT count(*), count(*) FILTER (WHERE source <> 'legiscan' OR roll_call_id IS NOT NULL OR confirmed_from IS NOT NULL)
    INTO v_rows, v_bad
    FROM essentials.legislative_votes
   WHERE session_id = '315ea6b6-7adb-4a01-90ee-a796c6d86d82'
     AND external_vote_id IN ('legiscan-1518450', 'legiscan-1517873', 'legiscan-1591887');
  IF v_bad > 0 THEN RAISE EXCEPTION 'CA_0709 PRE: % rows on the copies are not plain LegiScan rows', v_bad; END IF;
  IF v_rows = 0 THEN RAISE NOTICE 'CA_0709 PRE: the copies hold no rows (already applied)'; RETURN; END IF;
  IF v_rows <> 15 THEN RAISE EXCEPTION 'CA_0709 PRE: the copies hold % rows, expected 15', v_rows; END IF;

  WITH r AS (
    SELECT external_vote_id, bill_id, politician_id, position, vote_date, vote_question, result, yea_count, nay_count
      FROM essentials.legislative_votes
     WHERE session_id = '315ea6b6-7adb-4a01-90ee-a796c6d86d82'
       AND external_vote_id IN ('legiscan-1518450', 'legiscan-1517465', 'legiscan-1517873', 'legiscan-1516939',
                                'legiscan-1591887', 'legiscan-1591036')
  ), pairs(copy_id, kept_id, n) AS (
    VALUES ('legiscan-1518450', 'legiscan-1517465', 3), ('legiscan-1517873', 'legiscan-1516939', 7),
           ('legiscan-1591887', 'legiscan-1591036', 5)
  )
  SELECT count(*) INTO v_unequal FROM pairs p
   WHERE (SELECT count(*) FROM r WHERE r.external_vote_id = p.copy_id) <> p.n
      OR (SELECT count(*) FROM r WHERE r.external_vote_id = p.kept_id) <> p.n
      OR EXISTS (SELECT bill_id, politician_id, position, vote_date, vote_question, result, yea_count, nay_count FROM r WHERE r.external_vote_id = p.copy_id
                 EXCEPT SELECT bill_id, politician_id, position, vote_date, vote_question, result, yea_count, nay_count FROM r WHERE r.external_vote_id = p.kept_id)
      OR EXISTS (SELECT bill_id, politician_id, position, vote_date, vote_question, result, yea_count, nay_count FROM r WHERE r.external_vote_id = p.kept_id
                 EXCEPT SELECT bill_id, politician_id, position, vote_date, vote_question, result, yea_count, nay_count FROM r WHERE r.external_vote_id = p.copy_id);
  IF v_unequal > 0 THEN RAISE EXCEPTION 'CA_0709 PRE: % pairs are not equal member for member (or not the expected size)', v_unequal; END IF;
END $$;

DELETE FROM essentials.legislative_votes
 WHERE session_id = '315ea6b6-7adb-4a01-90ee-a796c6d86d82'
   AND external_vote_id IN ('legiscan-1518450', 'legiscan-1517873', 'legiscan-1591887')
   AND source = 'legiscan';

DO $$
DECLARE v_left int; v_kept int;
BEGIN
  SELECT count(*) FILTER (WHERE external_vote_id IN ('legiscan-1518450', 'legiscan-1517873', 'legiscan-1591887')),
         count(*) FILTER (WHERE external_vote_id IN ('legiscan-1517465', 'legiscan-1516939', 'legiscan-1591036'))
    INTO v_left, v_kept
    FROM essentials.legislative_votes
   WHERE session_id = '315ea6b6-7adb-4a01-90ee-a796c6d86d82'
     AND external_vote_id IN ('legiscan-1518450', 'legiscan-1517873', 'legiscan-1591887',
                              'legiscan-1517465', 'legiscan-1516939', 'legiscan-1591036');
  IF v_left <> 0 THEN RAISE EXCEPTION 'CA_0709 POST: % rows remain on the copies', v_left; END IF;
  IF v_kept <> 15 THEN RAISE EXCEPTION 'CA_0709 POST: the kept roll calls hold % rows, expected 15', v_kept; END IF;
END $$;

COMMIT;
