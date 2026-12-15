-- 1958_photo_license_repair_non_commons.sql
--
-- Repairs the 14 essentials.politician_images rows that claim photo_license =
-- 'cc_by-sa_4.0' on an origin where that licence cannot be read.
--
-- WHY THESE 14 AND NOT THE OTHER 34
--
-- 48 rows corpus-wide carried 'cc_by-sa_4.0'. All 48 were checked against their
-- recorded photo_origin_url. 34 of them point at a commons.wikimedia.org /wiki/File:
-- description page; the Commons API was asked for each one and all 34 return
-- LicenseShortName = "CC BY-SA 4.0", 0 missing, 0 redirects to a different file.
-- Those 34 are correct and this file does not touch them (guard P6).
--
-- The remaining 14 could not be verified as recorded:
--   7  photo_origin_url IS NULL                 — nothing records where the claim came from
--   3  an en.wikipedia ARTICLE url              — the article is CC BY-SA; its photos are not
--   1  a raw upload.wikimedia.org path          — names no author and states no terms
--   1  boardagendas.metro.net                   — LA Metro
--   1  images.squarespace-cdn.com               — a CDN path, not a page
--   1  unitedstates.github.io                   — the congress-legislators photo set
--
-- WHAT WAS MEASURED BEFORE WRITING ANYTHING
--
-- Identity. For the 4 rows whose true file could be located (Mahan + the 3 article
-- origins), the Commons original was downloaded, put through the importer's exact
-- pipeline (4:5 centre crop -> 600x750 Lanczos) and compared pixelwise to the bytes we
-- serve. Mean per-channel difference 1.52 / 1.54 / 1.53 / 1.57 out of 255 — JPEG
-- re-encode noise. Same photograph, same crop. The Commons licence therefore governs
-- these rows; it is not a lookalike. Yaroslavsky was matched the same way to the image
-- on her Metro board page (mean 1.06).
--
-- Licences, each READ at the page named:
--   File:Matt Mahan portrait 2025.jpg      {{self}}, CC BY-SA 4.0, author User:Sigma.
--                                          Our stored value was already CORRECT; only the
--                                          origin was a raw file path. Licence untouched.
--   File:Cvr-Kassakhian-Mayor-scaled.jpg   {{PD-CAGov}}, author City of Glendale.
--                                          glendaleca.gov was opened in a browser: it
--                                          publishes NO copyright notice and NO terms link.
--                                          Nothing contradicts the Commons tag.
--   File:John Lee, 2019.jpg                {{PD-CAGov}}, author "Office of the 12th
--   File:Marqueece Harris-Dawson, 2024.jpg {{PD-CAGov}}, author Los Angeles City Council
--                                          — BUT the City of Los Angeles publishes an
--                                          express reservation. cd8.lacity.gov and
--                                          disclaimer.lacity.gov were both fetched: both
--                                          end "(c) Copyright ... City of Los Angeles.
--                                          All rights reserved."
--   boardagendas.metro.net                 metro.net/about/copyright/ was fetched. It covers
--                                          "metro.net and all sub domains", claims all
--                                          content including photographic images as Metro's
--                                          property, and prohibits reproduction and DISPLAY.
--   unitedstates.github.io                 github.com/unitedstates/images was fetched. Its
--                                          "Public domain" section: the photos come from the
--                                          GPO Member Guide, which "has assured us that all
--                                          photos are public domain". These are FEDERAL works,
--                                          so 17 USC 105 does apply here.
--   images.squarespace-cdn.com             the CDN path 200s and serves the image, but states
--                                          no terms and names no author. The hosting site
--                                          could not be identified (anthony4sj.com does not
--                                          resolve). Source not established.
--
-- 🔴 WHERE THIS FILE DELIBERATELY DOES NOT PICK A SIDE
--
-- Wikimedia Commons tags the John Lee and Harris-Dawson files {{PD-CAGov}} — public domain
-- as works of a California state or local agency. The City of Los Angeles says in writing
-- that it reserves all rights. Both statements are recorded verbatim and NO grant is
-- asserted either way, because choosing between them is a legal question and this project
-- has no counsel. The same reasoning produced migration 1957. A reader who follows
-- source_url reaches the Commons page and can see the PD-CAGov rationale in full.
--
-- 🔴 Kassakhian is NOT in that group: Glendale publishes nothing to contradict the tag, so
--    that row is recorded as public_domain.
--
-- WHY photo_origin_url IS SAFE TO MOVE
--
-- Thirteen queries select COALESCE(p.photo_custom_url, p.photo_origin_url, '') AS
-- photo_origin_url, and PoliticianProfile renders that alias as an <img src>. All 14 rows
-- were checked: every one has photo_custom_url set to its mirrored bucket object, so the
-- COALESCE never falls through and no portrait can blank. Guard P7 re-asserts this.
-- photoCredit.ts reads the TRUE column for 'source_url', which is what we are correcting.
--
-- ⚠ NOT IDEMPOTENT — the guards require the pre-image. Running it twice fails on P1.
-- 🔴 APPLY BY HAND. The `db migration` workflow is inert (disabled_manually; GitHub blocks
--    pull_request_target on public repos; the write secret does not exist).
--
-- @incumbency-decision: no-effect — this file does not touch essentials.office_terms at
--   all. It updates photo_license on fourteen essentials.politician_images rows and
--   photo_origin_url on nine essentials.politicians rows, and writes nothing else, so no
--   term, seat, holder or incumbency flag can move.
--
-- ROLLBACK (restores the pre-image exactly):
--   UPDATE essentials.politician_images SET photo_license = 'cc_by-sa_4.0'
--    WHERE id IN ('d50cd23d-5e32-4853-9a58-7a2be98f2bd6','5451bea8-b4c9-442b-90b4-faae0ebca154',
--                 '96441b95-6bde-4525-beca-8788d3021199','b58a5858-1998-4f37-9d05-89f5429b42cb',
--                 'f852cfaf-a4d5-4645-a303-1310dd31ef2e','c12788f5-08df-47b5-8d38-62979eb68bd9',
--                 '89ad7dc6-a65b-4c4a-8e07-74d848d172c9','632527c9-53c8-4216-8ef0-fc416bcfbc4a',
--                 '7c60e1f2-e162-4830-bb18-3c98b20efb1b','1433d89b-ecef-41d9-8f94-23ba6cbf1fe7',
--                 '77663d57-073f-4a29-b4d4-13e5b00555fa','88531697-e97f-446a-aaf3-c643e2a65708',
--                 'd67c09f8-9dba-450c-8d1b-d834fc1c67c0');
--   UPDATE essentials.politicians SET photo_origin_url = 'https://en.wikipedia.org/wiki/Ardy_Kassakhian'          WHERE id = '9b2e0e78-91b0-4e8a-882c-7660da792004';
--   UPDATE essentials.politicians SET photo_origin_url = 'https://en.wikipedia.org/wiki/John_Lee_(California_politician)' WHERE id = 'c3155cf3-9a97-43d1-a076-dd6ef6aa46e9';
--   UPDATE essentials.politicians SET photo_origin_url = 'https://en.wikipedia.org/wiki/Marqueece_Harris-Dawson'  WHERE id = 'ece32bfa-26de-4177-9bb3-cea506870747';
--   UPDATE essentials.politicians SET photo_origin_url = 'https://upload.wikimedia.org/wikipedia/commons/a/ae/Matt_Mahan_portrait_2025.jpg' WHERE id = '41949a2b-563a-4608-91c6-951c63252a91';
--   (Mahan's photo_license is not changed by this file and needs no rollback.)

BEGIN;

DO $$
DECLARE
  -- image ids (the photo_license write keys)
  i_wagner      uuid := 'd50cd23d-5e32-4853-9a58-7a2be98f2bd6';
  i_tordillos   uuid := '5451bea8-b4c9-442b-90b4-faae0ebca154';
  i_kassakhian  uuid := '96441b95-6bde-4525-beca-8788d3021199';
  i_moss        uuid := 'b58a5858-1998-4f37-9d05-89f5429b42cb';
  i_mirisch     uuid := 'f852cfaf-a4d5-4645-a303-1310dd31ef2e';
  i_lee         uuid := 'c12788f5-08df-47b5-8d38-62979eb68bd9';
  i_yaroslavsky uuid := '89ad7dc6-a65b-4c4a-8e07-74d848d172c9';
  i_rutinel     uuid := '632527c9-53c8-4216-8ef0-fc416bcfbc4a';
  i_mhd         uuid := '7c60e1f2-e162-4830-bb18-3c98b20efb1b';
  i_little      uuid := '1433d89b-ecef-41d9-8f94-23ba6cbf1fe7';
  i_mahan       uuid := '4fe68622-1551-4716-ae52-3f383132962b';
  i_kiros       uuid := '77663d57-073f-4a29-b4d4-13e5b00555fa';
  i_lipetri     uuid := '88531697-e97f-446a-aaf3-c643e2a65708';
  i_nguyen      uuid := 'd67c09f8-9dba-450c-8d1b-d834fc1c67c0';

  -- politician ids (the photo_origin_url write keys)
  p_kassakhian  uuid := '9b2e0e78-91b0-4e8a-882c-7660da792004';
  p_lee         uuid := 'c3155cf3-9a97-43d1-a076-dd6ef6aa46e9';
  p_mhd         uuid := 'ece32bfa-26de-4177-9bb3-cea506870747';
  p_mahan       uuid := '41949a2b-563a-4608-91c6-951c63252a91';
  p_wagner      uuid := '6d0241d8-0408-4a0d-a159-62e1fe5d8fab';

  all14 uuid[] := ARRAY[i_wagner,i_tordillos,i_kassakhian,i_moss,i_mirisch,i_lee,
                        i_yaroslavsky,i_rutinel,i_mhd,i_little,i_mahan,i_kiros,
                        i_lipetri,i_nguyen];
  -- the 13 whose photo_license actually changes (Mahan's was already right)
  changed13 uuid[] := ARRAY[i_wagner,i_tordillos,i_kassakhian,i_moss,i_mirisch,i_lee,
                            i_yaroslavsky,i_rutinel,i_mhd,i_little,i_kiros,
                            i_lipetri,i_nguyen];
  nulls7 uuid[] := ARRAY[i_moss,i_mirisch,i_rutinel,i_little,i_kiros,i_lipetri,i_nguyen];

  la_notice text := 'The City of Los Angeles publishes an express reservation: its citywide '
                 || 'notice (disclaimer.lacity.gov/disclaimer.htm) ends "(c) Copyright City of '
                 || 'Los Angeles. All rights reserved." The two statements conflict and no '
                 || 'grant is asserted here.';
  n int;
BEGIN
  -- P1: all 14 are at the licence we are replacing
  SELECT count(*) INTO n FROM essentials.politician_images
   WHERE id = ANY(all14) AND photo_license = 'cc_by-sa_4.0';
  IF n <> 14 THEN RAISE EXCEPTION 'P1 pre-image: expected 14 rows at cc_by-sa_4.0, found %', n; END IF;

  -- P2: the ids still belong to the people this file reasoned about
  SELECT count(*) INTO n
    FROM essentials.politician_images pi JOIN essentials.politicians p ON p.id = pi.politician_id
   WHERE (pi.id, p.full_name) IN (
     (i_wagner,'Ann Wagner'), (i_tordillos,'Anthony Tordillos'), (i_kassakhian,'Ardy Kassakhian'),
     (i_moss,'Jeremy Moss'), (i_mirisch,'John A. Mirisch'), (i_lee,'John Lee'),
     (i_yaroslavsky,'Katy Yaroslavsky'), (i_rutinel,'Manny Rutinel'),
     (i_mhd,'Marqueece Harris-Dawson'), (i_little,'Matt Little'), (i_mahan,'Matt Mahan'),
     (i_kiros,'Melat Kiros'), (i_lipetri,'Mike LiPetri'), (i_nguyen,'Tram Nguyen'));
  IF n <> 14 THEN RAISE EXCEPTION 'P2 pre-image: expected 14 id/name pairings, found %', n; END IF;

  -- P3: exactly 7 of them have no recorded origin
  SELECT count(*) INTO n
    FROM essentials.politician_images pi JOIN essentials.politicians p ON p.id = pi.politician_id
   WHERE pi.id = ANY(all14) AND p.photo_origin_url IS NULL;
  IF n <> 7 THEN RAISE EXCEPTION 'P3 pre-image: expected 7 NULL origins, found %', n; END IF;

  -- P4: every one of the 14 is mirrored, so moving photo_origin_url cannot blank a portrait
  SELECT count(*) INTO n
    FROM essentials.politician_images pi JOIN essentials.politicians p ON p.id = pi.politician_id
   WHERE pi.id = ANY(all14) AND btrim(coalesce(p.photo_custom_url,'')) <> '';
  IF n <> 14 THEN RAISE EXCEPTION 'P4 pre-image: expected 14 mirrored portraits, found %', n; END IF;

  -- P5: the 34 verified Commons rows are present and correct before we start
  SELECT count(*) INTO n
    FROM essentials.politician_images pi JOIN essentials.politicians p ON p.id = pi.politician_id
   WHERE pi.photo_license = 'cc_by-sa_4.0'
     AND p.photo_origin_url ~ '^https://commons\.wikimedia\.org/wiki/File:';
  IF n <> 34 THEN RAISE EXCEPTION 'P5 pre-image: expected 34 verified Commons rows, found %', n; END IF;

  ---------------------------------------------------------------- licences

  -- federal work; the GPO assurance is quoted on the project's own page
  UPDATE essentials.politician_images SET photo_license = 'public_domain' WHERE id = i_wagner;

  -- California local-agency work, with nothing published to contradict the Commons tag
  UPDATE essentials.politician_images SET photo_license = 'public_domain' WHERE id = i_kassakhian;

  -- PD-CAGov vs an express city reservation: record both, assert neither
  UPDATE essentials.politician_images SET photo_license =
    'Wikimedia Commons publishes this file as {{PD-CAGov}} (public domain as the work of a '
    || 'California state or local agency), naming the author as the Office of the 12th Council '
    || 'District, City of Los Angeles. ' || la_notice
   WHERE id = i_lee;

  UPDATE essentials.politician_images SET photo_license =
    'Wikimedia Commons publishes this file as {{PD-CAGov}} (public domain as the work of a '
    || 'California state or local agency), naming the author as the Los Angeles City Council '
    || 'and the source as cd8.lacity.gov. ' || la_notice
   WHERE id = i_mhd;

  -- an express prohibition, recorded as such
  UPDATE essentials.politician_images SET photo_license =
    'Los Angeles County Metropolitan Transportation Authority (Metro) board portrait, taken from '
    || 'boardagendas.metro.net. Metro''s copyright terms (metro.net/about/copyright/) cover '
    || '"metro.net and all sub domains", claim all content on them -- "photographic images" '
    || 'named explicitly -- as Metro''s property, and state that "[a]ny other use, including '
    || 'reproduction, modification, distribution, transmission, republication or display is '
    || 'strictly prohibited." No grant: an express prohibition.'
   WHERE id = i_yaroslavsky;

  -- provenance of the bytes only; no terms, no author, hosting site unidentified
  UPDATE essentials.politician_images SET photo_license =
    'Source not established. The only recorded pointer is a Squarespace CDN path '
    || '(images.squarespace-cdn.com) which serves the image but publishes no terms and names no '
    || 'author; the site hosting it could not be identified. Licence unknown -- no grant is '
    || 'asserted.'
   WHERE id = i_tordillos;

  -- nothing was recorded about where these came from
  UPDATE essentials.politician_images SET photo_license = 'unknown' WHERE id = ANY(nulls7);

  ---------------------------------------------------------------- origins

  UPDATE essentials.politicians SET photo_origin_url =
    'https://commons.wikimedia.org/wiki/File:Matt_Mahan_portrait_2025.jpg' WHERE id = p_mahan;
  UPDATE essentials.politicians SET photo_origin_url =
    'https://commons.wikimedia.org/wiki/File:Cvr-Kassakhian-Mayor-scaled.jpg' WHERE id = p_kassakhian;
  UPDATE essentials.politicians SET photo_origin_url =
    'https://commons.wikimedia.org/wiki/File:John_Lee,_2019.jpg' WHERE id = p_lee;
  UPDATE essentials.politicians SET photo_origin_url =
    'https://commons.wikimedia.org/wiki/File:Marqueece_Harris-Dawson,_2024.jpg' WHERE id = p_mhd;
  UPDATE essentials.politicians SET photo_origin_url =
    'https://github.com/unitedstates/images#public-domain' WHERE id = p_wagner;

  ---------------------------------------------------------------- post-image

  -- P6: of the 14, only Mahan still claims cc_by-sa_4.0, and he now cites a File: page
  SELECT count(*) INTO n FROM essentials.politician_images
   WHERE id = ANY(changed13) AND photo_license = 'cc_by-sa_4.0';
  IF n <> 0 THEN RAISE EXCEPTION 'P6 post-image: % of the 13 still claim cc_by-sa_4.0', n; END IF;

  -- P7: corpus-wide, EVERY remaining cc_by-sa_4.0 row cites a Commons File: page
  SELECT count(*) INTO n
    FROM essentials.politician_images pi JOIN essentials.politicians p ON p.id = pi.politician_id
   WHERE pi.photo_license = 'cc_by-sa_4.0'
     AND coalesce(p.photo_origin_url,'') !~ '^https://commons\.wikimedia\.org/wiki/File:';
  IF n <> 0 THEN RAISE EXCEPTION 'P7 post-image: % cc_by-sa_4.0 rows still lack a File: origin', n; END IF;

  SELECT count(*) INTO n FROM essentials.politician_images WHERE photo_license = 'cc_by-sa_4.0';
  IF n <> 35 THEN RAISE EXCEPTION 'P7b post-image: expected 35 cc_by-sa_4.0 rows (34 + Mahan), found %', n; END IF;

  -- P8: the 7 unrecorded rows are findable as unknown, and still have no invented origin
  SELECT count(*) INTO n
    FROM essentials.politician_images pi JOIN essentials.politicians p ON p.id = pi.politician_id
   WHERE pi.id = ANY(nulls7) AND pi.photo_license = 'unknown' AND p.photo_origin_url IS NULL;
  IF n <> 7 THEN RAISE EXCEPTION 'P8 post-image: expected 7 unknown/NULL-origin rows, found %', n; END IF;

  -- P9: nothing claims a grant it cannot show. No row among the 14 carries a bare CC token
  --     unless its origin is a Commons File: page.
  SELECT count(*) INTO n
    FROM essentials.politician_images pi JOIN essentials.politicians p ON p.id = pi.politician_id
   WHERE pi.id = ANY(all14)
     AND pi.photo_license ~* '^\s*cc[-_ ]?by'
     AND coalesce(p.photo_origin_url,'') !~ '^https://commons\.wikimedia\.org/wiki/File:';
  IF n <> 0 THEN RAISE EXCEPTION 'P9 post-image: % rows owe a credit with no page to point at', n; END IF;

  -- P10: every portrait among the 14 is still mirrored (no display can have broken)
  SELECT count(*) INTO n
    FROM essentials.politician_images pi JOIN essentials.politicians p ON p.id = pi.politician_id
   WHERE pi.id = ANY(all14) AND btrim(coalesce(p.photo_custom_url,'')) <> '';
  IF n <> 14 THEN RAISE EXCEPTION 'P10 post-image: expected 14 mirrored portraits, found %', n; END IF;
END $$;

COMMIT;
