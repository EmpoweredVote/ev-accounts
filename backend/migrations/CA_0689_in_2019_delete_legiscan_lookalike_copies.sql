-- CA_0689_in_2019_delete_legiscan_lookalike_copies.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-09 (bill-history follow-ups run 2,
-- worker B4).
-- APPLIED to prod 2026-12-09 (apply-migration-file.mjs; DELETE=60) under Chris's blanket yes (follow-ups run 2).
--
-- =============================================================================
-- CA_0689: IN 2019 (LegiScan 1631) — delete the 60 member votes of two LegiScan roll calls that copy another roll call:
--   legiscan-799993 (HB 1097, 2019-02-13, "House - Committee Vote" 9-3, 4 rows), a copy of legiscan-799992;
--   legiscan-838830 (SB 535, 2019-04-08, "House - Amendment #1 (Austin) failed" 39-54, 56 rows), a copy of legiscan-837999.
-- =============================================================================
-- WHY: .planning/todos/2026-12-09-bill-history-9x-in-1631-1802-lookalikes-block-fill.md. The Indiana General Assembly lists
-- ONE recorded vote for each:
--   - HB 1097: the House Committee on Public Health vote sheet of 02-13-2019 (HB1097.01.INTR.00.pdf) holds one recorded vote,
--     do pass amended, 9 yes 3 no (Porter excused); the two amendments were by consent. The bill has no floor roll call.
--   - SB 535: one House roll call on Amendment #1 (Austin), Roll Call 426, 2019-04-08 6:35 PM, 39-54 (3 excused, 4 not voting).
-- The task 4.IN-b disk load (PR #1841) wrote both LegiScan listings of each, so those members' votes count twice.
-- roll-call-copies.tsv now lists both as copies (same PR): the disk loader never plans them again, and the Alting/Barrett
-- fill-on-add for 1631 (refused today as an undecided look-alike group) reads back equal once these rows are gone.
-- EVIDENCE (copies with sha256 in .planning/research/bill-history/followups/in/lookalikes/SHA256SUMS):
--   pdfs/HB1097.01.INTR.00.votesheet.pdf (5037c7ba4791aeab…), pdfs/SB0535.426_H.pdf (d7c144813b6268dc…),
--   iga-2019-HB1097.json and iga-2019-SB0535.json (iga.in.gov/api/getBillDetails: HB 1097 has no roll call; SB 535 has
--   one House roll call on 2019-04-08).
-- SCOPE: the only look-alike groups the disk loader refuses in IN 2019 (dry run 2026-12-09: "undecided groups' roll calls
-- refused 4"; after the new rows: listed copies 2, refused 0).
--
-- OLD VALUES / ROLLBACK: every row deleted here is saved whole (row_to_json, read 2026-12-09 before apply) in
-- .planning/research/bill-history/followups/in/lookalikes/ca0689-rollback.jsonl (60 lines, sha256 d6209b8990797d3c…).
-- Restore: INSERT INTO essentials.legislative_votes SELECT * FROM json_populate_recordset(NULL::essentials.legislative_votes, <rows>).
-- No row has roll_call_id or confirmed_from set.
--
-- GATES: PRE — the two copies hold 4 and 56 plain LegiScan rows, each with the same member's same position on the kept roll
-- call (or 0 rows: a re-run). POST — none remains; the kept roll calls still hold 4 and 56 rows.
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0689_in_2019_delete_legiscan_lookalike_copies.sql
-- =============================================================================

BEGIN;

DO $$
DECLARE v_n int; v_plain int; v_twin int;
BEGIN
  SELECT count(*),
         count(*) FILTER (WHERE c.source = 'legiscan' AND c.roll_call_id IS NULL AND c.confirmed_from IS NULL),
         count(*) FILTER (WHERE EXISTS (
           SELECT 1 FROM essentials.legislative_votes k
            WHERE k.session_id = c.session_id AND k.politician_id = c.politician_id AND k.bill_id = c.bill_id
              AND k.position = c.position AND k.vote_date = c.vote_date
              AND k.external_vote_id = CASE c.external_vote_id WHEN 'legiscan-799993' THEN 'legiscan-799992'
                                                               ELSE 'legiscan-837999' END))
    INTO v_n, v_plain, v_twin
    FROM essentials.legislative_votes c
   WHERE c.session_id = 'dff27f8a-db97-45da-9966-1a946b1c5690'
     AND c.external_vote_id IN ('legiscan-799993', 'legiscan-838830');
  IF v_n = 0 THEN RAISE NOTICE 'CA_0689 PRE: no rows (a re-run)'; RETURN; END IF;
  IF v_n <> 60 OR v_plain <> 60 OR v_twin <> 60 THEN
    RAISE EXCEPTION 'CA_0689 PRE: % rows, % plain LegiScan, % repeated on the kept roll calls (expected 60 each)', v_n, v_plain, v_twin;
  END IF;
END $$;

DO $$
DECLARE v_n int;
BEGIN
  WITH d AS (
    DELETE FROM essentials.legislative_votes
     WHERE session_id = 'dff27f8a-db97-45da-9966-1a946b1c5690' AND source = 'legiscan'
       AND external_vote_id IN ('legiscan-799993', 'legiscan-838830')
    RETURNING 1)
  SELECT count(*) INTO v_n FROM d;
  IF v_n NOT IN (0, 60) THEN RAISE EXCEPTION 'CA_0689: deleted % rows, expected 60 (or 0 on a re-run)', v_n; END IF;
  RAISE NOTICE 'CA_0689: deleted % rows', v_n;
END $$;

DO $$
DECLARE v_left int; v_hb int; v_sb int;
BEGIN
  SELECT count(*) FILTER (WHERE external_vote_id IN ('legiscan-799993', 'legiscan-838830')),
         count(*) FILTER (WHERE external_vote_id = 'legiscan-799992'),
         count(*) FILTER (WHERE external_vote_id = 'legiscan-837999')
    INTO v_left, v_hb, v_sb
    FROM essentials.legislative_votes
   WHERE session_id = 'dff27f8a-db97-45da-9966-1a946b1c5690'
     AND external_vote_id IN ('legiscan-799993', 'legiscan-838830', 'legiscan-799992', 'legiscan-837999');
  IF v_left <> 0 OR v_hb <> 4 OR v_sb <> 56 THEN
    RAISE EXCEPTION 'CA_0689 POST: copies % rows (0 expected), HB 1097 kept % (4), SB 535 kept % (56)', v_left, v_hb, v_sb;
  END IF;
  RAISE NOTICE 'CA_0689 OK: the two copies hold no rows; the kept roll calls hold 4 and 56';
END $$;

COMMIT;
