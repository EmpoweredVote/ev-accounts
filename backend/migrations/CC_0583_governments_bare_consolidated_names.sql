-- CC_0583 — essentials.governments: the three consolidated city-county rows take their
--           bare place name.
--
-- WHY
-- ---
-- Reported by the operator 2026-12-03: a search for Indianapolis reads
-- "Consolidated City of Indianapolis and Marion County, IN". That string is the legal
-- name of the corporate entity. It is not wrong, but it is not what anyone searches for
-- or reads, and `cleanPlaceName()` cannot reduce it: that function strips a LEADING
-- "City of", and this name begins "Consolidated City of". Stripping the leading phrase
-- anyway would yield "Indianapolis and Marion County".
--
-- 🔴 THREE ROWS, WRITTEN BY HAND, BECAUSE NO RULE DERIVES THEM. The three legal names
-- share no shape — "Consolidated City of X and Y County", "Metropolitan Government of
-- X and Y County", "X Consolidated Government". A regex over three prose strings is the
-- instrument CC_0582 refused for the LSAD class, for three rows a person can simply write.
--
-- 🔴 OVERWRITES `name` ON THREE ROWS. The old values, verbatim:
--
--   18097    Consolidated City of Indianapolis and Marion County, Indiana, US
--   47037    Metropolitan Government of Nashville and Davidson County, Tennessee, US
--   1319000  Columbus Consolidated Government, Georgia, US
--
-- To revert, write those three strings back by geo_id.
--
-- WHY BARE, AND NOT "City of Indianapolis, Indiana, US"
-- -----------------------------------------------------
-- The 28 other Indiana cities are stored as "City of <X>, Indiana, US" and read correctly,
-- because `cleanPlaceName()` strips the prefix — it is never shown to anyone. The operator
-- was told that and still chose the bare form (2026-12-03): "putting 'city of' before it is
-- not how anyone would find it." The bare value also degrades better — a surface that
-- forgets to call `cleanPlaceName()` still reads "Indianapolis, Indiana, US".
--
-- ⚠ `city` ALREADY HOLDS THE RIGHT VALUE on all three rows (Indianapolis / Nashville /
-- Columbus) and is NOT touched. The post-verify asserts that.
--
-- ⚠ NO RLS OR GRANT WORK IS OWED. This creates no table and no view; it updates three rows
-- of a table that already exists in `essentials`, with policies already on it.
--
-- Spec: docs/superpowers/specs/2026-12-03-place-names-and-browse-banners-design.md
-- Sibling in this change: CC_0584 (the Census-sourced `(balance)` rows).

BEGIN;

UPDATE essentials.governments SET name = 'Indianapolis, Indiana, US'  WHERE geo_id = '18097';
UPDATE essentials.governments SET name = 'Nashville, Tennessee, US'   WHERE geo_id = '47037';
UPDATE essentials.governments SET name = 'Columbus, Georgia, US'      WHERE geo_id = '1319000';

-- POST-VERIFY. 🔴 A COUNT OF MATCHING ROWS IS NOT A CLAIM ABOUT WHICH ROW, so every check
-- below names the geo_id it is asserting about.
DO $$
DECLARE
  v_name text;
  v_city text;
  v_legal int;
  r record;
BEGIN
  FOR r IN
    SELECT * FROM (VALUES
      ('18097',   'Indianapolis, Indiana, US', 'Indianapolis'),
      ('47037',   'Nashville, Tennessee, US',  'Nashville'),
      ('1319000', 'Columbus, Georgia, US',     'Columbus')
    ) AS t(geo_id, want_name, want_city)
  LOOP
    SELECT g.name, g.city INTO v_name, v_city
      FROM essentials.governments g WHERE g.geo_id = r.geo_id;
    IF v_name IS NULL THEN
      RAISE EXCEPTION 'CC_0583: geo_id % not found', r.geo_id;
    END IF;
    IF v_name <> r.want_name THEN
      RAISE EXCEPTION 'CC_0583: geo_id % name is %, expected %', r.geo_id, v_name, r.want_name;
    END IF;
    IF v_city IS DISTINCT FROM r.want_city THEN
      RAISE EXCEPTION 'CC_0583: geo_id % city moved to %, expected % (city must not change)',
        r.geo_id, v_city, r.want_city;
    END IF;
    RAISE NOTICE 'CC_0583: % -> % (city %)', r.geo_id, v_name, v_city;
  END LOOP;

  -- CONTROL: no row anywhere still carries a consolidated legal name.
  SELECT count(*) INTO v_legal FROM essentials.governments
   WHERE name ILIKE '%consolidated%' OR name ILIKE '%metro government%'
      OR name ILIKE '%unified government%' OR name ILIKE '%metropolitan government%';
  IF v_legal <> 0 THEN
    RAISE EXCEPTION 'CC_0583: % rows still carry a consolidated legal name', v_legal;
  END IF;

  RAISE NOTICE 'CC_0583: 3 rows renamed, 0 legal names remain';
END $$;

COMMIT;
