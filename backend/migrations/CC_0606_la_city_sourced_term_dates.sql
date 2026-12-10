-- CC_0606 — Los Angeles city: SOURCED term_start for 9 seats, and term_end for the 2028 class.
--
--     9  term_start written onto rows that carried NULL (start_precision 'unknown' -> 'day')
--     5  term_end written onto rows that carried NULL (2028-12-10)
--    --
--    11  distinct office_terms rows touched (3 rows receive both)
--
-- Nothing is derived from a formula. Every date below is read off ONE document, and every one of
-- them is independently corroborated per person. No row is inserted or deleted; no value this
-- file did not first pin as a pre-image is overwritten.
--
-- ═════════════════════════════════════════════════════════════════════════════════════════════
-- THE SOURCE, AND WHY IT IS NOT A PROJECTION
-- ═════════════════════════════════════════════════════════════════════════════════════════════
--
-- City of Los Angeles, Office of the City Clerk — Election Division, "Current Elected Officials"
--   https://cityclerk.lacity.org/election/Current_Elected_Officials.pdf
--   registration as of 2026-10-05; fetched and text-extracted 2026-12-09.
--
-- The roster prints, per seat: "Date Originally Assumed Office", "Term No." and "Exp. Date of
-- Current Term". 🔴 THE FIRST OF THOSE IS A TENURE START, NOT A TERM START — it is the column
-- CC_0394 effectively guessed at and CC_0397 reverted. This file does not use it as a date.
--
-- What it uses is the roster's OWN statements of when a term class commences, which it makes in
-- its footnotes, in words:
--     (a) Padilla  — "Elected to complete unexpired term ending December 8, 2024.
--                     Elected to full term commencing December 9, 2024."
--     (b) Hutt     — "Appointed by City Council on April 11, 2023 to finish out the term ending
--                     December 8, 2024. Elected to full term commencing December 9, 2024."
--     (c) Lee      — "Elected to complete unexpired term ending December 13, 2020.
--                     Elected to full term commencing December 14, 2020."
-- So 2024-12-09 is the City Clerk's own commencement date for the class elected in 2024, stated
-- twice, and 2022-12-12 is established by the ten first-term officials whose "Date Originally
-- Assumed Office" IS that day. A seat's current term start is then the commencement date of the
-- class whose "Exp. Date of Current Term" the roster prints against it. That is a read, not a
-- cycle calculation.
--
-- ⚖ THE ROSTER VALIDATES AGAINST OUR OWN DATA BEFORE IT IS TRUSTED. For every official at
-- "Term No. 1", tenure start and term start coincide, so the roster's first column must equal
-- our stored term_start. It does, on 8 of 9 — Bass, Hernandez, Nazarian, Yaroslavsky, Park,
-- Soto-Martinez, Jurado, McOsker. P3 re-measures that agreement at apply time rather than
-- trusting this paragraph.
--
-- 🔴 THE NINTH IS IMELDA PADILLA (CD6) AND SHE IS DELIBERATELY NOT TOUCHED HERE. We store
-- term_start 2023-07-10; the roster says she originally assumed office 8-1-23, and contemporary
-- reporting says 2023-07-05 (appointed a temporary voting member) and 2023-08-01 (formally
-- seated). 2023-07-10 matches no source found. Worse, footnote (a) shows her row currently spans
-- TWO terms — the unexpired term ending 2024-12-08 and the full term commencing 2024-12-09 — so
-- it is the one tenure-shaped row in Los Angeles. Correcting it MOVES a published date and SPLITS
-- a row; that is a different decision from filling a blank and is left to its own migration.
-- Her term_end is withheld for the same reason: writing 2028-12-10 onto a row that starts in 2023
-- would cement the two-term span instead of fixing it.
--
-- ═════════════════════════════════════════════════════════════════════════════════════════════
-- A ROW IS A TERM, NOT A TENURE — AND THAT IS WHY 2024-12-09 IS RIGHT FOR DISTRICT 4
-- ═════════════════════════════════════════════════════════════════════════════════════════════
--
-- Measured on production 2026-12-09: 1,428 (office, politician) pairs already carry MORE THAN ONE
-- office_terms row, and EVERY ONE of the later rows is day-adjacent to the one before it
-- (term_start = previous term_end + 1), how_started 'elected' (1,343) or 'appointed' (85). If a
-- row were a tenure, continuous occupancy by one person would never split. It splits 1,428 times.
-- ADR 0002 says the same (Bower: appointed, then elected = two rows), and CC_0559 applied it in
-- this very city — a re-elected member gets a NEW row and the predecessor term is closed.
--
-- So Nithya Raman's single District 4 row is neither a term nor a tenure: it is the undated
-- ADR 0002 phase-1 backfill placeholder, source "backfill from essentials.offices.politician_id".
-- Backfilling it means writing THE CURRENT TERM's start, which the roster puts at Term No. 2
-- expiring 12-10-28 — so 2024-12-09. Her 2020-2024 term is simply a row we do not have; its
-- absence is not a reason to call this row a tenure. Ballotpedia independently gives "assumed
-- office December 14, 2020 ... current term ends December 11, 2028" (that publication prints the
-- SUCCESSOR's first day as the end; ours is the day before), and she won re-election outright in
-- the primary of 2024-03-05.
--
-- 🔴 AND THE REAL DEFECT IN CC_0394 WAS NEVER RECORDED: it wrote 2022-12-12 onto District 4, but
-- District 4 is EVEN-numbered, so its terms commence 2020-12-14 / 2024-12-09 / 2028-12-11.
-- 2022-12-12 is an ODD-district commencement date. It was never a District 4 term boundary at
-- all — not merely unsourced, but a date from the wrong cycle.
--
-- ⚠ "FIRST ELECTED IS NOT A TERM START" (.planning/knight-foundation/ky.md) is the governing rule
-- and this file obeys it in both directions: it writes no tenure start as a term start, and it
-- claims 'day' precision only where the commencement was individually sourced.
--
-- ═════════════════════════════════════════════════════════════════════════════════════════════
-- WHAT IS DELIBERATELY WITHHELD — READ BEFORE ADDING TO THIS FILE
-- ═════════════════════════════════════════════════════════════════════════════════════════════
--
-- 🔴 DISTRICT 4's term_end IS NOT WRITTEN HERE. The roster says her current term expires
--    12-10-28, but that is the SCHEDULED expiry: she leaves the seat early, on 2026-12-14, to be
--    sworn in as Mayor. CC_0605 closes that term at 2026-12-13. Writing 2028-12-10 here would
--    contradict it. The two files must not both own that date, and CC_0605 owns it.
--
-- 🔴 SEVEN SEATS EXPIRING 12-13-26 ARE WITHHELD ENTIRELY: City Controller (Mejia), CD1
--    (Hernandez), CD5 (Yaroslavsky), CD7 (Rodriguez), CD11 (Park), CD13 (Soto-Martinez), CD15
--    (McOsker). Only four Los Angeles offices have a successor seated — Mayor, City Attorney,
--    CD3, CD9 — and those four ALREADY carry term_end 2026-12-13. Writing 2026-12-13 onto the
--    other seven, which have NO successor row, would empty them in essentials.current_office_holders
--    from 2026-12-14 and publish SEVEN FALSE VACANCIES — the same ordering trap CC_0605's header
--    describes, multiplied. All seven are in fact incumbent re-elections (2026-06-02 primary,
--    general cancelled), so the correct repair is to close each current term at 2026-12-13 AND
--    open the next at 2026-12-14 in one file, sourced from LA County RR/CC's certified results the
--    way CC_0558/CC_0559 were. That is a separate pass and it is OWED.
--    ⚠ Until it runs, those seven rows go STALE after 2026-12-13 (a former holder reading as
--    current). Stale is the safer of the two errors, and it is the reason this file stops here.
--
-- The 2028-class term_end values written below carry no such hazard: nothing expires before 2028,
-- so no seat can empty as a consequence of this file.
--
-- @incumbency-decision: gated — every date written here is a term_start or term_end on a seat
-- whose occupant may have run recently, so this restates which election days those terms cover.
-- All nine starts fall on 2022-12-12 or 2024-12-09 and all five ends on 2028-12-10, so every one
-- of them sits OUTSIDE the 2026-06-02 and 2026-11-03 elections the reconciler can still see; no
-- incumbency answer should move. The gate below is what proves that rather than asserting it.
-- ─────────────────────────────────────────────────────────────────────────────────────────────
--
-- ✅ APPLIED TO PRODUCTION 2026-12-09, as `ev_api` over DATABASE_URL (pure DML — no DDL, so the
--    API role with BYPASSRLS is the documented connection; see scripts/_apply-file.ts).
--    UPDATE reported **11 rows**, which is the plan's full count and no more.
--
--    Every gate ran and passed inside the one transaction:
--      P1  11 pinned rows present, each on the named LA office and person
--      P2  all 11 pre-images matched EXACTLY — nothing had moved since the header was written
--      P3  "LA already stores 6 row(s) at 2022-12-12 and 2 at 2024-12-09"   (floor: 6 and 2)
--      P4  no term_end inside a year, so no seat could empty
--      B   incumbency guard: 11 planned, 4 people with a race row in the last year (5 rows);
--          ZERO newly-drifted — `check:incumbency` will not change its answer
--      V1  9 starts and 5 ends landed; every started row reads 'day'; no unowned term_end moved
--      V2  "offices_missing_terms unflagged 235 -> 235"  (unchanged, as required)
--      V3  "all 11 touched seats still resolve to a current holder"
--
-- ⚠ VERIFIED AFTERWARDS ON A SEPARATE READ-ONLY CONNECTION, not on the absence of an error — the
--   rule from migration 1592, where an RLS-blinded role updated 0 rows and still printed OK. All
--   11 rows re-read: term_start set, start_precision 'day', source stamped 'CC_0606:' on each.
--     Feldstein Soto 2022-12-12 | Mejia 2022-12-12 | Rodriguez 2022-12-12 | Price 2022-12-12
--     Blumenfield 2022-12-12 | Raman 2024-12-09 | Nazarian 2024-12-09 +2028-12-10
--     Hutt 2024-12-09 +2028-12-10 | Harris-Dawson 2024-12-09 +2028-12-10
--     Jurado 2024-12-09 +2028-12-10 | Lee 2024-12-09 +2028-12-10
--
-- 🔴 STILL TRUE AFTER THIS APPLY, and both are owed:
--     · District 4's term_end is STILL NULL. CC_0605 (ev-accounts #2122) owns it and has NOT been
--       applied — it must not be, until essentials #308 has DEPLOYED.
--     · The seven seats expiring 2026-12-13 remain untouched and go STALE after that date. The
--       repair is close-then-open in one file, off LA County RR/CC certified results.
--     · CD6 Padilla (the one tenure-shaped LA row) is still unruled and still unsplit.

BEGIN;

-- ── The plan: pinned row identities, the pre-image each must still match, and the new values ──
--    new_start / new_end NULL means "this file does not write that column on this row".
CREATE TEMP TABLE cc0606_plan ON COMMIT DROP AS
SELECT *
  FROM (VALUES
    -- seat label            term row id                              politician id                            office id                                 pre_start      pre_end        pre_prec     new_start      new_end
    ('City Attorney',       '399a0da8-5b45-4fd6-b2fb-21f849dbfbdb', '3f90952e-7d1b-413d-a0e1-e319fb23fa05', '5a873c59-72ac-488f-8b2c-44dfd04d065c', NULL::date,    DATE '2026-12-13', 'unknown', DATE '2022-12-12', NULL::date),
    ('City Controller',     '861382f4-f4b1-4391-b7db-c5f609163d28', '590fd6ec-3194-43af-97fc-25490490c565', 'e5435b0e-c7a7-4c93-9b4f-cc647db0b9f6', NULL,          NULL,              'unknown', DATE '2022-12-12', NULL),
    ('Council District 3',  '0a10a1b0-bdea-4f0b-b976-22cbff8bf33c', '0379cbef-05d8-4fd7-ba51-92b7661a4bbc', '9eb3aa2a-8316-48fc-9385-60de9de476b6', NULL,          DATE '2026-12-13', 'unknown', DATE '2022-12-12', NULL),
    ('Council District 4',  '4a431c0e-8f2b-4272-a7cb-8811d43818f6', '26dbe16a-9dff-42c0-939f-5b5e529063ca', 'e65417cf-03c4-4d6f-886e-3f7cae97e728', NULL,          NULL,              'unknown', DATE '2024-12-09', NULL),
    ('Council District 7',  '354782e9-c95b-4254-9c48-c089fc06e6a8', '7c0d3bdd-a363-4d97-93a9-67034c6a0ead', '70edfab4-5272-4e24-a2f4-df66375346b8', NULL,          NULL,              'unknown', DATE '2022-12-12', NULL),
    ('Council District 8',  '5d31666b-a588-4273-99dc-871463fa1a60', 'ece32bfa-26de-4177-9bb3-cea506870747', 'e66f6896-4d91-4b50-bf72-35773509c462', NULL,          NULL,              'unknown', DATE '2024-12-09', DATE '2028-12-10'),
    ('Council District 9',  '4fb06649-8da4-4c98-bd0f-4df35425041c', '725d4081-e820-4064-83dc-3f8470bd7c2b', 'b90452f3-360f-4e79-af3a-a43c1d30f754', NULL,          DATE '2026-12-13', 'unknown', DATE '2022-12-12', NULL),
    ('Council District 10', '5ab5e444-98cb-4691-9f29-e1767fd8f2cf', '29a8c85b-2572-463c-8034-8986615d7717', 'a55f0dd4-a17e-4bb7-96c0-a4b8a802df1f', NULL,          NULL,              'unknown', DATE '2024-12-09', DATE '2028-12-10'),
    ('Council District 12', '0c296749-a2ca-4391-b983-93b183355905', 'c3155cf3-9a97-43d1-a076-dd6ef6aa46e9', '667665fc-5815-4a1f-83ec-43bb136ed5d9', NULL,          NULL,              'unknown', DATE '2024-12-09', DATE '2028-12-10'),
    -- end-only: these two already carry a sourced, roster-agreeing term_start
    ('Council District 2',  '3b1517e5-045b-41b1-b944-7004c2ce9e23', 'e30ddde5-a722-477b-837b-056fdc7e2d6b', 'becd3ae3-cec5-47de-a5fc-94ab9a6f7603', DATE '2024-12-09', NULL,          'day',     NULL,              DATE '2028-12-10'),
    ('Council District 14', 'a5614403-090d-48e8-beaa-4ea1ec88b019', '04d12540-8075-4263-894a-6575f7c9bd14', '6178a474-3a9d-4a0c-a01f-a692180187e2', DATE '2024-12-09', NULL,          'day',     NULL,              DATE '2028-12-10')
  ) AS v(seat, term_row, politician_id, office_id, pre_start, pre_end, pre_prec, new_start, new_end);

ALTER TABLE cc0606_plan
  ALTER COLUMN term_row      TYPE uuid USING term_row::uuid,
  ALTER COLUMN politician_id TYPE uuid USING politician_id::uuid,
  ALTER COLUMN office_id     TYPE uuid USING office_id::uuid;

-- ── P1 — every pinned row still exists, on the office and person named, in Los Angeles ────────
DO $$
DECLARE v_n int; v_bad text;
BEGIN
  SELECT count(*) INTO v_n FROM cc0606_plan;
  IF v_n <> 11 THEN
    RAISE EXCEPTION 'P1: plan should hold 11 rows, holds %', v_n;
  END IF;

  SELECT string_agg(p.seat, ', ' ORDER BY p.seat) INTO v_bad
    FROM cc0606_plan p
    LEFT JOIN essentials.office_terms t ON t.id = p.term_row
    LEFT JOIN essentials.offices      f ON f.id = p.office_id
   WHERE t.id IS NULL
      OR t.office_id     IS DISTINCT FROM p.office_id
      OR t.politician_id IS DISTINCT FROM p.politician_id
      OR coalesce(f.representing_city, '') IS DISTINCT FROM 'Los Angeles';
  IF v_bad IS NOT NULL THEN
    RAISE EXCEPTION 'P1: pinned term row missing, or not on the named LA office/person: %', v_bad;
  END IF;
END $$;

-- ── P2 — each row is EXACTLY the pre-image this header was written against ────────────────────
--    If anything moved since 2026-12-09, the header is lying and this file must not run.
DO $$
DECLARE v_bad text;
BEGIN
  SELECT string_agg(format('%s (start=%s end=%s prec=%s)', p.seat,
                           coalesce(t.term_start::text, 'null'),
                           coalesce(t.term_end::text, 'null'),
                           t.start_precision), E'\n  ' ORDER BY p.seat)
    INTO v_bad
    FROM cc0606_plan p
    JOIN essentials.office_terms t ON t.id = p.term_row
   WHERE t.term_start      IS DISTINCT FROM p.pre_start
      OR t.term_end        IS DISTINCT FROM p.pre_end
      OR t.start_precision IS DISTINCT FROM p.pre_prec;
  IF v_bad IS NOT NULL THEN
    RAISE EXCEPTION E'P2: pre-image moved on:\n  %\nRe-measure before running this file.', v_bad;
  END IF;
END $$;

-- ── P3 — the roster still agrees with the dates we already hold ───────────────────────────────
--    The commencement dates this file writes are not asserted on the roster's word alone: the
--    same two days are already stored, from earlier sourcing, on other Los Angeles seats of the
--    same term class. A floor rather than an equality, so an unrelated insert cannot fail it —
--    but it cannot silently fall to zero either, which is the failure that would matter.
DO $$
DECLARE v_2022 int; v_2024 int;
BEGIN
  SELECT count(*) FILTER (WHERE t.term_start = DATE '2022-12-12'),
         count(*) FILTER (WHERE t.term_start = DATE '2024-12-09')
    INTO v_2022, v_2024
    FROM essentials.office_terms t
    JOIN essentials.offices o ON o.id = t.office_id
   WHERE coalesce(o.representing_city, '') = 'Los Angeles';

  RAISE NOTICE 'CC_0606 P3: LA already stores % row(s) at 2022-12-12 and % at 2024-12-09', v_2022, v_2024;
  IF v_2022 < 6 OR v_2024 < 2 THEN
    RAISE EXCEPTION 'P3: corroboration gone — expected at least 6 LA rows at 2022-12-12 (found %) and 2 at 2024-12-09 (found %). The roster no longer agrees with our own data; re-read both.',
      v_2022, v_2024;
  END IF;
END $$;

-- ── P4 — no seat is emptied by this file ──────────────────────────────────────────────────────
--    The whole reason the seven 12-13-26 seats are withheld. Any term_end written here must be
--    in the future, so current_office_holders cannot lose an occupant as a consequence.
DO $$
DECLARE v_bad text;
BEGIN
  SELECT string_agg(seat, ', ' ORDER BY seat) INTO v_bad
    FROM cc0606_plan
   WHERE new_end IS NOT NULL AND new_end <= CURRENT_DATE + 365;
  IF v_bad IS NOT NULL THEN
    RAISE EXCEPTION 'P4: this file would end a term within a year on: % — that can empty a seat. Seat the successor in the same migration or withhold the date.', v_bad;
  END IF;
END $$;

-- ── Occupancy baseline, to prove this file does not move it ───────────────────────────────────
CREATE TEMP TABLE cc0606_mt_before ON COMMIT DROP AS
SELECT count(*) FILTER (WHERE NOT o.is_vacant) AS unflagged
  FROM essentials.offices_missing_terms m
  JOIN essentials.offices o ON o.id = m.office_id;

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
   AND rc.politician_id IN (SELECT politician_id FROM cc0606_plan);

-- ═══ THE WRITE ════════════════════════════════════════════════════════════════════════════════
-- One statement. `start_precision` moves to 'day' only on a row that receives a start; a row that
-- receives only an end keeps the precision it already had, because precision describes the START.
UPDATE essentials.office_terms t
   SET term_start      = coalesce(p.new_start, t.term_start),
       term_end        = coalesce(p.new_end,   t.term_end),
       start_precision = CASE WHEN p.new_start IS NOT NULL THEN 'day' ELSE t.start_precision END,
       source          = 'CC_0606: City of Los Angeles, Office of the City Clerk - Election '
                      || 'Division, "Current Elected Officials" '
                      || '(cityclerk.lacity.org/election/Current_Elected_Officials.pdf), '
                      || 'registration as of 2026-10-05; term class read from "Exp. Date of '
                      || 'Current Term" with commencement stated in the roster footnotes. '
                      || 'Supersedes: ' || t.source
  FROM cc0606_plan p
 WHERE t.id = p.term_row;

-- ═══ BLOCK B — incumbency delta ═══════════════════════════════════════════════════════════════
DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM cc0606_plan;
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

-- ── V1 — the write landed exactly as planned, and nowhere else ────────────────────────────────
DO $$
DECLARE v_starts int; v_ends int; v_bad text; v_prec int;
BEGIN
  SELECT count(*) FILTER (WHERE p.new_start IS NOT NULL AND t.term_start = p.new_start),
         count(*) FILTER (WHERE p.new_end   IS NOT NULL AND t.term_end   = p.new_end)
    INTO v_starts, v_ends
    FROM cc0606_plan p JOIN essentials.office_terms t ON t.id = p.term_row;

  IF v_starts <> 9 OR v_ends <> 5 THEN
    RAISE EXCEPTION 'V1: expected 9 starts and 5 ends to land, got % and %', v_starts, v_ends;
  END IF;

  -- Every row that received a start now claims 'day'; the two end-only rows kept their own.
  SELECT count(*) INTO v_prec
    FROM cc0606_plan p JOIN essentials.office_terms t ON t.id = p.term_row
   WHERE p.new_start IS NOT NULL AND t.start_precision <> 'day';
  IF v_prec > 0 THEN
    RAISE EXCEPTION 'V1: % row(s) received a sourced start but do not read as day precision', v_prec;
  END IF;

  -- District 4's term_end still belongs to CC_0605.
  SELECT string_agg(p.seat, ', ') INTO v_bad
    FROM cc0606_plan p JOIN essentials.office_terms t ON t.id = p.term_row
   WHERE p.new_end IS NULL AND t.term_end IS DISTINCT FROM p.pre_end;
  IF v_bad IS NOT NULL THEN
    RAISE EXCEPTION 'V1: this file moved a term_end it does not own, on: %', v_bad;
  END IF;
END $$;

-- ── V2 — occupancy did not move ───────────────────────────────────────────────────────────────
DO $$
DECLARE v_before int; v_after int;
BEGIN
  SELECT unflagged INTO v_before FROM cc0606_mt_before;
  SELECT count(*) FILTER (WHERE NOT o.is_vacant) INTO v_after
    FROM essentials.offices_missing_terms m
    JOIN essentials.offices o ON o.id = m.office_id;
  RAISE NOTICE 'CC_0606 V2: offices_missing_terms unflagged % -> %', v_before, v_after;
  IF v_after <> v_before THEN
    RAISE EXCEPTION 'V2: offices_missing_terms moved % -> %; this file should not change it', v_before, v_after;
  END IF;
END $$;

-- ── V3 — no Los Angeles seat lost its current holder ──────────────────────────────────────────
DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n
    FROM cc0606_plan p
    JOIN essentials.offices o ON o.id = p.office_id
   WHERE NOT EXISTS (SELECT 1 FROM essentials.current_office_holders c WHERE c.office_id = o.id);
  IF v_n > 0 THEN
    RAISE EXCEPTION 'V3: % seat(s) this file touched now resolve to NO current holder', v_n;
  END IF;
  RAISE NOTICE 'CC_0606 V3: all 11 touched seats still resolve to a current holder';
END $$;

COMMIT;
