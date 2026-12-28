-- CA_0813 — Office descriptions for county commissioners and city attorneys, and one school trustee's email.
--
-- WHY: the profile page looks a description up by exact title and district type. County boards of commissioners name the
--   seat in the title ('Commissioner, District 1'), so no county commissioner had one. Same text as 'Supervisor', in the
--   title's own words. Texas Commissioners Courts and Virginia's Commissioner of the Revenue are different offices and are
--   left out. City attorneys had none either.
-- SOURCE, READ 2026-12-28 BY curl: www.cvusd.us/trustees lists Loretta Perez, Trustee, with this email. Her picture there
--   is the district's placeholder, so no photo.
-- OVERWRITES NOTHING. ROLLBACK: DELETE FROM essentials.position_descriptions WHERE source = 'manual (CA_0813)';
-- @profile-decision: no-newcomer — fills in contact details for people already seated
-- ROLLBACK: delete the contacts whose source ends '(CA_0813)' and the addresses of the same people, and undo the extra step below.

BEGIN;

CREATE TEMP TABLE _c (pid uuid, nm text, src text, phone text, email text, web text) ON COMMIT DROP;
INSERT INTO _c VALUES
  ('2c80074a-9481-4b99-a8b8-fcb018e27943', 'Loretta Perez', 'www.cvusd.us/trustees, read 2026-12-28 (CA_0813)', NULL, 'loretta.perez@cvusd.us', 'https://www.cvusd.us/trustees');

DO $$
DECLARE n int;
BEGIN
  SELECT count(DISTINCT c.pid) INTO n FROM _c c
    JOIN essentials.politicians p ON p.id = c.pid AND p.full_name = c.nm
    JOIN essentials.office_current_holder h ON h.politician_id = c.pid
    JOIN essentials.offices o ON o.id = h.office_id JOIN essentials.districts d ON d.id = o.district_id
   WHERE lower(d.state) = 'ca'
     AND NOT EXISTS (SELECT 1 FROM essentials.politician_contacts x WHERE x.politician_id = c.pid)
     AND NOT EXISTS (SELECT 1 FROM essentials.addresses x WHERE x.politician_id = c.pid);
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0813 P1: % of 1 people are seated under this name with no contact or address yet', n; END IF;
END $$;

INSERT INTO essentials.politician_contacts (id, politician_id, source, email, phone, fax, contact_type, website_url, contact_synced_at)
SELECT gen_random_uuid(), pid, src, email, phone, NULL, 'office', web, now() FROM _c;

CREATE TEMP TABLE _t ON COMMIT DROP AS
SELECT DISTINCT COALESCE(NULLIF(o.normalized_position_name, ''), o.title) AS title, d.district_type
  FROM essentials.offices o
  JOIN essentials.districts d ON d.id = o.district_id
  JOIN essentials.chambers ch ON ch.id = o.chamber_id
 WHERE (d.district_type = 'COUNTY' AND COALESCE(NULLIF(o.normalized_position_name, ''), o.title) ~ '^(County )?Commissioner(,| \(|$)'
        AND ch.name ~ '(Board of (County )?Commissioners|County Commission)$')
    OR (d.district_type IN ('LOCAL', 'LOCAL_EXEC') AND COALESCE(NULLIF(o.normalized_position_name, ''), o.title) = 'City Attorney');

INSERT INTO essentials.position_descriptions (normalized_position_name, district_type, description, source)
SELECT t.title, t.district_type,
       CASE WHEN t.title = 'City Attorney'
            THEN 'The City Attorney is the city''s chief legal officer. The office advises the city council and city departments on legal matters and represents the city in court.'
            ELSE 'A County Commissioner serves on the governing board of a county, setting policy and approving budgets for county services such as public health, social services, and infrastructure.' END,
       'manual (CA_0813)'
  FROM _t t
 WHERE NOT EXISTS (SELECT 1 FROM essentials.position_descriptions x WHERE x.normalized_position_name = t.title AND x.district_type = t.district_type);

DO $$
DECLARE n int; m int;
BEGIN
  SELECT count(*) INTO n FROM essentials.position_descriptions WHERE source = 'manual (CA_0813)';
  SELECT count(*) INTO m FROM _t;
  IF n <> m OR n < 40 THEN RAISE EXCEPTION 'CA_0813 V1: % descriptions for % titles', n, m; END IF;
  SELECT count(*) INTO n FROM essentials.position_descriptions WHERE source = 'manual (CA_0813)' AND normalized_position_name ~ '(Precinct|Revenue)';
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0813 V2: a different office got the county commissioner text'; END IF;
  SELECT count(*) INTO n FROM (SELECT 1 FROM essentials.position_descriptions WHERE district_type IN ('COUNTY', 'LOCAL', 'LOCAL_EXEC') AND normalized_position_name IN (SELECT title FROM _t) GROUP BY normalized_position_name, district_type HAVING count(*) > 1) d;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0813 V3: % titles have two descriptions', n; END IF;
  RAISE NOTICE 'CA_0813: % descriptions added', m;
END $$;

DO $$
DECLARE n int; ph int; em int; wb int;
BEGIN
  SELECT count(*), count(phone), count(email), count(website_url) INTO n, ph, em, wb FROM essentials.politician_contacts WHERE source LIKE '%(CA_0813)';
  IF (n, ph, em, wb) IS DISTINCT FROM (1, 0, 1, 1) THEN RAISE EXCEPTION 'CA_0813 V1: % contacts, % phones, % emails, % pages; expected 1, 0, 1, 1', n, ph, em, wb; END IF;
  RAISE NOTICE 'CA_0813: 1 contacts and 0 addresses added';
END $$;

COMMIT;
