-- CC_0600  Delete 17 NASA orbital frames wrongly admitted to Nebraska county banner shortlists.
--
-- WHY
-- ---
-- `scripts/county-banners/geosearch.ts` excludes astronaut photography of Earth, because those
-- frames are geotagged at the point BELOW THE SPACECRAFT and therefore answer for every county
-- on the continent. The exclusion was written as `/^File:ISS\d+-E-\d+/i` -- to the one example
-- in front of its author. Space Shuttle (`STS122-E-9476`), Skylab (`SL2-13-220`) and Apollo
-- frames are the same photograph from the same place, and went straight through.
--
-- Measured on prod 2026-12-05, after the Nebraska import: 17 such rows in 12 counties.
-- The code fix ships in the same change as this file. 🔴 THE IMPORTER NEVER DELETES A CANDIDATE
-- ("nothing in this pipeline deletes one", import-state.ts), so a corrected re-sweep and
-- re-import would NOT remove these: they would sit in the operator's review queue forever.
-- That is why this is a migration and not a re-run.
--
-- 🔴 THE ROWS THIS DELETES, recorded here because nothing else will hold them afterwards.
-- geoid | rank | commons_title
-- ------+------+--------------------------------------------------
-- 31005 |  0   | File:STS122-E-9476 - View of Earth.jpg          <- Arthur, its ONLY option
-- 31029 |  3   | File:STS133-E-13713 - View of Earth.jpg
-- 31063 |  0   | File:STS112-E-6419 - View of Nebraska.jpg       <- Frontier, a round2 county
-- 31069 |  4   | File:SL2-13-220 - View of Earth.jpg
-- 31073 |  0   | File:STS126-E-21318 - View of Earth.jpg
-- 31087 |  2   | File:STS126-E-22834 - View of Earth.jpg
-- 31091 |  0   | File:STS131-E-13826 - View of Earth.jpg
-- 31103 |  3   | File:SL2-10-128 - View of Earth.jpg
-- 31103 |  4   | File:SL2-11-120 - View of Earth.jpg
-- 31113 |  0   | File:STS131-E-13828 - View of Earth.jpg         <- Logan, its ONLY option
-- 31129 |  0   | File:STS131-E-13834 - View of Earth.jpg         <- outranked the operator's pick
-- 31139 |  0   | File:STS112-E-6423 - View of Nebraska.jpg       <- Pierce: ALL FIVE are orbital
-- 31139 |  1   | File:STS112-E-6424 - View of Nebraska.jpg
-- 31139 |  2   | File:STS112-E-6425 - View of Nebraska.jpg
-- 31139 |  3   | File:SL2-10-131 - View of Earth.jpg
-- 31139 |  4   | File:SL2-11-123 - View of Earth.jpg
-- 31171 |  4   | File:STS122-E-12388 - View of Colorado.jpg
--
-- ⚠ CONSEQUENCE THE OPERATOR MUST KNOW: three counties are left with NO candidate at all --
-- Arthur (31005), Logan (31113) and Pierce (31139). That is the honest state. Arthur's real
-- photograph exists and is unplaced for want of coordinates
-- (`File:West of Arthur, Nebraska.jpg`, CC0, 2559x1567); promoting it is the caption lane's job,
-- and the caption lane's promotion path has never run live. 🔴 A county with no candidate must
-- NOT be given one of these back to make the number look better.
--
-- SAFETY
-- ------
-- Checked on prod before writing: no Nebraska decision names any of these titles
-- (`county_banner_review.chosen_title` matching the pattern = 0), so nothing is orphaned.
-- Deleting by EXPLICIT (geoid, commons_title) pairs, never by the pattern: a predicate reads the
-- shape of a value, not what the value is, and this is a DELETE.
-- The 17 review frames left in the `county_banner_frames` bucket are orphaned and harmless;
-- storage is not touched here.
--
-- Idempotent: re-running deletes nothing and the gate still passes.

BEGIN;

CREATE TEMP TABLE cc0600_doomed (geoid text, commons_title text) ON COMMIT DROP;
INSERT INTO cc0600_doomed (geoid, commons_title) VALUES
  ('31005', 'File:STS122-E-9476 - View of Earth.jpg'),
  ('31029', 'File:STS133-E-13713 - View of Earth.jpg'),
  ('31063', 'File:STS112-E-6419 - View of Nebraska.jpg'),
  ('31069', 'File:SL2-13-220 - View of Earth.jpg'),
  ('31073', 'File:STS126-E-21318 - View of Earth.jpg'),
  ('31087', 'File:STS126-E-22834 - View of Earth.jpg'),
  ('31091', 'File:STS131-E-13826 - View of Earth.jpg'),
  ('31103', 'File:SL2-10-128 - View of Earth.jpg'),
  ('31103', 'File:SL2-11-120 - View of Earth.jpg'),
  ('31113', 'File:STS131-E-13828 - View of Earth.jpg'),
  ('31129', 'File:STS131-E-13834 - View of Earth.jpg'),
  ('31139', 'File:STS112-E-6423 - View of Nebraska.jpg'),
  ('31139', 'File:STS112-E-6424 - View of Nebraska.jpg'),
  ('31139', 'File:STS112-E-6425 - View of Nebraska.jpg'),
  ('31139', 'File:SL2-10-131 - View of Earth.jpg'),
  ('31139', 'File:SL2-11-123 - View of Earth.jpg'),
  ('31171', 'File:STS122-E-12388 - View of Colorado.jpg');

-- 🔴 REFUSE if a decision names one of these. Checked before writing, re-checked at apply time:
-- the gap between the two is exactly when the operator might have chosen one.
DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n
    FROM essentials.county_banner_review r
    JOIN cc0600_doomed d ON d.geoid = r.geoid AND d.commons_title = r.chosen_title;
  IF n > 0 THEN
    RAISE EXCEPTION 'CC_0600: % county decision(s) name a frame this migration deletes. Stop and read them.', n;
  END IF;
END $$;

DELETE FROM essentials.county_banner_candidates c
 USING cc0600_doomed d
 WHERE c.geoid = d.geoid AND c.commons_title = d.commons_title;

-- Post-verify: the END STATE, plus the delta this file is responsible for.
DO $$
DECLARE remaining int; zeroed int; ne_total int;
BEGIN
  SELECT count(*) INTO remaining
    FROM essentials.county_banner_candidates c
    JOIN cc0600_doomed d ON d.geoid = c.geoid AND d.commons_title = c.commons_title;
  IF remaining <> 0 THEN
    RAISE EXCEPTION 'CC_0600: % of the 17 named rows survived the delete', remaining;
  END IF;

  -- No orbital frame of ANY programme may remain in a Nebraska shortlist. This is the broader
  -- claim, and it is what the next sweep must keep true.
  SELECT count(*) INTO remaining
    FROM essentials.county_banner_candidates
   WHERE geoid LIKE '31%'
     AND commons_title ~* '^File:(ISS|STS|SL|AS)[0-9]+-(E-)?[0-9]+';
  IF remaining <> 0 THEN
    RAISE EXCEPTION 'CC_0600: % orbital frame(s) still in a NE shortlist', remaining;
  END IF;

  SELECT count(*) INTO ne_total FROM essentials.county_banner_candidates WHERE geoid LIKE '31%';
  SELECT count(*) INTO zeroed FROM (
    SELECT r.geoid FROM essentials.county_banner_review r
     WHERE r.state_usps = 'NE'
       AND NOT EXISTS (SELECT 1 FROM essentials.county_banner_candidates c WHERE c.geoid = r.geoid)
  ) z;
  -- Not a failure: stated so the apply log records it. 2 counties held no candidate before this
  -- (Loup 31115, Stanton 31167); Arthur, Logan and Pierce join them, so 5 is the expected total.
  RAISE NOTICE 'CC_0600: NE candidates now %, counties with no candidate now %', ne_total, zeroed;
  IF zeroed <> 5 THEN
    RAISE EXCEPTION 'CC_0600: expected 5 NE counties with no candidate, found %', zeroed;
  END IF;
END $$;

COMMIT;
