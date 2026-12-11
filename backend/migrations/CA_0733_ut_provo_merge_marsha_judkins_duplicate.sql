-- CA_0733_ut_provo_merge_marsha_judkins_duplicate.sql
--
-- Merge the retired duplicate person row "Marsha Judkins" (999d33c9-928e-4a25-83f7-2050d2484266) into the row that
-- holds the Provo, Utah Mayor seat (a6225b20-2828-44af-a19b-4683bf3df7eb). Finishes migration 1496, which ruled the
-- two rows one person (cohort A / cohort B of the ten duplicated UT mayors), moved the duplicate's contacts to the
-- seated row, deleted its office and term, and left the person row retired (is_active = false) without deleting it.
-- Found again by bill-history run 4.x UT (done/2026-12-08-bill-history-4x-ut-no-person-id.md): a name lookup over
-- politicians meets two Marsha Judkins rows. Bill-history follow-ups run 6, Task B.
--
-- IDENTITY (evidence, recorded in essentials.politician_merges.evidence):
--   - Migration 1496: both rows held the one Provo Mayor seat (office 9cced4d3-c4e8-448d-bcd4-fe8314ee8528 survived,
--     800089a2-dbbf-4020-b4af-7b0ae288c6ed and its term were deleted). Same import cohort signature as the other nine.
--   - Both rows carry data_source 'ut-city-provo-mayor', and both photos come from provo.gov: the duplicate's
--     photo_origin_url https://www.provo.gov/ImageRepository/Document?documentID=7141, the seated row's
--     https://www.provo.gov/1292/About-Mayor-Judkins. The two stored photos are the same portrait (same jacket, same
--     mountain background), cropped differently (opened and compared 2026-12-11).
--   - The seated row is the one CA_0681 linked to Open States (Utah House 61, 2018-07-17 to 2025-01-02) on the City's
--     mayor page and the Legislature's 2024 roster.
--
-- WHAT THE DUPLICATE HOLDS (measured 2026-12-11): of every foreign key into essentials.politicians, one row —
--   politician_images 391056e3-b129-495c-ada6-4f8fb0b2c50a. A scan of every column named *politician_id (all
--   schemas, legislative_votes and legislative_bill_cosponsors by their politician_id index) found one more:
--   essentials._dropped_ca0378_politicians_is_incumbent, 1 row, CA_0378's archive of a dropped column, left as is.
--   Not in backend/data/stance-source-baseline.json, duplicate-people-baseline.json or any other repo file except
--   migration 1496. The seated row holds 5,668 legislative_votes, 10 bill cosponsor rows, 1 id map row, 1 contact,
--   1 image and the Mayor term; none of them moves.
--
-- WHAT IT WRITES
--   politician_images    1 row DELETED: the duplicate's 'sourced' photo (the seated row already shows the same
--                        portrait as its one 'default' image; readers take type='default' LIMIT 1 with no order, so
--                        moving it would give two). Storage file kept.
--   politician_merges    1 row
--   politicians          1 row DELETED (the duplicate)
--
-- 🔴 PRIOR VALUES (read 2026-12-11)
--   deleted image 391056e3-b129-495c-ada6-4f8fb0b2c50a: politician_id 999d33c9…, type 'default', photo_license
--     'sourced', focal_point NULL,
--     url 'https://kxsdzaojfaibhuzmclfq.supabase.co/storage/v1/object/public/politician_photos/ut/351024.jpg' (1920x2400).
--   deleted duplicate 999d33c9-928e-4a25-83f7-2050d2484266: external_id -351024, full_name 'Marsha Judkins',
--     first_name 'Marsha', last_name 'Judkins', is_active false, is_vacant false, data_source 'ut-city-provo-mayor',
--     last_synced 2026-06-02 02:36:35.832729+00, created_at 2026-05-28 19:37:39.047+00,
--     photo_origin_url 'https://www.provo.gov/ImageRepository/Document?documentID=7141',
--     photo_custom_url 'https://kxsdzaojfaibhuzmclfq.supabase.co/storage/v1/object/public/politician_photos/ut/351024.jpg',
--     alternate_names '{}', the three *_manual_override flags false; every other column NULL.
--
-- No write to the seated row, office_terms, races or votes. Scope: Judkins only. The other nine retired cohort-A rows
-- of migration 1496 (Ogden, West Jordan, Salt Lake City, St. George, Layton, West Valley City, Orem, Sandy, Lehi) are
-- left as they are.
-- STATUS: APPLIED to prod 2026-12-11 (operator approval: Chris Andrews), every gate passed. Read back: one Marsha
--   Judkins row (a6225b20…, active), merge recorded, her 5,668 votes unchanged; check:stance-sources and
--   check:duplicate-people OK; drift 247 / 16 / 231 unflagged (baseline unchanged).
--   Dry run 2026-12-11: DELETE 1 image, INSERT 1 merge, DELETE 1 person; every gate passed; ROLLED
--   BACK; read back inside the run: one Marsha Judkins row (a6225b20…, active) with its one default portrait.
--   Tamper controls (one change each, each fired its own gate; files in
--   .planning/research/bill-history/followups/fu6-routes/judkins-controls/): duplicate first name -> pre (a); kept
--   row inactive -> pre (b); a contact row on the duplicate -> pre (c), naming the table; a cosponsor row on the
--   duplicate -> pre (d), naming the table; a second image on the kept row -> pre (e); duplicate not deleted ->
--   post (1); the kept portrait deleted -> post (2b). Not reached by a single change: pre (c2), post (1a), (1b), (2).
-- Apply with: node scripts/apply-migration-file.mjs migrations/CA_0733_ut_provo_merge_marsha_judkins_duplicate.sql
-- ROLLBACK: re-insert the duplicate from the prior values above, re-insert the image row, delete the
--   politician_merges row whose retired_id is 999d33c9….
-- IDEMPOTENT: a re-run after apply finds the merge recorded and the duplicate gone, and changes nothing.

BEGIN;

CREATE TEMP TABLE ca0733 ON COMMIT DROP AS
SELECT '999d33c9-928e-4a25-83f7-2050d2484266'::uuid AS dup,
       'a6225b20-2828-44af-a19b-4683bf3df7eb'::uuid AS keep,
       '9cced4d3-c4e8-448d-bcd4-fe8314ee8528'::uuid AS seat,
       '391056e3-b129-495c-ada6-4f8fb0b2c50a'::uuid AS dup_image,
       'https://kxsdzaojfaibhuzmclfq.supabase.co/storage/v1/object/public/politician_photos/ut/351024.jpg'::text AS dup_url,
       '4bb56339-3548-45fc-a9d1-6e1619d9e8bf'::uuid AS keep_image;

-- ── pre-flight ────────────────────────────────────────────────────────────────────────────────
DO $$
DECLARE n int; v_refs bigint; v_total bigint := 0; r record;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM essentials.politicians p JOIN ca0733 c ON p.id = c.dup) THEN
    IF EXISTS (SELECT 1 FROM essentials.politician_merges m JOIN ca0733 c ON m.retired_id = c.dup AND m.canonical_id = c.keep AND m.migration = 'CA_0733') THEN
      RAISE NOTICE 'CA_0733: already applied'; RETURN;
    END IF;
    RAISE EXCEPTION 'CA_0733 pre: duplicate row gone but no CA_0733 merge recorded';
  END IF;

  -- (a) the duplicate is the retired cohort-A Provo mayor row of migration 1496
  SELECT count(*) INTO n FROM essentials.politicians p JOIN ca0733 c ON p.id = c.dup
   WHERE p.full_name = 'Marsha Judkins' AND p.first_name = 'Marsha' AND p.last_name = 'Judkins' AND NOT p.is_active
     AND p.external_id = -351024 AND p.data_source = 'ut-city-provo-mayor' AND p.office_id IS NULL
     AND p.photo_custom_url = c.dup_url;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0733 pre (a): duplicate is not in the expected shape'; END IF;

  -- (b) the kept row is Marsha Judkins, active, the current holder of the Provo Mayor seat
  SELECT count(*) INTO n FROM essentials.politicians p JOIN ca0733 c ON p.id = c.keep
   WHERE p.full_name = 'Marsha Judkins' AND p.is_active AND p.data_source = 'ut-city-provo-mayor'
     AND EXISTS (SELECT 1 FROM essentials.office_current_holder h WHERE h.office_id = c.seat AND h.politician_id = p.id);
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0733 pre (b): kept row is not the seated Provo mayor'; END IF;

  -- (c) across EVERY foreign key into politicians, the duplicate holds exactly the one image row
  FOR r IN SELECT c.conrelid::regclass AS tbl, a.attname AS col
             FROM pg_constraint c JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
            WHERE c.confrelid = 'essentials.politicians'::regclass AND c.contype = 'f'
  LOOP
    EXECUTE format('SELECT count(*) FROM %s WHERE %I = $1', r.tbl, r.col) INTO v_refs USING '999d33c9-928e-4a25-83f7-2050d2484266'::uuid;
    IF v_refs > 0 AND NOT (r.tbl = 'essentials.politician_images'::regclass AND v_refs = 1) THEN
      RAISE EXCEPTION 'CA_0733 pre (c): duplicate has % unexpected row(s) in %.%', v_refs, r.tbl, r.col;
    END IF;
    v_total := v_total + v_refs;
  END LOOP;
  IF v_total <> 1 THEN RAISE EXCEPTION 'CA_0733 pre (c): duplicate has % keyed rows, expected 1 (the image)', v_total; END IF;
  SELECT count(*) INTO n FROM essentials.politician_images i JOIN ca0733 c ON i.id = c.dup_image AND i.politician_id = c.dup
   WHERE i.url = c.dup_url AND i.type = 'default' AND i.photo_license = 'sourced';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0733 pre (c2): the duplicate''s image row is not the one in the header'; END IF;

  -- (d) every UNKEYED uuid column named *politician_id: nothing on the duplicate but CA_0378's archive row.
  --     The two big tables are read through their politician_id index (equality on a uuid, no cast).
  FOR r IN SELECT format('%I.%I', n2.nspname, t.relname) AS tbl, a.attname AS col
             FROM pg_attribute a JOIN pg_class t ON t.oid = a.attrelid JOIN pg_namespace n2 ON n2.oid = t.relnamespace
            WHERE t.relkind IN ('r', 'p') AND NOT a.attisdropped AND a.atttypid = 'uuid'::regtype
              AND a.attname LIKE '%politician_id' AND n2.nspname NOT IN ('pg_catalog', 'information_schema')
              AND NOT EXISTS (SELECT 1 FROM pg_constraint k WHERE k.conrelid = t.oid AND k.contype = 'f'
                                AND k.confrelid = 'essentials.politicians'::regclass AND k.conkey[1] = a.attnum)
  LOOP
    EXECUTE format('SELECT count(*) FROM %s WHERE %I = $1', r.tbl, r.col) INTO v_refs USING '999d33c9-928e-4a25-83f7-2050d2484266'::uuid;
    IF v_refs > 0 AND NOT (r.tbl = 'essentials._dropped_ca0378_politicians_is_incumbent' AND v_refs = 1) THEN
      RAISE EXCEPTION 'CA_0733 pre (d): duplicate has % unkeyed row(s) in %.%', v_refs, r.tbl, r.col;
    END IF;
  END LOOP;

  -- (e) the kept row shows one image, the default press_use portrait
  SELECT count(*) INTO n FROM essentials.politician_images i JOIN ca0733 c ON i.politician_id = c.keep;
  IF n <> 1 OR NOT EXISTS (SELECT 1 FROM essentials.politician_images i JOIN ca0733 c ON i.id = c.keep_image AND i.politician_id = c.keep
                            AND i.type = 'default') THEN
    RAISE EXCEPTION 'CA_0733 pre (e): kept row holds % image rows, expected its one default portrait', n;
  END IF;
END $$;

-- ── writes ────────────────────────────────────────────────────────────────────────────────────
DELETE FROM essentials.politician_images i USING ca0733 c
 WHERE i.id = c.dup_image AND i.politician_id = c.dup;

INSERT INTO essentials.politician_merges (retired_id, canonical_id, retired_name, migration, evidence, moved)
SELECT c.dup, c.keep, 'Marsha Judkins', 'CA_0733',
       'Migration 1496 ruled the two Marsha Judkins rows one person: both held the one Provo, Utah Mayor seat (office 9cced4d3-c4e8-448d-bcd4-fe8314ee8528 kept, the duplicate office 800089a2-dbbf-4020-b4af-7b0ae288c6ed and its term deleted) and 1496 left this row retired. Both rows carry data_source ut-city-provo-mayor; both photos come from provo.gov (ImageRepository documentID=7141; /1292/About-Mayor-Judkins) and are the same portrait (compared 2026-12-11). The kept row is the one CA_0681 linked to her Utah House service (House 61) on the City''s mayor page and the Legislature''s 2024 roster.',
       jsonb_build_object('essentials.politician_images_deleted_from_retired', 1)
  FROM ca0733 c
 WHERE NOT EXISTS (SELECT 1 FROM essentials.politician_merges m WHERE m.retired_id = c.dup);

DELETE FROM essentials.politicians p USING ca0733 c
 WHERE p.id = c.dup AND NOT p.is_active
   AND NOT EXISTS (SELECT 1 FROM essentials.politician_images i WHERE i.politician_id = p.id);

-- ── post-verify (END STATE) ───────────────────────────────────────────────────────────────────
DO $$
DECLARE n int;
BEGIN
  -- (1) the duplicate and its image are gone and the merge is recorded
  SELECT count(*) INTO n FROM essentials.politicians p JOIN ca0733 c ON p.id = c.dup;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0733 post (1): duplicate row still exists'; END IF;
  SELECT count(*) INTO n FROM essentials.politician_images i JOIN ca0733 c ON i.id = c.dup_image OR i.politician_id = c.dup;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0733 post (1a): duplicate image row still exists'; END IF;
  SELECT count(*) INTO n FROM essentials.politician_merges m JOIN ca0733 c
      ON m.retired_id = c.dup AND m.canonical_id = c.keep AND m.migration = 'CA_0733' AND m.retired_name = 'Marsha Judkins';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0733 post (1b): merge not recorded'; END IF;

  -- (2) one Marsha Judkins row remains: the seated Provo mayor, with her one portrait
  SELECT count(*) INTO n FROM essentials.politicians p WHERE p.full_name = 'Marsha Judkins';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0733 post (2): % Marsha Judkins rows, expected 1', n; END IF;
  SELECT count(*) INTO n FROM essentials.politicians p JOIN ca0733 c ON p.id = c.keep
   WHERE p.is_active
     AND EXISTS (SELECT 1 FROM essentials.office_current_holder h WHERE h.office_id = c.seat AND h.politician_id = p.id)
     AND (SELECT count(*) FROM essentials.politician_images i WHERE i.politician_id = p.id) = 1
     AND EXISTS (SELECT 1 FROM essentials.politician_images i WHERE i.id = c.keep_image AND i.politician_id = p.id);
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0733 post (2b): kept row lost its seat or its portrait'; END IF;

  RAISE NOTICE 'CA_0733 OK: retired Marsha Judkins duplicate merged into the seated Provo mayor row';
END $$;

COMMIT;
