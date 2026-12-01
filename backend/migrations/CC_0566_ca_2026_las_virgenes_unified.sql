-- CC_0566 — Las Virgenes Unified, the Los Angeles / Ventura shared contest. THE LAST OF THE FIVE.
-- Records 4 candidacy results (3 won, 1 lost) and seats 3 board members at 2026-12-11.
--
-- With this file, every cross-county contest CC_0558 held back is settled: Kern's two (CC_0563),
-- Orange's one (CC_0564), San Bernardino's (CC_0565) and now Ventura's. Only Lynwood Unified's
-- two-vote margin remains open in this wave, and it is a recount candidate.
--
-- ═════════════════════════════════════════════════════════════════════════════════════════════
-- THE COUNT — BOTH COUNTIES CERTIFIED
-- ═════════════════════════════════════════════════════════════════════════════════════════════
--
--   Las Virgenes Unified School District, Governing Board Member (3 seats)
--     ANGELA CUTBILL     LA 14,993 + Ventura 450 = 15,443   WON
--     DALLAS LAWRENCE    LA 12,759 + Ventura 386 = 13,145   WON
--     CORAL EDWARDSEN    LA 11,075 + Ventura 346 = 11,421   WON   (margin over 4th: 1,041)
--     SANDRA POPE        LA 10,049 + Ventura 331 = 10,380   lost
--
-- VENTURA — certified **2026-11-25**, announced by County Clerk-Recorder and Registrar of Voters
-- Michelle Ascencion ("Ventura County Certifies the November 3, 2026 General Election", county
-- press release dated 11/25/2026). 🟢 A named instrument, unlike CC_0564's Orange, where no
-- certificate had been published and the file leaned on a label and the state's figures instead.
--
-- LOS ANGELES — certified 2026-11-27, the Statement of Votes Cast this wave has used throughout.
--
-- 🔴 VENTURA'S OWN PAGE LINKS AN OLD VERSION OF ITS RESULTS. The link on
--    clerkrecorder.venturacounty.gov points at Clarity version `web.345435`, while
--    `/CA/Ventura/127362/current_ver.txt` answers **387479**. Reading the linked version would
--    have repeated exactly the mistake CC_0565 found in San Bernardino — summing a snapshot that
--    the publisher had already superseded. ▶ **On a Clarity host, read `current_ver.txt` first
--    and build the path from it; never trust the version embedded in a page link.**
--
-- 🟢 TWO INDEPENDENT CLARITY DOCUMENTS AGREE ON ALL FOUR TOTALS: the summary JSON
--    (`json/en/summary.json`) and the detail report (`reports/detailxml.zip`, 23 MB of XML).
--    The detail report closes its own arithmetic completely — every candidate's vote types sum
--    to their total, every vote type's precincts sum to it, and
--    votes 1,513 + undervotes 1,475 + overvotes 0 = 2,988 = exactly 3 x 996 ballots.
--    ⚠ The summary JSON's `TV` and `BC` fields are **0** for every contest in this file; they are
--    not populated. A reader that trusted `TV` as the contest total would read zero.
--
-- 🟢 THE CANDIDATE SETS MATCH EXACTLY — four names in Ventura, the same four in Los Angeles and
--    the same four in `race_candidates`. No write-in row to reconcile, which is what CC_0565's P6
--    had to handle for San Bernardino. That gate is therefore not repeated here; P2's arm is
--    sufficient when neither county counts anybody we do not hold.
--
-- ⚠ LOS ANGELES SPELLS IT "Shared with Venture County" in its own contest note. A typo in the
--   source, not a different county.
--
-- ⚠ DO NOT "CORRECT" THE LOS ANGELES FIGURES AGAINST certified-2026-11-27.json. That is the
--   per-PRECINCT file, short by design: it reads Cutbill 14,992, Lawrence 12,758, Pope 10,048 —
--   one vote light on three of the four. The county total is the right figure for a cross-county
--   sum, and the winner set is identical either way.
--
-- ═════════════════════════════════════════════════════════════════════════════════════════════
-- WHICH THREE CHAIRS ARE UP — NAMED BY LOS ANGELES'S OWN BOOKLET
-- ═════════════════════════════════════════════════════════════════════════════════════════════
--
-- 🟢 THIS IS THE STRONGEST SOURCING IN THE WHOLE CROSS-COUNTY SET, and it needed no inference.
--    `raw/list-of-offices-booklet-8-14-2026-v-2.pdf`, page 9, under Unified School Districts:
--
--        Las Virgenes^            3 Full Terms        Angela Cutbill
--                                                     Dallas Lawrence
--                                                     Lesli Stein
--
--    and the footnote on page 15: **"^Shared with Ventura County"** — the county's own document
--    naming both the three sitting members whose chairs are up AND the cross-county status.
--
-- ▶ So the assignment falls out of the ruling's first two rules and never reaches the third:
--     1. EVIDENCED — Cutbill and Lawrence were re-elected and keep the chairs they already hold.
--     2. EVIDENCED BY ELIMINATION, which is safe here precisely because the booklet has already
--        named which chairs are up: exactly one newcomer arrives, so Coral Edwardsen takes the
--        one remaining free chair — Lesli Stein's.
--   🔴 **NO RULE-3 PAIRING IS USED IN THIS FILE.** Unlike CC_0565, nothing here is unsourced.
--
-- ⚠ ALAN LAZAR (2024-12-01) AND LINDA MENGES ARE NOT UP, and this file must not touch them.
--   🔴 **MENGES'S TERM IS UNDATED — BOTH `term_start` AND `term_end` ARE NULL.** No cycle check
--   could ever have told us whether her chair was up, which is exactly why the booklet matters
--   rather than arithmetic over `term_start`. It also means every coverage gate below must read
--   `term_start IS NULL OR term_start <= D`: written as a bare `<=` it would call her chair
--   UNCOVERED and fail this migration for a reason that has nothing to do with it.
--
-- ═════════════════════════════════════════════════════════════════════════════════════════════
-- WHAT THIS FILE OVERWRITES
-- ═════════════════════════════════════════════════════════════════════════════════════════════
--
-- Nothing in `race_candidates`: all four carry result NULL and P3 re-reads the table to confirm.
-- Three `office_terms` rows are closed at 2026-12-10, their old values recorded here:
--   39028c31… Angela Cutbill  (60f3632e-892a-4c7a-bd10-92994858eaa1) 2022-12-01, NULL -> 2026-12-10
--   bb531826… Dallas Lawrence (8622fa01-401f-4638-9511-a502050eaa4f) 2022-12-01, NULL -> 2026-12-10
--   955d90c8… Lesli Stein     (56baae7f-c67e-46bb-bd05-834bec68c7a8) 2022-12-01, NULL -> 2026-12-10
-- Lazar (f1cccaec…) and Menges (84953d82…) are NOT touched. V5 asserts it.
-- No office on this board is flagged `is_vacant`, so no flag is cleared and V4 holds the count.
-- Seat date 2026-12-11 from `office_swearing_in`, rule `ca-edc-5017`.
--
-- Evidence: data/wave3-december-calls-2026/NOTES.md (section "VENTURA, 2026-12-01"),
--           data/wave3-december-calls-2026/ventura-2026-12-01.json,
--           data/wave3-december-calls-2026/raw/vc-las-virgenes-detail-2026-12-01.xml

BEGIN;

-- ─── The pinned count ──────────────────────────────────────────────────────────────────────

CREATE TEMP TABLE cc0566_results (
  race_id      uuid NOT NULL,
  rc_id        uuid PRIMARY KEY,
  ballot_name  text NOT NULL,
  la_votes     int  NOT NULL CHECK (la_votes >= 0),
  vc_votes     int  NOT NULL CHECK (vc_votes >= 0),
  votes        int  NOT NULL CHECK (votes    >= 0),
  rank         int  NOT NULL CHECK (rank >= 1),
  outcome      text NOT NULL CHECK (outcome IN ('won','lost'))
) ON COMMIT DROP;

INSERT INTO cc0566_results (race_id, rc_id, ballot_name, la_votes, vc_votes, votes, rank, outcome) VALUES
  ('5fd9a005-3769-406a-954f-d934c4ed3546'::uuid, '275342ca-e66d-4ad5-8b97-9537db6a853e'::uuid, 'ANGELA CUTBILL',  14993, 450, 15443, 1, 'won'),
  ('5fd9a005-3769-406a-954f-d934c4ed3546'::uuid, 'adf66625-684f-496f-9551-cf9548e53446'::uuid, 'DALLAS LAWRENCE', 12759, 386, 13145, 2, 'won'),
  ('5fd9a005-3769-406a-954f-d934c4ed3546'::uuid, '1ca7ade9-91d3-41af-bb5e-52afd26c2760'::uuid, 'CORAL EDWARDSEN', 11075, 346, 11421, 3, 'won'),
  ('5fd9a005-3769-406a-954f-d934c4ed3546'::uuid, '7872c729-5ccc-4e1f-bd51-070a60d3a469'::uuid, 'SANDRA POPE',     10049, 331, 10380, 4, 'lost');

-- ─── The pinned seatings ───────────────────────────────────────────────────────────────────

CREATE TEMP TABLE cc0566_seatings (
  office_id      uuid PRIMARY KEY,
  politician_id  uuid NOT NULL,
  rc_id          uuid NOT NULL,
  seat_date      date NOT NULL,
  expect_holder  uuid NOT NULL,
  basis          text NOT NULL CHECK (basis IN ('re-elected-keeps-chair','sole-newcomer-by-elimination')),
  allow_reelect  boolean NOT NULL
) ON COMMIT DROP;

INSERT INTO cc0566_seatings (office_id, politician_id, rc_id, seat_date, expect_holder, basis, allow_reelect)
SELECT x.office_id, x.politician_id, x.rc_id, x.seat_date, x.expect_holder, x.basis,
       -- 🔴 DERIVED, NOT ASSERTED. seat_officeholder's refusal is the guard on the chair that
       --    CHANGES HANDS; hard-coding it true would disarm that one to satisfy the other two.
       (och.politician_id IS NOT DISTINCT FROM x.politician_id) AS allow_reelect
  FROM (VALUES
    -- Angela Cutbill keeps her own chair — the booklet names her as a member whose seat is up.
    ('39028c31-c6fa-4734-a78a-d38c135f959d'::uuid, '60f3632e-892a-4c7a-bd10-92994858eaa1'::uuid,
     '275342ca-e66d-4ad5-8b97-9537db6a853e'::uuid, DATE '2026-12-11',
     '60f3632e-892a-4c7a-bd10-92994858eaa1'::uuid, 're-elected-keeps-chair'),
    -- Dallas Lawrence keeps his own chair — likewise.
    ('bb531826-b719-4159-b5c8-42735da3c49b'::uuid, '8622fa01-401f-4638-9511-a502050eaa4f'::uuid,
     'adf66625-684f-496f-9551-cf9548e53446'::uuid, DATE '2026-12-11',
     '8622fa01-401f-4638-9511-a502050eaa4f'::uuid, 're-elected-keeps-chair'),
    -- Coral Edwardsen into Lesli Stein's chair — the ONE free chair once the two re-elected
    -- members keep theirs. Forced by elimination, and safe because the booklet named the three.
    ('955d90c8-261a-4fa4-b28d-0d37f19d5c79'::uuid, '58cb4afb-4ad1-4b21-b789-c62f25cd7c4f'::uuid,
     '1ca7ade9-91d3-41af-bb5e-52afd26c2760'::uuid, DATE '2026-12-11',
     '56baae7f-c67e-46bb-bd05-834bec68c7a8'::uuid, 'sole-newcomer-by-elimination')
  ) AS x(office_id, politician_id, rc_id, seat_date, expect_holder, basis)
  LEFT JOIN essentials.office_current_holder och ON och.office_id = x.office_id;

-- The two chairs that are NOT up, captured so V5 can prove they were left alone.
CREATE TEMP TABLE cc0566_untouched AS
  SELECT t.office_id, t.politician_id, t.term_start, t.term_end
    FROM essentials.office_terms t
   WHERE t.office_id IN ('f1cccaec-0c97-4717-8c9d-50fc4559df80'::uuid,   -- Alan Lazar, to 2028
                         '84953d82-f759-47ef-9c91-378654a533e0'::uuid);  -- Linda Menges, UNDATED

-- ─── Pre-flight ────────────────────────────────────────────────────────────────────────────

DO $cc0566p$
DECLARE
  n int; d text; bad text; v_body uuid;
BEGIN
  -- P1 — the selection is the four rows this file was written against, unchanged.
  SELECT count(*) INTO n FROM cc0566_results;
  IF n <> 4 THEN
    RAISE EXCEPTION 'CC_0566 P1: selection is % rows, expected 4', n;
  END IF;
  SELECT md5(string_agg(rc_id::text || '|' || outcome || '|' || la_votes || '|' || vc_votes, ',' ORDER BY rc_id::text))
    INTO d FROM cc0566_results;
  IF d <> '7ce35b0c5720c5189c8fb4d057e604be' THEN
    RAISE EXCEPTION 'CC_0566 P1: selection digest is %, expected 7ce35b0c5720c5189c8fb4d057e604be', d;
  END IF;

  -- P2 — one race, three seats, 2026-11-03, on a Las Virgenes office; and the four candidacies
  --      are the WHOLE of what our table holds for it.
  SELECT string_agg(x.msg, '; ') INTO bad FROM (
    SELECT DISTINCT 'race ' || r.id || ': seats=' || r.seats || ', election=' || e.election_date AS msg
      FROM cc0566_results c
      JOIN essentials.races r ON r.id = c.race_id
      JOIN essentials.elections e ON e.id = r.election_id
     WHERE r.seats <> 3 OR e.election_date <> DATE '2026-11-03'
  ) x;
  IF bad IS NOT NULL THEN
    RAISE EXCEPTION 'CC_0566 P2: the race is not the three-seat 2026-11-03 contest — %', bad;
  END IF;
  SELECT count(*) INTO n
    FROM essentials.race_candidates rc
   WHERE rc.race_id IN (SELECT DISTINCT race_id FROM cc0566_results)
     AND rc.id NOT IN (SELECT rc_id FROM cc0566_results);
  IF n <> 0 THEN
    RAISE EXCEPTION 'CC_0566 P2: % candidacy(ies) in this race are not in the selection', n;
  END IF;

  -- P3 — nothing is overwritten. Re-reads the table, never a snapshot (the CC_0562 finding).
  SELECT count(*) INTO n
    FROM essentials.race_candidates rc
    JOIN cc0566_results c ON c.rc_id = rc.id
   WHERE rc.result IS NOT NULL OR rc.result_certainty IS NOT NULL OR rc.result_source IS NOT NULL;
  IF n <> 0 THEN
    RAISE EXCEPTION 'CC_0566 P3: % of the 4 candidacies already carry a result', n;
  END IF;

  -- P4 — the outcome is RECOMPUTED from the combined votes over THREE seats; a tie at the last
  --      seat is refused rather than resolved; and exactly three winners must come out.
  SELECT string_agg(y.msg, '; ') INTO bad FROM (
    SELECT c.ballot_name || ' pinned ' || c.outcome || ' at rank ' || c.rank
             || ', computed rank ' || x.computed AS msg
      FROM cc0566_results c
      JOIN (SELECT rc_id, rank() OVER (PARTITION BY race_id ORDER BY votes DESC) AS computed
              FROM cc0566_results) x ON x.rc_id = c.rc_id
     WHERE x.computed <> c.rank
        OR (c.rank <= 3) <> (c.outcome = 'won')
  ) y;
  IF bad IS NOT NULL THEN
    RAISE EXCEPTION 'CC_0566 P4: a pinned outcome does not follow from the combined votes — %', bad;
  END IF;
  SELECT count(*) INTO n FROM (
    SELECT votes FROM cc0566_results GROUP BY votes HAVING count(*) > 1
  ) t;
  IF n <> 0 THEN
    RAISE EXCEPTION 'CC_0566 P4: % tied vote total(s); a tie at the last seat is not settled here', n;
  END IF;
  SELECT count(*) INTO n FROM cc0566_results WHERE outcome = 'won';
  IF n <> 3 THEN
    RAISE EXCEPTION 'CC_0566 P4: % winners recorded, expected 3', n;
  END IF;

  -- P5 — each county's slice sums to the combined total, and neither slice is empty.
  SELECT string_agg(c.ballot_name || ': ' || c.la_votes || '+' || c.vc_votes || '<>' || c.votes, '; ')
    INTO bad FROM cc0566_results c WHERE c.la_votes + c.vc_votes <> c.votes;
  IF bad IS NOT NULL THEN
    RAISE EXCEPTION 'CC_0566 P5: a combined total is not the sum of its two county slices — %', bad;
  END IF;
  SELECT count(*) INTO n FROM cc0566_results WHERE la_votes = 0 OR vc_votes = 0;
  IF n <> 0 THEN
    RAISE EXCEPTION 'CC_0566 P5: % row(s) carry an empty county slice; this file sums two counties', n;
  END IF;

  -- P6 — the seat date is the BODY's single statutory date. 🔴 Four of this board's five chairs
  --      carry no office_swearing_in row, so a per-office test written as
  --      `sw.swearing_in_date <> s.seat_date` would pass vacuously on them (NULL <> date is NULL).
  SELECT o.district_id INTO v_body FROM essentials.offices o
   WHERE o.id = (SELECT office_id FROM cc0566_seatings ORDER BY office_id LIMIT 1);
  SELECT count(DISTINCT sw.swearing_in_date) INTO n
    FROM essentials.office_swearing_in sw
    JOIN essentials.offices o ON o.id = sw.office_id
   WHERE o.district_id = v_body AND sw.basis = 'statute';
  IF n <> 1 THEN
    RAISE EXCEPTION 'CC_0566 P6: the body publishes % distinct statutory date(s), expected exactly 1', n;
  END IF;
  SELECT string_agg(s.office_id::text || ' seats on ' || s.seat_date, '; ') INTO bad
    FROM cc0566_seatings s
   WHERE s.seat_date <> (SELECT min(sw.swearing_in_date)
                           FROM essentials.office_swearing_in sw
                           JOIN essentials.offices o ON o.id = sw.office_id
                          WHERE o.district_id = v_body AND sw.basis = 'statute');
  IF bad IS NOT NULL THEN
    RAISE EXCEPTION 'CC_0566 P6: a seat date is not the body''s statutory date — %', bad;
  END IF;

  -- P7 — the board has five chairs and all three seatings are on it.
  SELECT count(*) INTO n FROM essentials.offices WHERE district_id = v_body;
  IF n <> 5 THEN
    RAISE EXCEPTION 'CC_0566 P7: the board has % office(s), expected 5', n;
  END IF;
  SELECT count(*) INTO n FROM cc0566_seatings s
    JOIN essentials.offices o ON o.id = s.office_id AND o.district_id = v_body;
  IF n <> 3 THEN
    RAISE EXCEPTION 'CC_0566 P7: % of 3 seatings are on this board', n;
  END IF;

  -- P8 — every seating traces to a candidacy this file records as a WINNER of this race, and the
  --      three name three different people.
  SELECT count(*) INTO n
    FROM cc0566_seatings s
    JOIN cc0566_results c ON c.rc_id = s.rc_id AND c.outcome = 'won'
    JOIN essentials.race_candidates rc ON rc.id = s.rc_id AND rc.politician_id = s.politician_id;
  IF n <> 3 THEN
    RAISE EXCEPTION 'CC_0566 P8: only % of 3 seatings trace to a winning candidacy', n;
  END IF;
  SELECT count(DISTINCT politician_id) INTO n FROM cc0566_seatings;
  IF n <> 3 THEN
    RAISE EXCEPTION 'CC_0566 P8: the three seatings name % distinct people', n;
  END IF;

  -- P9 — production still shows each named predecessor on an open term, and the derivation came
  --      out true for exactly the two re-elections and false for the one chair changing hands.
  SELECT string_agg(s.office_id::text || ': expected ' || s.expect_holder::text, '; ') INTO bad
    FROM cc0566_seatings s
   WHERE NOT EXISTS (
     SELECT 1 FROM essentials.office_terms t
      WHERE t.office_id = s.office_id AND t.politician_id = s.expect_holder AND t.term_end IS NULL);
  IF bad IS NOT NULL THEN
    RAISE EXCEPTION 'CC_0566 P9: a chair does not hold the member this file names on an open term — %', bad;
  END IF;
  SELECT count(*) INTO n FROM cc0566_seatings
   WHERE allow_reelect <> (politician_id = expect_holder);
  IF n <> 0 THEN
    RAISE EXCEPTION 'CC_0566 P9: % seating(s) derived allow_reelect inconsistently with who holds the chair', n;
  END IF;
  SELECT count(*) INTO n FROM cc0566_seatings WHERE allow_reelect;
  IF n <> 2 THEN
    RAISE EXCEPTION 'CC_0566 P9: % re-election(s) derived, expected exactly 2 (Cutbill and Lawrence)', n;
  END IF;
  SELECT count(*) INTO n FROM cc0566_seatings WHERE basis = 'sole-newcomer-by-elimination';
  IF n <> 1 THEN
    RAISE EXCEPTION 'CC_0566 P9: % newcomer(s) by elimination, expected exactly 1 — with two, '
      'elimination stops being a fact and the pairing would need the declared rule', n;
  END IF;

  -- P10 — no chair on this board already carries a term starting on the handover day.
  SELECT count(*) INTO n
    FROM essentials.office_terms t
    JOIN essentials.offices o ON o.id = t.office_id AND o.district_id = v_body
   WHERE t.term_start = DATE '2026-12-11';
  IF n <> 0 THEN
    RAISE EXCEPTION 'CC_0566 P10: % term(s) on this board already start on the handover day', n;
  END IF;
END
$cc0566p$;

-- ─── Baselines captured IN the transaction, not typed ──────────────────────────────────────

CREATE TEMP TABLE cc0566_before AS
  SELECT (SELECT count(*) FROM essentials.offices WHERE is_vacant) AS vacant_offices,
         (SELECT count(*) FROM essentials.office_terms) AS terms;

-- ─── Write: the count ──────────────────────────────────────────────────────────────────────

UPDATE essentials.race_candidates rc
   SET result             = c.outcome,
       result_certainty   = 'certified',
       result_recorded_at = now(),
       result_source      = 'Shared district, both counties certified and summed: Ventura County '
                         || 'certified 2026-11-25 by Clerk-Recorder and Registrar of Voters '
                         || 'Michelle Ascencion (' || c.vc_votes::text || ' votes), plus Los '
                         || 'Angeles County certified Statement of Votes Cast, certified '
                         || '2026-11-27 (' || c.la_votes::text || ' votes) = ' || c.votes::text
                         || ' votes, rank ' || c.rank::text || ' of 4 for 3 seats. (CC_0566)'
  FROM cc0566_results c
 WHERE rc.id = c.rc_id;

-- ─── Incumbency, decided before the tenure is written ──────────────────────────────────────

-- @incumbency-decision: gated — writes three new open-ended terms from 2026-12-11 and, through
-- seat_officeholder, closes three predecessors' open terms at 2026-12-10.
--
-- 🔴 TWO OF THE FOUR CANDIDATES ARE RE-ELECTED SITTING MEMBERS. Every closed term still covers
--    2026-11-03 — they end on 12-10, five weeks after the election — so no `is_incumbent` answer
--    moves. That is a claim about dates, and this gate checks it at apply time rather than
--    asserting it in a comment.
-- 🔴 SCOPED TO BOTH SIDES: the three arriving and the three departing.

CREATE TEMP TABLE cc0566_plan ON COMMIT DROP AS
  SELECT politician_id FROM cc0566_seatings
  UNION
  SELECT expect_holder FROM cc0566_seatings;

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
   AND rc.politician_id IN (SELECT politician_id FROM cc0566_plan);

-- ─── Write: the tenure ─────────────────────────────────────────────────────────────────────

DO $cc0566w$
DECLARE
  r record; n int := 0;
BEGIN
  FOR r IN SELECT * FROM cc0566_seatings ORDER BY office_id LOOP
    PERFORM essentials.seat_officeholder(
      r.office_id,
      r.politician_id,
      r.seat_date,
      'CC_0566: 2026-11-03 California general, three-seat at-large board shared between Los '
        || 'Angeles and Ventura counties; winners settled on the sum of both counties'' certified '
        || 'counts (Ventura certified 2026-11-25, Los Angeles 2026-11-27). Date from '
        || 'essentials.office_swearing_in. Chair: '
        || CASE r.basis
             WHEN 're-elected-keeps-chair'
               THEN 'the member was re-elected and keeps the chair they already held; Los '
                 || 'Angeles County''s List of Offices booklet names them as a member whose '
                 || 'seat was up.'
             ELSE 'the ONE chair left free once the two re-elected members keep theirs. The '
               || 'booklet names all three members whose seats were up, so with a single '
               || 'newcomer this is forced by elimination and is a fact, not a chosen pairing.'
           END,
      p_allow_reelection => r.allow_reelect);
    n := n + 1;
  END LOOP;
  RAISE NOTICE 'CC_0566 seated % chair(s)', n;
END
$cc0566w$;

DO $$
DECLARE
  v_planned int; v_scoped int; v_people int; v_created int; v_repaired int; v_detail text;
BEGIN
  SELECT count(*) INTO v_planned FROM cc0566_plan;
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

DO $cc0566v$
DECLARE
  n int; bad text; v_body uuid;
BEGIN
  SELECT o.district_id INTO v_body FROM essentials.offices o
   WHERE o.id = (SELECT office_id FROM cc0566_seatings ORDER BY office_id LIMIT 1);

  -- V1 — the four results are present as written, and no fifth row carries this source.
  SELECT count(*) INTO n
    FROM essentials.race_candidates rc
    JOIN cc0566_results c ON c.rc_id = rc.id
   WHERE rc.result = c.outcome
     AND rc.result_certainty = 'certified'
     AND rc.result_source LIKE '%(CC_0566)';
  IF n <> 4 THEN
    RAISE EXCEPTION 'CC_0566 V1: % of 4 results are present as written', n;
  END IF;
  SELECT count(*) INTO n FROM essentials.race_candidates WHERE result_source LIKE '%(CC_0566)';
  IF n <> 4 THEN
    RAISE EXCEPTION 'CC_0566 V1: % row(s) carry this file''s source, expected 4', n;
  END IF;

  -- V2 — the three terms exist, right people, right day, open-ended.
  SELECT count(*) INTO n
    FROM cc0566_seatings s
    JOIN essentials.office_terms t ON t.office_id = s.office_id
     AND t.politician_id = s.politician_id AND t.term_start = s.seat_date AND t.term_end IS NULL;
  IF n <> 3 THEN
    RAISE EXCEPTION 'CC_0566 V2: % of 3 terms are present as written', n;
  END IF;

  -- V3 — each predecessor's term ends exactly the day before, and the rule covered all three.
  --      ⚠ Pinned by term_start < seat_date too: for the two re-elections both terms belong to
  --      the same person and the NEW row would otherwise satisfy the test.
  SELECT string_agg(s.office_id::text || ': predecessor ends ' || coalesce(t.term_end::text, 'NULL'), '; ')
    INTO bad
    FROM cc0566_seatings s
    JOIN essentials.office_terms t ON t.office_id = s.office_id
     AND t.politician_id = s.expect_holder AND t.term_start < s.seat_date
   WHERE t.term_end IS DISTINCT FROM s.seat_date - 1;
  IF bad IS NOT NULL THEN
    RAISE EXCEPTION 'CC_0566 V3: a predecessor does not end the day before the new term — %', bad;
  END IF;
  SELECT count(*) INTO n
    FROM cc0566_seatings s
    JOIN essentials.office_terms t ON t.office_id = s.office_id
     AND t.politician_id = s.expect_holder AND t.term_start < s.seat_date
   WHERE t.term_end = s.seat_date - 1;
  IF n <> 3 THEN
    RAISE EXCEPTION 'CC_0566 V3: the day-before rule covered % chairs, expected 3', n;
  END IF;

  -- V4 — exactly three terms added, and no vacancy flag moved anywhere in the repo.
  SELECT count(*) INTO n FROM essentials.office_terms;
  IF n <> (SELECT terms FROM cc0566_before) + 3 THEN
    RAISE EXCEPTION 'CC_0566 V4: office_terms grew by %, expected 3',
      n - (SELECT terms FROM cc0566_before);
  END IF;
  SELECT count(*) INTO n FROM essentials.offices WHERE is_vacant;
  IF n <> (SELECT vacant_offices FROM cc0566_before) THEN
    RAISE EXCEPTION 'CC_0566 V4: vacant offices moved from % to %',
      (SELECT vacant_offices FROM cc0566_before), n;
  END IF;

  -- V5 — 🔴 THE TWO CHAIRS THAT ARE NOT UP WERE NOT TOUCHED — Alan Lazar to 2028 and Linda
  --      Menges's UNDATED term. No count can see this: the row totals are identical either way.
  --      ⚠ `IS NOT DISTINCT FROM` throughout, because Menges's term_start and term_end are both
  --      NULL and `=` would never match them.
  SELECT count(*) INTO n
    FROM cc0566_untouched b
    JOIN essentials.office_terms t ON t.office_id = b.office_id
     AND t.politician_id IS NOT DISTINCT FROM b.politician_id
     AND t.term_start   IS NOT DISTINCT FROM b.term_start
     AND t.term_end     IS NOT DISTINCT FROM b.term_end;
  IF n <> (SELECT count(*) FROM cc0566_untouched) THEN
    RAISE EXCEPTION 'CC_0566 V5: % of % untouched term(s) on the two chairs not up still match',
      n, (SELECT count(*) FROM cc0566_untouched);
  END IF;

  -- V6 — every one of the board's five chairs is covered by exactly one term on the handover
  --      day. 🔴 `term_start IS NULL OR term_start <= D` — Linda Menges's term is UNDATED, and a
  --      bare `<=` would call her chair uncovered and fail this migration for a reason that has
  --      nothing to do with it.
  SELECT count(*) INTO n
    FROM essentials.offices o
   WHERE o.district_id = v_body
     AND (SELECT count(*) FROM essentials.office_terms t
           WHERE t.office_id = o.id
             AND (t.term_start IS NULL OR t.term_start <= DATE '2026-12-11')
             AND (t.term_end IS NULL OR t.term_end >= DATE '2026-12-11')) <> 1;
  IF n <> 0 THEN
    RAISE EXCEPTION 'CC_0566 V6: % of the board''s chairs are not covered by exactly one term on 2026-12-11', n;
  END IF;

  -- V7 — nobody ended up holding two chairs on this board.
  SELECT count(*) INTO n FROM (
    SELECT t.politician_id
      FROM essentials.office_terms t
      JOIN essentials.offices o ON o.id = t.office_id AND o.district_id = v_body
     WHERE (t.term_start IS NULL OR t.term_start <= DATE '2026-12-11')
       AND (t.term_end IS NULL OR t.term_end >= DATE '2026-12-11')
     GROUP BY t.politician_id HAVING count(*) > 1
  ) x;
  IF n <> 0 THEN
    RAISE EXCEPTION 'CC_0566 V7: % person(s) hold more than one chair on this board', n;
  END IF;
END
$cc0566v$;

COMMIT;
