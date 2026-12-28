-- CA_0768 — California Assembly 32: record David Couch's take-office date as an estimate, 2027-01-04. Approved by Chris Andrews.
--
-- CC_0477 dated this seat 2026-12-07 by statute. Couch did not take the oath that day, assembly.ca.gov lists the seat as vacant
-- (read 2026-12-22), and CA_0765 removed his term. The transition tracker still read the old date from this row.
-- 'estimated' may not seat anybody: the seating files refuse it. The migration that seats him sets the real date.
-- SOURCE: KGET, "Kern County lawmakers sworn in at Sacramento ceremony — except Assemblymember-elect David Couch".
--
-- OVERWRITES essentials.office_swearing_in (f9f7497e-6ed9-4326-9391-5dc6eda76af7, 2026-11-03), prior values read 2026-12-22:
--   swearing_in_date 2026-12-07; basis statute; rule_id ca-const-art4-s2a3-first-monday-december; authority, source and notes
--   as written by CC_0477 for every California legislative seat.
-- ROLLBACK: copy those columns from any other Assembly seat's row for the same election.

BEGIN;

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM essentials.office_swearing_in s JOIN essentials.offices o ON o.id = s.office_id AND o.is_vacant
   WHERE s.office_id = 'f9f7497e-6ed9-4326-9391-5dc6eda76af7' AND s.election_date = DATE '2026-11-03' AND s.swearing_in_date = DATE '2026-12-07'
     AND s.basis = 'statute' AND s.rule_id = 'ca-const-art4-s2a3-first-monday-december';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0768 P1: the Assembly 32 date is not as the header records'; END IF;
  UPDATE essentials.office_swearing_in SET swearing_in_date = DATE '2027-01-04', basis = 'estimated', rule_id = NULL,
     authority = 'No official date. The member-elect did not take the oath on 2026-12-07 and has said it may be 2027-01-04, the first day of the session.',
     source = 'KGET, December 2026, www.kget.com/news/politics/kern-county-lawmakers-sworn-in-at-sacramento-ceremony-except-assemblymember-elect-david-couch/; assembly.ca.gov/assemblymembers lists the seat as vacant, read 2026-12-22',
     notes = 'Written by CA_0768. Replace with the day of the oath when assembly.ca.gov lists David Couch.', updated_at = now()
   WHERE office_id = 'f9f7497e-6ed9-4326-9391-5dc6eda76af7' AND election_date = DATE '2026-11-03';
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0768 V1: % rows changed, expected 1', n; END IF;
  SELECT count(*) INTO n FROM essentials.office_swearing_in WHERE office_id = 'f9f7497e-6ed9-4326-9391-5dc6eda76af7' AND swearing_in_date = DATE '2027-01-04' AND basis = 'estimated';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0768 V2: the estimate did not read back'; END IF;
  RAISE NOTICE 'CA_0768: Assembly 32 date is now an estimate, 2027-01-04';
END $$;

COMMIT;
