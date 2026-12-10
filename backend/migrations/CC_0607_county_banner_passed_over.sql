-- CC_0607  "Keep looking": remember the options the operator passed on, and put the
--          DELETE back in its box.
--
-- Two changes to essentials.county_banner_candidates, and they hold each other up.
--
-- ══ 1. WHY `passed_over_at` EXISTS ═════════════════════════════════════════════════════════
--
-- 🔴🔴 "NEEDS ANOTHER LOOK" HAS NEVER CHANGED WHAT THE OPERATOR IS SHOWN, AND THE PAGE GIVES
-- NO SIGN OF THAT. Measured on prod 2026-12-09, on Polk County FL (12105), the one county
-- sitting at `needs_another_look` that day:
--
--   pool                    1,557 files
--   current page            Haines City Police dodge Charger · Burlington Coat Factory ·
--                           Legoland Florida 14 · Bartow Thompson Cigar Factory ·
--                           Davenport Hist Dist City Hall
--   re-choose today gives   THE SAME FIVE, 5 of 5 identical
--
-- The chooser is a pure function of the pool, so a second run over an unchanged pool returns
-- an unchanged page. The only reason a re-choice ever moved anything is that the SELECTION
-- RULES changed underneath it on 2026-12-09. With the rules stable, sending a county back and
-- re-choosing it is a no-op, and the operator opens it the next day to the same police car.
--
-- 🔴 AND NOTHING ANYWHERE RECORDED A REJECTION. `county_banner_review.rejected` is the
-- SWEEP's own reject histogram — too_small, author_absent — not a memory of what the operator
-- turned down. The two are easy to confuse and this column is the one that was missing.
--
-- ⚠ THIS IS NOT THE ARCHIVE BAND, AND THE DIFFERENCE IS LOAD-BEARING. ARCHIVED_RANK (9000,
-- import-state.ts) records "a later sweep stopped offering this", and that file is explicitly
-- allowed back: "a candidate that comes back on a later page is simply upserted back to a real
-- rank". An option the operator REJECTED must never come back. A rank cannot hold both facts,
-- so this is a column and not a fourth band.
--
-- 🟢 IT SURVIVES THE UPSERT BY CONSTRUCTION. import-state.ts's CANDIDATE_SQL names every
-- column it overwrites and this is not among them, so a re-offered reject stays rejected.
-- That is the same safety property as the SET list on REVIEW_SQL, and for the same reason.
--
-- 🟢 THE DEPTH IS THERE. Measured across all 350 stored county pools the same day:
--   313 counties (89%) hold MORE than 5 usable files, so a second page is possible
--    37 counties hold 5 or fewer — those have no second page and never will
-- A county with nothing left is `exhausted`, which is a RECORDED HUMAN DECISION (CC_0602);
-- no tool writes that status and this file does not either.
--
-- ══ 2. WHY THE DELETE GOES BACK ════════════════════════════════════════════════════════════
--
-- 🔴 WHAT THIS OVERWRITES, RECORDED HERE BECAUSE NOTHING ELSE WILL HOLD IT.
-- CC_0604 (applied to prod 2026-12-09, hours before this file) ran:
--
--     GRANT DELETE ON essentials.county_banner_candidates TO ev_api;
--
-- reversing the REVOKE that CC_0457 made on purpose. This file puts that REVOKE back. ev_api
-- keeps SELECT, INSERT and UPDATE on this table, exactly as CC_0457 left it, and the review
-- table's own REVOKE is untouched by both files.
--
-- 🔴 CC_0604 WAS WRITTEN WITHOUT KNOWING MASTER HAD ALREADY SOLVED THE SAME PROBLEM, THE
-- OTHER WAY. Two sessions reached two designs for "an option left the shortlist":
--
--   master, 2026-12-06   move it to ARCHIVED_RANK. Needs only UPDATE, loses no evidence,
--                        reversible. LIVE: 71 archived rows across 43 counties, and 13
--                        carried choices at CARRIED_CHOICE_RANK protecting a decision.
--   this branch, 12-09   DELETE it. Needs the grant above, and destroys the evidence.
--
-- master's file says so in as many words — "the obvious fix — delete the stale ones — is not
-- available and should not be" — and it carries a standing requirement of the operator's
-- (2026-12-06: "Is there any way to protect the choices I've made as a 6th option?"). The
-- archive band answers that; a DELETE cannot. So the archive band wins and the delete path is
-- retired in the same change as this file.
--
-- 🔴 AND THE TWO HALVES OF THIS FILE NEED EACH OTHER. `passed_over_at` is a memory stored on
-- the candidate row. A role that can DELETE that row can erase the memory, and nothing would
-- error — the next re-choice would simply offer the rejected photograph again. Revoking DELETE
-- is what makes the memory durable, and adding the memory is what makes the REVOKE matter
-- again. Neither is decoration for the other.
--
-- ══ SAFETY ═════════════════════════════════════════════════════════════════════════════════
--
-- NO ROW IS DELETED AND NO EXISTING VALUE IS OVERWRITTEN. The new column is added NULL on
-- every one of the existing rows, which is the truth: nobody has passed on anything yet
-- through a mechanism that records it. Idempotent — ADD COLUMN IF NOT EXISTS, CREATE INDEX IF
-- NOT EXISTS, and a REVOKE of a privilege already absent is a no-op.
--
-- RLS is untouched: this file adds no table and no policy, and ALTER TABLE ... ADD COLUMN does
-- not disturb either. The post-verify re-asserts RLS is still on anyway, because that is the
-- only belt on this schema.

ALTER TABLE essentials.county_banner_candidates
  ADD COLUMN IF NOT EXISTS passed_over_at timestamptz;

COMMENT ON COLUMN essentials.county_banner_candidates.passed_over_at IS
  'When the OPERATOR looked at this option and said no. NULL means they have not. A row with '
  'a value here is never offered again, on any later page, for this county — which is what '
  'separates it from ARCHIVED_RANK (import-state.ts), where a file a later sweep stopped '
  'offering is explicitly allowed back. Set by the review surface when the operator asks to '
  'keep looking; never by a sweep, a re-choice or an import.';

-- Reading "what has this county already rejected" is the hot path of a re-choice, and the
-- rejected rows are a small minority of the table. A partial index is the whole of it.
CREATE INDEX IF NOT EXISTS county_banner_candidates_passed_over_idx
  ON essentials.county_banner_candidates (geoid)
  WHERE passed_over_at IS NOT NULL;

-- Puts CC_0457's REVOKE back, undoing CC_0604. A no-op if the privilege is already absent.
REVOKE DELETE ON essentials.county_banner_candidates FROM ev_api;

-- ══ POST-VERIFY ════════════════════════════════════════════════════════════════════════════
-- Gates the shape this file creates, and runs two POSITIVE CONTROLS that are watched failing
-- before their pass is believed. Both roll back; this file leaves no data behind.
DO $$
DECLARE
  v_type       text;
  v_index      int;
  v_rls        boolean;
  v_can_delete boolean;
  v_can_update boolean;
  v_can_select boolean;
  v_dirty      bigint;
  v_geoid      text;
  v_title      text;
  v_marked     int;
BEGIN
  -- 1. The column exists, with the right type, and nullable.
  SELECT data_type INTO v_type
    FROM information_schema.columns
   WHERE table_schema = 'essentials' AND table_name = 'county_banner_candidates'
     AND column_name = 'passed_over_at';
  IF v_type IS DISTINCT FROM 'timestamp with time zone' THEN
    RAISE EXCEPTION 'CC_0607: passed_over_at is %, expected timestamp with time zone',
      coalesce(v_type, '<absent>');
  END IF;

  -- 2. Every existing row is NULL. A non-NULL here would mean this file invented a rejection.
  SELECT count(*) INTO v_dirty
    FROM essentials.county_banner_candidates WHERE passed_over_at IS NOT NULL;
  IF v_dirty <> 0 THEN
    RAISE EXCEPTION 'CC_0607: expected 0 rows already passed over, found %', v_dirty;
  END IF;

  -- 3. The partial index exists.
  SELECT count(*) INTO v_index FROM pg_indexes
   WHERE schemaname = 'essentials' AND tablename = 'county_banner_candidates'
     AND indexname = 'county_banner_candidates_passed_over_idx';
  IF v_index <> 1 THEN
    RAISE EXCEPTION 'CC_0607: expected the partial index, found %', v_index;
  END IF;

  -- 4. The grants are exactly what CC_0457 intended, and DELETE is gone again.
  v_can_delete := has_table_privilege('ev_api', 'essentials.county_banner_candidates', 'DELETE');
  v_can_update := has_table_privilege('ev_api', 'essentials.county_banner_candidates', 'UPDATE');
  v_can_select := has_table_privilege('ev_api', 'essentials.county_banner_candidates', 'SELECT');
  IF v_can_delete THEN
    RAISE EXCEPTION 'CC_0607: ev_api still holds DELETE — the REVOKE did not take';
  END IF;
  -- ⚠ Not decoration. Marking a row passed over is an UPDATE, so revoking too much here would
  -- break the feature this file exists for, silently, and only on the operator's next click.
  IF NOT v_can_update OR NOT v_can_select THEN
    RAISE EXCEPTION 'CC_0607: ev_api lost SELECT/UPDATE (select=%, update=%)',
      v_can_select, v_can_update;
  END IF;

  -- 5. RLS is still on. The only belt on this schema.
  SELECT relrowsecurity INTO v_rls FROM pg_class t
    JOIN pg_namespace n ON n.oid = t.relnamespace
   WHERE n.nspname = 'essentials' AND t.relname = 'county_banner_candidates';
  IF NOT v_rls THEN
    RAISE EXCEPTION 'CC_0607: RLS is off on county_banner_candidates';
  END IF;

  -- ── POSITIVE CONTROLS ────────────────────────────────────────────────────────────────────
  -- 🔴 A column that exists is not a column that can be written, and a uniform "it is all
  -- NULL" is exactly what a broken write looks like. These two prove the mechanism works,
  -- against a REAL row, and then undo themselves.
  SELECT geoid, commons_title INTO v_geoid, v_title
    FROM essentials.county_banner_candidates
   WHERE passed_over_at IS NULL
   ORDER BY geoid, commons_title
   LIMIT 1;
  IF v_geoid IS NULL THEN
    -- 🔴 A control that did not run proved nothing, and it looks exactly like a pass.
    RAISE EXCEPTION 'CC_0607: no candidate row to run the controls against';
  END IF;

  BEGIN
    -- Control A — a rejection can be recorded, and reads back.
    UPDATE essentials.county_banner_candidates
       SET passed_over_at = now()
     WHERE geoid = v_geoid AND commons_title = v_title;
    SELECT count(*) INTO v_marked
      FROM essentials.county_banner_candidates
     WHERE geoid = v_geoid AND commons_title = v_title AND passed_over_at IS NOT NULL;
    IF v_marked <> 1 THEN
      RAISE EXCEPTION 'CC_0607 CONTROL A FAILED: marked % rows, expected 1', v_marked;
    END IF;

    -- Control B — the partial index SEES it. An index on a predicate nothing matches is an
    -- index that has never been exercised, and this is the read the re-choice depends on.
    SELECT count(*) INTO v_marked
      FROM essentials.county_banner_candidates
     WHERE geoid = v_geoid AND passed_over_at IS NOT NULL;
    IF v_marked < 1 THEN
      RAISE EXCEPTION 'CC_0607 CONTROL B FAILED: the per-county read found no rejection';
    END IF;

    -- Both held. Undo them: this is the ONLY way out of this block that is not an error.
    RAISE EXCEPTION 'CC_0607__CONTROLS_PASSED__ROLLBACK';
  EXCEPTION WHEN raise_exception THEN
    -- 🔴 The subtransaction has already rolled the UPDATE back by the time we are here. Only
    -- the sentinel is survivable: a real control failure is re-raised and fails the migration.
    IF SQLERRM NOT LIKE '%CC_0607__CONTROLS_PASSED__ROLLBACK%' THEN
      RAISE;
    END IF;
  END;

  -- The undo is asserted, not assumed.
  SELECT count(*) INTO v_dirty
    FROM essentials.county_banner_candidates WHERE passed_over_at IS NOT NULL;
  IF v_dirty <> 0 THEN
    RAISE EXCEPTION 'CC_0607: the controls left % row(s) marked; they must leave none', v_dirty;
  END IF;

  RAISE NOTICE 'CC_0607 OK: passed_over_at added (0 rows marked), partial index present, '
               'ev_api = select/insert/update and NO delete, RLS on, 2 controls passed';
END $$;
