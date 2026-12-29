BEGIN;

-- =============================================================================
-- CA_0845: Emily Levasseur stays in Lewiston School Committee Ward 7 after 2026-12-31
-- =============================================================================
-- Created 2026-12-29 with Chris Andrews. Steward slot CA_0845 (CA_ = Chris Andrews).
-- Why: she was appointed to finish a term that ends 2026-12-31 and we stored that end. She won the seat on 2026-11-03
--   (1,641 votes, the only name in the official results), so her service goes on. With the end date she would vanish on 2027-01-01.
-- Source: Lewiston City Clerk, official results of November 3, 2026, lewistonmaine.gov/DocumentCenter/View/19742.
-- OLD VALUE: office_terms 3d6e670d-bb59-4f26-9330-5239242f56f8 term_end 2026-12-31. ROLLBACK: set it back and cut the source at ' | CA_0845'.
-- @incumbency-decision: no-effect — she has no race_candidates row at all (asserted below), and the row covers every past election day it covered before
-- @profile-decision: no-newcomer — the same person keeps the seat
-- =============================================================================

UPDATE essentials.office_terms
   SET term_end = NULL, source = source || ' | CA_0845: term_end was 2026-12-31; re-elected 2026-11-03, lewistonmaine.gov/DocumentCenter/View/19742'
 WHERE id = '3d6e670d-bb59-4f26-9330-5239242f56f8' AND term_end = DATE '2026-12-31';

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM essentials.office_holders_as_of('2027-01-13') h JOIN essentials.politicians p ON p.id = h.politician_id
   WHERE h.office_id = '5a64e180-1934-4a3e-b06c-402809209720' AND p.full_name = 'Emily Levasseur';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0845: Levasseur does not hold Ward 7 on 2027-01-13'; END IF;
  SELECT count(*) INTO n FROM essentials.race_candidates WHERE politician_id = '0ce4e127-3837-4da8-a2da-a495472ff0d4';
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0845: she has % race rows; check is_incumbent', n; END IF;
END $$;

COMMIT;
