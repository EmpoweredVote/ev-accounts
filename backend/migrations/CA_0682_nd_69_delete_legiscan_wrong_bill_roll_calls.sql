-- CA_0682_nd_69_delete_legiscan_wrong_bill_roll_calls.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-09 (bill-history follow-ups run 2,
-- worker A1).
-- APPLIED to prod 2026-12-09 (apply-migration-file.mjs; DELETE=451) under Chris's blanket yes (follow-ups run 2).
--
-- =============================================================================
-- CA_0682: ND 69 (2025-26, LegiScan 2140) — delete the 451 stored LegiScan member votes of 7 roll calls filed under the
-- wrong bill
-- =============================================================================
-- WHY: bill-history 9x ND 69 (.planning/todos/2026-12-08-bill-history-9x-nd-69-legiscan-wrong-bill.md). Each of these 7
-- LegiScan roll calls carries, member for member, ANOTHER bill's official vote of the same day and chamber, and differs from
-- its own bill's official vote. So the 7 bills' member pages show positions the members never took (31 senators "nay" on
-- SB 2274, which passed 42-2). Chris's decision 2 (follow-ups run 2, 2026-12-09): fix the weekly job first, then delete.
-- The job now reads legiscan-corrections.tsv, where these 7 are `wrong_bill` rows (PR #2084), and never writes them again
-- (weeklyGuard.ts, PR #2100). LegiScan also holds each of these votes under its own bill, so nothing true is lost.
--   legiscan-1490668 filed SB 2274 2025-02-14 Senate 13-31 = SB 2192's (ndlegis.gov vote 202501S00313), 46 rows
--   legiscan-1487970 filed SB 2279 2025-02-12 Senate  6-41 = SB 2301's (202501S00283), 46 rows
--   legiscan-1494017 filed SB 2380 2025-02-19 Senate 46-1  = SB 2396's (202501S00351), 46 rows
--   legiscan-1520236 filed SB 2290 2025-03-18 House  86-7  = SB 2157's (202501H00779), 89 rows
--   legiscan-1520370 filed HB 1551 2025-03-18 House  86-7  = SB 2157's (202501H00779), 89 rows
--   legiscan-1520595 filed HB 1080 2025-03-18 House  86-7  = SB 2157's (202501H00779), 89 rows
--   legiscan-1558336 filed HB 1168 2025-04-25 Senate 41-4  = SB 2147's (202501S01031), 46 rows
-- PROOF (re-read 2026-12-09 from production rows, against the saved ndlegis.gov bill-actions pages,
-- .planning/research/bill-history/followups/nd/pages, sha256 in pages/INDEX.txt; tool followups/weekly/nd/ndcompare_fresh.py):
-- each roll call differs from the other bill's official vote in 0 members, and from its own bill's in 1–31. Control: one stored
-- position flipped shows as exactly 1 difference.
--
-- OLD VALUES / ROLLBACK: every row deleted here is saved whole (row_to_json, read 2026-12-09 before apply) in
-- .planning/research/bill-history/followups/weekly/nd/ca0682-rollback.jsonl (451 lines, sha256 eae203845cb9c70f…).
-- Restore: INSERT INTO essentials.legislative_votes SELECT * FROM json_populate_recordset(NULL::essentials.legislative_votes, <rows>).
-- No row has roll_call_id or confirmed_from set.
--
-- GATES: PRE — each roll call holds exactly its listed number of rows in the session, all source 'legiscan', none with
-- roll_call_id or confirmed_from (or 0 rows for every one: a re-run). POST — none remains; the session's other rows are untouched
-- (the delete count equals the list).
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0682_nd_69_delete_legiscan_wrong_bill_roll_calls.sql
-- =============================================================================

BEGIN;

CREATE TEMP TABLE ca0682_rc (external_vote_id text PRIMARY KEY, n int NOT NULL) ON COMMIT DROP;
INSERT INTO ca0682_rc VALUES
  ('legiscan-1490668', 46), ('legiscan-1487970', 46), ('legiscan-1494017', 46),
  ('legiscan-1520236', 89), ('legiscan-1520370', 89), ('legiscan-1520595', 89), ('legiscan-1558336', 46);

DO $$
DECLARE v_full int; v_empty int; v_bad int;
BEGIN
  SELECT count(*) FILTER (WHERE s.n = r.n), count(*) FILTER (WHERE s.n IS NULL) INTO v_full, v_empty
    FROM ca0682_rc r
    LEFT JOIN (SELECT external_vote_id, count(*)::int AS n FROM essentials.legislative_votes
                WHERE session_id = 'b9ca629b-f810-4b6d-9969-98e484c5576e' AND source = 'legiscan'
                  AND external_vote_id IN (SELECT external_vote_id FROM ca0682_rc)
                GROUP BY 1) s USING (external_vote_id);
  SELECT count(*) INTO v_bad FROM essentials.legislative_votes
   WHERE session_id = 'b9ca629b-f810-4b6d-9969-98e484c5576e' AND external_vote_id IN (SELECT external_vote_id FROM ca0682_rc)
     AND (source <> 'legiscan' OR roll_call_id IS NOT NULL OR confirmed_from IS NOT NULL);
  IF v_bad > 0 THEN RAISE EXCEPTION 'CA_0682 PRE: % rows on these roll calls are not plain LegiScan rows', v_bad; END IF;
  IF NOT (v_full = 7 OR v_empty = 7) THEN
    RAISE EXCEPTION 'CA_0682 PRE: % of 7 roll calls hold exactly the listed rows, % hold none', v_full, v_empty;
  END IF;
END $$;

DO $$
DECLARE v_n int;
BEGIN
  WITH d AS (
    DELETE FROM essentials.legislative_votes
     WHERE session_id = 'b9ca629b-f810-4b6d-9969-98e484c5576e' AND source = 'legiscan'
       AND external_vote_id IN (SELECT external_vote_id FROM ca0682_rc)
    RETURNING 1)
  SELECT count(*) INTO v_n FROM d;
  IF v_n NOT IN (0, 451) THEN RAISE EXCEPTION 'CA_0682: deleted % rows, expected 451 (or 0 on a re-run)', v_n; END IF;
  RAISE NOTICE 'CA_0682: deleted % rows', v_n;
END $$;

DO $$
DECLARE v_left int;
BEGIN
  SELECT count(*) INTO v_left FROM essentials.legislative_votes
   WHERE session_id = 'b9ca629b-f810-4b6d-9969-98e484c5576e' AND external_vote_id IN (SELECT external_vote_id FROM ca0682_rc);
  IF v_left <> 0 THEN RAISE EXCEPTION 'CA_0682 POST: % rows remain on the 7 roll calls', v_left; END IF;
  RAISE NOTICE 'CA_0682 OK: the 7 wrong-bill roll calls hold no rows';
END $$;

COMMIT;
