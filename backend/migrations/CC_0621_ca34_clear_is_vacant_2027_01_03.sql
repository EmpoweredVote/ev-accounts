-- CC_0621 — U.S. House, California 34th District: clear `is_vacant` on 2027-01-03, the day the winner takes the seat.
--
-- 🔴🔴 DATED ACT. DO NOT APPLY BEFORE 2027-01-03. P1 and P4 each refuse, for different reasons.
--    The database clock is UTC, so 2027-01-03 begins at 4pm Pacific on 2027-01-02.
--
-- 🔴🔴 APPLY THIS FILE BEFORE CC_0455 (TX-23 / FL-20, due the same day). CC_0455 was written on 2026-11-18, before
--    this seat fell vacant, and its V5 requires ZERO offices repo-wide to read held-and-vacant. From 2027-01-03 this
--    seat reads exactly that until this file runs, so CC_0455 applied first ABORTS on V5. Nothing is written when it
--    does; apply this file and run it again. This file has no such repo-wide check, so it does not need CC_0455 first.
--
-- ─── WHY ────────────────────────────────────────────────────────────────────────────────────────────────────────
--   CC_0453 seated Angela Gonzales-Torres from 2027-01-03 (20th Amendment § 1). CA_0608 then vacated the seat from
--   2026-12-03, after Rep. Jimmy Gomez resigned, and named this clear as a follow-up that no file carried.
--   A term begins by itself when its date arrives; `is_vacant` is a stored flag and does not. Unless this runs, the
--   seat reads HELD AND VACANT at once: the `is_vacant` trap in backend/migrations/CLAUDE.md.
--
-- ─── WHY NOT EARLY ──────────────────────────────────────────────────────────────────────────────────────────────
--   This is the only office in its district. With the flag cleared and nobody seated, the district reads
--   offices > 0, active_holders = 0, vacant_offices = 0: DEAD_GEOGRAPHY in scripts/check-address-reachability.mjs.
--   That gate runs after merge only, so it would fail the next person's pull request.
--
-- ─── BEFORE APPLYING ────────────────────────────────────────────────────────────────────────────────────────────
--   ▶ Read the House Clerk's own list for CA-34 (clerk.house.gov/xml/lists/MemberData.xml). An election result is
--   not a fact about who holds the seat. If the Clerk does not list Gonzales-Torres, stop: the term needs correcting,
--   not the flag. No gate below can see this.
--
-- ─── WHAT THIS FILE OVERWRITES (read from production 2026-12-28) ────────────────────────────────────────────────
--   office 4e1ab309-a5d2-4c98-9a0d-11034f4896b2:  is_vacant true,  vacant_since 2026-12-03
--   Both change (false / NULL), as docs/agent-rules/occupancy.md prescribes; the API publishes `vacant_since`, and a
--   held seat has none. The vacancy itself stays on record: Gomez's term ends 2026-12-02, 'resigned'.
--   ROLLBACK: set is_vacant = true, vacant_since = '2026-12-03' on that office.
--
-- A second run is refused by P3, by design. The unflagged drift baseline cannot move: the office has term rows, so it
-- is not in essentials.offices_missing_terms.
--
-- @incumbency-decision: no-effect — writes only offices.is_vacant and offices.vacant_since; no office_terms row changes (V2)
-- @profile-decision: no-newcomer — seats nobody; CC_0453 did

BEGIN;

CREATE TEMP TABLE cc0621_seat ON COMMIT DROP AS
SELECT '4e1ab309-a5d2-4c98-9a0d-11034f4896b2'::uuid AS office_id,
       'ac16d0ca-9149-42b9-8561-67165a199cc3'::uuid AS term_id,
       '7b99c301-222a-4ebf-8427-c7290685e245'::uuid AS politician_id,
       'Angela Gonzales-Torres'::text               AS holder,
       DATE '2026-12-03'                            AS was_vacant_since;

CREATE TEMP TABLE cc0621_before ON COMMIT DROP AS
SELECT (SELECT count(*) FROM essentials.offices WHERE is_vacant) AS flagged,
       (SELECT count(*) FROM essentials.offices)                 AS offices,
       (SELECT count(*) FROM essentials.office_terms)            AS terms;

DO $cc0621p$
DECLARE n bigint;
BEGIN
  -- P1 — the date.
  IF CURRENT_DATE < DATE '2027-01-03' THEN
    RAISE EXCEPTION 'CC_0621 P1: today is %. CA-34 is empty until 2027-01-03; clearing the flag now makes its '
                    'district DEAD_GEOGRAPHY. Wait for the date; do not relax this gate.', CURRENT_DATE;
  END IF;

  -- P2 — the pinned id still names CA-34's House seat, and it is the district's only office.
  SELECT count(*) INTO n
    FROM cc0621_seat s
    JOIN essentials.offices o   ON o.id = s.office_id
    JOIN essentials.districts d ON d.id = o.district_id
   WHERE lower(d.state) = 'ca' AND d.district_type = 'NATIONAL_LOWER' AND d.geo_id = '0634'
     AND (SELECT count(*) FROM essentials.offices o2 WHERE o2.district_id = d.id) = 1;
  IF n <> 1 THEN
    RAISE EXCEPTION 'CC_0621 P2: the pinned office is not the single NATIONAL_LOWER office of CA geo_id 0634';
  END IF;

  -- P3 — the values about to be overwritten are the ones the header records.
  SELECT count(*) INTO n
    FROM cc0621_seat s JOIN essentials.offices o ON o.id = s.office_id
   WHERE o.is_vacant AND (o.vacant_since AT TIME ZONE 'UTC')::date = s.was_vacant_since;
  IF n <> 1 THEN
    RAISE EXCEPTION 'CC_0621 P3: the office is not flagged vacant since 2026-12-03. Already applied, or changed by '
                    'somebody else: read the row before writing over it.';
  END IF;

  -- P4 — 🔴 the safety property: the pinned term, held by the pinned person, covers TODAY, and is the only one.
  SELECT count(*) INTO n
    FROM cc0621_seat s
    JOIN essentials.office_terms t ON t.id = s.term_id AND t.office_id = s.office_id
    JOIN essentials.politicians p  ON p.id = t.politician_id AND p.id = s.politician_id AND p.full_name = s.holder
   WHERE t.term_start IS NOT NULL AND t.term_start <= CURRENT_DATE
     AND (t.term_end IS NULL OR t.term_end >= CURRENT_DATE);
  IF n <> 1 THEN
    RAISE EXCEPTION 'CC_0621 P4: Angela Gonzales-Torres does not hold CA-34 today under the term CC_0453 wrote. Do '
                    'NOT clear the flag on an empty seat; read the office''s terms.';
  END IF;
END
$cc0621p$;

UPDATE essentials.offices o
   SET is_vacant = false, vacant_since = NULL
  FROM cc0621_seat s
 WHERE o.id = s.office_id;

DO $cc0621v$
DECLARE n bigint; b record;
BEGIN
  SELECT * INTO b FROM cc0621_before;

  -- V1 — the end state.
  SELECT count(*) INTO n FROM cc0621_seat s JOIN essentials.offices o ON o.id = s.office_id
   WHERE NOT o.is_vacant AND o.vacant_since IS NULL;
  IF n <> 1 THEN
    RAISE EXCEPTION 'CC_0621 V1: the office is still flagged, or still carries vacant_since';
  END IF;

  -- V2 — exactly one flag fell repo-wide; no office or term row came or went. Deltas, never totals.
  SELECT count(*) INTO n FROM essentials.offices WHERE is_vacant;
  IF n <> b.flagged - 1 THEN
    RAISE EXCEPTION 'CC_0621 V2: flagged offices went % -> %, expected a fall of exactly 1', b.flagged, n;
  END IF;
  SELECT count(*) INTO n FROM essentials.offices;
  IF n <> b.offices THEN
    RAISE EXCEPTION 'CC_0621 V2: offices went % -> %', b.offices, n;
  END IF;
  SELECT count(*) INTO n FROM essentials.office_terms;
  IF n <> b.terms THEN
    RAISE EXCEPTION 'CC_0621 V2: office_terms went % -> %; this file seats nobody', b.terms, n;
  END IF;

  -- V3 — the read path answers with the winner, so the district has an active holder and cannot read
  -- DEAD_GEOGRAPHY. Asked of the view the API reads, not of office_terms.
  SELECT count(*) INTO n
    FROM cc0621_seat s
    JOIN essentials.office_current_holder och ON och.office_id = s.office_id AND och.politician_id = s.politician_id
    JOIN essentials.politicians p ON p.id = och.politician_id AND p.is_active;
  IF n <> 1 THEN
    RAISE EXCEPTION 'CC_0621 V3: office_current_holder does not answer CA-34 with an active Angela Gonzales-Torres; '
                    'the district would read DEAD_GEOGRAPHY';
  END IF;

  RAISE NOTICE 'CC_0621 OK: CA-34 unflagged, held by Angela Gonzales-Torres; flagged offices % -> %. CC_0455 may run now.',
    b.flagged, b.flagged - 1;
END
$cc0621v$;

COMMIT;
