-- CC_0552_in_county_officials_headshots.sql
-- CC_0552: headshots for 10 Indiana county officials seeded by CC_0537–CC_0545 and CC_0547 (the county deep dive),
-- across 6 counties. Requires those migrations applied (they are, 2026-11-28).
--
-- PASS 2 (after CC_0548). Two new kinds of starting page for the same crawler: each county's prosecutor's own website,
-- taken from IPAC's statewide list (in.gov/ipac/find-your-prosecutor, read 2026-11-29; 74 counties), and outside sheriff
-- sites followed one link deeper. The matcher was also tightened: everyone in a county now counts as "someone else" in the
-- ambiguity tests, not only people still without a photo. That removed six wrong offers (one was Clinton's brewer.jpg,
-- byte-identical to Jordan Brewer's CC_0548 portrait, offered for Kevin Myers), and a re-check found none of CC_0548's
-- 264 portraits contradicted by the tighter rules.
-- ONE HAND-ADDED MATCH: Carroll County Sheriff Tony Liggett. The image's only label is its file name (Liggett-0006-2x3
-- copy.jpg) on cacoshrf.com/deputies; the page roster reads "Sheriff Tony Liggett, Chief Deputy Tobe Leazenby, ..." and
-- lists no other Liggett. A surname-only rule was measured over every sheriff page first and rejected: of 11 surname
-- hits, most were other people (Sheila Sturgis, Jennifer Lampert, deputy Carey Coney, auditor Kristinia Hammack).
--
-- SOURCE. Each county's OWN website, crawled 2026-11-28/29 with headless Chrome
-- (backend/data/in-county-deep-dive/headshots/harvest.mjs). A portrait was matched to a person only by the NAME PRINTED
-- BESIDE IT — the image's alt text, title, caption, or the smallest enclosing block of text — carrying the person's last
-- name and a first name they go by (match.mjs). Position on a page was never evidence (GA-3), a block naming two people
-- was not used, and an image claimed equally by two people was treated as a stand-in and dropped (Pulaski's courthouse
-- photo, Benton's silhouettes).
--
-- REVIEW. Every candidate was looked at on a labelled contact sheet against the name beside it. Rejected: placeholders and
-- silhouettes, office icons, badges, stock images, buildings, group photos, cut-outs on drawn graphics, and monochrome
-- (headshot_crop.py's test: mean chroma < 6 and >= 90% neutral pixels). Decisions per person: headshots/decisions.json;
-- what was fetched, from where, with sha256 of the source bytes: headshots/fetched.json.
-- OPERATOR RULINGS (Chris Cantrell, 2026-11-29):
--   1. A small thumbnail is used, enlarged, when it is the only source ("use the soft version if that's our only
--      option"). Many county sites publish only 125-250px images, so those portraits are visibly soft; the scale of
--      each is in its photo_license text. The fetch tried a linked full-size file and the largest srcset entry first.
--   2. A disc crop on a matte is cut to a 4:5 rectangle INSCRIBED in the circle, so no matte is kept ("circle crops
--      should be cropped to 4:5"). 0 portraits; a sheriff's badge drawn inside the circle is kept out of frame
--      where the crop allows.
-- Processing (@napi-rs/canvas, JPEG q90): alpha flattened onto white, a 4:5 window placed by eye on the head and
-- shoulders, stepped resize to 600x750. 4 of 10 are enlarged (max x1.42); the rest are downscaled.
-- Uploaded as NEW objects politician_photos/<politician id>-headshot.jpg (x-upsert false); each public copy re-downloaded
-- and byte-compared with the local file (sha256 per person in headshots/uploaded.json; copies in headshots/out/).
-- ⚠ check-portrait-framing.mjs / check-headshot-faces.py not run (no ffmpeg / Python on this machine); by-eye review only.
--
-- OVERWRITTEN VALUES: none. Every write is guarded: the image row only where the person has NO politician_images row, the
-- two photo columns only where both are NULL. Every person here had neither when this file was generated.
BEGIN;

CREATE TEMP TABLE cc_0552_new ON COMMIT DROP AS
SELECT v.img::uuid AS img_id, v.pid::uuid AS pid, v.name, v.page,
       'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/' || v.pid || '-headshot.jpg' AS url,
       v.lic
  FROM (VALUES
    ('d5616ede-534f-52e6-b540-ac16f2f3a151','f6be374b-e6d6-505b-9620-54fde22c9ebc','Tony Liggett','https://cacoshrf.com/deputies','Carroll County, Indiana official portrait (cacoshrf.com, read 2026-11-28/29; matched by the name printed beside the image); 714x1000 original cropped 621x776 at (47,0) to 4:5 and scaled x0.966 to 600x750, nothing composited. The page credits its photos: "Photos donated by Portraits by Lori". (CC_0552)'),
    ('32997ec5-dc19-5539-8cb7-1c82e6b4ea01','163dbfef-5bfb-5665-a333-3a938548cd03','Noah Schafer','https://www.in.gov/prosecutors/casscounty/','Cass County, Indiana official portrait (in.gov, read 2026-11-28/29; matched by the name printed beside the image); 800x1120 original cropped 667x833 at (67,0) to 4:5 and scaled x0.9 to 600x750, nothing composited. No rights statement found on the page. (CC_0552)'),
    ('7a4faf5b-ba5d-54c6-88b3-8287e742f368','bc73620c-2b94-572e-8206-222ba8ac4dd6','Josh Kocher','https://www.hamiltoncounty.in.gov/477/Prosecuting-Attorney','Hamilton County, Indiana official portrait (hamiltoncounty.in.gov, read 2026-11-28/29; matched by the name printed beside the image); 2081x2600 original cropped 1733x2167 at (174,0) to 4:5 and scaled x0.346 to 600x750, nothing composited. No rights statement found on the page. (CC_0552)'),
    ('9ac433cd-7c73-50d5-b193-8f3f7997fe40','35d49e53-7c51-5431-8b54-a498424ffd34','Joe Haney','https://laporteco.in.gov/boards-commissions/board-of-commissioners/','Laporte County, Indiana official portrait (laporteco.in.gov, read 2026-11-28/29; matched by the name printed beside the image); 958x960 original cropped 698x873 at (130,0) to 4:5 and scaled x0.859 to 600x750, nothing composited. No rights statement found on the page. (CC_0552)'),
    ('bec2a38b-2a9c-5edc-814e-5962ba6f6ffd','96d9d8ef-e86d-58fe-a56f-882495f2beb5','Steve Holifield','https://laporteco.in.gov/boards-commissions/board-of-commissioners/','Laporte County, Indiana official portrait (laporteco.in.gov, read 2026-11-28/29; matched by the name printed beside the image); 1464x1464 original cropped 532x665 at (466,282) to 4:5 and scaled x1.128 to 600x750, nothing composited. No rights statement found on the page. (CC_0552)'),
    ('4eed534c-eea7-5a12-9613-b7c54ca3f370','e062a00e-6925-5a96-a7df-877320ce312f','David Atkinson','https://www.newtoncounty.in.gov/egov/apps/staff/directory.egov?view=detail;id=29','Newton County, Indiana official portrait (newtoncounty.in.gov, read 2026-11-28/29; matched by the name printed beside the image); 4928x3264 original cropped 2374x2967 at (1277,148) to 4:5 and scaled x0.253 to 600x750, nothing composited. No rights statement found on the page. (CC_0552)'),
    ('ae175616-6c8c-5192-aa89-14ac7ebdb94b','a0a42711-4a0f-5f4b-8fc9-091a5231d047','Robert Churchill','https://www.newtoncounty.in.gov/egov/apps/staff/directory.egov?view=detail;id=342','Newton County, Indiana official portrait (newtoncounty.in.gov, read 2026-11-28/29; matched by the name printed beside the image); 480x640 original cropped 480x600 at (0,5) to 4:5 and scaled x1.25 to 600x750, nothing composited. No rights statement found on the page. (CC_0552)'),
    ('74caca41-8c69-5be1-9478-d47a08ffe44e','c716695b-dd32-5e73-87f3-6e15e931f6da','Scott Carlson','https://www.newtoncounty.in.gov/egov/apps/staff/directory.egov?view=detail;id=27','Newton County, Indiana official portrait (newtoncounty.in.gov, read 2026-11-28/29; matched by the name printed beside the image); 4928x3264 original cropped 2374x2967 at (1277,148) to 4:5 and scaled x0.253 to 600x750, nothing composited. No rights statement found on the page. (CC_0552)'),
    ('1ccacf0d-e694-5e55-ad2b-fc5c7116ac81','4e35d50d-4246-5dd6-a238-f4f529bd83dc','Shannon Cothran','https://www.newtoncounty.in.gov/egov/apps/staff/directory.egov?view=detail;id=242','Newton County, Indiana official portrait (newtoncounty.in.gov, read 2026-11-28/29; matched by the name printed beside the image); 486x640 original cropped 423x528 at (32,0) to 4:5 and scaled x1.42 to 600x750, nothing composited. No rights statement found on the page. (CC_0552)'),
    ('b136c188-4d48-5341-93b2-968f62a4a65f','ab8c2bf8-4515-5616-8b5b-8c7ca9aea18f','Dottie Thomas','https://www.evansvillegov.org/county/department/index.php?structureid=34','Vanderburgh County, Indiana official portrait (evansvillegov.org, read 2026-11-28/29; matched by the name printed beside the image); 621x935 original cropped 540x675 at (41,0) to 4:5 and scaled x1.111 to 600x750, nothing composited. No rights statement found on the page. (CC_0552)')
  ) AS v(img, pid, name, page, lic);

DO $$
DECLARE n int; bad text;
BEGIN
  SELECT count(*) INTO n FROM cc_0552_new;
  IF n <> 10 THEN RAISE EXCEPTION 'CC_0552: expected 10 rows, have %', n; END IF;
  SELECT string_agg(t.name, ', ') INTO bad FROM cc_0552_new t
    LEFT JOIN essentials.politicians p ON p.id = t.pid WHERE p.id IS NULL OR p.full_name IS DISTINCT FROM t.name;
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0552 precondition: person missing or renamed: %', bad; END IF;
END $$;

INSERT INTO essentials.politician_images (id, politician_id, url, type, photo_license)
SELECT n.img_id, n.pid, n.url, 'default', n.lic
  FROM cc_0552_new n
 WHERE NOT EXISTS (SELECT 1 FROM essentials.politician_images i WHERE i.politician_id = n.pid);

UPDATE essentials.politicians p
   SET photo_custom_url = n.url, photo_origin_url = n.page
  FROM cc_0552_new n
 WHERE p.id = n.pid AND p.photo_custom_url IS NULL AND p.photo_origin_url IS NULL;

DO $$
DECLARE bad text;
BEGIN
  SELECT string_agg(n.name, ', ') INTO bad
    FROM cc_0552_new n JOIN essentials.politicians p ON p.id = n.pid
   WHERE (SELECT count(*) FROM essentials.politician_images i WHERE i.politician_id = n.pid AND i.id = n.img_id AND i.url = n.url) <> 1
      OR p.photo_custom_url IS DISTINCT FROM n.url
      OR p.photo_origin_url IS DISTINCT FROM n.page;
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0552: image wiring wrong for: %', bad; END IF;
  RAISE NOTICE 'CC_0552 OK: 10 Indiana county headshots wired';
END $$;

COMMIT;
