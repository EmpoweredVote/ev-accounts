-- CC_0598_in_city_headshots_batch3.sql
-- CC_0598: headshots for 35 Indiana CITY officials — councillors, mayors and clerks of
-- Bluffton, Greensburg, Lafayette, Michigan City, Mishawaka, New Haven, Westfield — every one of them in office TODAY and rendering no face on the live site.
--
--   Bluffton  6
--   Greensburg  6
--   Lafayette  2
--   Michigan City  6
--   Mishawaka  4
--   New Haven  5
--   Westfield  6
--
-- WHY THESE CITIES. The county tier is exhausted: the county deep dive swept all 92 counties' own
-- sites three times (CC_0548, CC_0552, CC_0576) and took 274 of 1,768; what remains is not
-- published by any government body. The open seam is CITY COUNCILS, whole rosters of 8 to 11
-- people on one page. Batch 1 (CC_0595) took 30 across four cities and batch 2 (CC_0596) 18 across
-- two; this is batch 3. These seven cities' rosters name 59 people who have no face anywhere, and
-- 35 of them are published with one.
--
-- SOURCE. Each city's OWN website, read 2026-12-04 with the full browser header set.
-- data/in-headshots-2026/city-rosters.json, city-person-pages.json and city-office-pages.json name
-- every page; probe.mjs is the reader. No page was read through a browser (CONTROL 7 = 0).
--
-- 🔴 THE BINDING RULES, AND WHAT EACH ONE RESTS ON. 34 of the 35 bind under mode 1: the image's own
--    `alt` attribute carries the person's FULL NAME as we hold it. Never by position on the page,
--    never by DOM ancestry, never by filename, never by size — each of those has bound the wrong
--    face before, and on one Fulton County roster the RIGHT portrait was the SMALLEST file on the
--    page. A surname alone is not a person either; in-county-deep-dive measured a surname-only rule
--    and rejected it because most hits were other people.
--
-- 🔴🔴 THE ONE EXCEPTION IS TONY ROSWARSKI (Lafayette, Mayor), AND IT IS A DIFFERENT KIND OF
--    EVIDENCE. He binds under mode 4, `page-office-seat`, added for this batch: Lafayette's
--    /3797/About-the-Mayors-Office carries exactly one portrait and labels it
--    alt="Mayor - portrait - 073026 resize small" — the alt names the SEAT, not the man. Modes 1-3
--    bind when two things the CITY published agree. Mode 4 binds when one thing the city published
--    agrees with one thing WE hold: our own occupancy record seats him there. A stale occupancy row
--    would bind the wrong face and the page would say nothing against it. So the mode carries three
--    gates — exactly one faceless person of ours in that titled seat, the page's own text must name
--    that person, and exactly one image on the page must appear on no other page of that city — and
--    fixture-office-seat.mjs watches all three fail, one tamper at a time, over real HTTP against
--    the unchanged harvest. 10 of 10 arms pass. ⚠ The chrome-filter arm was GREEN FOR THE WRONG
--    REASON until its fixture page was rewritten to carry one image and no other.
--    Roswarski's face was looked at against his page like every other, and the sheet badged his
--    card "this page names the SEAT, not the person. Our own records chose the name."
--
-- CONTROLS in harvest-cities.mjs, each able to fail alone: a person from another Indiana city must
-- not match this page (0 did); a name nobody holds must not match (0 did); no image may bind to two
-- people and no person to two images; at least one city must yield.
--
-- ⚠ A PAGE THAT NAMES PEOPLE IS NOT A PAGE THAT PICTURES THEM. 20 of the 59 appear on their city's
--   roster by name only and are left blank here. Three are NEAR MISSES refused on purpose, because
--   the city misspells its own officeholder: Greensburg writes "Jaime Cain" for Jamie Cain and
--   Michigan City "Donald Przybylinkski" for Donald Przybylinski. A near miss is not a binding.
--
-- EVERY IMAGE WAS LOOKED AT. Nothing we run asks whether a file contains a face. All sources were
-- read as pictures on contact sheets and every finished crop on a proof sheet: each is one person,
-- face whole, not a seal, badge, group photo or building. 21 of the 35 carry a source filename that
-- names nobody (a bare CivicPlus documentID or a seat label), and those cards were badged
-- "verify face" on the sheet the operator approved, with the flag visible.
--
-- PROCESSING (@napi-rs/canvas, JPEG q90): alpha flattened onto WHITE — never removeAlpha, which
-- leaves the arbitrary RGB under transparent pixels and manufactures a flat coloured matte in all
-- four corners — then a 4:5 window on the head and shoulders, stepped resize to 600x750. 17 of the
-- 35 are DOWNSCALED from a larger original. 18 are enlarged, up to x5.64, which is inside the
-- operator's 2026-11-29 ruling that a soft enlargement beats no photo when it is the only source.
--
-- 🔴 A CDN URL CARRIES THE PAGE'S CROP, AND THAT CHOICE IS NOT OURS TO INHERIT. Greensburg's six
--    arrive as .../upload/c_fill,f_jpg,h_400,q_65,w_300/v1/... — 300x400 at quality 65, already cut
--    by `c_fill`. The same asset asked for as `c_limit,w_2000` (fit inside, never cut) returns the
--    whole uploaded frame: 1888x2000. All six are now a DOWNSCALE instead of a x2.5 enlargement of
--    somebody else's thumbnail. `c_limit`, never `c_fill` — a fill at our own aspect would hand the
--    crop decision back to the CDN.
--    ⚠ The opposite was also checked and is true: Westfield's and New Haven's per-employee pages
--      serve the SAME CivicPlus documentID as the directory, so their small files ARE the originals,
--      not thumbnails we failed to escape. x5.64 is the city's answer, not a missed source.
--
-- FRAMING IS MEASURED, NOT JUDGED. House rule, set against two crops already live from CC_0595:
-- hair-top at 10% of frame, eyes 33%, chin 55%. 🔴 Reading head position off a 240px contact tile
-- got three of these wrong by up to 0.24 of the frame width and cut two faces at the edge. Every
-- per-person value here was read off the SOURCE rendered at 700-900px under a 5% ruler, where `ax`
-- IS the face-centre fraction and the window centres the face by arithmetic.
--    Bryant Dabney (Michigan City) was re-framed after operator review on 2026-12-05: his window
--    began at 14.2% of the source height while his hair-top is at 7.8%, so it started 6.4% of the
--    source BELOW his hairline and cut his forehead, and `ax` 0.5 sat off his face centre of 0.41.
--    Recomputed from his own measurements, never re-judged.
--
-- 🔴 THE HEADROOM NUMBER IS WRONG ON HALF OF THEM, WHICH IS WHY framing.mjs DRAWS IT ON THE PICTURE.
--    The head-top scan takes the frame's own top corners as the backdrop, so against an Indiana flag
--    or a dark studio sweep it returns 0%. The drawn line shows every head whole with real headroom.
--    The picture is the check; the number is a prompt to look.
--
-- STORAGE. Uploaded as NEW objects politician_photos/<politician id>-headshot.jpg (x-upsert false:
-- our storage overwrites in place at the same URL, so an upsert could silently replace a picture
-- somebody has already reviewed). Each public copy was then re-downloaded and byte-compared with the
-- local file: 35 of 35 identical. 🔴 A 200 is not evidence, so the check is paired — a key that does
-- not exist answers HTTP 400 with a body claiming 404/NoSuchKey, and that was watched.
--
-- 🔴🔴 ELEVEN PORTRAITS WERE TAKEN OUT OF THIS FILE ON LICENCE, AND TWO CITIES WITH THEM. The
--    operator approved 46 on quality. Reading each city's copyright page for the licence record
--    then found that GREENWOOD (7 people) and JASPER (4) publish a Terms of Use §7.2 "Use Of
--    Images": "Images of people or places displayed on the Site are either the property of, or used
--    with permission by, <host>. The use of these images by you, or anyone else authorized by you,
--    is prohibited unless specifically permitted by these Terms of Use."
--    Operator ruling 2026-12-05, on being shown it: "If Greenwood and Jasper don't allow reuse of
--    images, why would we use them?" 🔴 A BARE "ALL RIGHTS RESERVED" FOOTER IS NOT THE SAME THING,
--    and that distinction is the ruling: boilerplate that never considered this use is silence about
--    it, while a clause that names images of people and says "prohibited" is an answer. The eleven
--    objects were DELETED from public storage as well as left unwritten here, and each delete was
--    verified by re-fetching the public URL — hosting a public copy is itself the use those cities
--    refuse, so declining the database rows alone would have been a half measure.
--    ▶ Checked the same day, and NO city already live carries a clause of that kind. Each is named
--      beside its own slot, because a bare city name in this prose would poison the LIKE-on-header
--      recovery query that finds which migration wrote a city's rows:
--        CC_0595 Carmel — "Copyright Notices" body is a CivicPlus widget shell, no readable policy
--        CC_0595 Warsaw — "All rights reserved" and nothing else; no mention of images
--        CC_0595 Elkhart — no such page at all (404 on /terms, /copyright, /site/copyright)
--        CC_0595 Hammond — no such page at all (404 on the same three paths)
--        CC_0596 Lafayette — "All rights reserved" and nothing else; no mention of images
--        CC_0596 South Bend — its single mention of images is a warranty disclaimer, not a
--                restriction on reuse
--      Nothing in production has to be unwound. Reopen Greenwood and Jasper only on written
--      permission from the city.
--
-- 🔴 LICENCE IS `unknown` FOR ALL 35, AND THAT IS A READ RESULT, NOT A DEFAULT. Only FEDERAL works
--    are public domain (17 USC §105); a city's are not. Read 2026-12-05: Mishawaka's council page
--    says nothing about copyright at all and its privacy policy does not mention images; Greensburg
--    carries "© 2026 City of Greensburg, Indiana" and a privacy policy silent on reuse; Michigan
--    City carries "© Copyright 2026 ... All Rights Reserved"; Bluffton, Lafayette, New Haven and
--    Westfield each link a CivicPlus "Copyright Notices" page whose whole text is a title and "All
--    rights reserved", with no reproduction clause and no mention of images. None of the seven
--    publishes a photo policy. An `unknown` is findable by the query that looks for missing
--    provenance; a guessed `public_domain` tells the public it may reuse a photograph nobody
--    cleared.
--
-- 🔴 SIX MORE WERE DECLINED ON QUALITY and are blank by the operator's instruction, after a hunt
--    for a better source failed: New Haven's Amelia Gascoigne, Craig Dellinger, Steve McMichael and
--    Matt Newbauer (130x140, and a sweep of all 305 pages in the city's own sitemap, 551 distinct
--    images, found nothing larger — the Mayor's Office page carries a DIFFERENT file of McMichael
--    and it is also 130x140). Jasper's two are now moot, being inside the licence refusal above.
--
-- 🔴 BOTH COLUMNS ARE WRITTEN. The browse grid reads politician_images[] and the scalar is only its
--    fallback; the profile and the address-search path read COALESCE(photo_custom_url,
--    photo_origin_url). Writing one and not the other renders a correct API response and a blank
--    face — measured, CC_0195 moved nothing a voter saw.
--
-- 🔴 OVERWRITTEN VALUES: NONE. All 35 people carry photo_custom_url IS NULL, photo_origin_url IS
--    NULL and zero politician_images rows of ANY type before this file runs, and P3 refuses unless
--    that is still true at apply time.
--
-- THE PEOPLE, AND THE SOURCE SIZE BEHIND EACH:
--   Bluffton David Teeple           Council Member, District 4     200x233 source, x3.219 enlarged
--   Bluffton Janella Stronczek      Council Member, District 3     200x233 source, x3.219 enlarged
--   Bluffton Josh Hunt              Council Member, At Large       200x233 source, x3.219 enlarged
--   Bluffton Rick Elwell            Council Member, At Large       200x233 source, x3.219 enlarged
--   Bluffton Ron Neuenschwander     Council Member, District 1     200x233 source, x3.219 enlarged
--   Bluffton Sarah Reed             Council Member, District 5     200x233 source, x3.219 enlarged
--   Greensburg Darrell Poling         Council Member, District 4     1888x2000 source, x0.375 enlarged
--   Greensburg Daryl Tressler         Council Member, At Large       1846x2000 source, x0.375 enlarged
--   Greensburg Kevin Fleetwood        Council Member, District 1     1641x2000 source, x0.375 enlarged
--   Greensburg Mark Carman            Council Member, At Large       1528x2000 source, x0.393 enlarged
--   Greensburg Rodney King            Council Member, District 2     1885x2000 source, x0.375 enlarged
--   Greensburg Vietta McKenzie        Council Member, At Large       1748x2000 source, x0.375 enlarged
--   Lafayette Cindy Murray           City Clerk                     258x343 source, x2.322 enlarged
--   Lafayette Tony Roswarski         Mayor                          1000x1250 source, x1 enlarged
--   Michigan City Angie Nelson Deuitch   Mayor                          2141x2200 source, x0.415 enlarged
--   Michigan City Bryant Dabney          Council Member, At Large       1700x2560 source, x0.468 enlarged
--   Michigan City Gale Neulieb           City Clerk                     2339x2560 source, x0.356 enlarged
--   Michigan City Gregory Coulter        Council Member, District 1     1707x2560 source, x1.3 enlarged
--   Michigan City Tracie Tillman         Council Member, District 5     1700x2560 source, x0.454 enlarged
--   Michigan City Vidya Kora             Council Member, At Large       680x1021 source, x1.073 enlarged
--   Mishawaka Gregg Hixenbaugh       Council Member, At Large       4200x3360 source, x0.258 enlarged
--   Mishawaka Kate Voelker           Council Member, District 4     4200x3360 source, x0.268 enlarged
--   Mishawaka Lou Ann Hazen          Council Member, District 3     4200x3360 source, x0.251 enlarged
--   Mishawaka Matt Carroll           Council Member, District 2     4200x3360 source, x0.283 enlarged
--   New Haven Angie Hamrick          Clerk-Treasurer                1254x1254 source, x0.598 enlarged
--   New Haven Bob Byrd               Council Member, At Large       150x210 source, x3.989 enlarged
--   New Haven Jeff Turner            Council Member, District 2     130x150 source, x5 enlarged
--   New Haven Mike Mowery            Council Member, District 4     130x140 source, x5.357 enlarged
--   New Haven Terry Werling          Council Member, At Large       130x150 source, x5 enlarged
--   Westfield Chad Huff              Council Member, At Large       200x133 source, x5.639 enlarged
--   Westfield Joe Duepner            Council Member, District 3     200x133 source, x5.639 enlarged
--   Westfield Jon Dartt              Council Member, District 1     200x133 source, x5.639 enlarged
--   Westfield Kurt Wanninger         Council Member, At Large       2600x1730 source, x0.563 enlarged
--   Westfield Noah Herron            Council Member, District 5     200x133 source, x5.639 enlarged
--   Westfield Victor McCarty         Council Member, District 2     200x133 source, x5.639 enlarged
--
-- Evidence: backend/data/in-headshots-2026/ — the queue and its control, the roster probes, the
-- harvest report, fetched.json (sha256 of every source), cropped.json, uploaded.json, framing.json,
-- and the contact sheet the operator approved.
-- Apply with: node scripts/apply-migration-file.mjs migrations/CC_0598_in_city_headshots_batch3.sql
BEGIN;

CREATE TEMP TABLE cc_0598_in ON COMMIT DROP AS
SELECT v.pid::uuid AS pid, v.name, v.city, v.page, v.src,
       'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/'
         || v.pid || '-headshot.jpg' AS url
  FROM (VALUES
    ('fbbbe0bc-7973-47d4-9a5b-09c54f9a4dea','David Teeple','Bluffton','https://www.blufftonindiana.net/197/Common-Council','https://www.blufftonindiana.net/ImageRepository/Document?documentID=1111'),
    ('8996a5a7-9497-48cc-8ee8-03e523c17714','Janella Stronczek','Bluffton','https://www.blufftonindiana.net/197/Common-Council','https://www.blufftonindiana.net/ImageRepository/Document?documentID=376'),
    ('656feb30-ac0d-469c-af95-793a9c3f7012','Josh Hunt','Bluffton','https://www.blufftonindiana.net/197/Common-Council','https://www.blufftonindiana.net/ImageRepository/Document?documentID=375'),
    ('90d53a97-c785-43a3-9120-8a031f827e4c','Rick Elwell','Bluffton','https://www.blufftonindiana.net/197/Common-Council','https://www.blufftonindiana.net/ImageRepository/Document?documentID=379'),
    ('a75907a6-dc05-477f-baf4-8e27cbf0b039','Ron Neuenschwander','Bluffton','https://www.blufftonindiana.net/197/Common-Council','https://www.blufftonindiana.net/ImageRepository/Document?documentID=847'),
    ('b8a6f467-97d6-451a-986b-239006d2c3cf','Sarah Reed','Bluffton','https://www.blufftonindiana.net/197/Common-Council','https://www.blufftonindiana.net/ImageRepository/Document?documentID=378'),
    ('330e00a0-12bc-41a3-bfee-352968676e17','Darrell Poling','Greensburg','https://www.cityofgreensburg.com/government/city-council/','https://assets.simpleviewinc.com/simpleview/image/upload/c_limit,w_2000,h_2000,q_90,f_jpg/v1/clients/greensburgin/Polling_Darrell_2__9086e3f2-ea1d-422f-abcb-1f4d579c055a.jpg'),
    ('1b0e6a7f-210f-4fa7-88cf-e298729216e0','Daryl Tressler','Greensburg','https://www.cityofgreensburg.com/government/city-council/','https://assets.simpleviewinc.com/simpleview/image/upload/c_limit,w_2000,h_2000,q_90,f_jpg/v1/clients/greensburgin/Tressler_Daryl_2__608504bc-42a0-4722-ac39-08927b871e83.jpg'),
    ('9ac2f841-6c7f-4f74-829c-301c83fe590e','Kevin Fleetwood','Greensburg','https://www.cityofgreensburg.com/government/city-council/','https://assets.simpleviewinc.com/simpleview/image/upload/c_limit,w_2000,h_2000,q_90,f_jpg/v1/clients/greensburgin/Fleetwood_Kevin_2__a5d731d5-ee92-445d-9e26-c2fbe31d34d7.jpg'),
    ('7dacba67-79a9-43ee-81c4-44dc139eadb1','Mark Carman','Greensburg','https://www.cityofgreensburg.com/government/city-council/','https://assets.simpleviewinc.com/simpleview/image/upload/c_limit,w_2000,h_2000,q_90,f_jpg/v1/clients/greensburgin/Mark_Carman_1_a3ab26a5-2571-44de-8fb1-5397e4e3a725.jpg'),
    ('eebf9328-b4af-4475-92fd-ea16524ae5d2','Rodney King','Greensburg','https://www.cityofgreensburg.com/government/city-council/','https://assets.simpleviewinc.com/simpleview/image/upload/c_limit,w_2000,h_2000,q_90,f_jpg/v1/clients/greensburgin/King_Rodney_2__9adebf59-833d-49cc-a59b-1008455b514f.jpg'),
    ('d952d1f1-58ec-421a-8968-be07e755cd5c','Vietta McKenzie','Greensburg','https://www.cityofgreensburg.com/government/city-council/','https://assets.simpleviewinc.com/simpleview/image/upload/c_limit,w_2000,h_2000,q_90,f_jpg/v1/clients/greensburgin/McKenzie_Vietta_2__69b71d7e-c1d9-447d-aed1-43c704aa8bb4.jpg'),
    ('9d45d21a-72f8-430a-8b73-2fc3a75d0c97','Cindy Murray','Lafayette','https://www.lafayette.in.gov/153/City-Clerk','https://www.lafayette.in.gov/ImageRepository/Document?documentId=15552'),
    ('3cc01db0-56da-46b8-a457-cc893c259be6','Tony Roswarski','Lafayette','https://www.lafayette.in.gov/3797/About-the-Mayors-Office','https://www.lafayette.in.gov/ImageRepository/Document?documentId=20934'),
    ('2ac9ae51-19c6-4c05-8db5-b50631ff6997','Angie Nelson Deuitch','Michigan City','https://michigancityin.gov/city-departments/mayors-office/','https://michigancityin.gov/wp-content/uploads/2025/01/Angie-Nelson-Deuitch-Headshot.png'),
    ('64c65388-5f20-4543-b53e-ddeb091481d2','Bryant Dabney','Michigan City','https://www.emichigancity.com/government/boards-commissions/city-council/at-large/','https://michigancityin.gov/wp-content/uploads/2025/01/Bryant-Dabney-scaled.jpeg'),
    ('33a79322-7388-4e8c-a27c-0137b56bc684','Gale Neulieb','Michigan City','https://michigancityin.gov/city-departments/city-clerk/','https://michigancityin.gov/wp-content/uploads/2025/09/MC-PROOFS-CVP2025-35-scaled.jpg'),
    ('1294829e-645a-4cbc-8c5f-2ebe0a6afd23','Gregory Coulter','Michigan City','https://www.emichigancity.com/government/boards-commissions/city-council/first-ward/','https://michigancityin.gov/wp-content/uploads/2025/02/Coulter_headshot_2025-2-scaled.jpg'),
    ('0ab941b3-4f46-42e4-9f49-2105672f2fc1','Tracie Tillman','Michigan City','https://www.emichigancity.com/government/boards-commissions/city-council/fifth-ward/','https://michigancityin.gov/wp-content/uploads/2025/01/Tracie-Tillman-scaled.jpeg'),
    ('4d55349a-9f36-4df4-82b1-ca9ec3b9a578','Vidya Kora','Michigan City','https://www.emichigancity.com/government/boards-commissions/city-council/at-large/','https://michigancityin.gov/wp-content/uploads/2025/01/Vidya-Kora.jpeg'),
    ('d415a7e2-4e9e-49e6-a9a6-cdc0be890ce4','Gregg Hixenbaugh','Mishawaka','https://www.mishawaka.in.gov/government/elected-appointed-officials/common-council/','https://mishawaka.in.gov/wp-content/uploads/2024/05/HIX-5.22.24.jpeg'),
    ('94ece9c6-c0c4-483d-a85f-3588738952bb','Kate Voelker','Mishawaka','https://www.mishawaka.in.gov/government/elected-appointed-officials/common-council/','https://mishawaka.in.gov/wp-content/uploads/2024/05/Kate-5.22.24.jpeg'),
    ('993932d5-db67-47dc-a889-ad2f3592d398','Lou Ann Hazen','Mishawaka','https://www.mishawaka.in.gov/government/elected-appointed-officials/common-council/','https://mishawaka.in.gov/wp-content/uploads/2024/05/Lou-Ann-Hazen-5.22.24.jpeg'),
    ('f9cfb120-3ea8-4a36-af7f-5fea0389bb4d','Matt Carroll','Mishawaka','https://www.mishawaka.in.gov/government/elected-appointed-officials/common-council/','https://mishawaka.in.gov/wp-content/uploads/2024/05/Matt-C.-5.22.24.jpeg'),
    ('caa65953-d57c-4c91-90cc-36ba054dac0a','Angie Hamrick','New Haven','https://www.newhaven.in.gov/Directory.aspx?did=22','https://www.newhaven.in.gov/ImageRepository/Document?documentID=3261'),
    ('75b1aca7-7db6-4b6d-8364-0622ecc25f8d','Bob Byrd','New Haven','https://www.newhaven.in.gov/Directory.aspx?did=22','https://www.newhaven.in.gov/ImageRepository/Document?documentID=3086'),
    ('4e9a7bf6-a607-4aa0-9a0e-db9d7e7f51e8','Jeff Turner','New Haven','https://www.newhaven.in.gov/Directory.aspx?did=22','https://www.newhaven.in.gov/ImageRepository/Document?documentID=368'),
    ('12c82f77-c8e1-4a27-a808-0839c86bb822','Mike Mowery','New Haven','https://www.newhaven.in.gov/Directory.aspx?did=22','https://www.newhaven.in.gov/ImageRepository/Document?documentID=363'),
    ('b837a11a-da63-4b1e-9526-26ba2f7be3d9','Terry Werling','New Haven','https://www.newhaven.in.gov/Directory.aspx?did=22','https://www.newhaven.in.gov/ImageRepository/Document?documentID=365'),
    ('e1562b9c-0107-4fd3-a706-1c71ed29b7ac','Chad Huff','Westfield','https://westfieldin.gov/Directory.aspx?DID=7','https://westfieldin.gov/ImageRepository/Document?documentID=134'),
    ('329fed8a-a6d5-4cbd-8364-3dd4e98ed705','Joe Duepner','Westfield','https://westfieldin.gov/Directory.aspx?DID=7','https://westfieldin.gov/ImageRepository/Document?documentID=138'),
    ('ecd106c3-fb1b-4662-86ff-38b1cf2fcb64','Jon Dartt','Westfield','https://westfieldin.gov/Directory.aspx?DID=7','https://westfieldin.gov/ImageRepository/Document?documentID=139'),
    ('826aa94a-4a75-45da-ba6a-81b23fa024c9','Kurt Wanninger','Westfield','https://westfieldin.gov/Directory.aspx?DID=7','https://westfieldin.gov/ImageRepository/Document?documentID=3806'),
    ('897dc546-a6b0-422e-bae3-78ebd5e8ed70','Noah Herron','Westfield','https://westfieldin.gov/Directory.aspx?DID=7','https://westfieldin.gov/ImageRepository/Document?documentID=140'),
    ('ae76b823-0bff-40f4-9577-14a5c8c8cc2f','Victor McCarty','Westfield','https://westfieldin.gov/Directory.aspx?DID=7','https://westfieldin.gov/ImageRepository/Document?documentID=137')
  ) AS v(pid, name, city, page, src);

-- 🔴 The state of every OTHER Indiana officeholder's photo, pinned before the write. V4 re-reads it
-- after. A wiring check can pass while an unrelated row moves, and nothing else here would see it.
CREATE TEMP TABLE cc_0598_others ON COMMIT DROP AS
SELECT DISTINCT p.id,
       p.photo_custom_url,
       p.photo_origin_url,
       (SELECT count(*) FROM essentials.politician_images i WHERE i.politician_id = p.id) AS n_img
  FROM essentials.office_current_holder och
  JOIN essentials.offices o   ON o.id = och.office_id
  JOIN essentials.districts d ON d.id = o.district_id
  JOIN essentials.politicians p ON p.id = och.politician_id
 WHERE lower(d.state) = 'in'
   AND p.id NOT IN (SELECT pid FROM cc_0598_in);

-- ─── Preconditions ───
DO $$
DECLARE n int; got text; bad text;
BEGIN
  -- P1 the file is the file that was reviewed
  SELECT count(*) INTO n FROM cc_0598_in;
  IF n <> 35 THEN RAISE EXCEPTION 'CC_0598 P1: expected 35 rows, have %', n; END IF;
  SELECT md5(string_agg(t.pid::text || '|' || t.url || '|' || t.page, E'\n' ORDER BY t.city, t.name))
    INTO got FROM cc_0598_in t;
  IF got <> 'da18289d1e887926e3da1ca54249620a' THEN
    RAISE EXCEPTION 'CC_0598 P1: selection digest is % but this file was reviewed as %', got, 'da18289d1e887926e3da1ca54249620a';
  END IF;

  -- P2 every person exists, is active, and is still the person whose face was approved
  SELECT string_agg(t.name, ', ') INTO bad
    FROM cc_0598_in t LEFT JOIN essentials.politicians p ON p.id = t.pid
   WHERE p.id IS NULL OR NOT p.is_active OR p.full_name IS DISTINCT FROM t.name;
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0598 P2: missing, inactive or renamed: %', bad; END IF;

  -- P3 nothing is overwritten
  SELECT string_agg(t.name, ', ') INTO bad
    FROM cc_0598_in t JOIN essentials.politicians p ON p.id = t.pid
   WHERE p.photo_custom_url IS NOT NULL
      OR p.photo_origin_url IS NOT NULL
      OR EXISTS (SELECT 1 FROM essentials.politician_images i WHERE i.politician_id = t.pid);
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0598 P3: already carries a photo, refusing to overwrite: %', bad; END IF;

  -- P4 every file name carries ITS OWN person's id. The identity swap leaves the row count, the
  -- type and the licence all correct and is invisible to a count.
  SELECT string_agg(t.name, ', ') INTO bad
    FROM cc_0598_in t WHERE position(t.pid::text in t.url) = 0;
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0598 P4: file does not carry this person''s own id: %', bad; END IF;

  -- P5 these are Indiana city officials in office today, which is the scope this file claims
  SELECT string_agg(t.name, ', ') INTO bad
    FROM cc_0598_in t
   WHERE NOT EXISTS (
     SELECT 1 FROM essentials.office_current_holder och
       JOIN essentials.offices o   ON o.id = och.office_id
       JOIN essentials.districts d ON d.id = o.district_id
      WHERE och.politician_id = t.pid
        AND lower(d.state) = 'in'
        AND d.district_type IN ('LOCAL', 'LOCAL_EXEC'));
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0598 P5: not an Indiana city officeholder today: %', bad; END IF;

  RAISE NOTICE 'CC_0598 preconditions OK: 35 people, none carrying any photo, digest %', got;
END $$;

-- ─── The write ───
INSERT INTO essentials.politician_images (politician_id, url, type, photo_license)
SELECT t.pid, t.url, 'default', 'unknown' FROM cc_0598_in t;

UPDATE essentials.politicians p
   SET photo_custom_url = t.url,
       photo_origin_url = t.page
  FROM cc_0598_in t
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
    FROM cc_0598_in t
    LEFT JOIN essentials.politician_images i2 ON i2.politician_id = t.pid
   WHERE (SELECT count(*) FROM essentials.politician_images i WHERE i.politician_id = t.pid) <> 1
      OR i2.type IS DISTINCT FROM 'default'
      OR i2.photo_license IS DISTINCT FROM 'unknown'
      OR i2.url IS DISTINCT FROM t.url
      OR position(t.pid::text in coalesce(i2.url, '')) = 0;
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0598 V1: image row wrong for %', bad; END IF;

  -- V2 both columns, each arm named
  SELECT string_agg(t.name || ' (' || concat_ws('; ',
           CASE WHEN p.photo_custom_url IS DISTINCT FROM t.url THEN 'photo_custom_url=' || coalesce(p.photo_custom_url, '(null)') END,
           CASE WHEN p.photo_origin_url IS DISTINCT FROM t.page THEN 'photo_origin_url=' || coalesce(p.photo_origin_url, '(null)') END
         ) || ')', ', ')
    INTO bad
    FROM cc_0598_in t JOIN essentials.politicians p ON p.id = t.pid
   WHERE p.photo_custom_url IS DISTINCT FROM t.url OR p.photo_origin_url IS DISTINCT FROM t.page;
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0598 V2: scalar columns wrong for %', bad; END IF;

  -- V3 the scalar and the image row agree, which is the pair the grid and the profile disagree on
  SELECT count(*) INTO n
    FROM cc_0598_in t
    JOIN essentials.politicians p ON p.id = t.pid
    JOIN essentials.politician_images i ON i.politician_id = t.pid AND i.type = 'default'
   WHERE p.photo_custom_url = i.url;
  IF n <> 35 THEN RAISE EXCEPTION 'CC_0598 V3: only % of 35 have the scalar and the default image row agreeing', n; END IF;

  -- V4 nobody else moved
  SELECT string_agg(o.id::text, ', ') INTO bad
    FROM cc_0598_others o JOIN essentials.politicians p ON p.id = o.id
   WHERE p.photo_custom_url IS DISTINCT FROM o.photo_custom_url
      OR p.photo_origin_url IS DISTINCT FROM o.photo_origin_url
      OR (SELECT count(*) FROM essentials.politician_images i WHERE i.politician_id = p.id) <> o.n_img;
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0598 V4: an Indiana officeholder OUTSIDE this file changed: %', bad; END IF;

  SELECT count(*) INTO n FROM cc_0598_others;
  RAISE NOTICE 'CC_0598 OK: 35 Indiana city headshots wired, licence unknown, both columns written; % other Indiana officeholders unchanged', n;
END $$;

COMMIT;
