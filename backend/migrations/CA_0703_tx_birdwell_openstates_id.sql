-- CA_0703_tx_birdwell_openstates_id.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-10 (bill-history follow-ups run 3,
-- worker B2: 9x-tx-birdwell-openstates-id).
-- APPLIED to prod 2026-12-10 under Chris's blanket permission for follow-ups run 3 (apply-migration-file.mjs; 1 inserted; gate
-- passed). Then, read back by politician_id:
--   legislature-import.ts --state TX --session 85 --apply (85R Senate Journal, tx-legislature): +2,539 member votes, one per
--     roll call; all 2,539 positions equal the journal's reading (2,359 yea, 176 nay, 4 not voting). The labels file was
--     rebuilt first (tx-senate-journal.ts; the supplement's content unchanged, only the name_overrides hash).
--   openstates-import.ts --only-people (851, 86, 87, 871-873, 881-884, 891, 892): +133 member votes (86 87 · 87 12 · 892 34;
--     the guard left out 494 he holds from LegiScan), 87 primary sponsors filled, 51 cosponsor links. After: 0 of his 133 Open
--     States rows has a LegiScan row of his on the same bill within 3 days (control: 60 days finds 9).
--
-- =============================================================================
-- CA_0703: Brian Birdwell's Open States id (former Texas Senator, District 22)
-- =============================================================================
-- WHY: labels in the 85th Regular Senate fill from the Senate Journal (tx-legislature, PR #2106) reach a politician only through
-- a trusted `openstates` id-map row (ADR 0010 § 5). Birdwell (7de0d70b) is held only through LegiScan 11020 (id_crosswalk), so
-- his 2,539 journal votes were skipped (`not_held`), and so were his Open States votes and sponsorships in 86, 87 and 892.
--
-- Never by name alone. Seat + official page:
--   (a) Our seat: he holds a term in the Senator office of TX Senate District 22, ending 2026-05-26 (migration 1712: "vacated:
--       senate.texas.gov roster + lrl.texas.gov member 5678").
--   (b) The Texas Legislative Reference Library's member record, memberID=5678
--       (https://lrl.texas.gov/legeLeaders/members/memberDisplay.cfm?memberID=5678, read 2026-12-10, sha256 57c0ea56…, saved in
--       .planning/research/bill-history/followups/tx/fu3/pages/): "Brian Douglas Birdwell", Senate District 22, Jul 2, 2010 -
--       May 26, 2026 (81st-89th), Granbury / Hood; footnote 1: his letter of 5/26/2026 vacating the seat on taking the oath as
--       Assistant Secretary of War for Sustainment. The 85th Senate roster page (a2r2/pages/lrl-85-senate.html) lists the same
--       memberID, district 22, 2010 - 2026.
--   (c) Open States ocd-person/44a23037-5ccd-4781-9e93-c4b950f74355 (2026-11 dump): "Brian Birdwell", Senate post 22
--       (ocd-division/country:us/state:tx/sldu:22), membership 2010-07-02 .. 2026-07-29; the only Open States person of that name
--       in the TX dump. backend/data/bill-history/tx-senate-labels.tsv already maps the 85R label `Birdwell` to it (S22, memberID
--       5678).
--   (d) LegiScan 11020 (the row we already hold, id_crosswalk, confirmed by seat 2026-12-05) is the same chamber and district.
--
-- 🔴 DOUBLE-COUNT CHECK (done before this link; 9x-tx-birdwell file): he holds 1,466 LegiScan-supplement rows in the Open States
-- sessions; 391 sit on roll calls the supplement paired with an Open States roll call (86 122 · 87 229 · 892 40). An Open States
-- fill that wrote his votes there would store a second row per vote. Guards: fill-on-add.ts gives him --no-votes in every session
-- where he holds LegiScan votes; openstates-import.ts --only-people leaves out his vote when he holds a LegiScan row on the same
-- bill within 3 days (PR #2144 widened this from the same day: TX 87R HB 558, one vote dated 05-25 by LegiScan and 05-26 by
-- Open States). Measured: of his 627 Open States votes in 86/87/892 the guard keeps 133, none on a roll call he holds.
--
-- WHAT THIS DOES: inserts 1 row ('openstates', match_method 'manual'). Overwrites nothing (OLD VALUES: none).
-- Rollback:
--   DELETE FROM essentials.legislative_politician_id_map WHERE source LIKE '%(CA_0703)';
--   (then the rows the fills wrote: 85R `DELETE … WHERE session_id = '6463f89c-b643-4e52-a432-83548964ec8b' AND source =
--   'tx-legislature' AND politician_id = '7de0d70b-81ba-484c-aa82-43dfb4dadd0a'`; the Open States fills' rows by session_id,
--   source 'openstates' and that politician_id; see the follow-up file's record.)
--   Idempotent: a re-run inserts 0 and the gate passes.
-- GATE: PRE — the politician is Brian Birdwell, holds a term in the TX Senate District 22 office, holds LegiScan 11020, and holds
--   no openstates row; the Open States id is held by no one.
--   POST — exactly one row for the id, on him, manual; exactly 1 map row carries the tag.
--
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0703_tx_birdwell_openstates_id.sql
-- =============================================================================

BEGIN;

DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM essentials.politicians p
   WHERE p.id = '7de0d70b-81ba-484c-aa82-43dfb4dadd0a' AND p.full_name = 'Brian Birdwell'
     AND EXISTS (SELECT 1 FROM essentials.office_terms ot JOIN essentials.offices o ON o.id = ot.office_id
                   JOIN essentials.districts d ON d.id = o.district_id
                  WHERE ot.politician_id = p.id AND o.title = 'Senator' AND d.label = 'TX Senate District 22')
     AND EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
                  WHERE m.politician_id = p.id AND m.id_type = 'legiscan' AND m.id_value = '11020');
  IF v_n <> 1 THEN RAISE EXCEPTION 'CA_0703 PRE: 7de0d70b is not Brian Birdwell with a TX Senate District 22 term and LegiScan 11020'; END IF;

  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map m
   WHERE m.id_type = 'openstates'
     AND (m.id_value = 'ocd-person/44a23037-5ccd-4781-9e93-c4b950f74355' OR m.politician_id = '7de0d70b-81ba-484c-aa82-43dfb4dadd0a')
     AND NOT (m.source LIKE '%(CA_0703)' AND m.match_method = 'manual'
              AND m.id_value = 'ocd-person/44a23037-5ccd-4781-9e93-c4b950f74355' AND m.politician_id = '7de0d70b-81ba-484c-aa82-43dfb4dadd0a');
  IF v_n <> 0 THEN RAISE EXCEPTION 'CA_0703 PRE: the Open States id or Birdwell already has another openstates row (%)', v_n; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (politician_id, id_type, id_value, match_method, source, verified_at)
VALUES ('7de0d70b-81ba-484c-aa82-43dfb4dadd0a', 'openstates', 'ocd-person/44a23037-5ccd-4781-9e93-c4b950f74355', 'manual',
        'manual: Open States ocd-person/44a23037 (Senate post 22, 2010-07-02..2026-07-29, 2026-11 dump) = LRL memberID 5678 '
        || '(https://lrl.texas.gov/legeLeaders/members/memberDisplay.cfm?memberID=5678: Brian Douglas Birdwell, Senate District 22, '
        || 'Jul 2, 2010 - May 26, 2026; read 2026-12-10) = our TX Senate District 22 term (to 2026-05-26) and LegiScan 11020; '
        || 'bill-history follow-ups run 3 B2 (CA_0703)',
        now())
ON CONFLICT (id_type, id_value) DO NOTHING;

DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map
   WHERE id_type = 'openstates' AND id_value = 'ocd-person/44a23037-5ccd-4781-9e93-c4b950f74355';
  IF v_n <> 1 THEN RAISE EXCEPTION 'CA_0703 POST: % rows hold the Open States id, expected 1', v_n; END IF;
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map
   WHERE id_type = 'openstates' AND id_value = 'ocd-person/44a23037-5ccd-4781-9e93-c4b950f74355'
     AND politician_id = '7de0d70b-81ba-484c-aa82-43dfb4dadd0a' AND match_method = 'manual';
  IF v_n <> 1 THEN RAISE EXCEPTION 'CA_0703 POST: the Open States id is not on Birdwell (manual)'; END IF;
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map WHERE source LIKE '%(CA_0703)';
  IF v_n <> 1 THEN RAISE EXCEPTION 'CA_0703 POST: % map rows carry the CA_0703 tag, expected 1', v_n; END IF;
  RAISE NOTICE 'CA_0703 OK: Birdwell holds ocd-person/44a23037 (manual)';
END $$;

COMMIT;
