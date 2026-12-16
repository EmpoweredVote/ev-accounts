-- 1960_cc_attribution_29_resourced.sql
--
-- WHAT THIS CLOSES
--   29 rows corpus-wide carried a Creative Commons licence that REQUIRES ATTRIBUTION
--   while recording no source page, so the credit served to the public named a licence
--   and pointed at nothing. creditIsIncomplete() in backend/src/lib/photoCredit.ts is the
--   definition; it counted 43 when the field was added and 29 at the time of writing.
--   This file records the source file page for 27 of them, corrects 1 wrong licence
--   token discovered in the process, and states plainly that 2 could not be sourced.
--
-- HOW THE 27 WERE IDENTIFIED, AND WHY THE FIRST ANSWER WAS THROWN AWAY
--   A first probe compared a 4:5 CENTRE crop of each candidate against our stored bytes
--   pixelwise and returned ZERO matches out of 25. That result was DISCARDED, not acted
--   on: a positive control over five rows whose origin was already recorded and trusted
--   showed FOUR OF THE FIVE failing to match their own known source. The test assumed
--   our bytes were a centre crop of the source, which is false for rows imported by
--   other paths - politician_images.focal_point exists precisely because crops are
--   positioned per image. A pixel mean cannot tell 'different photo' from 'same photo,
--   different crop', so it carried no information in either direction.
--
--   The replacement adjudicator is SIFT keypoint matching with a RANSAC partial-affine
--   model (4 DOF: rotation, scale, translation), which is invariant to crop, scale and
--   re-encoding. It was GATED BEFORE USE on the same five known-good rows plus the
--   twenty mismatched pairs built from them:
--       TRUE  pairs (stored vs its OWN source)      158 .. 1715 inliers
--       CROSS pairs (stored vs SOMEONE ELSE'S)        0 ..    9 inliers
--   The threshold is 40, inside that gap with roughly 4x margin on each side. Every
--   one of the 27 scored 107 or above.
--
-- 🔴 A SCORE IS NOT IDENTITY. All 27 pairs were also LOOKED AT side by side before this
--   file was written, and each is plainly the same photograph. Two needed more than that
--   because their source file does not name them - see TWO IDENTITY NOTES below.
--
-- WHY WRITING photo_origin_url IS DISPLAY-SAFE HERE
--   ⚠ photo_origin_url is NOT only provenance. Thirteen queries select
--       COALESCE(p.photo_custom_url, p.photo_origin_url, '') AS photo_origin_url
--   and PoliticianProfile renders that as an <img src>. Writing a Commons FILE PAGE into
--   a row with no photo_custom_url would therefore point an <img> at an HTML page and
--   blank the portrait. MEASURED read-only before writing this file: all 29 rows have a
--   non-empty photo_custom_url, so the COALESCE never reaches the column being set, and
--   P3 below refuses to run if that is not still true at apply time.
--
-- TWO IDENTITY NOTES, recorded because they are the weak points of this file
--   Robin Ficker: the probe matched a Maryland GovPics GROUP photo whose title names
--     nobody. Commons also holds a crop of THE SAME Flickr frame (35598540490) titled
--     with his name; it scores 1274 inliers against our bytes against the group shot's
--     696, and its title asserts the identity the group title does not. That file is
--     what this migration records.
--     ⚖ The live crop still contains that second man at lower left. Two replacements
--     were rendered and shown on 2026-12-15 - a tighter crop of the same frame, and a
--     different solo portrait (File:Robin Ficker, 2019.jpg, CC BY-SA 2.0) - and the
--     operator chose to KEEP THE CURRENT IMAGE. So this row's bytes are deliberate,
--     not overlooked, and this file changes provenance only.
--   Byron Sigcho-Lopez: the matched file is titled '22nd Ward Alderman Michael
--     Rodriguez ...' - a REAL AND DIFFERENT Chicago alderman, photographed at the same
--     2019 teachers' rally. The title is a Flickr caption and the same photographer's
--     titles are mutually inconsistent (two visibly different men both titled Byron
--     Sigcho-Lopez). Identity here rests on en.wikipedia using THAT EXACT FILE as the
--     lead image of his biography, which is also the likeliest way the row was built.
--     ⚖ That is editorial corroboration, not proof. It is recorded, not hidden, and if
--     it is ever overturned this row is the first place to look.
--
-- WHAT THIS DOES NOT SETTLE
--   * It does not re-license anything. Each origin page states terms that the row
--     already claimed; 26 of 27 AGREE with the stored token, which is corroboration
--     from a page nobody had consulted when the row was written.
--   * It does not assert that an unmatched row is wrong - only that we cannot support
--     its claim. Both are left on screen with the claim recorded verbatim.
--   * It does not touch the photographs themselves.
--
-- @incumbency-decision: no-effect - this file does not touch essentials.office_terms at
--   all. It sets photo_origin_url on essentials.politicians and photo_license on
--   essentials.politician_images, and writes nothing else, so no term, seat, holder or
--   incumbency flag can move.
--
-- ⚠ NOT IDEMPOTENT. The guards assert the PRE-IMAGE and will RAISE on a second run.
-- 🔴 APPLY BY HAND: npm run db:apply-public -- migrations/1960_cc_attribution_29_resourced.sql
--
-- ROLLBACK (restores the exact pre-image; see the block at the foot of this file).

BEGIN;

DO $$
DECLARE
  n int;
BEGIN

  ----------------------------------------------------------------- PRE-IMAGE
  -- P1: exactly 29 rows carry a CC-BY-family licence with no usable source page.
  SELECT count(*) INTO n
    FROM essentials.politician_images pi
    JOIN essentials.politicians p ON p.id = pi.politician_id
   WHERE pi.photo_license ~* '^\s*cc[-_ ]?by'
     AND (p.photo_origin_url IS NULL OR btrim(p.photo_origin_url) = ''
          OR p.photo_origin_url ~ 'kxsdzaojfaibhuzmclfq|(^|\.)supabase\.co/');
  IF n <> 29 THEN
    RAISE EXCEPTION 'P1: expected 29 incomplete credits, found %', n;
  END IF;

  -- P2: the 29 image ids this file names are exactly those 29 rows.
  SELECT count(*) INTO n FROM essentials.politician_images WHERE id IN (
    'ecdd44de-065e-4d4a-a590-0bb2c489d105',  -- Donna Miller
    '186b3f6e-422e-43d9-a5ff-7503c2a6461c',  -- Jeffrey Hulum III
    '95b59f24-c597-4182-8f24-da2b67fc1481',  -- La Shawn Ford
    '6933ff42-d47b-4d44-a7b8-5b0fefa4318c',  -- Lacey Beaty
    '4e0a081c-2cc1-4f96-a67e-4637afeafe2b',  -- Lea Márquez Peterson
    'c7f191e7-6ba1-4317-ba53-8308768980bb',  -- Luke Bronin
    'c648775b-70ad-43d2-b1f3-d89f87ea6181',  -- Paige Cognetti
    'eb4fed2f-a19e-4ed8-9213-0c532bd25a82',  -- Peter Oberacker
    'f23e08ff-49f5-4ce3-866d-843fc530d029',  -- Robin Ficker
    '0e01b8e8-a2fd-41d1-b354-b29fada2ebce',  -- Kyle Kirkland
    'd63cf501-832e-4515-8eb1-ecc83728891b',  -- Rebecca Cooke
    '03587b74-7409-434f-8674-879770ff583d',  -- Beth Macy
    'ad37c1e5-c1e4-4b5f-94a2-9d352a81a42b',  -- Brad Lander
    'ca77c0c3-5b84-46e6-aa32-cc45c03c02c4',  -- Claire Valdez
    '8f30cf0b-44bd-4be6-b27d-1dd1ab5df089',  -- Daniel Biss
    '1596ba88-f463-44f0-87fe-b1d75d46c355',  -- John Braun
    'd1faf7ea-2905-48be-9d94-a7b49256c888',  -- Michael Echols
    'cf63f35c-3851-4b83-9c15-60c85fd7ae0e',  -- Randy Villegas
    'c512ec80-a055-4943-a109-39fc4e2a70b6',  -- Byron Sigcho-Lopez
    '88217272-9c19-447d-a9df-301bc0503e56',  -- Lily Tang Williams
    '524c31c5-e4a6-4ff7-b361-b4e9edf7a233',  -- Richard Pan
    'b52acf14-a266-462d-ad95-0e8bafca26b8',  -- Tom Horne
    'ab160238-f685-430f-9f90-ba6e27a038c9',  -- Amish Shah
    'b6b6b571-5a40-4399-a12d-0fa098d6aa66',  -- Bo Biteman
    'c2906060-15cb-4d47-b994-02be3e1a1fc5',  -- Eric Descheenie
    'e1f083b5-284d-4184-8da2-94d4c4c2cbad',  -- John Fillmore
    'd8b8a6e7-4a47-4046-87c1-cf6ee72d3e0c',  -- Joseph Chaplik
    '235a404d-27cc-4f6d-9e9c-c899b60240ad',  -- Ralph Alvarado
    '7e6834db-3448-45cf-a08b-4f0a25142b94'  -- Randall Terry
  );
  IF n <> 29 THEN
    RAISE EXCEPTION 'P2: expected 29 named image rows, found %', n;
  END IF;

  -- P3: DISPLAY SAFETY. Every one of the 29 must have a non-empty photo_custom_url,
  --     or writing photo_origin_url would re-point an <img src> at an HTML page.
  SELECT count(*) INTO n
    FROM essentials.politician_images pi
    JOIN essentials.politicians p ON p.id = pi.politician_id
   WHERE pi.id IN (SELECT unnest(ARRAY[
           'ecdd44de-065e-4d4a-a590-0bb2c489d105',
           '186b3f6e-422e-43d9-a5ff-7503c2a6461c',
           '95b59f24-c597-4182-8f24-da2b67fc1481',
           '6933ff42-d47b-4d44-a7b8-5b0fefa4318c',
           '4e0a081c-2cc1-4f96-a67e-4637afeafe2b',
           'c7f191e7-6ba1-4317-ba53-8308768980bb',
           'c648775b-70ad-43d2-b1f3-d89f87ea6181',
           'eb4fed2f-a19e-4ed8-9213-0c532bd25a82',
           'f23e08ff-49f5-4ce3-866d-843fc530d029',
           '0e01b8e8-a2fd-41d1-b354-b29fada2ebce',
           'd63cf501-832e-4515-8eb1-ecc83728891b',
           '03587b74-7409-434f-8674-879770ff583d',
           'ad37c1e5-c1e4-4b5f-94a2-9d352a81a42b',
           'ca77c0c3-5b84-46e6-aa32-cc45c03c02c4',
           '8f30cf0b-44bd-4be6-b27d-1dd1ab5df089',
           '1596ba88-f463-44f0-87fe-b1d75d46c355',
           'd1faf7ea-2905-48be-9d94-a7b49256c888',
           'cf63f35c-3851-4b83-9c15-60c85fd7ae0e',
           'c512ec80-a055-4943-a109-39fc4e2a70b6',
           '88217272-9c19-447d-a9df-301bc0503e56',
           '524c31c5-e4a6-4ff7-b361-b4e9edf7a233',
           'b52acf14-a266-462d-ad95-0e8bafca26b8',
           'ab160238-f685-430f-9f90-ba6e27a038c9',
           'b6b6b571-5a40-4399-a12d-0fa098d6aa66',
           'c2906060-15cb-4d47-b994-02be3e1a1fc5',
           'e1f083b5-284d-4184-8da2-94d4c4c2cbad',
           'd8b8a6e7-4a47-4046-87c1-cf6ee72d3e0c',
           '235a404d-27cc-4f6d-9e9c-c899b60240ad',
           '7e6834db-3448-45cf-a08b-4f0a25142b94'
         ]::uuid[]))
     AND (p.photo_custom_url IS NULL OR btrim(p.photo_custom_url) = '');
  IF n <> 0 THEN
    RAISE EXCEPTION 'P3: % of the 29 have no photo_custom_url; writing photo_origin_url would blank their portrait', n;
  END IF;

  -- P4: none of the 29 already carries an origin (this file only ever fills a blank).
  SELECT count(*) INTO n
    FROM essentials.politician_images pi
    JOIN essentials.politicians p ON p.id = pi.politician_id
   WHERE pi.id IN (SELECT unnest(ARRAY[
           'ecdd44de-065e-4d4a-a590-0bb2c489d105',
           '186b3f6e-422e-43d9-a5ff-7503c2a6461c',
           '95b59f24-c597-4182-8f24-da2b67fc1481',
           '6933ff42-d47b-4d44-a7b8-5b0fefa4318c',
           '4e0a081c-2cc1-4f96-a67e-4637afeafe2b',
           'c7f191e7-6ba1-4317-ba53-8308768980bb',
           'c648775b-70ad-43d2-b1f3-d89f87ea6181',
           'eb4fed2f-a19e-4ed8-9213-0c532bd25a82',
           'f23e08ff-49f5-4ce3-866d-843fc530d029',
           '0e01b8e8-a2fd-41d1-b354-b29fada2ebce',
           'd63cf501-832e-4515-8eb1-ecc83728891b',
           '03587b74-7409-434f-8674-879770ff583d',
           'ad37c1e5-c1e4-4b5f-94a2-9d352a81a42b',
           'ca77c0c3-5b84-46e6-aa32-cc45c03c02c4',
           '8f30cf0b-44bd-4be6-b27d-1dd1ab5df089',
           '1596ba88-f463-44f0-87fe-b1d75d46c355',
           'd1faf7ea-2905-48be-9d94-a7b49256c888',
           'cf63f35c-3851-4b83-9c15-60c85fd7ae0e',
           'c512ec80-a055-4943-a109-39fc4e2a70b6',
           '88217272-9c19-447d-a9df-301bc0503e56',
           '524c31c5-e4a6-4ff7-b361-b4e9edf7a233',
           'b52acf14-a266-462d-ad95-0e8bafca26b8',
           'ab160238-f685-430f-9f90-ba6e27a038c9',
           'b6b6b571-5a40-4399-a12d-0fa098d6aa66',
           'c2906060-15cb-4d47-b994-02be3e1a1fc5',
           'e1f083b5-284d-4184-8da2-94d4c4c2cbad',
           'd8b8a6e7-4a47-4046-87c1-cf6ee72d3e0c',
           '235a404d-27cc-4f6d-9e9c-c899b60240ad',
           '7e6834db-3448-45cf-a08b-4f0a25142b94'
         ]::uuid[]))
     AND coalesce(btrim(p.photo_origin_url), '') <> '';
  IF n <> 0 THEN
    RAISE EXCEPTION 'P4: % of the 29 already have a photo_origin_url', n;
  END IF;

  -- P5: the CC-BY family is 129 rows corpus-wide.
  SELECT count(*) INTO n FROM essentials.politician_images
   WHERE photo_license ~* '^\s*cc[-_ ]?by';
  IF n <> 129 THEN
    RAISE EXCEPTION 'P5: expected 129 CC-BY-family rows, found %', n;
  END IF;

  -- P6: the one licence being corrected still reads as it did when measured.
  SELECT count(*) INTO n FROM essentials.politician_images
   WHERE id = '4e0a081c-2cc1-4f96-a67e-4637afeafe2b' AND photo_license = 'cc_by_2.0';
  IF n <> 1 THEN
    RAISE EXCEPTION 'P6: Lea Márquez Peterson no longer reads cc_by_2.0';
  END IF;

  -- P7: the two unsourced rows still carry the tokens their prose will quote.
  SELECT count(*) INTO n FROM essentials.politician_images
   WHERE id = '1596ba88-f463-44f0-87fe-b1d75d46c355' AND photo_license = 'cc_by_4.0';
  IF n <> 1 THEN
    RAISE EXCEPTION 'P7: John Braun no longer reads cc_by_4.0';
  END IF;
  SELECT count(*) INTO n FROM essentials.politician_images
   WHERE id = '7e6834db-3448-45cf-a08b-4f0a25142b94' AND photo_license = 'cc_by-sa_3.0';
  IF n <> 1 THEN
    RAISE EXCEPTION 'P7: Randall Terry no longer reads cc_by-sa_3.0';
  END IF;

  ---------------------------------------------------------------- THE WRITES
  -- 27 source pages. Each was fetched and answered HTTP 200 on 2026-12-15 before
  -- being written here, and all 27 are distinct.
  UPDATE essentials.politicians p SET photo_origin_url = v.origin
    FROM (VALUES
      ('ecdd44de-065e-4d4a-a590-0bb2c489d105'::uuid, 'https://commons.wikimedia.org/wiki/File:Cook_County_Commissioner_Donna_Miller_(cropped).jpg'),  -- Donna Miller | CC BY 2.0 | 584 inliers
      ('186b3f6e-422e-43d9-a5ff-7503c2a6461c'::uuid, 'https://commons.wikimedia.org/wiki/File:Rep._Jeffrey_Hulum_III_(cropped).jpg'),  -- Jeffrey Hulum III | CC BY 2.0 | 516 inliers
      ('95b59f24-c597-4182-8f24-da2b67fc1481'::uuid, 'https://commons.wikimedia.org/wiki/File:La_Shawn_K._Ford_on_11_December_2023_-_8_(cropped).jpg'),  -- La Shawn Ford | CC BY 2.0 | 1213 inliers
      ('6933ff42-d47b-4d44-a7b8-5b0fefa4318c'::uuid, 'https://commons.wikimedia.org/wiki/File:Mayor_Lacey_Beaty_crop.jpg'),  -- Lacey Beaty | CC BY 2.0 | 328 inliers
      ('4e0a081c-2cc1-4f96-a67e-4637afeafe2b'::uuid, 'https://commons.wikimedia.org/wiki/File:Lea_Marquez_Peterson_by_Gage_Skidmore.jpg'),  -- Lea Márquez Peterson | CC BY-SA 3.0 | 306 inliers
      ('c7f191e7-6ba1-4317-ba53-8308768980bb'::uuid, 'https://commons.wikimedia.org/wiki/File:Luke_Bronin_(42831415392).jpg'),  -- Luke Bronin | CC BY 2.0 | 320 inliers
      ('c648775b-70ad-43d2-b1f3-d89f87ea6181'::uuid, 'https://commons.wikimedia.org/wiki/File:Paige_Cognetti_(52165104986)_(3x4a).jpg'),  -- Paige Cognetti | CC BY 2.0 | 990 inliers
      ('eb4fed2f-a19e-4ed8-9213-0c532bd25a82'::uuid, 'https://commons.wikimedia.org/wiki/File:(05-12-25)_NYS_Senator_Peter_Oberacker_(cropped).jpg'),  -- Peter Oberacker | CC BY 2.0 | 566 inliers
      ('f23e08ff-49f5-4ce3-866d-843fc530d029'::uuid, 'https://commons.wikimedia.org/wiki/File:Robin_Ficker_(35598540490).jpg'),  -- Robin Ficker | CC BY 2.0 | 1274 inliers | SUBSTITUTED, see header
      ('0e01b8e8-a2fd-41d1-b354-b29fada2ebce'::uuid, 'https://commons.wikimedia.org/wiki/File:Kyle_Kirkland,_2018.jpg'),  -- Kyle Kirkland | CC BY 3.0 | 511 inliers
      ('d63cf501-832e-4515-8eb1-ecc83728891b'::uuid, 'https://commons.wikimedia.org/wiki/File:Rebecca_Cooke_on_UpNorthNews_March_2025_(cropped).jpg'),  -- Rebecca Cooke | CC BY 3.0 | 2239 inliers
      ('03587b74-7409-434f-8674-879770ff583d'::uuid, 'https://commons.wikimedia.org/wiki/File:Beth_Macy.jpg'),  -- Beth Macy | CC BY 4.0 | 1025 inliers
      ('ad37c1e5-c1e4-4b5f-94a2-9d352a81a42b'::uuid, 'https://commons.wikimedia.org/wiki/File:Brad_Lander.jpg'),  -- Brad Lander | CC BY 4.0 | 440 inliers
      ('ca77c0c3-5b84-46e6-aa32-cc45c03c02c4'::uuid, 'https://commons.wikimedia.org/wiki/File:Queens_Bus_Network_Redesign_Claire_Valdez_(cropped).jpg'),  -- Claire Valdez | CC BY 4.0 | 835 inliers
      ('8f30cf0b-44bd-4be6-b27d-1dd1ab5df089'::uuid, 'https://commons.wikimedia.org/wiki/File:Biss_2026.jpg'),  -- Daniel Biss | CC BY 4.0 | 870 inliers
      ('d1faf7ea-2905-48be-9d94-a7b49256c888'::uuid, 'https://commons.wikimedia.org/wiki/File:Michael_Echols.jpg'),  -- Michael Echols | CC BY 4.0 | 381 inliers
      ('cf63f35c-3851-4b83-9c15-60c85fd7ae0e'::uuid, 'https://commons.wikimedia.org/wiki/File:Randy_Villegas_at_Vota_Palooza_in_2024_(cropped).jpg'),  -- Randy Villegas | CC BY 4.0 | 107 inliers
      ('c512ec80-a055-4943-a109-39fc4e2a70b6'::uuid, 'https://commons.wikimedia.org/wiki/File:22nd_Ward_Alderman_Michael_Rodriguez_Striking_Chicago_Teachers_Surround_City_Hall_10-23-19_4248_(48954717797)_(cropped).jpg'),  -- Byron Sigcho-Lopez | CC BY-SA 2.0 | 1194 inliers
      ('88217272-9c19-447d-a9df-301bc0503e56'::uuid, 'https://commons.wikimedia.org/wiki/File:Lily_Tang_Williams,_2016_(cropped).jpg'),  -- Lily Tang Williams | CC BY-SA 2.0 | 936 inliers
      ('524c31c5-e4a6-4ff7-b361-b4e9edf7a233'::uuid, 'https://commons.wikimedia.org/wiki/File:Richard_Pan_2010.jpg'),  -- Richard Pan | CC BY-SA 2.0 | 463 inliers
      ('b52acf14-a266-462d-ad95-0e8bafca26b8'::uuid, 'https://commons.wikimedia.org/wiki/File:Tom_Horne_(52801743945)_(crop).jpg'),  -- Tom Horne | CC BY-SA 2.0 | 529 inliers
      ('ab160238-f685-430f-9f90-ba6e27a038c9'::uuid, 'https://commons.wikimedia.org/wiki/File:Amish_Shah_by_Gage_Skidmore_2.jpg'),  -- Amish Shah | CC BY-SA 3.0 | 407 inliers
      ('b6b6b571-5a40-4399-a12d-0fa098d6aa66'::uuid, 'https://commons.wikimedia.org/wiki/File:Bo_Biteman_by_Gage_Skidmore.jpg'),  -- Bo Biteman | CC BY-SA 3.0 | 444 inliers
      ('c2906060-15cb-4d47-b994-02be3e1a1fc5'::uuid, 'https://commons.wikimedia.org/wiki/File:Eric_Descheenie_by_Gage_Skidmore.jpg'),  -- Eric Descheenie | CC BY-SA 3.0 | 317 inliers
      ('e1f083b5-284d-4184-8da2-94d4c4c2cbad'::uuid, 'https://commons.wikimedia.org/wiki/File:John_Fillmore_by_Gage_Skidmore.jpg'),  -- John Fillmore | CC BY-SA 3.0 | 342 inliers
      ('d8b8a6e7-4a47-4046-87c1-cf6ee72d3e0c'::uuid, 'https://commons.wikimedia.org/wiki/File:Joseph_Chaplik_by_Gage_Skidmore.jpg'),  -- Joseph Chaplik | CC BY-SA 3.0 | 371 inliers
      ('235a404d-27cc-4f6d-9e9c-c899b60240ad'::uuid, 'https://commons.wikimedia.org/wiki/File:Ralph_Alvarado_by_Gage_Skidmore.jpg')  -- Ralph Alvarado | CC BY-SA 3.0 | 510 inliers
    ) AS v(image_id, origin)
   WHERE p.id = (SELECT pi.politician_id FROM essentials.politician_images pi
                  WHERE pi.id = v.image_id);
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 27 THEN
    RAISE EXCEPTION 'W1: expected to set 27 origins, set %', n;
  END IF;

  -- 1 licence correction. The row claimed CC BY 2.0; the file page it is now linked to
  -- states CC BY-SA 3.0. Share-alike is not in what we were telling the public.
  UPDATE essentials.politician_images SET photo_license = 'cc_by-sa_3.0'
   WHERE id = '4e0a081c-2cc1-4f96-a67e-4637afeafe2b';  -- Lea Márquez Peterson
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 1 THEN
    RAISE EXCEPTION 'W2: licence correction touched % rows', n;
  END IF;

  -- 2 rows we could not source. The claim is preserved inside the prose; the token is
  -- not left standing on its own, because standing alone it tells a reader they may
  -- reuse the photograph on terms nobody has verified.
  UPDATE essentials.politician_images SET photo_license =
    'Source not established. This row was imported carrying the token cc_by_4.0, but the file it was taken from has not been identified. A reverse-image search of Wikimedia Commons on 2026-12-15 - SIFT keypoint matching under a RANSAC partial-affine model, validated beforehand on five rows whose origin was already known (true pairs scored 158-1715 inliers; the twenty mismatched pairs built from those same five scored 0-9) - returned no candidate file at all for this name. The original claim is recorded here verbatim and is NOT asserted: no grant of reuse is made on the strength of it, and the photograph is left in place rather than deleted so the record of what was claimed survives.'
   WHERE id = '1596ba88-f463-44f0-87fe-b1d75d46c355';  -- John Braun
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 1 THEN
    RAISE EXCEPTION 'W3: John Braun prose touched % rows', n;
  END IF;
  UPDATE essentials.politician_images SET photo_license =
    'Source not established. This row was imported carrying the token cc_by-sa_3.0, but the file it was taken from has not been identified. A reverse-image search of Wikimedia Commons on 2026-12-15 - SIFT keypoint matching under a RANSAC partial-affine model, validated beforehand on five rows whose origin was already known (true pairs scored 158-1715 inliers; the twenty mismatched pairs built from those same five scored 0-9) - returned candidates, none of which scored above 13 inliers against the stored photograph, far below the threshold of 40. The original claim is recorded here verbatim and is NOT asserted: no grant of reuse is made on the strength of it, and the photograph is left in place rather than deleted so the record of what was claimed survives.'
   WHERE id = '7e6834db-3448-45cf-a08b-4f0a25142b94';  -- Randall Terry
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 1 THEN
    RAISE EXCEPTION 'W3: Randall Terry prose touched % rows', n;
  END IF;

  ---------------------------------------------------------------- POST-IMAGE
  -- P8: no incomplete credit remains anywhere in the corpus.
  SELECT count(*) INTO n
    FROM essentials.politician_images pi
    JOIN essentials.politicians p ON p.id = pi.politician_id
   WHERE pi.photo_license ~* '^\s*cc[-_ ]?by'
     AND (p.photo_origin_url IS NULL OR btrim(p.photo_origin_url) = ''
          OR p.photo_origin_url ~ 'kxsdzaojfaibhuzmclfq|(^|\.)supabase\.co/');
  IF n <> 0 THEN
    RAISE EXCEPTION 'P8: % incomplete credits remain', n;
  END IF;

  -- P9: the CC-BY family is now 127 - the two prose rows no longer read as a bare
  --     CC-BY token, which is the point of rewriting them.
  SELECT count(*) INTO n FROM essentials.politician_images
   WHERE photo_license ~* '^\s*cc[-_ ]?by';
  IF n <> 127 THEN
    RAISE EXCEPTION 'P9: expected 127 CC-BY-family rows after, found %', n;
  END IF;

  -- P10: no origin written here points at our own bucket. A CDN self-reference would
  --      present our copy of a photograph as the page that licensed it.
  SELECT count(*) INTO n
    FROM essentials.politician_images pi
    JOIN essentials.politicians p ON p.id = pi.politician_id
   WHERE pi.id IN (SELECT unnest(ARRAY[
           'ecdd44de-065e-4d4a-a590-0bb2c489d105',
           '186b3f6e-422e-43d9-a5ff-7503c2a6461c',
           '95b59f24-c597-4182-8f24-da2b67fc1481',
           '6933ff42-d47b-4d44-a7b8-5b0fefa4318c',
           '4e0a081c-2cc1-4f96-a67e-4637afeafe2b',
           'c7f191e7-6ba1-4317-ba53-8308768980bb',
           'c648775b-70ad-43d2-b1f3-d89f87ea6181',
           'eb4fed2f-a19e-4ed8-9213-0c532bd25a82',
           'f23e08ff-49f5-4ce3-866d-843fc530d029',
           '0e01b8e8-a2fd-41d1-b354-b29fada2ebce',
           'd63cf501-832e-4515-8eb1-ecc83728891b',
           '03587b74-7409-434f-8674-879770ff583d',
           'ad37c1e5-c1e4-4b5f-94a2-9d352a81a42b',
           'ca77c0c3-5b84-46e6-aa32-cc45c03c02c4',
           '8f30cf0b-44bd-4be6-b27d-1dd1ab5df089',
           'd1faf7ea-2905-48be-9d94-a7b49256c888',
           'cf63f35c-3851-4b83-9c15-60c85fd7ae0e',
           'c512ec80-a055-4943-a109-39fc4e2a70b6',
           '88217272-9c19-447d-a9df-301bc0503e56',
           '524c31c5-e4a6-4ff7-b361-b4e9edf7a233',
           'b52acf14-a266-462d-ad95-0e8bafca26b8',
           'ab160238-f685-430f-9f90-ba6e27a038c9',
           'b6b6b571-5a40-4399-a12d-0fa098d6aa66',
           'c2906060-15cb-4d47-b994-02be3e1a1fc5',
           'e1f083b5-284d-4184-8da2-94d4c4c2cbad',
           'd8b8a6e7-4a47-4046-87c1-cf6ee72d3e0c',
           '235a404d-27cc-4f6d-9e9c-c899b60240ad'
         ]::uuid[]))
     AND (p.photo_origin_url !~ '^https://commons\.wikimedia\.org/wiki/File:'
          OR p.photo_origin_url ~ 'kxsdzaojfaibhuzmclfq|(^|\.)supabase\.co/');
  IF n <> 0 THEN
    RAISE EXCEPTION 'P10: % of the 27 origins are not a Commons file page', n;
  END IF;

  -- P11: display is untouched - every one of the 29 still resolves through
  --      photo_custom_url, exactly as it did before this ran.
  SELECT count(*) INTO n
    FROM essentials.politician_images pi
    JOIN essentials.politicians p ON p.id = pi.politician_id
   WHERE pi.id IN (SELECT unnest(ARRAY[
           'ecdd44de-065e-4d4a-a590-0bb2c489d105',
           '186b3f6e-422e-43d9-a5ff-7503c2a6461c',
           '95b59f24-c597-4182-8f24-da2b67fc1481',
           '6933ff42-d47b-4d44-a7b8-5b0fefa4318c',
           '4e0a081c-2cc1-4f96-a67e-4637afeafe2b',
           'c7f191e7-6ba1-4317-ba53-8308768980bb',
           'c648775b-70ad-43d2-b1f3-d89f87ea6181',
           'eb4fed2f-a19e-4ed8-9213-0c532bd25a82',
           'f23e08ff-49f5-4ce3-866d-843fc530d029',
           '0e01b8e8-a2fd-41d1-b354-b29fada2ebce',
           'd63cf501-832e-4515-8eb1-ecc83728891b',
           '03587b74-7409-434f-8674-879770ff583d',
           'ad37c1e5-c1e4-4b5f-94a2-9d352a81a42b',
           'ca77c0c3-5b84-46e6-aa32-cc45c03c02c4',
           '8f30cf0b-44bd-4be6-b27d-1dd1ab5df089',
           '1596ba88-f463-44f0-87fe-b1d75d46c355',
           'd1faf7ea-2905-48be-9d94-a7b49256c888',
           'cf63f35c-3851-4b83-9c15-60c85fd7ae0e',
           'c512ec80-a055-4943-a109-39fc4e2a70b6',
           '88217272-9c19-447d-a9df-301bc0503e56',
           '524c31c5-e4a6-4ff7-b361-b4e9edf7a233',
           'b52acf14-a266-462d-ad95-0e8bafca26b8',
           'ab160238-f685-430f-9f90-ba6e27a038c9',
           'b6b6b571-5a40-4399-a12d-0fa098d6aa66',
           'c2906060-15cb-4d47-b994-02be3e1a1fc5',
           'e1f083b5-284d-4184-8da2-94d4c4c2cbad',
           'd8b8a6e7-4a47-4046-87c1-cf6ee72d3e0c',
           '235a404d-27cc-4f6d-9e9c-c899b60240ad',
           '7e6834db-3448-45cf-a08b-4f0a25142b94'
         ]::uuid[]))
     AND coalesce(btrim(p.photo_custom_url), '') = '';
  IF n <> 0 THEN
    RAISE EXCEPTION 'P11: % rows lost their photo_custom_url', n;
  END IF;

  -- P12: both unsourced rows say so in terms a reader can act on.
  SELECT count(*) INTO n FROM essentials.politician_images
   WHERE id IN ('1596ba88-f463-44f0-87fe-b1d75d46c355', '7e6834db-3448-45cf-a08b-4f0a25142b94')
     AND photo_license LIKE '%no grant of reuse is made%';
  IF n <> 2 THEN
    RAISE EXCEPTION 'P12: expected 2 rows stating no grant, found %', n;
  END IF;

  RAISE NOTICE '1960: 27 origins recorded, 1 licence corrected, 2 stated unsourced';
END $$;

COMMIT;

-- ============================================================== ROLLBACK
-- Restores the exact pre-image. Safe to run as written.
--
-- BEGIN;
--   UPDATE essentials.politicians SET photo_origin_url = NULL
--    WHERE id IN (SELECT politician_id FROM essentials.politician_images
--                  WHERE id IN (
--                    'ecdd44de-065e-4d4a-a590-0bb2c489d105',  -- Donna Miller
--                    '186b3f6e-422e-43d9-a5ff-7503c2a6461c',  -- Jeffrey Hulum III
--                    '95b59f24-c597-4182-8f24-da2b67fc1481',  -- La Shawn Ford
--                    '6933ff42-d47b-4d44-a7b8-5b0fefa4318c',  -- Lacey Beaty
--                    '4e0a081c-2cc1-4f96-a67e-4637afeafe2b',  -- Lea Márquez Peterson
--                    'c7f191e7-6ba1-4317-ba53-8308768980bb',  -- Luke Bronin
--                    'c648775b-70ad-43d2-b1f3-d89f87ea6181',  -- Paige Cognetti
--                    'eb4fed2f-a19e-4ed8-9213-0c532bd25a82',  -- Peter Oberacker
--                    'f23e08ff-49f5-4ce3-866d-843fc530d029',  -- Robin Ficker
--                    '0e01b8e8-a2fd-41d1-b354-b29fada2ebce',  -- Kyle Kirkland
--                    'd63cf501-832e-4515-8eb1-ecc83728891b',  -- Rebecca Cooke
--                    '03587b74-7409-434f-8674-879770ff583d',  -- Beth Macy
--                    'ad37c1e5-c1e4-4b5f-94a2-9d352a81a42b',  -- Brad Lander
--                    'ca77c0c3-5b84-46e6-aa32-cc45c03c02c4',  -- Claire Valdez
--                    '8f30cf0b-44bd-4be6-b27d-1dd1ab5df089',  -- Daniel Biss
--                    'd1faf7ea-2905-48be-9d94-a7b49256c888',  -- Michael Echols
--                    'cf63f35c-3851-4b83-9c15-60c85fd7ae0e',  -- Randy Villegas
--                    'c512ec80-a055-4943-a109-39fc4e2a70b6',  -- Byron Sigcho-Lopez
--                    '88217272-9c19-447d-a9df-301bc0503e56',  -- Lily Tang Williams
--                    '524c31c5-e4a6-4ff7-b361-b4e9edf7a233',  -- Richard Pan
--                    'b52acf14-a266-462d-ad95-0e8bafca26b8',  -- Tom Horne
--                    'ab160238-f685-430f-9f90-ba6e27a038c9',  -- Amish Shah
--                    'b6b6b571-5a40-4399-a12d-0fa098d6aa66',  -- Bo Biteman
--                    'c2906060-15cb-4d47-b994-02be3e1a1fc5',  -- Eric Descheenie
--                    'e1f083b5-284d-4184-8da2-94d4c4c2cbad',  -- John Fillmore
--                    'd8b8a6e7-4a47-4046-87c1-cf6ee72d3e0c',  -- Joseph Chaplik
--                    '235a404d-27cc-4f6d-9e9c-c899b60240ad'  -- Ralph Alvarado
--                  ));
--   UPDATE essentials.politician_images SET photo_license = 'cc_by_2.0'
--    WHERE id = '4e0a081c-2cc1-4f96-a67e-4637afeafe2b';  -- Lea Márquez Peterson
--   UPDATE essentials.politician_images SET photo_license = 'cc_by_4.0'
--    WHERE id = '1596ba88-f463-44f0-87fe-b1d75d46c355';  -- John Braun
--   UPDATE essentials.politician_images SET photo_license = 'cc_by-sa_3.0'
--    WHERE id = '7e6834db-3448-45cf-a08b-4f0a25142b94';  -- Randall Terry
-- COMMIT;
--
-- ⛔ Rolling back restores 29 rows that tell the public a licence and point at nothing,
--    and restores one row claiming CC BY 2.0 for a photograph whose own file page says
--    CC BY-SA 3.0. Do it only to unblock something worse.
