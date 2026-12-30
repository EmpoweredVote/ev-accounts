-- CC_0633_crawford_source_notes_drop_unproven_father.sql
-- CC_0633: two source notes written by CC_0631 say the Crawford County IN sheriff-elect, Will Breeding, is the son of
-- council president Bill Breeding. That is not proven, so this removes the claim. Text only: no seat, date or person changes.
--
-- WHY. The Clarion News profile of 2026-03-25 (page read 2026-12-29) lists "father Bill Breeding; mother Betty Breeding".
-- It does not say that father is the council president, who as William Breeding listed wife Darlene (2024-04-24). They are
-- two different people either way (data/duplicate-people-baseline.json).
--
-- OVERWRITTEN VALUES (the end of each source; the text before it is kept):
--   politicians  d9bf358a-c777-5837-8b4e-5e017d62ed96: ' Son of council member Bill Breeding (CC_0631)'
--   office_terms 4afeac64-f1d2-49d9-b3ef-3ee2ab082a78: ' | moved from Bill Breeding, the father, who stays on the council (CC_0631)'
-- @profile-decision: no-newcomer — seats nobody
BEGIN;

DO $$
DECLARE n int;
BEGIN
  UPDATE essentials.politicians
     SET source = replace(source, ' Son of council member Bill Breeding (CC_0631)', ' Not council member Bill Breeding (CC_0631, CC_0633)')
   WHERE id = 'd9bf358a-c777-5837-8b4e-5e017d62ed96' AND full_name = 'Will Breeding'
     AND right(source, 46) = ' Son of council member Bill Breeding (CC_0631)';
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 1 THEN RAISE EXCEPTION 'CC_0633 G1: % of 1 person note is as measured', n; END IF;

  UPDATE essentials.office_terms
     SET source = replace(source, ' | moved from Bill Breeding, the father, who stays on the council (CC_0631)',
                                  ' | moved from Bill Breeding, a different person, who stays on the council (CC_0631, CC_0633)')
   WHERE id = '4afeac64-f1d2-49d9-b3ef-3ee2ab082a78' AND politician_id = 'd9bf358a-c777-5837-8b4e-5e017d62ed96'
     AND source LIKE 'Elected 2026-11-03, Sheriff: Will Breeding%'
     AND right(source, 75) = ' | moved from Bill Breeding, the father, who stays on the council (CC_0631)';
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 1 THEN RAISE EXCEPTION 'CC_0633 G2: % of 1 term note is as measured', n; END IF;

  SELECT (SELECT count(*) FROM essentials.politicians WHERE id = 'd9bf358a-c777-5837-8b4e-5e017d62ed96'
            AND source LIKE 'Sheriff-elect, Crawford County IN:%Not council member Bill Breeding (CC_0631, CC_0633)')
       + (SELECT count(*) FROM essentials.office_terms WHERE id = '4afeac64-f1d2-49d9-b3ef-3ee2ab082a78'
            AND source LIKE 'Elected 2026-11-03, Sheriff: Will Breeding%a different person, who stays on the council (CC_0631, CC_0633)')
    INTO n;
  IF n <> 2 THEN RAISE EXCEPTION 'CC_0633 V1: % of 2 notes read back as written', n; END IF;
  RAISE NOTICE 'CC_0633 OK: two source notes corrected.';
END $$;

COMMIT;
