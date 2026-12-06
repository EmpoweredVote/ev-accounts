-- CC_0567 — Nevada Assembly: seat Shenea Booth in District 22, and vacate District 3.
--
-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- TWO SEATS, TWO DIFFERENT FAULTS. ONE IS OURS AND ONE IS THE WORLD MOVING.
-- ─────────────────────────────────────────────────────────────────────────────────────────────
--
-- Found 2026-12-01 by comparing our holders against the Legislature's own 84th (2027) roster
-- (https://www.leg.state.nv.us/App/Legislator/A/Assembly/Current/). Of 42 Assembly districts,
-- exactly two disagreed:
--
--   AD 22  we said Melissa R. Hardy      · the Legislature says Assemblymember Shenea Booth
--   AD  3  we said Selena Torres-Fossett · the Legislature says Vacant (empty party cell)
--
-- 🔴 AD 22 IS OUR BUG, AND ITS ROOT CAUSE IS A MISSING ELECTION RESULT, NOT A MISSING SEATING.
--    CC_0467 seated 41 of the 42 Assembly districts on 2026-11-04. It skipped AD 22 because
--    `race_candidates.result` is NULL for BOTH candidates in that race — the AP feed that
--    recorded every other Nevada race never recorded this one, so the wave's winner selection
--    could not see a winner. Hardy's row is therefore still the ORIGINAL ADR-0002 phase-2
--    backfill (migration 1459): `term_start NULL`, `term_end NULL`, precision 'unknown'. She has
--    been shown as the sitting member of a seat she lost, for four weeks.
--    ▶ THIS FILE DOES NOT INVENT THE RESULT. It seats from an OFFICEHOLDER source (below).
--      Recording AD 22's 2026 general result is a separate, still-owed act.
--
-- 🔴 AD 3 IS NOT STALE DATA. Torres-Fossett WON re-election (AP call, 64.81%) and CC_0467 seated
--    her correctly on 2026-11-04. She then resigned. The seat is genuinely empty today. This is
--    CLAUDE.md's "a certified result is not a fact about who holds the seat" running forwards:
--    the result was right, and the world moved after it.
--
-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- WHAT THIS FILE OVERWRITES, AND THE VALUES IT IS OVERWRITING
-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- Both helpers close a predecessor with an UNGUARDED `UPDATE office_terms SET term_end = …` and
-- write nothing to that row's source, so the closures are not recoverable from any file unless
-- this header records them. Measured against production 2026-12-01:
--
--   AD 22  office df4bfebc-ed84-4c03-b62f-22eee8fbe09a
--          term c31de22e-4933-407d-8b20-db0f272299b1 — Melissa R. Hardy
--          term_start NULL · term_end NULL · start_precision 'unknown'
--          source 'backfill from essentials.offices.politician_id (ADR 0002 phase 2, migration 1459)'
--          offices.is_vacant false · vacant_since NULL
--
--   AD  3  office 55d9dd70-bea2-48e4-87df-98efd96b8946
--          term a3dd735e-07c6-4b5f-992c-5ef65ce6a4eb — Selena Torres-Fossett
--          term_start 2026-11-04 · term_end NULL · start_precision 'day' · (written by CC_0467)
--          offices.is_vacant false · vacant_since NULL
--          (her earlier term cb7c5bf4-de43-4067-8760-96886dbc5dfb, already closed at 2026-11-03,
--           is NOT touched)
--
-- P4 refuses unless every one of those pre-images is exactly as stated.
--
-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- SOURCES, AND WHAT IS AND IS NOT ESTABLISHED
-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- AD 22 — the chamber's own member page, which outranks every aggregator (CLAUDE.md):
--   https://www.leg.state.nv.us/App/Legislator/A/Assembly/Current/22 read 2026-12-01 gives
--   "Assemblymember Shenea Booth", Party: Democratic, District 22, Carson City (775) 684-8823.
--   The roster row carries alt="Booth, Shenea". Term start 2026-11-04 on the same basis CC_0467
--   used for the other 41 seats: Nev. Const. art. 4 §3(1), "from the day next after their
--   election". ⚠ Her portrait slot on the roster is empty, so she has no headshot to import.
--
-- AD 3 — resignation, and the date is the weakest link in this file:
--   Announced Monday 2026-11-16. Nevada Current, published 2026-11-17T00:26:25Z, "Nevada
--   Democratic Assemblymember Selena Torres-Fossett announced Monday she is resigning from the
--   state Legislature"; also reported by the Las Vegas Review-Journal and KSNV.
--   🔴 NO EFFECTIVE DATE IS PUBLISHED ANYWHERE. 2026-11-16 is the ANNOUNCEMENT date, which the
--      outlets treat as the resignation date. CLAUDE.md's rule is departure + 1, so the first
--      vacant day is 2026-11-17 and `vacate_office` closes her term at 2026-11-16.
--      ▶ If a primary record (a resignation letter, an Assembly Journal entry, the Clark County
--        Commission's 2026-12-01 agenda packet) later gives a different effective date, THIS is
--        the value to correct, and it is the only soft number in the file.
--
-- ▶ SUCCESSOR ALREADY NAMED, DELIBERATELY NOT SEATED HERE. Natalia Jordan, political director of
--   SEIU Local 1107, was appointed to AD 3 by the Clark County Board of Commissioners on
--   2026-12-01, unanimously (The Nevada Independent, published 2026-12-01T10:37:46). She is not
--   written here for two reasons, and either alone is sufficient:
--     • An APPOINTMENT IS NOT AN ASSUMPTION OF OFFICE — CLAUDE.md names this as its own trap.
--     • The Legislature's roster still read "Vacant" when fetched 2026-12-01 ~20:28Z, about ten
--       hours after the vote. The chamber has not listed her.
--   Seat her from the day the chamber does, not from the day she was chosen.
--
-- ⚠ MORE NEVADA DRIFT IS COMING AND IS NOT IN THIS FILE. The same Nevada Independent piece
--   reports Senate Majority Leader Nicole Cannizzaro resigned Senate District 6 to become
--   Attorney General, and that Senate Democrats have recommended Assm. Shea Backus (D) — who
--   holds ASSEMBLY DISTRICT 37 in this database — to fill it. If Backus is appointed, AD 37
--   opens too. Neither is touched here; both want checking against the roster.
--
-- @incumbency-decision: gated — this closes Hardy's and Torres-Fossett's terms and opens Booth's,
-- so it restates who held AD 22 and AD 3 on election day 2026-11-03. The gate below measures it.
-- ─────────────────────────────────────────────────────────────────────────────────────────────

BEGIN;

-- ── Fixed identifiers, so this file is deterministic and re-runnable ──────────────────────────
CREATE TEMP TABLE cc0567_ids ON COMMIT DROP AS
SELECT '55d9dd70-bea2-48e4-87df-98efd96b8946'::uuid AS ad3_office,
       'df4bfebc-ed84-4c03-b62f-22eee8fbe09a'::uuid AS ad22_office,
       '0f31ccad-c79c-43cb-bb06-9392b9b2c908'::uuid AS torres_fossett,
       '02fa5b8b-2be7-4c5c-ae0b-ae01963625d1'::uuid AS hardy,
       'c7a1f3e2-5b84-4d96-a0e7-3f81d2c6b459'::uuid AS booth;

-- ── P1 — the two office ids really are NV Assembly districts 3 and 22 ─────────────────────────
DO $$
DECLARE v_ok int;
BEGIN
  SELECT count(*) INTO v_ok
    FROM cc0567_ids i
    JOIN essentials.offices o   ON o.id IN (i.ad3_office, i.ad22_office)
    JOIN essentials.districts d ON d.id = o.district_id
   WHERE lower(o.representing_state) = 'nv'
     AND o.title = 'Assemblymember'
     AND ((o.id = i.ad3_office  AND d.label = 'Assembly District 3')
       OR (o.id = i.ad22_office AND d.label = 'Assembly District 22'));
  IF v_ok <> 2 THEN
    RAISE EXCEPTION 'P1: expected the 2 pinned offices to be NV Assembly districts 3 and 22, got %', v_ok;
  END IF;
END $$;

-- ── P2 — Shenea Booth does not already exist, and the pinned uuid is unused ───────────────────
DO $$
DECLARE v_n int; v_names text;
BEGIN
  SELECT count(*), string_agg(full_name, ', ' ORDER BY full_name) INTO v_n, v_names
    FROM essentials.politicians
   WHERE (first_name ILIKE 'Shenea' OR full_name ILIKE '%Shenea%')
     AND last_name ILIKE 'Booth';
  IF v_n <> 0 THEN
    RAISE EXCEPTION 'P2: a Shenea Booth already exists (%) — link that row instead of inserting one', v_names;
  END IF;

  PERFORM 1 FROM essentials.politicians p, cc0567_ids i WHERE p.id = i.booth;
  IF FOUND THEN
    RAISE EXCEPTION 'P2: the pinned Booth uuid is already in use by another person';
  END IF;
END $$;

-- ── P3 — the AD22 race row we are about to link is unlinked, and is the 2026 general ──────────
DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n
    FROM essentials.race_candidates rc
    JOIN essentials.races r     ON r.id = rc.race_id
    JOIN essentials.elections e ON e.id = r.election_id
    JOIN cc0567_ids i           ON r.office_id = i.ad22_office
   WHERE rc.full_name = 'Shenea Booth'
     AND rc.politician_id IS NULL
     AND e.election_date = DATE '2026-11-03';
  IF v_n <> 1 THEN
    RAISE EXCEPTION 'P3: expected exactly 1 unlinked Shenea Booth row in the AD22 2026 general, got %', v_n;
  END IF;
END $$;

-- ── P4 — capture the pre-image this file overwrites, and refuse if it is not as the header says ─
CREATE TEMP TABLE cc0567_pre ON COMMIT DROP AS
SELECT ot.office_id, ot.id AS term_id, ot.politician_id,
       ot.term_start, ot.term_end, ot.start_precision,
       o.is_vacant, o.vacant_since
  FROM essentials.office_terms ot
  JOIN essentials.offices o ON o.id = ot.office_id
  JOIN cc0567_ids i ON ot.office_id IN (i.ad3_office, i.ad22_office)
 WHERE ot.term_end IS NULL;

DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM cc0567_pre;
  IF v_n <> 2 THEN
    RAISE EXCEPTION 'P4: expected exactly 2 open terms across the two offices, got %', v_n;
  END IF;

  PERFORM 1 FROM cc0567_pre pre, cc0567_ids i
   WHERE pre.office_id = i.ad22_office
     AND pre.term_id = 'c31de22e-4933-407d-8b20-db0f272299b1'::uuid
     AND pre.politician_id = i.hardy
     AND pre.term_start IS NULL AND pre.term_end IS NULL
     AND pre.start_precision = 'unknown'
     AND pre.is_vacant = false AND pre.vacant_since IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'P4: AD22 pre-image does not match the header'; END IF;

  PERFORM 1 FROM cc0567_pre pre, cc0567_ids i
   WHERE pre.office_id = i.ad3_office
     AND pre.term_id = 'a3dd735e-07c6-4b5f-992c-5ef65ce6a4eb'::uuid
     AND pre.politician_id = i.torres_fossett
     AND pre.term_start = DATE '2026-11-04' AND pre.term_end IS NULL
     AND pre.start_precision = 'day'
     AND pre.is_vacant = false AND pre.vacant_since IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'P4: AD3 pre-image does not match the header'; END IF;
END $$;

-- ── P5 — baseline for the three-part occupancy measurement, captured as a DELTA ───────────────
CREATE TEMP TABLE cc0567_mt_before ON COMMIT DROP AS
SELECT count(*) FILTER (WHERE NOT o.is_vacant) AS unflagged,
       count(*)                                AS total
  FROM essentials.offices_missing_terms m
  JOIN essentials.offices o ON o.id = m.office_id;

-- ── The plan: every politician whose office_terms rows this migration moves ───────────────────
CREATE TEMP TABLE cc0567_plan ON COMMIT DROP AS
SELECT i.booth AS politician_id FROM cc0567_ids i
UNION ALL SELECT i.hardy          FROM cc0567_ids i
UNION ALL SELECT i.torres_fossett FROM cc0567_ids i;

-- ═══ BLOCK A — incumbency snapshot, before any write to office_terms ══════════════════════════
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
   AND rc.politician_id IN (SELECT politician_id FROM cc0567_plan);

-- ═══ WRITES ══════════════════════════════════════════════════════════════════════════════════

-- W1 — Shenea Booth's person row. `party` stays NULL deliberately (antipartisan storage rule).
INSERT INTO essentials.politicians (id, full_name, first_name, last_name, is_active, source)
SELECT i.booth, 'Shenea Booth', 'Shenea', 'Booth', true,
       'Nevada Legislature 84th (2027) Assembly roster and member page for District 22, '
       || 'https://www.leg.state.nv.us/App/Legislator/A/Assembly/Current/22, read 2026-12-01: '
       || '"Assemblymember Shenea Booth", Party: Democratic, District 22, '
       || 'Carson City (775) 684-8823. CC_0567'
  FROM cc0567_ids i
 WHERE NOT EXISTS (SELECT 1 FROM essentials.politicians p WHERE p.id = i.booth);

-- W2 — link her 2026 general race row to that person
UPDATE essentials.race_candidates rc
   SET politician_id = i.booth
  FROM cc0567_ids i, essentials.races r, essentials.elections e
 WHERE rc.race_id = r.id
   AND e.id = r.election_id
   AND r.office_id = i.ad22_office
   AND e.election_date = DATE '2026-11-03'
   AND rc.full_name = 'Shenea Booth'
   AND rc.politician_id IS NULL;

-- W3 — AD 22: seat Booth from 2026-11-04. Closes Hardy at 2026-11-03 (term_end is INCLUSIVE),
--      so Hardy still held the seat on election day, which is what her is_incumbent=true asserts.
SELECT essentials.seat_officeholder(
         i.ad22_office, i.booth, DATE '2026-11-04',
         'Nevada Legislature 84th (2027) member page for Assembly District 22, '
         || 'https://www.leg.state.nv.us/App/Legislator/A/Assembly/Current/22, read 2026-12-01: '
         || '"Assemblymember Shenea Booth", Democratic, Carson City (775) 684-8823; roster row '
         || 'alt="Booth, Shenea". This is an OFFICEHOLDER source, not a result: AD22''s 2026 '
         || 'general result was never recorded (both race_candidates rows carry result = NULL), '
         || 'which is why CC_0467 skipped this seat and Melissa R. Hardy stayed seated. Term '
         || 'begins 2026-11-04 per Nev. Const. art. 4 §3(1), "from the day next after their '
         || 'election" — the basis CC_0467 used for the other 41 Assembly seats. CC_0567',
         'elected', 'day', 'term_expired')
  FROM cc0567_ids i;

-- W4 — AD 3: vacate from 2026-11-17. Closes Torres-Fossett at 2026-11-16 and sets is_vacant and
--      vacant_since. `p_how_ended` defaults to 'resigned', which is correct here.
SELECT essentials.vacate_office(
         i.ad3_office, DATE '2026-11-17',
         'Selena Torres-Fossett resigned Assembly District 3 after winning re-election. Announced '
         || 'Monday 2026-11-16 (Nevada Current, published 2026-11-17T00:26:25Z: "announced Monday '
         || 'she is resigning"; also Review-Journal, KSNV). The Legislature''s own 84th (2027) '
         || 'roster and its District 3 member page both read "Vacant" with an empty party cell '
         || 'when read 2026-12-01. NO EFFECTIVE DATE IS PUBLISHED: 2026-11-16 is the ANNOUNCEMENT '
         || 'date, treated as the departure date, so the first vacant day is 2026-11-17 '
         || '(departure + 1). SUCCESSOR NAMED BUT NOT SEATED: Natalia Jordan was appointed by the '
         || 'Clark County Board of Commissioners 2026-12-01 (The Nevada Independent, published '
         || '2026-12-01T10:37:46); an appointment is not an assumption of office, and the chamber '
         || 'had not listed her ~10h after the vote. Seat her when the roster does. CC_0567')
  FROM cc0567_ids i;

-- ═══ BLOCK B — incumbency gate ═══════════════════════════════════════════════════════════════
DO $$
DECLARE
  v_planned  int; v_scoped int; v_people int;
  v_created  int; v_repaired int; v_detail text;
BEGIN
  SELECT count(*) INTO v_planned FROM cc0567_plan;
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
    RAISE NOTICE 'incumbency guard: % race row(s) that drifted BEFORE this migration now agree', v_repaired;
  END IF;

  IF v_created > 0 THEN
    RAISE EXCEPTION E'incumbency guard: % race row(s) agreed with essentials.office_terms before this migration and contradict it now.\n%\n\nSettle it here, not on somebody else''s push.',
      v_created, coalesce(v_detail, '    (no detail)');
  END IF;
END $$;

-- ═══ POST-VERIFY ═════════════════════════════════════════════════════════════════════════════
DO $$
DECLARE
  v_holder uuid;
  v_name   text;
  v_start  date;
  v_end    date;
  v_vacant boolean;
  v_since  date;
  v_linked int;
  v_unf_a  int;
  v_unf_b  int;
  v_booth_inc boolean;
BEGIN
  -- A1 — AD 22 is now held by Booth, from 2026-11-04
  SELECT och.politician_id, p.full_name INTO v_holder, v_name
    FROM cc0567_ids i
    JOIN essentials.office_current_holder och ON och.office_id = i.ad22_office
    LEFT JOIN essentials.politicians p ON p.id = och.politician_id;
  IF v_holder IS NULL OR v_holder <> (SELECT booth FROM cc0567_ids) THEN
    RAISE EXCEPTION 'A1: AD22 should now be held by Shenea Booth, got % (%)', v_name, v_holder;
  END IF;

  SELECT ot.term_start INTO v_start
    FROM essentials.office_terms ot, cc0567_ids i
   WHERE ot.office_id = i.ad22_office AND ot.politician_id = i.booth AND ot.term_end IS NULL;
  IF v_start IS DISTINCT FROM DATE '2026-11-04' THEN
    RAISE EXCEPTION 'A1: Booth term_start should be 2026-11-04, got %', v_start;
  END IF;

  -- A2 — Hardy's term is closed at 2026-11-03, so she still covers election day
  SELECT ot.term_end INTO v_end
    FROM essentials.office_terms ot, cc0567_ids i
   WHERE ot.office_id = i.ad22_office AND ot.politician_id = i.hardy;
  IF v_end IS DISTINCT FROM DATE '2026-11-03' THEN
    RAISE EXCEPTION 'A2: Hardy term_end should be 2026-11-03, got %', v_end;
  END IF;

  -- A3 — AD 3 has no holder, is flagged vacant, and the flag carries its date
  PERFORM 1 FROM essentials.office_current_holder och, cc0567_ids i
   WHERE och.office_id = i.ad3_office AND och.politician_id IS NOT NULL;
  IF FOUND THEN RAISE EXCEPTION 'A3: AD3 should have no current holder'; END IF;

  SELECT o.is_vacant, o.vacant_since INTO v_vacant, v_since
    FROM essentials.offices o, cc0567_ids i WHERE o.id = i.ad3_office;
  IF NOT v_vacant OR v_since IS DISTINCT FROM DATE '2026-11-17' THEN
    RAISE EXCEPTION 'A3: AD3 should be flagged vacant since 2026-11-17, got is_vacant=% since=%',
      v_vacant, v_since;
  END IF;

  SELECT ot.term_end INTO v_end
    FROM essentials.office_terms ot
   WHERE ot.id = 'a3dd735e-07c6-4b5f-992c-5ef65ce6a4eb'::uuid;
  IF v_end IS DISTINCT FROM DATE '2026-11-16' THEN
    RAISE EXCEPTION 'A3: Torres-Fossett term_end should be 2026-11-16, got %', v_end;
  END IF;

  -- A4 — Booth's race row is linked to exactly one person row
  SELECT count(*) INTO v_linked
    FROM essentials.race_candidates rc, cc0567_ids i
   WHERE rc.full_name = 'Shenea Booth' AND rc.politician_id = i.booth;
  IF v_linked <> 1 THEN
    RAISE EXCEPTION 'A4: expected Booth linked to exactly 1 race row, got %', v_linked;
  END IF;

  -- A6 — 🔴 BOOTH'S OWN RACE ROW IS OUTSIDE THE INCUMBENCY GATE BY CONSTRUCTION, AND THE GATE
  --      CANNOT TELL YOU THAT. Block A only snapshots rows with `rc.politician_id IS NOT NULL`,
  --      and hers was NULL until W2 linked it, so she is in neither the before set nor the
  --      comparison — the gate passes on her silently however wrong she is. Asserted directly:
  --      her term starts 2026-11-04, the day AFTER the 2026-11-03 election, so no term of hers
  --      covers election day and the cached column must read false.
  SELECT rc.is_incumbent INTO v_booth_inc
    FROM essentials.race_candidates rc, cc0567_ids i
   WHERE rc.politician_id = i.booth;
  IF v_booth_inc IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'A6: Booth race row says is_incumbent=%, but her term begins 2026-11-04, after election day 2026-11-03',
      v_booth_inc;
  END IF;

  -- A5 — the occupancy baseline did not move. Neither office enters offices_missing_terms (both
  --      keep term rows), so this must be a ZERO delta; anything else means something else moved.
  SELECT unflagged INTO v_unf_b FROM cc0567_mt_before;
  SELECT count(*) FILTER (WHERE NOT o.is_vacant) INTO v_unf_a
    FROM essentials.offices_missing_terms m
    JOIN essentials.offices o ON o.id = m.office_id;
  IF v_unf_a <> v_unf_b THEN
    RAISE EXCEPTION 'A5: offices_missing_terms UNFLAGGED moved % -> %. This file must not move the baseline.',
      v_unf_b, v_unf_a;
  END IF;

  RAISE NOTICE 'CC_0567 OK — AD22 seated Shenea Booth from 2026-11-04 (Hardy closed 2026-11-03); AD3 vacant since 2026-11-17 (Torres-Fossett closed 2026-11-16); missing-terms unflagged steady at %',
    v_unf_a;
END $$;

COMMIT;
