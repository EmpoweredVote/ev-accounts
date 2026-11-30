-- CC_0557 — seat the 12 members of four California school boards whose November 2026 elections
-- were cancelled for insufficiency of candidates.
--
--     Hawthorne School District                  3 seats
--     Hermosa Beach City School District          3 seats
--     Manhattan Beach Unified School District     3 seats
--     San Marino Unified School District          3 seats
--                                                --
--                                                12   all at 2026-12-11
--
-- 7 keep their own seat, 5 take a departing member's. No value is overwritten: this file only
-- closes open-ended terms at 2026-12-10 and inserts new ones at 2026-12-11.
--
-- Method, sources and the measurements: `backend/data/wave3-december-calls-2026/APPOINTEES.md`.
--
-- ═════════════════════════════════════════════════════════════════════════════════════════════
-- WHY THESE TWELVE ARE SEATED WITHOUT AN ELECTION, AND WHY NO BOARD APPOINTED THEM
-- ═════════════════════════════════════════════════════════════════════════════════════════════
--
-- Educ. Code 5328 has TWO limbs and they need opposite evidence:
--
--   "If pursuant to Section 5326 a district election is not held, THE QUALIFIED PERSON OR PERSONS
--    NOMINATED SHALL BE SEATED at the organizational meeting of the board, or if no person has
--    been nominated or if an insufficient number is nominated, THE GOVERNING BOARD SHALL APPOINT
--    a qualified person or persons … at a meeting prior to the day fixed for the election."
--
--   nominees = seats  ->  seated, automatically. Nobody appoints anyone, and no resolution exists.
--   nominees < seats  ->  the board appoints, and may appoint ANYONE qualified — so the appointee
--                         is not derivable from our data and would need that board's minutes.
--
-- 🔴 ALL FOUR BOARDS ARE THE FIRST LIMB, AND THE THING THAT HAD TO BE PROVED IS THEREFORE NOT
--    "did the board meet" BUT "did each nominee QUALIFY". `CC_0378` recorded why those differ:
--    Azusa Trustee Area 3 carries two of our candidates for one seat and the county still
--    cancelled it, so at least one of ours never qualified.
--
-- The county's Candidate List records nomination papers ISSUED separately from FILED:
--
--     Hawthorne            5 took out papers, 3 FILED — Aguilar, Amador, Krank
--     Hermosa Beach City   4 took out papers, 3 FILED — Cole, Oakes, Vargas Gardner
--     Manhattan Beach      3 took out papers, 3 FILED
--     San Marino           3 took out papers, 3 FILED — Chang, Kelly, Ryan
--
-- ⚠ Hawthorne and Hermosa Beach read like contested elections until that column is read. Kenny J.
--   Arroyo and Ozmani Haynes-Lafaurie (Hawthorne) and Vasudev (Dev) Shah (Hermosa Beach) were
--   ISSUED papers and never FILED them. That is exactly why those two elections were cancelled.
--   All four boards appear on the county's FINAL list of canceled elections (`CC_0378`).
--
-- 🟢 P4 below turns the limb into a gate: it refuses unless each board's nominee count EQUALS its
--    seat count. If a nominee is ever found not to have qualified, this file stops rather than
--    seating a board the statute would have had the governing board appoint.
--
-- ═════════════════════════════════════════════════════════════════════════════════════════════
-- WHICH SEAT EACH NEWCOMER TAKES, AND ON WHOSE AUTHORITY
-- ═════════════════════════════════════════════════════════════════════════════════════════════
--
-- An at-large board has no numbered seats, so our five office rows per board are an internal
-- fiction that has to be mapped onto real people. 🔴 "SEAT THE OLDEST `term_start`" IS THE RULE
-- EL MONTE BROKE (`CC_0437`) — the date does not discriminate, the source does.
--
-- The source is LA County RR/CC's *List of Offices to be Filled*, General Election November 3
-- 2026, the 8-14-2026 v2 edition issued after the extended nomination period closed 2026-08-12.
-- It carries an OFFICEHOLDER column naming the sitting member of every seat up — the one fact
-- none of our own data holds. Committed at
-- `backend/data/wave3-december-calls-2026/raw/list-of-offices-booklet-8-14-2026-v-2.pdf`.
--
--   Hawthorne          3 Full Terms   Luciano A. Aguilar · Eugene M. Krank · SERGIO R. MORTARA
--   Hermosa Beach City 3 Full Terms   MARGARET BOVE-LA MONICA · Jennifer Cole · CATHERINE BARROW
--   Manhattan Beach    3 Full Terms   Tina Shivpuri · JEN FENTON · Kristen "Wysh" Weinstein
--   San Marino         3 Full Terms   JOANNA LAM · C. Joseph Chang · Shelley Ryan
--
-- (CAPITALS = not re-nominated, so the seat changes hands.)
--
-- 🔴 THE BOOKLET IS READ BY COORDINATE, NEVER BY STREAM ORDER. `CC_0456` recorded that
--    `pdftotext -layout` interleaves its columns across adjacent districts, and the column we
--    need IS the officeholder column, so a one-row drift is the whole defect and it yields real
--    names against the wrong district. `read-offices-booklet.mjs` clusters glyph runs by y.
--
-- Each district's own roster was read as a second, independent source. Hermosa Beach publishes
-- term dates per member and confirms the booklet exactly (Barrow, Bove-LaMonica and Cole all
-- 12/2022–12/2026). Hawthorne, Manhattan Beach and San Marino publish the sitting five and NO
-- term dates — the Santa Monica CCD shape from `CC_0456` — so for those three the booklet is the
-- only source for WHICH seats are up, and our own cohorts agree with it independently.
--
-- 🔴🔴 MANHATTAN BEACH IS THE ROW OUR OWN DATA COULD NOT HAVE ANSWERED. Jen Fenton's term carries
--    `term_start = NULL`, `start_precision = 'unknown'` from the phase-2 backfill. Elimination
--    pointed at her seat, and elimination is a count, not a source. The booklet names her.
--
-- ⚠ HERMOSA BEACH HAS TWO NEWCOMERS FOR TWO SEATS AND THE PAIRING IS ARBITRARY. Oakes and Vargas
--   Gardner replace Barrow and Bove-LaMonica. NOTHING decides which takes which, and nothing can:
--   the seats are at large and carry no public identity. They are paired here by the arriving
--   person's name against the departing office's id, both ascending — a deterministic rule and
--   NOT a claim. 🔴 The SET is evidenced; the PAIRING is not. Do not read either row as sourced.
--   It changes nothing a voter sees: both are "Board Member", at large, from 2026-12-11.
--
-- ═════════════════════════════════════════════════════════════════════════════════════════════
-- WHAT THIS FILE DELIBERATELY DOES NOT DO
-- ═════════════════════════════════════════════════════════════════════════════════════════════
--
-- 🔴 NORWALK-LA MIRADA TRUSTEE AREA 5 IS THE FIFTH CANCELLED SEAT AND IS NOT HERE. Its nominee,
--    Mark Copland, already sits on that board as a provisional appointee in Trustee Area 6
--    (`term_start = 2026-03-23`; the booklet marks him "(A)" and the district's roster calls him
--    a "Provisional Board Member" with no area printed). Seating him in Area 5 obliges this
--    migration to close Area 6 the day before — and Area 6 is itself up in 2026 with a CONTESTED
--    two-candidate race whose result is not yet recorded. Closing Area 6 without seating its
--    winner would leave that district with 0 active holders and 0 vacant offices, which is
--    verbatim `DEAD_GEOGRAPHY` in the master-only reachability gate — the `CC_0434` mistake.
--    ▶ The whole chain lands in one migration once Los Angeles certifies. It is NOT part of this
--    file, and P1's digest refuses if it leaks in.
--
-- 🔴 IT CLEARS NO `is_vacant` FLAG, and V3 asserts repo-wide that not one moved — the same shape
--    and the same reason as `CC_0456`.
--
-- 🔴 IT RECORDS NO ELECTION RESULT. There was no election. `race_candidates.result` stays NULL on
--    all 12 rows, which is what a cancelled contest should look like, and P3 gates on it.
--
-- ═════════════════════════════════════════════════════════════════════════════════════════════

BEGIN;

-- ─── The selection, derived by query so that no name, and no date, is transcribed ────────────
--
-- ▶ THE SEATING DATE IS READ FROM `essentials.office_swearing_in`, NEVER WRITTEN INTO THIS FILE.
--   A date literal would agree with itself however wrong it was. Only the five newcomer→seat
--   pairings are pinned, because those come from the booklet and from nowhere in our data.

CREATE TEMP TABLE cc0557_plan (
  office_id      uuid PRIMARY KEY,
  politician_id  uuid NOT NULL,
  seat_date      date NOT NULL,
  kind           text NOT NULL,
  allow_reelect  boolean NOT NULL,
  CONSTRAINT cc0557_kind CHECK (kind IN ('keeps-own-seat','takes-departing-seat'))
) ON COMMIT DROP;

CREATE TEMP TABLE cc0557_board ON COMMIT DROP AS
SELECT brd.district_id, r.id AS race_id, r.seats, s.swearing_in_date AS seat_date
  FROM essentials.office_swearing_in s
  JOIN essentials.offices brd ON brd.id = s.office_id
  JOIN essentials.races r ON r.office_id = s.office_id
  JOIN essentials.elections e ON e.id = r.election_id AND e.election_date = s.election_date
 WHERE s.election_date = DATE '2026-11-03'
   AND s.office_id IN ('0938cb35-28b6-4feb-b945-bf18544e04d8',   -- Hawthorne
                       '2d7cb36a-c134-410d-8054-52988dfbc1a6',   -- Hermosa Beach City
                       '4211a543-61b1-4b6d-b768-9f6d8a9000f5',   -- Manhattan Beach Unified
                       '4b1895c4-923d-449c-b12e-c0c6e890671f');  -- San Marino Unified

WITH nominee AS (
  SELECT b.district_id, b.seat_date, rc.politician_id
    FROM cc0557_board b
    JOIN essentials.race_candidates rc ON rc.race_id = b.race_id
), sitting AS (
  -- the nominee already sits on this body, so they keep their own seat (`CC_0437`'s rule)
  SELECT och.office_id, n.politician_id, n.seat_date, 'keeps-own-seat'::text AS kind
    FROM nominee n
    JOIN essentials.office_current_holder och ON och.politician_id = n.politician_id
    JOIN essentials.offices held ON held.id = och.office_id AND held.district_id = n.district_id
), newcomer(politician_id, office_id) AS (VALUES
    -- Yaquelin "Ms. Yaquie" Amador  ← Sergio R. Mortara        (Hawthorne)
    ('a1c301cf-475d-4f5f-b186-6628fc81f307'::uuid, 'a9d13bfa-b87d-4484-a696-43c5fd555010'::uuid),
    -- Belinda L. Oakes              ← Catherine Barrow         (Hermosa Beach City) — see ⚠ above
    ('4bb4f26b-cfa7-48ee-b7fc-9ba36e4f5148'::uuid, '2d7cb36a-c134-410d-8054-52988dfbc1a6'::uuid),
    -- Lisa Vargas Gardner           ← Margaret Bove-LaMonica   (Hermosa Beach City) — see ⚠ above
    ('08852845-212c-4a62-be4d-c87fd1159f06'::uuid, 'b9734ce2-1004-48b8-b427-cd4af0167087'::uuid),
    -- Nathalie M. Rosen             ← Jen Fenton               (Manhattan Beach Unified)
    ('be3732b7-f9d3-4547-aa51-52629d912357'::uuid, '4211a543-61b1-4b6d-b768-9f6d8a9000f5'::uuid),
    -- Marisa Kelly                  ← Joanna Lam               (San Marino Unified)
    ('04687b8b-9d3f-42bd-a238-5501a21d040c'::uuid, '8d5f8036-a69b-469e-92cb-8b50995f0874'::uuid)
), arriving AS (
  SELECT nc.office_id, nc.politician_id, b.seat_date, 'takes-departing-seat'::text AS kind
    FROM newcomer nc
    JOIN essentials.offices seat ON seat.id = nc.office_id
    JOIN cc0557_board b ON b.district_id = seat.district_id
)
INSERT INTO cc0557_plan (office_id, politician_id, seat_date, kind, allow_reelect)
SELECT x.office_id, x.politician_id, x.seat_date, x.kind,
       -- 🔴 PER ROW, NOT TRUE EVERYWHERE. `seat_officeholder` refuses by default when the person
       -- already holds the seat, and that refusal is what guards the five seats that CHANGE
       -- HANDS. Setting it true globally would disarm the guard on all 12.
       (och.politician_id IS NOT DISTINCT FROM x.politician_id) AS allow_reelect
  FROM (SELECT * FROM sitting UNION ALL SELECT * FROM arriving) x
  LEFT JOIN essentials.office_current_holder och ON och.office_id = x.office_id;

-- ─── Pre-flight ──────────────────────────────────────────────────────────────────────────────

DO $cc0557$
DECLARE
  n int; m int; d text; bad text;
BEGIN
  -- P1 — the pinned selection. Count AND digest, captured against production 2026-11-30.
  -- A derivation that drifts — a seat taken by another session, a nominee row added, the
  -- Norwalk chain leaking in — changes this, and the file refuses rather than silently seating
  -- a set nobody reviewed.
  SELECT count(*) INTO n FROM cc0557_plan;
  IF n <> 12 THEN
    RAISE EXCEPTION 'CC_0557 P1: selection is % rows, expected 12', n;
  END IF;
  SELECT md5(string_agg(office_id::text||'|'||politician_id::text||'|'||seat_date::text, E'\n'
                        ORDER BY office_id::text, politician_id::text))
    INTO d FROM cc0557_plan;
  IF d <> '5795a8379ddb4df404bd717ff0ba92b0' THEN
    RAISE EXCEPTION 'CC_0557 P1: selection digest is %, expected 5795a8379ddb4df404bd717ff0ba92b0', d;
  END IF;

  -- P2 — every seat date came from office_swearing_in, and they all agree on 2026-12-11.
  -- ⚠ This is not a restatement of P1. P1 pins WHICH rows; this pins that the DATE was read
  -- rather than typed, which is the property a literal would satisfy vacuously.
  SELECT count(*) INTO n FROM cc0557_plan WHERE seat_date <> DATE '2026-12-11';
  IF n > 0 THEN
    RAISE EXCEPTION 'CC_0557 P2: % plan row(s) carry a seat date other than 2026-12-11', n;
  END IF;
  SELECT count(DISTINCT seat_date) INTO n FROM cc0557_board;
  IF n <> 1 THEN
    RAISE EXCEPTION 'CC_0557 P2: the four boards carry % distinct swearing-in dates, expected 1', n;
  END IF;

  -- P3 — there was no election, so there is no result. A recorded winner on any of these four
  -- races means the premise of this whole file is wrong.
  SELECT count(*) INTO n
    FROM cc0557_board b
    JOIN essentials.race_candidates rc ON rc.race_id = b.race_id
   WHERE rc.result IS NOT NULL;
  IF n > 0 THEN
    RAISE EXCEPTION 'CC_0557 P3: % candidacy row(s) on these four races carry a result — these elections were cancelled and should have none', n;
  END IF;

  -- P4 — the Educ. Code 5328 limb, as a gate. Nominees must EQUAL seats on every board. Fewer
  -- would mean the governing board had to appoint, and the appointee is not in our data.
  SELECT count(*), string_agg(format('race %s: %s nominee(s) for %s seat(s)', race_id, cnt, seats), '; ')
    INTO n, bad
    FROM (SELECT b.race_id, b.seats, count(rc.id) AS cnt
            FROM cc0557_board b
            LEFT JOIN essentials.race_candidates rc ON rc.race_id = b.race_id
           GROUP BY b.race_id, b.seats) q
   WHERE q.cnt <> q.seats;
  IF n > 0 THEN
    RAISE EXCEPTION 'CC_0557 P4: % board(s) do not have exactly as many nominees as seats, so Educ. Code 5328 would have the GOVERNING BOARD appoint and this file may not seat them — %', n, bad;
  END IF;

  -- P5 — the five departing holders, by name. A count cannot express this: it is a claim about
  -- WHICH person is being moved out of WHICH seat, and it is the only mechanical trace of the
  -- booklet. If production no longer shows that person in that seat, the booklet and the data
  -- have diverged and the mapping must be re-read, not forced.
  SELECT count(*), string_agg(format('%s should be held by %s', t.office_id, t.who), '; ')
    INTO n, bad
    FROM (VALUES
      ('a9d13bfa-b87d-4484-a696-43c5fd555010'::uuid, 'Sergio R. Mortara'),
      ('2d7cb36a-c134-410d-8054-52988dfbc1a6'::uuid, 'Catherine Barrow'),
      ('b9734ce2-1004-48b8-b427-cd4af0167087'::uuid, 'Margaret Bove-LaMonica'),
      ('4211a543-61b1-4b6d-b768-9f6d8a9000f5'::uuid, 'Jen Fenton'),
      ('8d5f8036-a69b-469e-92cb-8b50995f0874'::uuid, 'Joanna Lam')
    ) t(office_id, who)
   WHERE NOT EXISTS (
     SELECT 1 FROM essentials.office_current_holder och
       JOIN essentials.politicians p ON p.id = och.politician_id
      WHERE och.office_id = t.office_id AND p.full_name = t.who);
  IF n > 0 THEN
    RAISE EXCEPTION 'CC_0557 P5: % departing holder(s) are not where the booklet says — %', n, bad;
  END IF;

  -- P5b — and none of those five was re-nominated. If a departing member is also on the ballot
  -- this file is moving a returning member out of their own chair.
  SELECT count(*) INTO n
    FROM cc0557_board b
    JOIN essentials.race_candidates rc ON rc.race_id = b.race_id
    JOIN essentials.politicians p ON p.id = rc.politician_id
   WHERE p.full_name IN ('Sergio R. Mortara','Catherine Barrow','Margaret Bove-LaMonica','Jen Fenton','Joanna Lam');
  IF n > 0 THEN
    RAISE EXCEPTION 'CC_0557 P5b: % departing holder(s) are also nominees on these boards', n;
  END IF;

  -- P6 — 7 re-elections and 5 changes of hands, derived from the plan rather than asserted.
  SELECT count(*) FILTER (WHERE allow_reelect), count(*) FILTER (WHERE NOT allow_reelect)
    INTO n, m FROM cc0557_plan;
  IF n <> 7 OR m <> 5 THEN
    RAISE EXCEPTION 'CC_0557 P6: % re-election(s) and % change(s) of hands, expected 7 and 5', n, m;
  END IF;
  -- and the two classifications must agree with each other
  SELECT count(*) INTO n FROM cc0557_plan
   WHERE allow_reelect <> (kind = 'keeps-own-seat');
  IF n > 0 THEN
    RAISE EXCEPTION 'CC_0557 P6: % row(s) where allow_reelect disagrees with kind', n;
  END IF;

  -- P7 — the Norwalk-La Mirada chain must not be in this file. Named explicitly because it is
  -- the one way this selection could grow into something that needs a result we do not have.
  SELECT count(*) INTO n FROM cc0557_plan pl
    JOIN essentials.offices o ON o.id = pl.office_id
    JOIN essentials.districts dd ON dd.id = o.district_id
   WHERE dd.label ILIKE 'Norwalk-La Mirada%';
  IF n > 0 THEN
    RAISE EXCEPTION 'CC_0557 P7: % Norwalk-La Mirada row(s) in the plan — that chain belongs to the certified pass', n;
  END IF;
END $cc0557$;

-- ─── Incumbency guard, block A ───────────────────────────────────────────────────────────────
--
-- @incumbency-decision: gated — this closes seven open-ended terms at 2026-12-10 and inserts
-- twelve at 2026-12-11, on offices that all carry a 2026-11-03 race, so the cached
-- race_candidates.is_incumbent column is in scope on both sides of every seating.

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
   AND rc.politician_id IN (
     -- 🔴 BOTH SIDES OF EVERY SEATING: the person arriving AND the predecessor whose term
     -- seat_officeholder closes for us.
     SELECT politician_id FROM cc0557_plan
     UNION
     SELECT och.politician_id FROM essentials.office_current_holder och
       JOIN cc0557_plan pl ON pl.office_id = och.office_id
      WHERE och.politician_id IS NOT NULL);

-- ─── Baselines captured inside this transaction ──────────────────────────────────────────────
--
-- ⚠ CAPTURED HERE, NOT TYPED AS A LITERAL. The repo-wide vacant count moves between sessions —
-- `backend/migrations/CLAUDE.md` records two migrations hours apart measuring different totals,
-- neither of them wrong. A gate on a number somebody else can move while this file is being
-- written is a gate that fails for the wrong reason. V3 compares the DELTA this file creates.

CREATE TEMP TABLE cc0557_vacant_before ON COMMIT DROP AS
SELECT count(*) AS vacant_before FROM essentials.offices WHERE is_vacant;

-- ─── Write ───────────────────────────────────────────────────────────────────────────────────

DO $cc0557w$
DECLARE
  r record;
BEGIN
  FOR r IN SELECT * FROM cc0557_plan ORDER BY office_id LOOP
    PERFORM essentials.seat_officeholder(
      r.office_id,
      r.politician_id,
      r.seat_date,
      'CC_0557 — Educ. Code 5328: election cancelled for insufficiency of candidates under Educ. '
        || 'Code 5326, so the qualified nominees are seated at the organizational meeting. Term '
        || 'commences on the Educ. Code 5017 date. Seat assignment from the LA County RR/CC List '
        || 'of Offices to be Filled (General Election November 3 2026, 8-14-2026 v2), checked '
        || 'against each district''s own board roster.',
      p_how_started      => 'elected',
      p_start_precision  => 'day',
      p_how_ended_prev   => 'term_expired',
      p_allow_reelection => r.allow_reelect);
  END LOOP;
END $cc0557w$;

-- ─── Incumbency guard, block B ───────────────────────────────────────────────────────────────

DO $cc0557i$
DECLARE
  v_planned int; v_scoped int; v_people int; v_created int; v_repaired int; v_detail text;
BEGIN
  SELECT count(*) INTO v_planned FROM cc0557_plan;
  SELECT count(DISTINCT politician_id), count(*) INTO v_people, v_scoped FROM incumbency_before;

  IF v_planned = 0 THEN
    RAISE EXCEPTION 'incumbency guard: the plan table is EMPTY, so this gate asserted nothing.';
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
END $cc0557i$;

-- ─── Post-verify ─────────────────────────────────────────────────────────────────────────────

DO $cc0557v$
DECLARE
  n int; bad text;
BEGIN
  -- V1 — twelve terms exist at 2026-12-11, one per planned office, at day precision.
  SELECT count(*) INTO n
    FROM cc0557_plan pl
    JOIN essentials.office_terms t
      ON t.office_id = pl.office_id AND t.term_start = pl.seat_date
     AND t.politician_id = pl.politician_id AND t.start_precision = 'day';
  IF n <> 12 THEN
    RAISE EXCEPTION 'CC_0557 V1: % of 12 planned terms exist at day precision', n;
  END IF;

  -- V2 — each predecessor's term ends EXACTLY the day before, leaving no gap.
  --
  -- 🔴🔴 THIS GATE ASKED THE WRONG QUESTION UNTIL A CONTROL PROVED IT COULD NOT FIRE. It first
  -- asserted that no earlier term OVERLAPS the handover — and `office_terms_no_overlap` is
  -- `EXCLUDE USING gist (office_id WITH =, daterange(term_start, term_end, '[]') WITH &&)`, so
  -- the database already forbids exactly that, for any two terms on one office, whoever holds
  -- them. The control written to test it died on the constraint instead and the gate was never
  -- reached. An unreachable gate reads as protection and is not.
  --
  -- ▶ The failure the constraint CANNOT see is the opposite one: a predecessor closed too EARLY,
  -- which leaves the seat empty for days and satisfies every overlap rule. That is what this
  -- asks now. All twelve offices are held today, so all twelve must show a term ending 12-10.
  SELECT count(*), string_agg(format('%s (previous term ends %s)', pl.office_id, coalesce(prev.ends::text, 'never')), '; ')
    INTO n, bad
    FROM cc0557_plan pl
    LEFT JOIN LATERAL (
      SELECT max(t.term_end) AS ends
        FROM essentials.office_terms t
       -- 🔴 `term_start IS NULL` IS A PREVIOUS TERM AND `NULL < date` IS NOT FALSE, IT IS NULL.
       -- Writing this as `t.term_start < pl.seat_date` alone made the gate fail on Manhattan
       -- Beach, reporting "previous term ends never" for a term `seat_officeholder` HAD closed
       -- correctly at 12-10. Jen Fenton's row carries `term_start = NULL`,
       -- `start_precision = 'unknown'` from the phase-2 backfill, so the predicate dropped it
       -- and the gate accused the write of a gap it had not made. The same NULL is why the
       -- booklet, and not our own cohorts, had to name her seat in the first place.
       WHERE t.office_id = pl.office_id
         AND (t.term_start IS NULL OR t.term_start < pl.seat_date)
    ) prev ON true
   WHERE prev.ends IS DISTINCT FROM pl.seat_date - 1;
  IF n > 0 THEN
    RAISE EXCEPTION 'CC_0557 V2: % office(s) do not hand over cleanly — the previous term must end the day before 2026-12-11 — %', n, bad;
  END IF;

  -- V3 — repo-wide, not one is_vacant flag moved in either direction. This file clears none,
  -- and clearing one early would hand the master-only reachability gate a DEAD_GEOGRAPHY bucket
  -- under somebody else's name (`CC_0434`). Compared against the count captured before the write.
  SELECT count(*) INTO n FROM essentials.offices WHERE is_vacant;
  IF n <> (SELECT vacant_before FROM cc0557_vacant_before) THEN
    RAISE EXCEPTION 'CC_0557 V3: % offices are flagged vacant repo-wide, expected % — this file must move none',
      n, (SELECT vacant_before FROM cc0557_vacant_before);
  END IF;

  -- V4 — nobody ends up holding two seats on any of these four boards. The office_terms
  -- exclusion constraint forbids two people on one office; it CANNOT see one person on two, and
  -- that is exactly the shape the Norwalk chain would have created.
  SELECT count(*), string_agg(format('%s holds %s seats', who, c), '; ') INTO n, bad
    FROM (SELECT p.full_name AS who, count(*) AS c
            FROM cc0557_board b
            JOIN essentials.offices o ON o.district_id = b.district_id
            JOIN essentials.office_current_holder och ON och.office_id = o.id
            JOIN essentials.politicians p ON p.id = och.politician_id
           GROUP BY p.full_name HAVING count(*) > 1) q;
  IF n > 0 THEN
    RAISE EXCEPTION 'CC_0557 V4: % person/people hold more than one seat on these boards — %', n, bad;
  END IF;

  -- V5 — each board still has exactly five seats filled or fillable. A seating that silently
  -- dropped a continuing member would pass V1 and V2 and fail here.
  SELECT count(*), string_agg(format('district %s has %s offices', district_id, c), '; ') INTO n, bad
    FROM (SELECT b.district_id, count(o.id) AS c
            FROM cc0557_board b JOIN essentials.offices o ON o.district_id = b.district_id
           GROUP BY b.district_id) q
   WHERE q.c <> 5;
  IF n > 0 THEN
    RAISE EXCEPTION 'CC_0557 V5: % board(s) do not have five offices — %', n, bad;
  END IF;

  RAISE NOTICE 'CC_0557 OK — 12 seats written at 2026-12-11 across four cancelled at-large boards';
END $cc0557v$;

COMMIT;
