-- CC_0202 — RETIRED 2026-12-28. NEVER APPLIED, AND NOT TO BE APPLIED. It refuses on every date.
--
-- This was the second half of the Draper → Valbuena handover (LA County Superior Court, Office 2):
-- it would have flipped two cached columns on 2027-01-05. It is no longer needed, and its SQL can
-- no longer run.
--
--     politicians.is_incumbent   DROPPED by CA_0378. Any statement naming it now errors. Reads
--                                derive incumbency from the dated terms (src/lib/incumbency.ts),
--                                so the reason this file existed — Valbuena hidden from address
--                                search while holding the seat — cannot happen any more.
--
--     politicians.office_id      Still there, deprecated, and not used to decide who holds a seat.
--                                It keeps pointing at this office for Draper and stays NULL for
--                                Valbuena, as it does after any handover written as dated terms.
--
-- THE HANDOVER ITSELF IS CC_0201, applied 2026-10-08, and it needs nothing on the day. Read from
-- production 2026-12-28, office 83969e0c-c530-4649-bf82-68e25eca0c85:
--
--     Robert S. Draper   term_end   2027-01-04   is_active true
--     Tal K. Valbuena    term_start 2027-01-05   is_active true   offices.is_vacant false
--
-- The file stays because its slot is taken and other files refer to it by number. The original SQL
-- is in git history, before the commit that added this header.
--
-- Rollback: none needed. This file writes nothing.

BEGIN;

DO $$
BEGIN
  RAISE EXCEPTION 'CC_0202 is retired and must not be applied: politicians.is_incumbent was dropped '
                  'by CA_0378, and the Draper to Valbuena handover is already dated in office_terms '
                  '(CC_0201).';
END $$;

COMMIT;
