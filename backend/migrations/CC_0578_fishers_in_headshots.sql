-- CC_0578_fishers_in_headshots.sql
-- Slot CC_0578, RESERVED from the allocator before the file was named.
--
-- Headshots for the City of Fishers seats created by CC_0577. Eleven of the twelve officials.
--
-- ── WHAT THIS OVERWRITES ───────────────────────────────────────────────────────────────────────
-- 🔴 NOTHING. All twelve Fishers politicians were measured 2026-12-02 with photo_custom_url NULL,
-- photo_origin_url NULL, photo_restriction_code NULL and ZERO essentials.politician_images rows.
-- Every row below is a first write, and the pre-flight re-asserts that before writing: if another
-- session has given any of these people a photo in the meantime, this STOPS rather than silently
-- replacing their work.
--
-- ── BOTH SIDES, BECAUSE THERE ARE THREE ────────────────────────────────────────────────────────
-- 🔴🔴 The grid reads `images[]` and the backend reads the scalar, so a photo written to only one
-- of them renders in one place and not the other. This writes BOTH: a `type='default'` row in
-- essentials.politician_images AND politicians.photo_custom_url.
-- ⚠ The THIRD column, essentials.race_candidates.photo_url, OUTRANKS both on election and ballot
-- pages (electionService.ts selects COALESCE(rc.photo_url, pi.url)). It is not written here, and
-- that is correct rather than an omission: all twelve of these people carry ZERO race_candidates
-- rows (measured 2026-12-02), so there is no ballot row to disagree with the profile. The
-- post-verify asserts that is still true, because if a race row appears later it would win.
--
-- ── LICENCE, READ RATHER THAN INFERRED FROM THE HOST ───────────────────────────────────────────
-- 🔴 Only FEDERAL US government works are public domain (17 USC 105). A city's are not, and
-- fishersin.gov carries no photo policy. Its footer reads "Copyright 2026 Fishers, IN. All rights
-- reserved." — a positive reservation, not the silence case — so the bio-page portraits are
-- recorded `unknown` rather than given a guessed `press_use`. An `unknown` is findable by the
-- query that looks for missing provenance; a confident wrong licence is not, and it tells the
-- public they may reuse a photograph nobody cleared. This repo already carries 184 rows that were
-- created exactly that way.
--
-- 🟢 ONE EXCEPTION, AND IT IS A GRANT WE READ. The Mayor's portrait is not the bio-page file: it is
-- `MSF Headshot.jpg` from the city's own Media Toolkit, a page that opens "If you are a reporter
-- looking for information regarding the City of Fishers..." and offers "Mayor's Office Headshots"
-- for download. That is an offer of the photograph for press use, so `press_use`. The folder holds
-- only the Mayor and the Deputy Mayor, which is why the other ten cannot borrow the same reading.
-- It is also the better frame: the bio page runs a three-quarter body shot of him.
--
-- ── WHAT WAS CHECKED BEFORE ANY OF THIS WAS APPROVED ───────────────────────────────────────────
-- Every frame below is the production render (4:5, 600x750, Lanczos, q90), uploaded to our own
-- bucket and then RE-FETCHED from the public URL stored here, with sha256 compared against the
-- local file — the upload's own 200 is not evidence of what is served. All 11 matched.
--   · all 11 upright, YuNet confidence 0.92-0.95 at rotation 0 (bar is 0.80)
--   · exactly ONE face in each frame — no group photos, which pass a face check and make the
--     wrong-person crop possible
--   · every one a DOWNSCALE (x0.18 to x0.94). Nothing is enlarged.
--   · EXIF orientation applied on open, so nothing ships sideways
--   · looked at, as a montage with names underneath, before the contact sheet was published —
--     no seals, maps, yard signs, circular mattes, text overlays or clipped crowns
--
-- 🔴 ONE FILENAME NAMES NOBODY, WHICH IS THE OFF-BY-ONE CLASS. The City Clerk's portrait is
-- `TOF_Swearingin-81.jpg` — an event frame number, not a person. Resolved independently rather
-- than assumed from the page it sits on: Current Publishing's article on her re-election bid
-- carries `CIF-COM-0228-Kehl-photo-351x413.jpg`, and it is THE SAME PHOTOGRAPH — same pose, flag,
-- necklace and jacket. An unrelated outlet filing that frame under her surname is what makes it
-- hers. (That newspaper file is cited as evidence only; it is not the image stored here.)
--
-- ── THE TWELFTH SEAT IS DELIBERATELY BLANK ─────────────────────────────────────────────────────
-- ⚠ Dan Henke, Judge of the Fishers City Court, gets NO row. The court's own page names him and
-- carries no portrait; no official photograph is published anywhere, and his attorney listing
-- records "No Photo". The only remaining routes are social platforms, which are out of policy —
-- the licence is unclear and the URLs expire into broken portraits. A blank seat is the correct
-- outcome, and a partly-covered cohort is the honest one. Recorded in the post-verify as an
-- EXPECTED blank, so a future run does not read it as an accident.
--
-- Sources (full working: backend/data/in-municipal-deep-dive/places/1823278-fishers.json)
--   mayor   https://fishersin.gov/media/media-toolkit/
--   clerk   https://fishersin.gov/government/administrative/city-clerk/
--   council https://fishersin.gov/government/mayors-office/city-council/<slug>/
--
-- Idempotent: the image insert is NOT EXISTS-guarded and the scalar update is unconditional on
-- rows this file names. Ends with a post-verify gate.

BEGIN;

CREATE TEMP TABLE f_photo(pid uuid, who text, url text, origin text, lic text) ON COMMIT DROP;
INSERT INTO f_photo VALUES
 ('c5f64980-b663-436a-96f4-94ff71a9b0af','Scott Fadness',
  'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/c5f64980-b663-436a-96f4-94ff71a9b0af-headshot.jpg',
  'https://fishersin.gov/media/media-toolkit/','press_use'),
 ('07dce59c-da40-49c6-9ef7-da1a2d7e660d','Jennifer Kehl',
  'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/07dce59c-da40-49c6-9ef7-da1a2d7e660d-headshot.jpg',
  'https://fishersin.gov/government/administrative/city-clerk/','unknown'),
 ('81463b07-a1e5-4eb0-83fc-fec83c0b0036','Pete Peterson',
  'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/81463b07-a1e5-4eb0-83fc-fec83c0b0036-headshot.jpg',
  'https://fishersin.gov/government/mayors-office/city-council/pete-peterson-2/','unknown'),
 ('af2a60bd-1283-4562-94f2-e9798ba8f1db','Selina Stoller',
  'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/af2a60bd-1283-4562-94f2-e9798ba8f1db-headshot.jpg',
  'https://fishersin.gov/government/mayors-office/city-council/selina-stoller-2/','unknown'),
 ('eee61f1f-9de8-475d-a4bd-9524bb14cacd','John P. DeLucia',
  'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/eee61f1f-9de8-475d-a4bd-9524bb14cacd-headshot.jpg',
  'https://fishersin.gov/government/mayors-office/city-council/john-p-delucia/','unknown'),
 ('d2875767-9fd6-40eb-8775-808368500c11','John Weingardt',
  'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/d2875767-9fd6-40eb-8775-808368500c11-headshot.jpg',
  'https://fishersin.gov/government/mayors-office/city-council/john-weingardt-2/','unknown'),
 ('d28df0bb-3537-40c3-b80b-7616600ed423','Bill Stuart',
  'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/d28df0bb-3537-40c3-b80b-7616600ed423-headshot.jpg',
  'https://fishersin.gov/government/mayors-office/city-council/bill-stuart/','unknown'),
 ('3793f361-955f-4851-8c82-6daa0062437d','Brad DeReamer',
  'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/3793f361-955f-4851-8c82-6daa0062437d-headshot.jpg',
  'https://fishersin.gov/government/mayors-office/city-council/brad-dereamer-2/','unknown'),
 ('2b98ac9e-f6b7-4826-8ee3-e5f416f8761c','Cecilia Coble',
  'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/2b98ac9e-f6b7-4826-8ee3-e5f416f8761c-headshot.jpg',
  'https://fishersin.gov/government/mayors-office/city-council/cecilia-coble/','unknown'),
 ('e1eefbd3-55b9-48e4-8d77-b51e9b9a8537','Todd Zimmerman',
  'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/e1eefbd3-55b9-48e4-8d77-b51e9b9a8537-headshot.jpg',
  'https://fishersin.gov/government/mayors-office/city-council/todd-zimmerman-2/','unknown'),
 ('a10fec16-602f-4a18-a1f8-616f0ff20efd','Tiffanie Ditlevson',
  'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/a10fec16-602f-4a18-a1f8-616f0ff20efd-headshot.jpg',
  'https://fishersin.gov/government/mayors-office/city-council/tiffanie-ditlevson/','unknown');

-- ─── Pre-flight ──────────────────────────────────────────────────────────────

DO $$
DECLARE v int;
BEGIN
  SELECT count(*) INTO v FROM f_photo;
  IF v <> 11 THEN RAISE EXCEPTION 'CC_0578 pre-flight: plan holds % rows, expected 11', v; END IF;

  -- Every id must be a Fishers officeholder created by CC_0577. A typo'd uuid would otherwise
  -- write a Fishers portrait onto a stranger, and nothing would error.
  SELECT count(*) INTO v
    FROM f_photo f
    JOIN essentials.office_terms ot ON ot.politician_id = f.pid
    JOIN essentials.offices o       ON o.id = ot.office_id
    JOIN essentials.chambers c      ON c.id = o.chamber_id
    JOIN essentials.governments g   ON g.id = c.government_id
   WHERE g.name = 'City of Fishers, Indiana, US';
  IF v <> 11 THEN
    RAISE EXCEPTION 'CC_0578 pre-flight: only % of 11 ids hold a Fishers seat', v;
  END IF;

  -- Names must match too. The join above proves the id is a Fishers officeholder; it does NOT
  -- prove it is the RIGHT one, and a swap between two of these people would pass it unchanged.
  SELECT count(*) INTO v
    FROM f_photo f JOIN essentials.politicians p ON p.id = f.pid AND p.full_name = f.who;
  IF v <> 11 THEN
    RAISE EXCEPTION 'CC_0578 pre-flight: only % of 11 ids carry the name the plan expects', v;
  END IF;

  -- 🔴 First write, not an overwrite. Stop rather than replace somebody else's photo.
  SELECT count(*) INTO v FROM f_photo f JOIN essentials.politicians p ON p.id = f.pid
   WHERE p.photo_custom_url IS NOT NULL AND p.photo_custom_url <> f.url;
  IF v <> 0 THEN
    RAISE EXCEPTION 'CC_0578 pre-flight: % of these people already carry a DIFFERENT photo_custom_url', v;
  END IF;
  SELECT count(*) INTO v FROM essentials.politician_images i
    JOIN f_photo f ON f.pid = i.politician_id WHERE i.url <> f.url;
  IF v <> 0 THEN
    RAISE EXCEPTION 'CC_0578 pre-flight: % existing politician_images row(s) point somewhere else', v;
  END IF;
END $$;

-- ─── 1. The images[] side, which the grid reads ──────────────────────────────

INSERT INTO essentials.politician_images (politician_id, url, type, photo_license)
SELECT f.pid, f.url, 'default', f.lic
FROM f_photo f
WHERE NOT EXISTS (
  SELECT 1 FROM essentials.politician_images i
   WHERE i.politician_id = f.pid AND i.type = 'default'
);

-- ─── 2. The scalar side, which the backend reads ─────────────────────────────

UPDATE essentials.politicians p
   SET photo_custom_url = f.url,
       photo_origin_url = f.origin
  FROM f_photo f
 WHERE p.id = f.pid;

-- ─── 3. Post-verify ──────────────────────────────────────────────────────────

DO $$
DECLARE
  v_img int; v_scalar int; v_lic_press int; v_lic_unknown int;
  v_mismatch int; v_dupe_url int; v_henke int; v_race int; v_offsite int; v_wrongfile int;
BEGIN
  SELECT count(*) INTO v_img
    FROM essentials.politician_images i JOIN f_photo f ON f.pid = i.politician_id
   WHERE i.type = 'default' AND i.url = f.url;
  SELECT count(*) INTO v_scalar
    FROM essentials.politicians p JOIN f_photo f ON f.pid = p.id
   WHERE p.photo_custom_url = f.url AND p.photo_origin_url = f.origin;
  IF v_img <> 11 OR v_scalar <> 11 THEN
    RAISE EXCEPTION 'CC_0578: images %/11, scalars %/11 — both sides must be written', v_img, v_scalar;
  END IF;

  -- 🔴 The two sides must AGREE. Writing both and having them differ is the defect the rule exists
  -- to stop, and counting them separately cannot see it.
  SELECT count(*) INTO v_mismatch
    FROM essentials.politicians p
    JOIN essentials.politician_images i ON i.politician_id = p.id AND i.type = 'default'
    JOIN f_photo f ON f.pid = p.id
   WHERE p.photo_custom_url IS DISTINCT FROM i.url;
  IF v_mismatch <> 0 THEN
    RAISE EXCEPTION 'CC_0578: % row(s) where photo_custom_url and the images[] row disagree', v_mismatch;
  END IF;

  -- Licence is asserted as the DISCRIMINATING FIELD, not as a count: exactly one press_use, and it
  -- must be the Mayor, because his is the only one the Media Toolkit covers.
  SELECT count(*) FILTER (WHERE i.photo_license = 'press_use'),
         count(*) FILTER (WHERE i.photo_license = 'unknown')
    INTO v_lic_press, v_lic_unknown
    FROM essentials.politician_images i JOIN f_photo f ON f.pid = i.politician_id
   WHERE i.type = 'default';
  IF v_lic_press <> 1 OR v_lic_unknown <> 10 THEN
    RAISE EXCEPTION 'CC_0578: licences press_use %/1, unknown %/10', v_lic_press, v_lic_unknown;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM essentials.politician_images i
      JOIN essentials.politicians p ON p.id = i.politician_id
     WHERE i.type = 'default' AND i.photo_license = 'press_use'
       AND p.full_name = 'Scott Fadness') THEN
    RAISE EXCEPTION 'CC_0578: the press_use row is not the Mayor — only his headshot is in the Media Toolkit';
  END IF;

  -- 🔴 NO TWO PEOPLE SHARE A FILE. One URL on two rows is what a copy-paste slip looks like, and
  -- every count above stays correct while it is true.
  SELECT count(*) INTO v_dupe_url FROM (
    SELECT i.url FROM essentials.politician_images i
      JOIN f_photo f ON f.pid = i.politician_id
     GROUP BY i.url HAVING count(*) > 1) s;
  IF v_dupe_url <> 0 THEN
    RAISE EXCEPTION 'CC_0578: % image URL(s) are shared by more than one person', v_dupe_url;
  END IF;

  -- 🔴🔴 EACH FILE MUST BE THE PERSON'S OWN. Every other assertion here survives two people's
  -- photographs being swapped: the counts stay 11, both sides still agree with each other, no URL
  -- is shared and nothing is off-site — and two officials wear each other's faces. The object key
  -- carries the politician's uuid, so the file and the row can be checked against each other
  -- directly. This is the discriminating field; the counts are not.
  SELECT count(*) INTO v_wrongfile
    FROM essentials.politician_images i
    JOIN f_photo f ON f.pid = i.politician_id
   WHERE i.type = 'default'
     AND i.url NOT LIKE '%/' || i.politician_id::text || '-headshot.jpg';
  IF v_wrongfile <> 0 THEN
    RAISE EXCEPTION 'CC_0578: % image row(s) store a file keyed to a DIFFERENT politician', v_wrongfile;
  END IF;
  SELECT count(*) INTO v_wrongfile
    FROM essentials.politicians p JOIN f_photo f ON f.pid = p.id
   WHERE p.photo_custom_url NOT LIKE '%/' || p.id::text || '-headshot.jpg';
  IF v_wrongfile <> 0 THEN
    RAISE EXCEPTION 'CC_0578: % photo_custom_url value(s) point at another politician''s file', v_wrongfile;
  END IF;

  -- Everything we store is in OUR bucket. A hotlink is a promise somebody else can withdraw.
  SELECT count(*) INTO v_offsite
    FROM essentials.politician_images i JOIN f_photo f ON f.pid = i.politician_id
   WHERE i.url NOT LIKE '%supabase.co/storage/v1/object/public/%';
  IF v_offsite <> 0 THEN RAISE EXCEPTION 'CC_0578: % off-site image URL(s)', v_offsite; END IF;

  -- The twelfth seat stays blank ON PURPOSE. Asserted so a later run reads it as a decision.
  SELECT count(*) INTO v_henke
    FROM essentials.politicians p
    LEFT JOIN essentials.politician_images i ON i.politician_id = p.id
   WHERE p.full_name = 'Dan Henke' AND p.photo_custom_url IS NULL AND i.id IS NULL;
  IF v_henke <> 1 THEN
    RAISE EXCEPTION 'CC_0578: expected Dan Henke to remain photo-less by decision (found %)', v_henke;
  END IF;

  -- ⚠ The third column. If a race row ever appears for these people it OUTRANKS both sides above,
  -- so record here that there is none today — the claim this migration is allowed to make.
  SELECT count(*) INTO v_race
    FROM essentials.race_candidates rc JOIN f_photo f ON f.pid = rc.politician_id;
  IF v_race <> 0 THEN
    RAISE EXCEPTION 'CC_0578: % race_candidates row(s) now exist for these people; rc.photo_url outranks both sides and must be set too', v_race;
  END IF;

  RAISE NOTICE 'CC_0578 OK: 11 Fishers headshots, both sides written and agreeing, 1 press_use (Mayor), 10 unknown, 0 shared files, 0 off-site, Henke blank by decision';
END $$;

COMMIT;
