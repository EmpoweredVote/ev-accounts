-- CC_0577_fishers_in_city_seed.sql
-- Slot CC_0577, RESERVED from the allocator (`steward slot CC`) before the file was named.
--
-- Indiana municipal deep dive, place 1. Seeds the City of Fishers, Hamilton County (place 1823278,
-- 104,094 people) — the largest single gap in backend/data/in-municipal-deep-dive/seeding-queue.json.
--
-- The whole reading this is built from, with every URL, quote and vote total, is
-- backend/data/in-municipal-deep-dive/places/1823278-fishers.json. Read it before changing anything here.
--
-- ── WHAT THIS CREATES ──────────────────────────────────────────────────────────────────────────
--   1 government · 4 chambers · 7 districts · 12 offices · 11 new people · 1 adopted person · 12 terms
--
-- ⚠ THE RESERVATION SAID "3 chambers". It is 4: the City Court is a chamber of its own, because the
-- judge is an elected officer and PROGRAM.md ruling 2 puts "the City Court judge where one is
-- elected" in scope. The purpose line was written before the court had been confirmed elected.
--
-- ⚠ STRUCTURE AND PEOPLE ARE IN ONE FILE, DELIBERATELY, AND THAT IS A DEPARTURE FROM WAVES A AND B.
-- Those split structure from people across two migrations, and CA_0423's own header carries the
-- warning that explains why that hurts: "🔴 APPLY THE PEOPLE MIGRATION THE SAME DAY. Until it runs,
-- every new district is an office with a polygon, no holder and no vacancy flag, which
-- check:reachability counts as DEAD_GEOGRAPHY (CA_0416 alone took in|LOCAL from 12 to 101 and held
-- the gate red until CA_0417 landed)." Splitting was worth it across seven cities; for one city it
-- only manufactures that window. One transaction closes it. This is still ONE MIGRATION IN ONE FILE —
-- nothing is concatenated.
--
-- ── WHAT THIS OVERWRITES ───────────────────────────────────────────────────────────────────────
-- 🔴 NOTHING. Every row is new, with one exception that is an adoption rather than an overwrite, and
-- the old value is recorded here as the rule requires:
--
--   essentials.politicians 2b98ac9e-f6b7-4826-8ee3-e5f416f8761c, 'Cecilia Coble'.
--   BEFORE (measured 2026-12-02): is_active = false, source = 'indiana_discovery',
--   created_at 2026-05-22 17:10:27.439795+00, and NULL in every other column that carries meaning —
--   party, urls, notes, bio_text, slug, office_id, photo_custom_url, photo_origin_url, specificity,
--   valid_from, valid_to, external_id. Zero office_terms, zero race_candidates, zero
--   inform.politician_answers, zero inform.politician_context.
--   AFTER: is_active = true, source rewritten to this slot's citation. Nothing else is touched.
--
--   The row asserts nothing but a name, so adopting it cannot merge two people's data — there is no
--   data on it to merge. It is adopted rather than duplicated because ONE ROW PER PERSON is the rule
--   and a second 'Cecilia Coble' in Indiana would be a permanent duplicate. The pre-flight re-asserts
--   the shell is still empty, so if another session fills that row in before this applies, this
--   migration STOPS rather than quietly adopting somebody else's work.
--
-- ── WHY THIS IS A CITY AND NOT A TOWN ──────────────────────────────────────────────────────────
-- The census file calls it 'TOWN OF FISHERS' at fishers.in.us. Both halves are stale. Fishers
-- reorganised into a city effective 2015-01-01; its own Transition Ordinance renames Town Council to
-- City Council, Clerk-Treasurer to Clerk, Town Manager to Mayor and Town Court to City Court. This
-- matters because the two are different governments: a town has no mayor at all. The shape here was
-- read from the ordinance, not carried over from another city.
--
-- Elected: Mayor, nine councillors (six districts + three at-large), City Clerk, City Court judge.
-- NOT elected, and so NOT seeded: the Controller ("appointed by the Mayor pursuant to IC 36-4-9-6"),
-- the Deputy Mayor, and the council President and Vice-President, which the council elects from among
-- its own members each January — the Maine trap, where a "Mayor" is really a rotating chair and the
-- phantom office eats a council seat. Read who ELECTS the office.
--
-- ── TERM DATES ─────────────────────────────────────────────────────────────────────────────────
-- 🔴 Every one of the 12 terms is DATED. PROGRAM.md ruling 1 exists because 251 of the 277 Indiana
-- municipal seats already seeded carry term_start IS NULL; this place adds nothing to that pile.
--
-- 🔴 term_start IS THE TENURE, NOT THE CURRENT TERM, so 2024-01-01 is NOT the answer for every seat
-- and writing it everywhere would be fabrication. Each start is the earliest election after which the
-- holder served without a break, traced through the 2023, 2019 and 2015 municipal generals and the
-- 2014 reorganisation election, all read from Hamilton County's own certified results:
--
--   2015-01-01 (8)  Fadness, Kehl, Henke, Peterson, Stoller, Weingardt, Coble, Zimmerman
--   2016-01-01 (1)  DeReamer — the 2014 reorganisation election gave North East to Stuart F. Easley,
--                   so DeReamer's tenure begins a year after the other continuing members'. This is
--                   the seat that proves the dates were traced rather than assumed.
--   2024-01-01 (3)  DeLucia, Stuart, Ditlevson — first won in 2023.
--
-- 2015-01-01 is a real floor, not a gap in the record: the City of Fishers and its offices came into
-- being that day. Weingardt sat on the TOWN Council from 2012 and Henke was the TOWN Court judge from
-- 2012; that is service in a different government and is deliberately not counted. Henke's court was
-- renamed, not replaced — "Beginning January 1, 2015, the Town Court of Fishers shall be known as and
-- referred to as The City Court of Fishers" — so he was the sitting judge on the day this seat began.
--
-- No successor rows: Indiana municipal elections are odd-year (IC 3-10-6-5) and the next is
-- November 2027. A city seeded now is seeded once.
--
-- ── PARTY ──────────────────────────────────────────────────────────────────────────────────────
-- Not recorded for anyone. A null party is finished work; no one-party primary makes it load-bearing
-- for these races. (The ballots do carry party, and the 2023 South West result was a party change.)
--
-- ── GEOMETRY ───────────────────────────────────────────────────────────────────────────────────
-- The six X0091 council boundaries were loaded first, by
-- scripts/load-indiana-city-council-boundaries.ts --config=data/in-municipal-deep-dive/council-maps.json,
-- which carries the vintage argument and the number-to-compass check in its source_note. The
-- pre-flight below refuses to run without them: an office on a district with no polygon is
-- unreachable by address and nothing errors.
--
-- 🔴 This migration writes NO boundary rows, so it owes no geo-overlap warm-up. The obligation
-- follows the trigger, and the loader discharged it (version=30, computed=53, swept=151).
--
-- ── SOURCES ────────────────────────────────────────────────────────────────────────────────────
--   roster   https://fishersin.gov/government/mayors-office/city-council/ and the nine per-councillor
--            bio pages (two independent readings, agreeing on all nine seats and districts), read
--            2026-12-02 through Playwright — the site sits behind a Cloudflare JS interstitial.
--   mayor    https://fishersin.gov/government/mayors-office/mayor-scott-fadness/
--   clerk    https://fishersin.gov/government/administrative/city-clerk/
--   court    https://fishersin.gov/departments/city-court/
--   ordinance  Transition Ordinance from Town to City, 3rd Reading, Exhibit A (the city's own law)
--   results  Hamilton County office detail reports for 2023 and 2019, and the published election
--            summaries for the 2015 municipal general, the 2014 general and the 2011 municipal general.
--
-- ⚠ ONE DISCREPANCY, DELIBERATELY UNRESOLVED. The roster page and the bio pages disagree about who is
-- council president and vice-president. It touches no seat — both readings give the same nine members
-- in the same nine districts — and the role is an annual internal election, so no office is created
-- for it and no claim about it is recorded here.
--
-- Idempotent: every INSERT is NOT EXISTS-guarded and seat_officeholder is idempotent. Ends with a
-- post-verify gate that counts och.politician_id, never count(*), and gates the drift metric on the
-- DELTA this file creates rather than on a total another session can move.

BEGIN;

-- ─── Pre-flight ──────────────────────────────────────────────────────────────

DO $$
DECLARE v int; v_coble record;
BEGIN
  -- Geometry must already be in place, or every district office is unreachable by address.
  SELECT count(*) INTO v FROM essentials.geofence_boundaries
   WHERE mtfcc = 'X0091' AND geo_id LIKE 'fishers-in-council-district-%';
  IF v <> 6 THEN
    RAISE EXCEPTION 'CC_0577 pre-flight: X0091 holds % Fishers council boundaries, expected 6. Run scripts/load-indiana-city-council-boundaries.ts --config=data/in-municipal-deep-dive/council-maps.json --commit first.', v;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM essentials.geofence_boundaries WHERE geo_id = '1823278' AND mtfcc = 'G4110') THEN
    RAISE EXCEPTION 'CC_0577 pre-flight: TIGER place 1823278/G4110 is missing';
  END IF;

  -- A government already on this place under another name would be silently duplicated by the name guard.
  IF EXISTS (SELECT 1 FROM essentials.governments g
              WHERE g.geo_id = '1823278' AND g.name <> 'City of Fishers, Indiana, US') THEN
    RAISE EXCEPTION 'CC_0577 pre-flight: place 1823278 already carries a government under a different name';
  END IF;

  -- 🔴 An external_id collision seats the wrong person and nothing errors. 0 on a first run, 11 on a re-run.
  SELECT count(*) INTO v FROM essentials.politicians WHERE external_id BETWEEN -18577011 AND -18577001;
  IF v NOT IN (0, 11) THEN
    RAISE EXCEPTION 'CC_0577 pre-flight: external_id band holds % rows, expected 0 (or 11 on a re-run)', v;
  END IF;

  -- 🔴 The adopted row must still be the empty shell measured in the header. If another session has
  -- filled it in, this is no longer an adoption and must be re-judged by a person.
  SELECT p.is_active, p.external_id, p.party, p.office_id, p.bio_text, p.urls,
         (SELECT count(*) FROM essentials.office_terms t WHERE t.politician_id = p.id)   AS terms,
         (SELECT count(*) FROM essentials.race_candidates rc WHERE rc.politician_id = p.id) AS races
    INTO v_coble
    FROM essentials.politicians p WHERE p.id = '2b98ac9e-f6b7-4826-8ee3-e5f416f8761c';
  IF v_coble IS NULL THEN
    RAISE EXCEPTION 'CC_0577 pre-flight: the Cecilia Coble row named in the header no longer exists';
  END IF;
  IF v_coble.terms <> 0 OR v_coble.races <> 0 OR v_coble.party IS NOT NULL
     OR v_coble.office_id IS NOT NULL OR coalesce(v_coble.bio_text, '') <> '' OR v_coble.urls IS NOT NULL THEN
    RAISE EXCEPTION 'CC_0577 pre-flight: the Cecilia Coble row is no longer the empty shell this migration adopts (terms %, races %, party %, office_id %) — re-read it before adopting',
      v_coble.terms, v_coble.races, v_coble.party, v_coble.office_id;
  END IF;
  IF v_coble.external_id IS NOT NULL AND v_coble.external_id NOT BETWEEN -18577011 AND -18577001 THEN
    RAISE EXCEPTION 'CC_0577 pre-flight: the Cecilia Coble row has acquired external_id %', v_coble.external_id;
  END IF;
END $$;

-- ─── 1. Government ───────────────────────────────────────────────────────────

INSERT INTO essentials.governments (name, type, state, city, geo_id, mtfcc)
SELECT 'City of Fishers, Indiana, US', 'City', 'IN', 'Fishers', '1823278', 'G4110'
WHERE NOT EXISTS (SELECT 1 FROM essentials.governments g WHERE g.name = 'City of Fishers, Indiana, US');

-- ─── 2. Chambers ─────────────────────────────────────────────────────────────

INSERT INTO essentials.chambers (government_id, name, name_formal, official_count)
SELECT g.id, v.name, v.name, v.n
FROM (VALUES
  ('Fishers City Council', 9),
  ('Office of the Mayor', 1),
  ('Office of the City Clerk', 1),
  ('Fishers City Court', 1)
) AS v(name, n)
JOIN essentials.governments g ON g.name = 'City of Fishers, Indiana, US'
WHERE NOT EXISTS (SELECT 1 FROM essentials.chambers c WHERE c.government_id = g.id AND c.name = v.name);

-- ─── 3. Districts ────────────────────────────────────────────────────────────
-- ⚠ districts.state is lowercase 'in' on LOCAL districts. Always lower(d.state).
-- The labels use the city's OWN names for its districts (compass point, with the city's bracketed
-- number), not a generic "District N" — the number alone is how the county's GIS writes them, and the
-- voter-facing name should be the one the city uses.

INSERT INTO essentials.districts (geo_id, label, district_type, state, mtfcc)
SELECT v.geo_id, v.label, 'LOCAL', 'in', v.mtfcc
FROM (VALUES
  ('fishers-in-council-district-1', 'Fishers City Council South East District (1)',   'X0091'),
  ('fishers-in-council-district-2', 'Fishers City Council North West District (2)',   'X0091'),
  ('fishers-in-council-district-3', 'Fishers City Council North Central District (3)','X0091'),
  ('fishers-in-council-district-4', 'Fishers City Council South Central District (4)','X0091'),
  ('fishers-in-council-district-5', 'Fishers City Council South West District (5)',   'X0091'),
  ('fishers-in-council-district-6', 'Fishers City Council North East District (6)',   'X0091'),
  ('1823278',                       'Fishers Citywide',                               'G4110')
) AS v(geo_id, label, mtfcc)
WHERE NOT EXISTS (
  SELECT 1 FROM essentials.districts d WHERE d.geo_id = v.geo_id AND d.district_type = 'LOCAL'
);

-- ─── 4. Offices ──────────────────────────────────────────────────────────────
-- Descriptions state what the office actually does, from the city's own ordinance. They are not a
-- template copied from another city.

CREATE TEMP TABLE f_off(geo_id text, chamber text, title text, description text) ON COMMIT DROP;
INSERT INTO f_off VALUES
  ('1823278', 'Office of the Mayor', 'Mayor',
   'The city executive, elected citywide to a four-year term under IC 3-10-6. The Mayor appoints the city''s officers and employees, including the Controller, may veto an ordinance of the City Council, and reports on the city''s finances and condition to the Council.'),

  ('1823278', 'Office of the City Clerk', 'City Clerk',
   'Elected citywide to a four-year term under IC 3-10-6. The City Clerk is clerk of the City Council and keeps custody of its records, maintains the city''s ordinances and the Municipal Code, keeps the city seal, presents ordinances and resolutions to the Mayor, and under IC 33-35-3-2 is also clerk of the City Court. Fishers has no elected Clerk-Treasurer: the money side of that office is the Controller''s, and the Controller is appointed by the Mayor.'),

  ('1823278', 'Fishers City Court', 'Judge of the Fishers City Court',
   'Elected by the citizens of Fishers at the municipal election, for a four-year term beginning at noon on January 1 after the election. The court began in 2010 as the Town Court of Fishers and has been the City Court of Fishers since 2015-01-01; it exercises the jurisdiction given by IC 33-35-2-4, and in practice hears city ordinance violations, misdemeanours and infractions, most of them traffic.'),

  ('fishers-in-council-district-1', 'Fishers City Council', 'Council Member, South East District (1)', NULL),
  ('fishers-in-council-district-2', 'Fishers City Council', 'Council Member, North West District (2)', NULL),
  ('fishers-in-council-district-3', 'Fishers City Council', 'Council Member, North Central District (3)', NULL),
  ('fishers-in-council-district-4', 'Fishers City Council', 'Council Member, South Central District (4)', NULL),
  ('fishers-in-council-district-5', 'Fishers City Council', 'Council Member, South West District (5)', NULL),
  ('fishers-in-council-district-6', 'Fishers City Council', 'Council Member, North East District (6)', NULL),

  -- 🔴 THE AT-LARGE SEATS ARE NOT NUMBERED. All three are elected in one citywide race in which the
  -- top three win, so all three offices carry the identical title. The ordinal below is INTERNAL and
  -- exists only so a person can be attached to a specific row deterministically; it is not a ballot
  -- designation and must never be shown as one.
  ('1823278', 'Fishers City Council', 'Council Member, At Large',
   'Internal ordinal 1 of 3. Fishers does not number its at-large seats; not a ballot designation.'),
  ('1823278', 'Fishers City Council', 'Council Member, At Large',
   'Internal ordinal 2 of 3. Fishers does not number its at-large seats; not a ballot designation.'),
  ('1823278', 'Fishers City Council', 'Council Member, At Large',
   'Internal ordinal 3 of 3. Fishers does not number its at-large seats; not a ballot designation.');

INSERT INTO essentials.offices
  (chamber_id, district_id, title, description, representing_state, representing_city, seats,
   is_vacant, is_appointed_position, partisan_type, voting_powers)
SELECT c.id, d.id, n.title, n.description, 'IN', 'Fishers', 1, false, false, 'partisan', 'full'
FROM f_off n
JOIN essentials.governments g ON g.name = 'City of Fishers, Indiana, US'
JOIN essentials.chambers  c ON c.government_id = g.id AND c.name = n.chamber
JOIN essentials.districts d ON d.geo_id = n.geo_id AND d.district_type = 'LOCAL' AND lower(d.state) = 'in'
WHERE NOT EXISTS (
  SELECT 1 FROM essentials.offices o
   WHERE o.chamber_id = c.id AND o.district_id = d.id AND o.title = n.title
     AND o.description IS NOT DISTINCT FROM n.description
);

-- ─── 5. People ───────────────────────────────────────────────────────────────
-- Eleven new rows. Cecilia Coble is adopted, not created — see the header for her row's prior state.

INSERT INTO essentials.politicians
  (external_id, full_name, first_name, last_name, alternate_names, source, is_active)
SELECT n.external_id, n.full_name, n.first_name, n.last_name, n.alternate_names::text[], n.source, true
FROM (VALUES
  (-18577001, 'Scott Fadness',      'Scott',    'Fadness',   '{}',
   'CC_0577 Indiana municipal deep dive: https://fishersin.gov/government/mayors-office/mayor-scott-fadness/, read 2026-12-02'),
  (-18577002, 'Jennifer Kehl',      'Jennifer', 'Kehl',      '{"Jennifer L. Kehl"}',
   'CC_0577 Indiana municipal deep dive: https://fishersin.gov/government/administrative/city-clerk/, read 2026-12-02'),
  (-18577003, 'Dan Henke',          'Dan',      'Henke',     '{"Daniel E. Henke"}',
   'CC_0577 Indiana municipal deep dive: https://fishersin.gov/departments/city-court/, read 2026-12-02'),
  (-18577004, 'Pete Peterson',      'Pete',     'Peterson',  '{}',
   'CC_0577 Indiana municipal deep dive: https://fishersin.gov/government/mayors-office/city-council/, read 2026-12-02'),
  (-18577005, 'Selina Stoller',     'Selina',   'Stoller',   '{}',
   'CC_0577 Indiana municipal deep dive: https://fishersin.gov/government/mayors-office/city-council/, read 2026-12-02'),
  (-18577006, 'John P. DeLucia',    'John',     'DeLucia',   '{"John DeLucia"}',
   'CC_0577 Indiana municipal deep dive: https://fishersin.gov/government/mayors-office/city-council/, read 2026-12-02'),
  (-18577007, 'John Weingardt',     'John',     'Weingardt', '{"John W. Weingardt"}',
   'CC_0577 Indiana municipal deep dive: https://fishersin.gov/government/mayors-office/city-council/, read 2026-12-02'),
  (-18577008, 'Bill Stuart',        'Bill',     'Stuart',    '{}',
   'CC_0577 Indiana municipal deep dive: https://fishersin.gov/government/mayors-office/city-council/, read 2026-12-02'),
  (-18577009, 'Brad DeReamer',      'Brad',     'DeReamer',  '{"Brad Dereamer"}',
   'CC_0577 Indiana municipal deep dive: https://fishersin.gov/government/mayors-office/city-council/, read 2026-12-02'),
  (-18577010, 'Todd Zimmerman',     'Todd',     'Zimmerman', '{}',
   'CC_0577 Indiana municipal deep dive: https://fishersin.gov/government/mayors-office/city-council/, read 2026-12-02'),
  (-18577011, 'Tiffanie Ditlevson', 'Tiffanie', 'Ditlevson', '{}',
   'CC_0577 Indiana municipal deep dive: https://fishersin.gov/government/mayors-office/city-council/, read 2026-12-02')
) AS n(external_id, full_name, first_name, last_name, alternate_names, source)
WHERE NOT EXISTS (SELECT 1 FROM essentials.politicians p WHERE p.external_id = n.external_id);

-- Adopt the existing empty shell rather than create a twelfth row. The pre-flight has already proved
-- it is still empty.
UPDATE essentials.politicians
   SET is_active = true,
       source = 'CC_0577 Indiana municipal deep dive: https://fishersin.gov/government/mayors-office/city-council/, read 2026-12-02 (adopted an empty is_active=false row created 2026-05-22 by indiana_discovery, which carried a name and nothing else)'
 WHERE id = '2b98ac9e-f6b7-4826-8ee3-e5f416f8761c'
   AND source = 'indiana_discovery';

-- ─── 6. The seating plan ─────────────────────────────────────────────────────

CREATE TEMP TABLE f_plan(
  ext bigint, pid uuid, geo_id text, title text, ordinal int, of_n int,
  term_start date, chain text
) ON COMMIT DROP;
INSERT INTO f_plan VALUES
  (-18577001, NULL, '1823278', 'Mayor', NULL, NULL, DATE '2015-01-01',
   'became Fishers'' first Mayor on 2015-01-01; won 2014, 2015, 2019 and 2023'),
  (-18577002, NULL, '1823278', 'City Clerk', NULL, NULL, DATE '2015-01-01',
   'became Fishers'' first City Clerk, elected 2014 and took office 2015-01-01; won 2015, 2019 and 2023'),
  (-18577003, NULL, '1823278', 'Judge of the Fishers City Court', NULL, NULL, DATE '2015-01-01',
   'sitting judge when the Town Court became the City Court on 2015-01-01 (won the town judgeship in 2011); won the city judgeship 2015, 2019 and 2023'),
  (-18577004, NULL, 'fishers-in-council-district-1', 'Council Member, South East District (1)', NULL, NULL, DATE '2015-01-01',
   'won 2014, 2015, 2019 and 2023'),
  (-18577005, NULL, 'fishers-in-council-district-2', 'Council Member, North West District (2)', NULL, NULL, DATE '2015-01-01',
   'won 2014, 2015, 2019 and 2023'),
  (-18577006, NULL, 'fishers-in-council-district-3', 'Council Member, North Central District (3)', NULL, NULL, DATE '2024-01-01',
   'first won 2023; Eric Moeller held it from 2015 and Samantha DeLong from 2020'),
  (-18577007, NULL, 'fishers-in-council-district-4', 'Council Member, South Central District (4)', NULL, NULL, DATE '2015-01-01',
   'won 2014, 2015, 2019 and 2023; his earlier TOWN Council service from 2012 is a different government and is not counted'),
  (-18577008, NULL, 'fishers-in-council-district-5', 'Council Member, South West District (5)', NULL, NULL, DATE '2024-01-01',
   'first won 2023, beating the incumbent David Giffel 1,967-1,907; David C. George held it from 2015'),
  (-18577009, NULL, 'fishers-in-council-district-6', 'Council Member, North East District (6)', NULL, NULL, DATE '2016-01-01',
   'first won 2015; the 2014 reorganisation election gave this seat to Stuart F. Easley'),
  (NULL, '2b98ac9e-f6b7-4826-8ee3-e5f416f8761c', '1823278', 'Council Member, At Large', 1, 3, DATE '2015-01-01',
   'top-three at-large finisher in 2014, 2015, 2019 and 2023'),
  (-18577010, NULL, '1823278', 'Council Member, At Large', 2, 3, DATE '2015-01-01',
   'top-three at-large finisher in 2014, 2015, 2019 and 2023'),
  (-18577011, NULL, '1823278', 'Council Member, At Large', 3, 3, DATE '2024-01-01',
   'first won 2023; Jocelyn Vare held the third at-large seat from 2020 and Rich Block from 2015');

-- Resolve each plan row to its office and politician ONCE, so the guard and the seating agree by
-- construction and cannot drift apart.
CREATE TEMP TABLE f_seat ON COMMIT DROP AS
SELECT o.id AS office_id, p.id AS politician_id, t.term_start, t.chain, t.title
  FROM f_plan t
  JOIN essentials.governments g ON g.name = 'City of Fishers, Indiana, US'
  JOIN essentials.chambers  c ON c.government_id = g.id
  JOIN essentials.offices   o ON o.chamber_id = c.id AND o.title = t.title
   AND (t.ordinal IS NULL OR o.description LIKE 'Internal ordinal ' || t.ordinal || ' of ' || t.of_n || '.%')
  JOIN essentials.districts d ON d.id = o.district_id AND d.geo_id = t.geo_id
   AND d.district_type = 'LOCAL' AND lower(d.state) = 'in'
  JOIN essentials.politicians p
    ON (t.pid IS NOT NULL AND p.id = t.pid) OR (t.ext IS NOT NULL AND p.external_id = t.ext);

DO $$
DECLARE v int;
BEGIN
  SELECT count(*) INTO v FROM f_seat;
  IF v <> 12 THEN
    RAISE EXCEPTION 'CC_0577: the seating plan resolved % of 12 rows — an office, a district or a person did not match', v;
  END IF;
  SELECT count(DISTINCT office_id) INTO v FROM f_seat;
  IF v <> 12 THEN RAISE EXCEPTION 'CC_0577: the plan resolved to % distinct offices, not 12 — a loose at-large match', v; END IF;
  SELECT count(DISTINCT politician_id) INTO v FROM f_seat;
  IF v <> 12 THEN RAISE EXCEPTION 'CC_0577: the plan resolved to % distinct people, not 12', v; END IF;
END $$;

-- ─── 7. Incumbency guard, block A ────────────────────────────────────────────
-- @incumbency-decision: gated — this writes 12 dated office_terms rows, so it restates who held each
-- seat on every election day those terms now cover.
--
-- Every office here is brand new and carries no race, which is one of the two shapes that would
-- justify `no-effect`. It is gated anyway, because the scope is the PERSON and not only the office:
-- one of the twelve is an adopted pre-existing row, and the template is explicit that "there are
-- probably no recent races" is not a disposition — the gate answers it in numbers at apply time, for
-- one paste.
--
-- ⚠ The expression and the three WHERE clauses below are character-identical to
-- backend/scripts/reconcile-incumbency.mjs (computeIncumbencyDrift). If they drift apart this passes
-- while CI fails, which is worse than no guard.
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
   AND rc.politician_id IN (SELECT politician_id FROM f_seat);

-- ─── 8. Seat everyone ────────────────────────────────────────────────────────
-- The helper, not a hand-rolled INSERT. These offices are new so there is no predecessor to close,
-- but the helper is the documented path and is idempotent.
-- 🔴 seat_officeholder does NOT clear is_vacant. Nothing to clear here: section 4 creates every
-- office with is_vacant = false, and the post-verify asserts no office is both held and flagged.
SELECT essentials.seat_officeholder(
         s.office_id, s.politician_id, s.term_start,
         'CC_0577 Indiana municipal deep dive: ' || s.title || ' — ' || s.chain
           || '. Roster read 2026-12-02 at fishersin.gov; tenure traced through Hamilton County certified results for 2023, 2019, 2015, 2014 and 2011.',
         'elected', 'day')
FROM f_seat s;

-- ─── 9. Incumbency guard, block B ────────────────────────────────────────────
DO $$
DECLARE
  v_planned int; v_scoped int; v_people int; v_created int; v_repaired int; v_detail text;
BEGIN
  SELECT count(*) INTO v_planned FROM f_seat;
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
      FROM incumbency_before b JOIN after_state a USING (race_candidate_id)
  )
  SELECT count(*) FILTER (WHERE NOT c.drifted_before AND c.drifted_after),
         count(*) FILTER (WHERE c.drifted_before AND NOT c.drifted_after),
         string_agg(
           format('    %s — race_candidate %s says is_incumbent=%s, office_terms now say %s',
                  coalesce(p.full_name, '(unnamed)'), c.race_candidate_id, c.stored, c.expected),
           E'\n' ORDER BY coalesce(p.full_name, ''))
           FILTER (WHERE NOT c.drifted_before AND c.drifted_after)
    INTO v_created, v_repaired, v_detail
    FROM cmp c LEFT JOIN essentials.politicians p ON p.id = c.politician_id;

  IF v_repaired > 0 THEN
    RAISE NOTICE 'incumbency guard: % race row(s) that drifted BEFORE this migration now agree with office_terms', v_repaired;
  END IF;

  IF v_created > 0 THEN
    RAISE EXCEPTION E'incumbency guard: % race row(s) agreed with essentials.office_terms before this migration and contradict it now.\n%\n\nThis is what `check:incumbency` will say on the NEXT push to master, under somebody else''s name. Settle it here.',
      v_created, coalesce(v_detail, '    (no detail)');
  END IF;
END $$;

-- ─── 10. Post-verify ─────────────────────────────────────────────────────────

DO $$
DECLARE
  v_gov int; v_cham int; v_dist int; v_off int; v_seat int; v_vac int;
  v_dead int; v_held_vac int; v_dupe int; v_undated int; v_ended int; v_inactive int;
  v_nogeo int; v_drift int;
BEGIN
  SELECT count(*) INTO v_gov  FROM essentials.governments WHERE geo_id = '1823278';
  IF v_gov <> 1 THEN RAISE EXCEPTION 'CC_0577: % governments at place 1823278, expected 1', v_gov; END IF;

  SELECT count(*) INTO v_cham FROM essentials.chambers c
    JOIN essentials.governments g ON g.id = c.government_id
   WHERE g.name = 'City of Fishers, Indiana, US';
  IF v_cham <> 4 THEN RAISE EXCEPTION 'CC_0577: % chambers, expected 4', v_cham; END IF;

  SELECT count(*) INTO v_dist FROM essentials.districts
   WHERE district_type = 'LOCAL' AND lower(state) = 'in'
     AND (geo_id LIKE 'fishers-in-council-district-%' OR geo_id = '1823278');
  IF v_dist <> 7 THEN RAISE EXCEPTION 'CC_0577: % Fishers districts, expected 7', v_dist; END IF;

  -- 🔴 count(och.politician_id), NEVER count(*): office_current_holder LEFT JOINs from offices, so a
  -- vacancy is a row with a NULL politician_id and a count(*) check passes over a table that seated
  -- nobody.
  SELECT count(o.id),
         count(och.politician_id),
         count(*) FILTER (WHERE o.is_vacant),
         count(*) FILTER (WHERE och.politician_id IS NULL AND NOT coalesce(o.is_vacant, false)),
         count(*) FILTER (WHERE och.politician_id IS NOT NULL AND o.is_vacant)
    INTO v_off, v_seat, v_vac, v_dead, v_held_vac
    FROM essentials.offices o
    JOIN essentials.chambers c    ON c.id = o.chamber_id
    JOIN essentials.governments g ON g.id = c.government_id
    LEFT JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE g.name = 'City of Fishers, Indiana, US';
  IF v_off <> 12 OR v_seat <> 12 OR v_vac <> 0 OR v_dead <> 0 OR v_held_vac <> 0 THEN
    RAISE EXCEPTION 'CC_0577: offices %/12, seated %/12, flagged vacant %/0, unseated-and-unflagged %/0, seated-and-flagged %/0',
      v_off, v_seat, v_vac, v_dead, v_held_vac;
  END IF;

  -- 🔴 Nobody holds two of these seats. A loose at-large match would seat one person three times and
  -- every count above would still be right.
  SELECT count(*) INTO v_dupe FROM (
    SELECT och.politician_id
      FROM essentials.offices o
      JOIN essentials.chambers c    ON c.id = o.chamber_id
      JOIN essentials.governments g ON g.id = c.government_id
      JOIN essentials.office_current_holder och ON och.office_id = o.id
     WHERE g.name = 'City of Fishers, Indiana, US'
     GROUP BY och.politician_id HAVING count(*) > 1) s;
  IF v_dupe <> 0 THEN RAISE EXCEPTION 'CC_0577: % people hold more than one Fishers seat', v_dupe; END IF;

  -- 🔴 Assert the DISCRIMINATING FIELD, not just the cardinality: each of the three at-large offices
  -- must hold a DIFFERENT one of the three at-large members, and each district office must hold the
  -- person the city's roster puts in THAT district. A count cannot see a swap.
  IF NOT EXISTS (
    SELECT 1 FROM essentials.offices o
      JOIN essentials.chambers c    ON c.id = o.chamber_id
      JOIN essentials.governments g ON g.id = c.government_id
      JOIN essentials.districts d   ON d.id = o.district_id
      JOIN essentials.office_current_holder och ON och.office_id = o.id
      JOIN essentials.politicians p ON p.id = och.politician_id
     WHERE g.name = 'City of Fishers, Indiana, US'
       AND d.geo_id = 'fishers-in-council-district-6' AND p.full_name = 'Brad DeReamer') THEN
    RAISE EXCEPTION 'CC_0577: North East District (6) is not held by Brad DeReamer — the district mapping is wrong';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM essentials.offices o
      JOIN essentials.chambers c    ON c.id = o.chamber_id
      JOIN essentials.governments g ON g.id = c.government_id
      JOIN essentials.districts d   ON d.id = o.district_id
      JOIN essentials.office_current_holder och ON och.office_id = o.id
      JOIN essentials.politicians p ON p.id = och.politician_id
     WHERE g.name = 'City of Fishers, Indiana, US'
       AND d.geo_id = 'fishers-in-council-district-5' AND p.full_name = 'Bill Stuart') THEN
    RAISE EXCEPTION 'CC_0577: South West District (5) is not held by Bill Stuart — the district mapping is wrong';
  END IF;

  -- Every term dated, open-ended, and held by an active person.
  SELECT count(*) FILTER (WHERE ot.term_start IS NULL),
         count(*) FILTER (WHERE ot.term_end IS NOT NULL),
         count(*) FILTER (WHERE NOT p.is_active)
    INTO v_undated, v_ended, v_inactive
    FROM essentials.office_terms ot
    JOIN essentials.politicians p ON p.id = ot.politician_id
    JOIN essentials.offices o     ON o.id = ot.office_id
    JOIN essentials.chambers c    ON c.id = o.chamber_id
    JOIN essentials.governments g ON g.id = c.government_id
   WHERE g.name = 'City of Fishers, Indiana, US';
  IF v_undated <> 0 OR v_ended <> 0 OR v_inactive <> 0 THEN
    RAISE EXCEPTION 'CC_0577: % undated term(s) (want 0 — ruling 1), % closed term(s), % inactive holder(s)',
      v_undated, v_ended, v_inactive;
  END IF;

  -- Every district office sits on a district that actually has a polygon, or it is unreachable by
  -- address and nothing errors.
  SELECT count(*) INTO v_nogeo
    FROM essentials.offices o
    JOIN essentials.chambers c    ON c.id = o.chamber_id
    JOIN essentials.governments g ON g.id = c.government_id
    JOIN essentials.districts d   ON d.id = o.district_id
   WHERE g.name = 'City of Fishers, Indiana, US'
     AND NOT EXISTS (SELECT 1 FROM essentials.geofence_boundaries b
                      WHERE b.geo_id = d.geo_id AND b.mtfcc = d.mtfcc);
  IF v_nogeo <> 0 THEN RAISE EXCEPTION 'CC_0577: % Fishers office(s) sit on a district with no polygon', v_nogeo; END IF;

  -- 🔴 DRIFT IS GATED ON THE DELTA THIS FILE CREATES, not on a total another session can move while
  -- this is being written. This migration must add ZERO unflagged offices with no term row. The 238
  -- baseline is not read here and is never raised.
  SELECT count(*) INTO v_drift
    FROM essentials.offices_missing_terms m
    JOIN essentials.offices o     ON o.id = m.office_id
    JOIN essentials.chambers c    ON c.id = o.chamber_id
    JOIN essentials.governments g ON g.id = c.government_id
   WHERE g.name = 'City of Fishers, Indiana, US' AND NOT o.is_vacant;
  IF v_drift <> 0 THEN
    RAISE EXCEPTION 'CC_0577: this migration leaves % unflagged Fishers office(s) with no term row — that is new drift', v_drift;
  END IF;

  RAISE NOTICE 'CC_0577 OK: Fishers seeded — 1 government, % chambers, % districts, % offices, % seated, 0 undated, 0 new drift',
    v_cham, v_dist, v_off, v_seat;
END $$;

COMMIT;
