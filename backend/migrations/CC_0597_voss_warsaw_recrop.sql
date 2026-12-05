-- CC_0597 — Juergen Voss (Warsaw, Common Council District 1): repoint his headshot at a recropped file.
--
-- WHAT: for ONE politician, ad06d2f7-62c0-43b6-8830-fc211c6375e3, rewrites the two places a face is read
--   from — essentials.politicians.photo_custom_url and his one essentials.politician_images row of
--   type 'default'. Nothing else changes: no new image row, no licence change, no second politician
--   touched, photo_origin_url left pointing at Warsaw's own directory page.
--
-- 🔴 OLD VALUES (both held the same URL, and both are overwritten here):
--     essentials.politicians.photo_custom_url
--     essentials.politician_images.url  (type 'default', photo_license 'unknown')
--       OLD: https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/ad06d2f7-62c0-43b6-8830-fc211c6375e3-headshot.jpg
--            sha256 4000a2a66e565c009cf5f6ff93f06e6b4567443b3bfa4fc89c5aa40c3dd0f79e, 45,828 bytes, crop 1151x1439 at (0,12)
--       NEW: https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/ad06d2f7-62c0-43b6-8830-fc211c6375e3-headshot-v2.jpg
--            sha256 6e7e4b97dbcfb5110a1497f6798d3d40258a881c81318c0806d3b4fbb50617e1, 47,314 bytes, crop 1151x1439 at (0,96)
--   🟢 THE OLD OBJECT IS LEFT IN STORAGE, UNTOUCHED. A revert is this file's two UPDATEs with the two
--      URLs swapped, and the picture it names is still there to be served.
--
-- WHY: the operator read the published crop as sitting too low in the frame, and the measurement agrees.
--   Drawn against two portraits already live (ruler.mjs, 10% rules, 2026-12-04):
--
--       crop                 top of hair   eye line   chin    head height
--       Voss as published        20%          48%      78%        58%
--       Voss recropped           15%          43%      73%        58%
--       Downing (live)           10%          33%      57%        46%
--       Reynolds (live)           8%          32%      55%        46%
--
--   The recrop lifts the whole head 5 points and brings the headroom (20% -> 15%) inside the band the
--   live portraits sit in, 11.7-15.9%. His shoulders appear instead of being cut at the tie knot.
--
-- ⚠ WHAT THE SOURCE WILL NOT GIVE: his head still fills 58% of the frame against 46% on the live
--   portraits, and that gap CANNOT be closed. Warsaw's file is 1151x1535; a 4:5 crop at full width is
--   1151x1439, so the crop already uses EVERY PIXEL OF WIDTH and there is nothing beside him to zoom
--   out into. The only correction available is sliding the window down, and the limit is
--   1535 - 1439 = 96 px. The recrop uses all 96. Anything further would mean inventing background the
--   photographer never took. Warsaw publishes no second portrait of him.
--
-- 🔴 WHY A NEW OBJECT NAME RATHER THAN NEW BYTES UNDER THE OLD ONE: every object in politician_photos is
--   stored with `Cache-Control: max-age=31536000`. Overwriting in place keeps the URL and lets the CDN
--   serve the OLD picture for up to a year, which reads as "the fix did not work" and cannot be
--   distinguished from one that truly did not. `upload.mjs` already refuses an upsert for the related
--   reason that it would silently replace a reviewed picture.
--
-- UPLOAD: data/in-headshots-2026/pipeline/upload-one.mjs, 2026-12-04. The public copy was re-downloaded
--   and is byte-identical to the local crop (sha256 above).
-- SCOPE: 1 politician, 1 image row. The 47 other portraits of CC_0595 and CC_0596 are untouched and
--   gate V3 pins every one of the 10,120 politicians that carry a photo_custom_url today.
-- Depends on CC_0595 (which wrote the row this file overwrites).
-- CONTROLS: 9 tampers, 9 distinct gates, each asserted present first and each required to fail on its OWN
--   gate by name (data/in-headshots-2026/tamper-cc0597.mjs). 9 of 9 fired where they should, 2026-12-04.
-- DRY RUN 2026-12-04 (rolled back): OK, 10,119 bystanders pinned, 1 politician and 1 image row updated.
-- APPLIED to prod 2026-12-04 with apply-migration-file.mjs. Post-verify passed; read back after: both the
--   scalar and the image row carry the -v2 object, still 1 image row, licence still unknown.
BEGIN;

-- Pin every other photo in the table, so V3 can prove this file moved exactly one.
CREATE TEMP TABLE cc_0597_bystanders ON COMMIT DROP AS
  SELECT id, photo_custom_url
    FROM essentials.politicians
   WHERE photo_custom_url IS NOT NULL
     AND id <> 'ad06d2f7-62c0-43b6-8830-fc211c6375e3'::uuid;

-- P1: the row is the person this file was written against, and holds exactly the state it expects.
-- 🔴 Each arm is named, because a predicate of several AND conditions fails for one reason and prints none.
DO $$
DECLARE
  v_name text; v_custom text; v_origin text; v_n int; v_url text; v_lic text; v_pin int;
BEGIN
  SELECT full_name, photo_custom_url, photo_origin_url INTO v_name, v_custom, v_origin
    FROM essentials.politicians WHERE id = 'ad06d2f7-62c0-43b6-8830-fc211c6375e3';
  IF v_name IS NULL THEN RAISE EXCEPTION 'CC_0597 P1: no politician ad06d2f7-…'; END IF;
  IF v_name <> 'Juergen Voss' THEN RAISE EXCEPTION 'CC_0597 P1: that id is %, not Juergen Voss', v_name; END IF;
  IF v_custom IS DISTINCT FROM 'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/ad06d2f7-62c0-43b6-8830-fc211c6375e3-headshot.jpg'
    THEN RAISE EXCEPTION 'CC_0597 P1: photo_custom_url is not the CC_0595 file (%). Somebody changed it; re-read before overwriting.', v_custom; END IF;
  IF v_origin IS DISTINCT FROM 'https://www.warsaw.in.gov/Directory.aspx'
    THEN RAISE EXCEPTION 'CC_0597 P1: photo_origin_url is %, not Warsaw''s directory', v_origin; END IF;

  SELECT count(*) INTO v_n FROM essentials.politician_images
   WHERE politician_id = 'ad06d2f7-62c0-43b6-8830-fc211c6375e3';
  IF v_n <> 1 THEN RAISE EXCEPTION 'CC_0597 P2: % image row(s) for him, want exactly 1', v_n; END IF;

  SELECT url, photo_license INTO v_url, v_lic FROM essentials.politician_images
   WHERE politician_id = 'ad06d2f7-62c0-43b6-8830-fc211c6375e3' AND type = 'default';
  IF v_url IS NULL THEN RAISE EXCEPTION 'CC_0597 P2: he has no type=default image row'; END IF;
  IF v_url <> v_custom THEN RAISE EXCEPTION 'CC_0597 P2: the image row (%) and the scalar disagree already', v_url; END IF;
  IF v_lic <> 'unknown' THEN RAISE EXCEPTION 'CC_0597 P2: photo_license is %, not unknown — this file must not change a licence', v_lic; END IF;

  SELECT count(*) INTO v_pin FROM cc_0597_bystanders;
  -- 🔴 A bystander pin that captured nothing would pass V3 vacuously.
  IF v_pin < 1000 THEN RAISE EXCEPTION 'CC_0597 P3: bystander pin holds only % row(s) — it is not watching the table', v_pin; END IF;
  RAISE NOTICE 'CC_0597 pre: Juergen Voss on the CC_0595 crop, 1 default image row, licence unknown, % bystanders pinned', v_pin;
END $$;

UPDATE essentials.politicians
   SET photo_custom_url = 'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/ad06d2f7-62c0-43b6-8830-fc211c6375e3-headshot-v2.jpg'
 WHERE id = 'ad06d2f7-62c0-43b6-8830-fc211c6375e3';

UPDATE essentials.politician_images
   SET url = 'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/ad06d2f7-62c0-43b6-8830-fc211c6375e3-headshot-v2.jpg'
 WHERE politician_id = 'ad06d2f7-62c0-43b6-8830-fc211c6375e3'
   AND type = 'default';

-- V1-V4: both readers moved, nothing else did.
DO $$
DECLARE
  v_custom text; v_url text; v_lic text; v_type text; v_n int; v_moved int;
  NEWURL constant text := 'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/ad06d2f7-62c0-43b6-8830-fc211c6375e3-headshot-v2.jpg';
BEGIN
  -- V1: the scalar the profile and address search read (COALESCE(photo_custom_url, photo_origin_url)).
  SELECT photo_custom_url INTO v_custom FROM essentials.politicians
   WHERE id = 'ad06d2f7-62c0-43b6-8830-fc211c6375e3';
  IF v_custom <> NEWURL THEN RAISE EXCEPTION 'CC_0597 V1: photo_custom_url is %', v_custom; END IF;

  -- V2: the row the grid reads through images[]. Still exactly one, still default, licence untouched.
  SELECT count(*) INTO v_n FROM essentials.politician_images
   WHERE politician_id = 'ad06d2f7-62c0-43b6-8830-fc211c6375e3';
  IF v_n <> 1 THEN RAISE EXCEPTION 'CC_0597 V2: % image row(s) after the update, want 1 — this file must not add one', v_n; END IF;
  SELECT url, type, photo_license INTO v_url, v_type, v_lic FROM essentials.politician_images
   WHERE politician_id = 'ad06d2f7-62c0-43b6-8830-fc211c6375e3';
  IF v_url <> NEWURL THEN RAISE EXCEPTION 'CC_0597 V2: image row url is %', v_url; END IF;
  IF v_type <> 'default' THEN RAISE EXCEPTION 'CC_0597 V2: image row type is %, not default', v_type; END IF;
  IF v_lic <> 'unknown' THEN RAISE EXCEPTION 'CC_0597 V2: photo_license became %', v_lic; END IF;

  -- V3: every other photo in the table is where it was.
  SELECT count(*) INTO v_moved
    FROM cc_0597_bystanders b
    JOIN essentials.politicians p ON p.id = b.id
   WHERE p.photo_custom_url IS DISTINCT FROM b.photo_custom_url;
  IF v_moved <> 0 THEN RAISE EXCEPTION 'CC_0597 V3: % bystander photo(s) moved', v_moved; END IF;

  -- V4: and none of them lost its photo altogether (a NULL would not show up as "distinct" if the
  -- pin itself had been written after the damage; this reads the live table on its own).
  SELECT count(*) INTO v_n FROM essentials.politicians p
    JOIN cc_0597_bystanders b ON b.id = p.id
   WHERE p.photo_custom_url IS NULL;
  IF v_n <> 0 THEN RAISE EXCEPTION 'CC_0597 V4: % bystander(s) now have no photo_custom_url', v_n; END IF;

  RAISE NOTICE 'CC_0597 OK: Juergen Voss repointed at the recropped file in both places, licence unchanged, 0 bystanders moved';
END $$;

COMMIT;
