-- ═══════════════════════════════════════════════════════════════════════════════════════════════
-- CC_0573 — Decatur County: the operator sighted the caption evidence. Indiana is now 92 of 92.
--
-- ── WHAT THIS OVERWRITES ──────────────────────────────────────────────────────────────────────
-- One row, essentials.county_banner_review where geoid = '18031', as CC_0572 deliberately left
-- it and as it was read immediately before this file:
--
--     status = 'pending'   chosen_title = NULL   vertical_anchor = NULL   focus = NULL
--     caption_sighted = false   decided_at = NULL   decided_by = NULL
--
-- P0 asserts exactly that. If the row is no longer pending, somebody decided it in the admin
-- surface in the meantime and this file refuses rather than overwriting their work.
--
-- ── WHY THIS IS A SEPARATE FILE FROM CC_0572 ──────────────────────────────────────────────────
-- CC_0572 wrote 91 of Indiana's 92 decisions and held this one back. Decatur County's only
-- candidate carries no coordinate: it is placed in the county by its CAPTION, and the table
-- makes that the operator's call — `caption_sighted` must be true before a caption-located
-- photograph can be kept, and essentials.county_banner_review's own service refuses the keep
-- otherwise. The review surface used for Indiana never put that question to the operator; it
-- showed the photograph and the credit line, not the evidence behind the location. So CC_0572
-- could not set it without asserting, on the operator's behalf, something they had not seen.
--
-- The question was put to them on 2026-12-01 with the evidence in front of them, and they
-- sighted it. That is what this file records, and it is why the sighting is a second, separate
-- act with its own slot rather than a line quietly added to the first.
--
-- ── THE EVIDENCE THAT WAS SIGHTED ─────────────────────────────────────────────────────────────
--     File:Crafts & Occassions, Greensburg, IN (48477426142).jpg   (CC0, Warren LeMay)
--     caption   "Crafts & Occassions, Greensburg, IN"
--     confirms  https://www.flickr.com/photos/warrenlemay/48477426142/
--
-- Greensburg is the county seat of Decatur County. The confirming page was opened and read
-- 2026-12-01: its title is "Crafts & Occassions, Greensburg, IN", its description discusses the
-- Greensburg Downtown Historic District, and it carries CC0 — all three agreeing with what the
-- candidate row already stored.
--
-- ⚠ Decatur swept 13 files through the category lane alone and has never seen the coordinate
-- lane that was added today. One caption-located option is what it has, not what it must keep
-- forever; a re-sweep is an improvement still owed, and PIPELINE_VERSION stays at 2 so that a
-- re-sweep cannot run underneath this decision by accident.
--
-- Spec: docs/superpowers/specs/2026-11-19-county-banner-sourcing-design.md
-- ═══════════════════════════════════════════════════════════════════════════════════════════════

BEGIN;

-- ── P0 · THE GROUND THIS STANDS ON ──────────────────────────────────────────────────────────
DO $$
DECLARE
  n_pending int; n_keep_before int; n_evidence int;
BEGIN
  SELECT count(*) INTO n_pending FROM essentials.county_banner_review
   WHERE geoid = '18031' AND state_usps = 'IN' AND status = 'pending'
     AND chosen_title IS NULL AND caption_sighted = false;
  IF n_pending <> 1 THEN
    RAISE EXCEPTION 'P0: Decatur (18031) is not the untouched pending row CC_0572 left — found % matching rows', n_pending;
  END IF;

  SELECT count(*) INTO n_keep_before FROM essentials.county_banner_review
   WHERE state_usps = 'IN' AND status = 'keep';
  IF n_keep_before <> 91 THEN
    RAISE EXCEPTION 'P0: expected 91 Indiana keeps from CC_0572, found %', n_keep_before;
  END IF;

  -- 🔴 THE SIGHTING IS ABOUT EVIDENCE, SO THE EVIDENCE HAS TO BE THERE. A caption keep whose
  -- caption, source or confirming page is blank would be a sighting of nothing. The table's
  -- own CHECK (county_banner_candidates_caption_has_evidence) enforces this on the candidate
  -- row; it is re-asserted here because THIS file is the one claiming a person read it.
  SELECT count(*) INTO n_evidence FROM essentials.county_banner_candidates
   WHERE geoid = '18031'
     AND commons_title = 'File:Crafts & Occassions, Greensburg, IN (48477426142).jpg'
     AND located_by = 'caption'
     AND btrim(coalesce(caption_text, '')) <> ''
     AND btrim(coalesce(caption_source_url, '')) <> ''
     AND confirming_source_url = 'https://www.flickr.com/photos/warrenlemay/48477426142/';
  IF n_evidence <> 1 THEN
    RAISE EXCEPTION 'P0: Decatur''s candidate is not the caption-located row with the evidence named in this header (% matching)', n_evidence;
  END IF;

  RAISE NOTICE 'P0 ok: Decatur pending and unsighted, 91 Indiana keeps standing, the caption evidence is present and is the row named above';
END $$;

-- ── THE SIGHTING, AND THE DECISION IT UNBLOCKS ──────────────────────────────────────────────
UPDATE essentials.county_banner_review
   SET status          = 'keep',
       chosen_title    = 'File:Crafts & Occassions, Greensburg, IN (48477426142).jpg',
       vertical_anchor = 0.85,
       focus           = '50% 70%',
       caption_sighted = true,
       decided_at      = now(),
       decided_by      = 'operator'
 WHERE geoid = '18031'
   AND state_usps = 'IN';

-- ── POST-VERIFY ─────────────────────────────────────────────────────────────────────────────
DO $$
DECLARE
  n_keep int; n_left int; n_bad_focus int; n_bad_anchor int; n_unsighted int; n_other int;
BEGIN
  SELECT count(*) INTO n_keep FROM essentials.county_banner_review
   WHERE state_usps = 'IN' AND status = 'keep';
  IF n_keep <> 92 THEN
    RAISE EXCEPTION 'P1: expected all 92 Indiana counties keep, found %', n_keep;
  END IF;

  SELECT count(*) INTO n_left FROM essentials.county_banner_review
   WHERE state_usps = 'IN' AND status <> 'keep';
  IF n_left <> 0 THEN
    RAISE EXCEPTION 'P2: % Indiana counties are still undecided', n_left;
  END IF;

  -- The same shape gate CC_0572 carries: a bare '70%' passes every other check here and in the
  -- table, and CSS then reads it as the HORIZONTAL position and centres the band vertically.
  SELECT count(*) INTO n_bad_focus FROM essentials.county_banner_review
   WHERE state_usps = 'IN' AND status = 'keep'
     AND focus !~ '^[0-9]{1,3}([.][0-9]+)?% [0-9]{1,3}([.][0-9]+)?%$';
  IF n_bad_focus <> 0 THEN
    RAISE EXCEPTION 'P3: % Indiana rows carry a focus that is not a two-axis object-position', n_bad_focus;
  END IF;

  SELECT count(*) INTO n_bad_anchor FROM essentials.county_banner_review
   WHERE state_usps = 'IN' AND status = 'keep'
     AND (vertical_anchor IS NULL OR vertical_anchor < 0 OR vertical_anchor > 1);
  IF n_bad_anchor <> 0 THEN
    RAISE EXCEPTION 'P4: % Indiana rows carry an anchor outside 0-1', n_bad_anchor;
  END IF;

  -- 🔴 P5 IS THE GATE THAT STOPPED CC_0572, AND IT HAS TO GO GREEN FOR THE RIGHT REASON. It
  -- must now pass because the sighting was RECORDED, not because the candidate stopped being
  -- caption-located. So this asserts both halves: no unsighted caption keep anywhere in
  -- Indiana, AND that Decatur's keep is still the caption-located row it was.
  SELECT count(*) INTO n_unsighted
    FROM essentials.county_banner_review r
    JOIN essentials.county_banner_candidates c
      ON c.geoid = r.geoid AND c.commons_title = r.chosen_title
   WHERE r.state_usps = 'IN' AND c.located_by = 'caption' AND r.caption_sighted = false;
  IF n_unsighted <> 0 THEN
    RAISE EXCEPTION 'P5: % Indiana keeps are caption-located and unsighted', n_unsighted;
  END IF;

  PERFORM 1
    FROM essentials.county_banner_review r
    JOIN essentials.county_banner_candidates c
      ON c.geoid = r.geoid AND c.commons_title = r.chosen_title
   WHERE r.geoid = '18031' AND c.located_by = 'caption' AND r.caption_sighted = true;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'P5: Decatur''s keep is not a SIGHTED caption row — P5 went green for the wrong reason';
  END IF;

  SELECT count(*) INTO n_other FROM essentials.county_banner_review
   WHERE state_usps <> 'IN' AND caption_sighted = true;
  IF n_other <> 0 THEN
    RAISE EXCEPTION 'P6: this file touched % rows outside Indiana', n_other;
  END IF;

  RAISE NOTICE 'CC_0573 ok: Indiana is 92 of 92 keep, Decatur sighted, no unsighted caption keep, nothing outside Indiana touched';
END $$;

COMMIT;
