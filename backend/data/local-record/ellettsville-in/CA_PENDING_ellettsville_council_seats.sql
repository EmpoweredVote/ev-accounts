-- CA_PENDING — Ellettsville Town Council (Monroe County, IN): put all five ward seats in one chamber with one position
-- name, so the local-record job's term loader reads every member, and give the Ward 1-3 terms a sourced start date.
--
-- Author: Chris Andrews (CA_ namespace). 🔴 NO SLOT YET. Written 2026-12-13 in a cloud session (data changes run on
-- Chris's Mac: docs/agent-rules/migrations.md § "Where database changes run"). The Mac session takes the slot
-- (`npm run steward -- slot CA --purpose "Ellettsville council seats: one chamber, Ward 1-3 term dates"`), moves this
-- file to backend/migrations/CA_NNNN_ellettsville_council_seats.sql, replaces every CA_PENDING (here and in
-- backend/data/local-record/ellettsville-in/migration-controls/run.sh), commits, then runs
-- `npm run db:apply-public -- migrations/CA_NNNN_ellettsville_council_seats.sql` from backend/.
--
-- WHY. The job's term loader (refresh.ts loadCouncilTerms) reads
--     office_terms JOIN offices JOIN chambers WHERE ch.slug = 'ellettsville-town-council'
--       AND o.normalized_position_name = 'City Legislature' AND term_start IS NOT NULL
-- and a member it does not read gets no votes, with no error. Chris's production lookup of 2026-12-13 (PR #2243,
-- run 49052204777, backend/lookups/2026-12-13-ellettsville-seats.sql) found it reads NONE of the five:
--   * Wards 1-3 are each in a chamber of their own (three chambers, one per ward, all with the slug
--     'ellettsville-town-council', names 'Ellettsville Town Council - Ward N', official_count 0), and each holds one
--     open term with term_start NULL, start_precision 'unknown'.
--   * Wards 4-5 (CA_0517) have chamber_id NULL and normalized_position_name NULL; their terms are dated
--     2023-01-01 .. 2026-12-31 ('day').
--
-- WHAT THIS FILE DOES.
--   1. Chamber b7146e4d (the Ward 1 chamber) becomes the council's one chamber: name 'Ellettsville Town Council',
--      official_count 5 (the town's council page lists five members, Wards 1-5). Offices for Wards 2-5 move into it.
--      The Ward 2 and Ward 3 chambers (fc01b9d0, 11eef2c3) are left EMPTY, not deleted: this file has not read what
--      else may point at them (chambers.government_id has no inbound key; CLAUDE.md "three places have no inbound
--      foreign key"). Deleting them is a follow-up after a lookup of their references.
--   2. Wards 4-5 get normalized_position_name 'City Legislature', the value Wards 1-3 carry.
--   3. Wards 1-3 terms get term_start 2020-01-01, start_precision 'year', how_started 'elected' (see SOURCES).
--   Ward 4-5 terms are not touched.
--
-- SOURCES (each read 2026-12-13).
--   * Ward per member, and that the 2019 races were for these wards: WFIU/WTIU (ipm.org) 2019-10-09, "Early voting
--     for Monroe Co. municipal elections ...": "2019 Town of Ellettsville Candidates ... TOWN COUNCIL WARD 1 Trevor
--     Sager (R) TOWN COUNCIL WARD 2 William Ellis (R) TOWN COUNCIL WARD 3 Scott Oldham (R)", and "The towns of
--     Stinesville and Ellettsville won't hold any municipal elections because all of the candidates are running
--     unopposed." That is the first term the record ties each of the three to his current ward.
--   * The term starts January 1: the town's council page (ellettsville.in.us/council/) prints the current terms of
--     the same three as "Start 01-01-2024 to 12/31/2027", the four-year term after the 2019 one. The day the 2020
--     term began is not printed anywhere read, so precision is 'year', not 'day'.
--   * Continuous since: town council minutes list all three as members on 2021-04-12 (eGov document 832), 2023-01-23
--     (1203, Ellis President, Sager Vice President) and in every 2024-2026 minutes file.
--   * EARLIER SERVICE NOT WRITTEN (the record does not tie it to these wards; onboard-jurisdiction skill, step 2):
--     Scott Oldham sat on the council from 2008 or 2009 (minutes 2009-01-12 list him; 2008-01-14 do not) and was
--     President 2012-2019. William Ellis was seated in 2019 to fill Scott Thomas's vacancy (minutes 2019-07-22:
--     "a caucus slated for Friday, July 26 ... to fill the vacancy on the council for Scott Thomas"; minutes
--     2019-08-26 list Ellis present). Neither source names a ward. Trevor Sager first appears after the 2019
--     election (minutes 2019-10-28 list Mobley, Swafford, Oldham, Ellis and Samples; no 2020 minutes are posted).
--   * Wards 4-5 (Swafford, Samples) also sat before their CA_0517 start: both are in the 2019-01-14 minutes'
--     roster. No source read ties those earlier terms to Wards 4-5, so CA_0517's 2023-01-01 stays.
--
-- WHAT THIS FILE OVERWRITES (old values from the lookup above; P7 prints them again in the dry run):
--   * chambers b7146e4d-eb32-4cca-aaca-d9e33206cdc9: name 'Ellettsville Town Council - Ward 1' -> 'Ellettsville Town
--     Council'; official_count 0 -> 5.
--   * offices chamber_id: Ward 2 c309930d fc01b9d0-c45e-4dca-bb35-dd99917be421 -> b7146e4d; Ward 3 2494f42e
--     11eef2c3-f51e-4f72-9092-983a1adb5fdf -> b7146e4d; Ward 4 7616b007 NULL -> b7146e4d; Ward 5 adccb33f NULL ->
--     b7146e4d.
--   * offices normalized_position_name: Ward 4, Ward 5 NULL -> 'City Legislature'.
--   * office_terms on Wards 1-3: term_start NULL -> 2020-01-01, start_precision 'unknown' -> 'year', how_started (old
--     value printed by P7) -> 'elected', source S -> S || ' | ' || <new source>.
--
-- DRIFT (offices_missing_terms, total / flagged / unflagged): unchanged. Every office here already holds a term.
--
-- INCUMBENCY. The Ward 4 and 5 races of 2026-11-03 hold Andrew Henry and Marv Ulmet (is_incumbent false); the three
--   dated members have no race row in the lookup. The guard below runs over all five members anyway.
--
-- OTHER MIGRATIONS NAMING THESE OFFICES: CA_0507, CA_0517.
--
-- ROLLBACK (in this order):
--   UPDATE essentials.office_terms SET term_start = NULL, start_precision = 'unknown', how_started = <old, from P7>,
--          source = split_part(source, ' | CA_PENDING', 1)
--    WHERE office_id IN ('4811f04a-acc0-4345-85a7-5dce621025be','c309930d-b795-45e8-9db0-2e6deabbebd3','2494f42e-e58f-4411-8553-171788be9dc1');
--   UPDATE essentials.offices SET normalized_position_name = NULL, chamber_id = NULL
--    WHERE id IN ('7616b007-4e0d-4617-a80f-037ad30fc55a','adccb33f-579b-4378-975a-c6762fd47eb0');
--   UPDATE essentials.offices SET chamber_id = 'fc01b9d0-c45e-4dca-bb35-dd99917be421' WHERE id = 'c309930d-b795-45e8-9db0-2e6deabbebd3';
--   UPDATE essentials.offices SET chamber_id = '11eef2c3-f51e-4f72-9092-983a1adb5fdf' WHERE id = '2494f42e-e58f-4411-8553-171788be9dc1';
--   UPDATE essentials.chambers SET name = 'Ellettsville Town Council - Ward 1', official_count = 0
--    WHERE id = 'b7146e4d-eb32-4cca-aaca-d9e33206cdc9';
--
-- CONTROLS: P1-P7 refuse a world unlike the header; V1-V6 check the end state, V4 by running the job's own term-loader
--   query. Each gate was watched failing on a scratch Postgres 16 holding a minimal copy of the tables this file
--   touches (backend/data/local-record/ellettsville-in/migration-controls/, run.sh), one tamper per run. That copy is
--   not the production schema: the Mac dry run is the real test.

BEGIN;

CREATE TEMP TABLE _ell_plan (
  ward int NOT NULL, office_id uuid NOT NULL, pid uuid NOT NULL, full_name text NOT NULL, old_chamber uuid,
  date_it boolean NOT NULL
) ON COMMIT DROP;
INSERT INTO _ell_plan VALUES
  (1, '4811f04a-acc0-4345-85a7-5dce621025be', 'b5b48d65-8a25-4c46-a993-22372d549cc5', 'Trevor Sager',  'b7146e4d-eb32-4cca-aaca-d9e33206cdc9', true),
  (2, 'c309930d-b795-45e8-9db0-2e6deabbebd3', '039e82de-035e-4dd3-a700-fe1959e9b447', 'William Ellis', 'fc01b9d0-c45e-4dca-bb35-dd99917be421', true),
  (3, '2494f42e-e58f-4411-8553-171788be9dc1', 'b350d009-1533-4829-a88f-ac3387a43bb1', 'Scott Oldham',  '11eef2c3-f51e-4f72-9092-983a1adb5fdf', true),
  (4, '7616b007-4e0d-4617-a80f-037ad30fc55a', '7a4f6799-02c2-495b-9138-c9efca56f221', 'Dan Swafford',  NULL, false),
  (5, 'adccb33f-579b-4378-975a-c6762fd47eb0', 'e2dd5485-59e2-4c95-8b87-15b2b03c534c', 'Pam Samples',   NULL, false);

CREATE TEMP TABLE _ell_k ON COMMIT DROP AS SELECT
  'cdd8f0ed-f579-4c5c-b65b-3a4398c6137a'::uuid AS district,
  'b7146e4d-eb32-4cca-aaca-d9e33206cdc9'::uuid AS chamber,
  'ellettsville-town-council'::text AS chamber_slug,
  'Ellettsville Town Council'::text AS chamber_name,
  'City Legislature'::text AS position,
  DATE '2020-01-01' AS start_123,
  'CA_PENDING: WFIU/WTIU (ipm.org) 2019-10-09 candidate list, read 2026-12-13: "TOWN COUNCIL WARD 1 Trevor Sager (R) TOWN COUNCIL WARD 2 William Ellis (R) TOWN COUNCIL WARD 3 Scott Oldham (R)", all unopposed; term from January 1 as the council page (ellettsville.in.us/council/) prints the next one ("Start 01-01-2024 to 12/31/2027"); day not published, so precision year. First term the record ties to this ward: earlier service (Oldham from 2008-09; Ellis by caucus for Scott Thomas''s vacancy, July 2019) names no ward.'::text AS src;

CREATE TEMP TABLE _ell_drift ON COMMIT DROP AS
SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged
  FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;

-- P1-P7: the world is what the header says, before anything is written.
DO $$
DECLARE n int; k record; r record;
BEGIN
  SELECT * INTO k FROM _ell_k;

  -- P1: the district holds exactly these five offices, each in the chamber the lookup read (NULL for Wards 4-5).
  SELECT count(*) INTO n FROM _ell_plan a JOIN essentials.offices o ON o.id = a.office_id
   WHERE o.district_id = k.district AND o.chamber_id IS NOT DISTINCT FROM a.old_chamber;
  IF n <> 5 OR (SELECT count(*) FROM essentials.offices WHERE district_id = k.district) <> 5 THEN
    RAISE EXCEPTION 'CA_PENDING P1: % of the 5 pinned offices are on district % in the chamber the lookup read, or the district holds other offices',
      n, k.district;
  END IF;

  -- P2: the three ward chambers carry the council slug, share one government, and hold only their own ward's office.
  SELECT count(*) INTO n FROM essentials.chambers c
   WHERE c.id IN (SELECT old_chamber FROM _ell_plan WHERE old_chamber IS NOT NULL) AND c.slug = k.chamber_slug;
  IF n <> 3 OR (SELECT count(DISTINCT coalesce(c.government_id::text, '')) FROM essentials.chambers c
                 WHERE c.id IN (SELECT old_chamber FROM _ell_plan WHERE old_chamber IS NOT NULL)) <> 1
     OR (SELECT count(*) FROM essentials.offices o
          WHERE o.chamber_id IN (SELECT old_chamber FROM _ell_plan WHERE old_chamber IS NOT NULL)) <> 3 THEN
    RAISE EXCEPTION 'CA_PENDING P2: the three ward chambers are not as the lookup read them (% carry the slug)', n;
  END IF;

  -- P3: Wards 1-3 each hold exactly one term: their holder, undated, open.
  SELECT count(*) INTO n FROM _ell_plan a JOIN essentials.office_terms t ON t.office_id = a.office_id
   WHERE a.date_it AND t.politician_id = a.pid AND t.term_start IS NULL AND t.start_precision = 'unknown' AND t.term_end IS NULL;
  IF n <> 3 OR (SELECT count(*) FROM essentials.office_terms t JOIN _ell_plan a ON a.office_id = t.office_id AND a.date_it) <> 3 THEN
    RAISE EXCEPTION 'CA_PENDING P3: Wards 1-3 do not each hold exactly one undated open term for the planned holder (% match)', n;
  END IF;

  -- P4: Wards 4-5 hold their CA_0517 terms, dated, current.
  SELECT count(*) INTO n FROM _ell_plan a JOIN essentials.office_terms t ON t.office_id = a.office_id
   WHERE NOT a.date_it AND t.politician_id = a.pid AND t.term_start = DATE '2023-01-01' AND t.term_end = DATE '2026-12-31';
  IF n <> 2 THEN RAISE EXCEPTION 'CA_PENDING P4: % of 2 Ward 4-5 terms are the CA_0517 terms', n; END IF;

  -- P5: the holders carry the names the header records.
  SELECT count(*) INTO n FROM _ell_plan a JOIN essentials.politicians p ON p.id = a.pid WHERE p.full_name = a.full_name;
  IF n <> 5 THEN RAISE EXCEPTION 'CA_PENDING P5: % of 5 holders carry the expected full_name', n; END IF;

  -- P6: position names as the lookup read them: Wards 1-3 'City Legislature', Wards 4-5 NULL.
  SELECT count(*) INTO n FROM _ell_plan a JOIN essentials.offices o ON o.id = a.office_id
   WHERE (a.ward <= 3 AND o.normalized_position_name = k.position) OR (a.ward >= 4 AND o.normalized_position_name IS NULL);
  IF n <> 5 THEN RAISE EXCEPTION 'CA_PENDING P6: position names are not as the header records (% of 5 match)', n; END IF;

  -- P7: print the values this file overwrites that the lookup did not record.
  FOR r IN SELECT a.ward, t.id, t.how_started, t.source FROM _ell_plan a
             JOIN essentials.office_terms t ON t.office_id = a.office_id WHERE a.date_it ORDER BY a.ward LOOP
    RAISE NOTICE 'CA_PENDING old: Ward % term % how_started=% source=%', r.ward, r.id, quote_nullable(r.how_started), quote_nullable(r.source);
  END LOOP;
  FOR r IN SELECT c.id, c.name, c.official_count FROM essentials.chambers c WHERE c.id = k.chamber LOOP
    RAISE NOTICE 'CA_PENDING old: chamber % name=% official_count=%', r.id, quote_nullable(r.name), r.official_count;
  END LOOP;
END $$;

-- Everyone this file touches: the five members.
CREATE TEMP TABLE _ell_people ON COMMIT DROP AS SELECT pid AS politician_id FROM _ell_plan;

-- @incumbency-decision: gated — dates the Ward 1-3 tenures to 2020-01-01 (first term the record ties to each ward; all three sat continuously since) and moves Wards 2-5 into one chamber; the guard checks every race row of the five members in the last year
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
   AND rc.politician_id IN (SELECT politician_id FROM _ell_people);

-- 1. One chamber for the council.
UPDATE essentials.chambers c SET name = k.chamber_name, official_count = 5
  FROM _ell_k k WHERE c.id = k.chamber;

UPDATE essentials.offices o SET chamber_id = k.chamber
  FROM _ell_k k, _ell_plan a
 WHERE o.id = a.office_id AND o.chamber_id IS DISTINCT FROM k.chamber;

-- 2. One position name.
UPDATE essentials.offices o SET normalized_position_name = k.position
  FROM _ell_k k, _ell_plan a
 WHERE o.id = a.office_id AND a.ward >= 4 AND o.normalized_position_name IS NULL;

-- 3. Wards 1-3: date the tenures; keep the old source as the prefix.
UPDATE essentials.office_terms t
   SET term_start = k.start_123, start_precision = 'year', how_started = 'elected', source = t.source || ' | ' || k.src
  FROM _ell_plan a, _ell_k k
 WHERE a.date_it AND t.office_id = a.office_id AND t.politician_id = a.pid AND t.term_start IS NULL;

DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM _ell_people;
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

-- V1-V6: the end state.
DO $$
DECLARE n int; k record; d record; got text; want text;
BEGIN
  SELECT * INTO k FROM _ell_k;

  -- V1: the five offices are in the one chamber, which is named and sized as planned; the two old ward chambers are empty.
  SELECT count(*) INTO n FROM _ell_plan a JOIN essentials.offices o ON o.id = a.office_id WHERE o.chamber_id = k.chamber;
  IF n <> 5 OR NOT EXISTS (SELECT 1 FROM essentials.chambers c WHERE c.id = k.chamber AND c.name = k.chamber_name AND c.official_count = 5)
     OR EXISTS (SELECT 1 FROM essentials.offices o
                 WHERE o.chamber_id IN (SELECT old_chamber FROM _ell_plan WHERE old_chamber IS NOT NULL AND old_chamber <> k.chamber)) THEN
    RAISE EXCEPTION 'CA_PENDING V1: % of 5 offices in chamber %, or the chamber is misnamed, or an old ward chamber still holds an office', n, k.chamber;
  END IF;

  -- V2: Wards 1-3 tenures carry the planned date, precision, how_started and source.
  SELECT count(*) INTO n FROM _ell_plan a JOIN essentials.office_terms t ON t.office_id = a.office_id AND t.politician_id = a.pid
   WHERE a.date_it AND t.term_start = k.start_123 AND t.start_precision = 'year' AND t.how_started = 'elected'
     AND t.term_end IS NULL AND t.source LIKE '% | CA_PENDING: %';
  IF n <> 3 THEN RAISE EXCEPTION 'CA_PENDING V2: % of 3 Ward 1-3 tenures carry the planned date, precision, how_started and source', n; END IF;

  -- V3: today the five seats are held by the five planned holders (count holders, never rows).
  SELECT count(och.politician_id) INTO n FROM _ell_plan a
    JOIN essentials.office_current_holder och ON och.office_id = a.office_id AND och.politician_id = a.pid;
  IF n <> 5 THEN RAISE EXCEPTION 'CA_PENDING V3: % of 5 seats resolve to their planned holder today', n; END IF;

  -- V4: the job's own term loader (refresh.ts loadCouncilTerms, same WHERE) reads all five terms with these dates.
  SELECT string_agg(x, ',' ORDER BY x) INTO got FROM (
    SELECT ot.politician_id || '@' || to_char(ot.term_start, 'YYYY-MM-DD') || '..' || coalesce(to_char(ot.term_end, 'YYYY-MM-DD'), '') AS x
     FROM essentials.office_terms ot
     JOIN essentials.offices o ON o.id = ot.office_id
     JOIN essentials.chambers ch ON ch.id = o.chamber_id
     WHERE ch.slug = k.chamber_slug AND o.normalized_position_name = k.position
       AND ot.term_start IS NOT NULL AND ot.politician_id IS NOT NULL) s;
  SELECT string_agg(x, ',' ORDER BY x) INTO want FROM (
    SELECT pid || '@' || CASE WHEN date_it THEN to_char(k.start_123, 'YYYY-MM-DD') || '..' ELSE '2023-01-01..2026-12-31' END AS x
      FROM _ell_plan) s;
  IF got IS DISTINCT FROM want THEN
    RAISE EXCEPTION E'CA_PENDING V4: the term loader reads\n  %\nexpected\n  %', got, want;
  END IF;

  -- V5: Wards 4-5 now carry the position name; no office outside the plan was given this chamber.
  SELECT count(*) INTO n FROM _ell_plan a JOIN essentials.offices o ON o.id = a.office_id
   WHERE a.ward >= 4 AND o.normalized_position_name = k.position;
  IF n <> 2 OR (SELECT count(*) FROM essentials.offices WHERE chamber_id = k.chamber) <> 5 THEN
    RAISE EXCEPTION 'CA_PENDING V5: % of 2 Ward 4-5 offices carry the position name, or the chamber holds an office outside the plan', n;
  END IF;

  -- V6: drift unchanged.
  SELECT * INTO d FROM _ell_drift;
  SELECT count(*) INTO n FROM essentials.offices_missing_terms;
  IF n <> d.total
     OR (SELECT count(*) FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id WHERE NOT o.is_vacant) <> d.unflagged THEN
    RAISE EXCEPTION 'CA_PENDING V6: offices_missing_terms moved (before % / unflagged %)', d.total, d.unflagged;
  END IF;
  RAISE NOTICE 'CA_PENDING: 5 seats in one chamber, 2 position names set, 3 tenures dated; drift % / % / % unchanged',
    d.total, d.flagged, d.unflagged;
END $$;

COMMIT;
