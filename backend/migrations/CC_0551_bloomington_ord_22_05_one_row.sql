-- CC_0551_bloomington_ord_22_05_one_row.sql
-- CC_0551: Bloomington (place:1805860) Ord 22-05 has two bill rows with the same number. Keep one.
--
-- WHY. The city's 2022 legislation feed lists Ord 22-05 twice:
--   feed 6135  number "22-05 (Failed)"  status Failed   one action: 2022-04-06, fail, 4-5
--   feed 6170  number "22-05"           status Adopted  one action: Final 2022-06-01, pass, 9-0
-- Same title (To Vacate Public Parcels - Re: Two 16.5-Foot Wide Alley Segments ... Redevelopment Commission,
-- Petitioner) and same synopsis. It is one ordinance that failed and was brought back under its own number. The
-- council's minutes call both votes "Ord 22-05", and both confirmed Final passage roll calls already sit on the 6170
-- row (2022-04-06 failed 4-5; 2022-06-01 passed 9-0), with 9 member votes each.
-- Until PR #1639 the 6135 row was stored as "Ord 22-05 (Failed)". #1639 strips a printed status from feed numbers,
-- so both rows became "Ord 22-05" and findBill (backend/src/lib/localRecord/write.ts) answers 'ambiguous' for it:
-- any later roll call or sponsor on Ord 22-05 would be held as an exception instead of written.
-- writeFeed now writes one row per item number (groupFeedByNumber, same PR as this file): the entry acted on last
-- (6170) is kept, so a re-run never makes the 6135 row again. This file removes the row already made.
--
-- WHAT. Delete the onboard-6135 row. Read-only check 2026-11-28: nothing points at it (legislative_roll_calls 0,
-- legislative_sponsorships 0; those are the only two tables with a foreign key to legislative_bills). The delete is
-- guarded on those same facts, so it deletes nothing if any of them has changed.
-- Checked across every feed year 2016-2026 (fetched 2026-11-28): this is the only number the city lists twice.

BEGIN;

DELETE FROM essentials.legislative_bills b
WHERE b.jurisdiction = 'place:1805860'
  AND b.source = 'onboard'
  AND b.external_id = 'onboard-6135'
  AND b.number = 'Ord 22-05'
  AND b.raw_status = 'Failed'
  AND EXISTS (SELECT 1 FROM essentials.legislative_bills k
              WHERE k.jurisdiction = 'place:1805860' AND k.external_id = 'onboard-6170' AND k.number = 'Ord 22-05')
  AND NOT EXISTS (SELECT 1 FROM essentials.legislative_roll_calls r WHERE r.bill_id = b.id)
  AND NOT EXISTS (SELECT 1 FROM essentials.legislative_sponsorships s WHERE s.bill_id = b.id);

-- Post-verify: exactly one onboard row is numbered Ord 22-05, and it is 6170 with both Final passage roll calls.
DO $$
DECLARE n int; rc int;
BEGIN
  SELECT count(*) INTO n FROM essentials.legislative_bills
   WHERE jurisdiction = 'place:1805860' AND source = 'onboard' AND number = 'Ord 22-05';
  IF n <> 1 THEN RAISE EXCEPTION 'CC_0551: expected 1 Ord 22-05 row, found %', n; END IF;
  SELECT count(*) INTO rc FROM essentials.legislative_roll_calls r
    JOIN essentials.legislative_bills b ON b.id = r.bill_id
   WHERE b.jurisdiction = 'place:1805860' AND b.external_id = 'onboard-6170' AND r.question = 'Final passage'
     AND r.state = 'confirmed';
  IF rc <> 2 THEN RAISE EXCEPTION 'CC_0551: expected 2 confirmed Final passage roll calls on onboard-6170, found %', rc; END IF;
END $$;

COMMIT;
