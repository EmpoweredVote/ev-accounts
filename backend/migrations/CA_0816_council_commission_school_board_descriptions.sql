-- CA_0816 — Office descriptions for four title groups that had none.
--
-- WHY: the profile page looks a description up by exact title and district type. Asked for Heather Moraitis ('Commissioner,
--   District 1'), Esmeralda Villeda ('Council Member, Ward 1'), Jaclyn Fries ('Councilor, District 11') and Ryan Paul
--   ('School Board Member'). Every seat number in the same group is covered, so colleagues on one body read alike.
-- TEXT: 'Council Member, Ward N' and 'School Board Member' copy the live 'Council Member' (LOCAL) and 'Board Member' (SCHOOL)
--   rows. Commissioners and Councilors sit on city and on consolidated city-county bodies (Macon-Bibb, Indianapolis), so
--   their text names both.
-- @profile-decision: no-newcomer — adds office descriptions only; no person is seated or changed
-- OVERWRITES NOTHING. ROLLBACK: DELETE FROM essentials.position_descriptions WHERE source = 'manual (CA_0816)';

BEGIN;

CREATE TEMP TABLE _t ON COMMIT DROP AS
SELECT DISTINCT COALESCE(NULLIF(o.normalized_position_name, ''), o.title) AS title, d.district_type
  FROM essentials.offices o
  JOIN essentials.districts d ON d.id = o.district_id
 WHERE (d.district_type = 'LOCAL' AND COALESCE(NULLIF(o.normalized_position_name, ''), o.title) ~ '^(Council Member, Ward|Councilor, District|Commissioner, District) [0-9]+$')
    OR (d.district_type = 'SCHOOL' AND COALESCE(NULLIF(o.normalized_position_name, ''), o.title) = 'School Board Member');

INSERT INTO essentials.position_descriptions (normalized_position_name, district_type, description, source)
SELECT t.title, t.district_type,
       CASE
         WHEN t.title LIKE 'Council Member, Ward %' THEN (SELECT description FROM essentials.position_descriptions WHERE normalized_position_name = 'Council Member' AND district_type = 'LOCAL')
         WHEN t.title = 'School Board Member' THEN (SELECT description FROM essentials.position_descriptions WHERE normalized_position_name = 'Board Member' AND district_type = 'SCHOOL')
         WHEN t.title LIKE 'Councilor, %' THEN 'A Councilor serves on the legislative body of a city or a combined city-county government, voting on local ordinances, land-use decisions, and the budget. Councilors represent a specific district or serve at-large. They also provide oversight of local departments and services.'
         ELSE 'A Commissioner serves on the governing body of a city or a combined city-county government, voting on local ordinances, land-use decisions, and the budget. Commissioners represent a specific district or serve at-large. They also provide oversight of local departments and services.'
       END,
       'manual (CA_0816)'
  FROM _t t
 WHERE NOT EXISTS (SELECT 1 FROM essentials.position_descriptions x WHERE x.normalized_position_name = t.title AND x.district_type = t.district_type);

DO $$
DECLARE n int; m int;
BEGIN
  SELECT count(*) INTO m FROM _t;
  SELECT count(*) INTO n FROM essentials.position_descriptions WHERE source = 'manual (CA_0816)' AND length(description) > 100;
  IF n <> m THEN RAISE EXCEPTION 'CA_0816 V1: % descriptions for % titles', n, m; END IF;
  SELECT count(*) INTO n FROM essentials.position_descriptions
   WHERE (normalized_position_name, district_type) IN (('Commissioner, District 1', 'LOCAL'), ('Council Member, Ward 1', 'LOCAL'), ('Councilor, District 11', 'LOCAL'), ('School Board Member', 'SCHOOL'));
  IF n <> 4 THEN RAISE EXCEPTION 'CA_0816 V2: % of the 4 requested titles have exactly one description', n; END IF;
  SELECT count(*) INTO n FROM (SELECT 1 FROM essentials.position_descriptions p JOIN _t t ON t.title = p.normalized_position_name AND t.district_type = p.district_type GROUP BY p.normalized_position_name, p.district_type HAVING count(*) > 1) d;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0816 V3: % titles have two descriptions', n; END IF;
  RAISE NOTICE 'CA_0816: % descriptions added', m;
END $$;

COMMIT;
