-- CA_0597_hi_2025_awa_committee_votes_from_record.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08.
--
-- =============================================================================
-- CA_0597: HI 2025 (LegiScan session 2175) — Sen. Brenton Awa's vote on three Senate committee roll calls,
--          corrected from the Legislature's record
-- =============================================================================
-- WHY: bill-history task 51 (follow-up of task 46, task 41 H7). LegiScan's 2025 listing (session 2175) gives
-- Sen. Brenton Awa (politician f5a2c01d-7cd4-4c03-ae45-33bdc2af8bf8) "yea" or "absent" on three committee
-- roll calls where the Legislature's record says he voted NO. Open States' 2025 copy (nay on all three) and
-- LegiScan's own 2026 copy of SB263 and SB416 (session 2245, nay, totals 4-1) agree with the record. Task 45's
-- merge held these roll calls back (totals differ), so 2175 still holds LegiScan's wrong values.
--
-- EVIDENCE (archive.org copies; capitol.hawaii.gov refuses scripts; saved with sha256 in
-- .planning/research/bill-history/61/evidence/):
--   SB263 2025-01-28 JDC — measure status page, "The votes in JDC were as follows: 4 Aye(s): Senator(s) Rhoads,
--     Gabbard, Chang, San Buenaventura; Aye(s) with reservations: none ; 1 No(es): Senator(s) Awa; and 0 Excused".
--     web.archive.org/web/20250704150827/https://www.capitol.hawaii.gov/session/measure_indiv.aspx?billtype=SB&billnumber=263&year=2025
--     (sha256 43bcab16…), the same text on the 2026 page (web/20260107160338, sha256 02543f32…).
--   SB416 2025-02-10 CPN — Stand. Com. Rep. 509 (SB416_sd1_sscr509_.pdf, web/20260107093017, sha256 1651e7a1…), page 3 "Record of Votes", rendered and read: KEOHOKALOLE Aye, FUKUNAGA Aye,
--     MCKELVEY Aye, RICHARDS Aye (WR), AWA Nay; TOTAL 3 / 1 / 1; Pass, with amendments; Adopted.
--   HB235 2025-04-01 JDC — measure status page (web/20250725221924, sha256 ee30c79e…): "The votes in JDC were as
--     follows: 4 Aye(s): Senator(s) Rhoads, Gabbard, Chang, San Buenaventura; ... 1 No(es): Senator(s) Awa".
--
-- OLD VALUES (read 2026-12-08 from production; every row source = 'legiscan', result 'passed'):
--   legiscan-1475663 SB263 2025-01-28 "Senate Judiciary: Passed, With Amendments"  yea_count 5, nay_count 0
--     09a09a07-d00f-4a7d-8b1b-f71425744bf2 Brenton Awa            position yea
--     2f80c7f5-442b-4656-b14f-b9002bc7efc7 Joy A. San Buenaventura position yea
--     3204602b-6001-4f2b-8921-ea520485dfc0 Karl Rhoads            position yea
--     4d49448c-ee81-4caf-8ed7-4d8fd04ad77e Mike Gabbard           position yea
--     58478e80-55d6-4ed1-af94-3336bc9f2964 Stanley Chang          position yea
--   legiscan-1485267 SB416 2025-02-10 "Senate Commerce and Consumer Protection: Passed, With Amendments"
--     yea_count 4, nay_count 0
--     741567cd-0798-4e0e-ad9d-aadd0e0cdeb1 Brenton Awa            position absent
--     e4d60f11-6b00-48f1-a185-f3a73a9012c6 Angus L.K. McKelvey    position yea
--     6d85f654-94c1-4882-9cd9-d4e85747d349 Carol Fukunaga         position yea
--     adac7a78-f0cb-41ad-98f7-ca9d9abd5251 Herbert M. Richards III position yea
--     fe0dceb6-00c6-4a59-b067-9442a8988efc Jarrett Keohokalole    position yea
--   legiscan-1532960 HB235 2025-04-01 "Senate Judiciary: Passed, Unamended"  yea_count 4, nay_count 0
--     bd13f923-fd37-4f6d-8612-604319d203a9 Brenton Awa            position absent
--     f5a54299-5724-4926-a179-37f139aaa36c Joy A. San Buenaventura position yea
--     abece84b-bf77-4e60-a129-68eb3fbf10f1 Karl Rhoads            position yea
--     eeb5fc6f-766f-4fca-a825-fb399ad2c1fb Mike Gabbard           position yea
--     4682c176-49f1-491e-9a85-6977c3cb7acf Stanley Chang          position yea
--
-- WHAT THIS DOES (15 rows, by primary key): Awa's three rows -> position 'nay'; the roll calls' totals on every
-- member row -> yea_count 4, nay_count 1 (the record's 4-1; SB416's 4 counts the Aye (WR)). Nothing else changes:
-- other members' positions already match the record. Idempotent: a re-run updates the same rows to the same
-- values and the gate passes.
--
-- AFTER THIS: 2245's two 2025-dated copies (legiscan-1612384 SB263, legiscan-1611982 SB416; 10 member votes) are
-- repeats under the task 46 rule (same member, same position, same bill, date, chamber and totals), and are deleted
-- by scripts/bill-history/legiscan-carry-over-cleanup.ts with a rollback file (not by this migration). The weekly
-- LegiScan job never rewrites 2175 (the crosswalk hands it to Open States), and its carry-over filter now leaves the
-- 2026 copies out.
--
-- GATE: after — the 15 rows exist, all in session 2175, with the new values; Awa's three rows are 'nay'; each roll
-- call holds exactly 5 rows with totals 4/1.

BEGIN;

UPDATE essentials.legislative_votes
   SET position = 'nay'
 WHERE id IN ('09a09a07-d00f-4a7d-8b1b-f71425744bf2',
              '741567cd-0798-4e0e-ad9d-aadd0e0cdeb1',
              'bd13f923-fd37-4f6d-8612-604319d203a9')
   AND politician_id = 'f5a2c01d-7cd4-4c03-ae45-33bdc2af8bf8'
   AND session_id = '540d7a14-8536-44a9-9b31-46648247330b';

UPDATE essentials.legislative_votes
   SET yea_count = 4, nay_count = 1
 WHERE session_id = '540d7a14-8536-44a9-9b31-46648247330b'
   AND external_vote_id IN ('legiscan-1475663', 'legiscan-1485267', 'legiscan-1532960')
   AND id IN ('09a09a07-d00f-4a7d-8b1b-f71425744bf2', '2f80c7f5-442b-4656-b14f-b9002bc7efc7',
              '3204602b-6001-4f2b-8921-ea520485dfc0', '4d49448c-ee81-4caf-8ed7-4d8fd04ad77e',
              '58478e80-55d6-4ed1-af94-3336bc9f2964',
              '741567cd-0798-4e0e-ad9d-aadd0e0cdeb1', 'e4d60f11-6b00-48f1-a185-f3a73a9012c6',
              '6d85f654-94c1-4882-9cd9-d4e85747d349', 'adac7a78-f0cb-41ad-98f7-ca9d9abd5251',
              'fe0dceb6-00c6-4a59-b067-9442a8988efc',
              'bd13f923-fd37-4f6d-8612-604319d203a9', 'f5a54299-5724-4926-a179-37f139aaa36c',
              'abece84b-bf77-4e60-a129-68eb3fbf10f1', 'eeb5fc6f-766f-4fca-a825-fb399ad2c1fb',
              '4682c176-49f1-491e-9a85-6977c3cb7acf');

DO $$
DECLARE
  v_rows     int;
  v_awa_nay  int;
  v_per_rc   int;
  v_bad      int;
BEGIN
  SELECT count(*) INTO v_rows
    FROM essentials.legislative_votes
   WHERE session_id = '540d7a14-8536-44a9-9b31-46648247330b'
     AND external_vote_id IN ('legiscan-1475663', 'legiscan-1485267', 'legiscan-1532960');
  IF v_rows <> 15 THEN
    RAISE EXCEPTION 'CA_0597 gate: expected 15 member rows on the three roll calls, found %', v_rows;
  END IF;

  SELECT count(*) INTO v_awa_nay
    FROM essentials.legislative_votes
   WHERE session_id = '540d7a14-8536-44a9-9b31-46648247330b'
     AND external_vote_id IN ('legiscan-1475663', 'legiscan-1485267', 'legiscan-1532960')
     AND politician_id = 'f5a2c01d-7cd4-4c03-ae45-33bdc2af8bf8'
     AND position = 'nay';
  IF v_awa_nay <> 3 THEN
    RAISE EXCEPTION 'CA_0597 gate: expected Awa nay on 3 roll calls, found %', v_awa_nay;
  END IF;

  SELECT count(*) INTO v_bad
    FROM essentials.legislative_votes
   WHERE session_id = '540d7a14-8536-44a9-9b31-46648247330b'
     AND external_vote_id IN ('legiscan-1475663', 'legiscan-1485267', 'legiscan-1532960')
     AND (yea_count <> 4 OR nay_count <> 1
          OR (politician_id <> 'f5a2c01d-7cd4-4c03-ae45-33bdc2af8bf8' AND position <> 'yea'));
  IF v_bad <> 0 THEN
    RAISE EXCEPTION 'CA_0597 gate: % rows on the three roll calls do not hold totals 4/1 (or another member is not yea)', v_bad;
  END IF;

  SELECT max(n) INTO v_per_rc FROM (
    SELECT count(*) AS n FROM essentials.legislative_votes
     WHERE session_id = '540d7a14-8536-44a9-9b31-46648247330b'
       AND external_vote_id IN ('legiscan-1475663', 'legiscan-1485267', 'legiscan-1532960')
     GROUP BY external_vote_id HAVING count(*) <> 5) x;
  IF v_per_rc IS NOT NULL THEN
    RAISE EXCEPTION 'CA_0597 gate: a roll call does not hold exactly 5 member rows (one holds %)', v_per_rc;
  END IF;

  RAISE NOTICE 'CA_0597 gate passed: 15 rows, Awa nay on 3, totals 4/1';
END $$;

COMMIT;
