-- CC_0575_in_headshots_elkhart.sql
-- CC_0575: headshots for four Elkhart County officials seated by CC_0574 — the three county
-- commissioners and the coroner. These are the ONLY portraits the three counties CC_0574 seeded
-- publish anywhere; see "WHAT THE OTHER 66 HAVE" below, which is a measurement, not a shrug.
--
-- SOURCE. Each image was read from the department's own page on elkhartcounty.com on 2026-12-02:
--   commissioners  /en/government/elkhart-county-government-officials/elkhart-county-commissioners/
--   coroner        /en/all-departments/coroner/
-- 🔴 elkhartcounty.com answers HTTP 403 (Cloudflare) to curl, to Node with the full browser header
--    set, and to headless Chrome. The pages were read in a real automated browser; the image files
--    then came out of plain curl once the request carried `Sec-Fetch-Dest: image` and a Referer —
--    a thin request is refused and a complete one is not (CLAUDE.md, "a User-Agent alone is not a
--    browser").
--
-- 🔴 LICENCE IS `unknown`, AND THAT IS A READ RESULT, NOT A DEFAULT. Only FEDERAL US government
--    works are public domain (17 USC §105); a county's are not, and Elkhart County publishes no
--    photo policy. Recording anything else would tell the public it may reuse a photograph nobody
--    cleared. This is the same call CC_0570 made for St. Joseph County's three commissioners.
--
-- EACH IMAGE WAS LOOKED AT. Nothing we run asks whether a file contains a face, so all four were
-- opened and read as pictures before being accepted: each is a single person, face visible, not a
-- badge, seal, group photo or building. The operator then approved them from a contact sheet
-- showing the PRODUCTION CROP rather than the source file.
--   ⚠ Bob Barnes' source is named IMG_1113_3.width-500.jpg — a positional filename that names
--     nobody. Only the page's own alt text ("Bob Barnes (3)") ties that image to that person, so
--     his card was flagged for a face check and the operator approved it with that flag visible.
--   ⚠ ALL FOUR ARE UPSCALED, because every source is smaller than the 600x750 target: Barnes
--     x1.50 (500x500), Rogers x1.50 (500x499), Weirick x2.53 (297x297) and Miller x3.66
--     (188x206). Miller's is soft and is accepted as such. Recorded so nobody later reads the
--     softness as a processing fault.
--
-- STORAGE. Each was centre-cropped to 4:5, resized to 600x750 (Lanczos, q90) and uploaded to
-- politician_photos/<politician_id>-headshot.jpg. All four were then re-fetched from the public
-- URL and compared byte for byte against the local file: 4 of 4 identical. A 200 is not evidence,
-- so the check is controlled — a key that does not exist answers HTTP 400.
--
-- WHAT THE OTHER 66 HAVE: nothing to find, and that was measured rather than assumed.
--   Elkhart (19 of 23 left)   every other department page carries a name, email and phone and no
--                             photograph; the council page has only a 2022 GROUP photo.
--   Starke (22 of 22)         no portraits anywhere. Its sheriff's gallery serves images captioned
--                             alt="Sheriff" — those were opened, and they are photographs of the
--                             justice centre and a courtroom. Alt text is not a portrait.
--   Switzerland (25 of 25)    no images at all; the state-hosted pages are name, email, phone.
--
-- 🔴 BOTH COLUMNS ARE WRITTEN. The grid reads politician_images[]; the backend reads the scalar
--    politicians.photo_custom_url. Writing one and not the other renders a correct API response
--    and a blank face.
-- 🔴 OVERWRITTEN VALUES: none. All four rows carry photo_origin_url IS NULL, photo_custom_url IS
--    NULL and zero politician_images rows before this file runs, and the preconditions refuse
--    unless that is still true.
-- STATUS: APPLIED to prod 2026-12-02. Dry run OK, then three tamper controls. The one that mattered was the
--   IDENTITY SWAP — Barnes' image row pointed at Rogers' file, which leaves the row count, the type and the licence
--   all correct, and the gate caught it by asserting each row's URL carries its OWN politician's id. A scalar tamper
--   (Miller's photo_custom_url pointing elsewhere than his image row) went red on the both-columns gate. A licence
--   tamper (unknown -> public_domain) went red too, but on the SAME gate as the swap and with an indistinguishable
--   message, so the predicate was changed to name the failing arm; re-run, the two now read 'licence=public_domain'
--   and 'url points at 8889a898-...'. Then APPLIED. Storage: all 4 re-fetched from the public URL and byte-compared,
--   4 of 4 identical, with a control confirming a key that does not exist answers HTTP 400. Live browse returns each
--   person's own file, and the rendered Essentials profile for Bob Barnes was LOOKED AT: the portrait decodes at
--   600x750 and the page shows 'Elkhart County Commission - District 1' with a Photo: source link. 🔴 APPLIED: do
--   not regenerate this file; a county change is a new migration.
-- Apply with: node scripts/apply-migration-file.mjs migrations/CC_0575_in_headshots_elkhart.sql
BEGIN;

-- ─── 0. Preconditions ───
DO $$
DECLARE n int;
BEGIN
  -- the four people exist, are active, and are the ones CC_0574 seated
  SELECT count(*) INTO n FROM essentials.politicians p
   WHERE p.is_active AND (p.id, p.full_name) IN (
     ('b7652866-20be-59eb-a9c6-eb8b76112a37'::uuid, 'Bob Barnes'),
     ('8889a898-b261-5487-9bc1-7a94d487fbce'::uuid, 'Brad Rogers'),
     ('4649ee0e-ecb0-5318-814b-222e18130acf'::uuid, 'Suzanne Weirick'),
     ('cd44d0b6-664a-5679-967f-82d77aae9b06'::uuid, 'Mervin D. Miller'));
  IF n <> 4 THEN RAISE EXCEPTION 'CC_0575 pre: expected the 4 CC_0574 Elkhart people by (id, name), found %', n; END IF;

  -- each still holds the Elkhart County seat this file credits them with
  SELECT count(*) INTO n
    FROM essentials.office_current_holder och
    JOIN essentials.offices o ON o.id = och.office_id
    JOIN essentials.chambers ch ON ch.id = o.chamber_id
    JOIN essentials.governments g ON g.id = ch.government_id
   WHERE g.geo_id = '18039' AND g.state = 'IN'
     AND (och.politician_id, o.title) IN (
       ('b7652866-20be-59eb-a9c6-eb8b76112a37'::uuid, 'Commission - District 1'),
       ('8889a898-b261-5487-9bc1-7a94d487fbce'::uuid, 'Commission - District 2'),
       ('4649ee0e-ecb0-5318-814b-222e18130acf'::uuid, 'Commission - District 3'),
       ('cd44d0b6-664a-5679-967f-82d77aae9b06'::uuid, 'Coroner'));
  IF n <> 4 THEN RAISE EXCEPTION 'CC_0575 pre: the 4 people do not hold the 4 Elkhart seats named here (% of 4)', n; END IF;

  -- 🔴 nothing is overwritten: no image row, no scalar, no origin
  SELECT count(*) INTO n FROM essentials.politician_images
   WHERE politician_id IN ('b7652866-20be-59eb-a9c6-eb8b76112a37'::uuid, '8889a898-b261-5487-9bc1-7a94d487fbce'::uuid,
                           '4649ee0e-ecb0-5318-814b-222e18130acf'::uuid, 'cd44d0b6-664a-5679-967f-82d77aae9b06'::uuid);
  IF n <> 0 THEN RAISE EXCEPTION 'CC_0575 pre: % image row(s) already exist for these 4 — this file would duplicate, not fill', n; END IF;
  SELECT count(*) INTO n FROM essentials.politicians
   WHERE id IN ('b7652866-20be-59eb-a9c6-eb8b76112a37'::uuid, '8889a898-b261-5487-9bc1-7a94d487fbce'::uuid,
                '4649ee0e-ecb0-5318-814b-222e18130acf'::uuid, 'cd44d0b6-664a-5679-967f-82d77aae9b06'::uuid)
     AND (photo_custom_url IS NOT NULL OR photo_origin_url IS NOT NULL);
  IF n <> 0 THEN RAISE EXCEPTION 'CC_0575 pre: % of the 4 already carry a photo_custom_url or photo_origin_url', n; END IF;
END $$;

-- ─── 1. The image rows (what the grid reads) ───
INSERT INTO essentials.politician_images (politician_id, url, type, photo_license)
SELECT v.pid, v.url, 'default', 'unknown'
  FROM (VALUES
    ('b7652866-20be-59eb-a9c6-eb8b76112a37'::uuid, 'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/b7652866-20be-59eb-a9c6-eb8b76112a37-headshot.jpg'),
    ('8889a898-b261-5487-9bc1-7a94d487fbce'::uuid, 'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/8889a898-b261-5487-9bc1-7a94d487fbce-headshot.jpg'),
    ('4649ee0e-ecb0-5318-814b-222e18130acf'::uuid, 'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/4649ee0e-ecb0-5318-814b-222e18130acf-headshot.jpg'),
    ('cd44d0b6-664a-5679-967f-82d77aae9b06'::uuid, 'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/cd44d0b6-664a-5679-967f-82d77aae9b06-headshot.jpg')
  ) AS v(pid, url);

-- ─── 2. The scalars (what the backend reads), and the page each was read from ───
UPDATE essentials.politicians p
   SET photo_custom_url = v.url,
       photo_origin_url = v.origin
  FROM (VALUES
    ('b7652866-20be-59eb-a9c6-eb8b76112a37'::uuid,
     'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/b7652866-20be-59eb-a9c6-eb8b76112a37-headshot.jpg',
     'https://elkhartcounty.com/en/government/elkhart-county-government-officials/elkhart-county-commissioners/'),
    ('8889a898-b261-5487-9bc1-7a94d487fbce'::uuid,
     'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/8889a898-b261-5487-9bc1-7a94d487fbce-headshot.jpg',
     'https://elkhartcounty.com/en/government/elkhart-county-government-officials/elkhart-county-commissioners/'),
    ('4649ee0e-ecb0-5318-814b-222e18130acf'::uuid,
     'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/4649ee0e-ecb0-5318-814b-222e18130acf-headshot.jpg',
     'https://elkhartcounty.com/en/government/elkhart-county-government-officials/elkhart-county-commissioners/'),
    ('cd44d0b6-664a-5679-967f-82d77aae9b06'::uuid,
     'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/cd44d0b6-664a-5679-967f-82d77aae9b06-headshot.jpg',
     'https://elkhartcounty.com/en/all-departments/coroner/')
  ) AS v(pid, url, origin)
 WHERE p.id = v.pid;

-- ─── 3. Post-verify ───
DO $$
DECLARE n int; bad text;
BEGIN
  -- exactly four rows, each 'default', each 'unknown', each pointing at ITS OWN politician's file
  SELECT count(*) INTO n FROM essentials.politician_images pi
   WHERE pi.politician_id IN ('b7652866-20be-59eb-a9c6-eb8b76112a37'::uuid, '8889a898-b261-5487-9bc1-7a94d487fbce'::uuid,
                              '4649ee0e-ecb0-5318-814b-222e18130acf'::uuid, 'cd44d0b6-664a-5679-967f-82d77aae9b06'::uuid);
  IF n <> 4 THEN RAISE EXCEPTION 'CC_0575 post: % image row(s), expected 4', n; END IF;

  -- 🔴 ASSERT THE DISCRIMINATING FIELD, NOT THE COUNT. A swap between two of these four leaves
  --    every count above correct, so check that each row's URL carries its OWN politician's id.
  -- ⚠ AND IT SAYS WHICH FIELD, NOT JUST WHICH ROW. This predicate has three arms, so it fails for
  --    exactly one reason and a bare row list prints none of it: a licence tamper and an identity
  --    tamper produced the same message until this named the arm (CLAUDE.md, "a predicate of
  --    several && conditions fails for exactly one reason, and nothing prints it").
  SELECT string_agg(p.full_name || ': ' ||
           concat_ws(', ',
             CASE WHEN pi.type IS DISTINCT FROM 'default' THEN 'type=' || coalesce(pi.type, '(null)') END,
             CASE WHEN pi.photo_license IS DISTINCT FROM 'unknown' THEN 'licence=' || coalesce(pi.photo_license, '(null)') END,
             CASE WHEN pi.url IS DISTINCT FROM 'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/' || p.id::text || '-headshot.jpg'
                  THEN 'url points at ' || coalesce(regexp_replace(pi.url, '^.*/', ''), '(null)') END), '; ') INTO bad
    FROM essentials.politicians p
    JOIN essentials.politician_images pi ON pi.politician_id = p.id
   WHERE p.id IN ('b7652866-20be-59eb-a9c6-eb8b76112a37'::uuid, '8889a898-b261-5487-9bc1-7a94d487fbce'::uuid,
                  '4649ee0e-ecb0-5318-814b-222e18130acf'::uuid, 'cd44d0b6-664a-5679-967f-82d77aae9b06'::uuid)
     AND (pi.type IS DISTINCT FROM 'default'
          OR pi.photo_license IS DISTINCT FROM 'unknown'
          OR pi.url IS DISTINCT FROM 'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/' || p.id::text || '-headshot.jpg');
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0575 post: image row wrong — %', bad; END IF;

  -- both columns, and they agree with the image row
  SELECT string_agg(p.full_name, '; ') INTO bad
    FROM essentials.politicians p
    JOIN essentials.politician_images pi ON pi.politician_id = p.id
   WHERE p.id IN ('b7652866-20be-59eb-a9c6-eb8b76112a37'::uuid, '8889a898-b261-5487-9bc1-7a94d487fbce'::uuid,
                  '4649ee0e-ecb0-5318-814b-222e18130acf'::uuid, 'cd44d0b6-664a-5679-967f-82d77aae9b06'::uuid)
     AND (p.photo_custom_url IS DISTINCT FROM pi.url
          OR p.photo_origin_url IS NULL
          OR p.photo_origin_url NOT LIKE 'https://elkhartcounty.com/en/%');
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0575 post: scalar disagrees with the image row, or origin missing, for %', bad; END IF;

  -- nothing outside these four was touched: no other Elkhart/Starke/Switzerland person gained an image
  SELECT count(*) INTO n
    FROM essentials.politicians p
    JOIN essentials.politician_images pi ON pi.politician_id = p.id
    JOIN essentials.office_terms ot ON ot.politician_id = p.id
    JOIN essentials.offices o ON o.id = ot.office_id
    JOIN essentials.chambers ch ON ch.id = o.chamber_id
    JOIN essentials.governments g ON g.id = ch.government_id
   WHERE g.geo_id IN ('18039', '18149', '18155')
     AND p.id NOT IN ('b7652866-20be-59eb-a9c6-eb8b76112a37'::uuid, '8889a898-b261-5487-9bc1-7a94d487fbce'::uuid,
                      '4649ee0e-ecb0-5318-814b-222e18130acf'::uuid, 'cd44d0b6-664a-5679-967f-82d77aae9b06'::uuid);
  IF n <> 0 THEN RAISE EXCEPTION 'CC_0575 post: % image row(s) on people this file does not name', n; END IF;

  RAISE NOTICE 'CC_0575 OK: 4 Elkhart headshots, licence unknown, both columns written';
END $$;

COMMIT;
