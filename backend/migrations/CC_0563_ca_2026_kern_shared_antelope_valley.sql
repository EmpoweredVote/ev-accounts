-- CC_0563 — the two Kern-shared Antelope Valley contests, now that BOTH counties have certified.
-- Records 4 candidacy results (2 won, 2 lost) and seats the 2 winners at 2026-12-11.
--
-- These are two of the five cross-county contests CC_0558 deliberately left out — "we hold only
-- Los Angeles's slice of the count". Kern certified on 2026-11-30, so the slice is complete and
-- the hold is over. Las Virgenes (Ventura), Rowland Unified TA 5 (Orange) and Wrightwood CSD
-- (San Bernardino) are NOT in this file and keep their hold.
--
-- ═════════════════════════════════════════════════════════════════════════════════════════════
-- WHY THIS FILE IS ONE FILE AND NOT TWO
-- ═════════════════════════════════════════════════════════════════════════════════════════════
--
-- CC_0558/CC_0559 split the count from the tenure because the seating DERIVED its selection from
-- the rows the first file wrote, over 82 chairs. Here there are two single-seat offices, both
-- pinned by office id, so the split buys nothing and costs an ordering hazard. P6 still gates the
-- seating on the result rows this file has just written, which is the stronger form of the same
-- check: it reads the table, not the header.
--
-- ═════════════════════════════════════════════════════════════════════════════════════════════
-- THE TWO SOURCES, AND WHY THE LOS ANGELES NUMBERS ARE NOT THE ONES IN certified-2026-11-27.json
-- ═════════════════════════════════════════════════════════════════════════════════════════════
--
-- KERN — Statement of Votes Cast for the 2026-11-03 General Election, bearing the Certification
-- of the County Clerk/Registrar of Voters of the Results of the Canvass, signed by Aimee X.
-- Espinoza under Elections Code s 15300 et seq., "this 30th day of November 2026" (page 52 of
-- "November 3 2026 Statement of Votes Cast.pdf", www.kernvote.com/home/showpublisheddocument/28337).
-- Kern's own unprocessed-ballot report, Final Report Date November 30 2026, publishes ZERO in
-- every category including challenged-and-left-to-cure, over 238,496 processed ballots.
--
-- LOS ANGELES — the county's published contest totals, certified 2026-11-27, as read on
-- 2026-11-30 into data/wave3-december-calls-2026/analysis-2026-11-30.json.
--
-- 🔴 DO NOT "CORRECT" THE LOS ANGELES NUMBERS BELOW AGAINST certified-2026-11-27.json. That file
--    holds the per-PRECINCT Statement of Votes Cast, which is SHORT ON PURPOSE — the county
--    redacts precincts with one ballot cast to protect a secret ballot — and for these two
--    contests it sums BELOW the county total: Ortega 8,155 / Chelette 8,098 (short 7 and 15) and
--    Berk 12,189 / Williams 12,102 (short 31 and 16). The county total is the right figure for a
--    cross-county sum. ▶ IT CHANGES NO OUTCOME HERE, and that is measured rather than asserted:
--    on the redacted precinct figures the combined margins are 123 and 83 and the SAME two
--    candidates lead. Both readings of Los Angeles agree with each other and with Kern.
--
-- ⚠ race_candidates HAS NO VOTE COLUMN. The numbers below exist so P5 can close the arithmetic
--   and P4 can RECOMPUTE each outcome instead of trusting the word 'won'. What is written is the
--   outcome, its source and its certainty.
--
-- ═════════════════════════════════════════════════════════════════════════════════════════════
-- THE COUNT, AND WHAT EACH COUNTY CONTRIBUTES
-- ═════════════════════════════════════════════════════════════════════════════════════════════
--
--   Antelope Valley CCD, Governing Board Member Trustee Area 2 (1 seat)
--     RICARDO ORTEGA     LA  8,162 + Kern 2,594 = 10,756   WON   (margin 115)
--     NEWTON CHELETTE    LA  8,113 + Kern 2,528 = 10,641   lost
--     Kern: 15 of 15 precincts, 5,122 votes, 950 undervotes, 2 overvotes, 6,074 ballots cast.
--
--   Antelope Valley Joint Union HSD, Governing Board Member Trustee Area 1 (1 seat)
--     BEN BERK           LA 12,220 + Kern    19 = 12,239   WON   (margin 98)
--     SYLVIA P. WILLIAMS LA 12,118 + Kern    23 = 12,141   lost
--     Kern: 2 of 2 precincts, 42 votes, 24 undervotes, 0 overvotes, 66 ballots cast.
--
-- 🔴 KERN LEADS THE OTHER WAY IN TRUSTEE AREA 1 AND IT DOES NOT MATTER. Williams takes Kern's
--    sliver 23-19, which NARROWS Berk's lead from 102 to 98 rather than turning it. A county
--    slice that favours the trailing candidate is the case this file exists to settle, and the
--    reason neither contest could be called off Los Angeles alone.
--
-- 🟢 KERN'S OWN ARITHMETIC CLOSES IN BOTH, IN TWO INDEPENDENT CUTS. The Election Summary Report
--    (generated 11:16:42) gives Total Votes 5,122 and 42; the per-district Statement of Votes
--    Cast (generated 13:14:43, a different run) breaks the same contests into vote-by-mail plus
--    election day — 2,079+449 and 2,136+458, 22+1 and 18+1 — and sums to the same figures, with
--    votes + undervotes + overvotes equalling ballots cast in both.
--    ⚠ Both contests carry Kern's "Insufficient Turnout to Protect Voter Privacy" marker, which
--    suppresses the PRECINCT breakdown. It withholds no votes: the published totals agree across
--    both reports and close against ballots cast.
--
-- ═════════════════════════════════════════════════════════════════════════════════════════════
-- WHAT THIS FILE OVERWRITES
-- ═════════════════════════════════════════════════════════════════════════════════════════════
--
-- Nothing. All four candidacies carry result NULL (P3 re-reads the table and refuses otherwise).
-- The two seatings close an open-ended predecessor term, which seat_officeholder writes a
-- term_end onto; the old values are recorded here:
--   Antelope Valley CCD TA 2  — Steve Buffalo    (cd237ac3-1197-5599-9fbd-5ed34b8996a3)
--                               term_start 2022-12-01, term_end NULL -> 2026-12-10
--   AV Joint Union HSD TA 1   — Charles Hughes   (98b2d8bf-08fa-54f4-a70a-405505259804)
--                               term_start 2022-12-01, term_end NULL -> 2026-12-10
-- 🟢 Both predecessors were seated 2022-12-01 on a four-year term, so our own data independently
--    agrees these two chairs were up in 2026. Neither sitting member stood: all four candidates
--    are newcomers, which is why both contests are close.
--
-- 🟢 AND WE CAN SAY WHERE ONE OF THEM WENT, WHICH IS BETTER THAN "HE DID NOT RUN". The incumbency
--    gate below put THREE race rows in scope, not the two arrivals — the third is Charles Hughes,
--    against an Assembly Member race. It is not a namesake collision: the same politician row WON
--    California's 2026-11-03 Assembly race and another wave has already seated him as Assembly
--    Member from 2026-12-07. So Trustee Area 1 was an open seat because its holder was running
--    for the legislature. ▶ A race row on a DIFFERENT office is exactly the shape a namesake
--    merge also makes, so it was read rather than assumed.
--
-- ⚠ ONE THING THAT FOLLOWS AND IS LEFT ALONE DELIBERATELY: Hughes takes the Assembly seat on
--   2026-12-07 and this file leaves his board term running to 2026-12-10, so he holds two offices
--   for four days. That is what the statutory handover date says, and it is what every other
--   December board seat in this wave does; shortening it would be asserting a resignation nobody
--   has shown us. If a resignation is later sourced, it moves this term_end and creates a short
--   vacancy — it does not change who won.
--
-- ⚠ NEITHER OFFICE IS FLAGGED is_vacant, so this file clears no flag and V4 asserts the vacant
--   count does not move. It adds nothing to the debt CC_0561 and CC_0562 carry.
--
-- Evidence: data/wave3-december-calls-2026/NOTES.md (section "Kern, 2026-11-30"),
--           data/wave3-december-calls-2026/kern-2026-11-30.json,
--           data/wave3-december-calls-2026/raw/kern-results-app-2026-11-30.html

BEGIN;

-- ─── The pinned count ──────────────────────────────────────────────────────────────────────

CREATE TEMP TABLE cc0563_results (
  contest      text NOT NULL,
  race_id      uuid NOT NULL,
  rc_id        uuid PRIMARY KEY,
  ballot_name  text NOT NULL,                     -- as the two counties print it
  la_votes     int  NOT NULL CHECK (la_votes   >= 0),
  kern_votes   int  NOT NULL CHECK (kern_votes >= 0),
  votes        int  NOT NULL CHECK (votes      >= 0),
  rank         int  NOT NULL CHECK (rank >= 1),
  outcome      text NOT NULL CHECK (outcome IN ('won','lost'))
) ON COMMIT DROP;

INSERT INTO cc0563_results (contest, race_id, rc_id, ballot_name, la_votes, kern_votes, votes, rank, outcome) VALUES
  ('Antelope Valley CCD - Trustee Area 2',             'faa78ca6-2b57-529a-a2bc-7c551882b24d'::uuid, '757c77be-dab8-4918-b064-808245e3c3bf'::uuid, 'RICARDO ORTEGA',      8162, 2594, 10756, 1, 'won'),
  ('Antelope Valley CCD - Trustee Area 2',             'faa78ca6-2b57-529a-a2bc-7c551882b24d'::uuid, '52a89955-1679-4b03-89b7-5d672045a262'::uuid, 'NEWTON CHELETTE',     8113, 2528, 10641, 2, 'lost'),
  ('Antelope Valley Joint Union HSD - Trustee Area 1', '38d59f81-b654-4809-90a7-b690a77cf1f3'::uuid, 'f5697f94-e07e-4691-ad5f-23a66461dfde'::uuid, 'BEN BERK',           12220,   19, 12239, 1, 'won'),
  ('Antelope Valley Joint Union HSD - Trustee Area 1', '38d59f81-b654-4809-90a7-b690a77cf1f3'::uuid, 'e6141e5c-8d81-4751-b639-1547f717eb6d'::uuid, 'SYLVIA P. WILLIAMS', 12118,   23, 12141, 2, 'lost');

-- ─── The pinned seatings ───────────────────────────────────────────────────────────────────

CREATE TEMP TABLE cc0563_seatings (
  office_id      uuid PRIMARY KEY,
  politician_id  uuid NOT NULL,
  rc_id          uuid NOT NULL,                   -- the winning candidacy this seat comes from
  seat_date      date NOT NULL,
  expect_holder  uuid NOT NULL                    -- who production must still show in this chair
) ON COMMIT DROP;

INSERT INTO cc0563_seatings (office_id, politician_id, rc_id, seat_date, expect_holder) VALUES
  ('aa206a9b-d65c-5ae4-9934-1e08a89727f3'::uuid, '08eb7f90-2c04-46a0-b7fe-6f89b0d31302'::uuid, '757c77be-dab8-4918-b064-808245e3c3bf'::uuid, DATE '2026-12-11', 'cd237ac3-1197-5599-9fbd-5ed34b8996a3'::uuid),  -- Ricardo Ortega <- Steve Buffalo
  ('c6ff47cb-aa1e-48d0-84e0-118b802d215d'::uuid, '90e664b0-9497-46b2-a3eb-e52c468aeecf'::uuid, 'f5697f94-e07e-4691-ad5f-23a66461dfde'::uuid, DATE '2026-12-11', '98b2d8bf-08fa-54f4-a70a-405505259804'::uuid);  -- Ben Berk      <- Charles Hughes

-- ─── Pre-flight ────────────────────────────────────────────────────────────────────────────

DO $cc0563p$
DECLARE
  n int; d text; bad text;
BEGIN
  -- P1 — the selection is the four rows this file was written against, unchanged.
  SELECT count(*) INTO n FROM cc0563_results;
  IF n <> 4 THEN
    RAISE EXCEPTION 'CC_0563 P1: selection is % rows, expected 4', n;
  END IF;
  SELECT md5(string_agg(rc_id::text || '|' || outcome || '|' || la_votes || '|' || kern_votes, ',' ORDER BY rc_id::text))
    INTO d FROM cc0563_results;
  IF d <> '6fcdb7b5c18db39b2577ca516e90d3ce' THEN
    RAISE EXCEPTION 'CC_0563 P1: selection digest is %, expected 6fcdb7b5c18db39b2577ca516e90d3ce', d;
  END IF;

  -- P2 — the four candidacies are the WHOLE candidate set of two single-seat races held on
  --      2026-11-03, each hanging off one of the two pinned offices. A fifth candidate, a
  --      re-pointed race or a seat count that moved all land here.
  SELECT string_agg(x.msg, '; ') INTO bad FROM (
    SELECT DISTINCT 'race ' || r.id || ': seats=' || r.seats || ', election=' || e.election_date
                 || ', office=' || coalesce(r.office_id::text, 'NULL') AS msg
      FROM cc0563_results c
      JOIN essentials.races r ON r.id = c.race_id
      JOIN essentials.elections e ON e.id = r.election_id
     WHERE r.seats <> 1
        OR e.election_date <> DATE '2026-11-03'
        OR NOT EXISTS (SELECT 1 FROM cc0563_seatings s WHERE s.office_id = r.office_id)
  ) x;
  IF bad IS NOT NULL THEN
    RAISE EXCEPTION 'CC_0563 P2: a race is not the single-seat 2026-11-03 contest on its pinned office — %', bad;
  END IF;
  SELECT count(*) INTO n
    FROM essentials.race_candidates rc
   WHERE rc.race_id IN (SELECT DISTINCT race_id FROM cc0563_results)
     AND rc.id NOT IN (SELECT rc_id FROM cc0563_results);
  IF n <> 0 THEN
    RAISE EXCEPTION 'CC_0563 P2: % candidacy(ies) in these two races are not in the selection', n;
  END IF;

  -- P3 — nothing is overwritten. Re-reads race_candidates rather than a snapshot: the CC_0562
  --      finding was a gate that asked a temp table whether a value had already changed.
  SELECT count(*) INTO n
    FROM essentials.race_candidates rc
    JOIN cc0563_results c ON c.rc_id = rc.id
   WHERE rc.result IS NOT NULL OR rc.result_certainty IS NOT NULL OR rc.result_source IS NOT NULL;
  IF n <> 0 THEN
    RAISE EXCEPTION 'CC_0563 P3: % of the 4 candidacies already carry a result', n;
  END IF;

  -- P4 — the outcome is RECOMPUTED from the combined votes, not trusted. The winner must be the
  --      unique top of its race; a tie at the seat is refused rather than resolved.
  SELECT string_agg(y.msg, '; ') INTO bad FROM (
    SELECT c.contest || ': ' || c.ballot_name || ' pinned ' || c.outcome
             || ' at rank ' || c.rank || ', computed rank ' || x.computed AS msg
      FROM cc0563_results c
      JOIN (SELECT rc_id, rank() OVER (PARTITION BY race_id ORDER BY votes DESC) AS computed
              FROM cc0563_results) x ON x.rc_id = c.rc_id
     WHERE x.computed <> c.rank
        OR (c.rank = 1) <> (c.outcome = 'won')
  ) y;
  IF bad IS NOT NULL THEN
    RAISE EXCEPTION 'CC_0563 P4: a pinned outcome does not follow from the combined votes — %', bad;
  END IF;
  SELECT count(*) INTO n FROM (
    SELECT race_id FROM cc0563_results GROUP BY race_id, votes HAVING count(*) > 1
  ) t;
  IF n <> 0 THEN
    RAISE EXCEPTION 'CC_0563 P4: % tied vote total(s) in these races; a tie is not settled by this file', n;
  END IF;

  -- P5 — the arithmetic the whole file rests on: each county's slice sums to the combined total,
  --      and both slices are non-empty. A single-county read would pass P4 happily.
  SELECT string_agg(c.ballot_name || ': ' || c.la_votes || '+' || c.kern_votes || '<>' || c.votes, '; ')
    INTO bad FROM cc0563_results c WHERE c.la_votes + c.kern_votes <> c.votes;
  IF bad IS NOT NULL THEN
    RAISE EXCEPTION 'CC_0563 P5: a combined total is not the sum of its two county slices — %', bad;
  END IF;
  SELECT count(*) INTO n FROM cc0563_results WHERE la_votes = 0 OR kern_votes = 0;
  IF n <> 0 THEN
    RAISE EXCEPTION 'CC_0563 P5: % row(s) carry an empty county slice; this file exists to sum two counties', n;
  END IF;

  -- P6 — the seating derives from the count. Every pinned seat must come from a candidacy this
  --      file records as the winner of that office's race. Reads the tables, not the header.
  SELECT count(*) INTO n
    FROM cc0563_seatings s
    JOIN cc0563_results c ON c.rc_id = s.rc_id AND c.outcome = 'won'
    JOIN essentials.race_candidates rc ON rc.id = s.rc_id AND rc.politician_id = s.politician_id
    JOIN essentials.races r ON r.id = rc.race_id AND r.office_id = s.office_id;
  IF n <> (SELECT count(*) FROM cc0563_seatings) THEN
    RAISE EXCEPTION 'CC_0563 P6: only % of % seatings trace to a winning candidacy on that office',
      n, (SELECT count(*) FROM cc0563_seatings);
  END IF;

  -- P7 — the seat date is the body's own statutory date, and the body publishes exactly one.
  --      Written as `sw.swearing_in_date <> s.seat_date` this would pass vacuously on a missing
  --      row, because NULL <> date is NULL (the CC_0559 finding).
  SELECT string_agg(s.office_id::text || ': ' || coalesce(w.cnt::text, '0') || ' statutory date(s)', '; ')
    INTO bad
    FROM cc0563_seatings s
    LEFT JOIN LATERAL (
      SELECT count(DISTINCT sw.swearing_in_date) AS cnt, min(sw.swearing_in_date) AS dt
        FROM essentials.office_swearing_in sw
       WHERE sw.office_id = s.office_id AND sw.basis = 'statute'
    ) w ON true
   WHERE w.cnt IS DISTINCT FROM 1 OR w.dt IS DISTINCT FROM s.seat_date;
  IF bad IS NOT NULL THEN
    RAISE EXCEPTION 'CC_0563 P7: a seat date is not the single statutory date of its office — %', bad;
  END IF;

  -- P8 — production still shows the predecessor this file names, on an open-ended term. "The
  --      holder" is pinned by id, so a seat that changed hands since this file was written stops.
  SELECT string_agg(s.office_id::text || ': expected ' || s.expect_holder::text, '; ') INTO bad
    FROM cc0563_seatings s
   WHERE NOT EXISTS (
     SELECT 1 FROM essentials.office_terms t
      WHERE t.office_id = s.office_id AND t.politician_id = s.expect_holder AND t.term_end IS NULL);
  IF bad IS NOT NULL THEN
    RAISE EXCEPTION 'CC_0563 P8: a chair does not hold the member this file names on an open term — %', bad;
  END IF;

  -- P9 — neither office already carries a term starting on the handover day, and neither winner
  --      is already seated into it.
  SELECT count(*) INTO n
    FROM cc0563_seatings s
    JOIN essentials.office_terms t ON t.office_id = s.office_id AND t.term_start = s.seat_date;
  IF n <> 0 THEN
    RAISE EXCEPTION 'CC_0563 P9: % office(s) already carry a term starting on the handover day', n;
  END IF;
  SELECT count(*) INTO n
    FROM cc0563_seatings s
    JOIN essentials.office_terms t ON t.office_id = s.office_id AND t.politician_id = s.politician_id;
  IF n <> 0 THEN
    RAISE EXCEPTION 'CC_0563 P9: % winner(s) already hold a term on the office being seated', n;
  END IF;
END
$cc0563p$;

-- ─── Baselines captured IN the transaction, not typed ──────────────────────────────────────

CREATE TEMP TABLE cc0563_before AS
  SELECT (SELECT count(*) FROM essentials.offices WHERE is_vacant) AS vacant_offices,
         (SELECT count(*) FROM essentials.office_terms) AS terms;

-- ─── Write: the count ──────────────────────────────────────────────────────────────────────

UPDATE essentials.race_candidates rc
   SET result             = c.outcome,
       result_certainty   = 'certified',
       result_recorded_at = now(),
       result_source      = 'Certified by BOTH counties that share this district: Kern County '
                         || 'Statement of Votes Cast, canvass certified by the County '
                         || 'Clerk/Registrar of Voters on 2026-11-30 under Elections Code s 15300 '
                         || 'et seq. (' || c.kern_votes::text || ' votes), plus Los Angeles '
                         || 'County, certified 2026-11-27 (' || c.la_votes::text || ' votes) = '
                         || c.votes::text || ' votes, rank ' || c.rank::text || '. (CC_0563)'
  FROM cc0563_results c
 WHERE rc.id = c.rc_id;

-- ─── Incumbency, decided before the tenure is written ──────────────────────────────────────

-- @incumbency-decision: gated — writes two new open-ended terms from 2026-12-11 and, through
-- seat_officeholder, closes two predecessors' open terms at 2026-12-10.
--
-- 🔴 SCOPED TO BOTH SIDES. seat_officeholder closes the predecessor for us, so naming only the
--    two arrivals would move Buffalo's and Hughes's dates without this gate ever looking at them.
--    The plan is derived from the seatings table rather than retyped, so the two cannot drift.
--
-- ⚠ THE EXPECTED ANSWER HERE IS "NOTHING MOVED", AND THAT IS NOT A REASON TO SKIP THE GATE.
--   Every date this file writes falls AFTER 2026-11-03, so no term gains or loses cover of the
--   election day: the two predecessors still cover it (they close on 12-10), and the two
--   arrivals still do not (they begin on 12-11). That is a claim about dates, and this gate is
--   what checks it at apply time instead of asserting it in a comment.

CREATE TEMP TABLE cc0563_plan ON COMMIT DROP AS
  SELECT politician_id FROM cc0563_seatings
  UNION
  SELECT expect_holder FROM cc0563_seatings;

CREATE TEMP TABLE incumbency_before ON COMMIT DROP AS
SELECT rc.id              AS race_candidate_id,
       rc.politician_id,
       rc.is_incumbent    AS stored,
       EXISTS (SELECT 1 FROM essentials.office_terms t
                 JOIN essentials.offices o2 ON o2.id = t.office_id
                WHERE t.politician_id = rc.politician_id
                  AND (t.office_id = r.office_id
                       OR (r.seats > 1 AND ro.chamber_id IS NOT NULL AND o2.chamber_id = ro.chamber_id))
                  AND (t.term_start IS NULL OR t.term_start <= e.election_date)
                  AND (t.term_end   IS NULL OR t.term_end   >= e.election_date)
              )            AS expected
  FROM essentials.race_candidates rc
  JOIN essentials.races     r  ON r.id  = rc.race_id
  JOIN essentials.offices   ro ON ro.id = r.office_id
  JOIN essentials.elections e  ON e.id  = r.election_id
 WHERE e.election_date >= CURRENT_DATE - INTERVAL '1 year'
   AND rc.politician_id IS NOT NULL
   AND rc.politician_id IN (SELECT politician_id FROM cc0563_plan);

-- ─── Write: the tenure ─────────────────────────────────────────────────────────────────────

DO $cc0563w$
DECLARE
  r record; n int := 0;
BEGIN
  FOR r IN SELECT * FROM cc0563_seatings ORDER BY office_id LOOP
    PERFORM essentials.seat_officeholder(
      r.office_id,
      r.politician_id,
      r.seat_date,
      'CC_0563: 2026-11-03 California general, single-seat office shared between Los Angeles and '
        || 'Kern counties; winner settled on the sum of both counties'' certified counts '
        || '(Kern certified 2026-11-30, Los Angeles 2026-11-27). Date from '
        || 'essentials.office_swearing_in.');
    n := n + 1;
  END LOOP;
  RAISE NOTICE 'CC_0563 seated % chair(s)', n;
END
$cc0563w$;

DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM cc0563_plan;
  SELECT count(DISTINCT politician_id), count(*) INTO v_people, v_scoped FROM incumbency_before;

  IF v_planned = 0 THEN
    RAISE EXCEPTION 'incumbency guard: the plan table is EMPTY, so this gate asserted nothing. '
      'Point it at the politicians whose office_terms rows this migration writes.';
  END IF;
  RAISE NOTICE 'incumbency guard: % person/people planned, % with a race row in the last year (% row(s))',
    v_planned, v_people, v_scoped;

  WITH after_state AS (
    SELECT rc.id              AS race_candidate_id,
           rc.is_incumbent    AS stored,
           EXISTS (SELECT 1 FROM essentials.office_terms t
                     JOIN essentials.offices o2 ON o2.id = t.office_id
                    WHERE t.politician_id = rc.politician_id
                      AND (t.office_id = r.office_id
                           OR (r.seats > 1 AND ro.chamber_id IS NOT NULL AND o2.chamber_id = ro.chamber_id))
                      AND (t.term_start IS NULL OR t.term_start <= e.election_date)
                      AND (t.term_end   IS NULL OR t.term_end   >= e.election_date)
                  )            AS expected
      FROM essentials.race_candidates rc
      JOIN essentials.races     r  ON r.id  = rc.race_id
      JOIN essentials.offices   ro ON ro.id = r.office_id
      JOIN essentials.elections e  ON e.id  = r.election_id
     WHERE rc.id IN (SELECT race_candidate_id FROM incumbency_before)
  ),
  cmp AS (
    SELECT b.race_candidate_id,
           b.politician_id,
           a.stored,
           a.expected,
           (b.stored IS DISTINCT FROM b.expected) AS drifted_before,
           (a.stored IS DISTINCT FROM a.expected) AS drifted_after
      FROM incumbency_before b
      JOIN after_state a USING (race_candidate_id)
  )
  SELECT count(*) FILTER (WHERE NOT c.drifted_before AND c.drifted_after),
         count(*) FILTER (WHERE c.drifted_before AND NOT c.drifted_after),
         string_agg(
           format('    %s — race_candidate %s says is_incumbent=%s, office_terms now say %s',
                  coalesce(p.full_name, '(unnamed)'), c.race_candidate_id, c.stored, c.expected),
           E'\n' ORDER BY coalesce(p.full_name, ''))
           FILTER (WHERE NOT c.drifted_before AND c.drifted_after)
    INTO v_created, v_repaired, v_detail
    FROM cmp c
    LEFT JOIN essentials.politicians p ON p.id = c.politician_id;

  IF v_repaired > 0 THEN
    RAISE NOTICE 'incumbency guard: % race row(s) that drifted BEFORE this migration now agree with office_terms', v_repaired;
  END IF;

  IF v_created > 0 THEN
    RAISE EXCEPTION E'incumbency guard: % race row(s) agreed with essentials.office_terms before this migration and contradict it now.\n%\n\nThis is what `check:incumbency` will say on the NEXT push to master, under somebody else''s name. Settle it here.\n  • Newcomer — the date is right and the race row is wrong. Set race_candidates.is_incumbent = false IN THIS MIGRATION.\n  • Re-elected — the race row is right and the DATE is wrong: you have written their latest term''s start as the start of their whole tenure. Leave term_start NULL, or write the real first term.\nThe two look identical from the predicate. Read the person. See CC_0396''s header for the worked split of seven such rows.',
      v_created, coalesce(v_detail, '    (no detail)');
  END IF;
END $$;

-- ─── Post-verify ───────────────────────────────────────────────────────────────────────────

DO $cc0563v$
DECLARE
  n int; bad text;
BEGIN
  -- V1 — the four results are present exactly as written, and no fifth row carries this source.
  SELECT count(*) INTO n
    FROM essentials.race_candidates rc
    JOIN cc0563_results c ON c.rc_id = rc.id
   WHERE rc.result = c.outcome
     AND rc.result_certainty = 'certified'
     AND rc.result_source LIKE '%(CC_0563)';
  IF n <> 4 THEN
    RAISE EXCEPTION 'CC_0563 V1: % of 4 results are present as written', n;
  END IF;
  SELECT count(*) INTO n FROM essentials.race_candidates WHERE result_source LIKE '%(CC_0563)';
  IF n <> 4 THEN
    RAISE EXCEPTION 'CC_0563 V1: % row(s) carry this file''s source, expected 4', n;
  END IF;

  -- V2 — the two terms exist, with the right person, on the right day, open-ended.
  SELECT count(*) INTO n
    FROM cc0563_seatings s
    JOIN essentials.office_terms t ON t.office_id = s.office_id
     AND t.politician_id = s.politician_id AND t.term_start = s.seat_date AND t.term_end IS NULL;
  IF n <> 2 THEN
    RAISE EXCEPTION 'CC_0563 V2: % of 2 terms are present as written', n;
  END IF;

  -- V3 — each predecessor ends exactly the day before. A GAP violates no constraint, which is
  --      why this is asserted rather than left to office_terms_no_overlap (the CC_0557 finding).
  SELECT string_agg(s.office_id::text || ': predecessor ends ' || coalesce(t.term_end::text, 'NULL'), '; ')
    INTO bad
    FROM cc0563_seatings s
    JOIN essentials.office_terms t ON t.office_id = s.office_id AND t.politician_id = s.expect_holder
   WHERE t.term_end IS DISTINCT FROM s.seat_date - 1;
  IF bad IS NOT NULL THEN
    RAISE EXCEPTION 'CC_0563 V3: a predecessor does not end the day before the new term — %', bad;
  END IF;

  -- V4 — exactly two terms added, and no vacancy flag moved. This file owes no flag and clears
  --      none; the December debt belongs to CC_0561 and CC_0562.
  SELECT count(*) INTO n FROM essentials.office_terms;
  IF n <> (SELECT terms FROM cc0563_before) + 2 THEN
    RAISE EXCEPTION 'CC_0563 V4: office_terms grew by %, expected 2',
      n - (SELECT terms FROM cc0563_before);
  END IF;
  SELECT count(*) INTO n FROM essentials.offices WHERE is_vacant;
  IF n <> (SELECT vacant_offices FROM cc0563_before) THEN
    RAISE EXCEPTION 'CC_0563 V4: vacant offices moved from % to %',
      (SELECT vacant_offices FROM cc0563_before), n;
  END IF;

  -- V5 — each office is covered by exactly one term on the handover day. Catches a predecessor
  --      emptied or left open by something this file never touched.
  SELECT count(*) INTO n
    FROM cc0563_seatings s
   WHERE (SELECT count(*) FROM essentials.office_terms t
           WHERE t.office_id = s.office_id
             AND t.term_start <= s.seat_date
             AND (t.term_end IS NULL OR t.term_end >= s.seat_date)) <> 1;
  IF n <> 0 THEN
    RAISE EXCEPTION 'CC_0563 V5: % office(s) are not covered by exactly one term on the handover day', n;
  END IF;

  -- V6 — and covered on the day BEFORE too, by the predecessor. A chair handed over cleanly
  --      must not go momentarily empty.
  SELECT count(*) INTO n
    FROM cc0563_seatings s
   WHERE (SELECT count(*) FROM essentials.office_terms t
           WHERE t.office_id = s.office_id
             AND t.politician_id = s.expect_holder
             AND t.term_start <= s.seat_date - 1
             AND (t.term_end IS NULL OR t.term_end >= s.seat_date - 1)) <> 1;
  IF n <> 0 THEN
    RAISE EXCEPTION 'CC_0563 V6: % predecessor(s) do not cover the day before the handover', n;
  END IF;
END
$cc0563v$;

COMMIT;
