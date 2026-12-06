-- CC_0584 — essentials.geofence_boundaries + essentials.gazetteer_places: the five
--           consolidated city-county places a rule cannot name get a readable one.
--
-- WHY A MIGRATION AND NOT A RULE
-- ------------------------------
-- The Census ships "(balance)" for a consolidated city-county government inside its own
-- NAME field, not only inside NAMELSAD — so CC_0582, which fixed the LSAD suffix class by
-- preferring NAME, could not reach these rows and there is no clean field left to prefer.
-- Eight rows carry it: six here in geofence_boundaries, eight in gazetteer_places.
--
-- 🟢 THREE OF THE EIGHT ARE NOT IN THIS FILE, DELIBERATELY. `cleanPlaceName()` resolves
-- them on its own once its new strip removes the parenthetical:
--
--   1836003  Indianapolis city (balance)  ->  Indianapolis       (lowercase " city" strips)
--   0947515  Milford city (balance)       ->  Milford            (lowercase " city" strips)
--   3011397  Butte-Silver Bow (balance)   ->  Butte-Silver Bow   (already the common name)
--
-- 🔴 REWRITING THOSE THREE HERE WOULD HIDE WHETHER THE RULE WORKS. They are the only live
-- evidence that the strip does its job, so they keep their Census value and the post-verify
-- below ASSERTS they still carry "(balance)". If this file ever starts touching them, the
-- rule stops being tested by anything real.
--
-- 🔴 THE OTHER FIVE SHARE NO SHAPE, so no regex reaches them:
--
--   "X/Y County metro government"        "X-Y metropolitan government"
--   "X-Y County unified government"      "X-Y County consolidated government"
--
-- Nothing derives "Louisville" from "Louisville/Jefferson County metro government". They are
-- written by hand, as CC_0583 wrote the three curated `governments` rows.
--
-- 🔴 OVERWRITES `name` ON FIVE ROWS IN EACH OF TWO TABLES (10 rows). The old value is the
-- same string in both tables, verbatim:
--
--   1303440  Athens-Clarke County unified government (balance)        ->  Athens
--   1304204  Augusta-Richmond County consolidated government (balance) ->  Augusta
--   2028412  Greeley County unified government (balance)              ->  Greeley County
--   2148006  Louisville/Jefferson County metro government (balance)   ->  Louisville
--   4752006  Nashville-Davidson metropolitan government (balance)     ->  Nashville
--
-- 🟢 REVERSIBLE WITHOUT THIS HEADER, for geofence_boundaries: CC_0581 added `namelsad`, which
-- holds the TIGER original and is NOT touched here. The post-verify asserts that per row.
-- `gazetteer_places` has no such column, so for that table the list above is the record.
--
-- ⚠ NO RLS OR GRANT WORK IS OWED. This creates no table and no view.
--
-- Spec: docs/superpowers/specs/2026-12-03-place-names-and-browse-banners-design.md
-- Sibling in this change: CC_0583 (the three curated `essentials.governments` rows).

BEGIN;

UPDATE essentials.geofence_boundaries SET name = v.want
  FROM (VALUES
    ('1303440', 'Athens'),
    ('1304204', 'Augusta'),
    ('2028412', 'Greeley County'),
    ('2148006', 'Louisville'),
    ('4752006', 'Nashville')
  ) AS v(geo_id, want)
 WHERE essentials.geofence_boundaries.geo_id = v.geo_id;

UPDATE essentials.gazetteer_places SET name = v.want
  FROM (VALUES
    ('1303440', 'Athens'),
    ('1304204', 'Augusta'),
    ('2028412', 'Greeley County'),
    ('2148006', 'Louisville'),
    ('4752006', 'Nashville')
  ) AS v(geo_id, want)
 WHERE essentials.gazetteer_places.geo_id = v.geo_id;

DO $$
DECLARE
  r record;
  v_name text;
  v_lsad text;
  v_left int;
  v_ids  text;
BEGIN
  -- 1. every renamed row, by geo_id, in BOTH tables. 🔴 Named, never counted.
  FOR r IN
    SELECT * FROM (VALUES
      ('1303440', 'Athens',         'Athens-Clarke County unified government (balance)'),
      ('1304204', 'Augusta',        'Augusta-Richmond County consolidated government (balance)'),
      ('2028412', 'Greeley County', 'Greeley County unified government (balance)'),
      ('2148006', 'Louisville',     'Louisville/Jefferson County metro government (balance)'),
      ('4752006', 'Nashville',      'Nashville-Davidson metropolitan government (balance)')
    ) AS t(geo_id, want, tiger)
  LOOP
    SELECT g.name, g.namelsad INTO v_name, v_lsad
      FROM essentials.geofence_boundaries g WHERE g.geo_id = r.geo_id;
    IF v_name IS DISTINCT FROM r.want THEN
      RAISE EXCEPTION 'CC_0584: geofence % name is %, expected %', r.geo_id, v_name, r.want;
    END IF;
    IF v_lsad IS DISTINCT FROM r.tiger THEN
      RAISE EXCEPTION 'CC_0584: geofence % namelsad is %, expected the TIGER original %',
        r.geo_id, v_lsad, r.tiger;
    END IF;

    SELECT p.name INTO v_name FROM essentials.gazetteer_places p WHERE p.geo_id = r.geo_id;
    IF v_name IS DISTINCT FROM r.want THEN
      RAISE EXCEPTION 'CC_0584: gazetteer % name is %, expected %', r.geo_id, v_name, r.want;
    END IF;

    RAISE NOTICE 'CC_0584: % -> % (namelsad kept)', r.geo_id, r.want;
  END LOOP;

  -- 2. 🔴 CONTROL — the three rows the RULE handles must STILL carry "(balance)".
  --    If this file ever touches them, the strip loses its only live evidence.
  FOR r IN SELECT unnest(ARRAY['1836003','0947515','3011397']) AS geo_id
  LOOP
    SELECT count(*) INTO v_left FROM (
      SELECT name FROM essentials.geofence_boundaries WHERE geo_id = r.geo_id
      UNION ALL
      SELECT name FROM essentials.gazetteer_places    WHERE geo_id = r.geo_id
    ) q WHERE q.name LIKE '%(balance)%';
    IF v_left = 0 THEN
      RAISE EXCEPTION 'CC_0584: geo_id % lost its Census name — this file must not touch it', r.geo_id;
    END IF;
  END LOOP;

  -- 3. what is left carrying "(balance)" is EXACTLY those three geo_ids, and nothing else.
  SELECT count(*), string_agg(DISTINCT geo_id, ',' ORDER BY geo_id) INTO v_left, v_ids FROM (
    SELECT geo_id FROM essentials.geofence_boundaries WHERE name LIKE '%(balance)%'
    UNION ALL
    SELECT geo_id FROM essentials.gazetteer_places    WHERE name LIKE '%(balance)%'
  ) q;
  IF v_ids IS DISTINCT FROM '0947515,1836003,3011397' THEN
    RAISE EXCEPTION 'CC_0584: rows still carrying (balance) are [%], expected exactly 0947515,1836003,3011397', v_ids;
  END IF;

  RAISE NOTICE 'CC_0584: 10 rows renamed; (balance) remains only on % rows, geo_ids %', v_left, v_ids;
END $$;

COMMIT;
