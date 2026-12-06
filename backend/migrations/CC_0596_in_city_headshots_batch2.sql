-- CC_0596_in_city_headshots_batch2.sql
-- CC_0596: headshots for 18 Indiana CITY officials — the councils of Lafayette and South Bend —
-- every one of them in office TODAY and rendering no face on the live site.
--
--   Lafayette  9   (of 11; the mayor and the clerk are not sourced — see below)
--   South Bend  9   (of 11)
--
-- Batch 2 of the city sweep. Batch 1 is CC_0595 (Carmel, Hammond, Elkhart, Warsaw; 30 people,
-- applied 2026-12-04). 🔴 THIS FILE AND CC_0595 TOUCH DIFFERENT PEOPLE AND DIFFERENT CITIES; read
-- CC_0595's own header for its sources and its licence reading, not this one.
--
-- WHY THE CITIES. Measured 2026-12-04, after CC_0595: 1,629 people in office in Indiana have no
-- face anywhere (county 1,335 · local 246 · judicial 27 · local_exec 8 · school 8 · state_lower 3 ·
-- state_exec 2). The COUNTY tier is not where the reachable work is — the county deep dive swept
-- all 92 counties' own sites three times (CC_0548, CC_0552, CC_0576) and took 274 of 1,768; what is
-- left is published by no government body. The LOCAL tier has the cheap shape: a whole council of
-- 8 to 11 people on one page.
--
-- SOURCE. Each city's OWN website, read 2026-12-04 with the full browser header set
-- (data/in-headshots-2026/city-rosters.json and city-person-pages.json name every page;
-- probe.mjs is the reader).
--
-- 🔴 THE BINDING RULE, AND IT IS NOT THE ONE CC_0595 USED. Nothing here is bound by the image's own
--    alt text carrying the full name — neither city publishes that shape, and the two binding modes
--    below were written for them. Nothing is EVER bound by position on the page, by DOM ancestry,
--    by filename alone or by size: every one of those has bound the wrong face before, and on one
--    Fulton County roster the RIGHT portrait was the SMALLEST file on the page.
--
--    LAFAYETTE (9) — "the alt carries their surname AND the text beside the image starts with their
--    whole name". The council page labels each portrait with part of the surname alone
--    (alt="Ahlersmeyer", alt="Williamson", alt="Hession-Weiss") and puts the whole name in the text
--    immediately after it. A surname alone is NOT a person — in-county-deep-dive measured a
--    surname-only rule and rejected it because most hits were other people — so the surname is only
--    half of this binding. 🔴 THE OTHER HALF MUST BE AT THE FRONT OF THAT TEXT, never merely in it:
--    the text after ONE image runs on into the names of everyone further down the list, so a
--    "contains" test binds one face to the whole council. Same rule as the citation gate: LIKE
--    'prefix%'.
--
--    SOUTH BEND (9) — "the page is about them". The city publishes no roster of portraits at all;
--    each official has their own page at /official/<their-name>/, and the portrait on it carries an
--    EMPTY alt. The page's URL slug must carry the whole name, and the image must be one that
--    appears on NO OTHER of the city's person-pages (an image shared between two of them is site
--    chrome or a group photograph). 4 of the 9 also carry the name in the filename; the other 5 do
--    not, and those 5 were badged "verify face" on the sheet the operator approved.
--
-- 🔴🔴 THE CONTROL THAT MATTERS HERE FAILED HONESTLY FIRST, AND THE FILE SAYS SO. Changing the
--    Lafayette rule's `startsWith` to `includes` and re-running produced a BYTE-IDENTICAL binding.
--    The front-of-text test decided nothing on that page, because no two Lafayette officials share
--    a surname and the alt test alone separated all nine. A control set uniform in the property a
--    test depends on cannot test that property, so a fixture that VARIES it was built and watched:
--    data/in-headshots-2026/fixture-surname-collision.mjs serves a page with two councillors
--    surnamed Brown over real HTTP, so the unchanged harvest runs against it. Arm 1, each Brown
--    takes their own face. Arm 2, one change — startsWith to includes — and the duplicate-binding
--    guard throws. Both arms behaved. ▶ On THESE two cities the front-of-text rule is a second
--    carrier held in reserve, not a safeguard that was exercised; harvest-cities.mjs prints that in
--    plain words rather than claiming otherwise.
--
--    The other controls, each able to fail alone: a person we hold for a DIFFERENT Indiana city
--    must not match this page (0 did); a name nobody holds must not match (0 did); no image may
--    bind to two people and no person to two images; at least one city must yield.
--
-- ⚠ A PAGE THAT NAMES PEOPLE IS NOT A PAGE THAT PICTURES THEM, which is why neither city was taken
--   on a name count. Of the 23 cities probed for batch 1, Kokomo names 10 of its 11 and all sixteen
--   of its images are chrome icons; Lawrence names 11 of 11 and carries one GROUP photograph.
--
-- WHO IS NOT HERE, AND WHY. Lafayette's mayor (Tony Roswarski) and clerk (Cindy Murray) have no
-- page: the city homepage does not contain the word "Mayor" at all — its navigation is built in the
-- browser — and /160/Mayors-Office and /157/City-Clerk both answer 404. South Bend's Bianca Tirado
-- and Heidi Beidinger are not on that city's officials index. 🔴 That is a finding about those
-- pages on 2026-12-04, not a claim that no portrait of those four exists.
--
-- EVERY IMAGE WAS LOOKED AT. Nothing we run asks whether a file contains a face. All 18 sources
-- were read as pictures on a contact sheet, and all 18 finished crops on a proof sheet and again on
-- the approval sheet: each is one person, face whole, not a seal, badge, group photo or building.
--
-- 🔴 THE FRAMING WAS MEASURED AGAINST PRODUCTION, BECAUSE THE DETECTOR IS BLIND ON THESE PAGES.
--    Lafayette's nine are a seated council-chamber shot: the head measured 20–25% of the frame
--    against 38–42% on two crops already live from CC_0595, so a straight 4:5 cut would have put
--    nine tiny faces on the grid beside Carmel's (CC_0595). framing.mjs could not see them — it scans down
--    from the frame's own top corners and there is a US flag and an Indiana flag behind every head,
--    so it answered "0%" for eight of the nine, which is a BLIND DETECTOR and not a small headroom.
--    grid.mjs draws a labelled 10% ruler over each production crop AND over two crops already live,
--    so the geometry is read off coordinates against production instead of judged by eye. A
--    per-person zoom and vertical centre were computed from those readings and re-measured twice:
--    all nine Lafayette heads now measure 37–39% of frame with 11.7–15.9% headroom, inside the
--    house band and matching the live baseline. 6 of 18 still read "0%" — every one of them is the
--    blind detector against a flag or a dark studio sweep, confirmed by looking at the drawn line.
--    The picture is the check; the number is a prompt to look.
--
-- PROCESSING (@napi-rs/canvas, JPEG q90): alpha flattened onto WHITE — never removeAlpha, which
-- leaves the arbitrary RGB under transparent pixels and manufactures a flat coloured matte in all
-- four corners — then a 4:5 window on the head and shoulders, stepped resize to 600x750.
-- 0 of 18 are enlarged; every source is larger than the output, the tightest being Canneth Lee's
-- at x0.82.
--
-- STORAGE. Uploaded as NEW objects politician_photos/<politician id>-headshot.jpg (x-upsert false:
-- our storage overwrites in place at the same URL, so an upsert could silently replace a picture
-- somebody has already reviewed). Each public copy was then re-downloaded and byte-compared with
-- the local file: 18 of 18 identical. 🔴 A 200 is not evidence, so the check is paired — a key that
-- does not exist answers HTTP 400 with a body claiming 404/NoSuchKey, and that was watched.
--
-- 🔴 LICENCE IS `unknown`, AND THAT IS A READ RESULT, NOT A DEFAULT. Only FEDERAL works are public
--    domain (17 USC §105); a city's are not. Read 2026-12-04: South Bend's pages carry
--    "© 2026 City of South Bend, Indiana", which is a positive reservation and not silence;
--    Lafayette links a "Copyright Notices" page. Neither city publishes a photo policy and neither
--    grants anything. An `unknown` is findable by the query that looks for missing provenance; a
--    guessed `public_domain` tells the public it may reuse a photograph nobody cleared.
--
-- 🔴 BOTH COLUMNS ARE WRITTEN. The browse grid reads politician_images[] and the scalar is only its
--    fallback; the profile and the address-search path read COALESCE(photo_custom_url,
--    photo_origin_url). Writing one and not the other renders a correct API response and a blank
--    face — measured, CC_0195 moved nothing a voter saw.
--
-- 🔴 OVERWRITTEN VALUES: NONE. All 18 people carry photo_custom_url IS NULL, photo_origin_url IS
--    NULL and zero politician_images rows of ANY type before this file runs, and P3 refuses unless
--    that is still true at apply time.
--
-- THE PEOPLE, AND THE SOURCE SIZE BEHIND EACH:
--   Lafayette Bob Downing            Council Member, District 6     2600x2600 source, x0.499 enlarged
--   Lafayette Eileen Hession Weiss   Council Member, District 2     2030x2030 source, x0.561 enlarged
--   Lafayette Jerry Reynolds         Council Member, District 1     2599x2600 source, x0.499 enlarged
--   Lafayette Kevin Klinker          Council Member, At Large       2600x2599 source, x0.499 enlarged
--   Lafayette Lauren Ahlersmeyer     Council Member, District 4     2600x2600 source, x0.476 enlarged
--   Lafayette Melissa Weast-Williamson Council Member, District 5     2599x2600 source, x0.499 enlarged
--   Lafayette Nancy Nargi            Council Member, At Large       2545x2545 source, x0.51 enlarged
--   Lafayette Perry E. Brown         Council Member, District 3     2596x2596 source, x0.549 enlarged
--   Lafayette Steve Snyder           Council Member, At Large       2569x2569 source, x0.529 enlarged
--   South Bend Canneth Lee            Council Member, District 1     1170x911 source, x0.823 enlarged
--   South Bend James Mueller          Mayor                          2400x2400 source, x0.313 enlarged
--   South Bend Karen White            Council Member, At Large       2048x2560 source, x0.293 enlarged
--   South Bend Oliver Davis           Council Member, At Large       5464x8192 source, x0.11 enlarged
--   South Bend Ophelia Gooden-Rodgers Council Member, District 2     2048x2560 source, x0.293 enlarged
--   South Bend Rachel Tomas Morgan    Council Member, At Large       2048x2560 source, x0.293 enlarged
--   South Bend Sharon McBride         Council Member, District 3     8192x5464 source, x0.137 enlarged
--   South Bend Sheila Niezgodski      Council Member, District 6     2048x2560 source, x0.293 enlarged
--   South Bend Sherry Bolden-Simpson  Council Member, District 5     8192x5464 source, x0.137 enlarged
--
-- Evidence: backend/data/in-headshots-2026/ — the queue and its control, the roster probes, the
-- harvest report, fetched.json (sha256 of every source), cropped.json, uploaded.json, framing.json,
-- and the contact sheet the operator approved.
-- Apply with: node scripts/apply-migration-file.mjs migrations/CC_0596_in_city_headshots_batch2.sql
BEGIN;

CREATE TEMP TABLE cc_0596_in ON COMMIT DROP AS
SELECT v.pid::uuid AS pid, v.name, v.city, v.page, v.src,
       'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/'
         || v.pid || '-headshot.jpg' AS url
  FROM (VALUES
    ('ecd904d7-229b-47e5-907e-862f9925c038','Bob Downing','Lafayette','https://www.lafayette.in.gov/646/City-Council','https://www.lafayette.in.gov/ImageRepository/Document?documentID=13679'),
    ('139c9bff-de13-43aa-b055-072b970707e9','Eileen Hession Weiss','Lafayette','https://www.lafayette.in.gov/646/City-Council','https://www.lafayette.in.gov/ImageRepository/Document?documentID=13776'),
    ('ed11bb36-166a-493d-8574-6fdaea950220','Jerry Reynolds','Lafayette','https://www.lafayette.in.gov/646/City-Council','https://www.lafayette.in.gov/ImageRepository/Document?documentID=13682'),
    ('9dbeb0a7-e171-4fb1-adf4-28e6ca263fc1','Kevin Klinker','Lafayette','https://www.lafayette.in.gov/646/City-Council','https://www.lafayette.in.gov/ImageRepository/Document?documentID=13680'),
    ('1bb3d3a8-e5e2-4bcc-ba48-9005696a5117','Lauren Ahlersmeyer','Lafayette','https://www.lafayette.in.gov/646/City-Council','https://www.lafayette.in.gov/ImageRepository/Document?documentID=13677'),
    ('31d27d09-a01c-453e-8821-72d0d8151b90','Melissa Weast-Williamson','Lafayette','https://www.lafayette.in.gov/646/City-Council','https://www.lafayette.in.gov/ImageRepository/Document?documentID=13684'),
    ('3c582879-abc9-49e1-abb9-d8f81766cb02','Nancy Nargi','Lafayette','https://www.lafayette.in.gov/646/City-Council','https://www.lafayette.in.gov/ImageRepository/Document?documentID=13681'),
    ('1c180a8e-d151-4589-ad73-c1e657a22442','Perry E. Brown','Lafayette','https://www.lafayette.in.gov/646/City-Council','https://www.lafayette.in.gov/ImageRepository/Document?documentID=13678'),
    ('edc8d9c0-154a-4c1d-ae17-4dedbedbb34d','Steve Snyder','Lafayette','https://www.lafayette.in.gov/646/City-Council','https://www.lafayette.in.gov/ImageRepository/Document?documentID=13685'),
    ('7c2b1921-f8b6-4ba4-8a1c-21e57c0d90af','Canneth Lee','South Bend','https://southbendin.gov/official/canneth-lee/','https://southbendin.gov/wp-content/uploads/2018/05/IMG_8577.jpeg'),
    ('4e3fc7f4-77ec-4fb1-95e3-13e85e8a93c1','James Mueller','South Bend','https://southbendin.gov/official/mayor-james-mueller/','https://southbendin.gov/wp-content/uploads/2018/06/James-Mueller-Headshot-2024.jpg'),
    ('62a46752-d04c-4774-9051-0143d9e55c68','Karen White','South Bend','https://southbendin.gov/official/karen-white/','https://southbendin.gov/wp-content/uploads/2018/05/2025-SB-City-Council-and-Clerk-43-scaled.jpg'),
    ('21a2bfaa-d02c-492e-9464-d103095ff2be','Oliver Davis','South Bend','https://southbendin.gov/official/dr-oliver-davis/','https://southbendin.gov/wp-content/uploads/2018/06/Oliver-Davis-12.jpg'),
    ('d9e57d94-3ff4-4769-bc6f-4a15e306b963','Ophelia Gooden-Rodgers','South Bend','https://southbendin.gov/official/ophelia-gooden-rodgers/','https://southbendin.gov/wp-content/uploads/2018/05/2025-SB-City-Council-and-Clerk-53-scaled.jpg'),
    ('514359d4-4be4-4da7-b3ed-a3bb2b6f6b53','Rachel Tomas Morgan','South Bend','https://southbendin.gov/official/rachel-tomas-morgan/','https://southbendin.gov/wp-content/uploads/2018/05/2025-SB-City-Council-and-Clerk-69-scaled.jpg'),
    ('f668f698-dc73-4b93-bc2f-b326cb30f842','Sharon McBride','South Bend','https://southbendin.gov/official/sharon-mcbride/','https://southbendin.gov/wp-content/uploads/2018/06/Sharon-McBride-1.jpg'),
    ('8e8b3a6a-2758-4864-98e1-4c13b715889d','Sheila Niezgodski','South Bend','https://southbendin.gov/official/sheila-niezgodski/','https://southbendin.gov/wp-content/uploads/2018/05/2025-SB-City-Council-and-Clerk-24-scaled.jpg'),
    ('2ea771cc-4fda-4d23-b9be-c9ab1bf52772','Sherry Bolden-Simpson','South Bend','https://southbendin.gov/official/sherry-bolden-simpson/','https://southbendin.gov/wp-content/uploads/2018/05/Sherry-Bolden-Simpson-01.jpg')
  ) AS v(pid, name, city, page, src);

-- 🔴 The state of every OTHER Indiana officeholder's photo, pinned before the write. V4 re-reads it
-- after. A wiring check can pass while an unrelated row moves, and nothing else here would see it.
CREATE TEMP TABLE cc_0596_others ON COMMIT DROP AS
SELECT DISTINCT p.id,
       p.photo_custom_url,
       p.photo_origin_url,
       (SELECT count(*) FROM essentials.politician_images i WHERE i.politician_id = p.id) AS n_img
  FROM essentials.office_current_holder och
  JOIN essentials.offices o   ON o.id = och.office_id
  JOIN essentials.districts d ON d.id = o.district_id
  JOIN essentials.politicians p ON p.id = och.politician_id
 WHERE lower(d.state) = 'in'
   AND p.id NOT IN (SELECT pid FROM cc_0596_in);

-- ─── Preconditions ───
DO $$
DECLARE n int; got text; bad text;
BEGIN
  -- P1 the file is the file that was reviewed
  SELECT count(*) INTO n FROM cc_0596_in;
  IF n <> 18 THEN RAISE EXCEPTION 'CC_0596 P1: expected 18 rows, have %', n; END IF;
  SELECT md5(string_agg(t.pid::text || '|' || t.url || '|' || t.page, E'\n' ORDER BY t.city, t.name))
    INTO got FROM cc_0596_in t;
  IF got <> 'dd706a7017dd01f2997b3fc579451faf' THEN
    RAISE EXCEPTION 'CC_0596 P1: selection digest is % but this file was reviewed as %', got, 'dd706a7017dd01f2997b3fc579451faf';
  END IF;

  -- P2 every person exists, is active, and is still the person whose face was approved
  SELECT string_agg(t.name, ', ') INTO bad
    FROM cc_0596_in t LEFT JOIN essentials.politicians p ON p.id = t.pid
   WHERE p.id IS NULL OR NOT p.is_active OR p.full_name IS DISTINCT FROM t.name;
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0596 P2: missing, inactive or renamed: %', bad; END IF;

  -- P3 nothing is overwritten
  SELECT string_agg(t.name, ', ') INTO bad
    FROM cc_0596_in t JOIN essentials.politicians p ON p.id = t.pid
   WHERE p.photo_custom_url IS NOT NULL
      OR p.photo_origin_url IS NOT NULL
      OR EXISTS (SELECT 1 FROM essentials.politician_images i WHERE i.politician_id = t.pid);
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0596 P3: already carries a photo, refusing to overwrite: %', bad; END IF;

  -- P4 every file name carries ITS OWN person's id. The identity swap leaves the row count, the
  -- type and the licence all correct and is invisible to a count.
  SELECT string_agg(t.name, ', ') INTO bad
    FROM cc_0596_in t WHERE position(t.pid::text in t.url) = 0;
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0596 P4: file does not carry this person''s own id: %', bad; END IF;

  -- P5 these are Indiana city officials in office today, which is the scope this file claims
  SELECT string_agg(t.name, ', ') INTO bad
    FROM cc_0596_in t
   WHERE NOT EXISTS (
     SELECT 1 FROM essentials.office_current_holder och
       JOIN essentials.offices o   ON o.id = och.office_id
       JOIN essentials.districts d ON d.id = o.district_id
      WHERE och.politician_id = t.pid
        AND lower(d.state) = 'in'
        AND d.district_type IN ('LOCAL', 'LOCAL_EXEC'));
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0596 P5: not an Indiana city officeholder today: %', bad; END IF;

  RAISE NOTICE 'CC_0596 preconditions OK: 18 people, none carrying any photo, digest %', got;
END $$;

-- ─── The write ───
INSERT INTO essentials.politician_images (politician_id, url, type, photo_license)
SELECT t.pid, t.url, 'default', 'unknown' FROM cc_0596_in t;

UPDATE essentials.politicians p
   SET photo_custom_url = t.url,
       photo_origin_url = t.page
  FROM cc_0596_in t
 WHERE p.id = t.pid;

-- ─── Post-verify ───
DO $$
DECLARE bad text; n int;
BEGIN
  -- V1 exactly one image row each, and each arm of "wired" names itself. A control that fails
  -- correctly but for the wrong property still misses the defect.
  SELECT string_agg(t.name || ' (' || concat_ws('; ',
           CASE WHEN (SELECT count(*) FROM essentials.politician_images i WHERE i.politician_id = t.pid) <> 1
                THEN 'image rows=' || (SELECT count(*) FROM essentials.politician_images i WHERE i.politician_id = t.pid) END,
           CASE WHEN i2.type IS DISTINCT FROM 'default' THEN 'type=' || coalesce(i2.type, '(null)') END,
           CASE WHEN i2.photo_license IS DISTINCT FROM 'unknown' THEN 'licence=' || coalesce(i2.photo_license, '(null)') END,
           CASE WHEN i2.url IS DISTINCT FROM t.url THEN 'url=' || coalesce(i2.url, '(null)') END,
           CASE WHEN position(t.pid::text in coalesce(i2.url, '')) = 0 THEN 'url points at another person''s file' END
         ) || ')', ', ')
    INTO bad
    FROM cc_0596_in t
    LEFT JOIN essentials.politician_images i2 ON i2.politician_id = t.pid
   WHERE (SELECT count(*) FROM essentials.politician_images i WHERE i.politician_id = t.pid) <> 1
      OR i2.type IS DISTINCT FROM 'default'
      OR i2.photo_license IS DISTINCT FROM 'unknown'
      OR i2.url IS DISTINCT FROM t.url
      OR position(t.pid::text in coalesce(i2.url, '')) = 0;
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0596 V1: image row wrong for %', bad; END IF;

  -- V2 both columns, each arm named
  SELECT string_agg(t.name || ' (' || concat_ws('; ',
           CASE WHEN p.photo_custom_url IS DISTINCT FROM t.url THEN 'photo_custom_url=' || coalesce(p.photo_custom_url, '(null)') END,
           CASE WHEN p.photo_origin_url IS DISTINCT FROM t.page THEN 'photo_origin_url=' || coalesce(p.photo_origin_url, '(null)') END
         ) || ')', ', ')
    INTO bad
    FROM cc_0596_in t JOIN essentials.politicians p ON p.id = t.pid
   WHERE p.photo_custom_url IS DISTINCT FROM t.url OR p.photo_origin_url IS DISTINCT FROM t.page;
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0596 V2: scalar columns wrong for %', bad; END IF;

  -- V3 the scalar and the image row agree, which is the pair the grid and the profile disagree on
  SELECT count(*) INTO n
    FROM cc_0596_in t
    JOIN essentials.politicians p ON p.id = t.pid
    JOIN essentials.politician_images i ON i.politician_id = t.pid AND i.type = 'default'
   WHERE p.photo_custom_url = i.url;
  IF n <> 18 THEN RAISE EXCEPTION 'CC_0596 V3: only % of 18 have the scalar and the default image row agreeing', n; END IF;

  -- V4 nobody else moved
  SELECT string_agg(o.id::text, ', ') INTO bad
    FROM cc_0596_others o JOIN essentials.politicians p ON p.id = o.id
   WHERE p.photo_custom_url IS DISTINCT FROM o.photo_custom_url
      OR p.photo_origin_url IS DISTINCT FROM o.photo_origin_url
      OR (SELECT count(*) FROM essentials.politician_images i WHERE i.politician_id = p.id) <> o.n_img;
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0596 V4: an Indiana officeholder OUTSIDE this file changed: %', bad; END IF;

  SELECT count(*) INTO n FROM cc_0596_others;
  RAISE NOTICE 'CC_0596 OK: 18 Indiana city headshots wired, licence unknown, both columns written; % other Indiana officeholders unchanged', n;
END $$;

COMMIT;
