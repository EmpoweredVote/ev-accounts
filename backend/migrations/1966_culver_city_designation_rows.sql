-- 1966_culver_city_designation_rows.sql
--
-- Gives Culver City's two 2027 designations an end date: Bryan "Bubba" Fish (Mayor) and Yasmine-Imani McMorrin
-- (Vice Mayor), 2026-12-14 to 2027-12-12. Two rows in essentials.office_designations. NO TITLE CHANGES: migration
-- 1962 already wrote both titles, and guard G1 runs the sweep and fails the file if it wants to change anything.
--
-- WHO: the City of Culver City's release of 2026-12-15, culvercity.gov/News/City-Council-Transition-2026 (quoted in
-- migration 1962).
--
-- WHY 2027-12-12, and why it is `projected`. The City Clerk's Notice of City Council Reorganization says regular
-- meetings are on the second and fourth Monday. The council reorganized on the second Monday of December in every
-- year we have a date for: 2022-12-12, 2023-12-11, 2024-12-09, 2026-12-14. The second Monday of December 2027 is
-- the 13th, so the designation ends the day before. We could NOT read the charter (HTTP 403 from both code
-- libraries), so we do not know that the date is fixed by rule. Set `sourced` when the city confirms it.
--
-- ⚠ THE UTC BOUNDARY IS INTENDED, NOT AN OFF-BY-ONE. The database runs in UTC, so both titles go back to `Council
--   Member` at the first sweep after 2027-12-13 00:00 UTC: the late afternoon of 2027-12-12 in Culver City, about a
--   day before the council meets. If the date is wrong the site says less than it could, never something false.
--
-- ⚠ WRONG-ATTACHMENT GUARD (P1). A government with a standalone Mayor office elects its Mayor, and a designation row
--   there would repeat migration 1863's South Tucson trap.
--
-- ▶ OWED after the 2027-12-13 reorganization: next year's rows. The weekly review job will ask for them.
--
-- ROLLBACK: DELETE FROM essentials.office_designations WHERE government_id = '1c63e980-8558-40e4-ba2e-a68e8a30ed6c';
--   (titles stay as they are)
--
-- No @incumbency-decision line: this file does not write essentials.office_terms.

BEGIN;

DO $$
DECLARE
  v_gov      uuid := '1c63e980-8558-40e4-ba2e-a68e8a30ed6c';
  o_fish     uuid := 'b70b6ff5-097e-45fa-88c0-ed92c06e95e1';
  o_mcmorrin uuid := '729f178e-92c8-4fea-a069-4223df8f677e';
  p_fish     uuid := '6ed5080f-e7cf-493b-9424-80dcbc8d54d0';
  p_mcmorrin uuid := '1408cd55-dccb-40fa-9296-049af125ec6f';
  v_source   text := 'City of Culver City release, 2026-12-15: culvercity.gov/News/City-Council-Transition-2026. '
    'End date: City Clerk''s Notice of City Council Reorganization (regular meetings are the second and fourth Monday), and '
    'reorganization on the second Monday of December in 2022, 2023, 2024 and 2026.';
  v_notes    text := 'End date is projected: the charter could not be read (HTTP 403 from both code libraries), so the rule '
    'itself is unconfirmed. Day before the second Monday of December 2027.';
  s essentials.office_designation_sweeps;
  n int;
BEGIN
  -- P1: no standalone Mayor office.
  SELECT count(*) INTO n
    FROM essentials.offices o JOIN essentials.chambers c ON c.id = o.chamber_id
   WHERE c.government_id = v_gov AND regexp_replace(o.title, '\([^)]*\)', ' ', 'g') ~* '\mmayor\M';
  IF n <> 0 THEN RAISE EXCEPTION 'P1 FAILED: Culver City has % standalone Mayor office(s); a rotating designation does not belong here.', n; END IF;

  -- P2: the two seats are held by the two people the city named.
  SELECT count(*) INTO n FROM essentials.current_office_holders h
   WHERE (h.office_id = o_fish AND h.politician_id = p_fish) OR (h.office_id = o_mcmorrin AND h.politician_id = p_mcmorrin);
  IF n <> 2 THEN RAISE EXCEPTION 'P2 FAILED: the two seats are not held by Fish and McMorrin (matched %).', n; END IF;

  INSERT INTO essentials.office_designations
    (office_id, government_id, politician_id, designation, base_title, effective_from, expires_after, expiry_basis, holdover, source, notes)
  VALUES
    (o_fish,     v_gov, p_fish,     'Mayor',      'Council Member', '2026-12-14', '2027-12-12', 'projected', false, v_source, v_notes),
    (o_mcmorrin, v_gov, p_mcmorrin, 'Vice Mayor', 'Council Member', '2026-12-14', '2027-12-12', 'projected', false, v_source, v_notes);
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 2 THEN RAISE EXCEPTION 'WRITE FAILED: inserted % rows, expected 2.', n; END IF;

  -- G1: the first sweep changes nothing. If it wants to, these rows disagree with what 1962 wrote. Do not edit the
  --     rows to fit: find out which is wrong.
  s := essentials.sweep_office_designations();
  IF (s.applied, s.expired, s.unchanged, s.conflicts, s.ok) IS DISTINCT FROM (0, 0, 2, 0, true) THEN
    RAISE EXCEPTION 'G1 FAILED: first sweep was applied=% expired=% unchanged=% conflicts=% (%), expected 0/0/2/0.',
      s.applied, s.expired, s.unchanged, s.conflicts, s.detail;
  END IF;
END $$;

COMMIT;
