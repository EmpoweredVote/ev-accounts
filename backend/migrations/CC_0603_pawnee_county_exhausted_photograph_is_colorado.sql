-- CC_0603  Pawnee County, Nebraska (31133) moves `keep` → `exhausted`. Its chosen photograph
--          is of COLORADO, and its other two candidates are not banners either.
--
-- WHY
-- ---
-- 🔴🔴 `File:Pawnee Butte Nebraska.jpg` IS THE PAWNEE BUTTES, IN WELD COUNTY, COLORADO.
-- It was chosen as the banner for Pawnee County, Nebraska on 2026-12-06 and would have been
-- the 81st Nebraska asset. The crop step on 2026-12-07 looked at the picture and stopped.
--
-- The whole chain, because the mechanism matters more than the one county:
--   * Somebody re-uploaded a Flickr photograph to Commons and wrote "The Pawnee Buttes in
--     Nebraska" in the description. The Flickr original's OWN TITLE is
--     "pawnee buttes | northeastern colorado, closer to nebraska th…".
--   * Somebody else then filed it under `Category:Geography of Pawnee County, Nebraska`.
--   * Our caption lane accepted it, because its second leg — an INDEPENDENT CONFIRMING SOURCE
--     — is that same Flickr page, and that page contains the word "nebraska".
--   ▶ THE LEG CHECKS FOR A MENTION OF THE PLACE, NOT FOR THE PHOTOGRAPH BEING TAKEN THERE.
--     A page saying "colorado, closer to nebraska" passes a mention test easily.
--
-- 🔴 THE GEOMETRY GATE WAS BLIND HERE, NOT WRONG. Measured on the 81 NE keeps the day before:
-- `located_by` = 'geometry' for 80 and 'caption' for 1, and the 1 is this file, which carries
-- NO COORDINATES AT ALL. The polygon check never had anything to refuse. The design doc's rule
-- is now paid for: Commons category traversal is useful for RECALL and is not evidence of
-- location.
--
-- ⚠ THIS WAS THE CAPTION LANE'S FIRST EVER LIVE PROMOTION, AND ONE OF ONE WAS WRONG. The lane
-- had never run — Delaware's three counties filled every slot from geometry. Do not read its
-- measured yield as a quality figure; nothing had checked an actual output until this.
--
-- 🔴 AND THE COUNTY HAS NOTHING ELSE. All three candidates, read on prod:
--   File:Pawnee Butte Nebraska.jpg   caption   1478x1971  COLORADO; also 222px narrower than
--                                                         the 1700px banner, so the ratio crop
--                                                         would have ENLARGED it
--   File:Barneston bridge.jpg        geometry  4288x2848  a STOP sign, ROAD CLOSED and BRIDGE
--                                                         OUT across a derelict crossing
--   File:Mission Bridge.jpg          geometry  1200x1800  brush and a creek; 500px too narrow
-- Somebody came back, and there is nothing usable. That is what `exhausted` spells (CC_0602).
--
-- WHAT THIS OVERWRITES
-- --------------------
-- 🔴 The old values, recorded here because nothing else will hold them. One row. Measured on
-- prod 2026-12-07.
--
--   geoid           31133              Pawnee County, NE
--   status          'keep'             → 'exhausted'
--   chosen_title    'File:Pawnee Butte Nebraska.jpg'  → NULL
--   vertical_anchor 0.4                → NULL
--   focus           '50% 50%'          → NULL
--
-- ⚠ `chosen_title` IS NOT OPTIONAL HOUSEKEEPING — `county_banner_review_blank_ships_blank`
-- refuses an exhausted row that names a photograph, so the status change alone would abort.
-- `vertical_anchor` and `focus` describe a crop of a picture this county is not using; they go
-- with it. All twelve rows CC_0602 marked carry NULL in all three.
--
-- ⚠ `caption_sighted` (true), `decided_at` and `decided_by` ARE DELIBERATELY NOT TOUCHED. They
-- record a review that really happened on 2026-12-06. The operator did look at the caption —
-- the caption is what lied. Erasing the stamp would erase the evidence of how this got in.
--
-- ⚠ THE THREE CANDIDATE ROWS ARE NOT DELETED. An exhausted county with a full shortlist of
-- unusable candidates is the ordinary case, not an anomaly — Howard County's five photographs
-- of licence plates are still there. Deleting is for a candidate that can never be a banner
-- for ANYBODY (CC_0600's orbital frames); `File:Barneston bridge.jpg` is simply not a good one.
-- Keeping them also keeps the record of what was rejected visible on the review page.
--
-- 🔴 NOTHING WAS UPLOADED FOR THIS COUNTY. The other 80 Nebraska assets went to the CDN on
-- 2026-12-07 (PR #1945); `counties/pawnee-county-ne.jpg` was deliberately held back and its key
-- is still cold. There is no asset to withdraw, no credit line shipped, and no coverage row.
-- `backend/data/county-banners/NE/credit-lines.md` already says DO NOT PASTE that line.
--
-- SAFETY
-- ------
-- * One geoid, named explicitly. The UPDATE cannot touch a second row.
-- * The vocabulary and the blank_ships_blank guard already exist (CC_0602, applied), and the
--   read path already contains 'exhausted' in every union. Nothing new is widened here.
-- * `county_banner_review_chosen_exists` is a FK on (geoid, chosen_title) with ON DELETE
--   RESTRICT. Setting chosen_title NULL satisfies it; the candidate row is untouched.
-- * The post-verify RAISEs on any count that is not exactly what was measured, and it asserts
--   the DISCRIMINATING FIELDS of the one row, not only that some number moved by one.

BEGIN;

-- ── pre-verify: the row is what the header says it overwrites ──────────────────────────────
-- 🔴 A MIGRATION THAT RECORDS AN OLD VALUE MUST CHECK IT IS STILL THERE. If somebody re-decided
-- 31133 between the measurement and the apply, the header above becomes a false record of what
-- was lost. This aborts instead.
DO $$
DECLARE b record;
BEGIN
  SELECT * INTO b FROM essentials.county_banner_review WHERE geoid = '31133';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'CC_0603: 31133 has no review row at all';
  END IF;
  IF b.county_name <> 'Pawnee County' OR b.state_usps <> 'NE' THEN
    RAISE EXCEPTION 'CC_0603: 31133 is "%, %", not Pawnee County, NE — WRONG ROW',
      b.county_name, b.state_usps;
  END IF;
  IF b.status <> 'keep'
     OR b.chosen_title <> 'File:Pawnee Butte Nebraska.jpg'
     OR b.vertical_anchor <> 0.4
     OR b.focus <> '50% 50%' THEN
    RAISE EXCEPTION 'CC_0603: 31133 has moved since it was measured — status=% title=% anchor=% focus=%',
      b.status, b.chosen_title, b.vertical_anchor, b.focus;
  END IF;
END $$;

UPDATE essentials.county_banner_review
   SET status          = 'exhausted',
       chosen_title    = NULL,
       vertical_anchor = NULL,
       focus           = NULL
 WHERE geoid = '31133';

-- ── post-verify: every number here was measured on prod 2026-12-07 ─────────────────────────
DO $$
DECLARE
  r              record;
  exhausted_all  int;
  exhausted_ne   int;
  keep_ne        int;
  open_ne        int;
  ne_rows        int;
  with_title     int;
  pawnee_cands   int;
BEGIN
  -- 🔴 A COUNT OF MATCHING ROWS IS NOT A CLAIM ABOUT WHICH ROW. Assert the row itself.
  SELECT geoid, county_name, state_usps, status, chosen_title, vertical_anchor, focus,
         caption_sighted, decided_at IS NOT NULL AS has_stamp
    INTO r
    FROM essentials.county_banner_review
   WHERE geoid = '31133';

  IF r.county_name <> 'Pawnee County' OR r.state_usps <> 'NE' THEN
    RAISE EXCEPTION 'CC_0603: 31133 is "%, %", not Pawnee County, NE — WRONG ROW',
      r.county_name, r.state_usps;
  END IF;
  IF r.status <> 'exhausted' THEN
    RAISE EXCEPTION 'CC_0603: 31133 status is "%", expected exhausted', r.status;
  END IF;
  IF r.chosen_title IS NOT NULL OR r.vertical_anchor IS NOT NULL OR r.focus IS NOT NULL THEN
    RAISE EXCEPTION 'CC_0603: 31133 still carries a crop: title=% anchor=% focus=%',
      r.chosen_title, r.vertical_anchor, r.focus;
  END IF;
  -- ⚠ the stamp is EVIDENCE, and this file promises not to erase it
  IF r.caption_sighted IS NOT TRUE OR NOT r.has_stamp THEN
    RAISE EXCEPTION 'CC_0603: 31133 lost its review stamp (caption_sighted=%, decided_at set=%)',
      r.caption_sighted, r.has_stamp;
  END IF;

  SELECT count(*) INTO exhausted_all
    FROM essentials.county_banner_review WHERE status = 'exhausted';
  IF exhausted_all <> 13 THEN
    RAISE EXCEPTION 'CC_0603: expected 13 exhausted rows in all, found %', exhausted_all;
  END IF;

  SELECT count(*) INTO exhausted_ne
    FROM essentials.county_banner_review WHERE status = 'exhausted' AND geoid LIKE '31%';
  IF exhausted_ne <> 13 THEN
    RAISE EXCEPTION 'CC_0603: expected all 13 exhausted rows to be Nebraska, found % there',
      exhausted_ne;
  END IF;

  SELECT count(*) INTO keep_ne
    FROM essentials.county_banner_review WHERE geoid LIKE '31%' AND status = 'keep';
  IF keep_ne <> 80 THEN
    RAISE EXCEPTION 'CC_0603: expected 80 NE keeps, found %', keep_ne;
  END IF;

  SELECT count(*) INTO open_ne
    FROM essentials.county_banner_review
   WHERE geoid LIKE '31%' AND status IN ('pending', 'needs_another_look');
  IF open_ne <> 0 THEN
    RAISE EXCEPTION 'CC_0603: expected 0 open NE counties, found %', open_ne;
  END IF;

  SELECT count(*) INTO ne_rows
    FROM essentials.county_banner_review WHERE geoid LIKE '31%';
  IF ne_rows <> 93 THEN
    RAISE EXCEPTION 'CC_0603: expected 93 NE rows, found %', ne_rows;
  END IF;

  SELECT count(*) INTO with_title
    FROM essentials.county_banner_review
   WHERE status = 'exhausted' AND chosen_title IS NOT NULL;
  IF with_title <> 0 THEN
    RAISE EXCEPTION 'CC_0603: % exhausted row(s) still name a photograph', with_title;
  END IF;

  -- ⚠ this file promises NOT to delete the three candidates
  SELECT count(*) INTO pawnee_cands
    FROM essentials.county_banner_candidates WHERE geoid = '31133';
  IF pawnee_cands <> 3 THEN
    RAISE EXCEPTION 'CC_0603: expected 31133 to keep its 3 candidates, found %', pawnee_cands;
  END IF;

  RAISE NOTICE 'CC_0603: NE now % keep, % exhausted, 0 open, of % rows; 31133 blank with its 3 candidates intact',
    keep_ne, exhausted_ne, ne_rows;
END $$;

COMMIT;
