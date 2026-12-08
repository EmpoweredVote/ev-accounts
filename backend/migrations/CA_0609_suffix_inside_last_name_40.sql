-- CA_0609_suffix_inside_last_name_40.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08 (night-small).
--
-- =============================================================================
-- CA_0609: 40 politicians store a name suffix inside last_name ("Conaway, Jr.", "Allen III") with name_suffix empty
-- =============================================================================
-- WHY: bill-history task 69 (follow-up of task 66, CA_0592). A surname match on these rows fails: MD's Frank M. Conaway
-- Jr. is one of MD's task-38 gaps because his last_name reads "Conaway, Jr.". Measured 2026-12-08 over
-- essentials.politicians: rows with coalesce(name_suffix, '') = '' and last_name ~* '[ ,](jr\.?|sr\.?|ii|iii|iv)$'
-- = 49. Of them, 9 are campaign committees stored as politicians (first_name empty; "CORRALES FOR CITY COUNCIL ...;
-- COMMITTEE TO ELECT JR" twice, "GUILLORY FOR STOCKTON CITY COUNCIL 2018; JR", "GUSTAFSON, COMMITTEE TO ELECT HOWARD
-- JR.", "HORN IRRIGATION DISTRICT DIRECTOR 2012, COMMITTEE TO ELECT JAMES WILLIAM HORN, JR.", "MEDIANO FOR 65TH
-- ASSEMBLY, COMMITTEE TO ELECT ADOLFO JR.", "REBECCA FOR DISTRICT II", "SEBASTIANI INITIATIVES II", "VANDERBILT-LINAREZ
-- COMMITTEE II"): their "suffix" is part of a committee name, so they are NOT changed here (listed in the task file).
-- The other 40 are people, changed here.
--
-- CONVENTION FOLLOWED (CA_0592): last_name = the family name, name_suffix = the suffix, full_name unchanged. The suffix
-- is kept as the row wrote it ("Jr" stays "Jr", as one existing name_suffix row already reads), so full_name still ends
-- in "<family>[,] <suffix>" (asserted). A comma before the suffix is dropped from last_name.
--
-- CHECKED FIRST: check:duplicate-people (it keys on the folded surname + state) simulated with the new last_name values
-- (research/bill-history/night-small/69-dupsim.mjs, 2026-12-08): 16,872 active rows, 38 of the 40 active; 48 pairs before
-- and 48 after, none new, none gone. Its positive control (a copy of James T. Butts Jr. under the old "Butts Jr." beside
-- the new "Butts") paired. No jurisdiction claim on any state these rows hold (steward who, 2026-12-08). Earlier
-- migrations name these rows only by id. essentials.politicians' one trigger is BEFORE INSERT.
--
-- OLD VALUES (overwritten here; read 2026-12-08; middle_initial NULL on all 40, untouched):
--   007a7a53-1d6b-4a14-a7e1-cf23cefa6e61  Walter Allen III             last_name 'Allen III'       name_suffix NULL  -> 'Allen'        / 'III'  [CA]
--   8f1b8a6c-a248-41a1-baa1-f7462c874bb5  Jesse Avila Jr               last_name 'Avila Jr'        name_suffix NULL  -> 'Avila'        / 'Jr'  [CA]
--   51ef7df9-1c6d-40d5-8ea3-d302848afe29  Chris V. Beeker III          last_name 'Beeker III'      name_suffix NULL  -> 'Beeker'       / 'III'  [AL]
--   4ab4b9f8-f485-4751-b643-a4f858a3edd0  Jason Brown II               last_name 'Brown II'        name_suffix NULL  -> 'Brown'        / 'II'  [NULL]
--   f5775ca1-99f4-4cc2-acf2-5afaacdd94b3  James T. Butts Jr.           last_name 'Butts Jr.'       name_suffix NULL  -> 'Butts'        / 'Jr.'  [CA]
--   32278145-a538-4cb7-8a2e-d0a571e2b0b5  Max E. Carter II             last_name 'Carter II'       name_suffix NULL  -> 'Carter'       / 'II'  [NV]
--   94855fb3-0e08-45ac-8c67-ba668ef67c4b  Frank M. Conaway, Jr.        last_name 'Conaway, Jr.'    name_suffix NULL  -> 'Conaway'      / 'Jr.'  [MD]
--   d9e858b1-e087-487f-bf0f-77633b2ff939  Marshall Davis Sr.           last_name 'Davis Sr.'       name_suffix NULL  -> 'Davis'        / 'Sr.'  [NULL]
--   296b5d71-954a-46db-8055-17299abb86fa  Henry L. Foster III          last_name 'Foster III'      name_suffix NULL  -> 'Foster'       / 'III'  [CA]
--   0608cc7a-72ed-4d24-b966-3eee82075bf1  Robin L. Grammer, Jr.        last_name 'Grammer, Jr.'    name_suffix NULL  -> 'Grammer'      / 'Jr.'  [MD]
--   1172767a-6b61-44e7-a372-8455711046bc  Gregory T. Hafen II          last_name 'Hafen II'        name_suffix NULL  -> 'Hafen'        / 'II'  [NV]
--   b55da184-dd14-4025-90a8-1e9d5e21bb8e  Diop Harris II               last_name 'Harris II'       name_suffix NULL  -> 'Harris'       / 'II'  [NULL]
--   62e446ff-7398-4d4a-9ab0-3484ff9244da  Frederick Haynes III         last_name 'Haynes III'      name_suffix NULL  -> 'Haynes'       / 'III'  [TX]
--   3817ad52-3f43-4bd3-8525-e7dcd0816153  Jim Hinebaugh, Jr.           last_name 'Hinebaugh, Jr.'  name_suffix NULL  -> 'Hinebaugh'    / 'Jr.'  [MD]
--   b8e331fa-d58e-479f-b076-8fda0b0604c5  Marvin E. Holmes, Jr.        last_name 'Holmes, Jr.'     name_suffix NULL  -> 'Holmes'       / 'Jr.'  [MD]
--   f20601e0-0728-4c33-803c-28c88e170286  Rick Jennings II             last_name 'Jennings II'     name_suffix NULL  -> 'Jennings'     / 'II'  [CA]
--   b592e432-6411-48b3-bca3-d5596d0d81e9  Andre V. Johnson, Jr.        last_name 'Johnson, Jr.'    name_suffix NULL  -> 'Johnson'      / 'Jr.'  [MD]
--   07f1594a-b9ac-409e-b074-fc65c9316c8e  Harold Jones II              last_name 'Jones II'        name_suffix NULL  -> 'Jones'        / 'II'  [GA]
--   70f63959-f51d-4411-adc1-f1c429bbc397  Jeffrie E. Long, Jr.         last_name 'Long, Jr.'       name_suffix NULL  -> 'Long'         / 'Jr.'  [MD]
--   0dcfef32-e5dd-4760-ac0b-14380a91ec86  Duane Terrence Loynes Jr.    last_name 'Loynes Jr.'      name_suffix NULL  -> 'Loynes'       / 'Jr.'  [NULL]
--   cad0a17b-1c71-4c4e-9c45-c20c0eaac9d7  Robert George Lucero Jr.     last_name 'Lucero Jr.'      name_suffix NULL  -> 'Lucero'       / 'Jr.'  [NULL]
--   6cdeb125-85fa-4e9c-80d3-7528a890fd0b  William McCurdy II           last_name 'McCurdy II'      name_suffix NULL  -> 'McCurdy'      / 'II'  [NV]
--   c9aaf920-9c5c-403e-9122-7c78c986a56a  Lauren McDonald III          last_name 'McDonald III'    name_suffix NULL  -> 'McDonald'     / 'III'  [GA]
--   6eb60b79-df40-4f93-ad4a-7d3c527e3748  Kendrick Meek Jr.            last_name 'Meek Jr.'        name_suffix NULL  -> 'Meek'         / 'Jr.'  [NULL]
--   42a9c4eb-b063-45cc-8965-a6334e167026  William Mohr II              last_name 'Mohr II'         name_suffix NULL  -> 'Mohr'         / 'II'  [NULL]
--   ff97a6bb-0c1c-465a-9300-817385a8fceb  Eloy Morales Jr.             last_name 'Morales Jr.'     name_suffix NULL  -> 'Morales'      / 'Jr.'  [NULL]
--   f7e6d788-6c53-4545-a171-b3070fefea2f  Stephen Neal Jr.             last_name 'Neal Jr.'        name_suffix NULL  -> 'Neal'         / 'Jr.'  [NULL]
--   6412d2fb-eb93-4bc9-b746-c9297d8f60ba  Daniel F. Poisson Sr.        last_name 'Poisson Sr.'     name_suffix NULL  -> 'Poisson'      / 'Sr.'  [ME]
--   725d4081-e820-4064-83dc-3f8470bd7c2b  Curren D. Price Jr.          last_name 'Price Jr.'       name_suffix NULL  -> 'Price'        / 'Jr.'  [CA]
--   faf31068-b1cf-4360-b78e-466b521bffca  Roland Rainey Jr.            last_name 'Rainey Jr.'      name_suffix NULL  -> 'Rainey'       / 'Jr.'  [CO]
--   29361674-91b4-418f-97d5-e1e664ce5e51  Juan Sanchez III             last_name 'Sanchez III'     name_suffix NULL  -> 'Sanchez'      / 'III'  [NM]
--   55d9d0b6-78a3-460b-97b9-87913ffc8e85  Stuart Michael Schmidt, Jr.  last_name 'Schmidt, Jr.'    name_suffix NULL  -> 'Schmidt'      / 'Jr.'  [MD]
--   2c4d2cae-b8a9-4f09-a0a6-360993cb8c2b  Raymond Smith Jr.            last_name 'Smith Jr.'       name_suffix NULL  -> 'Smith'        / 'Jr.'  [NC]
--   1caa9043-2397-4f75-b430-acc0623d64d7  Jose Luis Solache Jr.        last_name 'Solache Jr.'     name_suffix NULL  -> 'Solache'      / 'Jr.'  [CA]
--   eeba6ea2-93fa-4aa2-86ae-74431cf2278d  Paul Tabron Jr.              last_name 'Tabron Jr.'      name_suffix NULL  -> 'Tabron'       / 'Jr.'  [OR]
--   0e648516-55fc-4773-ba51-65da7d3c9fda  Guillermo Vega Jr.           last_name 'Vega Jr.'        name_suffix NULL  -> 'Vega'         / 'Jr.'  [CA]
--   362ad808-096a-4e9f-a80f-801613700fc9  John Waihee IV               last_name 'Waihee IV'       name_suffix NULL  -> 'Waihee'       / 'IV'  [HI]
--   1b14b507-4e91-4c97-aefd-1eec5bb072cf  Larry Walker, III            last_name 'Walker, III'     name_suffix NULL  -> 'Walker'       / 'III'  [GA]
--   efadbe7a-0b07-42bb-912d-c2a3021e06d6  Howard Watts III             last_name 'Watts III'       name_suffix NULL  -> 'Watts'        / 'III'  [NV]
--   7c216769-195a-4dff-90b1-e72e6f25f4c4  Noel Williams, Jr.           last_name 'Williams, Jr.'   name_suffix NULL  -> 'Williams'     / 'Jr.'  [GA]
-- Rollback: UPDATE each row back to last_name = the old value above and name_suffix = NULL (by id).

BEGIN;

CREATE TEMP TABLE ca0609_rows (id uuid, full_name text, old_last text, new_last text, new_suffix text) ON COMMIT DROP;
INSERT INTO ca0609_rows VALUES
  ('007a7a53-1d6b-4a14-a7e1-cf23cefa6e61', 'Walter Allen III', 'Allen III', 'Allen', 'III'),
  ('8f1b8a6c-a248-41a1-baa1-f7462c874bb5', 'Jesse Avila Jr', 'Avila Jr', 'Avila', 'Jr'),
  ('51ef7df9-1c6d-40d5-8ea3-d302848afe29', 'Chris V. Beeker III', 'Beeker III', 'Beeker', 'III'),
  ('4ab4b9f8-f485-4751-b643-a4f858a3edd0', 'Jason Brown II', 'Brown II', 'Brown', 'II'),
  ('f5775ca1-99f4-4cc2-acf2-5afaacdd94b3', 'James T. Butts Jr.', 'Butts Jr.', 'Butts', 'Jr.'),
  ('32278145-a538-4cb7-8a2e-d0a571e2b0b5', 'Max E. Carter II', 'Carter II', 'Carter', 'II'),
  ('94855fb3-0e08-45ac-8c67-ba668ef67c4b', 'Frank M. Conaway, Jr.', 'Conaway, Jr.', 'Conaway', 'Jr.'),
  ('d9e858b1-e087-487f-bf0f-77633b2ff939', 'Marshall Davis Sr.', 'Davis Sr.', 'Davis', 'Sr.'),
  ('296b5d71-954a-46db-8055-17299abb86fa', 'Henry L. Foster III', 'Foster III', 'Foster', 'III'),
  ('0608cc7a-72ed-4d24-b966-3eee82075bf1', 'Robin L. Grammer, Jr.', 'Grammer, Jr.', 'Grammer', 'Jr.'),
  ('1172767a-6b61-44e7-a372-8455711046bc', 'Gregory T. Hafen II', 'Hafen II', 'Hafen', 'II'),
  ('b55da184-dd14-4025-90a8-1e9d5e21bb8e', 'Diop Harris II', 'Harris II', 'Harris', 'II'),
  ('62e446ff-7398-4d4a-9ab0-3484ff9244da', 'Frederick Haynes III', 'Haynes III', 'Haynes', 'III'),
  ('3817ad52-3f43-4bd3-8525-e7dcd0816153', 'Jim Hinebaugh, Jr.', 'Hinebaugh, Jr.', 'Hinebaugh', 'Jr.'),
  ('b8e331fa-d58e-479f-b076-8fda0b0604c5', 'Marvin E. Holmes, Jr.', 'Holmes, Jr.', 'Holmes', 'Jr.'),
  ('f20601e0-0728-4c33-803c-28c88e170286', 'Rick Jennings II', 'Jennings II', 'Jennings', 'II'),
  ('b592e432-6411-48b3-bca3-d5596d0d81e9', 'Andre V. Johnson, Jr.', 'Johnson, Jr.', 'Johnson', 'Jr.'),
  ('07f1594a-b9ac-409e-b074-fc65c9316c8e', 'Harold Jones II', 'Jones II', 'Jones', 'II'),
  ('70f63959-f51d-4411-adc1-f1c429bbc397', 'Jeffrie E. Long, Jr.', 'Long, Jr.', 'Long', 'Jr.'),
  ('0dcfef32-e5dd-4760-ac0b-14380a91ec86', 'Duane Terrence Loynes Jr.', 'Loynes Jr.', 'Loynes', 'Jr.'),
  ('cad0a17b-1c71-4c4e-9c45-c20c0eaac9d7', 'Robert George Lucero Jr.', 'Lucero Jr.', 'Lucero', 'Jr.'),
  ('6cdeb125-85fa-4e9c-80d3-7528a890fd0b', 'William McCurdy II', 'McCurdy II', 'McCurdy', 'II'),
  ('c9aaf920-9c5c-403e-9122-7c78c986a56a', 'Lauren McDonald III', 'McDonald III', 'McDonald', 'III'),
  ('6eb60b79-df40-4f93-ad4a-7d3c527e3748', 'Kendrick Meek Jr.', 'Meek Jr.', 'Meek', 'Jr.'),
  ('42a9c4eb-b063-45cc-8965-a6334e167026', 'William Mohr II', 'Mohr II', 'Mohr', 'II'),
  ('ff97a6bb-0c1c-465a-9300-817385a8fceb', 'Eloy Morales Jr.', 'Morales Jr.', 'Morales', 'Jr.'),
  ('f7e6d788-6c53-4545-a171-b3070fefea2f', 'Stephen Neal Jr.', 'Neal Jr.', 'Neal', 'Jr.'),
  ('6412d2fb-eb93-4bc9-b746-c9297d8f60ba', 'Daniel F. Poisson Sr.', 'Poisson Sr.', 'Poisson', 'Sr.'),
  ('725d4081-e820-4064-83dc-3f8470bd7c2b', 'Curren D. Price Jr.', 'Price Jr.', 'Price', 'Jr.'),
  ('faf31068-b1cf-4360-b78e-466b521bffca', 'Roland Rainey Jr.', 'Rainey Jr.', 'Rainey', 'Jr.'),
  ('29361674-91b4-418f-97d5-e1e664ce5e51', 'Juan Sanchez III', 'Sanchez III', 'Sanchez', 'III'),
  ('55d9d0b6-78a3-460b-97b9-87913ffc8e85', 'Stuart Michael Schmidt, Jr.', 'Schmidt, Jr.', 'Schmidt', 'Jr.'),
  ('2c4d2cae-b8a9-4f09-a0a6-360993cb8c2b', 'Raymond Smith Jr.', 'Smith Jr.', 'Smith', 'Jr.'),
  ('1caa9043-2397-4f75-b430-acc0623d64d7', 'Jose Luis Solache Jr.', 'Solache Jr.', 'Solache', 'Jr.'),
  ('eeba6ea2-93fa-4aa2-86ae-74431cf2278d', 'Paul Tabron Jr.', 'Tabron Jr.', 'Tabron', 'Jr.'),
  ('0e648516-55fc-4773-ba51-65da7d3c9fda', 'Guillermo Vega Jr.', 'Vega Jr.', 'Vega', 'Jr.'),
  ('362ad808-096a-4e9f-a80f-801613700fc9', 'John Waihee IV', 'Waihee IV', 'Waihee', 'IV'),
  ('1b14b507-4e91-4c97-aefd-1eec5bb072cf', 'Larry Walker, III', 'Walker, III', 'Walker', 'III'),
  ('efadbe7a-0b07-42bb-912d-c2a3021e06d6', 'Howard Watts III', 'Watts III', 'Watts', 'III'),
  ('7c216769-195a-4dff-90b1-e72e6f25f4c4', 'Noel Williams, Jr.', 'Williams, Jr.', 'Williams', 'Jr.');

DO $$
DECLARE v_bad text; v_n int;
BEGIN
  SELECT count(*), count(DISTINCT id) INTO v_n, v_n FROM ca0609_rows;
  IF v_n <> 40 THEN RAISE EXCEPTION 'CA_0609 PRE: % distinct rows staged, expected 40', v_n; END IF;

  -- Each row is in its recorded old state (or already in the new state: a re-run), with the recorded full_name, so an
  -- id that now points at someone else stops the migration.
  SELECT string_agg(r.id::text, ', ') INTO v_bad
    FROM ca0609_rows r LEFT JOIN essentials.politicians p ON p.id = r.id
   WHERE p.id IS NULL OR p.full_name IS DISTINCT FROM r.full_name OR p.middle_initial IS NOT NULL
      OR NOT ((p.last_name = r.old_last AND coalesce(p.name_suffix, '') = '')
           OR (p.last_name = r.new_last AND p.name_suffix = r.new_suffix));
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0609 PRE: row not in the recorded old (or new) state: %', v_bad; END IF;

  -- The new family name and suffix are the old last_name split, and full_name ends in them.
  SELECT string_agg(r.id::text, ', ') INTO v_bad FROM ca0609_rows r
   WHERE r.old_last NOT IN (r.new_last || ' ' || r.new_suffix, r.new_last || ', ' || r.new_suffix)
      OR (r.full_name NOT LIKE '% ' || r.new_last || ' ' || r.new_suffix AND r.full_name NOT LIKE '% ' || r.new_last || ', ' || r.new_suffix);
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0609 PRE: old last_name or full_name is not "<family>[,] <suffix>": %', v_bad; END IF;
END $$;

UPDATE essentials.politicians p
   SET last_name = r.new_last, name_suffix = r.new_suffix
  FROM ca0609_rows r
 WHERE p.id = r.id AND p.last_name = r.old_last AND coalesce(p.name_suffix, '') = '';

DO $$
DECLARE v_bad text; v_n int;
BEGIN
  SELECT string_agg(r.id::text, ', ') INTO v_bad
    FROM ca0609_rows r JOIN essentials.politicians p ON p.id = r.id
   WHERE p.last_name IS DISTINCT FROM r.new_last OR p.name_suffix IS DISTINCT FROM r.new_suffix
      OR p.full_name IS DISTINCT FROM r.full_name OR p.middle_initial IS NOT NULL;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0609 POST: row not in the new state: %', v_bad; END IF;

  -- What is left with a suffix inside last_name and no name_suffix: exactly the 9 committee rows (first_name empty).
  SELECT count(*) INTO v_n FROM essentials.politicians
   WHERE coalesce(name_suffix, '') = '' AND last_name ~* '[ ,](jr\.?|sr\.?|ii|iii|iv)$' AND coalesce(first_name, '') <> '';
  IF v_n <> 0 THEN RAISE EXCEPTION 'CA_0609 POST: % people still store a suffix inside last_name', v_n; END IF;
  SELECT count(*) INTO v_n FROM essentials.politicians
   WHERE coalesce(name_suffix, '') = '' AND last_name ~* '[ ,](jr\.?|sr\.?|ii|iii|iv)$';
  IF v_n <> 9 THEN RAISE EXCEPTION 'CA_0609 POST: % rows left with a suffix inside last_name, expected the 9 committee rows', v_n; END IF;
  RAISE NOTICE 'CA_0609 OK: 40 politicians hold their family name in last_name and the suffix in name_suffix; 9 committee rows left';
END $$;

COMMIT;
