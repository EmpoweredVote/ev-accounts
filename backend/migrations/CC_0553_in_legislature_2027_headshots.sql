-- CC_0553 — 28 headshots for Indiana General Assembly members who had none. Indiana legislature deep seed.
--
-- WHO. On 2026-11-28, 31 of the 150 sitting Indiana legislators had no photograph on any of the three
-- surfaces a photo can live on (politicians.photo_custom_url, a politician_images row, a URL-shaped
-- photo_origin_url). Almost all are the members who took office on 2026-11-04 (CA_0374, CA_0396).
-- 28 are imported here. 3 are left blank — see BLANKS below.
--
-- ROSTER FIRST. Before any portrait was fetched, the General Assembly's own 2027 member list
-- (iga.in.gov/api/getLegislators?session_lpid=session_2027, read 2026-11-28, 150 rows, one per seat)
-- was compared with our 150 seat holders on (chamber, district): 150 of 150 present, 0 missing,
-- 1 name difference that is a form of the same name (House 62 "Amy Oliver" / "Amy Huffman Oliver").
-- So every portrait below is bound to the person the legislature says holds the seat today.
-- Record: data/seed-in-legislature-2026/headshots-2027/roster-check.json.
--
-- SOURCES.
--   25  the legislature's own 2027 portrait, iga.in.gov/images/legislators/125/2027/{house|senate}/<lpid>.jpg,
--       bound to the member's lpid from that roster. Fetched with a browser User-Agent and Referer (a bare
--       client gets HTTP 200 and a 691-byte HTML shell); decided by magic number, never by status or
--       extension (5 are PNG behind a .jpg URL). A PAIRED control ran before and after the sweep: a real
--       member (Aylesworth, not under test) decoded 90,383 B both times; a bogus lpid returned the 691 B
--       shell both times.
--    3  the Indiana House Republican caucus member list, indianahouserepublicans.com/members, where each
--       file sits in <img class="member-thumb" alt="<member name>"> above that member's name: Paula Davis,
--       Wes Bennett (file "Bennet_Caucus_Photo.png"), Scott Fluhr. 500x500 natives, shipped 400x500 —
--       below our 600x750 floor, at native size, NEVER upscaled (the CC_0442 disposition).
--
-- 🔴 THE DOME. For 6 of the 31, iga.in.gov answers the portrait URL with its placeholder — the statehouse
-- dome on marble, 403,152 B PNG served as image/jpeg, sha256 cc1c59ec… (pinned in CC_0442). It decodes and
-- is portrait-shaped; it was matched by identity and refused. No two of the 28 shipped files share bytes.
--
-- BLANKS (3). Kellie Streeter (House 45), Randy Retter (House 56), John Reed (House 58). iga.in.gov
-- serves them the dome. Their caucus member pages carry no member portrait — only Organization Day event
-- photographs: Retter's and Reed's are crowd shots of the chamber in which the member cannot be told from
-- the people around them; Streeter's is a single person with a hand on her heart, but nothing on the
-- page says who is pictured. A blank beats a guess. Re-check iga.in.gov after the session opens.
--
-- LOOKED AT BY EYE. Every raw file and every crop was viewed on a contact sheet (sheet-raw.jpg,
-- sheet-out.jpg in the data folder): one person each, a face, colour, not a seal, not the dome. Crops are
-- 4:5 head-and-shoulders, 600x750 JPEG q90, alpha flattened onto white, never enlarged.
--
-- SOURCE AND LICENCE: `unknown` for all 28. iga.in.gov publishes no licence language; Indiana is a state,
-- so its work is not public domain (17 USC §105 covers federal work only). indianahouserepublicans.com
-- asserts "All Rights Reserved" and grants nothing. Same disposition as CC_0383 and CC_0438–CC_0442.
-- photo_origin_url records the page each was read from.
--
-- STORAGE. All 28 objects (politician_photos/<politician_id>-headshot.jpg) were measured ABSENT before
-- upload (positive control: Ellington's CC_0442 object answered 200 on the same sweep), uploaded with
-- x-upsert false, and re-downloaded from the PUBLIC URL below: 28 of 28 byte-identical (uploaded.json).
--
-- 🔴 PRIOR VALUES. Measured on production 2026-11-28 for all 28: photo_custom_url NULL, photo_origin_url
-- NULL, photo_restriction_code NULL, 0 politician_images rows, 0 race_candidates rows. Nothing is
-- overwritten; every write is guarded so a re-run is a no-op.
--
-- EVERY ROW WRITES BOTH SIDES: photo_custom_url (the backend read paths) and one politician_images
-- type='default' row (the browse grid). Writing one without the other blanks a surface (CC_0195/CC_0196).
--
-- ROSTER (seat, name, native -> shipped, source):
--   HD-4   Ryan Kominakis       1015x1269  -> 535x669  iga.in.gov 2027 portrait
--   HD-5   Alex Wait            1875x2344  -> 600x750  iga.in.gov 2027 portrait
--   HD-19  Nicholas Neal        3200x4000  -> 600x750  iga.in.gov 2027 portrait
--   HD-24  Racheal Bleicher     2048x2560  -> 600x750  iga.in.gov 2027 portrait
--   HD-25  Tiffany Stoner       2849x3561  -> 600x750  iga.in.gov 2027 portrait
--   HD-30  Paula Davis          500x500    -> 400x500  House Republican caucus member list
--   HD-34  Sara Gullion         2864x3580  -> 600x750  iga.in.gov 2027 portrait
--   HD-36  Kim Townsend         3200x4000  -> 600x750  iga.in.gov 2027 portrait
--   HD-37  Lauren Cole          3082x3853  -> 600x750  iga.in.gov 2027 portrait
--   HD-39  Lindsay Gramlich     1334x1668  -> 600x750  iga.in.gov 2027 portrait
--   HD-40  William Colteryahn   3200x4000  -> 600x750  iga.in.gov 2027 portrait
--   HD-57  Wesley Bennett       500x500    -> 400x500  House Republican caucus member list
--   HD-70  Scott Fluhr          500x500    -> 400x500  House Republican caucus member list
--   HD-72  Michele Henry        2048x2560  -> 600x750  iga.in.gov 2027 portrait
--   HD-84  Misti Meehan         819x1024   -> 600x750  iga.in.gov 2027 portrait
--   HD-88  Stephanie Yocum      1536x1920  -> 600x750  iga.in.gov 2027 portrait
--   HD-90  David Boyd           2048x2560  -> 600x750  iga.in.gov 2027 portrait
--   HD-91  Jarren Hurt          3200x4000  -> 600x750  iga.in.gov 2027 portrait
--   HD-93  Eva Rosberg          4000x4000  -> 600x750  iga.in.gov 2027 portrait
--   SD-1   Scott Houldieson     1800x2700  -> 600x750  iga.in.gov 2027 portrait
--   SD-6   Jay Starkey          4672x7008  -> 600x750  iga.in.gov 2027 portrait
--   SD-11  Gabrianna Gratzol    1800x2700  -> 600x750  iga.in.gov 2027 portrait
--   SD-15  Julie McGill         1800x2700  -> 600x750  iga.in.gov 2027 portrait
--   SD-17  Chris Parker         4672x7008  -> 600x750  iga.in.gov 2027 portrait
--   SD-19  Blake Fiechter       4672x7008  -> 600x750  iga.in.gov 2027 portrait
--   SD-21  Tracey Powell        1280x1920  -> 600x750  iga.in.gov 2027 portrait
--   SD-22  Natasha Baker        1800x2700  -> 600x750  iga.in.gov 2027 portrait
--   SD-29  Kristina Moorhead    3825x5738  -> 600x750  iga.in.gov 2027 portrait
--
-- Generated from data/seed-in-legislature-2026/headshots-2027/ (sweep.mjs -> crop.mjs -> upload.mjs).
-- STATUS: APPLIED to prod 2026-11-28. Dry run OK (31 -> 3 faceless); tamper controls: dropping the origin write fired gate 2,
--   binding one portrait to the wrong (still faceless) member fired gate 6. 🔴 APPLIED: do not regenerate this file.
-- Apply with: node scripts/apply-migration-file.mjs migrations/CC_0553_in_legislature_2027_headshots.sql

BEGIN;

CREATE TEMP TABLE cc_0553_imported (politician_id uuid, name text, seat text, url text, origin text, photo_license text) ON COMMIT DROP;
INSERT INTO cc_0553_imported (politician_id, name, seat, url, origin, photo_license) VALUES
  ('c4e35129-c551-40d6-909c-5d548b8d1f4a'::uuid, 'Ryan Kominakis', 'HD-4',
   'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/c4e35129-c551-40d6-909c-5d548b8d1f4a-headshot.jpg',
   'https://iga.in.gov/legislative/2027/legislators/legislator_ryan_kominakis_1', 'unknown'),
  ('3a09b188-5e74-4661-9be1-f58865808bd0'::uuid, 'Alex Wait', 'HD-5',
   'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/3a09b188-5e74-4661-9be1-f58865808bd0-headshot.jpg',
   'https://iga.in.gov/legislative/2027/legislators/legislator_alex_wait_1', 'unknown'),
  ('347c367c-ec8c-44c5-8b92-85ac13c8986a'::uuid, 'Nicholas Neal', 'HD-19',
   'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/347c367c-ec8c-44c5-8b92-85ac13c8986a-headshot.jpg',
   'https://iga.in.gov/legislative/2027/legislators/legislator_nick_neal_1', 'unknown'),
  ('228786e5-8dd0-4be4-ae94-5ebdf286e198'::uuid, 'Racheal Bleicher', 'HD-24',
   'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/228786e5-8dd0-4be4-ae94-5ebdf286e198-headshot.jpg',
   'https://iga.in.gov/legislative/2027/legislators/legislator_racheal_bleicher_1', 'unknown'),
  ('ebd339e5-0b0a-4b54-9f32-fd2954098566'::uuid, 'Tiffany Stoner', 'HD-25',
   'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/ebd339e5-0b0a-4b54-9f32-fd2954098566-headshot.jpg',
   'https://iga.in.gov/legislative/2027/legislators/legislator_tiffany_stoner_1', 'unknown'),
  ('c2ea11d6-b6a8-45b4-8dcb-b9d80e955123'::uuid, 'Paula Davis', 'HD-30',
   'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/c2ea11d6-b6a8-45b4-8dcb-b9d80e955123-headshot.jpg',
   'https://www.indianahouserepublicans.com/members', 'unknown'),
  ('b94e17e0-a60f-4b1b-b17b-c154bd464433'::uuid, 'Sara Gullion', 'HD-34',
   'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/b94e17e0-a60f-4b1b-b17b-c154bd464433-headshot.jpg',
   'https://iga.in.gov/legislative/2027/legislators/legislator_sara_gullion_1', 'unknown'),
  ('7de22de9-fedc-46c9-9072-676f5cad4e3b'::uuid, 'Kim Townsend', 'HD-36',
   'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/7de22de9-fedc-46c9-9072-676f5cad4e3b-headshot.jpg',
   'https://iga.in.gov/legislative/2027/legislators/legislator_kim_townsend_1', 'unknown'),
  ('5335b14a-2eaf-4878-b41b-bc0a009df104'::uuid, 'Lauren Cole', 'HD-37',
   'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/5335b14a-2eaf-4878-b41b-bc0a009df104-headshot.jpg',
   'https://iga.in.gov/legislative/2027/legislators/legislator_lauren_cole_1', 'unknown'),
  ('9ad1db62-bd80-4aa1-a59c-63be14917321'::uuid, 'Lindsay Gramlich', 'HD-39',
   'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/9ad1db62-bd80-4aa1-a59c-63be14917321-headshot.jpg',
   'https://iga.in.gov/legislative/2027/legislators/legislator_lindsay_gramlich_1', 'unknown'),
  ('15a1a3f8-10e5-4c08-93be-af38f7a71e00'::uuid, 'William Colteryahn', 'HD-40',
   'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/15a1a3f8-10e5-4c08-93be-af38f7a71e00-headshot.jpg',
   'https://iga.in.gov/legislative/2027/legislators/legislator_william_colteryahn_1', 'unknown'),
  ('f3c7b671-a50a-4d3a-9e60-7a169a2aeb21'::uuid, 'Wesley Bennett', 'HD-57',
   'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/f3c7b671-a50a-4d3a-9e60-7a169a2aeb21-headshot.jpg',
   'https://www.indianahouserepublicans.com/members', 'unknown'),
  ('bb0378b2-71eb-4c6a-ae19-d58164dd29ec'::uuid, 'Scott Fluhr', 'HD-70',
   'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/bb0378b2-71eb-4c6a-ae19-d58164dd29ec-headshot.jpg',
   'https://www.indianahouserepublicans.com/members', 'unknown'),
  ('05c0fc4a-bbfd-4a9f-a8ae-94032596908f'::uuid, 'Michele Henry', 'HD-72',
   'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/05c0fc4a-bbfd-4a9f-a8ae-94032596908f-headshot.jpg',
   'https://iga.in.gov/legislative/2027/legislators/legislator_michele_henry_1', 'unknown'),
  ('93d73d6a-d22b-4fa2-9dd5-a39f023bfd17'::uuid, 'Misti Meehan', 'HD-84',
   'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/93d73d6a-d22b-4fa2-9dd5-a39f023bfd17-headshot.jpg',
   'https://iga.in.gov/legislative/2027/legislators/legislator_misti_meehan_1', 'unknown'),
  ('2938f29e-8356-4280-baf6-e2b5e4f2540f'::uuid, 'Stephanie Yocum', 'HD-88',
   'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/2938f29e-8356-4280-baf6-e2b5e4f2540f-headshot.jpg',
   'https://iga.in.gov/legislative/2027/legislators/legislator_stephanie_yocum_1', 'unknown'),
  ('c430ec9f-d354-4807-9d5d-459a7b8a3134'::uuid, 'David Boyd', 'HD-90',
   'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/c430ec9f-d354-4807-9d5d-459a7b8a3134-headshot.jpg',
   'https://iga.in.gov/legislative/2027/legislators/legislator_david_boyd_1', 'unknown'),
  ('aacec14d-d38e-4a4e-9da9-0597e4771d0b'::uuid, 'Jarren Hurt', 'HD-91',
   'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/aacec14d-d38e-4a4e-9da9-0597e4771d0b-headshot.jpg',
   'https://iga.in.gov/legislative/2027/legislators/legislator_jarren_hurt_1', 'unknown'),
  ('c496c1ad-5e14-4228-8c95-b097ec0cdda5'::uuid, 'Eva Rosberg', 'HD-93',
   'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/c496c1ad-5e14-4228-8c95-b097ec0cdda5-headshot.jpg',
   'https://iga.in.gov/legislative/2027/legislators/legislator_eva_rosberg_1', 'unknown'),
  ('fb9b5604-3963-49de-bed7-3150903c146a'::uuid, 'Scott Houldieson', 'SD-1',
   'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/fb9b5604-3963-49de-bed7-3150903c146a-headshot.jpg',
   'https://iga.in.gov/legislative/2027/legislators/legislator_scott_houldieson_1', 'unknown'),
  ('a5a56f50-3d69-4aa2-9cd7-28dd92c1a50f'::uuid, 'Jay Starkey', 'SD-6',
   'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/a5a56f50-3d69-4aa2-9cd7-28dd92c1a50f-headshot.jpg',
   'https://iga.in.gov/legislative/2027/legislators/legislator_jay_starkey_1', 'unknown'),
  ('9deb156e-8038-4dff-bae4-d3e4ff371681'::uuid, 'Gabrianna Gratzol', 'SD-11',
   'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/9deb156e-8038-4dff-bae4-d3e4ff371681-headshot.jpg',
   'https://iga.in.gov/legislative/2027/legislators/legislator_gabrianna_gratzol_1', 'unknown'),
  ('f0fbc9f4-7db6-4afe-8dd4-f0daf711b1e0'::uuid, 'Julie McGill', 'SD-15',
   'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/f0fbc9f4-7db6-4afe-8dd4-f0daf711b1e0-headshot.jpg',
   'https://iga.in.gov/legislative/2027/legislators/legislator_julie_mcgill_1', 'unknown'),
  ('46069704-81a5-4f36-b4e5-9cb2441f7c5a'::uuid, 'Chris Parker', 'SD-17',
   'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/46069704-81a5-4f36-b4e5-9cb2441f7c5a-headshot.jpg',
   'https://iga.in.gov/legislative/2027/legislators/legislator_chris_parker_1', 'unknown'),
  ('fe897f7d-9eb0-4825-98ce-814caadcb476'::uuid, 'Blake Fiechter', 'SD-19',
   'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/fe897f7d-9eb0-4825-98ce-814caadcb476-headshot.jpg',
   'https://iga.in.gov/legislative/2027/legislators/legislator_blake_fiechter_1', 'unknown'),
  ('cfa043c0-3be3-47b6-bc71-f61e77c678d2'::uuid, 'Tracey Powell', 'SD-21',
   'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/cfa043c0-3be3-47b6-bc71-f61e77c678d2-headshot.jpg',
   'https://iga.in.gov/legislative/2027/legislators/legislator_tracey_powell_1', 'unknown'),
  ('d28881ad-377f-41dd-8da2-a1660d238119'::uuid, 'Natasha Baker', 'SD-22',
   'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/d28881ad-377f-41dd-8da2-a1660d238119-headshot.jpg',
   'https://iga.in.gov/legislative/2027/legislators/legislator_natasha_baker_1', 'unknown'),
  ('1ebe7012-91e1-446f-be13-ced4e8c31e09'::uuid, 'Kristina Moorhead', 'SD-29',
   'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/1ebe7012-91e1-446f-be13-ced4e8c31e09-headshot.jpg',
   'https://iga.in.gov/legislative/2027/legislators/legislator_kristina_moorhead_1', 'unknown');

-- The faceless sitting Indiana legislators, captured in this transaction before the writes. Indiana's
-- legislative races were never loaded (CA_0396), so the delta is measured over the SEATS, not over winners.
CREATE TEMP TABLE cc_0553_faceless_before ON COMMIT DROP AS
SELECT p.id, p.full_name
  FROM essentials.offices o
  JOIN essentials.districts d ON d.id = o.district_id
  JOIN essentials.office_current_holder och ON och.office_id = o.id
  JOIN essentials.politicians p ON p.id = och.politician_id
 WHERE lower(d.state) = 'in' AND d.district_type IN ('STATE_LOWER', 'STATE_UPPER')
   AND btrim(coalesce(p.photo_custom_url, '')) = ''
   AND NOT (btrim(coalesce(p.photo_origin_url, '')) <> '' AND p.photo_origin_url LIKE 'http%')
   AND NOT EXISTS (SELECT 1 FROM essentials.politician_images pi WHERE pi.politician_id = p.id);

DO $$
DECLARE n int;
BEGIN
  -- Every person is still the seated holder of an Indiana legislative seat (a seat change since the
  -- roster read would bind a portrait to the wrong office's page).
  SELECT count(*) INTO n FROM cc_0553_imported i
   WHERE NOT EXISTS (SELECT 1 FROM essentials.office_current_holder och
                       JOIN essentials.offices o ON o.id = och.office_id
                       JOIN essentials.districts d ON d.id = o.district_id
                      WHERE och.politician_id = i.politician_id AND lower(d.state) = 'in'
                        AND d.district_type IN ('STATE_LOWER', 'STATE_UPPER'));
  IF n <> 0 THEN RAISE EXCEPTION 'CC_0553 pre: % of 28 no longer hold an Indiana legislative seat', n; END IF;

  -- Nothing to overwrite: each person holds either the measured empty state or this file's own values (a re-run).
  SELECT count(*) INTO n FROM cc_0553_imported i JOIN essentials.politicians p ON p.id = i.politician_id
   WHERE (p.photo_custom_url IS NOT NULL AND p.photo_custom_url IS DISTINCT FROM i.url)
      OR (p.photo_origin_url IS NOT NULL AND p.photo_origin_url IS DISTINCT FROM i.origin)
      OR EXISTS (SELECT 1 FROM essentials.politician_images pi WHERE pi.politician_id = i.politician_id AND pi.url IS DISTINCT FROM i.url);
  IF n <> 0 THEN RAISE EXCEPTION 'CC_0553 pre: % of 28 now carry a different photo value — re-measure; this file overwrites nothing', n; END IF;
END $$;

UPDATE essentials.politicians p
   SET photo_custom_url = i.url
  FROM cc_0553_imported i
 WHERE p.id = i.politician_id
   AND p.photo_custom_url IS DISTINCT FROM i.url;

UPDATE essentials.politicians p
   SET photo_origin_url = i.origin
  FROM cc_0553_imported i
 WHERE p.id = i.politician_id
   AND p.photo_origin_url IS DISTINCT FROM i.origin;

INSERT INTO essentials.politician_images (politician_id, url, type, photo_license)
SELECT i.politician_id, i.url, 'default', i.photo_license
  FROM cc_0553_imported i
 WHERE NOT EXISTS (SELECT 1 FROM essentials.politician_images pi
                    WHERE pi.politician_id = i.politician_id AND pi.type = 'default');

DO $$
DECLARE
  imported_n int; missing_scalar int; missing_origin int; wrong_default int; disagreeing int;
  third_surface int; before_n int; after_n int; left_named int; left_other int; left_imported int;
BEGIN
  -- 0. the import set is the size this file documents
  SELECT count(*) INTO imported_n FROM cc_0553_imported;
  IF imported_n <> 28 THEN RAISE EXCEPTION 'CC_0553: the import set holds % rows, not 28', imported_n; END IF;

  -- 1. every one renders from the scalar the backend read paths use
  SELECT count(*) INTO missing_scalar FROM cc_0553_imported i JOIN essentials.politicians p ON p.id = i.politician_id
   WHERE p.photo_custom_url IS DISTINCT FROM i.url;
  IF missing_scalar <> 0 THEN RAISE EXCEPTION 'CC_0553: % of 28 do not carry this file''s photo_custom_url', missing_scalar; END IF;

  -- 2. provenance recorded beside the `unknown` licence
  SELECT count(*) INTO missing_origin FROM cc_0553_imported i JOIN essentials.politicians p ON p.id = i.politician_id
   WHERE p.photo_origin_url IS DISTINCT FROM i.origin;
  IF missing_origin <> 0 THEN RAISE EXCEPTION 'CC_0553: % of 28 do not carry the source page in photo_origin_url', missing_origin; END IF;

  -- 3. exactly one default image row each
  SELECT count(*) INTO wrong_default FROM (
    SELECT i.politician_id FROM cc_0553_imported i
      LEFT JOIN essentials.politician_images pi ON pi.politician_id = i.politician_id AND pi.type = 'default'
     GROUP BY i.politician_id HAVING count(pi.*) <> 1) x;
  IF wrong_default <> 0 THEN RAISE EXCEPTION 'CC_0553: % of 28 do not have exactly one type=default image row', wrong_default; END IF;

  -- 4. the two sides agree
  SELECT count(*) INTO disagreeing FROM cc_0553_imported i
    JOIN essentials.politicians p ON p.id = i.politician_id
    JOIN essentials.politician_images pi ON pi.politician_id = i.politician_id AND pi.type = 'default'
   WHERE pi.url IS DISTINCT FROM p.photo_custom_url;
  IF disagreeing <> 0 THEN RAISE EXCEPTION 'CC_0553: % of 28 have a default image row that disagrees with photo_custom_url', disagreeing; END IF;

  -- 5. the third surface: race_candidates.photo_url outranks the fixed image on ballot pages
  SELECT count(*) INTO third_surface FROM cc_0553_imported i
    JOIN essentials.race_candidates rc ON rc.politician_id = i.politician_id
   WHERE btrim(coalesce(rc.photo_url, '')) <> '' AND rc.photo_url IS DISTINCT FROM i.url;
  IF third_surface <> 0 THEN RAISE EXCEPTION 'CC_0553: % race_candidates rows carry a different photo_url', third_surface; END IF;

  -- 6. THE END STATE, as a set rather than a count: after this file the only faceless Indiana
  --    legislators are the three the header names, and none of the 28 is among them. A count alone
  --    could balance a wrong person in against a right one out.
  SELECT count(*) INTO before_n FROM cc_0553_faceless_before;
  CREATE TEMP TABLE cc_0553_faceless_after ON COMMIT DROP AS
  SELECT p.id, p.full_name
    FROM essentials.offices o
    JOIN essentials.districts d ON d.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
    JOIN essentials.politicians p ON p.id = och.politician_id
   WHERE lower(d.state) = 'in' AND d.district_type IN ('STATE_LOWER', 'STATE_UPPER')
     AND btrim(coalesce(p.photo_custom_url, '')) = ''
     AND NOT (btrim(coalesce(p.photo_origin_url, '')) <> '' AND p.photo_origin_url LIKE 'http%')
     AND NOT EXISTS (SELECT 1 FROM essentials.politician_images pi WHERE pi.politician_id = p.id);
  SELECT count(*) INTO after_n FROM cc_0553_faceless_after;
  SELECT count(*) INTO left_named FROM cc_0553_faceless_after WHERE full_name IN ('Kellie Streeter', 'Randy Retter', 'John Reed');
  SELECT count(*) INTO left_other FROM cc_0553_faceless_after WHERE full_name NOT IN ('Kellie Streeter', 'Randy Retter', 'John Reed');
  SELECT count(*) INTO left_imported FROM cc_0553_faceless_after a JOIN cc_0553_imported i ON i.politician_id = a.id;
  IF left_named <> 3 OR left_other <> 0 OR left_imported <> 0 THEN
    RAISE EXCEPTION 'CC_0553: after the writes % faceless Indiana legislators remain (% named blanks, % others, % from this import), expected exactly the 3 named blanks',
      after_n, left_named, left_other, left_imported;
  END IF;

  RAISE NOTICE 'CC_0553 ok: 28 headshots, scalar + origin set, one default row each, sides agree, third surface clear, faceless Indiana legislators % -> %', before_n, after_n;
END
$$;

COMMIT;
