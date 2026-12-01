-- ═══════════════════════════════════════════════════════════════════════════════════════════════
-- CC_0570 — St. Joseph County, Indiana: the three Board of Commissioners portraits.
--
--   Carl H. Baxmeyer      (Commissioner, District 1)  7abe9831-4c85-5b52-a987-4a16edb02a96
--   Rafael Morton         (Commissioner, District 2)  24edd474-e1df-5114-b8e9-209ef48e7a61
--   Anthony "Tony" Hazen  (Commissioner, District 3)  cb621d40-7b01-526f-8e9f-3d0401865f00
--
-- First slice of the Indiana headshot push (MadVoters priority, operator 2026-12-01).
--
-- ── 3 OF 30, AND THAT IS THE CEILING, NOT WHERE I STOPPED ─────────────────────────────────────
-- St. Joseph County has 30 officeholders with no headshot. Its own site publishes a portrait for
-- the three Commissioners and NOBODY ELSE: the County Council page does not even list its members
-- by name, and the Assessor, Auditor, Treasurer, Recorder, Clerk, Coroner, Surveyor and
-- Prosecuting Attorney pages carry only site chrome (social icons, a banner, the logo). Checked
-- both as static HTML and as a rendered page, because a JS-heavy CivicPlus site can hide content
-- from curl — both readings agree.
-- ⚠ WHAT A BODY PUBLISHES IS A FINDING, NOT A SEARCH FAILURE. The other 27 are recorded as
-- unavailable in backend/data/in-st-joseph-headshots/RESULTS.md rather than hunted for on
-- campaign sites or social media, which the licence rules exclude.
--
-- 🔴 AND THE TARGETING THAT PICKED THIS COUNTY WAS BACKWARDS — recorded so the next session does
-- not repeat it. The county was chosen for having the LARGEST headshot gap among big Indiana
-- counties (30 of 30 missing). But gap size largely measures A COUNTY'S PUBLISHING HABITS, not our
-- coverage debt: CC_0548 and CC_0552 already harvested every county that publishes portraits, so
-- the counties still at 100% are disproportionately the ones that publish none. Monroe County sits
-- at 1 of 27 missing because Monroe publishes; Hamilton County's council page offers only a GROUP
-- PHOTO (614x204), which is not a headshot. ▶ Rank counties by what their site publishes, not by
-- the size of the hole.
--
-- ── SOURCE ────────────────────────────────────────────────────────────────────────────────────
-- https://www.sjcindiana.gov/402/Board-of-Commissioners — the county's own Board of Commissioners
-- page, reached from the site's Government section (not a guessed URL; sjcindiana.gov is the host
-- CC_0540 cited when it seeded this county's roster).
--
-- Each portrait was matched to a person by the NAME IN ITS OWN alt TEXT, never by position on the
-- page: "Carl Baxmeyer2", "Photo - Rafael Morton", "Tony Hazen_400". That matters — a positional
-- filename (D1.jpg, 1.png, a bare UUID) is the off-by-one class, and none of these is positional.
-- All three were looked at on a contact sheet before import: three distinct men, faces present,
-- no seals, badges, buildings or group shots.
--
--   person            documentId   original    4:5 crop     scale to 600x750
--   Baxmeyer          57000        333x373     298x373      x2.01  (enlarged — visibly soft)
--   Morton            66188        889x1207    889x1111     x0.67  (reduced)
--   Hazen             60996        400x490     392x490      x1.53  (enlarged)
--
-- ⚠ Morton's 4:5 window sits close to his hairline; reviewed and accepted, flagged here so a later
-- re-crop knows it was a decision and not an oversight.
-- Processing: Pillow, RGB, centred 4:5 window, single Lanczos resize to 600x750, JPEG q90.
-- Uploaded as NEW objects (x-upsert false) to politician_photos/<politician id>-headshot.jpg, then
-- each PUBLIC copy was re-downloaded and sha256-compared with the local file — all three identical.
-- A negative control (a non-existent object name) correctly failed, so the comparison can detect a
-- miss. Hashes and sizes: backend/data/in-st-joseph-headshots/uploaded.json.
--
-- ── LICENCE: `unknown`, AND THAT IS A READING, NOT A SHRUG ────────────────────────────────────
-- 🔴 St. Joseph County publishes NO reuse policy. Its page titled "Privacy Policy" is a SOCIAL
-- MEDIA policy; clause 4.3 ("The County shall have full permission or rights to any content posted
-- by the County, including photographs and videos") asserts the COUNTY'S OWN rights over what it
-- posts and grants nothing to anyone else. Silence is not a grant.
-- 🔴 AN INDIANA COUNTY IS NOT A FEDERAL BODY, so 17 U.S.C. § 105 does not apply and
-- `us_government_work` would be WRONG — that is the exact error CC_0569 removed from 82 Nevada
-- rows hours ago, and this file must not reintroduce it one state over.
--
-- ⚠ DELIBERATE DIVERGENCE FROM CC_0548, THE INDIANA PRECEDENT. That migration wrote a PARAGRAPH of
-- provenance into `photo_license`. Measured on prod today, Indiana's licence column holds 375 NULL,
-- 282 prose values, 124 "OFFICIAL chamber (iga.in.gov) (iga)", and source labels such as "Allen
-- directory", "FW council" and "Lake commissioners" — source names sitting in a licence field, so
-- no query can ask what we are allowed to do with an image. This file writes the fixed vocabulary
-- value `unknown` (CC_0328 spelling) and puts the provenance where it belongs: `photo_origin_url`
-- on the person, plus this header and RESULTS.md. The wider Indiana licence-column mess is NOT
-- fixed here; it is a larger, messier cousin of the Nevada defect and is flagged in RESULTS.md.
--
-- ── OVERWRITTEN VALUES: NONE ──────────────────────────────────────────────────────────────────
-- All three people have NO politician_images row and NULL in both photo columns; P2 and P3 refuse
-- otherwise rather than destroying a citation.
--
-- 🔴 BOTH PLACES OR IT DOES NOT RENDER: the grid reads `images[]` (politician_images) and the
-- backend reads the scalar `politicians.photo_custom_url`. Writing one and not the other is the
-- documented way to ship a photo nobody sees. A2 asserts the two agree.
--
-- Writes 3 rows to essentials.politician_images and 2 columns on 3 essentials.politicians rows.
-- No office_terms write, so the incumbency guard does not apply.
-- ═══════════════════════════════════════════════════════════════════════════════════════════════

BEGIN;

CREATE TEMP TABLE cc0570_people ON COMMIT DROP AS
SELECT * FROM (VALUES
  ('7abe9831-4c85-5b52-a987-4a16edb02a96'::uuid, 'Carl H. Baxmeyer',     'Commission - District 1'),
  ('24edd474-e1df-5114-b8e9-209ef48e7a61'::uuid, 'Rafael Morton',        'Commission - District 2'),
  ('cb621d40-7b01-526f-8e9f-3d0401865f00'::uuid, 'Anthony "Tony" Hazen', 'Commission - District 3')
) AS t(pid, expected_name, expected_office);

CREATE TEMP TABLE cc0570_img_before ON COMMIT DROP AS
SELECT count(*) AS n FROM essentials.politician_images;

-- ── PRE-FLIGHT ────────────────────────────────────────────────────────────────────────────────
DO $pre$
DECLARE
  r       record;
  v_name  text;
  v_n     int;
BEGIN
  -- P1 — each pinned id must name the person we reviewed. A mistyped id that happens to exist
  --      would otherwise put a stranger's face on a real officeholder.
  FOR r IN SELECT * FROM cc0570_people LOOP
    SELECT p.full_name INTO v_name FROM essentials.politicians p WHERE p.id = r.pid;
    IF v_name IS DISTINCT FROM r.expected_name THEN
      RAISE EXCEPTION 'P1: politician % is "%", expected "%"', r.pid, coalesce(v_name,'<missing>'), r.expected_name;
    END IF;
  END LOOP;

  -- P2 — 🔴 NEVER OVERWRITE AN EXISTING IMAGE ROW.
  SELECT count(*) INTO v_n
    FROM essentials.politician_images pi JOIN cc0570_people t ON t.pid = pi.politician_id;
  IF v_n <> 0 THEN
    RAISE EXCEPTION 'P2: % of the 3 people already hold a politician_images row — read them before re-running', v_n;
  END IF;

  -- P3 — and neither photo column may already be set.
  SELECT count(*) INTO v_n
    FROM essentials.politicians p JOIN cc0570_people t ON t.pid = p.id
   WHERE p.photo_custom_url IS NOT NULL OR p.photo_origin_url IS NOT NULL;
  IF v_n <> 0 THEN
    RAISE EXCEPTION 'P3: % of the 3 people already carry a photo column value', v_n;
  END IF;

  -- P4 — the discriminating field: all three must actually be St. Joseph County commissioners.
  --      This is what stops a name-alike in another county being given a South Bend face.
  FOR r IN SELECT * FROM cc0570_people LOOP
    SELECT count(*) INTO v_n
      FROM essentials.office_terms ot
      JOIN essentials.offices o  ON o.id = ot.office_id
      JOIN essentials.chambers c ON c.id = o.chamber_id
      JOIN essentials.governments g ON g.id = c.government_id
     WHERE ot.politician_id = r.pid
       AND g.name = 'St. Joseph County, Indiana, US'
       AND o.title = r.expected_office;
    IF v_n = 0 THEN
      RAISE EXCEPTION 'P4: % (%) holds no "%" term in St. Joseph County, Indiana', r.expected_name, r.pid, r.expected_office;
    END IF;
  END LOOP;

  RAISE NOTICE 'CC_0570 pre-flight OK — 3 pinned people named and seated as St. Joseph County commissioners, no existing images, both photo columns blank';
END
$pre$;

-- ── W1 — the image row the grid reads ─────────────────────────────────────────────────────────
INSERT INTO essentials.politician_images (politician_id, url, type, photo_license)
SELECT t.pid,
       'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/'
         || t.pid || '-headshot.jpg',
       'default',
       'unknown'
  FROM cc0570_people t;

-- ── W2 — the scalar the backend reads, and the source page ────────────────────────────────────
UPDATE essentials.politicians p
   SET photo_custom_url = 'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/'
                            || t.pid || '-headshot.jpg',
       photo_origin_url = 'https://www.sjcindiana.gov/402/Board-of-Commissioners'
  FROM cc0570_people t
 WHERE p.id = t.pid;

-- ── POST-VERIFY ───────────────────────────────────────────────────────────────────────────────
DO $post$
DECLARE
  v_n      int;
  v_before int;
  v_after  int;
BEGIN
  -- A1 — three image rows, all type 'default', all licence 'unknown'.
  SELECT count(*) INTO v_n
    FROM essentials.politician_images pi JOIN cc0570_people t ON t.pid = pi.politician_id
   WHERE pi.type = 'default' AND pi.photo_license = 'unknown';
  IF v_n <> 3 THEN
    RAISE EXCEPTION 'A1: % of 3 image rows are type=default with licence unknown', v_n;
  END IF;

  -- A2 — 🔴 BOTH PLACES AGREE. A photo written to one and not the other is a photo nobody sees.
  SELECT count(*) INTO v_n
    FROM essentials.politicians p
    JOIN cc0570_people t ON t.pid = p.id
    JOIN essentials.politician_images pi ON pi.politician_id = p.id AND pi.type = 'default'
   WHERE p.photo_custom_url = pi.url;
  IF v_n <> 3 THEN
    RAISE EXCEPTION 'A2: % of 3 people have photo_custom_url equal to their default image row url', v_n;
  END IF;

  -- A3 — the source page is recorded, so the licence can be re-judged later.
  SELECT count(*) INTO v_n
    FROM essentials.politicians p JOIN cc0570_people t ON t.pid = p.id
   WHERE p.photo_origin_url = 'https://www.sjcindiana.gov/402/Board-of-Commissioners';
  IF v_n <> 3 THEN
    RAISE EXCEPTION 'A3: % of 3 people carry the source page in photo_origin_url', v_n;
  END IF;

  -- A4 — blast radius: exactly three image rows were created in the whole table.
  SELECT n INTO v_before FROM cc0570_img_before;
  SELECT count(*) INTO v_after FROM essentials.politician_images;
  IF v_after - v_before <> 3 THEN
    RAISE EXCEPTION 'A4: politician_images grew by % (% -> %), expected exactly 3', v_after - v_before, v_before, v_after;
  END IF;

  RAISE NOTICE 'CC_0570 OK — 3 St. Joseph County commissioner portraits imported (Baxmeyer, Morton, Hazen); image row and photo_custom_url agree on all three; licence unknown with the source page recorded; politician_images % -> %',
    v_before, v_after;
END
$post$;

COMMIT;
