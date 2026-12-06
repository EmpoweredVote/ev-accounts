-- CC_0576_in_headshots_elkhart_offcounty.sql
-- CC_0576: three more Elkhart County headshots — Sheriff Jeff Siegel, Sheriff-elect Michael D
-- Culp and Prosecuting Attorney Vicki E. Becker. CC_0575 took the only four portraits the three
-- CC_0574 counties publish on their OWN websites; this file is the result of looking everywhere
-- else, which is a different question and a different set of hosts.
--
-- WHY THERE WAS ANYTHING LEFT TO FIND. CC_0575's note "the other 66 have nothing" was true of the
-- county websites and was never a claim about the rest of the web. Two off-county hosts carry
-- portraits of Elkhart officials:
--   sheriff.elkhartcounty.com   the Sheriff's Office runs its own site on its own host, separate
--                               from elkhartcounty.com. Its "Meet Our Team" page carries Siegel
--                               and Culp; a dedicated page carries Siegel again.
--   www.in.gov/ipac             the Indiana Prosecuting Attorneys Council's statewide directory
--                               carries Becker. 🔴 Her OWN office site, elkhartcountyprosecutor.com,
--                               publishes no portrait at all — the state directory is the only
--                               source, which is the reverse of the usual order.
--
-- 🔴 LICENCE IS `unknown` FOR ALL THREE, AND IT WAS READ, NOT INFERRED FROM THE HOST.
--    sheriff.elkhartcounty.com footers "© 2026 Elkhart County Sheriff's Office"; in.gov footers
--    "Copyright © 2026 State of Indiana - All rights reserved." Both are RESERVATIONS, not grants.
--    Only FEDERAL US government works are public domain (17 USC §105) — a county's are not and a
--    STATE's are not either, so in.gov hosting it changes nothing. Same call as CC_0570/CC_0575.
--
-- 🔴 THE POSITIONAL-FILENAME TRAP, AND THE CONTROL THAT CLEARS IT. The sheriff's team page names
--    its files 3A1.jpg and 3A221.jpg — a slot, not a person, which is the off-by-one class that
--    has twice put the wrong face on a real official. The DOM gives no uniform heading either:
--    three of five cards return an empty heading to a sibling-walk. What does bind them is the
--    accordion panel — each panel holds exactly ONE image beside that person's own bio.
--    ▶ Siegel is the control, and it is a control that could have failed: the same panel rule run
--      over HIS card returns a photograph of the same man as his separately named
--      Siegel_Jeff_400h.png on a different page. Both were rendered and compared side by side
--      before either was accepted, so the rule that identifies Culp has been watched getting a
--      known answer right. Culp was still badged "verify face" on the contact sheet and the
--      operator approved him with that badge visible.
--
-- EACH IMAGE WAS LOOKED AT. Nothing we run asks whether a file contains a face. All four candidate
-- renders were opened and read as pictures: each is one person, face visible, no badge, seal,
-- group shot or building. Siegel had TWO options and the operator chose the team-page one —
-- better composed, face centred, where his own page puts him off-centre behind a US flag.
--
-- ⚠ ALL THREE ARE UPSCALED, and the factor is measured on the CROPPED pixels, not the source
--   width — a landscape source loses its sides to the 4:5 crop, so 600/source_width understates
--   the stretch (it read 1.2x for Siegel and Culp when the true figure is 1.88x).
--     Siegel  500x400 → 320x400 crop → x1.88
--     Culp    500x399 → 319x399 crop → x1.88
--     Becker  362x479 → 362x452 crop → x1.66
--   500px is the ceiling the sheriff's host serves: .width-800 and .width-1200 are 404 and
--   /media/original_images/3A*.jpg is 403.
--
-- ⚠ THE HOST REFUSED PYTHON AND SERVED CURL, which is the inverse of the case in CLAUDE.md.
--   sheriff.elkhartcounty.com answered 403 to python-requests carrying the complete browser header
--   set, and 200 to curl carrying the SAME headers — a TLS-fingerprint judgement, not a header one.
--   Recorded so the next session does not re-derive it by changing headers that were never wrong.
--
-- STORAGE. Each was centre-cropped to 4:5, resized to 600x750 (Lanczos, q90) and uploaded to
-- politician_photos/<politician_id>-headshot.jpg. All three were then re-fetched from the public
-- URL and compared BYTE FOR BYTE against the local file: 3 of 3 identical (60500B, 64292B, 60777B).
--
-- 🔴 BOTH COLUMNS ARE WRITTEN. The grid reads politician_images[]; the backend reads the scalar
--    politicians.photo_custom_url. One without the other renders a correct API and a blank face.
-- 🔴 OVERWRITTEN VALUES: none. All three rows carry photo_custom_url IS NULL, photo_origin_url IS
--    NULL and zero politician_images rows before this file runs, and the preconditions refuse
--    unless that is still true.
--
-- ⚠ CULP IS NOT A SITTING HOLDER, so his seat gate is not the one the other two get. He takes the
--   Sheriff's office on 2027-01-01, so office_current_holder does not name him; the gate asserts
--   his office_terms row at Elkhart Sheriff with term_start = DATE '2027-01-01' instead. Asserting
--   current occupancy for him would have been a gate that can never pass.
--
-- A CORRECTION FOUND ON THE WAY, NOT ACTED ON HERE: IPAC's directory still lists Switzerland
-- County's prosecutor as Monica Hensley. The office's own staff page names Ryan Marshall, which is
-- what we hold — our row is right and the state directory is stale. No change is owed.
--
-- WHAT THE REMAINING 63 HAVE: still nothing, and this was measured over twelve hosts, not assumed.
--   Checked and empty: elkhartcountyprosecutor.com (its own bio page has no portrait) ·
--   starkecountysheriff.com (redirects to the county site; gallery is buildings, K-9s and a group
--   "Employees of the Year" shot) · scso-in.org (Switzerland County Sheriff — the site is DOWN,
--   HTTP 500 "Composer dependencies require PHP >= 8.3.0", and the Internet Archive's copy caught
--   a bot-challenge page, not content) · in.gov/sheriffs and in.gov/prosecutors (directories and
--   boilerplate) · IPAC for Starke (no image on the page) · starke.in.gov officials roster (text
--   only, no img element at all) · elkhartcounty.com council page (one 2022 GROUP photo, and a
--   group shot cannot become seventeen headshots) · ballotpedia.org (no article exists at this
--   tier — even the Elkhart County Prosecutor is a 404) · elkhartgop.com/team2 (empty of
--   officials) · the auditors', clerks', recorders', treasurers' and commissioners' associations
--   (none publishes a photo directory; none of the 66 is a current association officer).
--   ▶ The remaining 63 are overwhelmingly council members, recorders, assessors, surveyors and
--     treasurers — offices that publish a name and a phone number and no photograph anywhere.
--     Two SITTING SHERIFFS are among them for different reasons: Starke publishes only group and
--     building shots, and Switzerland's sheriff site is simply broken.
-- STATUS: APPLIED to prod 2026-12-02. Dry run OK (INSERT=3, UPDATE=3), then FOUR tamper controls, each
--   built by a script that exits non-zero unless the replacement actually changed the file and prints the
--   changed line back — a tamper that did not apply is a control that proved nothing and it looks like a pass.
--   🔴 EACH FIRED A DIFFERENT GATE, which is the point: a tamper stopped by an earlier gate says nothing
--   about a later one. swap (Siegel's image row pointing at Culp's file) → 'url points at 0982b5f2-…';
--   licence (unknown → public_domain) → 'licence=public_domain' on the SAME gate but a DISTINGUISHABLE arm,
--   which is the CC_0575 repair holding; origin (Becker's origin set to the sheriff's page) → the per-person
--   origin gate, which CC_0575 did not have because it compared a single shared LIKE stem; successor (Culp's
--   term asserted at 2028-01-01) → the precondition that exists only in this file. Then APPLIED.
--   VERIFIED AFTER APPLYING: all three rows carry type=default, licence=unknown, their OWN file, and both
--   columns agree. Storage was re-fetched from the public URL and byte-compared before the migration ran:
--   3 of 3 identical. 🔴 AND THE RENDERED PAGE WAS LOOKED AT, because a correct API is not evidence a face
--   appears: all three decode at 600x750 on essentials.empowered.vote, and Becker's profile was opened and
--   read as a picture — her portrait, 'Elkhart County Prosecuting Attorney', and a 'Photo: source' link.
--   🔴 APPLIED: do not regenerate this file; a further portrait is a new migration.
-- Apply with: node scripts/apply-migration-file.mjs migrations/CC_0576_in_headshots_elkhart_offcounty.sql
BEGIN;

-- ─── 0. Preconditions ───
DO $$
DECLARE n int;
BEGIN
  -- the three people exist, are active, and are the ones CC_0574 seeded
  SELECT count(*) INTO n FROM essentials.politicians p
   WHERE p.is_active AND (p.id, p.full_name) IN (
     ('ef054eb1-411c-547f-b833-1383eb502125'::uuid, 'Jeff Siegel'),
     ('0982b5f2-039e-5c36-a676-891d6118bf54'::uuid, 'Michael D Culp'),
     ('6fcfba6d-e09e-5a03-8c24-b973a72d2301'::uuid, 'Vicki E. Becker'));
  IF n <> 3 THEN RAISE EXCEPTION 'CC_0576 pre: expected the 3 CC_0574 Elkhart people by (id, name), found %', n; END IF;

  -- the two SITTING officers still hold the Elkhart seat this file credits them with
  SELECT count(*) INTO n
    FROM essentials.office_current_holder och
    JOIN essentials.offices o ON o.id = och.office_id
    JOIN essentials.chambers ch ON ch.id = o.chamber_id
    JOIN essentials.governments g ON g.id = ch.government_id
   WHERE g.geo_id = '18039' AND g.state = 'IN'
     AND (och.politician_id, o.title) IN (
       ('ef054eb1-411c-547f-b833-1383eb502125'::uuid, 'Sheriff'),
       ('6fcfba6d-e09e-5a03-8c24-b973a72d2301'::uuid, 'Prosecuting Attorney'));
  IF n <> 2 THEN RAISE EXCEPTION 'CC_0576 pre: Siegel/Becker do not hold the 2 sitting Elkhart seats named here (% of 2)', n; END IF;

  -- ⚠ Culp is a SUCCESSOR: office_current_holder cannot name him, so assert his dated term instead
  SELECT count(*) INTO n
    FROM essentials.office_terms ot
    JOIN essentials.offices o ON o.id = ot.office_id
    JOIN essentials.chambers ch ON ch.id = o.chamber_id
    JOIN essentials.governments g ON g.id = ch.government_id
   WHERE g.geo_id = '18039' AND g.state = 'IN'
     AND o.title = 'Sheriff'
     AND ot.politician_id = '0982b5f2-039e-5c36-a676-891d6118bf54'::uuid
     AND ot.term_start = DATE '2027-01-01';
  IF n <> 1 THEN RAISE EXCEPTION 'CC_0576 pre: Culp has no Elkhart Sheriff term starting 2027-01-01 (found %)', n; END IF;

  -- 🔴 nothing is overwritten: no image row, no scalar, no origin
  SELECT count(*) INTO n FROM essentials.politician_images
   WHERE politician_id IN ('ef054eb1-411c-547f-b833-1383eb502125'::uuid,
                           '0982b5f2-039e-5c36-a676-891d6118bf54'::uuid,
                           '6fcfba6d-e09e-5a03-8c24-b973a72d2301'::uuid);
  IF n <> 0 THEN RAISE EXCEPTION 'CC_0576 pre: % image row(s) already exist for these 3 — this file would duplicate, not fill', n; END IF;
  SELECT count(*) INTO n FROM essentials.politicians
   WHERE id IN ('ef054eb1-411c-547f-b833-1383eb502125'::uuid,
                '0982b5f2-039e-5c36-a676-891d6118bf54'::uuid,
                '6fcfba6d-e09e-5a03-8c24-b973a72d2301'::uuid)
     AND (photo_custom_url IS NOT NULL OR photo_origin_url IS NOT NULL);
  IF n <> 0 THEN RAISE EXCEPTION 'CC_0576 pre: % of the 3 already carry a photo_custom_url or photo_origin_url', n; END IF;

  -- CC_0575's four are still here and are not disturbed by this file
  SELECT count(*) INTO n FROM essentials.politician_images
   WHERE politician_id IN ('b7652866-20be-59eb-a9c6-eb8b76112a37'::uuid, '8889a898-b261-5487-9bc1-7a94d487fbce'::uuid,
                           '4649ee0e-ecb0-5318-814b-222e18130acf'::uuid, 'cd44d0b6-664a-5679-967f-82d77aae9b06'::uuid);
  IF n <> 4 THEN RAISE EXCEPTION 'CC_0576 pre: expected CC_0575''s 4 image rows to be present, found %', n; END IF;
END $$;

-- ─── 1. The image rows (what the grid reads) ───
INSERT INTO essentials.politician_images (politician_id, url, type, photo_license)
SELECT v.pid, v.url, 'default', 'unknown'
  FROM (VALUES
    ('ef054eb1-411c-547f-b833-1383eb502125'::uuid, 'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/ef054eb1-411c-547f-b833-1383eb502125-headshot.jpg'),
    ('0982b5f2-039e-5c36-a676-891d6118bf54'::uuid, 'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/0982b5f2-039e-5c36-a676-891d6118bf54-headshot.jpg'),
    ('6fcfba6d-e09e-5a03-8c24-b973a72d2301'::uuid, 'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/6fcfba6d-e09e-5a03-8c24-b973a72d2301-headshot.jpg')
  ) AS v(pid, url);

-- ─── 2. The scalars (what the backend reads), and the page each was read from ───
-- ⚠ The origins are NOT a common prefix here: two hosts, so the post-verify compares each row
--   against its OWN expected origin rather than a LIKE on a shared stem.
UPDATE essentials.politicians p
   SET photo_custom_url = v.url,
       photo_origin_url = v.origin
  FROM (VALUES
    ('ef054eb1-411c-547f-b833-1383eb502125'::uuid,
     'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/ef054eb1-411c-547f-b833-1383eb502125-headshot.jpg',
     'https://sheriff.elkhartcounty.com/en/sheriffs-office-administration/meet-our-team/'),
    ('0982b5f2-039e-5c36-a676-891d6118bf54'::uuid,
     'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/0982b5f2-039e-5c36-a676-891d6118bf54-headshot.jpg',
     'https://sheriff.elkhartcounty.com/en/sheriffs-office-administration/meet-our-team/'),
    ('6fcfba6d-e09e-5a03-8c24-b973a72d2301'::uuid,
     'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/6fcfba6d-e09e-5a03-8c24-b973a72d2301-headshot.jpg',
     'https://www.in.gov/ipac/find-your-prosecutor/elkhart-county-prosecutor-vicki-e-becker/')
  ) AS v(pid, url, origin)
 WHERE p.id = v.pid;

-- ─── 3. Post-verify ───
DO $$
DECLARE n int; bad text;
BEGIN
  SELECT count(*) INTO n FROM essentials.politician_images pi
   WHERE pi.politician_id IN ('ef054eb1-411c-547f-b833-1383eb502125'::uuid,
                              '0982b5f2-039e-5c36-a676-891d6118bf54'::uuid,
                              '6fcfba6d-e09e-5a03-8c24-b973a72d2301'::uuid);
  IF n <> 3 THEN RAISE EXCEPTION 'CC_0576 post: % image row(s), expected 3', n; END IF;

  -- 🔴 ASSERT THE DISCRIMINATING FIELD, NOT THE COUNT. A swap between any two of these three
  --    leaves every count above correct, so check that each row's URL carries its OWN
  --    politician's id. The predicate NAMES THE FAILING ARM: CC_0575 learned that a licence
  --    tamper and an identity tamper otherwise produce an identical message.
  SELECT string_agg(p.full_name || ': ' ||
           concat_ws(', ',
             CASE WHEN pi.type IS DISTINCT FROM 'default' THEN 'type=' || coalesce(pi.type, '(null)') END,
             CASE WHEN pi.photo_license IS DISTINCT FROM 'unknown' THEN 'licence=' || coalesce(pi.photo_license, '(null)') END,
             CASE WHEN pi.url IS DISTINCT FROM 'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/' || p.id::text || '-headshot.jpg'
                  THEN 'url points at ' || coalesce(regexp_replace(pi.url, '^.*/', ''), '(null)') END), '; ') INTO bad
    FROM essentials.politicians p
    JOIN essentials.politician_images pi ON pi.politician_id = p.id
   WHERE p.id IN ('ef054eb1-411c-547f-b833-1383eb502125'::uuid,
                  '0982b5f2-039e-5c36-a676-891d6118bf54'::uuid,
                  '6fcfba6d-e09e-5a03-8c24-b973a72d2301'::uuid)
     AND (pi.type IS DISTINCT FROM 'default'
          OR pi.photo_license IS DISTINCT FROM 'unknown'
          OR pi.url IS DISTINCT FROM 'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/' || p.id::text || '-headshot.jpg');
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0576 post: image row wrong — %', bad; END IF;

  -- both columns agree, and each origin is the EXACT page that person was read from
  SELECT string_agg(p.full_name || ' (' || coalesce(p.photo_origin_url, '(null origin)') || ')', '; ') INTO bad
    FROM essentials.politicians p
    JOIN essentials.politician_images pi ON pi.politician_id = p.id
    JOIN (VALUES
      ('ef054eb1-411c-547f-b833-1383eb502125'::uuid, 'https://sheriff.elkhartcounty.com/en/sheriffs-office-administration/meet-our-team/'),
      ('0982b5f2-039e-5c36-a676-891d6118bf54'::uuid, 'https://sheriff.elkhartcounty.com/en/sheriffs-office-administration/meet-our-team/'),
      ('6fcfba6d-e09e-5a03-8c24-b973a72d2301'::uuid, 'https://www.in.gov/ipac/find-your-prosecutor/elkhart-county-prosecutor-vicki-e-becker/')
    ) AS want(pid, origin) ON want.pid = p.id
   WHERE p.photo_custom_url IS DISTINCT FROM pi.url
      OR p.photo_origin_url IS DISTINCT FROM want.origin;
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0576 post: scalar disagrees with the image row, or origin is not the page read, for %', bad; END IF;

  -- nothing outside these three gained an image: the three counties now hold exactly CC_0575's 4
  -- plus this file's 3, and no other person in them carries one.
  SELECT count(DISTINCT p.id) INTO n
    FROM essentials.politicians p
    JOIN essentials.politician_images pi ON pi.politician_id = p.id
    JOIN essentials.office_terms ot ON ot.politician_id = p.id
    JOIN essentials.offices o ON o.id = ot.office_id
    JOIN essentials.chambers ch ON ch.id = o.chamber_id
    JOIN essentials.governments g ON g.id = ch.government_id
   WHERE g.geo_id IN ('18039', '18149', '18155')
     AND p.id NOT IN ('ef054eb1-411c-547f-b833-1383eb502125'::uuid, '0982b5f2-039e-5c36-a676-891d6118bf54'::uuid,
                      '6fcfba6d-e09e-5a03-8c24-b973a72d2301'::uuid,
                      'b7652866-20be-59eb-a9c6-eb8b76112a37'::uuid, '8889a898-b261-5487-9bc1-7a94d487fbce'::uuid,
                      '4649ee0e-ecb0-5318-814b-222e18130acf'::uuid, 'cd44d0b6-664a-5679-967f-82d77aae9b06'::uuid);
  IF n <> 0 THEN RAISE EXCEPTION 'CC_0576 post: % person/people this file does not name gained an image row', n; END IF;

  RAISE NOTICE 'CC_0576 OK: 3 off-county Elkhart headshots, licence unknown, both columns written';
END $$;

COMMIT;
