-- CC_0646: headshot for Karen Liot Hill, New Hampshire Executive Councilor, District 2 (in office; re-elected, see CC_0643).
--
-- STATUS: APPLIED to prod 2026-12-30, read back. Do not apply again: P1 refuses it.
-- APPROVAL: the operator chose this crop on 2026-12-30 over the official council portrait, which is only 290 x 400. The public
-- copy was downloaded again and is byte-identical to the approved crop.
-- SOURCE AND RIGHTS: https://www.karenliothill.com/ — unknown: bare copyright line, no photo terms: "©2026 by Karen Liot Hill".
--   Image file, sha256 and crop: backend/data/nh-council-headshots-2026/sources.json
-- OVERWRITTEN VALUES: NONE. P1 refuses if a photo, origin page or image row already exists.
-- ROLLBACK: delete the politician_images row for this id and set photo_custom_url and photo_origin_url NULL.
BEGIN;

DO $$
DECLARE
  pid constant uuid := '72cae645-9acf-466c-87ce-f8fbae517c23';
  img constant text := 'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/72cae645-9acf-466c-87ce-f8fbae517c23-headshot.jpg';
  n int;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM essentials.politicians p WHERE p.id = pid AND p.is_active AND p.full_name = 'Karen Liot Hill'
                   AND p.photo_custom_url IS NULL AND p.photo_origin_url IS NULL)
     OR EXISTS (SELECT 1 FROM essentials.politician_images i WHERE i.politician_id = pid) THEN
    RAISE EXCEPTION 'CC_0646 P1: missing, renamed, or already has a photo';
  END IF;
  INSERT INTO essentials.politician_images (politician_id, url, type, photo_license) VALUES (pid, img, 'default', 'unknown');
  UPDATE essentials.politicians SET photo_custom_url = img, photo_origin_url = 'https://www.karenliothill.com/' WHERE id = pid;
  SELECT count(*) INTO n FROM essentials.politicians p JOIN essentials.politician_images i ON i.politician_id = p.id
   WHERE p.id = pid AND p.photo_custom_url = img AND i.url = img AND i.type = 'default' AND i.photo_license = 'unknown';
  IF n <> 1 THEN RAISE EXCEPTION 'CC_0646 V1: % rows wired, expected 1', n; END IF;
  RAISE NOTICE 'CC_0646 OK: 1 headshot wired';
END $$;

COMMIT;
