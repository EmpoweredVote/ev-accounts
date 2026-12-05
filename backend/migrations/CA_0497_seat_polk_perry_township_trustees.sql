-- CA_0497 — Monroe County IN: seat the Perry Township Trustee (Leon Gordon) and the Polk Township Trustee
-- (Scott E Smith); close Smith's Polk Township Board term at 2022-12-31. Created 2026-12-05 with Chris Andrews. Steward slot CA_0497, claim county:18105.
-- Council-label plan, handoff 3 (follow-up to CA_0471 / #1810).
--
-- WHY
--   address-reachability-baseline.json carries DEAD_GEOGRAPHY in|LOCAL_EXEC 2, measured on prod 2026-12-05 as exactly
--   'Monroe County: Perry Township Trustee' [1810559112] and 'Monroe County: Polk Township Trustee' [1810560984]:
--   a polygon, an office, and nobody resolved. Both seats are in fact held.
--
-- SOURCES (each document opened, not summarised by a fetch tool)
--   Perry — Leon Gordon, from 2026-02-03, appointed:
--     - Perry Township board minutes, 2026-01-06 (in.gov/townships/perry53/meeting-minutes/...-tuesday-november-6-2025,
--       the page is titled January 6, 2026): trustee Dan Combs "passed away this morning". Our term for Combs already
--       ends 2026-01-06, how_ended 'died' (migration 1824); this file does not touch it.
--     - The B Square Bulletin, "Gordon sworn in as Perry Township trustee after caucus pick, transition starts"
--       (2026-02-04): Democratic caucus chose Gordon Saturday 2026-01-31; oath administered Tuesday 2026-02-03 at
--       Bloomington city hall (photo dated Feb. 3, 2026). term_start = the oath, not the caucus.
--     - Who sits today: https://www.in.gov/townships/perry53/about ("The current Trustee is Leon Gordon") and the
--       Monroe County township directory https://www.in.gov/counties/monroe/community-services/township-trustee-and-fire-department
--       (both retrieved 2026-12-05). Board minutes of 2026-02-12 list Gordon as present.
--     - The seat was empty 2026-01-07 .. 2026-02-02. Left as a gap between terms, not a vacancy row: vacate_office
--       finds no open term to close and would only set is_vacant, which this seat must not carry.
--   Polk — Scott E Smith, from 2023-01-01, elected:
--     - Monroe County 2022 General Election cumulative results (unofficial, run 2022-11-09, page 10; rendered and read
--       as an image because the scan's OCR reads "SCOTIE SMITH"): POLK TOWNSHIP TRUSTEE, SCOTT E SMITH, REP, 79 votes,
--       unopposed.
--     - State Board of Accounts report B60429 (Polk Township 2018-2021, communicated 2022-11-09): Christopher Spiek,
--       Trustee; Scott Smith, Township Board member. So Smith was not trustee before the 2023 term.
--     - Who sits today: the Monroe County township directory above lists Scott Smith as Polk trustee.
--     - start_precision 'year': township trustee terms begin January 1 after the general election, but I did not open
--       the statute, so the day is not claimed.
--   Namesakes: production has three other 'Scott Smith' rows (Texas place council, Grant County IN council, Washington
--   County IN coroner). The pre-check pins the expected id AND name; 4e663791 is the Polk row (2026 Polk trustee
--   candidate, and today seated on the Polk Township Board).
--
-- WHICH OFFICE ROWS
--   Every Monroe township carries a seated 'Monroe County: X Township Trustee' office and a race-only 'X Township
--   Trustee' office on the same district (CA_0471's design; address search shows only seated rows). Perry: Gordon goes
--   on the seated row 6dd8a7fd (it holds Combs's closed term). Polk has no seated row, only the race office 11be4cdb that
--   CA_0471 moved onto the trustee district; Smith goes there. The 11 pairs are left as they are (Chris, 2026-12-05).
--
-- MEASURED 2026-12-05, before
--   - Neither office has a current holder; 6dd8a7fd has one term (Combs, ends 2026-01-06); 11be4cdb has none;
--     Gordon holds no term; both politicians is_active; both offices is_vacant = false, vacant_since NULL.
--   - Occupancy drift (offices_missing_terms) total/flagged/unflagged = 276 / 38 / 238. 11be4cdb is one of the 238
--     unflagged (the Perry race office a8c9cc56 is another, and stays). Seating Smith takes unflagged 238 -> 237: a
--     seat that was unflagged and unseated, the one way that number may fall.
--
-- WHAT
--   1. seat_officeholder(6dd8a7fd, Gordon, 2026-02-03, how_started 'appointed').
--   2. seat_officeholder(11be4cdb, Smith, 2023-01-01, 'elected', precision 'year').
--   3. is_vacant = false, vacant_since = NULL on both (already so; written because seat_officeholder never clears it).
--   4. Close Smith's Polk Township Board term (office 920d7d40) at 2022-12-31, how_ended 'unknown'. B60429 shows him on
--      the board in November 2022; from 2023-01-01 he is trustee, and a trustee is not a board member. No source says
--      how the board seat ended, hence 'unknown'. The county directory still lists him on the board too: stale there.
--      Who has held that board seat since 2023 is NOT sourced: the office is left with no holder and is NOT flagged
--      vacant (not proven vacant). Polk's board keeps two seated members (Vic Streiff, Warren Kilmer), so the
--      district still resolves. Its term row stays, so occupancy drift does not move for it.
--
-- OLD VALUES. Two office_terms rows are inserted (reverse: DELETE the two terms whose source starts 'CA_0497').
--   One row changes, Smith's board term; reverse with UPDATE ... SET term_end = NULL, how_ended = NULL, source = <old>:
--   {"id":"82487f21-ec29-4f42-a003-b4ec1e3cded2","office_id":"920d7d40-82a0-4e1c-b101-541e33e0cb44",
--    "politician_id":"4e663791-4b3a-4df3-8cd1-aff5a133d100","term_start":null,"term_end":null,"start_precision":"unknown",
--    "how_started":null,"how_ended":null,"source":"backfill from essentials.offices.politician_id (ADR 0002 phase 2, migration 1459)"}
--   offices (both trustee offices, before and after): is_vacant false, vacant_since NULL.
--   Untouched, recorded for the reader: Combs {"id":"f12f0e40-67a0-4afb-9298-84176ff5f0a2","term_end":"2026-01-06",
--   "how_ended":"died"}.
--
-- GATE
--   Pre: expected ids carry the expected names and are active; neither office is held; 6dd8a7fd's only term is Combs's,
--   closed 2026-01-06; 11be4cdb has no term; Gordon has no term; Smith's board term is open, undated, on the Polk
--   board office, and is that office's only term. A second run refuses with "already applied".
--   Post: the view resolves Gordon on 6dd8a7fd and Smith on 11be4cdb; Combs's term unchanged; nobody holds Perry on
--   2026-01-20 (the gap); both offices is_vacant = false; drift unflagged falls by exactly 1 and flagged does not move;
--   both trustee districts carry an ACTIVE holder (the DEAD_GEOGRAPHY predicate of check-address-reachability.mjs);
--   Smith's board term ends 2022-12-31 and he holds no Polk board seat today; the Polk board district still has 2
--   active holders and its board office is not flagged vacant.
--   Tamper controls, one change each, each watched failing on its own gate (see the PR).
--   ▶ Same PR removes the in|LOCAL_EXEC bucket from address-reachability-baseline.json. Apply before merging: the
--   check runs on master push against live prod.

-- ⚠ The incumbency gate (template blocks A/B) and the race-row UPDATE before block B were added after the apply; on prod
-- the UPDATE ran as CA_0522. A re-run refuses at the pre-check either way.

BEGIN;

CREATE TEMP TABLE _ca0497_seat (office_id uuid, politician_id uuid, full_name text, office_title text,
                                district_id uuid, term_start date) ON COMMIT DROP;
INSERT INTO _ca0497_seat VALUES
  ('6dd8a7fd-90a0-45c8-8fbc-d02e06ef103a', '7f3c23d7-3878-4735-9e2c-a805413a9c6b', 'Leon Gordon',
   'Monroe County: Perry Township Trustee', '6ba4b786-fdfe-4ae1-9222-c593ad9bbd46', DATE '2026-02-03'),
  ('11be4cdb-141e-4675-a78e-8fecf45d9416', '4e663791-4b3a-4df3-8cd1-aff5a133d100', 'Scott E Smith',
   'Polk Township Trustee', '84ef813c-a2be-4aaf-b100-b5d8d6d97cfb', DATE '2023-01-01');

CREATE TEMP TABLE _ca0497_drift_before ON COMMIT DROP AS
SELECT count(*) FILTER (WHERE o.is_vacant) AS flagged, count(*) FILTER (WHERE NOT o.is_vacant) AS unflagged
  FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;

-- Pre-check.
DO $$
DECLARE n_held int; n_match int; n_terms_polk int; n_terms_gordon int; n_perry int; n_combs int;
BEGIN
  SELECT count(och.politician_id) INTO n_held
    FROM essentials.office_current_holder och WHERE och.office_id IN (SELECT office_id FROM _ca0497_seat);
  IF EXISTS (SELECT 1 FROM essentials.office_terms t JOIN _ca0497_seat s
                ON s.office_id = t.office_id AND s.politician_id = t.politician_id AND s.term_start = t.term_start) THEN
    RAISE EXCEPTION 'CA_0497: a trustee term already exists; already applied?';
  END IF;
  IF n_held <> 0 THEN RAISE EXCEPTION 'CA_0497: % of the 2 offices already have a current holder', n_held; END IF;

  SELECT count(*) INTO n_match
    FROM _ca0497_seat s
    JOIN essentials.politicians p ON p.id = s.politician_id AND p.full_name = s.full_name AND p.is_active
    JOIN essentials.offices o ON o.id = s.office_id AND o.title = s.office_title AND o.district_id = s.district_id;
  IF n_match <> 2 THEN RAISE EXCEPTION 'CA_0497: only % of 2 rows match the expected person, name, office and district', n_match; END IF;

  SELECT count(*) INTO n_terms_polk FROM essentials.office_terms WHERE office_id = '11be4cdb-141e-4675-a78e-8fecf45d9416';
  SELECT count(*) INTO n_terms_gordon FROM essentials.office_terms WHERE politician_id = '7f3c23d7-3878-4735-9e2c-a805413a9c6b';
  SELECT count(*), count(*) FILTER (WHERE id = 'f12f0e40-67a0-4afb-9298-84176ff5f0a2' AND term_end = DATE '2026-01-06'
                                      AND politician_id = 'a70ff00f-d6a6-4053-9cd5-72dd75638ff5')
    INTO n_perry, n_combs
    FROM essentials.office_terms WHERE office_id = '6dd8a7fd-90a0-45c8-8fbc-d02e06ef103a';
  IF n_terms_polk <> 0 OR n_terms_gordon <> 0 OR n_perry <> 1 OR n_combs <> 1 THEN
    RAISE EXCEPTION 'CA_0497: unexpected terms: Polk office %, Gordon %, Perry office % (Combs closed 2026-01-06: %)',
      n_terms_polk, n_terms_gordon, n_perry, n_combs;
  END IF;

  IF (SELECT count(*) FROM essentials.office_terms t JOIN essentials.offices o ON o.id = t.office_id
       WHERE t.office_id = '920d7d40-82a0-4e1c-b101-541e33e0cb44') <> 1
     OR NOT EXISTS (SELECT 1 FROM essentials.office_terms t JOIN essentials.offices o ON o.id = t.office_id
                     WHERE t.id = '82487f21-ec29-4f42-a003-b4ec1e3cded2' AND t.office_id = '920d7d40-82a0-4e1c-b101-541e33e0cb44'
                       AND t.politician_id = '4e663791-4b3a-4df3-8cd1-aff5a133d100' AND o.title = 'Monroe County: Polk Township Board'
                       AND t.term_start IS NULL AND t.term_end IS NULL) THEN
    RAISE EXCEPTION 'CA_0497: Smith''s Polk board term is not the single open, undated term on office 920d7d40';
  END IF;
END $$;

-- @incumbency-decision: gated — seats Leon Gordon (Perry trustee, from 2026-02-03) and Scott E Smith (Polk trustee, from
-- 2023-01-01) and closes Smith's Polk board term at 2022-12-31. Smith's two 2026 Polk trustee race rows were stored
-- false and the new trustee term makes them true: he is the sitting trustee (elected unopposed 2022), so the race rows
-- were stale and are set true below, before block B. Gordon's Perry race rows sit on the race office a8c9cc56, not on
-- 6dd8a7fd, so they are unchanged.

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
   AND rc.politician_id IN (SELECT politician_id FROM _ca0497_seat);

-- 🔴 `o2` IS THE SCRIPT'S OWN ALIAS AND IT IS A TRAP. Never write `o2.politician_id` anywhere near
-- this block. `check:occupancy` reads `o<digits>.politician_id` as the dropped essentials.offices
-- column — that is the repo's offices alias convention — and CC_0394 turned the "static guards" job
-- red on exactly that. Here `o2` is only ever read for `chamber_id`, which is safe. Rename it to
-- something not starting with `o` if you need any other column off it.


SELECT essentials.seat_officeholder(
  '6dd8a7fd-90a0-45c8-8fbc-d02e06ef103a', '7f3c23d7-3878-4735-9e2c-a805413a9c6b', DATE '2026-02-03',
  'CA_0497: Monroe County Democratic caucus 2026-01-31 filled the vacancy left by Dan Combs (died 2026-01-06, '
  || 'Perry Township board minutes 2026-01-06); oath 2026-02-03 (The B Square Bulletin, 2026-02-04). Current per '
  || 'https://www.in.gov/townships/perry53/about and the Monroe County township directory, retrieved 2026-12-05.',
  p_how_started => 'appointed');

SELECT essentials.seat_officeholder(
  '11be4cdb-141e-4675-a78e-8fecf45d9416', '4e663791-4b3a-4df3-8cd1-aff5a133d100', DATE '2023-01-01',
  'CA_0497: elected unopposed 2022-11-08 (Monroe County 2022 General Election cumulative results, p.10: Polk Township '
  || 'Trustee, Scott E Smith, REP); term from January 1 after the election, year precision. Current per '
  || 'https://www.in.gov/counties/monroe/community-services/township-trustee-and-fire-department, retrieved 2026-12-05.',
  p_how_started => 'elected', p_start_precision => 'year');

UPDATE essentials.offices SET is_vacant = false, vacant_since = NULL
 WHERE id IN (SELECT office_id FROM _ca0497_seat);

UPDATE essentials.office_terms
   SET term_end = DATE '2022-12-31', how_ended = 'unknown',
       source = source || ' | CA_0497: closed 2022-12-31; board member per SBOA B60429 (2022-11-09), Polk Township '
                       || 'Trustee from 2023 (Monroe County 2022 General Election results)'
 WHERE id = '82487f21-ec29-4f42-a003-b4ec1e3cded2' AND term_end IS NULL;

-- Settle the incumbency drift the trustee term creates (see the decision line above). ⚠ Added after CA_0497 was applied,
-- when CI's static guard asked for the gate; on prod this UPDATE ran as CA_0522 (same two rows), after master's
-- check:incumbency went red on b35587d.
UPDATE essentials.race_candidates SET is_incumbent = true
 WHERE id IN ('159ce5eb-ac52-4036-8c1c-0fcb1b54a5c8', '9b88e2cb-b08f-46df-90b6-1dc306e5b330') AND is_incumbent = false;

-- Incumbency delta gate (backend/migrations/_templates/office_terms_incumbency_guard.sql).
DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM _ca0497_seat;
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


-- Post-verify.
DO $$
DECLARE n_seated int; n_combs int; n_gap int; n_flag int; f0 int; u0 int; f1 int; u1 int; n_dead int;
BEGIN
  SELECT count(*) INTO n_seated
    FROM _ca0497_seat s JOIN essentials.office_current_holder och
      ON och.office_id = s.office_id AND och.politician_id = s.politician_id;
  IF n_seated <> 2 THEN RAISE EXCEPTION 'CA_0497: only % of 2 trustees resolve as current holder', n_seated; END IF;

  SELECT count(*) INTO n_combs FROM essentials.office_terms
   WHERE id = 'f12f0e40-67a0-4afb-9298-84176ff5f0a2' AND term_end = DATE '2026-01-06' AND how_ended = 'died'
     AND politician_id = 'a70ff00f-d6a6-4053-9cd5-72dd75638ff5';
  IF n_combs <> 1 THEN RAISE EXCEPTION 'CA_0497: Dan Combs''s closed term changed'; END IF;

  SELECT count(*) INTO n_gap FROM essentials.office_terms
   WHERE office_id = '6dd8a7fd-90a0-45c8-8fbc-d02e06ef103a' AND politician_id IS NOT NULL
     AND (term_start IS NULL OR term_start <= DATE '2026-01-20') AND (term_end IS NULL OR term_end >= DATE '2026-01-20');
  IF n_gap <> 0 THEN RAISE EXCEPTION 'CA_0497: % holder(s) resolve on Perry during the vacancy (2026-01-20)', n_gap; END IF;

  SELECT count(*) INTO n_flag FROM essentials.offices
   WHERE id IN (SELECT office_id FROM _ca0497_seat) AND (is_vacant OR vacant_since IS NOT NULL);
  IF n_flag <> 0 THEN RAISE EXCEPTION 'CA_0497: % office(s) still flagged vacant', n_flag; END IF;

  SELECT flagged, unflagged INTO f0, u0 FROM _ca0497_drift_before;
  SELECT count(*) FILTER (WHERE o.is_vacant), count(*) FILTER (WHERE NOT o.is_vacant) INTO f1, u1
    FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;
  IF u1 <> u0 - 1 OR f1 <> f0 THEN
    RAISE EXCEPTION 'CA_0497: drift moved flagged % -> %, unflagged % -> % (expected flagged unchanged, unflagged -1)', f0, f1, u0, u1;
  END IF;

  -- check-address-reachability.mjs DEAD_GEOGRAPHY: offices, no ACTIVE holder, no vacant office.
  SELECT count(*) INTO n_dead FROM (SELECT DISTINCT district_id FROM _ca0497_seat) s
   WHERE NOT EXISTS (SELECT 1 FROM essentials.offices o
                       JOIN essentials.office_current_holder och ON och.office_id = o.id
                       JOIN essentials.politicians p ON p.id = och.politician_id AND p.is_active
                      WHERE o.district_id = s.district_id);
  IF n_dead <> 0 THEN RAISE EXCEPTION 'CA_0497: % of 2 trustee districts still have no active holder', n_dead; END IF;

  IF NOT EXISTS (SELECT 1 FROM essentials.office_terms WHERE id = '82487f21-ec29-4f42-a003-b4ec1e3cded2'
                   AND term_end = DATE '2022-12-31' AND how_ended = 'unknown') THEN
    RAISE EXCEPTION 'CA_0497: Smith''s Polk board term is not closed at 2022-12-31';
  END IF;
  IF EXISTS (SELECT 1 FROM essentials.office_current_holder och JOIN essentials.offices o ON o.id = och.office_id
              WHERE och.politician_id = '4e663791-4b3a-4df3-8cd1-aff5a133d100' AND o.title ILIKE '%Township Board%') THEN
    RAISE EXCEPTION 'CA_0497: Smith still resolves as a Polk board member';
  END IF;
  IF (SELECT count(DISTINCT och.politician_id) FROM essentials.offices o
        JOIN essentials.office_current_holder och ON och.office_id = o.id
        JOIN essentials.politicians p ON p.id = och.politician_id AND p.is_active
       WHERE o.district_id = (SELECT district_id FROM essentials.offices WHERE id = '920d7d40-82a0-4e1c-b101-541e33e0cb44')) <> 2
     OR (SELECT is_vacant FROM essentials.offices WHERE id = '920d7d40-82a0-4e1c-b101-541e33e0cb44') THEN
    RAISE EXCEPTION 'CA_0497: Polk board district does not keep exactly 2 active holders with its seat unflagged';
  END IF;

  RAISE NOTICE 'CA_0497: Gordon (Perry) and Smith (Polk) seated, Smith''s board term closed; drift unflagged % -> %', u0, u1;
END $$;

COMMIT;
