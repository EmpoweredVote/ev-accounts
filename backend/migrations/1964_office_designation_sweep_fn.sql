-- 1964_office_designation_sweep_fn.sql
--
-- essentials.sweep_office_designations(): makes offices.title agree with the dated windows in
-- essentials.office_designations (migration 1963). FUNCTION ONLY. Nothing calls it yet; the schedule is a later file.
--
-- FOR EACH OFFICE THAT HAS DESIGNATION ROWS, in this order:
--   0. Guard. If the current title is not one the office's own rows can explain (a base_title, or a composed
--      `base_title (designation)`), leave it alone and count a conflict. Somebody else's edit is never overwritten.
--      The guard looks at ALL of the office's rows, so Vice Mayor -> Mayor on one seat is not a conflict.
--   1. Expire. If the title shows a designation whose window is not open today, go back to that row's base_title.
--   2. Apply. If a window is open today, show `base_title (designation)`.
-- A run that finds every title right writes no title, and still writes its log row: the assert reads "no new row" as
-- "the job stopped".
--
-- WHEN A WINDOW IS OPEN: effective_from <= today <= effective_end, where effective_end is expires_after, or for a
-- `holdover` row the EARLIER of
--   * expires_after + 90 days. Past that, our picture of the city is wrong and the title should come down;
--   * the day before a successor row begins (same seat, or same designation in the same government). "Serves until a
--     successor is chosen" ends when one is. Without this the site would show two Mayors for up to 90 days.
--
-- A SEAT THAT CHANGED HANDS. An open row naming a politician who no longer holds the seat is treated as closed (the
-- title goes back to the plain seat title) AND counted as a conflict on every run until a person ends the row. Rows
-- whose window is over are not checked: a past Mayor who has left the council is ordinary history.
--
-- Dates are UTC (CURRENT_DATE), so a window closes at about 4-5pm Pacific on its last day.
--
-- Design: docs/superpowers/specs/2026-12-27-rotating-designation-expiry-design.md, section 7.2.
-- Verify: backend/scripts/verify-office-designation-sweep.sql
-- ROLLBACK: DROP FUNCTION essentials.sweep_office_designations();
--
-- No @incumbency-decision line: this file does not write essentials.office_terms.

BEGIN;

CREATE FUNCTION essentials.sweep_office_designations()
RETURNS essentials.office_designation_sweeps
LANGUAGE plpgsql SET search_path TO 'essentials', 'pg_catalog'
AS $function$
DECLARE
  v_office    record;
  v_shown     essentials.office_designations%rowtype;  -- the row whose composed title is on the seat now
  v_open      essentials.office_designations%rowtype;  -- the row whose window is open today
  v_title     text;
  v_target    text;
  v_conflict  boolean;
  v_changed   boolean;
  v_applied   integer := 0;
  v_expired   integer := 0;
  v_unchanged integer := 0;
  v_conflicts integer := 0;
  v_detail    text;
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

    -- 0. Guard.
    IF NOT EXISTS (
      SELECT 1 FROM essentials.office_designations d
       WHERE d.office_id = v_office.id
         AND v_title IN (d.base_title, d.base_title || ' (' || d.designation || ')')
    ) THEN
      v_conflicts := v_conflicts + 1;
      v_detail := concat_ws('; ', v_detail, format('%s, office %s: title %L is not one its designation rows explain, left alone',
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
      v_detail := concat_ws('; ', v_detail, format('%s, office %s: designated %s but politician %s no longer holds the seat, title withdrawn',
        v_office.government, v_office.id, v_open.designation, v_open.politician_id));
      v_open := NULL;
    END IF;

    v_target := v_open.base_title || ' (' || v_open.designation || ')';  -- NULL when no window is open

    -- 1. Expire.
    SELECT d.* INTO v_shown
      FROM essentials.office_designations d
     WHERE d.office_id = v_office.id
       AND d.base_title || ' (' || d.designation || ')' = v_title
     LIMIT 1;
    IF FOUND AND v_title IS DISTINCT FROM v_target THEN
      v_title := v_shown.base_title;
      UPDATE essentials.offices SET title = v_title WHERE id = v_office.id;
      v_expired := v_expired + 1;
      v_changed := true;
    END IF;

    -- 2. Apply.
    IF v_target IS NOT NULL AND v_title <> v_target THEN
      UPDATE essentials.offices SET title = v_target WHERE id = v_office.id;
      v_applied := v_applied + 1;
      v_changed := true;
    END IF;

    IF v_conflict THEN
      v_conflicts := v_conflicts + 1;
    ELSIF NOT v_changed THEN
      v_unchanged := v_unchanged + 1;
    END IF;
  END LOOP;

  INSERT INTO essentials.office_designation_sweeps (ok, applied, expired, unchanged, conflicts, detail)
  VALUES (v_conflicts = 0, v_applied, v_expired, v_unchanged, v_conflicts, v_detail)
  RETURNING * INTO v_log;
  RETURN v_log;
END;
$function$;

COMMENT ON FUNCTION essentials.sweep_office_designations() IS
  'Makes offices.title agree with the dated windows in office_designations. Refuses any title it cannot explain. Always writes one office_designation_sweeps row.';

REVOKE ALL ON FUNCTION essentials.sweep_office_designations() FROM PUBLIC;

COMMIT;
