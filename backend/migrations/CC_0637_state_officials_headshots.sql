-- CC_0637_state_officials_headshots.sql
-- CC_0637: headshots for 24 newly elected state officials who take office January 1 to 13, 2027.
--
-- They were seated by CC_0634, CC_0635 and CC_0636, whose headers record that they had no photo.
-- NOT FOUND, so not here: Katherine Juhan-Arnold and Nikki Porcher (both GA).
--
-- APPROVAL: the operator approved all 24 finished crops on one contact sheet on 2026-12-30. The uploaded files are
-- byte-identical to the ones on that sheet, and each public copy was downloaded again and compared.
--
-- SOURCE AND RIGHTS, one line each. photo_origin_url records the page. The exact image file, its sha256 and the crop
-- are in backend/data/state-officials-headshots-2026/sources.json. press_use = the page publishes no restriction;
-- a bare copyright line, or a state portrait with no terms read, is recorded as unknown.
--   John Atkins (LA) https://www.atkinsforpsc.com/
--     unknown: bare copyright line, no photo terms: "© Paid for by the John Atkins Campaign"; the terms-of-service page covers text messages only
--   Stephanie Hilferty (LA) https://stephanieforpsc.com/
--     press_use: no copyright line or photo restriction found on the page, read 2026-12-30
--   Eli Savit (MI) https://www.eliformichigan.com/media
--     press_use: the campaign media page; no copyright line or photo restriction found on the page, read 2026-12-30
--   Zack Filipovich (MN) https://www.zackformn.com/media
--     press_use: the campaign media page; no copyright line or photo restriction found on the page, read 2026-12-30
--   Eric Barlow (WY) https://www.barlowforwyo.com/meeteric
--     press_use: no copyright line or photo restriction found on the page, read 2026-12-30
--   Robert Short (WY) https://www.shortforstate.com/
--     unknown: bare copyright line, no photo terms: "©2026 | Paid for by Short for State"
--   Ted Lauzen (DE) https://tedlauzen.com/
--     press_use: no copyright line or photo restriction found on the page, read 2026-12-30. Other photos on this site carry "Copyright©gerrihernandez"; this one carries no credit. Do not use the others
--   Helena Foulkes (RI) https://www.helenatransition.com/
--     press_use: the governor-elect transition site; no copyright line or photo restriction found on the page, read 2026-12-30
--   Kim Ahern (RI) https://ahernforag.com/meet-kim-ahern/
--     unknown: bare copyright line, no photo terms: "Copyright © 2026"
--   Don Haggar (SD) https://www.donhaggarforpuc.com/
--     press_use: no copyright line or photo restriction found on the page, read 2026-12-30
--   Margaret Croke (IL) https://crokeforillinois.com/
--     unknown: bare copyright line, no photo terms: "PAID FOR BY CROKE FOR ILLINOIS | COPYRIGHT 2026"
--   Allison Russo (OH) https://allisonrusso.com/things-voters-should-know/
--     press_use: no copyright line or photo restriction found on the page, read 2026-12-30
--   Amy Acton (OH) https://actonforgovernor.com/
--     press_use: no copyright line or photo restriction found on the page, read 2026-12-30
--   Brad Boles (OK) https://www.okhouse.gov/representatives/brad-boles
--     unknown: official Oklahoma House portrait; no photo terms read; state works are not public domain by default
--   Cindy Byrd (OK) https://www.cindybyrd.com/
--     press_use: no copyright line or photo restriction found on the page, read 2026-12-30
--   Jon Echols (OK) https://commons.wikimedia.org/wiki/File:Echols,_Jon.jpg
--     unknown: official Oklahoma House portrait, by the Oklahoma Legislative Service Bureau. Commons tags it "Public domain", which is not established for a state work. Do not replace it from jonechols.com: that site claims ownership of its images in writing
--   Mike Mazzei (OK) https://mikeforok.com/
--     press_use: no copyright line or photo restriction found on the page, read 2026-12-30
--   T. W. Shannon (OK) https://votetwshannon.com/about/
--     press_use: no copyright line or photo restriction found on the page, read 2026-12-30; the terms page covers text messages only
--   Keisha Bottoms (GA) https://www.keishaforgovernor.com/bio
--     press_use: no copyright line or photo restriction found on the page, read 2026-12-30
--   Keisha Sean Waites (GA) https://commons.wikimedia.org/wiki/File:Keisha_Sean_Waites.jpg
--     cc_by-sa_3.0: Commons file page: CC BY-SA 3.0, author "Waites family". Do not replace it from keishawaites.org: "Do not copy, reproduce, or use campaign content without permission."
--   Lydia Powell (GA) https://www.drlydiapowell.com/
--     unknown: bare copyright line, no photo terms: "© 2026 Vote Dr. Lydia Powell."
--   Penny Brown Reynolds (GA) https://www.pennyforgeorgia.com/
--     press_use: no copyright line or photo restriction found on the page, read 2026-12-30
--   Rob Sand (IA) https://commons.wikimedia.org/wiki/File:Tama_County_-_54813051747_(cropped).png
--     cc0: Commons file page: CC0, author "Rob Sand for Governor", from flickr.com/photos/robsandforiowa/54813051747
--   David Stumbo (SC) https://votestumbo.com/
--     unknown: bare copyright line, no photo terms: "Copyright © 2026 - VoteStumbo.com"
--
-- OVERWRITTEN VALUES: NONE. All 24 had photo_custom_url NULL, photo_origin_url NULL and no image row (P3 re-checks).
-- Both photo_custom_url and the 'default' image row are written, because different pages read different ones.
-- STATUS: APPLIED to prod 2026-12-30. Dry run OK first; two tamper controls watched failing (P4 wrong state, V1 wrong licence).
--   Read back after: 24 of 24 have the scalar and the default image row agreeing, and an origin page.
-- Apply with: node scripts/apply-migration-file.mjs migrations/CC_0637_state_officials_headshots.sql
BEGIN;

CREATE TEMP TABLE cc_0637_in ON COMMIT DROP AS
SELECT v.pid::uuid AS pid, v.name, v.st, v.page, v.lic,
       'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/' || v.pid || '-headshot.jpg' AS url
  FROM (VALUES
    ('fa4abe6a-3786-49f6-8312-ae8b009abef4', 'John Atkins', 'LA', 'https://www.atkinsforpsc.com/', 'unknown'),
    ('8be37b44-2f8a-48e6-8a3d-47cfacba80ac', 'Stephanie Hilferty', 'LA', 'https://stephanieforpsc.com/', 'press_use'),
    ('0e47a4d8-85eb-466c-a96b-c043e2e82724', 'Eli Savit', 'MI', 'https://www.eliformichigan.com/media', 'press_use'),
    ('ac4bc067-4ee3-4ece-a550-c9f0e3e99626', 'Zack Filipovich', 'MN', 'https://www.zackformn.com/media', 'press_use'),
    ('057881ca-f360-49c9-abfb-467a8b54b698', 'Eric Barlow', 'WY', 'https://www.barlowforwyo.com/meeteric', 'press_use'),
    ('017c9bc4-bcdb-4f7b-9efa-f449b8e34d8f', 'Robert Short', 'WY', 'https://www.shortforstate.com/', 'unknown'),
    ('38e17ff5-cea9-45c4-86a6-bdd8919413df', 'Ted Lauzen', 'DE', 'https://tedlauzen.com/', 'press_use'),
    ('0f129b47-3ef0-405f-89c4-70b3c697b079', 'Helena Foulkes', 'RI', 'https://www.helenatransition.com/', 'press_use'),
    ('ef9e3c00-1d7c-45fa-a972-e6145fb13a5a', 'Kim Ahern', 'RI', 'https://ahernforag.com/meet-kim-ahern/', 'unknown'),
    ('6ec8a970-24da-4d61-a783-ccba65796fd2', 'Don Haggar', 'SD', 'https://www.donhaggarforpuc.com/', 'press_use'),
    ('ea55f2af-a2e5-4918-8650-09f77a24fbac', 'Margaret Croke', 'IL', 'https://crokeforillinois.com/', 'unknown'),
    ('e17fcba8-1237-4210-8e65-859ed52d38bb', 'Allison Russo', 'OH', 'https://allisonrusso.com/things-voters-should-know/', 'press_use'),
    ('f30a607f-e510-4e51-8be4-ff239d733667', 'Amy Acton', 'OH', 'https://actonforgovernor.com/', 'press_use'),
    ('575e5ae0-04b2-496c-b25d-27092e6e0b99', 'Brad Boles', 'OK', 'https://www.okhouse.gov/representatives/brad-boles', 'unknown'),
    ('7f6ef527-09c0-4fa6-b232-25324bed6322', 'Cindy Byrd', 'OK', 'https://www.cindybyrd.com/', 'press_use'),
    ('73c17329-d183-413d-935e-d85073319c78', 'Jon Echols', 'OK', 'https://commons.wikimedia.org/wiki/File:Echols,_Jon.jpg', 'unknown'),
    ('8d504ea6-b3cc-4622-8136-fc5029b04b76', 'Mike Mazzei', 'OK', 'https://mikeforok.com/', 'press_use'),
    ('a36d5480-1b1d-4585-93c0-10019064dbc3', 'T. W. Shannon', 'OK', 'https://votetwshannon.com/about/', 'press_use'),
    ('dbcec582-574e-4aa4-a518-6fad572ae12c', 'Keisha Bottoms', 'GA', 'https://www.keishaforgovernor.com/bio', 'press_use'),
    ('698a8687-8ba2-4a0e-bb2b-3ab589bf5ccc', 'Keisha Sean Waites', 'GA', 'https://commons.wikimedia.org/wiki/File:Keisha_Sean_Waites.jpg', 'cc_by-sa_3.0'),
    ('8da501e8-d79f-4991-9c74-5e82fa49aef4', 'Lydia Powell', 'GA', 'https://www.drlydiapowell.com/', 'unknown'),
    ('0a762179-d02c-454b-b840-63c1b0d7f6a3', 'Penny Brown Reynolds', 'GA', 'https://www.pennyforgeorgia.com/', 'press_use'),
    ('1446d8e1-e0f8-48b9-87d7-254c13aeafd3', 'Rob Sand', 'IA', 'https://commons.wikimedia.org/wiki/File:Tama_County_-_54813051747_(cropped).png', 'cc0'),
    ('0e5143bb-bb29-4139-a869-5777e9760a6c', 'David Stumbo', 'SC', 'https://votestumbo.com/', 'unknown')
  ) AS v(pid, name, st, page, lic);

-- Everyone else who takes a seat in this window, pinned so V3 can prove that nobody else moved.
CREATE TEMP TABLE cc_0637_others ON COMMIT DROP AS
SELECT p.id, p.photo_custom_url, p.photo_origin_url,
       (SELECT count(*) FROM essentials.politician_images i WHERE i.politician_id = p.id) AS n_img
  FROM essentials.politicians p
 WHERE p.id IN (SELECT ot.politician_id FROM essentials.office_terms ot WHERE ot.term_start >= DATE '2026-12-15')
   AND p.id NOT IN (SELECT pid FROM cc_0637_in);

DO $$
DECLARE n int; got text; bad text;
BEGIN
  SELECT count(*), md5(string_agg(t.pid::text || '|' || t.url || '|' || t.page || '|' || t.lic, E'\n' ORDER BY t.pid::text COLLATE "C"))
    INTO n, got FROM cc_0637_in t;
  IF n <> 24 THEN RAISE EXCEPTION 'CC_0637 P1: expected 24 rows, have %', n; END IF;
  IF got <> '23100c212ab4227c8e47779710795f05' THEN RAISE EXCEPTION 'CC_0637 P1: digest % is not the reviewed one', got; END IF;

  SELECT string_agg(t.name, ', ') INTO bad
    FROM cc_0637_in t LEFT JOIN essentials.politicians p ON p.id = t.pid
   WHERE p.id IS NULL OR NOT p.is_active OR p.full_name IS DISTINCT FROM t.name;
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0637 P2: missing, inactive or renamed: %', bad; END IF;

  SELECT string_agg(t.name, ', ') INTO bad
    FROM cc_0637_in t JOIN essentials.politicians p ON p.id = t.pid
   WHERE p.photo_custom_url IS NOT NULL OR p.photo_origin_url IS NOT NULL
      OR EXISTS (SELECT 1 FROM essentials.politician_images i WHERE i.politician_id = t.pid);
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0637 P3: already carries a photo, refusing to overwrite: %', bad; END IF;

  SELECT string_agg(t.name, ', ') INTO bad
    FROM cc_0637_in t
   WHERE NOT EXISTS (
     SELECT 1 FROM essentials.office_terms ot
       JOIN essentials.offices o   ON o.id = ot.office_id
       JOIN essentials.districts d ON d.id = o.district_id
      WHERE ot.politician_id = t.pid AND upper(d.state) = t.st
        AND ot.term_start BETWEEN DATE '2027-01-01' AND DATE '2027-01-13');
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0637 P4: no January 2027 seat in the stated state: %', bad; END IF;
END $$;

INSERT INTO essentials.politician_images (politician_id, url, type, photo_license)
SELECT t.pid, t.url, 'default', t.lic FROM cc_0637_in t;

UPDATE essentials.politicians p
   SET photo_custom_url = t.url, photo_origin_url = t.page
  FROM cc_0637_in t
 WHERE p.id = t.pid;

DO $$
DECLARE bad text; n int;
BEGIN
  SELECT count(*) INTO n
    FROM cc_0637_in t
    JOIN essentials.politicians p ON p.id = t.pid AND p.photo_custom_url = t.url AND p.photo_origin_url = t.page
    JOIN essentials.politician_images i ON i.politician_id = t.pid
     AND i.type = 'default' AND i.url = t.url AND i.photo_license = t.lic;
  IF n <> 24 THEN RAISE EXCEPTION 'CC_0637 V1: only % of 24 fully wired', n; END IF;

  SELECT string_agg(t.name, ', ') INTO bad FROM cc_0637_in t
   WHERE (SELECT count(*) FROM essentials.politician_images i WHERE i.politician_id = t.pid) <> 1;
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0637 V2: not exactly one image row: %', bad; END IF;

  SELECT string_agg(o.id::text, ', ') INTO bad
    FROM cc_0637_others o JOIN essentials.politicians p ON p.id = o.id
   WHERE p.photo_custom_url IS DISTINCT FROM o.photo_custom_url
      OR p.photo_origin_url IS DISTINCT FROM o.photo_origin_url
      OR (SELECT count(*) FROM essentials.politician_images i WHERE i.politician_id = p.id) <> o.n_img;
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0637 V3: somebody outside this file changed: %', bad; END IF;

  SELECT count(*) INTO n FROM cc_0637_others;
  IF n = 0 THEN RAISE EXCEPTION 'CC_0637 V3: compared against nobody'; END IF;
  RAISE NOTICE 'CC_0637 OK: 24 headshots wired; % other incoming officials unchanged', n;
END $$;

COMMIT;
