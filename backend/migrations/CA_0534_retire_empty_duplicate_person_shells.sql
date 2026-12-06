-- CA_0534_retire_empty_duplicate_person_shells.sql
-- Deactivate 13 EMPTY duplicate person rows flagged by check:duplicate-people. Each shell is a second active row for
-- a person who already has a full row; the shell holds nothing but a name. Same end state as CA_0227 / CA_0261:
-- the duplicate is deactivated with a note naming its twin; nothing is deleted.
--
-- Slot CA_0534 reserved via `npm run steward --prefix backend -- slot CA` (author: Chris Andrews).
-- No migration runner exists; this file records SQL applied by hand (pure DML).
-- ✅ APPLIED to prod 2026-12-05 (approval: Chris Andrews) with scripts/apply-migration-file.mjs; every guard passed and
--   check:duplicate-people was re-run after it (pairs only dropped, none added).
--
-- WHAT A SHELL IS. Eleven of the 13 come from one bulk insert: 411 rows with created_at exactly
-- 2026-05-22 17:10:27.439+00, source NULL, external_id NULL, data_source NULL. The other two are a sos_filing row
-- (Doug Fiefia, created 2026-06-01) and a bare row (Kevin Craig, 2026-05-22). Measured 2026-12-05 for every shell:
-- 0 rows in office_terms, race_candidates, politician_answers, politician_context, politician_sources, politician_images,
-- politician_contacts, quotes, meetings.speakers, zip_politicians, legislative_* and every other table that references
-- essentials.politicians by FK, and NULL party / source / urls / photo. A shell carries no fact that could make it a
-- different person, so the row it duplicates is the person. The pre-flight re-asserts that each shell is still empty.
--
-- THE PAIRS (shell -> twin; the twin's own record names the person):
--   04afc704 Lawrence Demoss  -> 006cec13 Lawrence J Demoss  Richland-Bean Blossom school board, Richland Twp (IN)
--   091c923c Hopi Stosberg    -> 73457c02 Hopi H Stosberg    Bloomington Common Council District 3 (IN)
--   101a4057 Tim Peck         -> a9233775 Timothy Peck       2026 IN-9 candidate; FEC H4IN09163 "PECK, TIMOTHY",
--                                                            New Washington IN; his race row reads "Tim Peck"
--   a42744c4 Noelle Conyer    -> 125c4d54 Noelle M Conyer    Ellettsville Town Clerk/Treasurer (IN)
--   14166b49 Jay Thrasher     -> 6caa511c Jay M Thrasher     Richland Township Board, Monroe Co (IN); race rows "Jay Thrasher"
--   18d6f09f Dwight Williams  -> aeaf9686 Dwight A Williams  Gary City Council District 6 (IN)
--   536512af Kenny Bryant     -> 664899b9 Kenny L Bryant     Washington Township Board, Monroe Co (IN)
--   fd6ea4fe David Willibey   -> 53a867be David B Willibey   Richland Township Board, Monroe Co (IN); race rows "David Willibey"
--   7b574d95 Jerry Ayers      -> ad773a1b Jerry W Ayers      Washington Township Board, Monroe Co (IN); race rows "Jerry Ayers"
--   89ef426b Ruben Marte'     -> b8d4f904 Ruben D Marte      Monroe County Sheriff (IN); race rows "Ruben Marte"
--   e4e0051a Sean Hall        -> c2e83228 Sean P Hall        Salt Creek Township Board, Monroe Co (IN)
--   9a83c931 Kevin Craig      -> 2d6a4519 Kevin Craig        2026 MO-7 Libertarian candidate; FEC H4MO07107 "CRAIG, KEVIN"
--   ddca5584 Doug Fiefia      -> 01eac4cc Doug Fiefia        Utah House District 48; Senate District 18 from 2027-01-01
--
-- WHAT IT WRITES.
--   1. The twin's alternate_names gains the shell's spelling where it differs from the twin's full_name, so a search
--      for the short form still finds the person (the CC_0554 practice). For "Ruben Marte'" the stray apostrophe is
--      dropped and "Ruben Marte" (the name on his 2026 ballot rows) is added. Demoss, Craig and Fiefia gain nothing
--      beyond what CC_0554 would add (Craig / Fiefia are identical spellings).
--      🔴 PRIOR VALUES: alternate_names on all 13 twins was '{}' (empty array), measured 2026-12-05.
--   2. The shell is deactivated (is_active = false) with a note naming its twin.
--
-- NOT CHANGED: anything on the twins except alternate_names; no seat, term, race, answer, photo or source moves
--   (there is nothing on the shells to move).
--
-- ROLLBACK: set alternate_names = '{}' on the 13 twins; set is_active = true on the 13 shells and remove their
--   CA_0534 note.
-- IDEMPOTENT: every step is guarded on its pre-image; a re-run changes nothing and every gate still passes.

BEGIN;

CREATE TEMP TABLE _shell (shell uuid PRIMARY KEY, twin uuid UNIQUE NOT NULL, shell_name text NOT NULL,
                          twin_name text NOT NULL, alias text) ON COMMIT DROP;
INSERT INTO _shell VALUES
  ('04afc704-a4eb-42f7-bae4-dcacd6490e09', '006cec13-0c52-46b2-a509-703826a0f06b', 'Lawrence Demoss', 'Lawrence J Demoss', 'Lawrence Demoss'),
  ('091c923c-0141-47c1-bf51-f9c6617eed60', '73457c02-d058-44cb-ac56-c5120284553b', 'Hopi Stosberg',   'Hopi H Stosberg',   'Hopi Stosberg'),
  ('101a4057-f3e4-4345-a5f9-92722049fb53', 'a9233775-b8af-423e-aea6-734c2855e5ac', 'Tim Peck',        'Timothy Peck',      'Tim Peck'),
  ('a42744c4-d87e-48b4-aa2c-98b9744601a0', '125c4d54-6b38-4ccc-a05c-b119f1ea34de', 'Noelle Conyer',   'Noelle M Conyer',   'Noelle Conyer'),
  ('14166b49-c09e-4792-8300-e622b2e0acb2', '6caa511c-7051-4974-b86f-f112ca3ada2b', 'Jay Thrasher',    'Jay M Thrasher',    'Jay Thrasher'),
  ('18d6f09f-69f7-454a-b2a3-8924fe0f1fb2', 'aeaf9686-bb46-4c9e-be64-38b86688f30b', 'Dwight Williams', 'Dwight A Williams', 'Dwight Williams'),
  ('536512af-e485-40a5-baf9-eb0ec63d6d97', '664899b9-9002-410b-b42a-40dbaf050d12', 'Kenny Bryant',    'Kenny L Bryant',    'Kenny Bryant'),
  ('fd6ea4fe-e8a3-42fc-ba3c-3d9ff1ae1665', '53a867be-2009-4139-aca4-6371dd05cb6a', 'David Willibey',  'David B Willibey',  'David Willibey'),
  ('7b574d95-952c-476a-b2eb-b9f1493c090c', 'ad773a1b-a007-4b7f-a1fe-2091db751d0d', 'Jerry Ayers',     'Jerry W Ayers',     'Jerry Ayers'),
  ('89ef426b-e838-4b0d-8c43-e299384c0ea5', 'b8d4f904-23c8-4baa-8426-fbc44aafdf88', 'Ruben Marte''',   'Ruben D Marte',     'Ruben Marte'),
  ('e4e0051a-d7ef-462a-8e1a-24ffda9b3573', 'c2e83228-1f15-4fb6-a1a2-8b11714afe4c', 'Sean Hall',       'Sean P Hall',       'Sean Hall'),
  ('9a83c931-0295-40a9-aaa3-95eb10e1c236', '2d6a4519-d5fe-4c11-9fca-00ee0b31cac6', 'Kevin Craig',     'Kevin Craig',       NULL),
  ('ddca5584-3a27-48d4-9b1a-92af7a47573f', '01eac4cc-d6f2-4b33-ab5f-c3d4d2b93dc0', 'Doug Fiefia',     'Doug Fiefia',       NULL);

-- ─── Pre-flight ──────────────────────────────────────────────────────────────────────────────────
DO $$
DECLARE v_n int; r record;
BEGIN
  SELECT count(*) INTO v_n FROM _shell; IF v_n <> 13 THEN RAISE EXCEPTION 'PRE: % pairs, expected 13', v_n; END IF;

  -- names are the reviewed ones; twins are active
  SELECT count(*) INTO v_n FROM _shell s JOIN essentials.politicians p ON p.id = s.shell AND p.full_name = s.shell_name;
  IF v_n <> 13 THEN RAISE EXCEPTION 'PRE: % of 13 shells carry their reviewed name', v_n; END IF;
  SELECT count(*) INTO v_n FROM _shell s JOIN essentials.politicians p ON p.id = s.twin AND p.full_name = s.twin_name AND p.is_active;
  IF v_n <> 13 THEN RAISE EXCEPTION 'PRE: % of 13 twins are active with their reviewed name', v_n; END IF;

  -- every shell is still empty: nothing in any table that references a politician
  FOR r IN SELECT s.shell, s.shell_name FROM _shell s LOOP
    SELECT (SELECT count(*) FROM essentials.office_terms               WHERE politician_id = r.shell)
         + (SELECT count(*) FROM essentials.race_candidates            WHERE politician_id = r.shell)
         + (SELECT count(*) FROM essentials.politician_images          WHERE politician_id = r.shell)
         + (SELECT count(*) FROM essentials.politician_contacts        WHERE politician_id = r.shell)
         + (SELECT count(*) FROM essentials.politician_name_aliases    WHERE politician_id = r.shell)
         + (SELECT count(*) FROM essentials.quotes                     WHERE politician_id = r.shell)
         + (SELECT count(*) FROM essentials.addresses                  WHERE politician_id = r.shell)
         + (SELECT count(*) FROM essentials.degrees                    WHERE politician_id = r.shell)
         + (SELECT count(*) FROM essentials.experiences                WHERE politician_id = r.shell)
         + (SELECT count(*) FROM essentials.identifiers                WHERE politician_id = r.shell)
         + (SELECT count(*) FROM essentials.zip_politicians            WHERE politician_id = r.shell)
         + (SELECT count(*) FROM essentials.legislative_politician_id_map WHERE politician_id = r.shell)
         + (SELECT count(*) FROM essentials.legislative_service        WHERE politician_id = r.shell)
         + (SELECT count(*) FROM essentials.legislative_sponsorships   WHERE politician_id = r.shell)
         + (SELECT count(*) FROM essentials.legislative_bill_cosponsors WHERE politician_id = r.shell)
         + (SELECT count(*) FROM (SELECT 1 FROM essentials.legislative_votes WHERE politician_id = r.shell LIMIT 1) lv)
         + (SELECT count(*) FROM transparent_motivations.politician_sources WHERE essentials_politician_id = r.shell)
         + (SELECT count(*) FROM transparent_motivations.fec_candidate_ids  WHERE politician_id = r.shell)
         + (SELECT count(*) FROM transparent_motivations.fec_pac_career     WHERE politician_id = r.shell)
         + (SELECT count(*) FROM inform.politician_answers             WHERE politician_id = r.shell)
         + (SELECT count(*) FROM inform.politician_context             WHERE politician_id = r.shell)
         + (SELECT count(*) FROM inform.politician_context_evidence    WHERE politician_id = r.shell)
         + (SELECT count(*) FROM inform.evidence_items                 WHERE politician_id = r.shell)
         + (SELECT count(*) FROM inform.stance_research_review         WHERE politician_id = r.shell)
         + (SELECT count(*) FROM inform.topic_research_outcomes        WHERE politician_id = r.shell)
         + (SELECT count(*) FROM inform.own_words_passages             WHERE politician_id = r.shell)
         + (SELECT count(*) FROM meetings.speakers                     WHERE politician_id = r.shell)
      INTO v_n;
    IF v_n <> 0 THEN RAISE EXCEPTION 'PRE: shell % (%) is no longer empty: % referencing row(s)', r.shell, r.shell_name, v_n; END IF;
  END LOOP;
  SELECT count(*) INTO v_n FROM essentials.politicians p JOIN _shell s ON s.shell = p.id
   WHERE p.party IS NOT NULL OR p.source IS NOT NULL OR p.external_id IS NOT NULL OR p.photo_origin_url IS NOT NULL
      OR p.photo_custom_url IS NOT NULL OR coalesce(array_length(p.urls, 1), 0) > 0;
  IF v_n <> 0 THEN RAISE EXCEPTION 'PRE: % shell(s) carry an identity field (party/source/external_id/photo/url)', v_n; END IF;

  -- twins' alternate_names: empty (first run) or exactly the alias (re-run)
  SELECT count(*) INTO v_n FROM _shell s JOIN essentials.politicians p ON p.id = s.twin
   WHERE NOT (coalesce(p.alternate_names, ARRAY[]::text[]) = ARRAY[]::text[]
              OR (s.alias IS NOT NULL AND p.alternate_names = ARRAY[s.alias]));
  IF v_n <> 0 THEN RAISE EXCEPTION 'PRE: % twin(s) have alternate_names outside the reviewed pre-image', v_n; END IF;

  RAISE NOTICE 'CA_0534 pre-flight OK';
END $$;

-- ─── 1. The twin keeps the shell's spelling as an alternate name ─────────────────────────────────
UPDATE essentials.politicians p
   SET alternate_names = ARRAY[s.alias]
  FROM _shell s
 WHERE p.id = s.twin AND s.alias IS NOT NULL AND coalesce(p.alternate_names, ARRAY[]::text[]) = ARRAY[]::text[];

-- ─── 2. Deactivate the shells ────────────────────────────────────────────────────────────────────
UPDATE essentials.politicians d
   SET is_active = false,
       notes = COALESCE(d.notes, ARRAY[]::text[]) || ('CA_0534 (2026-12-05): EMPTY DUPLICATE of ' || s.twin::text
               || ' (' || s.twin_name || '), found by check:duplicate-people. This row held no term, race, answer, source, '
               || 'photo or other data. Deactivated, not deleted.')::text
  FROM _shell s
 WHERE d.id = s.shell AND d.is_active;

-- ─── Post-verify ─────────────────────────────────────────────────────────────────────────────────
DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM essentials.politicians d JOIN _shell s ON s.shell = d.id
   WHERE NOT d.is_active AND (SELECT count(*) FROM unnest(d.notes) x WHERE x LIKE 'CA_0534 (2026-12-05): EMPTY DUPLICATE of%') = 1;
  IF v_n <> 13 THEN RAISE EXCEPTION 'POST: % of 13 shells inactive with exactly one CA_0534 note', v_n; END IF;

  SELECT count(*) INTO v_n FROM essentials.politicians p JOIN _shell s ON s.twin = p.id
   WHERE p.is_active
     AND ((s.alias IS NULL     AND coalesce(p.alternate_names, ARRAY[]::text[]) = ARRAY[]::text[])
       OR (s.alias IS NOT NULL AND p.alternate_names = ARRAY[s.alias]));
  IF v_n <> 13 THEN RAISE EXCEPTION 'POST: % of 13 twins active with the expected alternate_names', v_n; END IF;

  RAISE NOTICE 'CA_0534 applied: 13 empty duplicate rows deactivated; 11 twins gained an alternate name';
END $$;

COMMIT;
