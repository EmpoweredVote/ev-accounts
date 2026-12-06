-- CA_0491_drop_duplicate_id_map_index.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-05.
--
-- =============================================================================
-- CA_0491: drop idx_leg_id_map, an exact duplicate of uq_leg_pol_id_map
-- =============================================================================
-- WHY: Task ID-6 of the bill-history build-out (.planning/todos/2026-12-03-bill-history-23-id6-id-health-check.md),
-- side finding of ID-4 (CA_0480 header). essentials.legislative_politician_id_map carries two identical unique
-- indexes on (politician_id, id_type, id_value). Every insert pays for both, and nothing gains from the second.
--
-- STATE BEFORE (read-only, prod, 2026-12-05), from pg_indexes / pg_constraint:
--   uq_leg_pol_id_map         CREATE UNIQUE INDEX uq_leg_pol_id_map ON essentials.legislative_politician_id_map
--                             USING btree (politician_id, id_type, id_value)
--                             -- backs the UNIQUE CONSTRAINT uq_leg_pol_id_map (pg_constraint contype 'u'). KEPT.
--   idx_leg_id_map            CREATE UNIQUE INDEX idx_leg_id_map ON essentials.legislative_politician_id_map
--                             USING btree (politician_id, id_type, id_value)
--                             -- a bare index; no row in pg_constraint. DROPPED HERE.
--   uq_leg_id_map_type_value  CREATE UNIQUE INDEX uq_leg_id_map_type_value ON essentials.legislative_politician_id_map
--                             USING btree (id_type, id_value)
--                             -- one id names one person (CA_0401). KEPT.
--   No code names either duplicate (git grep, 2026-12-05): every writer uses ON CONFLICT (politician_id, id_type,
--   id_value) or no ON CONFLICT at all, and an inferred ON CONFLICT is satisfied by the constraint that stays.
--   An ON CONFLICT ON CONSTRAINT can only name the constraint (uq_leg_pol_id_map), never the bare index.
--
-- WHAT THIS DOES: DROP INDEX idx_leg_id_map. No row is written, so there are no old values to record; the dropped
--   index's definition is above.
-- REVERSAL: CREATE UNIQUE INDEX idx_leg_id_map ON essentials.legislative_politician_id_map
--             USING btree (politician_id, id_type, id_value);
--
-- GATE (post-verify, below): idx_leg_id_map is gone; uq_leg_pol_id_map is still a UNIQUE constraint on the three
--   columns; uq_leg_id_map_type_value is still a unique index on (id_type, id_value); and a positive control inside
--   the gate inserts a copy of an existing row and requires a unique_violation (in its own sub-block, so nothing
--   survives). Watched failing first (2026-12-05): the dry run with the DROP line removed stopped on
--   "CA_0491: idx_leg_id_map still exists"; the dry run with the control's INSERT changed to a fresh value stopped on
--   "CA_0491: a duplicate (politician_id, id_type, id_value) was ACCEPTED".
-- =============================================================================

BEGIN;

-- The table is small (~10k rows); the drop takes a brief exclusive lock. Give up rather than queue.
SET LOCAL lock_timeout = '10s';

DROP INDEX IF EXISTS essentials.idx_leg_id_map;

DO $$
DECLARE
  r record;
  refused boolean := false;
BEGIN
  IF to_regclass('essentials.idx_leg_id_map') IS NOT NULL THEN
    RAISE EXCEPTION 'CA_0491: idx_leg_id_map still exists';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conrelid = 'essentials.legislative_politician_id_map'::regclass
       AND conname = 'uq_leg_pol_id_map' AND contype = 'u'
       AND pg_get_constraintdef(oid) = 'UNIQUE (politician_id, id_type, id_value)') THEN
    RAISE EXCEPTION 'CA_0491: the UNIQUE constraint uq_leg_pol_id_map (politician_id, id_type, id_value) is missing';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes
     WHERE schemaname = 'essentials' AND tablename = 'legislative_politician_id_map'
       AND indexname = 'uq_leg_id_map_type_value'
       AND indexdef LIKE 'CREATE UNIQUE INDEX % USING btree (id_type, id_value)') THEN
    RAISE EXCEPTION 'CA_0491: the unique index uq_leg_id_map_type_value (id_type, id_value) is missing';
  END IF;

  -- Positive control: a copy of an existing row must still be refused.
  SELECT politician_id, id_type, id_value INTO r FROM essentials.legislative_politician_id_map LIMIT 1;
  IF r.politician_id IS NULL THEN
    RAISE EXCEPTION 'CA_0491: the id map is empty; the control has nothing to copy';
  END IF;
  BEGIN
    INSERT INTO essentials.legislative_politician_id_map (politician_id, id_type, id_value, match_method)
    VALUES (r.politician_id, r.id_type, r.id_value, 'manual');
  EXCEPTION WHEN unique_violation THEN
    refused := true;
  END;
  IF NOT refused THEN
    RAISE EXCEPTION 'CA_0491: a duplicate (politician_id, id_type, id_value) was ACCEPTED';
  END IF;

  RAISE NOTICE 'CA_0491: idx_leg_id_map dropped; uq_leg_pol_id_map and uq_leg_id_map_type_value kept; duplicate refused';
END $$;

COMMIT;
