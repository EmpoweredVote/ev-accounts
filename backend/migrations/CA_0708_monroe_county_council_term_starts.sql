-- CA_0708_monroe_county_council_term_starts.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-10.
--
-- =============================================================================
-- CA_0708: Monroe County (IN) Council — sourced tenure starts for the 7 seated members
-- =============================================================================
-- WHY: the Monroe County Council voting-record import (PR #2149) reads terms through `loadCouncilTerms`, which skips a
-- term whose term_start is NULL. All 7 council tenures were NULL / 'unknown' (ADR 0002 phase 2 backfill), so no vote
-- could be placed. This gives each tenure its real start.
--
-- 🔴 A ROW IS A TENURE, NOT ONE FOUR-YEAR TERM (ADR 0002; CC_0396). So each date below is the day the person FIRST took
-- this seat and has held it since, not the start of the current term. Five of the seven were in the seat before their
-- current term began; writing the current term's start (2023-01-01 / 2025-01-01) would publish them as absent before it.
--
-- WHAT A TERM STARTS ON: IC 36-2-3-3(b) (2025 Indiana Code, iga.in.gov/ic/2025/Title_36.html, read 2026-12-10): "The term
-- of office of a member of the fiscal body is four (4) years, beginning January 1 after election and continuing until a
-- successor is elected and qualified." A caucus appointee (IC 3-13-11) starts when sworn in; for each appointee below the
-- source reports the oath on the caucus day, except Deckard (see his row).
--
-- Chris's rulings (2026-12-10): cite news where no county record exists; Feitl = 2025-01-19, day precision.
--
-- PLAN (office_terms id · seat · person · new term_start / precision / how_started · source):
--   32e4909d-5a11-49bc-a7e3-803322f2cddf  District 1  Peter Iversen      2019-11-14 day appointed
--       B Square Bulletin 2019-11-15 "By one-vote margin: Peter Iversen chosen to fill Monroe County's council vacancy
--       left by Shelli Yoder": caucus "Thursday night" (= 2019-11-14; published 2019-11-15T04:44Z); "Right after his
--       winning tally was announced, Iversen was sworn into office by Monroe County's clerk, Nicole Browne." Yoder
--       resigned effective 2019-11-01. Held since: re-elected 2022 (county official 2022 results, below) and 2026.
--   eedcd3b0-1394-4e24-968b-d3914394f455  District 2  Kate Wiltz         2019-01-01 day elected
--       IPM/WFIU 2018-11-07 "Monroe County elects Democrat": "Democrat Kate Wiltz beat Republican opponent Ann Collins
--       for the District 2 seat" (2018 general) + IC 36-2-3-3(b). Indiana Daily Student 2025-02 says Wiltz started by
--       general election, not caucus. Re-elected 2022 (county official 2022 results).
--   a11a9750-6807-4312-a8cc-92c701b24906  District 3  Marty Hawk         1999-01-01 day elected
--       Bloomington Chronicle "Marty Hawk" timeline: "1998-11-03 Defeats Democrat Barry Lessow to win election to
--       Monroe County Council District 3 for a 4-year term beginning Jan. 1, 1999", then re-elected to District 3 in
--       2002, 2006, 2010, 2014, 2018 and 2022. Her earlier service (appointed 1988, at-large 1989-92, lost the 1992
--       primary) was a separate tenure, so it is not this row. IPM 2018-11-07 confirms her as the District 3 incumbent.
--   7ed55eb3-cca1-4d78-bd88-f2faeb629665  District 4  Jennifer Crossley  2021-12-19 day appointed
--       B Square Bulletin 2021-12-20 "First Black woman chosen by Monroe County Dems for council": caucus Dec. 19, 2021;
--       "Crossley's swearing-in took place immediately after the caucus concluded." Seat vacant from 2021-12-01
--       (Spoonmore's resignation). Re-elected 2022 (county official 2022 results).
--   e7010148-48b3-4ca3-b0a5-8f68d930f8c7  At Large    Trent Deckard      2019-01-13 day appointed
--       Bloomington Chronicle "Trent Deckard" timeline: "2019-01-13 ... Trent Deckard is the selection of a Democratic
--       Party caucus to replace Lee Jones for an at-large seat". The date is the caucus; no source found states the
--       oath day (this party swore in Iversen, Crossley and Feitl at their caucuses). B Square Bulletin 2026-12-10
--       confirms the caucus replacing Jones and re-election in 2020 and 2024 (2024: county official results, below).
--   e73fdf3b-d4d7-42ff-869c-fffcb07499a9  At Large    David G Henry      2025-01-01 day elected
--       Monroe County "2024 Official Election Results" (county GIS layer ElectionResultsPrecinctsJoin, read
--       2026-12-10): COUNTY COUNCIL AT-LARGE — Deckard 28,847, Munson 27,750, Henry 24,772 (3 seats) + IC 36-2-3-3(b).
--       First term (Indiana Daily Student 2025-02: started by general election).
--   cdac6d9b-8d0d-4406-8883-3fd6a3cf4175  At Large    Liz Feitl          2025-01-19 day appointed
--       IPM/WFIU 2025-01-20 "Monroe County Dems select Liz Feitl to fill Cheryl Munson's council seat" (published
--       Monday 2025-01-20: "a Sunday afternoon precinct caucus" = 2025-01-19); IU Student Television 2025-01 "Feitl was
--       sworn in as councilwoman moments after winning". County record bounds it: the council's signed minutes print
--       the seat "Vacant" on 2025-01-14 and welcome "the newest councilor, Liz Feitl" on 2025-01-28. Munson, elected
--       2024, died in December 2024 before her term began.
--
-- County official 2022 results: county GIS layer _ElectionResultsPrecincts2022_view (dashboard "2022 Official Election
-- Results"), read 2026-12-10: District 1 Iversen 4,953 / Jim Allen 3,172; Districts 2-4 Wiltz, Hawk, Crossley unopposed.
-- Saved copies and sha256: ~/Documents/GitHub/.planning/research/monroe-council-terms/ (local only).
--
-- OLD VALUES (read 2026-12-10 from production; identical on all 7 rows): term_start NULL, term_end NULL,
-- start_precision 'unknown', how_started NULL, how_ended NULL,
-- source 'backfill from essentials.offices.politician_id (ADR 0002 phase 2, migration 1459)'.
--
-- NOT DONE HERE (separate work):
--   * 2027-01-01: Deckard leaves this council for Commissioner District 1 (won 2026-11-03 unopposed; last council
--     meeting 2026-12-08, B Square 2026-12-10). His at-large seat is filled by an early-January caucus. Close his tenure
--     and seat his successor in a later migration, once the caucus has met.
--   * term_end stays NULL on all 7: the four district members were re-elected on 2026-11-03 and continue.
--   * No vacancy span is written for the empty at-large seat (2025-01-01 .. 2025-01-18) or District 4
--     (2021-12-01 .. 2021-12-18).
--
-- Idempotent: each UPDATE only touches a row still in its old state; a re-run changes nothing and the gates still pass.

BEGIN;

CREATE TEMP TABLE ca0708_plan (
  term_id         uuid PRIMARY KEY,
  office_id       uuid NOT NULL,
  politician_id   uuid NOT NULL,
  full_name       text NOT NULL,
  term_start      date NOT NULL,
  start_precision text NOT NULL,
  how_started     text NOT NULL,
  source          text NOT NULL
) ON COMMIT DROP;

INSERT INTO ca0708_plan VALUES
  ('32e4909d-5a11-49bc-a7e3-803322f2cddf', 'fea5f0fa-11f8-41ab-93b5-2ddd5391624d', '10c70231-d5a0-48c3-ac29-1480b2eaa6db',
   'Peter Iversen', '2019-11-14', 'day', 'appointed',
   'CA_0708: Democratic caucus 2019-11-14 (Thursday), sworn in that night by county clerk Nicole Browne, filling Shelli Yoder''s District 1 seat — B Square Bulletin 2019-11-15 https://bsquarebulletin.com/by-one-vote-margin-peter-iversen-chosen-to-fill-monroe-countys-council-vacancy-left-by-shelli-yoder/ ; re-elected 2022 (Monroe County official 2022 results)'),
  ('eedcd3b0-1394-4e24-968b-d3914394f455', '6f974e36-6168-4f9a-9d45-f0035f6eadfc', '73855d5c-f1f3-4701-90af-997d26fbe0df',
   'Kate Wiltz', '2019-01-01', 'day', 'elected',
   'CA_0708: won District 2 in the 2018-11-06 general (IPM/WFIU 2018-11-07 https://www.ipm.org/2018-11-07/monroe-county-elects-democrat ); term begins January 1 after election, IC 36-2-3-3(b); re-elected 2022 (Monroe County official 2022 results)'),
  ('a11a9750-6807-4312-a8cc-92c701b24906', 'b71fbb04-df8b-45c9-b3ee-ea9e2be25055', '78ab8148-5919-46b1-8de3-74d9467c3357',
   'Marty Hawk', '1999-01-01', 'day', 'elected',
   'CA_0708: won District 3 on 1998-11-03 over Barry Lessow for a term beginning 1999-01-01, re-elected to District 3 2002-2022 (Bloomington Chronicle https://thebloomingtonchronicle.org/index.php/Marty_Hawk ); IC 36-2-3-3(b); 2022 re-election in Monroe County official 2022 results'),
  ('7ed55eb3-cca1-4d78-bd88-f2faeb629665', '12d08f5d-d94b-4884-b7ef-beffd23c95ea', '30753c4d-e145-417f-8448-c2192e010a14',
   'Jennifer Crossley', '2021-12-19', 'day', 'appointed',
   'CA_0708: Democratic caucus 2021-12-19, sworn in immediately after, filling Eric Spoonmore''s District 4 seat — B Square Bulletin 2021-12-20 https://bsquarebulletin.com/first-black-woman-chosen-by-monroe-county-dems-for-council-yes-i-am-my-ancestors-wildest-dreams/ ; re-elected 2022 (Monroe County official 2022 results)'),
  ('e7010148-48b3-4ca3-b0a5-8f68d930f8c7', '58771f85-cb82-4547-bd27-952c0eaf8b15', 'db4e6911-9dbb-430e-831c-08be094fd637',
   'Trent Deckard', '2019-01-13', 'day', 'appointed',
   'CA_0708: Democratic caucus 2019-01-13 to replace Lee Jones at-large (Bloomington Chronicle https://thebloomingtonchronicle.org/index.php/Trent_Deckard ); date is the caucus, oath day not published; re-elected 2020 and 2024 (Monroe County official 2024 results)'),
  ('e73fdf3b-d4d7-42ff-869c-fffcb07499a9', '31fce509-4010-4415-a209-020fea59d1b6', '0be7d42f-9363-40ad-bbc5-733c862f4395',
   'David G Henry', '2025-01-01', 'day', 'elected',
   'CA_0708: elected at-large 2024-11-05 (Monroe County 2024 Official Election Results: Deckard 28,847, Munson 27,750, Henry 24,772); term begins January 1 after election, IC 36-2-3-3(b)'),
  ('cdac6d9b-8d0d-4406-8883-3fd6a3cf4175', 'bbb57efc-6b2e-4d95-a749-e6233241a1ce', 'b3830ff1-3b9b-463a-bb7d-311bf1bf0168',
   'Liz Feitl', '2025-01-19', 'day', 'appointed',
   'CA_0708: Democratic caucus Sunday 2025-01-19, sworn in moments after, filling the seat of Cheryl Munson (died Dec. 2024 before her term) — IPM/WFIU 2025-01-20 https://www.ipm.org/2025-01-20/monroe-county-dems-select-liz-feitl-to-fill-cheryl-munsons-council-seat ; IU Student Television https://iustv.com/article/2025/01/liz-feitl-elected-councilwoman-for-monroe-county-council ; council minutes print the seat Vacant 2025-01-14 and seat Feitl 2025-01-28');

-- Pre-gate: every planned term exists on the planned office and person, and is either in its old state or already
-- exactly as planned (a re-run). Anything else means someone changed these rows since 2026-12-10: stop and re-read.
DO $$
DECLARE v_bad int; v_planned int;
BEGIN
  SELECT count(*) INTO v_planned FROM ca0708_plan;
  IF v_planned <> 7 THEN RAISE EXCEPTION 'CA_0708 pre-gate: plan has % rows, expected 7', v_planned; END IF;

  SELECT count(*) INTO v_bad
    FROM ca0708_plan pl
    LEFT JOIN essentials.office_terms t ON t.id = pl.term_id
   WHERE t.id IS NULL
      OR t.office_id     IS DISTINCT FROM pl.office_id
      OR t.politician_id IS DISTINCT FROM pl.politician_id
      OR t.term_end IS NOT NULL
      OR NOT (   (t.term_start IS NULL AND t.start_precision = 'unknown')
              OR (t.term_start = pl.term_start AND t.start_precision = pl.start_precision));
  IF v_bad > 0 THEN
    RAISE EXCEPTION 'CA_0708 pre-gate: % planned term(s) are missing or not in the state read on 2026-12-10', v_bad;
  END IF;

  -- The seat has no other term, so the new start cannot overlap a predecessor.
  SELECT count(*) INTO v_bad
    FROM essentials.office_terms t JOIN ca0708_plan pl ON pl.office_id = t.office_id
   WHERE t.id <> pl.term_id;
  IF v_bad > 0 THEN
    RAISE EXCEPTION 'CA_0708 pre-gate: % other term(s) exist on the planned offices; re-read the seat history', v_bad;
  END IF;
END $$;

-- ▼▼ BLOCK A (from _templates/office_terms_incumbency_guard.sql) ▼▼

-- @incumbency-decision: gated — sets term_start on 7 open-ended Monroe County Council tenures; their 2026 race rows hang off separate race offices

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
   AND rc.politician_id IN (SELECT politician_id FROM ca0708_plan);

-- ▲▲ END OF BLOCK A ▲▲

UPDATE essentials.office_terms t
   SET term_start      = pl.term_start,
       start_precision = pl.start_precision,
       how_started     = pl.how_started,
       source          = pl.source
  FROM ca0708_plan pl
 WHERE t.id = pl.term_id
   AND t.term_start IS NULL
   AND t.start_precision = 'unknown';

-- ▼▼ BLOCK B (from _templates/office_terms_incumbency_guard.sql) ▼▼

DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM ca0708_plan;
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

-- Post-gate: the end state, read from the table rather than from the UPDATE's row count.
DO $$
DECLARE v_bad int; v_held int;
BEGIN
  SELECT count(*) INTO v_bad
    FROM ca0708_plan pl
    JOIN essentials.office_terms t ON t.id = pl.term_id
   WHERE t.term_start      IS DISTINCT FROM pl.term_start
      OR t.start_precision IS DISTINCT FROM pl.start_precision
      OR t.how_started     IS DISTINCT FROM pl.how_started
      OR t.source          IS DISTINCT FROM pl.source
      OR t.term_end IS NOT NULL
      OR t.politician_id   IS DISTINCT FROM pl.politician_id;
  IF v_bad > 0 THEN
    RAISE EXCEPTION 'CA_0708 gate: % planned term(s) are not in the planned end state', v_bad;
  END IF;

  -- Still seated today, one holder per seat (count the holder, never count(*): a vacancy is a row).
  SELECT count(och.politician_id) INTO v_held
    FROM ca0708_plan pl
    JOIN essentials.office_current_holder och ON och.office_id = pl.office_id AND och.politician_id = pl.politician_id;
  IF v_held <> 7 THEN
    RAISE EXCEPTION 'CA_0708 gate: % of 7 planned holders resolve through office_current_holder', v_held;
  END IF;

  -- What the import's loader will read (same predicate as loadCouncilTerms in PR #2149).
  SELECT count(*) INTO v_held
    FROM essentials.office_terms t
    JOIN essentials.offices o ON o.id = t.office_id
    JOIN essentials.chambers ch ON ch.id = o.chamber_id
   WHERE ch.slug = 'monroe-county-council' AND o.normalized_position_name = 'County Legislative Fiscal Authority Board'
     AND t.term_start IS NOT NULL AND t.politician_id IS NOT NULL;
  IF v_held <> 7 THEN
    RAISE EXCEPTION 'CA_0708 gate: loadCouncilTerms would read % term(s), expected 7', v_held;
  END IF;

  RAISE NOTICE 'CA_0708: 7 Monroe County Council tenures dated; loader reads 7';
END $$;

COMMIT;
