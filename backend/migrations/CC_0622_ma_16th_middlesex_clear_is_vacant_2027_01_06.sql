-- CC_0622 — Massachusetts House, 16th Middlesex: clear `is_vacant` on 2027-01-06, the day the winner takes the seat.
--
-- 🔴🔴 DATED ACT. DO NOT APPLY BEFORE 2027-01-06. P1 and P4 each refuse, for different reasons.
--    The database clock is UTC, so 2027-01-06 begins at 4pm Pacific on 2027-01-05.
--
--    Order against CC_0486 (1st Franklin / 17th Middlesex, due the same day) does not matter: each file names its own
--    seats and gates on the change it makes, not on a repo-wide total.
--
-- ─── WHY ────────────────────────────────────────────────────────────────────────────────────────────────────────
--   CC_0483 seated Lorena G. Betts from 2027-01-06, the first Wednesday in January (Mass. Const. Amend. Art. LXIV
--   § 1, as appearing in Amend. Art. LXXXII). CA_0558 then vacated the seat from 2026-08-02, after Rep. Rodney M.
--   Elliott resigned. CC_0486 was written before that and names only the two seats it knew, so no file carried
--   this one.
--   A term begins by itself when its date arrives; `is_vacant` is a stored flag and does not. Unless this runs, the
--   seat reads HELD AND VACANT at once: the `is_vacant` trap in backend/migrations/CLAUDE.md.
--
-- ─── WHY NOT EARLY ──────────────────────────────────────────────────────────────────────────────────────────────
--   This is the only office in its district. With the flag cleared and nobody seated, the district reads
--   offices > 0, active_holders = 0, vacant_offices = 0: DEAD_GEOGRAPHY in scripts/check-address-reachability.mjs.
--   That gate runs after merge only, so it would fail the next person's pull request.
--
-- ─── BEFORE APPLYING ────────────────────────────────────────────────────────────────────────────────────────────
--   ▶ Read the Legislature's own member list for the 16th Middlesex (malegislature.gov/Legislators/Members/House).
--   The term CC_0483 wrote rests on a race "called, not certified", and an election result is not a fact about who
--   holds the seat. If the list does not name Betts, stop: the term needs correcting, not the flag. No gate below
--   can see this.
--
-- ─── WHAT THIS FILE OVERWRITES (read from production 2026-12-28) ────────────────────────────────────────────────
--   office d58c7412-efc9-45f1-bc9f-ffb2b1f463e4:  is_vacant true,  vacant_since 2026-08-02
--   Both change (false / NULL), as docs/agent-rules/occupancy.md prescribes; the API publishes `vacant_since`, and a
--   held seat has none. (CC_0486 leaves its two dates in place; the written rule is followed here.) The vacancy
--   itself stays on record: Elliott's term ends 2026-08-01, 'resigned'.
--   ROLLBACK: set is_vacant = true, vacant_since = '2026-08-02' on that office.
--
-- A second run is refused by P3, by design. The unflagged drift baseline cannot move: the office has term rows, so it
-- is not in essentials.offices_missing_terms.
--
-- @incumbency-decision: no-effect — writes only offices.is_vacant and offices.vacant_since; no office_terms row changes (V2)
-- @profile-decision: no-newcomer — seats nobody; CC_0483 did

BEGIN;

CREATE TEMP TABLE cc0622_seat ON COMMIT DROP AS
SELECT 'd58c7412-efc9-45f1-bc9f-ffb2b1f463e4'::uuid AS office_id,
       'a33998d3-b981-428a-a206-83617ffb7d98'::uuid AS term_id,
       '550b73be-a04f-436e-8822-d4e37cd16dda'::uuid AS politician_id,
       'Lorena G. Betts'::text                      AS holder,
       DATE '2026-08-02'                            AS was_vacant_since;

CREATE TEMP TABLE cc0622_before ON COMMIT DROP AS
SELECT (SELECT count(*) FROM essentials.offices WHERE is_vacant) AS flagged,
       (SELECT count(*) FROM essentials.offices)                 AS offices,
       (SELECT count(*) FROM essentials.office_terms)            AS terms;

DO $cc0622p$
DECLARE n bigint;
BEGIN
  -- P1 — the date.
  IF CURRENT_DATE < DATE '2027-01-06' THEN
    RAISE EXCEPTION 'CC_0622 P1: today is %. The 16th Middlesex is empty until 2027-01-06; clearing the flag now '
                    'makes its district DEAD_GEOGRAPHY. Wait for the date; do not relax this gate.', CURRENT_DATE;
  END IF;

  -- P2 — the pinned id still names the 16th Middlesex House seat, and it is the district's only office.
  SELECT count(*) INTO n
    FROM cc0622_seat s
    JOIN essentials.offices o   ON o.id = s.office_id
    JOIN essentials.districts d ON d.id = o.district_id
   WHERE lower(d.state) = 'ma' AND d.district_type = 'STATE_LOWER' AND d.geo_id = '25074'
     AND d.label = '16th Middlesex District'
     AND (SELECT count(*) FROM essentials.offices o2 WHERE o2.district_id = d.id) = 1;
  IF n <> 1 THEN
    RAISE EXCEPTION 'CC_0622 P2: the pinned office is not the single STATE_LOWER office of the 16th Middlesex '
                    'District (MA geo_id 25074)';
  END IF;

  -- P3 — the values about to be overwritten are the ones the header records.
  SELECT count(*) INTO n
    FROM cc0622_seat s JOIN essentials.offices o ON o.id = s.office_id
   WHERE o.is_vacant AND (o.vacant_since AT TIME ZONE 'UTC')::date = s.was_vacant_since;
  IF n <> 1 THEN
    RAISE EXCEPTION 'CC_0622 P3: the office is not flagged vacant since 2026-08-02. Already applied, or changed by '
                    'somebody else: read the row before writing over it.';
  END IF;

  -- P4 — 🔴 the safety property: the pinned term, held by the pinned person, covers TODAY, and is the only one.
  SELECT count(*) INTO n
    FROM cc0622_seat s
    JOIN essentials.office_terms t ON t.id = s.term_id AND t.office_id = s.office_id
    JOIN essentials.politicians p  ON p.id = t.politician_id AND p.id = s.politician_id AND p.full_name = s.holder
   WHERE t.term_start IS NOT NULL AND t.term_start <= CURRENT_DATE
     AND (t.term_end IS NULL OR t.term_end >= CURRENT_DATE);
  IF n <> 1 THEN
    RAISE EXCEPTION 'CC_0622 P4: Lorena G. Betts does not hold the 16th Middlesex today under the term CC_0483 '
                    'wrote. Do NOT clear the flag on an empty seat; read the office''s terms.';
  END IF;
END
$cc0622p$;

UPDATE essentials.offices o
   SET is_vacant = false, vacant_since = NULL
  FROM cc0622_seat s
 WHERE o.id = s.office_id;

DO $cc0622v$
DECLARE n bigint; b record;
BEGIN
  SELECT * INTO b FROM cc0622_before;

  -- V1 — the end state.
  SELECT count(*) INTO n FROM cc0622_seat s JOIN essentials.offices o ON o.id = s.office_id
   WHERE NOT o.is_vacant AND o.vacant_since IS NULL;
  IF n <> 1 THEN
    RAISE EXCEPTION 'CC_0622 V1: the office is still flagged, or still carries vacant_since';
  END IF;

  -- V2 — exactly one flag fell repo-wide; no office or term row came or went. Deltas, never totals.
  SELECT count(*) INTO n FROM essentials.offices WHERE is_vacant;
  IF n <> b.flagged - 1 THEN
    RAISE EXCEPTION 'CC_0622 V2: flagged offices went % -> %, expected a fall of exactly 1', b.flagged, n;
  END IF;
  SELECT count(*) INTO n FROM essentials.offices;
  IF n <> b.offices THEN
    RAISE EXCEPTION 'CC_0622 V2: offices went % -> %', b.offices, n;
  END IF;
  SELECT count(*) INTO n FROM essentials.office_terms;
  IF n <> b.terms THEN
    RAISE EXCEPTION 'CC_0622 V2: office_terms went % -> %; this file seats nobody', b.terms, n;
  END IF;

  -- V3 — the read path answers with the winner, so the district has an active holder and cannot read
  -- DEAD_GEOGRAPHY. Asked of the view the API reads, not of office_terms.
  SELECT count(*) INTO n
    FROM cc0622_seat s
    JOIN essentials.office_current_holder och ON och.office_id = s.office_id AND och.politician_id = s.politician_id
    JOIN essentials.politicians p ON p.id = och.politician_id AND p.is_active;
  IF n <> 1 THEN
    RAISE EXCEPTION 'CC_0622 V3: office_current_holder does not answer the 16th Middlesex with an active Lorena G. '
                    'Betts; the district would read DEAD_GEOGRAPHY';
  END IF;

  RAISE NOTICE 'CC_0622 OK: MA 16th Middlesex unflagged, held by Lorena G. Betts; flagged offices % -> %.',
    b.flagged, b.flagged - 1;
END
$cc0622v$;

COMMIT;
