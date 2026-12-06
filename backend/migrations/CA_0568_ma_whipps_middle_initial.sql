-- CA_0568_ma_whipps_middle_initial.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-06.
-- APPLIED to prod 2026-12-06 on Chris's yes (apply-migration-file.mjs; UPDATE=1). Guard watched failing first (a copy
-- naming the 3rd Franklin seat failed PRE with 0 rows).
--
-- =============================================================================
-- CA_0568: Massachusetts Rep. Susannah Whipps — middle initial L -> M
-- =============================================================================
-- WHY: found during bill-history task 34 (MA 190th LegiScan ids, 2026-12-06). We show "Susannah L. Whipps" (politician
-- 9081c52c-92ea-4a75-84b1-96305fafd333, 2nd Franklin District). The "L." came from the hand-written seed list
-- (generate_ma_house.ps1 -> migration 152) and has no source; it is likely her former married surname ("Whipps Lee",
-- which LegiScan still prints), not a middle name.
--
-- EVIDENCE (read 2026-12-06):
--   * The legislature's own API: https://malegislature.gov/api/GeneralCourts/194/LegislativeMembers/SLG1 ->
--     "Name": "Susannah M. Whipps", Branch House, District "2nd Franklin", Party Unenrolled. The 190th court record
--     (/GeneralCourts/190/LegislativeMembers/SLG1) prints the same "Susannah M. Whipps". SLG1 is the member code our
--     row already cites in politicians.urls.
--   * Second, independent source: BallotReady's page for her is https://www.ballotready.org/people/susannah-m-whipps.
--   * Open States (data.openstates.org/people/current/ma.csv) prints "Susannah Whipps", no middle initial. No source
--     found prints "L.".
--
-- OLD VALUE (overwritten): politicians.full_name = 'Susannah L. Whipps'. first_name 'Susannah', last_name 'Whipps',
--   middle_initial NULL and full_name_manual_override false are unchanged (middle_initial is left NULL, as for nearly
--   every MA member; the initial lives in full_name). Rollback: set full_name back to 'Susannah L. Whipps'.
--
-- WHAT THIS DOES: one UPDATE of one row's full_name. Idempotent: on a re-run the row already reads 'Susannah M. Whipps'
--   and the guard accepts that, writing nothing. Creates no table or view; touches no grants.

BEGIN;

DO $$
DECLARE n int;
BEGIN
  -- PRE: the row is the one the header describes, holding the 2nd Franklin seat, with the old or the new name.
  SELECT count(*) INTO n
    FROM essentials.politicians p
    JOIN essentials.office_current_holder och ON och.politician_id = p.id
    JOIN essentials.offices o ON o.id = och.office_id
   WHERE p.id = '9081c52c-92ea-4a75-84b1-96305fafd333'
     AND p.full_name IN ('Susannah L. Whipps', 'Susannah M. Whipps')
     AND p.first_name = 'Susannah' AND p.last_name = 'Whipps' AND p.middle_initial IS NULL
     AND NOT p.full_name_manual_override
     AND o.title = 'Representative, 2nd Franklin District' AND upper(o.representing_state) = 'MA';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0568 PRE: politician 9081c52c is not the Susannah Whipps row (2nd Franklin) the header records (% rows)', n; END IF;
END $$;

UPDATE essentials.politicians
   SET full_name = 'Susannah M. Whipps'
 WHERE id = '9081c52c-92ea-4a75-84b1-96305fafd333'
   AND full_name = 'Susannah L. Whipps';

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM essentials.politicians
   WHERE id = '9081c52c-92ea-4a75-84b1-96305fafd333' AND full_name = 'Susannah M. Whipps'
     AND first_name = 'Susannah' AND last_name = 'Whipps';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0568 POST: full_name is not Susannah M. Whipps'; END IF;
  RAISE NOTICE 'CA_0568 OK: Susannah Whipps full_name reads Susannah M. Whipps';
END $$;

COMMIT;
