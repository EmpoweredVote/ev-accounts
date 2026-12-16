-- 1959_yaroslavsky_photo_resourced.sql
--
-- Re-sources Katy Yaroslavsky's portrait away from LA Metro, whose terms expressly
-- prohibit displaying it, to a Wikimedia Commons file that carries no prohibition.
--
-- WHY THIS ROW HAD TO MOVE
--
-- Migration 1958 recorded, verbatim and without asserting a position, what
-- metro.net/about/copyright/ says. That page covers "metro.net and all sub domains",
-- claims all content on them -- "photographic images" named explicitly -- as Metro's
-- property, and states that "[a]ny other use, including reproduction, modification,
-- distribution, transmission, republication or display is strictly prohibited."
--
-- We were displaying it. 1958 recorded the conflict rather than resolving it, because
-- removing a portrait is a visible change and was the operator's call. The operator
-- has now called it: re-source rather than remove.
--
-- This is categorically different from the lacity.gov reservation handled in 1957 and
-- 1958. Los Angeles asserts copyright but does not forbid display. Metro forbids
-- display in terms. That distinction is why this one row could not simply be recorded
-- and left alone.
--
-- WHAT WAS SEARCHED, AND WHAT WAS NOT FOUND
--
-- Her own office site was checked first and carries NO portrait of her:
--   cd5.lacity.gov redirects to councildistrict5.lacity.gov. Its home page holds a
--   landscape hero and a family snapshot; /about holds three scene photographs
--   (a subway platform, a shopfront, her family); /meet-team holds eleven staff
--   headshots, none of them hers. lacity.gov/government/elected-officials carries no
--   portraits at all -- one image, the site logo.
-- Commons holds six files in Category:Katy Young Yaroslavsky. Three are usable
-- portraits of her; all three are {{PD-CAGov}}. The operator was shown all three as
-- the actual 600x750 production renders, alongside the Metro photo being replaced,
-- and chose this one.
--
-- WHAT THIS FILE DOES NOT SETTLE
--
-- {{PD-CAGov}} is Commons' assertion that the work of a California state or local
-- agency is public domain. Los Angeles contradicts it: councildistrict5.lacity.gov
-- itself was fetched on 2026-12-15 and its footer reads "(c) Copyright 2025 City of
-- Los Angeles. All rights reserved." Both statements are recorded below and NEITHER
-- is asserted -- the same treatment John Lee's and Marqueece Harris-Dawson's rows
-- already carry from 1958. There is no counsel here, so no legal call is made.
-- What this file does change is that no source involved now forbids display.
--
-- PROVENANCE OF THE CHOSEN FILE, STATED HONESTLY
--
--   File:Katy Yaroslavsky, 2024 (cropped).jpg   474 x 632
--   Commons author : the office of Los Angeles City Council District 5
--                    ({{creator|wikidata=Q17077351}} on the parent file)
--   Commons source : https://www.facebook.com/photo.php?fbid=490157447287815
--   It is a crop of a crop: extracted from File:Katy Yaroslavsky, 2024.jpg, which was
--   itself extracted from File:Julio Frenk and Katy Yaroslavsky, 2024.jpg, a
--   two-person photograph with the incoming UCLA chancellor, dated 2024-08-14.
--   At 474x632 it is enlarged ~27% to reach 600x750 and is visibly softer than the
--   alternatives. The operator was shown that upscale factor on the contact sheet and
--   chose this crop anyway.
--
-- THE IMAGE BYTES ARE ALREADY SWAPPED
--
-- The rendered 600x750 crop was uploaded to Supabase Storage BEFORE this migration,
-- overwriting 10678016-146d-4543-941c-00414b4c4ad2-headshot.jpg in place. The CDN was
-- re-read and serves md5 c0172ea62e78c1570ff76841fccdc4ed, byte-identical to the
-- approved render. Bytes first was deliberate: the alternative order would have left
-- the Metro photograph on screen under a licence claiming it public domain.
-- Because the filename is unchanged, essentials.politician_images.url does not move
-- and is not written here.
--
-- WHY MOVING photo_origin_url IS DISPLAY-SAFE
--
-- photo_origin_url is also a display fallback: thirteen queries select
-- COALESCE(p.photo_custom_url, p.photo_origin_url, '') and PoliticianProfile resolves
-- photo_origin_url || images[0].url. Guard P4 proves photo_custom_url is non-empty on
-- this row, so the COALESCE never reaches the column this file rewrites.
--
-- EFFECT ON THE SERVED CREDIT (backend/src/lib/photoCredit.ts)
--
-- The new photo_license is free prose, not a canonical token, so label resolves to ''
-- exactly as it does today. attribution_required is the regex ^\s*cc[-_ ]?by against
-- photo_license: false before, false after. source_url becomes the Commons file page
-- instead of a Metro person page -- a page that names the author, which is how
-- attribution is delivered here. creditIsIncomplete() is unaffected: it fires only on
-- a CC licence with no source_url, and this is not a CC licence.
--
-- @incumbency-decision: no-effect — this file does not touch essentials.office_terms at
--   all. It updates photo_license on one essentials.politician_images row and
--   photo_origin_url on one essentials.politicians row, and writes nothing else, so no
--   term, seat, holder or incumbency flag can move.
--
-- ⚠ NOT IDEMPOTENT. Guards P1 and P2 pin the exact pre-image by md5 and will raise on
--   a second run.
-- 🔴 APPLY BY HAND. The db migration workflow is inert.
--
-- ROLLBACK (database only)
--
--   UPDATE essentials.politician_images SET photo_license =
--     'Los Angeles County Metropolitan Transportation Authority (Metro) board portrait, taken from '
--     || 'boardagendas.metro.net. Metro''s copyright terms (metro.net/about/copyright/) cover '
--     || '"metro.net and all sub domains", claim all content on them -- "photographic images" '
--     || 'named explicitly -- as Metro''s property, and state that "[a]ny other use, including '
--     || 'reproduction, modification, distribution, transmission, republication or display is '
--     || 'strictly prohibited." No grant: an express prohibition.'
--    WHERE id = '89ad7dc6-a65b-4c4a-8e07-74d848d172c9';
--   UPDATE essentials.politicians SET photo_origin_url =
--     'https://boardagendas.metro.net/person/katy-yaroslavsky-f27a1bb4b36e/'
--    WHERE id = '10678016-146d-4543-941c-00414b4c4ad2';
--
--   ⛔ Do NOT also restore the image bytes. Rolling the photograph back would restore
--      the one thing this change exists to stop: displaying a photograph whose owner
--      expressly prohibits display.

BEGIN;

DO $$
DECLARE
  i_yaroslavsky uuid := '89ad7dc6-a65b-4c4a-8e07-74d848d172c9';
  p_yaroslavsky uuid := '10678016-146d-4543-941c-00414b4c4ad2';
  old_lic_md5   text := 'c0285ab22cf50ffb9d9634e96283d593';
  old_origin    text := 'https://boardagendas.metro.net/person/katy-yaroslavsky-f27a1bb4b36e/';
  new_origin    text := 'https://commons.wikimedia.org/wiki/File:Katy_Yaroslavsky,_2024_(cropped).jpg';
  la_notice text := 'The City of Los Angeles publishes an express reservation: its citywide '
                 || 'notice (disclaimer.lacity.gov/disclaimer.htm) ends "(c) Copyright City of '
                 || 'Los Angeles. All rights reserved." The two statements conflict and no '
                 || 'grant is asserted here.';
  n int;
BEGIN
  -- P1: the row is still at the exact Metro licence 1958 wrote, byte for byte
  SELECT count(*) INTO n FROM essentials.politician_images
   WHERE id = i_yaroslavsky AND md5(photo_license) = old_lic_md5;
  IF n <> 1 THEN RAISE EXCEPTION 'P1 pre-image: expected 1 row at the 1958 Metro licence, found %', n; END IF;

  -- P2: the row still belongs to the person this file reasoned about, and still points at Metro
  SELECT count(*) INTO n
    FROM essentials.politician_images pi JOIN essentials.politicians p ON p.id = pi.politician_id
   WHERE pi.id = i_yaroslavsky AND p.id = p_yaroslavsky
     AND p.full_name = 'Katy Yaroslavsky' AND p.photo_origin_url = old_origin;
  IF n <> 1 THEN RAISE EXCEPTION 'P2 pre-image: id/name/origin pairing not as expected, found %', n; END IF;

  -- P3: this is her served image row
  SELECT count(*) INTO n FROM essentials.politician_images
   WHERE id = i_yaroslavsky AND politician_id = p_yaroslavsky AND type = 'default';
  IF n <> 1 THEN RAISE EXCEPTION 'P3 pre-image: expected 1 default image row, found %', n; END IF;

  -- P4: photo_custom_url is non-empty, so rewriting photo_origin_url cannot change what displays
  SELECT count(*) INTO n FROM essentials.politicians
   WHERE id = p_yaroslavsky AND coalesce(photo_custom_url, '') <> '';
  IF n <> 1 THEN RAISE EXCEPTION 'P4 pre-image: photo_custom_url empty, moving origin would change display; found %', n; END IF;

  -- P5: the image is still mirrored into our own bucket, so the bytes we swapped are the bytes served
  SELECT count(*) INTO n FROM essentials.politician_images
   WHERE id = i_yaroslavsky
     AND url = 'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/'
            || p_yaroslavsky || '-headshot.jpg';
  IF n <> 1 THEN RAISE EXCEPTION 'P5 pre-image: row is not mirrored at the expected filename, found %', n; END IF;

  -- P6: hers is the only row corpus-wide sourced to Metro; nothing else is silently in scope
  SELECT count(*) INTO n FROM essentials.politicians
   WHERE photo_origin_url ILIKE '%metro.net%';
  IF n <> 1 THEN RAISE EXCEPTION 'P6 pre-image: expected exactly 1 Metro-sourced origin corpus-wide, found %', n; END IF;

  ------------------------------------------------------------------ writes

  UPDATE essentials.politician_images SET photo_license =
    'Wikimedia Commons publishes this file as {{PD-CAGov}} (public domain as the work of a '
    || 'California state or local agency), naming the author as the office of Los Angeles City '
    || 'Council District 5. It is a crop of a two-person photograph that office posted on '
    || '2024-08-14. ' || la_notice || ' Her own office site (councildistrict5.lacity.gov) was '
    || 'fetched on 2026-12-15 and carries that same reservation, dated 2025.'
   WHERE id = i_yaroslavsky;

  UPDATE essentials.politicians SET photo_origin_url = new_origin
   WHERE id = p_yaroslavsky;

  ------------------------------------------------------------------ post-image

  -- P7: the licence no longer names Metro and no longer records a prohibition
  SELECT count(*) INTO n FROM essentials.politician_images
   WHERE id = i_yaroslavsky
     AND photo_license NOT ILIKE '%metro%'
     AND photo_license NOT ILIKE '%prohibited%'
     AND photo_license LIKE '%{{PD-CAGov}}%';
  IF n <> 1 THEN RAISE EXCEPTION 'P7 post-image: licence did not land as expected, found %', n; END IF;

  -- P8: the origin is the Commons file page that names the author
  SELECT count(*) INTO n FROM essentials.politicians
   WHERE id = p_yaroslavsky AND photo_origin_url = new_origin;
  IF n <> 1 THEN RAISE EXCEPTION 'P8 post-image: origin not repointed, found %', n; END IF;

  -- P9: no row anywhere is sourced to Metro any more
  SELECT count(*) INTO n FROM essentials.politicians
   WHERE photo_origin_url ILIKE '%metro.net%';
  IF n <> 0 THEN RAISE EXCEPTION 'P9 post-image: expected 0 Metro-sourced origins, found %', n; END IF;

  -- P10: the served credit still reports no attribution requirement (prose, not a CC token)
  SELECT count(*) INTO n FROM essentials.politician_images
   WHERE id = i_yaroslavsky AND photo_license !~* '^\s*cc[-_ ]?by';
  IF n <> 1 THEN RAISE EXCEPTION 'P10 post-image: licence now reads as a CC-BY family token, found %', n; END IF;

  -- P11: the 35 verified cc_by-sa_4.0 rows from 1958 are untouched
  SELECT count(*) INTO n FROM essentials.politician_images
   WHERE photo_license = 'cc_by-sa_4.0';
  IF n <> 35 THEN RAISE EXCEPTION 'P11 collateral: expected 35 cc_by-sa_4.0 rows still, found %', n; END IF;
END $$;

COMMIT;
