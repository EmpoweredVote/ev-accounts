BEGIN;

-- =============================================================================
-- CA_0829: Puerto Rico mayors who left office, Gurabo, Dorado and Cataño
-- =============================================================================
-- Created 2026-12-28 with Chris Andrews. Steward slot CA_0829 (CA_ = Chris Andrews).
--   seat      we showed                   left                      successor               took office
--   Gurabo    Rosachely Rivera Santana    resigned 2025-07-02       Vimarie Peña Dávila     2025-08-20
--   Dorado    Carlos A. López Rivera      died 2025-10-17           Aníbal José Torres      2025-10-29
--   Cataño    Julio Alicea Vasallo        died 2026-08-13           Hiram Torres Montalvo   2026-10-17
-- The other 75 mayors were compared with ballotpedia.org/Puerto_Rico_mayors on 2026-12-28: all still listed.
-- Each seat was empty (or held by an interim) between the two dates, so the outgoing term is closed on its own last day first.
-- None of the three successors was in our data (checked by name 2026-12-28). Party is not written for them.
-- The outgoing mayors had no contact or address rows. Their person records stay as they are.
-- OLD VALUES: the three terms below had term_end NULL, how_ended NULL.
-- ROLLBACK: delete the three terms whose source starts 'CA_0829: ' and the three politicians inserted here; set term_end and
--   how_ended to NULL on the three outgoing terms and cut their source at ' | CA_0829'.
-- NOT RE-RUNNABLE by design: P1 refuses once the seats have moved.
-- STATUS: see the PR; applied by hand with npm run db:apply-public.
-- @profile-decision: follow-up — Vimarie Peña Dávila, Aníbal José Torres, Hiram Torres Montalvo
-- =============================================================================

CREATE TEMP TABLE ca_0829_plan (office_id uuid, old_term_id uuid, old_pid uuid, old_name text, last_day date, how_ended text,
  end_src text, new_pid uuid, new_name text, first_name text, last_name text, start_date date, start_src text) ON COMMIT DROP;
INSERT INTO ca_0829_plan VALUES
  ('d7181f68-f52d-42a6-9b63-28a76943a1be', '38ea4307-a607-4684-a335-4f60581b3815', 'd873644c-789f-4b29-8ccd-d4a563827aa0', 'Rosachely Rivera Santana', DATE '2025-07-02', 'resigned', 'resignation effective 2025-07-02 (primerahora.com/noticias/gobierno-politica/notas/rosachely-rivera-renuncia-como-alcaldesa-de-gurabo/)', 'b7f0a3d2-6c41-4e58-9a27-5d13c8e4f101', 'Vimarie Peña Dávila', 'Vimarie', 'Peña Dávila', DATE '2025-08-20', 'CEE 2025 special election for mayor of Gurabo; took over the office 2025-08-20 (metro.pr/noticias/2025/08/20/vimarie-pena-davila-comienza-oficialmente-sus-funciones-como-alcaldesa-de-gurabo/)'),
  ('b81527e5-48c9-40a3-b4ed-db971d71590a', '26888084-fe8c-4f30-bb5c-d0fc3d5dcab8', '4eb7db0a-8751-41c6-b544-fd844a642844', 'Carlos A. López Rivera', DATE '2025-10-17', 'died', 'died in office 2025-10-17 (Senado de Puerto Rico, R. del S. 346, 2025-10-20)', 'b7f0a3d2-6c41-4e58-9a27-5d13c8e4f102', 'Aníbal José Torres', 'Aníbal José', 'Torres', DATE '2025-10-29', 'certified mayor 2025-10-29 as the only candidate (primerahora.com/noticias/gobierno-politica/notas/anibal-jose-torres-se-convierte-en-el-nuevo-alcalde-de-dorado/)'),
  ('0a1ee506-0387-4ec0-9473-2e3d1922f845', '13c64cf2-d94f-4942-a27f-59d4511e8e2d', '682e258c-b13e-49e3-abd6-d3b725ad9f5d', 'Julio Alicea Vasallo', DATE '2026-08-13', 'died', 'died in office 2026-08-13 (primerahora.com, 2026-08-13)', 'b7f0a3d2-6c41-4e58-9a27-5d13c8e4f103', 'Hiram Torres Montalvo', 'Hiram', 'Torres Montalvo', DATE '2026-10-17', 'CEE 2026 special election for mayor of Cataño; took the oath 2026-10-17 (metro.pr/noticias/2026/10/18/hiram-torres-montalvo-juramenta-como-alcalde-de-catano)');

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM ca_0829_plan pl
    JOIN essentials.offices o ON o.id = pl.office_id AND NOT o.is_vacant AND o.vacant_since IS NULL
    JOIN essentials.office_terms t ON t.id = pl.old_term_id AND t.office_id = pl.office_id AND t.politician_id = pl.old_pid AND t.term_end IS NULL
    JOIN essentials.politicians p ON p.id = pl.old_pid AND p.full_name = pl.old_name;
  IF n <> 3 THEN RAISE EXCEPTION 'CA_0829 P1: % of 3 seats are held as the header records', n; END IF;
END $$;

INSERT INTO essentials.politicians (id, full_name, first_name, last_name, is_active, source)
SELECT new_pid, new_name, first_name, last_name, true, start_src || ' (CA_0829)' FROM ca_0829_plan;

CREATE TEMP TABLE ca_0829_people ON COMMIT DROP AS
SELECT old_pid AS politician_id FROM ca_0829_plan UNION SELECT new_pid FROM ca_0829_plan;

-- @incumbency-decision: gated — closes 3 mayors' terms and opens 3; the guard compares every race row of all six people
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
   AND rc.politician_id IN (SELECT politician_id FROM ca_0829_people);


UPDATE essentials.office_terms t
   SET term_end = pl.last_day, how_ended = pl.how_ended, source = t.source || ' | CA_0829: ' || pl.end_src
  FROM ca_0829_plan pl WHERE t.id = pl.old_term_id;

SELECT essentials.seat_officeholder(pl.office_id, pl.new_pid, pl.start_date, 'CA_0829: ' || pl.start_src, 'elected', 'day')
  FROM ca_0829_plan pl;

DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM ca_0829_people;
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
  SELECT count(*) INTO n FROM ca_0829_plan pl
    JOIN essentials.office_current_holder och ON och.office_id = pl.office_id AND och.politician_id = pl.new_pid
         AND och.term_start = pl.start_date
    JOIN essentials.office_terms t ON t.id = pl.old_term_id AND t.term_end = pl.last_day AND t.how_ended = pl.how_ended;
  IF n <> 3 THEN RAISE EXCEPTION 'CA_0829 P2: % of 3 seats moved', n; END IF;
END $$;

COMMIT;
