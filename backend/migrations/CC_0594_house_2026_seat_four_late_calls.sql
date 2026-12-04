-- CC_0594 — 2026-11-03 US House: seat the four winners CC_0593 recorded, at 2027-01-03.
--
-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- WHAT THIS DOES
-- ─────────────────────────────────────────────────────────────────────────────────────────────
--
-- `CC_0593` recorded four late AP calls in `race_candidates`. A recorded winner is not a visible
-- handover: until an `office_terms` row exists, a voter looking at the seat sees the sitting
-- member and no sign that anything changes in January. This writes that row, exactly as
-- `CC_0453` did for the 427 seats it could reach.
--
--   AK-AL  Nicholas J. Begich III   re-election  (the sitting member held the seat and kept it)
--   NC-10  Pat Harrigan             re-election  (the sitting member held the seat and kept it)
--   NC-05  Chuck Hubbard            NEW HOLDER   (unseats Virginia Foxx)
--   TN-04  Victoria Broderick       NEW HOLDER   (unseats Scott DesJarlais)
--
-- 🔴 IT SEATS NOBODY TODAY, AND MUST NOT. A term starting 2027-01-03 is not a current term;
--    `office_current_holder` resolves by date containment, so Foxx and DesJarlais still hold
--    their seats until that morning, exactly as a retiring member does. Assertion V4 pins the
--    ENTIRE nationwide current-holder map by digest against its own pre-image, so a change of
--    even one seat today fails this migration.
--
-- 🟢 THIS FILE NEEDS NO DATED FOLLOW-UP, AND THAT IS MEASURED, NOT ASSUMED. All four offices
--    are currently HELD and none carries `is_vacant` (measured on production 2026-12-04, and
--    P6 re-checks it). The `CC_0561`/`CC_0480` interlock exists for seats standing EMPTY, where
--    clearing `is_vacant` early makes a district read `offices > 0, active_holders = 0,
--    vacant_offices = 0` — verbatim DEAD_GEOGRAPHY. No flag is set here and none needs clearing,
--    because every one of these seats has a sitting occupant right up to the handover.
--
-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- THE DATE IS READ FROM THE TABLE, NOT WRITTEN INTO THIS FILE
-- ─────────────────────────────────────────────────────────────────────────────────────────────
--
-- `p_term_start` comes from `essentials.office_swearing_in.swearing_in_date` per office, and P4
-- refuses unless all four agree on 2027-01-03. ▶ THE EXPECTATION COMES FROM SOMEWHERE THIS FILE
-- CANNOT EDIT. A literal date here would agree with itself however wrong it was, and a House
-- term's start is a legal fact — 20th Amendment §1, noon on 3 January — that the swearing-in
-- table already records with its authority.
--
-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- WHY THE SELECTION IS A QUERY, PINNED BY DIGEST
-- ─────────────────────────────────────────────────────────────────────────────────────────────
--
-- The rows are derived — "every 2026-11-03 House seat that has a recorded winner and no future
-- term yet" — so this file cannot drift from the data by transcription. The opposite risk, the
-- data moving under the file between writing and applying, is handled by pinning:
--
--   rows 4 · re-elections 2 · new holders 2
--   digest md5 = 853308d087cf5c4dd1c1b38885154eaf   (captured 2026-12-04 against production)
--
-- A fifth winner recorded, a holder changed, or one of these four seated by somebody else stops
-- this migration instead of being swept in silently.
--
-- 🔴 `p_allow_reelection` IS COMPUTED PER ROW, NOT PASSED AS TRUE EVERYWHERE. `seat_officeholder`
--    REFUSES by default when the person it is seating already holds the seat, and that refusal is
--    a real guard against a wrong winner or a wrong date. It is true only for the TWO seats whose
--    winner IS the current holder (AK-AL, NC-10); passing true for all four would switch the
--    guard off for Hubbard and Broderick, where it still has something to catch. P1's digest
--    covers the flag, so the file and the data cannot disagree about which is which.
--
-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- 🔴 MN-01 IS STILL NOT SEATED, ON PURPOSE
-- ─────────────────────────────────────────────────────────────────────────────────────────────
--
-- `CC_0593` explains at length why MN-01 is held back: AP and Minnesota's own return disagree on
-- the count by about the size of the margin, and a hand recount in all 21 counties goes to the
-- State Canvassing Board on 2026-12-08. It has no recorded winner, so the selection here cannot
-- reach it — but P7 and V7 assert its office has no future term before and after, so the
-- decision is enforced rather than merely implied by an absence.
--
-- ⚠ FOUR SEATS REMAIN UNSEATED AFTER THIS FILE, AND THAT IS THE HONEST NUMBER: MN-01 (pending
--   the recount) and LA-05, LA-06 (genuine runoffs — Louisiana's November contest is a
--   nonpartisan primary). House seats scheduled for 2027-01-03 go 428 -> 432.
--
-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- @incumbency-decision: no-effect — every term row written here begins 2027-01-03 and every
-- predecessor is closed at 2027-01-02, both AFTER the 2026-11-03 election day these offices
-- carry. No boundary crosses an election day, so no cached `race_candidates.is_incumbent` or
-- `isIncumbentSql()` answer can change. V6 checks the predecessor boundary rather than asserting
-- it, and V5 pins the politician and office counts so nothing is created or destroyed.
-- ─────────────────────────────────────────────────────────────────────────────────────────────

BEGIN;

CREATE TEMP TABLE cc0594_pin ON COMMIT DROP AS
SELECT 4                                  AS expect_rows,
       2                                  AS expect_reelections,
       DATE '2027-01-03'                  AS expect_term_start,
       '853308d087cf5c4dd1c1b38885154eaf' AS expect_digest,
       428                                AS expect_house_next_before;

CREATE TEMP TABLE cc0594_sel ON COMMIT DROP AS
SELECT o.id                                                        AS office_id,
       rc.politician_id                                            AS politician_id,
       (och.politician_id IS NOT DISTINCT FROM rc.politician_id)   AS is_reelection,
       si.swearing_in_date                                         AS term_start,
       upper(d.state) || ' ' || d.label                            AS seat,
       rc.full_name                                                AS winner_name,
       o.is_vacant                                                 AS is_vacant
  FROM essentials.races r
  JOIN essentials.elections e ON e.id = r.election_id
  JOIN essentials.offices   o ON o.id = r.office_id
  JOIN essentials.districts d ON d.id = o.district_id
  JOIN essentials.race_candidates rc ON rc.race_id = r.id AND rc.result = 'won'
  LEFT JOIN essentials.office_current_holder och ON och.office_id = o.id
  LEFT JOIN essentials.office_swearing_in     si ON si.office_id = o.id
 WHERE e.election_date = DATE '2026-11-03'
   AND d.district_type = 'NATIONAL_LOWER'
   AND NOT EXISTS (SELECT 1 FROM essentials.office_next_term nx WHERE nx.office_id = o.id);

-- MN-01's office, named once so P7 and V7 cannot drift apart.
CREATE TEMP TABLE cc0594_mn ON COMMIT DROP AS
SELECT o.id AS office_id
  FROM essentials.races r
  JOIN essentials.offices o ON o.id = r.office_id
 WHERE r.id = '5b89c8c8-e186-4e1e-a9ff-e0d920e553fa'::uuid;

CREATE TEMP TABLE cc0594_before ON COMMIT DROP AS
SELECT (SELECT count(*) FROM essentials.office_terms)        AS terms_all,
       (SELECT count(*) FROM essentials.office_terms WHERE term_start = DATE '2027-01-03')
                                                             AS terms_on_the_day,
       (SELECT count(*) FROM essentials.politicians)         AS politicians,
       (SELECT count(*) FROM essentials.offices)             AS offices,
       (SELECT count(*) FROM essentials.offices WHERE is_vacant) AS vacant_all,
       -- 🔴 The whole current-holder map, nationwide, not just the House's: this file must not
       -- move ANY seat today, and a gate scoped to the rows it touches could not see if it did.
       (SELECT md5(string_agg(office_id::text || ':' || COALESCE(politician_id::text, '-'),
                              '|' ORDER BY office_id::text))
          FROM essentials.office_current_holder)             AS holders_md5,
       (SELECT count(*) FROM essentials.office_current_holder WHERE politician_id IS NOT NULL)
                                                             AS holders_seated,
       -- How many of the selected seats actually HAVE a term for the helper to close. Captured
       -- rather than assumed: a seat standing vacant would have none, and V6 would then be
       -- comparing against a number this file invented.
       (SELECT count(*) FROM cc0594_sel s
         WHERE EXISTS (SELECT 1 FROM essentials.office_terms t
                        WHERE t.office_id = s.office_id
                          AND (t.term_start IS NULL OR t.term_start <= s.term_start)
                          AND (t.term_end   IS NULL OR t.term_end   >= s.term_start)))
                                                             AS predecessors;

DO $cc0594$
DECLARE n bigint; d text; p record;
BEGIN
  SELECT * INTO p FROM cc0594_pin;

  -- P1 — the selection is exactly the set this file was written against.
  SELECT count(*) INTO n FROM cc0594_sel;
  IF n <> p.expect_rows THEN
    RAISE EXCEPTION 'CC_0594 P1: selection returned % rows, expected %. The data moved under '
                    'this file; re-derive the digest before applying.', n, p.expect_rows;
  END IF;

  SELECT md5(string_agg(office_id::text || ':' || politician_id::text || ':' || is_reelection::text,
                        '|' ORDER BY office_id::text))
    INTO d FROM cc0594_sel;
  IF d IS DISTINCT FROM p.expect_digest THEN
    RAISE EXCEPTION 'CC_0594 P1: selection digest is %, expected %. A winner, an office or a '
                    'sitting holder changed since this file was written.', d, p.expect_digest;
  END IF;

  SELECT count(*) INTO n FROM cc0594_sel WHERE is_reelection;
  IF n <> p.expect_reelections THEN
    RAISE EXCEPTION 'CC_0594 P1: % re-elections, expected %.', n, p.expect_reelections;
  END IF;

  -- P2 — the House-wide starting point is the one the header states. The selection excludes
  -- anything already scheduled, so without this the file could not tell "the other 428 are
  -- already seated" from "the view is empty and everything looks unscheduled".
  SELECT count(*) INTO n
    FROM essentials.offices o
    JOIN essentials.districts d2 ON d2.id = o.district_id
    JOIN essentials.office_next_term nx ON nx.office_id = o.id
   WHERE d2.district_type = 'NATIONAL_LOWER' AND nx.term_start = p.expect_term_start;
  IF n <> p.expect_house_next_before THEN
    RAISE EXCEPTION 'CC_0594 P2: % House seats are already scheduled for %, expected % before '
                    'this file runs.', n, p.expect_term_start, p.expect_house_next_before;
  END IF;

  -- P3 — one winner per office, so no seat is contested by two rows of ours.
  SELECT count(*) INTO n FROM (
    SELECT office_id FROM cc0594_sel GROUP BY office_id HAVING count(*) > 1) q;
  IF n <> 0 THEN
    RAISE EXCEPTION 'CC_0594 P3: % office(s) carry more than one winner.', n;
  END IF;

  -- P4 — the date is the table's, and the table agrees with the 20th Amendment.
  SELECT count(*) INTO n FROM cc0594_sel
   WHERE term_start IS NULL OR term_start <> p.expect_term_start;
  IF n <> 0 THEN
    RAISE EXCEPTION 'CC_0594 P4: % office(s) have no swearing-in date, or one that is not %. '
                    'The term start is read from office_swearing_in and must not be guessed.',
                    n, p.expect_term_start;
  END IF;

  -- P5 — every winner is a real person we hold.
  SELECT count(*) INTO n FROM cc0594_sel s
   WHERE s.politician_id IS NULL
      OR NOT EXISTS (SELECT 1 FROM essentials.politicians po WHERE po.id = s.politician_id);
  IF n <> 0 THEN
    RAISE EXCEPTION 'CC_0594 P5: % winner(s) have no politician row to seat.', n;
  END IF;

  -- P6 — 🔴 EVERY ONE OF THESE SEATS IS OCCUPIED TODAY. This is what makes the file safe to
  -- apply on any date and is why it needs no dated companion: there is a predecessor to close
  -- and no `is_vacant` flag anywhere in the set, so the DEAD_GEOGRAPHY shape cannot arise.
  SELECT count(*) INTO n FROM cc0594_sel WHERE is_vacant;
  IF n <> 0 THEN
    RAISE EXCEPTION 'CC_0594 P6: % of these offices is flagged vacant. This file assumes all '
                    'four are occupied until the handover; a vacant one needs the dated '
                    'is_vacant interlock (see CC_0561) and must not be seated here.', n;
  END IF;
  SELECT count(*) INTO n FROM cc0594_before;
  IF (SELECT predecessors FROM cc0594_before) <> p.expect_rows THEN
    RAISE EXCEPTION 'CC_0594 P6: only % of % seats have a term covering the handover for '
                    'seat_officeholder to close.',
                    (SELECT predecessors FROM cc0594_before), p.expect_rows;
  END IF;

  -- P7 — 🔴 MN-01 IS NOT IN THIS FILE AND MUST NOT BE. If it has gained a winner or a future
  -- term since this was written, the decision recorded in CC_0593's header is stale.
  SELECT count(*) INTO n FROM cc0594_sel s JOIN cc0594_mn m ON m.office_id = s.office_id;
  IF n <> 0 THEN
    RAISE EXCEPTION 'CC_0594 P7: MN-01 is in the selection — it must stay unseated until the '
                    '2026-12-08 State Canvassing Board. Re-read CC_0593''s header.';
  END IF;
  SELECT count(*) INTO n FROM essentials.office_next_term nx JOIN cc0594_mn m ON m.office_id = nx.office_id;
  IF n <> 0 THEN
    RAISE EXCEPTION 'CC_0594 P7: MN-01 already carries % future term(s).', n;
  END IF;

  RAISE NOTICE 'CC_0594 pre-flight OK — 4 seats, 2 re-elections, all held today, MN-01 excluded';
END
$cc0594$;

-- ── The write ───────────────────────────────────────────────────────────────────────────────
-- `seat_officeholder` is the house helper and does the two-step: it closes the predecessor's
-- open-ended term at term_start - 1 and opens the successor's. Hand-rolling that is how a
-- predecessor ends up with an infinite range overlapping the new one.
DO $cc0594w$
DECLARE r record; v_seated int := 0;
BEGIN
  FOR r IN SELECT * FROM cc0594_sel ORDER BY office_id::text LOOP
    PERFORM essentials.seat_officeholder(
      p_office_id        => r.office_id,
      p_politician_id    => r.politician_id,
      p_term_start       => r.term_start,
      p_source           => '2026-11-03 general election; winner recorded by CC_0593 from AP''s '
                         || 'own feed read 2026-12-04 and cross-checked against the state''s own '
                         || 'return to the vote; term begins '
                         || to_char(r.term_start, 'YYYY-MM-DD')
                         || ' per essentials.office_swearing_in (20th Amendment §1). CC_0594',
      p_how_started      => 'elected',
      p_start_precision  => 'day',
      p_how_ended_prev   => 'term_expired',
      p_allow_reelection => r.is_reelection);
    v_seated := v_seated + 1;
  END LOOP;
  RAISE NOTICE 'CC_0594: seat_officeholder called for % offices', v_seated;
END
$cc0594w$;

-- ── Post-verify ─────────────────────────────────────────────────────────────────────────────
-- ⚠ ORDERED SO THE NARROW CHECKS RUN FIRST. P1's digest is tight enough to catch almost any
--   tamper to the DATA, which leaves the later gates shadowed; putting the seat-scoped checks
--   ahead of the repo-wide deltas means a control aimed at a later gate actually reaches it
--   instead of tripping a count two gates earlier and proving nothing about the gate it meant.
DO $cc0594v$
DECLARE n bigint; m text; b record; p record;
BEGIN
  SELECT * INTO b FROM cc0594_before;
  SELECT * INTO p FROM cc0594_pin;

  -- V1 — exactly four new terms exist, one per selected office, on the day itself, for the
  -- person this file named.
  SELECT count(*) INTO n
    FROM essentials.office_terms t JOIN cc0594_sel s ON s.office_id = t.office_id
   WHERE t.term_start = p.expect_term_start AND t.politician_id = s.politician_id;
  IF n <> p.expect_rows THEN
    RAISE EXCEPTION 'CC_0594 V1: % seated terms on %, expected %.', n, p.expect_term_start, p.expect_rows;
  END IF;

  -- V2 — office_next_term answers for all four. 🔴 READ THROUGH THE VIEW A VOTER'S PAGE USES,
  -- not through office_terms directly: a row that exists but does not surface is not a handover
  -- anybody can see, which was the whole defect CC_0453 was written to fix.
  SELECT count(*) INTO n
    FROM essentials.office_next_term nx JOIN cc0594_sel s ON s.office_id = nx.office_id
   WHERE nx.politician_id = s.politician_id AND nx.term_start = p.expect_term_start;
  IF n <> p.expect_rows THEN
    RAISE EXCEPTION 'CC_0594 V2: office_next_term answers for % of % seats.', n, p.expect_rows;
  END IF;

  -- V3 — 🔴 THE UNRESOLVED SEATS STAY UNSEATED. House-wide, exactly 432 seats are scheduled for
  -- that day: MN-01 and the two Louisiana runoffs have no recorded winner, so there is nobody to
  -- seat, whatever AP has or has not called.
  SELECT count(*) INTO n
    FROM essentials.offices o
    JOIN essentials.districts d ON d.id = o.district_id
    JOIN essentials.office_next_term nx ON nx.office_id = o.id
   WHERE d.district_type = 'NATIONAL_LOWER' AND nx.term_start = p.expect_term_start;
  IF n <> p.expect_house_next_before + p.expect_rows THEN
    RAISE EXCEPTION 'CC_0594 V3: % House seats scheduled for %, expected % — a seat with no '
                    'recorded winner must not have been seated.',
                    n, p.expect_term_start, p.expect_house_next_before + p.expect_rows;
  END IF;

  -- V4 — 🔴🔴 NOBODY IS UNSEATED TODAY, NATIONWIDE. The obvious misreading of this file is that
  -- it removes Foxx and DesJarlais now. This pins the entire current-holder map by digest
  -- against its own pre-image, so a change of even one seat anywhere fails the migration.
  SELECT md5(string_agg(office_id::text || ':' || COALESCE(politician_id::text, '-'),
                        '|' ORDER BY office_id::text))
    INTO m FROM essentials.office_current_holder;
  IF m IS DISTINCT FROM b.holders_md5 THEN
    RAISE EXCEPTION 'CC_0594 V4: the nationwide current-holder map changed. This file schedules '
                    'future terms and must move nobody today.';
  END IF;
  SELECT count(*) INTO n FROM essentials.office_current_holder WHERE politician_id IS NOT NULL;
  IF n <> b.holders_seated THEN
    RAISE EXCEPTION 'CC_0594 V4: seated holders went % -> %.', b.holders_seated, n;
  END IF;

  -- V5 — this file creates no person, no office, and flags no vacancy.
  SELECT count(*) INTO n FROM essentials.politicians;
  IF n <> b.politicians THEN
    RAISE EXCEPTION 'CC_0594 V5: politicians moved % -> %.', b.politicians, n;
  END IF;
  SELECT count(*) INTO n FROM essentials.offices;
  IF n <> b.offices THEN
    RAISE EXCEPTION 'CC_0594 V5: offices moved % -> %.', b.offices, n;
  END IF;
  SELECT count(*) INTO n FROM essentials.offices WHERE is_vacant;
  IF n <> b.vacant_all THEN
    RAISE EXCEPTION 'CC_0594 V5: flagged-vacant offices moved % -> %. This file touches no '
                    'vacancy flag.', b.vacant_all, n;
  END IF;

  -- V6 — 🔴 EVERY PREDECESSOR IS CLOSED AT 2027-01-02, THE DAY BEFORE, AND NOT EARLIER. This is
  -- the check that the handover is a handover and not a gap: a predecessor closed today would
  -- leave the seat empty for a month, and one left open-ended would overlap the successor.
  SELECT count(*) INTO n
    FROM essentials.office_terms t JOIN cc0594_sel s ON s.office_id = t.office_id
   WHERE t.term_end = p.expect_term_start - 1
     AND t.politician_id IS DISTINCT FROM s.politician_id;
  IF n <> p.expect_rows - p.expect_reelections THEN
    RAISE EXCEPTION 'CC_0594 V6: % predecessor term(s) closed at %, expected % (the re-elected '
                    'members keep their own row).',
                    n, p.expect_term_start - 1, p.expect_rows - p.expect_reelections;
  END IF;
  SELECT count(*) INTO n
    FROM essentials.office_terms t JOIN cc0594_sel s ON s.office_id = t.office_id
   WHERE t.term_start < p.expect_term_start AND t.term_end IS NULL;
  IF n <> 0 THEN
    RAISE EXCEPTION 'CC_0594 V6: % earlier term(s) are still open-ended and would overlap the '
                    'new one.', n;
  END IF;

  -- V7 — MN-01 is still unseated.
  SELECT count(*) INTO n
    FROM essentials.office_next_term nx JOIN cc0594_mn mm ON mm.office_id = nx.office_id;
  IF n <> 0 THEN
    RAISE EXCEPTION 'CC_0594 V7: MN-01 gained % future term(s) — this file must not reach it.', n;
  END IF;

  -- V8 — the only new terms anywhere are the four this file wrote.
  SELECT count(*) INTO n FROM essentials.office_terms;
  IF n <> b.terms_all + p.expect_rows THEN
    RAISE EXCEPTION 'CC_0594 V8: office_terms went % -> %, expected a delta of +%.',
                    b.terms_all, n, p.expect_rows;
  END IF;
  SELECT count(*) INTO n FROM essentials.office_terms WHERE term_start = p.expect_term_start;
  IF n <> b.terms_on_the_day + p.expect_rows THEN
    RAISE EXCEPTION 'CC_0594 V8: terms starting % went % -> %, expected a delta of +%.',
                    p.expect_term_start, b.terms_on_the_day, n, p.expect_rows;
  END IF;

  RAISE NOTICE 'CC_0594 OK — 4 House seats scheduled for 2027-01-03 (House total now %), '
               'nobody moved today', p.expect_house_next_before + p.expect_rows;
END
$cc0594v$;

COMMIT;
