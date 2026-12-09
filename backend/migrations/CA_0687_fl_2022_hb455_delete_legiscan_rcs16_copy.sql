-- CA_0687_fl_2022_hb455_delete_legiscan_rcs16_copy.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-09 (bill-history follow-ups run 2,
-- worker B3).
-- APPLIED to prod 2026-12-09 (apply-migration-file.mjs; DELETE=23) under Chris's blanket yes (follow-ups run 2).
--
-- =============================================================================
-- CA_0687: FL 2022 (LegiScan 1841) — delete the 23 member votes of LegiScan roll call legiscan-1167295 ("Senate: Third Reading
-- RCS#16", CS/HB 455, 2022-03-10), a copy of the bill's one Senate floor roll call
-- =============================================================================
-- WHY: .planning/todos/2026-12-08-bill-history-9x-fl-legiscan-whole-copies.md. The Senate's vote history for CS/HB 455 (2022)
-- lists ONE Senate floor roll call: 3/10/2022 1:00 PM, 39 Yeas - 0 Nays (Sequence 10, "Local Bills",
-- https://www.flsenate.gov/Session/Bill/2022/455/Vote/SenateVote_h00455c1010.PDF). We store three listings of it: Open States
-- ocd-vote/28460891-ca0e-43d8-bbf8-af3f38686744 (17 held senators), LegiScan legiscan-1167294 "RCS#10" (6 senators Open States
-- lacks, added on that pair) and LegiScan legiscan-1167295 "RCS#16" (23 senators, written whole by the disk-gaps supplement,
-- PR #2047, and B1's re-run, PR #2061). Each of RCS#16's 23 rows repeats the same senator's 'yea' on the Open States roll call
-- (17) or on RCS#10 (6) (read 2026-12-09), so HB 455 counts those senators twice. roll-call-copies.tsv now lists RCS#16 as a
-- copy of RCS#10 (same PR): the supplement and the weekly job never plan it again.
-- EVIDENCE (copies with sha256 in .planning/research/bill-history/followups/fl/pages/INDEX.txt): vh-2022-455.html (vote
-- history, sha256 3e2f8fd3b3a0af6f…), senate-2022-455-SenateVote_h00455c1010.pdf (a9a5bff571422ec9…).
-- SCOPE: the only FL whole-written LegiScan roll call (of 591 stored, sessions 2018–2024 and specials) that shares bill, date,
-- chamber and totals with another stored roll call (.planning/research/bill-history/followups/fl/copies/groups.log).
--
-- OLD VALUES / ROLLBACK: every row deleted here is saved whole (row_to_json, read 2026-12-09 before apply) in
-- .planning/research/bill-history/followups/fl/copies/ca0687-rollback.jsonl (23 lines, sha256 9b55b591b77b5143…).
-- Restore: INSERT INTO essentials.legislative_votes SELECT * FROM json_populate_recordset(NULL::essentials.legislative_votes, <rows>).
-- No row has roll_call_id or confirmed_from set.
--
-- GATES: PRE — the roll call holds 23 plain LegiScan rows in the session, each with the same senator's same position on the
-- Open States roll call or RCS#10 (or 0 rows: a re-run). POST — none remains; the Open States roll call still holds 17 rows and
-- RCS#10 6.
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0687_fl_2022_hb455_delete_legiscan_rcs16_copy.sql
-- =============================================================================

BEGIN;

DO $$
DECLARE v_n int; v_plain int; v_twin int;
BEGIN
  SELECT count(*),
         count(*) FILTER (WHERE c.source = 'legiscan' AND c.roll_call_id IS NULL AND c.confirmed_from IS NULL),
         count(*) FILTER (WHERE EXISTS (
           SELECT 1 FROM essentials.legislative_votes o
            WHERE o.session_id = c.session_id AND o.politician_id = c.politician_id AND o.bill_id = c.bill_id
              AND o.position = c.position
              AND o.external_vote_id IN ('ocd-vote/28460891-ca0e-43d8-bbf8-af3f38686744', 'legiscan-1167294')))
    INTO v_n, v_plain, v_twin
    FROM essentials.legislative_votes c
   WHERE c.session_id = 'b4514b22-c0fa-4880-8029-e01bdc624999' AND c.external_vote_id = 'legiscan-1167295';
  IF v_n = 0 THEN RAISE NOTICE 'CA_0687 PRE: no rows (a re-run)'; RETURN; END IF;
  IF v_n <> 23 OR v_plain <> 23 OR v_twin <> 23 THEN
    RAISE EXCEPTION 'CA_0687 PRE: % rows, % plain LegiScan, % repeated on the kept roll calls (expected 23 each)', v_n, v_plain, v_twin;
  END IF;
END $$;

DO $$
DECLARE v_n int;
BEGIN
  WITH d AS (
    DELETE FROM essentials.legislative_votes
     WHERE session_id = 'b4514b22-c0fa-4880-8029-e01bdc624999' AND source = 'legiscan' AND external_vote_id = 'legiscan-1167295'
    RETURNING 1)
  SELECT count(*) INTO v_n FROM d;
  IF v_n NOT IN (0, 23) THEN RAISE EXCEPTION 'CA_0687: deleted % rows, expected 23 (or 0 on a re-run)', v_n; END IF;
  RAISE NOTICE 'CA_0687: deleted % rows', v_n;
END $$;

DO $$
DECLARE v_left int; v_os int; v_rc10 int;
BEGIN
  SELECT count(*) FILTER (WHERE external_vote_id = 'legiscan-1167295'),
         count(*) FILTER (WHERE external_vote_id = 'ocd-vote/28460891-ca0e-43d8-bbf8-af3f38686744'),
         count(*) FILTER (WHERE external_vote_id = 'legiscan-1167294')
    INTO v_left, v_os, v_rc10
    FROM essentials.legislative_votes
   WHERE session_id = 'b4514b22-c0fa-4880-8029-e01bdc624999'
     AND external_vote_id IN ('legiscan-1167295', 'ocd-vote/28460891-ca0e-43d8-bbf8-af3f38686744', 'legiscan-1167294');
  IF v_left <> 0 OR v_os <> 17 OR v_rc10 <> 6 THEN
    RAISE EXCEPTION 'CA_0687 POST: RCS#16 % rows (0 expected), Open States % (17), RCS#10 % (6)', v_left, v_os, v_rc10;
  END IF;
  RAISE NOTICE 'CA_0687 OK: RCS#16 holds no rows; HB 455''s Senate vote is 17 Open States + 6 LegiScan rows';
END $$;

COMMIT;
