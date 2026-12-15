-- 1957_la_photo_license_repair.sql
--
-- WHAT THIS FIXES
-- ---------------
-- Eight rows in essentials.politician_images whose photo_origin_url points at a
-- lacity.gov host carry a photo_license that claims a grant the City of Los Angeles
-- does not give:
--
--     cc_by-sa_4.0   x4   Blumenfield (cd3), Hernandez (cd1), Hutt (cd10),
--                         Soto-Martinez (cd13)
--     public_domain  x1   Karen Ruth Bass (mayor)
--     press_use      x3   Nazarian (cd2), Rodriguez (cd7), Lattimore (clerk)
--
-- MEASURED 2026-12-14. All eight hosts were fetched and every one publishes an
-- express reservation and NO reuse grant:
--
--     cd1, cd2, cd3, cd10, cd13, clerk, mayor
--         "© Copyright 2026 City of Los Angeles. All rights reserved."
--     cd7   (a vendor-built site, different template)
--         "© 2026 All rights reserved. Website By Counterintuity"
--
--     disclaimer.lacity.gov/disclaimer.htm was also fetched: it is a LIABILITY
--     disclaimer only. It grants nothing, and itself ends
--         "© Copyright City of Los Angeles. All rights reserved."
--
-- 🔴 WHY public_domain AND cc_by-sa_4.0 ARE BOTH WRONG
--     Only FEDERAL US government works are public domain (17 USC 105). Los Angeles
--     is a CITY. Its works are not federal works, so neither 17 USC 105 nor any
--     Creative Commons grant applies. Nobody at the City ever released these photos
--     under CC BY-SA, and Ballotpedia/Wikipedia-style defaults are how that value got
--     here in the first place.
--
-- 🔴 WHY press_use IS ALSO WRONG
--     press_use is for a source that OFFERS the photo for press use, or that
--     publishes NO restriction. All three press_use hosts publish a restriction.
--     Silence would have been arguable; an express reservation is not.
--
-- ⚖ WHAT THIS MIGRATION DOES INSTEAD
--     It does NOT invent a permissive licence, and it does NOT delete the photos.
--     It records, in photo_license, exactly what each source publishes — the same
--     convention already used for Curren D. Price Jr. (cd9) and Imelda Padilla
--     (cd6), whose strings were written this way deliberately. After this runs, all
--     ten lacity.gov rows describe their terms honestly and are findable by a query
--     that looks for unresolved provenance.
--
-- ⚠ NOT IDEMPOTENT. The P1 guards compare against the OLD values and will abort on
--   a second run. That is intentional.
--
-- 🔴 APPLY BY HAND. The `db migration` workflow is INERT (disabled_manually; GitHub
--   blocks pull_request_target on public repos; the write secrets do not exist).
--   Merging this file triggers nothing, and ev-accounts-api's build filter ignores
--   backend/migrations/**, so no Render deploy fires either.
--
-- @incumbency-decision: no-effect — this file does not touch essentials.office_terms
--   at all. It updates photo_license on eight essentials.politician_images rows and
--   writes nothing else, so no term, seat, holder or incumbency flag can move.
--
-- ROLLBACK
--     UPDATE essentials.politician_images SET photo_license = 'cc_by-sa_4.0'
--      WHERE id IN ('73b3a83b-84e0-4729-9267-e602b148747a',
--                   '80ad091e-ad56-486b-a1b8-263f614c7f0a',
--                   '11398568-3162-454c-b302-ead7a36fdf6f',
--                   '10f4d657-a9aa-4f92-ad24-507317354374');
--     UPDATE essentials.politician_images SET photo_license = 'press_use'
--      WHERE id IN ('bcdcdea6-4db6-4600-ac6f-8da3177fb73f',
--                   'ce85ef0c-e726-403d-b716-32af4c98b498',
--                   'bceb4893-34df-455d-b893-d1e5b9f733a8');
--     UPDATE essentials.politician_images SET photo_license = 'public_domain'
--      WHERE id = 'ee74a30d-268c-4833-b24f-94e9fbaf5360';

BEGIN;

DO $$
DECLARE
  -- image_id -> person, source host, old licence
  i_blumenfield  uuid := '73b3a83b-84e0-4729-9267-e602b148747a'; -- cd3   cc_by-sa_4.0
  i_hernandez    uuid := '80ad091e-ad56-486b-a1b8-263f614c7f0a'; -- cd1   cc_by-sa_4.0
  i_hutt         uuid := '11398568-3162-454c-b302-ead7a36fdf6f'; -- cd10  cc_by-sa_4.0
  i_sotomartinez uuid := '10f4d657-a9aa-4f92-ad24-507317354374'; -- cd13  cc_by-sa_4.0
  i_nazarian     uuid := 'bcdcdea6-4db6-4600-ac6f-8da3177fb73f'; -- cd2   press_use
  i_rodriguez    uuid := 'ce85ef0c-e726-403d-b716-32af4c98b498'; -- cd7   press_use
  i_lattimore    uuid := 'bceb4893-34df-455d-b893-d1e5b9f733a8'; -- clerk press_use
  i_bass         uuid := 'ee74a30d-268c-4833-b24f-94e9fbaf5360'; -- mayor public_domain

  -- the shared sentence, so every string below is identical apart from the body name
  tail text := 'The city publishes no photo-use policy; its only notice is '
            || '"© Copyright City of Los Angeles. All rights reserved." '
            || '(disclaimer.lacity.gov/disclaimer.htm).';
  n int;
BEGIN

  -- ---------- P1: pre-image, the eight rows and their OLD licences ----------
  SELECT count(*) INTO n
    FROM essentials.politician_images
   WHERE (id = i_blumenfield  AND photo_license = 'cc_by-sa_4.0')
      OR (id = i_hernandez    AND photo_license = 'cc_by-sa_4.0')
      OR (id = i_hutt         AND photo_license = 'cc_by-sa_4.0')
      OR (id = i_sotomartinez AND photo_license = 'cc_by-sa_4.0')
      OR (id = i_nazarian     AND photo_license = 'press_use')
      OR (id = i_rodriguez    AND photo_license = 'press_use')
      OR (id = i_lattimore    AND photo_license = 'press_use')
      OR (id = i_bass         AND photo_license = 'public_domain');
  IF n <> 8 THEN
    RAISE EXCEPTION 'P1 FAILED: expected 8 rows at their old licence, found %', n;
  END IF;

  -- ---------- P2: each image still belongs to the person we measured ----------
  SELECT count(*) INTO n
    FROM essentials.politician_images pi
    JOIN essentials.politicians p ON p.id = pi.politician_id
   WHERE (pi.id = i_blumenfield  AND p.full_name = 'Bob Blumenfield')
      OR (pi.id = i_hernandez    AND p.full_name = 'Eunisses Hernandez')
      OR (pi.id = i_hutt         AND p.full_name = 'Heather Hutt')
      OR (pi.id = i_sotomartinez AND p.full_name = 'Hugo Soto-Martinez')
      OR (pi.id = i_nazarian     AND p.full_name = 'Adrin Nazarian')
      OR (pi.id = i_rodriguez    AND p.full_name = 'Monica Rodriguez')
      OR (pi.id = i_lattimore    AND p.full_name = 'Patrice Lattimore')
      OR (pi.id = i_bass         AND p.full_name = 'Karen Ruth Bass');
  IF n <> 8 THEN
    RAISE EXCEPTION 'P2 FAILED: expected 8 person pairings, found %', n;
  END IF;

  -- ---------- P3: every one of the eight still points at the host we fetched ----
  SELECT count(*) INTO n
    FROM essentials.politician_images pi
    JOIN essentials.politicians p ON p.id = pi.politician_id
   WHERE pi.id IN (i_blumenfield, i_hernandez, i_hutt, i_sotomartinez,
                   i_nazarian, i_rodriguez, i_lattimore, i_bass)
     AND p.photo_origin_url ILIKE '%lacity.gov%';
  IF n <> 8 THEN
    RAISE EXCEPTION 'P3 FAILED: expected 8 lacity.gov origins, found %', n;
  END IF;

  -- ---------- the writes ----------
  UPDATE essentials.politician_images SET photo_license =
    'City of Los Angeles Council District 1 official portrait (cd1.lacity.gov). ' || tail
   WHERE id = i_hernandez;

  UPDATE essentials.politician_images SET photo_license =
    'City of Los Angeles Council District 2 official portrait (cd2.lacity.gov). ' || tail
   WHERE id = i_nazarian;

  UPDATE essentials.politician_images SET photo_license =
    'City of Los Angeles Council District 3 official portrait (cd3.lacity.gov). ' || tail
   WHERE id = i_blumenfield;

  -- cd7 is a vendor-built site carrying a DIFFERENT notice. Record what it says,
  -- not what the other seven say.
  UPDATE essentials.politician_images SET photo_license =
    'City of Los Angeles Council District 7 official portrait (cd7.lacity.gov). '
    || 'The city publishes no photo-use policy; that site''s only notice is '
    || '"© 2026 All rights reserved." The citywide notice is at '
    || 'disclaimer.lacity.gov/disclaimer.htm.'
   WHERE id = i_rodriguez;

  UPDATE essentials.politician_images SET photo_license =
    'City of Los Angeles Council District 10 official portrait (cd10.lacity.gov). ' || tail
   WHERE id = i_hutt;

  UPDATE essentials.politician_images SET photo_license =
    'City of Los Angeles Council District 13 official portrait (cd13.lacity.gov). ' || tail
   WHERE id = i_sotomartinez;

  UPDATE essentials.politician_images SET photo_license =
    'City of Los Angeles Office of the City Clerk official portrait (clerk.lacity.gov). ' || tail
   WHERE id = i_lattimore;

  -- Bass no longer holds this office (Nithya Raman became Mayor 2026-12-14). The
  -- string describes WHERE THE PHOTO CAME FROM, which does not change when the
  -- officeholder does.
  UPDATE essentials.politician_images SET photo_license =
    'City of Los Angeles Office of the Mayor official portrait (mayor.lacity.gov). ' || tail
   WHERE id = i_bass;

  -- ---------- P4: post-image, no lacity row still claims a grant ----------
  SELECT count(*) INTO n
    FROM essentials.politician_images pi
    JOIN essentials.politicians p ON p.id = pi.politician_id
   WHERE p.photo_origin_url ILIKE '%lacity.gov%'
     AND pi.photo_license IN ('cc_by-sa_4.0', 'public_domain', 'press_use',
                              'cc_by-sa', 'cc_by-sa_2.0', 'cc_by-sa_3.0',
                              'cc0', 'us_government_work');
  IF n <> 0 THEN
    RAISE EXCEPTION 'P4 FAILED: % lacity.gov rows still claim a grant', n;
  END IF;

  -- ---------- P5: all eight now carry a recorded reservation ----------
  SELECT count(*) INTO n
    FROM essentials.politician_images
   WHERE id IN (i_blumenfield, i_hernandez, i_hutt, i_sotomartinez,
                i_nazarian, i_rodriguez, i_lattimore, i_bass)
     AND photo_license LIKE 'City of Los Angeles %'
     AND photo_license LIKE '%All rights reserved.%'
     AND photo_license LIKE '%disclaimer.lacity.gov/disclaimer.htm%';
  IF n <> 8 THEN
    RAISE EXCEPTION 'P5 FAILED: expected 8 repaired rows, found %', n;
  END IF;

  -- ---------- P6: the two rows that were ALREADY correct were not touched ------
  SELECT count(*) INTO n
    FROM essentials.politician_images pi
    JOIN essentials.politicians p ON p.id = pi.politician_id
   WHERE p.full_name IN ('Curren D. Price Jr.', 'Imelda Padilla')
     AND length(pi.photo_license) = 229;
  IF n <> 2 THEN
    RAISE EXCEPTION 'P6 FAILED: the 2 pre-existing correct rows changed, found %', n;
  END IF;

END $$;

COMMIT;
