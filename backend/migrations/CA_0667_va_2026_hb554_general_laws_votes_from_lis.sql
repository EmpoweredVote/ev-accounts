-- CA_0667_va_2026_hb554_general_laws_votes_from_lis.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-09 UTC (combined follow-ups run, A5).
-- APPLIED to prod 2026-12-09 ~02:55 UTC (UPDATE=6) under Chris's blanket yes (combined follow-ups run).
--
-- =============================================================================
-- CA_0667: VA 2026 HB 554, House General Laws 2026-02-03 (18-Y 3-N): six stored LegiScan member votes set to LIS's record
-- =============================================================================
-- WHY: bill-history 4x VA follow-ups, item 4 (the 2026 overlap: Open States vs the LegiScan-held 2026 session 2237).
-- Re-run 2026-12-09 (.planning/research/bill-history/followups/va/overlap-2026/check-text.log): 47 disagreements on 7 roll
-- calls. The one exactly paired roll call, HB 554's General Laws report of 2026-02-03 (LegiScan 1622324), was read on LIS
-- (lis.virginia.gov/vote-details/HB554/20261/H11V2611616, in a browser, 2026-12-09): YEAS Krizek, Seibold, Carr, Torian,
-- Price, Simon, Delaney, Cole J.G., McClure, Hernandez, Reaser, Callsen, Guzman, Carroll, Franklin, Fowler, Austin, Wiley (18);
-- NAYS Morefield, Bloxom, McLaughlin (3); NOT VOTING Knight. Open States agrees with LIS; LegiScan has the same tally with
-- six members on the wrong side. legiscan-corrections.tsv now holds the seven member rows (Knight has no stored row: no
-- trusted id), so a later load keeps LIS's values.
--
-- OLD VALUES (session b09a12bf-0deb-488c-a3be-644d32ce0599, external_vote_id legiscan-1622324, position):
--   581e7b2a-c41a-4abc-afa4-97756b37307f James W. Morefield      yea    -> nay
--   1590ff8c-320b-426c-ac1c-e7b4c0270cb4 Robert S. Bloxom, Jr.   yea    -> nay
--   23e9d984-9e97-4e25-bdcd-2489cca949df Ellen H. McLaughlin     absent -> nay
--   2c3e20f1-ecea-4768-aaa7-a3723a68224c Hyland F. Fowler, Jr.   nay    -> yea
--   a40217ff-0b37-4b10-9f30-e9a06ec7592a Terry L. Austin         nay    -> yea
--   0ca5bcde-338c-4e46-ba16-cd6a4cfd472f William D. Wiley        nay    -> yea
-- Rollback: set each row back to its old position above.
--
-- GATES: PRE — each row is that roll call's row with the old position (or already the new one: a re-run). POST — all six
-- hold LIS's value; the roll call still has 21 stored rows.

BEGIN;

CREATE TEMP TABLE ca0667_rows (id uuid PRIMARY KEY, old_pos text, new_pos text) ON COMMIT DROP;
INSERT INTO ca0667_rows VALUES
  ('581e7b2a-c41a-4abc-afa4-97756b37307f', 'yea', 'nay'),
  ('1590ff8c-320b-426c-ac1c-e7b4c0270cb4', 'yea', 'nay'),
  ('23e9d984-9e97-4e25-bdcd-2489cca949df', 'absent', 'nay'),
  ('2c3e20f1-ecea-4768-aaa7-a3723a68224c', 'nay', 'yea'),
  ('a40217ff-0b37-4b10-9f30-e9a06ec7592a', 'nay', 'yea'),
  ('0ca5bcde-338c-4e46-ba16-cd6a4cfd472f', 'nay', 'yea');

DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM ca0667_rows r JOIN essentials.legislative_votes v ON v.id = r.id
   WHERE v.session_id = 'b09a12bf-0deb-488c-a3be-644d32ce0599' AND v.external_vote_id = 'legiscan-1622324'
     AND v.source = 'legiscan' AND v.position IN (r.old_pos, r.new_pos);
  IF v_n <> 6 THEN RAISE EXCEPTION 'CA_0667 PRE: % of 6 rows found with the expected value', v_n; END IF;
END $$;

UPDATE essentials.legislative_votes v SET position = r.new_pos FROM ca0667_rows r WHERE v.id = r.id AND v.position = r.old_pos;

DO $$
DECLARE v_n int; v_all int;
BEGIN
  SELECT count(*) INTO v_n FROM ca0667_rows r JOIN essentials.legislative_votes v ON v.id = r.id WHERE v.position = r.new_pos;
  SELECT count(*) INTO v_all FROM essentials.legislative_votes WHERE session_id = 'b09a12bf-0deb-488c-a3be-644d32ce0599' AND external_vote_id = 'legiscan-1622324';
  IF v_n <> 6 OR v_all <> 21 THEN RAISE EXCEPTION 'CA_0667 POST: % of 6 corrected, % rows on the roll call (expected 21)', v_n, v_all; END IF;
  RAISE NOTICE 'CA_0667 OK: HB 554 General Laws 2026-02-03 matches LIS';
END $$;

COMMIT;
