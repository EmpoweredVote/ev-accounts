-- CA_0874: Switch on the person row that holds the U.S. House seat for Indiana District 5 from 2027-01-03, and name it J.D. Ford.
--
-- WHY. J.D. Ford is stored twice (data errors DE-177, DE-262). Row ad47de71 'Jonathan Ford' holds the House term that starts
-- 2027-01-03, the 2026-11-03 race row (won, printed name 'J.D. Ford'), a photo, 11 quotes and 11 answers of closed Season 1, but it is
-- inactive, and every address and district read hides an inactive person. From 2027-01-03 the district would show no member.
-- Row 5e7e232c 'J.D. Ford' (State Senate District 29 until 2026-11-03) is active and holds the Senate votes and the draft results.
--
-- WHAT. Two columns of names and the active flag on ad47de71. No row moves and nothing is deleted.
-- This is part 1. Part 2, a later file, moves what 5e7e232c holds onto ad47de71 and retires 5e7e232c: a merge never edits Season 1,
-- so the row with the Season 1 answers is the one that stays. Until then two active rows carry this name (see the baseline note).
-- NO ROW of inform.* is written.
--
-- 🔴 OVERWRITTEN VALUES on essentials.politicians ad47de71-253c-4710-976e-1d57b7787cae:
--   is_active was false; full_name was 'Jonathan Ford'; first_name was 'Jonathan'; alternate_names was '{}' (empty).
-- @duplicate-pair: 5e7e232c-25e2-46ea-a511-4b9a7ab58b21|ad47de71-253c-4710-976e-1d57b7787cae
-- @profile-decision: no-newcomer — the seat and its holder stay as they are; the photo is already on the row
-- Apply with: node scripts/apply-migration-file.mjs migrations/<file>
BEGIN;

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM essentials.politicians WHERE id = 'ad47de71-253c-4710-976e-1d57b7787cae' AND full_name = 'Jonathan Ford'
     AND first_name = 'Jonathan' AND last_name = 'Ford' AND NOT is_active AND coalesce(cardinality(alternate_names), 0) = 0;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0874 pre: ad47de71 is not the expected inactive Jonathan Ford'; END IF;
  SELECT count(*) INTO n FROM essentials.office_terms WHERE politician_id = 'ad47de71-253c-4710-976e-1d57b7787cae'
     AND office_id = 'e88773d0-0fa7-47da-842d-6d7e0ce657c1' AND term_start = DATE '2027-01-03' AND term_end IS NULL;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0874 pre: ad47de71 does not hold the House term from 2027-01-03'; END IF;
  SELECT count(*) INTO n FROM essentials.race_candidates WHERE politician_id = 'ad47de71-253c-4710-976e-1d57b7787cae' AND full_name = 'J.D. Ford';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0874 pre: the race row does not print J.D. Ford'; END IF;
END $$;

UPDATE essentials.politicians
   SET is_active = true, full_name = 'J.D. Ford', first_name = 'J.D.', alternate_names = ARRAY['Jonathan Ford']
 WHERE id = 'ad47de71-253c-4710-976e-1d57b7787cae' AND full_name = 'Jonathan Ford' AND NOT is_active;

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM essentials.politicians WHERE id = 'ad47de71-253c-4710-976e-1d57b7787cae' AND full_name = 'J.D. Ford'
     AND first_name = 'J.D.' AND last_name = 'Ford' AND is_active AND alternate_names = ARRAY['Jonathan Ford'];
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0874 post: the row is not active as J.D. Ford'; END IF;
  SELECT count(*) INTO n FROM inform.politician_answers WHERE politician_id = 'ad47de71-253c-4710-976e-1d57b7787cae';
  IF n <> 11 THEN RAISE EXCEPTION 'CA_0874 post: % answers, expected 11', n; END IF;
  RAISE NOTICE 'CA_0874 OK: J.D. Ford is active';
END $$;

COMMIT;
