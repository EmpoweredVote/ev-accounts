
-- CA_0542_iron_school_district1_paul_succeeds_taylor.sql
--
-- Iron County School District Board of Education (Utah), the District 1 seat. Our office row is
-- d48b5fa7-81d5-44f6-b9eb-66763fe42168 ("School Board Member", chamber fdae4143-0242-4785-a6f8-143c271e7a7a).
-- John Taylor resigned in October 2026; the board appointed Ryan Paul on 2026-11-17.
-- Found by the duplicate-people review (PR #1853).
--
-- Slot CA_0542 reserved via `npm run steward --prefix backend -- slot CA` (author: Chris Andrews).
-- No migration runner exists; this file records SQL applied by hand (pure DML).
-- ✅ APPLIED to prod 2026-12-06 (approval: Chris Andrews) with scripts/apply-migration-file.mjs; every guard passed.
--
-- ─── PRIOR VALUES (recorded because this migration overwrites them) ─────────────────────────
--   term 5995f6e1-6e9a-4678-a487-ec84801c7281  John Taylor (c7490e09-0985-4e97-9a30-71afd6b8867c)
--     term_start NULL, term_end NULL, start_precision 'unknown', how_ended NULL,
--     source 'backfill from essentials.offices.politician_id (ADR 0002 phase 2, migration 1459)'
--   office d48b5fa7: is_vacant = false, vacant_since = NULL.  Measured 2026-12-06.
--
-- ─── SOURCES, AND WHAT EACH DATE IS A DATE *OF* ──────────────────────────────────────────
-- Read 2026-12-06 from the publishers' own text (browser innerText, curl, pdftotext), quoted.
--
-- WHO SITS. irondistrict.org/page/board-members: "Ryan Paul / District 1 / … Term ends January 2029".
--   The other six members it lists (Tullis D6, Haynie D2, Eddy D3, Hill D4, Christiansen D5, Ralphs D7)
--   are exactly the other six holders on this chamber in our data, so this is the only stale seat.
-- THE APPOINTMENT. irondistrict.org/article/3316419, dated November 18, 2026: "The Board of Education
--   of Iron County School District appointed Ryan Paul to fill the vacant District 1 seat Tuesday
--   night. Two candidates from that district applied to replace John Taylor, who resigned from the
--   position." Tuesday night = 2026-11-17, the date of the special meeting posted on utah.gov/pmn
--   (notice 1123663, "November 17, 2026 Special Meeting - District 1 Board Vacancy Interviews"), whose
--   agenda includes "2. Administration of the Oath of Office". term_start = 2026-11-17, 'appointed'.
-- THE DEPARTURE — 🔴 NO RESIGNATION DATE IS PUBLISHED, SO THIS DATE IS A BOUND, NOT A FACT.
--   • Oct 20 2026 work-meeting minutes (highbond document d3ab06bf-…): "President Taylor called the
--     meeting to order at 4:30 p.m." and he votes in a roll call. He was serving on 2026-10-20.
--   • Oct 27 2026 regular-meeting minutes (highbond 2ff566cc-…): "Vice-President Tullis called the
--     meeting to order", and every vote reads "Not Present at Vote: John Taylor". The minutes still
--     count him as a member, so he was serving on 2026-10-27.
--   • utah.gov/pmn notice 1119255, posted 2026-10-30 07:57: "The Iron County School District Board of
--     Education hereby announces a vacancy on the Board … District 1 (formerly held by John Taylor)".
--     The seat was empty on 2026-10-30.
--   So his last day was 2026-10-27, -28 or -29. This file writes the LATEST possible last day,
--   term_end = 2026-10-29, and the first empty day the notice proves, 2026-10-30. It is wrong by at
--   most two days. A NULL end is not available: the open term would overlap Paul's and the exclusion
--   constraint refuses it. ▶ If the board publishes the resignation date, correct this row.
--   The span 2026-10-30 .. 2026-11-16 is a real vacancy and is left unwritten between the two terms.
--
-- ⚠ MODEL NOTE, NOT CHANGED HERE. The board elects by district (Districts 1-7), but our seven office
--   rows are all titled "School Board Member" on one district-wide district (Iron School District).
--   This migration keeps the row Taylor held. Splitting the chamber into per-district offices is a
--   separate piece of work.
--
-- NEW PERSON. No row matches first_name 'Ryan' + last_name 'Paul', checked 2026-12-06. Id minted here.
--
-- ROLLBACK: delete Paul's term and person row; set term 5995f6e1 back to term_end NULL,
--   how_ended NULL and strip the ' | vacated: …' suffix from its source.
-- IDEMPOTENT: the person insert is ON CONFLICT DO NOTHING; vacate_office and seat_officeholder are
--   both no-ops on a re-run; every gate still passes.

BEGIN;

-- ── The plan: both sides of the seating ──────────────────────────────────────────────────
CREATE TEMP TABLE iron_plan (politician_id uuid, who text) ON COMMIT DROP;
INSERT INTO iron_plan (politician_id, who) VALUES
  ('c7490e09-0985-4e97-9a30-71afd6b8867c'::uuid, 'John Taylor (out)'),
  ('e5979209-7f0c-4614-86ea-c4274ad9320b'::uuid, 'Ryan Paul (in)');

-- ── Pre-check: the seat holds the person we expect, on the term we read ──────────────────
DO $$
DECLARE v_name text; v_term uuid; v_end date; v_vac boolean;
BEGIN
  SELECT p.full_name, t.id, t.term_end INTO v_name, v_term, v_end
    FROM essentials.office_terms t JOIN essentials.politicians p ON p.id = t.politician_id
   WHERE t.id = '5995f6e1-6e9a-4678-a487-ec84801c7281'::uuid AND t.office_id = 'd48b5fa7-81d5-44f6-b9eb-66763fe42168'::uuid;
  IF v_term IS NULL THEN
    RAISE EXCEPTION 'CA_0542 pre-check: term 5995f6e1-6e9a-4678-a487-ec84801c7281 is not on office d48b5fa7-81d5-44f6-b9eb-66763fe42168';
  END IF;
  IF v_name IS DISTINCT FROM 'John Taylor' THEN
    RAISE EXCEPTION 'CA_0542 pre-check: term 5995f6e1-6e9a-4678-a487-ec84801c7281 belongs to %, expected John Taylor', v_name;
  END IF;
  -- Re-run: the term is already closed at the planned date. Anything else that is closed is a surprise.
  IF v_end IS NOT NULL AND v_end <> DATE '2026-10-30' - 1 THEN
    RAISE EXCEPTION 'CA_0542 pre-check: term 5995f6e1-6e9a-4678-a487-ec84801c7281 already ends %, expected NULL or %', v_end, DATE '2026-10-30' - 1;
  END IF;
  IF EXISTS (SELECT 1 FROM essentials.office_terms t
              WHERE t.office_id = 'd48b5fa7-81d5-44f6-b9eb-66763fe42168'::uuid AND t.id <> '5995f6e1-6e9a-4678-a487-ec84801c7281'::uuid
                AND t.politician_id IS DISTINCT FROM 'e5979209-7f0c-4614-86ea-c4274ad9320b'::uuid) THEN
    RAISE EXCEPTION 'CA_0542 pre-check: office d48b5fa7-81d5-44f6-b9eb-66763fe42168 carries a term this migration did not read';
  END IF;
END $$;

-- ── The arrival: a new person row ────────────────────────────────────────────────────────
INSERT INTO essentials.politicians (id, full_name, first_name, last_name, is_active, source, data_source)
VALUES ('e5979209-7f0c-4614-86ea-c4274ad9320b'::uuid, 'Ryan Paul', 'Ryan', 'Paul', true,
        'irondistrict.org/page/board-members, "Ryan Paul / District 1 / Term ends January 2029", read 2026-12-06 | CA_0542', 'manual')
ON CONFLICT (id) DO NOTHING;

DO $$
DECLARE dupes int;
BEGIN
  SELECT count(*) INTO dupes FROM essentials.politicians p
   WHERE p.is_active AND p.id <> 'e5979209-7f0c-4614-86ea-c4274ad9320b'::uuid
     AND ((p.first_name ILIKE 'Ryan' AND p.last_name ILIKE 'Paul') OR p.full_name ILIKE 'Ryan Paul');
  IF dupes > 0 THEN
    RAISE EXCEPTION 'CA_0542: % active row(s) already carry this name; merge instead of creating', dupes;
  END IF;
END $$;

-- ═════════════════════════════════════════════════════════════════════════════════════════
-- ▼▼ BLOCK A — PASTE BEFORE YOUR FIRST WRITE TO essentials.office_terms ▼▼

-- @incumbency-decision: gated — closes Taylors term at 2026-10-29 (a bound, see header) and opens Pauls at 2026-11-17.

-- Snapshot what the cached column says, and what office_terms says, for every race row belonging to
-- a person this migration touches. `expected` is reconcile-incumbency.mjs's own SQL.
--
-- ⚠ KEEP THE `expected` EXPRESSION AND THE THREE WHERE CLAUSES CHARACTER-IDENTICAL TO THE SCRIPT
-- (backend/scripts/reconcile-incumbency.mjs, computeIncumbencyDrift). If they drift apart, this
-- passes while CI fails, which is worse than having no guard — you would then believe the question
-- had been asked.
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
   AND rc.politician_id IN (SELECT politician_id FROM iron_plan);

-- 🔴 `o2` IS THE SCRIPT'S OWN ALIAS AND IT IS A TRAP. Never write `o2.politician_id` anywhere near
-- this block. `check:occupancy` reads `o<digits>.politician_id` as the dropped essentials.offices
-- column — that is the repo's offices alias convention — and CC_0394 turned the "static guards" job
-- red on exactly that. Here `o2` is only ever read for `chamber_id`, which is safe. Rename it to
-- something not starting with `o` if you need any other column off it.

-- ▲▲ END OF BLOCK A ▲▲
-- ═════════════════════════════════════════════════════════════════════════════════════════

-- ── Close the outgoing term: last day served 2026-10-30 minus one ─────────────────────
SELECT essentials.vacate_office(
  'd48b5fa7-81d5-44f6-b9eb-66763fe42168'::uuid,
  DATE '2026-10-30',
  'Resigned; date not published. term_end 2026-10-29 is the LATEST possible last day (present in the 2026-10-27 minutes as a member; utah.gov/pmn notice 1119255 of 2026-10-30 announces the District 1 vacancy "formerly held by John Taylor"); wrong by at most two days | CA_0542',
  'resigned');

-- ── Seat the arrival ─────────────────────────────────────────────────────────────────────
SELECT essentials.seat_officeholder(
  'd48b5fa7-81d5-44f6-b9eb-66763fe42168'::uuid,
  'e5979209-7f0c-4614-86ea-c4274ad9320b'::uuid,
  DATE '2026-11-17',
  'Appointed by the board to the vacant District 1 seat on Tuesday 2026-11-17 (irondistrict.org/article/3316419, 2026-11-18; utah.gov/pmn notice 1123663 special meeting agenda item "Administration of the Oath of Office") | CA_0542',
  'appointed',
  'day');

-- 🔴 seat_officeholder does NOT clear is_vacant; vacate_office set it a moment ago.
UPDATE essentials.offices
   SET is_vacant = false, vacant_since = NULL
 WHERE id = 'd48b5fa7-81d5-44f6-b9eb-66763fe42168'::uuid;

-- ═════════════════════════════════════════════════════════════════════════════════════════
-- ▼▼ BLOCK B — PASTE AFTER YOUR LAST WRITE TO essentials.office_terms, BEFORE COMMIT ▼▼

DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM iron_plan;
  SELECT count(DISTINCT politician_id), count(*) INTO v_people, v_scoped FROM incumbency_before;

  -- 🔴 AN EMPTY SCOPE PASSES EVERYTHING BELOW VACUOUSLY, AND IT HAS TWO OPPOSITE CAUSES. Either
  -- nobody you touched has run recently — the common, correct case — or your plan table is not the
  -- one the scope subquery reads, in which case this gate is switched off and looks identical.
  -- Counting the PLAN separately is what tells them apart: "4 planned, 0 with a race" is the first,
  -- "0 planned" is the second. Reading `incumbency_before` alone cannot distinguish them, which is
  -- how an earlier draft of this template reported a deliberately mis-pointed plan as fine.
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

-- ▲▲ END OF BLOCK B ▲▲
-- ═════════════════════════════════════════════════════════════════════════════════════════

-- ── Post-verify: the end state, read back ────────────────────────────────────────────────
DO $$
DECLARE v_end date; v_how text; v_new_start date; v_new_pid uuid; v_cur uuid; v_vac boolean; v_n int;
BEGIN
  SELECT term_end, how_ended INTO v_end, v_how FROM essentials.office_terms WHERE id = '5995f6e1-6e9a-4678-a487-ec84801c7281'::uuid;
  IF v_end IS DISTINCT FROM DATE '2026-10-30' - 1 OR v_how IS DISTINCT FROM 'resigned' THEN
    RAISE EXCEPTION 'CA_0542 post: outgoing term ends % (%), expected % (resigned)', v_end, v_how, DATE '2026-10-30' - 1;
  END IF;
  SELECT count(*) INTO v_n FROM essentials.office_terms
   WHERE office_id = 'd48b5fa7-81d5-44f6-b9eb-66763fe42168'::uuid AND politician_id = 'e5979209-7f0c-4614-86ea-c4274ad9320b'::uuid
     AND term_start = DATE '2026-11-17' AND term_end IS NULL;
  IF v_n <> 1 THEN RAISE EXCEPTION 'CA_0542 post: % open term(s) for the arrival from 2026-11-17, expected 1', v_n; END IF;
  SELECT count(*) INTO v_n FROM essentials.office_terms WHERE office_id = 'd48b5fa7-81d5-44f6-b9eb-66763fe42168'::uuid;
  IF v_n <> 2 THEN RAISE EXCEPTION 'CA_0542 post: office carries % terms, expected 2', v_n; END IF;
  SELECT och.politician_id INTO v_cur FROM essentials.office_current_holder och WHERE och.office_id = 'd48b5fa7-81d5-44f6-b9eb-66763fe42168'::uuid;
  IF v_cur IS DISTINCT FROM 'e5979209-7f0c-4614-86ea-c4274ad9320b'::uuid THEN
    RAISE EXCEPTION 'CA_0542 post: current holder is %, expected e5979209-7f0c-4614-86ea-c4274ad9320b', v_cur;
  END IF;
  SELECT is_vacant INTO v_vac FROM essentials.offices WHERE id = 'd48b5fa7-81d5-44f6-b9eb-66763fe42168'::uuid;
  IF v_vac THEN RAISE EXCEPTION 'CA_0542 post: office still flagged vacant'; END IF;
  RAISE NOTICE 'CA_0542: John Taylor closed at %, Ryan Paul seated from 2026-11-17', DATE '2026-10-30' - 1;
END $$;

COMMIT;
