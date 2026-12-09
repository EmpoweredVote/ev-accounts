-- CA_0671_id_2025_h230_green_vote_from_bill_page.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08 (combined bill-history
-- follow-ups run, 4.x ID follow-ups item 6, worker B6).
--
-- =============================================================================
-- CA_0671: ID 2025 (LegiScan session 2168) — H 230 House third reading 2025-02-24: Brooke Green's vote and the tally
-- =============================================================================
-- WHY: the overlap gate (4-id/overlap-2025) found 1 disagreement in ID 2025: H 230, House, 2025-02-24, Rep. Brooke Green,
-- Open States "nay", LegiScan "yea" (the pair was "totals differ": Open States 54-11, LegiScan 55-10).
-- PROOF: https://legislature.idaho.gov/sessioninfo/2025/legislation/H0230/ (fetched 2026-12-08, sha256 in
-- .planning/research/bill-history/followups/id/pages/INDEX.txt): "02/24 Read Third Time in Full – PASSED - 54-11-5", AYES 54
-- names, NAYS 11 names "Achilles, Berch, Church, Egbert, Galaviz, Gannon, Green, Manwaring, Mathias, Nelsen, Rubel", Absent 5.
-- Compared on the 60 stored rows whose surname is one member's (the two Cranes and two Tanners, printed with district, not
-- compared): only Green differs, and her yea is LegiScan's extra yea (55-10 against 54-11). Control: one stored vote flipped
-- in the reader (followups/id/bin/h230check.py) shows as a second difference.
--
-- OLD VALUES (read 2026-12-08 from production; source 'legiscan', session 42766722-abc9-4618-9617-907874f3deb0,
-- external_vote_id legiscan-1498007, 65 rows):
--   8457de24-81b4-4501-ad0c-bf298089fdbc Brooke Green position yea -> nay
--   all 65 rows: yea_count 55 -> 54, nay_count 10 -> 11
--
-- ⚠ ID 2025 is a weekly-job LegiScan session: its importer refreshes a roll call when the bill's LegiScan record changes and
-- does not read legiscan-corrections.tsv. If LegiScan still carries these values, a refresh of H 230 writes them back:
-- re-apply this file after one (idempotent). The same correction is in backend/data/bill-history/legiscan-corrections.tsv
-- (one `member` row and one `tally` row) for any disk load or supplement of 2168.
--
-- GATE: PRE — exactly 65 rows on legiscan-1498007 in the session; Green's row is the named id; either every value is the
--   recorded old one or every value the new one. POST — Green nay, all 65 rows 54-11.
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0671_id_2025_h230_green_vote_from_bill_page.sql
-- =============================================================================

BEGIN;

DO $$
DECLARE v_n int; v_old int; v_new int; v_pos text;
BEGIN
  SELECT count(*), count(*) FILTER (WHERE yea_count = 55 AND nay_count = 10), count(*) FILTER (WHERE yea_count = 54 AND nay_count = 11)
    INTO v_n, v_old, v_new
    FROM essentials.legislative_votes
   WHERE session_id = '42766722-abc9-4618-9617-907874f3deb0' AND external_vote_id = 'legiscan-1498007' AND source = 'legiscan';
  IF v_n <> 65 THEN RAISE EXCEPTION 'CA_0671 PRE: % rows on legiscan-1498007, expected 65', v_n; END IF;
  SELECT v.position INTO v_pos FROM essentials.legislative_votes v
   WHERE v.id = '8457de24-81b4-4501-ad0c-bf298089fdbc' AND v.session_id = '42766722-abc9-4618-9617-907874f3deb0'
     AND v.external_vote_id = 'legiscan-1498007' AND v.politician_id = 'f8ef8528-2993-4d03-8bca-5b0ad754f649';
  IF v_pos IS NULL THEN RAISE EXCEPTION 'CA_0671 PRE: Green''s row 8457de24 is not on legiscan-1498007'; END IF;
  IF NOT ((v_old = 65 AND v_pos = 'yea') OR (v_new = 65 AND v_pos = 'nay')) THEN
    RAISE EXCEPTION 'CA_0671 PRE: % rows hold the old tally, % the new one; Green holds %', v_old, v_new, v_pos;
  END IF;
END $$;

UPDATE essentials.legislative_votes SET position = 'nay'
 WHERE id = '8457de24-81b4-4501-ad0c-bf298089fdbc' AND position = 'yea';

UPDATE essentials.legislative_votes SET yea_count = 54, nay_count = 11
 WHERE session_id = '42766722-abc9-4618-9617-907874f3deb0' AND external_vote_id = 'legiscan-1498007' AND source = 'legiscan'
   AND yea_count = 55 AND nay_count = 10;

DO $$
DECLARE v_n int; v_pos text;
BEGIN
  SELECT count(*) INTO v_n FROM essentials.legislative_votes
   WHERE session_id = '42766722-abc9-4618-9617-907874f3deb0' AND external_vote_id = 'legiscan-1498007' AND source = 'legiscan'
     AND yea_count = 54 AND nay_count = 11;
  SELECT position INTO v_pos FROM essentials.legislative_votes WHERE id = '8457de24-81b4-4501-ad0c-bf298089fdbc';
  IF v_n <> 65 OR v_pos <> 'nay' THEN RAISE EXCEPTION 'CA_0671 POST: % of 65 rows 54-11; Green %', v_n, v_pos; END IF;
  RAISE NOTICE 'CA_0671 OK: H 230 2025-02-24 House set to the bill page (Green nay, 54-11)';
END $$;

COMMIT;
