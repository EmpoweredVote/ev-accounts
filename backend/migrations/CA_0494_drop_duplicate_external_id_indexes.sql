-- CA_0494_drop_duplicate_external_id_indexes.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-05.
--
-- =============================================================================
-- CA_0494: drop the duplicate unique indexes on external_id (politicians, chambers, districts)
-- =============================================================================
-- WHY: follow-up to Task ID-7 of the bill-history build-out (ADR 0009 § 2; local note
-- .planning/research/bill-history/politicians-external-id.md). The retired Go server's GORM model created
-- external_id with `gorm:"uniqueIndex"`, later migrations added the same rule again under other names, and now
-- politicians carries three identical unique indexes and chambers and districts two each. Every write pays for
-- all of them and nothing gains from the copies.
--
-- STATE BEFORE (read-only, prod, 2026-12-05), from pg_indexes / pg_constraint / pg_stat_user_indexes:
--   politicians (all three: CREATE UNIQUE INDEX … USING btree (external_id))
--     essentials_politicians_external_id_key   backs the UNIQUE CONSTRAINT of the same name (migration 191). KEPT.
--                                              idx_scan 0, 3016 kB
--     idx_politicians_external_id              bare index. DROPPED. idx_scan 1628, 2200 kB
--     idx_essentials_politicians_external_id   bare index. DROPPED. idx_scan 0, 2264 kB
--   chambers (both: CREATE UNIQUE INDEX … USING btree (external_id); no constraint)
--     idx_essentials_chambers_external_id      KEPT (idx_scan 1). 64 kB
--     idx_chambers_external_id                 DROPPED (idx_scan 0). 64 kB
--   districts (both: CREATE UNIQUE INDEX … USING btree (external_id); no constraint)
--     idx_districts_external_id                KEPT (idx_scan 375). 184 kB
--     idx_essentials_districts_external_id     DROPPED (idx_scan 0). 192 kB
--   On politicians the kept index is the constraint, not the one the planner happened to use: the indexes are
--   identical, so the planner moves to the one that stays. Every writer uses an inferred ON CONFLICT (external_id),
--   which any of them satisfies. git grep (2026-12-05) finds no code naming a dropped index; the only name in use is
--   the constraint's (migration 191). An ON CONFLICT ON CONSTRAINT can only name a constraint, never a bare index.
--
-- WHAT THIS DOES: four DROP INDEX statements. No row is written, so there are no old values to record; the dropped
--   definitions are above.
-- REVERSAL:
--   CREATE UNIQUE INDEX idx_politicians_external_id ON essentials.politicians USING btree (external_id);
--   CREATE UNIQUE INDEX idx_essentials_politicians_external_id ON essentials.politicians USING btree (external_id);
--   CREATE UNIQUE INDEX idx_chambers_external_id ON essentials.chambers USING btree (external_id);
--   CREATE UNIQUE INDEX idx_essentials_districts_external_id ON essentials.districts USING btree (external_id);
--
-- GATE (post-verify, below): the four are gone; exactly one unique external_id index remains on each table, and it
--   is the named one; on each table a positive control sets one row's external_id to another row's value and
--   requires a unique_violation (in its own sub-block, so nothing survives). The only trigger on the three tables is
--   politicians_name_duplicate_guard, BEFORE INSERT, so the controls' UPDATEs fire nothing. Watched failing first
--   (2026-12-05): the dry run with the chambers DROP line removed stopped on "CA_0494: idx_chambers_external_id still
--   exists"; the dry run with the politicians control set to a fresh value stopped on "CA_0494: politicians accepted
--   a duplicate external_id".
-- =============================================================================

BEGIN;

-- The tables are small (politicians ~94k rows); each drop takes a brief exclusive lock. Give up rather than queue.
SET LOCAL lock_timeout = '10s';

DROP INDEX IF EXISTS essentials.idx_politicians_external_id;
DROP INDEX IF EXISTS essentials.idx_essentials_politicians_external_id;
DROP INDEX IF EXISTS essentials.idx_chambers_external_id;
DROP INDEX IF EXISTS essentials.idx_essentials_districts_external_id;

DO $$
DECLARE
  t text;
  kept text;
  n int;
  a record;
  b record;
  refused boolean;
BEGIN
  FOREACH t IN ARRAY ARRAY['idx_politicians_external_id', 'idx_essentials_politicians_external_id',
                           'idx_chambers_external_id', 'idx_essentials_districts_external_id'] LOOP
    IF to_regclass('essentials.' || t) IS NOT NULL THEN
      RAISE EXCEPTION 'CA_0494: % still exists', t;
    END IF;
  END LOOP;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conrelid = 'essentials.politicians'::regclass
       AND conname = 'essentials_politicians_external_id_key' AND contype = 'u'
       AND pg_get_constraintdef(oid) = 'UNIQUE (external_id)') THEN
    RAISE EXCEPTION 'CA_0494: the UNIQUE constraint essentials_politicians_external_id_key is missing';
  END IF;

  FOR t, kept IN VALUES ('politicians', 'essentials_politicians_external_id_key'),
                        ('chambers',    'idx_essentials_chambers_external_id'),
                        ('districts',   'idx_districts_external_id') LOOP
    SELECT count(*) INTO n FROM pg_indexes
     WHERE schemaname = 'essentials' AND tablename = t
       AND indexdef LIKE 'CREATE UNIQUE INDEX % USING btree (external_id)';
    IF n <> 1 THEN
      RAISE EXCEPTION 'CA_0494: % has % unique external_id indexes, expected 1', t, n;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname = 'essentials' AND tablename = t AND indexname = kept
                     AND indexdef LIKE 'CREATE UNIQUE INDEX % USING btree (external_id)') THEN
      RAISE EXCEPTION 'CA_0494: % lost its kept index %', t, kept;
    END IF;
  END LOOP;

  -- Positive controls: a second row taking an existing external_id must still be refused.
  SELECT id, external_id INTO a FROM essentials.politicians WHERE external_id IS NOT NULL ORDER BY external_id LIMIT 1;
  SELECT id, external_id INTO b FROM essentials.politicians WHERE external_id IS NOT NULL ORDER BY external_id DESC LIMIT 1;
  refused := false;
  BEGIN
    UPDATE essentials.politicians SET external_id = a.external_id WHERE id = b.id;
  EXCEPTION WHEN unique_violation THEN refused := true;
  END;
  IF NOT refused THEN RAISE EXCEPTION 'CA_0494: politicians accepted a duplicate external_id'; END IF;

  SELECT id, external_id INTO a FROM essentials.chambers WHERE external_id IS NOT NULL ORDER BY external_id LIMIT 1;
  SELECT id, external_id INTO b FROM essentials.chambers WHERE external_id IS NOT NULL ORDER BY external_id DESC LIMIT 1;
  refused := false;
  BEGIN
    UPDATE essentials.chambers SET external_id = a.external_id WHERE id = b.id;
  EXCEPTION WHEN unique_violation THEN refused := true;
  END;
  IF NOT refused THEN RAISE EXCEPTION 'CA_0494: chambers accepted a duplicate external_id'; END IF;

  SELECT id, external_id INTO a FROM essentials.districts WHERE external_id IS NOT NULL ORDER BY external_id LIMIT 1;
  SELECT id, external_id INTO b FROM essentials.districts WHERE external_id IS NOT NULL ORDER BY external_id DESC LIMIT 1;
  refused := false;
  BEGIN
    UPDATE essentials.districts SET external_id = a.external_id WHERE id = b.id;
  EXCEPTION WHEN unique_violation THEN refused := true;
  END;
  IF NOT refused THEN RAISE EXCEPTION 'CA_0494: districts accepted a duplicate external_id'; END IF;

  RAISE NOTICE 'CA_0494: 4 duplicate external_id indexes dropped; one kept per table; duplicates refused on all three';
END $$;

COMMIT;
