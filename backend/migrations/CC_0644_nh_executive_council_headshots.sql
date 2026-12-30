-- CC_0644: headshots for the 4 new New Hampshire Executive Councilors, in office from 2027-01-07 (seated by CC_0643).
--
-- STATUS: APPLIED to prod 2026-12-30, read back: 4 of 4 wired. Do not apply again: P1 refuses it.
-- APPROVAL: the operator approved all 4 finished crops on one contact sheet on 2026-12-30. The uploaded files are those crops;
-- each public copy was downloaded again and is byte-identical.
-- SOURCE AND RIGHTS (image file, sha256 and crop: backend/data/nh-council-headshots-2026/sources.json):
--   Luz Bay: https://www.luzbay.run/
--     press_use: no copyright line or photo restriction found on the page, read 2026-12-30
--   Lisa Kennedy Sheldon: https://www.lisakennedysheldon.com/about
--     press_use: no copyright line or photo restriction found on the page, read 2026-12-30; none in the site terms either
--   Jim O'Connell: https://oconnellfornh.com/
--     press_use: no copyright line or photo restriction found on the page, read 2026-12-30. The file is in this campaign site's own media library, not on its front page
--   Melanie Levesque: https://www.melaniefornh.com/
--     unknown: leftover template copyright line, no photo terms: "2035 by Business Name. Made with Wix Studio"
-- OVERWRITTEN VALUES: NONE. P1 refuses anybody who already has a photo, an origin page or an image row.
-- ROLLBACK: for these 4 ids, delete the politician_images row and set photo_custom_url and photo_origin_url NULL.
BEGIN;

CREATE TEMP TABLE cc_0644_in ON COMMIT DROP AS
SELECT v.pid::uuid AS pid, v.name, v.title, v.page, v.lic, 'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/' || v.pid || '-headshot.jpg' AS url
  FROM (VALUES
    ('8c159f53-b37b-40a3-a465-235e04ee08bd', 'Luz Bay', 'Executive Councilor, District 1', 'https://www.luzbay.run/', 'press_use'),
    ('75f1c633-3fbd-40b6-92b7-f55db538a948', 'Lisa Kennedy Sheldon', 'Executive Councilor, District 3', 'https://www.lisakennedysheldon.com/about', 'press_use'),
    ('37e4d54a-19f8-4b87-a1d5-1969ef5fad75', 'Jim O''Connell', 'Executive Councilor, District 4', 'https://oconnellfornh.com/', 'press_use'),
    ('bd94e86c-010f-4493-a519-72eeed4e8b04', 'Melanie Levesque', 'Executive Councilor, District 5', 'https://www.melaniefornh.com/', 'unknown')
  ) AS v(pid, name, title, page, lic);

CREATE TEMP TABLE cc_0644_before ON COMMIT DROP AS SELECT count(*) AS n FROM essentials.politician_images;

DO $$
DECLARE bad text;
BEGIN
  SELECT string_agg(t.name, ', ') INTO bad FROM cc_0644_in t
   WHERE NOT EXISTS (SELECT 1 FROM essentials.politicians p WHERE p.id = t.pid AND p.is_active AND p.full_name = t.name
                       AND p.photo_custom_url IS NULL AND p.photo_origin_url IS NULL)
      OR EXISTS (SELECT 1 FROM essentials.politician_images i WHERE i.politician_id = t.pid);
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0644 P1: missing, renamed, or already has a photo: %', bad; END IF;
  SELECT string_agg(t.name, ', ') INTO bad FROM cc_0644_in t
   WHERE NOT EXISTS (SELECT 1 FROM essentials.office_terms ot JOIN essentials.offices o ON o.id = ot.office_id AND o.title = t.title
       JOIN essentials.districts d ON d.id = o.district_id AND lower(d.state) = 'nh'
      WHERE ot.politician_id = t.pid AND ot.term_start = DATE '2027-01-07');
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0644 P2: does not take the stated seat: %', bad; END IF;
END $$;

INSERT INTO essentials.politician_images (politician_id, url, type, photo_license) SELECT pid, url, 'default', lic FROM cc_0644_in;
UPDATE essentials.politicians p SET photo_custom_url = t.url, photo_origin_url = t.page FROM cc_0644_in t WHERE p.id = t.pid;

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM cc_0644_in t
    JOIN essentials.politicians p ON p.id = t.pid AND p.photo_custom_url = t.url AND p.photo_origin_url = t.page
    JOIN essentials.politician_images i ON i.politician_id = t.pid AND i.type = 'default' AND i.url = t.url AND i.photo_license = t.lic;
  IF n <> 4 THEN RAISE EXCEPTION 'CC_0644 V1: only % of 4 fully wired', n; END IF;
  SELECT (SELECT count(*) FROM essentials.politician_images) - b.n INTO n FROM cc_0644_before b;
  IF n <> 4 THEN RAISE EXCEPTION 'CC_0644 V2: % image rows added, expected 4', n; END IF;
  RAISE NOTICE 'CC_0644 OK: 4 headshots wired';
END $$;

COMMIT;
