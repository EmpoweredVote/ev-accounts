-- CA_0683_ak_34_delete_legiscan_copied_roll_calls.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-09 (bill-history follow-ups run 2,
-- worker A1).
-- APPLIED to prod 2026-12-09 (apply-migration-file.mjs; DELETE=2970) under Chris's blanket yes (follow-ups run 2).
--
-- =============================================================================
-- CA_0683: AK 34th (2025-26, LegiScan 2171) — delete the 2,970 stored LegiScan member votes of 92 roll calls LegiScan holds twice
-- =============================================================================
-- WHY: bill-history 9x AK 34 copies (.planning/todos/2026-12-08-bill-history-9x-ak-34-legiscan-copies.md). Each of these 92
-- LegiScan roll calls repeats another stored roll call of the same bill, day and chamber (same caption, tally and every member's
-- vote), where the House or Senate Journal lists only one such roll call. Member pages count each of those votes twice.
-- All 94 data-identical groups of the session were read on the Journal in run 1 (PR #2088: 92 `copy` rows and 3 `real`
-- reconsideration repeats in backend/data/bill-history/roll-call-copies.tsv, each with its Journal page). Chris's decision 2
-- (follow-ups run 2, 2026-12-09): fix the weekly job first, then delete. The job now reads roll-call-copies.tsv in a
-- LegiScan-held session too and never writes a listed copy again (weeklyGuard.ts, PR #2100).
-- PROOF (2026-12-09): (1) the run-1 Journal pairing (followups/ak/settle2.json, settle2b.json: each LegiScan roll call paired to
-- its Journal roll call by page, caption and tally, never by members) puts each copy on the SAME Journal roll call as the one it
-- copies: 92 of 92. (2) Production rows, read 2026-12-09: each copy's rows equal the kept roll call's member for member (bill,
-- date, question and tally too): 92 of 92. The 3 `real` pairs are not touched.
--
-- OLD VALUES / ROLLBACK: every row deleted here is saved whole (row_to_json, read 2026-12-09 before apply) in
-- .planning/research/bill-history/followups/weekly/ak/ca0683-rollback.jsonl (2,970 lines, sha256 8aa3d437c10cd039…).
-- Restore: INSERT INTO essentials.legislative_votes SELECT * FROM json_populate_recordset(NULL::essentials.legislative_votes, <rows>).
-- No row has roll_call_id or confirmed_from set.
--
-- GATES: PRE — each copy holds exactly its listed number of rows, all plain LegiScan rows, and its kept roll call holds the same
-- (member, position) set (or every copy holds 0 rows: a re-run). POST — no row remains on a copy; every kept roll call still holds
-- its rows.
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0683_ak_34_delete_legiscan_copied_roll_calls.sql
-- =============================================================================

BEGIN;

CREATE TEMP TABLE ca0683_rc (copy_id text PRIMARY KEY, kept_id text NOT NULL, n int NOT NULL) ON COMMIT DROP;
INSERT INTO ca0683_rc (copy_id, kept_id, n) VALUES
  ('legiscan-1475190', 'legiscan-1475189', 36),
  ('legiscan-1494167', 'legiscan-1494166', 36),
  ('legiscan-1512317', 'legiscan-1512316', 36),
  ('legiscan-1512322', 'legiscan-1512321', 36),
  ('legiscan-1512325', 'legiscan-1512324', 36),
  ('legiscan-1512328', 'legiscan-1512327', 36),
  ('legiscan-1512332', 'legiscan-1512331', 36),
  ('legiscan-1512338', 'legiscan-1512337', 36),
  ('legiscan-1515364', 'legiscan-1515363', 36),
  ('legiscan-1536439', 'legiscan-1536438', 36),
  ('legiscan-1546343', 'legiscan-1546342', 16),
  ('legiscan-1547914', 'legiscan-1547913', 36),
  ('legiscan-1547932', 'legiscan-1547931', 36),
  ('legiscan-1549394', 'legiscan-1549393', 36),
  ('legiscan-1549396', 'legiscan-1549395', 36),
  ('legiscan-1549400', 'legiscan-1549399', 36),
  ('legiscan-1549405', 'legiscan-1549404', 36),
  ('legiscan-1549408', 'legiscan-1549407', 36),
  ('legiscan-1549412', 'legiscan-1549411', 36),
  ('legiscan-1549418', 'legiscan-1549417', 36),
  ('legiscan-1558455', 'legiscan-1558454', 36),
  ('legiscan-1558459', 'legiscan-1558458', 36),
  ('legiscan-1559441', 'legiscan-1559440', 16),
  ('legiscan-1559445', 'legiscan-1559444', 16),
  ('legiscan-1559448', 'legiscan-1559447', 16),
  ('legiscan-1569317', 'legiscan-1569316', 36),
  ('legiscan-1569338', 'legiscan-1569337', 36),
  ('legiscan-1569935', 'legiscan-1569341', 36),
  ('legiscan-1569954', 'legiscan-1569953', 36),
  ('legiscan-1569959', 'legiscan-1569958', 36),
  ('legiscan-1572923', 'legiscan-1572922', 36),
  ('legiscan-1572926', 'legiscan-1572925', 36),
  ('legiscan-1573004', 'legiscan-1573003', 36),
  ('legiscan-1574410', 'legiscan-1574409', 36),
  ('legiscan-1575050', 'legiscan-1574778', 16),
  ('legiscan-1575346', 'legiscan-1574517', 16),
  ('legiscan-1597280', 'legiscan-1569059', 16),
  ('legiscan-1599334', 'legiscan-1567957', 16),
  ('legiscan-1603976', 'legiscan-1592113', 16),
  ('legiscan-1620423', 'legiscan-1620422', 36),
  ('legiscan-1631183', 'legiscan-1631182', 36),
  ('legiscan-1637944', 'legiscan-1637943', 36),
  ('legiscan-1645690', 'legiscan-1645689', 36),
  ('legiscan-1645700', 'legiscan-1645699', 36),
  ('legiscan-1668318', 'legiscan-1668317', 36),
  ('legiscan-1668322', 'legiscan-1668321', 36),
  ('legiscan-1668325', 'legiscan-1668324', 36),
  ('legiscan-1670354', 'legiscan-1670353', 36),
  ('legiscan-1679540', 'legiscan-1679539', 36),
  ('legiscan-1679543', 'legiscan-1679542', 36),
  ('legiscan-1679547', 'legiscan-1679546', 36),
  ('legiscan-1680161', 'legiscan-1680160', 36),
  ('legiscan-1680164', 'legiscan-1680163', 36),
  ('legiscan-1680175', 'legiscan-1680174', 36),
  ('legiscan-1680369', 'legiscan-1680368', 36),
  ('legiscan-1680372', 'legiscan-1680371', 36),
  ('legiscan-1682156', 'legiscan-1681383', 36),
  ('legiscan-1682157', 'legiscan-1681385', 36),
  ('legiscan-1682719', 'legiscan-1682718', 36),
  ('legiscan-1682803', 'legiscan-1682802', 36),
  ('legiscan-1682806', 'legiscan-1682805', 36),
  ('legiscan-1686892', 'legiscan-1686891', 36),
  ('legiscan-1695704', 'legiscan-1695703', 18),
  ('legiscan-1698011', 'legiscan-1698010', 36),
  ('legiscan-1699134', 'legiscan-1699133', 36),
  ('legiscan-1699139', 'legiscan-1699138', 36),
  ('legiscan-1699143', 'legiscan-1699142', 36),
  ('legiscan-1699266', 'legiscan-1699265', 36),
  ('legiscan-1699346', 'legiscan-1699345', 36),
  ('legiscan-1699349', 'legiscan-1699348', 36),
  ('legiscan-1699361', 'legiscan-1699360', 18),
  ('legiscan-1699381', 'legiscan-1699380', 36),
  ('legiscan-1699794', 'legiscan-1699793', 36),
  ('legiscan-1699798', 'legiscan-1699797', 36),
  ('legiscan-1699802', 'legiscan-1699801', 36),
  ('legiscan-1699806', 'legiscan-1699805', 36),
  ('legiscan-1700352', 'legiscan-1700351', 36),
  ('legiscan-1700364', 'legiscan-1700363', 36),
  ('legiscan-1700369', 'legiscan-1700368', 36),
  ('legiscan-1700383', 'legiscan-1700382', 36),
  ('legiscan-1700422', 'legiscan-1700421', 18),
  ('legiscan-1701653', 'legiscan-1701652', 18),
  ('legiscan-1701955', 'legiscan-1699353', 36),
  ('legiscan-1709534', 'legiscan-1709306', 36),
  ('legiscan-1710609', 'legiscan-1710608', 18),
  ('legiscan-1710613', 'legiscan-1710612', 18),
  ('legiscan-1710619', 'legiscan-1710618', 18),
  ('legiscan-1716010', 'legiscan-1700430', 36),
  ('legiscan-1716020', 'legiscan-1700450', 36),
  ('legiscan-1716036', 'legiscan-1701695', 18),
  ('legiscan-1716673', 'legiscan-1682805', 36),
  ('legiscan-1725664', 'legiscan-1694872', 18);

CREATE TEMP TABLE ca0683_rows ON COMMIT DROP AS
SELECT external_vote_id, politician_id, position, source, roll_call_id, confirmed_from
  FROM essentials.legislative_votes
 WHERE session_id = 'c6b5ea47-de8f-4afc-9fc9-f48d0b7b6c27'
   AND external_vote_id IN (SELECT copy_id FROM ca0683_rc UNION SELECT kept_id FROM ca0683_rc);

DO $$
DECLARE v_full int; v_empty int; v_bad int; v_unequal int;
BEGIN
  SELECT count(*) FILTER (WHERE s.n = r.n), count(*) FILTER (WHERE s.n IS NULL) INTO v_full, v_empty
    FROM ca0683_rc r
    LEFT JOIN (SELECT external_vote_id, count(*)::int AS n FROM ca0683_rows WHERE source = 'legiscan' GROUP BY 1) s ON s.external_vote_id = r.copy_id;
  SELECT count(*) INTO v_bad FROM ca0683_rows
   WHERE external_vote_id IN (SELECT copy_id FROM ca0683_rc) AND (source <> 'legiscan' OR roll_call_id IS NOT NULL OR confirmed_from IS NOT NULL);
  IF v_bad > 0 THEN RAISE EXCEPTION 'CA_0683 PRE: % rows on the copies are not plain LegiScan rows', v_bad; END IF;
  IF v_full = 92 THEN
    -- each copy equals its kept roll call, member for member
    SELECT count(*) INTO v_unequal FROM ca0683_rc r
     WHERE EXISTS (SELECT politician_id, position FROM ca0683_rows WHERE external_vote_id = r.copy_id
                   EXCEPT SELECT politician_id, position FROM ca0683_rows WHERE external_vote_id = r.kept_id)
        OR EXISTS (SELECT politician_id, position FROM ca0683_rows WHERE external_vote_id = r.kept_id
                   EXCEPT SELECT politician_id, position FROM ca0683_rows WHERE external_vote_id = r.copy_id);
    IF v_unequal > 0 THEN RAISE EXCEPTION 'CA_0683 PRE: % copies differ from their kept roll call', v_unequal; END IF;
  ELSIF v_empty <> 92 THEN
    RAISE EXCEPTION 'CA_0683 PRE: % of 92 copies hold exactly the listed rows, % hold none', v_full, v_empty;
  END IF;
END $$;

DO $$
DECLARE v_n int;
BEGIN
  WITH d AS (
    DELETE FROM essentials.legislative_votes
     WHERE session_id = 'c6b5ea47-de8f-4afc-9fc9-f48d0b7b6c27' AND source = 'legiscan'
       AND external_vote_id IN (SELECT copy_id FROM ca0683_rc)
    RETURNING 1)
  SELECT count(*) INTO v_n FROM d;
  IF v_n NOT IN (0, 2970) THEN RAISE EXCEPTION 'CA_0683: deleted % rows, expected 2970 (or 0 on a re-run)', v_n; END IF;
  RAISE NOTICE 'CA_0683: deleted % rows', v_n;
END $$;

DO $$
DECLARE v_left int; v_kept int;
BEGIN
  SELECT count(*) INTO v_left FROM essentials.legislative_votes
   WHERE session_id = 'c6b5ea47-de8f-4afc-9fc9-f48d0b7b6c27' AND external_vote_id IN (SELECT copy_id FROM ca0683_rc);
  SELECT count(DISTINCT external_vote_id) INTO v_kept FROM essentials.legislative_votes
   WHERE session_id = 'c6b5ea47-de8f-4afc-9fc9-f48d0b7b6c27' AND external_vote_id IN (SELECT kept_id FROM ca0683_rc);
  IF v_left <> 0 THEN RAISE EXCEPTION 'CA_0683 POST: % rows remain on the copies', v_left; END IF;
  IF v_kept <> (SELECT count(DISTINCT kept_id) FROM ca0683_rc) THEN RAISE EXCEPTION 'CA_0683 POST: only % kept roll calls still hold rows', v_kept; END IF;
  RAISE NOTICE 'CA_0683 OK: 92 copies hold no rows; % kept roll calls intact', v_kept;
END $$;

COMMIT;
