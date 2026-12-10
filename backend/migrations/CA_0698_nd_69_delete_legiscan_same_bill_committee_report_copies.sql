-- CA_0698_nd_69_delete_legiscan_same_bill_committee_report_copies.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-09 (bill-history follow-ups run 2).
-- APPLIED to prod 2026-12-09 (DELETE=984) by the head session, on Chris's yes to these 15 copies. Rollback: .planning/research/bill-history/followups/nd/fu2/ca0698-rollback.jsonl.
--
-- =============================================================================
-- CA_0698: ND 69 (2025-26, LegiScan 2140) — delete the 984 stored LegiScan member votes of 15 committee-report roll calls that
-- copy their OWN bill's floor vote of the same day
-- =============================================================================
-- WHY: found while doing to-do 2 of .planning/todos/2026-12-08-bill-history-9x-nd-69-legiscan-wrong-bill.md (CA_0697). On
-- 2025-01-10 LegiScan stores, for 15 bills, the committee report ("Reported back, do pass, place on calendar 6 0 0") as a second
-- whole-chamber roll call with the same members and positions as that bill's floor vote ("Second reading") a few minutes later.
-- ndlegis.gov lists ONE vote for each of these bills that day, so each floor vote is stored twice and counts twice on member pages.
-- The same fault as CA_0697's 29 (a committee report stored as a copy of a floor vote), here on the bill's own vote. Chris's ruling
-- of 2026-12-09 (delete the committee-report copies, list them so the weekly job never writes them again) is applied to these by
-- the worker as its own decision, recorded in the to-do file. Each is a `copy` row in roll-call-copies.tsv (this PR), which the
-- weekly job refuses (weeklyGuard.ts, PR #2100). The kept roll call (the floor vote) stays.
-- copy = kept: bill, date, chamber, tally, the one ndlegis.gov vote that day, copy's stored rows:
--   legiscan-1471234 = legiscan-1471235: SB2050 2025-01-10 Senate  46-0, ndlegis.gov 202501S00018, 46 rows
--   legiscan-1471236 = legiscan-1471237: SB2055 2025-01-10 Senate  46-0, ndlegis.gov 202501S00011, 46 rows
--   legiscan-1471238 = legiscan-1471239: SB2038 2025-01-10 Senate  46-0, ndlegis.gov 202501S00013, 46 rows
--   legiscan-1471241 = legiscan-1471242: HB1030 2025-01-10 House   89-1, ndlegis.gov 202501H00011, 88 rows
--   legiscan-1471243 = legiscan-1471244: HB1031 2025-01-10 House   91-0, ndlegis.gov 202501H00012, 88 rows
--   legiscan-1471246 = legiscan-1471247: HB1115 2025-01-10 House   90-0, ndlegis.gov 202501H00020, 88 rows
--   legiscan-1471248 = legiscan-1471249: HB1059 2025-01-10 House   88-3, ndlegis.gov 202501H00015, 88 rows
--   legiscan-1471250 = legiscan-1471251: SB2056 2025-01-10 Senate  46-0, ndlegis.gov 202501S00012, 46 rows
--   legiscan-1471253 = legiscan-1471254: SB2054 2025-01-10 Senate  46-0, ndlegis.gov 202501S00009, 46 rows
--   legiscan-1471255 = legiscan-1471256: HB1085 2025-01-10 House   90-0, ndlegis.gov 202501H00018, 88 rows
--   legiscan-1471258 = legiscan-1471259: SB2074 2025-01-10 Senate  46-0, ndlegis.gov 202501S00014, 46 rows
--   legiscan-1471260 = legiscan-1471261: SB2072 2025-01-10 Senate  46-0, ndlegis.gov 202501S00017, 46 rows
--   legiscan-1471264 = legiscan-1471265: HB1040 2025-01-10 House   91-0, ndlegis.gov 202501H00016, 88 rows
--   legiscan-1471266 = legiscan-1471267: HB1103 2025-01-10 House   90-0, ndlegis.gov 202501H00019, 88 rows
--   legiscan-1471268 = legiscan-1471269: SB2067 2025-01-10 Senate  46-0, ndlegis.gov 202501S00010, 46 rows
-- PROOF (2026-12-09): production rows of both roll calls of each pair against the bill's freshly fetched ndlegis.gov bill-actions
-- page (.planning/research/bill-history/followups/nd/fu2/pages-fresh/, sha256 in INDEX.txt; tool fu2/cmp15.py): the page lists one
-- vote that day, and both stored roll calls differ from it in 0 members. Control: one flipped stored vote shows as 1 difference.
--
-- OLD VALUES / ROLLBACK: every row deleted here is saved whole (row_to_json, read 2026-12-09 just before apply) in
-- .planning/research/bill-history/followups/nd/fu2/ca0698-rollback.jsonl (984 lines).
-- Restore: INSERT INTO essentials.legislative_votes SELECT * FROM json_populate_recordset(NULL::essentials.legislative_votes, <rows>).
-- No row has roll_call_id or confirmed_from set.
--
-- GATES: PRE — each copy holds exactly its listed rows, all plain LegiScan rows; each copy's every member has the SAME position on
-- the kept roll call, which has no other member (so the vote stays, once); or every copy holds 0 rows (a re-run). POST — no copy row
-- remains; every kept roll call still holds its rows. The delete count equals the list.
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0698_nd_69_delete_legiscan_same_bill_committee_report_copies.sql
-- =============================================================================

BEGIN;

CREATE TEMP TABLE ca0698_rc (copy_id text PRIMARY KEY, kept_id text NOT NULL UNIQUE, n int NOT NULL) ON COMMIT DROP;
INSERT INTO ca0698_rc VALUES
  ('legiscan-1471234', 'legiscan-1471235', 46), ('legiscan-1471236', 'legiscan-1471237', 46), ('legiscan-1471238', 'legiscan-1471239', 46),
  ('legiscan-1471241', 'legiscan-1471242', 88), ('legiscan-1471243', 'legiscan-1471244', 88), ('legiscan-1471246', 'legiscan-1471247', 88),
  ('legiscan-1471248', 'legiscan-1471249', 88), ('legiscan-1471250', 'legiscan-1471251', 46), ('legiscan-1471253', 'legiscan-1471254', 46),
  ('legiscan-1471255', 'legiscan-1471256', 88), ('legiscan-1471258', 'legiscan-1471259', 46), ('legiscan-1471260', 'legiscan-1471261', 46),
  ('legiscan-1471264', 'legiscan-1471265', 88), ('legiscan-1471266', 'legiscan-1471267', 88), ('legiscan-1471268', 'legiscan-1471269', 46);

CREATE TEMP TABLE ca0698_v ON COMMIT DROP AS
  SELECT external_vote_id, politician_id, position, source, roll_call_id, confirmed_from FROM essentials.legislative_votes
   WHERE session_id = 'b9ca629b-f810-4b6d-9969-98e484c5576e'
     AND external_vote_id IN (SELECT copy_id FROM ca0698_rc UNION ALL SELECT kept_id FROM ca0698_rc);

DO $$
DECLARE v_list int; v_sum int; v_full int; v_empty int; v_bad int; v_mismatch int;
BEGIN
  SELECT count(*), sum(n) INTO v_list, v_sum FROM ca0698_rc;
  IF v_list <> 15 OR v_sum <> 984 THEN RAISE EXCEPTION 'CA_0698 PRE: the list holds % roll calls / % rows, expected 15 / 984', v_list, v_sum; END IF;
  SELECT count(*) FILTER (WHERE s.n = r.n), count(*) FILTER (WHERE s.n IS NULL) INTO v_full, v_empty
    FROM ca0698_rc r LEFT JOIN (SELECT external_vote_id, count(*)::int AS n FROM ca0698_v GROUP BY 1) s ON s.external_vote_id = r.copy_id;
  SELECT count(*) INTO v_bad FROM ca0698_v
   WHERE external_vote_id IN (SELECT copy_id FROM ca0698_rc) AND (source <> 'legiscan' OR roll_call_id IS NOT NULL OR confirmed_from IS NOT NULL);
  IF v_bad > 0 THEN RAISE EXCEPTION 'CA_0698 PRE: % rows on the copies are not plain LegiScan rows', v_bad; END IF;
  IF NOT (v_full = 15 OR v_empty = 15) THEN
    RAISE EXCEPTION 'CA_0698 PRE: % of 15 copies hold exactly the listed rows, % hold none', v_full, v_empty;
  END IF;
  IF v_full = 15 THEN
    -- every member of a copy has the same position on its kept roll call, and the kept roll call has no member the copy lacks
    SELECT count(*) INTO v_mismatch FROM ca0698_rc r
      JOIN ca0698_v c ON c.external_vote_id = r.copy_id
      FULL JOIN ca0698_v k ON k.external_vote_id = r.kept_id AND k.politician_id = c.politician_id
     WHERE c.politician_id IS NOT NULL AND (k.politician_id IS NULL OR k.position IS DISTINCT FROM c.position);
    SELECT v_mismatch + count(*) INTO v_mismatch FROM ca0698_rc r
      JOIN ca0698_v k ON k.external_vote_id = r.kept_id
     WHERE NOT EXISTS (SELECT 1 FROM ca0698_v c WHERE c.external_vote_id = r.copy_id AND c.politician_id = k.politician_id);
    IF v_mismatch > 0 THEN RAISE EXCEPTION 'CA_0698 PRE: % member rows differ between a copy and its kept roll call', v_mismatch; END IF;
  END IF;
END $$;

DO $$
DECLARE v_n int;
BEGIN
  WITH d AS (
    DELETE FROM essentials.legislative_votes
     WHERE session_id = 'b9ca629b-f810-4b6d-9969-98e484c5576e' AND source = 'legiscan'
       AND external_vote_id IN (SELECT copy_id FROM ca0698_rc)
    RETURNING 1)
  SELECT count(*) INTO v_n FROM d;
  IF v_n NOT IN (0, 984) THEN RAISE EXCEPTION 'CA_0698: deleted % rows, expected 984 (or 0 on a re-run)', v_n; END IF;
  RAISE NOTICE 'CA_0698: deleted % rows', v_n;
END $$;

DO $$
DECLARE v_left int; v_kept int;
BEGIN
  SELECT count(*) INTO v_left FROM essentials.legislative_votes
   WHERE session_id = 'b9ca629b-f810-4b6d-9969-98e484c5576e' AND external_vote_id IN (SELECT copy_id FROM ca0698_rc);
  IF v_left <> 0 THEN RAISE EXCEPTION 'CA_0698 POST: % rows remain on the 15 copies', v_left; END IF;
  SELECT count(*) INTO v_kept FROM essentials.legislative_votes
   WHERE session_id = 'b9ca629b-f810-4b6d-9969-98e484c5576e' AND external_vote_id IN (SELECT kept_id FROM ca0698_rc);
  IF v_kept <> 984 THEN RAISE EXCEPTION 'CA_0698 POST: the 15 kept roll calls hold % rows, expected 984', v_kept; END IF;
  RAISE NOTICE 'CA_0698 OK: the 15 copies hold no rows; the 15 kept roll calls hold 984';
END $$;

COMMIT;
