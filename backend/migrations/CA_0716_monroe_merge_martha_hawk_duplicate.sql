-- CA_0716_monroe_merge_martha_hawk_duplicate.sql
--
-- Merge the duplicate person row "Martha Hawk" (6972209b-13b7-4595-b7f1-8f6df06de1e9) into the seated Monroe County,
-- Indiana Council District 3 member "Marty Hawk" (78ab8148-5919-46b1-8de3-74d9467c3357), keeping the duplicate's
-- county headshot as her photo. Part 2 of 3 (CA_0715, CA_0716, CA_0717). Finishes CA_0182, which ruled the two rows
-- one person on 2026-09-23, moved her race rows to the seated row and deactivated the duplicate without deleting it.
--
-- IDENTITY (evidence, recorded in essentials.politician_merges.evidence):
--   - CA_0182's ruling (2026-09-23): duplicate of the row that holds the District 3 seat; both race rows are for that seat.
--   - Monroe County's own 2026 results data names her "MARTHA (MARTY) HAWK" on both ballots (primary layer
--     Precinct_and_Primary_Election_Data_2026_view, general table MidtermGeneralElectionVoteTotals2026,
--     services1.arcgis.com/nYfGJ9xFTKW6VPqW, read 2026-12-10). Martha is her given name; Marty is the name she uses.
--   - Both rows were created by the same import at the same instant (2026-05-22 17:10:27.439795+00); both photos show
--     the same woman (opened and compared 2026-12-10).
--
-- WHAT THE DUPLICATE HOLDS (measured 2026-12-10): of the 34 foreign keys into essentials.politicians, one row —
--   politician_images 7ebabfec-977b-4a81-a9c1-f238f7dc3090 (type default, photo_license public_domain, the county
--   council page's headshot, 600x750). A scan of every *politician_id column found two more places, neither keyed:
--   essentials.politician_stances, 3 rows (a7a3b313-aa49-4a28-81f3-508ca386b8b0, b66e2290-3b91-47e7-b8e3-dcf290bc56b8,
--   c2d40a7c-94b6-40ec-a5a9-33892deee4fc; read by essentialsProfileService), which MOVE; and
--   essentials._dropped_ca0378_politicians_is_incumbent, 1 row, CA_0378's archive of a dropped column, left as is.
--   Not in backend/data/stance-source-baseline.json or any other repo file except earlier migrations.
--
-- WHAT IT WRITES
--   politician_stances   3 rows   politician_id duplicate -> seated
--   politician_images    1 row    7ebabfec… politician_id duplicate -> seated (the county headshot is kept)
--   politician_images    2 rows   DELETED: the seated row's old photo, so one 'default' image remains (readers take
--                                 type='default' LIMIT 1 with no order; two would pick at random). Storage files kept.
--   politicians (seated) photo_custom_url -> the county headshot; photo_origin_url -> the county council page;
--                        alternate_names += 'Martha Hawk'
--   politician_merges    1 row
--   politicians          1 row DELETED (the duplicate)
--
-- 🔴 PRIOR VALUES (read 2026-12-10)
--   seated 78ab8148…  photo_custom_url = 'https://kxsdzaojfaibhuzmclfq.supabase.co/storage/v1/object/public/politician_photos/78ab8148-5919-46b1-8de3-74d9467c3357/default.jpg'
--                     photo_origin_url = NULL;  alternate_names = '{}'
--   deleted image rows of the seated row (photo_license NULL, focal_point NULL):
--     2ba5562b-898a-4ca1-aa1a-1e5bbde997ca  default  https://kxsdzaojfaibhuzmclfq.supabase.co/storage/v1/object/public/politician_photos/78ab8148-5919-46b1-8de3-74d9467c3357/default.jpg
--     a5245b38-e56c-4556-af56-0c2c2ce55335  thumb    https://kxsdzaojfaibhuzmclfq.supabase.co/storage/v1/object/public/politician_photos/78ab8148-5919-46b1-8de3-74d9467c3357/thumb.jpg
--   deleted duplicate 6972209b…: full_name 'Martha Hawk', first_name 'Matha', last_name 'Hawk', is_active false,
--     source 'sos_excel', photo_origin_url 'https://www.in.gov/counties/monroe/Departments/council/',
--     photo_custom_url 'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/6972209b-13b7-4595-b7f1-8f6df06de1e9-headshot.jpg',
--     notes {CA_0182's duplicate note}.
--
-- No office_terms, race or race_candidates write. Operator decision (Chris Andrews, 2026-12-10): merge, keep the photo.
-- STATUS: APPLIED to prod 2026-12-10 (operator approval: Chris Andrews), every gate passed. Read back: one Hawk
--   row (Marty Hawk, alternate_names {Martha Hawk}, county headshot); check:duplicate-people and check:stance-sources OK.
--   Dry run 2026-12-10: UPDATE 3 stances, DELETE 2 + UPDATE 1 images, UPDATE 1 person, INSERT 1 merge,
--   DELETE 1 person; every gate passed; ROLLED BACK. Tamper controls (one change each, each fired its own gate):
--   dup first name -> pre (a); seated row not the holder -> pre (b); a contact row on the dup -> pre (c), naming the table;
--   kept image licence -> pre (c2); a stance pre-moved -> pre (d); old image types -> pre (e); dup not deleted -> post (1);
--   old images kept -> post (2); photo URL not set -> post (2b); one stance moved away -> post (3); alternate name twice
--   -> post (4). Not reached by a single change: pre (d2) (a pre-moved stance fires (d) first) and post (1b).
-- Apply with: node scripts/apply-migration-file.mjs migrations/CA_0716_monroe_merge_martha_hawk_duplicate.sql
-- ROLLBACK: re-insert the duplicate from the prior values above, point the image and the 3 stances back, re-insert the
--   two image rows, restore the seated row's three columns, delete the politician_merges row.
-- IDEMPOTENT: a re-run after apply finds the merge recorded and the duplicate gone, and changes nothing.

BEGIN;

CREATE TEMP TABLE ca0716 ON COMMIT DROP AS
SELECT '6972209b-13b7-4595-b7f1-8f6df06de1e9'::uuid AS dup,
       '78ab8148-5919-46b1-8de3-74d9467c3357'::uuid AS keep,
       'b71fbb04-df8b-45c9-b3ee-ea9e2be25055'::uuid AS seat,
       '7ebabfec-977b-4a81-a9c1-f238f7dc3090'::uuid AS kept_image,
       'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/6972209b-13b7-4595-b7f1-8f6df06de1e9-headshot.jpg'::text AS kept_url,
       'https://www.in.gov/counties/monroe/Departments/council/'::text AS origin_url,
       'https://kxsdzaojfaibhuzmclfq.supabase.co/storage/v1/object/public/politician_photos/78ab8148-5919-46b1-8de3-74d9467c3357/default.jpg'::text AS old_url;

CREATE TEMP TABLE ca0716_stance (id uuid PRIMARY KEY) ON COMMIT DROP;
INSERT INTO ca0716_stance VALUES
  ('a7a3b313-aa49-4a28-81f3-508ca386b8b0'), ('b66e2290-3b91-47e7-b8e3-dcf290bc56b8'), ('c2d40a7c-94b6-40ec-a5a9-33892deee4fc');

CREATE TEMP TABLE ca0716_old_image (id uuid PRIMARY KEY, type text NOT NULL) ON COMMIT DROP;
INSERT INTO ca0716_old_image VALUES
  ('2ba5562b-898a-4ca1-aa1a-1e5bbde997ca', 'default'), ('a5245b38-e56c-4556-af56-0c2c2ce55335', 'thumb');

-- ── pre-flight ────────────────────────────────────────────────────────────────────────────────
DO $$
DECLARE n int; v_refs bigint; v_total bigint := 0; r record;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM essentials.politicians p JOIN ca0716 c ON p.id = c.dup) THEN
    IF EXISTS (SELECT 1 FROM essentials.politician_merges m JOIN ca0716 c ON m.retired_id = c.dup AND m.canonical_id = c.keep AND m.migration = 'CA_0716') THEN
      RAISE NOTICE 'CA_0716: already applied'; RETURN;
    END IF;
    RAISE EXCEPTION 'CA_0716 pre: duplicate row gone but no CA_0716 merge recorded';
  END IF;

  -- (a) the duplicate is the inactive sos_excel "Martha Hawk"/"Matha" row CA_0182 marked
  SELECT count(*) INTO n FROM essentials.politicians p JOIN ca0716 c ON p.id = c.dup
   WHERE p.full_name = 'Martha Hawk' AND p.first_name = 'Matha' AND p.last_name = 'Hawk' AND NOT p.is_active
     AND p.source = 'sos_excel' AND p.photo_custom_url = c.kept_url
     AND array_to_string(p.notes, ' ') LIKE 'CA_0182 (2026-09-23): DUPLICATE of 78ab8148-5919-46b1-8de3-74d9467c3357%';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0716 pre (a): duplicate is not in the expected shape'; END IF;

  -- (b) the seated row is Marty Hawk, current holder of District 3, with the prior photo values in the header
  SELECT count(*) INTO n FROM essentials.politicians p JOIN ca0716 c ON p.id = c.keep
   WHERE p.full_name = 'Marty Hawk' AND p.is_active
     AND p.photo_custom_url = c.old_url AND p.photo_origin_url IS NULL AND coalesce(p.alternate_names, '{}') = '{}'
     AND EXISTS (SELECT 1 FROM essentials.office_current_holder h WHERE h.office_id = c.seat AND h.politician_id = p.id);
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0716 pre (b): seated row is not in the expected shape'; END IF;

  -- (c) across EVERY foreign key into politicians, the duplicate holds exactly the one image row
  FOR r IN SELECT c.conrelid::regclass AS tbl, a.attname AS col
             FROM pg_constraint c JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
            WHERE c.confrelid = 'essentials.politicians'::regclass AND c.contype = 'f'
  LOOP
    EXECUTE format('SELECT count(*) FROM %s WHERE %I = $1', r.tbl, r.col) INTO v_refs USING '6972209b-13b7-4595-b7f1-8f6df06de1e9'::uuid;
    IF v_refs > 0 AND NOT (r.tbl = 'essentials.politician_images'::regclass AND v_refs = 1) THEN
      RAISE EXCEPTION 'CA_0716 pre (c): duplicate has % unexpected row(s) in %.%', v_refs, r.tbl, r.col;
    END IF;
    v_total := v_total + v_refs;
  END LOOP;
  IF v_total <> 1 THEN RAISE EXCEPTION 'CA_0716 pre (c): duplicate has % keyed rows, expected 1 (the image)', v_total; END IF;
  SELECT count(*) INTO n FROM essentials.politician_images i JOIN ca0716 c ON i.id = c.kept_image AND i.politician_id = c.dup
   WHERE i.url = c.kept_url AND i.type = 'default' AND i.photo_license = 'public_domain';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0716 pre (c2): the kept image row is not the county headshot'; END IF;

  -- (d) the unkeyed stance rows: exactly the three named, on the duplicate; none on the seated row
  SELECT count(*) INTO n FROM essentials.politician_stances s JOIN ca0716 c ON s.politician_id = c.dup;
  IF n <> 3 OR (SELECT count(*) FROM essentials.politician_stances s JOIN ca0716_stance x ON x.id = s.id JOIN ca0716 c ON s.politician_id = c.dup) <> 3 THEN
    RAISE EXCEPTION 'CA_0716 pre (d): duplicate holds % stance rows, expected the 3 named', n;
  END IF;
  SELECT count(*) INTO n FROM essentials.politician_stances s JOIN ca0716 c ON s.politician_id = c.keep;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0716 pre (d2): seated row already holds % stance rows', n; END IF;

  -- (e) the seated row's image rows are exactly the two old ones
  SELECT count(*) INTO n FROM essentials.politician_images i JOIN ca0716 c ON i.politician_id = c.keep;
  IF n <> 2 OR (SELECT count(*) FROM essentials.politician_images i JOIN ca0716_old_image o ON o.id = i.id AND o.type = i.type
                  JOIN ca0716 c ON i.politician_id = c.keep) <> 2 THEN
    RAISE EXCEPTION 'CA_0716 pre (e): seated row holds % image rows, expected the 2 named', n;
  END IF;
END $$;

-- ── writes ────────────────────────────────────────────────────────────────────────────────────
UPDATE essentials.politician_stances s SET politician_id = c.keep
  FROM ca0716 c WHERE s.politician_id = c.dup AND s.id IN (SELECT id FROM ca0716_stance);

DELETE FROM essentials.politician_images i USING ca0716 c, ca0716_old_image o
 WHERE i.id = o.id AND i.politician_id = c.keep;

UPDATE essentials.politician_images i SET politician_id = c.keep
  FROM ca0716 c WHERE i.id = c.kept_image AND i.politician_id = c.dup;

UPDATE essentials.politicians p
   SET photo_custom_url = c.kept_url,
       photo_origin_url = c.origin_url,
       alternate_names  = array_append(coalesce(p.alternate_names, '{}'), 'Martha Hawk')
  FROM ca0716 c
 WHERE p.id = c.keep AND p.photo_custom_url = c.old_url
   AND NOT ('Martha Hawk' = ANY (coalesce(p.alternate_names, '{}')));

INSERT INTO essentials.politician_merges (retired_id, canonical_id, retired_name, migration, evidence, moved)
SELECT c.dup, c.keep, 'Martha Hawk', 'CA_0716',
       'CA_0182 (2026-09-23) ruled "Martha Hawk" (first name stored "Matha") a duplicate of Marty Hawk, who holds Monroe County, Indiana Council District 3, and moved her race rows there. Monroe County''s own 2026 primary and general results data list her as "MARTHA (MARTY) HAWK" (services1.arcgis.com/nYfGJ9xFTKW6VPqW, read 2026-12-10). Both rows came from one import at the same instant (2026-05-22 17:10:27 UTC), and both photos show the same woman.',
       jsonb_build_object('essentials.politician_stances', 3, 'essentials.politician_images', 1,
                          'essentials.politician_images_deleted_from_canonical', 2, 'essentials.office_terms', 0)
  FROM ca0716 c
 WHERE NOT EXISTS (SELECT 1 FROM essentials.politician_merges m WHERE m.retired_id = c.dup);

DELETE FROM essentials.politicians p USING ca0716 c
 WHERE p.id = c.dup AND NOT p.is_active
   AND NOT EXISTS (SELECT 1 FROM essentials.politician_images i WHERE i.politician_id = p.id)
   AND NOT EXISTS (SELECT 1 FROM essentials.politician_stances s WHERE s.politician_id = p.id);

-- ── post-verify (END STATE) ───────────────────────────────────────────────────────────────────
DO $$
DECLARE n int;
BEGIN
  -- (1) the duplicate is gone and its merge is recorded
  SELECT count(*) INTO n FROM essentials.politicians p JOIN ca0716 c ON p.id = c.dup;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0716 post (1): duplicate row still exists'; END IF;
  SELECT count(*) INTO n FROM essentials.politician_merges m JOIN ca0716 c
      ON m.retired_id = c.dup AND m.canonical_id = c.keep AND m.migration = 'CA_0716' AND m.retired_name = 'Martha Hawk';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0716 post (1b): merge not recorded'; END IF;

  -- (2) the seated row shows the county headshot: one image row, the kept one, and the matching custom URL
  SELECT count(*) INTO n FROM essentials.politician_images i JOIN ca0716 c ON i.politician_id = c.keep;
  IF n <> 1 OR NOT EXISTS (SELECT 1 FROM essentials.politician_images i JOIN ca0716 c ON i.id = c.kept_image AND i.politician_id = c.keep
                            AND i.type = 'default' AND i.photo_license = 'public_domain') THEN
    RAISE EXCEPTION 'CA_0716 post (2): seated row holds % image rows, expected only the county headshot', n;
  END IF;
  SELECT count(*) INTO n FROM essentials.politicians p JOIN ca0716 c ON p.id = c.keep
   WHERE p.photo_custom_url = c.kept_url AND p.photo_origin_url = c.origin_url;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0716 post (2b): seated row photo URLs not updated'; END IF;

  -- (3) the three stances sit on the seated row
  SELECT count(*) INTO n FROM essentials.politician_stances s JOIN ca0716_stance x ON x.id = s.id JOIN ca0716 c ON s.politician_id = c.keep;
  IF n <> 3 THEN RAISE EXCEPTION 'CA_0716 post (3): % of 3 stances on the seated row', n; END IF;

  -- (4) alternate name once; still the seated District 3 member
  SELECT count(*) INTO n FROM essentials.politicians p JOIN ca0716 c ON p.id = c.keep
   WHERE array_length(array_positions(p.alternate_names, 'Martha Hawk'), 1) = 1 AND p.is_active
     AND EXISTS (SELECT 1 FROM essentials.office_current_holder h WHERE h.office_id = c.seat AND h.politician_id = p.id);
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0716 post (4): seated row lacks the alternate name once, or no longer holds District 3'; END IF;

  RAISE NOTICE 'CA_0716 OK: Martha Hawk duplicate merged into Marty Hawk; county headshot kept; 3 stances moved';
END $$;

COMMIT;
