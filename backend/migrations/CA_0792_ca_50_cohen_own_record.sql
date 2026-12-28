-- CA_0792 — California U.S. House District 50: the 2026 candidate Steve Cohen gets their own person record.
-- Approved by Chris Andrews, 2026-12-26. Running list: DE-253.
--
-- WHY: two different people are named Steve Cohen. 1091_seed_ca_2026_house_candidates.sql linked the CA-50 candidate to
--   7b2966fb-0b21-4db1-a3ad-f7f2cc69a4bb, the U.S. Representative for Tennessee District 9 (bioguide C001068). That
--   member's profile then showed a California race, lost on 2026-11-03.
-- EVIDENCE THEY ARE TWO PEOPLE: the member sits for Tennessee (id map, CA_0467) and AP lists the CA-50 candidate under
--   the other major party (result_source of the race row, AP race 20261103CA5742, read 2026-11-04).
-- NO EXISTING RECORD: searched 2026-12-26 over every politicians row whose name holds "Cohen" (67) and every
--   race_candidates row (4). No other Steve, Steven or Stephen Cohen; external_id -6015001 was free.
--
-- CREATES politicians 93e5fadd-cab1-4882-82ba-bca7ba18af03 (Steve Cohen, external_id -6015001, the pattern of 1091).
--   Party stays NULL, as on the other people 1091 created.
-- OVERWRITES (prior value, read 2026-12-26)
--   race_candidates 9e2636fd-fb61-422d-8a07-d588e3877129.politician_id = 7b2966fb-0b21-4db1-a3ad-f7f2cc69a4bb
-- NOT CHANGED: the race result, and every field, photo, stance and id of the Tennessee member.
-- ROLLBACK: set that politician_id back to 7b2966fb-0b21-4db1-a3ad-f7f2cc69a4bb, then delete politicians 93e5fadd-cab1-4882-82ba-bca7ba18af03.

BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM essentials.race_candidates rc
      JOIN essentials.politicians p ON p.id = rc.politician_id
     WHERE rc.id = '9e2636fd-fb61-422d-8a07-d588e3877129'
       AND rc.race_id = '613e48d5-86f9-4a82-811b-f9d1c3b091bd'
       AND rc.full_name = 'Steve Cohen'
       AND p.id = '7b2966fb-0b21-4db1-a3ad-f7f2cc69a4bb' AND p.external_id = -47009)
  THEN RAISE EXCEPTION 'CA_0792 pre: the CA-50 row is not linked to the Tennessee member as measured'; END IF;
  IF EXISTS (SELECT 1 FROM essentials.politicians WHERE external_id = -6015001)
  THEN RAISE EXCEPTION 'CA_0792 pre: external_id -6015001 is taken'; END IF;
  IF (SELECT count(*) FROM essentials.politicians
       WHERE lower(last_name) = 'cohen' AND lower(first_name) IN ('steve', 'steven', 'stephen')) <> 1
  THEN RAISE EXCEPTION 'CA_0792 pre: another Steve Cohen record exists; look before creating one'; END IF;
END $$;

-- A DIFFERENT person from the Tennessee member (evidence above), so the same-name guard is answered here.
SET LOCAL essentials.allow_duplicate_name = 'on';
INSERT INTO essentials.politicians (id, external_id, full_name, first_name, last_name, is_active, source)
VALUES ('93e5fadd-cab1-4882-82ba-bca7ba18af03', -6015001, 'Steve Cohen', 'Steve', 'Cohen', true,
        'https://en.wikipedia.org/wiki/2026_United_States_House_of_Representatives_elections_in_California#District_50; AP candidate list, race 20261103CA5742 (read 2026-11-04). Not the U.S. Representative for Tennessee District 9 (CA_0792)');
SET LOCAL essentials.allow_duplicate_name = 'off';

UPDATE essentials.race_candidates
   SET politician_id = '93e5fadd-cab1-4882-82ba-bca7ba18af03', updated_at = now()
 WHERE id = '9e2636fd-fb61-422d-8a07-d588e3877129'
   AND politician_id = '7b2966fb-0b21-4db1-a3ad-f7f2cc69a4bb';

DO $$
BEGIN
  IF (SELECT count(*) FROM essentials.race_candidates
       WHERE politician_id = '93e5fadd-cab1-4882-82ba-bca7ba18af03'
         AND id = '9e2636fd-fb61-422d-8a07-d588e3877129' AND result = 'lost') <> 1
  THEN RAISE EXCEPTION 'CA_0792 post: the CA-50 row did not move'; END IF;
  IF EXISTS (SELECT 1 FROM essentials.race_candidates WHERE politician_id = '7b2966fb-0b21-4db1-a3ad-f7f2cc69a4bb')
  THEN RAISE EXCEPTION 'CA_0792 post: the Tennessee member still carries a race row'; END IF;
  IF (SELECT count(*) FROM essentials.office_current_holder WHERE politician_id = '7b2966fb-0b21-4db1-a3ad-f7f2cc69a4bb') <> 1
  THEN RAISE EXCEPTION 'CA_0792 post: the Tennessee member no longer holds exactly one seat'; END IF;
END $$;

COMMIT;
