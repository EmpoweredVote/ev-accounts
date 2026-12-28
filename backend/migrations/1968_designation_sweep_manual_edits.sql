-- 1968_designation_sweep_manual_edits.sql
--
-- Makes essentials.sweep_office_designations() (migration 1964) leave a person's title edit alone. 1964 promised that
-- and did not do it. Measured on production 2026-12-28, rolled back:
--   * a sitting Mayor's title set to `Council Member` by hand was put back to `Council Member (Mayor)`, with ok = true;
--   * `Council Member (Mayor)` written by hand after a window lapsed was stripped, with ok = true.
-- Nothing was scheduled, so neither ever happened to real data.
--
-- THE FIX. Each designation row remembers what the sweep last did with its title (`title_state`):
--   NULL = never handled, 'shown' = the sweep showed it or found it shown, 'withdrawn' = the sweep took it down.
-- A plain title while the open row is 'shown', or a designation on the seat while every row for it is 'withdrawn',
-- can only be somebody's edit. The sweep leaves it alone and counts a conflict, so the assert names it.
--   TO ACCEPT THE EDIT: end the designation row (expires_after), or add a row for the new designation.
--   TO REFUSE THE EDIT: set the title back by hand, or set title_state to NULL and let the sweep do it.
--
-- ALSO: `detail` now records every title change as old -> new (conflicts first). And the table refuses infinite dates,
-- which would never expire, and blank designations or base titles.
--
-- PRE-IMAGE 2026-12-28 as `postgres`: 2 designation rows (Culver City), both finite and non-blank; offices.title had
-- no comment.
--
-- Verify: backend/scripts/verify-office-designation-sweep-1968.sql (replaces 1964's script; keeps its 18 cases).
-- ROLLBACK: re-run the CREATE FUNCTION from 1964 as CREATE OR REPLACE, then drop title_state and the two constraints.
--
-- No @incumbency-decision line: this file does not write essentials.office_terms.

BEGIN;

ALTER TABLE essentials.office_designations
  ADD COLUMN title_state text NULL,
  ADD CONSTRAINT office_designations_title_state_ck CHECK (title_state IN ('shown', 'withdrawn')),
  ADD CONSTRAINT office_designations_finite_ck CHECK (isfinite(effective_from) AND isfinite(expires_after)),
  ADD CONSTRAINT office_designations_not_blank_ck CHECK (btrim(designation) <> '' AND btrim(base_title) <> '');

COMMENT ON COLUMN essentials.office_designations.title_state IS
  'Written by sweep_office_designations(): shown or withdrawn, NULL if never handled. How it tells a person''s title edit from its own.';
COMMENT ON COLUMN essentials.offices.title IS
  'The seat as the ballot elects it. If the seat has an office_designations row, change that row, not the "(Mayor)" part of this title.';

CREATE OR REPLACE FUNCTION essentials.sweep_office_designations()
RETURNS essentials.office_designation_sweeps
LANGUAGE plpgsql SET search_path TO 'essentials', 'pg_catalog'
AS $function$
DECLARE
  v_office    record;
  v_open      essentials.office_designations%rowtype;  -- the row whose window is open today
  v_title     text;
  v_target    text;
  v_base      text;     -- base_title of the designation on the seat now; NULL when the title is plain
  v_own       boolean;  -- false when every row for that designation was already withdrawn
  v_conflict  boolean;
  v_changed   boolean;
  v_applied   integer := 0;
  v_expired   integer := 0;
  v_unchanged integer := 0;
  v_conflicts integer := 0;
  v_problems  text;
  v_changes   text;
  v_log       essentials.office_designation_sweeps;
BEGIN
  FOR v_office IN
    SELECT o.id, o.title, g.name AS government
      FROM essentials.offices o
      LEFT JOIN essentials.chambers c ON c.id = o.chamber_id
      LEFT JOIN essentials.governments g ON g.id = c.government_id
     WHERE EXISTS (SELECT 1 FROM essentials.office_designations d WHERE d.office_id = o.id)
     ORDER BY o.id
       FOR UPDATE OF o
  LOOP
    v_title := v_office.title;
    v_conflict := false;
    v_changed := false;

    -- 0a. Guard: a title none of the seat's rows explain.
    IF NOT EXISTS (
      SELECT 1 FROM essentials.office_designations d
       WHERE d.office_id = v_office.id
         AND v_title IN (d.base_title, d.base_title || ' (' || d.designation || ')')
    ) THEN
      v_conflicts := v_conflicts + 1;
      v_problems := concat_ws('; ', v_problems, format('%s, office %s: title %L is not one its designation rows explain, left alone',
        v_office.government, v_office.id, v_title));
      CONTINUE;
    END IF;

    SELECT d.* INTO v_open
      FROM essentials.office_designations d
     WHERE d.office_id = v_office.id
       AND d.effective_from <= CURRENT_DATE
       AND CURRENT_DATE <= CASE WHEN d.holdover THEN least(
             d.expires_after + 90,
             (SELECT min(n.effective_from) - 1
                FROM essentials.office_designations n
               WHERE n.effective_from > d.expires_after
                 AND (n.office_id = d.office_id
                      OR (n.government_id = d.government_id AND n.designation = d.designation))))
           ELSE d.expires_after END
     ORDER BY d.effective_from DESC
     LIMIT 1;

    IF v_open.politician_id IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM essentials.current_office_holders h
       WHERE h.office_id = v_office.id AND h.politician_id = v_open.politician_id
    ) THEN
      v_conflict := true;
      v_problems := concat_ws('; ', v_problems, format('%s, office %s: designated %s but politician %s no longer holds the seat, title withdrawn',
        v_office.government, v_office.id, v_open.designation, v_open.politician_id));
      v_open := NULL;
    END IF;

    v_target := v_open.base_title || ' (' || v_open.designation || ')';  -- NULL when no window is open

    SELECT min(d.base_title), bool_or(d.title_state IS DISTINCT FROM 'withdrawn') INTO v_base, v_own
      FROM essentials.office_designations d
     WHERE d.office_id = v_office.id
       AND d.base_title || ' (' || d.designation || ')' = v_title;

    -- 0b. Guard: a title a person changed after the sweep last handled it.
    IF v_title IS DISTINCT FROM v_target
       AND ((v_base IS NULL AND v_open.title_state = 'shown') OR (v_base IS NOT NULL AND NOT v_own)) THEN
      v_conflicts := v_conflicts + 1;
      v_problems := concat_ws('; ', v_problems, format('%s, office %s: title was changed by hand to %L, left alone (its rows say %L); update office_designations to match',
        v_office.government, v_office.id, v_title, coalesce(v_target, 'no designation today')));
      CONTINUE;
    END IF;

    -- 1. Expire.
    IF v_base IS NOT NULL AND v_title IS DISTINCT FROM v_target THEN
      UPDATE essentials.offices SET title = v_base WHERE id = v_office.id;
      UPDATE essentials.office_designations d SET title_state = 'withdrawn'
       WHERE d.office_id = v_office.id AND d.base_title || ' (' || d.designation || ')' = v_title;
      v_title := v_base;
      v_expired := v_expired + 1;
      v_changed := true;
    END IF;

    -- 2. Apply.
    IF v_target IS NOT NULL THEN
      IF v_title <> v_target THEN
        UPDATE essentials.offices SET title = v_target WHERE id = v_office.id;
        v_title := v_target;
        v_applied := v_applied + 1;
        v_changed := true;
      END IF;
      UPDATE essentials.office_designations SET title_state = 'shown'
       WHERE id = v_open.id AND title_state IS DISTINCT FROM 'shown';
    END IF;

    IF v_changed THEN
      v_changes := concat_ws('; ', v_changes, format('%s, office %s: %L -> %L', v_office.government, v_office.id, v_office.title, v_title));
    END IF;
    IF v_conflict THEN
      v_conflicts := v_conflicts + 1;
    ELSIF NOT v_changed THEN
      v_unchanged := v_unchanged + 1;
    END IF;
  END LOOP;

  INSERT INTO essentials.office_designation_sweeps (ok, applied, expired, unchanged, conflicts, detail)
  VALUES (v_conflicts = 0, v_applied, v_expired, v_unchanged, v_conflicts,
          nullif(concat_ws('; ', v_problems, 'changed: ' || v_changes), ''))
  RETURNING * INTO v_log;
  RETURN v_log;
END;
$function$;

REVOKE ALL ON FUNCTION essentials.sweep_office_designations() FROM PUBLIC;

COMMIT;
