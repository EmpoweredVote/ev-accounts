-- CC_0565 — Wrightwood Community Services District, the last of the Los Angeles / San Bernardino
-- shared contests. Records 5 candidacy results (3 won, 2 lost) and seats 3 directors at 2026-12-04.
--
-- 🔴🔴 THE NEAREST HANDOVER IN THE WHOLE WAVE. This board changes hands on 2026-12-04, not
--    2026-12-11 like the rest of the December pass. Cal. Gov. Code § 61042(a): "Directors shall
--    take office at noon on the first Friday in December following their election."
--
-- Last of the five CC_0558 held back (CC_0563 took Kern's two, CC_0564 Orange's one). Only Las
-- Virgenes (Ventura) remains, plus Lynwood's two-vote margin.
--
-- ═════════════════════════════════════════════════════════════════════════════════════════════
-- 🔴🔴 THE NUMBERS ON FILE WERE STALE, AND SAN BERNARDINO HAS SINCE CERTIFIED
-- ═════════════════════════════════════════════════════════════════════════════════════════════
--
-- This contest was held because "the state reports San Bernardino COMPLETED while the county's
-- own page still reads Final Unofficial Election Night Results, Summary Report #5". That is now
-- resolved, and NOT by the county agreeing with the old numbers: the county's results system now
-- says **"Certified Final Results"**, and the word "Unofficial" appears on it zero times.
--
-- ⚠ EVERY FIGURE MOVED. `analysis-2026-11-30.json` summed San Bernardino's ELECTION-NIGHT report
--   (Summary Report #5, 1,309 ballots) with Los Angeles. That is arithmetically confirmed — its
--   DeGroot 624 is exactly 585 + 39 — and it is why the file on disk reads a 99-vote margin.
--   The certified San Bernardino count is far larger, and the margin is **102**, not 99.
--
--   candidate                 San Bernardino    Los Angeles    combined    was (stale)
--   ERIN C. DEGROOT                      969             39       1,008   624   WON
--   WES ZUBER                            766             25         791   526   WON
--   RUSS DREW                            719             35         754   517   WON
--   DAVID E. SCHOENWETTER                632             20         652   418   lost
--   JASON AGRAZ                          508             24         532   364   lost
--
-- 🟢 THE WINNER SET DID NOT MOVE, and the ranks did not either. The stale numbers happened to
--    give the right answer; they were not the right numbers. ▶ A held contest must be RE-READ,
--    never re-summed from the snapshot that prompted the hold.
--
-- ⚠ SAN BERNARDINO PUBLISHES TWO ROWS OUR DATA DOES NOT HAVE, with identical figures: a generic
--   `Write-in` 457 and a named `CHAD KEEL` 457 (identical component parts, [0,362,95,0] both).
--   The county's own percentage base counts both, which is why its percentages sum past 100.
--   Neither is in `race_candidates`. 🔴 **P6 EXISTS FOR THIS**: it pins the highest vote total
--   held by anyone NOT in our selection and asserts it cannot reach a seat. The usual P2 arm
--   asks whether OUR table has an extra row; this asks whether the COUNTY has a candidate we
--   never recorded, which is the opposite failure and invisible to P2.
--
-- ═════════════════════════════════════════════════════════════════════════════════════════════
-- WHICH THREE CHAIRS ARE UP — SOURCED, NOT COUNTED
-- ═════════════════════════════════════════════════════════════════════════════════════════════
--
-- 🔴 "SEAT THE OLDEST term_start" IS THE RULE CC_0437 BROKE AT EL MONTE. The date does not
--    discriminate; the source does. Two independent sources agree here:
--
--   1. The DISTRICT'S OWN BOARD PAGE (wrightwoodcsd.org/our-team) prints every director's term:
--        David E. Schoenwetter   08/06/2025 – 12/06/2026   ← up
--        Erin DeGroot            05/07/2025 – 12/06/2026   ← up
--        Alexis Claiborne        12/06/2022 – 12/06/2026   ← up
--        Rick Christensen        12/06/2024 – 12/06/2028
--        Martha McFauls          12/06/2024 – 12/06/2028
--   2. SAN BERNARDINO'S "List of Offices Up for Election" (Report_OfficesUpForElection.pdf,
--      page 8): "Wrightwood Community Services District, Member, Board of Directors — 3 — 4".
--      🟢 Its Short Term column DISCRIMINATES — Thunderbird County Water and Yucca Valley Airport
--      each carry a separate "(Short Term)" row with a 2-year term — so Wrightwood having none
--      is a measurement: all three seats are full four-year terms, and no short term is hiding.
--
--   ▶ Three named chairs, and an independent count of three. Christensen and McFauls are NOT up
--     and this file must not touch them (V5 asserts it).
--
-- ⚠ THE DISTRICT SAYS ITS TERMS END 12/06/2026 AND WE SEAT ON 12/04. The statute governs and we
--   already hold it: `office_swearing_in.rule_id = 'ca-gov-61042'`, basis `statute`,
--   2026-12-04 — the first Friday in December. The district's 12/06 is its own convention
--   (its 2022 and 2024 terms also start on the 6th). This file does not change the district's
--   mind and does not restate our own date; P7 reads it from the table.
-- ⚠ A RELATED PRE-EXISTING DIFFERENCE IS LEFT ALONE: our December term_starts for this board are
--   2022-12-01 and 2024-12-01 where the district prints 12/06. The two 2025 APPOINTMENT dates
--   match exactly (05/07 and 08/06), so it is only the December convention that differs. Fixing
--   it is not this file's business; it is recorded so the next reader does not call it a finding.
--
-- 🔴 `office_swearing_in` IS ON THE OFFICE THE RACE HANGS OFF, NOT ON EVERY CHAIR. Four of this
--    board's five Director rows carry no statutory date at all. P7 therefore asks for the
--    statutory date of the BODY and that the body publishes exactly one — written as
--    `sw.swearing_in_date <> s.seat_date` it would pass vacuously on the four, because
--    NULL <> date is NULL (the CC_0559 finding).
--
-- ═════════════════════════════════════════════════════════════════════════════════════════════
-- THE SEAT ASSIGNMENT — WHAT IS EVIDENCED AND WHAT IS NOT
-- ═════════════════════════════════════════════════════════════════════════════════════════════
--
-- Three chairs are freed and three winners arrive. Following CC_0557/CC_0559's ruling of
-- 2026-11-30, in order:
--
--   1. 🟢 EVIDENCED — a re-elected sitting member keeps the chair they already hold.
--      Erin DeGroot holds 7a2adc81 and was re-elected, so she stays in it. `allow_reelect` is
--      DERIVED from `office_current_holder`, never hard-coded: seat_officeholder's refusal is
--      the guard on the two chairs that DO change hands, and hard-coding it would disarm them.
--   2. (not reached — two newcomers arrive, not one)
--   3. 🔴 **NOT EVIDENCED. THE SET IS SOURCED; THIS PAIRING IS NOT.** Russ Drew and Wes Zuber
--      are two newcomers arriving into two free chairs, and nothing says which takes which,
--      because at an at-large board it is not a fact — the seats have no public identity. They
--      are paired by the declared rule: arriving person's full name ascending against free
--      office id ascending.
--        Russ Drew -> 25a12bc5… (Alexis Claiborne vacates)
--        Wes Zuber -> b3fb1b74… (David E. Schoenwetter vacates)
--      Deterministic, repeatable and deliberately meaningless. **Said out loud here so nobody
--      later reads a tidy row as a sourced one.**
--
-- ⚠ SAN BERNARDINO'S OWN ROSTER IS STALE AND IS NOT EVIDENCE AGAINST THIS. Its elected-officials
--   page lists McFauls, Claiborne, VACANCY, Christensen, DeGroot — no Schoenwetter. That is the
--   vacancy he was appointed to fill on 2025-08-06; the county has not updated. The district's
--   own page, which does list him with a term, is the better source and agrees with our data.
--
-- ═════════════════════════════════════════════════════════════════════════════════════════════
-- WHAT THIS FILE OVERWRITES
-- ═════════════════════════════════════════════════════════════════════════════════════════════
--
-- Nothing in `race_candidates`: all five carry result NULL and P3 re-reads the table to confirm.
-- Three `office_terms` rows are closed at 2026-12-03, their old values recorded here:
--   25a12bc5… Alexis Claiborne       (8ddcdfbf-1604-54ce-9975-0cfa4f505e35) 2022-12-01, NULL -> 2026-12-03
--   7a2adc81… Erin C. DeGroot        (c1488832-9356-5fce-a141-01b49125032c) 2025-05-07, NULL -> 2026-12-03
--   b3fb1b74… David E. Schoenwetter  (2ce2810a-25ae-5f59-9347-028ee0c82a62) 2025-08-06, NULL -> 2026-12-03
-- Christensen (85cfcc23…) and McFauls (aa2ebeff…) are NOT touched. V5 asserts it.
-- No office on this board is flagged `is_vacant`, so no flag is cleared and V4 holds the count.
--
-- Evidence: data/wave3-december-calls-2026/NOTES.md (section "SAN BERNARDINO, 2026-12-01"),
--           data/wave3-december-calls-2026/sanbernardino-2026-12-01.json,
--           data/wave3-december-calls-2026/raw/sb-enr-wrightwood-2026-12-01.html,
--           data/wave3-december-calls-2026/raw/sb-offices-up-2026-p8.txt

BEGIN;

-- ─── The pinned count ──────────────────────────────────────────────────────────────────────

CREATE TEMP TABLE cc0565_results (
  race_id      uuid NOT NULL,
  rc_id        uuid PRIMARY KEY,
  ballot_name  text NOT NULL,
  sb_votes     int  NOT NULL CHECK (sb_votes >= 0),
  la_votes     int  NOT NULL CHECK (la_votes >= 0),
  votes        int  NOT NULL CHECK (votes    >= 0),
  rank         int  NOT NULL CHECK (rank >= 1),
  outcome      text NOT NULL CHECK (outcome IN ('won','lost'))
) ON COMMIT DROP;

INSERT INTO cc0565_results (race_id, rc_id, ballot_name, sb_votes, la_votes, votes, rank, outcome) VALUES
  ('5c81536d-9f07-5401-a11b-2c3e2d482df3'::uuid, '54733b5c-96dd-4755-8d7b-d20676f891ff'::uuid, 'ERIN C. DEGROOT',       969, 39, 1008, 1, 'won'),
  ('5c81536d-9f07-5401-a11b-2c3e2d482df3'::uuid, 'e628a802-df9e-42c5-be14-e4741453c5ad'::uuid, 'WES ZUBER',             766, 25,  791, 2, 'won'),
  ('5c81536d-9f07-5401-a11b-2c3e2d482df3'::uuid, 'a7c748d8-d0c5-492e-9537-8cf3157d106e'::uuid, 'RUSS DREW',             719, 35,  754, 3, 'won'),
  ('5c81536d-9f07-5401-a11b-2c3e2d482df3'::uuid, '23a6d5a6-dbe2-4c71-8dbd-1ac09d0ab3ac'::uuid, 'DAVID E. SCHOENWETTER', 632, 20,  652, 4, 'lost'),
  ('5c81536d-9f07-5401-a11b-2c3e2d482df3'::uuid, '8defabdf-6ea2-4ffb-b443-1e2d74838f42'::uuid, 'JASON AGRAZ',           508, 24,  532, 5, 'lost');

-- 🔴 The highest vote total held by anyone NOT in our candidate set. San Bernardino publishes a
--    named write-in (CHAD KEEL, 457) and a generic Write-in row with the same 457. P6 asserts
--    this cannot reach a seat. Pinned rather than derived, because our tables cannot see it.
CREATE TEMP TABLE cc0565_excluded (
  who    text PRIMARY KEY,
  votes  int NOT NULL CHECK (votes >= 0)
) ON COMMIT DROP;
INSERT INTO cc0565_excluded (who, votes) VALUES
  ('CHAD KEEL (named write-in, San Bernardino)', 457),
  ('Write-in (generic row, San Bernardino)',     457);

-- ─── The pinned seatings ───────────────────────────────────────────────────────────────────

CREATE TEMP TABLE cc0565_seatings (
  office_id      uuid PRIMARY KEY,
  politician_id  uuid NOT NULL,
  rc_id          uuid NOT NULL,
  seat_date      date NOT NULL,
  expect_holder  uuid NOT NULL,
  basis          text NOT NULL CHECK (basis IN ('re-elected-keeps-chair','paired-by-rule')),
  allow_reelect  boolean NOT NULL
) ON COMMIT DROP;

INSERT INTO cc0565_seatings (office_id, politician_id, rc_id, seat_date, expect_holder, basis, allow_reelect)
SELECT x.office_id, x.politician_id, x.rc_id, x.seat_date, x.expect_holder, x.basis,
       (och.politician_id IS NOT DISTINCT FROM x.politician_id) AS allow_reelect
  FROM (VALUES
    -- Erin DeGroot keeps the chair she already holds — EVIDENCED.
    ('7a2adc81-6487-56cf-906b-21c44fed6b3f'::uuid, 'c1488832-9356-5fce-a141-01b49125032c'::uuid,
     '54733b5c-96dd-4755-8d7b-d20676f891ff'::uuid, DATE '2026-12-04',
     'c1488832-9356-5fce-a141-01b49125032c'::uuid, 're-elected-keeps-chair'),
    -- Russ Drew into Alexis Claiborne's chair — the SET is evidenced, THIS PAIRING IS NOT.
    ('25a12bc5-e862-5f97-8b78-1ef83fd26da7'::uuid, '657df1a7-713f-4391-bf64-92c04abc7d6e'::uuid,
     'a7c748d8-d0c5-492e-9537-8cf3157d106e'::uuid, DATE '2026-12-04',
     '8ddcdfbf-1604-54ce-9975-0cfa4f505e35'::uuid, 'paired-by-rule'),
    -- Wes Zuber into David E. Schoenwetter's chair — the SET is evidenced, THIS PAIRING IS NOT.
    ('b3fb1b74-3168-5eaa-9f90-e059bee26fd0'::uuid, 'd5ce31ed-507f-4f26-b293-83036f48636e'::uuid,
     'e628a802-df9e-42c5-be14-e4741453c5ad'::uuid, DATE '2026-12-04',
     '2ce2810a-25ae-5f59-9347-028ee0c82a62'::uuid, 'paired-by-rule')
  ) AS x(office_id, politician_id, rc_id, seat_date, expect_holder, basis)
  LEFT JOIN essentials.office_current_holder och ON och.office_id = x.office_id;

-- The two chairs that are NOT up, captured so V5 can prove they were left alone.
CREATE TEMP TABLE cc0565_untouched AS
  SELECT t.office_id, t.politician_id, t.term_start, t.term_end
    FROM essentials.office_terms t
   WHERE t.office_id IN ('85cfcc23-479a-59c8-af3b-026fbd20ae87'::uuid,
                         'aa2ebeff-ab67-541e-b87c-e690a35779ca'::uuid);

-- ─── Pre-flight ────────────────────────────────────────────────────────────────────────────

DO $cc0565p$
DECLARE
  n int; d text; bad text; v_body uuid;
BEGIN
  -- P1 — the selection is the five rows this file was written against, unchanged.
  SELECT count(*) INTO n FROM cc0565_results;
  IF n <> 5 THEN
    RAISE EXCEPTION 'CC_0565 P1: selection is % rows, expected 5', n;
  END IF;
  SELECT md5(string_agg(rc_id::text || '|' || outcome || '|' || sb_votes || '|' || la_votes, ',' ORDER BY rc_id::text))
    INTO d FROM cc0565_results;
  IF d <> 'c79a8a5fa11620765874af458a7b18ad' THEN
    RAISE EXCEPTION 'CC_0565 P1: selection digest is %, expected c79a8a5fa11620765874af458a7b18ad', d;
  END IF;

  -- P2 — one race, three seats, 2026-11-03, hanging off a Wrightwood office; and the five
  --      candidacies are the WHOLE of what OUR table holds for it.
  SELECT string_agg(x.msg, '; ') INTO bad FROM (
    SELECT DISTINCT 'race ' || r.id || ': seats=' || r.seats || ', election=' || e.election_date AS msg
      FROM cc0565_results c
      JOIN essentials.races r ON r.id = c.race_id
      JOIN essentials.elections e ON e.id = r.election_id
     WHERE r.seats <> 3 OR e.election_date <> DATE '2026-11-03'
  ) x;
  IF bad IS NOT NULL THEN
    RAISE EXCEPTION 'CC_0565 P2: the race is not the three-seat 2026-11-03 contest — %', bad;
  END IF;
  SELECT count(*) INTO n
    FROM essentials.race_candidates rc
   WHERE rc.race_id IN (SELECT DISTINCT race_id FROM cc0565_results)
     AND rc.id NOT IN (SELECT rc_id FROM cc0565_results);
  IF n <> 0 THEN
    RAISE EXCEPTION 'CC_0565 P2: % candidacy(ies) in this race are not in the selection', n;
  END IF;

  -- P3 — nothing is overwritten. Re-reads the table, never a snapshot.
  SELECT count(*) INTO n
    FROM essentials.race_candidates rc
    JOIN cc0565_results c ON c.rc_id = rc.id
   WHERE rc.result IS NOT NULL OR rc.result_certainty IS NOT NULL OR rc.result_source IS NOT NULL;
  IF n <> 0 THEN
    RAISE EXCEPTION 'CC_0565 P3: % of the 5 candidacies already carry a result', n;
  END IF;

  -- P4 — the outcome is RECOMPUTED from the combined votes over THREE seats, and a tie at the
  --      last seat is refused rather than resolved.
  SELECT string_agg(y.msg, '; ') INTO bad FROM (
    SELECT c.ballot_name || ' pinned ' || c.outcome || ' at rank ' || c.rank
             || ', computed rank ' || x.computed AS msg
      FROM cc0565_results c
      JOIN (SELECT rc_id, rank() OVER (PARTITION BY race_id ORDER BY votes DESC) AS computed
              FROM cc0565_results) x ON x.rc_id = c.rc_id
     WHERE x.computed <> c.rank
        OR (c.rank <= 3) <> (c.outcome = 'won')
  ) y;
  IF bad IS NOT NULL THEN
    RAISE EXCEPTION 'CC_0565 P4: a pinned outcome does not follow from the combined votes — %', bad;
  END IF;
  SELECT count(*) INTO n FROM (
    SELECT votes FROM cc0565_results GROUP BY votes HAVING count(*) > 1
  ) t;
  IF n <> 0 THEN
    RAISE EXCEPTION 'CC_0565 P4: % tied vote total(s); a tie at the last seat is not settled here', n;
  END IF;
  SELECT count(*) INTO n FROM cc0565_results WHERE outcome = 'won';
  IF n <> 3 THEN
    RAISE EXCEPTION 'CC_0565 P4: % winners recorded, expected 3', n;
  END IF;

  -- P5 — each county's slice sums to the combined total, and neither slice is empty.
  SELECT string_agg(c.ballot_name || ': ' || c.sb_votes || '+' || c.la_votes || '<>' || c.votes, '; ')
    INTO bad FROM cc0565_results c WHERE c.sb_votes + c.la_votes <> c.votes;
  IF bad IS NOT NULL THEN
    RAISE EXCEPTION 'CC_0565 P5: a combined total is not the sum of its two county slices — %', bad;
  END IF;
  SELECT count(*) INTO n FROM cc0565_results WHERE sb_votes = 0 OR la_votes = 0;
  IF n <> 0 THEN
    RAISE EXCEPTION 'CC_0565 P5: % row(s) carry an empty county slice; this file sums two counties', n;
  END IF;

  -- P6 — 🔴 A CANDIDATE THE COUNTY COUNTS AND WE DO NOT MUST NOT BE ABLE TO REACH A SEAT.
  --      P2's arm asks whether OUR table holds a row we did not pin; this asks the opposite, and
  --      P2 is blind to it. San Bernardino counts a named write-in our `race_candidates` has
  --      never held, so the question "could the people we are not ranking have won?" has to be
  --      asked explicitly.
  SELECT max(e.votes) INTO n FROM cc0565_excluded e;
  IF n >= (SELECT min(votes) FROM cc0565_results WHERE outcome = 'won') THEN
    RAISE EXCEPTION
      'CC_0565 P6: a candidate outside our selection has % vote(s), at or above the lowest winner '
      '(%). The winner set cannot be settled without recording them.',
      n, (SELECT min(votes) FROM cc0565_results WHERE outcome = 'won');
  END IF;

  -- P7 — the seat date is the BODY's single statutory date. 🔴 Four of this board's five chairs
  --      carry no office_swearing_in row at all, so a per-office test written as
  --      `sw.swearing_in_date <> s.seat_date` would pass vacuously on them (NULL <> date is NULL).
  SELECT o.district_id INTO v_body FROM essentials.offices o
   WHERE o.id = (SELECT office_id FROM cc0565_seatings ORDER BY office_id LIMIT 1);
  SELECT count(DISTINCT sw.swearing_in_date) INTO n
    FROM essentials.office_swearing_in sw
    JOIN essentials.offices o ON o.id = sw.office_id
   WHERE o.district_id = v_body AND sw.basis = 'statute';
  IF n <> 1 THEN
    RAISE EXCEPTION 'CC_0565 P7: the body publishes % distinct statutory date(s), expected exactly 1', n;
  END IF;
  SELECT string_agg(s.office_id::text || ' seats on ' || s.seat_date, '; ') INTO bad
    FROM cc0565_seatings s
   WHERE s.seat_date <> (SELECT min(sw.swearing_in_date)
                           FROM essentials.office_swearing_in sw
                           JOIN essentials.offices o ON o.id = sw.office_id
                          WHERE o.district_id = v_body AND sw.basis = 'statute');
  IF bad IS NOT NULL THEN
    RAISE EXCEPTION 'CC_0565 P7: a seat date is not the body''s statutory date — %', bad;
  END IF;

  -- P8 — all five offices belong to one body, and the board really has five chairs. A sixth
  --      Director row appearing would mean the board is not the one this file was written for.
  SELECT count(*) INTO n FROM essentials.offices WHERE district_id = v_body;
  IF n <> 5 THEN
    RAISE EXCEPTION 'CC_0565 P8: the board has % office(s), expected 5', n;
  END IF;
  SELECT count(*) INTO n FROM cc0565_seatings s
    JOIN essentials.offices o ON o.id = s.office_id AND o.district_id = v_body;
  IF n <> 3 THEN
    RAISE EXCEPTION 'CC_0565 P8: % of 3 seatings are on this board', n;
  END IF;

  -- P9 — every seating traces to a candidacy this file records as a WINNER of this race.
  SELECT count(*) INTO n
    FROM cc0565_seatings s
    JOIN cc0565_results c ON c.rc_id = s.rc_id AND c.outcome = 'won'
    JOIN essentials.race_candidates rc ON rc.id = s.rc_id AND rc.politician_id = s.politician_id;
  IF n <> 3 THEN
    RAISE EXCEPTION 'CC_0565 P9: only % of 3 seatings trace to a winning candidacy', n;
  END IF;
  SELECT count(DISTINCT politician_id) INTO n FROM cc0565_seatings;
  IF n <> 3 THEN
    RAISE EXCEPTION 'CC_0565 P9: the three seatings name % distinct people', n;
  END IF;

  -- P10 — production still shows each named predecessor on an open term, and the one re-election
  --       derived allow_reelect = true while the two changing hands derived false.
  SELECT string_agg(s.office_id::text || ': expected ' || s.expect_holder::text, '; ') INTO bad
    FROM cc0565_seatings s
   WHERE NOT EXISTS (
     SELECT 1 FROM essentials.office_terms t
      WHERE t.office_id = s.office_id AND t.politician_id = s.expect_holder AND t.term_end IS NULL);
  IF bad IS NOT NULL THEN
    RAISE EXCEPTION 'CC_0565 P10: a chair does not hold the member this file names on an open term — %', bad;
  END IF;
  SELECT count(*) INTO n FROM cc0565_seatings
   WHERE allow_reelect <> (politician_id = expect_holder);
  IF n <> 0 THEN
    RAISE EXCEPTION 'CC_0565 P10: % seating(s) derived allow_reelect inconsistently with who holds the chair', n;
  END IF;
  SELECT count(*) INTO n FROM cc0565_seatings WHERE allow_reelect;
  IF n <> 1 THEN
    RAISE EXCEPTION 'CC_0565 P10: % re-election(s) derived, expected exactly 1 (Erin DeGroot)', n;
  END IF;

  -- P11 — no office on this board already carries a term starting on the handover day.
  SELECT count(*) INTO n
    FROM essentials.office_terms t
    JOIN essentials.offices o ON o.id = t.office_id AND o.district_id = v_body
   WHERE t.term_start = DATE '2026-12-04';
  IF n <> 0 THEN
    RAISE EXCEPTION 'CC_0565 P11: % term(s) on this board already start on the handover day', n;
  END IF;
END
$cc0565p$;

-- ─── Baselines captured IN the transaction, not typed ──────────────────────────────────────

CREATE TEMP TABLE cc0565_before AS
  SELECT (SELECT count(*) FROM essentials.offices WHERE is_vacant) AS vacant_offices,
         (SELECT count(*) FROM essentials.office_terms) AS terms;

-- ─── Write: the count ──────────────────────────────────────────────────────────────────────

UPDATE essentials.race_candidates rc
   SET result             = c.outcome,
       result_certainty   = 'certified',
       result_recorded_at = now(),
       result_source      = 'Shared district, both counties certified and summed: San Bernardino '
                         || 'County Registrar of Voters certified final results, published '
                         || '2026-11-25 (' || c.sb_votes::text || ' votes), plus Los Angeles '
                         || 'County, certified 2026-11-27 (' || c.la_votes::text || ' votes) = '
                         || c.votes::text || ' votes, rank ' || c.rank::text || ' of 5 for 3 '
                         || 'seats. Supersedes the election-night Summary Report #5 figures this '
                         || 'wave held on. (CC_0565)'
  FROM cc0565_results c
 WHERE rc.id = c.rc_id;

-- ─── Incumbency, decided before the tenure is written ──────────────────────────────────────

-- @incumbency-decision: gated — writes three new open-ended terms from 2026-12-04 and, through
-- seat_officeholder, closes three predecessors' open terms at 2026-12-03.
--
-- 🔴 TWO OF THE FIVE CANDIDATES ARE SITTING MEMBERS (DeGroot re-elected, Schoenwetter defeated),
--    so this is both of the cases the template separates. Every closed term still covers
--    2026-11-03 — they end on 12-03, five weeks after the election — so no `is_incumbent` answer
--    moves. That is a claim about dates, and this gate checks it at apply time.
-- 🔴 SCOPED TO BOTH SIDES: the three arriving and the three departing.

CREATE TEMP TABLE cc0565_plan ON COMMIT DROP AS
  SELECT politician_id FROM cc0565_seatings
  UNION
  SELECT expect_holder FROM cc0565_seatings;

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
   AND rc.politician_id IN (SELECT politician_id FROM cc0565_plan);

-- ─── Write: the tenure ─────────────────────────────────────────────────────────────────────

DO $cc0565w$
DECLARE
  r record; n int := 0;
BEGIN
  FOR r IN SELECT * FROM cc0565_seatings ORDER BY office_id LOOP
    PERFORM essentials.seat_officeholder(
      r.office_id,
      r.politician_id,
      r.seat_date,
      'CC_0565: 2026-11-03 California general, three-seat at-large board shared between Los '
        || 'Angeles and San Bernardino counties; winners settled on the sum of both counties'' '
        || 'certified counts (San Bernardino certified 2026-11-25, Los Angeles 2026-11-27). '
        || 'Date from essentials.office_swearing_in, Cal. Gov. Code s 61042(a), first Friday in '
        || 'December. Chair: '
        || CASE r.basis
             WHEN 're-elected-keeps-chair'
               THEN 'the member was re-elected and keeps the chair she already held.'
             ELSE 'at-large board — the three chairs up are named by the district''s own board '
               || 'page and counted by San Bernardino''s List of Offices Up for Election, but '
               || 'WHICH free chair this member takes is NOT evidenced; it follows the declared '
               || 'pairing rule (arriving name ascending against free office id ascending).'
           END,
      p_allow_reelection => r.allow_reelect);
    n := n + 1;
  END LOOP;
  RAISE NOTICE 'CC_0565 seated % chair(s)', n;
END
$cc0565w$;

DO $$
DECLARE
  v_planned int; v_scoped int; v_people int; v_created int; v_repaired int; v_detail text;
BEGIN
  SELECT count(*) INTO v_planned FROM cc0565_plan;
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

DO $cc0565v$
DECLARE
  n int; bad text; v_body uuid;
BEGIN
  SELECT o.district_id INTO v_body FROM essentials.offices o
   WHERE o.id = (SELECT office_id FROM cc0565_seatings ORDER BY office_id LIMIT 1);

  -- V1 — the five results are present as written, and no sixth row carries this source.
  SELECT count(*) INTO n
    FROM essentials.race_candidates rc
    JOIN cc0565_results c ON c.rc_id = rc.id
   WHERE rc.result = c.outcome
     AND rc.result_certainty = 'certified'
     AND rc.result_source LIKE '%(CC_0565)';
  IF n <> 5 THEN
    RAISE EXCEPTION 'CC_0565 V1: % of 5 results are present as written', n;
  END IF;
  SELECT count(*) INTO n FROM essentials.race_candidates WHERE result_source LIKE '%(CC_0565)';
  IF n <> 5 THEN
    RAISE EXCEPTION 'CC_0565 V1: % row(s) carry this file''s source, expected 5', n;
  END IF;

  -- V2 — the three terms exist, right people, right day, open-ended.
  SELECT count(*) INTO n
    FROM cc0565_seatings s
    JOIN essentials.office_terms t ON t.office_id = s.office_id
     AND t.politician_id = s.politician_id AND t.term_start = s.seat_date AND t.term_end IS NULL;
  IF n <> 3 THEN
    RAISE EXCEPTION 'CC_0565 V2: % of 3 terms are present as written', n;
  END IF;

  -- V3 — each predecessor's term ends exactly the day before. ⚠ Pinned by term_start < seat_date
  --      as well, because for the re-election both terms belong to the same person and the NEW
  --      row would otherwise satisfy the test.
  SELECT string_agg(s.office_id::text || ': predecessor ends ' || coalesce(t.term_end::text, 'NULL'), '; ')
    INTO bad
    FROM cc0565_seatings s
    JOIN essentials.office_terms t ON t.office_id = s.office_id
     AND t.politician_id = s.expect_holder AND t.term_start < s.seat_date
   WHERE t.term_end IS DISTINCT FROM s.seat_date - 1;
  IF bad IS NOT NULL THEN
    RAISE EXCEPTION 'CC_0565 V3: a predecessor does not end the day before the new term — %', bad;
  END IF;
  SELECT count(*) INTO n
    FROM cc0565_seatings s
    JOIN essentials.office_terms t ON t.office_id = s.office_id
     AND t.politician_id = s.expect_holder AND t.term_start < s.seat_date
   WHERE t.term_end = s.seat_date - 1;
  IF n <> 3 THEN
    RAISE EXCEPTION 'CC_0565 V3: the day-before rule covered % chairs, expected 3', n;
  END IF;

  -- V4 — exactly three terms added, and no vacancy flag moved anywhere in the repo.
  SELECT count(*) INTO n FROM essentials.office_terms;
  IF n <> (SELECT terms FROM cc0565_before) + 3 THEN
    RAISE EXCEPTION 'CC_0565 V4: office_terms grew by %, expected 3',
      n - (SELECT terms FROM cc0565_before);
  END IF;
  SELECT count(*) INTO n FROM essentials.offices WHERE is_vacant;
  IF n <> (SELECT vacant_offices FROM cc0565_before) THEN
    RAISE EXCEPTION 'CC_0565 V4: vacant offices moved from % to %',
      (SELECT vacant_offices FROM cc0565_before), n;
  END IF;

  -- V5 — 🔴 THE TWO CHAIRS THAT ARE NOT UP WERE NOT TOUCHED. Christensen and McFauls run to
  --      2028, and nothing in this file should have moved a single field of their terms. No
  --      count can see this: the row totals are identical either way.
  SELECT count(*) INTO n
    FROM cc0565_untouched b
    JOIN essentials.office_terms t ON t.office_id = b.office_id
     AND t.politician_id IS NOT DISTINCT FROM b.politician_id
     AND t.term_start   IS NOT DISTINCT FROM b.term_start
     AND t.term_end     IS NOT DISTINCT FROM b.term_end;
  IF n <> (SELECT count(*) FROM cc0565_untouched) THEN
    RAISE EXCEPTION 'CC_0565 V5: % of % untouched term(s) on the two chairs not up still match',
      n, (SELECT count(*) FROM cc0565_untouched);
  END IF;

  -- V6 — every one of the board's five chairs is covered by exactly one term on the handover
  --      day. Not three — all five. A board that loses a seat in the handover is the
  --      DEAD_GEOGRAPHY shape, and only a whole-board check can see it.
  SELECT count(*) INTO n
    FROM essentials.offices o
   WHERE o.district_id = v_body
     AND (SELECT count(*) FROM essentials.office_terms t
           WHERE t.office_id = o.id
             AND t.term_start <= DATE '2026-12-04'
             AND (t.term_end IS NULL OR t.term_end >= DATE '2026-12-04')) <> 1;
  IF n <> 0 THEN
    RAISE EXCEPTION 'CC_0565 V6: % of the board''s chairs are not covered by exactly one term on 2026-12-04', n;
  END IF;

  -- V7 — and on the day BEFORE, by the outgoing member. A chair must not go momentarily empty.
  SELECT count(*) INTO n
    FROM cc0565_seatings s
   WHERE (SELECT count(*) FROM essentials.office_terms t
           WHERE t.office_id = s.office_id
             AND t.politician_id = s.expect_holder
             AND t.term_start <= s.seat_date - 1
             AND (t.term_end IS NULL OR t.term_end >= s.seat_date - 1)) <> 1;
  IF n <> 0 THEN
    RAISE EXCEPTION 'CC_0565 V7: % predecessor(s) do not cover the day before the handover', n;
  END IF;

  -- V8 — nobody ended up holding two chairs on this board.
  SELECT count(*) INTO n FROM (
    SELECT t.politician_id
      FROM essentials.office_terms t
      JOIN essentials.offices o ON o.id = t.office_id AND o.district_id = v_body
     WHERE t.term_start <= DATE '2026-12-04'
       AND (t.term_end IS NULL OR t.term_end >= DATE '2026-12-04')
     GROUP BY t.politician_id HAVING count(*) > 1
  ) x;
  IF n <> 0 THEN
    RAISE EXCEPTION 'CC_0565 V8: % person(s) hold more than one chair on this board', n;
  END IF;
END
$cc0565v$;

COMMIT;
