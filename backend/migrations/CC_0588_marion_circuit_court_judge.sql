-- CC_0588_marion_circuit_court_judge.sql
--
-- Corrects the Marion Circuit Court seat (Indiana's 19th Judicial Circuit), office
-- 72e156d8-8393-4a72-aa9f-6f9f5741744c, title 'Indiana Circuit Court Judge - 19th Circuit',
-- under governments.geo_id '18097'.
--
-- Found 2026-12-04 while probing whether the 29 Marion County judges could be researched for
-- compass stances (PR #1760). We held SHERYL LYNCH on this seat. She has not held it since
-- 2021: the Indiana Judicial Branch's own directory lists a different judge, and Lynch's name
-- does not appear anywhere in that directory.
--
-- ─── PRIOR VALUES (recorded because this migration overwrites them) ──────────────────────
-- One office_terms row existed for this office, and nothing else:
--   term beed7795-9046-4a96-b81e-842e3fd119cf
--     politician_id  a20b4da0-34d3-4854-bc94-51c0dabe6690  (Sheryl Lynch)
--     term_start     NULL
--     term_end       NULL
--     source         'backfill from essentials.offices.politician_id
--                     (ADR 0002 phase 2, migration 1459)'
--   offices row: is_vacant = false, vacant_since = NULL
-- So the seat has never been sourced to a roster; it carries the 2022 column backfill and has
-- been wrong ever since. No real date is being replaced — both dates below are new.
--
-- ─── SOURCES, AND WHICH CLAIM EACH ONE CARRIES ───────────────────────────────────────────
--
-- 🟢 WHO HOLDS IT NOW — the court's own publisher, which outranks every aggregator.
--   "Directory of Courts & Clerks in Indiana", Indiana Judicial Branch (courts.in.gov/local),
--   fetched 2026-12-04 from https://www.in.gov/dA/73fb234765/court-directory.pdf (412,566 bytes,
--   real text layer, extracted with pdftotext -layout). Under the heading "Marion County", in
--   the left column, the entry reads:
--
--       Circuit Court
--       Hon. Amber C. Collins-Gebrehiwet, Judge
--       Roxana Bell, Magistrate
--       Stefanie Crawford, Magistrate
--       Brent Wilson, Magistrate
--
--   ⚠ That page is TWO-COLUMN: the right column is the Superior Court - Criminal Division.
--   The attribution above is read from the left column, where the "Circuit Court" heading is
--   immediately followed by her name. "Sheryl Lynch" does not occur anywhere in the file.
--
-- ⚠ THE TWO DATES ARE WEAKER THAN THE NAME, and are recorded as such. The directory is a
--   current roster and publishes no dates at all, so both dates below come from Ballotpedia:
--     · Collins-Gebrehiwet assumed office 2023-01-01, term ends 2029-12-31, after winning the
--       special general election of 2022-11-08.
--     · Lynch's service ended 2021-12-31.
--   Ballotpedia is a POINTER, not a record. The name is what this migration is confident about;
--   if either date is later contradicted by the court or by the Clerk's own records, sharpen it.
--   2023-01-01 is also the statutory start for an Indiana judicial term, which is why it is
--   written at 'day' precision rather than 'year'.
--
-- ─── A GAP THIS MIGRATION DELIBERATELY LEAVES ────────────────────────────────────────────
-- 🔴 TIFFANY VIVO HELD THIS SEAT THROUGH 2022 and is NOT written here. She was appointed by
-- Governor Holcomb, served during 2022, and LOST the 2022-11-08 special general election to
-- Collins-Gebrehiwet. She has no politicians row, she is absent from the current directory
-- (correctly — she left), and the only evidence for her tenure is the same aggregator. Writing
-- a person and a term on that alone is exactly the thing the sourcing rules forbid, so
-- 2022-01-01..2022-12-31 is left UNSEATED and documented here rather than papered over. A reader
-- asking who held this seat in mid-2022 gets nobody, which is honest; asserting continuity from
-- Lynch or an early start for Collins-Gebrehiwet would be false.
--
-- ─── ALSO SEEN, NOT FIXED HERE (one migration per file) ──────────────────────────────────
-- The same directory shows our 28 Marion SUPERIOR Court judge rows are stale too: it lists
-- Marshelle Dawkins Broadwell, Robert Freese (Pro Tem), Geoffrey A. Gaither, Patricia McMath,
-- James Snyder and Richard Blaiklock, none of whom we hold. That is a separate wave and a
-- separate slot; it is noted so the next session does not rediscover it.
--
-- ─── STATUS ──────────────────────────────────────────────────────────────────────────────
-- APPLIED to prod 2026-12-04 with backend/scripts/apply-migration-file.mjs, after a dry run in
-- BEGIN;…ROLLBACK;. Post-verify passed and was read back independently afterwards:
--   office_current_holder -> Amber C. Collins-Gebrehiwet, term_start 2023-01-01,
--   is_vacant false, vacant_since NULL; Lynch's term closed 2021-12-31 (how_ended term_expired);
--   two office_terms rows on the seat.
-- 🔴 The post-verify gate was watched FAILING first: seating her at 2022-01-01 in the dry run
-- raised "CC_0588 post-verify: term_start is 2022-01-01, expected 2023-01-01", which pins that
-- the gate reads the value actually written rather than a constant. Tamper then reverted.
-- The incumbency guard reported "2 person/people planned, 0 with a race row in the last year" —
-- the honest empty scope, not a mis-pointed plan table (neither person has run in a year).

BEGIN;

-- ── Plan: BOTH sides of the seating, for the incumbency guard ────────────────────────────
-- seat_officeholder/vacate_office move the predecessor's dates as well as the newcomer's, so
-- the scope is both people.
CREATE TEMP TABLE mcc_plan (politician_id uuid, who text) ON COMMIT DROP;
INSERT INTO mcc_plan (politician_id, who) VALUES
  ('a20b4da0-34d3-4854-bc94-51c0dabe6690'::uuid, 'Sheryl Lynch (out)'),
  ('e3b42e8d-4291-44cc-a6b5-b9a285f6e812'::uuid, 'Amber C. Collins-Gebrehiwet (in)');

-- ── Pre-check: the seat holds who we think it holds ──────────────────────────────────────
-- If somebody else has already corrected this, stop rather than vacate the wrong person.
DO $$
DECLARE v_who text; v_terms int;
BEGIN
  SELECT p.full_name INTO v_who
    FROM essentials.office_current_holder och
    JOIN essentials.politicians p ON p.id = och.politician_id
   WHERE och.office_id = '72e156d8-8393-4a72-aa9f-6f9f5741744c'::uuid;
  IF v_who IS DISTINCT FROM 'Sheryl Lynch' THEN
    RAISE EXCEPTION 'CC_0588 pre-check: the 19th Circuit seat holds %, expected Sheryl Lynch',
      coalesce(v_who, '(vacant)');
  END IF;

  SELECT count(*) INTO v_terms FROM essentials.office_terms
   WHERE office_id = '72e156d8-8393-4a72-aa9f-6f9f5741744c'::uuid;
  IF v_terms <> 1 THEN
    RAISE EXCEPTION 'CC_0588 pre-check: expected exactly 1 office_terms row for this seat, found %', v_terms;
  END IF;
END $$;

-- ── The arrival ──────────────────────────────────────────────────────────────────────────
INSERT INTO essentials.politicians (id, full_name, first_name, last_name, is_active, source, data_source)
VALUES
  ('e3b42e8d-4291-44cc-a6b5-b9a285f6e812'::uuid,
   'Amber C. Collins-Gebrehiwet', 'Amber', 'Collins-Gebrehiwet', true,
   'Indiana Judicial Branch, "Directory of Courts & Clerks in Indiana" (courts.in.gov/local), read 2026-12-04: Marion County, Circuit Court, "Hon. Amber C. Collins-Gebrehiwet, Judge" | CC_0588',
   'manual')
ON CONFLICT (id) DO NOTHING;

-- 🔴 The duplicate-person guard keys on (first_name, last_name), so an identical full_name split
-- differently is invisible to it. Check BOTH shapes, and include archived rows.
DO $$
DECLARE dupes int;
BEGIN
  SELECT count(*) INTO dupes
    FROM essentials.politicians
   WHERE id <> 'e3b42e8d-4291-44cc-a6b5-b9a285f6e812'::uuid
     AND ( (first_name ILIKE 'Amber' AND last_name ILIKE 'Collins-Gebrehiwet')
           OR full_name ILIKE '%Collins-Gebrehiwet%' );
  IF dupes > 0 THEN
    RAISE EXCEPTION 'CC_0588: % existing person row(s) already match Collins-Gebrehiwet; merge instead of inserting', dupes;
  END IF;
END $$;

-- ═══════════════════════════════════════════════════════════════════════════════════════════
-- ▼▼ BLOCK A — incumbency guard, before the first write to essentials.office_terms ▼▼

-- @incumbency-decision: gated — this closes Lynch's open-ended term at 2021-12-31 and opens a
-- dated term for Collins-Gebrehiwet from 2023-01-01, so both people's seat coverage changes.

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
   AND rc.politician_id IN (SELECT politician_id FROM mcc_plan);

-- ▲▲ END OF BLOCK A ▲▲
-- ═══════════════════════════════════════════════════════════════════════════════════════════

-- ── Lynch out: last day 2021-12-31, so the first EMPTY day is 2022-01-01 ─────────────────
SELECT essentials.vacate_office(
  '72e156d8-8393-4a72-aa9f-6f9f5741744c'::uuid,
  DATE '2022-01-01',
  'Sheryl Lynch last served 2021-12-31; she is absent from the Indiana Judicial Branch court directory read 2026-12-04. End date per Ballotpedia and recorded as the weaker of this migration''s two claims | CC_0588',
  'term_expired');

-- ── Collins-Gebrehiwet in, from 2023-01-01 ───────────────────────────────────────────────
-- 'elected': she won the special general election of 2022-11-08.
SELECT essentials.seat_officeholder(
  '72e156d8-8393-4a72-aa9f-6f9f5741744c'::uuid,
  'e3b42e8d-4291-44cc-a6b5-b9a285f6e812'::uuid,
  DATE '2023-01-01',
  'HOLDS THE SEAT: Indiana Judicial Branch, "Directory of Courts & Clerks in Indiana", read 2026-12-04 — Marion County, Circuit Court, "Hon. Amber C. Collins-Gebrehiwet, Judge". START DATE is weaker: assumed office 2023-01-01 per Ballotpedia after the 2022-11-08 special general election; 2023-01-01 is also the statutory start of an Indiana judicial term. 2022 belonged to Tiffany Vivo and is left unseated on purpose — see header | CC_0588',
  'elected',
  'day');

-- 🔴 seat_officeholder does NOT clear is_vacant; vacate_office set it a moment ago.
UPDATE essentials.offices
   SET is_vacant = false, vacant_since = NULL
 WHERE id = '72e156d8-8393-4a72-aa9f-6f9f5741744c'::uuid;

-- ═══════════════════════════════════════════════════════════════════════════════════════════
-- ▼▼ BLOCK B — incumbency guard, after the last write to essentials.office_terms ▼▼
DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM mcc_plan;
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
-- ▲▲ END OF BLOCK B ▲▲
-- ═══════════════════════════════════════════════════════════════════════════════════════════

-- ── Post-verify ──────────────────────────────────────────────────────────────────────────
DO $$
DECLARE
  v_holder   text;
  v_start    date;
  v_lynch    date;
  v_vacant   int;
  v_people   int;
  v_terms    int;
BEGIN
  SELECT p.full_name, och.term_start INTO v_holder, v_start
    FROM essentials.office_current_holder och
    JOIN essentials.politicians p ON p.id = och.politician_id
   WHERE och.office_id = '72e156d8-8393-4a72-aa9f-6f9f5741744c'::uuid;
  IF v_holder IS DISTINCT FROM 'Amber C. Collins-Gebrehiwet' THEN
    RAISE EXCEPTION 'CC_0588 post-verify: the 19th Circuit seat holds %, expected Amber C. Collins-Gebrehiwet',
      coalesce(v_holder, '(vacant)');
  END IF;
  IF v_start IS DISTINCT FROM DATE '2023-01-01' THEN
    RAISE EXCEPTION 'CC_0588 post-verify: term_start is %, expected 2023-01-01', v_start;
  END IF;

  -- Lynch's term must be closed, and closed at the date claimed in the header.
  SELECT term_end INTO v_lynch
    FROM essentials.office_terms
   WHERE office_id = '72e156d8-8393-4a72-aa9f-6f9f5741744c'::uuid
     AND politician_id = 'a20b4da0-34d3-4854-bc94-51c0dabe6690'::uuid;
  IF v_lynch IS DISTINCT FROM DATE '2021-12-31' THEN
    RAISE EXCEPTION 'CC_0588 post-verify: Lynch term_end is %, expected 2021-12-31', coalesce(v_lynch::text, 'NULL');
  END IF;

  -- The is_vacant trap: a seated office left flagged vacant turns the reachability gate red.
  SELECT count(*) INTO v_vacant FROM essentials.offices
   WHERE id = '72e156d8-8393-4a72-aa9f-6f9f5741744c'::uuid
     AND (is_vacant = true OR vacant_since IS NOT NULL);
  IF v_vacant > 0 THEN
    RAISE EXCEPTION 'CC_0588 post-verify: the re-seated office is still flagged vacant';
  END IF;

  -- Exactly one person row for her, and exactly two terms on the seat (Lynch, then her).
  SELECT count(*) INTO v_people FROM essentials.politicians
   WHERE first_name ILIKE 'Amber' AND last_name ILIKE 'Collins-Gebrehiwet';
  IF v_people <> 1 THEN
    RAISE EXCEPTION 'CC_0588 post-verify: % person row(s) for Collins-Gebrehiwet, expected 1', v_people;
  END IF;

  SELECT count(*) INTO v_terms FROM essentials.office_terms
   WHERE office_id = '72e156d8-8393-4a72-aa9f-6f9f5741744c'::uuid;
  IF v_terms <> 2 THEN
    RAISE EXCEPTION 'CC_0588 post-verify: % office_terms row(s) on the seat, expected 2', v_terms;
  END IF;

  RAISE NOTICE 'CC_0588 ok: 19th Circuit now Amber C. Collins-Gebrehiwet from 2023-01-01; Lynch closed 2021-12-31; 2022 (Tiffany Vivo) left unseated on purpose';
END $$;

COMMIT;
