-- CC_0564 — Rowland Unified Trustee Area 5, the Orange County half of a shared contest.
-- Records 2 candidacy results (1 won, 1 lost) and RE-SEATS the sitting member at 2026-12-11.
--
-- The third of the five cross-county contests CC_0558 left out, after CC_0563 took Kern's two.
-- Las Virgenes (Ventura) and Wrightwood CSD (San Bernardino) keep their hold.
--
-- ═════════════════════════════════════════════════════════════════════════════════════════════
-- THE COUNT
-- ═════════════════════════════════════════════════════════════════════════════════════════════
--
--   Rowland Unified School District, Governing Board Member, Trustee Area 5 (1 seat)
--     KEVIN T. HAYAKAWA      LA 4,237 + Orange 22 = 4,259   WON   (margin 2,737)
--     FALYNN LOVE THOMPSON   LA 1,507 + Orange 15 = 1,522   lost
--
-- 🟢 THIS IS A RE-ELECTION, NOT AN OPEN SEAT — the one in this wave's cross-county set that is.
--    Kevin Hayakawa already holds Trustee Area 5 on an open-ended term from 2022-12-01, so
--    `seat_officeholder` would REFUSE by default. `allow_reelect` is DERIVED per row from
--    `office_current_holder` rather than set to true by hand: that refusal is the guard on every
--    seat that changes hands, and hard-coding it would disarm the guard instead of satisfying it
--    (the CC_0559 rule). P9 asserts the derivation actually came out true.
--
-- 🟢 BOTH LOS ANGELES READINGS AGREE EXACTLY HERE, which is NOT what CC_0563 found. The county
--    total and the certified per-precinct file both give Hayakawa 4,237 and Thompson 1,507 over
--    6,588 ballots — this contest has no redacted single-ballot precinct. The CC_0563 warning
--    still stands in general; it simply does not bite on this row.
--
-- ═════════════════════════════════════════════════════════════════════════════════════════════
-- THE TWO SOURCES, AND THE ONE THAT IS WEAKER — SAID PLAINLY
-- ═════════════════════════════════════════════════════════════════════════════════════════════
--
-- LOS ANGELES — certified 2026-11-27, the Statement of Votes Cast this wave has used throughout.
-- Strong: a published certified document, already cross-read by `read-certified-sov.mjs`.
--
-- ORANGE — the Registrar of Voters' own results system (LiveVoterTurnout ENR), last updated
-- 2026-11-25 19:18:42. 🔴 **THERE IS NO SIGNED CERTIFICATE TO READ, AND THAT IS NOT THE SAME AS
-- KERN.** CC_0563 could quote a Certification of the Results of the Canvass under Elections Code
-- s 15300. Orange has NOT yet published its Statement of Votes for this election: the archive at
-- ocvote.gov/data/election-results-archives/archived-statement-of-votes stops at the June 2026
-- primary, and `fileadmin/live/gen2026/sov-web.pdf` is a true 404 while the June file
-- (`pri2026/sov-web.pdf`) returns 9.8 MB — so the probe works and the absence is real.
--
-- What IS established for Orange, each measured rather than assumed:
--   1. 🟢 THE ENR'S OWN LABEL FLIPPED. The element `lblOfficialResults` read "Unofficial Election
--      Results" in the Internet Archive's 2026-11-16 snapshot (data of 11/13 17:00) and reads
--      "Official Election Results" now (data of 11/25 19:18). ▶ The label was WATCHED HOLDING THE
--      OTHER VALUE, so it discriminates — it is not decorative text that always says "Official".
--   2. Orange's published reporting schedule says results are updated daily at 5 p.m.
--      "until certification". Updates stopped at the 11/25 posting.
--   3. The Secretary of State's unprocessed-ballots report, as of 2026-11-30 19:00, gives Orange
--      0 ballots remaining, 0 left to cure, Next Results Expected COMPLETED.
--      🟢 That column discriminates too: only 32 of 59 counties read COMPLETED, 5 still hold
--      ballots and most still have ballots to cure.
--
-- ▶ WHEN ORANGE PUBLISHES `gen2026/sov-web.pdf`, CHECK IT AGAINST THE 22 AND 15 BELOW. The file
--   records what was verifiable on 2026-12-01 and names the document that will supersede it.
--
-- ═════════════════════════════════════════════════════════════════════════════════════════════
-- 🔴🔴 WHY THE WEAKER SOURCE CANNOT REACH THE ANSWER — AND WHY THAT IS A GATE, NOT A COMMENT
-- ═════════════════════════════════════════════════════════════════════════════════════════════
--
-- Orange contributes **37 votes in total**. Los Angeles's CERTIFIED margin alone is **2,730**.
-- So no possible Orange figure — not a miscount, not a transcription slip, not the whole slice
-- reassigned to the loser — changes who won. P6 asserts exactly that, in SQL, over the pinned
-- numbers: the single-county margin must strictly exceed the other county's entire turnout.
--
-- ⚠ THIS IS A CLAIM ABOUT THIS CONTEST AND MUST NOT BE GENERALISED. It is false for both of
--   CC_0563's Kern contests — Antelope Valley CCD TA 2 had an LA margin of 49 against a Kern
--   turnout of 5,122, and there the certificate was the whole point. P6 is written so that a
--   later file copying this one on a closer contest FAILS rather than inherits the reasoning.
--
-- ⚠ P6 IS NOT A LICENCE TO RECORD ANYTHING. `result_certainty` is still `certified`, and it is
--   written on the strength of Los Angeles's certificate plus the three Orange measurements
--   above. P6 only establishes that the OUTCOME does not rest on the weaker half.
--
-- ═════════════════════════════════════════════════════════════════════════════════════════════
-- WHAT THIS FILE OVERWRITES
-- ═════════════════════════════════════════════════════════════════════════════════════════════
--
-- Nothing in `race_candidates`: both candidacies carry result NULL and P3 re-reads the table to
-- confirm it rather than trusting this header.
--
-- One `office_terms` row is closed, and it is the SEATED MEMBER'S OWN:
--   Rowland Unified TA 5 — Kevin Hayakawa (d1fca249-74be-4e94-926a-5bf52f57ab7d)
--                          term_start 2022-12-01, term_end NULL -> 2026-12-10
--   then a new open-ended term for the same person from 2026-12-11.
-- 🟢 His 2022 term STILL COVERS the 2026-11-03 election after this file runs, which is why the
--    incumbency gate below stays quiet: `race_candidates.is_incumbent` is true for him and
--    remains correct. Writing 2026-12-11 as the start of his TENURE would have been the
--    CC_0394 mistake; this writes it as the start of a new TERM and leaves the old one in place.
--
-- ⚠ The office is not flagged `is_vacant`, so no flag is cleared and V4 asserts the count holds.
--
-- Evidence: data/wave3-december-calls-2026/NOTES.md (section "ORANGE, 2026-12-01"),
--           data/wave3-december-calls-2026/orange-2026-12-01.json,
--           data/wave3-december-calls-2026/raw/oc-enr-rowland-2026-12-01.html

BEGIN;

-- ─── The pinned count ──────────────────────────────────────────────────────────────────────

CREATE TEMP TABLE cc0564_results (
  contest      text NOT NULL,
  race_id      uuid NOT NULL,
  rc_id        uuid PRIMARY KEY,
  ballot_name  text NOT NULL,
  la_votes     int  NOT NULL CHECK (la_votes >= 0),
  oc_votes     int  NOT NULL CHECK (oc_votes >= 0),
  votes        int  NOT NULL CHECK (votes    >= 0),
  rank         int  NOT NULL CHECK (rank >= 1),
  outcome      text NOT NULL CHECK (outcome IN ('won','lost'))
) ON COMMIT DROP;

INSERT INTO cc0564_results (contest, race_id, rc_id, ballot_name, la_votes, oc_votes, votes, rank, outcome) VALUES
  ('Rowland Unified - Trustee Area 5', 'faff7dd8-b96e-4216-b525-b67dba5c44b8'::uuid, '6eac6d49-672e-402a-a3f0-b571e4eea2c2'::uuid, 'KEVIN T. HAYAKAWA',    4237, 22, 4259, 1, 'won'),
  ('Rowland Unified - Trustee Area 5', 'faff7dd8-b96e-4216-b525-b67dba5c44b8'::uuid, '49a8fdef-2814-4362-a95c-d346e72ca911'::uuid, 'FALYNN LOVE THOMPSON', 1507, 15, 1522, 2, 'lost');

-- ─── The pinned seating, with allow_reelect DERIVED from production ────────────────────────

CREATE TEMP TABLE cc0564_seatings (
  office_id      uuid PRIMARY KEY,
  politician_id  uuid NOT NULL,
  rc_id          uuid NOT NULL,
  seat_date      date NOT NULL,
  expect_holder  uuid NOT NULL,
  allow_reelect  boolean NOT NULL
) ON COMMIT DROP;

INSERT INTO cc0564_seatings (office_id, politician_id, rc_id, seat_date, expect_holder, allow_reelect)
SELECT x.office_id, x.politician_id, x.rc_id, x.seat_date, x.expect_holder,
       -- 🔴 DERIVED, NOT ASSERTED. seat_officeholder refuses when the person already holds the
       --    seat, and that refusal guards every seat that CHANGES HANDS. Hard-coding true here
       --    would disarm it rather than satisfy it.
       (och.politician_id IS NOT DISTINCT FROM x.politician_id) AS allow_reelect
  FROM (VALUES
    ('9c2474d1-8f43-43cc-b375-b1ebd72b3030'::uuid, 'd1fca249-74be-4e94-926a-5bf52f57ab7d'::uuid,
     '6eac6d49-672e-402a-a3f0-b571e4eea2c2'::uuid, DATE '2026-12-11',
     'd1fca249-74be-4e94-926a-5bf52f57ab7d'::uuid)
  ) AS x(office_id, politician_id, rc_id, seat_date, expect_holder)
  LEFT JOIN essentials.office_current_holder och ON och.office_id = x.office_id;

-- ─── Pre-flight ────────────────────────────────────────────────────────────────────────────

DO $cc0564p$
DECLARE
  n int; d text; bad text;
BEGIN
  -- P1 — the selection is the two rows this file was written against, unchanged.
  SELECT count(*) INTO n FROM cc0564_results;
  IF n <> 2 THEN
    RAISE EXCEPTION 'CC_0564 P1: selection is % rows, expected 2', n;
  END IF;
  SELECT md5(string_agg(rc_id::text || '|' || outcome || '|' || la_votes || '|' || oc_votes, ',' ORDER BY rc_id::text))
    INTO d FROM cc0564_results;
  IF d <> '828eee3858c58c8e1fe633087ae07865' THEN
    RAISE EXCEPTION 'CC_0564 P1: selection digest is %, expected 828eee3858c58c8e1fe633087ae07865', d;
  END IF;

  -- P2 — the race is the single-seat 2026-11-03 contest on the pinned office, and the two
  --      candidacies are its WHOLE candidate set.
  SELECT string_agg(x.msg, '; ') INTO bad FROM (
    SELECT DISTINCT 'race ' || r.id || ': seats=' || r.seats || ', election=' || e.election_date
                 || ', office=' || coalesce(r.office_id::text, 'NULL') AS msg
      FROM cc0564_results c
      JOIN essentials.races r ON r.id = c.race_id
      JOIN essentials.elections e ON e.id = r.election_id
     WHERE r.seats <> 1
        OR e.election_date <> DATE '2026-11-03'
        OR NOT EXISTS (SELECT 1 FROM cc0564_seatings s WHERE s.office_id = r.office_id)
  ) x;
  IF bad IS NOT NULL THEN
    RAISE EXCEPTION 'CC_0564 P2: the race is not the single-seat 2026-11-03 contest on its pinned office — %', bad;
  END IF;
  SELECT count(*) INTO n
    FROM essentials.race_candidates rc
   WHERE rc.race_id IN (SELECT DISTINCT race_id FROM cc0564_results)
     AND rc.id NOT IN (SELECT rc_id FROM cc0564_results);
  IF n <> 0 THEN
    RAISE EXCEPTION 'CC_0564 P2: % candidacy(ies) in this race are not in the selection', n;
  END IF;

  -- P3 — nothing is overwritten. Re-reads race_candidates, never a snapshot (the CC_0562 finding).
  SELECT count(*) INTO n
    FROM essentials.race_candidates rc
    JOIN cc0564_results c ON c.rc_id = rc.id
   WHERE rc.result IS NOT NULL OR rc.result_certainty IS NOT NULL OR rc.result_source IS NOT NULL;
  IF n <> 0 THEN
    RAISE EXCEPTION 'CC_0564 P3: % of the 2 candidacies already carry a result', n;
  END IF;

  -- P4 — the outcome is RECOMPUTED from the combined votes, and a tie is refused.
  SELECT string_agg(y.msg, '; ') INTO bad FROM (
    SELECT c.ballot_name || ' pinned ' || c.outcome || ' at rank ' || c.rank
             || ', computed rank ' || x.computed AS msg
      FROM cc0564_results c
      JOIN (SELECT rc_id, rank() OVER (PARTITION BY race_id ORDER BY votes DESC) AS computed
              FROM cc0564_results) x ON x.rc_id = c.rc_id
     WHERE x.computed <> c.rank
        OR (c.rank = 1) <> (c.outcome = 'won')
  ) y;
  IF bad IS NOT NULL THEN
    RAISE EXCEPTION 'CC_0564 P4: a pinned outcome does not follow from the combined votes — %', bad;
  END IF;
  SELECT count(*) INTO n FROM (
    SELECT race_id FROM cc0564_results GROUP BY race_id, votes HAVING count(*) > 1
  ) t;
  IF n <> 0 THEN
    RAISE EXCEPTION 'CC_0564 P4: % tied vote total(s); a tie is not settled by this file', n;
  END IF;

  -- P5 — each county's slice sums to the combined total, and neither slice is empty.
  SELECT string_agg(c.ballot_name || ': ' || c.la_votes || '+' || c.oc_votes || '<>' || c.votes, '; ')
    INTO bad FROM cc0564_results c WHERE c.la_votes + c.oc_votes <> c.votes;
  IF bad IS NOT NULL THEN
    RAISE EXCEPTION 'CC_0564 P5: a combined total is not the sum of its two county slices — %', bad;
  END IF;
  SELECT count(*) INTO n FROM cc0564_results WHERE la_votes = 0 OR oc_votes = 0;
  IF n <> 0 THEN
    RAISE EXCEPTION 'CC_0564 P5: % row(s) carry an empty county slice; this file sums two counties', n;
  END IF;

  -- P6 — 🔴🔴 THE OUTCOME MUST NOT REST ON THE UNCERTIFIED SLICE. Los Angeles's certified margin
  --      alone must strictly exceed Orange's ENTIRE turnout, so no possible Orange figure can
  --      change the winner. This is what entitles the file to record a result while one county
  --      has published no certificate.
  --      ⚠ DO NOT COPY THIS GATE ONTO A CLOSER CONTEST EXPECTING IT TO PASS. It is false for both
  --      of CC_0563's Kern contests; written this way, a later file that inherits the reasoning
  --      without the arithmetic FAILS here instead of quietly assuming it.
  SELECT (MAX(la_votes) - MIN(la_votes)) <= SUM(oc_votes) INTO bad
    FROM cc0564_results;
  IF bad::boolean THEN
    RAISE EXCEPTION
      'CC_0564 P6: the Los Angeles margin (%) does not exceed Orange''s whole turnout (%), so the '
      'outcome depends on a county that has published no certificate. This file may not record it.',
      (SELECT MAX(la_votes) - MIN(la_votes) FROM cc0564_results),
      (SELECT SUM(oc_votes) FROM cc0564_results);
  END IF;

  -- P7 — the seating traces to a candidacy this file records as the winner of that office's race.
  SELECT count(*) INTO n
    FROM cc0564_seatings s
    JOIN cc0564_results c ON c.rc_id = s.rc_id AND c.outcome = 'won'
    JOIN essentials.race_candidates rc ON rc.id = s.rc_id AND rc.politician_id = s.politician_id
    JOIN essentials.races r ON r.id = rc.race_id AND r.office_id = s.office_id;
  IF n <> (SELECT count(*) FROM cc0564_seatings) THEN
    RAISE EXCEPTION 'CC_0564 P7: only % of % seatings trace to a winning candidacy on that office',
      n, (SELECT count(*) FROM cc0564_seatings);
  END IF;

  -- P8 — the seat date is the office's single statutory date. `sw.date <> s.seat_date` would pass
  --      vacuously on a missing row, because NULL <> date is NULL (the CC_0559 finding).
  SELECT string_agg(s.office_id::text || ': ' || coalesce(w.cnt::text, '0') || ' statutory date(s)', '; ')
    INTO bad
    FROM cc0564_seatings s
    LEFT JOIN LATERAL (
      SELECT count(DISTINCT sw.swearing_in_date) AS cnt, min(sw.swearing_in_date) AS dt
        FROM essentials.office_swearing_in sw
       WHERE sw.office_id = s.office_id AND sw.basis = 'statute'
    ) w ON true
   WHERE w.cnt IS DISTINCT FROM 1 OR w.dt IS DISTINCT FROM s.seat_date;
  IF bad IS NOT NULL THEN
    RAISE EXCEPTION 'CC_0564 P8: the seat date is not the single statutory date of its office — %', bad;
  END IF;

  -- P9 — production still shows the member this file names, on an open term; and because that
  --      member IS the winner, the derived allow_reelect must have come out true. A file that
  --      derived false here would be re-seating somebody who does not hold the seat.
  SELECT string_agg(s.office_id::text || ': expected ' || s.expect_holder::text, '; ') INTO bad
    FROM cc0564_seatings s
   WHERE NOT EXISTS (
     SELECT 1 FROM essentials.office_terms t
      WHERE t.office_id = s.office_id AND t.politician_id = s.expect_holder AND t.term_end IS NULL);
  IF bad IS NOT NULL THEN
    RAISE EXCEPTION 'CC_0564 P9: the chair does not hold the member this file names on an open term — %', bad;
  END IF;
  SELECT count(*) INTO n FROM cc0564_seatings WHERE politician_id = expect_holder AND NOT allow_reelect;
  IF n <> 0 THEN
    RAISE EXCEPTION 'CC_0564 P9: % re-election(s) derived allow_reelect = false; seat_officeholder would refuse', n;
  END IF;

  -- P10 — the office does not already carry a term starting on the handover day.
  SELECT count(*) INTO n
    FROM cc0564_seatings s
    JOIN essentials.office_terms t ON t.office_id = s.office_id AND t.term_start = s.seat_date;
  IF n <> 0 THEN
    RAISE EXCEPTION 'CC_0564 P10: % office(s) already carry a term starting on the handover day', n;
  END IF;
END
$cc0564p$;

-- ─── Baselines captured IN the transaction, not typed ──────────────────────────────────────

CREATE TEMP TABLE cc0564_before AS
  SELECT (SELECT count(*) FROM essentials.offices WHERE is_vacant) AS vacant_offices,
         (SELECT count(*) FROM essentials.office_terms) AS terms,
         (SELECT count(*) FROM essentials.office_terms t
            JOIN cc0564_seatings s ON s.office_id = t.office_id
           WHERE t.politician_id = s.politician_id) AS member_terms_on_seat;

-- ─── Write: the count ──────────────────────────────────────────────────────────────────────

UPDATE essentials.race_candidates rc
   SET result             = c.outcome,
       result_certainty   = 'certified',
       result_recorded_at = now(),
       result_source      = 'Shared district, both counties summed: Los Angeles County certified '
                         || 'Statement of Votes Cast, certified 2026-11-27 (' || c.la_votes::text
                         || ' votes), plus Orange County Registrar of Voters official results '
                         || '(ocvote.gov ENR, posted 2026-11-25, labelled Official Election '
                         || 'Results; Secretary of State records Orange COMPLETED with 0 ballots '
                         || 'remaining and 0 to cure) (' || c.oc_votes::text || ' votes) = '
                         || c.votes::text || ' votes, rank ' || c.rank::text || '. Orange had not '
                         || 'yet published its Statement of Votes; the Los Angeles margin alone '
                         || 'exceeds Orange''s whole turnout, so the outcome does not depend on '
                         || 'it. (CC_0564)'
  FROM cc0564_results c
 WHERE rc.id = c.rc_id;

-- ─── Incumbency, decided before the tenure is written ──────────────────────────────────────

-- @incumbency-decision: gated — re-seats the SITTING member on a new term from 2026-12-11 and,
-- through seat_officeholder, closes his own 2022-12-01 term at 2026-12-10.
--
-- 🔴 THIS IS THE RE-ELECTED CASE THE TEMPLATE WARNS ABOUT, so the gate is not a formality. The
--    2022 term is CLOSED, not restarted, so it still covers 2026-11-03 and his
--    `is_incumbent = true` stays correct. Writing 2026-12-11 as the start of his TENURE would be
--    the CC_0394 mistake; this writes it as the start of a new TERM.
-- 🔴 SCOPED TO BOTH SIDES even though they are the same person here, so that the scope is right
--    if this file is ever used as a model for a seat that changes hands.

CREATE TEMP TABLE cc0564_plan ON COMMIT DROP AS
  SELECT politician_id FROM cc0564_seatings
  UNION
  SELECT expect_holder FROM cc0564_seatings;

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
   AND rc.politician_id IN (SELECT politician_id FROM cc0564_plan);

-- ─── Write: the tenure ─────────────────────────────────────────────────────────────────────

DO $cc0564w$
DECLARE
  r record; n int := 0;
BEGIN
  FOR r IN SELECT * FROM cc0564_seatings ORDER BY office_id LOOP
    PERFORM essentials.seat_officeholder(
      r.office_id,
      r.politician_id,
      r.seat_date,
      'CC_0564: 2026-11-03 California general, single-seat office shared between Los Angeles and '
        || 'Orange counties; winner settled on the sum of both counties'' counts (Los Angeles '
        || 'certified 2026-11-27; Orange official results posted 2026-11-25). Sitting member '
        || 're-elected — this is a new term, not the start of his tenure. Date from '
        || 'essentials.office_swearing_in.',
      p_allow_reelection => r.allow_reelect);
    n := n + 1;
  END LOOP;
  RAISE NOTICE 'CC_0564 seated % chair(s)', n;
END
$cc0564w$;

DO $$
DECLARE
  v_planned int; v_scoped int; v_people int; v_created int; v_repaired int; v_detail text;
BEGIN
  SELECT count(*) INTO v_planned FROM cc0564_plan;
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
    SELECT b.race_candidate_id, b.politician_id, a.stored, a.expected,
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

DO $cc0564v$
DECLARE
  n int; bad text;
BEGIN
  -- V1 — the two results are present as written, and no third row carries this source.
  SELECT count(*) INTO n
    FROM essentials.race_candidates rc
    JOIN cc0564_results c ON c.rc_id = rc.id
   WHERE rc.result = c.outcome
     AND rc.result_certainty = 'certified'
     AND rc.result_source LIKE '%(CC_0564)';
  IF n <> 2 THEN
    RAISE EXCEPTION 'CC_0564 V1: % of 2 results are present as written', n;
  END IF;
  SELECT count(*) INTO n FROM essentials.race_candidates WHERE result_source LIKE '%(CC_0564)';
  IF n <> 2 THEN
    RAISE EXCEPTION 'CC_0564 V1: % row(s) carry this file''s source, expected 2', n;
  END IF;

  -- V2 — the new term exists, right person, right day, open-ended.
  SELECT count(*) INTO n
    FROM cc0564_seatings s
    JOIN essentials.office_terms t ON t.office_id = s.office_id
     AND t.politician_id = s.politician_id AND t.term_start = s.seat_date AND t.term_end IS NULL;
  IF n <> 1 THEN
    RAISE EXCEPTION 'CC_0564 V2: % of 1 terms are present as written', n;
  END IF;

  -- V3 — the OLD term is closed exactly the day before. For a re-election both terms belong to
  --      the same person, so this is pinned by term_start as well — otherwise the new row would
  --      satisfy the predecessor test and the gate would pass over the wrong row.
  SELECT string_agg(s.office_id::text || ': old term ends ' || coalesce(t.term_end::text, 'NULL'), '; ')
    INTO bad
    FROM cc0564_seatings s
    JOIN essentials.office_terms t ON t.office_id = s.office_id
     AND t.politician_id = s.expect_holder AND t.term_start < s.seat_date
   WHERE t.term_end IS DISTINCT FROM s.seat_date - 1;
  IF bad IS NOT NULL THEN
    RAISE EXCEPTION 'CC_0564 V3: the closed term does not end the day before the new one — %', bad;
  END IF;

  -- V4 — exactly one term added, and no vacancy flag moved anywhere in the repo.
  SELECT count(*) INTO n FROM essentials.office_terms;
  IF n <> (SELECT terms FROM cc0564_before) + 1 THEN
    RAISE EXCEPTION 'CC_0564 V4: office_terms grew by %, expected 1',
      n - (SELECT terms FROM cc0564_before);
  END IF;
  SELECT count(*) INTO n FROM essentials.offices WHERE is_vacant;
  IF n <> (SELECT vacant_offices FROM cc0564_before) THEN
    RAISE EXCEPTION 'CC_0564 V4: vacant offices moved from % to %',
      (SELECT vacant_offices FROM cc0564_before), n;
  END IF;

  -- V5 — 🔴 THE TENURE IS NOT BROKEN AND NOT DUPLICATED. A repeat call with a different date and
  --      allow_reelection would create a THIRD term and every count above still passes, because
  --      office_terms grew by one either way. This pins the member's term count on this seat.
  SELECT count(*) INTO n
    FROM essentials.office_terms t
    JOIN cc0564_seatings s ON s.office_id = t.office_id
   WHERE t.politician_id = s.politician_id;
  IF n <> (SELECT member_terms_on_seat FROM cc0564_before) + 1 THEN
    RAISE EXCEPTION 'CC_0564 V5: the member now holds % term(s) on this seat, expected %',
      n, (SELECT member_terms_on_seat FROM cc0564_before) + 1;
  END IF;

  -- V6 — the office is covered by exactly one term on the handover day.
  SELECT count(*) INTO n
    FROM cc0564_seatings s
   WHERE (SELECT count(*) FROM essentials.office_terms t
           WHERE t.office_id = s.office_id
             AND t.term_start <= s.seat_date
             AND (t.term_end IS NULL OR t.term_end >= s.seat_date)) <> 1;
  IF n <> 0 THEN
    RAISE EXCEPTION 'CC_0564 V6: % office(s) are not covered by exactly one term on the handover day', n;
  END IF;

  -- V7 — and on the day BEFORE, by the member's own earlier term. A handover must not leave the
  --      seat momentarily empty, and for a re-election that gap is invisible to every count.
  SELECT count(*) INTO n
    FROM cc0564_seatings s
   WHERE (SELECT count(*) FROM essentials.office_terms t
           WHERE t.office_id = s.office_id
             AND t.politician_id = s.expect_holder
             AND t.term_start <= s.seat_date - 1
             AND (t.term_end IS NULL OR t.term_end >= s.seat_date - 1)) <> 1;
  IF n <> 0 THEN
    RAISE EXCEPTION 'CC_0564 V7: % predecessor term(s) do not cover the day before the handover', n;
  END IF;
END
$cc0564v$;

COMMIT;
