-- CA_0690_tn_110_delete_legiscan_wrong_bill_roll_calls.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-09 (bill-history follow-ups run 2,
-- worker A4).
--
-- =============================================================================
-- CA_0690: TN 110th General Assembly (2017-18, LegiScan 1428) — delete the 40 stored LegiScan member votes of 4 roll calls
-- filed under a bill that took no such vote
-- =============================================================================
-- WHY: bill-history 9x TN item 1 (.planning/todos/2026-12-08-bill-history-9x-tn-specials-and-wrong-bill.md). The 110th's
-- LegiScan supplement (PR #2056, disk-gaps run) wrote 21 roll calls whole. The House or Senate Journal of the day shows that
-- 4 of them are not votes on the bill LegiScan files them under, so those bills' member pages show votes that never happened:
--   legiscan-585869 HB 1   2017-02-01 House  44-1 "FLOOR VOTE:"   17 rows. House Journal 2017-02-01 (3rd Legislative Day): the
--                   day's one roll call is the consent-calendar motion, 91-0; HB 1 is not on it. HB 1's history shows no floor
--                   action that day (it was in committee until 2018).
--   legiscan-711378 SB 1513 2018-02-22 Senate 30-0 "Motion to Adopt" 17 rows. Senate Journal 2018-02-22 (54th LD): House
--                   Bill 1702 was substituted for SB 1513 on Consent Calendar No. 2; the 30-0 "adopted" vote that day is the
--                   motion adopting the joint resolutions. SB 1513 took no vote.
--   legiscan-704790 SB 1675 2018-02-15 Senate  2-2 "FLOOR VOTE:"   3 rows. Senate Journal 2018-02-15 (53rd LD): SB 1675, as
--   legiscan-704791 SB 1675 2018-02-15 Senate  1-2 "FLOOR VOTE:"   3 rows. amended, passed third and final consideration 31-0;
--                   no 2-2 or 1-2 vote is in the journal.
-- The 4 roll calls are `wrong_bill` rows in data/bill-history/legiscan-corrections.tsv (this PR), so no later supplement or
-- disk load writes them again. The other 17 roll calls the 110th's supplement wrote whole match their bill's history.
-- Journals read 2026-12-09 from capitol.tn.gov/bills/110/{House,Senate}/Journals/ (pdftotext -layout, read by hand); copies and
-- sha256 in .planning/research/bill-history/followups/tn/journals/.
--
-- OLD VALUES / ROLLBACK: every row deleted here is saved whole (row_to_json, read 2026-12-09 before apply) in
-- .planning/research/bill-history/followups/tn/ca0690-rollback.jsonl (40 lines, sha256 05fa6b32c4d51316…).
-- Restore: INSERT INTO essentials.legislative_votes SELECT * FROM json_populate_recordset(NULL::essentials.legislative_votes, <rows>).
-- No row has roll_call_id or confirmed_from set.
--
-- GATES: PRE — each roll call holds exactly its listed number of rows in the session, all source 'legiscan', none with
-- roll_call_id or confirmed_from (or 0 rows for every one: a re-run). POST — none remains (the delete count equals the list).
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0690_tn_110_delete_legiscan_wrong_bill_roll_calls.sql
-- =============================================================================

BEGIN;

CREATE TEMP TABLE ca0690_rc (external_vote_id text PRIMARY KEY, n int NOT NULL) ON COMMIT DROP;
INSERT INTO ca0690_rc VALUES
  ('legiscan-585869', 17), ('legiscan-711378', 17), ('legiscan-704790', 3), ('legiscan-704791', 3);

DO $$
DECLARE v_full int; v_empty int; v_bad int;
BEGIN
  SELECT count(*) FILTER (WHERE s.n = r.n), count(*) FILTER (WHERE s.n IS NULL) INTO v_full, v_empty
    FROM ca0690_rc r
    LEFT JOIN (SELECT external_vote_id, count(*)::int AS n FROM essentials.legislative_votes
                WHERE session_id = '70ef4909-333e-4195-9d85-d3db76acb072' AND source = 'legiscan'
                  AND external_vote_id IN (SELECT external_vote_id FROM ca0690_rc)
                GROUP BY 1) s USING (external_vote_id);
  SELECT count(*) INTO v_bad FROM essentials.legislative_votes
   WHERE session_id = '70ef4909-333e-4195-9d85-d3db76acb072' AND external_vote_id IN (SELECT external_vote_id FROM ca0690_rc)
     AND (source <> 'legiscan' OR roll_call_id IS NOT NULL OR confirmed_from IS NOT NULL);
  IF v_bad > 0 THEN RAISE EXCEPTION 'CA_0690 PRE: % rows on these roll calls are not plain LegiScan rows', v_bad; END IF;
  IF NOT (v_full = 4 OR v_empty = 4) THEN
    RAISE EXCEPTION 'CA_0690 PRE: % of 4 roll calls hold exactly the listed rows, % hold none', v_full, v_empty;
  END IF;
END $$;

DO $$
DECLARE v_n int;
BEGIN
  WITH d AS (
    DELETE FROM essentials.legislative_votes
     WHERE session_id = '70ef4909-333e-4195-9d85-d3db76acb072' AND source = 'legiscan'
       AND external_vote_id IN (SELECT external_vote_id FROM ca0690_rc)
    RETURNING 1)
  SELECT count(*) INTO v_n FROM d;
  IF v_n NOT IN (0, 40) THEN RAISE EXCEPTION 'CA_0690: deleted % rows, expected 40 (or 0 on a re-run)', v_n; END IF;
  RAISE NOTICE 'CA_0690: deleted % rows', v_n;
END $$;

DO $$
DECLARE v_left int;
BEGIN
  SELECT count(*) INTO v_left FROM essentials.legislative_votes
   WHERE session_id = '70ef4909-333e-4195-9d85-d3db76acb072' AND external_vote_id IN (SELECT external_vote_id FROM ca0690_rc);
  IF v_left <> 0 THEN RAISE EXCEPTION 'CA_0690 POST: % rows remain on the 4 roll calls', v_left; END IF;
  RAISE NOTICE 'CA_0690 OK: the 4 wrong-bill roll calls hold no rows';
END $$;

COMMIT;
