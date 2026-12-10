-- CC_0605 — Los Angeles City Council District 4 is vacant from 2026-12-14.
--
-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- WHY. ONE PERSON WAS ABOUT TO HOLD TWO SEATS, AND NOTHING IN THE DATABASE COULD REFUSE IT.
-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- Nithya Raman won the November 2026 mayoral election. `essentials.office_terms` already records
-- her Mayor term beginning 2026-12-14 (written by CC_0456 from the 2026-11-03 California general),
-- and Karen Ruth Bass's Mayor term already closes 2026-12-13. That handover is correct and needs
-- nothing: the pair flips by date, which is what ADR 0002 is for.
--
-- 🔴 HER COUNCIL SEAT WAS NEVER CLOSED. Her District 4 term carries `term_start` NULL AND
--    `term_end` NULL — the unbounded daterange, which covers every date there is. So from
--    2026-12-14 `essentials.current_office_holders` returns her as the sitting holder of BOTH
--    the Mayor's office AND Council District 4, and the LA address result shows her twice.
--
-- 🔴 `office_terms_no_overlap` CANNOT CATCH THIS AND IS NOT MEANT TO. It excludes on
--    (office_id, daterange) — two people in ONE office. One person in TWO offices is explicitly
--    allowed and normal; migration 1458's own header lists it as case 6, "allowed (28 people
--    already hold >1)". There is no constraint between offices, so this had to be noticed.
--
-- Measured against production 2026-12-09. Four of the five LA seats in transition on 2026-12-14
-- were already correct (Mayor, CD3, CD9, City Attorney — closed predecessor plus a future-dated
-- successor). CD4 was the only one missing its closure, because it is the only one with no
-- successor to seat: nobody has been chosen, so no seating migration ever touched it.
--
-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- 🔴 A NULL SUCCESSOR HERE IS CORRECT, NOT A GAP. DO NOT GO LOOKING FOR A NAME.
-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- The seat is genuinely undetermined. Under the City Charter the Council may appoint through the
-- remainder of the term, call a special election, or appoint a caretaker until one is held; it has
-- not chosen. `essentials.office_next_term` excludes vacancy spans "it names nobody to show"
-- (CC_0341), so nothing in the read path will claim a successor is coming. That is the correct
-- behaviour and this file relies on it rather than working around it.
--
-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- WHAT THIS FILE OVERWRITES, AND THE VALUES IT IS OVERWRITING
-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- `vacate_office` closes a term with an UNGUARDED `UPDATE office_terms SET term_end = …`, so the
-- pre-image is only recoverable from this header. Measured against production 2026-12-09:
--
--   CD4  office  e65417cf-03c4-4d6f-886e-3f7cae97e728
--        term    4a431c0e-8f2b-4272-a7cb-8811d43818f6 — Nithya Raman
--                (politician 26dbe16a-9dff-42c0-939f-5b5e529063ca)
--        term_start 2024-12-09 · term_end NULL · start_precision 'day'
--        how_started NULL · how_ended NULL
--        source: 'CC_0606: City of Los Angeles, Office of the City Clerk - Election Division,
--                 "Current Elected Officials" … Supersedes: backfill from
--                 essentials.offices.politician_id (ADR 0002 phase 2, migration 1459) | CC_0394 …
--                 | CC_0397: term start RETURNED TO UNDATED …'
--        offices.is_vacant false · vacant_since NULL · description '' (empty)
--
-- 🔴 THE PRE-IMAGE ABOVE WAS RE-MEASURED 2026-12-10, AND IT IS NOT WHAT THIS FILE FIRST RECORDED.
--    As written on 2026-12-09 this header said `term_start NULL · start_precision 'unknown'`, and
--    P2 refused anything else. **CC_0606 was applied to production on 2026-12-09** and wrote a
--    SOURCED `term_start` 2024-12-09 at 'day' precision onto this very row — so P2 began refusing
--    this file, correctly: its header had stopped describing the database. Nothing is wrong with
--    either migration; they simply touch the same row and CC_0606 landed first.
--    ⚠ ONLY THE RECORDED PRE-IMAGE CHANGED. The gate is not loosened — P2 below still pins
--      term_start, term_end, start_precision and how_ended to exact values, so a THIRD change to
--      this row still stops the file. What this file WRITES is unchanged: it closes the term at
--      2026-12-13 and leaves term_start alone.
--
-- ⚠ THE `term_start` IS NOT THIS FILE'S TO TOUCH, DATED OR NOT. CC_0394 backfilled 2022-12-12 here
--   from the deprecated `politicians.valid_from` snapshot and CC_0397 took it back out as unsourced
--   and wrong for an EVEN-numbered district. CC_0606 then set 2024-12-09 from the City Clerk's
--   roster — the commencement of the term class whose expiry the roster prints against this seat.
--   Closing a term does not require knowing when it began, and `office_terms_dates_sane` passes on
--   either a NULL or a dated start. This file still writes nothing to that column.
--
-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- THE DATE, AND WHY IT IS NOT AN INDEPENDENT CLAIM
-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- The first vacant day is 2026-12-14 — the day Raman takes office as Mayor — so `vacate_office`
-- closes the council term at 2026-12-13 (CLAUDE.md: `vacant_since` is the first EMPTY day,
-- departure + 1; `term_end` is INCLUSIVE).
--
-- 🔑 THAT DATE IS NOT ASSERTED HERE. It is read from the Mayor term this database already holds
--    (P3 below refuses unless it is exactly 2026-12-14). The two facts are deliberately coupled:
--    she cannot begin as Mayor on one date and leave the council on another, and if the Mayor
--    term start is ever corrected, this closure is wrong in the same direction and by the same
--    amount. A separately sourced date here could drift away from it silently.
--
-- `how_ended` is 'resigned', the helper's default. It is not 'term_expired': the District 4 term
-- had years left to run. Taking the other office is what empties this one.
--
-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- THE DESCRIPTION, AND THE READ PATH IT DEPENDS ON
-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- A vacated seat with no successor otherwise renders as the word "Vacant" and nothing else, which
-- tells a District 4 resident nothing about what happened or what to expect. `offices.description`
-- flows to the API as `office_description` (districtQueries.ts: `o.description AS
-- office_description`), the same channel CC_0299 used to explain California's pre-election seats.
-- CD4's description is empty today, so nothing is displaced.
--
-- ⚠ THE TEXT IS DELIBERATELY SHORT, AND STOPS WHERE THE SOURCING STOPS. It states only what this
--   database can stand behind: who held the seat, when they left, why, and that no successor has
--   been chosen. The Council's options, the special-election motion before it and its likely
--   timing are all live politics that will change, and none of it is sourced in this repo. A
--   fuller explanation is wanted and is a separate, sourced act. Operator's decision 2026-12-09:
--   publish the minimal text now rather than wait for it.
--
-- 🔴 CC_0299 WROTE SENTENCES NO VOICE EVER READ, AND SAID SO: "WHETHER THE CARD RENDERS IT CANNOT
--    BE CHECKED FROM THIS REPO." It could not, and it did not — `office_description` appeared
--    NOWHERE in the essentials frontend, so all 20 of its California sentences reached the API and
--    were never shown to anyone. essentials #308 is the half that renders it, AND switches the
--    vacancy decision from the cached `is_vacant` flag to the derived `seat_status`.
--    ▶▶ APPLY THIS FILE ONLY AFTER essentials #308 IS DEPLOYED. `vacate_office` sets `is_vacant`
--       immediately, with no date logic, and until #308 ships the card renders off that flag — so
--       applying this first publishes District 4 as "Vacant" for five days while Raman still holds
--       it. The term closure itself is date-gated and harmless; the flag is not.
--
-- @incumbency-decision: gated — this closes Nithya Raman's District 4 term, so it restates how
-- long she held that seat. The closure is at 2026-12-13, AFTER the 2026-11-03 election, so no
-- race row's incumbency should move; the gate below is what proves that rather than assuming it.
-- ─────────────────────────────────────────────────────────────────────────────────────────────

-- ✅ APPLIED TO PRODUCTION 2026-12-10, as `ev_api` over DATABASE_URL (pure DML; `vacate_office`
--    is a function call, no DDL). Every gate passed; the final notice read:
--      "CC_0605 OK — LA CD4 closed 2026-12-13 (resigned), vacant since 2026-12-14, no successor;
--       Raman holds Mayor from 2026-12-14; missing-terms unflagged steady at 235"
--    incumbency guard: 1 person planned, 1 with a race row in the last year (2 rows), ZERO drift.
--
-- ⚠ VERIFIED AFTERWARDS ON A SEPARATE READ-ONLY CONNECTION (the migration-1592 rule — an
--   RLS-blinded role once updated 0 rows and still printed OK):
--     CD4 term  2024-12-09 → 2026-12-13, how_ended 'resigned', precision 'day'
--     CD4 office is_vacant=true, vacant_since=2026-12-14, description 151 chars
--     office_holders_as_of(2026-12-13):  CD4 Nithya Raman   · Mayor Karen Ruth Bass
--     office_holders_as_of(2026-12-14):  CD4 (VACANT)       · Mayor Nithya Raman
--     office_next_term rows for CD4: 0  (no successor claimed, as intended)
--
-- 🔴 THE ORDERING HELD, AND IT WAS LOAD-BEARING. Measured on the live API minutes after applying,
--    CD4 now serves `seat_status: 'held'` WHILE `is_vacant: true` — the two signals genuinely
--    disagree today. essentials #308 (merged b2a7e0ed, deployed live 01:33:54Z, confirmed by
--    grepping the served bundle) is what makes the card read the derived value, so the seat still
--    shows Raman. Applied before that deploy, this file would have published District 4 as
--    "Vacant" for five days while she still held it.
--
-- 🔴 THE DESCRIPTION REACHES THE ADDRESS PATH ONLY — THE BROWSE LANE STILL DROPS IT.
--    Verified on a CD4 coordinate: `office_description` = the full 151 chars. But
--    `/essentials/browse/by-area` returns `''` for the same office, because
--    `backend/src/lib/essentialsBrowseService.ts` HARD-CODES `office_description: ''` at lines
--    904, 1260 and 1360. `districtQueries.ts` fixed exactly this for the address path and the
--    browse service was never given the same treatment. So a resident who reaches CD4 by address
--    sees the explanation and one who reaches it by browsing does not. Same family as CC_0299's
--    "THE DATA WAS CORRECT AND THE READ PATH WAS NOT" — not a defect in this file, and OWED.

BEGIN;

-- ── Fixed identifiers, so this file is deterministic and re-runnable ──────────────────────────
CREATE TEMP TABLE cc0605_ids ON COMMIT DROP AS
SELECT 'e65417cf-03c4-4d6f-886e-3f7cae97e728'::uuid AS cd4_office,
       'b8c4bd9d-05ba-4751-b947-7a3d2645d3ef'::uuid AS mayor_office,
       '4a431c0e-8f2b-4272-a7cb-8811d43818f6'::uuid AS cd4_term,
       '26dbe16a-9dff-42c0-939f-5b5e529063ca'::uuid AS raman;

-- ── P1 — the pinned offices really are LA City Council District 4 and the LA Mayor ────────────
DO $$
DECLARE v_cd4 text; v_mayor text; v_city text;
BEGIN
  SELECT o.title, d.label INTO v_cd4, v_city
    FROM cc0605_ids i
    JOIN essentials.offices o   ON o.id = i.cd4_office
    JOIN essentials.districts d ON d.id = o.district_id;
  IF v_cd4 IS DISTINCT FROM 'Council Member' OR coalesce(v_city, '') NOT ILIKE '%4%' THEN
    RAISE EXCEPTION 'P1: pinned CD4 office is title=% district=%, not LA Council District 4',
      coalesce(v_cd4, '(none)'), coalesce(v_city, '(none)');
  END IF;

  SELECT o.title INTO v_mayor
    FROM cc0605_ids i JOIN essentials.offices o ON o.id = i.mayor_office;
  IF v_mayor IS DISTINCT FROM 'Mayor' THEN
    RAISE EXCEPTION 'P2: pinned Mayor office is title=%, not Mayor', coalesce(v_mayor, '(none)');
  END IF;
END $$;

-- ── P2 — the CD4 term row is EXACTLY the pre-image recorded in the header ─────────────────────
--    If any of it has moved since the header was RE-MEASURED on 2026-12-10, this file's header is
--    lying and it must not run. 🔴 It moved once already: CC_0606 wrote term_start 2024-12-09 at
--    'day' precision onto this row, and this gate is what caught it. Still an equality on all four
--    fields, so the next change stops the file too.
DO $$
DECLARE r record; v_n int;
BEGIN
  SELECT count(*) INTO v_n
    FROM essentials.office_terms t, cc0605_ids i WHERE t.office_id = i.cd4_office;
  IF v_n <> 1 THEN
    RAISE EXCEPTION 'P2: CD4 should carry exactly 1 term row, found % — vacate_office would pick one of them', v_n;
  END IF;

  SELECT t.id, t.politician_id, t.term_start, t.term_end, t.start_precision, t.how_ended
    INTO r
    FROM essentials.office_terms t, cc0605_ids i WHERE t.office_id = i.cd4_office;

  IF r.id IS DISTINCT FROM (SELECT cd4_term FROM cc0605_ids)
     OR r.politician_id IS DISTINCT FROM (SELECT raman FROM cc0605_ids)
     OR r.term_start IS DISTINCT FROM DATE '2024-12-09'
     OR r.term_end IS NOT NULL
     OR r.start_precision IS DISTINCT FROM 'day'
     OR r.how_ended IS NOT NULL THEN
    RAISE EXCEPTION 'P2: CD4 term pre-image moved — id=% politician=% start=% end=% precision=% how_ended=%',
      r.id, r.politician_id, r.term_start, r.term_end, r.start_precision, coalesce(r.how_ended, '(null)');
  END IF;
END $$;

-- ── P3 — the vacancy DATE is read from Raman's Mayor term, not asserted ───────────────────────
DO $$
DECLARE v_start date; v_pid uuid;
BEGIN
  SELECT t.term_start, t.politician_id INTO v_start, v_pid
    FROM essentials.office_terms t, cc0605_ids i
   WHERE t.office_id = i.mayor_office AND t.politician_id = i.raman;

  IF v_pid IS NULL THEN
    RAISE EXCEPTION 'P3: no Mayor term for Nithya Raman — the premise of this file is absent';
  END IF;
  IF v_start IS DISTINCT FROM DATE '2026-12-14' THEN
    RAISE EXCEPTION 'P3: Raman''s Mayor term starts %, so CD4''s first vacant day is not 2026-12-14. Correct both together.',
      coalesce(v_start::text, '(null)');
  END IF;
END $$;

-- ── P4 — the office carries no description that this file would silently destroy ──────────────
DO $$
DECLARE v_desc text; v_vacant boolean;
BEGIN
  SELECT coalesce(o.description, ''), o.is_vacant INTO v_desc, v_vacant
    FROM essentials.offices o, cc0605_ids i WHERE o.id = i.cd4_office;
  IF v_desc <> '' THEN
    RAISE EXCEPTION 'P4: CD4 already carries a description (%) — read it before overwriting', left(v_desc, 120);
  END IF;
  IF v_vacant THEN
    RAISE EXCEPTION 'P4: CD4 is already flagged vacant — something else moved; re-measure before running this';
  END IF;
END $$;

-- ── Occupancy baseline, to prove this file does not move it ───────────────────────────────────
CREATE TEMP TABLE cc0605_mt_before ON COMMIT DROP AS
SELECT count(*) FILTER (WHERE NOT o.is_vacant) AS unflagged
  FROM essentials.offices_missing_terms m
  JOIN essentials.offices o ON o.id = m.office_id;

-- ── The people this file touches, for the incumbency gate ─────────────────────────────────────
CREATE TEMP TABLE cc0605_plan ON COMMIT DROP AS
SELECT i.raman AS politician_id FROM cc0605_ids i;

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
   AND rc.politician_id IN (SELECT politician_id FROM cc0605_plan);

-- ═══ WRITES ══════════════════════════════════════════════════════════════════════════════════

-- W1 — close District 4 as of the first vacant day, and flag the seat. `how_ended` is 'resigned',
--      the helper's default: the term had years left, so it did not expire.
SELECT essentials.vacate_office(
         i.cd4_office, DATE '2026-12-14',
         'Nithya Raman left Los Angeles City Council District 4 on taking office as Mayor of Los '
         || 'Angeles. The date is NOT independently asserted here: it is her Mayor term start as '
         || 'already recorded in essentials.office_terms by CC_0456 from the 2026-11-03 California '
         || 'general (precondition P3 refuses unless that term begins 2026-12-14), so the two '
         || 'facts move together. First vacant day 2026-12-14, council term closed 2026-12-13 '
         || '(departure + 1, term_end inclusive). NO SUCCESSOR IS WRITTEN AND NONE IS KNOWN: the '
         || 'Council had not chosen how to fill the seat. CC_0605',
         'resigned')
  FROM cc0605_ids i;

-- W2 — say what happened, so an empty seat is not just the word "Vacant". Rendered by the vacant
--      card via office_description (essentials #308). Minimal and sourced; see the header.
UPDATE essentials.offices o
   SET description = 'Nithya Raman held this seat until December 14, 2026, when she took office '
                  || 'as Mayor of Los Angeles. The seat is vacant and no successor has been chosen.'
  FROM cc0605_ids i
 WHERE o.id = i.cd4_office;

-- ═══ BLOCK B — incumbency gate ═══════════════════════════════════════════════════════════════
DO $$
DECLARE
  v_planned int; v_scoped int; v_people int;
  v_created int; v_repaired int; v_detail text;
BEGIN
  SELECT count(*) INTO v_planned FROM cc0605_plan;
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
  v_end date; v_how text; v_vacant boolean; v_since date;
  v_holder_now uuid; v_desc text; v_next int;
  v_unf_b int; v_unf_a int; v_mayor_holder uuid;
BEGIN
  -- A1 — the council term is closed the day before she becomes Mayor
  SELECT t.term_end, t.how_ended INTO v_end, v_how
    FROM essentials.office_terms t, cc0605_ids i WHERE t.id = i.cd4_term;
  IF v_end IS DISTINCT FROM DATE '2026-12-13' OR v_how IS DISTINCT FROM 'resigned' THEN
    RAISE EXCEPTION 'A1: CD4 term should end 2026-12-13 how_ended=resigned, got %/%',
      coalesce(v_end::text, '(null)'), coalesce(v_how, '(null)');
  END IF;

  -- A2 — the seat is flagged vacant from the first empty day
  SELECT o.is_vacant, o.vacant_since, coalesce(o.description, '') INTO v_vacant, v_since, v_desc
    FROM essentials.offices o, cc0605_ids i WHERE o.id = i.cd4_office;
  IF NOT v_vacant OR v_since IS DISTINCT FROM DATE '2026-12-14' THEN
    RAISE EXCEPTION 'A2: CD4 should be vacant since 2026-12-14, got is_vacant=% since=%',
      v_vacant, coalesce(v_since::text, '(null)');
  END IF;
  IF v_desc = '' THEN
    RAISE EXCEPTION 'A2: CD4 description is empty — the vacant card would say nothing';
  END IF;

  -- A3 — 🔴 THE WHOLE POINT. She holds CD4 today and does NOT hold it on the 14th, and the only
  --      thing that changed is the calendar. Asserted through office_holders_as_of, the same
  --      date comparison current_office_holders uses.
  SELECT politician_id INTO v_holder_now
    FROM essentials.office_holders_as_of(DATE '2026-12-13') h, cc0605_ids i
   WHERE h.office_id = i.cd4_office;
  IF v_holder_now IS DISTINCT FROM (SELECT raman FROM cc0605_ids) THEN
    RAISE EXCEPTION 'A3: on 2026-12-13 CD4 should still be held by Raman, got %',
      coalesce(v_holder_now::text, '(nobody)');
  END IF;

  SELECT politician_id INTO v_holder_now
    FROM essentials.office_holders_as_of(DATE '2026-12-14') h, cc0605_ids i
   WHERE h.office_id = i.cd4_office;
  IF v_holder_now IS NOT NULL THEN
    RAISE EXCEPTION 'A3: on 2026-12-14 CD4 should be held by nobody, got %', v_holder_now;
  END IF;

  -- A4 — and she IS the Mayor that day. The double-seating this file exists to end is gone.
  SELECT politician_id INTO v_mayor_holder
    FROM essentials.office_holders_as_of(DATE '2026-12-14') h, cc0605_ids i
   WHERE h.office_id = i.mayor_office;
  IF v_mayor_holder IS DISTINCT FROM (SELECT raman FROM cc0605_ids) THEN
    RAISE EXCEPTION 'A4: on 2026-12-14 Raman should hold the Mayor office, got %',
      coalesce(v_mayor_holder::text, '(nobody)');
  END IF;

  -- A5 — nothing claims a successor is coming, because nobody has been chosen
  SELECT count(*) INTO v_next
    FROM essentials.office_next_term n, cc0605_ids i WHERE n.office_id = i.cd4_office;
  IF v_next <> 0 THEN
    RAISE EXCEPTION 'A5: CD4 has % next-term row(s); no successor has been chosen', v_next;
  END IF;

  -- A6 — the occupancy baseline did not move. CD4 keeps a term row, so it never enters
  --      offices_missing_terms: this must be a ZERO delta.
  SELECT unflagged INTO v_unf_b FROM cc0605_mt_before;
  SELECT count(*) FILTER (WHERE NOT o.is_vacant) INTO v_unf_a
    FROM essentials.offices_missing_terms m
    JOIN essentials.offices o ON o.id = m.office_id;
  IF v_unf_a <> v_unf_b THEN
    RAISE EXCEPTION 'A6: offices_missing_terms UNFLAGGED moved % -> %. This file must not move the baseline.',
      v_unf_b, v_unf_a;
  END IF;

  RAISE NOTICE 'CC_0605 OK — LA CD4 closed 2026-12-13 (resigned), vacant since 2026-12-14, no successor; Raman holds Mayor from 2026-12-14; missing-terms unflagged steady at %',
    v_unf_a;
END $$;

COMMIT;
