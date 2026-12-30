BEGIN;

-- =============================================================================
-- CA_0850: exact first days for 8 Massachusetts officials, from official pages that refuse scripts and that Chris Andrews saved by hand
-- =============================================================================
-- Created 2026-12-29 with Chris Andrews. Steward slot CA_0850. Follows CA_0848. Evidence: backend/data/office-since/2026-12-29-ma-check.json
-- OLD VALUES (term_start, start_precision), all written by CA_0848:
--   Jon Mitchell (Mayor): 2012-01-01 year -> 2012-01-02 day
--   Naomi Carney (City Councilor): 2014-01-01 month -> 2014-01-06 day
--   Ian Abreu (City Councilor): 2016-01-01 month -> 2016-01-04 day
--   Derek Baptiste (City Councilor (Ward 4)): 2020-01-01 month -> 2020-01-06 day
--   Jeri Robinson (School Committee Chair): 2014-11-01 month -> 2014-11-19 day
--   Lydia Torres (School Committee Member): 2026-01-02 day -> 2026-01-05 day
--   Dr. Stephen Alkins (School Committee Member): 2022-01-01 month -> 2022-01-12 day
--   Rachel Skerritt (School Committee Vice Chair): 2025-08-25 day -> 2025-09-03 day
-- Carney, Abreu and Baptiste: the day is the city's inauguration day; the page does not print their own oaths.
-- ROLLBACK: put the old values back; cut every source at ' | CA_0850'.
-- STATUS: see the PR; applied by hand with npm run db:apply-public.
-- @profile-decision: no-newcomer — corrects start days; seats nobody
-- =============================================================================

CREATE TEMP TABLE ca_0850_starts (politician_id uuid, title text, full_name text, old_start date, old_precision text, new_start date, url text) ON COMMIT DROP;
INSERT INTO ca_0850_starts VALUES
  ('5114097d-c06a-4147-85bc-f9a6646f5c46', 'Mayor', 'Jon Mitchell', '2012-01-01', 'year', '2012-01-02', 'https://www.newbedford-ma.gov/mayor/public-addresses/'),
  ('978a43f2-f384-48aa-8e93-9784a3e5fdd0', 'City Councilor', 'Naomi Carney', '2014-01-01', 'month', '2014-01-06', 'https://www.newbedford-ma.gov/mayor/public-addresses/'),
  ('f4eabcb1-33d0-4150-a2de-597014f1186b', 'City Councilor', 'Ian Abreu', '2016-01-01', 'month', '2016-01-04', 'https://www.newbedford-ma.gov/mayor/public-addresses/'),
  ('93d505e0-01b6-412c-9e07-4c491bdab866', 'City Councilor (Ward 4)', 'Derek Baptiste', '2020-01-01', 'month', '2020-01-06', 'https://www.newbedford-ma.gov/mayor/public-addresses/'),
  ('785fba18-a47e-49cf-abb1-7ba548b62c64', 'School Committee Chair', 'Jeri Robinson', '2014-11-01', 'month', '2014-11-19', 'https://www.bostonpublicschools.org/school-committee/about/jeri-robinson-chair'),
  ('6478b24d-a93c-4eef-a9e3-22c6fee1a137', 'School Committee Member', 'Lydia Torres', '2026-01-02', 'day', '2026-01-05', 'https://www.bostonpublicschools.org/school-committee/about/lydia-torres'),
  ('d9dc7c43-b424-402d-bc92-30c0f64e26e7', 'School Committee Member', 'Dr. Stephen Alkins', '2022-01-01', 'month', '2022-01-12', 'https://www.bostonpublicschools.org/school-committee/about/dr-stephen-alkins'),
  ('d5bd0061-590a-48f4-98bb-b38268e80fef', 'School Committee Vice Chair', 'Rachel Skerritt', '2025-08-25', 'day', '2025-09-03', 'https://www.bostonpublicschools.org/school-committee/about/rachel-skerritt');
CREATE TEMP TABLE ca_0850_people ON COMMIT DROP AS SELECT DISTINCT politician_id FROM ca_0850_starts;

CREATE TEMP TABLE ca_0850_terms ON COMMIT DROP AS
SELECT t.id AS term_id, pl.* FROM ca_0850_starts pl
  JOIN essentials.politicians p ON p.id = pl.politician_id AND p.full_name = pl.full_name
  JOIN essentials.office_terms t ON t.politician_id = pl.politician_id AND t.term_start = pl.old_start AND t.start_precision = pl.old_precision AND t.source LIKE '%| CA_0848: %'
  JOIN essentials.offices o ON o.id = t.office_id AND o.title = pl.title;
DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM ca_0850_terms;
  IF n <> 8 THEN RAISE EXCEPTION 'CA_0850 P1: % of 8 terms are as CA_0848 left them', n; END IF;
END $$;

-- @incumbency-decision: gated — moves start days within the same month or year; the guard compares every race row of these people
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
   AND rc.politician_id IN (SELECT politician_id FROM ca_0850_people);

UPDATE essentials.office_terms t SET term_start = pl.new_start, start_precision = 'day',
       source = t.source || ' | CA_0850: start was ' || pl.old_start || ' (' || pl.old_precision || '); ' || pl.url
  FROM ca_0850_terms pl WHERE t.id = pl.term_id;

DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM ca_0850_people;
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

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM ca_0850_terms pl JOIN essentials.office_terms t ON t.id = pl.term_id AND t.term_start = pl.new_start AND t.start_precision = 'day'
    JOIN essentials.office_current_holder och ON och.office_id = t.office_id AND och.politician_id = pl.politician_id;
  IF n <> 8 THEN RAISE EXCEPTION 'CA_0850 P2: % of 8 officials show the new day and still hold the seat', n; END IF;
END $$;

COMMIT;
