-- CC_0581 — essentials.geofence_boundaries: add the `namelsad` column.
--
-- 🔴 RUN THIS BEFORE CC_0582, WHICH FILLS IT.
--
-- WHY THIS IS A FILE OF ITS OWN
-- -----------------------------
-- `essentials.geofence_boundaries` is owned by `postgres`, and the normal apply tool
-- (`backend/scripts/apply-migration-file.mjs`) connects as `ev_api`, which holds `arwd`
-- but is not the owner — so `ALTER TABLE` fails there with "must be owner of table
-- geofence_boundaries". Measured 2026-12-02 by dry-running CC_0582 with the two
-- statements still in it. Per backend/migrations/CLAUDE.md, a migration `ev_api`
-- cannot run is applied through the Supabase MCP, which connects privileged — so the
-- DDL is split out here and the 13,604-row DML stays in CC_0582, where the ordinary
-- tool can run it. One migration per file; two files, two slots.
--
-- WHAT THE COLUMN IS FOR
-- ----------------------
-- CC_0582 moves the voter-facing `name` for G4110 places from TIGER's NAMELSAD
-- ("Tucson city") to TIGER's NAME ("Tucson"). This column keeps the value that
-- migration overwrites, per row, so the overwrite stays reversible and its premise
-- stays checkable:
--
--   UPDATE essentials.geofence_boundaries SET name = namelsad
--   WHERE mtfcc='G4110' AND namelsad IS NOT NULL;
--
-- OVERWRITES NOTHING. This file only adds a nullable column; no existing value changes,
-- so there is no prior value to record here. CC_0582 records what it overwrites.
--
-- ⚠ NO RLS OR GRANT WORK IS OWED. This creates no table and no view — it adds a column
-- to a table that already exists in `essentials`, with policies already on it. Nothing
-- in `public` is touched.
--
-- ⚠ CC_0511 does NOT apply here. The geofence_version trigger fires on INSERT, UPDATE,
-- DELETE and TRUNCATE of rows. `ALTER TABLE ... ADD COLUMN` with no default rewrites no
-- rows and fires no row trigger, so this file owes no geo_overlap_pairs warm-up.
-- CC_0582 does, and says so.
--
-- Author: Chris Cantrell. Slot CC_0581 reserved via steward.claim_migration_slot.

BEGIN;

ALTER TABLE essentials.geofence_boundaries
  ADD COLUMN IF NOT EXISTS namelsad text;

COMMENT ON COLUMN essentials.geofence_boundaries.namelsad IS
  'TIGER NAMELSAD — the Census name WITH its legal/statistical area description '
  '("Tucson city", "Fishers town"). CC_0582 moved the voter-facing `name` column to '
  'TIGER NAME ("Tucson", "Fishers") and parked the value it overwrote here. '
  'G4110 places only; null for every other layer.';

DO $$
DECLARE
  v_exists int;
BEGIN
  SELECT count(*) INTO v_exists
  FROM information_schema.columns
  WHERE table_schema='essentials' AND table_name='geofence_boundaries' AND column_name='namelsad';
  IF v_exists <> 1 THEN
    RAISE EXCEPTION 'CC_0581: namelsad column not present after ALTER (found %)', v_exists;
  END IF;
  RAISE NOTICE 'CC_0581 OK: essentials.geofence_boundaries.namelsad exists. Now run CC_0582.';
END $$;

COMMIT;
