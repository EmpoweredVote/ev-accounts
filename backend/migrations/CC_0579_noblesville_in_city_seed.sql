-- CC_0579_noblesville_in_city_seed.sql
-- Slot CC_0579, RESERVED from the allocator before the file was named.
--
-- Indiana municipal deep dive, place 2: the City of Noblesville, Hamilton County (place 1854180,
-- 73,916 people). Same county as CC_0577, same shape of file, same gates.
--
-- The whole reading, with every URL, quote and vote total, is
-- backend/data/in-municipal-deep-dive/places/1854180-noblesville.json. Read it before changing anything here.
--
-- ── WHAT THIS CREATES ──────────────────────────────────────────────────────────────────────────
--   1 government · 4 chambers · 7 districts · 12 offices · 12 people · 12 terms, ALL DATED
--
-- Structure and people in one transaction, for the reason CC_0577's header sets out: splitting them
-- is what leaves a window of districts with polygons and no holders, which check:reachability
-- counts as DEAD_GEOGRAPHY. One migration, one file.
--
-- ── WHAT THIS OVERWRITES ───────────────────────────────────────────────────────────────────────
-- 🔴 NOTHING. No government exists at 1854180 and none of the twelve people exists under either
-- key (measured 2026-12-02, swept on full_name AND on (first_name, last_name) separately, because
-- the duplicate-name guard keys on the pair and an identically-named row split differently is
-- invisible to it). Unlike Fishers there is no empty shell to adopt.
--
-- ⚠ ONE NAMESAKE, CHECKED AND NOT REUSED. essentials.politicians holds `Michael Davis`
-- (63f9e8ec-4dfb-4a30-85f2-36b7c1ab7997), a MISSOURI General Assembly member seeded by CC_0177.
-- Noblesville's councillor is `Mike Davis`. Different person, different state, and a different
-- (first_name, last_name) pair, so the guard would not have flagged it either way — recorded here
-- because "a full-name match is not an identity" cuts both ways, and the next person to read this
-- should not have to re-derive that these are two people.
--
-- ── THE CITY CALLS IT THE COMMON COUNCIL ───────────────────────────────────────────────────────
-- Not "City Council". The chamber and the office titles use the city's own word. The census class
-- was right this time; its WEB ADDRESS was not — cityofnoblesville.org does not resolve at all, and
-- the live site is noblesville.in.gov. Across two places both halves of that census row have now
-- been wrong once each.
--
-- Elected: Mayor, nine councillors (six districts + three at-large), City Clerk, City Judge.
-- NOT seeded: the Council President and Vice President (internal offices of the body — Mike Davis
-- and Aaron Smith on 2026-12-02), and appointed department heads.
--
-- ── TERM DATES: THE SEAT, NOT THE PERSON ───────────────────────────────────────────────────────
-- 🔴 All twelve dated. The council page gives only the current term — "began January 1, 2024 and
-- will end December 31, 2027" for all nine — and that is exactly the trap: four of the twelve
-- started before it.
--
--   2016-01-01 (2)  Lees (Clerk), Wiles (District 6)
--   2016-12-07 (1)  Cook (Judge) — see below
--   2020-01-01 (4)  Jensen (Mayor), Davis (D1), Smith (D3), Peterson (At Large)
--   2024-01-01 (5)  Thurston (D2), Boice (D4), Johnson (D5), Elliott (At Large), Schwartz (At Large)
--
-- 🔴🔴 TWO OF THE 2024 ROWS ARE LONG-SERVING MEMBERS WHO CHANGED SEATS, AND THAT IS THE FINDING OF
-- THIS PLACE. Mark Boice was elected AT-LARGE in 2015 and 2019 and won DISTRICT 4 in 2023. Pete
-- Schwartz held DISTRICT 2 from 2020 and won an AT-LARGE seat in 2023. Both have served this
-- council without a break since well before 2024 — and both begin THIS seat on 2024-01-01, because
-- `office_terms.term_start` belongs to the OFFICE ROW and not to the person. Taking "first elected
-- 2016" off a biography and writing it here would have been wrong for both, would have put each of
-- them in a seat somebody else demonstrably held, and nothing would have errored.
--
-- 🔴 THE JUDGE IS AN APPOINTMENT, AND THE DATE IS THE OATH. S. Matthew Cook was appointed by
-- Governor Mike Pence mid-term and the city publishes the date he took the oath: 2016-12-07. That
-- is when he began holding the seat, so it is written at day precision rather than rounded to a
-- January 1 — "Ballotpedia's *Assumed office*, not *Appointed*" wearing a different hat. His
-- predecessor Greg Caldwell won the seat in 2015. Cook then won it in his own right in 2019 and 2023.
--
-- ⚠ THE 2019 AT-LARGE RESULT WAS READ, NOT ASSUMED. Three Republicans and one Democrat stood for
-- three seats in a Republican city, which makes the outcome easy to guess and guessing it is still
-- not a measurement. From the TOTAL row: Peterson 3,498 · Boice 3,409 · Ayer 3,336 · Gilliam 2,027.
-- That margin is what makes Peterson's 2020 start and Boice's at-large service defensible.
--
-- No successor rows: Indiana municipal elections are odd-year (IC 3-10-6-5) and the next is
-- November 2027.
--
-- ── PARTY ──────────────────────────────────────────────────────────────────────────────────────
-- Not recorded. A null party is finished work; no one-party primary makes it load-bearing here.
--
-- ── GEOMETRY ───────────────────────────────────────────────────────────────────────────────────
-- Six X0091 boundaries loaded first by scripts/load-indiana-city-council-boundaries.ts
-- --config=data/in-municipal-deep-dive/council-maps.json --only noblesville-in. Its config carries
-- the vintage argument and the annexation measurement behind this city's own GATE 4 bound.
-- ⚠ Noblesville numbers its districts plainly on BOTH sides — the county layer says "Noblesville 4"
-- and the city says "District 4" — so the number-to-seat mapping is an identity. Fishers needed a
-- centroid check because its city labels are compass points; this one has nothing to translate, and
-- the config says so explicitly rather than leaving the absent check looking like a skipped step.
-- 🔴 This migration writes no boundary rows, so it owes no geo-overlap warm-up; the loader did it.
--
-- Idempotent throughout. Post-verify counts och.politician_id, never count(*), asserts the
-- discriminating field rather than cardinality, and gates drift on the delta this file creates.

BEGIN;

-- ─── Pre-flight ──────────────────────────────────────────────────────────────

DO $$
DECLARE v int;
BEGIN
  SELECT count(*) INTO v FROM essentials.geofence_boundaries
   WHERE mtfcc = 'X0091' AND geo_id LIKE 'noblesville-in-council-district-%';
  IF v <> 6 THEN
    RAISE EXCEPTION 'CC_0579 pre-flight: X0091 holds % Noblesville council boundaries, expected 6. Run the loader with --only noblesville-in --commit first.', v;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM essentials.geofence_boundaries WHERE geo_id = '1854180' AND mtfcc = 'G4110') THEN
    RAISE EXCEPTION 'CC_0579 pre-flight: TIGER place 1854180/G4110 is missing';
  END IF;
  IF EXISTS (SELECT 1 FROM essentials.governments g
              WHERE g.geo_id = '1854180' AND g.name <> 'City of Noblesville, Indiana, US') THEN
    RAISE EXCEPTION 'CC_0579 pre-flight: place 1854180 already carries a government under a different name';
  END IF;
  SELECT count(*) INTO v FROM essentials.politicians WHERE external_id BETWEEN -18579012 AND -18579001;
  IF v NOT IN (0, 12) THEN
    RAISE EXCEPTION 'CC_0579 pre-flight: external_id band holds % rows, expected 0 (or 12 on a re-run)', v;
  END IF;
END $$;

-- ─── 1. Government ───────────────────────────────────────────────────────────

INSERT INTO essentials.governments (name, type, state, city, geo_id, mtfcc)
SELECT 'City of Noblesville, Indiana, US', 'City', 'IN', 'Noblesville', '1854180', 'G4110'
WHERE NOT EXISTS (SELECT 1 FROM essentials.governments g WHERE g.name = 'City of Noblesville, Indiana, US');

-- ─── 2. Chambers ─────────────────────────────────────────────────────────────

INSERT INTO essentials.chambers (government_id, name, name_formal, official_count)
SELECT g.id, v.name, v.name, v.n
FROM (VALUES
  ('Noblesville Common Council', 9),
  ('Office of the Mayor', 1),
  ('Office of the City Clerk', 1),
  ('Noblesville City Court', 1)
) AS v(name, n)
JOIN essentials.governments g ON g.name = 'City of Noblesville, Indiana, US'
WHERE NOT EXISTS (SELECT 1 FROM essentials.chambers c WHERE c.government_id = g.id AND c.name = v.name);

-- ─── 3. Districts ────────────────────────────────────────────────────────────
-- ⚠ districts.state is lowercase 'in' on LOCAL districts. Always lower(d.state).

INSERT INTO essentials.districts (geo_id, label, district_type, state, mtfcc)
SELECT v.geo_id, v.label, 'LOCAL', 'in', v.mtfcc
FROM (VALUES
  ('noblesville-in-council-district-1', 'Noblesville Common Council District 1', 'X0091'),
  ('noblesville-in-council-district-2', 'Noblesville Common Council District 2', 'X0091'),
  ('noblesville-in-council-district-3', 'Noblesville Common Council District 3', 'X0091'),
  ('noblesville-in-council-district-4', 'Noblesville Common Council District 4', 'X0091'),
  ('noblesville-in-council-district-5', 'Noblesville Common Council District 5', 'X0091'),
  ('noblesville-in-council-district-6', 'Noblesville Common Council District 6', 'X0091'),
  ('1854180',                           'Noblesville Citywide',                   'G4110')
) AS v(geo_id, label, mtfcc)
WHERE NOT EXISTS (
  SELECT 1 FROM essentials.districts d WHERE d.geo_id = v.geo_id AND d.district_type = 'LOCAL'
);

-- ─── 4. Offices ──────────────────────────────────────────────────────────────

CREATE TEMP TABLE n_off(geo_id text, chamber text, title text, description text) ON COMMIT DROP;
INSERT INTO n_off VALUES
  ('1854180', 'Office of the Mayor', 'Mayor',
   'The city executive, elected citywide to a four-year term under IC 3-10-6. The Mayor appoints the city''s officers and department heads, may veto an ordinance of the Common Council, and presents the city''s budget to it.'),

  ('1854180', 'Office of the City Clerk', 'City Clerk',
   'Elected citywide to a four-year term under IC 3-10-6. In the city''s own words the Clerk "keeps the city seal, prepares agendas, takes minutes, and keeps all non-financial records for the Common Council, all Council committees, the Board of Public Works and Safety, and various boards and commissions", handles public advertisement of meetings and legal notices, manages ordinances, resolutions, contracts and Riverside Cemetery records, and serves as the statutory Clerk of the Noblesville City Court.'),

  ('1854180', 'Noblesville City Court', 'Judge of the Noblesville City Court',
   'Elected citywide to a four-year term. The City Court is the judicial branch of city government and a court of limited jurisdiction, handling city ordinance violations and state infraction violations. A mid-term vacancy is filled by gubernatorial appointment, which is how the present judge first took the seat.'),

  ('noblesville-in-council-district-1', 'Noblesville Common Council', 'Council Member, District 1', NULL),
  ('noblesville-in-council-district-2', 'Noblesville Common Council', 'Council Member, District 2', NULL),
  ('noblesville-in-council-district-3', 'Noblesville Common Council', 'Council Member, District 3', NULL),
  ('noblesville-in-council-district-4', 'Noblesville Common Council', 'Council Member, District 4', NULL),
  ('noblesville-in-council-district-5', 'Noblesville Common Council', 'Council Member, District 5', NULL),
  ('noblesville-in-council-district-6', 'Noblesville Common Council', 'Council Member, District 6', NULL),

  -- 🔴 The three at-large seats are elected in one citywide race in which the top three win, so all
  -- three offices carry the identical title. The ordinal is INTERNAL, exists only so a person can be
  -- attached deterministically, and is not a ballot designation.
  ('1854180', 'Noblesville Common Council', 'Council Member, At Large',
   'Internal ordinal 1 of 3. Noblesville does not number its at-large seats; not a ballot designation.'),
  ('1854180', 'Noblesville Common Council', 'Council Member, At Large',
   'Internal ordinal 2 of 3. Noblesville does not number its at-large seats; not a ballot designation.'),
  ('1854180', 'Noblesville Common Council', 'Council Member, At Large',
   'Internal ordinal 3 of 3. Noblesville does not number its at-large seats; not a ballot designation.');

INSERT INTO essentials.offices
  (chamber_id, district_id, title, description, representing_state, representing_city, seats,
   is_vacant, is_appointed_position, partisan_type, voting_powers)
SELECT c.id, d.id, n.title, n.description, 'IN', 'Noblesville', 1, false, false, 'partisan', 'full'
FROM n_off n
JOIN essentials.governments g ON g.name = 'City of Noblesville, Indiana, US'
JOIN essentials.chambers  c ON c.government_id = g.id AND c.name = n.chamber
JOIN essentials.districts d ON d.geo_id = n.geo_id AND d.district_type = 'LOCAL' AND lower(d.state) = 'in'
WHERE NOT EXISTS (
  SELECT 1 FROM essentials.offices o
   WHERE o.chamber_id = c.id AND o.district_id = d.id AND o.title = n.title
     AND o.description IS NOT DISTINCT FROM n.description
);

-- ─── 5. People ───────────────────────────────────────────────────────────────

INSERT INTO essentials.politicians
  (external_id, full_name, first_name, last_name, alternate_names, source, is_active)
SELECT n.external_id, n.full_name, n.first_name, n.last_name, n.alternate_names::text[], n.source, true
FROM (VALUES
  (-18579001, 'Chris Jensen',     'Chris',   'Jensen',   '{"Christopher Jensen"}',
   'CC_0579 Indiana municipal deep dive: https://www.noblesville.in.gov/27/Mayors-Office, read 2026-12-02'),
  (-18579002, 'Evelyn Lees',      'Evelyn',  'Lees',     '{"Evelyn L. Lees"}',
   'CC_0579 Indiana municipal deep dive: https://www.noblesville.in.gov/177/Clerk, read 2026-12-02'),
  (-18579003, 'S. Matthew Cook',  'Matthew', 'Cook',     '{"Matt Cook","Matthew Cook"}',
   'CC_0579 Indiana municipal deep dive: https://www.noblesville.in.gov/161/City-Court, read 2026-12-02'),
  (-18579004, 'Mike Davis',       'Mike',    'Davis',    '{}',
   'CC_0579 Indiana municipal deep dive: https://www.noblesville.in.gov/185/Common-Council, read 2026-12-02'),
  (-18579005, 'Todd Thurston',    'Todd',    'Thurston', '{}',
   'CC_0579 Indiana municipal deep dive: https://www.noblesville.in.gov/185/Common-Council, read 2026-12-02'),
  (-18579006, 'Aaron Smith',      'Aaron',   'Smith',    '{}',
   'CC_0579 Indiana municipal deep dive: https://www.noblesville.in.gov/185/Common-Council, read 2026-12-02'),
  (-18579007, 'Mark Boice',       'Mark',    'Boice',    '{"Mark W. Boice","Mark W Boice"}',
   'CC_0579 Indiana municipal deep dive: https://www.noblesville.in.gov/185/Common-Council, read 2026-12-02'),
  (-18579008, 'David Johnson',    'David',   'Johnson',  '{"Dave Johnson"}',
   'CC_0579 Indiana municipal deep dive: https://www.noblesville.in.gov/185/Common-Council, read 2026-12-02'),
  (-18579009, 'Megan Wiles',      'Megan',   'Wiles',    '{"Megan G. Wiles"}',
   'CC_0579 Indiana municipal deep dive: https://www.noblesville.in.gov/185/Common-Council, read 2026-12-02'),
  (-18579010, 'Darren Peterson',  'Darren',  'Peterson', '{}',
   'CC_0579 Indiana municipal deep dive: https://www.noblesville.in.gov/185/Common-Council, read 2026-12-02'),
  (-18579011, 'Evan Elliott',     'Evan',    'Elliott',  '{}',
   'CC_0579 Indiana municipal deep dive: https://www.noblesville.in.gov/185/Common-Council, read 2026-12-02'),
  (-18579012, 'Pete Schwartz',    'Pete',    'Schwartz', '{}',
   'CC_0579 Indiana municipal deep dive: https://www.noblesville.in.gov/185/Common-Council, read 2026-12-02')
) AS n(external_id, full_name, first_name, last_name, alternate_names, source)
WHERE NOT EXISTS (SELECT 1 FROM essentials.politicians p WHERE p.external_id = n.external_id);

-- ─── 6. The seating plan ─────────────────────────────────────────────────────

CREATE TEMP TABLE n_plan(
  ext bigint, geo_id text, title text, ordinal int, of_n int, term_start date, chain text
) ON COMMIT DROP;
INSERT INTO n_plan VALUES
  (-18579001, '1854180', 'Mayor', NULL, NULL, DATE '2020-01-01',
   'won 2019 and 2023; held Common Council District 2 2016-2019, a different seat, not counted'),
  (-18579002, '1854180', 'City Clerk', NULL, NULL, DATE '2016-01-01',
   'won 2015, 2019 and 2023; the city states she began her first term in 2016'),
  (-18579003, '1854180', 'Judge of the Noblesville City Court', NULL, NULL, DATE '2016-12-07',
   'APPOINTED by Governor Mike Pence and took the oath 2016-12-07, mid-term, succeeding Greg Caldwell; then elected 2019 and 2023'),
  (-18579004, 'noblesville-in-council-district-1', 'Council Member, District 1', NULL, NULL, DATE '2020-01-01',
   'won 2019 and 2023; Roy Johnson held the seat from 2016'),
  (-18579005, 'noblesville-in-council-district-2', 'Council Member, District 2', NULL, NULL, DATE '2024-01-01',
   'first won 2023; Pete Schwartz held District 2 from 2020 and Christopher Jensen from 2016'),
  (-18579006, 'noblesville-in-council-district-3', 'Council Member, District 3', NULL, NULL, DATE '2020-01-01',
   'won 2019 and 2023; Rick Taylor held the seat from 2016'),
  (-18579007, 'noblesville-in-council-district-4', 'Council Member, District 4', NULL, NULL, DATE '2024-01-01',
   'won District 4 in 2023 after serving AT-LARGE since 2016 (3,409 in 2019, second of three) - continuous on the council, new in THIS seat; Wil Hampton held District 4 2016-2023'),
  (-18579008, 'noblesville-in-council-district-5', 'Council Member, District 5', NULL, NULL, DATE '2024-01-01',
   'first won 2023; Gregory P. O''Connor held the seat from 2016'),
  (-18579009, 'noblesville-in-council-district-6', 'Council Member, District 6', NULL, NULL, DATE '2016-01-01',
   'won 2015, 2019 and 2023 - the longest unbroken tenure in a single seat on this council'),
  (-18579010, '1854180', 'Council Member, At Large', 1, 3, DATE '2020-01-01',
   'won at-large 2019 (3,498, first of four for three seats) and 2023 (3,768, first)'),
  (-18579011, '1854180', 'Council Member, At Large', 2, 3, DATE '2024-01-01',
   'first won 2023 (3,518, second of four for three seats); Brian K. Ayer held the third at-large seat 2016-2023'),
  (-18579012, '1854180', 'Council Member, At Large', 3, 3, DATE '2024-01-01',
   'won AT-LARGE in 2023 (3,172) after holding DISTRICT 2 since 2020 - continuous on the council, new in THIS seat');

CREATE TEMP TABLE n_seat ON COMMIT DROP AS
SELECT o.id AS office_id, p.id AS politician_id, t.term_start, t.chain, t.title
  FROM n_plan t
  JOIN essentials.governments g ON g.name = 'City of Noblesville, Indiana, US'
  JOIN essentials.chambers  c ON c.government_id = g.id
  JOIN essentials.offices   o ON o.chamber_id = c.id AND o.title = t.title
   AND (t.ordinal IS NULL OR o.description LIKE 'Internal ordinal ' || t.ordinal || ' of ' || t.of_n || '.%')
  JOIN essentials.districts d ON d.id = o.district_id AND d.geo_id = t.geo_id
   AND d.district_type = 'LOCAL' AND lower(d.state) = 'in'
  JOIN essentials.politicians p ON p.external_id = t.ext;

DO $$
DECLARE v int;
BEGIN
  SELECT count(*) INTO v FROM n_seat;
  IF v <> 12 THEN RAISE EXCEPTION 'CC_0579: the seating plan resolved % of 12 rows', v; END IF;
  SELECT count(DISTINCT office_id) INTO v FROM n_seat;
  IF v <> 12 THEN RAISE EXCEPTION 'CC_0579: plan resolved to % distinct offices, not 12 — a loose at-large match', v; END IF;
  SELECT count(DISTINCT politician_id) INTO v FROM n_seat;
  IF v <> 12 THEN RAISE EXCEPTION 'CC_0579: plan resolved to % distinct people, not 12', v; END IF;
END $$;

-- ─── 7. Incumbency guard, block A ────────────────────────────────────────────
-- @incumbency-decision: gated — this writes 12 dated office_terms rows, so it restates who held
-- each seat on every election day those terms now cover.
--
-- Every office here is brand new and carries no race, which would justify `no-effect`. It is gated
-- anyway: the scope is the PERSON, and the template is explicit that "there are probably no recent
-- races" is not a disposition. The gate answers it in numbers at apply time for one paste.
--
-- ⚠ The expression and the three WHERE clauses are character-identical to
-- backend/scripts/reconcile-incumbency.mjs (computeIncumbencyDrift).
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
   AND rc.politician_id IN (SELECT politician_id FROM n_seat);

-- ─── 8. Seat everyone ────────────────────────────────────────────────────────
-- 🔴 seat_officeholder does NOT clear is_vacant. Nothing to clear: section 4 creates every office
-- with is_vacant = false, and the post-verify asserts no office is both held and flagged.
SELECT essentials.seat_officeholder(
         s.office_id, s.politician_id, s.term_start,
         'CC_0579 Indiana municipal deep dive: ' || s.title || ' — ' || s.chain
           || '. Roster read 2026-12-02 at noblesville.in.gov; tenure traced through Hamilton County certified results for 2023, 2019 and 2015.',
         'elected', 'day')
FROM n_seat s;

-- ─── 9. Incumbency guard, block B ────────────────────────────────────────────
DO $$
DECLARE v_planned int; v_scoped int; v_people int; v_created int; v_repaired int; v_detail text;
BEGIN
  SELECT count(*) INTO v_planned FROM n_seat;
  SELECT count(DISTINCT politician_id), count(*) INTO v_people, v_scoped FROM incumbency_before;
  IF v_planned = 0 THEN
    RAISE EXCEPTION 'incumbency guard: the plan table is EMPTY, so this gate asserted nothing.';
  END IF;
  RAISE NOTICE 'incumbency guard: % person/people planned, % with a race row in the last year (% row(s))',
    v_planned, v_people, v_scoped;

  WITH after_state AS (
    SELECT rc.id AS race_candidate_id, rc.is_incumbent AS stored,
           EXISTS (SELECT 1 FROM essentials.office_terms t
                     JOIN essentials.offices o2 ON o2.id = t.office_id
                    WHERE t.politician_id = rc.politician_id
                      AND (t.office_id = r.office_id
                           OR (r.seats > 1 AND ro.chamber_id IS NOT NULL AND o2.chamber_id = ro.chamber_id))
                      AND (t.term_start IS NULL OR t.term_start <= e.election_date)
                      AND (t.term_end   IS NULL OR t.term_end   >= e.election_date)
                  ) AS expected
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
      FROM incumbency_before b JOIN after_state a USING (race_candidate_id)
  )
  SELECT count(*) FILTER (WHERE NOT c.drifted_before AND c.drifted_after),
         count(*) FILTER (WHERE c.drifted_before AND NOT c.drifted_after),
         string_agg(format('    %s — race_candidate %s says is_incumbent=%s, office_terms now say %s',
                  coalesce(p.full_name, '(unnamed)'), c.race_candidate_id, c.stored, c.expected),
           E'\n' ORDER BY coalesce(p.full_name, ''))
           FILTER (WHERE NOT c.drifted_before AND c.drifted_after)
    INTO v_created, v_repaired, v_detail
    FROM cmp c LEFT JOIN essentials.politicians p ON p.id = c.politician_id;

  IF v_repaired > 0 THEN
    RAISE NOTICE 'incumbency guard: % race row(s) that drifted BEFORE this migration now agree with office_terms', v_repaired;
  END IF;
  IF v_created > 0 THEN
    RAISE EXCEPTION E'incumbency guard: % race row(s) agreed with essentials.office_terms before this migration and contradict it now.\n%',
      v_created, coalesce(v_detail, '    (no detail)');
  END IF;
END $$;

-- ─── 10. Post-verify ─────────────────────────────────────────────────────────

DO $$
DECLARE
  v_cham int; v_dist int; v_off int; v_seat int; v_vac int;
  v_dead int; v_held_vac int; v_dupe int; v_undated int; v_ended int; v_nogeo int; v_drift int;
BEGIN
  SELECT count(*) INTO v_cham FROM essentials.chambers c
    JOIN essentials.governments g ON g.id = c.government_id
   WHERE g.name = 'City of Noblesville, Indiana, US';
  IF v_cham <> 4 THEN RAISE EXCEPTION 'CC_0579: % chambers, expected 4', v_cham; END IF;

  SELECT count(*) INTO v_dist FROM essentials.districts
   WHERE district_type = 'LOCAL' AND lower(state) = 'in'
     AND (geo_id LIKE 'noblesville-in-council-district-%' OR geo_id = '1854180');
  IF v_dist <> 7 THEN RAISE EXCEPTION 'CC_0579: % Noblesville districts, expected 7', v_dist; END IF;

  -- 🔴 count(och.politician_id), NEVER count(*): the view LEFT JOINs from offices.
  SELECT count(o.id), count(och.politician_id),
         count(*) FILTER (WHERE o.is_vacant),
         count(*) FILTER (WHERE och.politician_id IS NULL AND NOT coalesce(o.is_vacant, false)),
         count(*) FILTER (WHERE och.politician_id IS NOT NULL AND o.is_vacant)
    INTO v_off, v_seat, v_vac, v_dead, v_held_vac
    FROM essentials.offices o
    JOIN essentials.chambers c    ON c.id = o.chamber_id
    JOIN essentials.governments g ON g.id = c.government_id
    LEFT JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE g.name = 'City of Noblesville, Indiana, US';
  IF v_off <> 12 OR v_seat <> 12 OR v_vac <> 0 OR v_dead <> 0 OR v_held_vac <> 0 THEN
    RAISE EXCEPTION 'CC_0579: offices %/12, seated %/12, flagged %/0, unseated-unflagged %/0, seated-and-flagged %/0',
      v_off, v_seat, v_vac, v_dead, v_held_vac;
  END IF;

  SELECT count(*) INTO v_dupe FROM (
    SELECT och.politician_id FROM essentials.offices o
      JOIN essentials.chambers c    ON c.id = o.chamber_id
      JOIN essentials.governments g ON g.id = c.government_id
      JOIN essentials.office_current_holder och ON och.office_id = o.id
     WHERE g.name = 'City of Noblesville, Indiana, US'
     GROUP BY och.politician_id HAVING count(*) > 1) s;
  IF v_dupe <> 0 THEN RAISE EXCEPTION 'CC_0579: % people hold more than one Noblesville seat', v_dupe; END IF;

  -- 🔴 THE DISCRIMINATING FIELD, not the cardinality. These two assertions are the ones that can see
  -- a seat swap, and they are aimed at the two members who CHANGED SEATS — the rows most likely to
  -- be put back where they used to sit. Boice must be in District 4 (he was at-large until 2024) and
  -- Schwartz must be at-large (he was District 2 until 2024).
  IF NOT EXISTS (
    SELECT 1 FROM essentials.offices o
      JOIN essentials.chambers c    ON c.id = o.chamber_id
      JOIN essentials.governments g ON g.id = c.government_id
      JOIN essentials.districts d   ON d.id = o.district_id
      JOIN essentials.office_current_holder och ON och.office_id = o.id
      JOIN essentials.politicians p ON p.id = och.politician_id
     WHERE g.name = 'City of Noblesville, Indiana, US'
       AND d.geo_id = 'noblesville-in-council-district-4' AND p.full_name = 'Mark Boice') THEN
    RAISE EXCEPTION 'CC_0579: District 4 is not held by Mark Boice — he moved from at-large in 2023';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM essentials.offices o
      JOIN essentials.chambers c    ON c.id = o.chamber_id
      JOIN essentials.governments g ON g.id = c.government_id
      JOIN essentials.districts d   ON d.id = o.district_id
      JOIN essentials.office_current_holder och ON och.office_id = o.id
      JOIN essentials.politicians p ON p.id = och.politician_id
     WHERE g.name = 'City of Noblesville, Indiana, US'
       AND d.geo_id = '1854180' AND o.title = 'Council Member, At Large'
       AND p.full_name = 'Pete Schwartz') THEN
    RAISE EXCEPTION 'CC_0579: no at-large seat is held by Pete Schwartz — he moved from District 2 in 2023';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM essentials.office_terms t
      JOIN essentials.politicians p ON p.id = t.politician_id
     WHERE p.full_name = 'S. Matthew Cook' AND t.term_start = DATE '2016-12-07') THEN
    RAISE EXCEPTION 'CC_0579: the judge is not seated at his oath date 2016-12-07';
  END IF;

  SELECT count(*) FILTER (WHERE ot.term_start IS NULL),
         count(*) FILTER (WHERE ot.term_end IS NOT NULL)
    INTO v_undated, v_ended
    FROM essentials.office_terms ot
    JOIN essentials.offices o     ON o.id = ot.office_id
    JOIN essentials.chambers c    ON c.id = o.chamber_id
    JOIN essentials.governments g ON g.id = c.government_id
   WHERE g.name = 'City of Noblesville, Indiana, US';
  IF v_undated <> 0 OR v_ended <> 0 THEN
    RAISE EXCEPTION 'CC_0579: % undated term(s) (want 0 — ruling 1), % closed term(s)', v_undated, v_ended;
  END IF;

  SELECT count(*) INTO v_nogeo
    FROM essentials.offices o
    JOIN essentials.chambers c    ON c.id = o.chamber_id
    JOIN essentials.governments g ON g.id = c.government_id
    JOIN essentials.districts d   ON d.id = o.district_id
   WHERE g.name = 'City of Noblesville, Indiana, US'
     AND NOT EXISTS (SELECT 1 FROM essentials.geofence_boundaries b
                      WHERE b.geo_id = d.geo_id AND b.mtfcc = d.mtfcc);
  IF v_nogeo <> 0 THEN RAISE EXCEPTION 'CC_0579: % office(s) sit on a district with no polygon', v_nogeo; END IF;

  -- 🔴 Drift gated on the DELTA this file creates. The 238 baseline is not read and never raised.
  SELECT count(*) INTO v_drift
    FROM essentials.offices_missing_terms m
    JOIN essentials.offices o     ON o.id = m.office_id
    JOIN essentials.chambers c    ON c.id = o.chamber_id
    JOIN essentials.governments g ON g.id = c.government_id
   WHERE g.name = 'City of Noblesville, Indiana, US' AND NOT o.is_vacant;
  IF v_drift <> 0 THEN
    RAISE EXCEPTION 'CC_0579: % unflagged Noblesville office(s) with no term row — new drift', v_drift;
  END IF;

  RAISE NOTICE 'CC_0579 OK: Noblesville seeded — % chambers, % districts, % offices, % seated, 0 undated, 0 new drift',
    v_cham, v_dist, v_off, v_seat;
END $$;

COMMIT;
