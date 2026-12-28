-- CC_0629 — U.S. House, Colorado 4th District: clear `is_vacant` on 2027-01-03, the day Eileen Laubacher takes the seat.
--
-- 🔴🔴 DATED ACT. DO NOT APPLY BEFORE 2027-01-03 UTC (4pm Pacific on 2027-01-02). P1 and P3 each refuse.
-- 🔴 NEEDED ONLY IF CC_0628 WAS APPLIED (P2). APPLY BEFORE CC_0455: its V5 requires zero offices repo-wide to read
--    held-and-vacant, and this seat reads exactly that from the date until this file runs. Same job as CC_0621 for CA-34;
--    the two may run in either order.
--
-- WHY NOT EARLY: CO-04 has one office. Unflagged with nobody seated, its district reads DEAD_GEOGRAPHY.
-- ▶ BEFORE APPLYING, read CO04 in clerk.house.gov/xml/lists/MemberData.xml. If the Clerk does not list Laubacher, stop: the
--   term needs correcting, not the flag. No gate can see this.
--
-- OLD VALUES (as CC_0628 writes them): office 98856d15-22d1-4014-a1f5-70dcefbfcdf4 is_vacant true, vacant_since 2026-12-21.
-- ROLLBACK: put those back.
--
-- @incumbency-decision: no-effect — writes only offices.is_vacant and offices.vacant_since; no office_terms row changes
-- @profile-decision: no-newcomer — seats nobody; CC_0453 did

BEGIN;

CREATE TEMP TABLE cc0629_seat ON COMMIT DROP AS
SELECT '98856d15-22d1-4014-a1f5-70dcefbfcdf4'::uuid AS office_id,
       '0da5195a-5289-4d51-96d1-7c47fb5ec3ee'::uuid AS term_id,
       '09a94867-ea68-4a53-89cb-c89485119a9c'::uuid AS politician_id;

CREATE TEMP TABLE cc0629_before ON COMMIT DROP AS
SELECT (SELECT count(*) FROM essentials.offices WHERE is_vacant) AS flagged;

DO $cc0629p$
DECLARE n bigint;
BEGIN
  -- P1 — the date.
  IF CURRENT_DATE < DATE '2027-01-03' THEN
    RAISE EXCEPTION 'CC_0629 P1: today is %. CO-04 is empty until 2027-01-03; clearing the flag now makes its district DEAD_GEOGRAPHY.', CURRENT_DATE;
  END IF;

  -- P2 — the flag is the one CC_0628 set. Refuses if CC_0628 never ran, and refuses a second run.
  SELECT count(*) INTO n FROM cc0629_seat s
    JOIN essentials.offices o ON o.id = s.office_id AND o.is_vacant AND (o.vacant_since AT TIME ZONE 'UTC')::date = DATE '2026-12-21'
    JOIN essentials.districts d ON d.id = o.district_id AND d.district_type = 'NATIONAL_LOWER' AND d.geo_id = '0804';
  IF n <> 1 THEN RAISE EXCEPTION 'CC_0629 P2: CO-04 is not flagged vacant since 2026-12-21. CC_0628 not applied, or this file already ran.'; END IF;

  -- P3 — 🔴 the safety property: Laubacher holds the seat today under the pinned term.
  SELECT count(*) INTO n FROM cc0629_seat s
    JOIN essentials.office_terms t ON t.id = s.term_id AND t.office_id = s.office_id AND t.politician_id = s.politician_id
    JOIN essentials.politicians p ON p.id = t.politician_id AND p.full_name = 'Eileen Laubacher' AND p.is_active
    JOIN essentials.office_current_holder h ON h.office_id = s.office_id AND h.politician_id = s.politician_id;
  IF n <> 1 THEN RAISE EXCEPTION 'CC_0629 P3: Eileen Laubacher does not hold CO-04 today. Do NOT clear the flag on an empty seat.'; END IF;
END
$cc0629p$;

UPDATE essentials.offices o SET is_vacant = false, vacant_since = NULL FROM cc0629_seat s WHERE o.id = s.office_id;

DO $cc0629v$
DECLARE n bigint; b record;
BEGIN
  SELECT * INTO b FROM cc0629_before;

  -- V1 — held and unflagged, and exactly one flag fell repo-wide.
  SELECT count(*) INTO n FROM cc0629_seat s
    JOIN essentials.offices o ON o.id = s.office_id AND NOT o.is_vacant AND o.vacant_since IS NULL;
  IF n <> 1 THEN RAISE EXCEPTION 'CC_0629 V1: the office is still flagged, or still carries vacant_since'; END IF;
  SELECT count(*) INTO n FROM essentials.offices WHERE is_vacant;
  IF n <> b.flagged - 1 THEN RAISE EXCEPTION 'CC_0629 V1: flagged offices went % -> %, expected a fall of 1', b.flagged, n; END IF;

  RAISE NOTICE 'CC_0629 OK: CO-04 unflagged, held by Eileen Laubacher';
END
$cc0629v$;

COMMIT;
