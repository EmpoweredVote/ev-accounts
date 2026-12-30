-- CA_0817 — Office descriptions for the remaining city council and school board titles.
--
-- WHY: the profile page looks a description up by exact title and district type, and each city words its titles its own way
--   ('Council Member (District 3)', 'City Councilor', 'Director, Zone 2'). Follows CA_0816.
-- TEXT: council titles copy the live 'Council Member' (LOCAL) row. School text does not say "elected", because some of these
--   seats are appointed (for example 'Trustee, Appointed – Clark County').
-- LEFT OUT ON PURPOSE: LOCAL 'Board Member' and 'Director' (township and other boards share the title), Town Supervisor,
--   clerks, judges, police commissioners, city managers, ex officio seats, and bare Mayor Pro Tem / Vice Mayor / Council President.
-- @profile-decision: no-newcomer — adds office descriptions only; no person is seated or changed
-- OVERWRITES NOTHING. ROLLBACK: DELETE FROM essentials.position_descriptions WHERE source = 'manual (CA_0817)';

BEGIN;

CREATE TEMP TABLE _t ON COMMIT DROP AS
SELECT DISTINCT COALESCE(NULLIF(o.normalized_position_name, ''), o.title) AS title, d.district_type,
       CASE
         WHEN d.district_type = 'SCHOOL' OR COALESCE(NULLIF(o.normalized_position_name, ''), o.title) ~ '^School Board Member' THEN 'school'
         WHEN COALESCE(NULLIF(o.normalized_position_name, ''), o.title) ~ '^(City Council|Council|Member, Town Council)' AND COALESCE(NULLIF(o.normalized_position_name, ''), o.title) !~ '^(City )?Councill?or' THEN 'council'
         WHEN COALESCE(NULLIF(o.normalized_position_name, ''), o.title) ~ '^(City )?Councill?or' THEN 'councilor'
         WHEN COALESCE(NULLIF(o.normalized_position_name, ''), o.title) ~ '^Village Trustee' THEN 'village'
         WHEN COALESCE(NULLIF(o.normalized_position_name, ''), o.title) ~ '^Alder' THEN 'alder'
         WHEN COALESCE(NULLIF(o.normalized_position_name, ''), o.title) ~ '^Assembly' THEN 'assembly'
         ELSE 'commissioner'
       END AS kind
  FROM essentials.offices o
  JOIN essentials.districts d ON d.id = o.district_id
 WHERE ((d.district_type = 'LOCAL'
         AND COALESCE(NULLIF(o.normalized_position_name, ''), o.title) ~ '^(City Council($|,| Member)|Council (Member|At-Large|District|Citywide)|Councilmember|(City )?Councill?or($|,| \()|Member, Town Council$|Village Trustee|Alder(man)?($|,)|Assembly Member, District|City Commissioner, Seat|School Board Member, Seat)')
     OR (d.district_type = 'SCHOOL'
         AND COALESCE(NULLIF(o.normalized_position_name, ''), o.title) ~ '^((LAUSD |School )?Board (Member|Chair|Vice Chair|President|Vice President)|School Committee|Director|Commissioner$|Trustee, |Indianapolis Public School Board)'))
   AND NOT EXISTS (SELECT 1 FROM essentials.position_descriptions x
                    WHERE x.normalized_position_name = COALESCE(NULLIF(o.normalized_position_name, ''), o.title) AND x.district_type IN (d.district_type, ''));

INSERT INTO essentials.position_descriptions (normalized_position_name, district_type, description, source)
SELECT t.title, t.district_type,
       CASE t.kind
         WHEN 'council' THEN (SELECT description FROM essentials.position_descriptions WHERE normalized_position_name = 'Council Member' AND district_type = 'LOCAL')
         WHEN 'councilor' THEN 'A Councilor serves on the governing body of a city, voting on local ordinances, land-use decisions, and the budget. Councilors represent a specific district or serve at-large. They also provide oversight of local departments and services.'
         WHEN 'village' THEN 'A Village Trustee serves on the governing body of a village, voting on local ordinances, land-use decisions, and the budget. Trustees represent a specific district or serve at-large. They also provide oversight of local departments and services.'
         WHEN 'alder' THEN 'An Alder, or Alderman, serves on the governing body of a city, voting on local ordinances, land-use decisions, and the budget. Alders represent a specific district or serve at-large. They also provide oversight of local departments and services.'
         WHEN 'assembly' THEN 'An Assembly Member serves on the governing body of a combined city and borough government, voting on local ordinances, land-use decisions, and the budget. Assembly members represent a specific district or serve at-large. They also provide oversight of local departments and services.'
         WHEN 'commissioner' THEN 'A City Commissioner serves on the governing body of a city, voting on local ordinances, land-use decisions, and the budget. Commissioners represent a specific district or serve at-large. They also provide oversight of local departments and services.'
         WHEN 'school' THEN 'School board members serve on the governing body of a public school district. They set educational policy, approve the budget, and oversee the superintendent. Depending on the district, the board may be called a school committee, a board of education, or a board of trustees, and its members may be elected or appointed.'
       END,
       'manual (CA_0817)'
  FROM _t t;

DO $$
DECLARE n int; m int;
BEGIN
  SELECT count(*) INTO m FROM _t;
  SELECT count(*) INTO n FROM essentials.position_descriptions WHERE source = 'manual (CA_0817)' AND length(description) > 100;
  IF n <> m OR m < 400 THEN RAISE EXCEPTION 'CA_0817 V1: % descriptions for % titles', n, m; END IF;
  SELECT count(*) INTO n FROM (SELECT 1 FROM essentials.position_descriptions p JOIN _t t ON t.title = p.normalized_position_name AND t.district_type = p.district_type GROUP BY p.normalized_position_name, p.district_type HAVING count(*) > 1) d;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0817 V2: % titles have two descriptions', n; END IF;
  SELECT count(*) INTO n FROM _t WHERE title ~* '(judge|clerk|ex officio|township|police|manager|supervisor)' OR (district_type = 'LOCAL' AND title ~ '^(Board Member|Director)');
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0817 V3: % titles that are not council or school board seats', n; END IF;
  RAISE NOTICE 'CA_0817: % descriptions added', m;
END $$;

COMMIT;
