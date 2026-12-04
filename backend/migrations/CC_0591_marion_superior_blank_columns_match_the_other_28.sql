-- ═══════════════════════════════════════════════════════════════════════════════════════════════
-- CC_0591 — Marion Superior Court: the 8 offices CC_0589 created spell "blank" differently
-- ═══════════════════════════════════════════════════════════════════════════════════════════════
--
-- `CC_0589` created 8 new offices and listed only the columns it meant to set, so `salary` and
-- `representing_city` took the table default, NULL. The 28 offices it repointed carry `''` in both.
-- One court, 36 seats, two spellings of the same emptiness.
--
-- 🔴 WHY THIS IS WORTH A MIGRATION RATHER THAN A SHRUG. NULL and '' are not equal, are not
-- comparable with `=`, and split under exactly the predicate somebody would reach for first:
-- `WHERE salary IS NOT NULL` returns 28 of this court's 36 offices, and `WHERE salary <> ''`
-- returns 0 — neither number is the truth about the court, and neither looks wrong on its own.
-- The inconsistency is three days old and entirely ours; it costs one UPDATE now and a confusing
-- afternoon later.
--
-- ▶ '' is the loser of the two spellings in the abstract, and it is still the one chosen here: it
--   is what the other 28 rows hold, and what the rest of this government's offices hold. Making 8
--   rows match 28 is a smaller claim than making 36 rows match an opinion. Normalising the column
--   across the database is a separate decision about every government, not one about this court.
--
-- 🔴 PRIOR VALUES (measured on prod 2026-12-04):
--   essentials.offices.salary            NULL on all 8 of the ids below
--   essentials.offices.representing_city NULL on all 8 of the ids below
--   The other 28 Marion Superior offices already hold '' in both and are NOT touched.
--
-- @incumbency-decision: no-effect — this file writes no essentials.office_terms row. It sets two
-- free-text columns on essentials.offices, neither of which any occupancy or incumbency read
-- consults. No term span moves, so no election-day answer can change.
--
-- Author: Chris Cantrell (CC_).  Slot CC_0591 reserved via `steward slot CC`.
-- Follows: CC_0589. Raised by code review of PR #1764.
-- ═══════════════════════════════════════════════════════════════════════════════════════════════

BEGIN;

UPDATE essentials.offices
   SET salary            = COALESCE(salary, ''),
       representing_city = COALESCE(representing_city, '')
 WHERE id IN (
   '0ff1ce00-0589-4000-9000-000000000002',
   '0ff1ce00-0589-4000-9000-000000000003',
   '0ff1ce00-0589-4000-9000-000000000004',
   '0ff1ce00-0589-4000-9000-000000000005',
   '0ff1ce00-0589-4000-9000-000000000006',
   '0ff1ce00-0589-4000-9000-000000000007',
   '0ff1ce00-0589-4000-9000-000000000008',
   '0ff1ce00-0589-4000-9000-000000000009'
 );

DO $$
DECLARE
  v_rows   int;
  v_null   int;
  v_blank  int;
BEGIN
  -- 🔴 Assert over the WHOLE court, not over the 8 rows this file names. Checking only the rows it
  -- wrote would confirm the UPDATE ran, which is not the claim — the claim is that the court no
  -- longer splits under `IS NOT NULL`. Reading the other 28 is what makes it a claim about that.
  SELECT count(*),
         count(*) FILTER (WHERE o.salary IS NULL OR o.representing_city IS NULL),
         count(*) FILTER (WHERE o.salary = '' AND o.representing_city = '')
    INTO v_rows, v_null, v_blank
    FROM essentials.offices o
    JOIN essentials.chambers c    ON c.id = o.chamber_id
    JOIN essentials.governments g ON g.id = c.government_id
   WHERE g.geo_id = '18097' AND c.name = 'Superior Court Judge';

  IF v_rows <> 36 THEN
    RAISE EXCEPTION 'post-verify: expected 36 Marion Superior offices, found %. Something other '
                    'than this file has moved the court.', v_rows;
  END IF;
  IF v_null <> 0 THEN
    RAISE EXCEPTION 'post-verify: % office(s) still hold NULL in salary or representing_city.', v_null;
  END IF;
  IF v_blank <> 36 THEN
    RAISE EXCEPTION 'post-verify: only % of 36 offices hold '''' in both columns.', v_blank;
  END IF;

  RAISE NOTICE 'CC_0591 OK — all 36 Marion Superior offices spell blank the same way.';
END $$;

COMMIT;
