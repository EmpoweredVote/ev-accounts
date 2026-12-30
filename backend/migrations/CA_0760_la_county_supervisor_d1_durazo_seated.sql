-- CA_0760 — Los Angeles County Board of Supervisors, District 1: seat Maria Elena Durazo from 2026-12-07, and point her
-- winning race row at her own person row. Fixes EmpoweredVote/ev-accounts #2244 (and ev-qa #19). Slot reserved by Chris Andrews.
--
-- SOURCES, READ 2026-12-22 BY curl
--   * County roster, bos.lacounty.gov: "First District María Elena Durazo".
--   * Her county biography, mariaelenadurazo.lacounty.gov/meet-maria-elena-durazo/: "She took office on December 7, 2026."
--     (A community ceremony was held the day before; the county's date is the one used.)
--   * County Charter: terms run from noon on the first Monday in December, which is 2026-12-07.
--   * RR/CC certified results, results.lavote.gov/text-results/4338: Durazo 60.58%, elected outright on 2026-06-02.
--
-- WHY HER WIN WAS NOT CONNECTED: race_candidates ec6278f7-… is named "Maria Elena Durazo" but its politician_id was
--   Jasmeet Kaur Bains (539874fc-…, then Assembly District 35), who was not on this ballot. That published Durazo's win
--   as Bains's. Migrations 1790, 1792, CA_0178 and CC_0223 removed the same mix-up from the campaign-finance links.
--
-- CHECKED, NOT CHANGED
--   * Durazo's State Senate term already ends 2026-12-06 and Sara Hernandez holds SD-26 from 2026-12-07 (CC_0478).
--   * Solis keeps her U.S. House CA-38 term from 2027-01-03 (CC_0453); until then she holds no seat.
--   * District 3: Lindsey Horvath was re-elected and keeps her open term.
--
-- OVERWRITES (prior values, read 2026-12-22)
--   term b3268150-1d9d-4e09-9481-435656c9573d (Solis): term_start 2014-12-01 ('month'), term_end NULL, how_ended NULL.
--     New term_end 2026-12-06, 'term_expired'.
--   race_candidates ec6278f7-b35b-43a6-b832-fe85b4d4b344: politician_id 539874fc-489f-4643-9b1a-923aca6cc2c1.
-- ROLLBACK: delete the term whose source ends 'CA_0760'; set the two Solis fields to NULL; restore that politician_id.
-- NOT RE-RUNNABLE by design: P1 refuses once the seat has moved.

BEGIN;

CREATE TEMP TABLE _ca_0760_plan (office_id uuid, geo_id text, old_term_id uuid, old_pid uuid, old_name text,
  new_pid uuid, new_name text, start_date date, how_ended text, src text) ON COMMIT DROP;
INSERT INTO _ca_0760_plan VALUES
  ('ab608cce-5d63-4cda-904c-8ae105e9a77e'::uuid, 'ocd-division/country:us/state:ca/county:los_angeles/council_district:1', 'b3268150-1d9d-4e09-9481-435656c9573d'::uuid, 'f1f3e6ca-5532-4f33-8ec2-64791b08f59b'::uuid, 'Hilda L. Solis', 'c7dc9c50-84c6-4bde-af06-e7f9d5167e93'::uuid, 'Maria Elena Durazo', DATE '2026-12-07', 'term_expired',
   'LA County biography, mariaelenadurazo.lacounty.gov/meet-maria-elena-durazo/, read 2026-12-22: "She took office on December 7, 2026."; roster bos.lacounty.gov; elected 2026-06-02 (results.lavote.gov/text-results/4338). CA_0760');

CREATE TEMP TABLE _ca_0760_drift ON COMMIT DROP AS
SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged
  FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;

-- P1: each office is the unflagged seat the plan names, held by the outgoing member in one open term, its only term.
DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n
    FROM _ca_0760_plan pl
    JOIN essentials.offices o ON o.id = pl.office_id AND NOT o.is_vacant AND o.vacant_since IS NULL
    JOIN essentials.districts d ON d.id = o.district_id AND d.geo_id = pl.geo_id
    JOIN essentials.office_terms ot ON ot.id = pl.old_term_id AND ot.office_id = pl.office_id
         AND ot.politician_id = pl.old_pid AND ot.term_end IS NULL
    JOIN essentials.politicians p ON p.id = pl.old_pid AND p.full_name = pl.old_name
   WHERE (SELECT count(*) FROM essentials.office_terms t2 WHERE t2.office_id = pl.office_id) = 1;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0760 P1: % of 1 seats are held as the header records', n; END IF;
END $$;

-- P2 and the link fix, before the incumbency snapshot so the guard reads Durazo's own race row.
DO $$
DECLARE n int;
BEGIN
  UPDATE essentials.race_candidates SET politician_id = 'c7dc9c50-84c6-4bde-af06-e7f9d5167e93', updated_at = now()
   WHERE id = 'ec6278f7-b35b-43a6-b832-fe85b4d4b344' AND politician_id = '539874fc-489f-4643-9b1a-923aca6cc2c1'
     AND full_name = 'Maria Elena Durazo' AND result = 'won' AND NOT is_incumbent;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0760 P2: the Durazo race row is not as the header records (% matched)', n; END IF;
END $$;


-- Everyone whose office_terms this file writes: outgoing and incoming.
CREATE TEMP TABLE _ca_0760_people ON COMMIT DROP AS
SELECT old_pid AS politician_id FROM _ca_0760_plan UNION SELECT new_pid FROM _ca_0760_plan;

-- @incumbency-decision: gated — closes 1 county supervisor term and opens 1; the guard compares every race row of both people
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
   AND rc.politician_id IN (SELECT politician_id FROM _ca_0760_people);

-- seat_officeholder closes the outgoing term the day before the new one starts.
SELECT pl.geo_id, essentials.seat_officeholder(pl.office_id, pl.new_pid, pl.start_date, pl.src, 'elected', 'day', pl.how_ended)
  FROM _ca_0760_plan pl;

DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM _ca_0760_people;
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
  SELECT count(*) INTO n FROM _ca_0760_plan pl
    JOIN essentials.office_current_holder och ON och.office_id = pl.office_id AND och.politician_id = pl.new_pid
    JOIN essentials.politicians p ON p.id = pl.new_pid AND p.full_name = pl.new_name AND p.is_active
    JOIN essentials.office_terms ot ON ot.office_id = pl.office_id AND ot.politician_id = pl.new_pid
         AND ot.term_start = pl.start_date AND ot.term_end IS NULL AND ot.source LIKE '%CA_0760';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0760 V1: % of 1 seats resolve to the incoming member', n; END IF;

  -- V2: each outgoing term ends the day before, with its reason, and the outgoing member holds no current seat.
  SELECT count(*) INTO n FROM _ca_0760_plan pl
    JOIN essentials.office_terms ot ON ot.id = pl.old_term_id AND ot.politician_id = pl.old_pid
         AND ot.term_end = pl.start_date - 1 AND ot.how_ended = pl.how_ended
   WHERE NOT EXISTS (SELECT 1 FROM essentials.office_current_holder och WHERE och.politician_id = pl.old_pid);
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0760 V2: % of 1 outgoing terms closed as planned', n; END IF;

  -- V3: drift unchanged in all three parts against the reading taken before the write.
  SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged INTO dr
    FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;
  SELECT * INTO b FROM _ca_0760_drift;
  IF (dr.total, dr.flagged, dr.unflagged) IS DISTINCT FROM (b.total, b.flagged, b.unflagged) THEN
    RAISE EXCEPTION 'CA_0760 V3: drift moved: % / % / % -> % / % / %', b.total, b.flagged, b.unflagged, dr.total, dr.flagged, dr.unflagged;
  END IF;

  -- V4: Durazo has the race row, Bains has none in this race, and Solis's 2027 House term is untouched.
  SELECT count(*) INTO n FROM essentials.race_candidates WHERE id = 'ec6278f7-b35b-43a6-b832-fe85b4d4b344' AND politician_id = 'c7dc9c50-84c6-4bde-af06-e7f9d5167e93';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0760 V4a: the race row does not point at Durazo'; END IF;
  SELECT count(*) INTO n FROM essentials.race_candidates
   WHERE race_id = '9e372858-cce4-4965-8bcc-8f57dc1296ac' AND politician_id = '539874fc-489f-4643-9b1a-923aca6cc2c1';
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0760 V4b: Bains is still linked to this race'; END IF;
  SELECT count(*) INTO n FROM essentials.office_terms
   WHERE id = '905b7bd6-482c-4764-87f3-7b5812ad022b' AND politician_id = 'f1f3e6ca-5532-4f33-8ec2-64791b08f59b'
     AND term_start = DATE '2027-01-03' AND term_end IS NULL;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0760 V4c: the 2027 House term of Solis changed'; END IF;

  RAISE NOTICE 'CA_0760: 1 seat(s) handed over; drift unchanged at % / % / %', dr.total, dr.flagged, dr.unflagged;
END $$;

COMMIT;
