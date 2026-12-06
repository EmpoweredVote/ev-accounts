-- CA_0535_merge_ca_local_duplicate_person_rows.sql
-- Identity merge of 10 California person pairs flagged by check:duplicate-people. In each pair one row is the
-- person's official record (a seat, or a ballot row) and the other holds only a campaign-finance link or a single
-- race row. What hangs on the duplicate moves to the twin; the duplicate is deactivated with a note. Same pattern as
-- CA_0227 / CA_0261. Nothing is deleted. No inform.* row is touched (none of the 10 duplicates holds an answer).
--
-- Slot CA_0535 reserved via `npm run steward --prefix backend -- slot CA` (author: Chris Andrews).
-- No migration runner exists; this file records SQL applied by hand (pure DML).
-- ✅ APPLIED to prod 2026-12-05 (approval: Chris Andrews) with scripts/apply-migration-file.mjs; every guard passed and
--   check:duplicate-people was re-run after it (pairs only dropped, none added).
--
-- THE PAIRS (duplicate -> twin) AND THE EVIDENCE (official sources, read 2026-12-05):
--  1. 408224f0 "Dan Cayem" -> 05e42e3c "Daniel Cayem", Glendora USD Trustee Area 4.
--     Duplicate holds la_county_netfile 1468367, committee "Dan Cayem for School Board 2024".
--     glendora.k12.ca.us board page: "Daniel Cayem Board Clerk First Elected 2024, term expires 12/2028 Trustee Area
--     No. 4 Dr. Dan Cayem is a licensed psychologist ...".
--  2. 6b41a3e1 "Ken Petersen" -> 59b23844 "Kenneth J. Petersen", SCV Water Agency Division 3.
--     Duplicate holds la_county_netfile 1472786, "Ken Petersen for Water Board 2024". yourscvwater.com: "Kenneth J.
--     Petersen, P.E. - Director"; his 2026 ballot row (RR/CC 4348) reads "Kenneth "Ken" Petersen".
--  3. 7e182df3 "Jose M Rios" -> e06d325b "Jose M. Rios", Norwalk-La Mirada USD Trustee Area 3.
--     Duplicate holds la_county_netfile 1431461, "Jose M Rios for school board 2024". nlmusd.org: "JOSE M. RIOS /
--     BOARD MEMBER / TRUSTEE AREA 3 / TERM: 2024-28".
--  4. e54f6ad7 "Gina Ramirez" -> 81917154 "Gina Almanza-Ramirez", Little Lake City SD Trustee Area 5 (term ended
--     2026-05-10 per CA_0158's row). Duplicate holds la_county_netfile 1428774, "Gina Ramirez for Little Lake City
--     School Board 2024" — the same board and the same 2024 election that seated her. llcsd.net now lists Trustee
--     Area 5 as "Vacant"; LLCSD Resolution 26-084 (2026-05-26) calls an election for the rest of that term.
--  5. fa143456 "Maria G. Lopez" -> 88216292 "Maria G. Lopez", Lynwood USD. Duplicate holds la_county_netfile 1301532,
--     "Campaign to Elect Maria G. Lopez for School Board 2024". mylusd.org: "Maria G. Lopez - Vice President"; RR/CC
--     Nov 2024 list (election 4324): "*MARIA G. LÓPEZ ... Governing Board Member, Lynwood Unified School District".
--     (Maria Isabel López, Long Beach USD District 1, is a DIFFERENT person — see the baseline notes.)
--  6. 8d51edfa "Kim Repecka" -> 92929f0b "Kimberly Repecka", LA County Superior Court. Duplicate holds
--     la_county_netfile 1464570, "Kim Repecka for Judge 2024". RR/CC Mar 2024 list (election 4316), Superior Court
--     Office No. 124: "KIMBERLY REPECKA ... E-MAIL - kim.repecka@gmail.com / Deputy Public Defender".
--  7. 3027f573 "Jose Gonzalez" -> 5b0b5b19 "Jose R. Gonzalez", 2026 Cudahy City Council candidate. Duplicate holds
--     la_county_netfile 1451891 ("Jose Gonzalez 4 Water Board 2022") and 1473164 ("... 2024"). The 1451891 Form 410
--     termination (lavote.gov AB2151 folder, WRD) names "Jose Gonzalez ... Director: Water Replenishment District 4";
--     the RR/CC Nov 2022 list prints "JOSE R. GONZALEZ / 4116 FLOWER ST ... Executive/Vice-Mayor/Educator / CUDAHY, CA
--     90201" for WRD Division 4. The 1473164 Form 497 is filed under Central Basin MWD, whose Division 1 includes
--     Cudahy (centralbasin.org), and the Nov 2024 list has "JOSE R. GONZALEZ / Technologist/Mayor/Businessman" there.
--     The 2026 Cudahy list (cityofcudahyca.gov DocumentCenter 2610): "Jose R. Gonzalez ... Qualified as a Candidate".
--  8. 95860909 "David Argudo" -> b90cc4e4 "David E. Argudo", City of La Puente council member.
--     lapuente.org: "David E. Argudo Council Member Term: Nov 5, 2024 – Nov 7, 2028". lapuentewater.com: "David E.
--     Argudo Director Term: 2024 - 2028". RR/CC Nov 2024 list: "*DAVID E. ARGUDO 15835 E MAIN ST ... Board of
--     Directors, La Puente Valley County Water District ... LA PUENTE, CA 91744"; RR/CC Nov 2018 list, La Puente City
--     council: "DAVID E. ARGUDO CEO/Councilmember/Businessman". One La Puente man holding both seats.
--     Duplicate holds: the La Puente Valley CWD director term 2c58eb7a, the 2026 LA County Supervisor D1 race row
--     8c826134, and la_county_netfile 1432531 ("David Argudo for La Puente Valley County Water District 2024").
--  9. 28411ed8 "Rob Lucero" -> cad0a17b "Robert George Lucero Jr.", 2026 CA-34 candidate. Duplicate holds
--     fec_house H6CA34294 (politician_sources, fec_candidate_ids, fec_pac_career). FEC: "LUCERO, ROB", CA-34, Los
--     Angeles. CA SOS Certified List of Candidates (2026-03-26), U.S. Representative District 34: "Robert George
--     Lucero Jr. Democratic / Housing Construction Advocate" — the only Lucero in that contest.
-- 10. cb370677 "Anna M. Caballero" -> 8b15f324 "Anna Caballero", State Senator SD14 (16 compass answers). Duplicate
--     holds the 2026 State Treasurer primary race row 41384741. CA SOS Certified List (2026-03-26), Treasurer: "Anna M.
--     Caballero Democratic / California State Senator".
--
-- WHAT MOVES: 10 politician_sources rows (contributions and committees follow the source row by its id), 1
--   fec_candidate_ids row, 1 fec_pac_career row, 1 office_terms row (Argudo's water-board term, dates untouched), 2
--   race_candidates rows. finance_summary is copied to the twin where the twin has none (8 netfile duplicates).
--   The race rows keep their own full_name (the name filed under). The race_candidate_mirror_data trigger writes
--   nothing: both receiving twins (b90cc4e4, 8b15f324) already have an image and a photo_custom_url.
--   The twin's alternate_names gains the duplicate's spelling where it differs.
--   🔴 PRIOR VALUES: finance_summary was NULL on all 10 twins; alternate_names was '{}' on 8 of them (measured
--   2026-12-05). Gina Almanza-Ramirez ({'Gina Ramirez','Gina L. Almanza-Ramirez'}) and Maria G. Lopez ({'Maria G. López'})
--   already carry their spellings and are not written.
-- NOT MOVED: politician_images (each row keeps its own, as CA_0229 / CA_0261 do). Measured 2026-12-05: the duplicates
--   hold nothing else (0 answers, context, quotes, contacts, aliases, evidence, speakers, legislative rows).
--
-- ROLLBACK: re-point each moved row (ids in _src and the literals below) back to its duplicate; strip the ' | merged onto' suffix
--   from term 2c58eb7a; set finance_summary NULL on the 10 twins and alternate_names '{}' on the 8 written; set the duplicates
--   is_active = true and remove their CA_0535 note.
-- IDEMPOTENT: every step is guarded on its pre-image; a re-run changes nothing and every gate still passes.

BEGIN;

CREATE TEMP TABLE _pair (dup uuid PRIMARY KEY, keep uuid UNIQUE NOT NULL, dup_name text, keep_name text, alias text)
  ON COMMIT DROP;
INSERT INTO _pair VALUES
  ('408224f0-7405-4ed5-99da-694a56941c7b', '05e42e3c-3510-479d-b00f-f557dbb272f5', 'Dan Cayem',         'Daniel Cayem',             'Dan Cayem'),
  ('6b41a3e1-a79d-4589-a1bf-d616f754b8d2', '59b23844-46ec-5224-80aa-a861a55f1f74', 'Ken Petersen',      'Kenneth J. Petersen',      'Ken Petersen'),
  ('7e182df3-32e1-47df-a855-bbb60941bdb9', 'e06d325b-1a12-4ff9-a87e-18a73c2c233a', 'Jose M Rios',       'Jose M. Rios',             NULL),
  ('e54f6ad7-900d-46eb-bdd6-19d0028b176b', '81917154-ced7-5743-8d63-f2ecfb15c29d', 'Gina Ramirez',      'Gina Almanza-Ramirez',     NULL),
  ('fa143456-4ab3-4d2b-923b-be2b01835cb4', '88216292-7a3c-4e49-ac4a-722a1b3764e4', 'Maria G. Lopez',    'Maria G. Lopez',           NULL),
  ('8d51edfa-596b-4fb4-9069-6a4f3ef0b0e9', '92929f0b-934b-40fe-b97b-aa98a70cb14c', 'Kim Repecka',       'Kimberly Repecka',         'Kim Repecka'),
  ('3027f573-6851-4746-989d-13b08cb55d81', '5b0b5b19-3fe0-44da-becb-c607e1291707', 'Jose Gonzalez',     'Jose R. Gonzalez',         'Jose Gonzalez'),
  ('95860909-eb07-4ed4-bea1-54081d92ce8d', 'b90cc4e4-57f3-41b2-9a19-64c218164466', 'David Argudo',      'David E. Argudo',          'David Argudo'),
  ('28411ed8-614d-4da0-b3e5-fde6084e4a21', 'cad0a17b-1c71-4c4e-9c45-c20c0eaac9d7', 'Rob Lucero',        'Robert George Lucero Jr.', 'Rob Lucero'),
  ('cb370677-36db-44b0-ae74-ebb6ae4a3d33', '8b15f324-ed8b-4cc9-92b4-fdaf07896b20', 'Anna M. Caballero', 'Anna Caballero',           'Anna M. Caballero');

-- the reviewed source rows (all move)
CREATE TEMP TABLE _src (id uuid PRIMARY KEY, dup uuid NOT NULL, sys text, ext text) ON COMMIT DROP;
INSERT INTO _src VALUES
  ('1dbea4d0-ec5a-4a3f-b6e8-b8b75db561b1', '408224f0-7405-4ed5-99da-694a56941c7b', 'la_county_netfile', '1468367'),
  ('e901c2b7-394e-40c1-86d4-8785105b4705', '6b41a3e1-a79d-4589-a1bf-d616f754b8d2', 'la_county_netfile', '1472786'),
  ('2a5302c1-dda9-47d5-84fe-6231c604933d', '7e182df3-32e1-47df-a855-bbb60941bdb9', 'la_county_netfile', '1431461'),
  ('11eb50f3-59b5-4bb7-8589-5d522206d727', 'e54f6ad7-900d-46eb-bdd6-19d0028b176b', 'la_county_netfile', '1428774'),
  ('fbb5ad55-4247-4b85-9c9b-e730c54c3c74', 'fa143456-4ab3-4d2b-923b-be2b01835cb4', 'la_county_netfile', '1301532'),
  ('93a4fe64-3170-4914-9f96-79cb6de62bcb', '8d51edfa-596b-4fb4-9069-6a4f3ef0b0e9', 'la_county_netfile', '1464570'),
  ('8e5cc476-a93e-450b-bbdb-53d4a601e1dd', '3027f573-6851-4746-989d-13b08cb55d81', 'la_county_netfile', '1451891'),
  ('9c4e880e-6866-4333-90ad-d65b4152ff3f', '3027f573-6851-4746-989d-13b08cb55d81', 'la_county_netfile', '1473164'),
  ('1930f1d2-5200-4a18-8a0f-218119aa1f2a', '95860909-eb07-4ed4-bea1-54081d92ce8d', 'la_county_netfile', '1432531'),
  ('e7f8cfab-b0dd-4329-8a43-1710a0c408f5', '28411ed8-614d-4da0-b3e5-fde6084e4a21', 'fec_house',         'H6CA34294');

CREATE TEMP TABLE _plan ON COMMIT DROP AS SELECT dup AS politician_id FROM _pair UNION SELECT keep FROM _pair;

-- ─── Pre-flight ──────────────────────────────────────────────────────────────────────────────────
DO $$
DECLARE v_n int; r record;
BEGIN
  SELECT count(*) INTO v_n FROM _pair pr
    JOIN essentials.politicians d ON d.id = pr.dup  AND d.full_name = pr.dup_name
    JOIN essentials.politicians k ON k.id = pr.keep AND k.full_name = pr.keep_name AND k.is_active;
  IF v_n <> 10 THEN RAISE EXCEPTION 'PRE: % of 10 pairs carry their reviewed names with an active twin', v_n; END IF;

  -- sources: each on its duplicate (first run) or its twin (re-run); nothing else on the duplicates
  SELECT count(*) INTO v_n FROM _src s JOIN _pair pr ON pr.dup = s.dup
    JOIN transparent_motivations.politician_sources ps ON ps.id = s.id AND ps.source_system = s.sys AND ps.external_id = s.ext
     AND ps.essentials_politician_id IN (pr.dup, pr.keep);
  IF v_n <> 10 THEN RAISE EXCEPTION 'PRE: % of 10 reviewed source rows found on their pair', v_n; END IF;
  SELECT count(*) INTO v_n FROM transparent_motivations.politician_sources ps JOIN _pair pr ON pr.dup = ps.essentials_politician_id
   WHERE ps.id NOT IN (SELECT id FROM _src);
  IF v_n <> 0 THEN RAISE EXCEPTION 'PRE: % unreviewed source row(s) on the duplicates', v_n; END IF;
  -- no collision on the twin's (system, external_id) unique index
  SELECT count(*) INTO v_n FROM _src s JOIN _pair pr ON pr.dup = s.dup
    JOIN transparent_motivations.politician_sources ps ON ps.essentials_politician_id = pr.keep AND ps.source_system = s.sys
     AND ps.external_id = s.ext AND ps.id <> s.id;
  IF v_n <> 0 THEN RAISE EXCEPTION 'PRE: % source(s) would collide on the twin', v_n; END IF;

  -- terms and races: exactly the reviewed ones
  SELECT count(*) INTO v_n FROM essentials.office_terms WHERE politician_id IN (SELECT dup FROM _pair) AND id <> '2c58eb7a-1366-476d-be47-703288f5ac51';
  IF v_n <> 0 THEN RAISE EXCEPTION 'PRE: % unreviewed office_terms row(s) on the duplicates', v_n; END IF;
  SELECT count(*) INTO v_n FROM essentials.office_terms
   WHERE id = '2c58eb7a-1366-476d-be47-703288f5ac51' AND office_id = '58e97143-61ef-53f0-b8f2-0bc00cbc4268'
     AND politician_id IN ('95860909-eb07-4ed4-bea1-54081d92ce8d', 'b90cc4e4-57f3-41b2-9a19-64c218164466');
  IF v_n <> 1 THEN RAISE EXCEPTION 'PRE: the Argudo water-board term is not on the pair'; END IF;
  SELECT count(*) INTO v_n FROM essentials.race_candidates WHERE politician_id IN (SELECT dup FROM _pair)
     AND id NOT IN ('8c826134-6c3f-480a-914f-02eeda32f0d8', '41384741-37e3-4e16-8282-9775619ae941');
  IF v_n <> 0 THEN RAISE EXCEPTION 'PRE: % unreviewed race row(s) on the duplicates', v_n; END IF;
  SELECT count(*) INTO v_n FROM essentials.race_candidates
   WHERE (id = '8c826134-6c3f-480a-914f-02eeda32f0d8' AND politician_id IN ('95860909-eb07-4ed4-bea1-54081d92ce8d', 'b90cc4e4-57f3-41b2-9a19-64c218164466'))
      OR (id = '41384741-37e3-4e16-8282-9775619ae941' AND politician_id IN ('cb370677-36db-44b0-ae74-ebb6ae4a3d33', '8b15f324-ed8b-4cc9-92b4-fdaf07896b20'));
  IF v_n <> 2 THEN RAISE EXCEPTION 'PRE: % of 2 reviewed race rows on their pair', v_n; END IF;

  -- FEC side tables: only Lucero's; the twin holds none
  SELECT count(*) INTO v_n FROM transparent_motivations.fec_candidate_ids WHERE politician_id IN (SELECT dup FROM _pair)
     AND NOT (politician_id = '28411ed8-614d-4da0-b3e5-fde6084e4a21' AND fec_candidate_id = 'H6CA34294');
  IF v_n <> 0 THEN RAISE EXCEPTION 'PRE: % unreviewed fec_candidate_ids row(s)', v_n; END IF;
  SELECT count(*) INTO v_n FROM transparent_motivations.fec_pac_career WHERE politician_id IN (SELECT dup FROM _pair)
     AND politician_id <> '28411ed8-614d-4da0-b3e5-fde6084e4a21';
  IF v_n <> 0 THEN RAISE EXCEPTION 'PRE: % unreviewed fec_pac_career row(s)', v_n; END IF;
  SELECT count(*) INTO v_n FROM transparent_motivations.fec_pac_career WHERE politician_id = 'cad0a17b-1c71-4c4e-9c45-c20c0eaac9d7';
  SELECT v_n + count(*) INTO v_n FROM transparent_motivations.fec_candidate_ids WHERE politician_id = 'cad0a17b-1c71-4c4e-9c45-c20c0eaac9d7'
     AND fec_candidate_id <> 'H6CA34294';
  IF v_n NOT IN (0, 1) THEN RAISE EXCEPTION 'PRE: Lucero twin already holds other FEC rows'; END IF;

  -- nothing else hangs on the duplicates
  FOR r IN SELECT dup, dup_name FROM _pair LOOP
    SELECT (SELECT count(*) FROM inform.politician_answers          WHERE politician_id = r.dup)
         + (SELECT count(*) FROM inform.politician_context          WHERE politician_id = r.dup)
         + (SELECT count(*) FROM inform.politician_context_evidence WHERE politician_id = r.dup)
         + (SELECT count(*) FROM inform.evidence_items              WHERE politician_id = r.dup)
         + (SELECT count(*) FROM inform.stance_research_review      WHERE politician_id = r.dup)
         + (SELECT count(*) FROM inform.topic_research_outcomes     WHERE politician_id = r.dup)
         + (SELECT count(*) FROM essentials.quotes                  WHERE politician_id = r.dup)
         + (SELECT count(*) FROM essentials.politician_contacts     WHERE politician_id = r.dup)
         + (SELECT count(*) FROM essentials.politician_name_aliases WHERE politician_id = r.dup)
         + (SELECT count(*) FROM essentials.legislative_politician_id_map WHERE politician_id = r.dup)
         + (SELECT count(*) FROM essentials.zip_politicians         WHERE politician_id = r.dup)
         + (SELECT count(*) FROM meetings.speakers                  WHERE politician_id = r.dup)
      INTO v_n;
    IF v_n <> 0 THEN RAISE EXCEPTION 'PRE: duplicate % (%) holds % row(s) this file does not move', r.dup, r.dup_name, v_n; END IF;
  END LOOP;

  -- twins: finance_summary NULL (first run) or equal to the duplicate's (re-run); alternate_names empty or the alias
  SELECT count(*) INTO v_n FROM _pair pr JOIN essentials.politicians k ON k.id = pr.keep JOIN essentials.politicians d ON d.id = pr.dup
   WHERE NOT (k.finance_summary IS NULL OR k.finance_summary = d.finance_summary)
      OR (pr.alias IS NOT NULL
          AND NOT (coalesce(k.alternate_names, ARRAY[]::text[]) = ARRAY[]::text[] OR k.alternate_names = ARRAY[pr.alias]));
  IF v_n <> 0 THEN RAISE EXCEPTION 'PRE: % twin(s) outside the reviewed finance_summary / alternate_names pre-image', v_n; END IF;

  -- the two race-row twins already have an image (so the mirror trigger writes nothing)
  SELECT count(*) INTO v_n FROM essentials.politicians k
   WHERE k.id IN ('b90cc4e4-57f3-41b2-9a19-64c218164466', '8b15f324-ed8b-4cc9-92b4-fdaf07896b20') AND coalesce(k.photo_custom_url, '') <> ''
     AND EXISTS (SELECT 1 FROM essentials.politician_images i WHERE i.politician_id = k.id);
  IF v_n <> 2 THEN RAISE EXCEPTION 'PRE: a race-row twin lacks its photo or image'; END IF;

  RAISE NOTICE 'CA_0535 pre-flight OK';
END $$;

-- ─── 1. Campaign-finance links and FEC side tables ───────────────────────────────────────────────
UPDATE transparent_motivations.politician_sources ps
   SET essentials_politician_id = pr.keep, updated_at = now()
  FROM _src s JOIN _pair pr ON pr.dup = s.dup
 WHERE ps.id = s.id AND ps.essentials_politician_id = pr.dup;

UPDATE transparent_motivations.fec_candidate_ids SET politician_id = 'cad0a17b-1c71-4c4e-9c45-c20c0eaac9d7', updated_at = now()
 WHERE politician_id = '28411ed8-614d-4da0-b3e5-fde6084e4a21' AND fec_candidate_id = 'H6CA34294';
UPDATE transparent_motivations.fec_pac_career SET politician_id = 'cad0a17b-1c71-4c4e-9c45-c20c0eaac9d7'
 WHERE politician_id = '28411ed8-614d-4da0-b3e5-fde6084e4a21';

-- ─── 2. Argudo's water-board term (incumbency guard around the office_terms write) ──────────────

-- ▼▼ BLOCK A — PASTE BEFORE YOUR FIRST WRITE TO essentials.office_terms ▼▼

-- @incumbency-decision: gated — re-points one La Puente Valley CWD director term (dates untouched) from the duplicate David Argudo row to the David E. Argudo twin; his LA County Supervisor D1 race row moves in the same file

-- Snapshot what the cached column says, and what office_terms says, for every race row belonging to
-- a person this migration touches. `expected` is reconcile-incumbency.mjs's own SQL.
--
-- ⚠ KEEP THE `expected` EXPRESSION AND THE THREE WHERE CLAUSES CHARACTER-IDENTICAL TO THE SCRIPT
-- (backend/scripts/reconcile-incumbency.mjs, computeIncumbencyDrift). If they drift apart, this
-- passes while CI fails, which is worse than having no guard — you would then believe the question
-- had been asked.
CREATE TEMP TABLE incumbency_before ON COMMIT DROP AS
SELECT rc.id              AS race_candidate_id,
       rc.politician_id,
       rc.is_incumbent    AS stored,
       EXISTS (SELECT 1 FROM essentials.office_terms t
                 JOIN essentials.offices o2 ON o2.id = t.office_id
                WHERE t.politician_id = rc.politician_id
                  AND (t.office_id = r.office_id
                       OR (r.seats > 1 AND ro.chamber_id IS NOT NULL AND o2.chamber_id = ro.chamber_id))
                  AND (t.term_start IS NULL OR t.term_start <= e.election_date)
                  AND (t.term_end   IS NULL OR t.term_end   >= e.election_date)
              )            AS expected
  FROM essentials.race_candidates rc
  JOIN essentials.races     r  ON r.id  = rc.race_id
  JOIN essentials.offices   ro ON ro.id = r.office_id
  JOIN essentials.elections e  ON e.id  = r.election_id
 WHERE e.election_date >= CURRENT_DATE - INTERVAL '1 year'
   AND rc.politician_id IS NOT NULL
   AND rc.politician_id IN (SELECT politician_id FROM _plan);

-- 🔴 `o2` IS THE SCRIPT'S OWN ALIAS AND IT IS A TRAP. Never write `o2.politician_id` anywhere near
-- this block. `check:occupancy` reads `o<digits>.politician_id` as the dropped essentials.offices
-- column — that is the repo's offices alias convention — and CC_0394 turned the "static guards" job
-- red on exactly that. Here `o2` is only ever read for `chamber_id`, which is safe. Rename it to
-- something not starting with `o` if you need any other column off it.

-- ▲▲ END OF BLOCK A ▲▲

UPDATE essentials.office_terms t
   SET politician_id = 'b90cc4e4-57f3-41b2-9a19-64c218164466',
       source = t.source || ' | merged onto b90cc4e4-57f3-41b2-9a19-64c218164466 by CA_0535 (2026-12-05): duplicate David Argudo / David E. Argudo rows'
 WHERE t.id = '2c58eb7a-1366-476d-be47-703288f5ac51' AND t.politician_id = '95860909-eb07-4ed4-bea1-54081d92ce8d';

-- ─── 3. Race rows ────────────────────────────────────────────────────────────────────────────────
UPDATE essentials.race_candidates SET politician_id = 'b90cc4e4-57f3-41b2-9a19-64c218164466', updated_at = now()
 WHERE id = '8c826134-6c3f-480a-914f-02eeda32f0d8' AND politician_id = '95860909-eb07-4ed4-bea1-54081d92ce8d';
UPDATE essentials.race_candidates SET politician_id = '8b15f324-ed8b-4cc9-92b4-fdaf07896b20', updated_at = now()
 WHERE id = '41384741-37e3-4e16-8282-9775619ae941' AND politician_id = 'cb370677-36db-44b0-ae74-ebb6ae4a3d33';

-- ▼▼ BLOCK B — PASTE AFTER YOUR LAST WRITE TO essentials.office_terms, BEFORE COMMIT ▼▼

DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM _plan;
  SELECT count(DISTINCT politician_id), count(*) INTO v_people, v_scoped FROM incumbency_before;

  -- 🔴 AN EMPTY SCOPE PASSES EVERYTHING BELOW VACUOUSLY, AND IT HAS TWO OPPOSITE CAUSES. Either
  -- nobody you touched has run recently — the common, correct case — or your plan table is not the
  -- one the scope subquery reads, in which case this gate is switched off and looks identical.
  -- Counting the PLAN separately is what tells them apart: "4 planned, 0 with a race" is the first,
  -- "0 planned" is the second. Reading `incumbency_before` alone cannot distinguish them, which is
  -- how an earlier draft of this template reported a deliberately mis-pointed plan as fine.
  IF v_planned = 0 THEN
    RAISE EXCEPTION 'incumbency guard: the plan table is EMPTY, so this gate asserted nothing. '
      'Point it at the politicians whose office_terms rows this migration writes.';
  END IF;
  RAISE NOTICE 'incumbency guard: % person/people planned, % with a race row in the last year (% row(s))',
    v_planned, v_people, v_scoped;

  WITH after_state AS (
    SELECT rc.id              AS race_candidate_id,
           rc.is_incumbent    AS stored,
           EXISTS (SELECT 1 FROM essentials.office_terms t
                     JOIN essentials.offices o2 ON o2.id = t.office_id
                    WHERE t.politician_id = rc.politician_id
                      AND (t.office_id = r.office_id
                           OR (r.seats > 1 AND ro.chamber_id IS NOT NULL AND o2.chamber_id = ro.chamber_id))
                      AND (t.term_start IS NULL OR t.term_start <= e.election_date)
                      AND (t.term_end   IS NULL OR t.term_end   >= e.election_date)
                  )            AS expected
      FROM essentials.race_candidates rc
      JOIN essentials.races     r  ON r.id  = rc.race_id
      JOIN essentials.offices   ro ON ro.id = r.office_id
      JOIN essentials.elections e  ON e.id  = r.election_id
     WHERE rc.id IN (SELECT race_candidate_id FROM incumbency_before)
  ),
  cmp AS (
    SELECT b.race_candidate_id,
           b.politician_id,
           a.stored,
           a.expected,
           (b.stored IS DISTINCT FROM b.expected) AS drifted_before,
           (a.stored IS DISTINCT FROM a.expected) AS drifted_after
      FROM incumbency_before b
      JOIN after_state a USING (race_candidate_id)
  )
  SELECT count(*) FILTER (WHERE NOT c.drifted_before AND c.drifted_after),
         count(*) FILTER (WHERE c.drifted_before AND NOT c.drifted_after),
         string_agg(
           format('    %s — race_candidate %s says is_incumbent=%s, office_terms now say %s',
                  coalesce(p.full_name, '(unnamed)'), c.race_candidate_id, c.stored, c.expected),
           E'\n' ORDER BY coalesce(p.full_name, ''))
           FILTER (WHERE NOT c.drifted_before AND c.drifted_after)
    INTO v_created, v_repaired, v_detail
    FROM cmp c
    LEFT JOIN essentials.politicians p ON p.id = c.politician_id;

  IF v_repaired > 0 THEN
    RAISE NOTICE 'incumbency guard: % race row(s) that drifted BEFORE this migration now agree with office_terms', v_repaired;
  END IF;

  IF v_created > 0 THEN
    RAISE EXCEPTION E'incumbency guard: % race row(s) agreed with essentials.office_terms before this migration and contradict it now.\n%\n\nThis is what `check:incumbency` will say on the NEXT push to master, under somebody else''s name. Settle it here.\n  • Newcomer — the date is right and the race row is wrong. Set race_candidates.is_incumbent = false IN THIS MIGRATION.\n  • Re-elected — the race row is right and the DATE is wrong: you have written their latest term''s start as the start of their whole tenure. Leave term_start NULL, or write the real first term.\nThe two look identical from the predicate. Read the person. See CC_0396''s header for the worked split of seven such rows.',
      v_created, coalesce(v_detail, '    (no detail)');
  END IF;
END $$;

-- ▲▲ END OF BLOCK B ▲▲

-- ─── 4. finance_summary follows the campaign; the twin keeps the duplicate's spelling ───────────
UPDATE essentials.politicians k
   SET finance_summary = d.finance_summary
  FROM _pair pr JOIN essentials.politicians d ON d.id = pr.dup
 WHERE k.id = pr.keep AND k.finance_summary IS NULL AND d.finance_summary IS NOT NULL;

UPDATE essentials.politicians k
   SET alternate_names = ARRAY[pr.alias]
  FROM _pair pr
 WHERE k.id = pr.keep AND pr.alias IS NOT NULL AND coalesce(k.alternate_names, ARRAY[]::text[]) = ARRAY[]::text[];

-- ─── 5. Deactivate the duplicates ────────────────────────────────────────────────────────────────
UPDATE essentials.politicians d
   SET is_active = false,
       notes = COALESCE(d.notes, ARRAY[]::text[]) || ('CA_0535 (2026-12-05): DUPLICATE of ' || pr.keep::text || ' (' || pr.keep_name
               || '), found by check:duplicate-people. Its campaign-finance link(s), race row(s) and/or term moved there. '
               || 'Deactivated, not deleted.')::text
  FROM _pair pr
 WHERE d.id = pr.dup AND d.is_active;

-- ─── Post-verify ─────────────────────────────────────────────────────────────────────────────────
DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM essentials.politicians d JOIN _pair pr ON pr.dup = d.id
   WHERE NOT d.is_active AND (SELECT count(*) FROM unnest(d.notes) x WHERE x LIKE 'CA_0535 (2026-12-05): DUPLICATE of%') = 1;
  IF v_n <> 10 THEN RAISE EXCEPTION 'POST: % of 10 duplicates inactive with one CA_0535 note', v_n; END IF;

  -- nothing left on the duplicates
  SELECT (SELECT count(*) FROM transparent_motivations.politician_sources WHERE essentials_politician_id IN (SELECT dup FROM _pair))
       + (SELECT count(*) FROM transparent_motivations.fec_candidate_ids  WHERE politician_id IN (SELECT dup FROM _pair))
       + (SELECT count(*) FROM transparent_motivations.fec_pac_career     WHERE politician_id IN (SELECT dup FROM _pair))
       + (SELECT count(*) FROM essentials.office_terms                    WHERE politician_id IN (SELECT dup FROM _pair))
       + (SELECT count(*) FROM essentials.race_candidates                 WHERE politician_id IN (SELECT dup FROM _pair))
    INTO v_n;
  IF v_n <> 0 THEN RAISE EXCEPTION 'POST: % moved-kind row(s) still on the duplicates', v_n; END IF;

  -- everything arrived on the right twin
  SELECT count(*) INTO v_n FROM _src s JOIN _pair pr ON pr.dup = s.dup
    JOIN transparent_motivations.politician_sources ps ON ps.id = s.id AND ps.essentials_politician_id = pr.keep;
  IF v_n <> 10 THEN RAISE EXCEPTION 'POST: % of 10 sources on their twin', v_n; END IF;
  SELECT count(*) INTO v_n FROM transparent_motivations.fec_candidate_ids
   WHERE politician_id = 'cad0a17b-1c71-4c4e-9c45-c20c0eaac9d7' AND fec_candidate_id = 'H6CA34294';
  IF v_n <> 1 THEN RAISE EXCEPTION 'POST: Lucero fec_candidate_ids not on the twin'; END IF;
  SELECT count(*) INTO v_n FROM transparent_motivations.fec_pac_career WHERE politician_id = 'cad0a17b-1c71-4c4e-9c45-c20c0eaac9d7';
  IF v_n <> 1 THEN RAISE EXCEPTION 'POST: Lucero fec_pac_career not on the twin'; END IF;
  SELECT count(*) INTO v_n FROM essentials.office_current_holder
   WHERE politician_id = 'b90cc4e4-57f3-41b2-9a19-64c218164466' AND office_id = '58e97143-61ef-53f0-b8f2-0bc00cbc4268';
  IF v_n <> 1 THEN RAISE EXCEPTION 'POST: David E. Argudo does not resolve as the La Puente Valley CWD director'; END IF;
  SELECT count(*) INTO v_n FROM essentials.race_candidates
   WHERE (id = '8c826134-6c3f-480a-914f-02eeda32f0d8' AND politician_id = 'b90cc4e4-57f3-41b2-9a19-64c218164466')
      OR (id = '41384741-37e3-4e16-8282-9775619ae941' AND politician_id = '8b15f324-ed8b-4cc9-92b4-fdaf07896b20');
  IF v_n <> 2 THEN RAISE EXCEPTION 'POST: % of 2 race rows on their twin', v_n; END IF;

  -- the mirror trigger wrote no image: each race-row twin still has exactly the images it had (1)
  SELECT count(*) INTO v_n FROM essentials.politician_images
   WHERE politician_id IN ('b90cc4e4-57f3-41b2-9a19-64c218164466', '8b15f324-ed8b-4cc9-92b4-fdaf07896b20');
  IF v_n <> 2 THEN RAISE EXCEPTION 'POST: race-row twins hold % images, expected 2', v_n; END IF;

  -- finance_summary copied for the 8 netfile duplicates that had one
  SELECT count(*) INTO v_n FROM _pair pr JOIN essentials.politicians k ON k.id = pr.keep JOIN essentials.politicians d ON d.id = pr.dup
   WHERE d.finance_summary IS NOT NULL AND k.finance_summary = d.finance_summary;
  IF v_n <> 8 THEN RAISE EXCEPTION 'POST: finance_summary on % of 8 twins', v_n; END IF;

  RAISE NOTICE 'CA_0535 applied: 10 California duplicates merged and deactivated';
END $$;

COMMIT;
