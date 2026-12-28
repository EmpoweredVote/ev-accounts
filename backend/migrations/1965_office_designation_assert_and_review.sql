-- 1965_office_designation_assert_and_review.sql
--
-- Two read-only checks over the designation sweep (migrations 1963 and 1964). FUNCTIONS ONLY; the schedule is a
-- later file.
--
--   assert_last_office_designation_sweep_ok()  JOB HEALTH. Raises when no sweep was ever recorded, the newest is over
--       36 hours old, or the newest met something it could not explain. Same shape as
--       treasury.assert_last_frozen_invariant_ok().
--   review_office_designations()               OWED WORK. Lists each designation whose window has closed with no
--       successor recorded. Returns rows; never raises.
--
-- THEY ARE SEPARATE ON PURPOSE. "Next year's Mayor has not been written down yet" is a yearly to-do. It must not make
-- a healthy job look broken.
--
-- WHAT COUNTS AS A SUCCESSOR. A later row for the same designation in the same GOVERNMENT, whichever seat it is on,
-- even if it has not started yet. Asking per seat would list every former Mayor for ever, because the title moves to
-- another seat. It also still lists Vice Mayor when the Vice Mayor becomes Mayor and nobody recorded the new one.
-- A `holdover` row is listed from its projected date, while its title is still shown.
--
-- Design: docs/superpowers/specs/2026-12-27-rotating-designation-expiry-design.md, sections 7.3 and 7.7.
-- Verify: backend/scripts/verify-office-designation-assert.sql
-- ROLLBACK: DROP FUNCTION essentials.assert_last_office_designation_sweep_ok();
--           DROP FUNCTION essentials.review_office_designations();
--
-- No @incumbency-decision line: this file does not write essentials.office_terms.

BEGIN;

CREATE FUNCTION essentials.assert_last_office_designation_sweep_ok()
RETURNS void
LANGUAGE plpgsql SET search_path TO 'essentials', 'pg_catalog'
AS $function$
DECLARE v_last essentials.office_designation_sweeps%rowtype;
BEGIN
  SELECT * INTO v_last FROM essentials.office_designation_sweeps ORDER BY ran_at DESC, id DESC LIMIT 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'designation sweep: no run has ever been recorded. INCONCLUSIVE, not a pass.';
  END IF;
  IF v_last.ran_at < now() - interval '36 hours' THEN
    RAISE EXCEPTION 'designation sweep: the newest run is from %, over 36 hours old. The ev-designation-sweep pg_cron job has stopped.',
      v_last.ran_at;
  END IF;
  IF NOT v_last.ok THEN
    RAISE EXCEPTION 'designation sweep NOT OK (run at %), % conflict(s): %. Fix the seat title or its office_designations row, then run SELECT essentials.sweep_office_designations().',
      v_last.ran_at, v_last.conflicts, v_last.detail;
  END IF;
END;
$function$;

CREATE FUNCTION essentials.review_office_designations()
RETURNS TABLE (office_id uuid, government_name text, designation text, expired_on date, expiry_basis text, holdover boolean)
LANGUAGE sql STABLE SET search_path TO 'essentials', 'pg_catalog'
AS $function$
  SELECT d.office_id, g.name, d.designation, d.expires_after, d.expiry_basis, d.holdover
    FROM essentials.office_designations d
    JOIN essentials.governments g ON g.id = d.government_id
   WHERE d.expires_after < CURRENT_DATE
     AND NOT EXISTS (
       SELECT 1 FROM essentials.office_designations n
        WHERE n.government_id = d.government_id
          AND n.designation = d.designation
          AND n.effective_from > d.expires_after)
   ORDER BY g.name, d.designation;
$function$;

COMMENT ON FUNCTION essentials.assert_last_office_designation_sweep_ok() IS
  'Raises when the newest designation sweep is missing, over 36 hours old, or had conflicts. Job health only.';
COMMENT ON FUNCTION essentials.review_office_designations() IS
  'Designations whose window has closed with no successor recorded in the same government. Owed work, not a fault.';

REVOKE ALL ON FUNCTION essentials.assert_last_office_designation_sweep_ok() FROM PUBLIC;
REVOKE ALL ON FUNCTION essentials.review_office_designations() FROM PUBLIC;

COMMIT;
