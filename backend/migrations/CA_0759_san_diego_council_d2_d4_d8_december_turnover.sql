-- CA_0759 — San Diego City Council districts 2, 4 and 8: seat the members who took office 2026-12-10.
-- Fixes EmpoweredVote/ev-accounts #2300, #2301, #2302 (and ev-qa #20, #21, #22). Slot reserved by Chris Andrews.
--
--   seat        we hold               took office 2026-12-10   how the outgoing term ended
--   District 2  Jennifer Campbell     Nicole Crosby            term_expired (did not run; Crosby beat Richard Bailey)
--   District 4  Henry L. Foster III   Martha Abraham           defeated (Abraham 53.21%, Foster 46.79%)
--   District 8  Vivian Moreno         Antonio Martinez         term_expired (did not run; Martinez beat Gerardo Ramirez)
--
-- SOURCES, READ 2026-12-22 BY curl
--   * City Council roster, sandiego.gov/citycouncil, and each member's page (/cd2, /cd4, /cd8): names all three.
--   * City release 2026-12-04, "76th Inauguration Ceremony": oath 2026-12-10 at 10 a.m. for Districts 2, 4, 6 and 8,
--     "to commence their four-year terms"; names Campbell, Foster and Moreno as outgoing.
--   * City Charter Art. III: terms begin 10 a.m. on December 10 (the next working day if a weekend or holiday).
--   * KPBS 2026-12-10: reports the oaths taken that day, and that Abraham unseated Foster.
--   * Registrar of Voters results, livevoterturnout.com/ENR/sandiegocaenr/25/en/Index_25.html: the vote shares above.
--
-- NOT CHANGED
--   * District 6: Kent Lee was re-elected and keeps his open term.
--   * Party is not written (antipartisan rule). Photos and contact details for the three new people are not in this file.
--
-- OVERWRITES (prior values, read 2026-12-22): terms 584cbd55-… (Campbell), c6d84529-… (Foster) and 61af3c9e-… (Moreno)
--   each had term_start NULL ('unknown'), term_end NULL, how_ended NULL. New term_end 2026-12-09.
-- ROLLBACK: delete the three terms whose source ends 'CA_0759'; set those three terms' term_end and how_ended to NULL;
--   delete the three politicians inserted here.
-- NOT RE-RUNNABLE by design: P1 refuses once the seats have moved.

BEGIN;

CREATE TEMP TABLE _ca_0759_plan (office_id uuid, geo_id text, old_term_id uuid, old_pid uuid, old_name text,
  new_pid uuid, new_name text, start_date date, how_ended text, src text) ON COMMIT DROP;
INSERT INTO _ca_0759_plan VALUES
  ('18804061-5bb7-4810-8a10-7cc3e8af4c04'::uuid, 'sd-council-district-2', '584cbd55-bd9d-4bb6-a332-865f28299914'::uuid, 'c6d7ea83-d6ee-4d08-a183-effd36f6a2cc'::uuid, 'Jennifer Campbell', 'd3b1f0c6-5a72-4e19-8c4d-2f6e9b7a1c02'::uuid, 'Nicole Crosby', DATE '2026-12-10', 'term_expired',
   'City of San Diego release 2026-12-04, "76th Inauguration Ceremony" (sandiego.gov/sites/default/files/2026-12/76th-inauguration-ceremony-for-the-city-of-san-diego_12.4.2026.pdf): oath 2026-12-10, 10 a.m., "to commence their four-year terms"; Nicole Crosby, District 2; listed as the member on sandiego.gov/citycouncil, read 2026-12-22. CA_0759'),
  ('26f8f90f-62dd-4c0c-93f2-1ea4f04adcd4'::uuid, 'sd-council-district-4', 'c6d84529-02fb-4326-9298-0a8d6332b2ca'::uuid, '296b5d71-954a-46db-8055-17299abb86fa'::uuid, 'Henry L. Foster III', '7e94a2d8-1b3c-4f65-9a0e-c5d8f2b61704'::uuid, 'Martha Abraham', DATE '2026-12-10', 'defeated',
   'City of San Diego release 2026-12-04, "76th Inauguration Ceremony" (sandiego.gov/sites/default/files/2026-12/76th-inauguration-ceremony-for-the-city-of-san-diego_12.4.2026.pdf): oath 2026-12-10, 10 a.m., "to commence their four-year terms"; Martha Abraham, District 4; listed as the member on sandiego.gov/citycouncil, read 2026-12-22. CA_0759'),
  ('16a66628-b084-4208-81ed-6bfc55c7d906'::uuid, 'sd-council-district-8', '61af3c9e-4a7f-4a06-bfd2-9726315b8d3c'::uuid, '0b16443e-fec4-4f33-abbc-eb1331e3b42d'::uuid, 'Vivian Moreno', 'a16c5e37-90fd-4b28-b7e1-3d4f8a2c6e08'::uuid, 'Antonio Martinez', DATE '2026-12-10', 'term_expired',
   'City of San Diego release 2026-12-04, "76th Inauguration Ceremony" (sandiego.gov/sites/default/files/2026-12/76th-inauguration-ceremony-for-the-city-of-san-diego_12.4.2026.pdf): oath 2026-12-10, 10 a.m., "to commence their four-year terms"; Antonio Martinez, District 8; listed as the member on sandiego.gov/citycouncil, read 2026-12-22. CA_0759');

CREATE TEMP TABLE _ca_0759_drift ON COMMIT DROP AS
SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged
  FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;

-- P1: each office is the unflagged seat the plan names, held by the outgoing member in one open term, its only term.
DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n
    FROM _ca_0759_plan pl
    JOIN essentials.offices o ON o.id = pl.office_id AND NOT o.is_vacant AND o.vacant_since IS NULL
    JOIN essentials.districts d ON d.id = o.district_id AND d.geo_id = pl.geo_id
    JOIN essentials.office_terms ot ON ot.id = pl.old_term_id AND ot.office_id = pl.office_id
         AND ot.politician_id = pl.old_pid AND ot.term_end IS NULL
    JOIN essentials.politicians p ON p.id = pl.old_pid AND p.full_name = pl.old_name
   WHERE (SELECT count(*) FROM essentials.office_terms t2 WHERE t2.office_id = pl.office_id) = 1;
  IF n <> 3 THEN RAISE EXCEPTION 'CA_0759 P1: % of 3 seats are held as the header records', n; END IF;
END $$;


-- The three new people. None is in our data as a person (checked 2026-12-22: only campaign-committee rows for Crosby, and
-- Oscar Antonio Martinez, an LA County sheriff candidate, who is somebody else).
INSERT INTO essentials.politicians (id, full_name, first_name, last_name, is_active, source) VALUES
  ('d3b1f0c6-5a72-4e19-8c4d-2f6e9b7a1c02', 'Nicole Crosby', 'Nicole', 'Crosby', true, 'City of San Diego, sandiego.gov/citycouncil/cd2, read 2026-12-22 (CA_0759)'),
  ('7e94a2d8-1b3c-4f65-9a0e-c5d8f2b61704', 'Martha Abraham', 'Martha', 'Abraham', true, 'City of San Diego, sandiego.gov/citycouncil/cd4, read 2026-12-22 (CA_0759)'),
  ('a16c5e37-90fd-4b28-b7e1-3d4f8a2c6e08', 'Antonio Martinez', 'Antonio', 'Martinez', true, 'City of San Diego, sandiego.gov/citycouncil/cd8, read 2026-12-22 (CA_0759)');

-- Everyone whose office_terms this file writes: outgoing and incoming.
CREATE TEMP TABLE _ca_0759_people ON COMMIT DROP AS
SELECT old_pid AS politician_id FROM _ca_0759_plan UNION SELECT new_pid FROM _ca_0759_plan;

-- @incumbency-decision: gated — closes 3 San Diego council terms and opens 3; the guard compares every race row of all six people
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
   AND rc.politician_id IN (SELECT politician_id FROM _ca_0759_people);

-- seat_officeholder closes the outgoing term the day before the new one starts.
SELECT pl.geo_id, essentials.seat_officeholder(pl.office_id, pl.new_pid, pl.start_date, pl.src, 'elected', 'day', pl.how_ended)
  FROM _ca_0759_plan pl;

DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM _ca_0759_people;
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

-- V1-V3: the end state.
DO $$
DECLARE n int; dr record; b record;
BEGIN
  -- V1: each seat resolves to the incoming person, by id and name, active, from the planned day.
  SELECT count(*) INTO n FROM _ca_0759_plan pl
    JOIN essentials.office_current_holder och ON och.office_id = pl.office_id AND och.politician_id = pl.new_pid
    JOIN essentials.politicians p ON p.id = pl.new_pid AND p.full_name = pl.new_name AND p.is_active
    JOIN essentials.office_terms ot ON ot.office_id = pl.office_id AND ot.politician_id = pl.new_pid
         AND ot.term_start = pl.start_date AND ot.term_end IS NULL AND ot.source LIKE '%CA_0759';
  IF n <> 3 THEN RAISE EXCEPTION 'CA_0759 V1: % of 3 seats resolve to the incoming member', n; END IF;

  -- V2: each outgoing term ends the day before, with its reason, and the outgoing member holds no current seat.
  SELECT count(*) INTO n FROM _ca_0759_plan pl
    JOIN essentials.office_terms ot ON ot.id = pl.old_term_id AND ot.politician_id = pl.old_pid
         AND ot.term_end = pl.start_date - 1 AND ot.how_ended = pl.how_ended
   WHERE NOT EXISTS (SELECT 1 FROM essentials.office_current_holder och WHERE och.politician_id = pl.old_pid);
  IF n <> 3 THEN RAISE EXCEPTION 'CA_0759 V2: % of 3 outgoing terms closed as planned', n; END IF;

  -- V3: drift unchanged in all three parts against the reading taken before the write.
  SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged INTO dr
    FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;
  SELECT * INTO b FROM _ca_0759_drift;
  IF (dr.total, dr.flagged, dr.unflagged) IS DISTINCT FROM (b.total, b.flagged, b.unflagged) THEN
    RAISE EXCEPTION 'CA_0759 V3: drift moved: % / % / % -> % / % / %', b.total, b.flagged, b.unflagged, dr.total, dr.flagged, dr.unflagged;
  END IF;

  RAISE NOTICE 'CA_0759: 3 seat(s) handed over; drift unchanged at % / % / %', dr.total, dr.flagged, dr.unflagged;
END $$;

COMMIT;
