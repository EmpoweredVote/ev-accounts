-- CA_0550_drop_politicians_bioguide_id.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-06.
--
-- =============================================================================
-- CA_0550: drop essentials.politicians.bioguide_id; the id map is the only record of bioguide ids
-- =============================================================================
-- WHY: Task ID-2b step 4 of the bill-history build-out
-- (.planning/todos/2026-12-04-bill-history-25-id2b-bioguide-readers-to-map.md); ADR 0009 § 1 (decided 2026-12-04):
-- essentials.legislative_politician_id_map (id_type 'bioguide') is the record, and the column was a copy to retire.
--   - CA_0467 (#1798) put every bioguide id into the map; CA_0496 + PR #1825 moved every reader to the map's trusted
--     rows (TRUSTED_BIOGUIDE_ROWS_SQL / trustedBioguideSql() in backend/src/lib/memberIds.ts).
--   - The condition for this step was one weekly id-health run with 0 differences. ops.job_run_log, job
--     'member-ids', finished 2026-12-06T14:02:09Z, ok: bioguide_column_differs = 0.
--
-- STATE BEFORE (read-only, prod, 2026-12-06):
--   essentials.politicians.bioguide_id  text, nullable. 601 rows non-blank, 485 rows '' (empty string), rest NULL.
--   Nothing in the database depends on it: no view (pg_depend via pg_rewrite), no index, constraint or trigger
--   (pg_depend), no function body (pg_proc.prosrc), no RLS policy (pg_policies).
--   No code on origin/master reads it (git grep, 2026-12-06): every `bioguide_id` left is an alias of a map read.
--   memberIdHealth.ts read it only when information_schema showed the column; this PR removes that comparison.
--   Other repos: only EV-prototypes/data-entry displays an optional bioguide_id field, and hides it when absent.
--
-- OLD VALUES: all 601 non-blank values are kept, in the map. The PRE-GATE below re-proves it inside this
--   transaction, with the same comparison the weekly check runs: every politician with a non-blank column has
--   exactly one map bioguide row and it equals the trimmed column, and every politician with a map bioguide row has
--   a non-blank column. If one row differs, the migration stops before the DROP. The 485 '' rows hold no value.
--   A local copy of the 601 (politician_id, full_name, bioguide_id) rows read before the drop is at
--   .planning/research/bill-history/id2b/politicians-bioguide-id-before-CA_0550.csv (workspace root, not pushed).
-- REVERSAL (restores the 601 values; the 485 '' rows come back NULL):
--   ALTER TABLE essentials.politicians ADD COLUMN bioguide_id text;
--   UPDATE essentials.politicians p SET bioguide_id = m.id_value
--     FROM essentials.legislative_politician_id_map m
--    WHERE m.politician_id = p.id AND m.id_type = 'bioguide';
--
-- GATE: pre-gate above (column = map); post-verify: the column is gone and the map still holds >= 601 bioguide rows.
--   Watched failing first (dry run, 2026-12-06): with one politician's column set to 'X000000' just before the
--   pre-gate, the run stopped on "CA_0550: 1 politician(s) whose bioguide_id column differs from the id map".
-- =============================================================================

BEGIN;

-- politicians is read on every page; take the ALTER's exclusive lock briefly or give up rather than queue.
SET LOCAL lock_timeout = '10s';

-- PRE-GATE: the column holds nothing the map lacks. Skipped when the column is already gone (re-run).
DO $$
DECLARE
  n int;
  ex text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                  WHERE table_schema = 'essentials' AND table_name = 'politicians' AND column_name = 'bioguide_id') THEN
    RAISE NOTICE 'CA_0550: essentials.politicians.bioguide_id is already gone; nothing to check';
    RETURN;
  END IF;

  EXECUTE $q$
    WITH mb AS (
      SELECT politician_id, array_agg(id_value ORDER BY id_value) AS vals
        FROM essentials.legislative_politician_id_map WHERE id_type = 'bioguide' GROUP BY politician_id
    ), side AS (
      SELECT p.id, p.full_name, nullif(btrim(p.bioguide_id), '') AS col, mb.vals
        FROM essentials.politicians p LEFT JOIN mb ON mb.politician_id = p.id
       WHERE nullif(btrim(p.bioguide_id), '') IS NOT NULL OR mb.politician_id IS NOT NULL
    ), bad AS (
      SELECT * FROM side WHERE vals IS NULL OR col IS NULL OR vals <> ARRAY[col]
    )
    SELECT (SELECT count(*) FROM bad)::int,
           (SELECT string_agg(coalesce(full_name, id::text) || ' (column ' || coalesce(col, 'empty') || ', map ' ||
                              coalesce(array_to_string(vals, ', '), 'none') || ')', '; ')
              FROM (SELECT * FROM bad ORDER BY full_name LIMIT 10) b)
  $q$ INTO n, ex;

  IF n > 0 THEN
    RAISE EXCEPTION 'CA_0550: % politician(s) whose bioguide_id column differs from the id map: %', n, ex;
  END IF;

  EXECUTE $q$ SELECT count(*)::int FROM essentials.politicians WHERE nullif(btrim(bioguide_id), '') IS NOT NULL $q$
     INTO n;
  RAISE NOTICE 'CA_0550: pre-gate passed; % non-blank column values, each equal to its map row', n;
END $$;

ALTER TABLE essentials.politicians DROP COLUMN IF EXISTS bioguide_id;

DO $$
DECLARE
  n int;
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns
              WHERE table_schema = 'essentials' AND table_name = 'politicians' AND column_name = 'bioguide_id') THEN
    RAISE EXCEPTION 'CA_0550: essentials.politicians.bioguide_id still exists';
  END IF;

  SELECT count(*)::int INTO n FROM essentials.legislative_politician_id_map WHERE id_type = 'bioguide';
  IF n < 601 THEN
    RAISE EXCEPTION 'CA_0550: the id map holds % bioguide rows; expected at least 601', n;
  END IF;
  RAISE NOTICE 'CA_0550: column dropped; id map holds % bioguide rows', n;
END $$;

COMMIT;
