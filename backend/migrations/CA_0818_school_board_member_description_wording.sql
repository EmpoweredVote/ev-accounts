-- CA_0818 — 'School Board Member' description no longer says every board is elected.
--
-- WHY: CA_0816 copied the 'Board Member' (SCHOOL) text, which says "elected governing body". Some boards are appointed, and
--   nobody checked which of the 179 seats are. Use the CA_0817 school wording. Approved by Chris 2026-12-28.
-- OLD VALUE (normalized_position_name 'School Board Member', district_type 'SCHOOL', source 'manual (CA_0816)'):
--   A School Board Member serves on the elected governing body of a public school district, setting educational policy, approving budgets, and hiring the superintendent. Board members make decisions on curriculum standards, school facilities, and collective bargaining agreements with district employees. They represent the community's interests in ensuring quality public education for all students in the district.
-- ROLLBACK: set description back to the old value above.
-- @profile-decision: no-newcomer — rewords one office description; no person is seated or changed

BEGIN;

DO $$
DECLARE n int;
BEGIN
  UPDATE essentials.position_descriptions
     SET description = 'School board members serve on the governing body of a public school district. They set educational policy, approve the budget, and oversee the superintendent. Depending on the district, the board may be called a school committee, a board of education, or a board of trustees, and its members may be elected or appointed.'
   WHERE normalized_position_name = 'School Board Member' AND district_type = 'SCHOOL' AND source = 'manual (CA_0816)'
     AND description LIKE 'A School Board Member serves on the elected governing body%';
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0818 V1: % rows changed, expected 1', n; END IF;
  SELECT count(DISTINCT description) INTO n FROM essentials.position_descriptions
   WHERE district_type = 'SCHOOL' AND normalized_position_name IN ('School Board Member', 'School Committee Member');
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0818 V2: wording differs from the CA_0817 school text'; END IF;
  RAISE NOTICE 'CA_0818: 1 description reworded';
END $$;

COMMIT;
