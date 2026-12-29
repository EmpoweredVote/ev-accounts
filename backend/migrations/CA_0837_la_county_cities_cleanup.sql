-- CA_0837 — Los Angeles County cities: clean-up after CA_0835. One duplicate person and four empty "<City> Mayor" district rows.
-- Created 2026-12-29 with Chris Andrews. Steward slot CA_0837 (CA_ = Chris Andrews).
--
-- 1. CA_0835 created "Maggie Bove-LaMonica" for the Hermosa Beach City Council. She was already here as "Margaret Bove-LaMonica" (preferred name Maggie), a member of
--    the Hermosa Beach City School District board. Same person: local news reports that she served 13 years on that board before the council.
--    Her council term moves to the existing person and the new row is deleted.
--    OLD VALUES: office_terms on office c9c283cc-6aa4-4522-9033-be14ea417fa7, start 2026-12-03, politician_id 8b50aef1-83e5-5593-9d32-2720b88a6964 -> ebe0883c-fca2-5e9a-ac30-c3407e60a27f.
--    DELETES politicians 8b50aef1-83e5-5593-9d32-2720b88a6964: full_name 'Maggie Bove-LaMonica', first_name 'Maggie', last_name 'Bove-LaMonica', is_active true, source as written by CA_0835.
--    Only that one term referenced it (every foreign key to politicians checked 2026-12-29).
-- 2. CA_0835 moved the one seat on each of four "Mayor" districts to the city's at-large district. The rows hold no office now and check:body-completeness counts them.
--    Same fix as CA_0770. No table holds these ids (checked 2026-12-29).
--    DELETES (full prior values) shared by all four: {"district_type": "LOCAL_EXEC", "district_id": "0", "state": "CA", "num_officials": "1", "mtfcc": "G4110", "is_judicial": false, "has_unknown_boundaries": false, "retention": false, "population_source_year": 2023, "representation_basis": "residency"}
--    {"id": "98f7e851-b837-4828-bd1c-2b6f78aeaec3", "external_id": "-200644", "ocd_id": "ocd-division/country:us/state:ca/place:cudahy", "label": "Cudahy Mayor", "geo_id": "0617498", "population": 21723, "official_web_url": "https://www.cityofcudahyca.gov/", "census_unit_id": "123119"}
--    {"id": "1ab95fab-dcb7-47d1-bb53-444f67bb9bf6", "external_id": "-200717", "ocd_id": "ocd-division/country:us/state:ca/place:hermosa_beach", "label": "Hermosa Beach Mayor", "geo_id": "0633364", "population": 18641, "official_web_url": "https://www.hermosabeach.gov/", "census_unit_id": "193108"}
--    {"id": "db6ee74e-a5d5-4f20-93cd-6a4ece9fc0ee", "external_id": "-200753", "ocd_id": "ocd-division/country:us/state:ca/place:la_canada_flintridge", "label": "La Canada Flintridge Mayor", "geo_id": "0639003", "population": 19538, "official_web_url": "https://lcf.ca.gov/", "census_unit_id": "161199"}
--    {"id": "5aa16192-a6d3-4219-8910-12d16aa45bb0", "external_id": "-201044", "ocd_id": "ocd-division/country:us/state:ca/place:vernon", "label": "Vernon Mayor", "geo_id": "0682422", "population": 209, "official_web_url": "https://www.cityofvernonca.gov/", "census_unit_id": "123113"}
--    every other column is NULL
-- ROLLBACK: insert the rows above; point the term back.
-- @profile-decision: follow-up — Margaret Bove-LaMonica (Hermosa Beach) needs a photo and council contact details

BEGIN;

CREATE TEMP TABLE ca_0837_people ON COMMIT DROP AS SELECT 'ebe0883c-fca2-5e9a-ac30-c3407e60a27f'::uuid AS politician_id;

-- @incumbency-decision: gated — moves one current term to the same person's older record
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
   AND rc.politician_id IN (SELECT politician_id FROM ca_0837_people);

DO $$
DECLARE n int;
BEGIN
  UPDATE essentials.office_terms t SET politician_id = 'ebe0883c-fca2-5e9a-ac30-c3407e60a27f', source = t.source || ' | CA_0837: moved from the duplicate person 8b50aef1-83e5-5593-9d32-2720b88a6964'
   WHERE t.politician_id = '8b50aef1-83e5-5593-9d32-2720b88a6964' AND t.office_id = 'c9c283cc-6aa4-4522-9033-be14ea417fa7' AND t.term_start = '2026-12-03'
     AND EXISTS (SELECT 1 FROM essentials.politicians p WHERE p.id = 'ebe0883c-fca2-5e9a-ac30-c3407e60a27f' AND p.full_name = 'Margaret Bove-LaMonica' AND p.preferred_name = 'Maggie');
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0837: % of 1 term moved', n; END IF;
  DELETE FROM essentials.politicians p WHERE p.id = '8b50aef1-83e5-5593-9d32-2720b88a6964' AND p.full_name = 'Maggie Bove-LaMonica' AND p.source LIKE '%(CA_0835)'
     AND NOT EXISTS (SELECT 1 FROM essentials.office_terms t WHERE t.politician_id = p.id);
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0837: % of 1 duplicate person deleted', n; END IF;
  SELECT count(*) INTO n FROM essentials.office_current_holder WHERE office_id = 'c9c283cc-6aa4-4522-9033-be14ea417fa7' AND politician_id = 'ebe0883c-fca2-5e9a-ac30-c3407e60a27f' AND term_start = '2026-12-03';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0837: the council seat has the wrong holder'; END IF;

  DELETE FROM essentials.districts d USING (VALUES ('98f7e851-b837-4828-bd1c-2b6f78aeaec3'::uuid, 'Cudahy Mayor', '0617498'), ('1ab95fab-dcb7-47d1-bb53-444f67bb9bf6'::uuid, 'Hermosa Beach Mayor', '0633364'), ('db6ee74e-a5d5-4f20-93cd-6a4ece9fc0ee'::uuid, 'La Canada Flintridge Mayor', '0639003'), ('5aa16192-a6d3-4219-8910-12d16aa45bb0'::uuid, 'Vernon Mayor', '0682422')) AS v(id, label, geo_id)
   WHERE d.id = v.id AND d.label = v.label AND d.geo_id = v.geo_id AND d.district_type = 'LOCAL_EXEC'
     AND NOT EXISTS (SELECT 1 FROM essentials.offices o WHERE o.district_id = d.id);
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 4 THEN RAISE EXCEPTION 'CA_0837: % of 4 empty mayor districts deleted', n; END IF;
END $$;

DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM ca_0837_people;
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



COMMIT;
