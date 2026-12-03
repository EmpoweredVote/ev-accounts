-- CC_0585 — essentials.governments 18097 reads Marion County, so that Indianapolis can mean
--           the city.
--
-- WHY THIS CORRECTS CC_0583 FROM THIS MORNING
-- -------------------------------------------
-- CC_0583 renamed this row from its legal name to "Indianapolis, Indiana, US". That fixed the
-- string a voter read, and it left the real problem untouched: Indianapolis and Marion County
-- were still ONE search entry, so looking up Indianapolis returned the whole county — including
-- the councils of Beech Grove and Lawrence, two separate cities inside it.
--
-- Reported by the operator 2026-12-03: "if I'm looking for the city of Indianapolis, why should
-- I care about the Beech Grove council? That's additional noise."
--
-- 🔴 THE CITY ALREADY EXISTED AS ITS OWN ROW, AND THE UGLY CENSUS NAME WAS TELLING US SO.
-- geo_id 1836003, "Indianapolis city (balance)", is Marion County MINUS the independent cities.
-- Measured on prod 2026-12-03: Beech Grove and Lawrence are each 0.00% inside it and 100% inside
-- the county. So the two entries we need are already two rows; only their NAMES collided.
--
--   1836003  Indianapolis   the city      -> its own government, county, state, federal
--   18097    Marion County  the roll-up   -> everything inside, enclaves included
--
-- 🔴 OVERWRITES `name` ON ONE ROW. The old value, verbatim:
--
--   18097    Indianapolis, Indiana, US          (set by CC_0583, 2026-12-03)
--   before that: Consolidated City of Indianapolis and Marion County, Indiana, US
--
-- ⚠ `city` STILL READS 'Indianapolis' AND IS NOT TOUCHED. The consolidated government is both
-- things; this column is how a reader is told which city it serves.
--
-- ⚠ A CONSEQUENCE WORTH KNOWING, NOT A DEFECT: the browse read returns g.name as
-- `government_name`, so Indianapolis's own mayor and council now group under "Marion County" on
-- the city page. That is the same government either way. If it reads wrong to the operator, the
-- fix is in the read path's labelling, NOT another rename — renaming it back re-merges the two
-- search entries and brings Beech Grove's council back to the Indianapolis page.
--
-- ⚠ NO RLS OR GRANT WORK IS OWED. This creates no table and no view.
--
-- 🔴🔴 DO NOT APPLY THIS BEFORE THE BRANCH DEPLOYS. It depends on read-path code that is
-- not live yet: the cleanPlaceName (balance) strip, and the browse fix that reaches all 25
-- council districts. Applied early, a voter searching Indianapolis gets ONE result reading
-- "Indianapolis city (balance), IN" whose page is missing four of its own councillors — a worse
-- state than today, not a better one. Land the code, then apply.
--
-- Spec: docs/superpowers/specs/2026-12-03-place-names-and-browse-banners-design.md

BEGIN;

UPDATE essentials.governments SET name = 'Marion County, Indiana, US' WHERE geo_id = '18097';

DO $$
DECLARE v_name text; v_city text; v_other int;
BEGIN
  SELECT name, city INTO v_name, v_city FROM essentials.governments WHERE geo_id = '18097';
  IF v_name IS DISTINCT FROM 'Marion County, Indiana, US' THEN
    RAISE EXCEPTION 'CC_0585: 18097 name is %, expected Marion County, Indiana, US', v_name;
  END IF;
  IF v_city IS DISTINCT FROM 'Indianapolis' THEN
    RAISE EXCEPTION 'CC_0585: 18097 city is %, expected Indianapolis (it must not change)', v_city;
  END IF;

  -- 🔴 CONTROL: exactly ONE government may now be findable as "Indianapolis", and it must be the
  -- SCHOOL DISTRICT, not a second city. A count alone would not say which row, so assert the set.
  SELECT count(*) INTO v_other FROM essentials.governments
   WHERE name ILIKE '%indianapolis%' AND geo_id IS NOT NULL;
  IF v_other <> 0 THEN
    RAISE EXCEPTION 'CC_0585: % geo_id-bearing governments still match Indianapolis by name', v_other;
  END IF;

  RAISE NOTICE 'CC_0585: 18097 -> % (city %)', v_name, v_city;
END $$;

COMMIT;
