-- CC_0580_noblesville_in_headshots.sql
-- Slot CC_0580, RESERVED from the allocator before the file was named.
--
-- Headshots for all twelve Noblesville officials created by CC_0579.
--
-- ── WHAT THIS OVERWRITES ───────────────────────────────────────────────────────────────────────
-- 🔴 NOTHING. All twelve were measured 2026-12-02 with photo_custom_url NULL and zero
-- politician_images rows; CC_0579 created them minutes earlier. The pre-flight re-asserts it.
--
-- ── 🔴🔴 NINE OF THESE ARE 3.00x UPSCALES, ACCEPTED BY OPERATOR DECISION ────────────────────────
-- Noblesville publishes its nine councillors' portraits at **200x300**. Reaching the house 600x750
-- is a 3.00x enlargement. That is recorded here rather than left for someone to discover:
--
--   Mike Davis · Todd Thurston · Aaron Smith · Mark Boice · David Johnson · Megan Wiles ·
--   Darren Peterson · Evan Elliott · Pete Schwartz   — all 200x300, all x3.00
--
-- **There is no larger file, and that was READ rather than assumed** — the rule that "no better
-- source exists" has twice been a byte count instead of a reading. Each councillor's "More
-- Information" link goes to a staff-directory page which serves the **same `documentID`**, and the
-- CivicPlus `ImageRepository` endpoint is known to ignore `&maxWidth`/`&width`/`&size`/`&w` and
-- return byte-identical output. 200x300 is what the body publishes, which is a finding about the
-- body, not a search failure.
--
-- The operator was shown the production renders at full size on a contact sheet, with the upscale
-- factor on every card and the nine separated from the three into their own section, and chose to
-- take them (2026-12-02). They are tight, single-subject, professionally lit frames from one shoot,
-- which is why 3.00x survives here when it usually would not.
-- ⚠ **This is a ceiling, not a precedent.** It sits beside the three soft upscales already on file
-- (Bowles 4.69x, Crockett 3.00x, Khater 2.53x). If Noblesville ever publishes larger originals,
-- these nine are the first rows to re-source.
--
-- 🟢 The Mayor (1430x1365), Clerk (1736x1733) and Judge (1736x2072) are comfortable DOWNSCALES
-- (x0.55, x0.43, x0.36) and need no such note.
--
-- ── LICENCE: `unknown` FOR ALL TWELVE, AND UNLIKE FISHERS THERE IS NO EXCEPTION ─────────────────
-- Noblesville publishes a dedicated Copyright Notices page (noblesville.in.gov/copyright):
-- **"All content (c) 2006-2026 Noblesville, IN and its representatives. All rights reserved."**
-- That is a positive reservation, not the silence case. Only FEDERAL US government work is public
-- domain; a city's is not. And unlike Fishers there is **no media or press page offering
-- photographs for download**, so not even the Mayor's portrait has a grant to read — the one row
-- that earned `press_use` next door has no counterpart here.
-- An `unknown` is findable by the query that looks for missing provenance; a guessed `press_use` is
-- not, and would tell the public they may reuse photographs nobody cleared.
--
-- ── IDENTITY ───────────────────────────────────────────────────────────────────────────────────
-- 🔴 Every filename here is a bare `documentID` number, which names nobody — the whole set is the
-- off-by-one class, not just one row. What binds each file to a person is the ALT TEXT, and it does
-- so on **two independent pages**: the Common Council roster renders e.g. `alt="Mike Davis"`, and
-- that councillor's staff-directory page renders `alt="Profile picture of Mike Davis"` over the same
-- `documentID`. Two pages, written at different times, agreeing on which number is whose.
-- ⚠ An alt naming the RIGHT person still proves nothing about the FILE, so all twelve were also
-- looked at as a montage with names underneath before the contact sheet was published. All twelve
-- are upright single-face frames at 0.91-0.96 confidence; no seals, no group shots, no mattes.
--
-- ⚠ The third photo column, essentials.race_candidates.photo_url, outranks both sides below on
-- ballot pages. All twelve carry ZERO race_candidates rows, so there is nothing to set; the
-- post-verify asserts that is still true.
--
-- Idempotent. Both sides written, and asserted to AGREE.

BEGIN;

CREATE TEMP TABLE n_photo(pid uuid, who text, url text, origin text, src_w int, src_h int) ON COMMIT DROP;
INSERT INTO n_photo VALUES
 ('f9bba552-5849-4006-9818-116350e496c4','Chris Jensen',
  'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/f9bba552-5849-4006-9818-116350e496c4-headshot.jpg',
  'https://www.noblesville.in.gov/27/Mayors-Office', 1430, 1365),
 ('bbba7ef6-281c-4f2e-a715-515d6764b301','Evelyn Lees',
  'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/bbba7ef6-281c-4f2e-a715-515d6764b301-headshot.jpg',
  'https://www.noblesville.in.gov/177/Clerk', 1736, 1733),
 ('87cc52f6-b256-4ed4-ad50-6da9a10e78cb','S. Matthew Cook',
  'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/87cc52f6-b256-4ed4-ad50-6da9a10e78cb-headshot.jpg',
  'https://www.noblesville.in.gov/161/City-Court', 1736, 2072),
 ('0a873dd2-41d1-41b8-9d59-f36f9db563f1','Mike Davis',
  'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/0a873dd2-41d1-41b8-9d59-f36f9db563f1-headshot.jpg',
  'https://www.noblesville.in.gov/185/Common-Council', 200, 300),
 ('cc4a91eb-550e-4fc0-bf3f-72b86fd869a9','Todd Thurston',
  'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/cc4a91eb-550e-4fc0-bf3f-72b86fd869a9-headshot.jpg',
  'https://www.noblesville.in.gov/185/Common-Council', 200, 300),
 ('8f417fb1-b436-4fd4-8479-1c6a417a53a9','Aaron Smith',
  'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/8f417fb1-b436-4fd4-8479-1c6a417a53a9-headshot.jpg',
  'https://www.noblesville.in.gov/185/Common-Council', 200, 300),
 ('04ba0897-2f02-418e-8ebd-a638cdb5538c','Mark Boice',
  'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/04ba0897-2f02-418e-8ebd-a638cdb5538c-headshot.jpg',
  'https://www.noblesville.in.gov/185/Common-Council', 200, 300),
 ('6c67bb10-2070-4334-9282-995a171a970f','David Johnson',
  'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/6c67bb10-2070-4334-9282-995a171a970f-headshot.jpg',
  'https://www.noblesville.in.gov/185/Common-Council', 200, 300),
 ('fb0efedb-fed7-48a0-b176-9437c8709cb6','Megan Wiles',
  'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/fb0efedb-fed7-48a0-b176-9437c8709cb6-headshot.jpg',
  'https://www.noblesville.in.gov/185/Common-Council', 200, 300),
 ('f65b17a2-4c39-43b9-8659-49113e389ab7','Darren Peterson',
  'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/f65b17a2-4c39-43b9-8659-49113e389ab7-headshot.jpg',
  'https://www.noblesville.in.gov/185/Common-Council', 200, 300),
 ('503f1f63-4e03-4aac-8b09-6eaf3f33a3e9','Evan Elliott',
  'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/503f1f63-4e03-4aac-8b09-6eaf3f33a3e9-headshot.jpg',
  'https://www.noblesville.in.gov/185/Common-Council', 200, 300),
 ('95a23e01-901a-4dc5-9d84-12e90d458e4c','Pete Schwartz',
  'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/95a23e01-901a-4dc5-9d84-12e90d458e4c-headshot.jpg',
  'https://www.noblesville.in.gov/185/Common-Council', 200, 300);

-- ─── Pre-flight ──────────────────────────────────────────────────────────────

DO $$
DECLARE v int;
BEGIN
  SELECT count(*) INTO v FROM n_photo;
  IF v <> 12 THEN RAISE EXCEPTION 'CC_0580 pre-flight: plan holds % rows, expected 12', v; END IF;

  -- Every id must be a Noblesville officeholder, and must carry the name the plan expects. The
  -- first alone would pass a swap between two of these people.
  SELECT count(*) INTO v
    FROM n_photo f
    JOIN essentials.politicians p ON p.id = f.pid AND p.full_name = f.who
    JOIN essentials.office_terms ot ON ot.politician_id = f.pid
    JOIN essentials.offices o       ON o.id = ot.office_id
    JOIN essentials.chambers c      ON c.id = o.chamber_id
    JOIN essentials.governments g   ON g.id = c.government_id
   WHERE g.name = 'City of Noblesville, Indiana, US';
  IF v <> 12 THEN
    RAISE EXCEPTION 'CC_0580 pre-flight: only % of 12 ids are Noblesville officeholders carrying the expected name', v;
  END IF;

  SELECT count(*) INTO v FROM n_photo f JOIN essentials.politicians p ON p.id = f.pid
   WHERE p.photo_custom_url IS NOT NULL AND p.photo_custom_url <> f.url;
  IF v <> 0 THEN
    RAISE EXCEPTION 'CC_0580 pre-flight: % of these people already carry a DIFFERENT photo_custom_url', v;
  END IF;
END $$;

-- ─── 1. The images[] side ────────────────────────────────────────────────────

INSERT INTO essentials.politician_images (politician_id, url, type, photo_license)
SELECT f.pid, f.url, 'default', 'unknown'
FROM n_photo f
WHERE NOT EXISTS (
  SELECT 1 FROM essentials.politician_images i
   WHERE i.politician_id = f.pid AND i.type = 'default');

-- ─── 2. The scalar side ──────────────────────────────────────────────────────

UPDATE essentials.politicians p
   SET photo_custom_url = f.url, photo_origin_url = f.origin
  FROM n_photo f
 WHERE p.id = f.pid;

-- ─── 3. Post-verify ──────────────────────────────────────────────────────────

DO $$
DECLARE
  v_img int; v_scalar int; v_mismatch int; v_wrongfile int; v_dupe_url int;
  v_lic int; v_offsite int; v_race int; v_upscale int;
BEGIN
  SELECT count(*) INTO v_img FROM essentials.politician_images i JOIN n_photo f ON f.pid = i.politician_id
   WHERE i.type = 'default' AND i.url = f.url;
  SELECT count(*) INTO v_scalar FROM essentials.politicians p JOIN n_photo f ON f.pid = p.id
   WHERE p.photo_custom_url = f.url AND p.photo_origin_url = f.origin;
  IF v_img <> 12 OR v_scalar <> 12 THEN
    RAISE EXCEPTION 'CC_0580: images %/12, scalars %/12 — both sides must be written', v_img, v_scalar;
  END IF;

  -- 🔴 The two sides must AGREE. Counting them separately cannot see a disagreement.
  SELECT count(*) INTO v_mismatch
    FROM essentials.politicians p
    JOIN essentials.politician_images i ON i.politician_id = p.id AND i.type = 'default'
    JOIN n_photo f ON f.pid = p.id
   WHERE p.photo_custom_url IS DISTINCT FROM i.url;
  IF v_mismatch <> 0 THEN
    RAISE EXCEPTION 'CC_0580: % row(s) where photo_custom_url and the images[] row disagree', v_mismatch;
  END IF;

  -- 🔴🔴 EACH FILE MUST BE THE PERSON'S OWN. A swap of two people's photographs leaves the counts
  -- at 12, both sides still agreeing, no URL shared and nothing off-site — and two officials wear
  -- each other's faces. The object key carries the politician's uuid, so it is checkable directly.
  -- This matters more here than next door: every source filename is a bare documentID that names
  -- nobody, so a mis-keyed row has no human-readable tell anywhere in the chain.
  SELECT count(*) INTO v_wrongfile
    FROM essentials.politician_images i JOIN n_photo f ON f.pid = i.politician_id
   WHERE i.type = 'default' AND i.url NOT LIKE '%/' || i.politician_id::text || '-headshot.jpg';
  IF v_wrongfile <> 0 THEN
    RAISE EXCEPTION 'CC_0580: % image row(s) store a file keyed to a DIFFERENT politician', v_wrongfile;
  END IF;
  SELECT count(*) INTO v_wrongfile
    FROM essentials.politicians p JOIN n_photo f ON f.pid = p.id
   WHERE p.photo_custom_url NOT LIKE '%/' || p.id::text || '-headshot.jpg';
  IF v_wrongfile <> 0 THEN
    RAISE EXCEPTION 'CC_0580: % photo_custom_url value(s) point at another politician''s file', v_wrongfile;
  END IF;

  SELECT count(*) INTO v_dupe_url FROM (
    SELECT i.url FROM essentials.politician_images i JOIN n_photo f ON f.pid = i.politician_id
     GROUP BY i.url HAVING count(*) > 1) s;
  IF v_dupe_url <> 0 THEN
    RAISE EXCEPTION 'CC_0580: % image URL(s) shared by more than one person', v_dupe_url;
  END IF;

  -- Licence: every one of the twelve is `unknown`, and that is the claim. A row that acquired
  -- press_use here would be a grant nobody read, because this city publishes no press offer.
  SELECT count(*) INTO v_lic
    FROM essentials.politician_images i JOIN n_photo f ON f.pid = i.politician_id
   WHERE i.type = 'default' AND i.photo_license = 'unknown';
  IF v_lic <> 12 THEN
    RAISE EXCEPTION 'CC_0580: %/12 rows carry licence unknown — Noblesville offers no press grant to read', v_lic;
  END IF;

  SELECT count(*) INTO v_offsite
    FROM essentials.politician_images i JOIN n_photo f ON f.pid = i.politician_id
   WHERE i.url NOT LIKE '%supabase.co/storage/v1/object/public/%';
  IF v_offsite <> 0 THEN RAISE EXCEPTION 'CC_0580: % off-site image URL(s)', v_offsite; END IF;

  SELECT count(*) INTO v_race FROM essentials.race_candidates rc JOIN n_photo f ON f.pid = rc.politician_id;
  IF v_race <> 0 THEN
    RAISE EXCEPTION 'CC_0580: % race_candidates row(s) now exist; rc.photo_url outranks both sides and must be set too', v_race;
  END IF;

  -- The accepted upscales are COUNTED, so the number cannot drift silently: exactly nine sources
  -- below 600x750, and they are the nine councillors.
  SELECT count(*) INTO v_upscale FROM n_photo WHERE src_w < 600 OR src_h < 750;
  IF v_upscale <> 9 THEN
    RAISE EXCEPTION 'CC_0580: % source(s) below 600x750, expected exactly the 9 accepted councillor upscales', v_upscale;
  END IF;

  RAISE NOTICE 'CC_0580 OK: 12 Noblesville headshots, both sides written and agreeing, 12 unknown licence, 9 accepted 3.00x upscales, 0 shared files, 0 off-site';
END $$;

COMMIT;
