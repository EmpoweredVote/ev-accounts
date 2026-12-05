-- CA_0517 — Ellettsville IN: seat Town Council Wards 4 and 5 (Dan Swafford, Pam Samples). Created 2026-12-05 with Chris
-- Andrews. Steward slot CA_0517.
--
-- WHY
--   - Ellettsville Ward 4 and Ward 5 had no office_terms row at all, so both seats were invisible (two of the 238 unflagged
--     offices_missing_terms). CA_0507 put them on the town-wide 'Ellettsville' row beside the seated Wards 1-3.
--   (Perry and Polk township trustees were seated by CA_0497, PR #1836, applied 2026-12-05 while this file was in
--   dry-run; this file first carried Perry too and its pre-check refused when CA_0497 had landed. Perry was removed.)
--
-- SOURCES (each opened and read 2026-12-05)
--   - Ellettsville: the town's own council page, https://ellettsville.in.us/council/ — "Dan Swafford R 4 Years Start
--     01-01-2023 to 12/31/2026 Ward 4" and "Pam Samples R 4 Years Start 01-01-2023 to 12/31/2026 Ward 5". Monroe County
--     GIS (gis.co.monroe.in.us .../Ellettsville_Wards/FeatureServer/0) names the same two members for Wards 4 and 5
--     ('Dan Swafford', 'Pamela Samples'). Names are the town's spelling.
--
-- WHAT
--   1. INSERT two politicians, Dan Swafford and Pam Samples (no row of either name exists; two FEC committee rows,
--      'SWAFFORD OAKLAND CITY COUNCIL 2010, DANIEL' and 'SAMPLES FOR COUNCIL 2019, MEL', are other people and untouched).
--   2. seat_officeholder: Swafford on Ward 4 and Samples on Ward 5 from 2023-01-01 (day precision, the town's date), then
--      term_end 2026-12-31 on both (the town's date; seat_officeholder takes no end).
--   is_vacant is already false on both offices; vacant_since is set NULL anyway.
--
-- NOT DONE, on purpose
--   - The 2026 winners (Andrew Henry, Ward 4; Marv Ulmet, Ward 5) are not seated from 2027-01-01: no certified Monroe County
--     November 2026 result was found. On 2027-01-01 Wards 4 and 5 fall back to no holder; the Ellettsville row stays seated
--     through Wards 1-3, so no reachability bucket reappears.
--
-- MEASURED 2026-12-05, before (after CA_0497): drift 275 / 38 / 237 (total / flagged / unflagged), Wards 4 and 5 among
-- the unflagged.
--
-- GATE
--   Pre: Wards 4/5 have no term and are not flagged vacant; no politician named Dan Swafford or Pam Samples exists.
--   Post: office_current_holder names Swafford and Samples on the two offices; both terms end 2026-12-31; drift falls by
--   exactly 2 unflagged and 0 flagged (nothing else moved).
--   Tamper controls, one change each, each watched failing on its own gate (dry runs 2026-12-05):
--     Ward 4 id pointed at the Perry race office -> pre; a 'Dan Swafford' planted first -> pre (namesake);
--     term_end not set -> post (end dates); an unrelated office's term removed -> post (drift delta).
--     ⚠ No control reaches the holder gate alone: seat_officeholder either seats the given person or raises.
--
-- APPLY, from backend/:  node scripts/apply-migration-file.mjs migrations/CA_0517_seat_ellettsville_w4_w5.sql
-- After: lower the drift baseline in the docs to the measured unflagged count (238 -> 235 with CA_0497's -1), same PR.
-- APPLIED 2026-12-05 (Chris Andrews): drift 275 / 38 / 237 -> 273 / 38 / 235; check:reachability at or below baseline;
-- council-label guard PASS; body-completeness PASS.
-- ⚠ The incumbency gate (template blocks A/B) was added after the apply, when CI's static guard asked for it; run then
-- against live data in a rolled-back transaction it reported 2 planned, 0 race rows, and a control (a term written for a
-- race candidate across his election day) made it RAISE.
-- IDEMPOTENT: a second run fails the pre-check (the offices then carry terms).

BEGIN;

CREATE TEMP TABLE _ca0517_drift ON COMMIT DROP AS
SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged
  FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;

-- Pre-check.
DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM essentials.offices o
   WHERE o.id IN ('7616b007-4e0d-4617-a80f-037ad30fc55a'::uuid, 'adccb33f-579b-4378-975a-c6762fd47eb0'::uuid) AND NOT o.is_vacant
     AND o.title IN ('Ellettsville Town Council Ward 4', 'Ellettsville Town Council Ward 5')
     AND NOT EXISTS (SELECT 1 FROM essentials.office_terms t WHERE t.office_id = o.id);
  IF n <> 2 THEN RAISE EXCEPTION 'CA_0517: only % of 2 Ellettsville Ward 4/5 offices are termless and unflagged', n; END IF;

  SELECT count(*) INTO n FROM essentials.politicians WHERE lower(full_name) IN ('dan swafford', 'daniel swafford', 'pam samples', 'pamela samples');
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0517: % politician row(s) already named Swafford/Samples: seat that row, do not add one', n; END IF;
END $$;

-- 1. The two Ellettsville members.
INSERT INTO essentials.politicians (id, full_name, first_name, last_name, is_active, source, data_source)
VALUES
  ('7a4f6799-02c2-495b-9138-c9efca56f221'::uuid, 'Dan Swafford', 'Dan', 'Swafford', true, 'ellettsville.in.us/council/ read 2026-12-05: Ward 4, 4 years, Start 01-01-2023 to 12/31/2026; Monroe County GIS Ellettsville_Wards layer names the same member | CA_0517', 'manual'),
  ('e2dd5485-59e2-4c95-8b87-15b2b03c534c'::uuid, 'Pam Samples', 'Pam', 'Samples', true, 'ellettsville.in.us/council/ read 2026-12-05: Ward 5, 4 years, Start 01-01-2023 to 12/31/2026; Monroe County GIS Ellettsville_Wards layer names the same member | CA_0517', 'manual');

CREATE TEMP TABLE _ca0517_plan (politician_id uuid PRIMARY KEY) ON COMMIT DROP;
INSERT INTO _ca0517_plan VALUES ('7a4f6799-02c2-495b-9138-c9efca56f221'::uuid), ('e2dd5485-59e2-4c95-8b87-15b2b03c534c'::uuid);

-- @incumbency-decision: gated — inserts one 2023-01-01..2026-12-31 term each for Dan Swafford (Ward 4) and Pam Samples
-- (Ward 5), both new people with no race row; no predecessor term exists to close. The two offices' 2026 race rows
-- (Andrew Henry, Marv Ulmet) carry is_incumbent false, which the new terms leave true: neither holds the seat.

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
   AND rc.politician_id IN (SELECT politician_id FROM _ca0517_plan);

-- 🔴 `o2` IS THE SCRIPT'S OWN ALIAS AND IT IS A TRAP. Never write `o2.politician_id` anywhere near
-- this block. `check:occupancy` reads `o<digits>.politician_id` as the dropped essentials.offices
-- column — that is the repo's offices alias convention — and CC_0394 turned the "static guards" job
-- red on exactly that. Here `o2` is only ever read for `chamber_id`, which is safe. Rename it to
-- something not starting with `o` if you need any other column off it.


-- 2. Seat them.
SELECT essentials.seat_officeholder('7616b007-4e0d-4617-a80f-037ad30fc55a'::uuid, '7a4f6799-02c2-495b-9138-c9efca56f221'::uuid, DATE '2023-01-01', 'ellettsville.in.us/council/ read 2026-12-05: Ward 4, 4 years, Start 01-01-2023 to 12/31/2026; Monroe County GIS Ellettsville_Wards layer names the same member | CA_0517');
SELECT essentials.seat_officeholder('adccb33f-579b-4378-975a-c6762fd47eb0'::uuid, 'e2dd5485-59e2-4c95-8b87-15b2b03c534c'::uuid, DATE '2023-01-01', 'ellettsville.in.us/council/ read 2026-12-05: Ward 5, 4 years, Start 01-01-2023 to 12/31/2026; Monroe County GIS Ellettsville_Wards layer names the same member | CA_0517');

-- Their terms end on the published date (the town page): the 2026 winners take office 2027-01-01.
UPDATE essentials.office_terms SET term_end = DATE '2026-12-31'
 WHERE office_id IN ('7616b007-4e0d-4617-a80f-037ad30fc55a'::uuid, 'adccb33f-579b-4378-975a-c6762fd47eb0'::uuid) AND term_start = DATE '2023-01-01' AND term_end IS NULL
   AND politician_id IN ('7a4f6799-02c2-495b-9138-c9efca56f221'::uuid, 'e2dd5485-59e2-4c95-8b87-15b2b03c534c'::uuid);

UPDATE essentials.offices SET is_vacant = false, vacant_since = NULL WHERE id IN ('7616b007-4e0d-4617-a80f-037ad30fc55a'::uuid, 'adccb33f-579b-4378-975a-c6762fd47eb0'::uuid);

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
  SELECT count(*) INTO v_planned FROM _ca0517_plan;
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
DECLARE n int; d record; b record;
BEGIN
  SELECT count(*) INTO n FROM (VALUES ('7616b007-4e0d-4617-a80f-037ad30fc55a'::uuid, '7a4f6799-02c2-495b-9138-c9efca56f221'::uuid), ('adccb33f-579b-4378-975a-c6762fd47eb0'::uuid, 'e2dd5485-59e2-4c95-8b87-15b2b03c534c'::uuid)) v(o, p)
   WHERE (SELECT array_agg(och.politician_id) FROM essentials.office_current_holder och WHERE och.office_id = v.o) = ARRAY[v.p];
  IF n <> 2 THEN RAISE EXCEPTION 'CA_0517: only % of 2 offices name their new holder', n; END IF;

  SELECT count(*) INTO n FROM essentials.office_terms
   WHERE office_id IN ('7616b007-4e0d-4617-a80f-037ad30fc55a'::uuid, 'adccb33f-579b-4378-975a-c6762fd47eb0'::uuid) AND term_start = DATE '2023-01-01' AND term_end = DATE '2026-12-31';
  IF n <> 2 THEN RAISE EXCEPTION 'CA_0517: only % of 2 Ellettsville terms run 2023-01-01..2026-12-31', n; END IF;

  SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged INTO d
    FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;
  SELECT * INTO b FROM _ca0517_drift;
  IF d.unflagged <> b.unflagged - 2 OR d.flagged <> b.flagged THEN
    RAISE EXCEPTION 'CA_0517: drift % / % / % -> % / % / % (expected unflagged -2, flagged unchanged)',
      b.total, b.flagged, b.unflagged, d.total, d.flagged, d.unflagged;
  END IF;

  RAISE NOTICE 'CA_0517: Swafford (W4), Samples (W5) seated; drift % / % / % -> % / % / %',
    b.total, b.flagged, b.unflagged, d.total, d.flagged, d.unflagged;
END $$;

COMMIT;
