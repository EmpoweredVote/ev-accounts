-- ═══════════════════════════════════════════════════════════════════════════════════════════════
-- CC_0571 — geofence_boundaries 18105: "Monroe" → "Monroe County".
--
-- ── WHAT IS WRONG, AND IT IS NOT A TYPO ───────────────────────────────────────────────────────
-- TIGER publishes two name fields for a county, and they are different things:
--
--     GEOID 18105   NAME = 'Monroe County'      BASENAME = 'Monroe'
--     GEOID 18095   NAME = 'Madison County'     BASENAME = 'Madison'
--     GEOID 18003   NAME = 'Allen County'       BASENAME = 'Allen'
--
-- (read 2026-12-01 from the same service and layer the repo's own gate uses,
-- TIGERweb/tigerWMS_Current/MapServer/82, the G4020 layer named in
-- scripts/check-tiger-layer-fidelity.mjs; a bogus GEOID returns 0 features, so the probe
-- discriminates.)
--
-- Our row for 18105 holds **'Monroe'** — the BASENAME in the NAME column. Every one of Indiana's
-- other 91 counties holds the NAME form. So this is a single row where the wrong TIGER field
-- landed, not a spelling mistake, and P2 below asserts the convention it violates rather than
-- taking my word for it.
--
-- ── IT WAS NOT COSMETIC: IT COST BLOOMINGTON ITS BANNER SWEEP ────────────────────────────────
-- The county banner pipeline builds Wikimedia Commons category names from this column. For
-- Monroe County it searched on "Monroe", found 2 categories, and swept **0 files** — while
-- reporting `swept: true` and exiting green. Every other Indiana county swept tens to hundreds of
-- files and 61 of 67 produced candidates.
-- 🔴 A GREEN RUN THAT IS A NO-OP. Nothing errored, nothing was empty-looking from the outside, and
-- the only tell was `filesSwept = 0` next to a plausible-looking county row. Monroe County is
-- Bloomington — a county Commons has plenty of photographs of — which is what made the zero
-- implausible enough to look at. A rural county with a genuine zero would have hidden this
-- indefinitely.
--
-- ── NATIONAL SCOPE: ONE ROW ───────────────────────────────────────────────────────────────────
-- Measured 2026-12-01 across all G4020 rows, names not ending in a County/Parish/Borough/
-- Census Area/Municipality/city/Municipio/District suffix:
--
--     state 09  9 rows  "… Planning Region"       ✅ CORRECT — Connecticut replaced counties
--                                                     with planning regions in 2022
--     state 11  1 row   "District of Columbia"     ✅ CORRECT
--     state 18  1 row   "Monroe"                   ❌ THE ONLY GENUINE DEFECT IN THE COUNTRY
--
-- ⚠ That is why A3 gates the national count at 11 → 10 rather than at 0: ten of those eleven are
-- right, and a migration that "fixed" them would be the defect.
--
-- ── OVERWRITTEN VALUE ─────────────────────────────────────────────────────────────────────────
--   essentials.geofence_boundaries  (mtfcc 'G4020', geo_id '18105')  name: 'Monroe'  →  'Monroe County'
-- Nothing else on the row is touched: no geometry, no area, no identifier.
--
-- ⚠ `check:tiger-fidelity` is unaffected. Its baseline stores GEOIDs and compares membership and
-- area, not names (scripts/check-tiger-layer-fidelity.mjs), and this write moves our value TOWARDS
-- TIGER's, not away from it.
--
-- 🔴 `geo_id` IS NOT UNIQUE — the real key is (mtfcc, geo_id). Both are pinned in every statement
-- below, and P3 asserts the match is exactly one row, so this cannot touch a same-numbered row in
-- another layer.
--
-- Follow-up owned by the banner work, not by this file: re-sweep 18105 so Monroe County gets the
-- candidates the defect denied it.
-- ═══════════════════════════════════════════════════════════════════════════════════════════════

BEGIN;

CREATE TEMP TABLE cc0571_before ON COMMIT DROP AS
SELECT count(*) AS bare_names
  FROM essentials.geofence_boundaries
 WHERE mtfcc = 'G4020'
   AND name !~ '(County|Parish|Borough|Census Area|Municipality|City and Borough|city|City|Municipio|District)$';

-- 🔴 EVERY INDIANA COUNTY NAME, BEFORE. This exists because of a tamper this file's control was
-- built to run and which EVERY OTHER ASSERTION HERE LETS THROUGH: widen W1's WHERE from
-- `geo_id = '18105'` to `state = '18'` and all 92 Indiana counties become "Monroe County" — A1
-- still passes (18105 reads the right value), A2 still passes (every row ends in " County"), and
-- A3 still passes (the bare-name count still moves by exactly 1, because only Monroe was bare).
-- A count of matching rows is not a claim about WHICH rows. A4 compares the names themselves.
CREATE TEMP TABLE cc0571_in_before ON COMMIT DROP AS
SELECT geo_id, name
  FROM essentials.geofence_boundaries
 WHERE mtfcc = 'G4020' AND state = '18';

-- ── PRE-FLIGHT ────────────────────────────────────────────────────────────────────────────────
DO $pre$
DECLARE
  v_n     int;
  v_name  text;
  v_sib   int;
  v_bare  int;
BEGIN
  -- P3 (checked first — it is what makes P1's single-row read meaningful)
  SELECT count(*) INTO v_n
    FROM essentials.geofence_boundaries WHERE mtfcc = 'G4020' AND geo_id = '18105';
  IF v_n <> 1 THEN
    RAISE EXCEPTION 'P3: (G4020, 18105) matches % row(s), expected exactly 1 — geo_id is not unique, refusing', v_n;
  END IF;

  -- P1 — the pre-image. Refuse if someone already fixed it, or if it says something else entirely.
  SELECT name INTO v_name
    FROM essentials.geofence_boundaries WHERE mtfcc = 'G4020' AND geo_id = '18105';
  IF v_name <> 'Monroe' THEN
    RAISE EXCEPTION 'P1: (G4020, 18105) reads "%", expected the pre-image "Monroe" — read the row before re-running', v_name;
  END IF;

  -- P2 — 🔴 ASSERT THE CONVENTION THIS ROW VIOLATES, rather than asserting my reading of it.
  --      All 91 OTHER Indiana counties must already end in ' County'. If they do not, then
  --      "Monroe" is not an outlier and this file has the wrong idea about the data.
  SELECT count(*) INTO v_sib
    FROM essentials.geofence_boundaries
   WHERE mtfcc = 'G4020' AND state = '18' AND geo_id <> '18105';
  IF v_sib <> 91 THEN
    RAISE EXCEPTION 'P2: Indiana holds % other G4020 rows, expected 91', v_sib;
  END IF;

  SELECT count(*) INTO v_n
    FROM essentials.geofence_boundaries
   WHERE mtfcc = 'G4020' AND state = '18' AND geo_id <> '18105' AND name NOT LIKE '% County';
  IF v_n <> 0 THEN
    RAISE EXCEPTION 'P2: % of Indiana''s other 91 counties do NOT end in " County" — "Monroe" is not the outlier this file assumes', v_n;
  END IF;

  -- P4 — the national picture is the one measured. 11 bare names: 9 Connecticut planning regions,
  --      District of Columbia, and this row. If that number moved, the scope was re-drawn by
  --      someone else and this file's A3 delta would be checking the wrong thing.
  SELECT bare_names INTO v_bare FROM cc0571_before;
  IF v_bare <> 11 THEN
    RAISE EXCEPTION 'P4: % G4020 rows nationally carry a bare name, expected 11 (9 CT planning regions + DC + Monroe). Re-measure before trusting A3.', v_bare;
  END IF;

  RAISE NOTICE 'CC_0571 pre-flight OK — (G4020,18105) reads "Monroe", all 91 sibling Indiana counties end in " County", 11 bare names nationally';
END
$pre$;

-- ── W1 ────────────────────────────────────────────────────────────────────────────────────────
UPDATE essentials.geofence_boundaries
   SET name = 'Monroe County'
 WHERE mtfcc = 'G4020' AND geo_id = '18105';

-- ── POST-VERIFY ───────────────────────────────────────────────────────────────────────────────
DO $post$
DECLARE
  v_name   text;
  v_n      int;
  v_before int;
  v_after  int;
BEGIN
  -- A1 — the row now carries TIGER's NAME form.
  SELECT name INTO v_name
    FROM essentials.geofence_boundaries WHERE mtfcc = 'G4020' AND geo_id = '18105';
  IF v_name <> 'Monroe County' THEN
    RAISE EXCEPTION 'A1: (G4020,18105) reads "%", expected "Monroe County"', v_name;
  END IF;

  -- A2 — and now ALL 92 Indiana counties follow the convention.
  SELECT count(*) INTO v_n
    FROM essentials.geofence_boundaries
   WHERE mtfcc = 'G4020' AND state = '18' AND name NOT LIKE '% County';
  IF v_n <> 0 THEN
    RAISE EXCEPTION 'A2: % Indiana county row(s) still do not end in " County"', v_n;
  END IF;

  -- A3 — 🔴 BLAST RADIUS, AND IT MUST NOT REACH THE TEN CORRECT ROWS. Connecticut's 9 planning
  --      regions and the District of Columbia are RIGHT; only this one row may change.
  SELECT bare_names INTO v_before FROM cc0571_before;
  SELECT count(*) INTO v_after
    FROM essentials.geofence_boundaries
   WHERE mtfcc = 'G4020'
     AND name !~ '(County|Parish|Borough|Census Area|Municipality|City and Borough|city|City|Municipio|District)$';
  IF v_before - v_after <> 1 THEN
    RAISE EXCEPTION 'A3: national bare-name count moved by % (% -> %), expected exactly -1', v_before - v_after, v_before, v_after;
  END IF;
  IF v_after <> 10 THEN
    RAISE EXCEPTION 'A3: % bare names remain, expected 10 (9 Connecticut planning regions + District of Columbia, all correct)', v_after;
  END IF;

  -- A4 — 🔴 EXACTLY ONE INDIANA NAME MAY DIFFER FROM ITS PRE-IMAGE, AND IT MUST BE 18105.
  --      This is the only assertion that survives a WHERE widened to `state = '18'`; A1, A2 and
  --      A3 all pass while 91 counties are silently renamed. Compares the names, not a count.
  SELECT count(*) INTO v_n
    FROM cc0571_in_before b
    JOIN essentials.geofence_boundaries g ON g.mtfcc = 'G4020' AND g.geo_id = b.geo_id
   WHERE g.name IS DISTINCT FROM b.name;
  IF v_n <> 1 THEN
    RAISE EXCEPTION 'A4: % Indiana county name(s) differ from their pre-image, expected exactly 1 — this file may touch only 18105', v_n;
  END IF;

  SELECT count(*) INTO v_n
    FROM cc0571_in_before b
    JOIN essentials.geofence_boundaries g ON g.mtfcc = 'G4020' AND g.geo_id = b.geo_id
   WHERE g.name IS DISTINCT FROM b.name AND b.geo_id <> '18105';
  IF v_n <> 0 THEN
    RAISE EXCEPTION 'A4: % Indiana county name(s) OTHER THAN 18105 were changed', v_n;
  END IF;

  RAISE NOTICE 'CC_0571 OK — Monroe County (18105) renamed to TIGER''s NAME form; exactly 1 Indiana name changed and it is 18105; all 92 consistent; national bare names % -> % (the 9 CT planning regions and DC untouched, as they should be)',
    v_before, v_after;
END
$post$;

COMMIT;
