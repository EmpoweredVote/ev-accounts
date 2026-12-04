-- CC_0586_indianapolis_council_headshots.sql
--
-- Seats 18 headshots for the Indianapolis City-County Council (Consolidated City of
-- Indianapolis and Marion County, governments.geo_id = '18097').
--
-- SOURCE. The indy.gov content system (GraphCMS, project ckp3xrh1i657g01xp53az2mv4),
--   read 2026-12-03 through its public GraphQL endpoint. Each councillor's name and
--   image are fields of the SAME `person` record, so the name/photo pairing is the
--   city's own and not inferred from page order or filename. Published page:
--   https://www.indy.gov/agency/city-county-council
--
-- LICENCE = 'unknown' for all 18, deliberately. indy.gov publishes a privacy policy
--   and NO photo, media or copyright policy (checked 2026-12-03: the CMS holds a
--   'privacy-policy' activity and no terms-of-use or press-kit activity). Only FEDERAL
--   works are public domain (17 USC 105); a city's are not, and silence is not a grant.
--   Do not upgrade this to press_use without reading a statement that grants it.
--
-- PRIOR VALUES. All 18 rows had photo_custom_url IS NULL, photo_origin_url IS NULL and
--   ZERO essentials.politician_images rows before this migration. Nothing is overwritten;
--   the pre-check below refuses the run if that is no longer true for a given row.
--
-- RENDER. Each file is the source image centre-cropped to 4:5 and resized to 600x750,
--   JPEG q90, uploaded to the politician_photos bucket as <politician_id>-headshot.jpg
--   and byte-verified by reading its public URL back (sha256 prefix matched, 18/18).
--
-- NOT INCLUDED, and why:
--   District 10 / District 11 - Ali Brown and Crista Lee Wells are still seated in our
--     data but have both left the council (Brown resigned 2026-09-10, Mulholland sworn
--     in 2026-10-05; Wells resigned 2026-10-31, Fries won the caucus 2026-11-23).
--     Their seats are corrected separately; no portrait is attached to a stale seat.
--   4 Marion Superior Court judges (Klineman, Dietrick, J. Marchal, C. Rogers) have no
--     freely-usable portrait: indyjudges.org shows a stock placeholder for Marchal and
--     omits the other three; indycourts.org publishes only the seal and the building.
--
-- Source image provenance, per row (original pixel size -> upscale factor at 600 wide):
--   D1  Leroy Robinson     53824126-0203-407c-8dbb-ef3ef6e3f982.jpg     275x275   x2.73
--   D2  Brienne Delaney    Brienne Delaney.jpg                          500x500   x1.5
--   D3  Dan Boots          485b06e59bc94b1094fc95ebb9305100.jpg         350x350   x2.14
--   D4  Nick Roberts       Nick Roberts Headshot.jpg                    468x468   x1.6
--   D5  Maggie A. Lewis    d678a52f80874955ad45b9a5e649f848.jpg         125x160   x4.8
--   D6  Carlos Perkins     carlos-perkins.jpg                           768x768   x0.98
--   D7  John Barth         JBarth.jfif                                  550x550   x1.36
--   D9  Keith L. Graves    KGraves.jfif                                 550x550   x1.36
--   D15 Rena Allen         Allen.jpg                                    493x589   x1.27
--   D16 Jessica McCormick  JMcCormick.jfif                              550x550   x1.36
--   D17 Jared Evans        JEvans.jfif                                  549x549   x1.37
--   D19 Frank Mascari      FMascari.jfif                                550x550   x1.36
--   D20 Michael-Paul Hart  8521f84bd0f94085a76cf12b7dba597f.jpg         750x1123  x0.8
--   D21 Josh Masquelier    Josh Masquelier HS.jpg                      1093x911   x0.82
--   D22 Paul Annee         PAnnee.jfif                                  550x550   x1.36
--   D23 Derek Cahill       DCahill.jfif                                 200x200   x3.75
--   D24 Michael Dilk       3691209ee0f2405885c1204445220ec3.jpg         750x1125  x0.8
--   D25 Brian Mowery       BMowery.png                                  550x550   x1.36
--   Maggie A. Lewis (x4.8) and Derek Cahill (x3.75) are the city's own low-resolution
--   originals; no better freely-usable source was found. Approved on the contact sheet.
--
-- Idempotent. Dry-run with backend/scripts/dry-run-migration.mjs first.
BEGIN;

CREATE TEMP TABLE _indy_headshots (politician_id uuid, full_name text, url text) ON COMMIT DROP;

INSERT INTO _indy_headshots (politician_id, full_name, url) VALUES
    ('0e72c74b-d47c-49a9-b497-0b31ac536f32'::uuid, 'Leroy Robinson', 'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/0e72c74b-d47c-49a9-b497-0b31ac536f32-headshot.jpg'),
    ('3ed4a71b-70ea-4b17-aa0b-92a70b3138a3'::uuid, 'Brienne Delaney', 'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/3ed4a71b-70ea-4b17-aa0b-92a70b3138a3-headshot.jpg'),
    ('4eb3d4f6-9942-4c33-a2cc-e1b1b7fe073b'::uuid, 'Dan Boots', 'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/4eb3d4f6-9942-4c33-a2cc-e1b1b7fe073b-headshot.jpg'),
    ('3c28ab22-6b1b-4785-8c2a-a37fde3f5034'::uuid, 'Nick Roberts', 'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/3c28ab22-6b1b-4785-8c2a-a37fde3f5034-headshot.jpg'),
    ('b830f46d-3bd1-40cd-ac4c-a74f2a4d9f1b'::uuid, 'Maggie A. Lewis', 'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/b830f46d-3bd1-40cd-ac4c-a74f2a4d9f1b-headshot.jpg'),
    ('83a26da9-ff93-4177-b41b-3593074b9a10'::uuid, 'Carlos Perkins', 'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/83a26da9-ff93-4177-b41b-3593074b9a10-headshot.jpg'),
    ('53b5a350-3d7d-4f1f-88b0-9ac823d3725d'::uuid, 'John Barth', 'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/53b5a350-3d7d-4f1f-88b0-9ac823d3725d-headshot.jpg'),
    ('c4071589-f302-4209-b00b-c0ba7c443ba9'::uuid, 'Keith L. Graves', 'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/c4071589-f302-4209-b00b-c0ba7c443ba9-headshot.jpg'),
    ('31d442e9-1b00-4d34-b744-1b05862d6138'::uuid, 'Rena Allen', 'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/31d442e9-1b00-4d34-b744-1b05862d6138-headshot.jpg'),
    ('3e071858-d809-4535-a297-7b95ab0553c5'::uuid, 'Jessica McCormick', 'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/3e071858-d809-4535-a297-7b95ab0553c5-headshot.jpg'),
    ('272d1333-2eba-4c0a-9d99-a69609c127d9'::uuid, 'Jared Evans', 'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/272d1333-2eba-4c0a-9d99-a69609c127d9-headshot.jpg'),
    ('9689f31f-81d6-4a49-b151-164f7d0b2151'::uuid, 'Frank Mascari', 'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/9689f31f-81d6-4a49-b151-164f7d0b2151-headshot.jpg'),
    ('7ada8ec1-501e-4743-b87e-3089fdaaf593'::uuid, 'Michael-Paul Hart', 'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/7ada8ec1-501e-4743-b87e-3089fdaaf593-headshot.jpg'),
    ('4c7c8e48-f7f0-40d7-8714-bd27dc3ea106'::uuid, 'Josh Masquelier', 'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/4c7c8e48-f7f0-40d7-8714-bd27dc3ea106-headshot.jpg'),
    ('72416a63-afa1-47c9-a3c2-e33fb4056b28'::uuid, 'Paul Annee', 'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/72416a63-afa1-47c9-a3c2-e33fb4056b28-headshot.jpg'),
    ('706ea96f-df73-48e0-a915-e7bdb84e9614'::uuid, 'Derek Cahill', 'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/706ea96f-df73-48e0-a915-e7bdb84e9614-headshot.jpg'),
    ('91eedae4-9baa-4212-a912-f6926bdca8ac'::uuid, 'Michael Dilk', 'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/91eedae4-9baa-4212-a912-f6926bdca8ac-headshot.jpg'),
    ('9eff3a4b-375c-45fd-884e-6f144f572972'::uuid, 'Brian Mowery', 'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/9eff3a4b-375c-45fd-884e-6f144f572972-headshot.jpg');

-- Pre-check 1: every id must exist, be active, and still carry the name we sourced the photo
-- for. An external_id/namesake collision seats the wrong face, and nothing would error.
DO $$
DECLARE bad int;
BEGIN
  SELECT count(*) INTO bad
  FROM _indy_headshots h
  LEFT JOIN essentials.politicians p ON p.id = h.politician_id
  WHERE p.id IS NULL OR p.is_active IS DISTINCT FROM true OR p.full_name IS DISTINCT FROM h.full_name;
  IF bad > 0 THEN
    RAISE EXCEPTION 'CC_0586 pre-check 1: % of 18 rows missing, inactive, or name mismatch', bad;
  END IF;
END $$;

-- Pre-check 2: this migration FILLS a gap; it does not overwrite. Refuse any row that has
-- since acquired a different photo, so a later correction is never silently clobbered.
DO $$
DECLARE bad int;
BEGIN
  SELECT count(*) INTO bad
  FROM _indy_headshots h
  JOIN essentials.politicians p ON p.id = h.politician_id
  WHERE p.photo_custom_url IS NOT NULL AND p.photo_custom_url IS DISTINCT FROM h.url;
  IF bad > 0 THEN
    RAISE EXCEPTION 'CC_0586 pre-check 2: % row(s) already carry a different photo_custom_url', bad;
  END IF;
END $$;

-- The grid reads essentials.politician_images; the backend reads politicians.photo_custom_url.
-- Both must be written or the headshot renders in one surface and not the other.
INSERT INTO essentials.politician_images (politician_id, url, type, photo_license)
SELECT h.politician_id, h.url, 'default', 'unknown'
FROM _indy_headshots h
WHERE NOT EXISTS (
  SELECT 1 FROM essentials.politician_images pi
  WHERE pi.politician_id = h.politician_id AND pi.type = 'default'
);

UPDATE essentials.politician_images pi
SET url = h.url, photo_license = 'unknown'
FROM _indy_headshots h
WHERE pi.politician_id = h.politician_id AND pi.type = 'default' AND pi.url IS DISTINCT FROM h.url;

UPDATE essentials.politicians p
SET photo_custom_url = h.url,
    photo_origin_url = 'https://www.indy.gov/agency/city-county-council'
FROM _indy_headshots h
WHERE p.id = h.politician_id
  AND (p.photo_custom_url IS DISTINCT FROM h.url OR p.photo_origin_url IS DISTINCT FROM 'https://www.indy.gov/agency/city-county-council');

-- Post-verify: assert the discriminating fields on every row, not a count of rows touched.
DO $$
DECLARE good int; expected int := 18;
BEGIN
  SELECT count(*) INTO good
  FROM _indy_headshots h
  JOIN essentials.politicians p ON p.id = h.politician_id
  JOIN essentials.politician_images pi
    ON pi.politician_id = h.politician_id AND pi.type = 'default'
  WHERE p.photo_custom_url = h.url
    AND p.photo_origin_url = 'https://www.indy.gov/agency/city-county-council'
    AND pi.url = h.url
    AND pi.photo_license = 'unknown';
  IF good <> expected THEN
    RAISE EXCEPTION 'CC_0586 post-verify: % of % rows fully seated', good, expected;
  END IF;
  RAISE NOTICE 'CC_0586 ok: % of % Indianapolis council headshots seated', good, expected;
END $$;

-- Exactly one default image row per politician, or the grid picks arbitrarily.
DO $$
DECLARE dupes int;
BEGIN
  SELECT count(*) INTO dupes FROM (
    SELECT pi.politician_id
    FROM essentials.politician_images pi
    JOIN _indy_headshots h ON h.politician_id = pi.politician_id
    WHERE pi.type = 'default'
    GROUP BY pi.politician_id HAVING count(*) > 1
  ) d;
  IF dupes > 0 THEN
    RAISE EXCEPTION 'CC_0586 post-verify: % politician(s) have more than one default image row', dupes;
  END IF;
END $$;

COMMIT;
