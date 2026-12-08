-- CA_0592_suffix_only_last_name_4.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08 (night-66).
-- APPLIED to prod 2026-12-08 under Chris's blanket overnight permission (apply-migration-file.mjs; 4 rows updated). Read back:
-- the four rows hold the new values; suffix-only last_name rows nationwide = 0.
--
-- =============================================================================
-- CA_0592: four politicians stored a name suffix ("Jr.", "II") as their last_name
-- =============================================================================
-- WHY: bill-history task 66. Found by task 38 (Kentucky): George Brown Jr. and Jim Gooch Jr. had last_name = 'Jr.',
-- which breaks every match on the family name (the LegiScan seat rule compares surnames; CA_0591 had to match the family
-- name in full_name instead). Measured nationwide 2026-12-08 over essentials.politicians: rows whose btrim(last_name)
-- matches ^(jr\.?|sr\.?|ii|iii|iv|v|2nd|3rd)$ (case-insensitive) = exactly these 4. No other spelling of a suffix-only
-- last_name exists.
--
-- CONVENTION FOLLOWED: the schema has a name_suffix column. The 45 rows that use it keep the family name in last_name
-- and the suffix in name_suffix (e.g. 'Ralph E. Massullo, Jr.' -> last 'Massullo', suffix 'Jr.'; 'Alfonso Salinas III'
-- -> 'Salinas', 'III'). full_name is left as it is (it already carries the suffix).
--
-- OLD VALUES (overwritten here; read 2026-12-08):
--   fb0c21ee-50d8-47e5-8438-0bf2c5d43ffd  full_name 'Chuck Ellinger II'   first 'Chuck'  middle_initial NULL       last_name 'II'   name_suffix NULL
--   35de0809-a7a8-458e-bf71-7e10743d00a1  full_name 'George Brown Jr.'    first 'George' middle_initial NULL       last_name 'Jr.'  name_suffix NULL
--   ca789fb3-1814-4624-b70c-d1d590f42278  full_name 'Jim Gooch Jr.'       first 'Jim'    middle_initial NULL       last_name 'Jr.'  name_suffix NULL
--   cd91941f-44d7-4250-9f09-e6979d805de4  full_name 'Terry M. Brown Jr.'  first 'Terry'  middle_initial 'M. Brown' last_name 'Jr.'  name_suffix NULL
-- NEW VALUES: last_name 'Ellinger' / 'Brown' / 'Gooch' / 'Brown'; name_suffix 'II' / 'Jr.' / 'Jr.' / 'Jr.';
--   Terry M. Brown Jr.'s middle_initial 'M. Brown' -> 'M.' (the family name had slid into it).
-- Rollback: UPDATE each row back to the OLD VALUES above (by id).
--
-- WHO: Ellinger = Lexington-Fayette Urban County Council (CC_0153); George Brown Jr. (HD-77) and Jim Gooch Jr. (HD-12) =
-- Kentucky House (CC_0151); Terry M. Brown Jr. = North Carolina House (ncleg.gov member 783).
--
-- NOTHING KEYS ON THE OLD VALUE: the repo references these four rows only by id (CA_0477, CA_0504, CA_0591, source-store
-- findings, legislative-service proposals); essentials.politicians has one trigger (name duplicate guard, BEFORE INSERT
-- only); slug and alternate_names are empty on all four. Display reads full_name and name_suffix, both of which stay
-- consistent.

BEGIN;

CREATE TEMP TABLE ca0592_rows (id uuid, full_name text, old_middle text, old_last text,
                               new_middle text, new_last text, new_suffix text) ON COMMIT DROP;
INSERT INTO ca0592_rows VALUES
  ('fb0c21ee-50d8-47e5-8438-0bf2c5d43ffd', 'Chuck Ellinger II',  NULL,       'II',  NULL, 'Ellinger', 'II'),
  ('35de0809-a7a8-458e-bf71-7e10743d00a1', 'George Brown Jr.',   NULL,       'Jr.', NULL, 'Brown',    'Jr.'),
  ('ca789fb3-1814-4624-b70c-d1d590f42278', 'Jim Gooch Jr.',      NULL,       'Jr.', NULL, 'Gooch',    'Jr.'),
  ('cd91941f-44d7-4250-9f09-e6979d805de4', 'Terry M. Brown Jr.', 'M. Brown', 'Jr.', 'M.', 'Brown',    'Jr.');

DO $$
DECLARE v_bad text; v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM ca0592_rows;
  IF v_n <> 4 THEN RAISE EXCEPTION 'CA_0592 PRE: % rows staged, expected 4', v_n; END IF;

  -- Each row is either still in its recorded old state or already in the new state (re-run), and its full_name is the
  -- one recorded, so an id that now points at someone else stops the migration.
  SELECT string_agg(r.id::text, ', ') INTO v_bad
    FROM ca0592_rows r LEFT JOIN essentials.politicians p ON p.id = r.id
   WHERE p.id IS NULL
      OR p.full_name IS DISTINCT FROM r.full_name
      OR NOT (
           (p.last_name = r.old_last AND p.middle_initial IS NOT DISTINCT FROM r.old_middle
              AND coalesce(p.name_suffix, '') = '')
        OR (p.last_name = r.new_last AND p.middle_initial IS NOT DISTINCT FROM r.new_middle
              AND p.name_suffix = r.new_suffix));
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0592 PRE: row not in the recorded old (or new) state: %', v_bad; END IF;

  -- The new family name is in full_name, followed by the suffix.
  SELECT string_agg(r.id::text, ', ') INTO v_bad FROM ca0592_rows r
   WHERE r.full_name NOT LIKE '% ' || r.new_last || ' ' || r.new_suffix;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0592 PRE: full_name does not end in "<family> <suffix>": %', v_bad; END IF;
END $$;

UPDATE essentials.politicians p
   SET last_name = r.new_last, name_suffix = r.new_suffix, middle_initial = r.new_middle
  FROM ca0592_rows r
 WHERE p.id = r.id AND p.last_name = r.old_last;

DO $$
DECLARE v_bad text; v_n int;
BEGIN
  SELECT string_agg(r.id::text, ', ') INTO v_bad
    FROM ca0592_rows r JOIN essentials.politicians p ON p.id = r.id
   WHERE p.last_name IS DISTINCT FROM r.new_last OR p.name_suffix IS DISTINCT FROM r.new_suffix
      OR p.middle_initial IS DISTINCT FROM r.new_middle OR p.full_name IS DISTINCT FROM r.full_name;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0592 POST: row not in the new state: %', v_bad; END IF;

  SELECT count(*) INTO v_n FROM essentials.politicians
   WHERE btrim(last_name) ~* '^(jr\.?|sr\.?|ii|iii|iv|v|2nd|3rd)$';
  IF v_n <> 0 THEN RAISE EXCEPTION 'CA_0592 POST: % politicians still store a suffix-only last_name', v_n; END IF;
  RAISE NOTICE 'CA_0592 OK: 4 politicians hold their family name in last_name and the suffix in name_suffix';
END $$;

COMMIT;
