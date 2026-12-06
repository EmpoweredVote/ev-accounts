-- CC_0595_in_city_headshots_batch1.sql
-- CC_0595: headshots for 30 Indiana CITY officials — councillors, mayors and clerks of
-- Carmel, Elkhart, Hammond, Warsaw — every one of them in office TODAY and rendering no face on the live site.
--
--   Carmel    9
--   Elkhart   8
--   Hammond   9
--   Warsaw    4
--
-- WHY THE CITIES AND NOT THE COUNTIES. Measured 2026-12-04: 1,659 people in office in Indiana have
-- no face anywhere (county 1,335 · local 276 · judicial 27 · local_exec 8 · school 8 ·
-- state_lower 3 · state_exec 2). The COUNTY tier is not where the reachable work is — the county
-- deep dive swept all 92 counties' own sites three times (CC_0548, CC_0552, CC_0576) and took 274
-- of 1,768; what is left is not published by any government body. The LOCAL tier had never been
-- swept, and it has the cheap shape: whole councils of 8 to 11 people on one roster page.
--
-- SOURCE. Each city's OWN website, read 2026-12-04 with the full browser header set
-- (data/in-headshots-2026/city-rosters.json names every page; probe.mjs is the reader).
--
-- 🔴 THE BINDING RULE: a portrait is accepted for a person ONLY where the image's own `alt`
--    attribute carries that person's FULL NAME as we hold it. Never by position on the page, never
--    by DOM ancestry, never by filename, never by size — every one of those has bound the wrong
--    face before, and on one Fulton County roster the RIGHT portrait was the SMALLEST file on the
--    page. A surname alone is not a person either; in-county-deep-dive measured a surname-only
--    rule and rejected it because most hits were other people.
--    Controls in harvest-cities.mjs, each able to fail alone: a person from another Indiana city
--    must not match this page (0 did); a name nobody holds must not match (0 did); no image may
--    bind to two people and no person to two images; at least one city must yield.
--
-- ⚠ A PAGE THAT NAMES PEOPLE IS NOT A PAGE THAT PICTURES THEM. Of 23 cities probed, Kokomo names
--   10 of its 11 and all sixteen of its images are chrome icons; Lawrence names 11 of 11 and
--   carries one GROUP photograph; New Albany names 9 and carries two images. None yields anything.
--   Four cities publish named portraits, and this file is those four.
--
-- EVERY IMAGE WAS LOOKED AT. Nothing we run asks whether a file contains a face. All 30 sources
-- were read as pictures on two contact sheets, and all 30 finished crops on a proof sheet: each is
-- one person, face whole, not a seal, badge, group photo or building. 13 of the 30 carry a source
-- filename that names nobody (a bare CivicPlus documentID), and those cards were badged
-- "verify face" on the sheet the operator approved, with the flag visible.
--
-- 🔴 THE HEADROOM NUMBER IS WRONG ON HALF OF THEM, WHICH IS WHY framing.mjs DRAWS IT ON THE PICTURE.
--    The head-top scan takes the frame's own top corners as the backdrop, so against an Indiana
--    flag or a dark studio sweep it returns 0% and it flagged 16 of 30. The drawn line shows every
--    head whole with real headroom. The picture is the check; the number is a prompt to look.
--
-- PROCESSING (@napi-rs/canvas, JPEG q90): alpha flattened onto WHITE — never removeAlpha, which
-- leaves the arbitrary RGB under transparent pixels and manufactures a flat coloured matte in all
-- four corners — then a 4:5 window on the head and shoulders, stepped resize to 600x750.
-- 27 of 30 are enlarged, up to x5.00, which is inside the operator's 2026-11-29 ruling that a
-- soft enlargement beats no photo when it is the only source. CivicPlus ImageRepository ignores
-- every resize parameter (&maxWidth, &width, &size, &w all return byte-identical output), so
-- Carmel's and Warsaw's 200px files ARE the originals, not thumbnails we failed to escape.
--
-- STORAGE. Uploaded as NEW objects politician_photos/<politician id>-headshot.jpg (x-upsert false:
-- our storage overwrites in place at the same URL, so an upsert could silently replace a picture
-- somebody has already reviewed). Each public copy was then re-downloaded and byte-compared with
-- the local file: 30 of 30 identical. 🔴 A 200 is not evidence, so the check is paired — a key
-- that does not exist answers HTTP 400 with a body claiming 404/NoSuchKey, and that was watched.
--
-- 🔴 LICENCE IS `unknown`, AND THAT IS A READ RESULT, NOT A DEFAULT. Only FEDERAL works are public
--    domain (17 USC §105); a city's are not. Read 2026-12-04: Elkhart and Warsaw state nothing;
--    Hammond carries a bare "Copyright © 2024-2026 City of Hammond, Indiana" footer, which is a
--    positive reservation and not silence; Carmel links a "Copyright Notices" page whose body is a
--    CivicPlus widget shell with no reproduction clause readable in it. None of the four publishes
--    a photo policy. An `unknown` is findable by the query that looks for missing provenance; a
--    guessed `public_domain` tells the public it may reuse a photograph nobody cleared.
--
-- 🔴 BOTH COLUMNS ARE WRITTEN. The browse grid reads politician_images[] and the scalar is only its
--    fallback; the profile and the address-search path read COALESCE(photo_custom_url,
--    photo_origin_url). Writing one and not the other renders a correct API response and a blank
--    face — measured, CC_0195 moved nothing a voter saw.
--
-- 🔴 OVERWRITTEN VALUES: NONE. All 30 people carry photo_custom_url IS NULL, photo_origin_url IS
--    NULL and zero politician_images rows of ANY type before this file runs, and P3 refuses unless
--    that is still true at apply time.
--
-- THE PEOPLE, AND THE SOURCE SIZE BEHIND EACH:
--   Carmel   Adam Aasen             Council Member, District 3     200x300 source, x3 enlarged
--   Carmel   Anita Joshi            Council Member, District 6     200x242 source, x3.099 enlarged
--   Carmel   Jeff Worrell           Council Member, At Large       200x250 source, x3 enlarged
--   Carmel   Matthew Snyder         Council Member, At Large       200x200 source, x3.75 enlarged
--   Carmel   Rich Taylor            Council Member, At Large       200x300 source, x3 enlarged
--   Carmel   Ryan Locke             Council Member, District 4     200x169 source, x4.438 enlarged
--   Carmel   Shannon Minnaar        Council Member, District 2     200x279 source, x3 enlarged
--   Carmel   Teresa Ayers           Council Member, District 1     200x232 source, x3.233 enlarged
--   Carmel   Tony Green             Council Member, District 5     200x279 source, x3 enlarged
--   Elkhart  Aaron Mishler          Council Member, District 1     400x400 source, x1.875 enlarged
--   Elkhart  Alex Holtz             Council Member, At Large       400x400 source, x1.875 enlarged
--   Elkhart  Brent Curry            Council Member, District 5     400x400 source, x1.875 enlarged
--   Elkhart  Chad Crabtree          Council Member, District 2     400x400 source, x1.875 enlarged
--   Elkhart  David Henke            Council Member, District 3     400x400 source, x1.875 enlarged
--   Elkhart  Dwight Fish            Council Member, District 4     400x533 source, x1.5 enlarged
--   Elkhart  LaTonya King           Council Member, District 6     400x400 source, x1.875 enlarged
--   Elkhart  Tonda Hines            Council Member, At Large       400x400 source, x1.875 enlarged
--   Hammond  Alfonso Salinas III    Council Member, District 2     594x800 source, x1.009 enlarged
--   Hammond  Barry Tyler, Jr.       Council Member, District 3     594x800 source, x1.009 enlarged
--   Hammond  Dan Spitale            Council Member, At Large       297x400 source, x2.022 enlarged
--   Hammond  Dave Woerpel           Council Member, District 5     594x800 source, x1.009 enlarged
--   Hammond  Janet Venecz           Council Member, At Large       297x400 source, x2.022 enlarged
--   Hammond  Katrina Alexander      Council Member, At Large       594x800 source, x1.009 enlarged
--   Hammond  Mark Kalwinski         Council Member, District 1     297x400 source, x2.022 enlarged
--   Hammond  Scott Rakos            Council Member, District 6     800x1077 source, x0.75 enlarged
--   Hammond  William Emerson        Council Member, District 4     594x800 source, x1.009 enlarged
--   Warsaw   Jeff R. Grose          Mayor                          2068x2600 source, x0.29 enlarged
--   Warsaw   Josh Finch             Council Member, District 2     233x349 source, x2.577 enlarged
--   Warsaw   Juergen Voss           Council Member, District 1     1151x1535 source, x0.521 enlarged
--   Warsaw   Lynne Christiansen     Clerk-Treasurer                120x180 source, x5 enlarged
--
-- Evidence: backend/data/in-headshots-2026/ — the queue and its control, the roster probes, the
-- harvest report, fetched.json (sha256 of every source), cropped.json, uploaded.json, framing.json,
-- and the contact sheet the operator approved.
-- STATUS: APPLIED to prod 2026-12-04. Dry run OK, then TEN tamper controls on TEN different gates, each tamper
--   asserted present before the run and each watched failing: P1 count, P1 digest, P2, P3, P4, P5, V1 licence arm,
--   V1 type arm, V2, V4. Two of them (an image row pointing at another person's file; a county officeholder
--   substituted for a city one) FIRST fired on P1's digest rather than on the gate they were aimed at, because the
--   pin is computed inside the transaction from the derived URL and the VALUES block — a gate no control reaches is
--   untested, so both were re-run with the pin recomputed to match the tamper. V3 is reached only by construction.
--   After applying: Indiana's live faceless count fell 1,659 -> 1,629, all of it LOCAL (276 -> 246), and the live
--   site was LOADED IN A BROWSER for a Hammond address: Katrina Alexander, Dan Spitale, Barry Tyler and Janet Venecz
--   each render their own 600x750 file (data/in-headshots-2026/live-hammond-2026-12-04.png).
--   🔴 APPLIED: do not regenerate this file; a further city is a new migration.
-- Apply with: node scripts/apply-migration-file.mjs migrations/CC_0595_in_city_headshots_batch1.sql
BEGIN;

CREATE TEMP TABLE cc_0595_in ON COMMIT DROP AS
SELECT v.pid::uuid AS pid, v.name, v.city, v.page, v.src,
       'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/'
         || v.pid || '-headshot.jpg' AS url
  FROM (VALUES
    ('26fa3b3c-f7f2-41ed-b9d1-90e445d069bf','Adam Aasen','Carmel','https://www.carmel.in.gov/government/city-council','https://www.carmel.in.gov/ImageRepository/Document?documentID=1959'),
    ('77d68d87-21bd-4b8f-9bca-f89934e89c47','Anita Joshi','Carmel','https://www.carmel.in.gov/government/city-council','https://www.carmel.in.gov/ImageRepository/Document?documentID=1955'),
    ('a4bfafa3-da00-43e8-b541-820c82f107fc','Jeff Worrell','Carmel','https://www.carmel.in.gov/government/city-council','https://www.carmel.in.gov/ImageRepository/Document?documentID=1952'),
    ('fff2ddd5-912a-4021-adc0-f20344c5a327','Matthew Snyder','Carmel','https://www.carmel.in.gov/government/city-council','https://www.carmel.in.gov/ImageRepository/Document?documentID=1960'),
    ('c2d6d131-809a-40a9-af52-7f80da4d2edd','Rich Taylor','Carmel','https://www.carmel.in.gov/government/city-council','https://www.carmel.in.gov/ImageRepository/Document?documentID=1961'),
    ('09221da1-f1d7-475a-9f38-b2129eeac819','Ryan Locke','Carmel','https://www.carmel.in.gov/government/city-council','https://www.carmel.in.gov/ImageRepository/Document?documentID=1954'),
    ('5d64daf8-6c58-4e90-ac11-faf03062774a','Shannon Minnaar','Carmel','https://www.carmel.in.gov/government/city-council','https://www.carmel.in.gov/ImageRepository/Document?documentID=1953'),
    ('ff00e1cd-9331-4521-9e2c-ce58d12f4717','Teresa Ayers','Carmel','https://www.carmel.in.gov/government/city-council','https://www.carmel.in.gov/ImageRepository/Document?documentID=1962'),
    ('f8f1ef91-1856-4521-8cac-f9d8b99a80a5','Tony Green','Carmel','https://www.carmel.in.gov/government/city-council','https://www.carmel.in.gov/ImageRepository/Document?documentID=1963'),
    ('c2cfdf00-d537-4c57-92a8-27dadf7a0274','Aaron Mishler','Elkhart','https://www.cityofelkhartin.gov/city-council/','https://media-002-us.cdn.govstack.com/elkhartindiana-us/media/s0mpb44f/aaron-400x533.jpg?cc=0,0.12540401858256295,0,0.12413724860819095&amp;width=400&amp;height=400&amp;v=1dc436b9c487c30&format=webp'),
    ('a5ce3c6f-65ed-482e-9704-0b8bb47493c8','Alex Holtz','Elkhart','https://www.cityofelkhartin.gov/city-council/','https://media-002-us.cdn.govstack.com/elkhartindiana-us/media/ahbhsyxl/alex-400x533.jpg?cc=0,0.03506195203061743,0,0.2144793151601365&amp;width=400&amp;height=400&amp;v=1dc3e0115ae34e0&format=webp'),
    ('d52b6734-3791-4ca5-bad4-1469facd21e3','Brent Curry','Elkhart','https://www.cityofelkhartin.gov/city-council/','https://media-002-us.cdn.govstack.com/elkhartindiana-us/media/mhsla5cs/hbrent-400x533.jpg?cc=0,0.12540401858256295,0,0.12413724860819095&amp;width=400&amp;height=400&amp;v=1dc3e00dce4b350&format=webp'),
    ('2dd12dd6-bfda-429b-b017-09d193469e90','Chad Crabtree','Elkhart','https://www.cityofelkhartin.gov/city-council/','https://media-002-us.cdn.govstack.com/elkhartindiana-us/media/xyxpi0r1/chad-400x533.jpg?cc=0,0.12540401858256295,0,0.12413724860819095&amp;width=400&amp;height=400&amp;v=1dc3e00b049f030&format=webp'),
    ('fde9c8e9-da8c-43be-958d-38560f5a7393','David Henke','Elkhart','https://www.cityofelkhartin.gov/city-council/','https://media-002-us.cdn.govstack.com/elkhartindiana-us/media/hiif1q50/david-400x533.jpg?cc=0,0.12540401858256295,0,0.12413724860819095&amp;width=400&amp;height=400&amp;v=1dc3e00c0e1fc30&format=webp'),
    ('9344d265-d063-4b3b-aab4-ce1fd8edb89e','Dwight Fish','Elkhart','https://www.cityofelkhartin.gov/city-council/','https://media-002-us.cdn.govstack.com/elkhartindiana-us/media/3m5a2jgq/dwight-400x533.jpg?width=400&amp;height=400&amp;v=1dc76841a565b60&format=webp'),
    ('2eaadb0f-ae93-4cde-9a58-97fcf59d2baa','LaTonya King','Elkhart','https://www.cityofelkhartin.gov/city-council/','https://media-002-us.cdn.govstack.com/elkhartindiana-us/media/yz5fdqrf/latonya-400x533.jpg?cc=0,0.12540401858256295,0,0.12413724860819095&amp;width=400&amp;height=400&amp;v=1dc3e00ef3dd040&format=webp'),
    ('f304131c-9e4f-452d-8a39-8cd832ad4289','Tonda Hines','Elkhart','https://www.cityofelkhartin.gov/city-council/','https://media-002-us.cdn.govstack.com/elkhartindiana-us/media/0ihl0t4y/tonda-400x533.jpg?cc=0,0.0369440784171163,0,0.21259718877363762&amp;width=400&amp;height=400&amp;v=1dc3e00fe7a6af0&format=webp'),
    ('b4cc8648-0b67-4575-9c74-53ac6dd77046','Alfonso Salinas III','Hammond','https://www.gohammond.com/city-council/','https://www.gohammond.com/wp-content/uploads/2024/09/salinas_2024_v2.jpg'),
    ('37019c47-cd88-4d2f-b3d9-d8d953f424f4','Barry Tyler, Jr.','Hammond','https://www.gohammond.com/city-council/','https://www.gohammond.com/wp-content/uploads/2024/09/tyler_v2.jpg'),
    ('a7ebc0ec-da6c-4250-bf67-a54c66793ab9','Dan Spitale','Hammond','https://www.gohammond.com/city-council/','https://www.gohammond.com/wp-content/uploads/2024/09/spitale.jpg'),
    ('c27cc1e5-9760-40b8-ad37-b37f4e54dd38','Dave Woerpel','Hammond','https://www.gohammond.com/city-council/','https://www.gohammond.com/wp-content/uploads/2024/09/woerpel_v2.jpg'),
    ('158164c4-6600-4b5c-8a5e-5618b652991b','Janet Venecz','Hammond','https://www.gohammond.com/city-council/','https://www.gohammond.com/wp-content/uploads/2024/09/venecz.jpg'),
    ('f5cfd44b-4c0c-4c1b-94b0-2220ef3004e4','Katrina Alexander','Hammond','https://www.gohammond.com/city-council/','https://www.gohammond.com/wp-content/uploads/2024/09/alexander_v1.jpg'),
    ('5e40e868-3869-4b47-b88f-a5202a141c61','Mark Kalwinski','Hammond','https://www.gohammond.com/city-council/','https://www.gohammond.com/wp-content/uploads/2024/09/kalwinski.jpg'),
    ('74e10d59-5eba-4c51-b203-f3b4786a908e','Scott Rakos','Hammond','https://www.gohammond.com/city-council/','https://www.gohammond.com/wp-content/uploads/2024/09/rakos_2024_v2.jpg'),
    ('04151fc7-25f1-4fe5-8cfe-4713d1125f8d','William Emerson','Hammond','https://www.gohammond.com/city-council/','https://www.gohammond.com/wp-content/uploads/2024/09/emerson.jpg'),
    ('2d48720d-a3b8-4b1d-b38d-f7af438d9ecc','Jeff R. Grose','Warsaw','https://www.warsaw.in.gov/Directory.aspx','https://www.warsaw.in.gov/ImageRepository/Document?documentID=4715'),
    ('e576ceb8-0ca4-4884-a0d3-4ad9989d48d1','Josh Finch','Warsaw','https://www.warsaw.in.gov/Directory.aspx','https://www.warsaw.in.gov/ImageRepository/Document?documentID=3973'),
    ('ad06d2f7-62c0-43b6-8830-fc211c6375e3','Juergen Voss','Warsaw','https://www.warsaw.in.gov/Directory.aspx','https://www.warsaw.in.gov/ImageRepository/Document?documentID=4716'),
    ('52eba087-0cf2-4d13-912f-51c16d15b926','Lynne Christiansen','Warsaw','https://www.warsaw.in.gov/Directory.aspx','https://www.warsaw.in.gov/ImageRepository/Document?documentID=2296')
  ) AS v(pid, name, city, page, src);

-- 🔴 The state of every OTHER Indiana officeholder's photo, pinned before the write. V4 re-reads it
-- after. A wiring check can pass while an unrelated row moves, and nothing else here would see it.
CREATE TEMP TABLE cc_0595_others ON COMMIT DROP AS
SELECT DISTINCT p.id,
       p.photo_custom_url,
       p.photo_origin_url,
       (SELECT count(*) FROM essentials.politician_images i WHERE i.politician_id = p.id) AS n_img
  FROM essentials.office_current_holder och
  JOIN essentials.offices o   ON o.id = och.office_id
  JOIN essentials.districts d ON d.id = o.district_id
  JOIN essentials.politicians p ON p.id = och.politician_id
 WHERE lower(d.state) = 'in'
   AND p.id NOT IN (SELECT pid FROM cc_0595_in);

-- ─── Preconditions ───
DO $$
DECLARE n int; got text; bad text;
BEGIN
  -- P1 the file is the file that was reviewed
  SELECT count(*) INTO n FROM cc_0595_in;
  IF n <> 30 THEN RAISE EXCEPTION 'CC_0595 P1: expected 30 rows, have %', n; END IF;
  SELECT md5(string_agg(t.pid::text || '|' || t.url || '|' || t.page, E'\n' ORDER BY t.city, t.name))
    INTO got FROM cc_0595_in t;
  IF got <> '3f87028f2faaf67efb43103d39bda138' THEN
    RAISE EXCEPTION 'CC_0595 P1: selection digest is % but this file was reviewed as %', got, '3f87028f2faaf67efb43103d39bda138';
  END IF;

  -- P2 every person exists, is active, and is still the person whose face was approved
  SELECT string_agg(t.name, ', ') INTO bad
    FROM cc_0595_in t LEFT JOIN essentials.politicians p ON p.id = t.pid
   WHERE p.id IS NULL OR NOT p.is_active OR p.full_name IS DISTINCT FROM t.name;
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0595 P2: missing, inactive or renamed: %', bad; END IF;

  -- P3 nothing is overwritten
  SELECT string_agg(t.name, ', ') INTO bad
    FROM cc_0595_in t JOIN essentials.politicians p ON p.id = t.pid
   WHERE p.photo_custom_url IS NOT NULL
      OR p.photo_origin_url IS NOT NULL
      OR EXISTS (SELECT 1 FROM essentials.politician_images i WHERE i.politician_id = t.pid);
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0595 P3: already carries a photo, refusing to overwrite: %', bad; END IF;

  -- P4 every file name carries ITS OWN person's id. The identity swap leaves the row count, the
  -- type and the licence all correct and is invisible to a count.
  SELECT string_agg(t.name, ', ') INTO bad
    FROM cc_0595_in t WHERE position(t.pid::text in t.url) = 0;
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0595 P4: file does not carry this person''s own id: %', bad; END IF;

  -- P5 these are Indiana city officials in office today, which is the scope this file claims
  SELECT string_agg(t.name, ', ') INTO bad
    FROM cc_0595_in t
   WHERE NOT EXISTS (
     SELECT 1 FROM essentials.office_current_holder och
       JOIN essentials.offices o   ON o.id = och.office_id
       JOIN essentials.districts d ON d.id = o.district_id
      WHERE och.politician_id = t.pid
        AND lower(d.state) = 'in'
        AND d.district_type IN ('LOCAL', 'LOCAL_EXEC'));
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0595 P5: not an Indiana city officeholder today: %', bad; END IF;

  RAISE NOTICE 'CC_0595 preconditions OK: 30 people, none carrying any photo, digest %', got;
END $$;

-- ─── The write ───
INSERT INTO essentials.politician_images (politician_id, url, type, photo_license)
SELECT t.pid, t.url, 'default', 'unknown' FROM cc_0595_in t;

UPDATE essentials.politicians p
   SET photo_custom_url = t.url,
       photo_origin_url = t.page
  FROM cc_0595_in t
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
    FROM cc_0595_in t
    LEFT JOIN essentials.politician_images i2 ON i2.politician_id = t.pid
   WHERE (SELECT count(*) FROM essentials.politician_images i WHERE i.politician_id = t.pid) <> 1
      OR i2.type IS DISTINCT FROM 'default'
      OR i2.photo_license IS DISTINCT FROM 'unknown'
      OR i2.url IS DISTINCT FROM t.url
      OR position(t.pid::text in coalesce(i2.url, '')) = 0;
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0595 V1: image row wrong for %', bad; END IF;

  -- V2 both columns, each arm named
  SELECT string_agg(t.name || ' (' || concat_ws('; ',
           CASE WHEN p.photo_custom_url IS DISTINCT FROM t.url THEN 'photo_custom_url=' || coalesce(p.photo_custom_url, '(null)') END,
           CASE WHEN p.photo_origin_url IS DISTINCT FROM t.page THEN 'photo_origin_url=' || coalesce(p.photo_origin_url, '(null)') END
         ) || ')', ', ')
    INTO bad
    FROM cc_0595_in t JOIN essentials.politicians p ON p.id = t.pid
   WHERE p.photo_custom_url IS DISTINCT FROM t.url OR p.photo_origin_url IS DISTINCT FROM t.page;
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0595 V2: scalar columns wrong for %', bad; END IF;

  -- V3 the scalar and the image row agree, which is the pair the grid and the profile disagree on
  SELECT count(*) INTO n
    FROM cc_0595_in t
    JOIN essentials.politicians p ON p.id = t.pid
    JOIN essentials.politician_images i ON i.politician_id = t.pid AND i.type = 'default'
   WHERE p.photo_custom_url = i.url;
  IF n <> 30 THEN RAISE EXCEPTION 'CC_0595 V3: only % of 30 have the scalar and the default image row agreeing', n; END IF;

  -- V4 nobody else moved
  SELECT string_agg(o.id::text, ', ') INTO bad
    FROM cc_0595_others o JOIN essentials.politicians p ON p.id = o.id
   WHERE p.photo_custom_url IS DISTINCT FROM o.photo_custom_url
      OR p.photo_origin_url IS DISTINCT FROM o.photo_origin_url
      OR (SELECT count(*) FROM essentials.politician_images i WHERE i.politician_id = p.id) <> o.n_img;
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0595 V4: an Indiana officeholder OUTSIDE this file changed: %', bad; END IF;

  SELECT count(*) INTO n FROM cc_0595_others;
  RAISE NOTICE 'CC_0595 OK: 30 Indiana city headshots wired, licence unknown, both columns written; % other Indiana officeholders unchanged', n;
END $$;

COMMIT;
