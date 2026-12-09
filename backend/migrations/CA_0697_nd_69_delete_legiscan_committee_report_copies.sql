-- CA_0697_nd_69_delete_legiscan_committee_report_copies.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-09 (bill-history follow-ups run 2).
-- APPLIED to prod 2026-12-09 (apply-migration-file.mjs; DELETE=2090) under Chris's ruling of 2026-12-09. A re-run deletes 0.
--
-- =============================================================================
-- CA_0697: ND 69 (2025-26, LegiScan 2140) — delete the 2,090 stored LegiScan member votes of 29 committee-report roll calls
-- that copy another bill's floor vote
-- =============================================================================
-- WHY: bill-history 9x ND 69, to-do 2 (.planning/todos/2026-12-08-bill-history-9x-nd-69-legiscan-wrong-bill.md). On 2025-01-10
-- and 2025-01-13 LegiScan stores 29 committee reports ("Reported back, do pass, place on calendar 6 0 0") as whole-chamber roll
-- calls whose members are, member for member, a floor vote of ANOTHER bill that day. The named bill has no floor vote that day,
-- so its member pages show a floor vote the members never cast on it (mostly "yea" either way; the 89-1 House copies also show
-- one member's "nay" on bills nobody voted on that day). Chris's ruling (2026-12-09, follow-ups run 2): delete them, with a
-- rollback, and list them so the weekly job never writes them again. They are `wrong_bill` rows in legiscan-corrections.tsv (this
-- PR); the weekly job refuses those (weeklyGuard.ts, PR #2100). The copied votes stay stored under their own bills.
-- Each roll call, the official vote it equals (ndlegis.gov vote id), and its stored rows:
--   legiscan-1471307 filed SB2086 2025-01-10 Senate  46-0 = SB 2038 202501S00013, 46 rows
--   legiscan-1471309 filed SB2052 2025-01-10 Senate  46-0 = SB 2038 202501S00013, 46 rows
--   legiscan-1471310 filed HB1093 2025-01-10 House   89-1 = HB 1030 202501H00011, 88 rows
--   legiscan-1471311 filed SB2028 2025-01-10 Senate  46-0 = SB 2038 202501S00013, 46 rows
--   legiscan-1471313 filed HB1051 2025-01-10 House   89-1 = HB 1030 202501H00011, 88 rows
--   legiscan-1471319 filed HB1092 2025-01-10 House   89-1 = HB 1030 202501H00011, 88 rows
--   legiscan-1471328 filed SB2061 2025-01-10 Senate  46-0 = SB 2038 202501S00013, 46 rows
--   legiscan-1471330 filed HB1091 2025-01-10 House   89-1 = HB 1030 202501H00011, 88 rows
--   legiscan-1471333 filed HB1090 2025-01-10 House   89-1 = HB 1030 202501H00011, 88 rows
--   legiscan-1471335 filed SB2068 2025-01-10 Senate  46-0 = SB 2038 202501S00013, 46 rows
--   legiscan-1471338 filed SB2064 2025-01-10 Senate  46-0 = SB 2038 202501S00013, 46 rows
--   legiscan-1471427 filed SB2060 2025-01-13 Senate  47-0 = SB 2052 202501S00022, 46 rows
--   legiscan-1471430 filed HB1124 2025-01-13 House   91-0 = HB 1051 202501H00023, 88 rows
--   legiscan-1471445 filed HB1081 2025-01-13 House   91-0 = HB 1051 202501H00023, 88 rows
--   legiscan-1471447 filed HB1083 2025-01-13 House   91-0 = HB 1051 202501H00023, 88 rows
--   legiscan-1471449 filed SB2085 2025-01-13 Senate  47-0 = SB 2052 202501S00022, 46 rows
--   legiscan-1471478 filed HB1082 2025-01-13 House   91-0 = HB 1051 202501H00023, 88 rows
--   legiscan-1471569 filed HB1073 2025-01-13 House   91-0 = HB 1051 202501H00023, 88 rows
--   legiscan-1471571 filed HB1056 2025-01-13 House   91-0 = HB 1051 202501H00023, 88 rows
--   legiscan-1471579 filed HB1069 2025-01-13 House   91-0 = HB 1051 202501H00023, 88 rows
--   legiscan-1471586 filed HB1079 2025-01-13 House   91-0 = HB 1051 202501H00023, 88 rows
--   legiscan-1471588 filed HB1074 2025-01-13 House   91-0 = HB 1051 202501H00023, 88 rows
--   legiscan-1471590 filed HB1055 2025-01-13 House   91-0 = HB 1051 202501H00023, 88 rows
--   legiscan-1471592 filed SB2063 2025-01-13 Senate  47-0 = SB 2052 202501S00022, 46 rows
--   legiscan-1471595 filed HB1052 2025-01-13 House   91-0 = HB 1051 202501H00023, 88 rows
--   legiscan-1471597 filed SB2078 2025-01-13 Senate  47-0 = SB 2052 202501S00022, 46 rows
--   legiscan-1471599 filed SB2040 2025-01-13 Senate  47-0 = SB 2052 202501S00022, 46 rows
--   legiscan-1471609 filed HB1054 2025-01-13 House   91-0 = HB 1051 202501H00023, 88 rows
--   legiscan-1471645 filed HB1038 2025-01-13 House   91-0 = HB 1051 202501H00023, 88 rows
-- (202501S00022 and SB 2061's 202501S00021 have the same members; so do 202501H00023 and HB 1090's 202501H00024.)
-- PROOF (2026-12-09): the stored rows (read from production that day) against freshly fetched ndlegis.gov bill-actions pages
-- (.planning/research/bill-history/followups/nd/fu2/pages-fresh/, sha256 in INDEX.txt; tool fu2/cmp29.py): each roll call differs
-- from the listed vote in 0 of its 46 or 88 members, and the named bill's actions that day hold only the committee report and no
-- vote. Control: one stored position flipped shows as exactly 1 difference.
-- NOT DELETED: the 26 other LegiScan-only roll calls of 69 with no electronic vote on the bill page (to-do 1). Each equals, in 0
-- members, its own bill's roll call printed in that day's House or Senate Journal (fu2/cmp26.py), so they are real votes and stay.
--
-- OLD VALUES / ROLLBACK: every row deleted here is saved whole (row_to_json, read 2026-12-09 just before apply) in
-- .planning/research/bill-history/followups/nd/fu2/ca0697-rollback.jsonl (2,090 lines).
-- Restore: INSERT INTO essentials.legislative_votes SELECT * FROM json_populate_recordset(NULL::essentials.legislative_votes, <rows>).
-- No row has roll_call_id or confirmed_from set.
--
-- GATES: PRE — each roll call holds exactly its listed number of rows in the session, all source 'legiscan', none with
-- roll_call_id or confirmed_from (or 0 rows for every one: a re-run). POST — none remains; the delete count equals the list.
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0697_nd_69_delete_legiscan_committee_report_copies.sql
-- =============================================================================

BEGIN;

CREATE TEMP TABLE ca0697_rc (external_vote_id text PRIMARY KEY, n int NOT NULL) ON COMMIT DROP;
INSERT INTO ca0697_rc VALUES
  ('legiscan-1471307', 46), ('legiscan-1471309', 46), ('legiscan-1471310', 88), ('legiscan-1471311', 46), ('legiscan-1471313', 88),
  ('legiscan-1471319', 88), ('legiscan-1471328', 46), ('legiscan-1471330', 88), ('legiscan-1471333', 88), ('legiscan-1471335', 46),
  ('legiscan-1471338', 46), ('legiscan-1471427', 46), ('legiscan-1471430', 88), ('legiscan-1471445', 88), ('legiscan-1471447', 88),
  ('legiscan-1471449', 46), ('legiscan-1471478', 88), ('legiscan-1471569', 88), ('legiscan-1471571', 88), ('legiscan-1471579', 88),
  ('legiscan-1471586', 88), ('legiscan-1471588', 88), ('legiscan-1471590', 88), ('legiscan-1471592', 46), ('legiscan-1471595', 88),
  ('legiscan-1471597', 46), ('legiscan-1471599', 46), ('legiscan-1471609', 88), ('legiscan-1471645', 88);

DO $$
DECLARE v_full int; v_empty int; v_bad int; v_list int;
BEGIN
  SELECT count(*), sum(n) INTO v_list, v_full FROM ca0697_rc;
  IF v_list <> 29 OR v_full <> 2090 THEN RAISE EXCEPTION 'CA_0697 PRE: the list holds % roll calls / % rows, expected 29 / 2090', v_list, v_full; END IF;
  SELECT count(*) FILTER (WHERE s.n = r.n), count(*) FILTER (WHERE s.n IS NULL) INTO v_full, v_empty
    FROM ca0697_rc r
    LEFT JOIN (SELECT external_vote_id, count(*)::int AS n FROM essentials.legislative_votes
                WHERE session_id = 'b9ca629b-f810-4b6d-9969-98e484c5576e' AND source = 'legiscan'
                  AND external_vote_id IN (SELECT external_vote_id FROM ca0697_rc)
                GROUP BY 1) s USING (external_vote_id);
  SELECT count(*) INTO v_bad FROM essentials.legislative_votes
   WHERE session_id = 'b9ca629b-f810-4b6d-9969-98e484c5576e' AND external_vote_id IN (SELECT external_vote_id FROM ca0697_rc)
     AND (source <> 'legiscan' OR roll_call_id IS NOT NULL OR confirmed_from IS NOT NULL);
  IF v_bad > 0 THEN RAISE EXCEPTION 'CA_0697 PRE: % rows on these roll calls are not plain LegiScan rows', v_bad; END IF;
  IF NOT (v_full = 29 OR v_empty = 29) THEN
    RAISE EXCEPTION 'CA_0697 PRE: % of 29 roll calls hold exactly the listed rows, % hold none', v_full, v_empty;
  END IF;
END $$;

DO $$
DECLARE v_n int;
BEGIN
  WITH d AS (
    DELETE FROM essentials.legislative_votes
     WHERE session_id = 'b9ca629b-f810-4b6d-9969-98e484c5576e' AND source = 'legiscan'
       AND external_vote_id IN (SELECT external_vote_id FROM ca0697_rc)
    RETURNING 1)
  SELECT count(*) INTO v_n FROM d;
  IF v_n NOT IN (0, 2090) THEN RAISE EXCEPTION 'CA_0697: deleted % rows, expected 2090 (or 0 on a re-run)', v_n; END IF;
  RAISE NOTICE 'CA_0697: deleted % rows', v_n;
END $$;

DO $$
DECLARE v_left int;
BEGIN
  SELECT count(*) INTO v_left FROM essentials.legislative_votes
   WHERE session_id = 'b9ca629b-f810-4b6d-9969-98e484c5576e' AND external_vote_id IN (SELECT external_vote_id FROM ca0697_rc);
  IF v_left <> 0 THEN RAISE EXCEPTION 'CA_0697 POST: % rows remain on the 29 roll calls', v_left; END IF;
  RAISE NOTICE 'CA_0697 OK: the 29 committee-report copies hold no rows';
END $$;

COMMIT;
