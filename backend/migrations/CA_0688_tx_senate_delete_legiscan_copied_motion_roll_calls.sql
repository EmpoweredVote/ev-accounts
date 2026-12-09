-- CA_0688_tx_senate_delete_legiscan_copied_motion_roll_calls.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-09 (bill-history follow-ups run 2,
-- worker A2: 9x TX wrong-bill, step 5).
-- APPLIED to prod 2026-12-09 (apply-migration-file.mjs; DELETE=815) under Chris's blanket yes (follow-ups run 2). Re-run deletes 0.
--
-- =============================================================================
-- CA_0688: TX Senate (85th 1st Called .. 89th 1st Called, Open States + LegiScan supplement) — delete the 815 stored LegiScan
--          member votes of 42 roll calls that copy another roll call's vote onto a second question
-- =============================================================================
-- WHY: bill-history 9x TX wrong-bill step 5 (.planning/todos/2026-12-08-bill-history-9x-tx-senate-wrong-bill.md). LegiScan
-- sometimes holds one Texas Senate record vote under two or more questions of the same bill and day (same tally, same named
-- nays): (i) a plain repeat ("Record vote", "Vote recorded in Journal" beside "Three day rule suspended"), or (ii) a sibling
-- motion given the vote of another (86R HB 2363, 2019-05-21: the journal's three-day vote is 25-6, LegiScan's is the 24-7 of
-- 2nd and 3rd reading, so Watson shows "nay" on a motion he voted for). Member pages count (i) twice and show (ii) wrongly.
-- Chris's decision 4 (follow-ups run 2, 2026-12-09): correct them from the Journal, group by group.
--
-- PROOF (follow-ups run 2, worker A2; tools and lists in .planning/research/bill-history/followups/tx/a2r2/):
--   The Senate Journal pages of every day concerned are cached (pages/); each page is read by the tested parser
--   (backend/src/lib/openstates/txSenateJournal.ts, PR #2106). For each of A1c's 142 groups with a stored row (clean/s5/excess.json,
--   `LegiScan has more`), s5match.py takes the journal's record votes of that bill on the day (or the day before: overnight
--   sittings) with the group's tally and exactly its nays, and matches each to ONE LegiScan roll call of the same motion (three-day
--   rule, third reading, second reading, regular order, concurrence, conference report, amendment tabled / failed / adopted);
--   an unspecific question ("FA3 Bettencourt", "Record vote") takes a journal vote only when exactly one of each is left.
--   A stored roll call left without a journal vote is a copy; where a journal vote is left over too, it is `unsure` and NOT
--   deleted (10 roll calls, 152 votes). Result: 241 kept, 42 copies (26 where the journal's own vote on
--   that motion has another tally, 16 plain repeats). Every copy and its group were listed and read
--   (s5-copies.json); hand reads in the follow-up file (SB 22 2019-04-01, HB 769 2021-05-25, HB 2497 2021-05-26, HB 2363 and
--   HB 4258 2019-05, 873 SB 1, 884 SB 3/SB 4, 891 SB 11, 851 SB 1 overnight).
--   Controls, each watched failing: drop one journal nay everywhere -> 0 copies, all 293 roll calls `unsure` (a copy needs the
--   journal vote found); hide the journal vote of SB 22's "Amendment tabled" (86RSJ04-01-F.HTM#rv10) -> that roll call becomes a
--   copy. The guard: each copy is a `copy` row of backend/data/bill-history/roll-call-copies.tsv (same PR), so the supplement and
--   the weekly job never plan it again.
--
-- OLD VALUES / ROLLBACK: every row deleted here is saved whole (row_to_json, read 2026-12-09 before apply) in
-- .planning/research/bill-history/followups/tx/a2r2/s5/rollback.jsonl (815 lines, sha256 96c36b458a1a84e2…).
-- Restore: INSERT INTO essentials.legislative_votes SELECT * FROM json_populate_recordset(NULL::essentials.legislative_votes, <rows>).
-- No row has roll_call_id or confirmed_from set. Per session: 851 90, 86 479, 87 94, 871 22, 873 23, 884 78, 891 29.
--
-- GATES: PRE — each copy holds exactly its listed rows, all plain LegiScan rows (or every copy holds 0: a re-run). POST — no row
-- remains on a copy; every kept roll call that held rows before still holds the same number.
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0688_tx_senate_delete_legiscan_copied_motion_roll_calls.sql
-- =============================================================================

BEGIN;

CREATE TEMP TABLE ca0688_rc (session_id uuid NOT NULL, copy_id text PRIMARY KEY, kept_id text NOT NULL, n int NOT NULL) ON COMMIT DROP;
INSERT INTO ca0688_rc (session_id, copy_id, kept_id, n) VALUES
  ('97950bd1-7d89-4c45-8ff9-a9b0a5cd583c', 'legiscan-673324', 'legiscan-673325', 18),
  ('97950bd1-7d89-4c45-8ff9-a9b0a5cd583c', 'legiscan-673047', 'legiscan-673046', 18),
  ('97950bd1-7d89-4c45-8ff9-a9b0a5cd583c', 'legiscan-673654', 'legiscan-673653', 18),
  ('97950bd1-7d89-4c45-8ff9-a9b0a5cd583c', 'legiscan-673655', 'legiscan-673653', 18),
  ('97950bd1-7d89-4c45-8ff9-a9b0a5cd583c', 'legiscan-673232', 'legiscan-673233', 18),
  ('c46538be-f78f-4488-9990-2b26f9d625a2', 'legiscan-861786', 'legiscan-861785', 22),
  ('c46538be-f78f-4488-9990-2b26f9d625a2', 'legiscan-844598', 'legiscan-844581', 22),
  ('c46538be-f78f-4488-9990-2b26f9d625a2', 'legiscan-872891', 'legiscan-872890', 22),
  ('c46538be-f78f-4488-9990-2b26f9d625a2', 'legiscan-863845', 'legiscan-863500', 1),
  ('c46538be-f78f-4488-9990-2b26f9d625a2', 'legiscan-866607', 'legiscan-866606', 22),
  ('c46538be-f78f-4488-9990-2b26f9d625a2', 'legiscan-861620', 'legiscan-861621', 5),
  ('c46538be-f78f-4488-9990-2b26f9d625a2', 'legiscan-868800', 'legiscan-868801', 22),
  ('c46538be-f78f-4488-9990-2b26f9d625a2', 'legiscan-868802', 'legiscan-868801', 22),
  ('c46538be-f78f-4488-9990-2b26f9d625a2', 'legiscan-840057', 'legiscan-840056', 22),
  ('c46538be-f78f-4488-9990-2b26f9d625a2', 'legiscan-869680', 'legiscan-869679', 22),
  ('c46538be-f78f-4488-9990-2b26f9d625a2', 'legiscan-850105', 'legiscan-850104', 22),
  ('c46538be-f78f-4488-9990-2b26f9d625a2', 'legiscan-870906', 'legiscan-870905', 22),
  ('c46538be-f78f-4488-9990-2b26f9d625a2', 'legiscan-868786', 'legiscan-868787', 22),
  ('c46538be-f78f-4488-9990-2b26f9d625a2', 'legiscan-868788', 'legiscan-868787', 22),
  ('c46538be-f78f-4488-9990-2b26f9d625a2', 'legiscan-860832', 'legiscan-860833', 22),
  ('c46538be-f78f-4488-9990-2b26f9d625a2', 'legiscan-868890', 'legiscan-868889', 22),
  ('c46538be-f78f-4488-9990-2b26f9d625a2', 'legiscan-868891', 'legiscan-868889', 22),
  ('c46538be-f78f-4488-9990-2b26f9d625a2', 'legiscan-871579', 'legiscan-871578', 22),
  ('c46538be-f78f-4488-9990-2b26f9d625a2', 'legiscan-832803', 'legiscan-832801', 11),
  ('c46538be-f78f-4488-9990-2b26f9d625a2', 'legiscan-843202', 'legiscan-843201', 22),
  ('c46538be-f78f-4488-9990-2b26f9d625a2', 'legiscan-868543', 'legiscan-868544', 22),
  ('c46538be-f78f-4488-9990-2b26f9d625a2', 'legiscan-868545', 'legiscan-868544', 22),
  ('c46538be-f78f-4488-9990-2b26f9d625a2', 'legiscan-872889', 'legiscan-872888', 22),
  ('c46538be-f78f-4488-9990-2b26f9d625a2', 'legiscan-843479', 'legiscan-843478', 22),
  ('426af69b-dfb0-42cc-8867-c170512bedbd', 'legiscan-1087246', 'legiscan-1086291', 22),
  ('426af69b-dfb0-42cc-8867-c170512bedbd', 'legiscan-1037504', 'legiscan-1038328', 3),
  ('426af69b-dfb0-42cc-8867-c170512bedbd', 'legiscan-1087244', 'legiscan-1086431', 22),
  ('426af69b-dfb0-42cc-8867-c170512bedbd', 'legiscan-1087831', 'legiscan-1087832', 22),
  ('426af69b-dfb0-42cc-8867-c170512bedbd', 'legiscan-1087243', 'legiscan-1086432', 22),
  ('426af69b-dfb0-42cc-8867-c170512bedbd', 'legiscan-1050979', 'legiscan-1053154', 3),
  ('f14af537-2ecc-46be-8ef9-24385f1fa89d', 'legiscan-1105191', 'legiscan-1105194', 22),
  ('46885355-2e75-4537-a8eb-aabc1ebad970', 'legiscan-1110237', 'legiscan-1110238', 22),
  ('46885355-2e75-4537-a8eb-aabc1ebad970', 'legiscan-1109029', 'legiscan-1109030', 1),
  ('f221ac06-01c9-45f1-a570-2c30b0a657fc', 'legiscan-1357355', 'legiscan-1357356', 26),
  ('f221ac06-01c9-45f1-a570-2c30b0a657fc', 'legiscan-1357382', 'legiscan-1357384', 26),
  ('f221ac06-01c9-45f1-a570-2c30b0a657fc', 'legiscan-1357388', 'legiscan-1357384', 26),
  ('32d070ee-9d68-4978-ac59-f38972cd9cad', 'legiscan-1599218', 'legiscan-1599205', 29);

CREATE TEMP TABLE ca0688_rows ON COMMIT DROP AS
SELECT v.session_id, v.external_vote_id, v.politician_id, v.source, v.roll_call_id, v.confirmed_from
  FROM essentials.legislative_votes v
 WHERE v.session_id IN (SELECT DISTINCT session_id FROM ca0688_rc)
   AND v.external_vote_id IN (SELECT copy_id FROM ca0688_rc UNION SELECT kept_id FROM ca0688_rc);

CREATE TEMP TABLE ca0688_kept_before ON COMMIT DROP AS
SELECT external_vote_id, count(*)::int AS n FROM ca0688_rows WHERE external_vote_id IN (SELECT kept_id FROM ca0688_rc) GROUP BY 1;

DO $$
DECLARE v_full int; v_empty int; v_bad int;
BEGIN
  SELECT count(*) FILTER (WHERE s.n = r.n), count(*) FILTER (WHERE s.n IS NULL) INTO v_full, v_empty
    FROM ca0688_rc r
    LEFT JOIN (SELECT session_id, external_vote_id, count(*)::int AS n FROM ca0688_rows GROUP BY 1, 2) s
      ON s.session_id = r.session_id AND s.external_vote_id = r.copy_id;
  SELECT count(*) INTO v_bad FROM ca0688_rows
   WHERE external_vote_id IN (SELECT copy_id FROM ca0688_rc) AND (source <> 'legiscan' OR roll_call_id IS NOT NULL OR confirmed_from IS NOT NULL);
  IF v_bad > 0 THEN RAISE EXCEPTION 'CA_0688 PRE: % rows on the copies are not plain LegiScan rows', v_bad; END IF;
  IF v_full <> 42 AND v_empty <> 42 THEN
    RAISE EXCEPTION 'CA_0688 PRE: % of 42 copies hold exactly the listed rows, % hold none', v_full, v_empty;
  END IF;
END $$;

DO $$
DECLARE v_n int;
BEGIN
  WITH d AS (
    DELETE FROM essentials.legislative_votes v
     USING ca0688_rc r
     WHERE v.session_id = r.session_id AND v.source = 'legiscan' AND v.external_vote_id = r.copy_id
    RETURNING 1)
  SELECT count(*) INTO v_n FROM d;
  IF v_n NOT IN (0, 815) THEN RAISE EXCEPTION 'CA_0688: deleted % rows, expected 815 (or 0 on a re-run)', v_n; END IF;
  RAISE NOTICE 'CA_0688: deleted % rows', v_n;
END $$;

DO $$
DECLARE v_left int; v_kept_bad int;
BEGIN
  SELECT count(*) INTO v_left FROM essentials.legislative_votes v JOIN ca0688_rc r ON v.session_id = r.session_id AND v.external_vote_id = r.copy_id;
  IF v_left <> 0 THEN RAISE EXCEPTION 'CA_0688 POST: % rows remain on the copies', v_left; END IF;
  SELECT count(*) INTO v_kept_bad FROM ca0688_kept_before k
   WHERE k.n <> (SELECT count(*) FROM essentials.legislative_votes v
                  WHERE v.session_id IN (SELECT session_id FROM ca0688_rc r WHERE r.kept_id = k.external_vote_id) AND v.external_vote_id = k.external_vote_id);
  IF v_kept_bad <> 0 THEN RAISE EXCEPTION 'CA_0688 POST: % kept roll calls changed', v_kept_bad; END IF;
  RAISE NOTICE 'CA_0688 OK: 42 copies hold no rows; kept roll calls unchanged';
END $$;

COMMIT;
