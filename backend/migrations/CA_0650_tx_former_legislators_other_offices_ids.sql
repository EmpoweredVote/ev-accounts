-- CA_0650_tx_former_legislators_other_offices_ids.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-09 (bill-history combined follow-ups
-- run, worker A2: 4x-tx-followups item 4 = 9x-tx-people-leads items 1-2).
-- APPLIED to prod 2026-12-09 under Chris's blanket permission for the combined follow-ups run (apply-migration-file.mjs;
-- 8 inserted; a re-run inserts 0). Then, read back by politician_id:
--   openstates-import.ts --only-people (851, 86, 87, 871-873, 881-884): +8,662 member votes (86: Goldman 1,223, Israel 1,477,
--     Krause 1,479, Watson 284, Buckingham 286; 87: Goldman 1,191, Israel 1,231, Krause 1,232, Buckingham 259), cosponsorships
--     and sponsors of their bills; the before/after check passed in every session.
--   legiscan-supplement.ts re-run (--no-chamber; 851, 86, 87, 872, 873, 881-884): +9,319 LegiScan member votes, all three House
--     members' (Goldman 3,398, Israel 2,962, Krause 2,959), all on House roll calls; the rollback is each run's `added` list.
--   legiscan-member-fill.ts --from-disk, 88th Regular (LegiScan 2003, the weekly job's): Goldman and Julie Johnson (CA_0645)
--     3,238 votes each, 215 cosponsor rows offered, 122 primary sponsors filled.
--
-- =============================================================================
-- CA_0650: Open States ids for five former Texas legislators who hold another office we track, and LegiScan ids for the
--          three of them who served in the House
-- =============================================================================
-- WHY: "a record follows the official" (ADR 0010 § 5). The TX loads (Open States, PR #2043 / CA_0640; LegiScan supplement
-- from disk, PR #2058 / CA_0645; 85th Regular from LegiScan, PR #2063) skip people with no trusted id-map row. These five
-- hold an office we track, so their legislative record belongs on their page. Never by name alone: for each one
--   (a) the Texas Legislative Reference Library's member record (lrl.texas.gov "Texas Legislators: Past & Present", the
--       Legislature's own agency) gives the chamber, district and dates;
--   (b) the page of the office we hold them in states the Texas Legislature service (Buckingham: see below);
--   (c) the Open States record (2026-11 dump, membership + post) and every LegiScan people file on disk (TX-985 .. TX-2108)
--       name the same chamber and district.
-- Pages saved (curl, 2026-12-09) with sha256 in .planning/research/bill-history/followups/tx/a2/pages/.
--
--   Craig Goldman (846501ab, U.S. Representative TX-12, bioguide G000601)
--     LRL memberID=5749: House District 97, Jan 8, 2013 - Jan 14, 2025 (83rd-88th), Fort Worth / Tarrant.
--     https://craiggoldman.house.gov/about (sha256 b8eb1c1f…): "Previously, Craig served twelve years in the Texas House of
--     Representatives, representing part of Tarrant County". ⚠ Phase 4 (CA_0640) read goldman.house.gov, which is Rep. Daniel
--     S. Goldman's (NY-10, G000599) site: that is why it found "no state service".
--     Open States ocd-person/74225274-40f8-4ef8-b2b5-bb7e4f8b5115 (House 97, 2013-01-08 to 2025-01-06).
--     LegiScan 15408 "Craig Goldman", Rep HD-097 in every folder TX-985 .. TX-2108.
--   Celia Israel (2b370605, Travis County Tax Assessor-Collector)
--     LRL memberID=5762: House District 50, Feb 12, 2014 - Jan 10, 2023 (83rd-87th), Austin / Travis.
--     https://tax-office.traviscountytx.gov/about-us/celia-israel (sha256 caafdd22…): "Celia was elected to the Texas House of
--     Representatives in 2014 where she represented Northeast Travis County for nearly a decade".
--     Open States ocd-person/37e85c8d-4e45-4c70-adb7-2fb035408c4b (House 50, to 2023-01-10).
--     LegiScan 16268 "Celia Israel", Rep HD-050 (TX-1115 .. TX-1850).
--   Matt Krause (6212caa4, Tarrant County Commissioner, Precinct 3)
--     LRL memberID=5747: House District 93, Jan 8, 2013 - Jan 10, 2023 (83rd-87th), Haslet / Fort Worth / Tarrant.
--     https://www.tarrantcountytx.gov/en/commissioner-3/meet-commissioner-krause.html (sha256 adc2e580…): "In 2012, Matt was
--     elected to the Texas House of Representatives. As a State Representative, Matt served the Fort Worth-Arlington area for
--     nearly a decade".
--     Open States ocd-person/d5d6dc28-fb11-4fd3-a1a9-1431305e05e7 (House 93, to 2023-01-10).
--     LegiScan 14041 "Matt Krause", Rep HD-093 (TX-985 .. TX-1850).
--   Kirk Watson (d3e165d2, Mayor of Austin)
--     LRL memberID=5626: Senate District 14, Jan 9, 2007 - Apr 30, 2020 (80th-86th), Austin / Travis; resigned 2020-04-30.
--     https://www.austintexas.gov/mayor (sha256 beebaab2…): "Watson returned to Austin City Hall in 2023 for a third term as
--     mayor after serving more than 13 years in the Texas Senate"; "In 2012, serving the Austin area in the Texas Senate".
--     Open States ocd-person/603db6b7-89e7-488f-ac09-0da68b3dbce4 (Senate 14, to 2020-04-30).
--     LegiScan 6027 "Kirk Watson", Sen SD-014 (TX-985 .. TX-1611).
--   Dawn Buckingham (b207a60b, Texas Land Commissioner)
--     LRL memberID=5819: Senate District 24, Jan 10, 2017 - Jan 10, 2023 (85th-87th), Lakeway / Travis.
--     The GLO's page (https://www.glo.texas.gov/about-glo/about-the-commissioner, sha256 2e735183…) does not name the Senate.
--     Identity instead from two official biographies of one person: the Texas Senate's own member sketch for SD-24 (LRL copy
--     https://lrl.texas.gov/scanned/members/bios/Buckingham_Dawn.pdf, from senate.texas.gov/member.php?d=24, 2017-02-23,
--     sha256 08b055e7…: "Legislative Experience: Senate Member: 2017 - present") and the GLO page carry the same unusual
--     facts in nearly the same words: worked two jobs through UT-Austin, "graduating Magna Cum Laude and debt-free"; met
--     "the love of her life and husband of [25 / 31] years, Ed Buckingham" in college; "Dawn and Ed both received their medical
--     degrees from the [University of] Texas Medical Branch at Galveston"; volunteer firefighter; "leadership positions in
--     local, state, and national medical organizations". Decision recorded in 4x-tx-followups.
--     Open States ocd-person/0f5db39e-4e9f-4ea1-afef-c8b241e8dc96 (Senate 24, to 2023-01-01).
--     LegiScan 17985 "Dawn Buckingham", Sen SD-024 (TX-1429 .. TX-1850) — NOT linked here, nor Watson's 6027 (below).
--
--   🔴 LegiScan ids only for the three House members. LegiScan files ~20% of Texas SENATE record votes under the wrong bill
--   (.planning/todos/2026-12-08-bill-history-9x-tx-senate-wrong-bill.md: 346 written roll calls carry another bill's vote;
--   House 440 of 440 match the House Journal). A trusted LegiScan id for a senator would let the next supplement re-run add
--   her votes to those wrong roll calls. Watson's and Buckingham's LegiScan rows wait for that file's guard (step 1); the pages
--   above already settle them.
--   Not linked: Donald Huffines (LegiScan 16265, Sen SD-016): our row is a 2026 Comptroller candidate who lost, no office.
--   Namesakes ruled out: Jose J. Rodriguez (CA school board), Larry Taylor (CA water district), James White (ME / IN rows),
--   Jim Murphy (MO House): other people.
--   Read 2026-12-09: none of the 5 Open States ids and 3 LegiScan ids is held; none of the five holds an openstates or
--   legiscan row (Goldman holds bioguide G000601 only).
--
-- WHAT THIS DOES: inserts 8 rows (5 'openstates', 3 'legiscan'; match_method 'manual'). Overwrites nothing (OLD VALUES: none).
-- Rollback:
--   DELETE FROM essentials.legislative_politician_id_map WHERE source LIKE '%(CA_0650)';
--   (then the rows the fills wrote, by politician_id and session: see the follow-up file's record.)
--   Idempotent: a re-run inserts 0 and the gate passes.
-- GATE: PRE — each politician has the expected name and holds a term in the expected office (Goldman: bioguide G000601); no id
--   is held by anyone else; none of the five holds another openstates or legiscan row.
--   POST — exactly one row per id, on the right person, manual; exactly 8 map rows carry the tag.
--
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0650_tx_former_legislators_other_offices_ids.sql
-- =============================================================================

BEGIN;

CREATE TEMP TABLE ca_0650_rows (politician_id uuid, id_type text, id_value text, name_like text, office_title text, page text) ON COMMIT DROP;
INSERT INTO ca_0650_rows VALUES
  ('846501ab-5b92-4270-97ed-21a43842c726', 'openstates', 'ocd-person/74225274-40f8-4ef8-b2b5-bb7e4f8b5115', 'Craig Goldman', 'Representative',
   'TX Open States record "Craig Goldman" (House 97, 2013-01-08 to 2025-01-06) = LRL memberID 5749 (House 97, 2013-2025); https://craiggoldman.house.gov/about ("served twelve years in the Texas House of Representatives")'),
  ('846501ab-5b92-4270-97ed-21a43842c726', 'legiscan', '15408', 'Craig Goldman', 'Representative',
   'TX LegiScan person 15408 "Craig Goldman" Rep HD-097 (datasets TX-985..TX-2108 on disk) = LRL memberID 5749 (House 97); https://craiggoldman.house.gov/about'),
  ('2b370605-6808-4678-9f9c-04b26884b93e', 'openstates', 'ocd-person/37e85c8d-4e45-4c70-adb7-2fb035408c4b', 'Celia Israel', 'Tax Assessor-Collector',
   'TX Open States record "Celia Israel" (House 50, to 2023-01-10) = LRL memberID 5762 (House 50, 2014-2023); https://tax-office.traviscountytx.gov/about-us/celia-israel ("elected to the Texas House of Representatives in 2014")'),
  ('2b370605-6808-4678-9f9c-04b26884b93e', 'legiscan', '16268', 'Celia Israel', 'Tax Assessor-Collector',
   'TX LegiScan person 16268 "Celia Israel" Rep HD-050 (datasets TX-1115..TX-1850 on disk) = LRL memberID 5762 (House 50); https://tax-office.traviscountytx.gov/about-us/celia-israel'),
  ('6212caa4-81da-4df6-905b-1eca572f0064', 'openstates', 'ocd-person/d5d6dc28-fb11-4fd3-a1a9-1431305e05e7', 'Matt Krause', 'Commissioner, Precinct 3',
   'TX Open States record "Matt Krause" (House 93, to 2023-01-10) = LRL memberID 5747 (House 93, 2013-2023); https://www.tarrantcountytx.gov/en/commissioner-3/meet-commissioner-krause.html ("In 2012, Matt was elected to the Texas House of Representatives")'),
  ('6212caa4-81da-4df6-905b-1eca572f0064', 'legiscan', '14041', 'Matt Krause', 'Commissioner, Precinct 3',
   'TX LegiScan person 14041 "Matt Krause" Rep HD-093 (datasets TX-985..TX-1850 on disk) = LRL memberID 5747 (House 93); https://www.tarrantcountytx.gov/en/commissioner-3/meet-commissioner-krause.html'),
  ('d3e165d2-27df-4c27-a2b7-807013c20bba', 'openstates', 'ocd-person/603db6b7-89e7-488f-ac09-0da68b3dbce4', 'Kirk Watson', 'Mayor',
   'TX Open States record "Kirk Watson" (Senate 14, to 2020-04-30) = LRL memberID 5626 (Senate 14, 2007-2020); https://www.austintexas.gov/mayor ("after serving more than 13 years in the Texas Senate")'),
  ('b207a60b-0879-4135-b6d3-164c5d5c5701', 'openstates', 'ocd-person/0f5db39e-4e9f-4ea1-afef-c8b241e8dc96', 'Dawn Buckingham', 'Texas Land Commissioner',
   'TX Open States record "Dawn Buckingham" (Senate 24, to 2023-01-01) = LRL memberID 5819 (Senate 24, 2017-2023); Texas Senate SD-24 member sketch (LRL scanned/members/bios/Buckingham_Dawn.pdf) and https://www.glo.texas.gov/about-glo/about-the-commissioner give one biography');

DO $$
DECLARE v_bad text;
BEGIN
  -- the expected person, in the expected office (Goldman: by his bioguide id; Daniel S. Goldman G000599 is a namesake)
  SELECT string_agg(DISTINCT r.name_like || ' ' || r.politician_id, '; ') INTO v_bad
    FROM ca_0650_rows r LEFT JOIN essentials.politicians p ON p.id = r.politician_id
   WHERE p.id IS NULL OR p.full_name <> r.name_like
      OR NOT EXISTS (SELECT 1 FROM essentials.office_terms ot JOIN essentials.offices o ON o.id = ot.office_id
                      WHERE ot.politician_id = r.politician_id AND o.title = r.office_title AND o.representing_state = 'TX')
      OR (r.name_like = 'Craig Goldman' AND NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
                      WHERE m.politician_id = r.politician_id AND m.id_type = 'bioguide' AND m.id_value = 'G000601'));
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0650 PRE: not the expected person in the expected office: %', v_bad; END IF;

  -- no id held by anyone else, and none of the five holds another openstates / legiscan row
  SELECT string_agg(m.id_type || ' ' || m.id_value || ' -> ' || m.politician_id || ' (' || m.match_method || ')', '; ') INTO v_bad
    FROM essentials.legislative_politician_id_map m
   WHERE m.id_type IN ('openstates', 'legiscan')
     AND ((m.id_type, m.id_value) IN (SELECT id_type, id_value FROM ca_0650_rows)
          OR m.politician_id IN (SELECT politician_id FROM ca_0650_rows))
     AND NOT (m.match_method = 'manual' AND m.source LIKE '%(CA_0650)'
              AND (m.politician_id, m.id_type, m.id_value) IN (SELECT politician_id, id_type, id_value FROM ca_0650_rows))
     -- the senators' LegiScan rows CA_0654 added later (manual, tagged) keep a re-run idempotent
     AND NOT (m.id_type = 'legiscan' AND m.match_method = 'manual' AND m.source LIKE '%(CA_0654)');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0650 PRE: id or person already mapped: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (politician_id, id_type, id_value, match_method, source, verified_at)
SELECT r.politician_id, r.id_type, r.id_value, 'manual',
       'manual: ' || r.page || '; LRL pages and office pages read 2026-12-09; bill-history combined follow-ups A2 (CA_0650)',
       now()
  FROM ca_0650_rows r
ON CONFLICT (id_type, id_value) DO NOTHING;

DO $$
DECLARE v_bad text; v_n int;
BEGIN
  SELECT string_agg(r.id_type || ' ' || r.id_value, ', ') INTO v_bad FROM ca_0650_rows r
   WHERE (SELECT count(*) FROM essentials.legislative_politician_id_map m WHERE m.id_type = r.id_type AND m.id_value = r.id_value) <> 1
      OR NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
                      WHERE m.id_type = r.id_type AND m.id_value = r.id_value AND m.politician_id = r.politician_id
                        AND m.match_method = 'manual');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0650 POST: not exactly one manual row on the right person for: %', v_bad; END IF;
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map WHERE source LIKE '%(CA_0650)';
  IF v_n <> 8 THEN RAISE EXCEPTION 'CA_0650 POST: % map rows carry the CA_0650 tag, expected 8', v_n; END IF;
  -- CA_0654 (2026-12-09, after the wrong_bill guard PR #2067 merged) adds the two senators' LegiScan rows: only those may exist.
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map
   WHERE id_type = 'legiscan' AND politician_id IN ('d3e165d2-27df-4c27-a2b7-807013c20bba', 'b207a60b-0879-4135-b6d3-164c5d5c5701')
     AND source NOT LIKE '%(CA_0654)';
  IF v_n <> 0 THEN RAISE EXCEPTION 'CA_0650 POST: a senator (Watson, Buckingham) holds a LegiScan id: waits for the wrong-bill guard'; END IF;
  RAISE NOTICE 'CA_0650 OK: Goldman, Israel, Krause, Watson, Buckingham hold their Open States ids; the three House members their LegiScan ids (manual)';
END $$;

COMMIT;
