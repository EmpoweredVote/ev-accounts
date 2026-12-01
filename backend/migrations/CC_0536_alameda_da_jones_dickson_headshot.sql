-- CC_0536_alameda_da_jones_dickson_headshot.sql
-- CC_0536: headshot for Ursula Jones Dickson, seated Alameda County District Attorney
-- (politician 224a5725-a1bd-4cfd-99a9-63a63e0c8857).
--
-- SOURCE. The District Attorney's own site, "About the DA" page, https://alcoda.org/about-the-da/, read 2026-11-28.
-- The page shows one portrait, alt text "District Attorney Ursula Jones Dickson":
-- https://da.alamedacountyca.gov/wp-content/uploads/2025/07/DA-Headshot.jpg -- 1164x1671 colour JPEG, 374,966 bytes,
-- Last-Modified 2025-08-15, sha256 prefix 5a90d63a. It is cut from an event photograph: a sliver of a second person's
-- dark jacket sits along the lower-left edge.
-- PROCESSING (@napi-rs/canvas, JPEG q90): 4:5 crop 960x1200 at (170,120), downscaled x0.625 to 600x750. The crop keeps
-- the whole head and shoulders and leaves out the second person entirely. Nothing composited; no colour changes.
-- Looked at by eye after cropping: one face, colour, no frame, no text, no second person.
-- Uploaded as a NEW object politician_photos/<politician id>-headshot.jpg (the upload refuses to overwrite); the public
-- copy was re-downloaded byte-identical on the plain and a cache-busted URL (sha256 prefix e586ed43, 114,291 bytes).
-- Copy in backend/data/alameda-da-headshot-2026/jones-dickson.jpg.
-- ⚠ check-portrait-framing.mjs / check-headshot-faces.py not run (no ffmpeg / Python here); by-eye review only.
-- OVERWRITTEN VALUES: none -- measured 2026-11-28: no politician_images row, photo_custom_url NULL, photo_origin_url NULL.
BEGIN;

CREATE TEMP TABLE cc0536_new ON COMMIT DROP AS
SELECT 'd0c56edb-f379-4b93-a799-e52ad17d85a7'::uuid AS img_id,
       '224a5725-a1bd-4cfd-99a9-63a63e0c8857'::uuid AS pid,
       'Ursula Jones Dickson'::text AS name,
       'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/224a5725-a1bd-4cfd-99a9-63a63e0c8857-headshot.jpg'::text AS url,
       'https://alcoda.org/about-the-da/'::text AS origin;

-- Precondition: the right person, seated as Alameda County DA, and nothing to overwrite.
DO $$
DECLARE n int; seated int; imgs int;
BEGIN
  SELECT count(*) INTO n FROM essentials.politicians p JOIN cc0536_new c ON c.pid = p.id
   WHERE p.full_name = c.name AND p.photo_custom_url IS NULL AND p.photo_origin_url IS NULL;
  IF n <> 1 THEN RAISE EXCEPTION 'CC_0536 precondition: expected Ursula Jones Dickson with empty photo fields, found %', n; END IF;

  SELECT count(*) INTO seated
    FROM essentials.office_current_holder och
    JOIN essentials.offices o     ON o.id = och.office_id
    JOIN essentials.chambers ch   ON ch.id = o.chamber_id
    JOIN essentials.governments g ON g.id = ch.government_id
    JOIN cc0536_new c ON c.pid = och.politician_id
   WHERE o.title = 'District Attorney' AND g.name = 'Alameda County, California, US';
  IF seated <> 1 THEN RAISE EXCEPTION 'CC_0536 precondition: expected her seated as Alameda County District Attorney, found %', seated; END IF;

  SELECT count(*) INTO imgs FROM essentials.politician_images i JOIN cc0536_new c ON c.pid = i.politician_id;
  IF imgs <> 0 THEN RAISE EXCEPTION 'CC_0536 precondition: expected no politician_images row, found %', imgs; END IF;
END $$;

INSERT INTO essentials.politician_images (id, politician_id, url, type, photo_license)
SELECT c.img_id, c.pid, c.url, 'default',
       'Alameda County District Attorney''s Office official portrait (alcoda.org "About the DA" page, read 2026-11-28); 1164x1671 event photograph cropped 4:5 to exclude a second person, downscaled to 600x750, nothing composited by us. No rights statement found on the page. (CC_0536)'
  FROM cc0536_new c;

UPDATE essentials.politicians p
   SET photo_custom_url = c.url,
       photo_origin_url = c.origin
  FROM cc0536_new c
 WHERE p.id = c.pid AND p.photo_custom_url IS NULL AND p.photo_origin_url IS NULL;

DO $$
DECLARE ok int;
BEGIN
  SELECT count(*) INTO ok
    FROM cc0536_new c JOIN essentials.politicians p ON p.id = c.pid
   WHERE p.photo_custom_url = c.url AND p.photo_origin_url = c.origin
     AND (SELECT count(*) FROM essentials.politician_images i WHERE i.politician_id = c.pid) = 1
     AND (SELECT count(*) FROM essentials.politician_images i WHERE i.politician_id = c.pid AND i.id = c.img_id AND i.url = c.url) = 1;
  IF ok <> 1 THEN RAISE EXCEPTION 'CC_0536: image wiring wrong for Ursula Jones Dickson'; END IF;
  RAISE NOTICE 'CC_0536 OK: Ursula Jones Dickson headshot wired';
END $$;

COMMIT;
